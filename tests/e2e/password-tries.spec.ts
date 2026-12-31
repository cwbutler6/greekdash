import { test, expect } from '@playwright/test'

test('wrong passwords stop at 10, counted together on the site and in the app, even all at once', async ({ page }) => {
  // Nobody's account, and a new one each run, so that nothing else is locked out
  const email = `nobody-${Date.now()}@example.com`
  const appTry = () => page.request.post('/api/mobile/sign-in', { data: { email, password: 'wrong-password' } })

  const answers = await Promise.all(Array.from({ length: 9 }, appTry))
  expect(answers.map((answer) => answer.status())).toEqual(Array(9).fill(401))

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('wrong-password')
  const signIn = page.getByRole('button', { name: 'Sign in', exact: true })
  await signIn.click()
  await expect(page.getByText('Invalid email or password')).toBeVisible()
  await signIn.click()
  await expect(page.getByText('Too many tries. Wait 15 minutes and try again.')).toBeVisible()
  expect((await appTry()).status()).toBe(429)
})
