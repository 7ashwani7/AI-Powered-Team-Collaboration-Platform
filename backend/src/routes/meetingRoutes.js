import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import * as meetingController from '../controllers/meetingController.js';
import {
  addActionItemSchema,
  convertActionItemSchema,
  createMeetingSchema,
  meetingIdParamSchema,
  rsvpSchema,
  updateActionItemSchema,
  updateMeetingNotesSchema,
  updateMeetingSchema,
} from '../validators/meetingValidators.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/', meetingController.listMeetings);
router.post('/', validateRequest(createMeetingSchema), meetingController.createMeeting);
router.get('/:meetingId', validateRequest(meetingIdParamSchema), meetingController.getMeeting);
router.patch('/:meetingId', validateRequest(updateMeetingSchema), meetingController.updateMeeting);
router.patch('/:meetingId/rsvp', validateRequest(rsvpSchema), meetingController.updateRsvp);
router.put(
  '/:meetingId/notes',
  validateRequest(updateMeetingNotesSchema),
  meetingController.updateNotes
);
router.post(
  '/:meetingId/action-items',
  validateRequest(addActionItemSchema),
  meetingController.addActionItem
);
router.patch(
  '/:meetingId/action-items/:itemId',
  validateRequest(updateActionItemSchema),
  meetingController.updateActionItem
);
router.post(
  '/:meetingId/action-items/:itemId/convert',
  validateRequest(convertActionItemSchema),
  meetingController.convertActionItem
);

export default router;
