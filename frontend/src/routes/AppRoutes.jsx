import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { AppShellLayout } from '../layouts/AppShellLayout.jsx';

const FoundationStatusPage = lazy(() =>
  import('../pages/FoundationStatusPage.jsx').then((m) => ({ default: m.FoundationStatusPage }))
);
const DesignSystemPage = lazy(() =>
  import('../pages/DesignSystemPage.jsx').then((m) => ({ default: m.DesignSystemPage }))
);
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage.jsx').then((m) => ({ default: m.NotFoundPage }))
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
          <Route element={<AppShellLayout pageTitle="UnifiedOps Foundation" />}>
            <Route path="/" element={<FoundationStatusPage />} />
            <Route path="/design-system" element={<DesignSystemPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
