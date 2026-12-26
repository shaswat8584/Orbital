import * as viewService from './view.service.js';
import { createSavedViewSchema, updateSavedViewSchema } from './view.validation.js';

export async function createSavedView(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const validatedData = createSavedViewSchema.parse(req.body);
    const view = await viewService.createSavedView({
      workspaceId,
      ownerId: req.user._id,
      data: validatedData,
    });
    res.status(201).json({
      status: 'success',
      data: { view },
    });
  } catch (error) {
    next(error);
  }
}

export async function listSavedViews(req, res, next) {
  try {
    const workspaceId = req.params.workspaceId;
    const rawScope = req.query.scope;
    if (rawScope !== undefined && typeof rawScope !== 'string') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'scope must be a string',
          details: [],
        },
      });
    }
    const scope = rawScope || 'issues';
    const views = await viewService.listSavedViews({
      workspaceId,
      userId: req.user._id,
      scope,
    });
    res.status(200).json({
      status: 'success',
      data: views,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSavedView(req, res, next) {
  try {
    const { viewId } = req.params;
    const workspaceId = req.workspace._id;
    const view = await viewService.getSavedView(viewId, workspaceId, req.user._id);
    res.status(200).json({
      status: 'success',
      data: { view },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSavedView(req, res, next) {
  try {
    const { viewId } = req.params;
    const workspaceId = req.workspace._id;
    const validatedData = updateSavedViewSchema.parse(req.body);
    const view = await viewService.updateSavedView({
      viewId,
      workspaceId,
      userId: req.user._id,
      userRole: req.membership.role,
      updates: validatedData,
    });
    res.status(200).json({
      status: 'success',
      data: { view },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteSavedView(req, res, next) {
  try {
    const { viewId } = req.params;
    const workspaceId = req.workspace._id;
    await viewService.deleteSavedView({
      viewId,
      workspaceId,
      userId: req.user._id,
      userRole: req.membership.role,
    });
    res.status(200).json({
      status: 'success',
      message: 'Saved view deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}
