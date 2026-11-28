import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { AppShellLayout } from '../layouts/AppShellLayout.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './RouteGuards.jsx';

const FoundationStatusPage = lazy(() =>
  import('../pages/FoundationStatusPage.jsx').then((m) => ({ default: m.FoundationStatusPage }))
);
const DesignSystemPage = lazy(() =>
  import('../pages/DesignSystemPage.jsx').then((m) => ({ default: m.DesignSystemPage }))
);
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage.jsx').then((m) => ({ default: m.NotFoundPage }))
);
const LoginPage = lazy(() =>
  import('../pages/auth/LoginPage.jsx').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('../pages/auth/RegisterPage.jsx').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('../pages/auth/ForgotPasswordPage.jsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('../pages/auth/ResetPasswordPage.jsx').then((m) => ({ default: m.ResetPasswordPage }))
);
const VerifyEmailPage = lazy(() =>
  import('../pages/auth/VerifyEmailPage.jsx').then((m) => ({ default: m.VerifyEmailPage }))
);
const SecuritySettingsPage = lazy(() =>
  import('../pages/settings/SecuritySettingsPage.jsx').then((m) => ({
    default: m.SecuritySettingsPage,
  }))
);

function RouteLoadingFallback() {
  return (
    <div className="space-y-4 py-4">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>

          <Route path="/verify-email" element={<VerifyEmailPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppShellLayout pageTitle="UnifiedOps Platform" />}>
              <Route path="/" element={<FoundationStatusPage />} />
              <Route path="/design-system" element={<DesignSystemPage />} />
              <Route path="/settings/security" element={<SecuritySettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
