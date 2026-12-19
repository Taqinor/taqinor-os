// Lot O1 — étape Électrique du dossier 1969, bureau 1440 x 900, lecture seule (aucun « Enregistrer », aucun envoi).
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// Dossier : 1969 (copie de revue citée par le plan). ACAL1938 demande ce dossier sans norme choisie ; ACAL1944 demande une machine à GPU.
// Preuves : ACAL1937, 1936, 1938, 1944.
import { rejeu, dossier } from './_commun.mjs'
import { aJuger, ouvrirCal, premierEntier, texteBrut } from './lotO1-aide.mjs'

const ELEC = dossier('CAL_ELEC', 1969)

await rejeu('lotO1-electrique-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir }) => {
  // ACAL1937 — le même nombre de points à régler au rail, à la pastille, à la ligne « Dossier électrique » et au Verdict.
  await ouvrirCal(ouvrir, page, ELEC, { etape: 'electrique' })
  await preuve('ACAL1937', 'même nombre de points (4) au rail, à la pastille, sur la ligne du dossier et au Verdict ; pas « À compléter : 10 points »', async () => {
    const rail = await lire(page.getByTestId('cal-etape-electrique'))
    const pastille = await lire(page.getByTestId('cal-electrique-synthese'))
    const ligne = await lire(page.locator('[data-testid^="cal-pret-ligne"]', { hasText: 'Dossier électrique' }))
    const verdict = await lire(page.getByText(/Dossier électrique\s*:/))
    const nombres = [rail, pastille, ligne, verdict].map((t) => (t === null ? null : premierEntier((/(\d+)\s*(point|contrôle)/i.exec(t) || /(\d+)/.exec(t) || [])[1] || '')))
    const lu = `rail « ${rail} » ; pastille « ${pastille} » ; ligne « ${ligne} » ; verdict « ${verdict} »`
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
      await cliquer(regler)
      await page.waitForTimeout(2000)
      const sectionVue = await page.evaluate(() => {
        const e = document.activeElement
        const r = e && e !== document.body ? e.getBoundingClientRect() : null
        return r ? `élément actif ${e.tagName.toLowerCase()} à y ${Math.round(r.top)} px (fenêtre 900 px)` : 'aucun élément actif'
      })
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
    await page.waitForTimeout(3000)
    const reperes = await page.locator('.maplibregl-marker, .maplibregl-canvas-container').evaluateAll(
      (els) => els.map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 6))
    return aJuger(`textes posés sur la carte : ${reperes.join(' / ') || 'aucun lu dans le DOM'}`, '« Chaîne 1 » et la pastille « Onduleur » sont visibles et non coupées (machine à GPU requise)')
  })
})
