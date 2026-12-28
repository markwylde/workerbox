# WorkerBox

Run JavaScript in a dedicated browser worker inside a sandboxed iframe. Each instance has its own globals, network policy and set of functions shared with your application.

```sh
npm install workerboxjs
```

## Quick start

```js
import createWorkerBox from 'workerboxjs';

const box = await createWorkerBox({
  networkAccess: false,
  timeout: 5000,
  callbackTimeout: 2000
});

try {
  const greeting = await box.run(`
    const message = await getMessage();
    return 'Hello ' + name + '. ' + message;
  `, {
    name: 'Mark',
    getMessage: () => 'Have a great day!'
  });
  console.log(greeting); // Hello Mark. Have a great day!
} finally {
  box.destroy();
}
```

`createWorkerBox()` resolves when the worker acknowledges the connection. The default configuration allows network access subject to browser policy. Set timeouts and network permissions appropriate to the code you run.

## Configuration

Pass one options object to `createWorkerBox(options)`. The normalized settings are available as `box.options` and stay fixed for the lifetime of the instance.

| Option | Default | Effect |
| --- | --- | --- |
| `networkAccess` | `true` | Use browser defaults, block connections with `false`, or pass an array of allowed origins. |
| `startupTimeout` | `10000` | Milliseconds to load the iframe and complete the worker handshake. |
| `timeout` | `0` | Milliseconds allowed for each `run()`, including time spent waiting for callbacks. |
| `callbackTimeout` | `0` | Milliseconds allowed per call to a function across the channel, in either direction. |
| `maxPendingCalls` | `0` | Maximum simultaneous requests, counted separately in each direction. Nested callbacks also count. |
| `maxCallbacks` | `0` | Maximum distinct function references retained on each side. |
| `maxMessageSize` | `0` | Maximum length of a serialized request or result in UTF-16 code units, including SuperJSON metadata. |
| `serverUrl` | `null` | Trusted HTTP(S) iframe server. The built-in iframe is used by default. |
| `appendVersion` | `true` | Append the package version to the server path, for example `/v7.0.0/`. |

Timeouts and limits take non-negative integers. Zero disables that limit. Timeouts are capped at 2,147,483,647 ms. To override the execution deadline for a single run, pass a third argument.

```js
const result = await box.run('return input * 2', { input: 21 }, { timeout: 250 });
```

### Network policy

```js
const box = await createWorkerBox({
  networkAccess: ['https://api.example.com', 'wss://events.example.com:8443'],
  maxPendingCalls: 20,
  maxCallbacks: 100,
  maxMessageSize: 256 * 1024
});
```

- `true` adds no WorkerBox network restrictions. Browser security rules and existing Content Security Policy (CSP) still apply.
- `false` or `[]` uses `connect-src 'none'` to block worker connections such as fetch, XMLHttpRequest and WebSocket.
- An array sets [CSP connection sources](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src). Use explicit HTTP(S) or WS(S) origins with a hostname and optional port. Paths, wildcards and credentials are rejected. Standard CSP matching rules apply, including secure scheme upgrades.

