import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKOUT_POLL_MAX, checkoutOpenMode, checkoutPollDecision } from '../checkoutHandoff';

test('tela de confirmação só sai da espera com paid confirmado no pedido', () => {
  assert.equal(checkoutPollDecision('paid', 0), 'paid');
  assert.equal(checkoutPollDecision('paid', CHECKOUT_POLL_MAX + 10), 'paid');
});

test('pending/ready mantém a conferência automática dentro do limite', () => {
  assert.equal(checkoutPollDecision('pending', 0), 'keep-waiting');
  assert.equal(checkoutPollDecision('ready', CHECKOUT_POLL_MAX - 1), 'keep-waiting');
  assert.equal(checkoutPollDecision(undefined, 1), 'keep-waiting');
});

test('no limite para de consultar sozinha e pede conferência manual', () => {
  assert.equal(checkoutPollDecision('pending', CHECKOUT_POLL_MAX), 'stop-manual');
});

test('manual_review encerra a espera automática sem liberar acesso', () => {
  assert.equal(checkoutPollDecision('manual_review', 0), 'stop-review');
});

test('checkout abre dentro do app, nunca em nova aba', () => {
  assert.equal(checkoutOpenMode(true), 'in-app-browser');
  assert.equal(checkoutOpenMode(false), 'same-window');
});
