// Rejeu lot D, script 4 : l'atelier Expert sur quatre dossiers de la copie de revue (lectures seules).
// Tâches : ACAL1746 (calepinage 1974, quatre cartes chiffrées de l'étape Panneaux), 1741 (calepinage 2018, « ? » du P90),
// 1742 (calepinage 1977, « ? » de l'horizon), 1743 (calepinage 2018, « Ce que le serveur n'a pas pu calculer »).
// Compte : celui que la ligne ACAL1757 nomme pour le parcours expert (compte « b4 » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : bureau 1440x900 (c'est la taille de la preuve d'ACAL1746). Durée estimée : 1 à 2 minutes.
// Dossiers : 1974, 2018, 1977 (variables CALEPINAGE_QUATRE_CARTES, CALEPINAGE_PRODUCTION, CALEPINAGE_ECONOMIE).
// Rien n'est enregistré : les « ? » s'ouvrent et se referment, aucune saisie.
import { rejeu, dossier } from './_commun.mjs'
import { sonderPourquoi } from './lotD-outils.mjs'

await rejeu('lotD-expert-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir }) => {
  const idCartes = dossier('CALEPINAGE_QUATRE_CARTES', 1974)
  const idProduction = dossier('CALEPINAGE_PRODUCTION', 2018)
  const idEconomie = dossier('CALEPINAGE_ECONOMIE', 1977)
  const aller = async (id, query) => {
    await ouvrir(`/calepinage/${id}${query}`)
    await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  }

  // ---- ACAL1746 : quatre cartes, deux lignes de deux, sans chevauchement ni débordement ----
  let atteint = false
  for (const onglet of ['fiches', 'affectation']) {
    await aller(idCartes, `?onglet=${onglet}&mode=expert`)
    atteint = await page.locator('[data-testid="cal-atelier-panneaux"] dl').first().waitFor({ state: 'visible', timeout: 6_000 }).then(() => true, () => false)
    if (atteint) break
  }
  if (!atteint) {
    // Dernier recours : le rail, bouton « Panneaux ».
    await cliquer('[data-testid="cal-etape-panneaux"]').catch(() => {})
    atteint = await page.locator('[data-testid="cal-atelier-panneaux"] dl').first().waitFor({ state: 'visible', timeout: 6_000 }).then(() => true, () => false)
  }
  await preuve('ACAL1746', `Expert ${idCartes}, étape Panneaux : quatre cartes chiffrées sur deux lignes de deux, libellés entiers, sans chevauchement ni débordement`, async () => {
    if (!atteint) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'repère incertain : cal-atelier-panneaux introuvable en Expert (onglets fiches et affectation essayés)' }
    const m = await page.locator('[data-testid="cal-atelier-panneaux"] dl').first().evaluate((dl) => {
      const cadre = dl.getBoundingClientRect()
      const cartes = [...dl.children].map((c) => {
        const r = c.getBoundingClientRect()
        const t = c.querySelector('dt')
        return { libelle: (t?.innerText || '').trim(), x1: r.left, x2: r.right, y1: r.top, y2: r.bottom, coupe: t ? t.scrollWidth > t.clientWidth + 1 : false }
      })
      return { cadreDroite: cadre.right, cartes }
    })
    const lignes = [...new Set(m.cartes.map((c) => Math.round(c.y1)))]
    const chevauche = m.cartes.some((a, i) => m.cartes.some((b, j) => j > i && a.x1 < b.x2 - 1 && b.x1 < a.x2 - 1 && a.y1 < b.y2 - 1 && b.y1 < a.y2 - 1))
    const deborde = m.cartes.some((c) => c.x2 > m.cadreDroite + 1)
    const coupe = m.cartes.filter((c) => c.coupe).map((c) => c.libelle)
    const parLigne = lignes.map((y) => m.cartes.filter((c) => Math.round(c.y1) === y).length)
    const ok = m.cartes.length === 4 && lignes.length === 2 && parLigne.every((n) => n === 2) && !chevauche && !deborde && coupe.length === 0
    return {
      verdict: ok ? 'PASS' : 'FAIL',
      texte_lu: `${m.cartes.length} cartes (${m.cartes.map((c) => c.libelle).join(' | ')}) ; ${lignes.length} ligne(s) de ${parLigne.join('+')} ; chevauchement ${chevauche ? 'OUI' : 'non'} ; débordement à droite ${deborde ? 'OUI' : 'non'} ; libellés coupés : ${coupe.join(', ') || 'aucun'}`,
      note: 'à confirmer par un relecteur sur la capture (« Factures du lead » et « Brouillon » côte à côte)',
    }
  })

  // ---- ACAL1741 : « ? » du P90 dans les détails statistiques (2018) ----
  await aller(idProduction, '?onglet=production&mode=expert')
  await preuve('ACAL1741', `Production ${idProduction}, détails statistiques : le « ? » du P90 dit « Cette valeur n'est pas publiée : <raison> » sans unité ; « Pourquoi ce chiffre ? » cite la dégradation annuelle de la fiche du module`, async () => {
    const detail = page.getByText(/d[ée]tails? statistiques?/i).first()
    if (await detail.count()) await detail.click({ timeout: 3_000 }).catch(() => {})
    await page.waitForTimeout(500)
    const zone = '[data-testid="cal-onglet-panneau"], [data-testid="cal-coque"]'
    const p90 = await sonderPourquoi(page, zone, /p90/i)
    if (p90.texte === null) return { verdict: 'NON_PROUVE', texte_lu: `« ? » lus : ${p90.lues.join(', ') || 'aucun'} sur ${p90.total}`, note: 'repère incertain : aucun « ? » de P90 trouvé (dossier sans P90 publié ou détails statistiques repliés)' }
    const nonPublie = /Cette valeur n.est pas publi[ée]e?\s*:/i.test(p90.texte)
    const sansUnite = !/\b(kWh|MWh|MAD|%)\b/.test(p90.texte.replace(/Cette valeur n.est pas publi[ée]e?\s*:/i, '').slice(0, 40))
    const degradation = await sonderPourquoi(page, zone, /d[ée]gradation annuelle de la fiche du module/i)
    const okDegradation = degradation.texte !== null
    return {
      verdict: nonPublie && sansUnite && okDegradation ? 'PASS' : (nonPublie && sansUnite ? 'NON_PROUVE' : 'FAIL'),
      texte_lu: `« ? » ${p90.grandeur} : ${p90.texte.slice(0, 260)} ; phrase sur la dégradation : ${degradation.texte ? degradation.texte.slice(0, 200) : 'introuvable'}`,
      note: okDegradation ? undefined : 'la phrase sur la dégradation annuelle n\'est pas trouvée dans un « ? » de cet écran : repère incertain',
    }
  })

  // ---- ACAL1743 : omissions de « Cheminement & câbles » en français (2018) ----
  await aller(idProduction, '?onglet=cheminement-cables&mode=expert')
  await preuve('ACAL1743', `Cheminement & câbles ${idProduction} : « Ce que le serveur n'a pas pu calculer » commence par « Cheminements de câble — » et non « electrical.cheminements — »`, async () => {
    const t = await lire('[data-testid="calx229-omissions"]')
    if (t === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc calx229-omissions absent : ce dossier n\'a pas d\'omission, ou le repère est incertain' }
    const brut = /electrical\./.test(t)
    const bon = /Cheminements de c[âa]ble\s*[—-]/.test(t)
    return { verdict: bon && !brut ? 'PASS' : 'FAIL', texte_lu: t.slice(0, 300) }
  })

  // ---- ACAL1742 : « ? » de l'horizon économique (1977) ----
  await aller(idEconomie, '?onglet=economie&mode=expert')
  await preuve('ACAL1742', `Économie ${idEconomie} : le « ? » de l'horizon dit « 25 ans »`, async () => {
    const zone = '[data-testid="cal-onglet-panneau"], [data-testid="cal-coque"]'
    const horizon = await sonderPourquoi(page, zone, /horizon/i)
    if (horizon.texte === null) return { verdict: 'NON_PROUVE', texte_lu: `« ? » lus : ${horizon.lues.join(', ') || 'aucun'} sur ${horizon.total}`, note: 'repère incertain : aucun « ? » d\'horizon trouvé' }
    return { verdict: /25\s*ans/.test(horizon.texte) ? 'PASS' : 'FAIL', texte_lu: `« ? » ${horizon.grandeur} : ${horizon.texte.slice(0, 260)}` }
  })
})
