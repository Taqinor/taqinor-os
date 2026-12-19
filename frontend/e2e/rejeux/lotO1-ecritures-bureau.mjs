// Lot O1 — gestes qui ÉCRIVENT dans le calepinage, bureau 1440 x 900. À jouer EN DERNIER (après tous les scripts de lecture).
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// Écritures déclarées : « Enregistrer le calepinage » (route d'enregistrement de l'atelier, jamais /envoyer ni /accepter ni /signer).
// Toute écriture passe par `ecriture(...)` : SANS_ECRITURE=1 l'emporte (rien n'est joué, NON_PROUVE).
// ACAL1927 (POST direct de documents invalides) : joué seulement si ECRITURE_API=1 ; les trois documents sont refusés (400),
// donc rien n'est écrit — la preuve est justement que l'empreinte du document ne bouge pas. Le POST part par `ecrireApi`.
// Le bouton « Enregistrer le calepinage » n'EXISTE que lorsque la scène est modifiée (BarreEnregistrement.jsx) :
// on l'attend après le geste, on clique avec attente de la réponse POST layout/, puis on attend « Enregistré ».
import { rejeu, dossierFabrique, BASE_API } from './_commun.mjs'
import { ouvrirCal, egaux } from './lotO1-aide.mjs'

const CIBLE_5_16 = dossierFabrique('toit_plein_20', { variable: 'CAL_CIBLE5_16', defaut: 2052 }) // ACAL1900 : un dossier ouvert suffit
const HORS_RESEAU = dossierFabrique('hors_reseau_sans_facture', { variable: 'CAL_HORS_RESEAU', defaut: 2041 }) // ACAL1909 et ACAL1927
const API = process.env.ECRITURE_API === '1'
const racine = (id) => `${BASE_API}/api/django/calepinage/calepinages/${id}/`
const cheminApi = (id) => `/api/django/calepinage/calepinages/${id}/layout/`
const ROUTE_LAYOUT = /\/calepinages\/\d+\/layout\/?(\?.*)?$/

async function lireLayout(page, id) {
  const r = await page.request.get(`${racine(id)}layout/`).catch(() => null)
  if (!r || !r.ok()) return null
  return r.json().catch(() => null)
}

/**
 * Enregistre si — et seulement si — la barre propose le bouton. Le bouton n'est rendu qu'après un
 * changement réel : on l'attend `delai` ms (jamais un délai aveugle), on clique en attendant la
 * réponse POST layout/, puis on attend l'état « Enregistré ». Rend `{ clique, statut, enregistre }`.
 */
async function enregistrer(page, cliquerEtAttendre, delai = 8_000) {
  const barre = page.getByTestId('cal-enregistrer-calepinage')
  const bouton = barre.getByRole('button', { name: /Enregistrer le calepinage/ }).first()
  const vu = await bouton.waitFor({ state: 'visible', timeout: delai }).then(() => true).catch(() => false)
  if (!vu) return { clique: false, statut: null, enregistre: false }
  const { parti, statut } = await cliquerEtAttendre(bouton, { motifUrl: ROUTE_LAYOUT, methode: 'POST' })
  const enregistre = await page.getByTestId('cal-etat-enregistrement').filter({ hasText: /Enregistré/ }).first()
    .waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false)
  return { clique: parti, statut, enregistre }
}

/** Ouvre le panneau de consommation et la grille « Mes factures » ; rend la grille ou `null`. */
async function ouvrirGrille(page) {
  const grille = page.locator('[data-cons-mois-grille]').first()
  if (!(await grille.isVisible().catch(() => false))) {
    await page.locator('#rp9-cons-toggle').first().click().catch(() => {})
  }
  if (!(await grille.waitFor({ state: 'attached', timeout: 8_000 }).then(() => true).catch(() => false))) return null
  if (!(await grille.evaluate((d) => d.open).catch(() => false))) await grille.locator('summary').first().click().catch(() => {})
  await grille.locator('[data-cons-mois-ligne="1"] [data-cons-mois-valeur]').first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
  return grille
}

