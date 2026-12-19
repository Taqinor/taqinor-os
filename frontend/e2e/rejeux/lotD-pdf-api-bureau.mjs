// Rejeu lot D, script 1 : documents PDF et réponses d'API (aucun écran ouvert, aucune écriture).
// Tâches : ACAL1700 (409 « module substitué »), 1701, 1702 (partie PDF), 1711, 1712, 1716, 1717, 1718,
// 1722, 1723 (réponse HTTP du schéma), 1744.
// Compte : celui que la ligne ACAL1757 du plan nomme pour les documents (compte « docs » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE), jamais écrit ici.
// Fenêtre : bureau 1440x900 (l'écran ne sert qu'à la connexion ; les PDF se lisent par GET).
// Dossiers (calepinages de la copie de revue citée par le plan) : 1945, 1952, 1979, 1948, 1946, 1936, 1976, 2025 ;
// 1700 demande un champ au sol sans numéro par défaut (CALEPINAGE_SOL_MODULE_SUBSTITUE).
// Durée estimée : 1 à 2 minutes. Nécessite `pdftotext` et `pdftoppm` (poppler) sur la machine du rejeu.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rejeu, dossier, BASE_API } from './_commun.mjs'
import {
  PREFIXE_API, telecharger, phraseHttp, pagesDuPdf, motsDuPdf, pageEnPng, pageContenant, extrait, outilsPdfPresents,
} from './lotD-outils.mjs'

const CONTRAT = fileURLToPath(new URL('../../../backend/django_core/apps/calepinage/contract_samples/calepinage_publication.json', import.meta.url))

