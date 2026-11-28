import { apiRequest } from './apiClient.js';

export const githubService = {
  getStatus: () => apiRequest('/integrations/github/status'),

  initiateConnect: () => apiRequest('/integrations/github/connect'),

  disconnect: () =>
    apiRequest('/integrations/github/disconnect', {
      method: 'DELETE',
    }),

  listRepositories: () => apiRequest('/integrations/github/repositories'),

  linkRepository: (payload) =>
    apiRequest('/integrations/github/repositories/link', {
      method: 'POST',
      body: payload,
    }),

  unlinkRepository: (fullName) =>
    apiRequest('/integrations/github/repositories/unlink', {
      method: 'POST',
      body: { fullName },
    }),

  syncRepository: (fullName) =>
    apiRequest('/integrations/github/sync', {
      method: 'POST',
      body: { fullName },
    }),

  listActivities: (params = {}) => {
    const query = new URLSearchParams();
    if (params.projectId) query.set('projectId', params.projectId);
    if (params.activityType) query.set('activityType', params.activityType);
    if (params.repoFullName) query.set('repoFullName', params.repoFullName);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiRequest(`/integrations/github/activities${qs ? `?${qs}` : ''}`);
  },

  linkActivityToTask: (activityId, taskId) =>
    apiRequest(`/integrations/github/activities/${activityId}/link-task`, {
      method: 'POST',
      body: { taskId },
    }),
};
