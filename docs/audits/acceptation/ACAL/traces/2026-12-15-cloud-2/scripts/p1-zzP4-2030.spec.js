import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e2lib'
test('2030', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  const f = rect({ W: 14, H: 9, n: 11, neededPanels: 11, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } })
  const a = await creerCal(request, 'P4-2030', (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; return d }); R.cal = a
  const mesure = () => page.evaluate(() => {
    const out = { champs: [], boutons: [], inter: [] }
    document.querySelectorAll('input, select, textarea').forEach((e) => {
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) return
      const cs = getComputedStyle(e)
      const lab = (e.labels && e.labels[0]?.innerText) || e.getAttribute('aria-label') || e.getAttribute('placeholder') || ''
      out.champs.push({ id: e.id, type: e.type, val: (e.value || '').slice(0, 30), lab: lab.slice(0, 50), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), border: cs.border, rad: cs.borderRadius, bg: cs.backgroundColor })
    })
    const sc = document.querySelector('#rp9-studio-scene') || document.querySelector('#rp9-map-wrap')
    out.sceneFound = sc ? (sc.id) : null
    const bs = [...(sc ? sc.querySelectorAll('button, [role=button]') : [])].map((e) => ({ id: e.id, t: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30), r: e.getBoundingClientRect() })).filter((b) => b.r.width > 0 && b.r.height > 0)
    out.boutons = bs.map((b) => ({ id: b.id, t: b.t, x: Math.round(b.r.x), y: Math.round(b.r.y), w: Math.round(b.r.width), h: Math.round(b.r.height) }))
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const A = bs[i].r, B = bs[j].r; const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (w > 0.5 && h > 0.5) out.inter.push([bs[i].id || bs[i].t, bs[j].id || bs[j].t, Math.round(w), Math.round(h)]) }
    return out
  })
  R.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL2030_1_expert_panneaux'); R.expert = await mesure()
  R.expertEnTete = await page.getByTestId('cal-projet-sous-titre').innerText()
  // fait défiler le panneau de droite pour voir les champs
  R.guideRef = null
  await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL2030_2_guide_panneaux'); R.guide = await mesure()
  ecrire('ACAL2030', R)
})
