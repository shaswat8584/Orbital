import * as searchService from './search.service.js';
import { searchQuerySchema } from './search.validation.js';

export async function searchWorkspace(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const { q, type, limit } = searchQuerySchema.parse(req.query);

    const results = await searchService.performWorkspaceSearch({
      workspaceId,
      userId: req.user._id,
      query: q,
      type,
      limit,
    });

    res.status(200).json({
      status: 'success',
      data: results,
    });
  } catch (error) {
    next(error);
  }
}
