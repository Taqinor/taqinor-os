// Étapes Toit et Panneaux, vue « Montrer au client » — LES LECTURES SERVIES PARTAGÉES (GET seulement).
// Une lecture en vol est PARTAGÉE (jamais deux `design-context` simultanés pour le même calepinage : sous charge, les
// doublons poussaient la lecture de l'atelier au-delà des 20 s du client et la 3D ne démarrait plus — H2, 22/11) ;
// une réponse reste servie quelques secondes (passer de Toit à Panneaux relit la même) ; un échec n'est jamais gardé.
// Trois états honnêtes : « chargement » (rien n'est affirmé), « echec » (dit, avec « réessayer »), « ok ».
import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import calepinageApi from '../../../../../../api/calepinageApi'
import { suiteDeRelectures } from '../../../../commun/lecturePretAEnvoyer'
import { estDelaiDepasse } from '../../../../delaiReseau'
import { cibleFactures } from './sources'

const DUREE_MS = 15000
/** Lot 61 (R26-1) — le premier calcul de la conception (30 à 60 s, parfois plus) : relu tant qu'il est en cours, à 3 s,
    5 s puis toutes les 10 s ; au-delà de `CALCUL_LONG_MS` l'écran dit le geste, les relectures continuent. */
export const DELAIS_CALCUL_MS = [3000, 5000, 10000]
export const CALCUL_LONG_MS = 300000

const LECTEURS = {
  contexte: (id) => calepinageApi.calepinages.designContext(id),
  resultat: (id) => calepinageApi.calepinages.resultat(id),
  document: (id) => calepinageApi.calepinages.layout(id),
  // H3 — la taille tirée des factures, lue À PART du design-context (son dimensionnement coûtait ~1,9 s à chaque
  // ouverture de l'atelier) : `GET cible-factures/` → `{ cible_factures }`.
  cible: (id) => calepinageApi.calepinages.cibleFactures(id),
  // ACAL1917 — la part de la consommation à une taille donnée (`param` = les kWc) : `GET couverture/?kwc=`.
  couverture: (id, kwc) => calepinageApi.calepinages.couverture(id, kwc),
}

/** Lot 70 (relevé 793) — ces lectures, restées sans réponse dans le délai (pile lente), sont relancées UNE fois d'elles-mêmes
    avant que l'écran ne dise l'échec ; un refus servi (réponse HTTP) ne l'est jamais. */
const RELUES_SUR_DELAI = new Set(['contexte', 'cible'])

/** Lot 70 (D-ACAL-228) — CE QUI n'a pas pu être lu pour la puce « Besoin d'après la facture » (la fiche du lead ou la
    taille), et pourquoi ; le geste (« réessayer ») suit. Un délai dépassé n'accuse pas la connexion. */
export function motifLectureFacture(quoi, err) {
  const sujet = quoi === 'contexte' ? 'La fiche du lead' : "La taille d'après la facture"
  if (estDelaiDepasse(err)) return `${sujet} met trop de temps à répondre`
  if (err?.response?.status >= 500) return `${sujet} n'a pas pu être lue : erreur du serveur`
  if (err?.response) return `${sujet} n'a pas pu être lue`
  return `${sujet} n'a pas pu être lue : vérifiez la connexion`
}

const memoire = new Map()

/** La lecture servie `nature` du calepinage `id` (promesse des données), partagée tant qu'elle est en vol ou fraîche. */
export function lireServi(nature, id, param = null) {
  const cle = `${nature}|${id}${param == null ? '' : `|${param}`}`
  const vue = memoire.get(cle)
  if (vue && (vue.enVol || Date.now() - vue.le < DUREE_MS)) return vue.promesse
  const entree = { enVol: true, le: 0, promesse: null }
  entree.promesse = Promise.resolve()
    .then(() => LECTEURS[nature](id, param))
    .catch((err) => {
      if (!RELUES_SUR_DELAI.has(nature) || !estDelaiDepasse(err)) throw err
      return LECTEURS[nature](id, param)
    })
    .then((res) => {
      entree.enVol = false
      entree.le = Date.now()
      return res?.data ?? null
    }, (err) => {
      if (memoire.get(cle) === entree) memoire.delete(cle)
      throw err
    })
  memoire.set(cle, entree)
  return entree.promesse
}

