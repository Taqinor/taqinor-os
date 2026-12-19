// Lot O1 — gestes qui ÉCRIVENT dans le calepinage, bureau 1440 x 900. À jouer EN DERNIER (après tous les scripts de lecture).
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// Écritures déclarées : « Enregistrer le calepinage » (route d'enregistrement de l'atelier, jamais /envoyer ni /accepter ni /signer).
// ACAL1927 (POST direct de documents invalides) : joué seulement si ECRITURE_API=1 ; les trois documents sont refusés (400),
// donc rien n'est écrit — la preuve est justement que l'empreinte du document ne bouge pas.
import { rejeu, dossier, BASE_API } from './_commun.mjs'
import { ouvrirCal, texteBrut, egaux } from './lotO1-aide.mjs'

const CIBLE_5_16 = dossier('CAL_CIBLE5_16', 2052) // ACAL1900
const HORS_RESEAU = dossier('CAL_HORS_RESEAU', 2041) // ACAL1909 et ACAL1927
const API = process.env.ECRITURE_API === '1'
const racine = (id) => `${BASE_API}/api/django/calepinage/calepinages/${id}/`

async function lireLayout(page, id) {
  const r = await page.request.get(`${racine(id)}layout/`).catch(() => null)
  if (!r || !r.ok()) return null
  return r.json().catch(() => null)
}

async function enregistrer(page, cliquer) {
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  if (!(await bouton.first().isVisible().catch(() => false))) return false
  await cliquer(bouton)
  await page.waitForTimeout(2500)
  return true
}

await rejeu('lotO1-ecritures-bureau', { taille: 'bureau' }, async ({ page, preuve, cliquer, ouvrir, brouillon }) => {
  // ACAL1900 — « Enregistrer » sans aucun geste ne change pas l'empreinte du document.
  await ouvrirCal(ouvrir, page, CIBLE_5_16, { etape: 'toit', mode: 'expert' })
  await preuve('ACAL1900', 'enregistrer sans aucun geste laisse l\'empreinte du document identique', async () => {
    const avant = await lireLayout(page, CIBLE_5_16)
    if (!avant || !avant.empreinte_document) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'GET layout/ sans empreinte_document (route ou droits)' }
    const clique = await enregistrer(page, cliquer)
    const apres = await lireLayout(page, CIBLE_5_16)
    const lu = `empreinte avant « ${avant.empreinte_document} » ; après ${clique ? 'enregistrement' : 'absence de bouton (rien à enregistrer)'} « ${apres && apres.empreinte_document} »`
    if (!apres) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'relecture après enregistrement impossible' }
    return egaux(avant.empreinte_document, apres.empreinte_document, lu)
  })

  // ACAL1909 — trois mois de facture enregistrés se relisent au rechargement ; un quatrième s'ajoute sans écraser.
  await ouvrirCal(ouvrir, page, HORS_RESEAU, { etape: 'toit', mode: 'expert' })
  await preuve('ACAL1909', 'trois mois enregistrés se relisent dans « Mes factures » au rechargement ; un quatrième donne quatre mois au serveur', async () => {
    brouillon('calepinage', HORS_RESEAU, 'factures janvier-février-mars (120/130/140 kWh) puis avril (150 kWh) saisies et enregistrées')
    if (!(await page.locator('[data-cons-mois-grille]').first().isVisible().catch(() => false))) {
      await page.locator('#rp9-cons-toggle').first().click().catch(() => {})
    }
    const grille = page.locator('[data-cons-mois-grille]').first()
    if (!(await grille.waitFor({ state: 'attached', timeout: 8_000 }).then(() => true).catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'grille « Mes factures » introuvable ([data-cons-mois-grille])' }
    }
    if (!(await grille.evaluate((d) => d.open).catch(() => false))) await grille.locator('summary').first().click().catch(() => {})
    const saisir = async (mois, valeur) => {
      const champ = grille.locator(`[data-cons-mois-ligne="${mois}"] [data-cons-mois-valeur]`).first()
      await champ.fill(String(valeur))
      await champ.blur().catch(() => {})
    }
    await saisir(1, 120); await saisir(2, 130); await saisir(3, 140)
    const ok1 = await enregistrer(page, cliquer)
    await ouvrirCal(ouvrir, page, HORS_RESEAU, { etape: 'toit', mode: 'expert' })
    const g2 = page.locator('[data-cons-mois-grille]').first()
    if (!(await g2.evaluate((d) => d.open).catch(() => false))) {
      await page.locator('#rp9-cons-toggle').first().click().catch(() => {})
      await g2.locator('summary').first().click().catch(() => {})
    }
    const relu = []
    for (const m of [1, 2, 3]) {
      relu.push(await g2.locator(`[data-cons-mois-ligne="${m}"] [data-cons-mois-valeur]`).first().inputValue().catch(() => null))
    }
    const rechargement = `après rechargement, janvier/février/mars = ${relu.map((v) => `« ${v} »`).join(', ')}`
    const champ4 = g2.locator('[data-cons-mois-ligne="4"] [data-cons-mois-valeur]').first()
    await champ4.fill('150')
    await champ4.blur().catch(() => {})
    const ok2 = await enregistrer(page, cliquer)
    const doc = await lireLayout(page, HORS_RESEAU)
    const mois = ((doc && doc.roof_layout && doc.roof_layout.consumption && doc.roof_layout.consumption.factures_mois) || []).map((f) => f.mois)
    const lu = `${rechargement} ; serveur : ${mois.length} mois (${mois.join(', ')})${ok1 && ok2 ? '' : ' ; bouton Enregistrer absent à un moment'}`
    if (!doc) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'GET layout/ impossible' }
    const trois = relu.every((v) => v !== null && v !== '')
    return { verdict: trois && mois.length === 4 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1927 — POST layout/ refuse mois 13, unité inconnue, valeur négative (400, champ nommé), rien d'écrit.
  await preuve('ACAL1927', 'POST layout/ : mois 13, unité inconnue, valeur négative -> 400 avec le champ nommé, document inchangé', async () => {
    if (!API) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'geste d\'écriture directe non joué : poser ECRITURE_API=1 (les trois documents doivent être refusés, rien n\'est écrit)' }
    const base = await lireLayout(page, HORS_RESEAU)
    if (!base || !base.empreinte_document || !base.roof_layout) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'GET layout/ sans roof_layout ni empreinte_document' }
    const cas = [
      ['mois', { mois: 13, valeur: 520, unite: 'kwh' }],
      ['unite', { mois: 5, valeur: 520, unite: 'inconnue' }],
      ['valeur', { mois: 5, valeur: -1, unite: 'kwh' }],
    ]
    const lus = []
    let tous = true
    for (const [champ, mauvais] of cas) {
      const r = await page.request.post(`${racine(HORS_RESEAU)}layout/`, {
        headers: { 'If-Match': `"${base.empreinte_document}"` },
        data: { roof_layout: { ...base.roof_layout, consumption: { ...(base.roof_layout.consumption || {}), factures_mois: [mauvais] } } },
      })
      const corps = await r.text().catch(() => '')
      const nomme = corps.includes(`consumption.factures_mois.0.${champ}`)
      lus.push(`${champ} : HTTP ${r.status()}, champ nommé ${nomme ? 'oui' : 'non'}`)
      if (r.status() !== 400 || !nomme) tous = false
    }
    const apres = await lireLayout(page, HORS_RESEAU)
    const inchange = !!apres && apres.empreinte_document === base.empreinte_document
    const lu = `${lus.join(' ; ')} ; empreinte ${inchange ? 'inchangée' : 'CHANGÉE'}`
    return { verdict: tous && inchange ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
