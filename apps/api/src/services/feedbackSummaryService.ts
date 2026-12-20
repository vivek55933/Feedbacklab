import { prisma } from '../db';
import { ConversationalAiService, AiServiceError } from './conversationalAiService';
import { ErrorCodes, ConversationSentiment, ConversationActionability, WebhookEvents } from '@feedbacklab/shared';
import { WebhookService } from './webhookService';

export interface FinalizeResult {
  conversation: any;
  aiConfigured: boolean;
  aiStatus: 'analyzed' | 'not_configured' | 'unavailable';
  aiWarning: string | null;
}

export class FeedbackSummaryService {
  /**
   * Combines original feedback and follow-up Q&A, runs final AI summary analysis,
   * and marks the conversation completed. Never fabricates AI summaries if AI fails.
   */
  public static async finalizeConversation(conversationId: string): Promise<FinalizeResult> {
    const conversation = await prisma.feedbackConversation.findUnique({
      where: { id: conversationId },
      include: {
        followUps: { orderBy: { sequenceNumber: 'asc' } },
      },
    });

    if (!conversation) {
      throw new Error('Conversation not found.');
    }

    let parsedContext: Record<string, unknown> = {};
    try {
      parsedContext = JSON.parse(conversation.context || '{}');
    } catch {}

    let aiConfigured = true;
    let aiStatus: 'analyzed' | 'not_configured' | 'unavailable' = 'analyzed';
    let aiWarning: string | null = null;
    const completedAt = new Date();

    try {
      const { summary, provider, model } = await ConversationalAiService.summarizeConversation({
        campaignId: conversation.campaignId,
        campaignTitle: conversation.campaignTitle,
        originalQuestion: conversation.originalQuestion,
        originalResponse: conversation.originalResponse,
        followUps: conversation.followUps.map((f) => ({
          question: f.question,
          answer: f.answer,
          skipped: f.skipped,
        })),
        context: parsedContext,
      });

      const updated = await prisma.feedbackConversation.update({
        where: { id: conversation.id },
        data: {
          aiSummary: summary.summary,
          aiCategory: summary.category,
          aiSentiment: summary.sentiment,
          aiActionability: summary.actionability,
          aiConfidence: summary.confidence,
          aiReason: summary.reason ?? conversation.aiReason,
          aiProvider: provider,
          aiModel: model,
          aiError: null,
          status: 'completed',
          completedAt,
        },
        include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
      });

      await this.recordCompletionTelemetry(updated);
      return { conversation: updated, aiConfigured: true, aiStatus: 'analyzed', aiWarning: null };
    } catch (err: any) {
      const isNotConfigured = err instanceof AiServiceError && err.code === ErrorCodes.AI_NOT_CONFIGURED;
      aiConfigured = !isNotConfigured;
      aiStatus = isNotConfigured ? 'not_configured' : 'unavailable';
      aiWarning = err?.message || 'AI summary service is currently unavailable.';

      const updated = await prisma.feedbackConversation.update({
        where: { id: conversation.id },
        data: {
          aiError: `${err?.code || 'AI_ERROR'}: ${aiWarning}`.slice(0, 500),
          status: 'completed',
          completedAt,
        },
        include: { followUps: { orderBy: { sequenceNumber: 'asc' } } },
      });

      await this.recordCompletionTelemetry(updated);
      return { conversation: updated, aiConfigured, aiStatus, aiWarning };
    }
  }

  private static async recordCompletionTelemetry(conversation: any): Promise<void> {
    try {
      await prisma.event.create({
        data: {
          projectId: conversation.projectId,
          environmentId: conversation.environmentId,
          sessionId: conversation.sessionId || null,
          userId: conversation.userId || null,
          eventName: 'conversational_feedback_completed',
          properties: JSON.stringify({
            feedbackId: conversation.id,
            campaignId: conversation.campaignId,
            category: conversation.aiCategory,
            sentiment: conversation.aiSentiment,
            actionability: conversation.aiActionability,
            followUpCount: conversation.followUps?.length || 0,
          }),
          origin: conversation.origin || null,
        },
      });
    } catch (err) {
      console.warn('[FeedbackSummaryService] Failed to log completion event:', err);
    }

    WebhookService.dispatch(
      conversation.projectId,
      conversation.environmentId,
      WebhookEvents.CONVERSATION_COMPLETED,
      {
        feedbackId: conversation.id,
        campaignId: conversation.campaignId,
        userId: conversation.externalUserId || conversation.anonymousId || 'anonymous',
        originalQuestion: conversation.originalQuestion,
        originalResponse: conversation.originalResponse,
        followUps: conversation.followUps,
        aiAnalysis: {
          category: conversation.aiCategory,
          sentiment: conversation.aiSentiment,
          actionability: conversation.aiActionability,
          confidence: conversation.aiConfidence,
          summary: conversation.aiSummary,
        },
        completedAt: conversation.completedAt,
      }
    ).catch(() => {});
  }

