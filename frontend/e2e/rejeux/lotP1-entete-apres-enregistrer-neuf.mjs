// Lot P1 — ACAL2038 (acceptation du constat T3-T3-VAGUED-004 : en-tête « Modifications non enregistrées » et « Brouillon d'un autre poste »
// après « Enregistrer le calepinage » d'un calepinage NEUF tracé à la main).
// Dossier : LEAD_SANS_CALEPINAGE (un lead de la copie de revue SANS calepinage, pas de défaut : le plan n'en nomme pas) ; la pose vient de sa facture.
// Le script CRÉE un calepinage (déclaré en brouillon, jamais supprimé), trace le toit à la souris (4 coins, outil de l'étape Toit), clique
// « Terminer le tracé », laisse la simulation partir seule, clique « Enregistrer le calepinage », relève l'en-tête à 3 s et à 16 s, puis rouvre.
// Compte : un compte de revue avec le droit de gérer le calepinage. Taille : bureau 1440 × 900. Navigateur : chromium. Durée : 2 minutes.
// Il ne conclut PAS « défaut reproduit » seul : un FAIL est le défaut vu ; la capture 1440 × 900 est regardée par l'orchestrateur.
import { rejeu, dossier } from './_commun.mjs'
import { sondeCarte, cadrerCarte, poserQuatreCoins } from './lotA-outils.mjs'
import { textePage, extrait, dire } from './lotP1-outils.mjs'

const LEAD = dossier('LEAD_SANS_CALEPINAGE')

await rejeu('lotP1-entete-apres-enregistrer-neuf', { taille: 'bureau' }, async (outils) => {
  const { page, contexte, preuve, lire, cliquer, ouvrir, brouillon } = outils
  await contexte.addInitScript(sondeCarte)

  await ouvrir(`/calepinage/nouveau?lead=${LEAD}`)
  await cliquer(page.getByRole('button', { name: 'Créer le calepinage' }))
  await page.waitForURL(/\/calepinage\/\d+/, { timeout: 30_000 })
  const id = (page.url().match(/\/calepinage\/(\d+)/) || [])[1]
  brouillon('calepinage', id, `créé par lotP1-entete-apres-enregistrer-neuf depuis le lead ${LEAD}`)
  await ouvrir(`/calepinage/${id}`)

  const etat = async () => ({
    entete: await lire('[data-testid="cal-etat-enregistrement"]', { delai: 2_500 }),
    bandeau: await lire('[data-testid="cal-brouillon-bandeau"]', { delai: 1_000 }),
  })

  let trace = false
  await preuve('ACAL2038', 'toit tracé à la main (4 coins puis « Terminer le tracé »), calepinage neuf', async () => {
    await cadrerCarte(page)
    await page.waitForTimeout(600)
    await poserQuatreCoins(page, 450, 300)
    await cliquer('#rp9-finish')
    const config = await page.locator('#rp9-config').isVisible({ timeout: 8_000 }).catch(() => false)
    trace = config
    return { verdict: config ? 'PASS' : 'NON_PROUVE', texte_lu: config ? `panneau de configuration visible après « Terminer le tracé » (calepinage ${id})` : null, note: config ? undefined : 'tracé non terminé : carte non chargée (clé de fond de carte ?)' }
  })
  if (!trace) return

  // Laisser la pose tirée de la facture et la simulation du navigateur partir seules.
  await page.waitForTimeout(5_000)
  const avant = await etat()

  await preuve('ACAL2038', "clic « Enregistrer le calepinage » : l'enregistrement aboutit (réponse d'écriture du layout)", async () => {
    const reponse = page.waitForResponse((r) => r.request().method() !== 'GET' && /layout|calepinages\/\d+\/?$/.test(r.url()), { timeout: 30_000 }).catch(() => null)
    await cliquer('[data-testid="cal-enregistrer-calepinage"] button')
    const r = await reponse
    return { verdict: r && r.status() < 300 ? 'PASS' : 'NON_PROUVE', texte_lu: r ? `${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')} → ${r.status()} ; en-tête avant le clic : ${dire(avant, 300)}` : null, note: r ? undefined : "aucune écriture vue après le clic (bouton désactivé ou refus à l'écran)" }
  })

  const lecture = async (secondes, lettre) => preuve('ACAL2038', `en-tête à ${secondes} s après l'enregistrement : « Enregistré à hh:mm », jamais « Modifications non enregistrées »`, async () => {
    const e = await etat()
    const t = `en-tête : « ${e.entete} » ; bandeau brouillon : ${e.bandeau ? `« ${e.bandeau} »` : 'aucun'}`
    if (e.entete === null) return { verdict: 'NON_PROUVE', texte_lu: t, note: 'en-tête non lu' }
    if (/Modifications non enregistrées/.test(e.entete)) return { verdict: 'FAIL', texte_lu: t, note: `défaut REPRODUIT à ${secondes} s (${lettre}) : lire brouillon.js, brouillonServeur.js, useAtelierBoot.js` }
    return { verdict: /Enregistré/.test(e.entete) && !e.bandeau ? 'PASS' : 'FAIL', texte_lu: t }
  })
  await page.waitForTimeout(3_000)
  await lecture(3, 'a')
  await page.waitForTimeout(13_000)
  await lecture(16, 'b')

  await preuve('ACAL2038', 'réouverture du calepinage : aucun « Brouillon d\'un autre poste », en-tête « Enregistré à hh:mm »', async () => {
    await ouvrir(`/calepinage/${id}`)
    await page.waitForTimeout(3_000)
    const e = await etat()
    const corps = await textePage(page)
    const autre = extrait(corps, /Brouillon non enregistré du/, 140)
    const t = `en-tête : « ${e.entete} » ; bandeau : ${e.bandeau ? `« ${e.bandeau} »` : 'aucun'} ; texte « Brouillon d'un autre poste » : ${autre ? `« ${autre} »` : 'absent'}`
    if (e.entete === null && !autre) return { verdict: 'NON_PROUVE', texte_lu: t, note: 'en-tête non lu' }
    return { verdict: autre || e.bandeau || /Modifications non enregistrées/.test(e.entete || '') ? 'FAIL' : 'PASS', texte_lu: t, note: autre ? 'défaut REPRODUIT à la réouverture' : undefined }
  })
})
