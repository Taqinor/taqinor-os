// Lot A — champ au sol et devis : lectures sur un calepinage déjà chiffré, puis (si on le demande) génération du devis,
// bureau 1440 x 900. Compte attendu : compte de revue de la société du dossier ; le plan ne nomme pas de compte `rev_*`.
// Dossiers sans numéro dans le plan, donc sans défaut ni invention :
//   CALEPINAGE_FERME_SOL = le calepinage de la « Ferme Taroudant » (champ au sol) APRÈS la génération du devis DEV-202611-0004 ;
//   CALEPINAGE_NON_COMPOSABLE (facultatif) = un calepinage de champ au sol dont le devis n'est pas composable (ACAL1440) ;
//   CALEPINAGE_RAPIDE (facultatif) = le calepinage créé par « Devis automatique » puis « Concevoir en 3D » (ACAL1419).
// Ordre : lectures seules d'abord (API GET, Documents, Terrain). Les deux gestes qui CRÉENT un brouillon de devis
// (ACAL1437, ACAL1440) ne partent que si AVEC_DEVIS=1 ; le devis généré est déclaré en brouillon, jamais supprimé ici.
// « Générer le devis » n'envoie rien au client. Tâches : ACAL1413 1414 1419 1425 1437 1440.
import { rejeu, dossier } from './_commun.mjs'
import { dossierFacultatif, ecouterRequetes, toutesVraies } from './lotA-outils.mjs'

const SOL = dossier('CALEPINAGE_FERME_SOL')
const NON_COMPOSABLE = dossierFacultatif('CALEPINAGE_NON_COMPOSABLE')
const RAPIDE = dossierFacultatif('CALEPINAGE_RAPIDE')
const AVEC_DEVIS = process.env.AVEC_DEVIS === '1'
const API = (id) => `/api/django/calepinage/calepinages/${id}/`

/** Toutes les valeurs de la clé `cle` dans un JSON, où qu'elles soient. */
function trouver(noeud, cle, trouvees = []) {
  if (Array.isArray(noeud)) noeud.forEach((n) => trouver(n, cle, trouvees))
  else if (noeud && typeof noeud === 'object') {
    for (const [k, v] of Object.entries(noeud)) { if (k === cle) trouvees.push(v); trouver(v, cle, trouvees) }
  }
  return trouvees
}

