import { session, go, texte, measure } from './outils.mjs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
const role = process.argv[2], view = process.argv[3] || 'bur'
const s = await session(role, view); const { page, log, shot } = s
await go(page, '/ged')
const t0 = Date.now()
await page.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await page.waitForTimeout(1200)
await page.getByRole('button', { name: /^téléverser$/i }).first().click(); await page.waitForTimeout(600)
await page.getByRole('dialog').locator('input[type=file]').setInputFiles(`${D}/essai-l5-etape0-${role}.pdf`); await page.waitForTimeout(600)
await shot('depot-1-fichier-choisi')
const t1 = Date.now()
await page.getByRole('dialog').getByRole('button', { name: /^téléverser$/i }).click()
await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 30000 }).catch(() => log.steps.push('dialog reste ouvert'))
log.m.envoiMs = Date.now() - t1
await page.waitForTimeout(1500)
await shot('depot-2-liste')
log.m.liste = await measure(page); log.m.listeText = await texte(page, 2500, 'main')
console.log(role, view, log.m.envoiMs, log.m.listeText.slice(-700).replace(/\n/g,' / ')); console.log(log.m.liste.targets.map(t=>`${t.t}[${t.w}x${t.h}@${t.x},${t.y}]`).join(' | ')); console.log(log.net, log.console, log.m.liste.overflowX)
await s.done(`15-depot-${view}-${role}`)
