/**
 * Lot C — Panneaux, Séries, Documents en 1440 × 900, lecture seule (aucun clic d'écriture, aucun dépôt).
 * Tâches : ACAL1613 (part de la consommation sur les cartes de l'étape Panneaux), ACAL1614 (CSV au pas du jour en
 *          pluriannuel), ACAL1615 (rapport d'ombrage disponible), ACAL1616 (PDF « Pertes expliquées en 5 postes »),
 *          ACAL1621 (« Joindre la carte de chaleur » : capture seulement).
 *
 * Compte : le compte de revue de la copie de revue (celui qui possède les calepinages cités par le plan, ligne 1912).
 * Dossiers : CALEPINAGE_FACTURE_A (défaut 1988) et CALEPINAGE_FACTURE_B (défaut 1898) : calepinages liés au devis DEV-202611-0002 ;
 *            CALEPINAGE_SERIES (défaut 1898 : simulé) ; clé de fabrique `acces_solaire` (ou CALEPINAGE_OMBRAGE ; défaut 1936 : avec accès solaire).
 * État attendu de la société : ETAT_METEO=pluriannuel (puis annee_type au second lancer). Le script LIT l'état, ne le change jamais.
 * Ordre : tout est en lecture ; le PDF est téléchargé en GET (pas de clic sur « Rapport d'ombrage »).
 */
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { RACINE, lireResultat, jugerEtatMeteo, etatServi, lirePdf, lireTexte, trouverParCode, aplatir } from './lotC-outils.mjs'

const FACTURE_A = dossier('CALEPINAGE_FACTURE_A', 1988)
const FACTURE_B = dossier('CALEPINAGE_FACTURE_B', 1898)
const SERIES = dossier('CALEPINAGE_SERIES', 1898)
// Clé de la fabrique : calepinage simulé AVEC accès solaire saisi (le rapport d'ombrage n'existe que dans ce cas).
const OMBRAGE = dossierFabrique('acces_solaire', { variable: 'CALEPINAGE_OMBRAGE', defaut: 1936 })

