// Planche TelComptage : Omar recompte le coffret DC, retrouve 8 et ne l'a pas encore gardé.
import { page } from '../base.mjs'
import { AUJOURDHUI, CATALOGUE, feuille, jour } from './Inventaire.mjs'

export default {
  url: '/stock/inventaire?comptage=6&ligne=56',
  qui: 'omar',
  maintenant: jour(28, '08:39'),
  reponse(p) {
    if (p === '/stock/produits/') return page(CATALOGUE)
    // Omar compte ; appliquer un écart n'est pas son droit.
    if (p === '/stock/aujourdhui/') return { ...AUJOURDHUI, droits: { ...AUJOURDHUI.droits, appliquer_un_ecart: false } }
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
