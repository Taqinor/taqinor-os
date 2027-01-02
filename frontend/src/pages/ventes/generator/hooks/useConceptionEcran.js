// AGEN11 (D-ACAL-97, contrôle C4-E7) — L'ÉCRAN DEVIS LIT LE MOTEUR UNIQUE.
//
// Plus aucun calcul de production, d'économie ni de payback dans le
// navigateur : avec un lead, l'écran montre d'abord la conception RANGÉE
// (`GET conception/<lead>/`) ; dès qu'une valeur est tapée (facture, kWh,
// nombre de panneaux), l'aperçu SANS écriture du même moteur
// (`POST conception/apercu/`, ADEV152) est demandé — un devis sans lead
// l'obtient sur ses seules valeurs tapées. « Calcul en cours » pendant l'appel.
// Forme : `apps/ventes/contract_samples/conception_lead.json`. Les nombres
// partent TELS QUE TAPÉS (jamais arrondis, jamais corrigés ici).
import { useEffect, useRef, useState } from 'react'
import ventesApi from '../../../../api/ventesApi'
import { estDelaiDepasse } from '../../../../features/calepinage/delaiReseau'
import { MESSAGE_DELAI_DEPASSE } from '../../../../lib/apiError'
import {
  appartientAuPanierAvec, appartientAuPanierSans, isBattery, isHybridInverter,
  isOffgridInverter, isPanel, isReseauInverter, texteClassement, _produitDeLigne,
} from '../../../../features/ventes/calc/classification.js'
import { batteryKwhFromLines, classeParRole } from '../../../../features/ventes/solar'

//: Délai avant l'appel d'aperçu (la frappe reste instantanée).
export const DELAI_APERCU_MS = 500
//: E7d (M2) — l'échec sans phrase du serveur (5xx, réseau) ; l'écran offre « Réessayer ».
export const APERCU_INDISPONIBLE = 'Aperçu indisponible — Réessayer'
/* L93K-1 — deux tailles, deux calculs : « sans batterie » a répondu, celui de l'option batterie tarde ou a échoué. */
export const AVEC_EN_CALCUL = 'Option avec batterie : calcul en cours…'
export const AVEC_INDISPONIBLE = 'Option avec batterie pas disponible pour l’instant'
const phraseAvecIndisponible = (err) => {
  const detail = err?.response?.data?.detail
  const raison = estDelaiDepasse(err) ? MESSAGE_DELAI_DEPASSE.split('.')[0] : typeof detail === 'string' ? detail.replace(/\.$/, '') : ''
  return raison ? `${AVEC_INDISPONIBLE} : ${raison.charAt(0).toLowerCase()}${raison.slice(1)}.` : `${AVEC_INDISPONIBLE}.`
}

const tape = (v) => (v === null || v === undefined ? '' : String(v).trim())

/** Le corps de `POST conception/apercu/` pour ce que l'écran a TAPÉ, ou `null`
 *  (rien de tapé, ou marché agricole : son aperçu est celui du pompage).
 *  E7d (revue lot 4, B2) — `consommation` : celle que le devis ENREGISTRE
 *  (`etatDevis.consommationImposeeDeEtat`, le sélecteur de l'enregistrement),
 *  imposée au moteur (`imposes.consommation`) ; `null` ⇒ celle du lead. */
