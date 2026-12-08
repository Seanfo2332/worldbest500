// node --test "tests/api/*.test.cjs"
// Google Fonts sometimes sends font links this version of Next.js cannot read, which fails the build.
// scripts/next-build.js tries again for that failure only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildWithRetry } = require('../../scripts/next-build.js');

const TURBOPACK = 'Error while looking up import map: next/font/google queries have exactly one entry';
const WEBPACK = "next-font-loader/index.js:\nTypeError: Cannot read properties of null (reading '1')";

// Answers with the given results in turn, and counts how often it was asked.
function builds(...results) {
  const calls = { count: 0 };
  const run = async () => {
    calls.count += 1;
    return results[Math.min(calls.count, results.length) - 1];
  };
  return { run, calls };
}
const options = { pause: async () => {}, log: () => {} };

test('a build that works runs once', async () => {
  const { run, calls } = builds({ code: 0, output: 'Compiled' });

  assert.equal(await buildWithRetry({ ...options, run }), 0);
  assert.equal(calls.count, 1);
});

for (const [name, output] of [['Turbopack', TURBOPACK], ['webpack', WEBPACK]]) {
  test(`the font failure is tried again (${name})`, async () => {
    const { run, calls } = builds({ code: 1, output }, { code: 0, output: 'Compiled' });

    assert.equal(await buildWithRetry({ ...options, run }), 0);
    assert.equal(calls.count, 2);
  });
}

test('any other failure stops at once, with its own exit code', async () => {
  const { run, calls } = builds({ code: 2, output: 'Type error: something is wrong' });

  assert.equal(await buildWithRetry({ ...options, run }), 2);
  assert.equal(calls.count, 1);
});

test('a font failure that never clears gives up after six tries', async () => {
  const { run, calls } = builds({ code: 1, output: TURBOPACK });

  assert.equal(await buildWithRetry({ ...options, run }), 1);
  assert.equal(calls.count, 6);
});
