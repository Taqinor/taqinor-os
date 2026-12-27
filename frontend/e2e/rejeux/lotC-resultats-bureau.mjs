/**
 * Lot C — Résultats (guidé) en 1440 × 900, lecture seule.
 * Tâches : ACAL1602 (P50 des seuls modules raccordés), ACAL1605 (écrêtage × 1), ACAL1607 (chaleur calculée),
 * ACAL1619 (compte des pertes annoncé = lignes listées).
 *
 * Compte : le compte de revue de la copie de revue (celui qui possède les calepinages cités par le plan, ligne 1912).
 * Dossiers (clés de la fabrique `fabrique-dossiers.mjs`, ou la variable d'environnement entre parenthèses) :
 *   `non_raccordes`     (CALEPINAGE_RACCORDEMENT) : simulé, des panneaux posés dont certains ne sont dans aucune chaîne ;
 *   `ecretage_non_nul`  (CALEPINAGE_ECRETAGE)     : simulé avec un écrêtage notable (perte d'écrêtage > 0) ; à défaut, le dossier `non_raccordes` ;
 *   `resultat_incomplet`(CALEPINAGE_INCOMPLET)    : résultat INCOMPLET (des lignes « Pour un résultat complet » servies dans cascade.a_renseigner) ;
 *   CALEPINAGE_THERMIQUE (défaut 1978 : module « F2-RESU-b Module 700W », fiche 2793).
 * Aucun nombre n'est écrit en dur : les modules posés, hors chaîne, comptés et le ratio DC/AC attendus se DÉDUISENT de ce que le serveur sert
 * (`pose.total_modules`, `production.hors_chaine.modules`, `electrique.onduleurs[0]`), puis se retrouvent à l'écran.
 * État attendu de la société : ETAT_METEO=pluriannuel (puis annee_type au second lancer). Le script LIT l'état, ne le change jamais.
 * Aucune écriture, aucun brouillon. Clics : un seul lien de navigation (« Renseigner » de la ligne chaleur), en dernier.
 */
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { lireResultat, nombre, jugerEtatMeteo, aplatir } from './lotC-outils.mjs'

const RACCORDEMENT = dossierFabrique('non_raccordes', { variable: 'CALEPINAGE_RACCORDEMENT' })
const THERMIQUE = dossier('CALEPINAGE_THERMIQUE', 1978)
const ECRETAGE = dossierFabrique('ecretage_non_nul', { variable: 'CALEPINAGE_ECRETAGE', defaut: RACCORDEMENT })
const INCOMPLET = dossierFabrique('resultat_incomplet', { variable: 'CALEPINAGE_INCOMPLET' })

