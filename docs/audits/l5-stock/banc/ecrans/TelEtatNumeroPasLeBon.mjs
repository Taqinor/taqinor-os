// ASTK331 — Numéro au téléphone : « Ce n'est pas le bon appareil » ouvert.
import TelNumero from './TelNumero.mjs'

export default {
  ...TelNumero,
  async prep(pg) {
    await pg.getByRole('button', { name: "Ce n'est pas le bon appareil" }).click()
    await pg.getByRole('link', { name: "C'est un autre article" }).scrollIntoViewIfNeeded()
  },
}
