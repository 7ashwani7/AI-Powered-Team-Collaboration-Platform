import { apiRequest } from './apiClient.js';

export const aiService = {
  getStatus: () => apiRequest('/ai/status'),

  listInsights: (params = {}) => {
    const query = new URLSearchParams();
    if (params.insightType) query.set('insightType', params.insightType);
    if (params.scopeId) query.set('scopeId', params.scopeId);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiRequest(`/ai/insights${qs ? `?${qs}` : ''}`);
  },

  listRecommendations: (params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiRequest(`/ai/recommendations${qs ? `?${qs}` : ''}`);
  },

  askAssistant: (payload) =>
    apiRequest('/ai/assistant', {
      method: 'POST',
      body: payload,
    }),

  analyzeProjectHealth: (projectId) =>
    apiRequest(`/ai/projects/${projectId}/health`, {
      method: 'POST',
    }),

  detectBlockers: (payload = {}) =>
    apiRequest('/ai/blockers', {
      method: 'POST',
      body: payload,
    }),

  detectRisks: () =>
    apiRequest('/ai/risks', {
      method: 'POST',
    }),

  analyzeMeeting: (meetingId) =>
    apiRequest(`/ai/meetings/${meetingId}/analyze`, {
      method: 'POST',
    }),

  analyzeDocument: (documentId, payload = { mode: 'summarize' }) =>
    apiRequest(`/ai/documents/${documentId}/analyze`, {
      method: 'POST',
      body: payload,
    }),

  reviewRecommendation: (recommendationId, payload) =>
    apiRequest(`/ai/recommendations/${recommendationId}/review`, {
      method: 'POST',
      body: payload,
    }),
};
