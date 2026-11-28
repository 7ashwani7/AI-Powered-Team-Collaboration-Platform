export function resolveNotificationLink(notif) {
  switch (notif.entityType) {
    case 'project':
      return `/projects/${notif.entityId}`;
    case 'task':
      return '/tasks';
    case 'meeting':
      return `/meetings/${notif.entityId}`;
    case 'document':
      return `/documents/${notif.entityId}`;
    case 'team':
      return `/teams/${notif.entityId}`;
    case 'workspace':
      return '/settings/workspace';
    case 'integration':
      return '/code-activity';
    case 'ai_recommendation':
      return '/ai-recommendations';
    default:
      return '/notifications';
  }
}