async function saisir(grille, mois, valeur) {
  const champ = grille.locator(`[data-cons-mois-ligne="${mois}"] [data-cons-mois-valeur]`).first()
  await champ.fill(String(valeur))
  await champ.blur().catch(() => {})
}

const moisDuServeur = (doc) => ((doc && doc.roof_layout && doc.roof_layout.consumption && doc.roof_layout.consumption.factures_mois) || []).map((f) => f.mois)

await rejeu('lotO1-ecritures-bureau', { taille: 'bureau' }, async ({ page, preuve, ouvrir, brouillon, ecriture, ecrireApi, cliquerEtAttendre }) => {
  // ACAL1900 — « Enregistrer » sans aucun geste ne change pas l'empreinte du document.
  if (!CIBLE_5_16) { await preuve('ACAL1900', 'enregistrer sans aucun geste laisse l\'empreinte du document identique', async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun dossier (clé toit_plein_20 de la fabrique ou CAL_CIBLE5_16)' })) } else {
  await ouvrirCal(ouvrir, page, CIBLE_5_16, { etape: 'toit', mode: 'expert' })
  await preuve('ACAL1900', 'enregistrer sans aucun geste laisse l\'empreinte du document identique', async () => ecriture('enregistrer sans geste', async () => {
    const avant = await lireLayout(page, CIBLE_5_16)
    if (!avant || !avant.empreinte_document) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'GET layout/ sans empreinte_document (route ou droits)' }
    // Atelier hydraté = barre d'état présente (« Enregistré à … ») ; la scène étant propre, le bouton n'existe pas.
    await page.getByTestId('cal-etat-enregistrement').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
    const { clique, statut } = await enregistrer(page, cliquerEtAttendre, 2_000)
    const apres = await lireLayout(page, CIBLE_5_16)
    const lu = `empreinte avant « ${avant.empreinte_document} » ; après ${clique ? `enregistrement (HTTP ${statut})` : 'absence de bouton (rien à enregistrer)'} « ${apres && apres.empreinte_document} »`
    if (!apres) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'relecture après enregistrement impossible' }
    return egaux(avant.empreinte_document, apres.empreinte_document, lu)
  }))
  }

  // ACAL1909 — trois mois de facture enregistrés se relisent au rechargement ; un quatrième s'ajoute sans écraser.
  if (!HORS_RESEAU) { await preuve('ACAL1909', 'trois mois enregistrés se relisent dans « Mes factures » au rechargement ; un quatrième donne quatre mois au serveur', async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun dossier (clé hors_reseau_sans_facture de la fabrique ou CAL_HORS_RESEAU)' })) } else {
  await ouvrirCal(ouvrir, page, HORS_RESEAU, { etape: 'toit', mode: 'expert' })
  await preuve('ACAL1909', 'trois mois enregistrés se relisent dans « Mes factures » au rechargement ; un quatrième donne quatre mois au serveur', async () => ecriture('enregistrer trois puis quatre mois de facture', async () => {
    brouillon('calepinage', HORS_RESEAU, 'factures janvier-février-mars (120/130/140 kWh) puis avril (150 kWh) saisies et enregistrées')
    const initial = await lireLayout(page, HORS_RESEAU)
    if (moisDuServeur(initial).includes(4)) {
      return { verdict: 'NON_PROUVE', texte_lu: `le dossier porte déjà ${moisDuServeur(initial).length} mois (${moisDuServeur(initial).join(', ')})`, note: 'dossier déjà écrit : refabriquer la clé hors_reseau_sans_facture (aucune facture)' }
    }
    const grille = await ouvrirGrille(page)
    if (!grille) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'grille « Mes factures » introuvable ([data-cons-mois-grille])' }
    await saisir(grille, 1, 120); await saisir(grille, 2, 130); await saisir(grille, 3, 140)
    const e1 = await enregistrer(page, cliquerEtAttendre)
    await ouvrirCal(ouvrir, page, HORS_RESEAU, { etape: 'toit', mode: 'expert' })
    const g2 = await ouvrirGrille(page)
    if (!g2) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'grille « Mes factures » introuvable après rechargement' }
    const relu = []
    for (const m of [1, 2, 3]) {
      relu.push(await g2.locator(`[data-cons-mois-ligne="${m}"] [data-cons-mois-valeur]`).first().inputValue().catch(() => null))
    }
    const rechargement = `après rechargement, janvier/février/mars = ${relu.map((v) => `« ${v} »`).join(', ')}`
    await saisir(g2, 4, 150)
    const e2 = await enregistrer(page, cliquerEtAttendre)
    const doc = await lireLayout(page, HORS_RESEAU)
    const mois = moisDuServeur(doc)
    const etat = (e) => (e.clique ? `POST HTTP ${e.statut}${e.enregistre ? ', « Enregistré » lu' : ', « Enregistré » non lu'}` : 'bouton Enregistrer jamais apparu')
    const lu = `${rechargement} ; serveur : ${mois.length} mois (${mois.join(', ')}) ; enregistrement des trois mois : ${etat(e1)} ; du quatrième : ${etat(e2)}`
    if (!doc) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'GET layout/ impossible' }
    if (!e1.clique || !e2.clique) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'un enregistrement n\'est pas parti : le quatrième mois ne peut pas être dit prouvé' }
    const trois = relu.every((v) => v !== null && v !== '')
    return { verdict: trois && mois.length === 4 ? 'PASS' : 'FAIL', texte_lu: lu }
  }))
  }

  // ACAL1927 — POST layout/ refuse mois 13, unité inconnue, valeur négative (400, champ nommé), rien d'écrit.
  // La route exige l'en-tête If-Match (428 sans lui) : `ecrireApi` n'a pas de paramètre d'en-têtes, on le pose
  // sur le contexte le temps des trois POST (page immobile), puis on le retire.
  await preuve('ACAL1927', 'POST layout/ : mois 13, unité inconnue, valeur négative -> 400 avec le champ nommé, document inchangé', async () => ecriture('POST direct de documents invalides', async () => {
    if (!API) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'geste d\'écriture directe non joué : poser ECRITURE_API=1 (les trois documents doivent être refusés, rien n\'est écrit)' }
    if (!HORS_RESEAU) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun dossier (clé hors_reseau_sans_facture ou CAL_HORS_RESEAU)' }
    const base = await lireLayout(page, HORS_RESEAU)
    if (!base || !base.empreinte_document || !base.roof_layout) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'GET layout/ sans roof_layout ni empreinte_document' }
    const cas = [
      ['mois', { mois: 13, valeur: 520, unite: 'kwh' }],
      ['unite', { mois: 5, valeur: 520, unite: 'inconnue' }],
      ['valeur', { mois: 5, valeur: -1, unite: 'kwh' }],
    ]
    const lus = []
    let tous = true
    await page.context().setExtraHTTPHeaders({ 'If-Match': `"${base.empreinte_document}"` })
    try {
      for (const [champ, mauvais] of cas) {
        const r = await ecrireApi('post', cheminApi(HORS_RESEAU), {
          roof_layout: { ...base.roof_layout, consumption: { ...(base.roof_layout.consumption || {}), factures_mois: [mauvais] } },
        })
        const nomme = JSON.stringify(r.corps || {}).includes(`consumption.factures_mois.0.${champ}`)
        lus.push(`${champ} : HTTP ${r.statut}, champ nommé ${nomme ? 'oui' : 'non'}`)
        if (r.statut !== 400 || !nomme) tous = false
      }
    } finally {
      await page.context().setExtraHTTPHeaders({})
    }
    const apres = await lireLayout(page, HORS_RESEAU)
    const inchange = !!apres && apres.empreinte_document === base.empreinte_document
    const lu = `${lus.join(' ; ')} ; empreinte ${inchange ? 'inchangée' : 'CHANGÉE'}`
    return { verdict: tous && inchange ? 'PASS' : 'FAIL', texte_lu: lu }
  }))
})
