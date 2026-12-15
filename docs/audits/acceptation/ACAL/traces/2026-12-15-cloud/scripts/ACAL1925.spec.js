import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1925', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13 })
  const { id } = await creerCal(request, 'T2-1925', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id); await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  const noms = ['Largeur (m)', 'Rotation (°)', 'Rotation du site (°)', 'Décalage de la copie (m)', 'Module du pan']
  const r = { id, err, champs: {} }
  let i = 0
  for (const nom of noms) {
    const lab = page.locator('label').filter({ hasText: nom }).filter({ visible: true }).first()
    if (!(await lab.count())) { r.champs[nom] = 'ABSENT'; continue }
    await lab.scrollIntoViewIfNeeded(); await page.waitForTimeout(300)
    r.champs[nom] = await lab.evaluate((l) => {
      const ctl = l.querySelector('input,select') || l.nextElementSibling
      const rl = l.getBoundingClientRect(); const rc = ctl?.getBoundingClientRect()
      const txt = [...l.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()) || l.querySelector('span')
      const range = document.createRange(); let rt = null
      if (txt) { range.selectNodeContents(txt); rt = range.getBoundingClientRect() }
      const panel = document.querySelector('[data-testid=cal-panneau-etape]')?.getBoundingClientRect()
      return { classe: l.className, display: getComputedStyle(l).display, flexDir: getComputedStyle(l).flexDirection, texteBox: rt && { x: rt.x, y: rt.y, w: rt.width, h: rt.height }, champBox: rc && { x: rc.x, y: rc.y, w: rc.width, h: rc.height, right: rc.right }, labelBox: { x: rl.x, y: rl.y, w: rl.width, right: rl.right }, panelRight: panel?.right, tag: ctl?.tagName, auDessus: rt && rc ? rt.bottom <= rc.top + 1 : null, depasse: rc && panel ? rc.right > panel.right : null }
    })
    await cap(page, `ACAL1925_${++i}_${nom.replace(/\W+/g, '_')}`)
  }
  ecrire('ACAL1925', r)
})
