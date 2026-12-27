import {
  createLabel,
  listLabels,
  updateLabel,
  deleteLabel,
} from './label.service.js';
import {
  createLabelSchema,
  updateLabelSchema,
} from './label.validation.js';

export async function createLabelHandler(req, res, next) {
  try {
    const validated = createLabelSchema.parse(req.body);
    const label = await createLabel({
      workspaceId: req.workspace._id,
      createdBy: req.user._id,
      data: validated,
    });
    return res.status(201).json({ label });
  } catch (err) {
    next(err);
  }
}

export async function listLabelsHandler(req, res, next) {
  try {
    const { teamId } = req.query;
    if (teamId !== undefined && typeof teamId !== 'string') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'teamId must be a string',
          details: [],
        },
      });
    }
    const labels = await listLabels({
      workspaceId: req.workspace._id,
      userId: req.user._id,
      teamId: teamId || null,
    });
    return res.status(200).json({ data: labels });
  } catch (err) {
    next(err);
  }
}

export async function updateLabelHandler(req, res, next) {
  try {
    const validated = updateLabelSchema.parse(req.body);
    const label = await updateLabel({
      labelId: req.params.labelId,
      workspaceId: req.workspace._id,
      updates: validated,
    });
    return res.status(200).json({ label });
  } catch (err) {
    next(err);
  }
}

export async function deleteLabelHandler(req, res, next) {
  try {
    const result = await deleteLabel({
      labelId: req.params.labelId,
      workspaceId: req.workspace._id,
    });
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
