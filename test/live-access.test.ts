import { expect, it } from 'vitest';
import { liveEndReason } from '../src/renderer/src/api/connection';

it('ends the session when the server refuses a reconnect after a missed access change', () => {
  expect(liveEndReason('world_not_found')).toBe('access_removed');
  expect(liveEndReason('forbidden')).toBe('access_removed');
  expect(liveEndReason('unauthorized')).toBe('signed_out');
  expect(liveEndReason('account_deactivated')).toBe('account_deactivated');
  expect(liveEndReason('password_change_required')).toBe('signed_out');
});

it('keeps the world open for another attempt after a transient live failure', () => {
  expect(liveEndReason('server_unreachable')).toBeUndefined();
  expect(liveEndReason('internal')).toBeUndefined();
  expect(liveEndReason()).toBeUndefined();
});
