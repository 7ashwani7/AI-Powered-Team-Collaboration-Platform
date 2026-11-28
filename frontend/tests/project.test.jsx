import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { ProjectsListPage } from '../src/pages/projects/ProjectsListPage.jsx';
import { ProjectDetailPage } from '../src/pages/projects/ProjectDetailPage.jsx';
import { projectService } from '../src/services/projectService.js';
import { taskService } from '../src/services/taskService.js';
import { teamService } from '../src/services/teamService.js';
import { workspaceService } from '../src/services/workspaceService.js';

function renderProjectUI(ui, initialEntries = ['/projects']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>
          <AuthContext.Provider
            value={{
              user: { id: 'u1', name: 'Elena', isEmailVerified: true },
              isAuthenticated: true,
              isBootstrapping: false,
            }}
          >
            <WorkspaceContext.Provider
              value={{
                activeWorkspace: { id: 'w1', name: 'Acme Corp', role: 'owner' },
                workspaceRole: 'owner',
              }}
            >
              {ui}
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('Frontend Phase 09 Project Management UI', () => {
  it('lists projects with progress bars and opens Create Project validation modal', async () => {
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({
      data: {
        projects: [
          {
            id: 'p1',
            name: 'Payment Gateway v2',
            key: 'PAY2',
            status: 'active',
            priority: 'high',
            assignedTeams: [{ id: 't1', name: 'Checkout', code: 'CHK' }],
            progressStats: { totalTasks: 10, completedTasks: 6, progressPercent: 60 },
          },
        ],
      },
      meta: { page: 1, totalPages: 1, total: 1 },
    });
    const teamSpy = vi.spyOn(teamService, 'listTeams').mockResolvedValue({
      data: { teams: [{ id: 't1', name: 'Checkout', code: 'CHK' }] },
    });

    renderProjectUI(<ProjectsListPage />);

    await waitFor(() => {
      expect(screen.getByText('Payment Gateway v2')).toBeInTheDocument();
    });
    expect(screen.getByText('60%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Project' }));
    expect(screen.getByRole('dialog', { name: 'Create Project' })).toBeInTheDocument();

    projSpy.mockRestore();
    teamSpy.mockRestore();
  });

  it('displays ProjectDetailPage progress, assigned teams, and activity timeline', async () => {
    const getSpy = vi.spyOn(projectService, 'getProject').mockResolvedValue({
      data: {
        project: {
          id: 'p1',
          name: 'Payment Gateway v2',
          key: 'PAY2',
          description: 'Core checkout upgrade',
          status: 'active',
          priority: 'high',
          visibility: 'team',
          assignedTeams: [{ id: 't1', name: 'Checkout', code: 'CHK' }],
          owner: { name: 'Elena' },
          progressStats: { totalTasks: 4, completedTasks: 3, progressPercent: 75 },
        },
        permissions: { canEdit: true, canArchive: true },
        activity: [
          { id: 'a1', summary: 'Elena created project Payment Gateway v2 (PAY2)', createdAt: new Date().toISOString() },
        ],
      },
    });
    const teamSpy = vi.spyOn(teamService, 'listTeams').mockResolvedValue({
      data: { teams: [{ id: 't1', name: 'Checkout', code: 'CHK' }] },
    });
    const taskSpy = vi.spyOn(taskService, 'listTasks').mockResolvedValue({
      data: { tasks: [] },
    });
    const memSpy = vi.spyOn(workspaceService, 'listMembers').mockResolvedValue({
      data: { members: [] },
    });

    renderProjectUI(
      <Routes>
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
      </Routes>,
      ['/projects/p1']
    );

    await waitFor(() => {
      expect(screen.getByText('Payment Gateway v2')).toBeInTheDocument();
    });
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('Checkout')).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Activity Timeline/i));
    expect(screen.getByText(/created project Payment Gateway v2/i)).toBeInTheDocument();

    getSpy.mockRestore();
    teamSpy.mockRestore();
    taskSpy.mockRestore();
    memSpy.mockRestore();
  });
});
