import { session, go, texte, measure, ECRAN } from './outils.mjs'
const role = 'com', view = 'bur'
const s = await session(role, view); const { page, log, context } = s
await go(page, '/crm/leads?mesLeads=true')
await page.getByRole('button', { name: /nouveau lead/i }).first().click(); await page.waitForTimeout(1200)
await page.locator('#lf-nom').fill('essai-l5-etape0-lead')
await page.locator('#lf-telephone').fill('0600000000')
console.log((await page.getByRole('button').allInnerTexts()).filter(t=>/créer|enregistrer|valider|ajouter|annuler/i.test(t)))
await page.getByRole('button', { name: /^(créer( le lead)?|enregistrer)/i }).first().click(); await page.waitForTimeout(3000)
console.log(page.url(), (await texte(page, 600, 'main')).replace(/\n/g,' / '))
const r = await context.request.get(ECRAN + '/api/django/crm/leads/?page_size=5'); const j = await r.json(); console.log(r.status(), (j.results||j).map(l=>l.id+' '+l.nom))
console.log(log.net, log.api)
await s.shot('lead-2-cree')
await s.done('25-lead-creer')
