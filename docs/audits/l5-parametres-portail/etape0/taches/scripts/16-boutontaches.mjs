import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const role = process.argv[2] || 'rev_directeur', vue = process.argv[3] || 'tel'
const s = await session(role, vue)
const { page } = s
const chercher = () => page.evaluate(() => [...document.querySelectorAll('[aria-label],[title]')].filter((e) => /t[âa]che/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || ''))).map((e) => { const r = e.getBoundingClientRect(); const c = r.width ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null; return { tag: e.tagName, n: e.getAttribute('aria-label') || e.getAttribute('title'), w: Math.round(r.width), x: Math.round(r.x), y: Math.round(r.y), libre: !!c && (e === c || e.contains(c)) } }))
await s.goto('/crm/leads')
s.log.liste = await chercher()
await page.locator(':text-is("Idrissi Mehdi"):visible').first().click(); await s.settle(2000)
s.log.url = page.url()
s.log.fiche = await chercher()
await s.shot('lead-tache', 'depuis-pipeline')
const id = await page.evaluate(async () => { const r = await fetch('/api/django/crm/leads/?search=Idrissi', { credentials: 'include' }); const d = await r.json(); const l = (d.results || d).find((x) => /Mehdi|Idrissi/.test(x.nom + ' ' + x.prenom)); return l && l.id })
s.log.id = id
if (id) { await s.goto('/crm/leads?lead=' + id); await s.settle(1500); s.log.deep = await chercher(); await s.shot('lead-tache', 'lien-direct'); s.log.urlDeep = page.url() }
fin(s, '16-' + role + '-' + vue)
await s.browser.close()
