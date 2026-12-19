// Rejeu lot D, script 6 : la bannière « Recentrer sur le GPS du lead » sur téléphone (lecture seule).
// Tâche : ACAL1745 (bannière sans chevauchement, boutons >= 44 px en colonne, rien ne sort de l'écran).
// Compte : celui que la ligne ACAL1757 nomme pour le parcours (compte « parcours » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : téléphone 390x844, écran tactile. Durée estimée : 30 secondes.
// Dossier : CALEPINAGE_GPS_CORRIGE, sans numéro par défaut : un calepinage dont le lead a une position GPS
// corrigée après la pose de l'épingle (la bannière « Recentrer sur le GPS du lead » doit s'afficher).
// Aucun clic : la bannière est mesurée, jamais utilisée.
import { rejeu, dossier } from './_commun.mjs'

await rejeu('lotD-telephone', { taille: 'telephone', tactile: true }, async ({ page, preuve, ouvrir, capture }) => {
  const id = dossier('CALEPINAGE_GPS_CORRIGE')
  await ouvrir(`/calepinage/${id}?onglet=plan`)
  await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  await page.waitForTimeout(1_500)
  await preuve('ACAL1745', `Téléphone ${id} : bannière GPS du lead, boutons « Recentrer… » et « En savoir plus » sans chevauchement, >= 44 px, en colonne, dans l'écran`, async () => {
    const recentrer = page.getByRole('button', { name: /Recentrer sur le GPS du lead/i }).first()
    const savoir = page.getByRole('button', { name: /En savoir plus/i }).first()
    if (!await recentrer.count() || !await savoir.count()) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bannière absente (GPS du lead non corrigé sur ce dossier) ou repère incertain : boutons nommés « Recentrer sur le GPS du lead » et « En savoir plus »' }
    }
    await recentrer.scrollIntoViewIfNeeded().catch(() => {})
    const boite = async (l) => { const b = await l.boundingBox(); return b && { x1: b.x, x2: b.x + b.width, y1: b.y, y2: b.y + b.height, l: b.width, h: b.height } }
    const [a, b] = [await boite(recentrer), await boite(savoir)]
    const largeurFenetre = await page.evaluate(() => window.innerWidth)
    const debordeEcran = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    const chevauche = a.x1 < b.x2 - 1 && b.x1 < a.x2 - 1 && a.y1 < b.y2 - 1 && b.y1 < a.y2 - 1
    const colonne = Math.abs(a.x1 - b.x1) <= 2 && b.y1 >= a.y2 - 1
    const dedans = [a, b].every((r) => r.x1 >= -1 && r.x2 <= largeurFenetre + 1)
    const assezGrands = a.h >= 44 && b.h >= 44
    return {
      verdict: !chevauche && colonne && dedans && assezGrands && !debordeEcran ? 'PASS' : 'FAIL',
      texte_lu: `« Recentrer » ${Math.round(a.l)}x${Math.round(a.h)} px en (${Math.round(a.x1)}, ${Math.round(a.y1)}) ; « En savoir plus » ${Math.round(b.l)}x${Math.round(b.h)} px en (${Math.round(b.x1)}, ${Math.round(b.y1)}) ; fenêtre ${largeurFenetre} px ; chevauchement ${chevauche ? 'OUI' : 'non'} ; colonne ${colonne ? 'oui' : 'NON'} ; débordement horizontal de la page ${debordeEcran ? 'OUI' : 'non'}`,
    }
  })
  await capture('banniere-gps-telephone')
})
