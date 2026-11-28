import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { Integration } from '../../models/Integration.js';
import { CodeActivity } from '../../models/CodeActivity.js';
import { Project } from '../../models/Project.js';
import { Task } from '../../models/Task.js';
import {
  BadRequestError,
  ExternalServiceError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/AppError.js';
import { decryptSecret, encryptSecret, generateRandomToken } from '../../utils/crypto.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { buildProjectVisibilityFilter } from '../../services/dashboardService.js';
import { assertProjectAccess } from '../../services/projectService.js';
import { recordActivity } from '../../services/activityService.js';
import { recordAuditLog } from '../../services/auditService.js';
import { emitToProject } from '../../sockets/socketServer.js';
import { GitHubAuthRevokedError, githubAdapter } from './githubAdapter.js';

const TASK_KEY_REGEX = /\b([A-Z][A-Z0-9]{1,9}-\d+)\b/g;

function canManageGitHub(workspace, workspaceRole) {
  if (workspaceRole === 'owner' || workspaceRole === 'admin') return true;
  return Boolean(workspace?.settings?.allowLeadRepoLinking && workspaceRole === 'member');
}

function getIntegrationEncryptionKey() {
  if (!env.INTEGRATION_ENCRYPTION_KEY) {
    throw new Error('INTEGRATION_ENCRYPTION_KEY is required');
  }
  return env.INTEGRATION_ENCRYPTION_KEY;
}

async function resolveLinkedTaskIds(workspaceId, texts = []) {
  const keys = new Set();
  for (const text of texts) {
    if (!text) continue;
    for (const match of String(text).toUpperCase().matchAll(TASK_KEY_REGEX)) {
      keys.add(match[1]);
    }
  }
  if (keys.size === 0) return [];

  const tasks = await Task.find({
    workspaceId,
    taskKey: { $in: [...keys] },
  })
    .select('_id')
    .lean();

  return tasks.map((t) => t._id);
}

async function markIntegrationStatus(integrationId, status, lastError = '') {
  await Integration.updateOne(
    { _id: integrationId },
    { $set: { status, lastError: String(lastError || '').slice(0, 500) } }
  );
}

export async function initiateGitHubOAuth({ workspace, user, workspaceRole }) {
  if (workspaceRole !== 'owner' && workspaceRole !== 'admin') {
    throw new ForbiddenError('Only workspace owners or admins can connect GitHub OAuth');
  }
  if (!githubAdapter.isOAuthConfigured()) {
    throw new ExternalServiceError(
      'GitHub OAuth credentials (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET) are not configured on the server'
    );
  }

  const state = jwt.sign(
    {
      workspaceId: workspace._id.toString(),
      userId: user._id.toString(),
      nonce: generateRandomToken(8),
      purpose: 'github_oauth',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' }
  );

  return {
    authorizeUrl: githubAdapter.buildAuthorizeUrl(state),
    state,
  };
}

export async function completeGitHubOAuthCallback({ code, state, meta = {} }) {
  if (!code || !state) {
    throw new BadRequestError('Missing OAuth code or state parameter');
  }

  let decoded;
  try {
    decoded = jwt.verify(state, env.JWT_ACCESS_SECRET);
  } catch {
    throw new UnauthorizedError('Invalid or expired GitHub OAuth state', 'INVALID_OAUTH_STATE');
  }
  if (decoded.purpose !== 'github_oauth') {
    throw new UnauthorizedError('Invalid OAuth state purpose');
  }

  const { accessToken, scopes } = await githubAdapter.exchangeCodeForToken(code);
  const ghUser = await githubAdapter.fetchUser(accessToken);

  const encKey = getIntegrationEncryptionKey();
  const accessTokenEncrypted = encryptSecret(accessToken, encKey);
  const webhookSecretPlain = env.GITHUB_WEBHOOK_SECRET || generateRandomToken(24);
  const webhookSecretEncrypted = encryptSecret(webhookSecretPlain, encKey);

  const integration = await Integration.findOneAndUpdate(
    { workspaceId: decoded.workspaceId, provider: 'github' },
    {
      $set: {
        connectedBy: decoded.userId,
        externalAccountId: String(ghUser.id),
        externalUsername: ghUser.login,
        accessTokenEncrypted,
        scopes,
        webhookSecretEncrypted,
        status: 'active',
        lastError: '',
      },
    },
    { upsert: true, new: true }
  );

  await recordAuditLog({
    workspaceId: decoded.workspaceId,
    actorId: decoded.userId,
    category: 'integration',
    action: 'github.oauth_connected',
    outcome: 'success',
    targetType: 'integration',
    targetId: integration._id,
    details: { externalUsername: ghUser.login },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return {
    workspaceId: decoded.workspaceId,
    externalUsername: ghUser.login,
    status: integration.status,
  };
}

export async function getGitHubStatus(workspaceId) {
  const integration = await Integration.findOne({ workspaceId, provider: 'github' })
    .populate('linkedRepositories.projectId', 'name key')
    .lean();

  if (!integration) {
    return {
      connected: false,
      oauthConfigured: githubAdapter.isOAuthConfigured(),
      status: 'disconnected',
      linkedRepositories: [],
    };
  }

  return {
    connected: integration.status === 'active',
    oauthConfigured: githubAdapter.isOAuthConfigured(),
    status: integration.status,
    externalUsername: integration.externalUsername,
    scopes: integration.scopes || [],
    lastError: integration.lastError || '',
    lastSyncedAt: integration.lastSyncedAt,
    linkedRepositories: (integration.linkedRepositories || []).map((repo) => ({
      repoId: repo.repoId,
      fullName: repo.fullName,
      defaultBranch: repo.defaultBranch,
      projectId: repo.projectId?._id ? repo.projectId._id.toString() : repo.projectId?.toString(),
      project: repo.projectId?._id
        ? { id: repo.projectId._id.toString(), name: repo.projectId.name, key: repo.projectId.key }
        : null,
      lastRepoSyncAt: repo.lastRepoSyncAt,
    })),
  };
}

export async function disconnectGitHub(workspaceId, user, workspaceRole, meta = {}) {
  if (workspaceRole !== 'owner' && workspaceRole !== 'admin') {
    throw new ForbiddenError('Only workspace owners or admins can disconnect GitHub');
  }

  const deleted = await Integration.findOneAndDelete({ workspaceId, provider: 'github' });
  if (!deleted) {
    throw new NotFoundError('GitHub integration is not connected');
  }

  await recordAuditLog({
    workspaceId,
    actorId: user._id,
    category: 'integration',
    action: 'github.disconnected',
    outcome: 'success',
    targetType: 'integration',
    targetId: deleted._id,
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });
}

export async function listGitHubRepositories(workspaceId) {
  const integration = await Integration.findOne({ workspaceId, provider: 'github' }).select(
    '+accessTokenEncrypted'
  );

  if (!integration || integration.status === 'disconnected') {
    throw new BadRequestError('Connect GitHub first before listing repositories', null, 'GITHUB_NOT_CONNECTED');
  }

  try {
    const accessToken = decryptSecret(integration.accessTokenEncrypted, getIntegrationEncryptionKey());
    const repos = await githubAdapter.fetchRepositories(accessToken);

    if (integration.status !== 'active') {
      integration.status = 'active';
      integration.lastError = '';
      await integration.save();
    }

    return repos.map((r) => ({
      repoId: String(r.id),
      fullName: r.full_name,
      defaultBranch: r.default_branch || 'main',
      private: Boolean(r.private),
      htmlUrl: r.html_url,
    }));
  } catch (error) {
    if (error instanceof GitHubAuthRevokedError) {
      await markIntegrationStatus(integration._id, 'revoked', error.message);
      throw new UnauthorizedError(
        'GitHub permissions were revoked. Reconnect your GitHub account.',
        'GITHUB_TOKEN_REVOKED'
      );
    }
    await markIntegrationStatus(integration._id, 'error', error.message);
    throw error;
  }
}

export async function linkRepositoryToProject({
  workspace,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
  payload,
  meta = {},
}) {
  if (!canManageGitHub(workspace, workspaceRole)) {
    throw new ForbiddenError('You do not have permission to link repositories');
  }

  await assertProjectAccess(
    {
      workspaceId: workspace._id,
      projectId: payload.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    },
    { requireWrite: true }
  );

  const integration = await Integration.findOne({ workspaceId: workspace._id, provider: 'github' });
  if (!integration || integration.status !== 'active') {
    throw new BadRequestError('Active GitHub integration is required before linking repositories');
  }

  const filtered = integration.linkedRepositories.filter((r) => r.fullName !== payload.fullName);
  filtered.push({
    repoId: payload.repoId,
    fullName: payload.fullName,
    defaultBranch: payload.defaultBranch || 'main',
    projectId: payload.projectId,
    webhookConfigured: true,
    lastRepoSyncAt: null,
  });

  integration.linkedRepositories = filtered;
  await integration.save();

  await recordAuditLog({
    workspaceId: workspace._id,
    actorId: user._id,
    category: 'integration',
    action: 'github.repo_linked',
    outcome: 'success',
    targetType: 'project',
    targetId: payload.projectId,
    details: { repoFullName: payload.fullName },
    ipAddress: meta.ipAddress,
    requestId: meta.requestId,
  });

  return getGitHubStatus(workspace._id);
}

export async function unlinkRepository({ workspace, user, workspaceRole, fullName }) {
  if (!canManageGitHub(workspace, workspaceRole)) {
    throw new ForbiddenError('Insufficient permissions to unlink repositories');
  }

  const integration = await Integration.findOne({ workspaceId: workspace._id, provider: 'github' });
  if (!integration) throw new NotFoundError('GitHub integration not found');

  integration.linkedRepositories = integration.linkedRepositories.filter(
    (r) => r.fullName !== fullName
  );
  await integration.save();

  await recordAuditLog({
    workspaceId: workspace._id,
    actorId: user._id,
    category: 'integration',
    action: 'github.repo_unlinked',
    outcome: 'success',
    details: { repoFullName: fullName },
  });
}

async function upsertCodeActivityRecord({
  workspaceId,
  integrationId,
  projectId,
  repoFullName,
  activityType,
  externalId,
  webhookDeliveryId = null,
  title,
  url,
  authorUsername,
  branchName = '',
  prState = null,
  prNumber = null,
  occurredAt,
}) {
  const autoLinkedTasks = await resolveLinkedTaskIds(workspaceId, [title, branchName]);

  return CodeActivity.findOneAndUpdate(
    { workspaceId, repoFullName, activityType, externalId },
    {
      $set: {
        integrationId,
        projectId,
        webhookDeliveryId,
        title: String(title).slice(0, 500),
        url,
        authorUsername,
        branchName,
        prState,
        prNumber,
        occurredAt: occurredAt || new Date(),
      },
      ...(autoLinkedTasks.length > 0
        ? { $addToSet: { linkedTaskIds: { $each: autoLinkedTasks } } }
        : {}),
    },
    { upsert: true, new: true }
  );
}

export async function syncRepositoryActivity({ workspaceId, user, fullName }) {
  const integration = await Integration.findOne({ workspaceId, provider: 'github' }).select(
    '+accessTokenEncrypted'
  );
  if (!integration) {
    throw new NotFoundError('GitHub integration not found');
  }

  const repoLink = integration.linkedRepositories.find((r) => r.fullName === fullName);
  if (!repoLink) {
    throw new NotFoundError(`Repository ${fullName} is not linked to a project in this workspace`);
  }

  try {
    const accessToken = decryptSecret(integration.accessTokenEncrypted, getIntegrationEncryptionKey());
    const [commits, pulls, branches] = await Promise.all([
      githubAdapter.fetchCommits(accessToken, fullName),
      githubAdapter.fetchPullRequests(accessToken, fullName),
      githubAdapter.fetchBranches(accessToken, fullName),
    ]);

    let syncedCount = 0;

    for (const c of commits || []) {
      await upsertCodeActivityRecord({
        workspaceId,
        integrationId: integration._id,
        projectId: repoLink.projectId,
        repoFullName: fullName,
        activityType: 'commit',
        externalId: c.sha,
        title: (c.commit?.message || 'Commit').split('\n')[0],
        url: c.html_url,
        authorUsername: c.author?.login || c.commit?.author?.name || 'unknown',
        branchName: repoLink.defaultBranch,
        occurredAt: c.commit?.author?.date ? new Date(c.commit.author.date) : new Date(),
      });
      syncedCount += 1;
    }

    for (const pr of pulls || []) {
      const prState = pr.merged_at ? 'merged' : pr.state === 'closed' ? 'closed' : 'open';
      await upsertCodeActivityRecord({
        workspaceId,
        integrationId: integration._id,
        projectId: repoLink.projectId,
        repoFullName: fullName,
        activityType: 'pull_request',
        externalId: String(pr.number),
        title: pr.title,
        url: pr.html_url,
        authorUsername: pr.user?.login || 'unknown',
        branchName: pr.head?.ref || '',
        prState,
        prNumber: pr.number,
        occurredAt: pr.updated_at ? new Date(pr.updated_at) : new Date(),
      });
      syncedCount += 1;
    }

    for (const br of branches || []) {
      await upsertCodeActivityRecord({
        workspaceId,
        integrationId: integration._id,
        projectId: repoLink.projectId,
        repoFullName: fullName,
        activityType: 'branch',
        externalId: br.name,
        title: `Branch ${br.name}`,
        url: `https://github.com/${fullName}/tree/${encodeURIComponent(br.name)}`,
        authorUsername: integration.externalUsername,
        branchName: br.name,
        occurredAt: new Date(),
      });
      syncedCount += 1;
    }

    repoLink.lastRepoSyncAt = new Date();
    integration.lastSyncedAt = new Date();
    integration.status = 'active';
    integration.lastError = '';
    await integration.save();

    await recordActivity({
      workspaceId,
      actorId: user._id,
      projectId: repoLink.projectId,
      entityType: 'github',
      entityId: repoLink.projectId,
      action: 'github.repo_synced',
      summary: `${user.name} synchronized ${syncedCount} GitHub events from ${fullName}`,
    });

    emitToProject(repoLink.projectId, 'github:activity', {
      projectId: repoLink.projectId.toString(),
      repoFullName: fullName,
      syncedCount,
    });

    return { syncedCount, repoFullName: fullName };
  } catch (error) {
    if (error instanceof GitHubAuthRevokedError) {
      await markIntegrationStatus(integration._id, 'revoked', error.message);
      throw new UnauthorizedError(
        'GitHub access token was revoked. Please reconnect GitHub.',
        'GITHUB_TOKEN_REVOKED'
      );
    }
    await markIntegrationStatus(integration._id, 'error', error.message);
    throw new ExternalServiceError(`Synchronization failed: ${error.message}`);
  }
}

function verifyGitHubHmac(rawBodyBuffer, signatureHeader, secret) {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=') || !secret || !rawBodyBuffer) {
    return false;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBodyBuffer).digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function processGitHubWebhook({
  rawBodyBuffer,
  signatureHeader,
  eventHeader,
  deliveryId,
  meta = {},
}) {
  if (!rawBodyBuffer || rawBodyBuffer.length === 0) {
    throw new BadRequestError('Empty webhook payload');
  }

  let payload;
  try {
    payload = JSON.parse(rawBodyBuffer.toString('utf8'));
  } catch {
    throw new BadRequestError('Malformed JSON webhook payload');
  }

  const repoFullName = payload?.repository?.full_name;
  if (!repoFullName) {
    return { ignored: true, reason: 'missing_repository' };
  }

  const integrations = await Integration.find({
    provider: 'github',
    status: 'active',
    'linkedRepositories.fullName': repoFullName,
  }).select('+webhookSecretEncrypted');

  if (integrations.length === 0) {
    return { ignored: true, reason: 'unlinked_repository' };
  }

  // Verify HMAC against either per-integration secret or global fallback webhook secret
  const verifiedIntegrations = [];
  const encKey = getIntegrationEncryptionKey();
  for (const integ of integrations) {
    const perIntegrationSecret = integ.webhookSecretEncrypted
      ? decryptSecret(integ.webhookSecretEncrypted, encKey)
      : '';
    const secretToCheck = env.GITHUB_WEBHOOK_SECRET || perIntegrationSecret;
    if (verifyGitHubHmac(rawBodyBuffer, signatureHeader, secretToCheck)) {
      verifiedIntegrations.push(integ);
    }
  }

  if (verifiedIntegrations.length === 0) {
    await recordAuditLog({
      workspaceId: integrations[0].workspaceId,
      category: 'integration',
      action: 'github.webhook_rejected',
      outcome: 'denied',
      details: { repoFullName, deliveryId: deliveryId || null, reason: 'invalid_signature' },
      ipAddress: meta.ipAddress,
      requestId: meta.requestId,
    });
    throw new UnauthorizedError('Invalid GitHub webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  }

  if (deliveryId) {
    const duplicate = await CodeActivity.findOne({ webhookDeliveryId: deliveryId }).lean();
    if (duplicate) {
      return { duplicate: true, deliveryId };
    }
  }

  let processedEvents = 0;

  for (const integ of verifiedIntegrations) {
    const repoLink = integ.linkedRepositories.find((r) => r.fullName === repoFullName);
    if (!repoLink) continue;

    if (eventHeader === 'push') {
      const branchName = String(payload.ref || '').replace('refs/heads/', '');
      for (const commit of payload.commits || []) {
        await upsertCodeActivityRecord({
          workspaceId: integ.workspaceId,
          integrationId: integ._id,
          projectId: repoLink.projectId,
          repoFullName,
          activityType: 'commit',
          externalId: commit.id,
          webhookDeliveryId: deliveryId || null,
          title: String(commit.message || 'Commit').split('\n')[0],
          url: commit.url || `https://github.com/${repoFullName}/commit/${commit.id}`,
          authorUsername: commit.author?.username || commit.author?.name || 'unknown',
          branchName,
          occurredAt: commit.timestamp ? new Date(commit.timestamp) : new Date(),
        });
        processedEvents += 1;
      }
    } else if (eventHeader === 'pull_request' && payload.pull_request) {
      const pr = payload.pull_request;
      const prState = pr.merged ? 'merged' : pr.state === 'closed' ? 'closed' : 'open';
      await upsertCodeActivityRecord({
        workspaceId: integ.workspaceId,
        integrationId: integ._id,
        projectId: repoLink.projectId,
        repoFullName,
        activityType: 'pull_request',
        externalId: String(pr.number),
        webhookDeliveryId: deliveryId || null,
        title: pr.title,
        url: pr.html_url,
        authorUsername: pr.user?.login || 'unknown',
        branchName: pr.head?.ref || '',
        prState,
        prNumber: pr.number,
        occurredAt: pr.updated_at ? new Date(pr.updated_at) : new Date(),
      });
      processedEvents += 1;
    } else if (eventHeader === 'create' && payload.ref_type === 'branch') {
      await upsertCodeActivityRecord({
        workspaceId: integ.workspaceId,
        integrationId: integ._id,
        projectId: repoLink.projectId,
        repoFullName,
        activityType: 'branch',
        externalId: payload.ref,
        webhookDeliveryId: deliveryId || null,
        title: `Branch created: ${payload.ref}`,
        url: `https://github.com/${repoFullName}/tree/${encodeURIComponent(payload.ref)}`,
        authorUsername: payload.sender?.login || 'unknown',
        branchName: payload.ref,
        occurredAt: new Date(),
      });
      processedEvents += 1;
    }

    if (processedEvents > 0) {
      await recordActivity({
        workspaceId: integ.workspaceId,
        projectId: repoLink.projectId,
        entityType: 'github',
        entityId: repoLink.projectId,
        action: `github.webhook_${eventHeader}`,
        summary: `GitHub ${eventHeader} event received on ${repoFullName}`,
      });

      emitToProject(repoLink.projectId, 'github:activity', {
        projectId: repoLink.projectId.toString(),
        repoFullName,
        event: eventHeader,
        processedEvents,
      });
    }
  }

  return { processedEvents, event: eventHeader };
}

export async function listCodeActivities({
  workspaceId,
  user,
  workspaceRole,
  userTeamIds,
  query = {},
}) {
  const { page, limit, skip } = parsePagination(query, { defaultSortBy: 'occurredAt' });

  const projectFilter = buildProjectVisibilityFilter({
    workspaceId,
    userId: user._id,
    workspaceRole,
    userTeamIds,
  });
  const accessibleProjects = await Project.find(projectFilter).select('_id name key').lean();
  const projectMap = new Map(accessibleProjects.map((p) => [p._id.toString(), p]));
  let allowedProjectIds = accessibleProjects.map((p) => p._id);

  if (query.projectId && /^[0-9a-fA-F]{24}$/.test(query.projectId)) {
    if (!projectMap.has(query.projectId)) {
      throw new ForbiddenError('Access denied to this project');
    }
    allowedProjectIds = [query.projectId];
  }

  if (allowedProjectIds.length === 0) {
    return { activities: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
  }

  const filter = {
    workspaceId,
    projectId: { $in: allowedProjectIds },
  };
  if (query.activityType && ['commit', 'pull_request', 'branch'].includes(query.activityType)) {
    filter.activityType = query.activityType;
  }
  if (query.repoFullName) {
    filter.repoFullName = query.repoFullName;
  }
  if (query.taskId && /^[0-9a-fA-F]{24}$/.test(query.taskId)) {
    filter.linkedTaskIds = query.taskId;
  }

  const [items, total] = await Promise.all([
    CodeActivity.find(filter)
      .sort({ occurredAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('linkedTaskIds', 'taskKey title status')
      .lean(),
    CodeActivity.countDocuments(filter),
  ]);

  return {
    activities: items.map((item) => {
      const proj = projectMap.get(item.projectId.toString());
      return {
        id: item._id.toString(),
        projectId: item.projectId.toString(),
        project: proj ? { id: proj._id.toString(), name: proj.name, key: proj.key } : null,
        repoFullName: item.repoFullName,
        activityType: item.activityType,
        externalId: item.externalId,
        title: item.title,
        url: item.url,
        authorUsername: item.authorUsername,
        branchName: item.branchName,
        prState: item.prState,
        prNumber: item.prNumber,
        linkedTasks: (item.linkedTaskIds || []).map((t) => ({
          id: t._id.toString(),
          taskKey: t.taskKey,
          title: t.title,
          status: t.status,
        })),
        occurredAt: item.occurredAt,
      };
    }),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function linkCodeActivityToTask({
  workspaceId,
  activityId,
  taskId,
  user,
  workspaceRole,
  userTeamIds,
  teamRolesMap,
}) {
  const [activity, task] = await Promise.all([
    CodeActivity.findOne({ _id: activityId, workspaceId }),
    Task.findOne({ _id: taskId, workspaceId }),
  ]);

  if (!activity || !task) {
    throw new NotFoundError('Code activity or task not found in this workspace');
  }

  await assertProjectAccess(
    {
      workspaceId,
      projectId: task.projectId,
      userId: user._id,
      workspaceRole,
      userTeamIds,
      teamRolesMap,
    },
    { requireWrite: true }
  );

  await CodeActivity.updateOne(
    { _id: activity._id, workspaceId },
    { $addToSet: { linkedTaskIds: task._id } }
  );
}
