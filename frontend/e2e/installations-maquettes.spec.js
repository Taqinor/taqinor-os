// ACHT1190 — outil de preuve : rend l'écran réel à la taille EXACTE de sa maquette (deviceScaleFactor 1) et
// enregistre la capture dans test-results/, prête à être posée à côté de
// docs/audits/l5-chantiers/maquettes/captures/<Ecran>.png. Tourne sur la pile locale migrée avec la démo
// (jamais sur un environnement déployé). Les vues M3 y ajouteront leur cas (1440×900, 1180×820, 390×844).
import { test, expect } from '@playwright/test'

test.describe('Maquette Fiche (1440 × 900)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })

  test('capture de la fiche du chantier de démo', async ({ page }, testInfo) => {
    const res = await page.request.get('/api/django/installations/chantiers/?page_size=1')
    expect(res.ok(), 'démo absente : la pile locale ne répond pas').toBeTruthy()
    const data = await res.json()
    const chantier = (data.results || data)[0]
    expect(chantier, 'démo absente : aucun chantier, lancer seed_demo').toBeTruthy()

    await page.goto(`/chantiers?id=${chantier.id}`)
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: testInfo.outputPath('Fiche-reel.png') })
    expect(page.viewportSize()).toEqual({ width: 1440, height: 900 })
  })
})
