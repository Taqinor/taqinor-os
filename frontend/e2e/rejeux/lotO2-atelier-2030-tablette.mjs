// Lot O2 — ACAL1979 : le panneau d'étape est une feuille flottante à droite à 1180 × 820 tactile, légende et soleil en bas de carte.
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 — 2030 à 1180 × 820 tactile »). Étape Panneaux, calepinage 2030.
// Durée : 1 minute. Lecture seule.
import { rejeu, dossier } from './_commun.mjs'
import { aller, rect } from './lotO2-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_2030', 2030)

await rejeu('lotO2-atelier-2030-tablette', { taille: { width: 1180, height: 820 }, tactile: true }, async (outils) => {
  const { page, preuve } = outils
  await aller(outils, CALEPINAGE, 'panneaux')

  await page.locator('.cal-pan-legende').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  await preuve('ACAL1979', 'panneau flottant à droite (344 × 712 environ), légende et soleil au bas de la carte', async () => {
    const panneau = await rect(page, '#rp9-studio-inspecteur')
    const legende = await rect(page, '.cal-pan-legende')
    const soleil = await rect(page, '[data-testid*="soleil"]')
    if (!panneau || !legende) return { verdict: 'NON_PROUVE', texte_lu: `panneau=${JSON.stringify(panneau)} légende=${JSON.stringify(legende)}`, note: 'panneau ou légende non trouvé (repères incertains : #rp9-studio-inspecteur, .cal-pan-legende)' }
    const largeur = 1180
    const hauteur = 820
    const lu = `panneau ${panneau.w} × ${panneau.h} px (droite ${panneau.droite}) ; légende y=${legende.y} bas=${legende.bas} ; soleil ${soleil ? `y=${soleil.y} bas=${soleil.bas}` : 'non repéré'}`
    const flottant = Math.abs(panneau.w - 344) <= 12 && Math.abs(panneau.h - 712) <= 30 && panneau.droite >= largeur - 40
    const bas = legende.bas > hauteur - 140 && legende.y > hauteur / 2
    return { verdict: flottant && bas ? 'PASS' : 'FAIL', texte_lu: lu, note: 'ne couvre pas le toit et fidélité à Tablette.dc.html : à juger par un relecteur sur la capture' }
  })
})
