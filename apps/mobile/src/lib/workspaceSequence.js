const DEFAULT_RESOURCES = ['teams', 'members', 'labels', 'projects'];

/**
 * Monotonic generation and per-resource request guard for WorkspaceContext.
 * Pure JS so both WorkspaceContext and Node unit tests run the exact same logic.
 */
export function createWorkspaceSequence(resources = DEFAULT_RESOURCES) {
  let generation = 0;
  const tokens = {};
  for (const resource of resources) {
    tokens[resource] = 0;
  }
  let writeChain = Promise.resolve();

  function bumpAllTokens() {
    for (const resource of Object.keys(tokens)) {
      tokens[resource] += 1;
    }
  }

  return {
    getGeneration() {
      return generation;
    },

    getResourceToken(resource) {
      return tokens[resource] ?? 0;
    },

    /** Synchronously advance workspace generation and invalidate all resource tokens. */
    switchWorkspace() {
      generation += 1;
      bumpAllTokens();
      return generation;
    },

    /** Start a new request for a single resource and return its validity handle. */
    beginResource(resource) {
      if (!(resource in tokens)) {
        tokens[resource] = 0;
      }
      tokens[resource] += 1;
      return { generation, token: tokens[resource] };
    },

    /** Return true only when both the workspace generation and resource token match. */
    isCurrent(resource, handle) {
      if (!handle || typeof handle !== 'object') return false;
      return handle.generation === generation && handle.token === (tokens[resource] ?? 0);
    },

    /** Invalidate the current workspace generation and all resource tokens (sign-out/unmount). */
    invalidateAll() {
      generation += 1;
      bumpAllTokens();
      return generation;
    },

    /** Serialize async preference writes so older writes never overwrite newer ones. */
    serializeWrite(fn) {
      const next = writeChain.then(
        () => fn(),
        () => fn()
      );
      writeChain = next.catch(() => {});
      return next;
    },
  };
}
