// Lot A — production unique (calepinage 1953) puis refus sans motif (calepinage 1934), fenêtre bureau 1440 x 900.
// Compte attendu : un compte de relecteur DIFFÉRENT de l'auteur du calepinage 1934 (condition du plan, ACAL1424) et
// qui porte le droit d'approuver ; le plan ne nomme pas de compte `rev_*`. Si le compte est l'auteur, le bouton
// « Refuser » n'existe pas : la preuve le dit (NON_PROUVE) au lieu de conclure.
// Ordre : lecture de 1953, puis le seul geste du script : « Refuser » sans motif sur 1934 (le serveur répond 400, aucun
// refus n'est enregistré). Tâches : ACAL1418, ACAL1424.
import { rejeu, dossier } from './_commun.mjs'
import { toutesVraies } from './lotA-outils.mjs'

const PRODUCTION = dossier('CALEPINAGE_PROD', 1953)
const APPROBATION = dossier('CALEPINAGE_APPROB', 1934)

await rejeu('lotA-production-approbation-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir }) => {
  await ouvrir(`/calepinage/${PRODUCTION}?mode=expert`)

  await preuve('ACAL1418', 'trois chiffres de production sur le même écran : carte Recommandation, Total « Production estimée », « Année 1 » (4 636 kWh/an servi)', async () => {
    const total = await lire('#rp9-areas-total-prod')
    const annee1 = await lire(page.getByText(/Année 1/).first())
    const recommandation = await lire(page.getByText(/Recommandation/).first().locator('xpath=ancestor::*[self::section or self::div][1]'))
    const nombre = (t) => ((t || '').match(/\d[\d\s\u00a0\u202f]*\d\s*kWh\s*\/\s*an/) || [null])[0]
    const trois = [nombre(recommandation), nombre(total), nombre(annee1)]
    const lu = `Recommandation : ${trois[0]} ; Total Production estimée : ${trois[1]} ; Année 1 : ${trois[2]}`
    const norm = trois.map((t) => (t || '').replace(/[\s\u00a0\u202f]/g, ''))
    if (trois.some((t) => t === null)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'un des trois chiffres n\'a pas été trouvé (repère incertain : la carte Recommandation n\'a pas de data-testid relevé)' }
    return toutesVraies([norm[0] === norm[1], norm[1] === norm[2]], lu)
  })

  await ouvrir(`/calepinage/${APPROBATION}?onglet=approbation`)

  await preuve('ACAL1424', '« Refuser » sans motif : un seul message « Dites pourquoi vous refusez » sous le champ Motif, aucun bandeau « à corriger : motif »', async () => {
    const refuser = page.getByRole('button', { name: 'Refuser' })
    if (!(await refuser.first().isVisible().catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: await lire(page.getByTestId('calx349-panneau')), note: 'bouton « Refuser » absent : compte auteur du calepinage ou droit d\'approuver manquant' }
    }
    await cliquer(refuser)
    await page.waitForTimeout(1_500)
    const panneau = (await lire(page.getByTestId('calx349-panneau'))) || ''
    const occurrences = (panneau.match(/Dites pourquoi vous refusez/g) || []).length
    const bandeau = /à corriger\s*:\s*motif/i.test(panneau) || /à corriger/i.test(panneau)
    const champ = (await lire(page.getByTestId('calx349-champ-motif'))) || ''
    const messageSousChamp = /Dites pourquoi vous refusez/.test(champ)
    return toutesVraies([occurrences === 1, !bandeau, messageSousChamp],
      `« Dites pourquoi vous refusez » vu ${occurrences} fois ; bandeau « à corriger » présent : ${bandeau} ; message dans le bloc du champ Motif : ${messageSousChamp} ; champ Motif : ${champ.slice(0, 160)}`)
  })
})
