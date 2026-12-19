// Lot A — champ au sol et devis : lectures sur un calepinage déjà chiffré, puis (si on le demande) génération du devis,
// bureau 1440 x 900. Compte attendu : compte de revue de la société du dossier ; le plan ne nomme pas de compte `rev_*`.
// Dossiers de la fabrique (`dossiers-fabriques.json`, clé -> { calepinage, lead }), chacun avec sa variable d'environnement :
//   champ_sol_devise         (CALEPINAGE_FERME_SOL)      champ au sol de 50 modules, devis DÉJÀ généré, une case cochée dans Documents ;
//   champ_sol_petit          (CALEPINAGE_SOL_PETIT)      champ au sol pour le contour (Terrain) et la génération du devis ; repli : champ_sol_devise ;
//   champ_sol_non_composable (CALEPINAGE_NON_COMPOSABLE) champ au sol dont le module dessiné diffère de celui que la composition chiffre (409 module_substitue) ;
//   conception_rapide        (CALEPINAGE_RAPIDE)         calepinage créé par « Devis automatique » puis « Concevoir en 3D », jamais enregistré à la main (etat_conception = rapide).
// Un dossier absent n'arrête jamais le script : la preuve s'écrit NON_PROUVE avec « dossier « clé » absent : lancer fabrique-dossiers.mjs ».
// Ordre : lectures seules d'abord (API GET, Documents, Terrain). Les deux gestes qui CRÉENT un brouillon de devis
// (ACAL1437, ACAL1440) ne partent que si AVEC_DEVIS=1 ; le devis généré est déclaré en brouillon, jamais supprimé ici.
// « Générer le devis » n'envoie rien au client. Tâches : ACAL1413 1414 1419 1425 1437 1440.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { toutesVraies } from './lotA-outils.mjs'

