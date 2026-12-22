import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hubSnapshotQueryKey,
  resolveHubScoreStatus,
  type HubSnapshotReadState,
} from '../hubSnapshotRead';

const state = (patch: Partial<HubSnapshotReadState> = {}): HubSnapshotReadState => ({
  online: true,
  hasAthlete: true,
  isPending: false,
  isError: false,
  hasData: true,
  snapshotStatus: 'available',
  ...patch,
});

test('primeira leitura sem cache é loading, nunca zero', () => {
  assert.equal(resolveHubScoreStatus(state({ isPending: true, hasData: false })), 'loading');
});

test('cache confirmado sobrevive ao refetch em segundo plano', () => {
  assert.equal(resolveHubScoreStatus(state({ isPending: true, hasData: true })), 'available');
});

test('erro com cache vira stale e preserva a última leitura', () => {
  assert.equal(resolveHubScoreStatus(state({ isError: true, hasData: true })), 'stale');
});

test('erro sem cache é error, sem inventar snapshot', () => {
  assert.equal(resolveHubScoreStatus(state({ isError: true, hasData: false })), 'error');
});

test('offline e sem atleta têm status próprios', () => {
  assert.equal(resolveHubScoreStatus(state({ online: false })), 'offline');
  assert.equal(resolveHubScoreStatus(state({ hasAthlete: false })), 'calibrating');
});

test('chave de cache separa usuário e atleta', () => {
  assert.notDeepEqual(hubSnapshotQueryKey('u1', 'a1'), hubSnapshotQueryKey('u1', 'a2'));
  assert.notDeepEqual(hubSnapshotQueryKey('u1', 'a1'), hubSnapshotQueryKey('u2', 'a1'));
  assert.deepEqual(hubSnapshotQueryKey('u1', 'a1'), ['hub-snapshot', 'u1', 'a1']);
});
