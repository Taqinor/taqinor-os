const c = require('./commun.cjs')
;(async () => {
  const { ctx, p } = await c.ouvrir('C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/prof-prix')
  await c.connecter(p)
  for (const u of ['/visites', '/visites/96', '/visites/78']) {
    await p.goto(u); await c.fermerAccueil(p); await p.waitForTimeout(3000)
    for (const off of [false, true]) {
      await ctx.setOffline(off); await p.waitForTimeout(800)
      const t = await p.locator('body').innerText()
      console.log(u, off ? 'hors ligne' : 'en ligne', JSON.stringify(t.match(/\b(MAD|DH|TTC|HT)\b/g) || []))
    }
    await ctx.setOffline(false)
  }
  await ctx.close()
})()