await rejeu('lotD-pdf-api-bureau', { taille: 'bureau' }, async ({ page, preuve, capture, brouillon }) => {
  const pdfOk = outilsPdfPresents()
  const nonProuveSansOutil = { verdict: 'NON_PROUVE', texte_lu: null, note: 'pdftotext absent de la machine du rejeu' }

  // Télécharge un PDF et rend { d, pages } ; `pages` = null si le texte n'est pas lisible.
  async function obtenir(id, route, nom) {
    const d = await telecharger(page, `${PREFIXE_API}/${id}/${route}/`, `${nom}.pdf`)
    const pages = pdfOk && d.fichier && d.statut === 200 ? pagesDuPdf(d.fichier) : null
    return { d, pages }
  }

  // ---- Lecture seule : réponses HTTP et texte des PDF ----
  const idRapportProd = dossier('CALEPINAGE_RAPPORT_PRODUCTIBLE', 1945)
  const idSansSimulation = dossier('CALEPINAGE_SANS_SIMULATION', 1952)
  const idEchafaudage = dossier('CALEPINAGE_PLAN_POSE_OMBRIERE', 1979)
  const idCotes = dossier('CALEPINAGE_COTES_RIVES', 1948)
  const idCotesBis = dossier('CALEPINAGE_COTES_RIVES_BIS', 1946)
  const idSchema = dossier('CALEPINAGE_SCHEMA', 1936)
  const idRapportMois = dossier('CALEPINAGE_RAPPORT_MOIS', 1976)
  const idRapportMoisBis = dossier('CALEPINAGE_RAPPORT_MOIS_BIS', 2025)

  // ACAL1701 : « Productible spécifique » porte « borne haute — N pertes non renseignées », jamais un nombre nu.
  {
    const { d, pages } = await obtenir(idRapportProd, 'rapport-etude.pdf', `rapport-${idRapportProd}`)
    await preuve('ACAL1701', `rapport d'étude ${idRapportProd} : « Productible spécifique » en borne haute, jamais un nombre nu, police >= 9 pt`, async () => {
      if (!pdfOk || !pages) return d.statut === 200 ? nonProuveSansOutil : { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi' }
      const i = pageContenant(pages, /Productible sp[ée]cifique/i)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'libellé « Productible spécifique » introuvable dans le texte' }
      const phrase = extrait(pages[i], /Productible sp[ée]cifique/i, 0, 200)
      const borne = /borne haute\s*[—-]\s*\d+\s+pertes?\s+non\s+renseign/i.test(phrase)
      const mots = motsDuPdf(d.fichier)?.[i]?.mots ?? []
      const ligne = mots.filter((m) => /^(Productible|sp[ée]cifique|borne|haute)$/i.test(m.t))
      const hauteur = ligne.length ? Math.min(...ligne.map((m) => m.h)) : null
      return {
        verdict: borne && (hauteur === null || hauteur >= 9) ? 'PASS' : 'FAIL',
        texte_lu: `page ${i + 1} : ${phrase} ; hauteur de boîte des mots lus ${hauteur === null ? 'non mesurée' : hauteur.toFixed(1)} pt`,
        note: 'la hauteur de boîte approche la taille de police (un peu au-dessus) ; à confirmer sur la capture',
      }
    })
    if (d.fichier) pageEnPng(d.fichier, (pages ? pageContenant(pages, /Productible sp[ée]cifique/i) : 2) + 1, `rapport-${idRapportProd}`)
  }

  // ACAL1702 (partie PDF) et ACAL1716 : dossier sans simulation, pages 3 et 15.
  {
    const { d, pages } = await obtenir(idSansSimulation, 'rapport-etude.pdf', `rapport-${idSansSimulation}`)
    await preuve('ACAL1702', `rapport ${idSansSimulation} sans simulation : jamais « Production non simulée » en page 3 (sinon la carte est grisée, voir le script documents)`, async () => {
      if (d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi : la carte du Documents doit alors être grisée avec un motif (lue dans lotD-documents-etape-bureau)' }
      if (!pages) return nonProuveSansOutil
      const p3 = pages[2] ?? ''
      const vu = /Production non simul/i.test(p3)
      return { verdict: vu ? 'FAIL' : 'PASS', texte_lu: `${phraseHttp(d, 'rapport')} ; page 3 (${p3.replace(/\s+/g, ' ').slice(0, 220)}…) ${vu ? 'contient' : 'ne contient pas'} « Production non simulée »` }
    })
    await preuve('ACAL1716', `rapport ${idSansSimulation} sans simulation : pages 3 et 15 sans clés techniques ni liste de pertes`, async () => {
      if (d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi : prouver sur un dossier dont le rapport est servi sans simulation' }
      if (!pages) return nonProuveSansOutil
      const lues = [2, 14].map((i) => pages[i] ?? '').join('\n')
      const interdits = /production\.total\.p50_kwh|production\.base|production\.mensuel|salissure,\s*lid|ohmique_dc/i
      const trouve = interdits.exec(lues)
      return {
        verdict: trouve ? 'FAIL' : 'PASS',
        texte_lu: `pages 3 et 15 lues (${lues.replace(/\s+/g, ' ').length} caractères) ; ${trouve ? `trouvé « ${trouve[0]} »` : 'aucune clé « production.* » ni liste « salissure, lid, ohmique_dc »'} ; début page 3 : ${(pages[2] ?? '').replace(/\s+/g, ' ').slice(0, 160)}`,
      }
    })
  }

  // ACAL1711 : plan de pose avec le composant « Marge d'échafaudage en hauteur » (200) ; le cas 409 « marge commerciale » = geste manuel.
  // ACAL1717 (plan de pose 1979 + plan de câblage), ACAL1718 (ombrière), ACAL1722 (encart « Fixation de ce pan »).
  {
    const { d, pages } = await obtenir(idEchafaudage, 'plan-pose.pdf', `plan-pose-${idEchafaudage}`)
    await preuve('ACAL1711', `plan de pose ${idEchafaudage} : 200 et composant « Marge d'échafaudage en hauteur »`, async () => {
      if (d.statut !== 200) return { verdict: 'FAIL', texte_lu: phraseHttp(d, 'plan de pose'), note: 'le cas 409 « marge commerciale » se prouve avec le réglage de fixation, geste manuel hors du script' }
      if (!pages) return nonProuveSansOutil
      const texte = pages.join('\n')
      const vu = extrait(texte, /Marge d.[ée]chafaudage en hauteur/i)
      return { verdict: vu ? 'PASS' : 'FAIL', texte_lu: `${phraseHttp(d, 'plan de pose')} ; ${vu ?? 'composant introuvable dans le texte'}` }
    })

    await preuve('ACAL1718', `plan de pose ${idEchafaudage}, page ombrière : poteaux P1 à P12, mots >= 9 pt`, async () => {
      if (!pages) return nonProuveSansOutil
      const i = pageContenant(pages, /ombri[èe]re/i)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'plan de pose'), note: 'aucune page ombrière dans ce plan de pose : choisir un dossier avec ombrière (CALEPINAGE_PLAN_POSE_OMBRIERE)' }
      const mots = motsDuPdf(d.fichier)?.[i]?.mots ?? []
      const poteaux = mots.filter((m) => /^P(\d{1,2})$/.test(m.t))
      const numeros = new Set(poteaux.map((m) => Number(m.t.slice(1))))
      const manque = Array.from({ length: 12 }, (_, k) => k + 1).filter((n) => !numeros.has(n))
      const petit = poteaux.filter((m) => m.h < 9)
      const png = pageEnPng(d.fichier, i + 1, `ombriere-${idEchafaudage}`)
      return {
        verdict: manque.length === 0 && petit.length === 0 ? 'PASS' : 'FAIL',
        texte_lu: `page ${i + 1} : poteaux lus ${[...numeros].sort((a, b) => a - b).map((n) => `P${n}`).join(' ')} ; manquants ${manque.length ? manque.map((n) => `P${n}`).join(' ') : 'aucun'} ; plus petit mot ${poteaux.length ? Math.min(...poteaux.map((m) => m.h)).toFixed(1) : 'n/a'} pt`,
        note: `le décalage de 1,5 mm à côté du symbole se juge sur l'image ${png ?? '(pdftoppm absent)'}`,
      }
    })

    await preuve('ACAL1722', `plan de pose ${idEchafaudage}, encart « Fixation de ce pan » sans « illisible sur le document »`, async () => {
      if (!pages) return nonProuveSansOutil
      const i = pageContenant(pages, /Fixation de ce pan/i)
      if (i < 0) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'plan de pose'), note: 'aucun encart « Fixation de ce pan » dans ce plan de pose' }
      const encart = extrait(pages[i], /Fixation de ce pan/i, 0, 420)
      const illisible = /illisible sur le document/i.test(pages.join('\n'))
      const nomenclature = /quantit[ée] du projet\s*:\s*voir la nomenclature/i.test(encart) || /manque|renseign/i.test(encart)
      return { verdict: !illisible && nomenclature ? 'PASS' : 'FAIL', texte_lu: `page ${i + 1} : ${encart}`, note: illisible ? 'la phrase « illisible sur le document » est présente' : undefined }
    })

    // ACAL1717 : aucune ligne ne dépasse la feuille, plan de pose 1979 puis plan de câblage.
    const tracer = async (etiquette, doc) => {
      const mesure = doc.fichier ? motsDuPdf(doc.fichier) : null
      if (!mesure) return null
      let pire = { page: 0, depassement: -Infinity, mot: '' }
      mesure.forEach((p, k) => p.mots.forEach((m) => {
        const dep = m.x2 - p.largeur
        if (dep > pire.depassement) pire = { page: k + 1, depassement: dep, mot: m.t }
      }))
      return { etiquette, pages: mesure.length, pire }
    }
    const cablage = await telecharger(page, `${PREFIXE_API}/${idEchafaudage}/plan-cablage.pdf/`, `plan-cablage-${idEchafaudage}.pdf`)
    const posePlan = await obtenir(idCotes, 'plan-pose.pdf', `plan-pose-${idCotes}`)
    await preuve('ACAL1717', `plans ${idCotes} (titre complet) et ${idEchafaudage}, plan de câblage : x max de chaque mot <= largeur de la feuille`, async () => {
      if (!pdfOk) return nonProuveSansOutil
      const mesures = (await Promise.all([tracer(`plan de pose ${idEchafaudage}`, d), tracer(`plan de pose ${idCotes}`, posePlan.d), tracer(`plan de câblage ${idEchafaudage}`, cablage)])).filter(Boolean)
      if (!mesures.length) return { verdict: 'NON_PROUVE', texte_lu: `${phraseHttp(posePlan.d, 'plan de pose')} ; ${phraseHttp(cablage, 'plan de câblage')}`, note: 'aucun PDF lisible' }
      const titre = posePlan.pages ? extrait(posePlan.pages.join('\n'), /Plan de pose\s*[—-]\s*[^\n]*/i, 0, 60) : null
      const depasse = mesures.filter((m) => m.pire.depassement > 0.5)
      return {
        verdict: depasse.length === 0 && titre ? 'PASS' : 'FAIL',
        texte_lu: `${mesures.map((m) => `${m.etiquette} : ${m.pages} page(s), pire marge ${(-m.pire.depassement).toFixed(1)} pt avant le bord (page ${m.pire.page})`).join(' ; ')} ; titre lu : ${titre ?? 'introuvable'}`,
        note: titre ? undefined : 'titre « Plan de pose — … » non retrouvé : à juger sur la capture',
      }
    })

    // ACAL1712 : cotes aux rives 1948 / 1946.
    await preuve('ACAL1712', `plan de pose ${idCotes} : cotes aux rives S ~ 2,27 m et E ~ 0,11 m, jamais « -0,00 »`, async () => {
      if (!posePlan.pages) return pdfOk ? { verdict: 'NON_PROUVE', texte_lu: phraseHttp(posePlan.d, 'plan de pose'), note: 'plan non servi' } : nonProuveSansOutil
      const texte = posePlan.pages.join('\n')
      const zero = /[-−]\s?0,00/.test(texte)
      const s = extrait(texte, /2,27\s*m/)
      const e = extrait(texte, /0,11\s*m/)
      const png = pageEnPng(posePlan.d.fichier, 1, `cotes-${idCotes}`)
      return {
        verdict: s && e && !zero ? 'PASS' : 'FAIL',
        texte_lu: `cote 2,27 m : ${s ?? 'absente'} ; cote 0,11 m : ${e ?? 'absente'} ; « -0,00 » ${zero ? 'présent' : 'absent'}`,
        note: `étiquette sur sa propre rive : à juger par un relecteur sur la capture ${png ?? '(pdftoppm absent)'}`,
      }
    })
    const bis = await obtenir(idCotesBis, 'plan-pose.pdf', `plan-pose-${idCotesBis}`)
    await preuve('ACAL1712', `plan de pose ${idCotesBis} : mêmes cotes, jamais « -0,00 »`, async () => {
      if (!bis.pages) return pdfOk ? { verdict: 'NON_PROUVE', texte_lu: phraseHttp(bis.d, 'plan de pose'), note: 'plan non servi' } : nonProuveSansOutil
      const texte = bis.pages.join('\n')
      const zero = /[-−]\s?0,00/.test(texte)
      const cotes = (texte.match(/\d+,\d{2}\s*m\b/g) || []).slice(0, 12).join(' | ')
      pageEnPng(bis.d.fichier, 1, `cotes-${idCotesBis}`)
      return { verdict: !zero && cotes ? 'PASS' : 'FAIL', texte_lu: `cotes lues : ${cotes || 'aucune'} ; « -0,00 » ${zero ? 'présent' : 'absent'}` }
    })
  }

  // ACAL1723 : le schéma unifilaire PDF est servi (la carte de l'écran est lue dans le script documents).
  {
    const d = await telecharger(page, `${PREFIXE_API}/${idSchema}/schema-unifilaire.pdf/`, `schema-${idSchema}.pdf`)
    await preuve('ACAL1723', `schéma unifilaire ${idSchema} : réponse HTTP du PDF (rien n'est envoyé)`, async () => {
      const ok = d.statut === 200 && /pdf/i.test(d.type) && d.taille > 1000 && d.debut.startsWith('%PDF')
      return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: phraseHttp(d, 'schéma unifilaire') }
    })
  }

  // ACAL1744 : rapport d'étude, mois en lettres, origine lisible, aucun « layout ».
  for (const id of [idRapportMois, idRapportMoisBis]) {
    const { d, pages } = await obtenir(id, 'rapport-etude.pdf', `rapport-${id}`)
    await preuve('ACAL1744', `rapport d'étude ${id} : mois en lettres, origine lisible, sans « layout »`, async () => {
      if (d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(d, 'rapport'), note: 'rapport non servi' }
      if (!pages) return nonProuveSansOutil
      const texte = pages.join('\n')
      const mois = extrait(texte, /mois le plus d[ée]favorable\s*:?\s*\S+/i, 0, 30)
      const origine = extrait(texte, /saisie du calepinage|profil de la facture/i, 30, 40)
      const layout = /\blayout\b/i.test(texte)
      const lettres = mois && /:\s*[a-zéûô]{3,}/i.test(mois) && !/:\s*\d/.test(mois)
      return {
        verdict: lettres && origine && !layout ? 'PASS' : 'FAIL',
        texte_lu: `${mois ?? 'mois le plus défavorable : introuvable'} ; origine : ${origine ?? 'introuvable'} ; « layout » ${layout ? 'présent' : 'absent'}`,
      }
    })
  }

  // ---- Seule écriture possible du script : ACAL1700, un POST qui doit être REFUSÉ (409). ----
  // Il part de l'API, hors du filtre de la page ; s'il réussit (2xx), un devis brouillon existe et il est déclaré.
  const idSol = process.env.CALEPINAGE_SOL_MODULE_SUBSTITUE
  await preuve('ACAL1700', 'champ au sol de 50 modules de 720 W, catalogue à 710 W : POST generer-devis refusé en 409 module_substitue avec les clés du contrat', async () => {
    if (!idSol) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable CALEPINAGE_SOL_MODULE_SUBSTITUE non donnée (champ au sol dont le module dessiné diffère du catalogue)' }
    const reponse = await page.request.post(`${BASE_API}${PREFIXE_API}/${idSol}/generer-devis/`, { data: {} })
    const statut = reponse.status()
    const corps = await reponse.json().catch(() => null)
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
  await capture('fin-pdf-api')
})