export function corpsApercuConception({
  leadId, modeInstallation, fHiver, fEte, nbPanneaux = 0, consommation = null, investissement = null, calepinage = null,
  clientId = null, ville = '',
  devis = null,
}) {
  if (!modeInstallation || modeInstallation === 'agricole') return null
  const entrees = {}
  if (tape(fHiver)) entrees.facture_hiver = tape(fHiver)
  if (modeInstallation === 'residentiel' && tape(fEte) && Number(fEte) > 0) {
    entrees.facture_ete = tape(fEte)
    entrees.ete_differente = true
  }
  const lead = leadId ? Number(leadId) : null
  const imposes = modeInstallation === 'residentiel' && nbPanneaux > 0 ? { nb_panneaux: nbPanneaux } : {}
  if (consommation) imposes.consommation = consommation
  // E7d (M1) — le TTC de vente des lignes de chaque option (> 0 seulement) : le
  // prix du payback servi ; avec un lead, des lignes chiffrées suffisent à demander
  // l'aperçu (le payback de CE devis), jamais sans porteur.
  const prix = Object.fromEntries(Object.entries(investissement || {})
    .filter(([, v]) => Number.isFinite(Number(v)) && Number(v) > 0).map(([k, v]) => [k, Number(v)]))
  if (!lead && !Object.keys(entrees).length && !consommation) return null
  if (lead && !Object.keys(entrees).length && !Object.keys(imposes).length && !Object.keys(prix).length) return null
  // Sans lead, le marché du devis est une valeur tapée de l'écran.
  if (!lead) entrees.type_installation = modeInstallation
  // R11-20 — sans lead, le lieu : la ville saisie ici, sinon celle du client choisi (lue par le serveur).
  if (!lead && tape(ville)) entrees.ville = tape(ville)
  const client = !lead && Number(clientId) ? { client: Number(clientId) } : {}
  // Rejeu 25 — `calepinage` : celui du devis quand ses lignes sont celles de la pose (le moteur lit la pose simulée).
  // MAJEUR1i — `devis` : le devis ouvert ; d'autres panneaux que ceux de la pose se jugent sur la production de CE
  // devis, celle de son document, jamais sur celle d'un toit supposé.
  return { lead, calepinage: lead && calepinage ? Number(calepinage) : null, entrees, imposes, ...client,
    ...(lead && devis ? { devis: Number(devis) } : {}),
    ...(Object.keys(prix).length ? { investissement: prix } : {}) }
}

const valeur = (table, cle) => table?.[cle]?.valeur ?? null

const idProduit = (l) => (l?.produit ? Number(l.produit) : null)

/** E7d (revue de l'écran, 25/11) — la composition IMPOSABLE des lignes d'une option
 *  (`composition_imposee.CHAMPS_IMPOSES`) : `nb_panneaux`, le produit panneau, le produit
 *  onduleur (réseau / hors réseau pour « sans », hybride / hors réseau pour « avec ») et,
 *  pour « avec », la batterie — son produit pour UNE batterie, sinon sa capacité totale
 *  (`batterie_kwh` : le moteur impose une batterie par produit). Une ligne sans produit
 *  du catalogue n'impose rien (le moteur choisit) ; jamais un produit absent des lignes.
 *  `null` sans panneau. */
export function compositionDesLignes(lines, option, produits = [], { parRole = false } = {}) {
  const panier = option === 'avec' ? appartientAuPanierAvec : appartientAuPanierSans
  const lignes = (lines || []).filter((l) => panier(l, produits))
  const texte = (l) => texteClassement(l, produits)
  // Lecteurs aval (suite 4) — `parRole` : le rôle rangé d'abord (`classeParRole`).
  const est = (l, roles, repli) => classeParRole(l, produits, roles, parRole, repli)
  const panneaux = lignes.filter((l) => est(l, ['panneau'],
    () => isPanel(l?.designation || '', _produitDeLigne(l, produits)?.nom || '')))
  const nb = panneaux.reduce((n, l) => n + (parseFloat(l.quantite) || 0), 0)
  if (!(nb > 0)) return null
  const famille = option === 'avec' ? isHybridInverter : isReseauInverter
  const roles = [option === 'avec' ? 'onduleur_hybride' : 'onduleur_reseau', 'onduleur_offgrid']
  const onduleur = lignes.find((l) => est(l, roles, () => famille(texte(l)) || isOffgridInverter(texte(l))))
  const imposes = { nb_panneaux: nb }
  const panneau = panneaux.find(idProduit)
  if (panneau) imposes.panneau_produit_id = idProduit(panneau)
  if (idProduit(onduleur)) imposes.onduleur_produit_id = idProduit(onduleur)
  if (option === 'avec') {
    const batteries = lignes.filter((l) => est(l, ['batterie'], () => isBattery(texte(l))) && l.variante !== 'sans')
    const unique = batteries.length === 1 && (parseFloat(batteries[0].quantite) || 0) === 1
    const kwh = batteryKwhFromLines(batteries, produits, { parRole })
    if (unique && idProduit(batteries[0])) imposes.batterie_produit_id = idProduit(batteries[0])
    else if (kwh > 0) imposes.batterie_kwh = kwh
  }
  return imposes
}

