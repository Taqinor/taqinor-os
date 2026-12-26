// ASTK331 — Numéro promis à un chantier : « Charger pour … » est le seul bouton doré ; « Ce n'est pas le bon appareil » ouvert.
import Numero from './Numero.mjs'
import { jour } from '../base.mjs'

export default {
  ...Numero,
  url: '/stock/numero?n=HW6K-2611-0412',
  reponse(chemin, q) {
    const corps = Numero.reponse(chemin, q)
    if (chemin === '/stock/series/frise/') {
      const chantier = { id: 34, reference: 'CHT-202612-0007', nom: 'Villa Idrissi', ville: 'Temara', date_prevue: jour(29).slice(0, 10) }
      return { ...corps, appareil: { ...corps.appareil, etat: 'promis', lieu: { id: 1, nom: 'Dépôt principal' }, chantier, attendus: [] } }
    }
    return corps
  },
  async prep(pg) {
    await pg.getByRole('button', { name: "Ce n'est pas le bon appareil" }).click()
    await pg.mouse.move(0, 0)
  },
}
