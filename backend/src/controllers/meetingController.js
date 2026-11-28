import { sendSuccess } from '../utils/apiResponse.js';
import * as meetingService from '../services/meetingService.js';

function getMeta(req) {
  return { ipAddress: req.ip || '', requestId: req.requestId || '' };
}

function getAccessCtx(req) {
  return {
    workspaceId: req.workspaceId,
    user: req.user,
    workspaceRole: req.workspaceRole,
    userTeamIds: req.userTeamIds,
    teamRolesMap: req.teamRolesMap,
  };
}

export async function listMeetings(req, res, next) {
  try {
    const result = await meetingService.listMeetings({
      ...getAccessCtx(req),
      query: req.query,
    });
    return sendSuccess(res, { meetings: result.meetings }, { meta: result.meta });
  } catch (error) {
    return next(error);
  }
}

export async function createMeeting(req, res, next) {
  try {
    const meeting = await meetingService.createMeeting({
      ...getAccessCtx(req),
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, { meeting }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function getMeeting(req, res, next) {
  try {
    const meeting = await meetingService.getMeetingDetails({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
    });
    return sendSuccess(res, { meeting });
  } catch (error) {
    return next(error);
  }
}

export async function updateMeeting(req, res, next) {
  try {
    const meeting = await meetingService.updateMeeting({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
      payload: req.body,
    });
    return sendSuccess(res, { meeting });
  } catch (error) {
    return next(error);
  }
}

export async function updateRsvp(req, res, next) {
  try {
    const participant = await meetingService.updateParticipantRsvp({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
      payload: req.body,
    });
    return sendSuccess(res, { participant });
  } catch (error) {
    return next(error);
  }
}

export async function updateNotes(req, res, next) {
  try {
    const notes = await meetingService.updateMeetingNotes({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
      payload: req.body,
    });
    return sendSuccess(res, { notes });
  } catch (error) {
    return next(error);
  }
}

export async function addActionItem(req, res, next) {
  try {
    const actionItem = await meetingService.addMeetingActionItem({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
      payload: req.body,
    });
    return sendSuccess(res, { actionItem }, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}

export async function updateActionItem(req, res, next) {
  try {
    const actionItem = await meetingService.updateMeetingActionItem({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
      itemId: req.params.itemId,
      payload: req.body,
    });
    return sendSuccess(res, { actionItem });
  } catch (error) {
    return next(error);
  }
}

export async function convertActionItem(req, res, next) {
  try {
    const result = await meetingService.convertActionItemToTask({
      ...getAccessCtx(req),
      meetingId: req.params.meetingId,
      itemId: req.params.itemId,
      payload: req.body,
      meta: getMeta(req),
    });
    return sendSuccess(res, result, { statusCode: 201 });
  } catch (error) {
    return next(error);
  }
}
