const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export class ApiClientError extends Error {
  constructor(message, { status = 500, code = 'REQUEST_FAILED', details = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessTokenGetter = () => null;
let workspaceIdGetter = () => null;

export function configureApiClient({ getAccessToken, getWorkspaceId }) {
  if (typeof getAccessToken === 'function') {
    accessTokenGetter = getAccessToken;
  }
  if (typeof getWorkspaceId === 'function') {
    workspaceIdGetter = getWorkspaceId;
  }
}

/**
 * Unified REST fetch wrapper attaching auth/workspace headers and normalizing API errors.
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, signal, skipWorkspace = false } = options;

  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const token = accessTokenGetter();
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const workspaceId = !skipWorkspace ? workspaceIdGetter() : null;
  if (workspaceId) {
    requestHeaders['X-Workspace-Id'] = workspaceId;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    credentials: 'include',
    signal,
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const err = payload?.error || {};
    throw new ApiClientError(err.message || `Request failed with status ${response.status}`, {
      status: response.status,
      code: err.code || 'HTTP_ERROR',
      details: err.details || null,
    });
  }

  return payload;
}

export const systemService = {
  getHealth: (signal) => apiRequest('/health', { signal, skipWorkspace: true }),
  getReadiness: (signal) => apiRequest('/ready', { signal, skipWorkspace: true }),
};
