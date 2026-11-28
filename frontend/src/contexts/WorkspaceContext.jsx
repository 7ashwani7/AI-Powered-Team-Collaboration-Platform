import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceContext } from '../hooks/useWorkspace.js';
import { useAuth } from '../hooks/useAuth.js';
import { configureApiClient } from '../services/apiClient.js';
import { workspaceService } from '../services/workspaceService.js';

export function WorkspaceProvider({ children }) {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [teamRoles, setTeamRoles] = useState({});
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);

  const activeWorkspaceIdRef = useRef(null);

  useEffect(() => {
    configureApiClient({
      getWorkspaceId: () => activeWorkspaceIdRef.current,
    });
  }, []);

  const fetchCurrentDetails = useCallback(async (wsId) => {
    activeWorkspaceIdRef.current = wsId;
    if (!wsId) {
      setActiveWorkspace(null);
      setTeamRoles({});
      return;
    }

    try {
      const res = await workspaceService.getCurrentWorkspace();
      setActiveWorkspace(res.data.workspace);
      setTeamRoles(res.data.workspace?.teamRoles || {});
    } catch {
      // Fallback to basic workspace entry if details fetch fails temporarily
    }
  }, []);

  const refreshWorkspaces = useCallback(async () => {
    if (!isAuthenticated) {
      activeWorkspaceIdRef.current = null;
      setWorkspaces([]);
      setActiveWorkspace(null);
      setTeamRoles({});
      return;
    }

    setLoadingWorkspaces(true);
    try {
      const res = await workspaceService.listWorkspaces();
      const list = res.data?.workspaces || [];
      setWorkspaces(list);

      const currentStillExists = list.find((w) => w.id === activeWorkspaceIdRef.current);
      const chosen =
        currentStillExists || list.find((w) => w.isLastActive) || list[0] || null;

      if (chosen) {
        activeWorkspaceIdRef.current = chosen.id;
        setActiveWorkspace(chosen);
        await fetchCurrentDetails(chosen.id);
      } else {
        activeWorkspaceIdRef.current = null;
        setActiveWorkspace(null);
        setTeamRoles({});
      }
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [fetchCurrentDetails, isAuthenticated]);

  useEffect(() => {
    if (isBootstrapping) return;
    if (isAuthenticated) {
      refreshWorkspaces();
    } else {
      activeWorkspaceIdRef.current = null;
      setWorkspaces([]);
      setActiveWorkspace(null);
      setTeamRoles({});
    }
  }, [isAuthenticated, isBootstrapping, refreshWorkspaces]);

  const switchWorkspace = useCallback(
    async (workspaceId) => {
      const res = await workspaceService.switchWorkspace(workspaceId);
      activeWorkspaceIdRef.current = workspaceId;
      setActiveWorkspace(res.data.workspace);
      setTeamRoles(res.data.teamRoles || {});
      await fetchCurrentDetails(workspaceId);
      return res.data.workspace;
    },
    [fetchCurrentDetails]
  );

  const createWorkspace = useCallback(
    async (payload) => {
      const res = await workspaceService.createWorkspace(payload);
      const created = res.data.workspace;
      activeWorkspaceIdRef.current = created.id;
      await refreshWorkspaces();
      return created;
    },
    [refreshWorkspaces]
  );

  const workspaceRole = activeWorkspace?.role || null;
  const isOwnerOrAdmin = workspaceRole === 'owner' || workspaceRole === 'admin';
  const canCreateTeam =
    isOwnerOrAdmin ||
    (workspaceRole === 'member' && Boolean(activeWorkspace?.settings?.allowMemberTeamCreation));

  const canManageTeam = useCallback(
    (teamId) => isOwnerOrAdmin || teamRoles?.[String(teamId)] === 'team_lead',
    [isOwnerOrAdmin, teamRoles]
  );

  const value = useMemo(
    () => ({
      workspaces,
      activeWorkspace,
      workspaceRole,
      teamRoles,
      loadingWorkspaces,
      isOwnerOrAdmin,
      canCreateTeam,
      canManageTeam,
      switchWorkspace,
      createWorkspace,
      refreshWorkspaces,
      refreshCurrentWorkspace: () => fetchCurrentDetails(activeWorkspaceIdRef.current),
    }),
    [
      workspaces,
      activeWorkspace,
      workspaceRole,
      teamRoles,
      loadingWorkspaces,
      isOwnerOrAdmin,
      canCreateTeam,
      canManageTeam,
      switchWorkspace,
      createWorkspace,
      refreshWorkspaces,
      fetchCurrentDetails,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
