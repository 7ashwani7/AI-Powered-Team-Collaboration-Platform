import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { MeetingsPage } from '../src/pages/meetings/MeetingsPage.jsx';
import { MeetingDetailPage } from '../src/pages/meetings/MeetingDetailPage.jsx';
import { meetingService } from '../src/services/meetingService.js';
import { projectService } from '../src/services/projectService.js';
import { teamService } from '../src/services/teamService.js';
import { workspaceService } from '../src/services/workspaceService.js';

function renderMeetingsUI(ui, initialEntries = ['/meetings']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>
          <AuthContext.Provider
            value={{
              user: { id: 'u1', name: 'Priya', isEmailVerified: true },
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

describe('Frontend Phase 11 Meeting Management UI', () => {
  it('renders MeetingsPage and opens Schedule Meeting modal', async () => {
    const meetSpy = vi.spyOn(meetingService, 'listMeetings').mockResolvedValue({
      data: {
        meetings: [
          {
            id: 'm1',
            title: 'Sprint Planning',
            scheduledAt: new Date().toISOString(),
            durationMinutes: 45,
            status: 'scheduled',
            participants: [{ userId: 'u1', name: 'Priya' }],
            project: { id: 'p1', key: 'REL4', name: 'Release Q4' },
          },
        ],
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({ data: { projects: [] } });
    const teamSpy = vi.spyOn(teamService, 'listTeams').mockResolvedValue({ data: { teams: [] } });
    const memSpy = vi.spyOn(workspaceService, 'listMembers').mockResolvedValue({ data: { members: [] } });

    renderMeetingsUI(<MeetingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Sprint Planning')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Schedule Meeting' }));
    expect(screen.getByRole('dialog', { name: 'Schedule Meeting' })).toBeInTheDocument();

    meetSpy.mockRestore();
    projSpy.mockRestore();
    teamSpy.mockRestore();
    memSpy.mockRestore();
  });

  it('displays MeetingDetailPage notes, agenda, and action item conversion button', async () => {
    const getSpy = vi.spyOn(meetingService, 'getMeeting').mockResolvedValue({
      data: {
        meeting: {
          id: 'm1',
          title: 'Architecture Review',
          scheduledAt: new Date().toISOString(),
          durationMinutes: 30,
          status: 'scheduled',
          organizer: { name: 'Priya' },
          agenda: [{ id: 'a1', topic: 'API versioning', durationMinutes: 15, isCompleted: false }],
          participants: [{ userId: 'u1', name: 'Priya', rsvpStatus: 'accepted' }],
          actionItems: [{ id: 'i1', title: 'Document auth tokens', status: 'open', linkedTaskId: null }],
          notes: { content: 'Reviewed auth flow', transcript: '', summary: '' },
        },
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({
      data: { projects: [{ id: 'p1', key: 'CORE', name: 'Core' }] },
    });

    renderMeetingsUI(
      <Routes>
        <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
      </Routes>,
      ['/meetings/m1']
    );

    await waitFor(() => {
      expect(screen.getByText('Architecture Review')).toBeInTheDocument();
    });
    expect(screen.getByText('API versioning')).toBeInTheDocument();
    expect(screen.getByText('Document auth tokens')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Convert to Task' })).toBeInTheDocument();

    getSpy.mockRestore();
    projSpy.mockRestore();
  });
});
