const c = require('./commun.cjs')
const ID = 83
;(async () => {
  const { ctx, p } = await c.ouvrir('C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/prof-photo')
  await c.connecter(p)
  p.on('requestfailed', (r) => { if (/photos/.test(r.url())) console.log('  [requestfailed]', r.method(), r.url(), r.failure() && r.failure().errorText) })
  p.on('response', (r) => { if (/photos/.test(r.url())) console.log('  [response]', r.status(), r.url()) })
  await p.goto(`/visites/${ID}`); await c.fermerAccueil(p); await p.getByTestId('visite-entete').waitFor()
  for (const mode of ['en ligne', 'hors ligne']) {
    if (mode === 'hors ligne') await ctx.setOffline(true)
    await p.getByRole('button', { name: 'Ajouter une photo' }).first().click()
    await p.locator('input[type=file]').first().setInputFiles('photo.png')
    await p.waitForTimeout(5000)
    console.log(mode, JSON.stringify((await p.locator('[role=status],[role=alert],li[role=status],[data-sonner-toast]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')).filter((t) => /Photo|photo/.test(t))))
  }
  await ctx.close()
  const r = await c.api(); console.log(JSON.stringify(c.resume(await c.serveur(r, ID))))
})()
