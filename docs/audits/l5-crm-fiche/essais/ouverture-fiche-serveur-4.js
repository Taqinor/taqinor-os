// Serveur simulé : 4 requêtes traitées à la fois, 300 ms chacune (modèle d'un serveur à 4 processus).
// Mesure : délai entre le départ de GET crm/leads/1 et l'arrivée de la réponse des étapes du suivi.
const { chromium } = require('/opt/node22/lib/node_modules/playwright')
const LEAD = { id: 1, nom: 'Alpha', prenom: 'Exemple', telephone: '+212600000011', owner: 5, stage: 'CONTACTED', devis: [], tags: '', lock_version: 3 }
;(async () => {
  const b = await chromium.launch()
  for (let essai = 0; essai < 3; essai += 1) {
    const page = await b.newPage({ viewport: { width: 1440, height: 900 } })
    let actifs = 0; const file = []; const vues = []; let t0 = null
    const place = () => new Promise((r) => { if (actifs < 4) { actifs += 1; r() } else file.push(r) })
    const rendre = () => { const s = file.shift(); if (s) s(); else actifs -= 1 }
    await page.route(/\/api\/(django|fastapi|ia)\//, async (route) => {
      const url = new URL(route.request().url()); const p = url.pathname.replace(/^\/api\/django/, '')
      if (t0 === null) t0 = Date.now()
      const v = { p, q: url.search, depart: Date.now() - t0 }; vues.push(v)
      await place(); await new Promise((r) => setTimeout(r, 300)); rendre()
      v.fin = Date.now() - t0
      const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
      if (p === '/auth/me/') return json({ id: 5, username: 'moi', portee: 'interne', menu_tier: 'responsable', permissions: ['crm_voir', 'crm_creer', 'crm_modifier'], modules_desactives: [], is_staff: false })
      if (p === '/crm/leads/1/') return json(LEAD)
      return json(/(s|historique|journal)\/$/.test(p) && !/compteurs|stats|settings|parametres|progress|me\//.test(p) ? [] : {})
    })
    await page.goto('http://localhost:5198/crm/leads/1')
    await page.waitForTimeout(7000)
    const lead = vues.find((v) => v.p === '/crm/leads/1/')
    const etapes = vues.find((v) => v.p === '/crm/relance-etapes/' && v.q.includes('scope=lead'))
    const avantEtapes = vues.filter((v) => v.depart >= lead.depart && v.depart <= etapes.fin && v !== lead && v !== etapes).length
    console.log(`essai ${essai + 1} : ${vues.length} requêtes ; auth/me ×${vues.filter((v) => v.p === '/auth/me/').length} ; fiche demandée à ${lead.depart} ms ; étapes reçues ${etapes.fin - lead.depart} ms après ; ${avantEtapes} autres requêtes parties avant la réponse des étapes`)
    await page.close()
  }
  await b.close()
})()
