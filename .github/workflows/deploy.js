import { Client } from 'basic-ftp';
import info from '../../package.json' with { type: 'json' };

function credentials (prefix) {
  const host = process.env[prefix + '_FTP_HOSTNAME'];
  const user = process.env[prefix + '_FTP_USERNAME'];
  const password = process.env[prefix + '_FTP_PASSWORD'];
  const ca = process.env[prefix + '_FTP_CA'];
  if (!host || !user || !password) throw new Error(`Missing ${prefix} FTPS credentials`);
  return {
    host, user, password, secure: true,
    secureOptions: { servername: host, rejectUnauthorized: true, ...(ca && { ca }) }
  };
}

async function upload (options, files, directory) {
  const client = new Client();
  try {
    await client.access(options);
    if (directory) await client.ensureDir(directory);
    for (const [source, destination] of files) {
      await client.uploadFrom(source, destination);
    }
  } finally {
    client.close();
  }
}

const server = credentials('SUB');
const demo = credentials('TOP');
await upload(server, [['server/dist/index.html', 'index.html']], 'v' + info.version);
await upload(demo, [
  ['demo/index.min.js', 'index.min.js'],
  ['demo/index.html', 'index.html']
]);
