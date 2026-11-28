import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';
import { configureApiClient } from '../services/apiClient.js';
import { authService } from '../services/authService.js';

/**
 * Manages authenticated user identity, in-memory accessToken, and cookie-backed session refresh.
 */
export function AuthProvider({ children }) {
  const { setTheme } = useTheme();
  const [user, setUser] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [accessToken, setAccessTokenState] = useState(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const accessTokenRef = useRef(null);

  const applyAuthSession = useCallback(
    (data) => {
      const nextToken = data?.accessToken || null;
      accessTokenRef.current = nextToken;
      setAccessTokenState(nextToken);
      setUser(data?.user || null);
      setSessionId(data?.sessionId || null);
      if (data?.user?.preferences?.theme) {
        let localPref = null;
        try {
          localPref = localStorage.getItem('theme_preference');
        } catch {
          localPref = null;
        }
        if (!localPref || data.user.preferences.theme !== 'system') {
          setTheme(data.user.preferences.theme);
        }
      }
    },
    [setTheme]
  );

  const clearAuthSession = useCallback(() => {
    accessTokenRef.current = null;
    setAccessTokenState(null);
    setUser(null);
    setSessionId(null);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await authService.refresh();
      applyAuthSession(res.data);
      return res.data?.accessToken || null;
    } catch {
      clearAuthSession();
      return null;
    }
  }, [applyAuthSession, clearAuthSession]);

  useEffect(() => {
    configureApiClient({
      getAccessToken: () => accessTokenRef.current,
      onRefreshSession: refreshSession,
    });
  }, [refreshSession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authService.refresh();
        if (active) {
          applyAuthSession(res.data);
        }
      } catch {
        if (active) {
          clearAuthSession();
        }
      } finally {
        if (active) {
          setIsBootstrapping(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [applyAuthSession, clearAuthSession]);

  const login = useCallback(
    async (credentials) => {
      const res = await authService.login(credentials);
      applyAuthSession(res.data);
      return res.data.user;
    },
    [applyAuthSession]
  );

  const register = useCallback(
    async (payload) => {
      const res = await authService.register(payload);
      applyAuthSession(res.data);
      return res.data.user;
    },
    [applyAuthSession]
  );

  const logout = useCallback(async () => {
    try {
      if (accessTokenRef.current) {
        await authService.logout();
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      clearAuthSession();
    }
  }, [clearAuthSession]);

  const updateUserState = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const setAccessToken = useCallback((nextToken) => {
    accessTokenRef.current = nextToken;
    setAccessTokenState(nextToken || null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      sessionId,
      accessToken,
      isAuthenticated: Boolean(user),
      isBootstrapping,
      login,
      register,
      logout,
      refreshSession,
      updateUserState,
      setAccessToken,
    }),
    [
      user,
      sessionId,
      accessToken,
      isBootstrapping,
      login,
      register,
      logout,
      refreshSession,
      updateUserState,
      setAccessToken,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
