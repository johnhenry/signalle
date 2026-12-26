import { test } from "node:test";
import assert from "node:assert/strict";
import { signal, computed, effect, createEffect, untrack } from "../src/index.mjs";
import { createScope } from "../src/scope.mjs";

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test("an inner effect is stopped before the outer one runs again (#28)", async () => {
  const outer = signal(0);
  const inner = signal("a");
  const log = [];
  const stop = createEffect(() => {
    const n = outer.value;
    createEffect(() => log.push(`${n}${inner.value}`));
  });
  for (let i = 1; i <= 5; i++) {
    outer.value = i;
    await settle();
  }
  log.length = 0;
  inner.value = "b";
  await settle();
  assert.deepEqual(log, ["5b"]);

  stop();
  inner.value = "c";
  await settle();
  assert.deepEqual(log, ["5b"], "stopping the outer effect stops the inner one");
});

test("effects nested deeper are stopped too", async () => {
  const outer = signal(0);
  const leaf = signal(0);
  let runs = 0;
  const stop = createEffect(() => {
    outer.value;
    createEffect(() => {
      createEffect(() => {
        leaf.value;
        runs++;
      });
    });
  });
  outer.value = 1;
  await settle();
  runs = 0;
  leaf.value = 1;
  await settle();
  assert.equal(runs, 1);
  stop();
  leaf.value = 2;
  await settle();
  assert.equal(runs, 1);
});

test("an inner effect that runs again by itself leaves the outer one and its siblings alone", async () => {
  const a = signal(0);
  const b = signal(0);
  const log = [];
  const stop = createEffect(() => {
    log.push("outer");
    createEffect(() => log.push(`a${a.value}`));
    createEffect(() => log.push(`b${b.value}`));
  });
  log.length = 0;
  a.value = 1;
  await settle();
  b.value = 1;
  await settle();
  a.value = 2;
  await settle();
  assert.deepEqual(log, ["a1", "b1", "a2"]);
  stop();
});

test("when outer and inner react to the same change, only the new inner effect stays", async () => {
  const s = signal(0);
  const seen = [];
  const stop = createEffect(() => {
    const n = s.value;
    createEffect(() => seen.push([n, s.value]));
  });
  s.value = 1;
  await settle();
  s.value = 2;
  await settle();
  assert.deepEqual(seen, [[0, 0], [1, 1], [2, 2]]);
  stop();
});

test("an effect that stops itself while it runs stops what it creates afterwards", async () => {
  const outer = signal(0);
  const inner = signal(0);
  let runs = 0;
  let stop;
  stop = createEffect(() => {
    if (outer.value === 0) return;
    stop();
    createEffect(() => {
      inner.value;
      runs++;
    });
  });
  outer.value = 1;
  await settle();
  assert.equal(runs, 1);
  inner.value = 1;
  await settle();
  assert.equal(runs, 1);
});

test("effects belong to an outer effect of their own scope only", async () => {
  const scope = createScope();
  const other = createScope();
  const outer = scope.signal(0);
  const own = scope.signal(0);
  const foreign = other.signal(0);
  const plain = signal(0);
  const log = [];
  let first = true;
  const stop = scope.createEffect(() => {
    outer.value;
    scope.createEffect(() => log.push(`own${own.value}`));
    if (!first) return;
    first = false;
    other.createEffect(() => log.push(`foreign${foreign.value}`));
    createEffect(() => log.push(`plain${plain.value}`));
  });
  outer.value = 1;
  await settle();
  log.length = 0;
  own.value = foreign.value = plain.value = 1;
  await settle();
  assert.deepEqual(log.sort(), ["foreign1", "own1", "plain1"]);

  stop();
  log.length = 0;
  own.value = foreign.value = plain.value = 2;
  await settle();
  assert.deepEqual(log.sort(), ["foreign2", "plain2"]);
  other.dispose();
});

test("untrack does not detach an effect; an effect created later is independent", async () => {
  const outer = signal(0);
  const inner = signal(0);
  let nested = 0;
  let later = 0;
  let stopLater;
  const stop = createEffect(() => {
    outer.value;
    untrack(() => createEffect(() => {
      inner.value;
      nested++;
    }));
    queueMicrotask(() => {
      stopLater ??= createEffect(() => {
        inner.value;
        later++;
      });
    });
  });
  outer.value = 1;
  await settle();
  nested = later = 0;
  inner.value = 1;
  await settle();
  assert.deepEqual([nested, later], [1, 1]);
  stop();
  inner.value = 2;
  await settle();
  assert.deepEqual([nested, later], [1, 2]);
  stopLater();
});

test("an inner effect whose first run throws is stopped with the outer one", async () => {
  const s = signal(0);
  let runs = 0;
  const stop = createEffect(() => {
    try {
      createEffect(() => {
        runs++;
        if (s.value === 0) throw new Error("first");
      });
    } catch {}
  });
  stop();
  s.value = 1;
  await settle();
  assert.equal(runs, 1);
});

test("effect(signal, fn) and computed inside an effect are not stopped with it", async () => {
  const s = signal(1);
  let calls = 0;
  let double;
  let unsubscribe;
  const stop = createEffect(() => {
    double = computed(s, (v) => v * 2);
    unsubscribe = untrack(() => effect(s, () => { calls++; }));
  });
  stop();
  calls = 0;
  s.value = 2;
  await settle();
  assert.equal(calls, 1);
  assert.equal(double.value, 4);
  unsubscribe();
});
