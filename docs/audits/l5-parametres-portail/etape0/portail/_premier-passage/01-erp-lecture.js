const L = require('./lib')
;(async () => {
  const out = {}
  for (const [role, nom] of [['directeur', 'anon_admin'], ['responsable', 'anon_resp'], ['commercial', 'anon_commercial'], ['tech', 'anon_tech']]) {
    const j = { console: [], reseau: [], ecrans: {} }
    out[role] = j
    const { b, page } = await L.ouvrir('bureau', j)
    try {
      await L.connexion(page, nom)
      j.apresLogin = page.url()
      j.menu = await page.evaluate(() => [...document.querySelectorAll('aside a, aside button, nav a, nav button')].map((e) => e.textContent.trim()).filter(Boolean))
      await L.cap(page, `bureau-${role}-accueil-1`)
      const t0 = Date.now()
      await page.goto(L.BASE + '/portail/administration'); await L.calme(page)
      j.msAdmin = Date.now() - t0
      j.urlAdmin = page.url()
      await L.cap(page, `bureau-${role}-admin-0`)
      j.ecrans.admin = await L.mesure(page)
      j.texteAdmin = await L.texte(page, 2500)
      if (role === 'directeur' || role === 'responsable') {
        const tabs = await page.getByRole('tab').allTextContents()
        for (let i = 0; i < tabs.length; i++) {
          await page.getByRole('tab').nth(i).click(); await L.calme(page)
          await L.cap(page, `bureau-${role}-admin-onglet${i + 1}`)
          j.ecrans['onglet' + (i + 1)] = { nom: tabs[i], ...(await L.mesure(page)), texte: (await page.locator('main').first().innerText().catch(() => L.texte(page))).slice(0, 2500),
            boutons: await page.locator('main button').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.textContent.trim() || e.getAttribute('aria-label') || e.title)) }
        }
      }
    } catch (e) { j.erreur = String(e).slice(0, 600); await L.cap(page, `bureau-${role}-erreur`).catch(() => {}) }
    await b.close()
  }
  L.ecrire('01-erp-lecture.json', out)
})()
