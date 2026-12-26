// Planche TelComptage : Omar recompte le coffret DC, retrouve 8 et ne l'a pas encore gardé.
import { page } from '../base.mjs'
import { CATALOGUE, feuille, jour } from './Inventaire.mjs'

export default {
  url: '/stock/inventaire?comptage=6&ligne=56',
  qui: 'omar',
  maintenant: jour(28, '08:39'),
  reponse(p) {
    if (p === '/stock/produits/') return page(CATALOGUE)
    if (p === '/installations/sessions-comptage/6/') return feuille({}, { 56: '08:22' })
    return undefined
  },
  async prep(page) {
    await page.getByRole('button', { name: 'Recompter' }).click()
    await page.getByRole('textbox', { name: 'Quantité comptée' }).fill('8')
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(300)
  },
}
