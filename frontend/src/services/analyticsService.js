import { apiBlobRequest, apiRequest } from './apiClient.js';

function buildAnalyticsQuery(params = {}) {
  const query = new URLSearchParams();
  if (params.days) query.set('days', String(params.days));
  if (params.projectId) query.set('projectId', params.projectId);
  if (params.teamId) query.set('teamId', params.teamId);
  if (params.format) query.set('format', params.format);
  return query.toString();
}

export const analyticsService = {
  getAnalytics: (params = {}) => {
    const qs = buildAnalyticsQuery(params);
    return apiRequest(`/analytics${qs ? `?${qs}` : ''}`);
  },

  downloadExport: (params = {}) => {
    const qs = buildAnalyticsQuery(params);
    return apiBlobRequest(`/analytics/export${qs ? `?${qs}` : ''}`);
  },
};