Both restricted modes block external script imports. The iframe sets its policy before creating the blob worker, which [inherits the iframe's CSP](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy). A hosted iframe still needs to load from `serverUrl`. Worker policy leaves host functions and their network access under your application's control.

## State and callbacks

`run(code, scope)` treats the source as an async function body. Use a top-level `return` for its result. Scope keys should be valid JavaScript parameter names. Values cross the channel through [SuperJSON](https://github.com/flightcontrolhq/superjson). Cross-boundary function calls always return promises.

```js
const box = await createWorkerBox({ networkAccess: false });
const getName = () => 'Mark';

try {
  await box.run('globalThis.visits = 0');
  const visit = await box.run(`
    return async () => [await getName(), ++globalThis.visits];
  `, { getName });

  console.log(await visit()); // ['Mark', 1]
  console.log(await visit()); // ['Mark', 2]
  box.release(visit);
  box.release(getName);
} finally {
  box.destroy();
}
```

WorkerBox removes promise handlers when calls settle. Functions can outlive a run. Passing the same function repeatedly reuses its registration. `box.release(fn)` revokes a host function or asks the worker to release a returned function. It returns whether a local registration or proxy was found. Releasing a function affects all aliases of that registration. Calls already started can still finish. Use `destroy()` to release the entire instance.

## Errors and shutdown

- A thrown value, rejected callback, serialization failure or exceeded size or count limit rejects the affected call. Runtime errors include sandbox stack locations when the browser exposes recognizable frames. Syntax errors may only include a message.
- A startup failure rejects `createWorkerBox()` and removes the iframe. Check your URL, server version and CSP if startup times out.
- A run or callback deadline ends the whole instance. All outstanding calls reject and the worker's state is lost. This also happens on a fatal worker error or invalid protocol message. Create a new instance to continue.
- `box.state` is `'ready'`, `'failed'` or `'destroyed'`. Calling `box.destroy()` repeatedly is safe. Pending and subsequent calls, including retained proxies, reject once the instance ends. Host operations already in progress may have side effects that WorkerBox cannot undo.

## Isolation and trust

The iframe uses `sandbox="allow-scripts"` without `allow-same-origin`. It starts a dedicated worker and transfers a private message port. The worker has no direct access to the parent DOM. The scope exposes application capabilities to the worker.

- Use a separate instance for each mutually untrusted user or plugin. Globals, timers and saved functions persist between runs. Destroy the instance when its work is over.
- Pass only data and functions the worker may use. Validate arguments in host callbacks. Treat results and errors as untrusted data and display plain text with `textContent`.
- Browser workers have no per-instance heap quota in this API. Message limits apply to serialized payloads. They cannot prevent memory use during evaluation or serialization. Deadlines cover outstanding calls. Timers and other background work can continue after a call returns.
- The built-in frame inherits applicable page CSP restrictions. The bootstrap uses an inline script, a blob worker and dynamic evaluation via `Function`. A trusted separate server can apply its own policy when the app has a strict CSP.

## Hosted iframe and upgrading

```js
const box = await createWorkerBox({
  serverUrl: 'https://sandbox.example.com',
  appendVersion: true,
  networkAccess: false
});
```

Only use an iframe server you trust with the code, data and capabilities passed to WorkerBox. Serve the matching `server/dist/index.html` under the versioned path. With `appendVersion: false`, give the exact iframe URL.

Version 7 introduces a new message protocol. Upgrade custom iframe servers and clients together. Older servers cannot acknowledge the new handshake. Applications using the built-in iframe get the matching worker automatically. Use `serverUrl` in the options object. The legacy TypeScript spelling `scriptUrl` is a deprecated alias.

## Development

Use the Node version in `.nvmrc` (24). From the repository root, run the following commands to build and test the project.

```sh
npm ci
npm run lint
npm run build
npm test
```

ESLint checks relative import extensions before bundling. Both projects set [npm's minimum release age](https://docs.npmjs.com/cli/v11/using-npm/config/#min-release-age) to five days for dependency updates. Use an npm version that supports this setting and commit the resulting lockfiles.

The build generates both `server/dist/index.html` and the checked-in `lib/builtinWorker.html.js`. Run a production build before committing changes to the worker. To use a system browser, set `PUPPETEER_EXECUTABLE_PATH` to the Chromium executable.

For local development, run `npm start` in the root, then `npm ci` and `npm start` in `demo/` in a second terminal. The demo at https://localhost:8000 loads the worker from https://localhost:8002. Both use the development server's local test certificate.

## Releasing

Run `npm version patch` (or `minor` or `major`) in a clean worktree with the dependencies installed. The version hook rebuilds the worker using the new `package.json` version and stages the generated module and updated demo lockfile for npm's version commit. The hosted URL and deployment directory both use this version. CI checks the generated module for drift. The prepack hook also rebuilds it when packaging for publication.

The release workflow uploads the versioned iframe first and then the demo HTML and bundle. Each FTPS connection verifies its server certificate. Private certificate authorities can be configured with PEM certificates in the optional `sub_ftp_ca` and `top_ftp_ca` repository secrets.
