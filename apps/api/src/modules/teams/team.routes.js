import { Router } from 'express';
import * as teamController from './team.controller.js';
import * as issueController from '../issues/issue.controller.js';
import {
  requireAuth,
  requireTeamAccess,
  requireTeamLead,
} from '../../middleware/auth.js';

const router = Router();

// Team-level routes (require active team access)
router.get('/:teamId', requireAuth, requireTeamAccess, teamController.getTeam);

// Team issues
router.get('/:teamId/issues', requireAuth, requireTeamAccess, issueController.listTeamIssues);
router.post('/:teamId/issues', requireAuth, requireTeamAccess, issueController.createIssue);

router.patch(
  '/:teamId',
  requireAuth,
  requireTeamAccess,
  requireTeamLead,
  teamController.updateTeam
);

router.delete(
  '/:teamId',
  requireAuth,
  requireTeamAccess,
  requireTeamLead,
  teamController.deleteTeam
);


router.get(
  '/:teamId/members',
  requireAuth,
  requireTeamAccess,
  teamController.listTeamMembers
);

router.post(
  '/:teamId/members',
  requireAuth,
  requireTeamAccess,
  requireTeamLead,
  teamController.addTeamMember
);

router.delete(
  '/:teamId/members/:userId',
  requireAuth,
  requireTeamAccess,
  requireTeamLead,
  teamController.removeTeamMember
);

router.patch(
  '/:teamId/statuses',
  requireAuth,
  requireTeamAccess,
  requireTeamLead,
  teamController.updateStatuses
);

export default router;
