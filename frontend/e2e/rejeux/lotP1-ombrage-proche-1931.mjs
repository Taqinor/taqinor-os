// Lot P1 — ACAL2034 (acceptation de ACAL1407, D-ACAL-83 : perte d'ombrage proche = moyenne sur les panneaux POSÉS).
// Calepinage visé : CALEPINAGE_OMBRAGE (défaut 1931, PA2.3 du plan). Compte : un compte de revue ayant le droit de gérer le calepinage.
// Taille : bureau 1440 × 900. Durée : environ 3 minutes par phase. Écrit : une SIMULATION (le résultat du calepinage est remplacé) ; aucun devis.
//
// Le geste de POSE de l'obstacle est manuel (aucun outil d'obstacle sur la carte n'est rejouable de façon sûre) : deux phases, un lancement chacune.
//   PHASE=centre  : l'orchestrateur a posé à la main un obstacle HAUT au centre du pan, LOIN des panneaux, et l'a enregistré.
//   PHASE=devant  : il a ensuite déplacé l'obstacle DEVANT les panneaux et l'a enregistré.
// Chaque phase : relève les obstacles, lance la simulation (bouton « calx48-lancer-bouton »), relève la perte d'ombrage proche
// (API resultat/ : clés perte_ombrage_pct), la note, la ligne « Année 1 » et l'estimation d'Avancé à l'écran, puis RECHARGE et relit :
// chaque chiffre doit être identique (persistance). La phase `devant`, si le relevé `centre` existe dans SORTIE, compare les deux.
import { rejeu, dossier, SORTIE } from './_commun.mjs'
import { API_CAL, aller, dire, trouverCles, textePage, extrait, garderReleve, lireReleve } from './lotP1-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_OMBRAGE', 1931)
const PHASE = process.env.PHASE === 'devant' ? 'devant' : 'centre'

await rejeu(`lotP1-ombrage-proche-${PHASE}`, { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, cliquer, api, ouvrir } = outils
  const releve = {}

  const pertes = async () => {
    const { statut, corps } = await api(`${API_CAL(CALEPINAGE)}resultat/`)
    return { statut, valeurs: trouverCles(corps, /^perte_ombrage_pct$/).map((c) => ({ chemin: c.chemin, valeur: c.valeur })) }
  }
  const ecran = async () => {
    const t = await textePage(page)
    return { annee1: extrait(t, /Année 1/, 140), note: extrait(t, /ombrage proche/i, 200), avance: extrait(t, /Avancé/, 160) }
  }

  await aller(outils, CALEPINAGE, 'toit')
  await preuve('ACAL2034', `phase ${PHASE} : obstacles posés à la main lus sur l'étape Toit`, async () => {
    const zone = await lire('[data-testid="cal-toit-obstacles"]')
    releve.obstacles = zone
    const n = /·\s*(\d+)/.exec(zone || '')
    if (!zone || !n || Number(n[1]) === 0) return { verdict: 'NON_PROUVE', texte_lu: zone, note: "aucun obstacle posé : poser l'obstacle à la main et l'enregistrer avant ce lancement" }
    return { verdict: 'PASS', texte_lu: zone }
  })

  await aller(outils, CALEPINAGE, 'resultats')
  await preuve('ACAL2034', `phase ${PHASE} : simulation lancée par le bouton de l'étape Résultats`, async () => {
    const avant = await lire('[data-testid="calx48-lancer-bouton"]')
    if (avant === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton de simulation introuvable (droit calepinage_gerer ?)' }
    await cliquer('[data-testid="calx48-lancer-bouton"]')
    await page.waitForFunction(() => {
      const b = document.querySelector('[data-testid="calx48-lancer-bouton"]')
      return b && !/en cours|Enregistrement/i.test(b.textContent || '') && !b.disabled
    }, null, { timeout: 240_000 }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    const apres = await lire('[data-testid="calx48-lancer-bouton"]')
    const erreur = await lire('[role="alert"]', { delai: 1_500 })
    return { verdict: erreur ? 'FAIL' : 'PASS', texte_lu: `bouton avant : « ${avant} » ; après : « ${apres} »${erreur ? ` ; alerte : ${erreur}` : ''}` }
  })

  let premiere
  await preuve('ACAL2034', `phase ${PHASE} : perte d'ombrage proche, note, « Année 1 » et estimation d'Avancé relevées`, async () => {
    premiere = { api: await pertes(), ecran: await ecran() }
    releve.premiere = premiere
    const lu = `API ${dire(premiere.api, 400)} ; écran ${dire(premiere.ecran, 500)}`
    if (!premiere.api.valeurs.length) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucune clé perte_ombrage_pct servie : simulation non faite ou forme changée' }
    return { verdict: premiere.ecran.annee1 ? 'PASS' : 'NON_PROUVE', texte_lu: lu, note: "à juger sur la capture : la note, « Année 1 » et l'estimation d'Avancé concordent ; faible loin des panneaux, dite (chiffre) devant" }
  })

  await preuve('ACAL2034', `phase ${PHASE} : après rechargement, chaque chiffre est identique`, async () => {
    await ouvrir(`/calepinage/${CALEPINAGE}`)
    await aller(outils, CALEPINAGE, 'resultats')
    const seconde = { api: await pertes(), ecran: await ecran() }
    releve.seconde = seconde
    const identique = JSON.stringify(seconde) === JSON.stringify(premiere)
    return { verdict: premiere ? (identique ? 'PASS' : 'FAIL') : 'NON_PROUVE', texte_lu: `relu : ${dire(seconde, 700)}` }
  })

  garderReleve(`lotP1-ombrage-${PHASE}`, releve)
  if (PHASE === 'devant') {
    await preuve('ACAL2034', 'perte faible (obstacle loin des panneaux) puis plus forte et dite (obstacle devant) : comparaison des deux phases', async () => {
      const centre = lireReleve('lotP1-ombrage-centre')
      if (!centre) return { verdict: 'NON_PROUVE', texte_lu: null, note: `relevé de la phase centre absent de ${SORTIE}/releves : lancer PHASE=centre dans le même SORTIE` }
      const somme = (r) => (r?.premiere?.api?.valeurs || []).map((v) => Number(v.valeur)).filter(Number.isFinite)
      const a = somme(centre); const b = somme(releve)
      if (!a.length || !b.length) return { verdict: 'NON_PROUVE', texte_lu: `centre ${dire(a)} ; devant ${dire(b)}` }
      const moy = (t) => t.reduce((x, y) => x + y, 0) / t.length
      return { verdict: moy(b) > moy(a) ? 'PASS' : 'FAIL', texte_lu: `perte moyenne : centre ${moy(a).toFixed(2)} % ; devant ${moy(b).toFixed(2)} %`, note: "« faible » et « dite » restent un jugement du relecteur sur les captures" }
    })
  }
})
