import { apiRequest } from './apiClient.js';

export const workspaceService = {
  listWorkspaces: () => apiRequest('/workspaces', { skipWorkspace: true }),

  createWorkspace: (payload) =>
    apiRequest('/workspaces', {
      method: 'POST',
      body: payload,
      skipWorkspace: true,
    }),

  switchWorkspace: (workspaceId) =>
    apiRequest(`/workspaces/${workspaceId}/switch`, {
      method: 'POST',
      skipWorkspace: true,
    }),

  acceptInvitation: (token) =>
    apiRequest('/workspaces/invitations/accept', {
      method: 'POST',
      body: { token },
      skipWorkspace: true,
    }),

  getCurrentWorkspace: () => apiRequest('/workspaces/current'),

  updateCurrentWorkspace: (payload) =>
    apiRequest('/workspaces/current', {
      method: 'PATCH',
      body: payload,
    }),

  listMembers: (params = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.search) query.set('search', params.search);
    if (params.role) query.set('role', params.role);
    const qs = query.toString();
    return apiRequest(`/workspaces/current/members${qs ? `?${qs}` : ''}`);
  },

  updateMember: (userId, payload) =>
    apiRequest(`/workspaces/current/members/${userId}`, {
      method: 'PATCH',
      body: payload,
    }),

  removeMember: (userId) =>
    apiRequest(`/workspaces/current/members/${userId}`, {
      method: 'DELETE',
    }),

  listInvitations: () => apiRequest('/workspaces/current/invitations'),

  inviteMember: (payload) =>
    apiRequest('/workspaces/current/invitations', {
      method: 'POST',
      body: payload,
    }),

  revokeInvitation: (invitationId) =>
    apiRequest(`/workspaces/current/invitations/${invitationId}`, {
      method: 'DELETE',
    }),
};
