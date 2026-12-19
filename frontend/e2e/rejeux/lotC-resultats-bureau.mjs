/**
 * Lot C — Résultats (guidé) en 1440 × 900, lecture seule.
 * Tâches : ACAL1602 (P50 des seuls modules raccordés), ACAL1605 (écrêtage × 1), ACAL1607 (chaleur calculée),
 * ACAL1619 (compte des pertes annoncé = lignes listées).
 *
 * Compte : le compte de revue de la copie de revue (celui qui possède les calepinages cités par le plan, ligne 1912).
 * Dossiers : CALEPINAGE_RACCORDEMENT (défaut 1983 : 13 modules de 710 W, onduleur 5 kW, 1 chaîne de 9, 4 hors chaîne)
 *            CALEPINAGE_THERMIQUE   (défaut 1978 : module « F2-RESU-b Module 700W », fiche 2793).
 * État attendu de la société : ETAT_METEO=pluriannuel (puis annee_type au second lancer). Le script LIT l'état, ne le change jamais.
 * Aucune écriture, aucun brouillon. Clics : un seul lien de navigation (« Renseigner » de la ligne chaleur), en dernier.
 */
import { rejeu, dossier } from './_commun.mjs'
import { lireResultat, nombre, jugerEtatMeteo, aplatir } from './lotC-outils.mjs'

const RACCORDEMENT = dossier('CALEPINAGE_RACCORDEMENT', 1983)
const THERMIQUE = dossier('CALEPINAGE_THERMIQUE', 1978)

