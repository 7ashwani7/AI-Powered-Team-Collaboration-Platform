import { apiRequest } from './apiClient.js';

export const meetingService = {
  listMeetings: (params = {}) => {
    const query = new URLSearchParams();
    if (params.timeframe) query.set('timeframe', params.timeframe);
    if (params.projectId) query.set('projectId', params.projectId);
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiRequest(`/meetings${qs ? `?${qs}` : ''}`);
  },

  createMeeting: (payload) =>
    apiRequest('/meetings', {
      method: 'POST',
      body: payload,
    }),

  getMeeting: (meetingId) => apiRequest(`/meetings/${meetingId}`),

  updateMeeting: (meetingId, payload) =>
    apiRequest(`/meetings/${meetingId}`, {
      method: 'PATCH',
      body: payload,
    }),

  updateRsvp: (meetingId, payload) =>
    apiRequest(`/meetings/${meetingId}/rsvp`, {
      method: 'PATCH',
      body: payload,
    }),

  updateNotes: (meetingId, payload) =>
    apiRequest(`/meetings/${meetingId}/notes`, {
      method: 'PUT',
      body: payload,
    }),

  addActionItem: (meetingId, payload) =>
    apiRequest(`/meetings/${meetingId}/action-items`, {
      method: 'POST',
      body: payload,
    }),

  updateActionItem: (meetingId, itemId, payload) =>
    apiRequest(`/meetings/${meetingId}/action-items/${itemId}`, {
      method: 'PATCH',
      body: payload,
    }),

  convertActionItem: (meetingId, itemId, payload = {}) =>
    apiRequest(`/meetings/${meetingId}/action-items/${itemId}/convert`, {
      method: 'POST',
      body: payload,
    }),
};
