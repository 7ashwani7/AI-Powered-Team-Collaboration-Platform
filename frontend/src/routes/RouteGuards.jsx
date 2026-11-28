import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AlphaBrand } from '../components/brand/index.js';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useWorkspace } from '../hooks/useWorkspace.js';

function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 bg-surface border border-borderDefault rounded-lg p-6">
        <AlphaBrand size="md" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children || <Outlet />;
}

export function PublicOnlyRoute({ children }) {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated) {
    const redirectTo = location.state?.from?.pathname || '/';
    return <Navigate to={redirectTo} replace />;
  }

  return children || <Outlet />;
}

export function WorkspaceRequiredRoute({ children }) {
  const { workspaces, loadingWorkspaces } = useWorkspace();

  if (loadingWorkspaces) {
    return <AuthLoadingScreen />;
  }

  if (workspaces.length === 0) {
    return <Navigate to="/onboarding/workspace" replace />;
  }

  return children || <Outlet />;
}
