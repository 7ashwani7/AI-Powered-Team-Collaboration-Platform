import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { AppShellLayout } from '../layouts/AppShellLayout.jsx';
import { ProtectedRoute, PublicOnlyRoute, WorkspaceRequiredRoute } from './RouteGuards.jsx';

const DashboardPage = lazy(() =>
  import('../pages/dashboard/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage }))
);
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
const WorkspaceOnboardingPage = lazy(() =>
  import('../pages/workspace/WorkspaceOnboardingPage.jsx').then((m) => ({
    default: m.WorkspaceOnboardingPage,
  }))
);
const AcceptInvitePage = lazy(() =>
  import('../pages/workspace/AcceptInvitePage.jsx').then((m) => ({ default: m.AcceptInvitePage }))
);
const WorkspaceSettingsPage = lazy(() =>
  import('../pages/workspace/WorkspaceSettingsPage.jsx').then((m) => ({
    default: m.WorkspaceSettingsPage,
  }))
);
const TeamsDirectoryPage = lazy(() =>
  import('../pages/teams/TeamsDirectoryPage.jsx').then((m) => ({ default: m.TeamsDirectoryPage }))
);
const TeamDetailPage = lazy(() =>
  import('../pages/teams/TeamDetailPage.jsx').then((m) => ({ default: m.TeamDetailPage }))
);
const ProjectsListPage = lazy(() =>
  import('../pages/projects/ProjectsListPage.jsx').then((m) => ({ default: m.ProjectsListPage }))
);
const ProjectDetailPage = lazy(() =>
  import('../pages/projects/ProjectDetailPage.jsx').then((m) => ({ default: m.ProjectDetailPage }))
);
const TasksWorkspacePage = lazy(() =>
  import('../pages/tasks/TasksWorkspacePage.jsx').then((m) => ({ default: m.TasksWorkspacePage }))
);
const MeetingsPage = lazy(() =>
  import('../pages/meetings/MeetingsPage.jsx').then((m) => ({ default: m.MeetingsPage }))
);
const MeetingDetailPage = lazy(() =>
  import('../pages/meetings/MeetingDetailPage.jsx').then((m) => ({ default: m.MeetingDetailPage }))
);
const DocumentsPage = lazy(() =>
  import('../pages/documents/DocumentsPage.jsx').then((m) => ({ default: m.DocumentsPage }))
);
const DocumentDetailPage = lazy(() =>
  import('../pages/documents/DocumentDetailPage.jsx').then((m) => ({ default: m.DocumentDetailPage }))
);
const CodeActivityPage = lazy(() =>
  import('../pages/github/CodeActivityPage.jsx').then((m) => ({ default: m.CodeActivityPage }))
);
const NotificationsPage = lazy(() =>
  import('../pages/notifications/NotificationsPage.jsx').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const AIAssistantPage = lazy(() =>
  import('../pages/ai/AIAssistantPage.jsx').then((m) => ({ default: m.AIAssistantPage }))
);
const AIRecommendationsPage = lazy(() =>
  import('../pages/ai/AIRecommendationsPage.jsx').then((m) => ({
    default: m.AIRecommendationsPage,
  }))
);
const AnalyticsPage = lazy(() =>
  import('../pages/analytics/AnalyticsPage.jsx').then((m) => ({ default: m.AnalyticsPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('../pages/legal/PrivacyPolicyPage.jsx').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('../pages/legal/TermsPage.jsx').then((m) => ({ default: m.TermsPage }))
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
          <Route path="/invitations/accept" element={<AcceptInvitePage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/onboarding/workspace" element={<WorkspaceOnboardingPage />} />

            <Route element={<WorkspaceRequiredRoute />}>
              <Route element={<AppShellLayout pageTitle="UnifiedOps Platform" />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/system-status" element={<FoundationStatusPage />} />
                <Route path="/teams" element={<TeamsDirectoryPage />} />
                <Route path="/teams/:teamId" element={<TeamDetailPage />} />
                <Route path="/projects" element={<ProjectsListPage />} />
                <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
                <Route path="/tasks" element={<TasksWorkspacePage />} />
                <Route path="/meetings" element={<MeetingsPage />} />
                <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="/documents/:documentId" element={<DocumentDetailPage />} />
                <Route path="/code-activity" element={<CodeActivityPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/ai-assistant" element={<AIAssistantPage />} />
                <Route path="/ai-recommendations" element={<AIRecommendationsPage />} />
                <Route path="/settings/workspace" element={<WorkspaceSettingsPage />} />
                <Route path="/settings/security" element={<SecuritySettingsPage />} />
                <Route path="/design-system" element={<DesignSystemPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
