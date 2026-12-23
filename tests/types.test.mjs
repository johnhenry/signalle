import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

// types.d.ts is a set of ambient modules, so compiling it next to a consumer
// file checks the declarations without needing a build. Both are copied out of
// the repo so that the package name can't also resolve to a stale dist/.
const compile = (consumer) => {
  const dir = mkdtempSync(join(tmpdir(), 'signalle-types-'));
  try {
    copyFileSync(path('../src/types.d.ts'), join(dir, 'types.d.ts'));
    copyFileSync(path(`./types/${consumer}`), join(dir, consumer));
    return spawnSync(
      process.execPath,
      [
        path('../node_modules/typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target', 'es2022',
        '--module', 'nodenext',
        '--lib', 'es2022,esnext.disposable,dom',
        'types.d.ts',
        consumer,
      ],
      { cwd: dir, encoding: 'utf8' }
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('types: DOM bindings, Signal members and BroadcastSignal match the runtime', () => {
  const { status, stdout } = compile('consumer.mts');
  assert.equal(status, 0, stdout);
});

test('types: BroadcastSignal is not declared as a constructible export', () => {
  const { status, stdout } = compile('no-broadcast-class.mts');
  assert.notEqual(status, 0);
  assert.match(stdout, /TS(2693|1361)/);
});