/** E7d — la conception décrit-elle les LIGNES ? `composition` = `{ sans, avec, deux }`
 *  (`compositionDesLignes` par option, `deux` : les deux options montrées). Vrai si chaque
 *  option servie porte le compte de panneaux ET les produits panneau / onduleur que les
 *  lignes imposent, et, l'écran montrant les deux, si les deux sont servies. Un refus : vrai. */
export function concordeAvecLesLignes(conception, composition) {
  if (!conception || conception.etat !== 'complet' || !composition) return true
  const valeurs = conception.valeurs || {}
  if (composition.deux && !(valeurs.sans && valeurs.avec)) return false
  // L93K-4 — un devis « sans batterie » seul lit la simulation heure par heure du calepinage (D-ACAL-324) ; dans une
  // conception à deux options, « sans » garde les journées types : 5 550 à l'éditeur, 5 814 au PDF.
  if (!composition.deux && composition.sans && valeurs.avec) return false
  const memes = (table, lignes) => !lignes
    || (valeur(table, 'nb_panneaux') === lignes.nb_panneaux
      && (!lignes.panneau_produit_id || valeur(table, 'module_produit') === lignes.panneau_produit_id)
      && (!lignes.onduleur_produit_id || valeur(table, 'onduleur_produit') === lignes.onduleur_produit_id))
  return Object.entries(valeurs).every(([opt, table]) => memes(table, composition[opt]))
}

/** L93F-21 — une option servie compte-t-elle d'autres panneaux que les lignes de cette option ? */
const autresPanneaux = (conception, composition) => Boolean(composition) && Object.entries(conception?.valeurs || {})
  .some(([opt, table]) => composition[opt] && valeur(table, 'nb_panneaux') !== composition[opt].nb_panneaux)

/** MAJEUR1c — les colonnes « avec batterie » d'une ligne du tableau des tailles : à la taille de l'option avec
 *  batterie, elles viennent de l'aperçu qui l'a calculée (sa batterie, ses économies, son verdict). */
const COLONNES_AVEC = ['batterie_disponible', 'batterie_kwh', 'economie_avec_mad', 'cout_avec_ttc',
  'payback_avec_annees', 'taux_autoconso_avec', 'couverture_avec', 'residuel_avec_kwh_mois', 'residuel_kwh_mois',
  'tranche_apres_avec', 'tranche_apres', 'remplissage', 'balayage_stockage', 'stockage_refuse',
  'verdicts_bloquants_avec', 'lignes_avec']
const colonnesAvec = (ligne) => (ligne.taille_du_devis?.includes('avec')
  ? Object.fromEntries(COLONNES_AVEC.filter((c) => c in ligne).map((c) => [c, ligne[c]])) : {})

/** Revue finale du lot — le tableau des tailles des DEUX aperçus imposés : chaque
 *  taille (panneaux) une fois — la ligne du premier aperçu qui la porte —, les
 *  options `taille_du_devis` des deux réunies, triées par taille. `null` sans
 *  tableau dans l'un ni l'autre (le bloc reste celui de l'aperçu « sans »). */
