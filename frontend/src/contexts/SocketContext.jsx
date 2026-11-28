import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { SocketContext } from '../hooks/useSocket.js';
import { useAuth } from '../hooks/useAuth.js';
import { useWorkspace } from '../hooks/useWorkspace.js';

function resolveSocketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL;
  }
  if (import.meta.env.VITE_API_BASE_URL) {
    try {
      return new URL(import.meta.env.VITE_API_BASE_URL).origin;
    } catch {
      return 'http://localhost:5000';
    }
  }
  return 'http://localhost:5000';
}

export function SocketProvider({ children }) {
  const { isAuthenticated, accessToken } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !accessToken || import.meta.env.MODE === 'test') {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const client = io(resolveSocketUrl(), {
      auth: { token: accessToken },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);

    client.on('connect', handleConnect);
    client.on('disconnect', handleDisconnect);
    setSocket(client);

    return () => {
      client.off('connect', handleConnect);
      client.off('disconnect', handleDisconnect);
      client.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [isAuthenticated, accessToken]);

  useEffect(() => {
    if (!socket || !connected || !activeWorkspace?.id) return;
    socket.emit('workspace:subscribe', activeWorkspace.id);
  }, [socket, connected, activeWorkspace?.id]);

  const subscribeProject = useCallback(
    (projectId) => {
      if (!socket || !projectId) return () => {};
      socket.emit('project:subscribe', projectId);
      return () => {
        socket.emit('project:unsubscribe', projectId);
      };
    },
    [socket]
  );

  const value = useMemo(
    () => ({
      socket,
      connected,
      subscribeProject,
    }),
    [socket, connected, subscribeProject]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
