import { apiRequest } from './apiClient.js';

export const authService = {
  register: (payload) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  login: (payload) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: payload,
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  refresh: () =>
    apiRequest('/auth/refresh', {
      method: 'POST',
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  logout: () =>
    apiRequest('/auth/logout', {
      method: 'POST',
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  verifyEmail: (token) =>
    apiRequest('/auth/verify-email', {
      method: 'POST',
      body: { token },
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  resendVerification: () =>
    apiRequest('/auth/resend-verification', {
      method: 'POST',
      skipWorkspace: true,
    }),

  forgotPassword: (email) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  resetPassword: ({ token, newPassword }) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
      skipWorkspace: true,
      skipAuthRefresh: true,
    }),

  getMe: () => apiRequest('/auth/me', { skipWorkspace: true }),

  updateMe: (payload) =>
    apiRequest('/auth/me', {
      method: 'PATCH',
      body: payload,
      skipWorkspace: true,
    }),

  changePassword: (payload) =>
    apiRequest('/auth/change-password', {
      method: 'POST',
      body: payload,
      skipWorkspace: true,
    }),

  getSessions: () => apiRequest('/auth/sessions', { skipWorkspace: true }),

  revokeSession: (sessionId) =>
    apiRequest(`/auth/sessions/${sessionId}`, {
      method: 'DELETE',
      skipWorkspace: true,
    }),

  revokeOtherSessions: () =>
    apiRequest('/auth/sessions', {
      method: 'DELETE',
      skipWorkspace: true,
    }),
};
