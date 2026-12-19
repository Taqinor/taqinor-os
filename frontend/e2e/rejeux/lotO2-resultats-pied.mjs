// Lot O2 — ACAL1958 : le bouton de pied « Préparer les documents » (340 × 52) de l'étape Résultats, dans ses trois états.
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 — 2043, 2042 et un complet »). Taille : bureau 1440 × 900.
// Cas : 2043 = résultat incomplet, 2042 = avant simulation (défauts du plan) ; le « complet » est un cas par forme, sans défaut.
// Durée : 2 minutes. Lecture seule.
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { aller, rect } from './lotO2-outils.mjs'

const INCOMPLET = dossier('CALEPINAGE_RESULTAT_INCOMPLET', 2043)
const AVANT_SIMULATION = dossier('CALEPINAGE_AVANT_SIMULATION', 2042)
// Le « complet » du rejeu des constats est le 2156 ; la clé de fabrique `resultat_complet` (lotO2-carte.md) le remplace si elle existe.
const COMPLET = dossierFabrique('resultat_complet', { variable: 'CALEPINAGE_RESULTAT_COMPLET', defaut: 2156 })

await rejeu('lotO2-resultats-pied', { taille: 'bureau' }, async (outils) => {
  const { page, preuve } = outils
  for (const [etat, id] of [['incomplet', INCOMPLET], ['avant simulation', AVANT_SIMULATION], ['complet', COMPLET]]) {
    await aller(outils, id, 'resultats')
    // Le pied se rend après le résultat : on attend le bouton, puis sa taille stable (deux rectangles identiques à 100 ms d'écart).
    const bouton = page.locator('[data-testid="cal-resultats-pied"] .cal-res-cta').first()
    await bouton.waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="cal-resultats-pied"] .cal-res-cta')
      if (!el) return false
      const r = el.getBoundingClientRect()
      const cle = `${Math.round(r.width)}x${Math.round(r.height)}`
      const stable = window.__rejeuPied === cle
      window.__rejeuPied = cle
      return stable
    }, null, { timeout: 8_000, polling: 150 }).catch(() => {})
    await preuve('ACAL1958', `bouton de pied « Préparer les documents » 340 × 52 à l'état ${etat} (calepinage ${id})`, async () => {
      const r = await rect(page, '[data-testid="cal-resultats-pied"] .cal-res-cta')
      if (!r) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton de pied non trouvé' }
      const texte = (await page.locator('[data-testid="cal-resultats-pied"] .cal-res-cta').first().innerText()).trim()
      const lu = `« ${texte} » ${r.w} × ${r.h} px`
      const bonneTaille = Math.abs(r.w - 340) <= 2 && Math.abs(r.h - 52) <= 2
      return { verdict: /Préparer les documents/.test(texte) && bonneTaille ? 'PASS' : 'FAIL', texte_lu: lu, note: 'fidélité à Resultats.dc.html : à juger par un relecteur sur la capture' }
    })
  }
})
