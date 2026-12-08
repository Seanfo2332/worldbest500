// A local stand-in for Vercel, for trying /admin by hand and for tests/verify_admin.cjs:
//   node tests/admin_harness.cjs 3200
// It builds and serves a temporary copy of the website and runs the real /api/admin functions, but "GitHub"
// is that copy's own folder. After a save, the copy is built again, as Vercel does after a commit.
// Nothing is sent to GitHub, Vercel or Anthropic.
// The "I'm not a robot" box needs Google's public test keys in RECAPTCHA_TEST_SITE_KEY / RECAPTCHA_TEST_SECRET_KEY.
// Sign-in details here are for this computer only; the code box accepts DEMO_CODE.
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { parseRecord } = require('../api/_lib/articles.js');
const { decodeSecret, codeAt } = require('../api/_lib/totp.js');
const site = require('../api/_lib/site.js');

const DEMO_USERNAME = 'worldbest500';
const DEMO_PASSWORD = 'local-demo-only';
const DEMO_CODE = '123456';
const DEMO_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const MAX_BODY_BYTES = 4.5 * 1024 * 1024;
const START_TIMEOUT_MS = 60000;
const root = path.resolve(__dirname, '..');
const config = () => JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));

// The same header rules Vercel applies in production, so pages are tried under their real settings.
function headersFor(pathname) {
  const applies = (source) => (source.endsWith('/(.*)') ? pathname.startsWith(source.slice(0, -'(.*)'.length)) : pathname === source);
  return config().headers.filter((rule) => applies(rule.source)).flatMap((rule) => rule.headers);
}

function folderBackedGithub(folder, onCommit) {
  const stored = (file) => path.join(folder, file);
  return {
    async listRecords() {
      const directory = stored('content/insights');
      if (!fs.existsSync(directory)) return [];
      return fs.readdirSync(directory).filter((name) => name.endsWith('.json'))
        .map((name) => parseRecord(fs.readFileSync(path.join(directory, name), 'utf8'))).filter(Boolean);
    },
    async commit({ message, upserts, deletes }) {
      for (const file of upserts) {
        fs.mkdirSync(path.dirname(stored(file.path)), { recursive: true });
        fs.writeFileSync(stored(file.path), file.content);
      }
      for (const file of deletes) fs.rmSync(stored(file), { force: true });
      fs.appendFileSync(stored('commits.log'), `${message}\n`);
      onCommit();
      return 'local';
    },
  };
}

// The website's own files without anything private or built; the packages are linked, not copied.
function copyOfProject() {
  const skip = new Set(['.git', 'node_modules', '.next', '.vercel']);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-demo-'));
  fs.cpSync(root, copy, { recursive: true, filter: (file) => !skip.has(path.basename(file)) && !path.basename(file).startsWith('.env') });
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
  return copy;
}

const nextProgram = (folder) => path.join(folder, 'node_modules', 'next', 'dist', 'bin', 'next');

async function buildSite(folder) {
  execFileSync(process.execPath, ['scripts/build-insights.js'], { cwd: folder, stdio: 'pipe' });
  // Webpack, because the linked packages folder is outside the copy. The real build is checked separately.
  await promisify(execFile)(process.execPath, ['scripts/next-build.js', '--webpack'], { cwd: folder, maxBuffer: 20 * 1024 * 1024 });
}

const freePort = () => new Promise((resolve) => {
  const probe = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

const answers = (port) => new Promise((resolve) => {
  http.get({ host: '127.0.0.1', port, path: '/favicon.ico' }, (response) => { response.resume(); resolve(true); }).on('error', () => resolve(false));
});

async function startNext(folder) {
  const port = await freePort();
  const child = spawn(process.execPath, [nextProgram(folder), 'start', '-p', String(port), '-H', '127.0.0.1'], { cwd: folder, stdio: 'ignore' });
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await answers(port))) {
    if (Date.now() > deadline || child.exitCode !== null) throw new Error('The website did not start');
    await new Promise((done) => setTimeout(done, 250));
  }
  const stop = () => new Promise((done) => {
    if (child.exitCode !== null) return done();
    child.once('exit', done);
    return child.kill();
  });
  return { port, stop };
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(new Error('too large')); request.destroy(); } else chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