function reunirTableaux(tSans, tAvec) {
  if (!Array.isArray(tSans) && !Array.isArray(tAvec)) return null
  const parTaille = new Map()
  for (const ligne of [...(tSans || []), ...(tAvec || [])]) {
    const deja = parTaille.get(ligne?.panneaux)
    if (!deja) { parTaille.set(ligne?.panneaux, ligne); continue }
    const options = [...(deja.taille_du_devis || []), ...(ligne.taille_du_devis || [])]
      .filter((o, i, liste) => liste.indexOf(o) === i)
    if (options.length) parTaille.set(ligne.panneaux, { ...deja, ...colonnesAvec(ligne), taille_du_devis: options })
  }
  return [...parTaille.values()].sort((a, b) => (Number(a?.panneaux) || 0) - (Number(b?.panneaux) || 0))
}

/** E7d — une composition imposée est UNE option chez le moteur : les deux options d'un
 *  écran « Les deux » viennent de deux aperçus imposés, réunis ici par option (valeurs,
 *  étude horaire de chacune, dimensionnement du premier) ; un refus l'emporte (le premier). */
export function reunirOptions(sans, avec) {
  if (!avec) return sans
  if (!sans || sans.etat !== 'complet') return sans
  if (avec.etat !== 'complet') return avec
  const premiere = (c) => c.valeurs?.[Object.keys(c.valeurs || {})[0]]
  const messages = new Set()
  const dimSans = sans.blocs?.dimensionnement
  const tableau = reunirTableaux(dimSans?.tableau, avec.blocs?.dimensionnement?.tableau)
  return {
    ...sans,
    option_retenue: avec.option_retenue === 'avec' ? 'avec' : sans.option_retenue,
    sur_la_pose: sans.sur_la_pose === true && avec.sur_la_pose === true,
    livrabilite: avec.livrabilite ?? null, // MAJEUR1 — le verdict de l'option avec, celui de SON aperçu
    valeurs: { sans: sans.valeurs?.sans || premiere(sans), avec: avec.valeurs?.avec || premiere(avec) },
    blocs: { ...(sans.blocs || {}), etude_horaire_sans: sans.blocs?.etude_horaire,
      etude_horaire: avec.blocs?.etude_horaire,
      ...(tableau ? { dimensionnement: { ...dimSans, tableau } } : {}) },
    suppositions: [...(sans.suppositions || []), ...(avec.suppositions || [])]
      .filter((x) => !messages.has(x?.message) && messages.add(x?.message)),
  }
}

/** D2 (revue d'écran de l'éditeur) — la TAILLE CONSEILLÉE est celle de l'aperçu LIBRE (le moteur choisit tout, comme
 *  pour le devis automatique). Un aperçu imposé chiffre les LIGNES : il simule le toit avec leur onduleur, et son
 *  propre conseil bouge d'un panneau selon ce qui est déjà à l'écran (9 panneaux composés, puis 10 « conseillés »). */
const CLES_CONSEIL = ['recommandation', 'motivation', 'recommandation_avec', 'motivation_avec']
export function avecLeConseil(conception, libre) {
  const bloc = conception?.blocs?.dimensionnement
  const conseil = libre?.blocs?.dimensionnement
  if (!bloc || !conseil) return conception
  return { ...conception, blocs: { ...conception.blocs, dimensionnement: { ...bloc,
    ...Object.fromEntries(CLES_CONSEIL.filter((c) => c in conseil).map((c) => [c, conseil[c]])) } } }
}

/** Les chiffres AFFICHÉS d'une conception servie (aucun calcul : des lectures).
 *  `null` tant qu'elle n'est pas complète. */
