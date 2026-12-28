import { test, expect } from '@playwright/test';

// The browser suite drives the page a visitor gets: the planner, the plan it builds, the exercise
// sheet and the waitlist. Every assertion is about something the page shows after a real request to
// the real API, so a broken endpoint fails here as a missing element rather than a silent 500.

test('the page opens with the real catalogue numbers and the planner', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /خطة تمرين أسبوعية/ })).toBeVisible();
  const stats = page.locator('.hero .stats b');
  await expect(stats.first()).not.toHaveText('—');
  await expect(page.locator('#planner')).toBeVisible();
  const goals = page.locator('[data-goal]');
  expect(await goals.count()).toBeGreaterThanOrEqual(4);
});

test('a goal and a day count can be chosen', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-goal="fatloss"]').click();
  await expect(page.locator('[data-goal="fatloss"]')).toHaveClass(/active/);
  await page.selectOption('#days', '4');
  await expect(page.locator('#days')).toHaveValue('4');
});

test('building a plan returns sessions with exercises and the computed totals', async ({ page }) => {
  await page.goto('/');
  await page.selectOption('#days', '3');
  await page.locator('#build').click();
  await expect(page.getByRole('heading', { name: /^خطتك/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sess')).toHaveCount(3);
  await expect(page.locator('.sess').first().locator('.ex').first()).toBeVisible();
  const kpis = page.locator('.kpi b');
  await expect(kpis.first()).toContainText('د');
  expect(await page.locator('.kpi').count()).toBe(4);
});

test('a body weight outside the allowed range is refused with a message', async ({ page }) => {
  await page.goto('/');
  await page.fill('#kg', '10');
  await page.locator('#build').click();
  await expect(page.locator('.err')).toContainText('35');
  await expect(page.locator('.sess')).toHaveCount(0);
});

test('saving a plan returns a code that reopens the same plan', async ({ page }) => {
  await page.goto('/');
  await page.selectOption('#days', '2');
  await page.locator('#build').click();
  await expect(page.getByRole('heading', { name: /^خطتك/ })).toBeVisible({ timeout: 20_000 });
  await page.locator('#save').click();
  const box = page.locator('.codebox b');
  await expect(box).toBeVisible();
  const code = (await box.innerText()).trim();
  expect(code).toMatch(/^[0-9A-F]{6}$/);

  await page.goto('/?code=' + code);
  await expect(page.getByRole('heading', { name: /^خطتك/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sess')).toHaveCount(2);
});

test('an exercise opens in a sheet with its instructions', async ({ page }) => {
  await page.goto('/');
  await page.selectOption('#days', '2');
  await page.locator('#build').click();
  await expect(page.locator('.ex').first()).toBeVisible({ timeout: 20_000 });
  await page.locator('.ex').first().click();
  const sheet = page.locator('.sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('h3')).not.toBeEmpty();
  await expect(sheet.locator('.steps li').first()).toBeVisible();
  await sheet.locator('#close').click();
  await expect(sheet).toHaveCount(0);
});

test('the waitlist saves an email and says whether it is new', async ({ page }) => {
  await page.goto('/');
  const email = 'visitor-' + Date.now() + '@example.com';
  await page.fill('#email', email);
  await page.locator('#join').click();
  await expect(page.locator('.ok')).toContainText(/تم التسجيل|بالفعل/);
});

test('the status page carries the nine rows and the demo page answers with the live API', async ({ page }) => {
  await page.goto('/status');
  await expect(page.getByRole('heading', { name: /Status - / })).toBeVisible();
  await expect(page.locator('tr')).toHaveCount(9);

  await page.goto('/demo');
  await expect(page.getByRole('heading', { name: /Guided demo/ })).toBeVisible();
  const probe = page.locator('button[data-probe]').first();
  await probe.click();
  await expect(page.locator('pre').first()).not.toHaveText('not run yet');
});

test('the what-changed chip reads its count from the app status file', async ({ page }) => {
  // The chip used to carry a number typed into the page, and it drifted from the real count. It now
  // reads status.json, so this asserts the two agree rather than that a particular number appears.
  const record = await (await page.request.get('/status.json')).json();
  const tests = record.tests ?? record.ci?.tests;
  expect(tests?.total).toBeGreaterThan(0);

  await page.goto('/');
  // the badge's shadow root also holds the panel's close button, so name the pill itself
  const chip = page.locator('[data-upgrade-badge] button.pill');
  await expect(chip).toContainText(`${tests.total} tests`);
});

test('the favicon the browser asks for is a real file', async ({ page }) => {
  const response = await page.request.get('/favicon.ico');
  expect(response.status()).toBe(200);
  // the bytes are what prove it is an icon; the header alone differs by host and proves nothing
  const body = await response.body();
  expect(body.length).toBeGreaterThan(200);
  expect(body.subarray(0, 4).toString('hex')).toBe('00000100');
});
