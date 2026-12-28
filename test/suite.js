/* global TEST_SERVER */
import packageJson from '../package.json' with { type: 'json' };

import createTestSuite from 'just-tap';
import createBox from '../lib/index.js';
import normalizeOptions from '../lib/options.js';
import createEndpoint from '../lib/createEndpoint.js';
import createSuperJSON from '../lib/createSuperJSON.js';

const { test: register, run } = createTestSuite();
const serverUrl = TEST_SERVER;
const instances = [];

async function createWorkerBox (options) {
  const box = await createBox(options);
  instances.push(box);
  return box;
}

function test (name, body) {
  register(name, async t => {
    await body(t);
    return () => instances.splice(0).forEach(box => box.destroy());
  });
}

async function rejects (t, promise, pattern) {
  try {
    await promise;
    t.fail('Expected rejection matching ' + pattern);
  } catch (error) {
    t.match(error.message, pattern);
  }
}

test('createWorkerBox with no trailing slash', async (t) => {
  const options = normalizeOptions({ serverUrl: 'https://example.test' });
  t.equal(options.serverUrl, `https://example.test/v${packageJson.version}/`);
});

test('createWorkerBox with trailing slash', async (t) => {
  const options = normalizeOptions({ serverUrl: 'https://example.test/' });
  t.equal(options.serverUrl, `https://example.test/v${packageJson.version}/`);
});

test('createWorkerBox with no options', async (t) => {
  const options = normalizeOptions();
  t.equal(options.serverUrl, null);
});

test('createWorkerBox with empty options', async (t) => {
  const options = normalizeOptions({});
  t.equal(options.serverUrl, null);
});

test('createWorkerBox with appendVersion false', async (t) => {
  const options = normalizeOptions({ serverUrl: 'https://example.test/', appendVersion: false });
  t.equal(options.serverUrl, 'https://example.test/');
});

test('createWorkerBox with appendVersion true', async (t) => {
  const options = normalizeOptions({ serverUrl: 'https://example.test/', appendVersion: true });
  t.equal(options.serverUrl, `https://example.test/v${packageJson.version}/`);
});

test('simple evaluation while using serverUrl', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox({ serverUrl, appendVersion: false });
  const result = await run('return 1 + 1');

  t.equal(result, 2);
});

test('simple evaluation', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();
  const result = await run('return 1 + 1');

  t.equal(result, 2);
});

test('returning an object with functions on it', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox({ appendVersion: false });
  const returned = await run(`
    return {
      add: (a, b) => a + b
    }
  `);

  const result = await returned.add(1, 1);

  t.deepEqual(result, 2);
});

test('returning an array', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();
  const result = await run('return [1]');

  t.deepEqual(result, [1], `${result} should equal [1]`);
});

test("returning null", async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox({ appendVersion: false });
  const result = await run('return null');

  t.equal(result, null);
});

test('consecutive runs work', async (t) => {
  t.plan(2);

  const { run } = await createWorkerBox();
  const result1 = await run('return 1');
  const result2 = await run('return 2');

  t.equal(result1, 1, `${result1} should equal 1`);
  t.equal(result2, 2, `${result2} should equal 2`);
});

test('same workerbox instance should share globalThis', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();
  await run('globalThis.a = 1');
  const result = await run('return globalThis.a');

  t.equal(result, 1);
});

test('same workerbox instance should share self', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();
  await run('self.a = 1');
  const result = await run('return self.a');

  t.equal(result, 1);
});

test('two workerbox instances do not share globalThis', async (t) => {
  t.plan(2);

  const { run: run1 } = await createWorkerBox();
  const { run: run2 } = await createWorkerBox();
  const result1 = await run1('globalThis.a = 1; return globalThis.a;');
  const result2 = await run2('return globalThis.a');

  t.equal(result1, 1);
  t.equal(result2, undefined);
});

