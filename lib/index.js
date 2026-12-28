import builtinWorker from './builtinWorker.html.js';
import createEndpoint from './createEndpoint.js';
import normalizeOptions, { duration } from './options.js';

let count = 0;

export async function createWorkerBox (input) {
  const options = normalizeOptions(input);
  const { port1, port2 } = new MessageChannel();
  const iframe = document.createElement('iframe');
  iframe.sandbox = 'allow-scripts';
  iframe.id = `workerBox-${++count}`;
  iframe.hidden = true;
  if (options.serverUrl) iframe.src = options.serverUrl;
  else iframe.srcdoc = builtinWorker;

  return new Promise((resolve, reject) => {
    let state = 'initializing';
    let endpoint;
    const timer = options.startupTimeout && setTimeout(() => {
      fail(new Error(`WorkerBox startup timed out after ${options.startupTimeout} ms`));
    }, options.startupTimeout);

    function stop (nextState, error) {
      if (state === 'destroyed' || state === 'failed') return;
      state = nextState;
      clearTimeout(timer);
      window.removeEventListener('message', onFrameMessage);
      iframe.removeEventListener('load', initialize);
      iframe.removeEventListener('load', onReload);
      if (endpoint) endpoint.close(error);
      else {
        port1.onmessage = port1.onmessageerror = null;
        port1.close();
        port2.close();
        reject(error);
      }
      iframe.remove();
    }

    function fail (error) {
      stop('failed', error);
    }

    function onFrameMessage (event) {
      if (event.source === iframe.contentWindow && event.data?.type === 'workerbox:failed') {
        fail(new Error(typeof event.data.message === 'string' ? event.data.message : 'Worker failed'));
      }
    }

    function onReload () {
      fail(new Error('WorkerBox iframe reloaded'));
    }

    function initialize () {
      iframe.addEventListener('load', onReload);
      try {
        const { networkAccess, maxCallbacks, maxPendingCalls, maxMessageSize, callbackTimeout } = options;
        // The sandbox has an opaque origin. Only the transferred port carries RPC data.
        iframe.contentWindow.postMessage({
          type: 'workerbox:init',
          networkAccess,
          limits: { maxCallbacks, maxPendingCalls, maxMessageSize, callbackTimeout }
        }, '*', [port2]);
      } catch (error) {
        fail(error);
      }
    }

    port1.onmessageerror = () => fail(new Error('Unreadable WorkerBox handshake'));
    port1.onmessage = ({ data }) => {
      if (data?.type !== 'ready' || data.version !== 1) {
        return fail(new Error('Incompatible WorkerBox server'));
      }
      clearTimeout(timer);
      endpoint = createEndpoint(port1, options, { onFailure: fail });
      state = 'ready';
      resolve({
        options,
        get state () { return state; },
        async run (code, scope = {}, { timeout = options.timeout } = {}) {
          if (typeof code !== 'string') throw new TypeError('Expected JavaScript source text');
          return endpoint.run(code, scope, duration(timeout, 'timeout'));
        },
        release: endpoint.release,
        destroy: () => stop('destroyed', new Error('WorkerBox destroyed'))
      });
    };

    window.addEventListener('message', onFrameMessage);
    iframe.addEventListener('load', initialize, { once: true });
    try {
      document.body.appendChild(iframe);
    } catch (error) {
      fail(error);
    }
  });
}

export default createWorkerBox;
