import { test, expect, type Page } from '@playwright/test'

/** Uses the made-up chapter from prisma/seed.ts */
const chapter = '/alpha-beta-gamma'

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('admin@test.com')
  await page.getByLabel('Password').fill('testpassword123')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/admin/)
}

test('an officer sells a ticket, a guest gets it without an account, and the door checks it in', async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000)
  await signIn(page)

  const start = new Date(Date.now() + 48 * 60 * 60 * 1000)
  const response = await page.request.post(`/api/chapters/alpha-beta-gamma/events`, {
    data: {
      title: 'Ticket Test Gala',
      location: 'Main Hall',
      startDate: start,
      endDate: new Date(start.getTime() + 3 * 60 * 60 * 1000),
      capacity: 3,
      isPublic: true,
    },
  })
  const { event } = await response.json()

  await page.goto(`${chapter}/admin/events/${event.id}`)
  await page.getByRole('tab', { name: 'Tickets' }).click()
  await page.getByRole('button', { name: 'Add ticket' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Guest')
  await page.getByLabel('Price in dollars').fill('25')
  await page.getByRole('dialog').getByRole('button', { name: 'Add ticket' }).click()
  await expect(page.getByText('$25.00, 0 taken')).toBeVisible()

  // Somebody with no account
  const guest = await (await browser.newContext({ baseURL })).newPage()
  await guest.goto(`${chapter}/events/${event.id}`)
  await guest.getByRole('button', { name: 'One more Guest' }).click()
  await guest.getByRole('button', { name: 'One more Guest' }).click()
  await guest.getByLabel('Your name').fill('Jordan Lee')
  await guest.getByLabel('Your email').fill('jordan@example.com')
  await guest.getByLabel('Name for ticket 2, Guest').fill('Sam Rivera')
  await guest.getByRole('button', { name: 'Reserve 2 tickets' }).click()
  await guest.waitForURL(/\/tickets\//)
  await expect(guest.getByText('You owe $50.00')).toBeVisible()
  await expect(guest.getByText('Sam Rivera')).toBeVisible()
  const code = (await guest.getByRole('img', { name: /QR code/ }).first().getAttribute('aria-label'))!.split(' ').pop()!

  // Three seats in all, two taken
  await guest.goto(`${chapter}/events/${event.id}`)
  await expect(guest.getByText('1 left')).toBeVisible()

  // What a phone camera opens
  await page.goto(`${chapter}/admin/events/${event.id}/check-in?code=${code}`)
  await page.getByRole('button', { name: 'Take $50.00' }).click()
  await page.getByRole('button', { name: 'Mark as paid' }).click()
  await expect(page.getByText('Paid $50.00, Cash')).toBeVisible()
  await page.getByRole('button', { name: /^Check in / }).click()
  await expect(page.getByText('1 of 2 in')).toBeVisible()

  await page.goto(`${chapter}/admin/finance/transactions`)
  await expect(page.getByText('Tickets for Ticket Test Gala from Jordan Lee')).toBeVisible()
})
