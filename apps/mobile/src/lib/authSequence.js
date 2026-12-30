/**
 * Monotonic request-sequence guard for auth bootstrap and /auth/me loads.
 * Pure JS so both AuthContext and Node unit tests execute the exact same logic.
 */
export function createAuthSequence() {
  let profileSeq = 0;
  let authEventSeq = 0;
  let activeIdentity = null;

  return {
    getProfileSeq() {
      return profileSeq;
    },

    getAuthEventSeq() {
      return authEventSeq;
    },

    getActiveIdentity() {
      return activeIdentity;
    },

    /** Capture the sequence before an async getSession() bootstrap call. */
    beginBootstrap() {
      return authEventSeq;
    },

    /** Accept a bootstrap result only if no newer auth event or sign-out fired. */
    shouldApplyBootstrap(bootstrapToken, userId = null) {
      if (bootstrapToken !== authEventSeq) {
        return false;
      }
      authEventSeq += 1;
      activeIdentity = userId ?? null;
      return true;
    },

    /** Record an auth state change (sign-in, sign-out, token refresh, or unmount). */
    markAuthEvent(userId = null) {
      authEventSeq += 1;
      const nextIdentity = userId ?? null;
      const identityChanged = nextIdentity !== activeIdentity;
      activeIdentity = nextIdentity;
      if (identityChanged) {
        profileSeq += 1;
      }
      return { identityChanged, profileSeq, authEventSeq };
    },

    /** Start a new profile fetch request and invalidate any older in-flight fetch. */
    beginProfileLoad(userId) {
      profileSeq += 1;
      activeIdentity = userId ?? null;
      return profileSeq;
    },

    /** Check whether a reserved profile request ID is still the active one. */
    isProfileCurrent(requestId) {
      return requestId === profileSeq;
    },

    /** Invalidate all in-flight profile fetches without resetting the counter. */
    invalidateProfile() {
      profileSeq += 1;
      activeIdentity = null;
      return profileSeq;
    },

    /** Invalidate both pending bootstrap reads and pending/deferred profile loads. */
    invalidateAll() {
      authEventSeq += 1;
      profileSeq += 1;
      activeIdentity = null;
      return { authEventSeq, profileSeq };
    },

    /** Apply a completion callback only when requestId is still current. */
    applyIfCurrent(requestId, fn) {
      if (requestId !== profileSeq) {
        return false;
      }
      fn();
      return true;
    },
  };
}
