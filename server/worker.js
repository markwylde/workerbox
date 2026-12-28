import createEndpoint, { errorMessage } from '../lib/createEndpoint.js';

function scopedEval (code, scope) {
  // Template strings often start with a blank line. Count the first source line as 1.
  const source = code.replace(/^\r?\n/, '');
  const evaluator = Function(...Object.keys(scope),
    `return (async function sandbox () {\n${source}\n})()`);
  return evaluator(...Object.values(scope));
}

function formatError (error) {
  // Stack syntax is engine-specific. Always preserve a usable fallback.
  try {
    const [header, ...lines] = error.stack.split('\n');
    const frames = [];
    for (const line of lines) {
      const match = line.match(/^(.*)\(eval at scopedEval .*<anonymous>:(\d+):(\d+)\)$/);
      if (match && match[1].trim() !== 'at eval' && Number(match[2]) > 3) {
        frames.push(`${match[1]}(<sandbox>:${Number(match[2]) - 3}:${match[3]})`);
      }
    }
    if (frames.length) return [header, ...frames].join('\n');
  } catch {
    // Primitives and errors from other engines may have no usable stack.
  }
  return errorMessage(error);
}

self.addEventListener('message', ({ ports: [port], data }) => {
  const endpoint = createEndpoint(port, data, {
    execute: scopedEval,
    formatError,
    onFailure (error) {
      endpoint.close(error);
      self.postMessage({ type: 'failed', message: error.message });
    }
  });
  // A dedicated worker does not notify its owner when user code calls close().
  const close = self.close.bind(self);
  self.close = () => {
    self.postMessage({ type: 'failed', message: 'Worker closed' });
    close();
  };
  port.postMessage({ type: 'ready', version: 1 });
}, { once: true });
