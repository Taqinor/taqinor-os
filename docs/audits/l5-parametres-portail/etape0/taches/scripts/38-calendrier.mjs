import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_commercial', 'desk'); const { page } = s
await s.goto('/calendrier'); await s.settle(1500)
const it = page.getByText(/essai-l5-etape0-assig/).locator('visible=true').first()
s.log.n = await it.count()
const b = await it.boundingBox(); const quatre = page.getByText('4', { exact: true }).locator('visible=true').first(); const c = await quatre.boundingBox()
s.log.b = b; s.log.c = c
await page.mouse.move(b.x + 30, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.move(b.x + 40, b.y + 30, { steps: 6 }); await page.mouse.move(c.x + 20, c.y + 45, { steps: 25 }); await page.waitForTimeout(400); await s.shot('cal', 'pendant'); await page.mouse.up(); await s.settle(1500); await s.shot('cal', 'apres')
s.log.apres = await it.boundingBox()
await page.getByRole('button', { name: 'Annuler', exact: true }).click(); await s.settle(800); await it.click(); await s.settle(1200); await s.shot('cal', 'clic'); s.log.clic = (await s.text()).slice(-500); s.log.url = page.url()
s.log.vues = await page.evaluate(() => [...document.querySelectorAll('button,[role=tab],[role=radio]')].map((e) => e.innerText.trim()).filter((t) => /^(Jour|Semaine|Mois)$/.test(t)))
fin(s, '38-cal'); await s.browser.close()
const t = await session('rev_technicien', 'desk')
await t.goto('/activites'); await t.settle(1500); await t.page.mouse.move(700, 600); await t.page.mouse.wheel(0, 3000); await t.page.waitForTimeout(900); await t.shot('burx', 'activites-bas'); fin(t, '38-tech'); await t.browser.close()
