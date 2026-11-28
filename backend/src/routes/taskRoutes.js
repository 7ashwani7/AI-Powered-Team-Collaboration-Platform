import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { requireWorkspaceContext } from '../middleware/workspace.js';
import { validateRequest } from '../middleware/validate.js';
import { attachmentUploadMiddleware } from '../integrations/storage/storageService.js';
import * as taskController from '../controllers/taskController.js';
import {
  attachmentParamSchema,
  commentCreateSchema,
  commentDeleteSchema,
  commentUpdateSchema,
  createTaskSchema,
  dependencyRemoveSchema,
  dependencySchema,
  subtaskCreateSchema,
  subtaskDeleteSchema,
  subtaskUpdateSchema,
  taskIdParamSchema,
  updateTaskSchema,
} from '../validators/taskValidators.js';

const router = Router();

router.use(authenticateJWT, requireWorkspaceContext);

router.get('/', taskController.listTasks);
router.post('/', validateRequest(createTaskSchema), taskController.createTask);
router.get('/:taskId', validateRequest(taskIdParamSchema), taskController.getTask);
router.patch('/:taskId', validateRequest(updateTaskSchema), taskController.updateTask);
router.delete('/:taskId', validateRequest(taskIdParamSchema), taskController.deleteTask);

// Subtasks
router.post('/:taskId/subtasks', validateRequest(subtaskCreateSchema), taskController.createSubtask);
router.patch(
  '/:taskId/subtasks/:subtaskId',
  validateRequest(subtaskUpdateSchema),
  taskController.updateSubtask
);
router.delete(
  '/:taskId/subtasks/:subtaskId',
  validateRequest(subtaskDeleteSchema),
  taskController.deleteSubtask
);

// Dependencies
router.post(
  '/:taskId/dependencies',
  validateRequest(dependencySchema),
  taskController.addDependency
);
router.delete(
  '/:taskId/dependencies/:targetTaskId',
  validateRequest(dependencyRemoveSchema),
  taskController.removeDependency
);

// Comments
router.post('/:taskId/comments', validateRequest(commentCreateSchema), taskController.addComment);
router.patch(
  '/:taskId/comments/:commentId',
  validateRequest(commentUpdateSchema),
  taskController.updateComment
);
router.delete(
  '/:taskId/comments/:commentId',
  validateRequest(commentDeleteSchema),
  taskController.deleteComment
);

// Attachments
router.post(
  '/:taskId/attachments',
  validateRequest(taskIdParamSchema),
  attachmentUploadMiddleware.single('file'),
  taskController.uploadAttachment
);
router.get(
  '/:taskId/attachments/:attachmentId',
  validateRequest(attachmentParamSchema),
  taskController.downloadAttachment
);
router.delete(
  '/:taskId/attachments/:attachmentId',
  validateRequest(attachmentParamSchema),
  taskController.deleteAttachment
);

export default router;
