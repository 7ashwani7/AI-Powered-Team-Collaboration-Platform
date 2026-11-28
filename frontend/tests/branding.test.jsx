import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { WorkspaceContext } from '../src/hooks/useWorkspace.js';
import { AlphaBrand, AlphaLogo } from '../src/components/brand/index.js';
import { LoginPage } from '../src/pages/auth/LoginPage.jsx';
import { AppShellLayout } from '../src/layouts/AppShellLayout.jsx';

describe('Alpha Brand Rebrand & Logo System', () => {
  it('renders AlphaLogo icon and AlphaBrand across sizes and collapsed sidebar state', () => {
    const { container, rerender } = render(<AlphaLogo size="lg" title="Alpha Emblem" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-label', 'Alpha Emblem');

    rerender(<AlphaBrand size="md" />);
    expect(screen.getByText('Alpha')).toBeInTheDocument();

    rerender(<AlphaBrand size="md" collapsed />);
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
  });

  it('displays Alpha branding on LoginPage and AppShellLayout without legacy brand text', () => {
    const legacyPattern = new RegExp(['unified', 'ops'].join(''), 'i');
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthContext.Provider
              value={{
                user: null,
                isAuthenticated: false,
                isBootstrapping: false,
                login: vi.fn(),
              }}
            >
              <LoginPage />
            </AuthContext.Provider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText('Alpha').length).toBeGreaterThanOrEqual(1);
    expect(document.body.textContent).not.toMatch(legacyPattern);

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthContext.Provider
              value={{
                user: { id: 'u1', name: 'Elena', email: 'elena@corp.test', isEmailVerified: true },
                isAuthenticated: true,
                isBootstrapping: false,
                logout: vi.fn(),
              }}
            >
              <WorkspaceContext.Provider
                value={{
                  workspaces: [{ id: 'w1', name: 'Engineering Org', role: 'owner' }],
                  activeWorkspace: { id: 'w1', name: 'Engineering Org', role: 'owner' },
                  isOwnerOrAdmin: true,
                }}
              >
                <AppShellLayout>
                  <div>Workspace Content</div>
                </AppShellLayout>
              </WorkspaceContext.Provider>
            </AuthContext.Provider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Alpha · Enterprise Collaboration Platform/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(legacyPattern);
  });
});
