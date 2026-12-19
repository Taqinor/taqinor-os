// Lot O2 — étapes Toit, Documents et Décisions électriques : ACAL1964 (tableau par pan sans débordement, 2063), ACAL1965 (une seule
// surface « Ombrière 1 »), ACAL1966 (note d'un anneau posable vide, 2048), ACAL1970 (pan orienté au nord), ACAL1971 (« Régler » d'un
// contrôle d'obstacle), ACAL1973 (question d'arrêt rapide servie, 1969), ACAL1983 (bouton « Compléter la fiche du module »).
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 » sans nommer de compte). Taille : bureau 1440 × 900.
// Durée : 6 minutes. Lecture seule : les deux « Régler / Compléter » ne font qu'ouvrir un écran, ils sont joués en dernier.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { API_CAL, aller, dire } from './lotO2-outils.mjs'

// Clés de fabrique (formes dans lotO2-carte.md). Les trois premières gardent le numéro du plan comme défaut ; les quatre dernières n'ont
// aucun numéro : `pan_avec_ombriere` (1965), `pan_nord` (1970), `obstacle_fautif` (1971), `fiche_module_incomplete` (1983).
const TABLEAU_PAN = dossierFabrique('tableau_par_pan', { variable: 'CALEPINAGE_TABLEAU_PAN', defaut: 2063 })
const ANNEAU_VIDE = dossierFabrique('pan_anneau_vide', { variable: 'CALEPINAGE_ANNEAU_VIDE', defaut: 2048 })
const DECISIONS = dossierFabrique('decisions_arret_rapide', { variable: 'CALEPINAGE_DECISIONS', defaut: 1969 })
const OMBRIERE = dossierFabrique('pan_avec_ombriere', { variable: 'CALEPINAGE_OMBRIERE' })
const PAN_NORD = dossierFabrique('pan_nord', { variable: 'CALEPINAGE_PAN_NORD' })
const OBSTACLE_FAUTIF = dossierFabrique('obstacle_fautif', { variable: 'CALEPINAGE_OBSTACLE_FAUTIF' })
const FICHE_INCOMPLETE = dossierFabrique('fiche_module_incomplete', { variable: 'CALEPINAGE_FICHE_INCOMPLETE' })
const ABSENT = (cle) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `donnée absente : clé ${cle} non fabriquée (voir lotO2-carte.md)` })

