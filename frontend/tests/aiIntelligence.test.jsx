import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { AIAssistantPage } from '../src/pages/ai/AIAssistantPage.jsx';
import { AIRecommendationsPage } from '../src/pages/ai/AIRecommendationsPage.jsx';
import { aiService } from '../src/services/aiService.js';
import { projectService } from '../src/services/projectService.js';

function renderWithProviders(ui) {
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
              {ui}
            </WorkspaceContext.Provider>
          </AuthContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('Frontend Phase 15 AI Intelligence & Approval UI', () => {
  it('displays engine status, runs Workspace Assistant queries, and renders insights', async () => {
    const statusSpy = vi.spyOn(aiService, 'getStatus').mockResolvedValue({
      data: {
        provider: 'disabled',
        model: 'deterministic-analyzer',
        configured: false,
        dailyTokenLimit: 250000,
        usage: { usedTokens: 0 },
      },
    });
    const insightsSpy = vi.spyOn(aiService, 'listInsights').mockResolvedValue({
      data: { insights: [] },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({
      data: { projects: [{ id: 'p1', key: 'CORE', name: 'Core API' }] },
    });
    const askSpy = vi.spyOn(aiService, 'askAssistant').mockResolvedValue({
      data: {
        insight: {
          id: 'ins1',
          insightType: 'workspace_assistant',
          healthStatus: 'at_risk',
          summary: 'CORE has 2 overdue deliverables requiring review.',
          findings: [
            {
              category: 'project_status',
              severity: 'high',
              title: 'CORE: Core API',
              explanation: '2 tasks are overdue.',
            },
          ],
          providerMeta: { isFallback: true, provider: 'disabled' },
          createdAt: new Date().toISOString(),
        },
      },
    });

    renderWithProviders(<AIAssistantPage />);

    await waitFor(() => expect(screen.getByText(/Fallback Mode Ready/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Question/i), {
      target: { value: 'Which tasks need review?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Analyze Workspace/i }));

    await waitFor(() => {
      expect(askSpy).toHaveBeenCalledWith({
        question: 'Which tasks need review?',
        projectId: null,
      });
    });

    expect(
      screen.getByText('CORE has 2 overdue deliverables requiring review.')
    ).toBeInTheDocument();

    statusSpy.mockRestore();
    insightsSpy.mockRestore();
    projSpy.mockRestore();
    askSpy.mockRestore();
  });

  it('requires explicit confirmation checkbox before approving AI recommendations', async () => {
    const listSpy = vi.spyOn(aiService, 'listRecommendations').mockResolvedValue({
      data: {
        recommendations: [
          {
            id: 'rec1',
            actionType: 'update_task_priority',
            title: 'Escalate CORE-4 priority to High',
            rationale: 'Task is blocked for 5 days.',
            targetEntityType: 'task',
            targetEntityId: 't4',
            proposedPayload: { priority: 'high' },
            status: 'pending',
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({
      data: { projects: [] },
    });
    const reviewSpy = vi.spyOn(aiService, 'reviewRecommendation').mockResolvedValue({
      data: { recommendation: { id: 'rec1', status: 'executed' } },
    });

    renderWithProviders(<AIRecommendationsPage />);

    await waitFor(() =>
      expect(screen.getByText('Escalate CORE-4 priority to High')).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: /Approve & Execute/i }));

    const executeBtn = screen.getByRole('button', { name: /Execute Approved Action/i });
    expect(executeBtn).toBeDisabled();

    fireEvent.click(
      screen.getByLabelText(/I confirm applying this AI-proposed change/i)
    );
    expect(executeBtn).not.toBeDisabled();

    fireEvent.click(executeBtn);
    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith(
        'rec1',
        expect.objectContaining({ decision: 'approve', confirm: true })
      );
    });

    listSpy.mockRestore();
    projSpy.mockRestore();
    reviewSpy.mockRestore();
  });
});
