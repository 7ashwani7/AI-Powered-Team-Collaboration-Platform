import { apiRequest } from './apiClient.js';

export const notificationService = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    if (params.unreadOnly) query.set('unreadOnly', 'true');
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiRequest(`/notifications${qs ? `?${qs}` : ''}`);
  },

  markRead: (notificationId) =>
    apiRequest(`/notifications/${notificationId}/read`, {
      method: 'POST',
    }),

  markAllRead: () =>
    apiRequest('/notifications/mark-all-read', {
      method: 'POST',
    }),

  getPreferences: () => apiRequest('/notifications/preferences'),

  updatePreferences: (payload) =>
    apiRequest('/notifications/preferences', {
      method: 'PUT',
      body: payload,
    }),

  checkReminders: () =>
    apiRequest('/notifications/check-reminders', {
      method: 'POST',
    }),
};
