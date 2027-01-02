// Activité sur le lead : peut-on la confier à quelqu'un ?
import { session, shot, dump, champs } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const s = await session('rev_directeur', false, 500)
const { page } = s
const out = {}
await page.goto(B + '/crm/leads?lead=2403'); await page.waitForTimeout(3500)
await page.locator('[id$="-trigger-activites"]').first().click(); await page.waitForTimeout(1200)
await shot(page, 'bur-dir-p20-activites')
const vue = () => page.evaluate(() => [...document.querySelectorAll('[role=tabpanel]')].filter((p) => p.offsetParent).map((p) => p.innerText.slice(0, 800)))
out.avant = await vue()
const b = page.locator('[role=tabpanel]:visible').getByRole('button', { name: /Planifier|Ajouter|Nouvelle/ }).first()
if (await b.count()) { await b.click(); await page.waitForTimeout(1500) }
await shot(page, 'bur-dir-p20-activite-form')
out.form = await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].pop()?.innerText.slice(-900))
out.champs = (await champs(page)).filter((x) => /activ|assign|respons|échéance|type|résumé|assigned|due|summary/i.test(x))
dump('p20', out); console.log(JSON.stringify(out, null, 1).slice(0, 2800))
await s.close()
