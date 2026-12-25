import { Router } from 'express';
import * as issueController from './issue.controller.js';
import { requireAuth, requireIssueAccess } from '../../middleware/auth.js';
import { issueCommentsRouter } from '../comments/comment.routes.js';
import { issueLinksRouter } from '../integrations/github/github.routes.js';

const router = Router();

router.get('/:issueId', requireAuth, requireIssueAccess, issueController.getIssue);
router.patch('/:issueId', requireAuth, requireIssueAccess, issueController.updateIssue);
router.delete('/:issueId', requireAuth, requireIssueAccess, issueController.deleteIssue);

// Sub-routes for links, comments, and activities
router.use('/:issueId/links', issueLinksRouter);
router.use('/:issueId', issueCommentsRouter);

export default router;