const sansDossier = (cle) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » absent de la fabrique (ni variable d'environnement) : clé à fabriquer, voir lotC-carte.md` })
/** Motif d'un nombre entier lu à la française (« 1 234 », avec ou sans espace insécable). */
const motifNombre = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\\s?')

await rejeu('lotC-resultats-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquerEtAttendre, ouvrir, api }) => {
  const res = RACCORDEMENT ? await lireResultat(api, RACCORDEMENT) : null
  const resT = await lireResultat(api, THERMIQUE)
  const resMeteo = res ?? resT

  await preuve('ACAL1673', `état de la météo de la société lu sur ${RACCORDEMENT ?? THERMIQUE} (jamais changé par le script)`,
    async () => (resMeteo ? jugerEtatMeteo(api, resMeteo) : { verdict: 'NON_PROUVE', texte_lu: null, note: 'resultat/ illisible' }))

  // Ce que le serveur sert, dont se déduit tout ce que l'écran doit dire.
  const poses = nombre(res?.pose?.total_modules)
  const hors = nombre(res?.production?.hors_chaine?.modules)
  const comptes = poses !== null && hors !== null ? poses - hors : null
  const p50 = nombre(res?.production?.total?.p50_kwh)

  // ---- ACAL1602 : API puis écran
  await preuve('ACAL1602', 'P50 de tête = modules raccordés seuls (production comptée sur posés − hors chaîne) ; hors_chaine servi', async () => {
    if (!RACCORDEMENT) return sansDossier('non_raccordes')
    if (!res) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'resultat/ illisible' }
    const chaine = res.electrique?.chainage
    const kwcPose = nombre(res.pose?.kwc)
    const kwcCompte = nombre(res.production?.total?.kwc)
    const lu = `p50 ${p50} kWh ; posés ${poses} ; chaînés ${chaine?.modules} ; reste ${chaine?.reste} ; hors_chaine ${hors} modules / ${res.production?.hors_chaine?.p50_kwh} kWh ; kWc compté ${kwcCompte} sur ${kwcPose}`
    if (p50 === null || poses === null || hors === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'p50, modules posés ou hors_chaine absents : calepinage non simulé' }
    if (!(hors > 0)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucun panneau hors chaîne sur ce dossier : ce n’est pas le dossier « non_raccordes »' }
    const coherent = (chaine?.reste === undefined || chaine.reste === hors)
      && (kwcPose === null || kwcCompte === null || Math.abs(kwcCompte - (kwcPose * comptes) / poses) <= 0.02 * kwcPose)
    return { verdict: coherent && p50 > 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'cohérence servie : hors_chaine = reste de la chaîne ; kWc compté = kWc posé × (posés − hors) / posés (±2 %)' }
  })

  if (RACCORDEMENT) await ouvrir(`/calepinage/${RACCORDEMENT}?onglet=pertes`)
  await preuve('ACAL1602', 'alerte « panneaux raccordés à aucun onduleur » (phrase servie) + « Production comptée sur N des M panneaux posés »', async () => {
    if (!RACCORDEMENT) return sansDossier('non_raccordes')
    if (comptes === null || !(hors > 0)) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun panneau hors chaîne servi : rien à lire à l’écran' }
    const texte = await lire('section[data-zone="non-raccordes"]')
    if (texte === null) return { verdict: 'FAIL', texte_lu: null, note: `alerte absente alors que le serveur sert ${hors} panneau(x) hors chaîne` }
    const phrase = res.panneaux_non_raccordes?.phrase
    const plat = aplatir(texte)
    const compte = new RegExp(`Production comptée sur ${motifNombre(comptes)} des ${motifNombre(poses)} panneaux posés`)
    const bon = /raccordés?\s+à\s+aucun\s+onduleur/.test(plat) && compte.test(plat) && (!phrase || plat.includes(aplatir(phrase)))
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: plat.slice(0, 400), note: `attendu : la phrase servie « ${phrase ?? '?'} » et « Production comptée sur ${comptes} des ${poses} »` }
  })
  await preuve('ACAL1602', 'le chiffre de tête de l’écran = le p50 servi', async () => {
    if (!RACCORDEMENT) return sansDossier('non_raccordes')
    const texte = await lire(page.getByTestId('acal443-heros'))
    if (texte === null || p50 === null) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'chiffre de tête ou p50 servi absent' }
    const chiffres = texte.replace(/\D/g, '')
    return { verdict: chiffres.includes(String(Math.round(p50))) ? 'PASS' : 'FAIL', texte_lu: `${texte.slice(0, 200)} | p50 servi ${p50}`,
      note: 'si l’écran affiche des MWh, comparer à la main' }
  })
  await preuve('ACAL1602', 'la cascade finit sur le p50 des modules comptés (kwh_apres de la dernière étape ≈ p50, ±3 %)', async () => {
    const etapes = res?.cascade?.etapes
    if (!RACCORDEMENT) return sansDossier('non_raccordes')
    if (!Array.isArray(etapes) || !etapes.length || p50 === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'cascade ou p50 absents' }
    const derniere = etapes[etapes.length - 1]
    const fin = nombre(derniere.kwh_apres)
    const lu = `dernière étape « ${derniere.etape} » kwh_apres ${fin} ; p50 ${p50}`
    if (fin === null) return { verdict: 'NON_PROUVE', texte_lu: lu }
    return { verdict: Math.abs(fin - p50) / p50 <= 0.03 ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1602', 'tuile / histogramme d’écrêtage lus à l’écran', async () => {
    if (!RACCORDEMENT) return sansDossier('non_raccordes')
    const texte = await lire(page.getByTestId('acal737-phrase'))
    return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'à juger par un relecteur sur la capture : les modules de la tuile d’écrêtage doivent être les mêmes que ceux du ratio DC/AC (les modules comptés)' }
  })

  if (RACCORDEMENT) await ouvrir(`/calepinage/${RACCORDEMENT}?onglet=verdict-electrique&mode=expert`)
  await preuve('ACAL1602', 'ratio DC/AC servi calculé sur les modules COMPTÉS (puissance DC ≈ kWc posé × comptés / posés ; ratio = DC / AC)', async () => {
    if (!RACCORDEMENT) return sansDossier('non_raccordes')
    const ond = res?.electrique?.onduleurs?.[0]
    const ratio = nombre(ond?.ratio_dc_ac)
    const dc = nombre(ond?.puissance_dc_kwc)
    const ac = nombre(ond?.taille_kw) !== null && nombre(ond?.nombre) !== null ? ond.taille_kw * ond.nombre : null
    const kwcPose = nombre(res?.pose?.kwc)
    const lu = `onduleur[0] : ratio_dc_ac ${ratio}, puissance_dc_kwc ${dc}, ${ond?.nombre} × ${ond?.taille_kw} kW ; kWc posé ${kwcPose} ; posés ${poses}, comptés ${comptes}`
    if (ratio === null || dc === null || ac === null || ac <= 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'ratio DC/AC ou puissances absents de electrique.onduleurs[0]' }
    const sur = kwcPose !== null && comptes !== null && poses > 0 ? Math.abs(dc - (kwcPose * comptes) / poses) <= 0.03 * kwcPose : null
    const bon = Math.abs(ratio - dc / ac) <= 0.01 && sur !== false
    // L'écran (Expert) : « Rapport DC/AC N » ne figure que dans les cartes de configurations d'onduleur ; lu s'il est affiché.
    const ecran = await lire(page.getByText(/Rapport DC\/AC/).first(), { delai: 3_000 })
    const m = ecran && ecran.match(/Rapport DC\/AC\s*:?\s*(\d+[,.]\d+)/)
    const surEcran = m ? Math.abs(Number(m[1].replace(',', '.')) - ratio) <= 0.02 : null
    return { verdict: bon && surEcran !== false ? 'PASS' : 'FAIL', texte_lu: `${lu} ; écran : ${ecran ? ecran.slice(0, 120) : 'libellé « Rapport DC/AC » non affiché'}`,
      note: m ? undefined : 'ratio prouvé sur le servi seulement : le libellé « Rapport DC/AC » n’est pas à l’écran sans ouvrir les configurations d’onduleur' }
  })

  // ---- ACAL1605 : API seule (dossier avec écrêtage notable)
  await preuve('ACAL1605', 'écrêtage : entree.distribution.energie_ecretee_kwh ≈ perte_kwh de l’étape (pas ×10)', async () => {
    if (!ECRETAGE) return sansDossier('ecretage_non_nul')
    const resE = ECRETAGE === RACCORDEMENT ? res : await lireResultat(api, ECRETAGE)
    const etape = resE?.cascade?.etapes?.find((e) => e.etape === 'ecretage')
    const distribution = etape?.entree?.distribution?.energie_ecretee_kwh
    const perte = nombre(etape?.perte_kwh)
    const lu = `étape ecretage : perte_kwh ${perte} ; distribution.energie_ecretee_kwh ${distribution}`
    if (!etape) return { verdict: 'NON_PROUVE', texte_lu: lu, note: `étape écrêtage absente de ${ECRETAGE} : dossier non simulé ou sans onduleur désigné` }
    if (perte === null || nombre(distribution) === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'étape écrêtage sans perte ni distribution servies' }
    if (perte === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: `aucun écrêtage sur ${ECRETAGE} (perte nulle) : il faut un dossier au ratio DC/AC élevé, clé ecretage_non_nul` }
    const rapport = distribution / perte
    return { verdict: rapport > 0.9 && rapport < 1.1 ? 'PASS' : 'FAIL', texte_lu: `${lu} ; rapport ${rapport.toFixed(3)}`, note: 'la distribution annuelle doit valoir la perte de l’étape (à ±10 %), pas dix fois plus' }
  })

  // ---- ACAL1607 : calepinage thermique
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

  // ---- ACAL1619 : résultat INCOMPLET, compte annoncé = lignes listées
  const resI = INCOMPLET ? await lireResultat(api, INCOMPLET) : null
  const aRenseigner = resI?.cascade?.a_renseigner
  const lignesServies = Array.isArray(aRenseigner?.lignes) ? aRenseigner.lignes : []
  // Même regroupement que l'écran (ResultatIncomplet.helpers.js::regrouperParChamp) : une ligne par champ section|cle.
  const champs = new Set()
  let champsSansCle = 0
  for (const l of lignesServies) { if (l?.cle) champs.add(`${l.section ?? ''}|${l.cle}`); else champsSansCle += 1 }
  const nbChamps = champs.size + champsSansCle
  // L62A-G2-05 — même compte que l'écran (ResultatIncomplet.helpers.js::compteDuResultat) : le socle servi, sinon l'ancien compte.
  const socle = resI?.production?.total?.socle_manquant
  const socleServi = Array.isArray(socle) && socle.length > 0 ? socle : null
  const pertes = socleServi ? socleServi.length
    : Math.max((nombre(aRenseigner?.etapes_a_compter) ?? 0) - (nombre(aRenseigner?.etapes_comptees) ?? 0), lignesServies.length)
  const ici = socleServi ? socleServi.filter((nom) => lignesServies.some((l) => l?.etape === nom || l?.libelle === nom)).length : lignesServies.length // socle servi en libellés (ACAL1928)
  const autresAttendus = pertes - ici
  const bloc = INCOMPLET ? (await ouvrir(`/calepinage/${INCOMPLET}?onglet=pertes`), await page.getByTestId('acal700-incomplet').first().waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) : false
  const nonPret = () => (!INCOMPLET ? sansDossier('resultat_incomplet')
    : lignesServies.length === 0 ? { verdict: 'NON_PROUVE', texte_lu: null, note: `${INCOMPLET} ne sert aucune ligne a_renseigner : résultat complet, pas le dossier « resultat_incomplet »` }
      : !bloc ? { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « Pour un résultat complet » (acal700-incomplet) absent alors que des lignes sont servies' } : null)
  await preuve('ACAL1619', 'le nombre annoncé (« N pertes ne sont pas encore comptées ») = socle servi = compteur ; « et K autres » = socle sans ligne ; lignes à l’écran = champs servis', async () => {
    const attente = nonPret()
    if (attente) return attente
    const plafond = await lire(page.getByTestId('acal700-plafond'))
    const compteur = await lire(page.getByTestId('acal1833-compteur'))
    const annonce = plafond ? Number((plafond.match(/(\d+)\s+perte/) || [])[1]) : NaN
    const lignes = await page.getByTestId('acal700-ligne').count()
    const autres = await lire(page.getByTestId('acal700-autres'), { delai: 1_500 })
    const k = autres ? Number((autres.match(/et (\d+)/) || [])[1] || 0) : 0
    const voir = autres ? await page.getByRole('button', { name: 'Voir les étapes' }).count() : 0
    const nCompteur = compteur ? Number((compteur.match(/\d+/) || [])[0]) : NaN
    const lu = `servi : ${lignesServies.length} ligne(s) en ${nbChamps} champ(s), ${pertes} perte(s) à compter ; écran : phrase « ${plafond} » ; compteur « ${compteur} » ; ${lignes} ligne(s) ; autres « ${autres} » ; « Voir les étapes » ×${voir}`
    const bon = annonce === pertes && lignes === nbChamps && nCompteur === pertes && k === autresAttendus && (k === 0 || voir > 0)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'L62A-G2-05 : la phrase et le compteur disent le socle servi (`socle_manquant`) ; les lignes = champs servis (facultatifs compris) ; « et K autres » = socle sans ligne' }
  })
  await preuve('ACAL1619', '« Démarrage rapide » : phrase du décompte lue (à comparer à la page Démarrage rapide)', async () => {
    const attente = nonPret()
    if (attente) return attente
    const texte = await lire(page.getByTestId('acal700-demarrage-texte'))
    return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'à juger par un relecteur sur la capture : ne compte que les réglages réellement vides, comme la page Démarrage rapide' }
  })
  await preuve('ACAL1619', 'la ligne « Chaleur des panneaux » ouvre les Réglages simulation (ligne des coefficients par type de pose)', async () => {
    const attente = nonPret()
    if (attente) return attente
    const ligne = page.getByTestId('acal700-ligne').filter({ hasText: 'Chaleur des panneaux' }).first()
    if (await ligne.count() === 0) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune ligne « Chaleur des panneaux » : elle n’existe que si le réglage de société (coefficients par type de pose) est vide ; état de société, non fabricable par un dossier' }
    const { parti } = await cliquerEtAttendre(ligne.getByTestId('acal700-renseigner'), { apres: () => page.waitForURL(/reglages/, { timeout: 15_000 }) })
    const texte = parti ? await lire(page.getByText(/coefficients? (de température )?par type de pose|type de pose/i)) : null
    return { verdict: texte && /reglages/.test(page.url()) ? 'PASS' : 'NON_PROUVE', texte_lu: texte ? `${page.url()} | ${texte}` : null, note: 'repère incertain : libellé de la ligne de coefficients' }
  })
})
