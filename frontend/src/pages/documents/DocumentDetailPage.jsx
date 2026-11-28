import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  History,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/index.js';
import { useToast } from '../../hooks/useToast.js';
import { documentService } from '../../services/documentService.js';
import { workspaceService } from '../../services/workspaceService.js';
import { aiService } from '../../services/aiService.js';

export function DocumentDetailPage() {
  const { documentId } = useParams();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [scope, setScope] = useState('workspace');
  const [acl, setAcl] = useState([]);
  const [newShareUserId, setNewShareUserId] = useState('');
  const [newShareAccess, setNewShareAccess] = useState('view');
  const [savingShare, setSavingShare] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [analyzingDoc, setAnalyzingDoc] = useState(false);

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docRes, memRes] = await Promise.all([
        documentService.getDocument(documentId),
        workspaceService.listMembers({ page: 1, limit: 100 }).catch(() => ({ data: { members: [] } })),
      ]);
      const doc = docRes.data.document;
      setData(docRes.data);
      setMembers(memRes.data?.members || []);
      setTitle(doc.title);
      setContent(doc.content || '');
      setScope(doc.permissions?.scope || 'workspace');
      setAcl(doc.permissions?.acl || []);
      setNewShareUserId(memRes.data?.members?.[0]?.userId || '');
    } catch (err) {
      setError(err.message || 'Unable to load document.');
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await documentService.updateDocument(documentId, {
        title: title.trim(),
        content,
        changeSummary: changeSummary.trim() || undefined,
      });
      setChangeSummary('');
      addToast({ title: 'Saved new document version', variant: 'success' });
      loadDocument();
    } catch (err) {
      addToast({ title: 'Save failed', message: err.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (versionNumber) => {
    try {
      await documentService.restoreVersion(documentId, versionNumber);
      addToast({ title: `Restored to v${versionNumber}`, variant: 'success' });
      loadDocument();
    } catch (err) {
      addToast({ title: 'Restore failed', message: err.message, variant: 'error' });
    }
  };

  const handleAddAclEntry = () => {
    if (!newShareUserId) return;
    setAcl((prev) => {
      const filtered = prev.filter(
        (entry) => !(entry.subjectType === 'user' && entry.subjectId === newShareUserId)
      );
      return [...filtered, { subjectType: 'user', subjectId: newShareUserId, access: newShareAccess }];
    });
  };

  const handleSaveSharing = async () => {
    setSavingShare(true);
    try {
      await documentService.updatePermissions(documentId, { scope, acl });
      setShareOpen(false);
      addToast({ title: 'Document permissions updated', variant: 'success' });
      loadDocument();
    } catch (err) {
      addToast({ title: 'Permission update failed', message: err.message, variant: 'error' });
    } finally {
      setSavingShare(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await documentService.deleteDocument(documentId);
      addToast({ title: 'Document deleted', variant: 'info' });
      navigate('/documents', { replace: true });
    } catch (err) {
      addToast({ title: 'Delete failed', message: err.message, variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleAnalyzeDoc = async (mode) => {
    setAnalyzingDoc(true);
    try {
      const res = await aiService.analyzeDocument(documentId, {
        mode,
        question: mode === 'qa' ? aiQuestion.trim() : '',
      });
      setAiResult(res.data?.insight || null);
      addToast({ title: 'Document analysis complete', variant: 'success' });
    } catch (err) {
      addToast({ title: 'AI analysis failed', message: err.message, variant: 'error' });
    } finally {
      setAnalyzingDoc(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link to="/documents">
          <Button variant="outline" size="sm" leftIcon={ArrowLeft}>
            Back to Documents
          </Button>
        </Link>
        <ErrorBanner title="Document unavailable" message={error} onRetry={loadDocument} />
      </div>
    );
  }

  const { document: doc, versions } = data;
  const canEdit = doc.effectiveAccess === 'edit' || doc.effectiveAccess === 'manage';
  const canManage = doc.effectiveAccess === 'manage';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Documents</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold text-textPrimary">{doc.title}</h2>
            <Badge variant="info">v{doc.currentVersion}</Badge>
            <Badge variant={doc.permissions?.scope === 'private' ? 'warning' : 'neutral'}>
              {doc.permissions?.scope === 'private' ? <Lock className="h-3 w-3" /> : null}
              {doc.permissions?.scope}
            </Badge>
          </div>
          <p className="text-xs text-textMuted mt-1">
            Owner: {doc.owner?.name || 'Member'} · Effective access: {doc.effectiveAccess}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManage ? (
            <>
              <Button variant="outline" leftIcon={Share2} onClick={() => setShareOpen(true)}>
                Share & Permissions
              </Button>
              <Button variant="danger" leftIcon={Trash2} onClick={() => setDeleteOpen(true)}>
                Delete
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card title="Document Content">
            <form onSubmit={handleSave} className="space-y-4">
              <Input
                label="Title"
                value={title}
                disabled={!canEdit}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Textarea
                label="Body"
                rows={14}
                disabled={!canEdit}
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              {canEdit ? (
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[200px]">
                    <Input
                      label="Revision Note (Optional)"
                      placeholder="Summarize your edits..."
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="primary" leftIcon={Save} loading={saving}>
                    Save Version
                  </Button>
                </div>
              ) : null}
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          <Card
            title="AI Document Intelligence"
            actions={<Cpu className="h-4 w-4 text-accent-text" />}
          >
            <div className="space-y-3">
              <Button
                variant="outline"
                size="sm"
                leftIcon={Cpu}
                loading={analyzingDoc}
                onClick={() => handleAnalyzeDoc('summarize')}
                className="w-full"
              >
                Summarize Document
              </Button>
              <div className="space-y-2 pt-2 border-t border-borderDefault">
                <Input
                  label="Ask about this document"
                  placeholder="Key decisions, budgets, timelines..."
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!aiQuestion.trim()}
                  loading={analyzingDoc}
                  onClick={() => handleAnalyzeDoc('qa')}
                  className="w-full"
                >
                  Ask Document Q&amp;A
                </Button>
              </div>
              {aiResult ? (
                <div className="p-3 rounded-md border border-borderDefault bg-subtle/40 text-xs text-textPrimary space-y-1.5">
                  <p className="font-semibold">Analysis Output</p>
                  <p className="text-textSecondary leading-relaxed">{aiResult.summary}</p>
                </div>
              ) : null}
            </div>
          </Card>

          <Card
            title={`Version History (${versions.length})`}
            actions={<History className="h-4 w-4 text-textMuted" />}
          >
            <div className="space-y-3 max-h-[520px] overflow-y-auto">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="p-3 rounded-md border border-borderDefault bg-subtle/40 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-textPrimary">
                      v{ver.versionNumber}
                    </span>
                    {canEdit && ver.versionNumber !== doc.currentVersion ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={RotateCcw}
                        onClick={() => handleRestore(ver.versionNumber)}
                      >
                        Restore
                      </Button>
                    ) : ver.versionNumber === doc.currentVersion ? (
                      <Badge variant="success">Current</Badge>
                    ) : null}
                  </div>
                  <p className="text-textSecondary">{ver.changeSummary || 'Saved update'}</p>
                  <p className="text-textMuted">
                    {ver.editedBy?.name || 'Editor'} ·{' '}
                    {new Date(ver.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Sharing & Access Permissions"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setShareOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={savingShare} onClick={handleSaveSharing}>
              Save Permissions
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Visibility Scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            options={[
              { value: 'workspace', label: 'Workspace (All non-guest members can edit)' },
              { value: 'team', label: 'Assigned Team' },
              { value: 'private', label: 'Private (Owner & explicit grants only)' },
              { value: 'custom', label: 'Custom ACL' },
            ]}
          />

          <div className="space-y-2 pt-2 border-t border-borderDefault">
            <p className="text-sm font-medium text-textPrimary">Explicit User Access Grants</p>
            {members.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Select member to share with"
                  value={newShareUserId}
                  onChange={(e) => setNewShareUserId(e.target.value)}
                  className="flex-1 h-9 rounded-md border border-borderStrong bg-surface px-2 text-xs text-textPrimary"
                >
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name} ({m.email})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select access level"
                  value={newShareAccess}
                  onChange={(e) => setNewShareAccess(e.target.value)}
                  className="h-9 rounded-md border border-borderStrong bg-surface px-2 text-xs text-textPrimary"
                >
                  <option value="view">view</option>
                  <option value="comment">comment</option>
                  <option value="edit">edit</option>
                  <option value="manage">manage</option>
                </select>
                <Button variant="outline" leftIcon={Plus} onClick={handleAddAclEntry}>
                  Grant
                </Button>
              </div>
            ) : null}

            {acl.length > 0 ? (
              <div className="space-y-1.5 pt-2">
                {acl.map((entry, idx) => {
                  const matchedMember = members.find((m) => m.userId === entry.subjectId);
                  return (
                    <div
                      key={`${entry.subjectId}-${idx}`}
                      className="flex items-center justify-between p-2 rounded border border-borderDefault bg-subtle/40 text-xs"
                    >
                      <span>
                        {matchedMember ? matchedMember.name : entry.subjectId} ·{' '}
                        <Badge variant="info">{entry.access}</Badge>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAcl((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-textMuted hover:text-[var(--status-danger-text)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-textMuted">No explicit user/team overrides added.</p>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        variant="danger"
        title="Delete Document?"
        description={`Permanently delete "${doc.title}" and all ${versions.length} historical versions?`}
        confirmLabel="Delete Document"
      />
    </div>
  );
}
