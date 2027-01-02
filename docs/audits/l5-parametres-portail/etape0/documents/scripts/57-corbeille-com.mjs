import { session, go, ECRAN } from './outils.mjs'
const F = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais/essai-l5-etape0-com.pdf'
const s = await session('com', 'bur'); const { page, log, shot, context } = s
await go(page, '/ged', 2000)
const recent = page.getByText('essai-l5-etape0-com.pdf')
console.log('recents visibles', await recent.count())
if (await recent.count()) { await recent.first().click(); await page.waitForTimeout(2500); await shot('corbeille-1-recent-supprime'); console.log('dialog', (await page.getByRole('dialog').allInnerTexts()).join(' / ').replace(/\n/g, ' ').slice(0, 250)); console.log(log.net.slice(-3)); await page.keyboard.press('Escape'); await page.waitForTimeout(600) }
await page.getByRole('button', { name: 'essai-l5-etape0-com', exact: true }).click(); await page.waitForTimeout(1500)
await page.getByRole('button', { name: /téléverser/i }).first().click(); await page.waitForTimeout(800)
await page.locator('[role=dialog] input[type=file]').setInputFiles(F); await page.waitForTimeout(600)
await page.locator('[role=dialog]').getByRole('button', { name: /^téléverser$/i }).click(); await page.waitForTimeout(3000)
const b = page.getByRole('button', { name: /^Mettre essai-l5-etape0.*corbeille/i })
console.log('bouton corbeille pour commercial', await b.count(), await b.count() ? await b.first().getAttribute('aria-label') : '')
await page.waitForTimeout(4000)
await b.first().click(); await page.waitForTimeout(900)
await shot('corbeille-2-apres-un-clic')
console.log('confirm', await page.getByRole('alertdialog').count(), 'lignes restantes', await b.count())
console.log('boutons Annuler/Restaurer', await page.getByRole('button', { name: /annuler|restaurer/i }).count())
await go(page, '/ged/corbeille', 2000); await shot('corbeille-3-page')
console.log(page.url().replace(ECRAN, ''), (await page.locator('main').innerText().catch(() => page.locator('body').innerText())).replace(/\n+/g, ' / ').slice(0, 300))
await s.done('57-corbeille-com')
