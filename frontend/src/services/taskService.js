import { apiBlobRequest, apiRequest } from './apiClient.js';

export const taskService = {
  listTasks: (params = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.projectId) query.set('projectId', params.projectId);
    if (params.status) query.set('status', params.status);
    if (params.priority) query.set('priority', params.priority);
    if (params.assigneeId) query.set('assigneeId', params.assigneeId);
    if (params.label) query.set('label', params.label);
    if (params.blockedOnly) query.set('blockedOnly', 'true');
    if (params.dueFrom) query.set('dueFrom', params.dueFrom);
    if (params.dueTo) query.set('dueTo', params.dueTo);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest(`/tasks${qs ? `?${qs}` : ''}`);
  },

  createTask: (payload) =>
    apiRequest('/tasks', {
      method: 'POST',
      body: payload,
    }),

  getTask: (taskId) => apiRequest(`/tasks/${taskId}`),

  updateTask: (taskId, payload) =>
    apiRequest(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: payload,
    }),

  deleteTask: (taskId) =>
    apiRequest(`/tasks/${taskId}`, {
      method: 'DELETE',
    }),

  createSubtask: (taskId, payload) =>
    apiRequest(`/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: payload,
    }),

  updateSubtask: (taskId, subtaskId, payload) =>
    apiRequest(`/tasks/${taskId}/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: payload,
    }),

  deleteSubtask: (taskId, subtaskId) =>
    apiRequest(`/tasks/${taskId}/subtasks/${subtaskId}`, {
      method: 'DELETE',
    }),

  addDependency: (taskId, payload) =>
    apiRequest(`/tasks/${taskId}/dependencies`, {
      method: 'POST',
      body: payload,
    }),

  removeDependency: (taskId, targetTaskId) =>
    apiRequest(`/tasks/${taskId}/dependencies/${targetTaskId}`, {
      method: 'DELETE',
    }),

  addComment: (taskId, payload) =>
    apiRequest(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: payload,
    }),

  updateComment: (taskId, commentId, body) =>
    apiRequest(`/tasks/${taskId}/comments/${commentId}`, {
      method: 'PATCH',
      body: { body },
    }),

  deleteComment: (taskId, commentId) =>
    apiRequest(`/tasks/${taskId}/comments/${commentId}`, {
      method: 'DELETE',
    }),

  uploadAttachment: (taskId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest(`/tasks/${taskId}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  deleteAttachment: (taskId, attachmentId) =>
    apiRequest(`/tasks/${taskId}/attachments/${attachmentId}`, {
      method: 'DELETE',
    }),

  downloadAttachment: (taskId, attachmentId) =>
    apiBlobRequest(`/tasks/${taskId}/attachments/${attachmentId}`),
};
