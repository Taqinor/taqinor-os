// ASTK330 : les autres points, après « Voir les N autres ».
import Base from './MainAVerifier.mjs'

export default {
  ...Base,
  prep: async (page) => { await page.getByRole('button', { name: 'Voir les 2 autres' }).click(); await page.getByText('Câble reçu sans bon.').scrollIntoViewIfNeeded(); await page.waitForTimeout(400) },
}
