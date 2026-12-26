// ASTK331 — Produits, un lieu choisi et le premier comptage pas fini (mêmes données que la planche Produits).
import Produits from './Produits.mjs'

export default {
  ...Produits,
  reponse(chemin, query) {
    if (chemin === '/stock/aujourdhui/') {
      return { droits: { commander: true, demander_au_bureau: true }, a_charger: [], comptage_initial: { comptes: 12, total: 64, fini: false } }
    }
    return Produits.reponse(chemin, query)
  },
  async prep(pg) {
    await pg.getByRole('button', { name: /Tous les lieux/ }).click()
    await pg.getByText('Camionnette Hamza', { exact: true }).click()
    await pg.getByRole('columnheader', { name: 'Dans la camionnette Hamza' }).waitFor()
    await pg.mouse.move(0, 0)
  },
}
