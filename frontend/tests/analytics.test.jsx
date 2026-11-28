import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { AnalyticsPage } from '../src/pages/analytics/AnalyticsPage.jsx';
import { analyticsService } from '../src/services/analyticsService.js';
import { projectService } from '../src/services/projectService.js';
import { teamService } from '../src/services/teamService.js';

describe('Frontend Phase 16 Analytics & Reporting UI', () => {
  it('renders live workspace KPIs, project matrix, and exports CSV report', async () => {
    const anaSpy = vi.spyOn(analyticsService, 'getAnalytics').mockResolvedValue({
      data: {
        analytics: {
          summary: {
            totalProjects: 2,
            activeProjects: 1,
            atRiskProjects: 1,
            completedProjects: 0,
            totalTasks: 10,
            completedTasks: 6,
            overdueTasks: 2,
            blockedTasks: 1,
            completionRatePercent: 60,
            onTimeRatePercent: null,
          },
          projectProgress: [
            {
              id: 'p1',
              key: 'CORE',
              name: 'Core Platform',
              status: 'active',
              priority: 'high',
              totalTasks: 10,
              completedTasks: 6,
              overdueTasks: 2,
              blockedTasks: 1,
              progressPercent: 60,
            },
          ],
          taskByStatus: [{ status: 'done', label: 'Done', count: 6 }],
          deadlinePerformance: [{ label: 'Overdue (Open)', count: 2 }],
          memberWorkload: [{ userId: 'u1', name: 'Elena', openTasks: 4, overdueTasks: 2, completedTasks: 6 }],
          trends: [
            { date: '2026-11-27', createdTasks: 3, completedTasks: 2, workspaceEvents: 5, codeEvents: 1 },
          ],
        },
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({
      data: { projects: [{ id: 'p1', key: 'CORE', name: 'Core Platform' }] },
    });
    const teamSpy = vi.spyOn(teamService, 'listTeams').mockResolvedValue({
      data: { teams: [] },
    });
    const exportSpy = vi
      .spyOn(analyticsService, 'downloadExport')
      .mockResolvedValue(new Blob(['Project Key,Project Name\nCORE,Core Platform'], { type: 'text/csv' }));

    const origCreateUrl = URL.createObjectURL;
    const origRevokeUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-csv');
    URL.revokeObjectURL = vi.fn();

    render(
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
                <AnalyticsPage />
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Core Platform')).toBeInTheDocument());
    expect(screen.getAllByText('60%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('N/A')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith(expect.objectContaining({ format: 'csv' }));
    });

    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
    anaSpy.mockRestore();
    projSpy.mockRestore();
    teamSpy.mockRestore();
    exportSpy.mockRestore();
  });
});
