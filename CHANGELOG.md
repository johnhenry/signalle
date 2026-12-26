# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project will adhere to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) once it reaches 1.0.0.

## Unreleased

For the next minor version: the timing of `batch` changes.

### Changed

- **An error in a re-run of `createEffect` is raised like one in `effect(signal, fn)` or a computed (#31).** `await batch(...)` rejects with it, and after a plain `.value = ...` write it is an unhandled rejection: one for each failed re-run, however many writes led to it. Before, `batch` resolved and the error came from a timer as an uncaught exception, which nothing around the write could catch. The same holds for `scope.createEffect` and `scope.batch`.
- **`await batch(...)` waits for the re-runs of `createEffect`.** They are still scheduled with `setTimeout(0)`; before, the batch resolved first.

### Upgrading

- `^0.3.x` doesn't reach the next minor version; change the range.
- If a process only logs errors in an `uncaughtException` handler, errors from `createEffect` now reach `unhandledRejection` first. In a browser, listen for `unhandledrejection`, not only `error`.
- A `batch(...)` call that is not awaited or caught now gives an unhandled rejection when a `createEffect` fails, as it already did for other effects.
- Each awaited batch that a `createEffect` reacts to now costs a turn of the timer, a little over a millisecond: 500 of them in a row take about 0.7 s. Put writes that belong together into one batch.
- With mocked timers, `await batch(...)` does not return until the clock moves if a `createEffect` reads a changed signal. Move the clock before awaiting the batch.

## 0.3.0 (2026-12-26)

### Changed

- **Effects created inside a `createEffect` are stopped before it runs again, and when it is stopped (#28).** They used to stay alive: after n runs of the outer effect there were n copies of the inner one, and each reacted to every change. `scope.createEffect` does the same within one scope; an effect of another scope is independent, as before. `effect(signal, fn)` is a plain subscription and is still yours to stop.

### Fixed

- A `createEffect` whose first run throws inside another effect, or in a scope, is stopped with that effect or by `scope.dispose()`. Before, nothing could stop it.
- **Types**: TypeScript projects whose `lib` has no `Symbol.dispose` (for example `es2022` or `es2023`) got errors inside `types.d.ts` since 0.2.0, unless `skipLibCheck` was on. The declarations now load what they need themselves (TypeScript 5.2 or later).

### Upgrading

- `^0.2.x` doesn't reach `0.3.0`; change the range.
- If an outer effect creates an inner one only once (`if (!started) { started = true; createEffect(...) }`) and expects it to go on, create the inner effect outside of the outer one.
- **This applies to indirect creation too.** An effect belongs to the outer one also when it is created inside something that the outer effect calls synchronously, and then ends at the next run of the outer effect. Look for effects that are created only once in:
  - an event listener, when the effect dispatches the event;
  - `connectedCallback`, when the effect inserts the element;
  - the function of a `computed`, when the effect creates that `computed`;
  - a subscriber of a signal that the effect sets.
- To keep such an effect alive, create it later with `queueMicrotask(() => createEffect(...))`, or use `effect(signal, fn)`, which is never owned. If the signals it reads belong to a scope of their own, that scope's `createEffect` works too; a scope's effect does not track signals from outside the scope. `untrack()` does not help: it hides reads, not ownership.
- If you stopped inner effects yourself before each run, you can drop that code. Calling a stop function twice is harmless.

## 0.2.0 (2026-12-26)

### Fixed

- **A stopped `createEffect` could come back**: if a re-run was already queued when the cleanup function (or `scope.dispose()`) was called, the re-run subscribed the effect again. An effect that stops itself while running now stays stopped too.
- **A nested `createEffect` stopped the outer one tracking**: signals read after the inner effect was created were not dependencies of the outer effect. `Signal.setTracker` now returns the tracker it replaces and `Signal.clearTracker` accepts one to restore.
- **One throwing compute or effect function stopped the others**: the rest of the propagation now completes, then the error is raised as before (an `AggregateError` if several threw). A change made while a failing async compute is in flight is no longer skipped.
- **`toReadableStream`/`toSSEResponse` with a multi-line `transform` result**: each line now gets its own `data:` field, so clients no longer drop the lines after the first.
- **Types**: `bind`'s `property` accepts any property name (`value`, `checked`), `bindClass` no longer asks for `classList.has`, and `Signal` declares `version`, `dispose()` and `[Symbol.dispose]`. `BroadcastSignal` is now a type only: there is no runtime export of that name.
- `dist/broadcast.old.mjs` is no longer in the package (#21).

### Changed

- **`bind` and `bindAll` no longer clear the element when binding**: nothing is written until the signal is first set.
- **Boolean properties in `bind`, `bindAll` and `computedBind`**: with the default `render`, the value is assigned as it is instead of as a string (which made `false` check a checkbox).

### Upgrading

- `^0.1.x` doesn't reach `0.2.0`; change the range.
- If you relied on `bind` or `bindAll` emptying the element, set the signal to `""` after binding.
- If you passed a `render` only to make `false` uncheck a checkbox, you can drop it. A custom `render` is still used as it is.
- In TypeScript, replace `new BroadcastSignal(...)` with `createBroadcastSignal(...)`: the class was declared, but never exported at runtime.
- `import "@johnhenry/signalle/dist/broadcast.old.mjs"` never resolved through the package's `exports`; only a direct file path or CDN URL to it stops working.

## 0.1.6 (2026-10-10)

### Added

- **`bindList` updates existing items whose data changed (#22)**, for keyed list patching in johnhenry/miso#108. Additive: `bindList(element, itemsSignal, renderItem)` still works as before, and a list whose container holds only list items behaves as it did.
  - A new keyed form, `bindList(element, itemsSignal, { render, update, key, equals })`, or `bindList(element, itemsSignal, renderItem, { update, key, equals })`. `update(node, item, index, previous)` patches the existing node for a key whose item changed (`!equals(previous, item)`, default `Object.is`). `render` may return `{ node, update }` to give a node its own update. `key` is a property name or `(item, index) => key` (default `item.id`). Without an update function an existing node is never re-rendered, as before.
  - Reordering keeps the longest run of already-ordered nodes in place and moves only the others, so moving one row in a 1,000-row list is one `insertBefore`, and changing one row's data is one `update` call and no DOM moves.
  - Repeated keys log one `console.warn` and the later duplicates are skipped (before, they left the list in a mixed state).
  - Types: `BindListOptions<T>`, `ListItemUpdate<T>` and the two `bindList` overloads in `src/types.d.ts`. The container type now only needs `insertBefore` and `removeChild`.

### Fixed

- **`bindList` removed container children it hadn't created (#22)**: it trimmed the container to as many children as there were items. It now moves and removes only its own nodes, keeps them together as one block (appended after the existing children on the first render), and refills an emptied list in the same place.

## 0.1.5 (2026-10-10)

### Added

- **`@johnhenry/signalle/iterable`: `toAsyncIterable` and `fromAsyncIterable` (#18, PR #19)**, a new subpath of adapters between signals and async iterables, for live values (johnhenry/miso#94). Additive only; no existing export changes, and the main entry is unchanged (like `/stream`, `/scope` and `/broadcast`, the adapters are exported from their subpath only). Neither adapter touches the DOM, so both run in a Worker, an iframe and Node.
  - `toAsyncIterable(signal, { signal, initial = true, latest = true, limit })` returns an async iterator of the signal's values. It works with any `subscribe(fn) => unsubscribe` source (`Signal`, `Computed`, scoped signals, `BroadcastSignal`). `latest: true` conflates: a slow reader gets the newest value, and a synchronous burst reaches a waiting reader as one value. `latest: false` buffers every change in order, unbounded unless `limit` is set, past which the oldest value is dropped. `break`, `return()` and abort unsubscribe; an abort completes the iteration rather than rejecting. Consecutive `Object.is`-equal notifications are yielded once. Without that, a signal with computed dependents, which reports the final value once per write in a burst, would yield duplicates.
  - `fromAsyncIterable(iterable, initial, { signal })` returns `{ signal, dispose, done, [Symbol.dispose] }`. The signal takes each yielded value. `dispose()` or an abort calls the iterator's `return()` once; an already-aborted signal never opens the iterable. `done` resolves when iteration ends and rejects on a source error. It is pre-marked as handled, so an ignored failure is not an unhandled rejection.
  - The README's new `## Async Iterables` section states how the adapters interact with signalle's notification timing (synchronous for a plain signal, after the propagation wave for a signal with computed dependents, asynchronous for async computeds). It also lists what the adapters don't do.
  - Types in `src/types.d.ts` (`declare module '@johnhenry/signalle/iterable'`), the `./iterable` entry in `package.json` `exports`, and 25 tests in `tests/iterable.test.mjs`, including a `worker_threads` run.

## 0.1.4 (2026-10-09)

### Fixed

- **`createEffect` did not re-run after a tracked signal was written inside a synchronous `batch()` (#15)**: `batch()` was an `async` function that always did `await fn()`, so even when `fn` returned a plain value (not a promise) the flush of the queued writes was deferred behind a microtask. `createEffect` schedules its re-run with `setTimeout(0)` from inside that flush, so the re-run was queued *after* any timer the caller registered right after `batch(() => { ... })` and appeared never to have happened (the same write outside `batch()` fires its effects synchronously, which is why it looked fine). `Signal.batch()` and `SignalScope#batch()` now share one `runBatched` helper that flushes synchronously when `fn` returns a non-thenable, and awaits only a thenable result before flushing. Nested batches still flush only at the outermost level, writes still coalesce into one propagation wave (one effect run per batch, each dependent computed recomputed once), and a throwing `fn` still flushes then rejects. Added regression tests for the issue's repro, nested batches, several signals in one batch, an effect writing another signal, computed values read in the batch, coalescing, scoped batches and a throwing batch.

## 0.1.3 (2026-10-07)

### Fixed

- **README showed `computed().value` as a synchronous read of the derived value (#12)**: the `computed` example logged `"John Doe"` / `"Jane Doe"` straight after construction and after a write, but `computed()` takes an async function, so `.value` is `undefined` until the first run settles and updates land asynchronously. The README now states that rule and the example shows the real behaviour.

### Added

- A `computeFn` that returns a plain value (not a promise) now settles synchronously inside `computed()`, so `.value` is correct as soon as the constructor returns. Async compute functions behave exactly as before. Non-breaking; the `computeFn` type is widened to `T | Promise<T>`.
- `Computed#ready`: a promise that resolves once the first computation has settled (immediately for a synchronous `computeFn`).
- `Computed#recompute()` is typed as `Promise<boolean>` (it already resolved to whether the value changed).

## 0.1.2 (2026-09-27)

### Fixed

- **`signalle/broadcast`: a tab that joined late diverged from tabs that were already broadcasting forever, and its own subsequent writes were permanently ignored by the peers it never caught up to (#9)**: each `BroadcastSignal` tracked its own version counter starting at 0 with no way for a newly-constructed instance to learn what version/value already-open peers had reached. Concretely: tab A writes 3 times (reaching version 3); tab C opens later and starts at its own local `initialValue`/version 0; C's first write is posted at version 1, which every already-ahead peer correctly-by-the-old-rules ignores as "not newer" — so A and C never reconcile in either direction. Fixed by extending the existing message protocol (still one `BroadcastChannel`, no separate handshake side-channel) rather than bolting on a parallel resync mechanism: every instance posts a `sync-request` on construction, and any peer that already has real state (`#version > 0`) answers with a `state` message — the same self-describing `{ id, value, version }` shape already used for ordinary updates, so a receiver can't tell (and doesn't need to) whether a `state` message is an organic update or a sync reply. A newcomer that catches up this way inherits the peer's version, so its own next write is correctly accepted everywhere. Found in the process, and fixed alongside it: `#adopt()`'s `(version, id)` tiebreak (for the rare case of two peers writing at the same version) used to re-fire subscribers even when the incoming value was identical to what was already held — a `state` message can legitimately arrive twice for the same version (an organic update and a redundant sync-reply can cross in flight), and the tiebreak's job is to pick a winner between *different* values, not to treat a harmless duplicate as a new change. Added an `Object.is` check so `#adopt()` only notifies when the value is actually changing. This second bug only reproduced intermittently (it depends on `crypto.randomUUID()` ordering between two instances), and was caught by running the new regression test in a loop rather than once. Added regression tests for both the reported late-join-divergence scenario (confirmed to fail against the pre-fix code exactly as described in the issue) and a three-instance join-order-independence case.
- **`signalle/stream`: `toSSEResponse`/`toReadableStream` enqueued raw strings into a stream that must emit `Uint8Array` chunks (#9)**: a `Response`/`ReadableStream` body contract requires bytes, not strings — a consumer calling `res.text()` (or otherwise reading the body as bytes) got `TypeError: Received non-Uint8Array chunk` instead of the SSE text, confirmed with a minimal repro before fixing. Fixed by encoding each chunk with a shared `TextEncoder` before `controller.enqueue()`. Added a regression test that calls `res.text()` exactly as the issue described (raced against a short timeout, since a live SSE stream is intentionally long-lived and `res.text()` only ever *rejects* fast on a bad chunk — it doesn't *resolve* until the stream closes, which an SSE stream never does on its own) plus tests asserting `toReadableStream`'s and `toSSEResponse`'s chunks are actually `Uint8Array`s. Updated `src/types.d.ts`'s `toReadableStream` return type from `ReadableStream<string>` to `ReadableStream<Uint8Array>` and the README accordingly.

## 0.1.1 (2026-09-26)

### Fixed

- **Published package could not be imported at all (#6)**: `package.json`'s `exports` map pointed every entry (`.`, `./dom`, `./stream`, `./scope`, `./broadcast`) at `./src/*.mjs`, but the published tarball only ever contained `dist/`, `LICENSE`, and `README.md` — `src/` was never shipped. `dist/` is a real build output (`npm run build` runs `cp src/*.mjs dist/`), not vestigial, so every `import '@johnhenry/signalle'` (or any subpath) from a real install failed with `ERR_MODULE_NOT_FOUND`. Fixed `exports` to point at `./dist/*` (matching `main`/`types`, which already did). Verified empirically: `npm pack`, installed the tarball into a separate scratch project, and confirmed both the root entry and `/dom`/`/scope` subpaths import and work correctly (and confirmed the old `exports` reproducibly fails with `ERR_MODULE_NOT_FOUND` the same way under the same test).
- **`batch()` recomputed a shared dependent once per changed input instead of once per batch (#7)**: reported from a real physics-sim showcase (ORRERY) as a `computed` depending on several signals recomputing multiple times per `batch()`. Investigation confirmed the report's *symptom* but corrected its *diagnosis*: a computed depending directly on several raw signals all written in one `batch()` was already (accidentally) deduplicated by existing recompute-serialization + per-dependency version tracking. The real, reproducible root cause is one level deeper — when a computed's own dependencies are themselves *other* computeds that settle asynchronously at different times (an extremely common shape for any non-trivial derived-state chain, e.g. velocity → position → collision), the downstream computed recomputed once per upstream settle event, and could briefly show subscribers a wrong intermediate total (e.g. `17` before correctly landing on `25`) even though `batch()` had already flushed. Fixed by replacing the eager per-notification recompute cascade with `runPropagationWave()`: dependents are marked dirty (not recomputed) as changes are discovered, then drained in a single dependency-ordered pass so each affected computed recomputes exactly once, only after all of *its own* affected dependencies have settled, before any effects fire. Added regression tests for both the reported (already-passing) shape and the actual root-cause shape, the latter confirmed to fail against the pre-fix code (2 recomputes, and a wrong intermediate value observed by an effect) and pass after the fix.
- **New "overlapping recomputes" regression test (added alongside the #7 fix, above) was itself flaky on Windows CI**, occasionally observing `a.value === 5` where `25` was expected. Investigated by simulating Windows' coarse default `setTimeout` resolution (~15.6ms per tick, vs. sub-millisecond on Linux/macOS) locally rather than guessing: confirmed across 10/10 runs that `Computed`'s actual, final converged value is *always* correctly `25` — `recompute()`'s serialization and `runPropagationWave`'s dependency-ordered draining have no bug here. The test itself was at fault: after writing `d.value = 5`, it polled `a.value` every 20ms and declared convergence as soon as two consecutive samples matched, with no initial settle margin. The real end-to-end chain (`b` and `c`'s 10ms computes in parallel, then `a`'s own 5ms compute) is only ~15ms nominally, comfortably under 20ms on fine-grained timers — but each hop can round up to a full ~15.6ms tick on Windows, pushing the real settle time past 30ms, so the poll loop's first two samples both landed on the stale pre-update value (`5`) and exited believing that was final. A sibling test just above this one (the diamond-dependency propagation-wave test) had already hit and fixed this exact class of bug by adding a generous fixed wait before polling for stability; this test was missing that wait. Fixed the same way: added a 150ms settle margin (~10x the nominal chain length) before the stability-polling loop, with a comment explaining why. Verified: 10/10 passes under simulated Windows-granularity timers, 0/30 failures under real local timing.

## 0.1.0 (2026-09-21)

### Fixed

- **Diamond-dependency corruption**: `Computed`'s dirty-check tracked a single collapsed "high water mark" version (`Math.max` across all dependency versions) instead of one version per dependency. Since every signal's version counter starts at 0 and increments independently, two unrelated dependencies routinely land on the same version number, which could mask a genuine update to one dependency and leave a diamond-shaped computed permanently stuck at a wrong value.
- **Nested `batch()` broke atomicity**: batching state was a single shared boolean/queue, so a `batch()` call nested inside another flipped the shared flag off and drained the *entire* queue on exit — prematurely flushing the outer batch's still-pending updates instead of waiting for the outer batch to finish. Fixed with a nesting-depth counter so only the outermost `batch()` flushes.
- **Overlapping `Computed` recomputes could clobber a pending side effect**: the reentrancy guard referenced a field set once in the constructor and never updated on subsequent calls, so it didn't actually serialize overlapping `recompute()` calls triggered by near-simultaneous dependency changes — one pass's `[value, cleanup]` side effect could be silently clobbered by another.
- **`Computed#dispose()` didn't fully dispose**: it never called `super.dispose()`, so subscribers added via `subscribe()` were never released. Separately, `update()` bypassed the "cannot modify computed signal directly" guard entirely — including on an already-disposed computed, which could resurrect it and re-fire stale subscriber callbacks.
- **`BroadcastSignal` re-broadcast on every no-op set**: the equality check compared a freshly `structuredClone()`d copy of the new value against the current value, and clones of objects/arrays are never `===` equal to begin with — so re-assigning the exact same unchanged reference still bumped the version, re-broadcast to every other tab, and re-notified local subscribers.
- **`createEffect`'s auto-dependency-tracking was not scope-isolated**: it always used a single module-static tracker shared by the whole process, so two `SignalScope` instances (e.g. one per server request) could corrupt each other's dependency tracking. Refactored into a shared `createEffectWithTracker` factory; added `SignalScope#createEffect`, which uses the scope's own tracker state. `Signal#value` now only ever consults its own scope's tracker once scoped (no fallthrough to the global tracker).
- **`SignalScope#computed()` didn't thread the scope through**: it called `new Computed(deps, fn)` directly instead of passing `this`, so a scoped computed's `.value` reads never registered as a dependency of a scoped effect.
- `examples/worker.js` imported the nonexistent `broadcastSignal`; the real export is `createBroadcastSignal`.
- `src/types.d.ts` declared a `defaultOptions` export from `signalle/dom` that doesn't exist at runtime (defaults are internal); replaced with an internal `BindOptions` type.

### Added

- `signalle/broadcast` (`createBroadcastSignal`, `generateWorkerCode`) is now a documented, exported public subpath — previously implemented but not wired into `package.json` `exports`, not documented, and not tested.
- `src/stream.mjs` (`toReadableStream`, `toSSEResponse`) — restored; this canonical repo was missing the file entirely despite `package.json` already declaring a `./stream` export subpath for it.
- Full type declarations for `signalle/stream`, `signalle/scope`, and `signalle/broadcast` (previously only `signalle` and `signalle/dom` were documented).
- `jsdom` devDependency, so `tests/dom.test.mjs` can actually run (it was silently unable to load before).

### Security

- Known limitation, documented rather than fixed: `generateWorkerCode()` interpolates a caller-supplied code string into generated Worker source that's later run/`eval`'d. This is inherent to generating code from a string and is fine for the library's intended use (embedding your own trusted signal logic into a Worker without a bundler) — flagging here since it would not be safe to use with untrusted input.
