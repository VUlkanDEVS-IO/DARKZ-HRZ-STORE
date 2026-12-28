import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGlobalSearch, getRecentExperiences, isSocialTabAvailable } from './portal-community.mjs';

test('global search treats @handle as an exact player lookup without converting ordinary words', () => {
  assert.deepEqual(classifyGlobalSearch('@Dark_Player'), { kind: 'player', username: 'Dark_Player' });
  assert.deepEqual(classifyGlobalSearch('dark doors'), { kind: 'experiences', query: 'dark doors' });
  assert.deepEqual(classifyGlobalSearch('  @player_09  '), { kind: 'player', username: 'player_09' });
});

test('global search rejects malformed explicit player handles instead of searching a different name', () => {
  assert.deepEqual(classifyGlobalSearch('@ab'), { kind: 'invalid-player', query: '@ab' });
  assert.deepEqual(classifyGlobalSearch('@name with spaces'), { kind: 'invalid-player', query: '@name with spaces' });
  assert.deepEqual(classifyGlobalSearch('   '), { kind: 'empty' });
});

test('continue playing includes only unique recently opened experiences that still exist', () => {
  const history = [
    { id: 'darkdoors', openedAt: 300 },
    { id: 'deleted-game', openedAt: 250 },
    { id: 'zsaken', openedAt: 200 },
    { id: 'darkdoors', openedAt: 100 },
    { id: '', openedAt: 400 }
  ];
  const catalog = [
    { id: 'darkdoors', title: 'DARKDOORS' },
    { id: 'zsaken', title: 'ZSAKEN' }
  ];
  assert.deepEqual(getRecentExperiences(history, catalog), [
    { id: 'darkdoors', title: 'DARKDOORS' },
    { id: 'zsaken', title: 'ZSAKEN' }
  ]);
});

test('social navigation marks only server-supported friends and request views as available', () => {
  assert.equal(isSocialTabAvailable('friends'), true);
  assert.equal(isSocialTabAvailable('requests'), true);
  assert.equal(isSocialTabAvailable('following'), false);
  assert.equal(isSocialTabAvailable('followers'), false);
  assert.equal(isSocialTabAvailable('unknown'), false);
});
