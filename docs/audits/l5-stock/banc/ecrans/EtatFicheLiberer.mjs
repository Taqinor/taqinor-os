// ASTK331 — Fiche : la question posée avant de libérer un appareil promis.
import Fiche from './Fiche.mjs'

export default {
  ...Fiche,
  async prep(pg) {
    await pg.getByRole('button', { name: 'Libérer Villa Idrissi' }).click()
    await pg.getByRole('alertdialog').waitFor()
    await pg.mouse.move(0, 0)
  },
}
