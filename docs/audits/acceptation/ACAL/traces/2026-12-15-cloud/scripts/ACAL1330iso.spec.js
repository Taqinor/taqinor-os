import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, ecrire, rect } from './_t1lib'
const entete = (page) => page.evaluate(() => (document.querySelector('[data-testid=cal-coque]')?.innerText.match(/\d+\s+panneaux · [\d,]+ kWc/) || [null])[0])
const V = { base: [], sansScene: ['scene'], sansPoseSurfaces: ['poseSurfaces'], sansChoix: ['choixConception'], sansOptim: ['optimisation'], sansModules: ['modules','buildings'], sansElec: ['electrical'], sansJeu: ['jeuReglages','underlay','alleeTechnique','setbacksM'], tout: ['scene','poseSurfaces','choixConception','optimisation','modules','buildings','electrical','jeuReglages','underlay','alleeTechnique','setbacksM','consumption','parcelle','reperesChantier','shadeObstructions'] }
test('ACAL1330iso', async ({ page, request }) => {
  test.setTimeout(900_000)
  await carteRefusee(page.context()); await amorcer(page)
  const r = {}
  for (const [nom, ks] of Object.entries(V)) {
    const f = rect({ W: 22, H: 30, n: 60 })
    const { id } = await creerCal(request, 'T2-iso', (ex) => { const d = f(ex); for (const k of ks) delete d[k]; return d })
    await page.goto('/apps'); await ouvrir(page, id); await page.waitForTimeout(2000)
    r[nom] = { id, entete: await entete(page) }
    ecrire('ACAL1330iso', r)
  }
})
