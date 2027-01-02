import { session, mesurer } from './lib.mjs'
const vue = process.argv[2]; const roles = process.argv.slice(3)
for (const role of roles) {
  const s = await session(role, vue); const p = s.page
  await p.waitForTimeout(1500)
  const R = s.log.mesures
  const ouvrirMenu = async () => { await p.locator('header button[aria-label*="Menu utilisateur"]').click(); await p.waitForTimeout(500) }
  for (const item of ['Mes préférences', 'Paramètres', 'Utilisateurs']) {
    await s.aller('/apps', 800)
    await ouvrirMenu(); if (item === 'Mes préférences') await s.cap('compte')
    const t0 = Date.now()
    await p.getByRole('menuitem', { name: item }).click().catch(async (e) => { s.log.notes.push({ item, echec: e.message.split('\n')[0] }) })
    await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(1200)
    R[item] = { ms: Date.now() - t0, url: p.url().slice(21), texte: (await p.locator('body').innerText()).slice(-700), dialog: await p.evaluate(() => [...document.querySelectorAll('[role=dialog]')].map((d) => d.innerText.slice(0, 900))) }
    await s.cap('compte')
    await p.keyboard.press('Escape')
  }
  // cloche
  await s.aller('/apps', 800)
  await p.locator('header button[aria-label^="Notifications"]').click(); await p.waitForTimeout(1200)
  await s.cap('compte')
  R.cloche = await p.evaluate(() => [...document.querySelectorAll('[role=dialog] a, [role=dialog] button, [role=menu] a, [role=menu] button, [data-radix-popper-content-wrapper] a, [data-radix-popper-content-wrapper] button')].map((e) => (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 50) + (e.getAttribute('href') ? ' -> ' + e.getAttribute('href') : '')))
  await p.keyboard.press('Escape')
  // palette
  const pal = {}
  for (const mot of ['mot de passe', 'paramètres', 'notifications', '2FA']) {
    await s.aller('/apps', 500)
    await p.keyboard.press('Control+k'); await p.waitForTimeout(500)
    await p.keyboard.type(mot, { delay: 30 }); await p.waitForTimeout(1200)
    pal[mot] = await p.evaluate(() => (document.querySelector('[role=dialog]')?.innerText || 'pas de dialogue').slice(0, 400))
    if (mot === 'mot de passe') await s.cap('compte')
    await p.keyboard.press('Escape')
  }
  R.palette = pal
  await s.fin(`02-compte-${vue}-${role}`)
  console.log(role, 'ok')
}