test('two workerbox instances do not share self', async (t) => {
  t.plan(2);

  const { run: run1 } = await createWorkerBox();
  const { run: run2 } = await createWorkerBox();
  const result1 = await run1('self.a = 1; return self.a;');
  const result2 = await run2('return self.a');

  t.equal(result1, 1);
  t.equal(result2, undefined);
});

test('destroy works', async (t) => {
  t.plan(1);

  const { run, destroy } = await createWorkerBox();
  const scope = {
    fail: () => t.fail('should not have been called')
  };

  const result = await run('setTimeout(fail, 200); return 1 + 1;', scope);
  destroy();
  t.ok(result === 2, `${result} should equal 2`);
});

test('syntax error throws', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();

  await run(`
  const a = 1;
  const b = 2;
  return 1 +
  `)
    .catch(error => {
      t.equal(error.message, 'Unexpected token \'}\'');
    });
});

test('syntax error throws inside function', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox({ appendVersion: false });

  const result = await run(`
    return {
      add: (a, b) => {
        ohno();
      }
    }
  `);

  await result.add().catch(error => {
    t.equal(error.message, 'ReferenceError: ohno is not defined\n    at add (<sandbox>:3:9)');
  });
});

test('runtime error throws', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox({ appendVersion: false });

  await run(`
  const a = 1;
  const b = 2;
  return b();
  `)
    .catch(error => {
      t.equal(error.message, 'TypeError: b is not a function\n    at sandbox (<sandbox>:3:10)');
    });
});

test('simple evaluation with function', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();

  const result = await run(`
    function add (a, b) {
      return a + b
    }

    return add(1, 2);
  `);

  t.ok(result === 3, `${result} should equal 3`);
});

test('function on scope can get called', async (t) => {
  t.plan(2);

  const { run } = await createWorkerBox();
  const scope = {
    finish: () => {
      t.ok(true, 'finish should be called');
    }
  };

  const result = await run(`
    setTimeout(() => finish('withArg'), 1);
    return 'yes'
  `, scope);

  t.ok(result === 'yes', `${result} should equal 'yes'`);
});

test('function on scope can have callback as an argument', async (t) => {
  t.plan(3);

  const { run } = await createWorkerBox();
  const scope = {
    first: (arg1, returnHello) => {
      t.ok(true, 'first should be called');
      returnHello();
    },
    finish: () => {
      t.ok(true, 'finish should be called');
    }
  };

  const result = await run(`
    setTimeout(() => first('withArg', () => finish()), 1);
    return 'yes'
  `, scope);

  t.ok(result === 'yes', `${result} should equal 'yes'`);
});

test('returns a promise', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();
  const scope = {
    test: () => 200
  };

  const result = await run(`
    return new Promise(resolve => {
      setTimeout(() => resolve('hi'), 1);
    });
  `, scope);

  t.ok(result === 'hi', `${result} should equal 'hi'`);
});

test('function on scope can return value', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();
  const scope = {
    test: () => {
      return 200;
    }
  };

  const result = await run(`
    return test()
  `, scope);

  t.equal(result, 200);
});

test('callback as a function can return a value', async (t) => {
  t.plan(1);

  const { run } = await createWorkerBox();

  let storedCallback;
  const scope = {
    setCallback: function setCB (fn) {
      storedCallback = fn;
    }
  };

  await run(`
    setCallback(function myCB (){
      return 'worked';
    });
  `, scope);

  await new Promise(resolve => setTimeout(resolve, 300));

  t.equal(await storedCallback(), 'worked');
});

test('SuperJSON', async (t) => {
  const input = [{
    foo: 'bar',
    nested: {
      asdf: 'qwer'
    },
    array: [
      1,
      {
        three: 3
      },
      null
    ]
  }];

  const superjson = createSuperJSON(f => f, () => {
    t.fail('runCallback should not be called');
  });

  const stringified = superjson.stringify(input);
  const result = superjson.parse(stringified);
  t.deepEqual(result, input);
});