const SOL = dossierFabrique('champ_sol_devise', { variable: 'CALEPINAGE_FERME_SOL' })
const SOL_PETIT = dossierFabrique('champ_sol_petit', { variable: 'CALEPINAGE_SOL_PETIT' }) || SOL
const NON_COMPOSABLE = dossierFabrique('champ_sol_non_composable', { variable: 'CALEPINAGE_NON_COMPOSABLE' })
const RAPIDE = dossierFabrique('conception_rapide', { variable: 'CALEPINAGE_RAPIDE' })
const AVEC_DEVIS = process.env.AVEC_DEVIS === '1'
const API = (id) => `/api/django/calepinage/calepinages/${id}/`
const MOTIF_DEVIS = /generer-devis|devis\/generer/
const absent = (cle) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » absent : lancer fabrique-dossiers.mjs` })

/** Toutes les valeurs de la clé `cle` dans un JSON, où qu'elles soient. */
function trouver(noeud, cle, trouvees = []) {
  if (Array.isArray(noeud)) noeud.forEach((n) => trouver(n, cle, trouvees))
  else if (noeud && typeof noeud === 'object') {
    for (const [k, v] of Object.entries(noeud)) { if (k === cle) trouvees.push(v); trouver(v, cle, trouvees) }
  }
  return trouvees
}

await rejeu('lotA-devis-champ-sol-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, ouvrir, api, brouillon, ecriture, cliquerEtAttendre }) => {
  // ---------- lectures seules ----------
  if (SOL) await ouvrir(`/calepinage/${SOL}`)
  await preuve('ACAL1413', 'GET détail du calepinage après DEV-202611-0004 : `surfaces_chiffrables[].chiffree` relevé', async () => {
    if (!SOL) return absent('champ_sol_devise')
    const r = await api(API(SOL))
    if (r.statut !== 200 || !r.corps) return { verdict: 'NON_PROUVE', texte_lu: `statut ${r.statut}`, note: 'détail illisible' }
    const surfaces = trouver(r.corps, 'surfaces_chiffrables').flat()
    const chiffrees = surfaces.map((s) => `${s?.id ?? s?.nom ?? '?'}:${s?.chiffree}`)
    if (!surfaces.length) return { verdict: 'FAIL', texte_lu: `statut 200 mais aucune clé surfaces_chiffrables ; clés : ${Object.keys(r.corps).slice(0, 12).join(',')}` }
    return { ...toutesVraies([surfaces.every((s) => typeof s?.chiffree === 'boolean')], `${surfaces.length} surfaces : ${chiffrees.join(' ; ')}`), note: 'lequel doit valoir true/false : à confirmer par le relecteur avec le devis' }
  })

  if (SOL) await ouvrir(`/calepinage/${SOL}?onglet=documents`)
  await preuve('ACAL1414', 'Guidé, étape Documents rouverte après le devis du seul champ au sol : une case cochée, « = 50 modules »', async () => {
    if (!SOL) return absent('champ_sol_devise')
    await page.getByTestId('cal-onglet-panneau').or(page.getByTestId('cal-coque')).first().waitFor({ timeout: 10_000 }).catch(() => {})
    const panneau = (await lire(page.getByTestId('cal-onglet-panneau').or(page.getByTestId('cal-coque')))) || ''
    const cochees = await page.locator('input[type="checkbox"]:checked').count()
    const m = panneau.match(/=\s*\d+\s*modules?/)
    return toutesVraies([cochees === 1, /=\s*50\s*modules?/.test(panneau)], panneau ? `cases cochées : ${cochees} ; phrase lue : ${m ? m[0] : 'aucune'}` : null)
  })

  if (SOL_PETIT) await ouvrir(`/calepinage/${SOL_PETIT}?onglet=terrain`)
  await preuve('ACAL1425', 'contour enregistré en champ au sol : l\'onglet Terrain reconnaît la surface', async () => {
    if (!SOL_PETIT) return absent('champ_sol_petit')
    const t = await lire(page.getByTestId('cal-terrain'))
    const contour = await lire(page.getByTestId('cal-terrain-contour-trace'), { delai: 3_000 })
    return toutesVraies([/\d[\d\s.,]*\s*(m²|ha)/.test(`${t} ${contour}`)], t === null ? null : `contour : ${contour} ; terrain : ${t.slice(0, 260)}`)
  })

  if (RAPIDE) await ouvrir(`/calepinage/${RAPIDE}`)
  await preuve('ACAL1419', 'calepinage issu de « Devis automatique » puis « Concevoir en 3D » : `etat_conception` rapide et bandeau « Conception rapide — à vérifier sur place »', async () => {
    if (!RAPIDE) return absent('conception_rapide')
    const r = await api(API(RAPIDE))
    const etat = r.corps ? trouver(r.corps, 'etat_conception')[0] : null
    // Le bandeau (testid `cal-conception-rapide`) n'existe que si le détail sert `rapide` ; son texte peut finir par « (motif) ».
    await page.getByTestId('cal-conception-rapide').waitFor({ timeout: 8_000 }).catch(() => {})
    const bandeau = await lire(page.getByTestId('cal-conception-rapide'), { delai: 1_000 })
    return toutesVraies([etat === 'rapide', /Conception rapide\s*—\s*à vérifier sur place/.test(bandeau || '')], `etat_conception : ${etat} ; bandeau : ${bandeau}`)
  })

  // ---------- gestes qui créent un brouillon de devis (derniers, et sur demande) ----------
  const genererDepuisDocuments = async (id) => {
    await ouvrir(`/calepinage/${id}?mode=expert&onglet=documents`)
    let envoi = { parti: false, statut: null }
    await ecriture('génération du devis depuis la barre', async () => {
      envoi = await cliquerEtAttendre(page.getByTestId('cal-generer-devis-haut'), { motifUrl: MOTIF_DEVIS, methode: 'POST', delai: 20_000 })
    })
    const message = await lire(page.getByRole('alert').or(page.getByRole('status')).first(), { delai: 3_000 })
    return { ...envoi, message }
  }

  await preuve('ACAL1437', 'Expert, « Générer le devis » de la barre : la demande part ou un message dit pourquoi', async () => {
    if (!AVEC_DEVIS) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'AVEC_DEVIS=1 absent : la génération crée un brouillon de devis, non lancée' }
    if (!SOL_PETIT) return absent('champ_sol_petit')
    const r = await genererDepuisDocuments(SOL_PETIT)
    brouillon('devis', 'à relever sur l\'écran', `généré depuis le calepinage ${SOL_PETIT} par lotA-devis-champ-sol-bureau`)
    return toutesVraies([r.parti || !!r.message], `demande partie : ${r.parti ? `oui (statut ${r.statut})` : 'non'} ; message : ${r.message}`)
  })

  await preuve('ACAL1440', 'devis d\'un champ au sol non composable : le serveur répond 409 et l\'écran le dit en français', async () => {
    if (!AVEC_DEVIS) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'AVEC_DEVIS=1 absent : la génération crée un brouillon de devis, non lancée' }
    if (!NON_COMPOSABLE) return absent('champ_sol_non_composable')
    const r = await genererDepuisDocuments(NON_COMPOSABLE)
    return { ...juger(`${r.statut ?? 'aucune réponse'} ${r.message || ''}`, /409/), note: `message lu : ${r.message}` }
  })
})
