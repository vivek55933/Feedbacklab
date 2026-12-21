import { EventEmitter } from 'events';

export interface EnvironmentIngestionMetrics {
  totalReceived: number;
  processed: number;
  failed: number;
  duplicatesDetected: number;
  unidentifiedSessions: number;
  missingVisitorIdentifiers: number;
  missingProperties: number;
  lastEventReceivedAt: string | null;
  lastSuccessfulSyncAt: string | null;
  recentErrors: Array<{ eventName: string; message: string; timestamp: string }>;
}

const MAX_DEDUPE_CACHE = 5000;
const DEDUPE_TTL_MS = 15 * 60 * 1000; // 15 minutes

class IngestionDiagnosticsRegistry {
  private emitter = new EventEmitter();
  private metricsByScope = new Map<string, EnvironmentIngestionMetrics>();
  private seenEventIds = new Map<string, number>();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  private scopeKey(projectId: string, environmentId: string): string {
    return `${projectId}::${environmentId}`;
  }

  private getOrCreate(projectId: string, environmentId: string): EnvironmentIngestionMetrics {
    const key = this.scopeKey(projectId, environmentId);
    let existing = this.metricsByScope.get(key);
    if (!existing) {
      existing = {
        totalReceived: 0,
        processed: 0,
        failed: 0,
        duplicatesDetected: 0,
        unidentifiedSessions: 0,
        missingVisitorIdentifiers: 0,
        missingProperties: 0,
        lastEventReceivedAt: null,
        lastSuccessfulSyncAt: null,
        recentErrors: [],
      };
      this.metricsByScope.set(key, existing);
    }
    return existing;
  }

  public isDuplicateEventId(projectId: string, environmentId: string, eventId: string): boolean {
    if (!eventId) return false;
    const now = Date.now();
    if (this.seenEventIds.size > MAX_DEDUPE_CACHE) {
      for (const [k, ts] of this.seenEventIds.entries()) {
        if (now - ts > DEDUPE_TTL_MS) this.seenEventIds.delete(k);
      }
    }
    const cacheKey = `${projectId}::${environmentId}::${eventId}`;
    const prev = this.seenEventIds.get(cacheKey);
    if (prev && now - prev < DEDUPE_TTL_MS) {
      return true;
    }
    this.seenEventIds.set(cacheKey, now);
    return false;
  }

  public recordReceived(projectId: string, environmentId: string): void {
    const m = this.getOrCreate(projectId, environmentId);
    m.totalReceived += 1;
    m.lastEventReceivedAt = new Date().toISOString();
  }

  public recordDuplicate(projectId: string, environmentId: string): void {
    const m = this.getOrCreate(projectId, environmentId);
    m.duplicatesDetected += 1;
  }

  public recordSuccess(
    projectId: string,
    environmentId: string,
    flags: { missingSession?: boolean; missingVisitor?: boolean; missingProps?: boolean },
    payloadSummary?: { type: string; eventName?: string; timestamp: string }
  ): void {
    const m = this.getOrCreate(projectId, environmentId);
    m.processed += 1;
    m.lastSuccessfulSyncAt = new Date().toISOString();
    if (flags.missingSession) m.unidentifiedSessions += 1;
    if (flags.missingVisitor) m.missingVisitorIdentifiers += 1;
    if (flags.missingProps) m.missingProperties += 1;

    if (payloadSummary) {
      this.emitter.emit(this.scopeKey(projectId, environmentId), payloadSummary);
    }
  }

  public recordFailure(projectId: string, environmentId: string, eventName: string, message: string): void {
    const m = this.getOrCreate(projectId, environmentId);
    m.failed += 1;
    m.recentErrors = [
      { eventName, message, timestamp: new Date().toISOString() },
      ...m.recentErrors,
    ].slice(0, 10);
  }

  public notifyUpdate(projectId: string, environmentId: string, summary: { type: string; eventName?: string; timestamp: string }): void {
    this.emitter.emit(this.scopeKey(projectId, environmentId), summary);
  }

  public getMetrics(projectId: string, environmentId: string): EnvironmentIngestionMetrics {
    const m = this.getOrCreate(projectId, environmentId);
    return {
      ...m,
      recentErrors: [...m.recentErrors],
    };
  }

  public subscribe(
    projectId: string,
    environmentId: string,
    listener: (payload: { type: string; eventName?: string; timestamp: string }) => void
  ): () => void {
    const key = this.scopeKey(projectId, environmentId);
    this.emitter.on(key, listener);
    return () => {
      this.emitter.off(key, listener);
    };
  }
}

export const ingestionDiagnostics = new IngestionDiagnosticsRegistry();
