import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { TeamMember } from '../models/TeamMember.js';
import { Project } from '../models/Project.js';
import { canViewProject } from '../services/projectService.js';

let ioInstance = null;

/**
 * Initializes Socket.IO with JWT authentication, active session verification,
 * and workspace/project room isolation.
 */
export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGINS,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = verifyAccessToken(token);
      const [user, session] = await Promise.all([
        User.findById(decoded.sub).lean(),
        Session.findOne({
          _id: decoded.sid,
          userId: decoded.sub,
          isRevoked: false,
          expiresAt: { $gt: new Date() },
        }).lean(),
      ]);

      if (!user || user.accountStatus !== 'active' || user.tokenVersion !== decoded.tv || !session) {
        return next(new Error('Session invalid or revoked'));
      }

      socket.data.userId = user._id.toString();
      socket.data.workspaceId = null;
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    socket.on('workspace:subscribe', async (workspaceId, ack) => {
      try {
        if (!mongoose.isValidObjectId(workspaceId)) {
          ack?.({ ok: false, error: 'Invalid workspaceId' });
          return;
        }
        const member = await WorkspaceMember.findOne({
          workspaceId,
          userId,
          status: 'active',
        }).lean();

        if (!member) {
          ack?.({ ok: false, error: 'Workspace access denied' });
          return;
        }

        // Leave prior workspace & project rooms before joining new workspace room
        for (const room of socket.rooms) {
          if (room.startsWith('workspace:') || room.startsWith('project:')) {
            socket.leave(room);
          }
        }

        socket.data.workspaceId = String(workspaceId);
        socket.data.workspaceRole = member.role;
        socket.join(`workspace:${workspaceId}`);
        ack?.({ ok: true, workspaceId: String(workspaceId) });
      } catch (err) {
        logger.error('workspace:subscribe error', { error: err.message });
        ack?.({ ok: false, error: 'Subscription failed' });
      }
    });

    socket.on('project:subscribe', async (projectId, ack) => {
      try {
        const workspaceId = socket.data.workspaceId;
        if (!workspaceId || !mongoose.isValidObjectId(projectId)) {
          ack?.({ ok: false, error: 'Workspace context and valid projectId required' });
          return;
        }

        const [project, teamMemberships] = await Promise.all([
          Project.findOne({ _id: projectId, workspaceId }).lean(),
          TeamMember.find({ workspaceId, userId }).select('teamId').lean(),
        ]);

        const userTeamIds = teamMemberships.map((t) => t.teamId);
        if (
          !project ||
          !canViewProject(project, {
            userId,
            workspaceRole: socket.data.workspaceRole,
            userTeamIds,
          })
        ) {
          ack?.({ ok: false, error: 'Project access denied' });
          return;
        }

        socket.join(`project:${projectId}`);
        ack?.({ ok: true, projectId: String(projectId) });
      } catch (err) {
        logger.error('project:subscribe error', { error: err.message });
        ack?.({ ok: false, error: 'Project subscription failed' });
      }
    });

    socket.on('project:unsubscribe', (projectId) => {
      socket.leave(`project:${projectId}`);
    });
  });

  ioInstance = io;
  return io;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitToWorkspace(workspaceId, event, payload) {
  if (!ioInstance || !workspaceId) return;
  ioInstance.to(`workspace:${workspaceId}`).emit(event, payload);
}

export function emitToProject(projectId, event, payload) {
  if (!ioInstance || !projectId) return;
  ioInstance.to(`project:${projectId}`).emit(event, payload);
}