/** Oublie toutes les lectures gardées (tests ; « réessayer » oublie la sienne). */
export function oublierLecturesServies(nature = null, id = null, param = null) {
  if (nature == null) memoire.clear()
  else memoire.delete(`${nature}|${id}${param == null ? '' : `|${param}`}`)
}

/**
 * La lecture `nature` en trois états : `{ etat: 'chargement' | 'echec' | 'ok', donnees, reessayer }`.
 * `servi` (la même donnée déjà chargée par l'atelier, `ecranProps.contexte`) prime : aucune lecture n'est alors faite.
 */
export function useLectureServie(nature, id, { servi = null, actif = true, param = null } = {}) {
  const [essai, setEssai] = useState(0)
  const [lecture, setLecture] = useState({ cle: null, base: null, etat: 'chargement', donnees: null })
  const base = `${nature}|${id ?? ''}|${param ?? ''}`
  const cle = `${base}|${essai}`
  const lire = actif && servi == null && id != null && id !== ''
  useEffect(() => {
    if (!lire) return undefined
    let vivant = true
    lireServi(nature, id, param).then(
      (donnees) => { if (vivant) setLecture({ cle, base, etat: 'ok', donnees }) },
      (erreur) => { if (vivant) setLecture({ cle, base, etat: 'echec', donnees: null, erreur }) },
    )
    return () => { vivant = false }
  }, [lire, nature, id, param, cle, base])
  const reessayer = useCallback(() => {
    oublierLecturesServies(nature, id, param)
    setEssai((n) => n + 1)
  }, [nature, id, param])
  if (servi != null) return { etat: 'ok', donnees: servi, reessayer }
  // ACAL2091 — une RELECTURE en vol (« réessayer », relecture périodique) : `precedentes` = la dernière réponse de la même
  // lecture, jamais affirmée (`donnees` reste nul) ; seulement pour savoir ce qui était connu avant.
  const precedentes = lecture.base === base && lecture.etat === 'ok' ? lecture.donnees : null
  if (lecture.cle !== cle) return { etat: 'chargement', donnees: null, precedentes, reessayer }
  return { etat: lecture.etat, donnees: lecture.donnees, erreur: lecture.erreur ?? null, reessayer }
}

/** ACAL1917 — LA part de la consommation couverte à `kwc` (`couverture/?kwc=`, la fonction serveur de
    `cible_factures.couverture_pct`) : la lecture en trois états ; aucune lecture sans kWc positif. */
export function useCouvertureALaTaille(calepinageId, kwc) {
  const param = kwc > 0 ? Math.round(kwc * 1000) / 1000 : null
  return useLectureServie('couverture', calepinageId, { param, actif: param != null })
}

const suivreOnglet = (prevenir) => {
  document.addEventListener('visibilitychange', prevenir)
  return () => document.removeEventListener('visibilitychange', prevenir)
}
const ongletVisible = () => document.visibilityState !== 'hidden'

/** Lot 61 (R26-1) — `relire()` (une promesse) relu tant que `enCalcul`, espacé selon `DELAIS_CALCUL_MS` (la suite
    commune `suiteDeRelectures`, jamais un second mécanisme) ; onglet caché : suspendu, relu aussitôt au retour puis la
    suite reprend à 3 s. Rend `vrai` passé `CALCUL_LONG_MS` d'un même calcul. Minuteries nettoyées au démontage. */
export function useRelireTantQueCalcul(enCalcul, relire) {
  const visible = useSyncExternalStore(suivreOnglet, ongletVisible, () => true)
  const [long, setLong] = useState(false)
  const relireMaintenant = useEffectEvent(() => relire())
  const encore = useEffectEvent(() => enCalcul)
  const suspendue = useRef(false) // l'onglet a été caché pendant le calcul : au retour, relire aussitôt
  useEffect(() => {
    if (!enCalcul) return undefined
    const minuteur = setTimeout(() => setLong(true), CALCUL_LONG_MS)
    return () => { clearTimeout(minuteur); setLong(false) }
  }, [enCalcul])
  useEffect(() => {
    suspendue.current = enCalcul && (suspendue.current || !visible)
    if (!enCalcul || !visible) return undefined
    const dernier = DELAIS_CALCUL_MS.length - 1
    // Premier calcul vu : la lecture qui l'a dit vient d'avoir lieu, la suite commence par attendre 3 s.
    const arreter = suiteDeRelectures({
      relire: () => relireMaintenant(),
      delai: (k) => DELAIS_CALCUL_MS[Math.min(k, dernier)],
      continuer: () => encore(),
      immediat: suspendue.current,
    })
    suspendue.current = false
    return arreter
  }, [enCalcul, visible])
  return enCalcul && long
}