  /**
   * Computes 100% real analytics and insights directly from stored database records.
   */
  public static async getAnalytics(params: {
    projectId: string;
    environmentId?: string;
    campaignId?: string;
    aiProviderStatus: { configured: boolean; provider: string | null; model: string | null };
  }) {
    const where: any = { projectId: params.projectId };
    if (params.environmentId) where.environmentId = params.environmentId;
    if (params.campaignId) where.campaignId = params.campaignId;

    const conversations = await prisma.feedbackConversation.findMany({
      where,
      include: { followUps: true },
      orderBy: { createdAt: 'desc' },
    });

    const totalFeedback = conversations.length;
    let followUpsGenerated = 0;
    let completedConversations = 0;
    let completedWithFollowUp = 0;
    let completedWithoutFollowUp = 0;
    let skippedFollowUps = 0;
    let awaitingFollowUp = 0;
    let failedAnalysis = 0;

    const categoryMap = new Map<string, { count: number; negativeCount: number; sampleReason: string | null; sampleSummary: string | null }>();
    const sentimentMap = new Map<string, number>();
    const actionabilityMap = new Map<string, number>();
    const campaignMap = new Map<string, { count: number; followUpCount: number; completedCount: number }>();
    const dropOffMap = new Map<string, { reason: string; category: string; count: number }>();

    for (const c of conversations) {
      const hasFollowUp = c.followUps.length > 0;
      const answeredFollowUp = c.followUps.some((f) => !f.skipped && f.answer && f.answer.trim().length > 0);

      if (hasFollowUp) followUpsGenerated++;
      if (c.status === 'completed') {
        completedConversations++;
        if (answeredFollowUp) completedWithFollowUp++;
        else completedWithoutFollowUp++;
      } else if (c.status === 'skipped') {
        skippedFollowUps++;
      } else if (c.status === 'awaiting_follow_up') {
        awaitingFollowUp++;
      } else if (c.status === 'failed') {
        failedAnalysis++;
      }

      const category = c.aiCategory || 'Uncategorized';
      const existingCat = categoryMap.get(category) || {
        count: 0,
        negativeCount: 0,
        sampleReason: null,
        sampleSummary: null,
      };
      existingCat.count++;
      if (c.aiSentiment === 'Negative') existingCat.negativeCount++;
      if (!existingCat.sampleReason && c.aiReason) existingCat.sampleReason = c.aiReason;
      if (!existingCat.sampleSummary && c.aiSummary) existingCat.sampleSummary = c.aiSummary;
      categoryMap.set(category, existingCat);

      const sentiment = c.aiSentiment || 'Unanalyzed';
      sentimentMap.set(sentiment, (sentimentMap.get(sentiment) || 0) + 1);

      const actionability = c.aiActionability || 'Unknown';
      actionabilityMap.set(actionability, (actionabilityMap.get(actionability) || 0) + 1);

      const camp = campaignMap.get(c.campaignId) || { count: 0, followUpCount: 0, completedCount: 0 };
      camp.count++;
      if (hasFollowUp) camp.followUpCount++;
      if (c.status === 'completed') camp.completedCount++;
      campaignMap.set(c.campaignId, camp);

      // Track purchase / checkout drop-off reasons from real records
      const isPurchaseRelated =
        /purchase|checkout|payment|billing|cart/i.test(c.campaignId) ||
        /payment|checkout|billing|purchase|pricing/i.test(category) ||
        /purchase|checkout|payment/i.test(c.originalQuestion);

      if (isPurchaseRelated && (c.aiSummary || c.aiReason || c.originalResponse)) {
        const label = c.aiSummary || c.aiReason || c.originalResponse.slice(0, 120);
        const key = `${category}::${label.slice(0, 80).toLowerCase()}`;
        const existingDrop = dropOffMap.get(key);
        if (existingDrop) {
          existingDrop.count++;
        } else {
          dropOffMap.set(key, { reason: label, category, count: 1 });
        }
      }
    }

    const enrichmentRate =
      followUpsGenerated > 0 ? Math.round((completedWithFollowUp / followUpsGenerated) * 1000) / 10 : 0;

    const toPct = (count: number) => (totalFeedback > 0 ? Math.round((count / totalFeedback) * 1000) / 10 : 0);

    const categories = Array.from(categoryMap.entries())
      .map(([name, info]) => ({ name, count: info.count, percentage: toPct(info.count) }))
      .sort((a, b) => b.count - a.count);

    const orderedSentiments: Array<ConversationSentiment | 'Unanalyzed'> = [
      'Positive',
      'Neutral',
      'Mixed',
      'Negative',
      'Unanalyzed',
    ];
    const sentiments = orderedSentiments
      .filter((s) => (sentimentMap.get(s) || 0) > 0)
      .map((name) => ({
        name,
        count: sentimentMap.get(name) || 0,
        percentage: toPct(sentimentMap.get(name) || 0),
      }));

    const orderedActionability: Array<ConversationActionability | 'Unknown'> = ['High', 'Medium', 'Low', 'Unknown'];
    const actionability = orderedActionability
      .filter((a) => (actionabilityMap.get(a) || 0) > 0)
      .map((name) => ({
        name,
        count: actionabilityMap.get(name) || 0,
        percentage: toPct(actionabilityMap.get(name) || 0),
      }));

    const campaigns = Array.from(campaignMap.entries())
      .map(([campaignId, stats]) => ({ campaignId, ...stats }))
      .sort((a, b) => b.count - a.count);

    const topIssues = Array.from(categoryMap.entries())
      .filter(([name]) => name !== 'Uncategorized')
      .map(([category, info]) => ({
        category,
        count: info.count,
        negativeCount: info.negativeCount,
        sampleReason: info.sampleReason,
        sampleSummary: info.sampleSummary,
      }))
      .sort((a, b) => b.negativeCount - a.negativeCount || b.count - a.count)
      .slice(0, 6);

    const purchaseDropOffReasons = Array.from(dropOffMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Strictly factual database-derived insights
    const insights: string[] = [];
    if (totalFeedback === 0) {
      insights.push('No conversational feedback has been recorded yet for this environment.');
    } else {
      insights.push(
        `${totalFeedback} total feedback submission${totalFeedback === 1 ? '' : 's'} recorded, with ${followUpsGenerated} triggering an AI follow-up question.`
      );
      if (followUpsGenerated > 0) {
        insights.push(
          `Feedback Enrichment Rate is ${enrichmentRate}% (${completedWithFollowUp} of ${followUpsGenerated} follow-ups answered).`
        );
      }
      if (categories.length > 0 && categories[0].name !== 'Uncategorized') {
        insights.push(
          `Most reported category: "${categories[0].name}" (${categories[0].count} item${categories[0].count === 1 ? '' : 's'}, ${categories[0].percentage}%).`
        );
      }
      const negCount = sentimentMap.get('Negative') || 0;
      const posCount = sentimentMap.get('Positive') || 0;
      if (negCount > 0 || posCount > 0) {
        insights.push(
          `Sentiment split across analyzed feedback: ${posCount} Positive, ${negCount} Negative, ${sentimentMap.get('Neutral') || 0} Neutral.`
        );
      }
      if (failedAnalysis > 0) {
        insights.push(
          `${failedAnalysis} submission${failedAnalysis === 1 ? '' : 's'} could not be analyzed by AI (original feedback was preserved safely).`
        );
      }
    }

    return {
      totals: {
        totalFeedback,
        followUpsGenerated,
        completedConversations,
        completedWithFollowUp,
        completedWithoutFollowUp,
        skippedFollowUps,
        awaitingFollowUp,
        failedAnalysis,
        enrichmentRate,
      },
      categories,
      sentiments,
      actionability,
      campaigns,
      topIssues,
      purchaseDropOffReasons,
      insights,
      aiProvider: params.aiProviderStatus,
    };
  }
}