await rejeu('lotC-resultats-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, api }) => {
  const res = await lireResultat(api, RACCORDEMENT)

  await preuve('ACAL1673', `état de la météo de la société lu sur ${RACCORDEMENT} (jamais changé par le script)`,
    async () => (res ? jugerEtatMeteo(api, res) : { verdict: 'NON_PROUVE', texte_lu: null, note: 'resultat/ illisible' }))

  // ---- ACAL1602 : API puis écran
  await preuve('ACAL1602', 'P50 de tête = modules raccordés seuls (≈ 10 419 kWh, pas 13 053) ; hors_chaine servi', async () => {
    if (!res) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'resultat/ illisible' }
    const p50 = nombre(res.production?.total?.p50_kwh)
    const chaine = res.electrique?.chainage
    const hors = res.production?.hors_chaine
    const lu = `p50 ${p50} kWh ; chaînés ${chaine?.modules} ; reste ${chaine?.reste} ; hors_chaine ${JSON.stringify(hors?.modules)} modules / ${hors?.p50_kwh} kWh`
    if (p50 === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'p50 absent : calepinage non simulé' }
    const bon = Math.abs(p50 - 10419) / 10419 <= 0.05 && chaine?.reste === 4 && hors?.modules === 4
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'cible 10 419 kWh (±5 %) et 4 modules hors chaîne : valeurs du plan, à relativiser si la pile a changé' }
  })

  await ouvrir(`/calepinage/${RACCORDEMENT}?onglet=pertes`)
  await preuve('ACAL1602', 'alerte « 4 panneaux ne sont raccordés à aucun onduleur » + « Production comptée sur 9 des 13 »', async () => {
    const texte = await lire('section[data-zone="non-raccordes"]')
    return juger(texte, /4 panneaux ne sont raccordés à aucun onduleur.*9 des 13/)
  })
  await preuve('ACAL1602', 'le chiffre de tête de l’écran = le p50 servi', async () => {
    const texte = await lire(page.getByTestId('acal443-heros'))
    const p50 = nombre(res?.production?.total?.p50_kwh)
    if (texte === null || p50 === null) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'chiffre de tête ou p50 servi absent' }
    const chiffres = texte.replace(/\D/g, '')
    return { verdict: chiffres.includes(String(Math.round(p50))) ? 'PASS' : 'FAIL', texte_lu: `${texte.slice(0, 200)} | p50 servi ${p50}`,
      note: 'si l’écran affiche des MWh, comparer à la main' }
  })
  await preuve('ACAL1602', 'la cascade finit sur le p50 des 9 modules (kwh_apres de la dernière étape ≈ p50, ±3 %)', async () => {
    const etapes = res?.cascade?.etapes
    const p50 = nombre(res?.production?.total?.p50_kwh)
    if (!Array.isArray(etapes) || !etapes.length || p50 === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'cascade ou p50 absents' }
    const derniere = etapes[etapes.length - 1]
    const fin = nombre(derniere.kwh_apres)
    const lu = `dernière étape « ${derniere.etape} » kwh_apres ${fin} ; p50 ${p50}`
    if (fin === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: Math.abs(fin - p50) / p50 <= 0.03 ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1602', 'tuile / histogramme d’écrêtage lus à l’écran (repère incertain)', async () => {
    const texte = await lire(page.getByTestId('acal737-phrase'))
    return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'à juger par un relecteur sur la capture : les 9 modules de la tuile d’écrêtage doivent être les mêmes que ceux du ratio DC/AC' }
  })

  await ouvrir(`/calepinage/${RACCORDEMENT}?onglet=verdict-electrique&mode=expert`)
  await preuve('ACAL1602', 'ratio DC/AC calculé sur les 9 modules (9 × 710 W / 5 kW ≈ 1,28)', async () => {
    const texte = await lire(page.getByText(/Rapport DC\/AC/).first())
    const m = texte && texte.match(/Rapport DC\/AC\s*:?\s*(\d+[,.]\d+)/)
    if (!m) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'ratio DC/AC non lu (repère incertain : libellé « Rapport DC/AC »)' }
    const ratio = Number(m[1].replace(',', '.'))
    return { verdict: Math.abs(ratio - (9 * 710) / 5000) <= 0.02 ? 'PASS' : 'FAIL', texte_lu: `${texte.slice(0, 200)} | attendu ${(9 * 710 / 5000).toFixed(2)} (plan : 9 modules, 710 W, 5 kW)` }
  })

  // ---- ACAL1605 : API seule
  await preuve('ACAL1605', 'écrêtage : entree.distribution.energie_ecretee_kwh ≈ perte_kwh de l’étape (pas ×10)', async () => {
    const etape = res?.cascade?.etapes?.find((e) => e.etape === 'ecretage')
    const distribution = etape?.entree?.distribution?.energie_ecretee_kwh
    const perte = nombre(etape?.perte_kwh)
    const lu = `étape ecretage : perte_kwh ${perte} ; distribution.energie_ecretee_kwh ${distribution}`
    if (!etape || perte === null || nombre(distribution) === null || perte === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'étape écrêtage absente, nulle ou sans distribution' }
    const rapport = distribution / perte
    return { verdict: rapport > 0.9 && rapport < 1.1 ? 'PASS' : 'FAIL', texte_lu: `${lu} ; rapport ${rapport.toFixed(3)}`, note: 'plan : ≈ 1 514 kWh en pluriannuel' }
  })

  // ---- ACAL1607 : calepinage thermique
  const resT = await lireResultat(api, THERMIQUE)
  await preuve('ACAL1607', 'étape thermique appliquée, provenance fiche/société, perte non nulle, sans « absent de la fiche »', async () => {
    const etape = resT?.cascade?.etapes?.find((e) => e.etape === 'thermique')
    if (!etape) return { verdict: 'NON_PROUVE', texte_lu: null, note: `étape thermique absente de ${THERMIQUE}` }
    const provenance = etape.entree?.provenance ?? null
    const motif = `${etape.motif_omission ?? ''} ${etape.motif_lisible ?? ''}`
    const lu = `thermique : perte_kwh ${etape.perte_kwh}, provenance ${JSON.stringify(provenance)}, motif_omission ${JSON.stringify(etape.motif_omission)}`
    const bon = nombre(etape.perte_kwh) > 0 && /fiche|soci/i.test(JSON.stringify(provenance))
      && !etape.motif_omission && !/absent de la fiche|forfait/i.test(motif)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await ouvrir(`/calepinage/${THERMIQUE}?onglet=pertes`)
  await preuve('ACAL1607', '« Chaleur des panneaux » ne figure plus dans « Pour un résultat complet »', async () => {
    const zone = page.locator('[data-zone="etape-resultats"]')
    if (await zone.count() === 0) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'étape Résultats non affichée' }
    const listes = page.locator('[data-testid="acal700-liste"], [data-testid="calx48-manques-liste"], [data-testid="acal1833-manques"]')
    const nb = await listes.count()
    const texte = aplatir((await listes.allInnerTexts()).join(' | '))
    if (nb === 0) return { verdict: 'PASS', texte_lu: 'étape Résultats affichée ; aucune liste « Pour un résultat complet » (0 liste lue)' }
    return juger(texte, /Chaleur des panneaux/, { absent: true })
  })
  await preuve('ACAL1607', 'plus de « poste forfaitaire conservé » à l’écran', async () => {
    const texte = await lire('[data-zone="etape-resultats"]')
    return juger(texte, /forfaitaire conserv/i, { absent: true })
  })

  // ---- ACAL1619 : calepinage 1983, compte annoncé = lignes listées
  await ouvrir(`/calepinage/${RACCORDEMENT}?onglet=pertes`)
  await preuve('ACAL1619', 'le nombre annoncé = lignes listées (+ « et N autres » avec « Voir les étapes »)', async () => {
    const compteur = await lire(page.getByTestId('acal1833-compteur'))
    if (compteur === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune liste « Pour un résultat complet » (résultat complet ?) : état du dossier à vérifier' }
    const annonce = Number((compteur.match(/\d+/) || [])[0])
    const lignes = await page.getByTestId('acal700-ligne').count()
    const autres = await lire(page.getByTestId('acal700-autres'), { delai: 1_500 })
    const k = autres ? Number((autres.match(/et (\d+)/) || [])[1] || 0) : 0
    const voir = autres ? await page.getByRole('button', { name: 'Voir les étapes' }).count() : 0
    const lu = `compteur « ${compteur} » ; ${lignes} ligne(s) ; autres « ${autres} » ; bouton « Voir les étapes » ×${voir}`
    const bon = Number.isFinite(annonce) && (lignes + k === annonce) && (k === 0 || voir > 0)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'repère incertain : le compteur est supposé annoncer le total (lignes + autres)' }
  })
  await preuve('ACAL1619', '« Démarrage rapide » : phrase du décompte lue (à comparer à la page Démarrage rapide)', async () => {
    const texte = await lire(page.getByTestId('acal700-demarrage-texte'))
    return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'à juger par un relecteur sur la capture : ne compte que les réglages réellement vides, comme la page Démarrage rapide' }
  })
  await preuve('ACAL1619', 'la ligne « Chaleur des panneaux » ouvre les Réglages simulation (ligne des coefficients par type de pose)', async () => {
    const ligne = page.getByTestId('acal700-ligne').filter({ hasText: 'Chaleur des panneaux' }).first()
    if (await ligne.count() === 0) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune ligne « Chaleur des panneaux » listée sur ce dossier (déjà comptée, ou état différent du plan)' }
    await cliquer(ligne.getByTestId('acal700-renseigner'))
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    const texte = await lire(page.getByText(/coefficients? (de température )?par type de pose|type de pose/i))
    return { verdict: texte && /reglages/.test(page.url()) ? 'PASS' : 'NON_PROUVE', texte_lu: texte ? `${page.url()} | ${texte}` : null, note: 'repère incertain : libellé de la ligne de coefficients' }
  })
})
