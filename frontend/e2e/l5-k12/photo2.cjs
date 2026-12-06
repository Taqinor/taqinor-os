const c = require('./commun.cjs')
const ID = 83
;(async () => {
  const { ctx, p } = await c.ouvrir('C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/prof-photo')
  await c.connecter(p)
  await p.goto(`/visites/${ID}`); await c.fermerAccueil(p); await p.getByTestId('visite-entete').waitFor()
  await p.evaluate(() => { window.__toasts = []; new MutationObserver(() => { document.querySelectorAll('[data-sonner-toast], [role=alert], [data-toast]').forEach((e) => { const t = e.innerText.trim(); if (t && !window.__toasts.includes(t)) window.__toasts.push(t) }) }).observe(document.body, { subtree: true, childList: true, characterData: true }) })
  await ctx.setOffline(true)
  await p.getByRole('button', { name: 'Ajouter une photo' }).first().click()
  await p.locator('input[type=file]').first().setInputFiles('photo.png')
  await p.waitForTimeout(5000)
  console.log(JSON.stringify(await p.evaluate(() => window.__toasts)))
  await ctx.close()
})()
