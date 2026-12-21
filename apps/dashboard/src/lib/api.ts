const API_BASE = '/api/v1';

export async function fetchApi<T = any>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    const errorMsg = data?.error?.message || `Request failed with status ${res.status}`;
    throw new Error(errorMsg);
  }

  return data.data;
}

export const api = {
  // Organizations & Projects
  getOrganizations: () => fetchApi<any[]>('/organizations'),
  getProjects: () => fetchApi<any[]>('/projects'),
  createProject: (data: { name: string; description?: string; organizationId?: string }) =>
    fetchApi<any>('/projects', { method: 'POST', body: JSON.stringify(data) }),

  // Keys & Domains
  getKeys: (projectId: string, environmentId?: string) =>
    fetchApi<any[]>(`/projects/${projectId}/keys${environmentId ? `?environmentId=${environmentId}` : ''}`),
  createKey: (projectId: string, data: { environmentId: string; keyType: 'publishable' | 'secret'; name?: string }) =>
    fetchApi<any>(`/projects/${projectId}/keys`, { method: 'POST', body: JSON.stringify(data) }),
  getDomains: (projectId: string, environmentId?: string) =>
    fetchApi<any[]>(`/projects/${projectId}/domains${environmentId ? `?environmentId=${environmentId}` : ''}`),
  addDomain: (projectId: string, data: { environmentId: string; domain: string }) =>
    fetchApi<any>(`/projects/${projectId}/domains`, { method: 'POST', body: JSON.stringify(data) }),
  deleteDomain: (domainId: string) =>
    fetchApi<any>(`/domains/${domainId}`, { method: 'DELETE' }),

  // Forms
  getForms: (projectId: string, environmentId?: string) =>
    fetchApi<any[]>(`/projects/${projectId}/forms${environmentId ? `?environmentId=${environmentId}` : ''}`),
  getPublicForm: (shareId: string) =>
    fetchApi<any>(`/forms/${shareId}/public`),
  createForm: (data: any) =>
    fetchApi<any>('/forms', { method: 'POST', body: JSON.stringify(data) }),
  updateForm: (formId: string, data: any) =>
    fetchApi<any>(`/forms/${formId}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteForm: (formId: string) =>
    fetchApi<any>(`/forms/${formId}`, { method: 'DELETE' }),
  generateFormWithAi: (payload: {
    topic: string;
    audience?: string;
    goal?: string;
    questionCount?: number;
    style?: 'balanced' | 'short' | 'detailed';
    projectId?: string;
    environmentId?: string;
  }) => fetchApi<any>('/ai/generate-form', { method: 'POST', body: JSON.stringify(payload) }),

  // Responses & Response Intelligence
  getResponses: (projectId: string, params?: { environmentId?: string; formId?: string; source?: string; reviewStatus?: string; followUpStatus?: string }) => {
    const query = new URLSearchParams();
    if (params?.environmentId) query.set('environmentId', params.environmentId);
    if (params?.formId) query.set('formId', params.formId);
    if (params?.source) query.set('source', params.source);
    if (params?.reviewStatus) query.set('reviewStatus', params.reviewStatus);
    if (params?.followUpStatus && params.followUpStatus !== 'all') query.set('followUpStatus', params.followUpStatus);
    return fetchApi<any[]>(`/projects/${projectId}/responses?${query.toString()}`);
  },
  submitResponseFollowUp: (responseId: string, payload: { followUpToken: string; answer: string }) =>
    fetchApi<any>(`/responses/${responseId}/follow-up`, { method: 'POST', body: JSON.stringify(payload) }),
  skipResponseFollowUp: (responseId: string, payload: { followUpToken: string }) =>
    fetchApi<any>(`/responses/${responseId}/follow-up/skip`, { method: 'POST', body: JSON.stringify(payload) }),
  getResponseDetails: (responseId: string) =>
    fetchApi<any>(`/responses/${responseId}`),
  analyzeResponse: (responseId: string) =>
    fetchApi<any>(`/responses/${responseId}/analyze`, { method: 'POST' }),
  updateResponseStatus: (responseId: string, reviewStatus: string) =>
    fetchApi<any>(`/responses/${responseId}/status`, { method: 'PATCH', body: JSON.stringify({ reviewStatus }) }),
  submitResponse: (data: any) =>
    fetchApi<any>('/responses', { method: 'POST', body: JSON.stringify(data) }),

  // Events & Live Stream
  getEvents: (projectId: string, params?: { environmentId?: string; limit?: number; since?: string }) => {
    const query = new URLSearchParams();
    if (params?.environmentId) query.set('environmentId', params.environmentId);
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.since) query.set('since', params.since);
    return fetchApi<any[]>(`/projects/${projectId}/events?${query.toString()}`);
  },

  // Analytics
  getAnalyticsOverview: (projectId: string, environmentId: string, days = 30) =>
    fetchApi<any>(`/projects/${projectId}/analytics/overview?environmentId=${environmentId}&days=${days}`),
  getFormAnalytics: (projectId: string, formId: string, params?: { days?: number; environmentId?: string; source?: string }) => {
    const query = new URLSearchParams();
    if (params?.days) query.set('days', String(params.days));
    if (params?.environmentId) query.set('environmentId', params.environmentId);
    if (params?.source) query.set('source', params.source);
    return fetchApi<any>(`/projects/${projectId}/forms/${formId}/analytics?${query.toString()}`);
  },
  analyzeForm: (projectId: string, formId: string) =>
    fetchApi<any>(`/projects/${projectId}/forms/${formId}/analyze`, { method: 'POST' }),

  // Silent Users Intelligence
  getSilentUsersIntelligence: (
    projectId: string,
    environmentId: string,
    params?: {
      days?: number;
      minSessionSeconds?: number;
      minPageViews?: number;
      frequencyCapDays?: number;
      activeTimeoutMinutes?: number;
      website?: string;
      segment?: string;
      activeEvents?: string;
      inviteEvents?: string;
      errorEvents?: string;
    }
  ) => {
    const query = new URLSearchParams({ environmentId });
    if (params?.days) query.set('days', String(params.days));
    if (params?.minSessionSeconds !== undefined) query.set('minSessionSeconds', String(params.minSessionSeconds));
    if (params?.minPageViews !== undefined) query.set('minPageViews', String(params.minPageViews));
    if (params?.frequencyCapDays !== undefined) query.set('frequencyCapDays', String(params.frequencyCapDays));
    if (params?.activeTimeoutMinutes !== undefined) query.set('activeTimeoutMinutes', String(params.activeTimeoutMinutes));
    if (params?.website) query.set('website', params.website);
    if (params?.segment) query.set('segment', params.segment);
    if (params?.activeEvents) query.set('activeEvents', params.activeEvents);
    if (params?.inviteEvents) query.set('inviteEvents', params.inviteEvents);
    if (params?.errorEvents) query.set('errorEvents', params.errorEvents);
    return fetchApi<any>(`/projects/${projectId}/analytics/silent-users?${query.toString()}`);
  },
  analyzeSilentUsers: (projectId: string, payload: Record<string, any>) =>
    fetchApi<any>(`/projects/${projectId}/analytics/silent-users/analyze`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSilentUsersStreamUrl: (projectId: string, environmentId: string) =>
    `/api/v1/projects/${projectId}/events/stream?environmentId=${encodeURIComponent(environmentId)}`,

  // Webhooks
  getWebhooks: (projectId: string, environmentId?: string) =>
    fetchApi<any[]>(`/projects/${projectId}/webhooks${environmentId ? `?environmentId=${environmentId}` : ''}`),
  createWebhook: (projectId: string, data: { environmentId: string; name: string; url: string; secret?: string; events?: string[] }) =>
    fetchApi<any>(`/projects/${projectId}/webhooks`, { method: 'POST', body: JSON.stringify(data) }),
  testWebhook: (webhookId: string) =>
    fetchApi<any>(`/webhooks/${webhookId}/test`, { method: 'POST' }),
  getWebhookDeliveries: (webhookId: string) =>
    fetchApi<any[]>(`/webhooks/${webhookId}/deliveries`),
  deleteWebhook: (webhookId: string) =>
    fetchApi<any>(`/webhooks/${webhookId}`, { method: 'DELETE' }),

  // AI Conversational Follow-Up
  getConversationalAiStatus: () =>
    fetchApi<any>('/conversational-feedback/status'),
  getConversationalAnalytics: (secretKey: string, params?: { environmentId?: string; campaignId?: string }) => {
    const query = new URLSearchParams();
    if (params?.environmentId) query.set('environmentId', params.environmentId);
    if (params?.campaignId && params.campaignId !== 'all') query.set('campaignId', params.campaignId);
    return fetchApi<any>(`/conversational-feedback/analytics?${query.toString()}`, {
      headers: { 'X-FeedbackLab-Secret': secretKey },
    });
  },
  getConversationalList: (
    secretKey: string,
    params?: {
      environmentId?: string;
      status?: string;
      sentiment?: string;
      category?: string;
      campaignId?: string;
      search?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      page?: number;
      pageSize?: number;
    }
  ) => {
    const query = new URLSearchParams();
    if (params?.environmentId) query.set('environmentId', params.environmentId);
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    if (params?.sentiment && params.sentiment !== 'all') query.set('sentiment', params.sentiment);
    if (params?.category && params.category !== 'all') query.set('category', params.category);
    if (params?.campaignId && params.campaignId !== 'all') query.set('campaignId', params.campaignId);
    if (params?.search) query.set('search', params.search);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    return fetchApi<any>(`/conversational-feedback/conversations?${query.toString()}`, {
      headers: { 'X-FeedbackLab-Secret': secretKey },
    });
  },
  getConversationalDetails: (secretKey: string, feedbackId: string) =>
    fetchApi<any>(`/conversational-feedback/${encodeURIComponent(feedbackId)}`, {
      headers: { 'X-FeedbackLab-Secret': secretKey },
    }),
};
