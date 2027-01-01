import { session, go } from './outils.mjs'
const view = process.argv[2]
const s = await session('tech', view); const { page, log, shot } = s
await go(page, '/chantiers?id=73', 2500)
await page.getByRole('button', { name: /^photos/i }).first().click(); await page.waitForTimeout(2000)
const img = page.getByRole('dialog').first().locator('img').nth(Number(process.argv[3] || 3))
await img.scrollIntoViewIfNeeded()
await img.click(); await page.waitForTimeout(3000)
await shot('chantier-10-visionneuse-autre')
const info = await page.evaluate(() => {
  const ds = [...document.querySelectorAll('[role=dialog]')]
  const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
  return { dialogs: ds.map((d) => { const r = d.getBoundingClientRect(); const c = getComputedStyle(d); return { txt: d.innerText.slice(0, 60).replace(/\n/g, ' '), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), z: c.zIndex, op: c.opacity, vis: c.visibility, containsCenter: d.contains(top) } }), center: top.tagName + ' ' + (top.className + '').slice(0, 80) + ' | ' + (top.alt || top.innerText || '').slice(0, 60) }
})
console.log(JSON.stringify(info))
await page.keyboard.press('Escape'); await page.waitForTimeout(800)
await shot('chantier-11-apres-echap')
console.log(log.net, log.console)
await s.done('47-chantier-visionneuse-' + view)
