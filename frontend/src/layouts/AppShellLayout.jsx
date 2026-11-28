import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  FolderKanban,
  GitPullRequest,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MailWarning,
  Menu,
  Palette,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher.jsx';
import { UserAvatar } from '../components/ui/UserAvatar.jsx';
import { WorkspaceSwitcher } from '../components/workspace/WorkspaceSwitcher.jsx';
import { NotificationBell } from '../components/notifications/NotificationBell.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useWorkspace } from '../hooks/useWorkspace.js';
import { authService } from '../services/authService.js';

/**
 * Responsive enterprise SaaS application shell supporting Light/Dark modes,
 * workspace switching, collapsible sidebar, mobile drawer, and authenticated session controls.
 */
export function AppShellLayout({
  navGroups: providedNavGroups = null,
  pageTitle = 'UnifiedOps Workspace',
  headerActions = null,
  children,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  const { user, logout } = useAuth();
  const { activeWorkspace, isOwnerOrAdmin } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const navGroups = useMemo(() => {
    if (providedNavGroups) return providedNavGroups;

    const groups = [
      {
        label: 'WORKSPACE',
        items: [
          { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
          { to: '/teams', label: 'Teams', icon: Users },
          { to: '/projects', label: 'Projects', icon: FolderKanban },
          { to: '/tasks', label: 'Tasks', icon: CheckSquare },
          { to: '/meetings', label: 'Meetings', icon: CalendarClock },
          { to: '/documents', label: 'Documents', icon: FileText },
          { to: '/code-activity', label: 'Code Activity', icon: GitPullRequest },
          { to: '/analytics', label: 'Analytics', icon: BarChart3 },
          { to: '/notifications', label: 'Notifications', icon: Bell },
          { to: '/ai-assistant', label: 'AI Assistant', icon: Cpu },
          { to: '/ai-recommendations', label: 'AI Approvals', icon: ListChecks },
        ],
      },
      {
        label: 'SYSTEM & SETTINGS',
        items: [
          ...(isOwnerOrAdmin
            ? [{ to: '/settings/workspace', label: 'Workspace Settings', icon: Settings }]
            : []),
          { to: '/settings/security', label: 'Security & Sessions', icon: ShieldCheck },
          { to: '/system-status', label: 'Platform Status', icon: Activity },
          { to: '/design-system', label: 'UI Design System', icon: Palette },
        ],
      },
    ];

    return groups;
  }, [isOwnerOrAdmin, providedNavGroups]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      await authService.resendVerification();
      addToast({
        title: 'Verification email sent',
        message: `Check ${user?.email} for your verification link.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Unable to send verification email',
        message: err.message,
        variant: 'error',
      });
    } finally {
      setResendingVerification(false);
    }
  };

  const renderNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-surface border-r border-borderDefault">
      <div className="h-14 flex items-center justify-between px-3.5 border-b border-borderDefault shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center shrink-0">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          {(!collapsed || isMobile) && (
            <span className="font-semibold text-sm text-textPrimary truncate">UnifiedOps</span>
          )}
        </div>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-md text-textMuted hover:text-textPrimary hover:bg-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-md text-textMuted hover:text-textPrimary hover:bg-subtle"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {!collapsed || isMobile ? (
        <div className="p-3 border-b border-borderDefault">
          <WorkspaceSwitcher />
        </div>
      ) : null}

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto p-2.5 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <p className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wider uppercase text-textMuted">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => isMobile && setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        [
                          'flex items-center gap-2.5 px-2.5 h-9 rounded-md text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-accent-soft text-accent-text'
                            : 'text-textSecondary hover:bg-subtle hover:text-textPrimary',
                          collapsed && !isMobile ? 'justify-center px-0' : '',
                        ].join(' ')
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {user ? (
        <div className="p-3 border-t border-borderDefault space-y-2">
          {(!collapsed || isMobile) && (
            <div className="flex items-center gap-2.5 px-1">
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-textPrimary truncate">{user.name}</p>
                <p className="text-[11px] text-textMuted truncate">{user.email}</p>
              </div>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            leftIcon={LogOut}
            onClick={handleLogout}
            className="w-full justify-start text-textSecondary"
          >
            {(!collapsed || isMobile) && 'Sign Out'}
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-textPrimary">
      <aside
        className={[
          'hidden lg:block shrink-0 transition-[width] duration-150',
          collapsed ? 'w-16' : 'w-60',
        ].join(' ')}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] h-full">{renderNavContent(true)}</aside>
        </div>
      ) : null}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-surface border-b border-borderDefault px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-md border border-borderDefault bg-surface text-textSecondary hover:text-textPrimary hover:bg-subtle"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base font-semibold text-textPrimary truncate">
              {activeWorkspace ? `${activeWorkspace.name}` : pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {headerActions}
            <NotificationBell />
            <ThemeSwitcher />
          </div>
        </header>

        {user && !user.isEmailVerified ? (
          <div className="bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] border-b border-[var(--status-warning-border)] px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <MailWarning className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Your email address ({user.email}) is not yet verified. Verify your email to unlock
                workspace administration, integrations, and AI capabilities.
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              loading={resendingVerification}
              onClick={handleResendVerification}
              className="bg-surface text-textPrimary"
            >
              Resend Verification
            </Button>
          </div>
        ) : null}

        <main className="flex-1 p-4 md:p-6">
          <div className="max-w-[1600px] mx-auto">{children || <Outlet />}</div>
        </main>

        <footer className="px-6 py-3 border-t border-borderDefault bg-surface text-xs text-textMuted flex flex-wrap items-center justify-between gap-2">
          <span>UnifiedOps Enterprise Collaboration Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/privacy-policy" className="hover:text-textPrimary transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-textPrimary transition-colors">
              Terms of Service
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
