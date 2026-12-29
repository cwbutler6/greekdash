import { test, expect } from '@playwright/test'

test.describe('Smoke Tests', () => {
  test('homepage loads', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/GreekDash/)
  })

  test('login page loads', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel('Email')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  })

  test('public chapter page loads', async ({ page }) => {
    await page.goto('/alpha-beta-gamma')
    await expect(page.locator('h1')).toContainText('Alpha Beta Gamma')
  })
})