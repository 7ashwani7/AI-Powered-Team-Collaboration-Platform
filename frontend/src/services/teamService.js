import { apiRequest } from './apiClient.js';

export const teamService = {
  listTeams: (params = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.search) query.set('search', params.search);
    if (params.department) query.set('department', params.department);
    if (params.archived) query.set('archived', 'true');
    const qs = query.toString();
    return apiRequest(`/teams${qs ? `?${qs}` : ''}`);
  },

  createTeam: (payload) =>
    apiRequest('/teams', {
      method: 'POST',
      body: payload,
    }),

  getTeamOverview: (teamId) => apiRequest(`/teams/${teamId}`),

  updateTeam: (teamId, payload) =>
    apiRequest(`/teams/${teamId}`, {
      method: 'PATCH',
      body: payload,
    }),

  addMember: (teamId, payload) =>
    apiRequest(`/teams/${teamId}/members`, {
      method: 'POST',
      body: payload,
    }),

  updateMemberRole: (teamId, userId, role) =>
    apiRequest(`/teams/${teamId}/members/${userId}`, {
      method: 'PATCH',
      body: { role },
    }),

  removeMember: (teamId, userId) =>
    apiRequest(`/teams/${teamId}/members/${userId}`, {
      method: 'DELETE',
    }),
};
