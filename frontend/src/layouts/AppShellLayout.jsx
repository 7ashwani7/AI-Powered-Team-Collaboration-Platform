import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Layers,
  Menu,
  Palette,
  X,
} from 'lucide-react';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher.jsx';

const DEFAULT_NAV_GROUPS = [
  {
    label: 'FOUNDATION',
    items: [
      { to: '/', label: 'Platform Status', icon: Activity, end: true },
      { to: '/design-system', label: 'UI Design System', icon: Palette },
    ],
  },
];

/**
 * Responsive enterprise SaaS application shell supporting Light/Dark modes,
 * collapsible desktop sidebar, and mobile drawer navigation.
 */
export function AppShellLayout({
  navGroups = DEFAULT_NAV_GROUPS,
  pageTitle = 'Workspace Foundation',
  workspaceSlot = null,
  headerActions = null,
  children,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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

      {workspaceSlot && (!collapsed || isMobile) ? (
        <div className="p-3 border-b border-borderDefault">{workspaceSlot}</div>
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
            <h1 className="text-base font-semibold text-textPrimary truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-2">
            {headerActions}
            <ThemeSwitcher />
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          <div className="max-w-[1600px] mx-auto">{children || <Outlet />}</div>
        </main>
      </div>
    </div>
  );
}
