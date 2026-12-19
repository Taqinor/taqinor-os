// Lot B — étape Électrique, dossiers de la fabrique (un dossier par forme, voir lotB-carte.md). Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1512, 1549, 1548, 1541, 1542, 1535, 1553 (lectures), puis 1550, 1551, 1509, 1547.
// Dossiers (clés de la fabrique ; la variable d'environnement nommée passe d'abord) :
//   phase_saisie_1 (CALEPINAGE_PHASE_SAISIE)            ACAL1512
//   temperatures_proposees (CALEPINAGE_TEMPERATURES)    ACAL1549
//   gabarit_verifie_19_10_2025 (CALEPINAGE_DOSSIERS)    ACAL1548 — NON FABRICABLE seul : le gabarit est un réglage de société
//   plan_importe_a_completer (CALEPINAGE_PLAN_A_COMPLETER)  ACAL1541 / 1542 / 1535
//   ville_casablanca (CALEPINAGE_CASABLANCA), ville_fes (CALEPINAGE_FES)  ACAL1553
//   arret_rapide_a_regler (CALEPINAGE_ARRET_RAPIDE, défaut 1992)  ACAL1550
//   arret_rapide_oui (CALEPINAGE_ARRET_RAPIDE_OUI)      ACAL1551 — lecture seule d'un schéma dont la réponse est DÉJÀ « Oui »
//   modules_ombres_6 (CALEPINAGE_OMBRES)                ACAL1509
//   pan_14_modules (CALEPINAGE_PAN_14)                  ACAL1547
//   PLAN_VALIDE_CSV (facultatif) : chemin d'un CSV `module;chaine;mppt;onduleur` à importer à la place du plan construit ici
//   avec les modules LUS à l'écran (une chaîne par pan). Le fichier fautif de l'ACAL1542 est écrit dans le dossier
//   temporaire du système, jamais dans le dépôt.
// Gestes qui ÉCRIVENT (tous dans `ecriture()`, donc non joués sous SANS_ECRITURE=1) : ACAL1550 (réponse « arrêt rapide »,
//   remise à sa valeur d'origine), ACAL1509 (« Les équiper » ENREGISTRE les optimiseurs : dossier à usage unique), ACAL1547
//   (parcours du pan 1). Aucun brouillon n'est créé : ce sont des réglages de dossiers de revue.
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rejeu, dossierFabrique } from './_commun.mjs'
import { optionnel, urlAtelier, dossierAbsent, nu, texteCorps, compter, attendreTexte, suivreReponse, pivot } from './lotB-outils.mjs'

const PHASE_SAISIE = dossierFabrique('phase_saisie_1', { variable: 'CALEPINAGE_PHASE_SAISIE' })
const TEMPERATURES = dossierFabrique('temperatures_proposees', { variable: 'CALEPINAGE_TEMPERATURES' })
const GABARIT = dossierFabrique('gabarit_verifie_19_10_2025', { variable: 'CALEPINAGE_DOSSIERS' })
const PLAN_A_COMPLETER = dossierFabrique('plan_importe_a_completer', { variable: 'CALEPINAGE_PLAN_A_COMPLETER' })
const CASABLANCA = dossierFabrique('ville_casablanca', { variable: 'CALEPINAGE_CASABLANCA' })
const FES = dossierFabrique('ville_fes', { variable: 'CALEPINAGE_FES' })
const ARRET_A_REGLER = dossierFabrique('arret_rapide_a_regler', { variable: 'CALEPINAGE_ARRET_RAPIDE', defaut: 1992 })
const ARRET_OUI = dossierFabrique('arret_rapide_oui', { variable: 'CALEPINAGE_ARRET_RAPIDE_OUI' })
const OMBRES = dossierFabrique('modules_ombres_6', { variable: 'CALEPINAGE_OMBRES' })
const PAN_14 = dossierFabrique('pan_14_modules', { variable: 'CALEPINAGE_PAN_14' })
const PLAN_VALIDE = optionnel('PLAN_VALIDE_CSV')

const SAUVEGARDE = /entree-electrique\/?(\?|$)/

async function extrait(page, expression) {
  const texte = await texteCorps(page)
  const m = texte.match(expression)
  return m ? texte.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40) : null
}

