import { ArrowLeft, FileQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/index.js';

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
      <div className="h-12 w-12 rounded-md bg-subtle border border-borderDefault flex items-center justify-center mb-4">
        <FileQuestion className="h-6 w-6 text-textMuted" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-semibold text-textPrimary">Page not found</h1>
      <p className="text-sm text-textSecondary mt-1.5 max-w-md">
        The route you requested does not exist or has been moved.
      </p>
      <div className="mt-6">
        <Link to="/">
          <Button variant="primary" leftIcon={ArrowLeft}>
            Return to Platform Status
          </Button>
        </Link>
      </div>
    </div>
  );
}