for (const [mode, options] of [['embedded', {}], ['hosted', { serverUrl }]]) {
  test(mode + ' network access follows the configured CSP', async t => {
    for (const [networkAccess, expected] of [
      [undefined, 'ok'], [true, 'ok'], [false, 'blocked'], [[], 'blocked'],
      [[serverUrl], 'ok'], [['https://example.test'], 'blocked']
    ]) {
      const box = await createWorkerBox({ ...options, networkAccess });
      const result = await box.run(`
        try { return await (await fetch(url)).text() }
        catch { return 'blocked' }
      `, { url: serverUrl + '/ping' });
      t.equal(result, expected, mode + ' networkAccess ' + JSON.stringify(networkAccess));
      if (networkAccess === false) {
        await rejects(t, box.run('importScripts(url)', { url: serverUrl + '/script.js' }), /script|network/i);
        t.equal(await box.run('return typeof self.loaded'), 'undefined');
      }
      box.destroy();
    }
  });

  test(mode + ' propagates errors in both directions and remains usable', async t => {
    const box = await createWorkerBox(options);
    for (const fn of [
      () => { throw new Error('host error'); },
      async () => { throw new Error('host error'); }
    ]) {
      await rejects(t, box.run('return fn()', { fn }), /host error/);
      t.equal(await box.run('try { await fn() } catch (e) { return e.message }', { fn }), 'host error');
    }
    await rejects(t, box.run('throw null'), /^null$/);
    await rejects(t, box.run('throw undefined'), /^undefined$/);
    await rejects(t, box.run('throw "plain text"'), /plain text/);
    const callback = await box.run('return () => { throw "plain text" }');
    await rejects(t, callback(), /plain text/);
    t.equal(await box.run('return 42 // final comment'), 42);
  });
}

test('unresponsive server fails startup and removes its iframe', async t => {
  const count = document.querySelectorAll('iframe').length;
  await rejects(t, createWorkerBox({
    serverUrl: serverUrl + '/empty', appendVersion: false, startupTimeout: 250
  }), /startup timed out/);
  t.equal(document.querySelectorAll('iframe').length, count);
});

test('destroy rejects pending and future calls, including proxies', async t => {
  const box = await createWorkerBox();
  t.equal(box.state, 'ready');
  const fn = await box.run('return () => 9');
  const pending = rejects(t, box.run('return new Promise(() => {})'), /destroyed/);
  box.destroy();
  box.destroy();
  await pending;
  t.equal(box.state, 'destroyed');
  await rejects(t, box.run('return 5'), /destroyed/);
  await rejects(t, fn(), /destroyed/);
  t.equal(box.release(fn), false);
});

test('deadlines fail the entire instance and stop busy workers', async t => {
  const box = await createWorkerBox({ timeout: 5000 });
  const other = await createWorkerBox();
  const pending = rejects(t, box.run('return new Promise(() => {})'), /timed out after 100 ms/);
  await rejects(t, box.run('while (true) {}', {}, { timeout: 100 }), /timed out after 100 ms/);
  await pending;
  t.equal(box.state, 'failed');
  await rejects(t, box.run('return 5'), /timed out/);
  t.equal(await other.run('return 2'), 2);
});

test('default run deadline can be disabled for an individual call', async t => {
  const box = await createWorkerBox({ timeout: 50 });
  t.equal(await box.run('return new Promise(r => setTimeout(() => r(1), 100))', {}, { timeout: 0 }), 1);
  await rejects(t, box.run('return new Promise(() => {})'), /timed out after 50 ms/);
});

test('callback deadlines apply to both sides of the channel', async t => {
  const box = await createWorkerBox({ callbackTimeout: 100 });
  const remote = await box.run('return () => new Promise(() => {})');
  await rejects(t, remote(), /timed out/);
  t.equal(box.state, 'failed');
  const second = await createWorkerBox({ callbackTimeout: 100 });
  await rejects(t, second.run('return wait()', { wait: () => new Promise(() => {}) }), /timed out/);
  t.equal(second.state, 'failed');
});

