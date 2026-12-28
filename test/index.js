import bundle from './helpers/bundle.js';
import run from './helpers/run.js';
import createServer from './helpers/createServer.js';

const server = await createServer();
try {
  const suite = await bundle('./test/suite.js', { TEST_SERVER: JSON.stringify(server.url) });
  const results = await run(suite);
  if (!results.success) throw new Error('Not all tests passed');
} finally {
  server.close();
}
