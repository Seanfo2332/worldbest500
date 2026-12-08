# worldbest500.com/admin — owner's guide

This website has its own admin. It shares nothing with any other website.

## How it works

1. Sign in at `worldbest500.com/admin`: login ID, password, the "I'm not a robot" box and a 6-digit code from an authenticator app.
2. Publishing saves the article (`content/insights/<web-address>.json`) and its two pictures
   (`public/images/insights/`) as one commit on GitHub `master` (Seanfo2332/worldbest500).
3. Vercel rebuilds (`npm run build`). The article appears on `/insights` in about 1 to 3 minutes.

Google Fonts sometimes sends links this version of Next.js cannot read, which fails a build.
`scripts/next-build.js` tries up to six times. If a saved article does not appear after a few minutes, open
Vercel → project `worldbest500` → Deployments and press Redeploy on the failed one. The permanent fix is to
keep the fonts inside the website instead of downloading them at each build.

The seven pieces written into the website (`src/data/insights.ts`, `src/data/cover-stories.ts`) are not managed in `/admin`. Articles are written in Chinese and shown on both the Chinese and `/en` pages. The search title and search description boxes are saved but the public pages do not use them, as before. This repository is public: the saved article files can be read on GitHub.

`npm run lint` reports `require()` style messages in `api/`, `scripts/` and `tests/`. Those files are plain CommonJS; the build is not affected.

## Before the first publish

1. Google reCAPTCHA: add `worldbest500.com` to the key's list of domains.
2. GitHub: make a fine-grained key for `Seanfo2332/worldbest500` only, with "Contents: Read and write".
3. Double-click `scripts/setup-login-security.cmd` and follow the four steps. The login ID is `worldbest500`.
4. Deploy.

## Settings (Vercel project `worldbest500`, Production)

`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY`,
`ADMIN_TOTP_SECRET`, `GITHUB_TOKEN`. Optional: `ANTHROPIC_API_KEY` for better automatic summaries.

## Everyday tasks

- **New phone, new password or new login:** run the setup again, then redeploy.
- **GitHub key expired** (publishing stops working): make a new one, run the setup again, then redeploy.
- **Locked out by the robot box:** delete both `RECAPTCHA_SITE_KEY` and `RECAPTCHA_SECRET_KEY`, then redeploy.
- **Editing on a computer:** `git pull` first, because the admin commits straight to `master`.
- **Undo a bad publish:** Vercel → project `worldbest500` → Deployments → the previous one → Promote.

## Checking it

```bash
node --test "tests/api/*.test.cjs"
node --test src/lib/*.test.mjs
python -m pytest tests/test_setup_login_security.py
npm run build
node tests/admin_harness.cjs 3200     # try /admin locally; needs RECAPTCHA_TEST_SITE_KEY / _SECRET_KEY
node tests/verify_admin.cjs           # the whole flow in a browser (needs Playwright)
```
