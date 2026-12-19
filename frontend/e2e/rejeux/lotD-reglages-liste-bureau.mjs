// Rejeu lot D, script 5 : réglages de simulation et liste des calepinages.
// Tâches : ACAL1736 (page de réglages, ligne « arrêts / Uc-Uv »), 1750 (API de la liste : `client_apercu` sans `ville`),
// 1749 (dossier à 148 panneaux sans `modules[]` : jamais « 0,00 kWc » à l'étape Panneaux ni dans la liste),
// 1747 (liste, thème clair, état de chargement : axe `color-contrast` sur `main`).
// ACAL1708 (société au premier jour) n'est plus rejouée ici : elle demande une société vierge, qu'un script ne fabrique pas
// sans toucher aux réglages de société ; un test la couvre (voir lotD-carte.md).
// Compte : celui que la ligne ACAL1757 nomme pour les documents (compte « docs »).
// Fenêtre : bureau 1440x900. Durée estimée : 1 minute.
// Dossier : clé de la fabrique `modules_vides_148` (variable CALEPINAGE_MODULES_VIDES), sans numéro par défaut : un dossier à
// 148 panneaux dont `modules[]` est vide. Absent : les deux preuves 1749 sont NON_PROUVE.
// Aucun réglage de société n'est modifié : la page de réglages est lue sans enregistrer (le socle refuse d'ailleurs ses écritures).
import AxeBuilder from '@axe-core/playwright'
import { rejeu, dossierFabrique } from './_commun.mjs'

