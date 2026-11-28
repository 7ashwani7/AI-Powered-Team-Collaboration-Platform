import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { TasksWorkspacePage } from '../src/pages/tasks/TasksWorkspacePage.jsx';
import { TaskDetailModal } from '../src/components/tasks/TaskDetailModal.jsx';
import { projectService } from '../src/services/projectService.js';
import { taskService } from '../src/services/taskService.js';
import { workspaceService } from '../src/services/workspaceService.js';

function renderTasksUI(ui) {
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

describe('Frontend Phase 10 Task Management UI', () => {
  it('switches cleanly between Kanban Board, List, and Calendar views', async () => {
    const taskSpy = vi.spyOn(taskService, 'listTasks').mockResolvedValue({
      data: {
        tasks: [
          {
            id: 't1',
            taskKey: 'CORE-1',
            title: 'Implement Kanban view',
            status: 'in_progress',
            priority: 'high',
            dueDate: new Date().toISOString(),
            project: { id: 'p1', name: 'Core', key: 'CORE' },
            assignees: [{ id: 'u1', name: 'Elena' }],
            labels: ['ui'],
            subtaskStats: { total: 2, completed: 1 },
            dependencies: { blocks: [], blockedBy: [] },
            attachments: [],
          },
        ],
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({
      data: { projects: [{ id: 'p1', name: 'Core', key: 'CORE' }] },
    });
    const memSpy = vi.spyOn(workspaceService, 'listMembers').mockResolvedValue({
      data: { members: [{ userId: 'u1', name: 'Elena' }] },
    });

    renderTasksUI(<TasksWorkspacePage />);

    await waitFor(() => {
      expect(screen.getByText('Implement Kanban view')).toBeInTheDocument();
    });

    // Switch to List View
    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('columnheader', { name: 'Key' })).toBeInTheDocument();

    // Switch to Calendar View
    fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();

    taskSpy.mockRestore();
    projSpy.mockRestore();
    memSpy.mockRestore();
  });

  it('renders TaskDetailModal with subtasks, dependencies, and comments', async () => {
    const getSpy = vi.spyOn(taskService, 'getTask').mockResolvedValue({
      data: {
        task: {
          id: 't1',
          taskKey: 'CORE-1',
          title: 'Build auth endpoint',
          description: 'JWT verify',
          status: 'blocked',
          priority: 'critical',
          labels: ['security'],
          assignees: [],
          attachments: [],
          dependencies: {
            blocks: [],
            blockedBy: [{ id: 't0', taskKey: 'CORE-0', title: 'Setup DB', status: 'in_progress' }],
          },
        },
        subtasks: [{ id: 's1', title: 'Add unit tests', isCompleted: false }],
        comments: [
          {
            id: 'c1',
            body: 'Waiting on schema merge',
            authorId: 'u1',
            author: { id: 'u1', name: 'Elena' },
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });

    renderTasksUI(
      <TaskDetailModal
        taskId="t1"
        isOpen
        onClose={vi.fn()}
        allTasks={[]}
        members={[]}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Add unit tests')).toBeInTheDocument();
    });
    expect(screen.getByText('Waiting on schema merge')).toBeInTheDocument();
    expect(screen.getByText('CORE-0')).toBeInTheDocument();
    getSpy.mockRestore();
  });
});