export function chiffresConception(conception) {
  if (!conception || conception.etat !== 'complet') return null
  const valeurs = conception.valeurs || {}
  const cles = Object.keys(valeurs)
  if (!cles.length) return null
  const sans = valeurs.sans || valeurs[cles[0]]
  const avec = valeurs.avec || sans
  return {
    productionSans: valeur(sans, 'production_annuelle'),
    productionAvec: valeur(avec, 'production_annuelle'),
    ecoSans: valeur(sans, 'economies_annuelles'),
    ecoAvec: valeur(avec, 'economies_annuelles'),
    paybackSans: valeur(sans, 'payback'),
    paybackAvec: valeur(avec, 'payback'),
  }
}

/** Lot 69 — la version RANGÉE servie par `GET conception/<lead>/`, sinon `null` : « aucune » (lead neuf)
 *  et « en_calcul » (calcul en file ou en cours, contrat `exemple_en_calcul`) ne rangent encore rien. */
export const conceptionRangee = (data) => (data?.etat && !['aucune', 'en_calcul'].includes(data.etat) ? data : null)

/** La conception de l'écran : `conception` (l'aperçu dès qu'il a répondu,
 *  sinon la version rangée du lead), `servie` (la version rangée seule : son
 *  payback est celui du devis de référence, comme le PDF), `chargement`,
 *  `erreur` (message du serveur, en français).
 *  E7d (M3) — les clés de la garde de péremption du dimensionnement
 *  (`decisionSizing`) : `cleCourante` (ce qui est à l'écran), `cleServie` /
 *  `cleErreur` (ce qui a produit la réponse ou l'échec) ; un lead SANS version
 *  rangée (404) est prévisualisé sur ses seules colonnes (corps vide).
 *  Un DÉLAI dépassé n'est pas un refus : les derniers chiffres restent, et `perimee` (`heure` du dernier calcul
 *  réussi, `null` pour la version rangée) les marque « pas à jour ». */
