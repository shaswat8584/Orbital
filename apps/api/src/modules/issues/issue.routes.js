import { Router } from 'express';
import * as issueController from './issue.controller.js';
import { requireAuth, requireIssueAccess } from '../../middleware/auth.js';
import { issueCommentsRouter } from '../comments/comment.routes.js';

const router = Router();

router.get('/:issueId', requireAuth, requireIssueAccess, issueController.getIssue);
router.patch('/:issueId', requireAuth, requireIssueAccess, issueController.updateIssue);
router.delete('/:issueId', requireAuth, requireIssueAccess, issueController.deleteIssue);

// Sub-routes for comments and activities
router.use('/:issueId', issueCommentsRouter);

export default router;
