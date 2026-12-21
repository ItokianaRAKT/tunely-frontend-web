import { clerk } from '@clerk/testing/playwright'
import { expect, test } from '@playwright/test'
import { mockRoomBackend } from './support/mock-room.js'

test.skip(!process.env.E2E_USER_EMAIL, 'Set E2E_USER_EMAIL in .env.e2e.local')

test('creates a room and shows the live queue', async ({ page }) => {
  await mockRoomBackend(page)
  await page.goto('/')
  await clerk.signIn({ page, emailAddress: process.env.E2E_USER_EMAIL! })

  await expect(page.getByRole('heading', { name: 'Créer une Room' })).toBeVisible()

  await page.getByRole('radio', { name: /Remote/ }).check()
  await page.getByRole('button', { name: /Créer une Room/ }).click()

  await expect(page.getByRole('heading', { name: '505' })).toBeVisible()
  await expect(page.getByText('Midnight City')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Copier le code de la Room' }),
  ).toHaveText('ABC123')
})
