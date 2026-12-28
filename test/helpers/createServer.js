import fs from 'fs';
import info from '../../package.json' with { type: 'json' };
import http2 from 'http2';
import servatron from 'servatron/http2.js';

async function createServer (code) {
  const server = http2.createSecureServer({
    key: fs.readFileSync('./node_modules/servatron/defaultCerts/key.pem'),
    cert: fs.readFileSync('./node_modules/servatron/defaultCerts/cert.pem')
  });
  server.on('error', (error) => console.error(error));

  const staticHandler = servatron({
    directory: './server/dist'
  });

  if (!code) {
    server.on('stream', (stream, headers) => {
      const path = headers[':path'];
      if (path === '/empty') {
        stream.respond({ 'content-type': 'text/html' });
        return stream.end('<!doctype html><title>Empty</title>');
      }
      if (path === '/ping' || path === '/script.js') {
        stream.respond({
          'access-control-allow-origin': '*',
          'content-type': 'application/javascript',
          'cache-control': 'no-store'
        });
        return stream.end(path === '/ping' ? 'ok' : 'self.loaded = true');
      }
      if (path === '/v' + info.version + '/') headers[':path'] = '/';
      staticHandler(stream, headers);
    });
  }

  if (code) {
    server.on('stream', function (stream, headers) {
      if (headers[':path'] === '/') {
        stream.end(`
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="shortcut icon" href="data:image/x-icon;," type="image/x-icon">
    <title>Document</title>
    <script src="./code.js" defer></script>
  </head>
  <body>
  </body>
  </html>
        `.trim());
        return;
      }

      if (headers[':path'] === '/code.js') {
        stream.end(code);
        return;
      }

      staticHandler(stream, headers);
    });
  }

  server.listen(0, '127.0.0.1');

  return new Promise(resolve => {
    server.on('listening', () => {
      const close = () => server.close();
      resolve({
        url: `https://127.0.0.1:${server.address().port}`,
        close,
        server
      });
    });
  });
}

export default createServer;
