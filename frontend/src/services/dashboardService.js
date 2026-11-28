import { apiRequest } from './apiClient.js';

export const dashboardService = {
  getWorkspaceDashboard: (signal) => apiRequest('/dashboard', { signal }),
};
