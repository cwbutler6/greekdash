import { test, expect } from '@playwright/test'

test('members see an offline screen, and nothing is saved on the phone', async ({ page, context }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('member@test.com')
  await page.getByLabel('Password').fill('testpassword123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/alpha-beta-gamma/portal')

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.goto('/alpha-beta-gamma/portal/members')
  expect(await page.evaluate(() => caches.keys())).toEqual([])

  // Playwright's offline switch doesn't reach the background file, so cut its connection there
  const [worker] = context.serviceWorkers()
  await worker.evaluate(() => {
    const scope = globalThis as typeof globalThis & { realFetch: typeof fetch }
    scope.realFetch = scope.fetch
    scope.fetch = () => Promise.reject(new TypeError('No connection'))
  })
  await page.goto('/alpha-beta-gamma/portal/events')
  await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()

  await worker.evaluate(() => {
    const scope = globalThis as typeof globalThis & { realFetch: typeof fetch }
    scope.fetch = scope.realFetch
  })
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Chapter Events' })).toBeVisible()
})
