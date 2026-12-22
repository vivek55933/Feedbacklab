const API_BASE = '/api/v1';

export async function fetchApi<T = any>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });
  } catch (netErr: any) {
    throw new Error(`Cannot reach API server at http://localhost:4000. Ensure the backend server is running (${netErr?.message || 'Network error'}).`);
  }

  // Handle Vite proxy 502/504 when backend API is not running
  if (res.status === 502 || res.status === 504) {
    throw new Error(`API server is not running on http://localhost:4000 (${res.status} ${res.statusText}). Run 'npm run dev:api' to start it.`);
  }

  let text = '';
  try {
    text = await res.text();
  } catch (textErr: any) {
    throw new Error(`Failed to read response from API (${textErr?.message})`);
  }

  if (!text || text.trim() === '') {
    if (!res.ok) {
      throw new Error(`API request failed with status ${res.status} (${res.statusText || 'Offline'}). Ensure backend is running.`);
    }
    return {} as T;
  }

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`API server returned non-JSON response (${res.status} ${res.statusText}). Check backend API logs.`);
  }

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
  getResponses: (projectId: string, params?: { environmentId?: string; formId?: string; source?: string; reviewStatus?: string }) => {
    const query = new URLSearchParams();
    if (params?.environmentId) query.set('environmentId', params.environmentId);
    if (params?.formId) query.set('formId', params.formId);
    if (params?.source) query.set('source', params.source);
    if (params?.reviewStatus) query.set('reviewStatus', params.reviewStatus);
    return fetchApi<any[]>(`/projects/${projectId}/responses?${query.toString()}`);
  },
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
};
