import express from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as apiKeyController from './apiKey.controller.js';

const router = express.Router();

router.use(requireAuth);

router.get('/', apiKeyController.listApiKeys);
router.post('/', apiKeyController.createApiKey);
router.delete('/:id', apiKeyController.revokeApiKey);

export default router;

