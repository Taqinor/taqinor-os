import { session, mesurer } from './lib.mjs'
const vue = process.argv[2] || 'bur'
const roles = process.argv.slice(3)
for (const role of roles) {
  let s
  try { s = await session(role, vue) } catch (e) { console.log(role, 'CONNEXION ECHEC', e.message.split('\n')[0]); continue }
  const p = s.page
  await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(1500)
  s.log.notes.push({ apresLogin: p.url() })
  await s.cap('tour')
  s.log.header = await p.evaluate(() => [...document.querySelectorAll('header button, header a')].map((e) => (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 60)))
  s.log.nav0 = await p.evaluate(() => [...document.querySelectorAll('aside a, nav a')].map((a) => a.textContent.trim() + ' -> ' + a.getAttribute('href')))
  // menu du compte
  const btns = p.locator('header button')
  const n = await btns.count()
  await btns.nth(n - 1).click().catch(() => {})
  await p.waitForTimeout(700)
  s.log.menuCompte = await p.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem], [role=menu] a, [role=menu] button')].map((e) => e.textContent.trim()))
  await s.cap('tour')
  await p.keyboard.press('Escape')
  for (const chemin of ['/parametres', '/admin/users', '/parametres/notifications']) {
    const ms = await s.aller(chemin)
    await s.cap('tour')
    s.log.mesures[chemin] = { ms, urlFinale: p.url().slice(21), ...(await mesurer(p)),
      nav: await p.evaluate(() => [...document.querySelectorAll('aside a, nav a')].map((a) => a.textContent.trim())),
      onglets: await p.evaluate(() => [...document.querySelectorAll('main nav button, main aside button, [class*=settings] button[class*=nav]')].map((b) => b.textContent.trim()).filter(Boolean)),
      texte: (await p.locator('body').innerText()).slice(0, 900) }
  }
  await s.fin(`01-tour-${vue}-${role}`)
  console.log(role, 'ok')
}
