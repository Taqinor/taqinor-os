// ASTK331 — Fiche : le mouvement inverse montré avant « Annuler ».
import Fiche from './Fiche.mjs'

export default {
  ...Fiche,
  async prep(pg) {
    await pg.getByRole('region', { name: 'Historique' }).getByRole('button', { name: 'Annuler' }).first().click()
    await pg.getByRole('alertdialog').waitFor()
    await pg.mouse.move(0, 0)
  },
}
