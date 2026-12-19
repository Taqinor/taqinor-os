// Lot B — étape Électrique sur les calepinages 1992, 1977, 1998, 2003, 2008 (et 1553 sur deux villes). Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1512, 1549, 1548, 1541, 1542, 1535, 1553 (lectures), puis 1550, 1551, 1509, 1547 (gestes qui enregistrent, EN DERNIER).
// Dossiers par défaut (copie de revue) : 1992 (CALEPINAGE_ELEC_1992), 1977 (CALEPINAGE_IMPORT), 1998 (CALEPINAGE_DOSSIERS),
//   2003 (CALEPINAGE_3_PANS), 2008 (CALEPINAGE_OPTIMISEURS).
//   CALEPINAGE_CASABLANCA, CALEPINAGE_FES (sans défaut) : deux calepinages identiques sauf la ville (ACAL1553).
//   PLAN_VALIDE_CSV (sans défaut) : chemin d'un CSV `module;chaine;mppt;onduleur` VALIDE pour 1977 (ACAL1535) ;
//   le fichier fautif de l'ACAL1542 est écrit dans le dossier temporaire du système, jamais dans le dépôt.
// Gestes qui enregistrent : ACAL1550 (réponse « arrêt rapide » de 1992, remise à sa valeur d'origine en fin de script),
//   ACAL1547 (parcours du pan 1 de 2003). Aucun brouillon n'est créé : ce sont des réglages de dossiers de revue.
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rejeu, dossier } from './_commun.mjs'
import { optionnel, pivot, urlAtelier, dossierAbsent, nu, texteCorps, compter, espionReponses } from './lotB-outils.mjs'

const D1992 = dossier('CALEPINAGE_ELEC_1992', 1992)
const IMPORT = dossier('CALEPINAGE_IMPORT', 1977)
const DOSSIERS = dossier('CALEPINAGE_DOSSIERS', 1998)
const TROIS_PANS = dossier('CALEPINAGE_3_PANS', 2003)
const OPTIMISEURS = dossier('CALEPINAGE_OPTIMISEURS', 2008)
const CASABLANCA = optionnel('CALEPINAGE_CASABLANCA')
const FES = optionnel('CALEPINAGE_FES')
const PLAN_VALIDE = optionnel('PLAN_VALIDE_CSV')

async function extrait(page, expression) {
  const texte = await texteCorps(page)
  const m = texte.match(expression)
  return m ? texte.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40) : null
}

