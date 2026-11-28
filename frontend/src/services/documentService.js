import { apiRequest } from './apiClient.js';

export const documentService = {
  listFolders: (parentFolderId = null) => {
    const qs = parentFolderId ? `?parentFolderId=${encodeURIComponent(parentFolderId)}` : '';
    return apiRequest(`/folders${qs}`);
  },

  createFolder: (payload) =>
    apiRequest('/folders', {
      method: 'POST',
      body: payload,
    }),

  deleteFolder: (folderId) =>
    apiRequest(`/folders/${folderId}`, {
      method: 'DELETE',
    }),

  listDocuments: (params = {}) => {
    const query = new URLSearchParams();
    if (params.folderId) query.set('folderId', params.folderId);
    if (params.projectId) query.set('projectId', params.projectId);
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiRequest(`/documents${qs ? `?${qs}` : ''}`);
  },

  createDocument: (payload) =>
    apiRequest('/documents', {
      method: 'POST',
      body: payload,
    }),

  getDocument: (documentId) => apiRequest(`/documents/${documentId}`),

  updateDocument: (documentId, payload) =>
    apiRequest(`/documents/${documentId}`, {
      method: 'PATCH',
      body: payload,
    }),

  updatePermissions: (documentId, payload) =>
    apiRequest(`/documents/${documentId}/permissions`, {
      method: 'PUT',
      body: payload,
    }),

  restoreVersion: (documentId, versionNumber) =>
    apiRequest(`/documents/${documentId}/versions/${versionNumber}/restore`, {
      method: 'POST',
    }),

  deleteDocument: (documentId) =>
    apiRequest(`/documents/${documentId}`, {
      method: 'DELETE',
    }),
};
