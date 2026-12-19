// Lot O1 — page plein écran « Démarrage rapide » des réglages du calepinage, bureau 1440 x 900, lecture seule.
// Compte : celui que nomment les lignes du plan (parcours PA2.4), donné par l'environnement.
// Aucun dossier : c'est un réglage de société. On ne clique JAMAIS « Remplir » (réglage de société) : seule la lecture.
// Preuves : ACAL1908 (défilement forcé relu à 0), ACAL1934 (compte des réglages vides, volet « Démarrage rapide »).
import { rejeu } from './_commun.mjs'
import { texteBrut } from './lotO1-aide.mjs'

await rejeu('lotO1-demarrage-rapide-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, ouvrir }) => {
  await ouvrir('/calepinage/reglages/demarrage-rapide')
  await page.getByTestId('cal-demarrage-rapide').first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})

  // ACAL1934 (volet Démarrage rapide) : « 3 vides sur 4 » se lit au bouton de remplissage et au compte de la page.
  await preuve('ACAL1934', 'Démarrage rapide : le compte annonce 3 réglages vides sur 4', async () => {
    const page_ = await lire(page.getByTestId('acal405-demarrage'))
    const bouton = await texteBrut(page, page.getByTestId('acal405-appliquer'))
    const lu = `bouton : « ${bouton} » ; page : « ${(page_ || '').slice(0, 300)} »`
    if (page_ === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: /\b3\b[^.]{0,40}vide/.test(`${bouton} ${page_}`) ? 'PASS' : 'FAIL', texte_lu: lu,
      note: 'état de la société attendu : 3 réglages vides sur 4 (geste manuel de l\'orchestrateur si l\'état diffère)' }
  })

  // ACAL1908 — le conteneur de défilement de la page, forcé en bas (99999), se relit à 0 : la page ne défile pas.
  await preuve('ACAL1908', 'défilement forcé à 99999 relu à 0 sur le conteneur de la page', async () => {
    const mesure = await page.evaluate(async () => {
      const c = document.querySelector('.layout-content')
      if (!c) return null
      c.scrollTop = 99999
      await new Promise((r) => setTimeout(r, 300))
      return { lu: c.scrollTop, haut: c.clientHeight, total: c.scrollHeight }
    })
    if (!mesure) return { verdict: 'NON_PROUVE', texte_lu: null, note: '.layout-content absent : la page plein écran n\'a pas ce conteneur (repère incertain, à juger à l\'œil sur la capture)' }
    const lu = `scrollTop relu ${mesure.lu} (fenêtre ${mesure.haut} px, contenu ${mesure.total} px)`
    return { verdict: mesure.lu === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
