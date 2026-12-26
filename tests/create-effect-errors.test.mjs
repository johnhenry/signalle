/** An error in a re-run of `createEffect` is raised like one in `effect` or in a computed (#31). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signal, computed, effect, createEffect, batch } from '../src/index.mjs';
import { createScope } from '../src/scope.mjs';

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test('await batch() rejects with the error of a re-run, and the effect goes on', async () => {
  const s = signal(0);
  const seen = [];
  const stop = createEffect(() => {
    seen.push(s.value);
    if (s.value === 1) throw new Error('boom');
  });
  await assert.rejects(batch(() => { s.value = 1; }), /boom/);
  await batch(() => { s.value = 2; });
  assert.deepEqual(seen, [0, 1, 2], 'batch waits for the re-run');
  stop();
});

test('the same in a scope', async () => {
  const scope = createScope();
  const s = scope.signal(0);
  scope.createEffect(() => { if (s.value) throw new Error('boom'); });
  await assert.rejects(scope.batch(() => { s.value = 1; }), /boom/);
  scope.dispose();
});

test('the other effects still run, and several errors come together', async () => {
  const s = signal(0);
  const seen = [];
  createEffect(() => { if (s.value) throw new Error('first'); });
  createEffect(() => { seen.push(s.value); });
  effect(s, (v) => { if (v) throw new Error('second'); });
  await assert.rejects(batch(() => { s.value = 1; }), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors.map((e) => e.message).sort(), ['first', 'second']);
    return true;
  });
  assert.deepEqual(seen, [0, 1]);
});

test('an effect that reads several changed signals reports its one error once', async () => {
  const a = signal(0);
  const b = signal(0);
  const sum = computed([a, b], (x, y) => x + y);
  createEffect(() => { if (a.value + b.value + sum.value) throw new Error('boom'); });
  await assert.rejects(batch(() => { a.value = 1; b.value = 1; }), { name: 'Error', message: 'boom' });
});

test('after a plain write the error is an unhandled rejection, as for effect()', async () => {
  const previous = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  const errors = [];
  const record = (error) => errors.push(error.message);
  process.on('unhandledRejection', record);
  try {
    const s = signal(0);
    createEffect(() => { if (s.value) throw new Error('boom'); });
    s.value = 1;
    await settle();
  } finally {
    process.off('unhandledRejection', record);
    for (const listener of previous) process.on('unhandledRejection', listener);
  }
  assert.deepEqual(errors, ['boom']);
});

test('an effect stopped before its re-run does not hold up or fail the batch', async () => {
  const s = signal(0);
  const stop = createEffect(() => { if (s.value) throw new Error('boom'); });
  const done = batch(() => { s.value = 1; });
  stop();
  await done;
});

test('an inner effect that throws in its re-run rejects the batch, and one that its outer effect replaces does not run', async () => {
  const outer = signal(0);
  const inner = signal(0);
  const seen = [];
  const stop = createEffect(() => {
    const o = outer.value;
    createEffect(() => {
      seen.push([o, inner.value]);
      if (inner.value === 1) throw new Error('inner');
    });
  });
  await assert.rejects(batch(() => { inner.value = 1; }), /inner/);
  await batch(() => { inner.value = 2; outer.value = 1; });
  assert.deepEqual(seen, [[0, 0], [0, 1], [1, 2]]);
  stop();
});
