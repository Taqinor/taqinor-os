// Filtre du journal, écran Rôles, grilles d'apps, page de connexion, aperçu des gabarits, accès au journal d'activité.
import { session, ECRAN } from './lib.mjs'
const role = process.argv[2]
const s = await session(role, 'bur'); const p = s.page; const R = s.log.mesures
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const etape = async (nom, f) => { try { await f() } catch (e) { s.log.notes.push({ echec: nom, e: e.message.slice(0, 300) }) } }

if (role === 'rev_directeur') {
  await etape('filtre', async () => {
    await s.aller('/parametres?onglet=avance', 1500)
    const h = p.getByText('Journal des modifications').first(); await h.scrollIntoViewIfNeeded()
    const carte = h.locator('xpath=ancestor::*[contains(.,"Lecture seule")][1]')
    const sel = p.locator('select').filter({ has: p.locator('option', { hasText: 'Toutes les sections' }) }).first()
    R.filtre = {}
    let options = []
    if (await sel.count()) options = await sel.locator('option').evaluateAll((l) => l.map((o) => [o.value, o.textContent]))
    R.filtre.options = options
    for (const [v, t] of options) {
      if (!v) continue
      const rep = p.waitForResponse((r) => /audit|journal|historique/i.test(r.url()), { timeout: 5000 }).catch(() => null)
      await sel.selectOption(v); const r = await rep; await attendre(700)
      const txt = await carte.innerText().catch(() => '')
      const corps = await p.locator('main').innerText()
      const zone = corps.slice(corps.indexOf('Journal des modifications'), corps.indexOf('Journal des modifications') + 1200)
      R.filtre[t] = { url: r?.url().slice(21), n: (zone.match(/· \d\d\/\d\d\/\d{4}/g) || []).length, debut: zone.slice(-300).replace(/\n/g, ' | ') }
      if (t === 'Profil entreprise') { await h.scrollIntoViewIfNeeded(); await s.cap('filtre') }
    }
  })
  await etape('gabarits', async () => {
    await s.aller('/parametres?onglet=messages', 1500)
    const a = p.getByText(/je suis \{conseiller\} de \{marque\}/).last()
    R.gabarit = { n: await p.getByText(/Bonjour M\. \{prenom\}/).count() }
    await a.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await s.cap('gabarit')
  })
}
if (role === 'rev_directeur' || role === 'rev_responsable') {
  await etape('roles', async () => {
    await s.aller('/admin/users', 1500)
    const lien = p.locator('aside a', { hasText: /^Rôles$/ }).first()
    R.roles = { href: await lien.getAttribute('href') }
    await lien.click(); await attendre(1500); await s.cap('roles')
    R.roles.url = p.url().slice(21); R.roles.texte = (await p.locator('main').innerText()).slice(0, 900)
  })
  await etape('journalAcces', async () => {
    await s.aller('/apps', 800)
    R.apps = (await p.locator('main').innerText()).split('\n').filter(Boolean)
    R.liensJournal = await p.locator('a[href*="journal"]').evaluateAll((l) => l.map((e) => e.getAttribute('href')))
    await p.getByText('ADMINISTRATION AVANCÉE').click(); await attendre(1500)
    R.adminAv = { url: p.url().slice(21), nav: await p.locator('aside a').evaluateAll((l) => l.map((e) => e.textContent.trim() + ' ' + e.getAttribute('href'))) }
    await s.aller('/journal', 1200); R.journalPour = p.url().slice(21)
  })
}
if (role === 'rev_commercial' || role === 'rev_technicien') {
  await etape('apps', async () => {
    await s.aller('/apps', 1000); R.apps = (await p.locator('main').innerText()).split('\n').filter(Boolean); await s.cap('apps')
  })
}
if (role === 'rev_commercial') {
  await etape('connexion', async () => {
    const c = await s.browser.newContext({ viewport: { width: 1440, height: 900 } }); const q = await c.newPage()
    await q.goto(ECRAN + '/login'); await q.waitForLoadState('networkidle').catch(() => {})
    R.connexion = (await q.locator('body').innerText()).slice(0, 600); await q.screenshot({ path: '../captures/bur-com-connexion-1.png' }); await c.close()
  })
}
await s.fin('09-verif-' + role); console.log('ok', role)
