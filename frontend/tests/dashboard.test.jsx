import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { DashboardPage } from '../src/pages/dashboard/DashboardPage.jsx';
import { dashboardService } from '../src/services/dashboardService.js';

function renderDashboard() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <WorkspaceContext.Provider
            value={{
              activeWorkspace: { id: 'w1', name: 'Acme Corp', role: 'owner' },
            }}
          >
            <DashboardPage />
          </WorkspaceContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('Frontend Phase 08 Main Dashboard', () => {
  it('renders honest empty states and zero counts when workspace has no data', async () => {
    const spy = vi.spyOn(dashboardService, 'getWorkspaceDashboard').mockResolvedValue({
      data: {
        overview: {
          teamsCount: 2,
          projectsCount: 0,
          myOpenTasksCount: 0,
          overdueTasksCount: 0,
          blockedTasksCount: 0,
          unreadNotificationsCount: 0,
          pendingRecommendationsCount: 0,
        },
        recentProjects: [],
        myTasks: [],
        upcomingDeadlines: [],
        recentActivity: [],
        notifications: { unreadCount: 0, recent: [] },
        projectHealthSummary: {
          statusBreakdown: { active: 0, at_risk: 0, completed: 0, planning: 0 },
          overdueTasksCount: 0,
          blockedTasksCount: 0,
        },
        aiInsights: [],
      },
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('No projects in this workspace yet')).toBeInTheDocument();
    });
    expect(screen.getByText('No open tasks assigned to you')).toBeInTheDocument();
    expect(screen.getByText('No AI insights generated yet')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('displays actual projects, tasks, deadlines, notifications, and AI insights', async () => {
    const spy = vi.spyOn(dashboardService, 'getWorkspaceDashboard').mockResolvedValue({
      data: {
        overview: {
          teamsCount: 5,
          projectsCount: 1,
          myOpenTasksCount: 1,
          overdueTasksCount: 1,
          blockedTasksCount: 0,
          unreadNotificationsCount: 1,
          pendingRecommendationsCount: 2,
        },
        recentProjects: [
          {
            id: 'p1',
            name: 'Core Migration',
            key: 'CORE',
            status: 'at_risk',
            progressPercent: 50,
            totalTasks: 4,
            completedTasks: 2,
          },
        ],
        myTasks: [
          {
            id: 't1',
            taskKey: 'CORE-12',
            title: 'Verify database indexes',
            status: 'in_progress',
            projectName: 'Core Migration',
            dueDate: new Date().toISOString(),
            isOverdue: true,
          },
        ],
        upcomingDeadlines: [
          {
            id: 't1',
            taskKey: 'CORE-12',
            title: 'Verify database indexes',
            projectName: 'Core Migration',
            dueDate: new Date().toISOString(),
            isOverdue: true,
          },
        ],
        recentActivity: [
          { id: 'a1', summary: 'Elena created project Core Migration', createdAt: new Date().toISOString() },
        ],
        notifications: {
          unreadCount: 1,
          recent: [
            { id: 'n1', title: 'Assigned CORE-12', message: 'Due soon', isRead: false },
          ],
        },
        projectHealthSummary: {
          statusBreakdown: { active: 0, at_risk: 1, completed: 0, planning: 0 },
          overdueTasksCount: 1,
          blockedTasksCount: 0,
        },
        aiInsights: [
          {
            id: 'ai1',
            insightType: 'project_health',
            healthStatus: 'at_risk',
            summary: 'One overdue milestone requires attention.',
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getAllByText('Core Migration').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getAllByText('Verify database indexes').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('One overdue milestone requires attention.')).toBeInTheDocument();
    expect(screen.getByText('Assigned CORE-12')).toBeInTheDocument();
    spy.mockRestore();
  });
});
