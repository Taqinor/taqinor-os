// Rejeu lot D, script 1 : documents PDF et réponses d'API (aucun écran ouvert ; une seule écriture, ACAL1700).
// Tâches : ACAL1700 (409 « module substitué »), 1701, 1702 (partie PDF), 1711, 1712, 1716, 1717, 1718,
// 1722, 1723 (réponse HTTP du schéma), 1744.
// Compte : celui que la ligne ACAL1757 du plan nomme pour les documents (compte « docs » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE), jamais écrit ici.
// Fenêtre : bureau 1440x900 (l'écran ne sert qu'à la connexion ; les PDF se lisent par GET).
// Dossiers : fabriqués par fabrique-dossiers.mjs (clés listées dans lotD-carte.md, section « Dossiers à fabriquer »),
// ou donnés par une variable d'environnement. Un dossier absent rend NON_PROUVE, jamais un FAIL.
// Capture : pour chaque preuve de PDF, la page lue est rendue par `pdftoppm` et affichée dans la fenêtre avant la
// capture ; si ce rendu échoue, `texte_lu` le dit (« capture : page de l'application, pas le PDF »).
// Durée estimée : 1 à 2 minutes. Nécessite `pdftotext` et `pdftoppm` (poppler) sur la machine du rejeu.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rejeu, dossierFabrique } from './_commun.mjs'
import {
  PREFIXE_API, telecharger, phraseHttp, pagesDuPdf, motsDuPdf, pageContenant, extrait, outilsPdfPresents,
  afficherPageDuPdf, avecMention,
} from './lotD-outils.mjs'

const CONTRAT = fileURLToPath(new URL('../../../backend/django_core/apps/calepinage/contract_samples/calepinage_publication.json', import.meta.url))

