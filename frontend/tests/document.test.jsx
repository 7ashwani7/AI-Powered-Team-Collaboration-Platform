import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { DocumentsPage } from '../src/pages/documents/DocumentsPage.jsx';
import { DocumentDetailPage } from '../src/pages/documents/DocumentDetailPage.jsx';
import { documentService } from '../src/services/documentService.js';
import { projectService } from '../src/services/projectService.js';
import { workspaceService } from '../src/services/workspaceService.js';

function renderDocsUI(ui, initialEntries = ['/documents']) {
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

describe('Frontend Phase 12 Document Management UI', () => {
  it('displays folders & documents and opens New Folder modal', async () => {
    const folderSpy = vi.spyOn(documentService, 'listFolders').mockResolvedValue({
      data: { folders: [{ id: 'f1', name: 'Engineering' }] },
    });
    const docSpy = vi.spyOn(documentService, 'listDocuments').mockResolvedValue({
      data: {
        documents: [
          {
            id: 'd1',
            title: 'Architecture Spec',
            currentVersion: 2,
            effectiveAccess: 'manage',
            permissions: { scope: 'workspace', acl: [] },
            updatedAt: new Date().toISOString(),
          },
        ],
      },
    });
    const projSpy = vi.spyOn(projectService, 'listProjects').mockResolvedValue({ data: { projects: [] } });

    renderDocsUI(<DocumentsPage />);

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeInTheDocument();
    });
    expect(screen.getByText('Architecture Spec')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'New Folder' }));
    expect(screen.getByRole('dialog', { name: 'Create Folder' })).toBeInTheDocument();

    folderSpy.mockRestore();
    docSpy.mockRestore();
    projSpy.mockRestore();
  });

  it('renders DocumentDetailPage editor, sharing modal, and version history', async () => {
    const getSpy = vi.spyOn(documentService, 'getDocument').mockResolvedValue({
      data: {
        document: {
          id: 'd1',
          title: 'Security Runbook',
          content: 'Step 1: Verify JWT rotation',
          currentVersion: 2,
          effectiveAccess: 'manage',
          owner: { name: 'Elena' },
          permissions: { scope: 'private', acl: [] },
        },
        versions: [
          {
            id: 'v2',
            versionNumber: 2,
            changeSummary: 'Added rotation steps',
            editedBy: { name: 'Elena' },
            createdAt: new Date().toISOString(),
          },
          {
            id: 'v1',
            versionNumber: 1,
            changeSummary: 'Initial version',
            editedBy: { name: 'Elena' },
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    const memSpy = vi.spyOn(workspaceService, 'listMembers').mockResolvedValue({
      data: { members: [{ userId: 'u2', name: 'Marcus', email: 'marcus@corp.test' }] },
    });

    renderDocsUI(
      <Routes>
        <Route path="/documents/:documentId" element={<DocumentDetailPage />} />
      </Routes>,
      ['/documents/d1']
    );

    await waitFor(() => {
      expect(screen.getByText('Security Runbook')).toBeInTheDocument();
    });
    expect(screen.getByText('Version History (2)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /share & permissions/i }));
    expect(screen.getByRole('dialog', { name: 'Sharing & Access Permissions' })).toBeInTheDocument();

    getSpy.mockRestore();
    memSpy.mockRestore();
  });
});
