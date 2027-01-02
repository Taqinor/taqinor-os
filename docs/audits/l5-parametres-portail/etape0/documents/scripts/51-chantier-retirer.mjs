import { session, go, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { page, log, shot, context } = s
await go(page, '/chantiers?id=73', 2500)
await page.getByRole('button', { name: /^photos/i }).first().click(); await page.waitForTimeout(2000)
const img = page.locator('img[alt*="essai-l5"]').last(); await img.scrollIntoViewIfNeeded(); await img.hover()
await img.locator('xpath=ancestor::*[.//button[@aria-label="Retirer" or normalize-space()="Retirer"]][1]').getByRole('button', { name: 'Retirer' }).first().click(); await page.waitForTimeout(1500)
await shot('chantier-13-retirer-confirm')
const ok = page.getByRole('alertdialog').getByRole('button', { name: /retirer|supprimer|confirmer/i })
if (await ok.count()) { console.log('confirm:', (await page.getByRole('alertdialog').innerText()).replace(/\n/g, ' ')); await ok.first().click() }
else console.log('pas de alertdialog')
await page.waitForTimeout(2000)
await shot('chantier-14-retiree')
const l = await context.request.get(ECRAN + '/api/django/records/attachments/?model=installations.installation&id=73'); console.log((await l.text()).slice(0, 200), log.api, log.net)
await s.done('51-chantier-retirer')
