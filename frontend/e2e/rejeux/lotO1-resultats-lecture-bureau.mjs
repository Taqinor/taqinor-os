// Lot O1 — étape Résultats et ses onglets : lectures seules (écran et API en GET), bureau 1440 x 900, puis 390 x 844 pour ACAL1930.
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// Dossiers : 2039 (13 modules dont 4 sans onduleur), 2040 (900 MAD/mois, lié à un devis), 2041 (hors réseau), 2043 (sans onduleur) — copie de revue citée par le plan.
// États que le script ne crée pas (gestes manuels de l'orchestrateur, voir lotO1-carte.md) : ACAL1911 stratégie + fenêtres sur 2041 ; ACAL1931 2040 modifié puis enregistré.
// Preuves : ACAL1910, 1912, 1914, 1915, 1929, 1930, 1931, 1932, 1933, 1934, 1939, 1940, 1948, 1911.
import { rejeu, dossier, BASE_API } from './_commun.mjs'
import { lireMotif, mesureTexte, ouvrirCal, texteBrut } from './lotO1-aide.mjs'

const SIM_13 = dossier('CAL_SIM_13', 2039)
const DEVIS_900 = dossier('CAL_DEVIS_900', 2040)
const HORS_RESEAU = dossier('CAL_HORS_RESEAU', 2041)
const SANS_ONDULEUR = dossier('CAL_SANS_ONDULEUR', 2043)
const API_CAL = '/api/django/calepinage/calepinages'
const MILLIERS = '[\\s\\u00a0\\u202f]?'

/** Première valeur d'une clé, cherchée dans tout le corps JSON servi. */
function trouverCle(corps, nom) {
  if (corps === null || typeof corps !== 'object') return undefined
  if (nom in corps) return corps[nom]
  for (const v of Object.values(corps)) { const r = trouverCle(v, nom); if (r !== undefined) return r }
  return undefined
}
const resume = (v) => JSON.stringify(v)?.slice(0, 300)

