import { describe, it, expect } from 'vitest';
import { WebhookService } from '../apps/api/src/services/webhookService';
import crypto from 'crypto';

describe('Webhooks & HMAC Signatures', () => {
  it('should correctly sign payload using HMAC-SHA256 with secret', () => {
    const payload = JSON.stringify({ event: 'feedback.submitted', score: 100 });
    const secret = 'whsec_test_secret_key_123';

    const signatureHeader = WebhookService.generateSignature(payload, secret);
    expect(signatureHeader).toMatch(/^sha256=[a-f0-9]{64}$/);

    // Verify manually
    const expectedHash = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    expect(signatureHeader).toBe(`sha256=${expectedHash}`);
  });

  it('should produce different signatures for different secrets', () => {
    const payload = JSON.stringify({ event: 'test' });
    const sig1 = WebhookService.generateSignature(payload, 'secret_1');
    const sig2 = WebhookService.generateSignature(payload, 'secret_2');

    expect(sig1).not.toBe(sig2);
  });
});
