import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { ToastProvider } from '../src/contexts/ToastContext.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { ProtectedRoute, PublicOnlyRoute } from '../src/routes/RouteGuards.jsx';
import { LoginPage } from '../src/pages/auth/LoginPage.jsx';
import { RegisterPage } from '../src/pages/auth/RegisterPage.jsx';
import { SecuritySettingsPage } from '../src/pages/settings/SecuritySettingsPage.jsx';
import { authService } from '../src/services/authService.js';

function renderWithProviders(ui, { authValue, initialEntries = ['/'] }) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>
          <AuthContext.Provider value={authValue}>{ui}</AuthContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('Frontend Phase 06 Auth & Protected Routes', () => {
  it('redirects unauthenticated users from ProtectedRoute to /login', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<div>Login View</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/protected" element={<div>Secret Dashboard</div>} />
        </Route>
      </Routes>,
      {
        initialEntries: ['/protected'],
        authValue: {
          user: null,
          isAuthenticated: false,
          isBootstrapping: false,
        },
      }
    );

    expect(screen.getByText('Login View')).toBeInTheDocument();
    expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument();
  });

  it('redirects authenticated users away from PublicOnlyRoute', () => {
    renderWithProviders(
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<div>Login View</div>} />
        </Route>
        <Route path="/" element={<div>App Home</div>} />
      </Routes>,
      {
        initialEntries: ['/login'],
        authValue: {
          user: { id: 'u1', name: 'Elena' },
          isAuthenticated: true,
          isBootstrapping: false,
        },
      }
    );

    expect(screen.getByText('App Home')).toBeInTheDocument();
  });

  it('validates LoginPage inputs and calls login() on valid submit', async () => {
    const loginMock = vi.fn().mockResolvedValue({ id: 'u1', name: 'Elena' });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>,
      {
        initialEntries: ['/login'],
        authValue: {
          user: null,
          isAuthenticated: false,
          isBootstrapping: false,
          login: loginMock,
        },
      }
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/work email/i), {
      target: { value: 'elena@enterprise.test' },
    });
    fireEvent.change(screen.getByLabelText(/password/i, { selector: 'input' }), {
      target: { value: 'StrongPassword!123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'elena@enterprise.test',
        password: 'StrongPassword!123',
      });
    });
  });

  it('enforces strong password rules on RegisterPage', () => {
    const registerMock = vi.fn();
    renderWithProviders(<RegisterPage />, {
      authValue: {
        user: null,
        isAuthenticated: false,
        isBootstrapping: false,
        register: registerMock,
      },
    });

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Priya' } });
    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: 'priya@corp.test' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'weak' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'weak' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(
      screen.getByText('Password does not meet all security requirements.')
    ).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('loads and displays active sessions in SecuritySettingsPage', async () => {
    const spy = vi.spyOn(authService, 'getSessions').mockResolvedValue({
      data: {
        sessions: [
          {
            id: 's1',
            userAgent: 'Chrome on Windows',
            ipAddress: '127.0.0.1',
            lastUsedAt: new Date().toISOString(),
            isCurrent: true,
          },
        ],
      },
    });

    renderWithProviders(<SecuritySettingsPage />, {
      authValue: {
        user: {
          id: 'u1',
          name: 'Elena Vance',
          email: 'elena@enterprise.test',
          jobTitle: 'VP Engineering',
          isEmailVerified: true,
        },
        updateUserState: vi.fn(),
        setAccessToken: vi.fn(),
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Chrome on Windows')).toBeInTheDocument();
    });
    expect(screen.getByText('Current Session')).toBeInTheDocument();
    spy.mockRestore();
  });
});
