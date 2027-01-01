import { session, go, texte, measure, ECRAN } from './outils.mjs'
for (const [role, view] of [['dir','bur'],['resp','bur'],['com','bur'],['tech','bur'],['com','tel'],['tech','tel']]) {
  const s = await session(role, view); const { page, log, shot } = s
  await go(page, '/ged')
  const champ = page.getByPlaceholder(/Nom, description/)
  log.m.r = {}
  for (const q of ['essai-l5-etape0-dir', 'Zorglubex', 'dir']) {
    await champ.fill(q)
    const t = Date.now()
    await page.getByRole('button', { name: /^rechercher$/i }).click()
    await page.waitForLoadState('networkidle').catch(() => {}); log.m.r[q] = { ms: Date.now() - t }
    await page.waitForTimeout(1200)
    await shot(`recherche-1-${q}`)
    log.m.r[q].txt = (await texte(page, 3000, 'main')).split('Assistant documentaire')[0].slice(-200) + ' || ' + (await texte(page, 3000, 'main')).slice(150, 900)
  }
  await champ.fill('essai-l5-etape0-dir'); await page.getByRole('button', { name: /^rechercher$/i }).click(); await page.waitForTimeout(1500)
  const res = page.getByRole('button', { name: /essai-l5-etape0-dir\.pdf/ }).or(page.getByText('essai-l5-etape0-dir.pdf', { exact: true })).first()
  if (await res.count()) { await res.click(); await page.waitForTimeout(1800); await shot('recherche-2-clic-resultat'); log.m.clic = await texte(page, 400, '[role=dialog]').catch(() => 'aucun dialogue; url ' + page.url()) }
  else log.m.clic = 'aucun resultat cliquable'
  log.m.ov = await page.evaluate(() => [document.querySelector('main').scrollWidth, innerWidth])
  console.log(role, view, JSON.stringify(log.m.r).slice(0, 900), '\nCLIC', String(log.m.clic).replace(/\n/g, ' / ').slice(0, 200), log.m.ov, log.net.slice(0, 3))
  await s.done(`19-recherche-${view}-${role}`)
}
