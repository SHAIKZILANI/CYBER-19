import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readLoginError } from './loginError.js';

function makeResponse(status, body = '') {
  return {
    status,
    async text() {
      return body;
    }
  };
}

test('401 returns invalid credentials message', async () => {
  const message = await readLoginError(makeResponse(401, JSON.stringify({ error: 'Invalid email or password' })));
  assert.equal(message, 'Invalid email or password');
});

test('403 CORS rejection does not report invalid credentials', async () => {
  const message = await readLoginError(makeResponse(403, 'Invalid CORS request'));
  assert.equal(message, 'Login request was blocked by CORS policy. Check allowed origins and try again.');
  assert.ok(!message.toLowerCase().includes('invalid email or password'));
});

test('403 JSON security rejection surfaces server error message', async () => {
  const message = await readLoginError(makeResponse(403, JSON.stringify({ error: 'Request denied' })));
  assert.equal(message, 'Request denied');
});

test('403 empty body falls back to security policy message', async () => {
  const message = await readLoginError(makeResponse(403, ''));
  assert.equal(message, 'Request was rejected by server security policy (403). Please refresh the page and try again.');
});

test('500 error reports server failure instead of invalid credentials', async () => {
  const message = await readLoginError(makeResponse(500, 'Internal error'));
  assert.equal(message, 'Unable to sign in right now (500). Please try again.');
});
