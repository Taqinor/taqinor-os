import { session } from './lib.mjs'
import { fin } from './common.mjs'
for (const role of ['rev_commercial', 'rev_technicien']) {
  const s = await session(role, 'tel'); const { page } = s
  await s.settle(1500); s.log.depart = page.url()
  const t0 = Date.now()
  await page.getByText('CRM', { exact: true }).locator('visible=true').first().tap(); await s.settle(900); await s.shot('chem', 'crm'); s.log.u1 = page.url()
  await page.getByRole('button', { name: /menu|navigation/i }).locator('visible=true').first().tap(); await page.waitForTimeout(700); await s.shot('chem', 'menu')
  await page.getByText('Mes activités', { exact: true }).locator('visible=true').first().tap(); await s.settle(900); s.log.ms = Date.now() - t0; await s.shot('chem', 'activites'); s.log.u2 = page.url()
  const rep = page.getByRole('button', { name: 'Reporter' }).locator('visible=true')
  if (await rep.count()) { await rep.first().tap(); await page.waitForTimeout(900); await s.shot('chem', 'reporter'); s.log.rep = await page.evaluate(() => [...document.querySelectorAll('input[type=date],button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && /date|OK|Valider|Enregistrer|Annuler|Confirmer|✓/.test(e.type + e.innerText + (e.getAttribute('aria-label') || '')) }).map((e) => ({ t: e.type, n: e.innerText || e.getAttribute('aria-label'), v: e.value, x: Math.round(e.getBoundingClientRect().x), w: Math.round(e.getBoundingClientRect().width) }))) }
  await s.goto('/calendrier'); await s.settle(1200); await s.shot('chem', 'calendrier')
  fin(s, '42-' + role.replace('rev_', '')); await s.browser.close()
}
