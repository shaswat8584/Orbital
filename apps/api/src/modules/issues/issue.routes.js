import { Router } from 'express';
import * as issueController from './issue.controller.js';
import { requireAuth, requireIssueAccess } from '../../middleware/auth.js';

const router = Router();

router.get('/:issueId', requireAuth, requireIssueAccess, issueController.getIssue);
router.patch('/:issueId', requireAuth, requireIssueAccess, issueController.updateIssue);
router.delete('/:issueId', requireAuth, requireIssueAccess, issueController.deleteIssue);

export default router;
