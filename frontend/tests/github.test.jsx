import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { CodeActivityPage } from '../src/pages/github/CodeActivityPage.jsx';
import { githubService } from '../src/services/githubService.js';
import { projectService } from '../src/services/projectService.js';
import { taskService } from '../src/services/taskService.js';

function renderCodeUI() {
  return render(
    <MemoryRouter>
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
                isOwnerOrAdmin: true,
              }}
            >
              <CodeActivityPage />
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('Frontend Phase 13 Code Activity & GitHub UI', () => {
  it('displays revoked GitHub permission warning and synced commit/PR entries', async () => {
    const statusSpy = vi.spyOn(githubService, 'getStatus').mockResolvedValue({
      data: {
        connected: false,
        oauthConfigured: true,
        status: 'revoked',
        externalUsername: 'octocat-admin',
        lastError: 'GitHub access token was revoked',
        linkedRepositories: [{ fullName: 'acme/core-api', project: { id: 'p1', key: 'CORE' } }],
      },
    });
    const actSpy = vi.spyOn(githubService, 'listActivities').mockResolvedValue({
      data: {
        activities: [
          {
            id: 'a1',
            activityType: 'pull_request',
            title: 'PR for CORE-1',
            url: 'https://github.com/acme/core-api/pull/42',
            repoFullName: 'acme/core-api',
            authorUsername: 'dev2',
            prState: 'open',
            prNumber: 42,
            linkedTasks: [{ id: 't1', taskKey: 'CORE-1' }],
            occurredAt: new Date().toISOString(),
          },
        ],
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({ data: { projects: [] } });
    const taskSpy = vi.spyOn(taskService, 'listTasks').mockResolvedValue({ data: { tasks: [] } });

    renderCodeUI();

    await waitFor(() => {
      expect(screen.getByText('GitHub permissions were revoked')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Reconnect GitHub' })).toBeInTheDocument();
    expect(screen.getByText('PR for CORE-1')).toBeInTheDocument();
    expect(screen.getByText('CORE-1')).toBeInTheDocument();

    statusSpy.mockRestore();
    actSpy.mockRestore();
    projSpy.mockRestore();
    taskSpy.mockRestore();
  });
});