await rejeu('lotA-devis-champ-sol-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, api, brouillon }) => {
  // ---------- lectures seules ----------
  await ouvrir(`/calepinage/${SOL}`)
  await preuve('ACAL1413', 'GET détail du calepinage après DEV-202611-0004 : `surfaces_chiffrables[].chiffree` relevé', async () => {
    const r = await api(API(SOL))
    if (r.statut !== 200 || !r.corps) return { verdict: 'NON_PROUVE', texte_lu: `statut ${r.statut}`, note: 'détail illisible' }
    const surfaces = trouver(r.corps, 'surfaces_chiffrables').flat()
    const chiffrees = surfaces.map((s) => `${s?.id ?? s?.nom ?? '?'}:${s?.chiffree}`)
    if (!surfaces.length) return { verdict: 'FAIL', texte_lu: `statut 200 mais aucune clé surfaces_chiffrables ; clés : ${Object.keys(r.corps).slice(0, 12).join(',')}` }
    return { ...toutesVraies([surfaces.every((s) => typeof s?.chiffree === 'boolean')], `${surfaces.length} surfaces : ${chiffrees.join(' ; ')}`), note: 'lequel doit valoir true/false : à confirmer par le relecteur avec le devis' }
  })

  await ouvrir(`/calepinage/${SOL}?onglet=documents`)
  await preuve('ACAL1414', 'Guidé, étape Documents rouverte après le devis du seul champ au sol : une case cochée, « = 50 modules »', async () => {
    const panneau = (await lire(page.getByTestId('cal-onglet-panneau').or(page.getByTestId('cal-coque')))) || ''
    const cochees = await page.locator('input[type="checkbox"]:checked').count()
    const m = panneau.match(/=\s*\d+\s*modules?/)
    return toutesVraies([cochees === 1, /=\s*50\s*modules?/.test(panneau)], panneau ? `cases cochées : ${cochees} ; phrase lue : ${m ? m[0] : 'aucune'}` : null)
  })

  await ouvrir(`/calepinage/${SOL}?onglet=terrain`)
  await preuve('ACAL1425', 'contour enregistré en champ au sol : l\'onglet Terrain reconnaît la surface', async () => {
    const t = await lire(page.getByTestId('cal-terrain'))
    const contour = await lire(page.getByTestId('cal-terrain-contour-trace'), { delai: 3_000 })
    return toutesVraies([/\d[\d\s.,]*\s*(m²|ha)/.test(`${t} ${contour}`)], t === null ? null : `contour : ${contour} ; terrain : ${t.slice(0, 260)}`)
  })

  if (RAPIDE) {
    await ouvrir(`/calepinage/${RAPIDE}`)
    await preuve('ACAL1419', 'calepinage issu de « Devis automatique » puis « Concevoir en 3D » : `etat_conception` rapide et bandeau « Conception rapide — à vérifier sur place »', async () => {
      const r = await api(API(RAPIDE))
      const etat = r.corps ? trouver(r.corps, 'etat_conception')[0] : null
      const bandeau = await lire(page.getByText(/Conception rapide/).first(), { delai: 4_000 })
      return toutesVraies([etat === 'rapide', /Conception rapide\s*—\s*à vérifier sur place/.test(bandeau || '')], `etat_conception : ${etat} ; bandeau : ${bandeau}`)
    })
  } else {
    await preuve('ACAL1419', 'état et bandeau de la conception rapide', async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'CALEPINAGE_RAPIDE non fourni : la création (Devis automatique puis Concevoir en 3D sur un lead sans calepinage) est un geste du relecteur' }))
  }

  // ---------- gestes qui créent un brouillon de devis (derniers, et sur demande) ----------
  const genererDepuisDocuments = async (id) => {
    const vues = ecouterRequetes(page, /generer-devis|devis\/generer/)
    const reponses = []
    page.on('response', (rep) => { if (/generer-devis|devis\/generer/.test(rep.url())) reponses.push(rep.status()) })
    await ouvrir(`/calepinage/${id}?mode=expert&onglet=documents`)
    await cliquer(page.getByTestId('cal-generer-devis-haut'))
    await page.waitForTimeout(4_000)
    const message = await lire(page.getByRole('alert').or(page.getByRole('status')).first(), { delai: 3_000 })
    return { requetes: vues(), statuts: reponses, message }
  }

  await preuve('ACAL1437', 'Expert, « Générer le devis » de la barre : la demande part ou un message dit pourquoi', async () => {
    if (!AVEC_DEVIS) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'AVEC_DEVIS=1 absent : la génération crée un brouillon de devis, non lancée' }
    const r = await genererDepuisDocuments(SOL)
    brouillon('devis', 'à relever sur l\'écran', `généré depuis le calepinage ${SOL} par lotA-devis-champ-sol-bureau`)
    return toutesVraies([r.requetes.length > 0 || !!r.message], `requêtes : ${r.requetes.join(' ; ') || 'aucune'} ; statuts : ${r.statuts.join(',') || '-'} ; message : ${r.message}`)
  })

  await preuve('ACAL1440', 'devis d\'un champ au sol non composable : le serveur répond 409 et l\'écran le dit en français', async () => {
    if (!AVEC_DEVIS || !NON_COMPOSABLE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'AVEC_DEVIS=1 et CALEPINAGE_NON_COMPOSABLE requis (dossier de champ au sol non composable, sans numéro dans le plan)' }
    const r = await genererDepuisDocuments(NON_COMPOSABLE)
    return { ...juger(`${r.statuts.join(',')} ${r.message || ''}`, /409/), note: `message lu : ${r.message}` }
  })
})
