/**
 * Strips delimiter escape attempts and control tokens before wrapping untrusted text in XML tags.
 */
export function sanitizeUntrustedText(text, maxChars = 12000) {
  return String(text || '')
    .replace(/<\/?untrusted_data[^>]*>/gi, '[TAG_REMOVED]')
    .replace(/<\|(?:im_start|im_end|endoftext|system|assistant)\|>/gi, '[CONTROL_REMOVED]')
    .slice(0, maxChars)
    .trim();
}

export function wrapUntrustedBlock(label, text, maxChars = 12000) {
  const safe = sanitizeUntrustedText(text, maxChars);
  return `<untrusted_data label="${String(label).replace(/[^a-zA-Z0-9_-]/g, '_')}">\n${safe}\n</untrusted_data>`;
}

export function sanitizeUserQuestion(question) {
  return sanitizeUntrustedText(question, 1500);
}

export function parseStructuredAIJson(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;

  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

const VALID_ACTION_TYPES = new Set([
  'create_task',
  'update_task_priority',
  'reassign_task',
  'update_task_due_date',
  'flag_project_at_risk',
  'archive_inactive_project',
]);

/**
 * Strictly validates that AI-proposed mutations target only authorized workspace entities.
 * Neutralizes indirect prompt injection attempts trying to alter out-of-scope entities.
 */
export function filterVerifiedRecommendations(
  proposals = [],
  { allowedProjectIds = new Set(), allowedTaskIds = new Set(), allowedMeetingIds = new Set(), allowedMemberIds = new Set() }
) {
  if (!Array.isArray(proposals)) return [];

  const accepted = [];
  for (const item of proposals) {
    if (!item || typeof item !== 'object') continue;
    if (!VALID_ACTION_TYPES.has(item.actionType)) continue;
    if (!item.title || !item.rationale || !item.targetEntityType || !item.targetEntityId) continue;

    const targetId = String(item.targetEntityId);
    let targetAuthorized = false;
    if (item.targetEntityType === 'project') targetAuthorized = allowedProjectIds.has(targetId);
    if (item.targetEntityType === 'task') targetAuthorized = allowedTaskIds.has(targetId);
    if (item.targetEntityType === 'meeting') targetAuthorized = allowedMeetingIds.has(targetId);

    if (!targetAuthorized) continue;

    const payload = { ...(item.proposedPayload || {}) };
    if (payload.projectId && !allowedProjectIds.has(String(payload.projectId))) {
      continue;
    }
    if (payload.assigneeId && !allowedMemberIds.has(String(payload.assigneeId))) {
      delete payload.assigneeId;
    }
    if (Array.isArray(payload.assignees)) {
      payload.assignees = payload.assignees
        .map(String)
        .filter((id) => allowedMemberIds.has(id));
    }

    accepted.push({
      actionType: item.actionType,
      title: String(item.title).slice(0, 180),
      rationale: String(item.rationale).slice(0, 1800),
      targetEntityType: item.targetEntityType,
      targetEntityId: targetId,
      proposedPayload: payload,
    });
  }

  return accepted.slice(0, 10);
}