/**
 * LA taille tirée des factures, UN accesseur pour l'étape Toit (puce « Besoin d'après la facture ») et l'étape
 * Panneaux (« Couvrir la facture ») : `{ etat, cible, motif, refus, leadId, reessayer }`. `cible` n'a de sens qu'en
 * `etat === 'ok'` (`null` = le lead n'a pas de facture exploitable) ; en chargement ou en échec, rien n'est affirmé.
 */
export function useCibleFactures(calepinageId, servi = null, { attendre = false } = {}) {
  // Le motif et le lead viennent du design-context (déjà chargé par l'atelier : `servi`) ; la taille, de sa
  // lecture à part (H3). L'état est celui des DEUX : chargement tant que l'une manque, échec dès que l'une échoue.
  const contexte = useLectureServie('contexte', calepinageId, { servi, actif: !attendre })
  const taille = useLectureServie('cible', calepinageId)
  const etat = [contexte.etat, taille.etat].includes('echec') ? 'echec'
    : (contexte.etat === 'ok' && taille.etat === 'ok' ? 'ok' : 'chargement')
  const { reessayer: relireContexte, etat: etatContexte } = contexte
  const { reessayer: relireTaille, etat: etatTaille } = taille
  const reessayer = useCallback(() => {
    if (etatContexte === 'echec') relireContexte()
    if (etatTaille !== 'ok') relireTaille()
  }, [etatContexte, etatTaille, relireContexte, relireTaille])
  // Relecture E5 B1, lot 61 (R26-1) — le lead n'a encore aucune conception : son premier calcul est en file
  // (`calcul_en_cours` servi). La taille est relue d'elle-même TANT QUE le calcul est en cours (`useRelireTantQueCalcul`) ;
  // passé 5 min `calculTropLong` fait dire le geste (modifier la fiche) — « Actualiser » relit à la demande.
  const calculEnCours = etat === 'ok' && taille.donnees?.calcul_en_cours === true
  // ACAL2091 (D-ACAL-277) — la taille conseillée n'est pas CONNUE : calcul en cours, ou lecture de la taille en vol alors
  // que la dernière réponse disait le calcul en cours (relecture), ou première lecture pas encore répondue pour un lead qui a
  // de quoi être dimensionné (facture saisie ou taille souhaitée). Pendant une relecture `calculEnCours` retombe à faux
  // (l'état repasse en « chargement ») : le clic « Le plus de panneaux » ne doit pas lire ce faux.
  const lead = contexte.etat === 'ok' && Boolean(contexte.donnees?.calepinage?.lead)
  const aDeQuoi = lead && (Number(contexte.donnees?.consommation_lead?.facture_mensuelle_mad) > 0
    || (contexte.donnees?.cible?.source === 'lead' && Number(contexte.donnees?.cible?.panneaux) > 0))
  const tailleInconnue = calculEnCours || (contexte.etat !== 'echec' && taille.etat === 'chargement'
    && (taille.precedentes ? taille.precedentes.calcul_en_cours === true : aDeQuoi))
  // En cours de calcul, relecture en vol comprise (la dernière réponse le disait) : la suite ne s'arrête pas à chaque relecture.
  const derniere = taille.etat === 'ok' ? taille.donnees : taille.precedentes
  const enCalcul = contexte.etat !== 'echec' && taille.etat !== 'echec' && derniere?.calcul_en_cours === true
  const calculTropLong = useRelireTantQueCalcul(enCalcul, () => {
    relireTaille()
    return lireServi('cible', calepinageId)
  })
  // Lane E9 — la conception que l'atelier a OUVERTE (`cible.version` du design-context) contre celle qui fait la taille
  // relue (`cible_factures.version`) : différentes ⇒ la carte dit pourquoi ses chiffres ont changé (`raison` servie).
  const ouverte = contexte.donnees?.cible?.version
  const relue = taille.donnees?.cible_factures
  const recalculee = etat === 'ok' && Number.isInteger(ouverte) && Number.isInteger(relue?.version)
    && relue.version !== ouverte ? { raison: relue.raison || '' } : null
  // Lot 61 (R26-1, cause 2) — la conception relue n'est pas celle de l'ouverture (parue ou recalculée depuis) : sa version
  // SERVIE, que l'étape Panneaux suit pour relire sa liste de modules (`panneaux_selon_watt` en dépend). Gardée pendant une
  // relecture de la taille (la dernière réponse), pour ne pas relire la liste à chaque relecture.
  const versionLue = derniere?.cible_factures?.version
  const conceptionLue = contexte.etat === 'ok' && Number.isInteger(versionLue) && versionLue !== ouverte ? versionLue : null
  return {
    recalculee,
    calculEnCours,
    tailleInconnue,
    calculTropLong,
    conceptionLue,
    actualiser: relireTaille,
    etat,
    cible: etat === 'ok' ? cibleFactures(taille.donnees) : null,
    // ACAL1613 — le pourcentage que le devis annonce (`couverture_devis`, servi à côté de la cible) ou `null`.
    couvertureDevis: etat === 'ok' ? (taille.donnees?.couverture_devis ?? null) : null,
    // T4-X9-013 — sans lead, ni motif ni refus : ce sont des phrases du moteur sur LE LEAD (« renseigner la ville… du
    // lead »), qui n'existe pas ; la production d'un tel calepinage est celle de sa simulation.
    motif: contexte.etat === 'ok' && contexte.donnees?.calepinage?.lead ? (contexte.donnees?.consommation_lead?.motif || '') : '',
    // ACAL1517 — le refus servi par `cible-factures/` (`refus`, ex. lead industriel) : dit tel quel, jamais réécrit.
    refus: etat === 'ok' && contexte.donnees?.calepinage?.lead ? (taille.donnees?.refus || '') : '',
    // Lot 69 (parcours-suite) — le CODE servi du refus (`refus_code`, ex. `prix_a_renseigner`) : la carte choisit sa ligne
    // courte par ce code, jamais en lisant la phrase.
    refusCode: etat === 'ok' && contexte.donnees?.calepinage?.lead ? (taille.donnees?.refus_code || '') : '',
    prixManquants: etat === 'ok' && contexte.donnees?.calepinage?.lead ? (taille.donnees?.prix_manquants ?? []) : [],
    refusChamp: etat === 'ok' && contexte.donnees?.calepinage?.lead ? (taille.donnees?.refus_champ || '') : '',
    refusObjet: etat === 'ok' && contexte.donnees?.calepinage?.lead ? (taille.donnees?.refus_objet || '') : '',
    leadId: contexte.donnees?.calepinage?.lead ?? null,
    // R6-N4 — la taille vient de la taille SOUHAITÉE sur la fiche du lead (cible du design-context `source: 'lead'`) : il ne
    // manque alors aucune facture, la carte ne renvoie pas vers la saisie d'une facture.
    tailleSouhaitee: contexte.donnees?.cible?.source === 'lead' && Number(contexte.donnees?.cible?.panneaux) > 0,
    // Critique ACAL1517 — une facture est-elle saisie sur le lead ? (`consommation_lead.facture_mensuelle_mad` du design-context) :
    // un refus servi AVEC une facture saisie (C&I, agricole) ne renvoie pas vers la fiche ; faute de facture, le lien reste.
    factureSaisie: Number(contexte.donnees?.consommation_lead?.facture_mensuelle_mad) > 0,
    // Lot 70 (relevé 793) — l'échec dit ce qui n'a pas pu être lu (la fiche du lead ou la taille) et pourquoi.
    motifEchec: etat !== 'echec' ? ''
      : (contexte.etat === 'echec' ? motifLectureFacture('contexte', contexte.erreur) : motifLectureFacture('cible', taille.erreur)),
    reessayer,
  }
}
