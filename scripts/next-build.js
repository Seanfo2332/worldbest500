'use strict';
// Runs "next build". Google Fonts sometimes answers with font links this version of Next.js cannot read
// (Noto Serif SC; up to one build in three on a bad day), and the build then fails. Every article saved in
// /admin needs a build, so that one failure is tried again. Any other failure stops at once.
const { spawn } = require('node:child_process');

const ATTEMPTS = 6;
const PAUSE_MS = 5000;
const FONT_FAILURES = [
  /next\/font\/google queries have exactly one entry/,
  /next-font-loader[\s\S]*Cannot read properties of null \(reading '1'\)/,
];

function runNextBuild() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'build', ...process.argv.slice(2)],
      { stdio: ['inherit', 'pipe', 'pipe'] });
    let output = '';
    for (const [stream, target] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      stream.on('data', (chunk) => {
        output += chunk;
        target.write(chunk);
      });
    }
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code === null ? 1 : code, output }));
  });
}

const wait = () => new Promise((done) => setTimeout(done, PAUSE_MS));

// Returns the exit code to finish with.
async function buildWithRetry({ run = runNextBuild, pause = wait, log = (line) => process.stderr.write(`${line}\n`) } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    const { code, output } = await run();
    const fontFailure = code !== 0 && FONT_FAILURES.some((pattern) => pattern.test(output));
    if (!fontFailure || attempt === ATTEMPTS) return code;
    log(`Google Fonts sent links Next.js cannot read. Building again (try ${attempt + 1} of ${ATTEMPTS}).`);
    await pause();
  }
}

module.exports = { buildWithRetry };

if (require.main === module) {
  buildWithRetry().then((code) => { process.exitCode = code; }, (error) => {
    process.stderr.write(`${error.stack || error}\n`);
    process.exitCode = 1;
  });
}
