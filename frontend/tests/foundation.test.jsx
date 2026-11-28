import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { Button, EmptyState, ThemeSwitcher } from '../src/components/ui/index.js';
import { AppShellLayout } from '../src/layouts/AppShellLayout.jsx';

const mockAuthValue = {
  user: {
    id: 'u1',
    name: 'Elena Vance',
    email: 'elena@enterprise.test',
    isEmailVerified: true,
    preferences: { theme: 'system' },
  },
  sessionId: 's1',
  isAuthenticated: true,
  isBootstrapping: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
  updateUserState: vi.fn(),
  setAccessToken: vi.fn(),
};

const mockWorkspaceValue = {
  workspaces: [{ id: 'w1', name: 'Acme Corp', role: 'owner' }],
  activeWorkspace: { id: 'w1', name: 'Acme Corp', role: 'owner', settings: {} },
  workspaceRole: 'owner',
  teamRoles: {},
  loadingWorkspaces: false,
  isOwnerOrAdmin: true,
  canCreateTeam: true,
  canManageTeam: () => true,
  switchWorkspace: vi.fn(),
  createWorkspace: vi.fn(),
  refreshWorkspaces: vi.fn(),
  refreshCurrentWorkspace: vi.fn(),
};

describe('Frontend Phase 05 Foundation', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('toggles Light and Dark theme and persists preference in localStorage', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    );

    const toggleBtn = screen.getByRole('button', { name: /switch to dark mode/i });
    fireEvent.click(toggleBtn);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme_preference')).toBe('dark');

    const switchBackBtn = screen.getByRole('button', { name: /switch to light mode/i });
    fireEvent.click(switchBackBtn);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme_preference')).toBe('light');
  });

  it('renders rectangular Button with rounded-md and handles loading state', () => {
    render(
      <Button variant="primary" loading>
        Submit
      </Button>
    );

    const btn = screen.getByRole('button', { name: /submit/i });
    expect(btn).toBeDisabled();
    expect(btn.className).toContain('rounded-md');
    expect(btn.className).not.toContain('rounded-full');
  });

  it('renders EmptyState with honest copy and actionable button', () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        title="No teams found"
        description="Create your first team to begin organizing projects."
        actionLabel="Create Team"
        onAction={onAction}
      />
    );

    expect(screen.getByText('No teams found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create Team' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders AppShellLayout navigation and toggles sidebar collapse', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthContext.Provider value={mockAuthValue}>
              <WorkspaceContext.Provider value={mockWorkspaceValue}>
                <AppShellLayout pageTitle="Foundation Shell">
                  <div>Main Workspace Content</div>
                </AppShellLayout>
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText('Acme Corp').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Main Workspace Content')).toBeInTheDocument();

    const collapseBtn = screen.getByRole('button', { name: /collapse sidebar/i });
    fireEvent.click(collapseBtn);
    expect(screen.getByRole('button', { name: /expand sidebar/i })).toBeInTheDocument();
  });
});
