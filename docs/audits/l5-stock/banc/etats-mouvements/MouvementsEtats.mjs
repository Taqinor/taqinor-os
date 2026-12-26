// ASTK333 — le panneau « Charger » : au-delà du dépôt, et liste déjà chargée par un collègue.
import base from '../ecrans/Mouvements.mjs'

const liste = () => base.reponse('/stock/gestes/a-charger/', new URLSearchParams())

export const depot = {
  ...base,
  planche: null,
  async prep(pg) {
    await pg.getByLabel(/^Quantité de Panneau/).fill('120')
    await pg.mouse.click(5, 300)
  },
}
export const collegue = {
  ...base,
  planche: null,
  reponse(chemin, query) {
    if (chemin === '/stock/gestes/a-charger/') return { ...liste(), lignes: liste().lignes.map((l) => ({ ...l, quantite: 0 })) }
    return base.reponse(chemin, query)
  },
}
