// ASTK333 — erreur, droit manquant, rien à charger, au-delà du disponible, sans réseau : le banc répond 200, chaque cas pose sa propre réponse.
import charger from '../ecrans/TelCharger.mjs'
import rendre from '../ecrans/TelRendre.mjs'
import bureau from '../ecrans/Mouvements.mjs'

const refus = async (pg, motif, status, corps) => {
  await pg.route(motif, (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corps) }))
}
const depassement = { code: 'depassement', detail: 'Retour supérieur au reste à rendre.', lignes: [{ produit_id: 0, message: 'Il ne restait que 4 à rendre.' }] }
const enErreur = (base, motif, status = 500) => ({
  ...base,
  planche: null,
  async prep(pg) {
    await refus(pg, motif, status, { detail: 'Erreur.' })
    await pg.reload()
    await pg.waitForTimeout(2500)
  },
})

export const chargerErreur = enErreur(charger, '**/stock/gestes/a-charger/**')
export const chargerDroit = enErreur(charger, '**/stock/gestes/a-charger/**', 403)
export const rendreErreur = enErreur(rendre, '**/stock/gestes/bilan/**')
export const bureauErreur = enErreur(bureau, '**/stock/gestes/a-charger/**')
export const chargerVide = {
  ...charger,
  planche: null,
  url: '/stock/charger',
}
export const rendreTrop = {
  ...rendre,
  planche: null,
  async prep(pg) {
    await rendre.prep(pg)
    await refus(pg, '**/stock/gestes/rendre/**', 409, depassement)
    await pg.getByRole('button', { name: /^Rendre \d/ }).click()
    await pg.waitForTimeout(800)
  },
}
export const chargerSansReseau = {
  ...charger,
  planche: null,
  async prep(pg) {
    await pg.route('**/stock/gestes/charger/**', (r) => r.abort('internetdisconnected'))
    await pg.context().setOffline(true)
    await pg.getByRole('button', { name: /^Charger \d/ }).click()
    await pg.waitForTimeout(800)
  },
}
