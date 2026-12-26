// ASTK331 — Produits vu par Omar (magasinier, sans le droit de commander) : « Demander au bureau » ouvert.
import Produits from './Produits.mjs'

export default {
  ...Produits,
  qui: 'omar',
  reponse(chemin, query) {
    if (chemin === '/stock/aujourdhui/') {
      return { droits: { commander: false, demander_au_bureau: true, gerer_le_magasin: true }, a_charger: [{ installation: { id: 41, nom: 'Villa Idrissi', date_pose: '2026-12-29' } }] }
    }
    return Produits.reponse(chemin, query)
  },
  async prep(pg) {
    await pg.getByRole('row', { name: /Onduleur réseau Huawei/ }).locator('.pr-col--stock').click()
    await pg.getByRole('button', { name: 'Demander au bureau' }).click()
    await pg.getByRole('form', { name: 'Demander au bureau' }).scrollIntoViewIfNeeded()
    await pg.mouse.move(0, 0)
  },
}
