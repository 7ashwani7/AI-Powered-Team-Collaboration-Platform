import { apiRequest } from './apiClient.js';

export const projectService = {
  listProjects: (params = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.search) query.set('search', params.search);
    if (params.status) query.set('status', params.status);
    if (params.priority) query.set('priority', params.priority);
    if (params.teamId) query.set('teamId', params.teamId);
    const qs = query.toString();
    return apiRequest(`/projects${qs ? `?${qs}` : ''}`);
  },

  createProject: (payload) =>
    apiRequest('/projects', {
      method: 'POST',
      body: payload,
    }),

  getProject: (projectId) => apiRequest(`/projects/${projectId}`),

  updateProject: (projectId, payload) =>
    apiRequest(`/projects/${projectId}`, {
      method: 'PATCH',
      body: payload,
    }),

  assignTeams: (projectId, assignedTeams) =>
    apiRequest(`/projects/${projectId}/teams`, {
      method: 'PUT',
      body: { assignedTeams },
    }),

  archiveProject: (projectId) =>
    apiRequest(`/projects/${projectId}/archive`, {
      method: 'POST',
    }),

  restoreProject: (projectId) =>
    apiRequest(`/projects/${projectId}/restore`, {
      method: 'POST',
    }),
};
