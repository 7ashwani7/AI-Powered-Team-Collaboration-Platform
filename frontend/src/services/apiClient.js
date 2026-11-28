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
let refreshHandler = null;
let pendingRefreshPromise = null;

export function configureApiClient({ getAccessToken, getWorkspaceId, onRefreshSession }) {
  if (typeof getAccessToken === 'function') {
    accessTokenGetter = getAccessToken;
  }
  if (typeof getWorkspaceId === 'function') {
    workspaceIdGetter = getWorkspaceId;
  }
  if (typeof onRefreshSession === 'function') {
    refreshHandler = onRefreshSession;
  }
}

async function performSingleFlightRefresh() {
  if (!refreshHandler) return null;
  if (!pendingRefreshPromise) {
    pendingRefreshPromise = Promise.resolve()
      .then(() => refreshHandler())
      .finally(() => {
        pendingRefreshPromise = null;
      });
  }
  return pendingRefreshPromise;
}

/**
 * Unified REST fetch wrapper attaching auth/workspace headers, performing single-flight
 * token refresh on 401 expiration, and normalizing structured API errors.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    signal,
    skipWorkspace = false,
    skipAuthRefresh = false,
  } = options;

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

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    refreshHandler &&
    payload?.error?.code === 'TOKEN_EXPIRED'
  ) {
    const renewedToken = await performSingleFlightRefresh();
    if (renewedToken) {
      return apiRequest(path, {
        ...options,
        skipAuthRefresh: true,
      });
    }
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
  getHealth: (signal) => apiRequest('/health', { signal, skipWorkspace: true, skipAuthRefresh: true }),
  getReadiness: (signal) =>
    apiRequest('/ready', { signal, skipWorkspace: true, skipAuthRefresh: true }),
};

export async function apiBlobRequest(path) {
  const headers = {};
  const token = accessTokenGetter();
  if (token) headers.Authorization = `Bearer ${token}`;
  const workspaceId = workspaceIdGetter();
  if (workspaceId) headers['X-Workspace-Id'] = workspaceId;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    throw new ApiClientError(`Download failed with status ${response.status}`, {
      status: response.status,
    });
  }
  return response.blob();
}
