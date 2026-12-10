// Browser check of the whole flow on the local stand-in: sign in, publish, read it on the public pages,
// edit an older article without losing its extras, delete. Needs Playwright (installed in the user's folder)
// and Google's public reCAPTCHA test keys (see admin_harness.cjs). Takes a few minutes: it builds the site.
//   node tests/verify_admin.cjs [folder-for-screenshots]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { start, DEMO_USERNAME, DEMO_PASSWORD, DEMO_CODE } = require('./admin_harness.cjs');

const shots = process.argv[2];
const TITLE = '浏览器测试文章：稳健经营的全球企业';
const EDITED = '（已修改）';
// The 4 insights that were written into the code are /admin records since 2026-12-09 (counted in `stored`).
const BUILT_IN_CARDS = 0;

function storedRecords(folder) {
  const directory = path.join(folder, 'content', 'insights');
  return fs.readdirSync(directory).map((name) => JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')));
}

// Cards and sections fade in as they are scrolled to. Scroll down as a visitor would, give the fades time
// to finish, and report any article link that is still invisible.
async function reveal(page) {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y <= height; y += 300) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(2500);
  return page.evaluate(() => [...document.querySelectorAll('a[href*="/insights/"]')]
    .filter((link) => getComputedStyle(link).visibility === 'hidden')
    .map((link) => link.getAttribute('href')));
}

