import { test } from '@playwright/test'
import { creerCal, rect, ecrire } from './_e2lib'
test('1954f', async ({ request }) => {
  test.setTimeout(200_000)
  const out = []
  for (const [f, n] of [['8000', 40]]) {
    const mk = ((b0) => (ex) => { const d = b0(ex); d.poseSurfaces = []; d.environment = []; d.scenario = 'hybride'; return d })(rect({ W: 10, H: 22, n, neededPanels: n, roofType: 'flat', pitchDeg: 10, pitch: { mode: 'degres', degres: 10 } }))
    const { id, lead } = await creerCal(request, 'P7-1954h', mk, { facture_hiver: f, batterie_souhaitee: 'les_deux' })
    out.push({ id, lead, f })
  }
  ecrire('1954f', out)
})
