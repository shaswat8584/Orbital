const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUUID(val) {
  return typeof val === 'string' && UUID_REGEX.test(val);
}

export function serialize(record) {
  if (record === null || record === undefined) return record;
  if (Array.isArray(record)) return record.map(serialize);
  if (record instanceof Date) return record;
  if (typeof record !== 'object') return record;

  const result = { ...record };

  // Ensure both id and _id exist for compatibility across the codebase
  if (result.id && !result._id) {
    result._id = result.id;
  } else if (result._id && !result.id) {
    result.id = result._id;
  }

  // Workspace membership status compatibility
  if (
    result.role !== undefined &&
    result.workspaceId &&
    result.userId &&
    result.status === undefined
  ) {
    result.status = 'active';
  }

  // User preferences compatibility
  if (
    result.email &&
    result.name &&
    !result.token &&
    result.preferences === undefined
  ) {
    result.preferences = { theme: 'dark' };
  }

  // Add toJSON method for any code calling .toJSON() using dynamic `this`
  if (!result.toJSON) {
    result.toJSON = function () {
      const copy = { ...this };
      delete copy.toJSON;
      return copy;
    };
  }

  // Recurse into nested objects
  for (const [key, value] of Object.entries(result)) {
    if (value && typeof value === 'object' && !(value instanceof Date) && key !== 'toJSON') {
      result[key] = serialize(value);
    }
  }

  return result;
}
