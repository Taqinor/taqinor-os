const L = require('./lib')
;(async () => {
  const out = {}
  for (const vue of ['tel', 'bureau']) {
    const j = { console: [], reseau: [], ecrans: {} }
    out[vue] = j
    const { b, page } = await L.ouvrir(vue, j)
    const voir = async (cle, url) => {
      const avant = j.reseau.length
      const t0 = Date.now()
      const r = await page.goto(L.BASE + url).catch((e) => null)
      await L.calme(page)
      await L.cap(page, `${vue}-anonyme-${cle}-1`)
      j.ecrans[cle] = { demande: url, statut: r && r.status(), ms: Date.now() - t0, ...(await L.mesure(page)), texte: await L.texte(page, 900), reseau: j.reseau.slice(avant) }
    }
    await voir('connexion', '/login')
    await voir('espace-sans-session', '/portail/client')
    await voir('invitation-sans-jeton', '/portail/invitation/accepter')
    await voir('invitation-faux-jeton', '/portail/invitation/accepter?token=essai-l5-etape0')
    // saisie d'un mot de passe sur un faux jeton : que dit la page ?
    const p = page.locator('input[type="password"]')
    if (await p.count() >= 2) {
      await p.nth(0).fill('Essai-l5-etape0-xx'); await p.nth(1).fill('Essai-l5-etape0-xx')
      await page.locator('button[type="submit"]').click(); await L.calme(page)
      await L.cap(page, `${vue}-anonyme-invitation-faux-jeton-2`)
      j.ecrans.invitationFauxJetonEnvoi = await L.texte(page, 900)
    }
    for (const [cle, url] of [['mdp-oublie', '/mot-de-passe-oublie'], ['proposition', '/proposition/essai-l5-etape0'], ['suivi', '/suivi/essai-l5-etape0'], ['payer', '/payer/essai-l5-etape0'], ['acte', '/acte/essai-l5-etape0']]) await voir(cle, url)
    await b.close()
  }
  L.ecrire('02-sans-compte.json', out)
})()
