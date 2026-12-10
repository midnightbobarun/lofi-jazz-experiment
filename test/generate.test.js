import test from 'node:test';
import assert from 'node:assert/strict';

import { generateTake } from '../src/audio.js';
import { GENRES, GENRE_ORDER } from '../src/data.js';

test('the same genre and seed produce an identical take', () => {
  const a = generateTake('lofi', 'rainy-window-01');
  const b = generateTake('lofi', 'rainy-window-01');

  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.chart, b.chart);
  assert.equal(a.title, b.title);
  assert.equal(a.duration, b.duration);
});

test('a different seed changes the performance, not the identity', () => {
  const a = generateTake('lofi', 'seed-a');
  const b = generateTake('lofi', 'seed-b');

  assert.notDeepEqual(a.events, b.events);
  assert.equal(a.key, b.key);
  assert.equal(a.bpm, b.bpm);
  assert.deepEqual(a.form, b.form);
});

test('every genre produces a sorted, non-empty arrangement', () => {
  for (const id of GENRE_ORDER) {
    const take = generateTake(id, 'audit-seed');

    assert.ok(GENRES[id], `genre ${id} exists`);
    assert.equal(take.genreId, id);
    assert.ok(take.events.length > 0, `${id} has events`);
    assert.ok(take.duration > 0, `${id} has a duration`);
    assert.ok(take.chart.length > 0, `${id} has a chord chart`);

    for (let i = 1; i < take.events.length; i++) {
      assert.ok(
        take.events[i].time >= take.events[i - 1].time,
        `${id} events are sorted by time`,
      );
    }
  }
});

test('an explicit swing value overrides the genre default', () => {
  const take = generateTake('lofi', 'swing-test', { swing: 0.9 });

  assert.equal(take.swing, 0.9);
  assert.notEqual(take.swing, GENRES.lofi.swing);
});
