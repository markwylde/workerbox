import { version } from './builtinWorker.html.js';

export function duration (value, name) {
  if (!Number.isInteger(value) || value < 0 || value > 2147483647) {
    throw new RangeError(`${name} must be between 0 and 2147483647 milliseconds`);
  }
  return value;
}

function networkOrigin (value) {
  if (typeof value === 'string' && /^(https?|wss?):\/\/[a-z\d.-]+(:\d+)?\/?$/i.test(value)) {
    return new URL(value).origin;
  }
  throw new TypeError('networkAccess entries must be HTTP(S) or WebSocket origins');
}

export default function normalizeOptions (input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Expected a WorkerBox options object');
  }
  const {
    serverUrl = input.scriptUrl ?? null,
    appendVersion = true,
    networkAccess = true,
    startupTimeout = 10000,
    timeout = 0,
    callbackTimeout = 0,
    maxPendingCalls = 0,
    maxCallbacks = 0,
    maxMessageSize = 0
  } = input;

  if (typeof appendVersion !== 'boolean') throw new TypeError('appendVersion must be a boolean');
  let url = null;
  if (serverUrl !== null) {
    url = new URL(serverUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new TypeError('Expected an HTTP(S) serverUrl');
    if (appendVersion) url.pathname = url.pathname.replace(/\/+$/, '') + '/v' + version + '/';
  }
  if (typeof networkAccess !== 'boolean' && !Array.isArray(networkAccess)) {
    throw new TypeError('networkAccess must be a boolean or an array of origins');
  }
  const limits = { maxPendingCalls, maxCallbacks, maxMessageSize };
  for (const [name, value] of Object.entries(limits)) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer`);
  }

  return Object.freeze({
    serverUrl: url?.href ?? null,
    appendVersion,
    networkAccess: Array.isArray(networkAccess) ? Object.freeze(networkAccess.map(networkOrigin)) : networkAccess,
    startupTimeout: duration(startupTimeout, 'startupTimeout'),
    timeout: duration(timeout, 'timeout'),
    callbackTimeout: duration(callbackTimeout, 'callbackTimeout'),
    ...limits
  });
}
