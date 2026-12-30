import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSequence } from '../src/lib/authSequence.js';

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('ignores stale profile resolution and rejection after sign-out and sign-in as B', async () => {
  const seq = createAuthSequence();
  const state = { profile: null, error: null, loading: false };

  const loadA = createDeferred();
  const loadB = createDeferred();

  const reqA = seq.beginProfileLoad('user-a');
  state.loading = true;

  // Sign out A
  seq.invalidateProfile();
  state.profile = null;
  state.error = null;
  state.loading = false;

  // Sign in as B and start loading B's profile
  const reqB = seq.beginProfileLoad('user-b');
  state.loading = true;

  const taskB = loadB.promise.then((user) => {
    seq.applyIfCurrent(reqB, () => {
      state.profile = user;
      state.error = null;
      state.loading = false;
    });
  });

  const taskA = loadA.promise
    .then((user) => {
      seq.applyIfCurrent(reqA, () => {
        state.profile = user;
        state.error = null;
        state.loading = false;
      });
    })
    .catch((err) => {
      seq.applyIfCurrent(reqA, () => {
        state.error = err.message;
        state.loading = false;
      });
    });

  // B finishes first
  loadB.resolve({ id: 'user-b', name: 'Bravo' });
  await taskB;
  assert.deepEqual(state, {
    profile: { id: 'user-b', name: 'Bravo' },
    error: null,
    loading: false,
  });

  // A rejects late — must not overwrite B's state
  loadA.reject(new Error('stale failure'));
  await taskA;
  assert.deepEqual(state, {
    profile: { id: 'user-b', name: 'Bravo' },
    error: null,
    loading: false,
  });
});

test('ignores late bootstrap getSession result after sign-out event', async () => {
  const seq = createAuthSequence();
  const bootstrapDeferred = createDeferred();
  const bootstrapToken = seq.beginBootstrap();

  // Sign-out event arrives before getSession() resolves
  seq.markAuthEvent(null);

  bootstrapDeferred.resolve({ user: { id: 'stale-user' } });
  const session = await bootstrapDeferred.promise;

  const applied = seq.shouldApplyBootstrap(bootstrapToken, session.user.id);
  assert.equal(applied, false);
  assert.equal(seq.getActiveIdentity(), null);
});

test('profile sequence increases monotonically and never resets to 0 on invalidate', () => {
  const seq = createAuthSequence();
  const first = seq.beginProfileLoad('user-a');
  const invalidated = seq.invalidateProfile();
  const second = seq.beginProfileLoad('user-b');
  assert.ok(first > 0);
  assert.ok(invalidated > first);
  assert.ok(second > invalidated);
});

test('deferred timer reserved for A does not start or commit after logout fires before timer', async () => {
  const seq = createAuthSequence();
  const state = { session: null, user: null, fetchStarted: false };

  // A signs in and reserves a profile request ID before scheduling its deferred timer.
  state.session = { user: { id: 'user-a' } };
  const reservedA = seq.beginProfileLoad('user-a');
  const deferredTimer = () => {
    if (!seq.isProfileCurrent(reservedA)) return;
    state.fetchStarted = true;
    seq.applyIfCurrent(reservedA, () => {
      state.user = { id: 'user-a', name: 'Alpha' };
    });
  };

  // Logout fires before the timer executes.
  seq.invalidateAll();
  state.session = null;
  state.user = null;

  // Flush the deferred timer — must be a complete no-op.
  deferredTimer();
  assert.equal(state.fetchStarted, false);
  assert.equal(state.session, null);
  assert.equal(state.user, null);
});

test('invalidateAll discards both pending bootstrap reads and pending profile requests', async () => {
  const seq = createAuthSequence();
  const bootstrapToken = seq.beginBootstrap();
  const requestId = seq.beginProfileLoad('user-a');

  seq.invalidateAll();

  assert.equal(seq.shouldApplyBootstrap(bootstrapToken, 'user-a'), false);
  assert.equal(seq.isProfileCurrent(requestId), false);
  assert.equal(seq.getActiveIdentity(), null);
});
