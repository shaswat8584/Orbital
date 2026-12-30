import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceSequence } from '../src/lib/workspaceSequence.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('A -> B -> A switch rejects stale deferred responses from earlier generation', async () => {
  const seq = createWorkspaceSequence();
  const applied = [];

  // Enter workspace A (gen 1)
  const genA1 = seq.switchWorkspace();
  const teamsA1 = seq.beginResource('teams');
  const reqA1 = deferred();

  // Switch to workspace B (gen 2)
  const genB = seq.switchWorkspace();
  const teamsB = seq.beginResource('teams');
  const reqB = deferred();

  // Switch back to workspace A (gen 3)
  const genA2 = seq.switchWorkspace();
  const teamsA2 = seq.beginResource('teams');
  const reqA2 = deferred();

  assert.equal(genA1 < genB && genB < genA2, true);

  const settle = (req, handle, label) =>
    req.promise.then((value) => {
      if (seq.isCurrent('teams', handle)) {
        applied.push(`${label}:${value}`);
      }
    });

  const p1 = settle(reqA1, teamsA1, 'A1');
  const p2 = settle(reqB, teamsB, 'B');
  const p3 = settle(reqA2, teamsA2, 'A2');

  // Resolve out of order: A1 last, B first, A2 middle
  reqB.resolve('b-teams');
  reqA2.resolve('a2-teams');
  reqA1.resolve('a1-teams');

  await Promise.all([p1, p2, p3]);
  assert.deepEqual(applied, ['A2:a2-teams']);
});

test('stale retry error for one resource does not invalidate newer retry or sibling resources', async () => {
  const seq = createWorkspaceSequence();
  seq.switchWorkspace();

  const membersInitial = seq.beginResource('members');
  const teamsHandle = seq.beginResource('teams');
  const membersRetry = seq.beginResource('members');

  assert.equal(seq.isCurrent('members', membersInitial), false);
  assert.equal(seq.isCurrent('members', membersRetry), true);
  assert.equal(seq.isCurrent('teams', teamsHandle), true);

  // Even if the older request fails later, its handle is rejected
  const errors = [];
  const oldFail = deferred();
  const handleFail = oldFail.promise.catch((err) => {
    if (seq.isCurrent('members', membersInitial)) {
      errors.push(err.message);
    }
  });
  oldFail.reject(new Error('stale failure'));
  await handleFail;

  assert.deepEqual(errors, []);
});

test('invalidateAll bumps generation and invalidates all resource handles (sign-out/unmount)', () => {
  const seq = createWorkspaceSequence();
  const gen1 = seq.switchWorkspace();
  const handles = {
    teams: seq.beginResource('teams'),
    members: seq.beginResource('members'),
    labels: seq.beginResource('labels'),
    projects: seq.beginResource('projects'),
  };

  const gen2 = seq.invalidateAll();
  assert.ok(gen2 > gen1);

  for (const [resource, handle] of Object.entries(handles)) {
    assert.equal(seq.isCurrent(resource, handle), false);
  }
});

test('serializeWrite preserves strict FIFO order even when earlier writes are slower or reject', async () => {
  const seq = createWorkspaceSequence();
  const order = [];
  const first = deferred();
  const second = deferred();

  const w1 = seq.serializeWrite(async () => {
    await first.promise;
    order.push('first');
    throw new Error('disk hiccup');
  });

  const w2 = seq.serializeWrite(async () => {
    await second.promise;
    order.push('second');
    return 'saved-b';
  });

  const w3 = seq.serializeWrite(async () => {
    order.push('third');
    return 'saved-c';
  });

  // Resolve second before first; serialization must still wait for first
  second.resolve();
  await Promise.resolve();
  assert.deepEqual(order, []);

  first.resolve();
  await assert.rejects(w1, /disk hiccup/);
  assert.equal(await w2, 'saved-b');
  assert.equal(await w3, 'saved-c');
  assert.deepEqual(order, ['first', 'second', 'third']);
});