export function useConceptionEcran({ leadId, corps, composition = null }) {
  const [rangee, setRangee] = useState({ lead: null, donnees: null })
  const [apercu, setApercu] = useState({ donnees: null, chargement: false, erreur: null, cle: '' })
  const [essai, setEssai] = useState(0)  // E7d (M2) — « Réessayer » relance le même corps
  // L93K-1 — les réponses complètes des aperçus imposés de LA clé courante : « Réessayer » ne recalcule que ce qui manque.
  const recues = useRef({ cle: '', parCorps: new Map() })

  useEffect(() => {
    let vivant = true
    const lire = async () => {
      if (!leadId) { setRangee({ lead: null, donnees: null }); return }
      try {
        const { data } = await ventesApi.getConceptionLead(leadId)
        if (vivant) setRangee({ lead: leadId, donnees: conceptionRangee(data) })
      } catch {
        if (vivant) setRangee({ lead: leadId, donnees: null })  // 404 « conception_absente » : rien de rangé
      }
    }
    lire()
    return () => { vivant = false }
  }, [leadId])

  const servie = rangee.lead === leadId ? rangee.donnees : null
  const sansVersion = Boolean(leadId) && rangee.lead === leadId && !rangee.donnees
  const corpsEffectif = corps
    ?? (sansVersion ? { lead: Number(leadId), calepinage: null, entrees: {}, imposes: {} } : null)
  const cleLibre = corpsEffectif ? JSON.stringify(corpsEffectif) : ''
  // Le conseil ne dépend pas du prix des lignes : il reste connu quand elles changent, et quand leur aperçu échoue.
  const cleConseil = corpsEffectif ? JSON.stringify({ ...corpsEffectif, investissement: undefined }) : ''
  // E7d (CI e2e figures-parite) — d'abord la conception sur les valeurs du porteur
  // (aucun nombre de panneaux imposé : le moteur sert ses deux options, comme au
  // devis automatique) ; SEULEMENT si elle ne porte pas les panneaux des lignes,
  // l'aperçu est redemandé au compte de l'écran (`imposes.nb_panneaux`, une option).
  // Imposé : la composition des LIGNES (compte, panneau, onduleur, batterie), une option
  // par aperçu ; « Les deux » : deux aperçus, réunis par `reunirOptions`.
  const libre = apercu.libre?.cle === cleLibre ? apercu.libre.donnees : null
  const imposer = (lignes) => (lignes ? { ...corpsEffectif, ...(composition.deux ? { deux_options: true } : {}), imposes: { ...corpsEffectif.imposes, ...lignes } } : null)
  const premiere = composition?.sans || composition?.avec
  const impose = corpsEffectif && premiere && libre && !concordeAvecLesLignes(libre, composition)
    ? [imposer(premiere), composition.deux && composition.sans ? imposer(composition.avec) : null].filter(Boolean)
    : null
  const cle = impose ? JSON.stringify(impose) : cleLibre
  useEffect(() => {
    const ctrl = new AbortController()
    let minuterie = null
    const demander = async () => {
      let sansSeule = null // L93K-1 — la réponse « sans batterie » arrivée avant celle de l'option batterie
      try {
        const lu = JSON.parse(cle)
        if (recues.current.cle !== cle) recues.current = { cle, parCorps: new Map() }
        const { parCorps } = recues.current
        const demandes = (Array.isArray(lu) ? lu : [lu]).map((corpsLu) => {
          const corpsCle = JSON.stringify(corpsLu)
          if (parCorps.has(corpsCle)) return Promise.resolve({ data: parCorps.get(corpsCle) })
          const demande = ventesApi.apercuConception(corpsLu, { signal: ctrl.signal })
          Promise.resolve(demande).then((r) => { if (Array.isArray(lu) && r?.data?.etat === 'complet') parCorps.set(corpsCle, r.data) }, () => {})
          return demande
        })
        if (demandes.length === 2) {
          // La colonne reçue se montre tout de suite ; l'autre dit qu'elle se calcule (jamais un écran sans chiffre).
          Promise.resolve(demandes[0]).then((r) => {
            if (ctrl.signal.aborted || r?.data?.etat !== 'complet') return
            sansSeule = r.data
            setApercu((a) => ({ ...a, donnees: avecLeConseil(sansSeule, a.libre?.donnees), cle, porteur: leadId, luA: new Date(), erreur: null, delai: false,
              avecAbsente: { cle, enCours: true, message: AVEC_EN_CALCUL } }))
          }, () => {})
        }
        // L93F-21 — le refus d'une option est dit dès qu'il arrive : attendre l'autre le remplaçait par son délai dépassé.
        const refus = new Promise((resoudre) => {
          demandes.forEach((d) => Promise.resolve(d).then((r) => { if (r?.data?.etat === 'refus') resoudre([r]) }, () => {}))
        })
        const reponses = await Promise.race([refus, Promise.all(demandes)])
        const [premier, second] = reponses.map((r) => (r?.data?.etat ? r.data : null))
        const donnees = premier && second ? reunirOptions(premier, second) : premier
        if (!ctrl.signal.aborted) {
          setApercu((a) => ({ donnees: cle === cleLibre ? donnees : avecLeConseil(donnees, a.libre?.donnees),
            chargement: false, erreur: null, cle, porteur: leadId, luA: new Date(),
            libre: cle === cleLibre ? { cle, cleConseil, donnees } : a.libre }))
        }
      } catch (err) {
        if (ctrl.signal.aborted) return
        if (sansSeule) {
          // L93K-1 — seul le calcul de l'option batterie a échoué : la colonne reçue reste, l'autre dit pourquoi.
          setApercu((a) => ({ ...a, donnees: avecLeConseil(sansSeule, a.libre?.donnees), cle, porteur: leadId, chargement: false, erreur: null, delai: false,
            avecAbsente: { cle, enCours: false, message: phraseAvecIndisponible(err) } }))
          return
        }
        if (estDelaiDepasse(err)) {
          // La dernière réponse réussie (et sa clé) reste ; celle d'un autre lead n'est jamais reprise.
          setApercu((a) => ({ ...a, donnees: a.porteur === leadId ? a.donnees : null, chargement: false, champ: null,
            erreur: MESSAGE_DELAI_DEPASSE, delai: true, cleErreur: cle }))
          return
        }
        const detail = err?.response?.data?.detail
        setApercu((a) => ({ donnees: null, chargement: false, cle, cleErreur: cle, champ: err?.response?.data?.champ || null,
          erreur: typeof detail === 'string' ? detail : APERCU_INDISPONIBLE, libre: a.libre }))
      }
    }
    const lancer = async () => {
      if (!cle) { setApercu({ donnees: null, chargement: false, erreur: null, cle: '', libre: null }); return }
      setApercu((a) => ({ ...a, chargement: true, erreur: null, delai: false }))
      minuterie = setTimeout(demander, DELAI_APERCU_MS)
    }
    lancer()
    return () => { if (minuterie) clearTimeout(minuterie); ctrl.abort() }
  }, [cle, essai]) // eslint-disable-line react-hooks/exhaustive-deps -- cleLibre : dérivée du même corps que `cle`

  const surRangee = !cle && Boolean(servie)
  // E7d (revue lot 4, M2) — une saisie dont l'aperçu a ÉCHOUÉ ne retombe jamais sur la
  // version rangée comme si elle était à jour : aucune conception, l'erreur est dite.
  const echec = Boolean(cle) && Boolean(apercu.erreur) && apercu.cleErreur === cle
  const retard = echec && Boolean(apercu.delai)
  const refuse = echec && !retard
  const conception = refuse ? null : (apercu.donnees ?? servie)
  const avecAbsente = !echec && Boolean(cle) && apercu.cle === cle && apercu.avecAbsente?.cle === cle ? apercu.avecAbsente : null
  return {
    conception, servie, chargement: apercu.chargement,
    conseil: apercu.libre?.cleConseil === cleConseil ? (apercu.libre?.donnees?.blocs?.dimensionnement ?? null) : null,
    // L93F-18 — la réponse affichée porte d'autres panneaux que les lignes, celle des lignes n'est pas encore là :
    // ses économies sont celles d'une taille que le devis ne vend pas (7 935 pour 8 panneaux, l'option en vend 5).
    // L93F-21 — la version rangée du lead aussi, dès le premier appel : son nombre de panneaux n'est pas celui des lignes.
    autreTaille: Boolean(cle) && apercu.cle !== cle
      && (impose ? !concordeAvecLesLignes(conception, composition) : autresPanneaux(conception, composition)),
    apercuServi: !refuse && Boolean(cle) && Boolean(apercu.donnees),
    perimee: retard && (apercu.donnees ?? servie) ? { heure: apercu.donnees ? apercu.luA : null } : null,
    delai: retard,
    erreur: apercu.erreur, champErreur: refuse ? (apercu.champ || null) : null, compteImpose: Boolean(impose),
    // D1 — l'échec précédent s'efface AVEC le clic : encore là au rendu suivant, il refermait aussitôt l'attente rouverte.
    reessayer: echec ? () => {
      setApercu((a) => ({ ...a, chargement: true, erreur: null, delai: false }))
      setEssai((n) => n + 1)
    } : null,
    // L93K-1 — `{ enCours, message }` : l'option batterie n'est pas (encore) servie, la conception ne porte que « sans ».
    // `reessayer` à part de celui d'un échec complet : ses lecteurs (composition, dimensionnement) y lisent un moteur en panne.
    avecAbsente: avecAbsente
      ? { enCours: avecAbsente.enCours, message: avecAbsente.message, reessayer: avecAbsente.enCours ? null : () => setEssai((n) => n + 1) }
      : null,
    cleCourante: cle || (surRangee ? 'rangee' : null),
    cleServie: apercu.donnees ? apercu.cle : (surRangee ? 'rangee' : null),
    cleErreur: apercu.erreur ? apercu.cleErreur : null,
  }
}
