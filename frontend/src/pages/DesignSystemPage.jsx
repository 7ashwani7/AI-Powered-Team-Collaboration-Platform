import { useState } from 'react';
import { FolderKanban, Plus, Trash2 } from 'lucide-react';
import {
  AlphaBrand,
  AlphaLogo,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
  ThemeSwitcher,
  UserAvatar,
} from '../components/ui/index.js';
import { useToast } from '../hooks/useToast.js';

/**
 * Interactive component verification workbench verifying Light/Dark parity,
 * rectangular controls, form validation states, modals, and empty/error states.
 */
export function DesignSystemPage() {
  const { addToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sampleInput, setSampleInput] = useState('');
  const [sampleError, setSampleError] = useState('');

  const handleValidateForm = (event) => {
    event.preventDefault();
    if (sampleInput.trim().length < 3) {
      setSampleError('Workspace name must be at least 3 characters.');
      return;
    }
    setSampleError('');
    addToast({
      title: 'Validation passed',
      message: `Verified input "${sampleInput.trim()}"`,
      variant: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Enterprise UI Design System</h2>
          <p className="text-sm text-textSecondary mt-1">
            Interactive primitive verification for Light and Dark themes, contrast, and accessibility.
          </p>
        </div>
        <ThemeSwitcher showSystemOption />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Alpha Brand Identity" subtitle="Geometric AlphaLogo and AlphaBrand lockups across UI sizes">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <AlphaLogo size="sm" />
              <AlphaLogo size="md" />
              <AlphaLogo size="lg" />
              <AlphaLogo size="xl" />
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-borderDefault">
              <AlphaBrand size="sm" />
              <AlphaBrand size="md" />
              <AlphaBrand size="lg" />
            </div>
          </div>
        </Card>

        <Card title="Rectangular Action Buttons" subtitle="Strict rounded-md geometry with Lucide icons">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary" leftIcon={Plus} onClick={() => setModalOpen(true)}>
              Open Modal
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                addToast({
                  title: 'Toast Notification',
                  message: 'Semantic feedback surface verified.',
                  variant: 'info',
                })
              }
            >
              Trigger Toast
            </Button>
            <Button variant="outline" onClick={() => setConfirmOpen(true)}>
              Open Confirm
            </Button>
            <Button variant="ghost">Ghost Action</Button>
            <Button variant="danger" leftIcon={Trash2} onClick={() => setConfirmOpen(true)}>
              Danger
            </Button>
            <Button variant="primary" loading>
              Saving
            </Button>
          </div>
        </Card>

        <Card title="Semantic Status Badges & Avatars">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">Planning</Badge>
              <Badge variant="info">In Progress</Badge>
              <Badge variant="success">Healthy</Badge>
              <Badge variant="warning">At Risk</Badge>
              <Badge variant="danger">Blocked</Badge>
            </div>
            <div className="flex items-center gap-3">
              <UserAvatar name="Elena Vance" size="xs" />
              <UserAvatar name="Marcus Chen" size="sm" />
              <UserAvatar name="Priya Sharma" size="md" />
              <UserAvatar name="David Kim" size="lg" />
            </div>
          </div>
        </Card>

        <Card title="Validated Form Primitives">
          <form onSubmit={handleValidateForm} className="space-y-4" noValidate>
            <Input
              label="Workspace Identifier"
              required
              placeholder="Enter at least 3 characters..."
              value={sampleInput}
              onChange={(e) => setSampleInput(e.target.value)}
              error={sampleError}
              hint="Demonstrates accessible inline field validation."
            />
            <Select
              label="Default Visibility"
              options={[
                { value: 'team', label: 'Team Members' },
                { value: 'workspace', label: 'Workspace Directory' },
                { value: 'private', label: 'Private / Explicit ACL' },
              ]}
            />
            <Textarea label="Notes" rows={2} placeholder="Structured plain text or Markdown..." />
            <Button type="submit" variant="primary">
              Validate Input
            </Button>
          </form>
        </Card>

        <Card title="Loading, Empty & Error States">
          <div className="space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
            <ErrorBanner
              title="Sample recoverable error alert"
              message="Demonstrates accessible contrast in Light and Dark mode."
              onRetry={() =>
                addToast({ title: 'Retry clicked', message: 'Handler invoked.', variant: 'info' })
              }
            />
            <EmptyState
              icon={FolderKanban}
              title="No items created yet"
              description="Empty states present honest guidance without fabricated sample records."
              actionLabel="Trigger Action"
              onAction={() => setModalOpen(true)}
            />
          </div>
        </Card>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reusable Modal Dialog"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                addToast({ title: 'Saved', message: 'Modal confirmed cleanly.', variant: 'success' });
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-textSecondary">
          Accessible modal dialog supporting Escape dismissal, backdrop click dismissal, and full
          Light/Dark theme token alignment.
        </p>
      </Modal>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          addToast({ title: 'Confirmed', message: 'Confirmation dialog verified.', variant: 'warning' });
        }}
        variant="danger"
        title="Confirm Destructive or AI Action"
        description="Consequential operations and AI recommendations require explicit human approval through this pattern."
        confirmLabel="Approve Action"
      />
    </div>
  );
}
