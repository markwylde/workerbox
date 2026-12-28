import createWorkerBox, { createWorkerBox as named, type WorkerBoxOptions } from '../lib/index.js';

const options: WorkerBoxOptions = {
  serverUrl: 'https://example.org/',
  appendVersion: false,
  networkAccess: ['https://api.example.org'] as const,
  startupTimeout: 2000,
  timeout: 500,
  callbackTimeout: 100,
  maxCallbacks: 10,
  maxPendingCalls: 5,
  maxMessageSize: 4096
};

const box = await named(options);
const fn = await box.run<() => Promise<number>>('return () => 42', {}, { timeout: 50 });
const answer: number = await fn();
box.release(fn);
box.destroy();

await createWorkerBox({ networkAccess: false });
await createWorkerBox({ scriptUrl: 'https://example.org/' });
// @ts-expect-error The old positional demo signature silently ignored the URL.
await createWorkerBox('https://example.org');
// @ts-expect-error Use an array to allow specific origins.
await createWorkerBox({ networkAccess: '*' });
// @ts-expect-error Resolved options cannot be changed on a running instance.
box.options.timeout = 0;
