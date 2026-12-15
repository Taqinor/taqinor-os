import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { creerCal, rect, ecrire, OUT } from './_e2lib'
test('prep39', async ({ request }) => {
  test.setTimeout(200_000)
  const ids = {}
  for (const [k, roofType] of [['pente', 'pitched'], ['plat', 'flat']]) {
    const f = rect({ W: 22, H: 12, n: 30, roofType, pitchDeg: roofType === 'flat' ? 0 : 22 })
    const a = await creerCal(request, 'P3-client-' + k, (ex) => f(ex)); ids[k] = a.id
  }
  writeFileSync(OUT + '/P3-client-ids.json', JSON.stringify(ids)); ecrire('prep39', ids)
})