await rejeu('lotO2-toit-documents', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, juger, lire, cliquer, api } = outils

  await aller(outils, TABLEAU_PAN, null, '?mode=expert&onglet=pente')
  await preuve('ACAL1964', 'le tableau par pan tient dans le panneau, sans défilement horizontal, à 1440 × 900', async () => {
    await page.locator('#rp9-studio-inspecteur table').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    const mesure = await page.locator('#rp9-studio-inspecteur').first().evaluate((panneau) => {
      const tableaux = [...panneau.querySelectorAll('table')]
      const largeurs = tableaux.map((t) => ({ table: t.scrollWidth, boite: t.parentElement.clientWidth, defile: t.parentElement.scrollWidth > t.parentElement.clientWidth + 1 }))
      return { tableaux: tableaux.length, panneau: { scroll: panneau.scrollWidth, client: panneau.clientWidth }, largeurs }
    }, null, { timeout: 8_000 }).catch(() => null)
    if (!mesure) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'panneau non trouvé (repère incertain : #rp9-studio-inspecteur)' }
    const lu = JSON.stringify(mesure)
    if (mesure.tableaux === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucun <table> dans le panneau : ouvrir le tableau par pan à la main (repère incertain)" }
    const deborde = mesure.panneau.scroll > mesure.panneau.client + 1 || mesure.largeurs.some((l) => l.defile || l.table > l.boite + 1)
    return { verdict: deborde ? 'FAIL' : 'PASS', texte_lu: lu }
  })

  await aller(outils, ANNEAU_VIDE, 'toit')
  await preuve('ACAL1966', 'pan sans anneau posable : « aucune surface posable » avec la largeur réelle du pan, jamais « 0,00 m sur 0,00 m »', async () => {
    // La phrase réelle (apps/web/src/scripts/roofPro11/motifPanVide.ts) : « Aucun module : le retrait de rive (X m de chaque côté) ne laisse
    // aucune surface posable sur ce pan de W m de large ». On attend qu'elle soit rendue avant de la lire.
    await page.waitForFunction(() => /Aucun module\s*:/.test(document.querySelector('.cal-coque')?.innerText || ''), null, { timeout: 25_000 }).catch(() => {})
    const texte = await lire('.cal-coque')
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'atelier non lu' }
    if (/0,00 m sur 0,00 m/.test(texte)) return { verdict: 'FAIL', texte_lu: texte.match(/.{0,80}0,00 m sur 0,00 m.{0,40}/)?.[0] ?? texte.slice(0, 300) }
    const extrait = texte.match(/Aucun module\s*:[^\n]*?(aucune surface posable|retrait)[^\n]{0,160}/i)?.[0]
    if (!extrait) return { verdict: 'NON_PROUVE', texte_lu: texte.slice(0, 300), note: "la phrase « Aucun module : … » n'est pas rendue : le pan n'a pas de motif noté (donnée absente : pan à retrait vidant l'anneau, enregistré)" }
    return { verdict: /aucune surface posable sur ce pan( de [\d,]+ m de large)?/.test(extrait) || /ne laisse(nt)? que [\d,]+ m sur [\d,]+ m de large/.test(extrait) ? 'PASS' : 'FAIL', texte_lu: extrait }
  })

  if (PAN_NORD) await aller(outils, PAN_NORD, 'toit')
  await preuve('ACAL1970', 'un pan en pente tourné au nord sans module dit « pan orienté au nord »', async () => {
    if (!PAN_NORD) return ABSENT('pan_nord')
    await page.waitForFunction(() => /Aucun module\s*:/.test(document.querySelector('.cal-coque')?.innerText || ''), null, { timeout: 25_000 }).catch(() => {})
    const texte = await lire('.cal-coque')
    // Phrase réelle (motifPanVide.ts) : « Aucun module : pan en pente (N°) orienté au nord (azimut A°) ».
    const extrait = texte?.match(/Aucun module\s*:\s*pan en pente[^\n]{0,120}orienté au nord[^\n]{0,60}/i)?.[0] ?? null
    if (extrait) return { verdict: 'PASS', texte_lu: extrait, note: 'la planche imprimée (Documents) : à juger par un relecteur sur la capture' }
    return { verdict: 'NON_PROUVE', texte_lu: texte ? texte.slice(0, 300) : null, note: "motif non lu à l'écran : donnée absente (pan en pente nord, sans module, enregistré)" }
  })

  const reponse = page.waitForResponse((r) => /evaluer-electrique/.test(r.url()), { timeout: 30_000 }).catch(() => null)
  await aller(outils, DECISIONS, null, '?mode=expert&onglet=decisions-electriques')
  await preuve('ACAL1973', "la question d'arrêt rapide affichée est celle servie par l'évaluation (protections.questions)", async () => {
    const r = await reponse
    const corps = r ? await r.json().catch(() => null) : null
    const servie = corps?.protections?.questions?.find((q) => q?.champ === 'protections.exigences.arret_rapide')?.question
    if (!servie) return { verdict: 'NON_PROUVE', texte_lu: null, note: "l'évaluation n'a pas servi la question d'arrêt rapide" }
    const ecran = await lire('[data-testid="cal-onglet-panneau"], .cal-coque')
    if (ecran === null) return { verdict: 'NON_PROUVE', texte_lu: servie, note: "écran des décisions non lu" }
    return { verdict: ecran.includes(servie.replace(/\s+/g, ' ').trim()) ? 'PASS' : 'FAIL', texte_lu: `servie : « ${servie.slice(0, 200)} »` }
  })

  if (OMBRIERE) await aller(outils, OMBRIERE, 'documents')
  await preuve('ACAL1965', "une ombrière tracée sur un pan : une seule surface chiffrable (« Ombrière 1 »)", async () => {
    if (!OMBRIERE) return ABSENT('pan_avec_ombriere')
    // Les surfaces que le devis additionne sont servies par le détail (`surfaces_chiffrables`, serializers.surfaces_chiffrables). Un seul
    // libellé « Ombrière 1 » prouve la clause ; le choix par cases (`cal-devis-surfaces`) n'existe qu'avec toit ET autre surface.
    await page.locator('[data-testid="cal-bouton-devis"], [data-testid="cal-pret-a-envoyer"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    const { statut, corps } = await api(API_CAL(OMBRIERE))
    const surfaces = Array.isArray(corps?.surfaces_chiffrables) ? corps.surfaces_chiffrables : null
    if (statut !== 200 || !surfaces) return { verdict: 'NON_PROUVE', texte_lu: null, note: `detail ${statut} ; surfaces_chiffrables non servi` }
    const lu = `surfaces_chiffrables : ${dire(surfaces.map((x) => ({ libelle: x.libelle, kind: x.kind, modules: x.modules })), 400)}`
    const ombrieres = surfaces.filter((x) => /ombri/i.test(`${x.libelle} ${x.kind}`))
    if (ombrieres.length === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucune ombrière posée sur ce dossier : donnée absente (ombrière tracée SUR un pan, avec modules)" }
    const surfaceUi = await lire('[data-testid="cal-devis-surfaces"] summary', { delai: 3_000 })
    return { verdict: ombrieres.length === 1 && /Ombrière 1\b/.test(ombrieres[0].libelle) ? 'PASS' : 'FAIL', texte_lu: surfaceUi ? `${lu} ; écran : ${surfaceUi}` : lu }
  })

  if (FICHE_INCOMPLETE) await aller(outils, FICHE_INCOMPLETE, 'documents')
  await preuve('ACAL1983', 'le contrôle « Fiche incomplète » porte le bouton « Compléter la fiche du module »', async () => {
    if (!FICHE_INCOMPLETE) return ABSENT('fiche_module_incomplete')
    await page.locator('[data-testid="cal-pret-a-envoyer"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    const bouton = await lire(page.locator('[data-testid^="cal-pret-regler-"]', { hasText: /Compléter la fiche/ }), { delai: 6_000 })
    if (bouton === null) {
      const tous = await lire('[data-testid="cal-pret-a-envoyer"]')
      // Le bouton n'existe que sur un contrôle « Fiche incomplète » à régler : sans cette ligne, le cas n'est pas le bon (donnée absente).
      if (tous !== null && !/Fiche incomplète/i.test(tous)) return { verdict: 'NON_PROUVE', texte_lu: tous.slice(0, 400), note: 'donnée absente : aucun contrôle « Fiche incomplète » sur ce dossier (fiche complète)' }
      return { verdict: tous === null ? 'NON_PROUVE' : 'FAIL', texte_lu: tous ? tous.slice(0, 400) : null, note: tous === null ? 'Prêt à envoyer ? non lu' : 'aucun bouton « Compléter la fiche du module » (le cas a-t-il une fiche incomplète ?)' }
    }
    return juger(bouton, /^Compléter la fiche du module$/)
  })

  if (OBSTACLE_FAUTIF) await aller(outils, OBSTACLE_FAUTIF, 'documents')
  await preuve('ACAL1971', "« Régler » sur un contrôle d'obstacle ouvre l'étape Toit avec l'obstacle sélectionné", async () => {
    if (!OBSTACLE_FAUTIF) return ABSENT('obstacle_fautif')
    const ligne = page.locator('[data-testid^="cal-pret-ligne-"]', { hasText: /obstacle/i }).first()
    const dit = await lire(ligne, { delai: 15_000 })
    if (dit === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: "aucun contrôle d'obstacle à régler sur ce cas" }
    await cliquer(ligne.locator('[data-testid^="cal-pret-regler-"]'))
    await page.waitForFunction(() => /onglet=(pente|toit)|\/pente/.test(location.href) || document.querySelector('[data-testid="cal-coque"][data-etape="toit"]'), null, { timeout: 15_000 }).catch(() => {})
    const url = page.url()
    const toit = /onglet=(pente|toit)|\/pente/.test(url) || (await page.locator('[data-testid="cal-coque"][data-etape="toit"]').count()) > 0
    const lu = `ligne : « ${dit.slice(0, 200)} » ; après « Régler » : ${url.replace(/^https?:\/\/[^/]+/, '')}`
    return { verdict: toit && /Sélectionnez l'obstacle/.test(dit) ? 'PASS' : 'FAIL', texte_lu: lu, note: "l'obstacle effectivement sélectionné sur la carte : à juger par un relecteur sur la capture" }
  })
})
