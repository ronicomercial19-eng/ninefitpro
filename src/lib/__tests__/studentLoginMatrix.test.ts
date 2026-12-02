import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loginDestination, rolesFromIdentity, STUDENT_HOME } from '../loginDestination';
import { setupDestination } from '../customerEntry';

const student = {
  roleHome: STUDENT_HOME,
  athleteId: 'athlete',
  firstAccessDone: true,
  googleIdentity: false,
  intent: 'start' as const,
};

describe('student login destinations', () => {
  it('sends existing students to the same Início shown in the bottom navigation', () => {
    assert.equal(loginDestination('student'), '/9fit/os');
    assert.equal(setupDestination(student), '/9fit/os');
  });

  it('sends Google students and students arriving through routing to Início', () => {
    assert.equal(setupDestination({ ...student, googleIdentity: true }), '/9fit/os');
    assert.equal(setupDestination({ ...student, athleteId: null }), '/9fit/os');
    assert.equal(setupDestination({ ...student, intent: 'purchase', access: true }), '/9fit/os');
    assert.equal(setupDestination({ ...student, intent: 'payment_return', access: true }), '/9fit/os');
  });

  it('keeps required first access and pending purchase separate from app activation', () => {
    assert.equal(setupDestination({ ...student, firstAccessDone: false }), '/9fit/first-access');
    assert.equal(setupDestination({ ...student, firstAccessDone: false, googleIdentity: true }), '/9fit/os');
    assert.equal(setupDestination({ ...student, intent: 'purchase', access: false }), '/9fit/planos');
  });

  it('keeps professionals in their own app', () => {
    assert.equal(loginDestination('trainer'), '/app');
    assert.equal(setupDestination({ ...student, roleHome: '/app' }), '/app');
  });

  it('reads only valid server roles and keeps a profile role authoritative', () => {
    const roles = rolesFromIdentity([{ role: 'trainer' }, { role: 3 }, null, 'admin']);
    assert.deepEqual(roles, ['trainer']);
    assert.equal(loginDestination('student', roles), '/9fit/os');
    assert.equal(loginDestination(null, roles), '/app');
  });
});
