import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { WorkspaceSwitcher } from '../src/components/workspace/WorkspaceSwitcher.jsx';
import { TeamsDirectoryPage } from '../src/pages/teams/TeamsDirectoryPage.jsx';
import { WorkspaceSettingsPage } from '../src/pages/workspace/WorkspaceSettingsPage.jsx';
import { teamService } from '../src/services/teamService.js';
import { workspaceService } from '../src/services/workspaceService.js';

function renderWorkspaceUI(ui, { role = 'owner', switchMock = vi.fn() } = {}) {
  const authValue = {
    user: { id: 'u1', name: 'Elena Vance', email: 'elena@corp.test', isEmailVerified: true },
    isAuthenticated: true,
    isBootstrapping: false,
  };

  const wsValue = {
    workspaces: [
      { id: 'w1', name: 'Acme Corp', role },
      { id: 'w2', name: 'Beta Org', role: 'member' },
    ],
    activeWorkspace: {
      id: 'w1',
      name: 'Acme Corp',
      description: 'Unified org',
      role,
      settings: { allowMemberTeamCreation: true, overloadTaskThreshold: 10 },
    },
    workspaceRole: role,
    teamRoles: {},
    loadingWorkspaces: false,
    isOwnerOrAdmin: role === 'owner' || role === 'admin',
    canCreateTeam: role !== 'guest',
    canManageTeam: () => role === 'owner' || role === 'admin',
    switchWorkspace: switchMock,
    createWorkspace: vi.fn(),
    refreshWorkspaces: vi.fn(),
  };

  return render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthContext.Provider value={authValue}>
            <WorkspaceContext.Provider value={wsValue}>{ui}</WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('Frontend Phase 07 Workspace & Teams UI', () => {
  it('switches workspaces via WorkspaceSwitcher', async () => {
    const switchMock = vi.fn().mockResolvedValue({ id: 'w2', name: 'Beta Org' });
    renderWorkspaceUI(<WorkspaceSwitcher />, { switchMock });

    fireEvent.click(screen.getByRole('button', { name: /switch workspace/i }));
    fireEvent.click(screen.getByText('Beta Org'));

    await waitFor(() => {
      expect(switchMock).toHaveBeenCalledWith('w2');
    });
  });

  it('loads paginated teams directory and validates Create Team modal', async () => {
    const spy = vi.spyOn(teamService, 'listTeams').mockResolvedValue({
      data: {
        teams: [
          {
            id: 't1',
            name: 'Checkout Core',
            code: 'CHK_CORE',
            department: 'Payments',
            description: 'Payment processing squad',
            memberCount: 8,
          },
        ],
        departments: ['Payments', 'Platform'],
      },
      meta: { page: 1, limit: 24, total: 500, totalPages: 21, hasNext: true, hasPrev: false },
    });

    renderWorkspaceUI(<TeamsDirectoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Checkout Core')).toBeInTheDocument();
    });
    expect(screen.getByText('(500 total)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Team' }));
    expect(screen.getByRole('dialog', { name: 'Create Team' })).toBeInTheDocument();
    spy.mockRestore();
  });

  it('restricts WorkspaceSettingsPage to owners/admins and renders members for owner', async () => {
    renderWorkspaceUI(<WorkspaceSettingsPage />, { role: 'member' });
    expect(screen.getByText('Administrator access required')).toBeInTheDocument();

    const membersSpy = vi.spyOn(workspaceService, 'listMembers').mockResolvedValue({
      data: {
        members: [
          { userId: 'u1', name: 'Elena Vance', email: 'elena@corp.test', role: 'owner' },
        ],
      },
      meta: { page: 1, totalPages: 1, total: 1 },
    });
    const invitesSpy = vi.spyOn(workspaceService, 'listInvitations').mockResolvedValue({
      data: { invitations: [] },
    });

    renderWorkspaceUI(<WorkspaceSettingsPage />, { role: 'owner' });

    await waitFor(() => {
      expect(screen.getByText('Workspace Members (1)')).toBeInTheDocument();
    });
    expect(screen.getByText('Elena Vance')).toBeInTheDocument();

    membersSpy.mockRestore();
    invitesSpy.mockRestore();
  });
});
