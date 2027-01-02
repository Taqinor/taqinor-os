const L = require('./lib')
;(async () => {
  const j = { console: [], reseau: [] }
  const { b, ctx, page } = await L.ouvrir('tel', j)
  // A. invitation : lien faux, temps avant le message
  await page.goto(L.BASE + '/portail/invitation/accepter?token=essai-l5-etape0'); await L.calme(page)
  await page.locator('input[type="password"]').nth(0).fill('Essai-l5-etape0-xx')
  await page.locator('input[type="password"]').nth(1).fill('Essai-l5-etape0-xx')
  let t0 = Date.now()
  await page.locator('button[type="submit"]').click()
  await page.getByText(/Invitation introuvable/).waitFor({ timeout: 30000 }).catch(() => {})
  j.msErreurInvitation = Date.now() - t0
  await page.waitForTimeout(400)
  await L.cap(page, 'tel-anonyme-invitation-faux-jeton-3')
  j.champsInvitation = await page.locator('input').evaluateAll((els) => els.map((e) => ({ type: e.type, autocomplete: e.autocomplete, minlength: e.minLength })))
  // B. mot de passe refusé à la connexion (compte qui n'existe pas) : aide proposée ?
  await page.goto(L.BASE + '/login'); await L.calme(page)
  await page.getByPlaceholder('Entrez votre identifiant').fill('essai-l5-etape0')
  await page.locator('input[type="password"]').fill('Essai-l5-etape0-xx')
  t0 = Date.now()
  await page.locator('button[type="submit"]').click()
  await page.getByText(/Aucun compte actif/).waitFor({ timeout: 30000 }).catch(() => {})
  j.msRefusConnexion = Date.now() - t0
  await L.cap(page, 'tel-anonyme-connexion-refus-2')
  j.liensConnexion = await page.locator('a,button').evaluateAll((els) => els.map((e) => (e.textContent || e.getAttribute('aria-label') || '').trim()))
  j.texteRefus = await L.texte(page, 600)
  // C. routes client directes sans session
  j.routes = {}
  for (const r of ['/portail/client/devis', '/portail/client/factures', '/portail/client/mot-de-passe']) {
    await page.goto(L.BASE + r); await L.calme(page, 300)
    j.routes[r] = page.url().replace(L.BASE, '')
  }
  await b.close()
  // D. téléphone réglé en arabe : la connexion et l'invitation suivent-elles ?
  const { chromium } = require('C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright')
  const b2 = await chromium.launch()
  const c2 = await b2.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ar-MA' })
  const p2 = await c2.newPage()
  j.arabe = {}
  for (const [k, u] of [['connexion', '/login'], ['invitation', '/portail/invitation/accepter?token=essai-l5-etape0']]) {
    await p2.goto(L.BASE + u); await L.calme(p2)
    await L.cap(p2, `tel-anonyme-arabe-${k}-1`)
    j.arabe[k] = { texte: await L.texte(p2, 400), lang: await p2.evaluate(() => document.documentElement.lang), dir: await p2.evaluate(() => document.documentElement.dir) }
  }
  await b2.close()
  L.ecrire('03-sans-compte-suite.json', j)
  console.log(JSON.stringify(j, null, 1).slice(0, 4000))
})()
