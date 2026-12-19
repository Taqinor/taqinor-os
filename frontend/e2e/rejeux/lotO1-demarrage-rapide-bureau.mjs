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
    // Le compte dépend de l'état des réglages de la société (non fabricable, jamais écrit ici) : autre chose que 3 = donnée absente.
    const compte = /(\d+)\s+(?:réglages?\s+)?vides?/i.exec(`${bouton} ${page_}`) || /\b(\d+)\b[^.]{0,40}vide/.exec(`${bouton} ${page_}`)
    if (compte && Number(compte[1]) !== 3) {
      return { verdict: 'NON_PROUVE', texte_lu: lu, note: `état de la société : ${compte[1]} réglage(s) vide(s) au lieu de 3 (donnée absente, réglage de société non fabricable)` }
    }
    return { verdict: compte ? 'PASS' : 'FAIL', texte_lu: lu,
      note: 'état de la société attendu : 3 réglages vides sur 4 (geste manuel de l\'orchestrateur si l\'état diffère)' }
  })

  // ACAL1908 — le conteneur de défilement de la page, forcé en bas (99999), se relit à 0 : la page ne défile pas.
  await preuve('ACAL1908', 'défilement forcé à 99999 relu à 0 sur le conteneur de la page', async () => {
    // La page est plein écran (`fixed inset-0`, DemarrageRapidePage.jsx) : son défileur est le <main> de la page ; `.layout-content`
    // (Layout.jsx) n'existe que si la route est montée dans l'ERP. On force 99999 sur chaque défileur présent et on relit.
    await page.getByTestId('acal405-demarrage').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    const mesure = await page.evaluate(async () => {
      const principal = document.querySelector('[data-testid="cal-demarrage-rapide"] main')
      const candidats = [['main de la page', principal], ['.layout-content', document.querySelector('.layout-content')], ['document', document.scrollingElement]]
      const presents = candidats.filter(([, c]) => c)
      if (!principal) return null
      for (const [, c] of presents) c.scrollTop = 99999
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))) // deux images : le défilement forcé est relu après peinture
      return { conteneurs: presents.map(([nom, c]) => ({ nom, lu: c.scrollTop, haut: c.clientHeight, total: c.scrollHeight })) }
    })
    if (!mesure) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'main de la page « Démarrage rapide » introuvable' }
    const lu = mesure.conteneurs.map((c) => `${c.nom} : scrollTop relu ${c.lu} (fenêtre ${c.haut} px, contenu ${c.total} px)`).join(' ; ')
    return { verdict: mesure.conteneurs.every((c) => c.lu === 0) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
