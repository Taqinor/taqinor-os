const c = require('./commun.cjs')
const DIR = 'C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/prof-reouvrir-' + (process.env.MOTEUR || 'webkit')
;(async () => {
  let { ctx, p } = await c.ouvrir(DIR)
  await c.connecter(p)
  await p.goto('/visites'); await c.fermerAccueil(p); await p.waitForTimeout(3000)
  await p.goto('/visites/96'); await p.getByTestId('visite-entete').waitFor()
  const sw = await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 45000 }).then(() => true).catch(() => false)
  console.log('SW contrôle la page', sw)
  await ctx.close()
  ;({ ctx, p } = await c.ouvrir(DIR)); await ctx.setOffline(true)
  for (const u of ['/visites', '/visites/96']) {
    const ok = await p.goto(u, { timeout: 20000 }).then(() => 'chargée').catch((e) => 'ÉCHEC ' + e.message.split('\n')[0])
    await p.waitForTimeout(4000)
    console.log('appli rouverte hors ligne', u, ok, '|', (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 220))
    await p.screenshot({ path: `${c.SHOTS}/finale-C-reouverture-hors-ligne-${process.env.MOTEUR || 'webkit'}-${u.replace(/\//g, '_')}.png` }).catch(() => {})
  }
  await ctx.close()
})()
