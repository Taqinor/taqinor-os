// Rejeu lot D, script 6 : la bannière « Recentrer sur le GPS du lead » sur téléphone (lecture seule).
// Tâche : ACAL1745 (bannière sans chevauchement, boutons >= 44 px en colonne, rien ne sort de l'écran).
// Compte : celui que la ligne ACAL1757 nomme pour le parcours (compte « parcours » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : téléphone 390x844, écran tactile. Durée estimée : 30 secondes.
// Dossier : clé de la fabrique `lead_gps_corrige` (variable CALEPINAGE_GPS_CORRIGE), sans numéro par défaut : un calepinage
// dont le lead a une position GPS corrigée après la pose de l'épingle (le serveur dit `geometrie.derive.etat = a_decider`),
// ET une seconde alerte à l'atelier (sinon « En savoir plus » n'est pas offert, ACAL1733). Absent : NON_PROUVE.
// Aucun clic : la bannière est mesurée, jamais utilisée.
import { rejeu, dossierFabrique } from './_commun.mjs'

await rejeu('lotD-telephone', { taille: 'telephone', tactile: true }, async ({ page, preuve, ouvrir, capture }) => {
  const id = dossierFabrique('lead_gps_corrige', { variable: 'CALEPINAGE_GPS_CORRIGE' })
  if (id !== null) {
    await ouvrir(`/calepinage/${id}?onglet=plan`)
    await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    // La bannière vient du contexte du serveur : on l'attend (15 s) au lieu d'une pause fixe.
    await page.getByRole('button', { name: /Recentrer sur le GPS du lead/i }).first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
  }
  await preuve('ACAL1745', `Téléphone ${id} : bannière GPS du lead, boutons « Recentrer… » et « En savoir plus » sans chevauchement, >= 44 px, en colonne, dans l'écran`, async () => {
    if (id === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'dossier « lead_gps_corrige » non fabriqué (variable CALEPINAGE_GPS_CORRIGE) : voir lotD-carte.md, ACAL1745' }
    const recentrer = page.getByRole('button', { name: /Recentrer sur le GPS du lead/i }).first()
    const savoir = page.getByRole('button', { name: /En savoir plus/i }).first()
    if (!await recentrer.count() || !await savoir.count()) {
      const lu = (await page.locator('[data-testid="cal-coque"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)
      return { verdict: 'NON_PROUVE', texte_lu: `« Recentrer sur le GPS du lead » ${await recentrer.count() ? 'présent' : 'absent'} ; « En savoir plus » ${await savoir.count() ? 'présent' : 'absent'} ; début de l'écran : ${lu}`, note: 'bannière absente (GPS du lead non corrigé sur ce dossier) ou « En savoir plus » non offert (une seule alerte) : voir la forme du dossier dans lotD-carte.md' }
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
