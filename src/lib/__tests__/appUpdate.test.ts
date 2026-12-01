import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAppUpdateCoordinator } from '../appUpdate';

describe('app updates during a workout', () => {
  it('defers a new version until the workout screen is released', () => {
    let reloads = 0;
    let notices = 0;
    const updates = createAppUpdateCoordinator(() => { reloads += 1; }, () => { notices += 1; });
    const release = updates.hold();
    updates.requestReload();
    assert.equal(reloads, 0);
    assert.equal(notices, 1);
    assert.equal(updates.isPending(), true);
    release();
    release();
    assert.equal(reloads, 1);
  });

  it('waits for every active hold and reloads only once', () => {
    let reloads = 0;
    const updates = createAppUpdateCoordinator(() => { reloads += 1; });
    const releaseA = updates.hold();
    const releaseB = updates.hold();
    updates.requestReload();
    releaseA();
    assert.equal(reloads, 0);
    releaseB();
    updates.requestReload();
    assert.equal(reloads, 1);
  });
});