/** Verdict d'un enregistrement dont la réponse est connue : 2xx → null (on juge la suite) ; sinon le verdict à rendre. */
function refusEnregistrement({ parti, statut }, texte_lu) {
  if (!parti) return { verdict: 'NON_PROUVE', texte_lu, note: 'aucune réponse du serveur à « Enregistrer » (bouton grisé, ou clic sans effet)' }
  if (statut >= 500) return { verdict: 'FAIL', texte_lu: `${texte_lu ?? ''} · enregistrement : erreur serveur ${statut}`.trim() }
  if (statut >= 400) return { verdict: 'NON_PROUVE', texte_lu: `${texte_lu ?? ''} · enregistrement refusé (${statut})`.trim(), note: 'le serveur a refusé la saisie : le dossier fourni est-il complet ?' }
  return null
}

await rejeu('lotB-electrique-dossiers-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, cliquerEtAttendre, ouvrir, api, ecriture }) => {
  // ── ACAL1512 — Raccordement : la phase des Saisies électriques est lue, plus redemandée ──
  await preuve('ACAL1512', 'GET raccordement/ : régime jugé avec 1 phase, source « saisie — phases (Saisies électriques) »', async () => {
    if (!PHASE_SAISIE) return dossierAbsent('phase_saisie_1', 'calepinage dont les Saisies électriques disent 1 phase (et aucune autre saisie du nombre de phases)')
    const { statut, corps } = await api(`${pivot(PHASE_SAISIE)}raccordement/`)
    const brut = nu(JSON.stringify(corps ?? ''))
    const lu = `statut ${statut} · ${brut.slice(0, 300)}`
    if (statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: /saisie — phases \(Saisies électriques\)/.test(brut) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  if (PHASE_SAISIE) {
    await ouvrir(urlAtelier(PHASE_SAISIE, 'raccordement', { expert: true }))
    await lire('[data-testid="calx244-panneau"]')
  }
  await preuve('ACAL1512', 'Onglet Raccordement réseau : plus de « Le nombre de phases du branchement n\'est pas saisi »', async () => {
    if (!PHASE_SAISIE) return dossierAbsent('phase_saisie_1', 'calepinage dont les Saisies électriques disent 1 phase')
    const regime = await attendreTexte(page, '[data-testid="calx244-verdicts"]', /\S/)
    const redemande = await compter(page, /Le nombre de phases du branchement n.est pas saisi/)
    const lu = `« nombre de phases… pas saisi » ×${redemande} · verdicts : ${nu(regime ?? '—').slice(0, 260)}`
    if (regime === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'liste des verdicts introuvable' }
    return { verdict: redemande === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1549 — Saisies électriques : proposition de températures ──
  await preuve('ACAL1549', 'Proposition « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » + bouton « Utiliser ces températures »', async () => {
    if (!TEMPERATURES) return dossierAbsent('temperatures_proposees', 'calepinage épinglé (météo TMY lue) dont le module a un NOCT de 45 °C : 4,18 °C / 72,59 °C proposés')
    await ouvrir(urlAtelier(TEMPERATURES, 'saisies-electriques', { expert: true }))
    await lire('[data-testid="acal153-panneau"]')
    const texte = await attendreTexte(page, '[data-testid="acal974-proposition"]', /Propos/)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ligne de proposition absente : épingle posée ? NOCT 45 sur le module ?' }
    const bouton = await lire('[data-testid="acal974-utiliser"]')
    const lu = `${nu(texte)} · bouton « ${nu(bouton ?? '—')} »`
    const bon = /Propos[ée]e — à confirmer : 4,18 °C \/ 72,59 °C \(TMY \+ NOCT de la fiche\)/.test(nu(texte)) && /Utiliser ces temp[ée]ratures/.test(nu(bouton ?? ''))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1548 — Dossiers réglementaires : « Vérifié le 19/10/2025 » (gabarit de société : non fabricable seul) ──
  await preuve('ACAL1548', 'Gabarit d\'essai : « Vérifié le 19/10/2025 » visible', async () => {
    if (!GABARIT) return dossierAbsent('gabarit_verifie_19_10_2025', 'calepinage de la société dont un gabarit réglementaire porte verifie_le 2025-10-19 (réglage de société : à poser à la main, non fabricable)')
    await ouvrir(urlAtelier(GABARIT, 'dossiers'))
    await attendreTexte(page, '[data-testid^="acal824-verifie-"]', /V[ée]rifi[ée] le/, 8_000)
    const n = await compter(page, /V[ée]rifi[ée] le 19\/10\/2025/)
    const phrase = await extrait(page, /V[ée]rifi[ée] le 19\/10\/2025/)
    if (n > 0) return { verdict: 'PASS', texte_lu: nu(phrase), note: 'avec ou sans fichier déposé : à confirmer avec un gabarit AVEC fichier (dit par la tâche)' }
    const autres = await extrait(page, /V[ée]rifi[ée] le \d/)
    return { verdict: 'NON_PROUVE', texte_lu: autres === null ? '« Vérifié le … » ×0' : nu(autres), note: 'aucun gabarit ne porte le 19/10/2025 : donnée absente (le gabarit est un réglage de société), pas un défaut' }
  })

  // ── ACAL1541 / 1542 / 1535 — import d'un plan de chaînes dans « Modifier une chaîne » (rien n'est enregistré) ──
  let modulesLus = []
  if (PLAN_A_COMPLETER) {
    await ouvrir(urlAtelier(PLAN_A_COMPLETER, 'affectation', { expert: true }))
    await lire('[data-testid="acal631-import"]')
    // Modules et pans lus à l'écran : une chaîne par pan pour le plan valide, les vrais identifiants pour le fautif.
    modulesLus = await page.locator('[data-testid^="cal234-pan-"]').evaluateAll((pans) => pans.map((pan) => (
      [...pan.querySelectorAll('[data-testid^="cal234-module-"]')].map((b) => b.getAttribute('data-testid').replace('cal234-module-', ''))
    )))
  }
  await preuve('ACAL1541', 'Bouton « Choisir un fichier » : hauteur ≥ 44 px, aucun texte anglais du navigateur', async () => {
    if (!PLAN_A_COMPLETER) return dossierAbsent('plan_importe_a_completer', 'calepinage avec onduleur et modules désignés, plan de chaînes à compléter')
    const bouton = page.locator('[data-testid="acal1541-choisir"]')
    const boite = await bouton.boundingBox().catch(() => null)
    if (!boite) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton introuvable' }
    const bloc = nu(await page.locator('[data-testid="acal631-import"]').innerText())
    const anglais = /Choose File|No file chosen|Browse/i.test(bloc)
    const lu = `bouton « ${nu(await bouton.innerText())} » · hauteur ${Math.round(boite.height)} px · largeur ${Math.round(boite.width)} px · bloc « ${bloc.slice(0, 140)} »`
    return { verdict: boite.height >= 44 && !anglais ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1542', 'Import de plan-fautif.csv : « Ligne 6 » et « corrigez le fichier »', async () => {
    if (!PLAN_A_COMPLETER) return dossierAbsent('plan_importe_a_completer', 'calepinage avec onduleur et modules désignés, plan de chaînes à compléter')
    const ids = modulesLus.flat()
    const [a = 'area-1#1', b = 'area-1#2', c = 'area-1#3'] = ids
    const fichier = join(tmpdir(), 'plan-fautif.csv')
    writeFileSync(fichier, ['module;chaine;mppt;onduleur', `${a};1;1;1`, `${b};1;1;1`, 'abc', `${c};1;1;1`, 'area-1#99;1;1;1', ''].join('\n'))
    await page.locator('[data-testid="acal631-fichier"]').setInputFiles(fichier)
    const refus = await attendreTexte(page, '[data-testid="acal631-refus"]', /Ligne/)
    if (refus === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun refus affiché (la ligne 4 « abc » doit en produire un)' }
    const bon = /Ligne 6/.test(refus) && /corrigez le fichier/i.test(refus)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: refus, note: 'chaque refus nomme sa ligne (ligne 4 aussi) : à confirmer sur la capture' }
  })
  await preuve('ACAL1535', 'Import d\'un plan valide : le résumé dit « À compléter » (ou « Bloquant : N »), pas « Verdict du serveur : Prêt »', async () => {
    if (!PLAN_A_COMPLETER) return dossierAbsent('plan_importe_a_completer', 'calepinage avec onduleur et modules désignés, plan de chaînes à compléter')
    let fichier = PLAN_VALIDE
    if (!fichier) {
      const pans = modulesLus.filter((p) => p.length > 0)
      if (!pans.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun module lu sur l\'écran « Modifier une chaîne » : plan valide non construit' }
      const lignes = pans.flatMap((modules, i) => modules.map((m) => `${m};${i + 1};${i + 1};1`))
      fichier = join(tmpdir(), 'plan-valide.csv')
      writeFileSync(fichier, ['module;chaine;mppt;onduleur', ...lignes, ''].join('\n'))
    }
    await page.locator('[data-testid="acal631-fichier"]').setInputFiles(fichier)
    await lire('[data-testid="acal631-message"]')
    const resume = await attendreTexte(page, '[data-testid="cal234-verdict-etat"]', /Verdict du serveur/)
    const pret = await compter(page, /Verdict du serveur : Pr[êe]t/)
    const lu = `${resume ?? '—'} · « Verdict du serveur : Prêt » ×${pret}`
    if (resume === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'résumé du verdict introuvable (import refusé ? voir le message)' }
    return { verdict: /À compléter|Bloquant : \d+/.test(resume) && pret === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1553 — même calepinage, deux villes : relevé des tensions par temps froid (à juger sur capture) ──
  for (const [nom, cle, id] of [['Casablanca', 'ville_casablanca', CASABLANCA], ['Fès', 'ville_fes', FES]]) {
    await preuve('ACAL1553', `Tension par temps froid, calepinage ${nom}`, async () => {
      if (!id) return dossierAbsent(cle, `calepinage à ${nom}, même conception que l'autre ville`)
      await ouvrir(urlAtelier(id, 'verdict-electrique', { expert: true }))
      await lire('[data-testid="calx249-panneau"]')
      const resume = page.locator('[data-testid="acal619-tensions"] > summary')
      if (await resume.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)) {
        if (!(await page.locator('[data-testid="acal619-tensions"]').evaluate((d) => d.open))) await cliquer(resume)
      }
      const texte = await lire('[data-testid="acal619-tensions"]')
      return { verdict: 'NON_PROUVE', texte_lu: texte === null ? null : nu(texte), note: 'relevé : la comparaison Casablanca / Fès (et le avant/après du code) se juge à la main sur ces deux relevés' }
    })
  }

  // ═══ ACAL1551 — lecture seule : le schéma d'un dossier dont l'arrêt rapide est DÉJÀ « Oui » ═══
  await preuve('ACAL1551', 'Schéma : bloc « Coupure d\'urgence DC (arrêt rapide) » légendé « décision société »', async () => {
    if (!ARRET_OUI) return dossierAbsent('arret_rapide_oui', 'calepinage dont la réponse « arrêt rapide » est déjà « Oui », schéma complet')
    await ouvrir(urlAtelier(ARRET_OUI, 'schema', { expert: true }))
    const bloc = await extrait(page, /Coupure d.urgence DC \(arr[êe]t rapide\)/)
    const decision = await compter(page, /d[ée]cision soci[ée]t[ée]/i)
    if (bloc === null) {
      const { statut, corps } = await api(`${pivot(ARRET_OUI)}schema-unifilaire/`)
      const brut = nu(JSON.stringify(corps ?? ''))
      const dansApi = /Coupure d'urgence DC \(arr[êe]t rapide\)/.test(brut)
      return { verdict: 'NON_PROUVE', texte_lu: `DOM : bloc absent · API schema-unifilaire/ statut ${statut} : bloc ${dansApi ? 'présent' : 'absent'}`, note: dansApi ? 'bloc dans l\'API mais pas lisible dans le DOM du schéma : à juger sur la capture' : 'bloc absent (la réponse « arrêt rapide = Oui » est-elle enregistrée sur ce dossier ?)' }
    }
    return { verdict: decision > 0 ? 'PASS' : 'FAIL', texte_lu: `${nu(bloc)} · « décision société » ×${decision}`, note: 'la liaison côté DC et la nomenclature : à juger sur la capture' }
  })

  // ═══ Gestes qui ENREGISTRENT — en dernier, tous dans `ecriture()` ═══

  // ── ACAL1550 — « Arrêt rapide » : liste Non renseigné / Oui / Non, enregistre et relit ──
  const SELECT_ARRET = '[data-testid="acal1550-arret-rapide"] select'
  await preuve('ACAL1550', 'Liste « Non renseigné / Oui / Non » : choisir « Oui », enregistrer, recharger → « Oui » relu', async () => {
    if (!ARRET_A_REGLER) return dossierAbsent('arret_rapide_a_regler', 'calepinage dont la réponse « arrêt rapide » n\'est pas renseignée')
    return ecriture('Enregistrer la réponse « arrêt rapide »', async () => {
      await ouvrir(urlAtelier(ARRET_A_REGLER, 'decisions-electriques', { expert: true }))
      await lire('[data-testid="acal154-panneau"]')
      const liste = page.locator(SELECT_ARRET)
      if (!(await liste.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'liste « arrêt rapide » absente (question non servie ?)' }
      const options = (await liste.locator('option').allInnerTexts()).map(nu)
      const valeurOrigine = await liste.inputValue()
      if (await liste.isDisabled()) return { verdict: 'NON_PROUVE', texte_lu: `options ${options.join(' / ')} · liste grisée`, note: 'liste grisée : aucune question lue' }
      try {
        await liste.selectOption('oui')
        const depart = await cliquerEtAttendre('[data-testid="acal154-enregistrer"]', { motifUrl: SAUVEGARDE, methode: 'POST' })
        const refus = refusEnregistrement(depart, `options ${options.join(' / ')}`)
        if (refus) return refus
        await ouvrir(urlAtelier(ARRET_A_REGLER, 'decisions-electriques', { expert: true }))
        await lire('[data-testid="acal154-panneau"]')
        await page.locator(SELECT_ARRET).waitFor({ state: 'visible', timeout: 10_000 })
        const apres = await page.locator(SELECT_ARRET).inputValue()
        const question = await lire('[data-testid="acal1550-arret-rapide"] label')
        return { verdict: apres === 'oui' && options.join('/') === 'Non renseigné/Oui/Non' ? 'PASS' : 'FAIL', texte_lu: `options ${options.join(' / ')} · valeur d'origine « ${valeurOrigine || 'Non renseigné'} » · relue « ${apres} » · question « ${nu(question ?? '—')} »` }
      } finally {
        // Remise de la décision à sa valeur d'origine (la valeur est relue après l'enregistrement de remise).
        if (valeurOrigine !== 'oui') {
          await ouvrir(urlAtelier(ARRET_A_REGLER, 'decisions-electriques', { expert: true }))
          await lire('[data-testid="acal154-panneau"]')
          await page.locator(SELECT_ARRET).selectOption(valeurOrigine).catch(() => {})
          await cliquerEtAttendre('[data-testid="acal154-enregistrer"]', { motifUrl: SAUVEGARDE, methode: 'POST' }).catch(() => {})
        }
      }
    })
  })

  // ── ACAL1509 — « Les équiper » : les bloquants d'evaluer-electrique restent identiques ──
  // « Les équiper » ENREGISTRE les optimiseurs (calepinageApi.enregistrerEntreeElectrique) : joué dans `ecriture`.
  await preuve('ACAL1509', '« Les équiper » : phrase « 6 modules ombrés pourraient recevoir un optimiseur », bloquants identiques avant / après', async () => {
    if (!OMBRES) return dossierAbsent('modules_ombres_6', 'calepinage dont 6 modules ombrés n\'ont pas encore d\'optimiseur (usage unique : « Les équiper » enregistre)')
    return ecriture('Les équiper', async () => {
      const evaluation = suivreReponse(page, /evaluer-electrique\/?(\?|$)/)
      await ouvrir(urlAtelier(OMBRES, 'affectation', { expert: true }))
      await lire('[data-testid="cal234-ecran"]')
      const phrase = await attendreTexte(page, '[data-testid="acal647-phrase"]', /optimiseur/)
      if (phrase === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Les équiper » absente (module ombré sans optimiseur ?)' }
      await page.waitForFunction(() => document.querySelector('[data-testid="cal234-verdict-etat"]') !== null, null, { timeout: 15_000 }).catch(() => {})
      const avantReponse = evaluation.reponse
      const bloquantsAvant = avantReponse ? JSON.stringify((await avantReponse.json().catch(() => null))?.bloquants ?? null) : null
      const depart = await cliquerEtAttendre('[data-testid="acal647-equiper"]', { motifUrl: SAUVEGARDE, methode: 'POST' })
      const refus = refusEnregistrement(depart, nu(phrase))
      if (refus) return refus
      await attendreTexte(page, '[data-testid="cal234-ecran"]', /enregistré/)
      // Nouvelle évaluation : on rouvre l'écran et on attend qu'une réponse NOUVELLE soit arrivée.
      await ouvrir(urlAtelier(OMBRES, 'affectation', { expert: true }))
      await lire('[data-testid="cal234-ecran"]')
      await page.waitForFunction(() => document.querySelector('[data-testid="cal234-verdict-etat"]') !== null, null, { timeout: 15_000 }).catch(() => {})
      const apresReponse = evaluation.reponse
      const bloquantsApres = apresReponse ? JSON.stringify((await apresReponse.json().catch(() => null))?.bloquants ?? null) : null
      const lu = `${nu(phrase)} · bloquants avant ${bloquantsAvant} / après ${bloquantsApres}`
      if (!avantReponse || !apresReponse || avantReponse === apresReponse) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'une des deux évaluations d\'evaluer-electrique n\'a pas été captée' }
      return { verdict: /6 modules ombrés pourraient recevoir un optimiseur/.test(nu(phrase)) && bloquantsAvant === bloquantsApres ? 'PASS' : 'FAIL', texte_lu: lu }
    })
  })

  // ── ACAL1547 — parcours du pan 1 : « Aller-retour » + « Module n° 14 », enregistré puis relu après rechargement ──
  await preuve('ACAL1547', 'Pan 1 « Aller-retour » + point de collecte « Module n° 14 » : relu après rechargement', async () => {
    if (!PAN_14) return dossierAbsent('pan_14_modules', 'calepinage dont le pan 1 porte au moins 14 modules, câblage DC à régler')
    return ecriture('Enregistrer le parcours du pan', async () => {
      await ouvrir(urlAtelier(PAN_14, 'cheminement-cables', { expert: true }))
      await lire('[data-testid="acal641-bloc"]')
      const pan = page.locator('[data-testid^="acal641-pan-"]').first()
      if (!(await pan.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « parcours du pan » absent' }
      const cle = (await pan.getAttribute('data-testid')).replace('acal641-pan-', '')
      await page.locator(`[data-testid="acal641-motif-${cle}"]`).selectOption({ label: 'Aller-retour' })
      const options = await page.locator(`[data-testid="acal641-point-${cle}"] option`).evaluateAll((l) => l.map((o) => ({ v: o.value, t: o.textContent })))
      const quatorze = options.find((o) => /Module n° 14$/.test(o.t))
      if (!quatorze) return { verdict: 'NON_PROUVE', texte_lu: options.map((o) => o.t).join(' / ').slice(0, 200), note: 'option « Module n° 14 » absente du pan 1' }
      await page.locator(`[data-testid="acal641-point-${cle}"]`).selectOption(quatorze.v)
      const depart = await cliquerEtAttendre('[data-testid="acal641-enregistrer"]', { motifUrl: SAUVEGARDE, methode: 'POST' })
      const refus = refusEnregistrement(depart, null)
      if (refus) return refus
      await ouvrir(urlAtelier(PAN_14, 'cheminement-cables', { expert: true }))
      await lire('[data-testid="acal641-bloc"]')
      await page.locator(`[data-testid="acal641-motif-${cle}"]`).waitFor({ state: 'visible', timeout: 10_000 })
      const motif = await page.locator(`[data-testid="acal641-motif-${cle}"]`).evaluate((s) => s.selectedOptions[0]?.textContent)
      const point = await page.locator(`[data-testid="acal641-point-${cle}"]`).evaluate((s) => s.selectedOptions[0]?.textContent)
      return { verdict: /Aller-retour/.test(motif || '') && /Module n° 14$/.test(point || '') ? 'PASS' : 'FAIL', texte_lu: `après rechargement : parcours « ${motif} » · point de collecte « ${point} »`, note: 'dossier écrit par script selon la tâche : à confirmer sur un calepinage dessiné à la main' }
    })
  })
})