async function main() {
  const site = await start();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const watch = (target) => {
    target.on('pageerror', (error) => errors.push(error.message));
    target.on('console', (message) => {
      if (/Content Security Policy|Hydration|did not match/i.test(message.text()) && !/report-only/i.test(message.text())) errors.push(message.text());
    });
  };
  watch(page);
  const shot = async (target, name, options = {}) => {
    if (shots) await target.screenshot({ path: path.join(shots, `${name}.png`), ...options });
  };
  const step = (text) => process.stdout.write(`ok  ${text}\n`);
  const stored = storedRecords(site.folder);
  const older = stored.find((record) => record.table && record.faq) || stored.find((record) => record.faq);
  try {
    const first = await page.goto(`${site.url}/admin`);
    assert.equal(new URL(page.url()).pathname, '/admin');
    assert.match(first.headers()['content-security-policy'], /default-src 'none'/);
    await page.locator('#login-username').waitFor();
    const robot = page.frameLocator('iframe[title="reCAPTCHA"]').locator('#recaptcha-anchor');
    await robot.waitFor({ timeout: 30000 });
    await shot(page, '1-sign-in');
    const tick = async () => {
      await robot.click();
      await page.frameLocator('iframe[title="reCAPTCHA"]').locator('#recaptcha-anchor[aria-checked="true"]').waitFor({ timeout: 30000 });
    };
    await page.fill('#login-username', DEMO_USERNAME);
    await page.fill('#login-password', 'wrong-password');
    await page.fill('#login-code', DEMO_CODE);
    await tick();
    await page.click('#login-button');
    await page.locator('#login-error:not([hidden])').waitFor();
    step('a wrong password is refused');

    await page.fill('#login-password', DEMO_PASSWORD);
    await page.fill('#login-code', DEMO_CODE);
    await tick();
    await page.click('#login-button');
    await page.locator('.article-row').first().waitFor();
    assert.equal(await page.locator('.article-row').count(), stored.length);
    await page.waitForLoadState('networkidle');
    await shot(page, '2-article-list');
    step(`signed in and sees the ${stored.length} stored articles`);

    await page.click('#new-article-button');
    await page.fill('#field-title', TITLE);
    await page.fill('#field-content', '这是一段开场文字。\n## 大标题\n标题下的一段文字。\n- 第一点\n- 第二点');
    // The web address still fills itself once the title and article are there; the other fields are left for the server.
    await Promise.all([page.waitForResponse((response) => response.url().includes('suggest')), page.locator('#field-content').blur()]);
    await page.waitForTimeout(500);
    for (const field of ['summary', 'meta-title', 'meta-description']) assert.equal(await page.inputValue(`#field-${field}`), '', `the page leaves ${field} empty`);
    assert.equal(await page.locator('#suggest-button').count(), 0, 'there is no auto-fill button');
    await page.setInputFiles('#photo-input', path.join(site.folder, 'public', 'images', 'insights', `${older.slug}.webp`));
    await page.locator('#photo-preview img').waitFor();
    await page.fill('#field-title', TITLE);
    await shot(page, '3-new-article');
    await page.click('#editor-submit');
    await page.locator('#banner:not([hidden])').waitFor({ timeout: 30000 });
    assert.equal(await page.locator('.article-row').count(), stored.length + 1);
    step('published a new article with a photo');

    const view = await page.locator('.article-row', { hasText: TITLE }).locator('.view-link').getAttribute('href');
    assert.match(view, /^\/insights\/[a-z0-9-]+$/);
    await site.deploy();
    const reader = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    watch(reader);
    const heading = reader.locator('article h1');
    for (const prefix of ['', '/en']) {
      const answer = await reader.goto(`${site.url}${prefix}${view}`);
      assert.equal(answer.status(), 200);
      await heading.waitFor();
      assert.equal(await heading.textContent(), TITLE);
      assert.equal(await reader.locator('article h2', { hasText: '大标题' }).count(), 1);
      assert.equal(await reader.locator('article li').count(), 2);
    }
    await reader.goto(`${site.url}${view}`);
    assert.deepEqual(await reveal(reader), [], 'every related link appears when scrolled to');
    await reader.locator('article img').first().evaluate((image) => image.decode());
    await shot(reader, '4-new-article-page', { fullPage: true });
    const cards = reader.locator('a[href^="/insights/"] h3');
    await reader.goto(`${site.url}/insights`);
    await cards.first().waitFor();
    assert.equal(await cards.first().textContent(), TITLE);
    assert.equal(await cards.count(), stored.length + 1 + BUILT_IN_CARDS);
    assert.deepEqual(await reveal(reader), [], 'every card appears when scrolled to');
    await shot(reader, '5-article-list-page', { fullPage: true });
    await reader.goto(`${site.url}/`);
    await cards.first().waitFor({ state: 'attached' });
    assert.equal(await cards.first().textContent(), TITLE);
    assert.equal(await cards.count(), 6);
    step('the new article shows in both languages, first in the list and first on the home page');

    await page.locator('.article-row', { hasText: older.title }).locator('.edit-button').click();
    await page.waitForFunction(() => document.getElementById('field-content').value.length > 0);
    await page.fill('#field-title', `${older.title}${EDITED}`);
    await page.click('#editor-submit');
    await page.locator('#editor-dialog').waitFor({ state: 'hidden', timeout: 30000 });
    const after = storedRecords(site.folder).find((record) => record.slug === older.slug);
    for (const key of ['standfirst', 'faq', 'table', 'source', 'createdAt', 'published', 'body']) {
      assert.deepEqual(after[key], older[key], key);
    }
    await site.deploy();
    await reader.goto(`${site.url}/insights/${older.slug}`);
    await heading.waitFor();
    assert.ok((await heading.textContent()).includes(EDITED));
    assert.ok((await reader.locator('article').textContent()).includes(older.standfirst));
    step('editing an older article keeps its lead, text, date, questions, table and source note');

    await page.locator('.article-row', { hasText: TITLE }).locator('.delete-button').click();
    await page.click('#delete-confirm');
    await page.waitForFunction((count) => document.querySelectorAll('.article-row').length === count, stored.length);
    await site.deploy();
    for (const prefix of ['', '/en']) {
      assert.equal((await reader.goto(`${site.url}${prefix}${view}`)).status(), 404);
    }
    step('deleting removes it from the website');

    await page.click('#logout-button');
    await page.locator('#login-form').waitFor();
    assert.equal((await page.request.get(`${site.url}/api/admin/articles`)).status(), 401);
    step('signed out; the article list is closed again');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.reload();
    await page.locator('iframe[title="reCAPTCHA"]').waitFor({ timeout: 30000 });
    const tooWide = await page.evaluate(() => (document.documentElement.scrollWidth <= window.innerWidth ? [] : [...document.querySelectorAll('body *')]
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 0.5)
      .map((element) => `${element.tagName}#${element.id}.${element.className} ${Math.round(element.getBoundingClientRect().right)}`)));
    assert.deepEqual(tooWide, [], 'the sign-in page fits a phone screen');
    await shot(page, '6-phone-sign-in');
    assert.deepEqual(errors, []);
    step('fits a phone screen; no page or security-policy errors');
  } finally {
    await browser.close();
    await site.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
