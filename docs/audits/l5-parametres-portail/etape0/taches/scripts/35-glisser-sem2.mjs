import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/taches/agenda?vue=semaine'); await s.settle(1500)
const blocs = () => page.getByText(/essai-l5-etape0-hier hier/).locator('visible=true').first()
const essai = async (nom, attente, dx, dy) => {
  const t = blocs(); const b = await t.boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(attente)
  await page.mouse.move(x, y + 8, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 25 }); await page.waitForTimeout(400)
  await s.shot('agx', nom + '-pendant'); await page.mouse.up(); await s.settle(1500); await s.shot('agx', nom + '-apres')
  const a = await blocs().boundingBox()
  s.log[nom] = { avant: [Math.round(b.x), Math.round(b.y)], apres: [Math.round(a.x), Math.round(a.y)] }
  const d = await blocs().evaluate((e) => { const out = []; for (let n = e, i = 0; n && i < 5; n = n.parentElement, i++) out.push({ tag: n.tagName, cls: String(n.className).slice(0, 60), drag: n.draggable, role: n.getAttribute('role'), rd: n.getAttribute('aria-roledescription'), touch: getComputedStyle(n).touchAction, cur: getComputedStyle(n).cursor }); return out })
  s.log[nom + 'Dom'] = d
}
await essai('meme-jour', 0, 0, -128)
await essai('autre-jour', 600, -312, -128)
fin(s, '35-agx'); await s.browser.close()
