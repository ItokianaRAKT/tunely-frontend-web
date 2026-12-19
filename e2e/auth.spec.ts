import { setupClerkTestingToken } from '@clerk/testing/playwright'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await setupClerkTestingToken({ page })
})

test('shows the sign-in screen to a logged-out visitor', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveTitle(/Tunely/)
  await expect(page.locator('.auth-shell')).toBeVisible()
})