await rejeu('lotD-pdf-api-bureau', { taille: 'bureau' }, async ({ page, preuve, capture, brouillon, ecriture, ecrireApi }) => {
  const pdfOk = outilsPdfPresents()
  const nonProuveSansOutil = { verdict: 'NON_PROUVE', texte_lu: null, note: 'pdftotext absent de la machine du rejeu' }
  const dossierAbsent = (cle, variable) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » non fabriqué (variable ${variable} non donnée) : voir lotD-carte.md, « Dossiers à fabriquer »` })

  // Télécharge un PDF et rend { d, pages } ; `pages` = null si le texte n'est pas lisible.
  async function obtenir(id, route, nom) {
    const d = await telecharger(page, `${PREFIXE_API}/${id}/${route}/`, `${nom}.pdf`)
    const pages = pdfOk && d.fichier && d.statut === 200 ? pagesDuPdf(d.fichier) : null
    return { d, pages }
  }
  // ---- Dossiers (clé de la fabrique, variable d'environnement, numéro du plan quand il n'est pas contesté) ----
  const idRapportProd = dossierFabrique('rapport_pertes_non_renseignees', { variable: 'CALEPINAGE_RAPPORT_PRODUCTIBLE', defaut: 1945 })
  const idSansSimulation = dossierFabrique('rapport_sans_simulation', { variable: 'CALEPINAGE_SANS_SIMULATION', defaut: 1952 })
  const idEchafaudage = dossierFabrique('plan_pose_echafaudage', { variable: 'CALEPINAGE_PLAN_POSE_ECHAFAUDAGE' })
  const idOmbriere = dossierFabrique('plan_pose_ombriere_12_poteaux', { variable: 'CALEPINAGE_PLAN_POSE_OMBRIERE' })
  const idTitreLong = dossierFabrique('plan_pose_titre_long', { variable: 'CALEPINAGE_PLAN_POSE_TITRE_LONG' })
  const idCotes = dossierFabrique('pose_touchant_rives_no', { variable: 'CALEPINAGE_COTES_RIVES' })
  const idCotesBis = dossierFabrique('pose_centree', { variable: 'CALEPINAGE_COTES_RIVES_BIS', defaut: 1946 })
  const idSchema = dossierFabrique('toit_plein_20', { variable: 'CALEPINAGE_SCHEMA', defaut: 1936 })
  const idRapportMois = dossierFabrique('rapport_consommation_layout', { variable: 'CALEPINAGE_RAPPORT_MOIS' })
  const idRapportMoisBis = dossierFabrique('rapport_consommation_facture', { variable: 'CALEPINAGE_RAPPORT_MOIS_BIS' })
  const idSol = dossierFabrique('champ_sol_module_substitue', { variable: 'CALEPINAGE_SOL_MODULE_SUBSTITUE' })

  // ACAL1701 : « Productible spécifique » porte « borne haute — N pertes non renseignées », jamais un nombre nu.
  // Le serveur n'imprime cette mention que si des postes de pertes ne sont pas renseignés (rapport/production.py) :
  // sur un dossier dont les pertes sont toutes renseignées la preuve n'a pas de cas, elle reste NON_PROUVE.
  if (idRapportProd !== null) {
    const { d, pages } = await obtenir(idRapportProd, 'rapport-etude.pdf', `rapport-${idRapportProd}`)
    await preuve('ACAL1701', `rapport d'étude ${idRapportProd} : « Productible spécifique » en borne haute, jamais un nombre nu, police >= 9 pt`, async () => {
      if (!pdfOk || !pages) return d.statut === 200 ? nonProuveSansOutil : { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi' }
      const i = pageContenant(pages, /Productible sp[ée]cifique/i)
      const mention = await afficherPageDuPdf(page, d.fichier, (i < 0 ? 2 : i) + 1, `rapport-${idRapportProd}`)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: avecMention(phraseHttp(d, 'rapport'), mention), note: 'libellé « Productible spécifique » introuvable dans le texte' }
      const phrase = extrait(pages[i], /Productible sp[ée]cifique/i, 0, 200)
      const borne = /borne haute\s*[—-]\s*\d+\s+pertes?\s+non\s+renseign/i.test(phrase)
      if (!borne) {
        return {
          verdict: 'NON_PROUVE',
          texte_lu: avecMention(`page ${i + 1} : ${phrase}`, mention),
          note: 'la mention « borne haute » ne s\'imprime que si des pertes ne sont pas renseignées : ce dossier en a-t-il ? (clé rapport_pertes_non_renseignees)',
        }
      }
      const mots = motsDuPdf(d.fichier)?.[i]?.mots ?? []
      const ligne = mots.filter((m) => /^(Productible|sp[ée]cifique|borne|haute)$/i.test(m.t))
      const hauteur = ligne.length ? Math.min(...ligne.map((m) => m.h)) : null
      return {
        verdict: hauteur === null || hauteur >= 9 ? 'PASS' : 'FAIL',
        texte_lu: avecMention(`page ${i + 1} : ${phrase} ; hauteur de boîte des mots lus ${hauteur === null ? 'non mesurée' : hauteur.toFixed(1)} pt`, mention),
        note: 'la hauteur de boîte approche la taille de police (un peu au-dessus) ; à confirmer sur la capture',
      }
    })
  } else {
    await preuve('ACAL1701', 'rapport d\'étude : « Productible spécifique » en borne haute', async () => dossierAbsent('rapport_pertes_non_renseignees', 'CALEPINAGE_RAPPORT_PRODUCTIBLE'))
  }

  // ACAL1702 (partie PDF) et ACAL1716 : dossier sans simulation, pages 3 et 15.
  if (idSansSimulation !== null) {
    const { d, pages } = await obtenir(idSansSimulation, 'rapport-etude.pdf', `rapport-${idSansSimulation}`)
    await preuve('ACAL1702', `rapport ${idSansSimulation} sans simulation : jamais « Production non simulée » en page 3 (sinon la carte est grisée, voir le script documents)`, async () => {
      if (d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi : la carte du Documents doit alors être grisée avec un motif (lue dans lotD-documents-etape-bureau)' }
      if (!pages) return nonProuveSansOutil
      const p3 = pages[2] ?? ''
      const vu = /Production non simul/i.test(p3)
      const mention = await afficherPageDuPdf(page, d.fichier, 3, `rapport-${idSansSimulation}`)
      return { verdict: vu ? 'FAIL' : 'PASS', texte_lu: avecMention(`${phraseHttp(d, 'rapport')} ; page 3 (${p3.replace(/\s+/g, ' ').slice(0, 220)}…) ${vu ? 'contient' : 'ne contient pas'} « Production non simulée »`, mention) }
    })
    await preuve('ACAL1716', `rapport ${idSansSimulation} sans simulation : pages 3 et 15 sans clés techniques ni liste de pertes`, async () => {
      if (d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi : prouver sur un dossier dont le rapport est servi sans simulation' }
      if (!pages) return nonProuveSansOutil
      const lues = [2, 14].map((i) => pages[i] ?? '').join('\n')
      const interdits = /production\.total\.p50_kwh|production\.base|production\.mensuel|salissure,\s*lid|ohmique_dc/i
      const trouve = interdits.exec(lues)
      const mention = await afficherPageDuPdf(page, d.fichier, pages.length >= 15 ? 15 : 3, `rapport-${idSansSimulation}`)
      return {
        verdict: trouve ? 'FAIL' : 'PASS',
        texte_lu: avecMention(`pages 3 et 15 lues (${lues.replace(/\s+/g, ' ').length} caractères) ; ${trouve ? `trouvé « ${trouve[0]} »` : 'aucune clé « production.* » ni liste « salissure, lid, ohmique_dc »'} ; début page 3 : ${(pages[2] ?? '').replace(/\s+/g, ' ').slice(0, 160)}`, mention),
      }
    })
  } else {
    for (const tache of ['ACAL1702', 'ACAL1716']) {
      await preuve(tache, 'rapport sans simulation (page 3 et 15)', async () => dossierAbsent('rapport_sans_simulation', 'CALEPINAGE_SANS_SIMULATION'))
    }
  }

  // ACAL1711 (composant « Marge d'échafaudage en hauteur »), ACAL1722 (encart « Fixation de ce pan ») : plan de pose échafaudage.
  // Le cas 409 « marge commerciale » de 1711 se prouve avec le réglage de fixation de la société : hors du navigateur (voir la carte).
  if (idEchafaudage !== null) {
    const { d, pages } = await obtenir(idEchafaudage, 'plan-pose.pdf', `plan-pose-${idEchafaudage}`)
    await preuve('ACAL1711', `plan de pose ${idEchafaudage} : 200 et composant « Marge d'échafaudage en hauteur »`, async () => {
      if (d.statut !== 200) return { verdict: 'FAIL', texte_lu: phraseHttp(d, 'plan de pose'), note: 'plan de pose non servi (200 attendu)' }
      if (!pages) return nonProuveSansOutil
      const texte = pages.join('\n')
      const vu = extrait(texte, /Marge d.[ée]chafaudage en hauteur/i)
      const i = pageContenant(pages, /Marge d.[ée]chafaudage en hauteur/i)
      const mention = await afficherPageDuPdf(page, d.fichier, (i < 0 ? 0 : i) + 1, `plan-pose-${idEchafaudage}`)
      return { verdict: vu ? 'PASS' : 'FAIL', texte_lu: avecMention(`${phraseHttp(d, 'plan de pose')} ; ${vu ?? 'composant introuvable dans le texte'}`, mention) }
    })

    // ACAL1722 : l'encart est rempli (au-delà de son titre) et la phrase « illisible sur le document » n'existe nulle part.
    // « composant : quantité unité », « composant : manquant » et la note « Arrondi par pan… » sont les lignes que le serveur imprime
    // (services/planche_pan.py::_encart_fixation) ; la phrase « illisible » n'est plus produite par le serveur.
    await preuve('ACAL1722', `plan de pose ${idEchafaudage}, encart « Fixation de ce pan » rempli, sans « illisible sur le document »`, async () => {
      if (!pages) return nonProuveSansOutil
      const i = pageContenant(pages, /Fixation de ce pan/i)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'plan de pose'), note: 'aucun encart « Fixation de ce pan » dans ce plan de pose' }
      const mention = await afficherPageDuPdf(page, d.fichier, i + 1, `plan-pose-${idEchafaudage}`)
      const encart = extrait(pages[i], /Fixation de ce pan/i, 0, 420)
      const illisible = /illisible sur le document/i.test(pages.join('\n'))
      const suite = (encart || '').replace(/^Fixation de ce pan\s*/i, '')
      const rempli = /\S+\s*:\s*(\d|manquant)/i.test(suite) || /arrondi par pan/i.test(suite)
      return {
        verdict: !illisible && rempli ? 'PASS' : 'FAIL',
        texte_lu: avecMention(`page ${i + 1} : ${encart}`, mention),
        note: illisible ? 'la phrase « illisible sur le document » est présente' : (rempli ? undefined : 'l\'encart n\'a aucune ligne « composant : quantité »'),
      }
    })
  } else {
    for (const tache of ['ACAL1711', 'ACAL1722']) {
      await preuve(tache, 'plan de pose avec échafaudage', async () => dossierAbsent('plan_pose_echafaudage', 'CALEPINAGE_PLAN_POSE_ECHAFAUDAGE'))
    }
  }

  // ACAL1718 : ombrière à 12 poteaux, page « ombrière », mots P1 à P12 >= 9 pt.
  if (idOmbriere !== null) {
    const { d, pages } = await obtenir(idOmbriere, 'plan-pose.pdf', `plan-pose-${idOmbriere}`)
    await preuve('ACAL1718', `plan de pose ${idOmbriere}, page ombrière : poteaux P1 à P12, mots >= 9 pt`, async () => {
      if (!pages) return pdfOk ? { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'plan de pose'), note: 'plan de pose non servi' } : nonProuveSansOutil
      const i = pageContenant(pages, /ombri[èe]re/i)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'plan de pose'), note: 'aucune page ombrière dans ce plan de pose (clé plan_pose_ombriere_12_poteaux)' }
      const mention = await afficherPageDuPdf(page, d.fichier, i + 1, `ombriere-${idOmbriere}`)
      const mots = motsDuPdf(d.fichier)?.[i]?.mots ?? []
      const poteaux = mots.filter((m) => /^P(\d{1,2})$/.test(m.t))
      const numeros = new Set(poteaux.map((m) => Number(m.t.slice(1))))
      const manque = Array.from({ length: 12 }, (_, k) => k + 1).filter((n) => !numeros.has(n))
      const petit = poteaux.filter((m) => m.h < 9)
      return {
        verdict: manque.length === 0 && petit.length === 0 ? 'PASS' : 'FAIL',
        texte_lu: avecMention(`page ${i + 1} : poteaux lus ${[...numeros].sort((a, b) => a - b).map((n) => `P${n}`).join(' ')} ; manquants ${manque.length ? manque.map((n) => `P${n}`).join(' ') : 'aucun'} ; plus petit mot ${poteaux.length ? Math.min(...poteaux.map((m) => m.h)).toFixed(1) : 'n/a'} pt`, mention),
        note: 'le décalage de 1,5 mm à côté du symbole se juge sur la capture (la page du PDF)',
      }
    })
  } else {
    await preuve('ACAL1718', 'plan de pose, page ombrière : poteaux P1 à P12', async () => dossierAbsent('plan_pose_ombriere_12_poteaux', 'CALEPINAGE_PLAN_POSE_OMBRIERE'))
  }

  // ACAL1717 : aucune ligne ne dépasse la feuille (plan de pose à titre long, plan de pose échafaudage, plan de câblage) ;
  // chaque document est nommé dans le texte lu avec son statut, pour qu'un NON_PROUVE dise lequel n'a pas été lu.
  {
    const tracer = (etiquette, doc) => {
      const mesure = doc.fichier && doc.statut === 200 ? motsDuPdf(doc.fichier) : null
      if (!mesure || !mesure.length) return { etiquette, lu: false, phrase: `${etiquette} non lu (${phraseHttp(doc)})` }
      let pire = { page: 0, depassement: -Infinity, mot: '' }
      mesure.forEach((p, k) => p.mots.forEach((m) => {
        const dep = m.x2 - p.largeur
        if (dep > pire.depassement) pire = { page: k + 1, depassement: dep, mot: m.t }
      }))
      return { etiquette, lu: true, pire, phrase: `${etiquette} : ${mesure.length} page(s), pire marge ${(-pire.depassement).toFixed(1)} pt avant le bord (page ${pire.page})` }
    }
    const idTitre = idTitreLong ?? idCotes
    const titrePlan = idTitre !== null ? await obtenir(idTitre, 'plan-pose.pdf', `plan-pose-${idTitre}`) : null
    const echafPlan = idEchafaudage !== null ? await obtenir(idEchafaudage, 'plan-pose.pdf', `plan-pose-${idEchafaudage}`) : null
    const cablage = idEchafaudage !== null ? await telecharger(page, `${PREFIXE_API}/${idEchafaudage}/plan-cablage.pdf/`, `plan-cablage-${idEchafaudage}.pdf`) : null
    await preuve('ACAL1717', `plans de pose (titre long) et de câblage : x max de chaque mot <= largeur de la feuille, titre « Plan de pose — … » relu entier`, async () => {
      if (!pdfOk) return nonProuveSansOutil
      if (!titrePlan && !echafPlan) return dossierAbsent('plan_pose_titre_long', 'CALEPINAGE_PLAN_POSE_TITRE_LONG')
      const mesures = [
        titrePlan && tracer(`plan de pose ${idTitre}`, titrePlan.d),
        echafPlan && tracer(`plan de pose ${idEchafaudage}`, echafPlan.d),
        cablage && tracer(`plan de câblage ${idEchafaudage}`, cablage),
      ].filter(Boolean)
      const nonLus = mesures.filter((m) => !m.lu)
      const lus = mesures.filter((m) => m.lu)
      const titre = titrePlan?.pages ? extrait(titrePlan.pages.join('\n'), /Plan de pose\s*[—–-]\s*[^\n]*(\n\s*[^\n]+)?/i, 0, 0) : null
      const mention = titrePlan?.d.fichier ? await afficherPageDuPdf(page, titrePlan.d.fichier, 1, `plan-pose-${idTitre}`) : "capture : page de l'application, pas le PDF (plan de pose à titre long non lu)"
      const phrase = `${mesures.map((m) => m.phrase).join(' ; ')} ; titre lu : ${titre ?? 'introuvable'}`
      const depasse = lus.filter((m) => m.pire.depassement > 0.5)
      if (depasse.length) return { verdict: 'FAIL', texte_lu: avecMention(phrase, mention), note: `dépassement : ${depasse.map((m) => m.etiquette).join(', ')}` }
      if (titre && /…|\.\.\./.test(titre)) return { verdict: 'FAIL', texte_lu: avecMention(phrase, mention), note: 'le titre est tronqué (« … »)' }
      if (nonLus.length || !titre) {
        return { verdict: 'NON_PROUVE', texte_lu: avecMention(phrase, mention), note: nonLus.length ? `document(s) non lu(s) : ${nonLus.map((m) => m.etiquette).join(', ')}` : 'titre « Plan de pose — … » non retrouvé dans le texte du PDF : à juger sur la capture' }
      }
      return { verdict: 'PASS', texte_lu: avecMention(phrase, mention) }
    })

    // ACAL1712 : cotes aux rives, lues LETTRE PAR LETTRE (N, S, E, O) sur le plan de pose de CE dossier : jamais « -0,00 ».
    // Le plan imprime « N : 0,00 m » pour un panneau posé sur la rive (une cote nulle, sans signe).
    const lireCotes = (texte) => {
      const cotes = {}
      for (const m of texte.matchAll(/\b([NSEO])\s*:\s*([-−]?\s?\d+,\d{2})\s*m\b/g)) cotes[m[1]] = m[2].replace(/\s+/g, '')
      return cotes
    }
    const jugerCotes = async (id, doc, exigeZero) => {
      if (!doc.pages) return pdfOk ? { verdict: 'NON_PROUVE', texte_lu: phraseHttp(doc.d, 'plan de pose'), note: 'plan non servi' } : nonProuveSansOutil
      const mots = motsDuPdf(doc.d.fichier)
      const texte = `${doc.pages.join('\n')}\n${(mots || []).map((p) => p.mots.map((m) => m.t).join(' ')).join('\n')}`
      const cotes = lireCotes(texte)
      const lettres = Object.keys(cotes).sort()
      const zeroNegatif = /[-−]\s?0,00/.test(texte)
      const mention = await afficherPageDuPdf(page, doc.d.fichier, Math.max(0, pageContenant(doc.pages, /\b[NSEO]\s*:\s*\d+,\d{2}\s*m\b/)) + 1, `cotes-${id}`)
      const lu = lettres.map((l) => `${l} : ${cotes[l]} m`).join(', ')
      if (zeroNegatif) return { verdict: 'FAIL', texte_lu: avecMention(`cotes lues : ${lu || 'aucune'} ; « -0,00 » présent`, mention) }
      if (lettres.length < 4) return { verdict: 'NON_PROUVE', texte_lu: avecMention(`cotes lues : ${lu || 'aucune'}`, mention), note: `seules ${lettres.length} cote(s) sur 4 lues dans le texte du PDF (le texte tourné des rives N et S se lit mal) : à juger sur la capture` }
      if (exigeZero && !Object.values(cotes).includes('0,00')) return { verdict: 'NON_PROUVE', texte_lu: avecMention(`cotes lues : ${lu}`, mention), note: 'aucune cote nulle sur ce dossier : le cas « 0,00 sans signe » n\'y est pas (clé pose_touchant_rives_no)' }
      return { verdict: 'PASS', texte_lu: avecMention(`cotes lues : ${lu} ; « -0,00 » absent`, mention), note: 'étiquette sur sa propre rive : à juger par un relecteur sur la capture' }
    }
    if (idCotes !== null) {
      const posePlan = titrePlan && idTitre === idCotes ? titrePlan : await obtenir(idCotes, 'plan-pose.pdf', `plan-pose-${idCotes}`)
      await preuve('ACAL1712', `plan de pose ${idCotes} (panneaux contre les rives N et O) : quatre cotes N S E O lues, la cote nulle s'écrit « 0,00 », jamais « -0,00 »`, () => jugerCotes(idCotes, posePlan, true))
    } else {
      await preuve('ACAL1712', 'plan de pose, cotes aux rives', async () => dossierAbsent('pose_touchant_rives_no', 'CALEPINAGE_COTES_RIVES'))
    }
    if (idCotesBis !== null) {
      const bis = await obtenir(idCotesBis, 'plan-pose.pdf', `plan-pose-${idCotesBis}`)
      await preuve('ACAL1712', `plan de pose ${idCotesBis} : quatre cotes lues, jamais « -0,00 »`, () => jugerCotes(idCotesBis, bis, false))
    } else {
      await preuve('ACAL1712', 'plan de pose, cotes aux rives (second dossier)', async () => dossierAbsent('pose_centree', 'CALEPINAGE_COTES_RIVES_BIS'))
    }
  }

  // ACAL1723 : le schéma unifilaire PDF est servi (la carte de l'écran est lue dans le script documents).
  if (idSchema !== null) {
    const d = await telecharger(page, `${PREFIXE_API}/${idSchema}/schema-unifilaire.pdf/`, `schema-${idSchema}.pdf`)
    await preuve('ACAL1723', `schéma unifilaire ${idSchema} : réponse HTTP du PDF (rien n'est envoyé)`, async () => {
      const ok = d.statut === 200 && /pdf/i.test(d.type) && d.taille > 1000 && d.debut.startsWith('%PDF')
      const mention = ok ? await afficherPageDuPdf(page, d.fichier, 1, `schema-${idSchema}`) : ''
      return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: avecMention(phraseHttp(d, 'schéma unifilaire'), mention) }
    })
  } else {
    await preuve('ACAL1723', 'schéma unifilaire : réponse HTTP du PDF', async () => dossierAbsent('toit_plein_20', 'CALEPINAGE_SCHEMA'))
  }

  // ACAL1744 : rapport d'étude, section « Consommation et hypothèses » : mois écrits en lettres, origine de la courbe en mots
  // (« saisie du calepinage », « profil de la facture »…), aucune clé brute (« layout », « facture_lead »…).
  // (« mois le plus défavorable » n'existe que dans le rapport hors réseau : il n'est pas exigé ici.)
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  const ORIGINES = /saisie du calepinage|relevé importé|profil mensuel saisi|profil type d.activité|profil de la facture|consommation déclarée sur la fiche/i
  for (const [id, cle, variable] of [[idRapportMois, 'rapport_consommation_layout', 'CALEPINAGE_RAPPORT_MOIS'], [idRapportMoisBis, 'rapport_consommation_facture', 'CALEPINAGE_RAPPORT_MOIS_BIS']]) {
    if (id === null) {
      await preuve('ACAL1744', 'rapport d\'étude : mois en lettres, origine lisible, sans « layout »', async () => dossierAbsent(cle, variable))
      continue
    }
    const { d, pages } = await obtenir(id, 'rapport-etude.pdf', `rapport-${id}`)
    await preuve('ACAL1744', `rapport d'étude ${id} : section consommation, mois en lettres, origine lisible, sans « layout »`, async () => {
      if (d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi' }
      if (!pages) return nonProuveSansOutil
      const i = pageContenant(pages, /Origine de la courbe/i)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'section « Consommation et hypothèses » absente (pas de courbe de charge servie sur ce dossier)' }
      const mention = await afficherPageDuPdf(page, d.fichier, i + 1, `rapport-${id}`)
      const section = pages.slice(i, i + 2).join('\n')
      const moisVus = MOIS.filter((m) => new RegExp(`\\b${m}\\b`, 'i').test(section))
      const origine = extrait(section, ORIGINES, 30, 40)
      const brut = /\b(layout|facture_lead|profil_mensuel|import_intervalle|profil_type)\b/i.exec(pages.join('\n'))
      return {
        verdict: moisVus.length >= 2 && origine && !brut ? 'PASS' : 'FAIL',
        texte_lu: avecMention(`page ${i + 1} : mois en lettres lus ${moisVus.length} (${moisVus.slice(0, 4).join(', ')}…) ; origine : ${origine ?? 'introuvable'} ; clé brute : ${brut ? brut[0] : 'aucune'}`, mention),
      }
    })
  }

  // ---- Seule écriture du script : ACAL1700, un POST qui doit être REFUSÉ (409). ----
  // Il passe par `ecrireApi` (refusé sous SANS_ECRITURE=1, alors NON_PROUVE) ; s'il réussit (2xx), un devis brouillon existe et il est déclaré.
  await preuve('ACAL1700', 'champ au sol de 50 modules de 720 W, catalogue à 710 W : POST generer-devis refusé en 409 module_substitue avec les clés du contrat', async () => {
    if (idSol === null) return dossierAbsent('champ_sol_module_substitue', 'CALEPINAGE_SOL_MODULE_SUBSTITUE')
    return ecriture('POST generer-devis (refus 409 attendu)', async () => {
      const { statut, corps } = await ecrireApi('post', `${PREFIXE_API}/${idSol}/generer-devis/`, {})
      if (statut >= 200 && statut < 300) {
        brouillon('devis', corps?.id ?? corps?.devis_id ?? '?', `créé par generer-devis du calepinage ${idSol} (le refus 409 était attendu)`)
        return { verdict: 'FAIL', texte_lu: `statut ${statut}, corps ${JSON.stringify(corps).slice(0, 300)}` }
      }
      const contrat = JSON.parse(readFileSync(CONTRAT, 'utf8')).exemple_409_module_substitue_surface
      const clesAttendues = Object.keys(contrat).sort().join(',')
      const clesLues = corps && typeof corps === 'object' ? Object.keys(corps).sort().join(',') : ''
      const ok = statut === 409 && corps?.code === 'module_substitue' && clesAttendues === clesLues
      return {
        verdict: ok ? 'PASS' : 'FAIL',
        texte_lu: `statut ${statut} ; clés lues [${clesLues}] ; clés du contrat [${clesAttendues}] ; detail : ${String(corps?.detail ?? '').slice(0, 200)} ; kwc_dessine ${corps?.kwc_dessine} / kwc_compose ${corps?.kwc_compose}`,
      }
    })
  })
  await capture('fin-pdf-api')
})
