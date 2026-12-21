import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FeedbackLabClient } from '../packages/web-sdk/src/client';

describe('FeedbackLab Client SDK Unit Tests', () => {
  let client: FeedbackLabClient;

  beforeEach(() => {
    client = new FeedbackLabClient();
  });

  it('should have initial uninitialized status', () => {
    const status = client.getStatus();
    expect(status.initialized).toBe(false);
    expect(status.connected).toBe(false);
    expect(status.version).toBe('1.1.0');
    expect(status.anonymousId).toBeDefined();
    expect(status.publishableKey).toBeNull();
    expect(status.diagnostics).toBeDefined();
    expect(status.diagnostics?.eventsSent).toBe(0);
    expect(status.diagnostics?.duplicatesBlocked).toBe(0);
  });

  it('should reject invalid key formats without pk_ prefix', async () => {
    const result = await client.init('invalid_key_123');
    expect(result.connected).toBe(false);
    expect(result.error).toContain('Invalid publishable key format');
    expect(client.getStatus().lastError).toContain('Invalid publishable key format');
  });

  it('should reject empty or non-string key', async () => {
    const result = await client.init('' as any);
    expect(result.connected).toBe(false);
    expect(result.error).toContain('publishableKey is required');
  });

  it('should fail track() before initialization', async () => {
    const success = await client.track('test_event');
    expect(success).toBe(false);
  });

  it('should fail identify() without a userId', async () => {
    const success = await client.identify('');
    expect(success).toBe(false);
  });
});
