import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Folder,
  FolderPlus,
  Lock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/index.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { documentService } from '../../services/documentService.js';
import { projectService } from '../../services/projectService.js';

export function DocumentsPage() {
  const { activeWorkspace, workspaceRole } = useWorkspace();
  const { addToast } = useToast();

  const [folderStack, setFolderStack] = useState([]);
  const currentFolderId = folderStack[folderStack.length - 1]?.id || null;

  const [folders, setFolders] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [docForm, setDocForm] = useState({
    title: '',
    content: '',
    scope: 'workspace',
    projectId: '',
    tagsText: '',
  });

  const loadLibrary = useCallback(async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const [foldersRes, docsRes, projRes] = await Promise.all([
        debouncedSearch ? Promise.resolve({ data: { folders: [] } }) : documentService.listFolders(currentFolderId),
        documentService.listDocuments({
          folderId: debouncedSearch ? '' : currentFolderId || 'root',
          search: debouncedSearch,
          limit: 50,
        }),
        projectService.listProjects({ page: 1, limit: 100 }),
      ]);
      setFolders(foldersRes.data?.folders || []);
      setDocuments(docsRes.data?.documents || []);
      setProjects(projRes.data?.projects || []);
    } catch (err) {
      setError(err.message || 'Unable to load document library.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, currentFolderId, debouncedSearch]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const handleCreateFolder = async (event) => {
    event.preventDefault();
    if (!folderName.trim()) return;
    setCreatingFolder(true);
    try {
      await documentService.createFolder({
        name: folderName.trim(),
        parentFolderId: currentFolderId,
      });
      setFolderModalOpen(false);
      setFolderName('');
      addToast({ title: 'Folder created', variant: 'success' });
      loadLibrary();
    } catch (err) {
      addToast({ title: 'Folder creation failed', message: err.message, variant: 'error' });
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId, event) => {
    event.stopPropagation();
    try {
      await documentService.deleteFolder(folderId);
      addToast({ title: 'Folder deleted', variant: 'info' });
      loadLibrary();
    } catch (err) {
      addToast({ title: 'Cannot delete folder', message: err.message, variant: 'error' });
    }
  };

  const handleCreateDocument = async (event) => {
    event.preventDefault();
    if (!docForm.title.trim()) return;
    setCreatingDoc(true);
    try {
      const tags = docForm.tagsText
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      await documentService.createDocument({
        title: docForm.title.trim(),
        content: docForm.content,
        folderId: currentFolderId,
        projectId: docForm.projectId || null,
        tags,
        permissions: { scope: docForm.scope, acl: [] },
      });
      setDocModalOpen(false);
      setDocForm({ title: '', content: '', scope: 'workspace', projectId: '', tagsText: '' });
      addToast({ title: 'Document created', variant: 'success' });
      loadLibrary();
    } catch (err) {
      addToast({ title: 'Document creation failed', message: err.message, variant: 'error' });
    } finally {
      setCreatingDoc(false);
    }
  };

  const canAuthor = workspaceRole !== 'guest';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Documents</h2>
          <p className="text-sm text-textSecondary mt-1">
            Organized knowledge base with hierarchical folders, ACL sharing, version history, and
            permission-filtered search.
          </p>
        </div>

        {canAuthor ? (
          <div className="flex items-center gap-2">
            <Button variant="outline" leftIcon={FolderPlus} onClick={() => setFolderModalOpen(true)}>
              New Folder
            </Button>
            <Button variant="primary" leftIcon={Plus} onClick={() => setDocModalOpen(true)}>
              New Document
            </Button>
          </div>
        ) : null}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <nav aria-label="Folder breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm">
            <button
              type="button"
              onClick={() => setFolderStack([])}
              className={[
                'px-2 py-1 rounded hover:bg-subtle',
                folderStack.length === 0 ? 'font-semibold text-textPrimary' : 'text-textMuted',
              ].join(' ')}
            >
              Root
            </button>
            {folderStack.map((folder, index) => (
              <span key={folder.id} className="flex items-center gap-1.5">
                <span className="text-textMuted">/</span>
                <button
                  type="button"
                  onClick={() => setFolderStack(folderStack.slice(0, index + 1))}
                  className={[
                    'px-2 py-1 rounded hover:bg-subtle',
                    index === folderStack.length - 1
                      ? 'font-semibold text-textPrimary'
                      : 'text-textMuted',
                  ].join(' ')}
                >
                  {folder.name}
                </button>
              </span>
            ))}
          </nav>

          <div className="w-full sm:w-72">
            <Input
              placeholder="Search authorized documents..."
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorBanner title="Failed to load documents" message={error} onRetry={loadLibrary} />
      ) : loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : folders.length === 0 && documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={debouncedSearch ? 'No matching documents' : 'This folder is empty'}
          description={
            debouncedSearch
              ? 'No documents you are authorized to view match this search query.'
              : 'Create a folder or document to organize specifications and runbooks.'
          }
          actionLabel={canAuthor && !debouncedSearch ? 'New Document' : ''}
          onAction={canAuthor && !debouncedSearch ? () => setDocModalOpen(true) : null}
        />
      ) : (
        <div className="space-y-4">
          {folders.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  onClick={() => setFolderStack((prev) => [...prev, folder])}
                  className="p-3.5 rounded-lg border border-borderDefault bg-surface hover:border-[var(--accent-primary)] cursor-pointer flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Folder className="h-5 w-5 text-[var(--accent-primary)] shrink-0" />
                    <span className="text-sm font-medium text-textPrimary truncate">
                      {folder.name}
                    </span>
                  </div>
                  {canAuthor ? (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteFolder(folder.id, e)}
                      aria-label={`Delete folder ${folder.name}`}
                      className="p-1 text-textMuted hover:text-[var(--status-danger-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {documents.length > 0 ? (
            <Card noPadding>
              <div className="divide-y divide-borderDefault">
                {documents.map((doc) => (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-subtle/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="h-5 w-5 text-textMuted shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-textPrimary truncate">{doc.title}</p>
                        <p className="text-xs text-textMuted mt-0.5">
                          v{doc.currentVersion} · Updated{' '}
                          {new Date(doc.updatedAt).toLocaleDateString()}
                          {doc.project ? ` · ${doc.project.key}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {doc.permissions?.scope === 'private' ? (
                        <Badge variant="warning">
                          <Lock className="h-3 w-3" /> Private
                        </Badge>
                      ) : (
                        <Badge variant="neutral">{doc.permissions?.scope || 'workspace'}</Badge>
                      )}
                      <Badge variant="info">{doc.effectiveAccess}</Badge>
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      )}

      <Modal
        isOpen={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="Create Folder"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setFolderModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creatingFolder} onClick={handleCreateFolder}>
              Create Folder
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateFolder}>
          <Input
            label="Folder Name"
            required
            placeholder="e.g. Architecture Specs"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
          />
        </form>
      </Modal>

      <Modal
        isOpen={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Create Document"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setDocModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creatingDoc} onClick={handleCreateDocument}>
              Create Document
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateDocument} className="space-y-4">
          <Input
            label="Document Title"
            required
            placeholder="e.g. Q4 API Migration Plan"
            value={docForm.title}
            onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Visibility Scope"
              value={docForm.scope}
              onChange={(e) => setDocForm((p) => ({ ...p, scope: e.target.value }))}
              options={[
                { value: 'workspace', label: 'Workspace (All non-guest members)' },
                { value: 'private', label: 'Private (Owner & explicit shares)' },
                { value: 'custom', label: 'Custom ACL' },
              ]}
            />
            <Select
              label="Link to Project (Optional)"
              value={docForm.projectId}
              onChange={(e) => setDocForm((p) => ({ ...p, projectId: e.target.value }))}
            >
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="Tags"
            placeholder="architecture, onboarding (comma separated)"
            value={docForm.tagsText}
            onChange={(e) => setDocForm((p) => ({ ...p, tagsText: e.target.value }))}
          />
          <Textarea
            label="Content"
            rows={6}
            placeholder="Write structured notes, specifications, or runbooks..."
            value={docForm.content}
            onChange={(e) => setDocForm((p) => ({ ...p, content: e.target.value }))}
          />
        </form>
      </Modal>
    </div>
  );
}
