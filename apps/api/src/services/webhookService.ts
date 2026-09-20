import crypto from 'crypto';
import { prisma } from '../db';
import { WebhookEventType, WebhookPayload } from '@feedbacklab/shared';

export class WebhookService {
  /**
   * Generates HMAC-SHA256 signature header
   */
  public static generateSignature(payload: string, secret: string): string {
    const hash = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    return `sha256=${hash}`;
  }

  /**
   * Dispatches a webhook event to all active endpoints subscribed to it
   */
  public static async dispatch(
    projectId: string,
    environmentId: string,
    eventType: WebhookEventType,
    data: unknown
  ): Promise<void> {
    try {
      const webhooks = await prisma.webhook.findMany({
        where: {
          projectId,
          environmentId,
          isActive: true,
        },
      });

      if (webhooks.length === 0) return;

      const payloadObj: WebhookPayload = {
        id: crypto.randomUUID(),
        event: eventType,
        projectId,
        environmentId,
        timestamp: new Date().toISOString(),
        data,
      };

      const payloadString = JSON.stringify(payloadObj);

      for (const webhook of webhooks) {
        // Check if subscribed
        let subscribedEvents: string[] = [];
        try {
          subscribedEvents = JSON.parse(webhook.events);
        } catch {
          subscribedEvents = [];
        }

        if (!subscribedEvents.includes(eventType) && !subscribedEvents.includes('*')) {
          continue;
        }

        // Fire HTTP delivery in background
        this.deliver(webhook.id, webhook.url, webhook.secret, payloadObj, payloadString, eventType).catch((err) => {
          console.error(`[Webhook Dispatch Error for ${webhook.url}]`, err);
        });
      }
    } catch (err) {
      console.error('[Webhook Dispatch Service Error]', err);
    }
  }

  /**
   * Performs the HTTP request and logs delivery
   */
  public static async deliver(
    webhookId: string,
    url: string,
    secret: string,
    payloadObj: WebhookPayload,
    payloadString: string,
    eventType: string
  ): Promise<{ success: boolean; statusCode?: number; durationMs: number; error?: string }> {
    const startTime = Date.now();
    const signature = this.generateSignature(payloadString, secret);

    let statusCode: number | undefined;
    let errorMessage: string | undefined;
    let isSuccess = false;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000); // 8s timeout

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'FeedbackLab-Webhook-Agent/1.0',
          'X-FeedbackLab-Signature': signature,
          'X-FeedbackLab-Event': eventType,
          'X-FeedbackLab-Delivery': payloadObj.id,
        },
        body: payloadString,
        signal: controller.signal,
      });

      clearTimeout(timeout);
      statusCode = response.status;
      isSuccess = response.ok;

      if (!response.ok) {
        const text = await response.text();
        errorMessage = `HTTP ${response.status}: ${text.substring(0, 250)}`;
      }
    } catch (e: any) {
      errorMessage = e.name === 'AbortError' ? 'Request timed out after 8s' : e.message;
      isSuccess = false;
    }

    const durationMs = Date.now() - startTime;

    // Save delivery record in DB
    await prisma.webhookDelivery.create({
      data: {
        webhookId,
        eventId: payloadObj.id,
        eventType,
        payload: payloadString,
        statusCode: statusCode || null,
        durationMs,
        error: errorMessage || null,
        status: isSuccess ? 'success' : 'failed',
        attempts: 1,
      },
    });

    return {
      success: isSuccess,
      statusCode,
      durationMs,
      error: errorMessage,
    };
  }
}
