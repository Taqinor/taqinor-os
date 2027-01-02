import { session, go, texte, measure } from './outils.mjs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
const role = process.argv[2], view = process.argv[3] || 'bur'
const s = await session(role, view); const { page, log, shot } = s
await go(page, '/ged')
await page.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await page.waitForTimeout(1500)
if (process.argv[4] === 'png') {
  await page.getByRole('button', { name: /^téléverser$/i }).first().click(); await page.waitForTimeout(500)
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(`${D}/essai-l5-etape0-image.png`)
  await page.getByRole('dialog').getByRole('button', { name: /^téléverser$/i }).click(); await page.waitForTimeout(2500)
}
await page.locator('table').first().scrollIntoViewIfNeeded().catch(() => {})
await shot('apercu-0-liste')
for (const [tag, name] of [['pdf', 'essai-l5-etape0-com.pdf'], ['png', 'essai-l5-etape0-image.png']]) {
  const row = page.locator('tr', { hasText: name }).first()
  const t = Date.now()
  await row.getByRole('button', { name: /aperçu/i }).click()
  await page.getByRole('dialog').waitFor()
  await page.waitForLoadState('networkidle').catch(() => {}); log.m[tag + 'Ms'] = Date.now() - t
  await page.waitForTimeout(2500)
  await shot(`apercu-1-${tag}`)
  log.m[tag] = await measure(page); log.m[tag + 'Text'] = await texte(page, 900, '[role=dialog]')
  log.m[tag + 'Html'] = await page.getByRole('dialog').evaluate((d) => [...d.querySelectorAll('img,iframe,embed,object,canvas')].map((e) => { const r = e.getBoundingClientRect(); return { tag: e.tagName, src: (e.src || e.data || '').slice(0, 80), w: Math.round(r.width), h: Math.round(r.height), nw: e.naturalWidth } }))
  console.log(tag, log.m[tag + 'Ms'], log.m[tag + 'Text'].replace(/\n/g, ' / '), JSON.stringify(log.m[tag + 'Html']), log.m[tag].targets.map(t=>`${t.t}[${t.w}x${t.h}@${t.x}]`).join(' '))
  await page.keyboard.press('Escape'); await page.waitForTimeout(800)
}
// menu de ligne et details
const row = page.locator('tr', { hasText: 'essai-l5-etape0-com.pdf' }).first()
await row.getByRole('button', { name: /plus d'actions/i }).click(); await page.waitForTimeout(600); await shot('apercu-2-menu-ligne')
log.m.menu = await page.getByRole('menu').innerText().catch(() => 'pas de menu')
await page.keyboard.press('Escape'); await page.waitForTimeout(400)
await row.getByRole('button', { name: /détails/i }).click(); await page.waitForTimeout(2000); await shot('apercu-3-details')
log.m.details = await texte(page, 900, '[role=dialog]').catch(() => 'pas de dialogue')
console.log('MENU', log.m.menu.replace(/\n/g, ' / ')); console.log('DETAILS', log.m.details.replace(/\n/g, ' / ')); console.log(log.net, log.console)
await s.done(`17-apercu-${view}-${role}`)
