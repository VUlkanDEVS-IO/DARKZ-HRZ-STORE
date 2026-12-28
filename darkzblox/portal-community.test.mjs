import test from 'node:test';
import assert from 'node:assert/strict';
import { bindExperienceCards, classifyGlobalSearch, formatLastSeen, getRecentExperiences, isSocialTabAvailable } from './portal-community.mjs';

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
  assert.equal(isSocialTabAvailable('following'), true);
  assert.equal(isSocialTabAvailable('followers'), true);
  assert.equal(isSocialTabAvailable('unknown'), false);
});

test('last-seen labels describe a timestamp rather than implying live presence', () => {
  assert.equal(formatLastSeen(1000, 1060), 'Último acesso há pouco');
  assert.equal(formatLastSeen(1000, 2200), 'Último acesso há 20 min');
  assert.equal(formatLastSeen(0, 2200), 'Último acesso não informado');
});

test('experience cards bind the selected card once and open its own experience ID', () => {
  const button = new EventTarget();
  button.dataset = { gameId: 'darkdoors' };
  const root = { querySelectorAll: selector => selector === '[data-game-id]' ? [button] : [] };
  const opened = [];
  const openGame = id => opened.push(id);
  assert.equal(bindExperienceCards(root, openGame), 1);
  assert.equal(bindExperienceCards(root, openGame), 0);
  button.dispatchEvent(new Event('click'));
  assert.deepEqual(opened, ['darkdoors']);
});
