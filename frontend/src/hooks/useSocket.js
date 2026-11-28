import { createContext, useContext } from 'react';

export const SocketContext = createContext({
  socket: null,
  connected: false,
  subscribeProject: () => () => {},
});

export function useSocket() {
  return useContext(SocketContext);
}