await rejeu('lotC-panneaux-documents-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, ouvrir, api }) => {
  const resS = await lireResultat(api, SERIES)
  await preuve('ACAL1673', `état de la météo de la société lu sur ${SERIES} (jamais changé par le script)`,
    async () => (resS ? jugerEtatMeteo(api, resS) : { verdict: 'NON_PROUVE', texte_lu: null, note: 'resultat/ illisible' }))

  // ---- ACAL1613 : cartes de l'étape Panneaux (capture 1440 × 900 à côté de Panneaux.dc.html)
  for (const id of [FACTURE_A, FACTURE_B]) {
    await ouvrir(`/calepinage/${id}?onglet=fiches`)
    await preuve('ACAL1613', `${id} : chaque carte porte « ≈ N % de la consommation » (capture à côté de Panneaux.dc.html)`, async () => {
      const facture = await lire(page.getByTestId('cal-panneaux-option-facture'))
      const max = await lire(page.getByTestId('cal-panneaux-option-max'))
      const lu = `facture : « ${facture} » ; max : « ${max} »`
      if (facture === null || max === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'carte absente (étape Panneaux non ouverte par ?onglet=fiches ? repère incertain)' }
      const motif = /≈\s*\d+\s*%\s*de la consommation/
      return { verdict: motif.test(facture) && motif.test(max) ? 'PASS' : 'FAIL', texte_lu: lu }
    })
    await preuve('ACAL1613', `${id} : « le devis annonce N % (méthode du devis) » sur la carte recommandée si l’écart dépasse 1 point`, async () => {
      const facture = await lire(page.getByTestId('cal-panneaux-option-facture'))
      if (facture === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Couvrir la facture » absente' }
      const vu = /le devis annonce \d+\s*% \(méthode du devis\)/.test(facture)
      return { verdict: vu ? 'PASS' : 'NON_PROUVE', texte_lu: facture, note: vu ? undefined : 'phrase absente : écart ≤ 1 point, ou devis non lié à ce dossier ; à juger sur la capture' }
    })
  }

  // ---- ACAL1614 : Séries
  await ouvrir(`/calepinage/${SERIES}?onglet=series&mode=expert`)
  await preuve('ACAL1614', 'carte « Série horaire (CSV) » : aide « au pas du jour en météo pluriannuelle »', async () => {
    const texte = await lire(page.getByTestId('cal-series-ligne-horaire'))
    return juger(texte, /au pas du jour en météo pluriannuelle/)
  })
  const etat = etatServi(resS).etat
  await preuve('ACAL1614', 'CSV horaire : ligne « Pas de temps;jour (série agrégée au jour…) » en pluriannuel, absente en année type', async () => {
    const { statut, texte } = await lireTexte(page, `${RACINE}/${SERIES}/export-csv/?quoi=horaire&pas=horaire`)
    if (statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: `statut ${statut}`, note: 'export-csv non servi (calepinage non simulé ?)' }
    const entete = aplatir(texte.split('\n').slice(0, 12).join(' | ')).slice(0, 400)
    const lignes = texte.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length
    const dit = /Pas de temps\s*[;:]\s*jour/.test(texte) // le CSV sépare par « ; » (export_csv.py : 'Pas de temps;jour (série agrégée au jour, fenêtre …)')
    if (etat === null) return { verdict: 'NON_PROUVE', texte_lu: entete, note: 'état de la météo non lu' }
    const attendu = etat === 'pluriannuel'
    return { verdict: dit === attendu ? 'PASS' : 'FAIL', texte_lu: `état ${etat} ; ligne « Pas de temps;jour » ${dit ? 'présente' : 'absente'} ; ${lignes} lignes de données ; en-tête : ${entete}`,
      note: 'pas=horaire : valeur de la liste « Pas » de l’écran ; en année type le fichier doit rester horaire (≈ 8 760 lignes)' }
  })

  // ---- ACAL1616 : PDF « Pertes expliquées en 5 postes » (lu avant les documents)
  await preuve('ACAL1616', 'PDF pertes en 5 postes : aucun motif interne, pourcentages à une décimale, une page', async () => {
    const inventaire = await api(`${RACINE}/${SERIES}/documents/`)
    const entree = trouverParCode(inventaire.corps, 'pertes_en_postes')
    const chemin = entree?.endpoint ? (entree.endpoint.startsWith('/') ? entree.endpoint : `${RACINE}/${SERIES}/${entree.endpoint}`) : `${RACINE}/${SERIES}/pertes-en-postes.pdf/`
    const pdf = await lirePdf(page, chemin)
    if (pdf.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: `statut ${pdf.statut}`, note: 'PDF non servi (calepinage non simulé ?)' }
    if (pdf.texte === null) return { verdict: 'NON_PROUVE', texte_lu: `PDF ${pdf.taille} octets, ${pdf.pages} page(s) comptée(s) sans texte`, note: 'texte illisible ici (pdftotext absent) : à relire sur la capture ou avec PyMuPDF' }
    const plat = aplatir(pdf.texte)
    const interdits = plat.match(/Le silence est explicite|littéral de code|PV\*SOL assume|en v1/gi) || []
    const pourcents = plat.match(/\d+(?:[.,]\d+)?\s?%/g) || []
    const sansDecimale = pourcents.filter((p) => !/[.,]\d\s?%$/.test(p))
    const lu = `${pdf.pages} page(s) ; motifs internes : ${JSON.stringify(interdits)} ; ${pourcents.length} pourcentage(s), sans décimale : ${JSON.stringify(sansDecimale)}`
    return { verdict: interdits.length === 0 && pourcents.length > 0 && sansDecimale.length === 0 && pdf.pages === 1 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'majuscules et causes courtes (« non calculé : aucun obstacle saisi ») : à juger sur le texte' }
  })

  // ---- ACAL1615 / ACAL1621 : Documents (copie avec accès solaire)
  await ouvrir(`/calepinage/${OMBRAGE}?onglet=documents&mode=expert`)
  await preuve('ACAL1615', 'documents/ : rapport_ombrage.disponible = true ; bouton « Rapport d’ombrage » actif ; PDF servi (capture à côté de Documents.dc.html)', async () => {
    const inventaire = await api(`${RACINE}/${OMBRAGE}/documents/`)
    const entree = trouverParCode(inventaire.corps, 'rapport_ombrage')
    if (!entree) return { verdict: 'NON_PROUVE', texte_lu: `statut ${inventaire.statut}`, note: 'entrée rapport_ombrage absente de documents/' }
    const bouton = page.getByTestId('cal-doc-bouton-rapport_ombrage')
    const visible = await bouton.first().waitFor({ state: 'visible', timeout: 8_000 }).then(() => true, () => false)
    const actif = visible ? await bouton.first().isEnabled() : null
    const chemin = entree.endpoint?.startsWith('/') ? entree.endpoint : `${RACINE}/${OMBRAGE}/rapport-ombrage.pdf/`
    const pdf = await lirePdf(page, chemin)
    const lu = `disponible ${entree.disponible} ; motif ${JSON.stringify(entree.motif ?? null)} ; bouton ${visible ? (actif ? 'actif' : 'inactif') : 'introuvable'} ; PDF statut ${pdf.statut}, ${pdf.signature}, ${pdf.taille} octets`
    if (!visible) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'bouton introuvable (repère incertain : data-testid cal-doc-bouton-rapport_ombrage)' }
    return { verdict: entree.disponible === true && actif && pdf.statut === 200 && pdf.signature === '%PDF-' ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1621', '« Joindre la carte de chaleur » : état du bouton lu, clic non rejoué (dépose une image)', async () => {
    const bouton = page.getByTestId('cal-doc-bouton-joindre-ombrage')
    const visible = await bouton.first().waitFor({ state: 'visible', timeout: 8_000 }).then(() => true, () => false)
    const absent = await lire(page.getByTestId('cal-doc-images-outil-absent'), { delai: 1_500 })
    const lu = `bouton « Joindre la carte de chaleur » ${visible ? (await bouton.first().isEnabled() ? 'actif' : 'inactif') : 'introuvable'} ; message : ${absent ?? 'aucun'}`
    return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'à juger par un relecteur sur la capture : le dépôt (modules teintés rouge-jaune-vert, légende 0-100 %) est un geste d’écriture avec l’outil 3D ouvert ; il reste manuel' }
  })
})