await rejeu('lotD-reglages-liste-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, ouvrir, api, capture }) => {
  const idVides = dossierFabrique('modules_vides_148', { variable: 'CALEPINAGE_MODULES_VIDES' })
  const absentVides = { verdict: 'NON_PROUVE', texte_lu: null, note: 'dossier « modules_vides_148 » non fabriqué (variable CALEPINAGE_MODULES_VIDES) : voir lotD-carte.md, ACAL1749' }

  // ---- ACAL1736 : la table « arrêts » lisible, source « Saisie », jamais le JSON brut ----
  await ouvrir('/calepinage/reglages')
  await preuve('ACAL1736', 'Réglages de simulation : la ligne « arrêts / Uc / Uv » est une table lisible, source « Saisie », sans « Table structurée (JSON) »', async () => {
    const tables = page.locator('[data-testid^="calx69-table-"]')
    await tables.first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {})
    const bloc = page.locator('[data-testid^="calx69-table-"]').filter({ hasText: /\bUc\b/ }).first()
    if (!await bloc.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'repère incertain : aucune table calx69 contenant « Uc » (section Simulation non affichée ?)' }
    await bloc.scrollIntoViewIfNeeded().catch(() => {})
    const texte = (await bloc.innerText()).replace(/\s+/g, ' ')
    const corps = await lire('main, body')
    const brut = /Table structur[ée]e \(JSON\)/.test(corps || '')
    const saisie = /Saisie/.test(texte) || /Saisie/.test(await bloc.evaluate((el) => el.closest('section, div[class*="card" i], li')?.innerText || '').catch(() => ''))
    return { verdict: !brut && saisie ? 'PASS' : 'FAIL', texte_lu: `${texte.slice(0, 260)} ; « Table structurée (JSON) » ${brut ? 'PRÉSENT' : 'absent'} ; source « Saisie » ${saisie ? 'lue' : 'non lue'}` }
  })

  // ---- ACAL1750 : l'API de la liste ----
  const liste = await api('/api/django/calepinage/calepinages/')
  await preuve('ACAL1750', 'GET calepinages/ : `client_apercu` = { id, nom } sans clé `ville`', async () => {
    const lignes = Array.isArray(liste.corps) ? liste.corps : (liste.corps?.results ?? [])
    if (liste.statut !== 200 || !lignes.length) return { verdict: 'NON_PROUVE', texte_lu: `statut ${liste.statut}, ${lignes.length} ligne(s)` }
    const avecApercu = lignes.filter((l) => l.client_apercu)
    if (!avecApercu.length) return { verdict: 'NON_PROUVE', texte_lu: `statut 200, ${lignes.length} lignes, aucune n'a de client_apercu` }
    const clefs = [...new Set(avecApercu.flatMap((l) => Object.keys(l.client_apercu)))].sort()
    const ville = clefs.includes('ville')
    return { verdict: !ville && clefs.join(',') === 'id,nom' ? 'PASS' : 'FAIL', texte_lu: `statut 200 ; ${avecApercu.length}/${lignes.length} lignes avec client_apercu ; clés lues : ${clefs.join(', ')}` }
  })

  // ---- ACAL1749 : jamais « 0,00 kWc » (étape Panneaux, puis liste) ----
  if (idVides !== null) {
    await ouvrir(`/calepinage/${idVides}?onglet=fiches`)
    await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  }
  await preuve('ACAL1749', `Panneaux ${idVides} (148 panneaux, modules[] vide) : jamais « 0,00 kWc »`, async () => {
    if (idVides === null) return absentVides
    const t = await lire('[data-testid="cal-panneau-etape"], [data-testid="cal-coque"]')
    const v = juger(t, /0,00\s*kWc/, { absent: true })
    const kwc = (t || '').match(/\d[\d\s]*,\d{1,2}\s*kWc/)?.[0] ?? 'aucun chiffre en kWc lu'
    return { ...v, texte_lu: `${kwc} ; ${v.texte_lu?.slice(0, 200) ?? ''}` }
  })
  await ouvrir('/calepinage')
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
  await preuve('ACAL1749', `Liste : la carte du dossier ${idVides} ne dit jamais « 0,00 kWc »`, async () => {
    if (idVides === null) return absentVides
    const t = await lire(`[data-testid="cal-vignette-${idVides}"]`, { delai: 15_000 })
    if (t === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte du dossier absente de la première page de la liste (filtre ou pagination ?)' }
    return juger(t, /0,00\s*kWc/, { absent: true })
  })

  // ---- ACAL1747 : thème clair, liste en chargement, axe color-contrast ----
  await page.emulateMedia({ colorScheme: 'light' })
  const delai = (route) => setTimeout(() => route.fallback(), 6_000)
  const motifListe = (url) => /\/calepinage\/calepinages\/?$/.test(new URL(url).pathname)
  await page.route(motifListe, delai)
  await page.goto('/calepinage', { waitUntil: 'domcontentloaded' })
  // L'état de chargement : le compteur de la liste est monté alors que la réponse est retenue 6 s.
  await page.locator('[data-testid="liste-compteur"]').first().waitFor({ state: 'attached', timeout: 5_000 }).catch(() => {})
  await preuve('ACAL1747', 'Liste en chargement, thème clair : axe `color-contrast` sans violation sur `main`', async () => {
    const sombre = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    const compteur = await lire('[data-testid="liste-compteur"]', { delai: 3_000 })
    const axe = await new AxeBuilder({ page }).include('main').withRules(['color-contrast']).analyze()
    const n = axe.violations.reduce((s, v) => s + v.nodes.length, 0)
    return {
      verdict: !sombre && n === 0 ? 'PASS' : 'FAIL',
      texte_lu: `thème ${sombre ? 'SOMBRE (classe dark)' : 'clair'} ; compteur lu pendant le chargement : « ${compteur ?? 'absent'} » ; ${n} élément(s) en violation de color-contrast${n ? ` : ${axe.violations[0].nodes.slice(0, 3).map((x) => x.target.join(' ')).join(' | ')}` : ''}`,
      note: 'le compteur « 0 projet » en chargement se juge sur la capture',
    }
  })
  await page.unroute(motifListe, delai)
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
  await capture('liste-apres-chargement')
})
