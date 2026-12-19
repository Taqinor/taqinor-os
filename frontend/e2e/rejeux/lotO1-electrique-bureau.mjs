// Lot O1 — étape Électrique du dossier 1969, bureau 1440 x 900, lecture seule (aucun « Enregistrer », aucun envoi).
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// Dossier : 1969 (copie de revue citée par le plan). ACAL1938 demande ce dossier sans norme choisie ; ACAL1944 demande une machine à GPU.
// Preuves : ACAL1937, 1936, 1938, 1944.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { aJuger, ouvrirCal, premierEntier, texteBrut } from './lotO1-aide.mjs'

const ELEC = dossierFabrique('toit_plein_20', { variable: 'CAL_ELEC', defaut: 1969 })

await rejeu('lotO1-electrique-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, cliquerEtAttendre, ouvrir }) => {
  // ACAL1937 — le même nombre de points à régler au rail, à la pastille, à la ligne « Dossier électrique » et au Verdict.
  await ouvrirCal(ouvrir, page, ELEC, { etape: 'electrique' })
  await preuve('ACAL1937', 'même nombre de points (4) au rail, à la pastille, sur la ligne du dossier et au Verdict ; pas « À compléter : 10 points »', async () => {
    const rail = await lire(page.getByTestId('cal-etape-electrique'))
    const pastille = await lire(page.getByTestId('cal-electrique-synthese'))
    const ligne = await lire(page.locator('[data-testid^="cal-pret-ligne"]', { hasText: 'Dossier électrique' }))
    // Le Verdict n'est pas sur l'écran Électrique : c'est l'onglet expert « Verdict électrique » (atelier/onglets.js::verdict-electrique).
    // Sa phrase « Dossier électrique : » n'a aucun chiffre ; le nombre est celui du badge voisin (« Bloquant : N points du dossier »)
    // ou, à défaut, le nombre de motifs qui « l'empêchent ».
    await ouvrirCal(ouvrir, page, ELEC, { etape: 'electrique', onglet: 'verdict-electrique', mode: 'expert' })
    const verdict = await lire(page.getByTestId('calx249-global'), { delai: 20_000 })
    const empeches = await page.locator('li[data-testid^="calx249-empeche-"]').count()
    const nombres = [rail, pastille, ligne, verdict].map((t, i) => {
      if (t === null) return null
      if (i === 3 && !/\d/.test(t.replace('Dossier électrique', ''))) return empeches > 0 ? empeches : null
      return premierEntier((/(\d+)\s*(point|contrôle)/i.exec(t) || /(\d+)/.exec(t) || [])[1] || '')
    })
    const lu = `rail « ${rail} » ; pastille « ${pastille} » ; ligne « ${ligne} » ; verdict « ${verdict} » (motifs listés : ${empeches})`
    if (nombres.some((n) => n === null)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: `nombres lus : ${nombres.join(', ')} (un des quatre endroits est introuvable : repère incertain)` }
    const meme = nombres.every((n) => n === nombres[0])
    const dix = /À compléter : 10 points/.test(lu)
    return { verdict: meme && !dix ? 'PASS' : 'FAIL', texte_lu: lu, note: `nombres lus : ${nombres.join(', ')}` }
  })

  // ACAL1936 — chaque « Régler » amène sa section dans la partie visible (jugement sur capture 1440 x 900).
  for (const ligne of ['Dossier électrique', 'Chutes de tension', 'Terre et protections']) {
    await ouvrirCal(ouvrir, page, ELEC, { etape: 'electrique' })
    await preuve('ACAL1936', `« Régler » de « ${ligne} » : la section arrive dans la partie visible`, async () => {
      const cible = page.locator('[data-testid^="cal-pret-ligne"]', { hasText: ligne })
      const regler = cible.locator('[data-testid^="cal-pret-regler"]').or(cible.getByRole('button', { name: /Régler/ })).or(cible.getByRole('link', { name: /Régler/ }))
      if (!(await regler.count())) return { verdict: 'NON_PROUVE', texte_lu: await texteBrut(page, cible, 2_000), note: 'pas de « Régler » sur cette ligne (le point est peut-être déjà réglé)' }
      const urlAvant = page.url()
      // « Régler » change l'adresse (autre onglet) ou donne le focus à la case à régler : on attend l'un ou l'autre (borné), jamais un délai.
      const { parti } = await cliquerEtAttendre(regler.first(), { apres: () => page.waitForFunction((u) => {
        const e = document.activeElement
        const surRegler = !!(e && e.closest && e.closest('[data-testid^="cal-pret-regler"]'))
        return location.href !== u || (!!e && e !== document.body && !surRegler)
      }, urlAvant, { timeout: 15_000 }) })
      const sectionVue = await page.evaluate(() => {
        const e = document.activeElement
        const r = e && e !== document.body ? e.getBoundingClientRect() : null
        const ouverte = document.querySelector('[data-testid^="cal-electrique-section-"][data-state="open"]')
        const o = ouverte ? ouverte.getBoundingClientRect() : null
        return `${r ? `élément actif ${e.tagName.toLowerCase()} à y ${Math.round(r.top)} px (fenêtre ${innerHeight} px)` : 'aucun élément actif'}${o ? ` ; section ouverte à y ${Math.round(o.top)} px, bas ${Math.round(o.bottom)} px` : ''}`
      })
      if (!parti) return { verdict: 'NON_PROUVE', texte_lu: sectionVue, note: 'ni changement d\'adresse ni focus après « Régler » : le geste n\'a rien amené' }
      return aJuger(`adresse ${page.url().replace(/^.*\/calepinage\//, '/calepinage/')} ; ${sectionVue}`, 'la section réglée est dans la partie visible de la fenêtre')
    })
  }

  // ACAL1938 — sans norme : la phrase du serveur nomme « le cheminement des câbles », jamais la clé technique.
  await ouvrirCal(ouvrir, page, ELEC, { etape: 'electrique', onglet: 'cheminement-cables', mode: 'expert' })
  await preuve('ACAL1938', 'Cheminement & câbles : « Ce que le serveur n\'a pas pu calculer » dit « le cheminement des câbles »', async () => {
    const titre = page.getByText(/Ce que le serveur n.a pas pu calculer/).first()
    const dit = await lire(titre)
    const bloc = await texteBrut(page, titre.locator('xpath=..'), 3_000)
    const lu = `titre « ${dit} » ; bloc « ${(bloc || '').slice(0, 300)} »`
    if (dit === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'bloc absent : le dossier a-t-il une norme choisie ? (état attendu : sans norme)' }
    if (/electrical\.cheminements/.test(bloc || '')) return { verdict: 'FAIL', texte_lu: lu }
    return { verdict: /le cheminement des câbles/.test(bloc || '') ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1944 — carte à GPU : « Chaîne 1 » et la pastille « Onduleur » sur la carte (rendu 3D : jugé sur capture).
  await ouvrirCal(ouvrir, page, ELEC, { etape: 'electrique' })
  await preuve('ACAL1944', 'sur une machine à GPU : « Chaîne 1 » et la pastille « Onduleur » sont lisibles sur la carte', async () => {
    // Rendu 3D : la carte WebGL pose ses repères en DOM quand elle est prête ; on les attend (borné), sans délai aveugle.
    await page.waitForFunction(() => document.querySelectorAll('.maplibregl-marker').length > 0, null, { timeout: 30_000 }).catch(() => {})
    const reperes = await page.locator('.maplibregl-marker, .maplibregl-canvas-container').evaluateAll(
      (els) => els.map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 6))
    return aJuger(`textes posés sur la carte : ${reperes.join(' / ') || 'aucun lu dans le DOM'}`, '« Chaîne 1 » et la pastille « Onduleur » sont visibles et non coupées (machine à GPU requise)')
  })
})