test('persistent functions are reused and can be released in either direction', async t => {
  const box = await createWorkerBox({ maxCallbacks: 1 });
  const hello = () => 'hello';
  await box.run('self.saved = hello', { hello });
  t.equal(await box.run('return hello()', { hello }), 'hello');
  t.equal(await box.run('return self.saved()'), 'hello');
  await rejects(t, box.run('return other()', { other: () => 3 }), /Callback limit/);
  t.ok(box.release(hello));
  t.notOk(box.release(hello));
  await rejects(t, box.run('return self.saved()'), /released/);
  t.equal(await box.run('return other()', { other: () => 3 }), 3);
  const remote = await box.run('return () => 42');
  t.equal(await remote(), 42);
  await rejects(t, box.run('return () => 43'), /Callback limit/);
  t.ok(box.release(remote));
  t.notOk(box.release(remote));
  await rejects(t, remote(), /released/);
  t.equal(await (await box.run('return () => 43'))(), 43);
});

test('pending call limits recover after settlement and failed serialization', async t => {
  const box = await createWorkerBox({ maxPendingCalls: 1, maxCallbacks: 1, maxMessageSize: 300 });
  const first = box.run('return 1');
  await rejects(t, box.run('return 2'), /Pending call limit/);
  t.equal(await first, 1);
  await rejects(t, box.run('return 1', { a: () => {}, big: 'x'.repeat(500) }), /size limit/);
  await rejects(t, box.run('return "y".repeat(500)'), /size limit/);
  t.equal(await box.run('return f()', { f: () => 42 }), 42);
  for (let n = 0; n < 100; n++) {
    if (await box.run('return n', { n }) !== n) t.fail('Wrong response');
  }
  t.equal(box.state, 'ready');
});

test('concurrent calls correlate replies and handle nested callbacks', async t => {
  const box = await createWorkerBox();
  const slow = box.run('return new Promise(r => setTimeout(() => r(1), 80))');
  const fast = box.run('return invoke(x => x * 2)', { invoke: fn => fn(2) });
  t.deepEqual(await Promise.all([slow, fast]), [1, 4]);
});

test('reject invalid limits and network policies before creating a frame', async t => {
  for (const options of [
    { appendVersion: 'false' }, { networkAccess: 'false' }, { networkAccess: ['*'] }, { networkAccess: ['https://allowed.test/path'] },
    { networkAccess: ['https://allowed.test; connect-src *'] }, { timeout: -1 }, { startupTimeout: 0.5 },
    { callbackTimeout: Infinity }, { maxPendingCalls: -1 }, { maxCallbacks: 0.5 }, { maxMessageSize: NaN }
  ]) {
    await rejects(t, createWorkerBox(options), /must be/);
  }
  const box = await createWorkerBox({ scriptUrl: serverUrl });
  t.equal(box.options.serverUrl, serverUrl + '/v' + packageJson.version + '/');
  await rejects(t, box.run('return 1', {}, { timeout: -1 }), /timeout must be/);
});

test('a worker that closes or crashes rejects in-flight work', async t => {
  for (const code of [
    'self.close()',
    'setTimeout(() => { throw Error("async failure") }, 0)'
  ]) {
    const box = await createWorkerBox({ timeout: 2000 });
    await rejects(t, box.run(code + '; return new Promise(() => {})'), /Worker closed|async failure|Worker error/);
    t.equal(box.state, 'failed');
  }
});

test('an incompatible response shuts down the channel without invoking callbacks', async t => {
  const { port1, port2 } = new MessageChannel();
  const endpoint = createEndpoint(port1, {}, { onFailure: e => endpoint.close(e) });
  const result = endpoint.run('return 1', {});
  port2.postMessage({ type: 'execute', id: 1, payload: '[]' });
  await rejects(t, result, /Invalid WorkerBox message/);
  port2.close();
});

test('destroy during scope serialization cannot strand a request', async t => {
  const box = await createWorkerBox();
  await rejects(t, box.run('return value', {
    get value () {
      box.destroy();
      return 3;
    }
  }), /destroyed/);
});

run({ concurrency: 1 }).then(stats => {
  window.workerBoxTestResults = stats;
});
