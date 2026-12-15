import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { creerCal, rect, ecrire, OUT } from './_e2lib'
test('prep', async ({ request }) => {
  test.setTimeout(200_000)
  const lat = 31.63, lng = -8.0, M = 111320
  const f = rect({ W: 12, H: 8, n: 12, roofType: 'pitched', pitchDeg: 22 })
  const a = await creerCal(request, 'P3-ombre', (ex) => { const d = f(ex)
    d.environment = [{ id: 'env-1', kind: 'arbre', label: 'Arbre sud', centerLng: lng + 4 / (M * Math.cos(lat * Math.PI / 180)), centerLat: lat - 3 / M, heightM: 14, crownDiameterM: 8, evergreen: true }]
    return d })
  writeFileSync(OUT + '/P3-ombre-id.txt', String(a.id)); ecrire('prep', a)
})
