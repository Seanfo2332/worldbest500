// node --test "tests/api/*.test.cjs"
// The settings that decide what visitors can reach. This website is a Next.js app: the admin page is
// "/admin" (public/admin), its functions are in the root "api" folder, and next.config.ts routes pages.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const site = require('../../api/_lib/site.js');

const root = path.resolve(__dirname, '..', '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const config = JSON.parse(read('vercel.json'));
const nextConfig = read('next.config.ts');

// Only the two pattern forms used here: an exact address, or a literal prefix followed by "/(.*)".
function matches(source, address) {
  if (source.endsWith('/(.*)')) return address.startsWith(source.slice(0, -'(.*)'.length));
  assert.match(source, /^\/[a-z/-]+$/, `unsupported pattern: ${source}`);
  return address === source;
}
const headersFor = (address) => (config.headers || []).filter((rule) => matches(rule.source, address)).flatMap((rule) => rule.headers);
const header = (address, name) => (headersFor(address).find((item) => item.key === name) || {}).value;

test('the admin page and every file under it get the strict headers', () => {
  for (const address of ['/admin', '/admin/index.html', '/admin/admin.js', '/admin/admin.css', '/admin/paste.js', '/admin/robot.js']) {
    for (const name of ['Content-Security-Policy', 'Cache-Control', 'X-Robots-Tag', 'Referrer-Policy', 'X-Content-Type-Options']) {
      assert.ok(header(address, name), `${address}: ${name}`);
    }
  }
});

test('every admin function address gets the no-store headers', () => {
  for (const address of ['/api/admin/session', '/api/admin/articles', '/api/admin/suggest']) {
    assert.equal(header(address, 'Cache-Control'), 'no-store', address);
  }
});

test('the policy forbids inline scripts and styles and framing', () => {
  const policy = header('/admin', 'Content-Security-Policy');
  const directive = (name) => policy.split(';').map((part) => part.trim().split(' ')).find(([key]) => key === name).slice(1);
  assert.deepEqual(directive('default-src'), ["'none'"]);
  assert.deepEqual(directive('script-src'), ["'self'", 'https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/']);
  assert.deepEqual(directive('frame-src'), ['https://www.google.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/']);
  assert.deepEqual(directive('connect-src'), ["'self'", 'https://www.google.com/recaptcha/']);
  assert.deepEqual(directive('style-src'), ["'self'"]);
  assert.deepEqual(directive('frame-ancestors'), ["'none'"]);
  assert.equal(policy.includes('*'), false);
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
});

test('/admin is this website’s own page, not a forward to another website', () => {
  assert.doesNotMatch(nextConfig, /mcnsingapore/);
  assert.equal(config.redirects, undefined);
  // Without this the "/[lang]" pages would take "/admin" for a language.
  assert.match(nextConfig, /beforeFiles: \[\s*\{ source: "\/admin", destination: "\/admin\/index\.html" \},/);
  assert.ok(fs.existsSync(path.join(root, 'public', 'admin', 'index.html')));
});

test('the admin functions are allowed enough time to save', () => {
  assert.equal(config.functions['api/admin/*.js'].maxDuration, 60);
});

test('every way of building or running the site makes the article file first', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts.dev, 'node scripts/build-insights.js && next dev');
  // The build goes through scripts/next-build.js, which retries the Google Fonts failure.
  assert.equal(scripts.build, 'node scripts/build-insights.js && node scripts/next-build.js');
});

test('the generated article file is not kept in git, and the pages read it', () => {
  assert.ok(read('.gitignore').split(/\r?\n/).includes(`/${site.published.file}`));
  assert.ok(read('src', 'lib', 'publishedInsights.ts').includes(`from "@/${site.published.file.slice('src/'.length)}"`));
});

test('a new article cannot take the address of a piece written into the website', () => {
  const written = [read('src', 'data', 'insights.ts'), read('src', 'data', 'cover-stories.ts')].join('\n');
  const addresses = [...written.matchAll(/href: "\/insights\/([a-z0-9-]+)"/g)].map((match) => match[1]);
  // Only the 3 cover stories: the 4 insights written into the code became /admin records on 2026-12-09.
  assert.equal(addresses.length, 3);
  assert.deepEqual([...site.builtinSlugs].sort(), addresses.sort());
});