function adminHandlers(makeGithub, env) {
  const session = () => require('../api/admin/session.js').createHandler({ env });
  let signIn = session();
  return {
    session: (request, response) => {
      // The demo code stands for whatever an authenticator app would show right now.
      if (request.method === 'POST' && request.body && request.body.code === DEMO_CODE) {
        signIn = session();
        request.body = { ...request.body, code: codeAt(decodeSecret(DEMO_SECRET), Math.floor(Date.now() / 30000)) };
      }
      return signIn(request, response);
    },
    articles: require('../api/admin/articles.js').createHandler({ env, makeGithub }),
    suggest: require('../api/admin/suggest.js').createHandler({ env, makeGithub }),
  };
}

async function runFunction(handler, url, request, response) {
  try {
    const raw = request.method === 'GET' || request.method === 'DELETE' ? '' : await readBody(request);
    request.query = Object.fromEntries(url.searchParams);
    request.body = raw ? JSON.parse(raw) : undefined;
  } catch {
    response.statusCode = 400;
    return response.end();
  }
  response.status = (code) => { response.statusCode = code; return response; };
  response.json = (payload) => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(payload)); return response; };
  return handler(request, response);
}

// Everything that is not an admin function is answered by the website itself.
function passOn(port, request, response) {
  const upstream = http.request({ host: '127.0.0.1', port, path: request.url, method: request.method, headers: request.headers }, (answer) => {
    for (const [name, value] of Object.entries(answer.headers)) {
      if (!response.hasHeader(name)) response.setHeader(name, value);
    }
    response.writeHead(answer.statusCode);
    answer.pipe(response);
  });
  upstream.on('error', () => { response.statusCode = 502; response.end('the website is restarting'); });
  request.pipe(upstream);
}

async function start({ port = 0, env: extra = {}, autoDeploy = false } = {}) {
  const folder = copyOfProject();
  await buildSite(folder);
  let website = await startNext(folder);

  let queue = Promise.resolve();
  const deploy = () => {
    queue = queue.then(async () => {
      await website.stop();
      await buildSite(folder);
      website = await startNext(folder);
    });
    return queue;
  };
  const onCommit = () => {
    if (autoDeploy) deploy().catch((error) => process.stderr.write(`Rebuild failed: ${error.message}\n`));
  };

  const env = {
    ADMIN_USERNAME: DEMO_USERNAME, ADMIN_PASSWORD: DEMO_PASSWORD, ADMIN_TOTP_SECRET: DEMO_SECRET,
    SESSION_SECRET: 'harness-secret-0123456789abcdef', GITHUB_TOKEN: 'harness-token',
    RECAPTCHA_SITE_KEY: process.env.RECAPTCHA_TEST_SITE_KEY, RECAPTCHA_SECRET_KEY: process.env.RECAPTCHA_TEST_SECRET_KEY,
    ...extra,
  };
  const handlers = adminHandlers(() => folderBackedGithub(folder, onCommit), env);
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    for (const { key, value } of headersFor(url.pathname)) response.setHeader(key, value);
    if (!url.pathname.startsWith('/api/admin/')) return passOn(website.port, request, response);
    const handler = handlers[url.pathname.split('/').pop()];
    if (!handler) { response.statusCode = 404; return response.end(); }
    return runFunction(handler, url, request, response);
  });

  const close = async () => {
    await queue.catch(() => {});
    await website.stop();
    // Removes the link only, never the packages it points to.
    fs.rmdirSync(path.join(folder, 'node_modules'));
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  };
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { folder, url: `http://127.0.0.1:${server.address().port}`, deploy, close };
}

module.exports = { start, DEMO_USERNAME, DEMO_PASSWORD, DEMO_CODE, site };

if (require.main === module) {
  start({ port: Number(process.argv[2]) || 3200, autoDeploy: true }).then(({ url, folder }) => {
    process.stdout.write(`Admin (local copy): ${url}/admin\nUsername: ${DEMO_USERNAME}\nPassword: ${DEMO_PASSWORD}\nCode: ${DEMO_CODE}\nFiles are written to: ${folder}\n`);
  });
}