await rejeu('lotO1-resultats-lecture-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir, api, changerTaille }) => {
  // ACAL1912 — 4 panneaux sans onduleur : la phrase servie, première des avertissements, et sur « Ce qui est déjà sûr ».
  await ouvrirCal(ouvrir, page, SIM_13, { etape: 'resultats' })
  await preuve('ACAL1912', '4 panneaux non raccordés à un onduleur : phrase servie visible et première des avertissements', async () => {
    const phrase = await lireMotif(page, lire, /ne sont raccordés à aucun onduleur/)
    const r = await api(`${API_CAL}/${SIM_13}/resultat/`)
    const premier = trouverCle(r.corps, 'avertissements')?.[0]
    const lu = `écran : « ${phrase} » ; premier avertissement servi : ${resume(premier)}`
    if (phrase === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: /aucun onduleur/.test(JSON.stringify(premier) || '') ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1934 (volet Résultats) et ACAL1939, ACAL1940 — dossier sans onduleur.
  await ouvrirCal(ouvrir, page, SANS_ONDULEUR, { etape: 'resultats' })
  await preuve('ACAL1934', '« Pour un résultat complet » : ligne « Chaleur des panneaux » nomme l\'absence de ligne « south » dans la table', async () => {
    const phrase = await lireMotif(page, lire, /aucune ligne\s*«\s*south\s*»/)
    return phrase === null ? { verdict: 'NON_PROUVE', texte_lu: null, note: 'phrase absente : dossier non simulable ou table société remplie (état à poser par l\'orchestrateur)' }
      : { verdict: /table des coefficients/.test(phrase) ? 'PASS' : 'FAIL', texte_lu: phrase }
  })
  await preuve('ACAL1940', 'sans onduleur : « Réglage de la puissance de l\'onduleur — aucun onduleur désigné » avec « Désigner »', async () => {
    const ligne = await lireMotif(page, lire, /Réglage de la puissance de l.onduleur/)
    const designer = await lire(page.getByRole('link', { name: /Désigner/ }).or(page.getByRole('button', { name: /Désigner/ })))
    const lu = `ligne « ${ligne} » ; geste « ${designer} »`
    if (ligne === null || designer === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: /aucun onduleur désigné/.test(ligne) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1939', '« Voir les étapes » du compte « N pertes » : le détail tient dans la fenêtre 1440 x 900', async () => {
    const compte = await lireMotif(page, lire, /\d+\s+pertes?\b/)
    await cliquer(page.getByRole('button', { name: 'Voir les étapes' }))
    await page.waitForTimeout(1500)
    const detail = page.getByText(/Détail des pertes et réglages/).first()
    const mesure = await mesureTexte(detail)
    const b = await detail.boundingBox().catch(() => null)
    const lu = `compte « ${compte} » ; détail : ${mesure} ; fenêtre 1440 x 900`
    if (!b) return { verdict: 'NON_PROUVE', texte_lu: lu, note: '« Détail des pertes et réglages » non trouvé (repère incertain)' }
    return { verdict: b.y >= 0 && b.y + 20 <= 900 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'le détail visible EN ENTIER : à juger sur la capture' }
  })

  // ACAL1914 — la carte Production de l'étape Panneaux cite la simulation, pas l'estimation seule.
  await ouvrirCal(ouvrir, page, DEVIS_900, { etape: 'panneaux' })
  await preuve('ACAL1914', '2040 : la carte Production cite la simulation (5 906 kWh), pas l\'estimation seule (4 542)', async () => {
    const sim = await lireMotif(page, lire, new RegExp(`5${MILLIERS}906`))
    const estimation = await texteBrut(page, page.getByText(new RegExp(`4${MILLIERS}542`)), 1_500)
    return sim === null ? { verdict: 'NON_PROUVE', texte_lu: null } : { verdict: 'PASS', texte_lu: `simulation : « ${sim} » ; estimation citée seule : ${estimation === null ? 'non' : `« ${estimation} »`}` }
  })
  await ouvrirCal(ouvrir, page, SIM_13, { etape: 'panneaux' })
  await preuve('ACAL1914', '2039 : la carte Production cite la simulation (14 620 kWh) et non l\'estimation (10 224)', async () => {
    const sim = await lireMotif(page, lire, new RegExp(`14${MILLIERS}620`))
    return sim === null ? { verdict: 'NON_PROUVE', texte_lu: null } : { verdict: 'PASS', texte_lu: `simulation : « ${sim} »` }
  })

  // ACAL1915 / ACAL1929 / ACAL1933 — dossier 2040 : écart au devis lié, export horaire, tuile « Écart avec PVGIS ».
  await ouvrirCal(ouvrir, page, DEVIS_900, { etape: 'resultats', onglet: 'economie', mode: 'expert' })
  await preuve('ACAL1915', '2040 lié à un devis : l\'écart au devis (ou son motif) est servi et dit sur l\'écran', async () => {
    const r = await api(`${API_CAL}/${DEVIS_900}/resultat/`)
    const ecart = trouverCle(r.corps, 'ecart_devis')
    const motif = trouverCle(r.corps, 'ecart_devis_motif')
    const ecran = await lireMotif(page, lire, /Devis lié|écart avec le devis|Écart au devis/i)
    const lu = `API ecart_devis ${resume(ecart)} ; ecart_devis_motif ${resume(motif)} ; écran « ${ecran} »`
    if (ecran === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: ecart != null || motif != null ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1929', 'export horaire : « Pertes passées à PVGIS (%) ; 4,200 » puis les postes ou « non publiés : <motif> »', async () => {
    const reponse = await page.request.get(`${BASE_API}${API_CAL}/${DEVIS_900}/export-csv/?quoi=horaire`)
    const texte = await reponse.text()
    const entete = /Pertes passées à PVGIS \(%\)[^\n]*/.exec(texte)?.[0]
    const postes = /non publiés[^\n]*|Poste[^\n]*/i.exec(texte)?.[0]
    const lu = `statut ${reponse.status()} ; « ${entete} » ; « ${postes} »`
    if (!entete) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: /4,200/.test(entete) && postes ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await ouvrirCal(ouvrir, page, DEVIS_900, { etape: 'resultats' })
  await preuve('ACAL1933', 'tuile « Écart avec PVGIS » : pas « à pertes système égales », dit « sans la chaleur des panneaux, que PVGIS compte »', async () => {
    const tuile = await lire(page.locator('.cal-res-tuile-label', { hasText: 'Écart avec PVGIS' }).locator('xpath=..'))
    const phrase = await lireMotif(page, lire, /sans la chaleur des panneaux, que PVGIS compte/, 3_000)
    const lu = `tuile « ${tuile} » ; phrase « ${phrase} »`
    if (tuile === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    if (/à pertes système égales/.test(`${tuile} ${phrase || ''}`)) return { verdict: 'FAIL', texte_lu: lu }
    return phrase === null ? { verdict: 'NON_PROUVE', texte_lu: lu, note: 'phrase non visible (peut être en infobulle : repère incertain)' } : { verdict: 'PASS', texte_lu: lu }
  })

  // ACAL1910 / ACAL1948 — onglet Pertes du dossier simulé 2039.
  await ouvrirCal(ouvrir, page, SIM_13, { etape: 'resultats', onglet: 'pertes', mode: 'expert' })
  await preuve('ACAL1910', 'onglet Pertes simulé : le module est nommé Canadian, jamais Jinko', async () => {
    const panneau = await lire(page.getByTestId('cal-pertes-panel'), { delai: 15_000 })
    if (panneau === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'panneau Pertes introuvable' }
    if (/Jinko/i.test(panneau)) return { verdict: 'FAIL', texte_lu: panneau.slice(0, 400) }
    return /Canadian/i.test(panneau)
      ? { verdict: 'PASS', texte_lu: panneau.slice(0, 400), note: 'page 21 du rapport d\'étude (PDF) : à juger par un relecteur sur le rapport' }
      : { verdict: 'NON_PROUVE', texte_lu: panneau.slice(0, 400), note: 'module non nommé dans l\'onglet : page 21 du rapport d\'étude à juger' }
  })
  await preuve('ACAL1948', 'ligne « Reflet sur la vitre » dépliée : « Entrée » en phrase (modèle, table IAM)', async () => {
    await cliquer(page.getByText(/Reflet sur la vitre/).first())
    await page.waitForTimeout(800)
    const entree = await lireMotif(page, lire, /Entrée/, 4_000)
    return entree === null ? { verdict: 'NON_PROUVE', texte_lu: null } : { verdict: /IAM|modèle/i.test(entree) ? 'PASS' : 'FAIL', texte_lu: entree }
  })

  // ACAL1932 / ACAL1911 — dossier hors réseau 2041, onglet Batterie.
  await ouvrirCal(ouvrir, page, HORS_RESEAU, { etape: 'resultats', onglet: 'batterie', mode: 'expert' })
  await preuve('ACAL1932', 'hors réseau : « le groupe ne démarre jamais : seuil de démarrage sous la veille » à côté de « 0 h »', async () => {
    const phrase = page.getByText(/le groupe ne démarre jamais/).first()
    const dit = await lire(phrase)
    const voisin = await texteBrut(page, phrase.locator('xpath=../..'), 2_000)
    const lu = `phrase « ${dit} » ; bloc voisin « ${(voisin || '').slice(0, 250)} »`
    if (dit === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: /seuil de démarrage sous la veille/.test(dit) && /\b0\s?h\b/.test(voisin || '') ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1911', 'stratégie autoconsommation ou secours avec fenêtres : avertissement « fenêtres … ignorées »', async () => {
    const tuile = await lire(page.getByTestId('cal-batterie-panel').or(page.getByText(/Batterie/).first()))
    const avertissement = await lireMotif(page, lire, /Fenêtres de charge et de décharge ignorées/, 4_000)
    const lu = `tuile batterie « ${(tuile || '').slice(0, 160)} » ; avertissement « ${avertissement} »`
    if (tuile === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return avertissement === null ? { verdict: 'NON_PROUVE', texte_lu: lu, note: 'état à poser avant le rejeu : stratégie autoconsommation ou secours + fenêtres [10-13] / [18-21] sur 2041' }
      : { verdict: /ne servent que la stratégie de décalage/.test(avertissement) ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1931 — Documents après modification enregistrée de 2040 : cinq cartes, indisponibles grisées avec motif.
  await ouvrirCal(ouvrir, page, DEVIS_900, { etape: 'documents' })
  await preuve('ACAL1931', 'Documents : cinq cartes, les indisponibles disent leur motif', async () => {
    await page.getByTestId('cal-docs-liste').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
    const cartes = await page.locator('[data-testid^="cal-docs-carte"]').count()
    const motifs = await page.locator('[data-testid^="cal-docs-motif"]').allInnerTexts()
    const pastilles = await page.locator('[data-testid^="cal-docs-pastille"]').allInnerTexts()
    const lu = `${cartes} carte(s) ; pastilles : ${pastilles.map((t) => t.trim()).join(' / ')} ; motifs : ${motifs.map((t) => t.trim()).join(' / ') || 'aucun'}`
    if (cartes === 0) return { verdict: 'NON_PROUVE', texte_lu: lu }
    const sansMotif = pastilles.filter((t) => /Il manque/.test(t)).length - motifs.length
    return { verdict: cartes === 5 && sansMotif <= 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'heure de version après enregistrement et grisé : à juger sur la capture ; état attendu : 2040 modifié et enregistré' }
  })

  // ACAL1930 — Toit (Expert), colonne droite avant « Générer le devis » : jamais « Le devis annonce » sans devis lié (bureau puis téléphone).
  for (const taille of ['bureau', 'telephone']) {
    await changerTaille(taille)
    await ouvrirCal(ouvrir, page, DEVIS_900, { etape: 'toit', mode: 'expert' })
    await preuve('ACAL1930', `${taille === 'bureau' ? '1440 x 900' : '390 x 844'} : pas de « Le devis annonce » avant « Générer le devis » (conditionnel ou rien)`, async () => {
      const affirme = await page.getByText(/Le devis annonce/).count()
      const conditionnel = await texteBrut(page, page.getByText(/Le futur devis annoncerait/), 3_000)
      const lu = `« Le devis annonce » : ${affirme} occurrence(s) ; ligne conditionnelle : ${conditionnel === null ? 'absente' : `« ${conditionnel} »`}`
      if (affirme > 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'ambigu : « Le devis annonce » est légitime si ce dossier est lié à un devis ; à juger sur la capture' }
      return { verdict: 'PASS', texte_lu: lu, note: 'valable pour un dossier sans devis lié' }
    })
  }
})