await rejeu('lotB-electrique-dossiers-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, api }) => {
  // ── ACAL1512 — Raccordement : la phase des Saisies électriques est lue, plus redemandée ──
  await preuve('ACAL1512', 'GET raccordement/ : régime jugé avec 1 phase, source « saisie — phases (Saisies électriques) »', async () => {
    const { statut, corps } = await api(`${pivot(D1992)}raccordement/`)
    const brut = nu(JSON.stringify(corps ?? ''))
    const lu = `statut ${statut} · ${brut.slice(0, 300)}`
    if (statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: /saisie — phases \(Saisies électriques\)/.test(brut) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await ouvrir(urlAtelier(D1992, 'raccordement', { expert: true }))
  await lire('[data-testid="calx244-panneau"]')
  await preuve('ACAL1512', 'Onglet Raccordement réseau : plus de « Le nombre de phases du branchement n\'est pas saisi »', async () => {
    const redemande = await compter(page, /Le nombre de phases du branchement n.est pas saisi/)
    const regime = await lire('[data-testid="calx244-verdicts"]')
    const lu = `« nombre de phases… pas saisi » ×${redemande} · verdicts : ${nu(regime ?? '—').slice(0, 260)}`
    if (regime === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'liste des verdicts introuvable' }
    return { verdict: redemande === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1549 — Saisies électriques : proposition de températures ──
  await ouvrir(urlAtelier(D1992, 'saisies-electriques', { expert: true }))
  await lire('[data-testid="acal153-panneau"]')
  await preuve('ACAL1549', 'Proposition « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » + bouton « Utiliser ces températures »', async () => {
    const texte = await lire('[data-testid="acal974-proposition"]')
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne de proposition absente (épingle posée ? NOCT 45 sur le module d\'essai ?)' }
    const bouton = await lire('[data-testid="acal974-utiliser"]')
    const lu = `${nu(texte)} · bouton « ${nu(bouton ?? '—')} »`
    const bon = /Propos[ée]e — à confirmer : 4,18 °C \/ 72,59 °C \(TMY \+ NOCT de la fiche\)/.test(nu(texte)) && /Utiliser ces temp[ée]ratures/.test(nu(bouton ?? ''))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1548 — Dossiers réglementaires : « Vérifié le 19/10/2025 » ──
  await ouvrir(urlAtelier(DOSSIERS, 'dossiers'))
  await preuve('ACAL1548', 'Gabarit d\'essai : « Vérifié le 19/10/2025 » visible', async () => {
    const n = await compter(page, /V[ée]rifi[ée] le 19\/10\/2025/)
    const phrase = await extrait(page, /V[ée]rifi[ée] le 19\/10\/2025/)
    return n > 0
      ? { verdict: 'PASS', texte_lu: nu(phrase), note: 'avec ou sans fichier déposé : à confirmer avec un gabarit AVEC fichier (dit par la tâche)' }
      : { verdict: 'FAIL', texte_lu: `« Vérifié le 19/10/2025 » ×0 (gabarit d'essai posé avec verifie_le 2025-10-19 ?)` }
  })

  // ── ACAL1541 / 1542 / 1535 — import d'un plan de chaînes dans « Modifier une chaîne » (rien n'est enregistré) ──
  await ouvrir(urlAtelier(IMPORT, 'affectation', { expert: true }))
  await lire('[data-testid="acal631-import"]')
  await preuve('ACAL1541', 'Bouton « Choisir un fichier » : hauteur ≥ 44 px, aucun texte anglais du navigateur', async () => {
    const bouton = page.locator('[data-testid="acal1541-choisir"]')
    const boite = await bouton.boundingBox().catch(() => null)
    if (!boite) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton introuvable' }
    const bloc = nu(await page.locator('[data-testid="acal631-import"]').innerText())
    const anglais = /Choose File|No file chosen|Browse/i.test(bloc)
    const lu = `bouton « ${nu(await bouton.innerText())} » · hauteur ${Math.round(boite.height)} px · largeur ${Math.round(boite.width)} px · bloc « ${bloc.slice(0, 140)} »`
    return { verdict: boite.height >= 44 && !anglais ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1542', 'Import de plan-fautif.csv : « Ligne 6 » et « corrigez le fichier »', async () => {
    const fichier = join(tmpdir(), 'plan-fautif.csv')
    writeFileSync(fichier, ['module;chaine;mppt;onduleur', 'area-1#1;1;1;1', 'area-1#2;1;1;1', 'abc', 'area-1#3;1;1;1', 'area-1#99;1;1;1', ''].join('\n'))
    await page.locator('[data-testid="acal631-fichier"]').setInputFiles(fichier)
    const refus = await lire('[data-testid="acal631-refus"]')
    if (refus === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun refus affiché (la ligne 4 « abc » doit en produire un)' }
    const bon = /Ligne 6/.test(nu(refus)) && /corrigez le fichier/i.test(nu(refus))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: nu(refus), note: 'chaque refus nomme sa ligne (ligne 4 aussi) : à confirmer sur la capture' }
  })
  await preuve('ACAL1535', 'Import d\'un plan valide : le résumé dit « À compléter » (ou « Bloquant : 1 »), pas « Verdict du serveur : Prêt »', async () => {
    if (!PLAN_VALIDE) return dossierAbsent('PLAN_VALIDE_CSV', 'chemin d\'un CSV valide de 1977 (en-tête module;chaine;mppt;onduleur)')
    await page.locator('[data-testid="acal631-fichier"]').setInputFiles(PLAN_VALIDE)
    await lire('[data-testid="acal631-message"]')
    const resume = await lire('[data-testid="cal234-verdict-etat"]')
    const pret = await compter(page, /Verdict du serveur : Pr[êe]t/)
    const lu = `${nu(resume ?? '—')} · « Verdict du serveur : Prêt » ×${pret}`
    if (resume === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'résumé introuvable (repère incertain : cal234-verdict-etat)' }
    return { verdict: /À compléter|Bloquant : 1/.test(nu(resume)) && pret === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1553 — même calepinage, deux villes : relevé des tensions par temps froid (à juger) ──
  for (const [nom, id] of [['Casablanca', CASABLANCA], ['Fès', FES]]) {
    await preuve('ACAL1553', `Tension par temps froid, calepinage ${nom}`, async () => {
      if (!id) return dossierAbsent(nom === 'Fès' ? 'CALEPINAGE_FES' : 'CALEPINAGE_CASABLANCA', `calepinage à ${nom}, même conception que l'autre ville`)
      await ouvrir(urlAtelier(id, 'verdict-electrique', { expert: true }))
      await lire('[data-testid="calx249-panneau"]')
      const resume = page.locator('[data-testid="acal619-tensions"] > summary')
      if (await resume.isVisible({ timeout: 6_000 }).catch(() => false)) {
        if (!(await page.locator('[data-testid="acal619-tensions"]').evaluate((d) => d.open))) await cliquer(resume)
      }
      const texte = await lire('[data-testid="acal619-tensions"]')
      return { verdict: 'NON_PROUVE', texte_lu: texte === null ? null : nu(texte), note: 'relevé : la comparaison Casablanca / Fès (et le avant/après du code) se juge à la main sur ces deux relevés' }
    })
  }

  // ═══ Gestes qui ENREGISTRENT — en dernier ═══

  // ── ACAL1550 — « Arrêt rapide » : liste Non renseigné / Oui / Non, enregistre et relit ──
  await ouvrir(urlAtelier(D1992, 'decisions-electriques', { expert: true }))
  await lire('[data-testid="acal154-panneau"]')
  const SELECT_ARRET = '[data-testid="acal1550-arret-rapide"] select'
  let valeurOrigine = null
  await preuve('ACAL1550', 'Liste « Non renseigné / Oui / Non » : choisir « Oui », enregistrer, recharger → « Oui » relu', async () => {
    const liste = page.locator(SELECT_ARRET)
    if (!(await liste.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'liste « arrêt rapide » absente (question non servie ?)' }
    const options = (await liste.locator('option').allInnerTexts()).map(nu)
    valeurOrigine = await liste.inputValue()
    if (await liste.isDisabled()) return { verdict: 'NON_PROUVE', texte_lu: `options ${options.join(' / ')} · liste grisée`, note: 'liste grisée : aucune question lue' }
    await liste.selectOption('oui')
    await cliquer('[data-testid="acal154-enregistrer"]')
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {})
    await lire('[data-testid="acal154-panneau"]')
    const apres = await page.locator(SELECT_ARRET).inputValue()
    const question = await lire('[data-testid="acal1550-arret-rapide"] label')
    return { verdict: apres === 'oui' && options.join('/') === 'Non renseigné/Oui/Non' ? 'PASS' : 'FAIL', texte_lu: `options ${options.join(' / ')} · valeur d'origine « ${valeurOrigine || 'Non renseigné'} » · relue « ${apres} » · question « ${nu(question ?? '—')} »` }
  })

  // ── ACAL1551 — le schéma porte le bloc « Coupure d'urgence DC (arrêt rapide) » (suite de la réponse « Oui ») ──
  await ouvrir(urlAtelier(D1992, 'schema', { expert: true }))
  await preuve('ACAL1551', 'Schéma : bloc « Coupure d\'urgence DC (arrêt rapide) » légendé « décision société »', async () => {
    const bloc = await extrait(page, /Coupure d.urgence DC \(arr[êe]t rapide\)/)
    const decision = await compter(page, /d[ée]cision soci[ée]t[ée]/i)
    if (bloc === null) {
      const { statut, corps } = await api(`${pivot(D1992)}schema-unifilaire/`)
      const brut = nu(JSON.stringify(corps ?? ''))
      const dansApi = /Coupure d'urgence DC \(arr[êe]t rapide\)/.test(brut)
      return { verdict: 'NON_PROUVE', texte_lu: `DOM : bloc absent · API schema-unifilaire/ statut ${statut} : bloc ${dansApi ? 'présent' : 'absent'}`, note: dansApi ? 'bloc dans l\'API mais pas lisible dans le DOM du schéma : à juger sur la capture' : 'bloc absent (la réponse « arrêt rapide = Oui » est-elle enregistrée ?)' }
    }
    return { verdict: decision > 0 ? 'PASS' : 'FAIL', texte_lu: `${nu(bloc)} · « décision société » ×${decision}`, note: 'la liaison côté DC et la nomenclature : à juger sur la capture' }
  })

  // Remise de la décision à sa valeur d'origine (le schéma n'est plus lu après).
  if (valeurOrigine !== null && valeurOrigine !== 'oui') {
    await ouvrir(urlAtelier(D1992, 'decisions-electriques', { expert: true }))
    await lire('[data-testid="acal154-panneau"]')
    await page.locator(SELECT_ARRET).selectOption(valeurOrigine).catch(() => {})
    await cliquer('[data-testid="acal154-enregistrer"]').catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
  }

  // ── ACAL1509 — « Les équiper » : les bloquants d'evaluer-electrique restent identiques ──
  const evaluations = espionReponses(page, /evaluer-electrique\/?(\?|$)/)
  await ouvrir(urlAtelier(OPTIMISEURS, 'affectation', { expert: true }))
  await lire('[data-testid="cal234-ecran"]')
  await preuve('ACAL1509', '« Les équiper » : phrase « 6 modules ombrés pourraient recevoir un optimiseur », bloquants identiques avant / après', async () => {
    const phrase = await lire('[data-testid="acal647-phrase"]')
    if (phrase === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Les équiper » absente (module ombré sans optimiseur sur 2008 ?)' }
    const avant = evaluations.length
    const bloquantsAvant = JSON.stringify(evaluations.at(-1)?.corps?.bloquants ?? null)
    await cliquer('[data-testid="acal647-equiper"]')
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    const bloquantsApres = JSON.stringify(evaluations.at(-1)?.corps?.bloquants ?? null)
    const lu = `${nu(phrase)} · évaluations ${avant} → ${evaluations.length} · bloquants avant ${bloquantsAvant} / après ${bloquantsApres}`
    if (!evaluations.length) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucune réponse d\'evaluer-electrique captée' }
    return { verdict: /6 modules ombrés pourraient recevoir un optimiseur/.test(nu(phrase)) && bloquantsAvant === bloquantsApres ? 'PASS' : 'FAIL', texte_lu: lu, note: 'rien n\'est enregistré tant qu\'on ne clique pas « Enregistrer » (non cliqué)' }
  })

  // ── ACAL1547 — parcours du pan 1 : « Aller-retour » + « Module n° 14 », enregistré puis relu après rechargement ──
  await ouvrir(urlAtelier(TROIS_PANS, 'cheminement-cables', { expert: true }))
  await lire('[data-testid="acal641-bloc"]')
  await preuve('ACAL1547', 'Pan 1 « Aller-retour » + point de collecte « Module n° 14 » : relu après rechargement', async () => {
    const pan = page.locator('[data-testid^="acal641-pan-"]').first()
    if (!(await pan.isVisible({ timeout: 8_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « parcours du pan » absent' }
    const cle = (await pan.getAttribute('data-testid')).replace('acal641-pan-', '')
    await page.locator(`[data-testid="acal641-motif-${cle}"]`).selectOption({ label: 'Aller-retour' })
    const options = await page.locator(`[data-testid="acal641-point-${cle}"] option`).evaluateAll((l) => l.map((o) => ({ v: o.value, t: o.textContent })))
    const quatorze = options.find((o) => /Module n° 14$/.test(o.t))
    if (!quatorze) return { verdict: 'NON_PROUVE', texte_lu: options.map((o) => o.t).join(' / ').slice(0, 200), note: 'option « Module n° 14 » absente du pan 1' }
    await page.locator(`[data-testid="acal641-point-${cle}"]`).selectOption(quatorze.v)
    await cliquer('[data-testid="acal641-enregistrer"]')
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await page.reload({ waitUntil: 'networkidle' }).catch(() => {})
    await lire('[data-testid="acal641-bloc"]')
    const motif = await page.locator(`[data-testid="acal641-motif-${cle}"]`).evaluate((s) => s.selectedOptions[0]?.textContent)
    const point = await page.locator(`[data-testid="acal641-point-${cle}"]`).evaluate((s) => s.selectedOptions[0]?.textContent)
    return { verdict: /Aller-retour/.test(motif || '') && /Module n° 14$/.test(point || '') ? 'PASS' : 'FAIL', texte_lu: `après rechargement : parcours « ${motif} » · point de collecte « ${point} »`, note: 'dossier écrit par script selon la tâche : à confirmer sur un calepinage dessiné à la main' }
  })
})
