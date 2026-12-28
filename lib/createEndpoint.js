import createCallbackStore from './createCallbackStore.js';
import createSuperJSON from './createSuperJSON.js';

export function errorMessage (error) {
  try {
    return String(error?.message ?? error);
  } catch {
    return 'Unknown error';
  }
}

// Both ends use the same request/response protocol. Only the worker supplies execute.
export default function createEndpoint (port, options, { execute, formatError = errorMessage, onFailure }) {
  const { maxCallbacks, maxPendingCalls, maxMessageSize, callbackTimeout } = options;
  const callbacks = createCallbackStore(maxCallbacks);
  const proxies = new WeakMap();
  const pending = new Map();
  let nextId = 0;
  let active = 0;
  let closed;
  let added;

  const codec = createSuperJSON(fn => callbacks.add(fn, added), id => {
    if (typeof id !== 'string') throw new Error('Invalid callback ID');
    const proxy = (...args) => request('call', args, id);
    proxies.set(proxy, id);
    return proxy;
  });

  function checkSize (payload) {
    if (maxMessageSize && payload.length > maxMessageSize) {
      throw new Error('Message size limit exceeded');
    }
  }

  function send (message, value) {
    // A failed serialization must not retain functions the peer never received.
    const previous = added;
    added = [];
    try {
      const payload = codec.stringify(value);
      if (closed) throw closed;
      checkSize(payload);
      port.postMessage({ ...message, payload });
    } catch (error) {
      added.forEach(callbacks.remove);
      throw error;
    } finally {
      added = previous;
    }
  }

  function request (type, args, callbackId, deadline = callbackTimeout) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(closed);
      if (maxPendingCalls && pending.size >= maxPendingCalls) {
        return reject(new Error('Pending call limit exceeded'));
      }
      const id = ++nextId;
      const timer = deadline && setTimeout(() => {
        onFailure(new Error(`WorkerBox timed out after ${deadline} ms`));
      }, deadline);
      pending.set(id, { resolve, reject, timer });
      try {
        send({ type, id, callbackId }, args);
      } catch (error) {
        pending.delete(id);
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  function settle ({ id, type, payload }) {
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    clearTimeout(call.timer);
    try {
      checkSize(payload);
      if (type === 'error') call.reject(new Error(payload));
      else call.resolve(codec.parse(payload));
    } catch (error) {
      call.reject(error);
    }
  }

  async function dispatch ({ type, id, callbackId, payload }) {
    active++;
    try {
      if (maxPendingCalls && active > maxPendingCalls) throw new Error('Pending call limit exceeded');
      const fn = type === 'execute' ? execute : callbacks.get(callbackId);
      if (!fn) throw new Error('Unknown or released callback');
      checkSize(payload);
      const args = codec.parse(payload);
      if (!Array.isArray(args)) throw new Error('Invalid arguments');
      const result = await fn(...args);
      if (!closed) send({ type: 'result', id }, result);
    } catch (error) {
      if (closed) return;
      const message = formatError(error);
      const payload = maxMessageSize && message.length > maxMessageSize
        ? 'Message size limit exceeded'
        : message;
      port.postMessage({ type: 'error', id, payload });
    } finally {
      active--;
    }
  }

  port.onmessage = ({ data }) => {
    if (closed) return;
    if (data?.type === 'release' && typeof data.callbackId === 'string') {
      callbacks.remove(data.callbackId);
      return;
    }
    if (Number.isSafeInteger(data?.id) && data.id > 0 && typeof data.payload === 'string') {
      if (data.type === 'result' || data.type === 'error') return settle(data);
      if ((data.type === 'call' && typeof data.callbackId === 'string') ||
          (data.type === 'execute' && execute)) {
        return dispatch(data);
      }
    }
    onFailure(new Error('Invalid WorkerBox message'));
  };
  port.onmessageerror = () => onFailure(new Error('Unreadable WorkerBox message'));

  function release (fn) {
    if (closed) return false;
    if (callbacks.release(fn)) return true;
    const callbackId = proxies.get(fn);
    if (!callbackId) return false;
    proxies.delete(fn);
    port.postMessage({ type: 'release', callbackId });
    return true;
  }

  function close (error) {
    if (closed) return;
    closed = error;
    port.onmessage = port.onmessageerror = null;
    port.close();
    for (const call of pending.values()) {
      clearTimeout(call.timer);
      call.reject(error);
    }
    pending.clear();
    callbacks.clear();
  }

  return {
    run: (code, scope, deadline) => request('execute', [code, scope], undefined, deadline),
    release,
    close
  };
}
