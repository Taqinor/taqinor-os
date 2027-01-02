import { session, go, texte, measure } from './outils.mjs'
const s = await session('com'); const { page, log, shot } = s
await go(page, '/ged')
await page.getByText('essai-l5-etape0-com', { exact: true }).click(); await page.waitForTimeout(1500)
await shot('dossier-1-vide')
log.m.vide = await measure(page); log.m.videText = await texte(page, 2000, 'main')
await page.getByRole('button', { name: /téléverser/i }).first().click(); await page.waitForTimeout(800)
await shot('dossier-2-televerser')
log.m.dlg = await page.getByRole('dialog').innerHTML()
log.m.dlgText = await texte(page, 900, '[role=dialog]')
console.log(log.m.videText.slice(-900).replace(/\n/g,' / ')); console.log(log.m.vide.targets.map(t=>t.t).join(' | ')); console.log(log.m.dlgText.replace(/\n/g,' / ')); console.log((log.m.dlg.match(/<input[^>]*>/g)||[]).join('\n'))
await s.done('14-dossier-bur-com')
