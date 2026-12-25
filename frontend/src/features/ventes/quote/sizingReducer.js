// QJR87 — LA MACHINE À ÉTATS DU DIMENSIONNEMENT (module PUR).
// ---------------------------------------------------------------------------
// Remplace (bascule QJR99 : importé par `DevisGenerator.jsx`) SIX `useRef`
// de `DevisGenerator.jsx`
// (`modeTouched`, `structureTouched`, `tensionTouched`, `pompeAlimTouched`,
// `nbPanneauxTouched`, `scenarioTouched` — vérifiés lignes 326-339) et les
// chaînes de ternaires/gardes en ligne qui les lisent.
//
// POURQUOI DE L'ÉTAT ET PLUS DES REFS. Un `useRef` n'est ni sérialisé, ni
// énumérable, ni observable : rien ne peut lister « ce que le vendeur a
// touché » (c'est la cause mécanique du prix tapé qui revient à `false` et de
// la taxe « tout nouveau champ auto-rempli doit inventer son propre drapeau »
// — voir QJR88 qui énumère ces mêmes drapeaux). En ÉTAT, chaque drapeau est
// lisible, testable et sérialisable vers le registre d'overrides.
//
// LES TROIS INVARIANTS ENCODÉS ICI (et testés dans sizingReducer.test.mjs) :
//   1. `SAISI` sur `nbPanneaux`/`kwcCible` pose le drapeau, et AUCUN
//      `MOTEUR_A_REPONDU` ultérieur ne l'écrase (invariant existant
//      `DevisGenerator.jsx:825/833` + `:1045`, préservé à l'identique).
//   2. `MARCHE_CHANGE` CONSULTE `touche.scenario` : aujourd'hui `onModeChange`
//      (`:1206-1230`) appelle `setScenario` SANS CONDITION et jette en silence
//      un choix explicite du commercial. Ici le défaut du marché ne s'applique
//      qu'à un scénario INTACT.
//   3. `RECALCUL_DEMANDE` rouvre le drapeau ET restaure sa valeur ANTÉRIEURE
//      dans la MÊME transition — plus de fenêtre de déverrouillage entre deux
//      instructions (la danse `recalcDimPriorTouched` de `:2646-2731`, dont la
//      revue F1/F2 a déjà montré qu'une frappe pouvait s'y engouffrer).
//
// CE QUE CE MODULE NE MODÉLISE PAS (volontairement) : tout ce qui exige le
// CATALOGUE ou le RÉSEAU. Le balayage local (`computeAutoSizing`) et la
// recommandation serveur sont RÉSOLUS PAR L'APPELANT et arrivent en charge
// utile d'action — un reducer pur ne va jamais chercher un chiffre.
import { panneauxPourKwc, kwcPourPanneaux } from '../solar.js'

// Vocabulaire EXACT du moteur PDF (constantes SCENARIO_* d'apps/ventes/
// services.py, recopiées à l'identique par `DevisGenerator.jsx:119-121`) :
// jamais reformulé ici.
// Définis dans le module feuille `./scenarios.js`, ré-exportés ici.
import {
  SCENARIO_LES_DEUX, SCENARIO_SANS, SCENARIO_AVEC, SCENARIOS_VALIDES,
} from './scenarios.js'
export { SCENARIO_LES_DEUX, SCENARIO_SANS, SCENARIO_AVEC, SCENARIOS_VALIDES }

/** Les quatre marchés canoniques (miroir de `autoQuote.LEAD_TYPE_TO_MODE`).
 * QJR231 — l'un des SIX sites qui énumèrent ces marchés indépendamment
 * (réducteur, panneau de choix à l'écran, classifieur de création, deux
 * modèles Django, sélecteur de photos du moteur PDF) ; le contrat partagé
 * `apps/ventes/contracts/modes_marche.json` en fait foi et
 * `scripts/check_modes_marche.py` compare les six sites à ce contrat — un
 * marché ajouté ici sans être ajouté au contrat fait rougir la garde. */
export const MODES = ['residentiel', 'industriel', 'commercial', 'agricole']

/** Scénario par DÉFAUT d'un marché — ne s'applique qu'à un scénario intact. */
export const DEFAUT_SCENARIO_PAR_MODE = {
  // ORDRE FONDATEUR (24/08) : deux options par défaut en résidentiel.
  residentiel: SCENARIO_LES_DEUX,
  // Industriel/commercial : l'auto-remplissage met batterie + onduleur hybride
  // à zéro — le double scénario n'y est pas servable.
  industriel: SCENARIO_SANS,
  commercial: SCENARIO_SANS,
  // Pompage : ni batterie ni onduleur — scénario « Sans batterie » (AGV6) :
  // jamais de vocabulaire batterie ni de double option en agricole.
  agricole: SCENARIO_SANS,
}

/** Scénario choisi par le client dans le tunnel (crm.Lead.batterie_souhaitee). */
export const BATTERIE_LEAD_VERS_SCENARIO = {
  sans: SCENARIO_SANS, avec: SCENARIO_AVEC, les_deux: SCENARIO_LES_DEUX,
}

/** Les SIX drapeaux « touché », ex-refs — désormais énumérables (QJR88). */
export const DRAPEAUX_TOUCHE = [
  'mode', 'structure', 'tension', 'pompeAlim', 'nbPanneaux', 'scenario',
]

export const ETAT_INITIAL = Object.freeze({
  // Champs (défauts identiques à `DevisGenerator.jsx:433-621`).
  nbPanneaux: '',
  // D-ACAL-169 — PUISSANCE DE DÉPART du panneau. Précédence (la plus forte d'abord) :
  //   1. un wattage TAPÉ par le vendeur (`SAISI panelW`) ;
  //   2. le wattage du panneau d'un devis EXISTANT (`REOUVERTURE`) — un devis rouvert
  //      ne lit JAMAIS le défaut de la société (l'écran ne le demande même pas) ;
  //   3. la recommandation du moteur / de la conception (`MOTEUR_A_REPONDU`,
  //      `TAILLE_APPLIQUEE`) — le serveur la calcule déjà sur le même panneau par défaut ;
  //   4. le panneau par défaut de la société (`PANNEAU_DEFAUT_LU`, 1 seule lecture) ;
  //   5. '710', le départ d'avant (aucun défaut désigné : écran inchangé).
  // `panelWFixe` dit « 1 à 3 a parlé » : le défaut n'écrase plus rien, et la composition
  // envoie alors son wattage au serveur (sinon elle le laisse appliquer sa règle).
  panelW: '710',
  panelWFixe: false,
  kwcCible: '',
  scenario: SCENARIO_LES_DEUX,
  modeInstallation: 'residentiel',
  structure: 'acier',
  // STKCAT10 — LE PRODUIT DE STRUCTURE choisi au catalogue (id `stock.Produit`,
  // '' = aucun). Il COHABITE avec `structure` (acier/alu), devenu l'alias
  // déprécié : un id posé est souverain, sinon le bouton d'hier décide. Les
  // deux partagent le MÊME drapeau `touche.structure` — c'est un seul choix
  // pour le vendeur, pas deux (les SIX drapeaux restent six).
  structureProduitId: '',
  tension: 'bt',
  // AGR128 — plus de « tri » par défaut : l'alimentation de la pompe est une
  // saisie (ou vient du lead), jamais un défaut enregistré comme une mesure.
  pompeAlim: '',
  // Les six drapeaux, COMME ÉTAT.
  touche: Object.freeze({
    mode: false, structure: false, tension: false,
    pompeAlim: false, nbPanneaux: false, scenario: false,
  }),
  // Justificatif du balayage local (« palier retenu ») — null dès que la
  // taille vient d'ailleurs (frappe, moteur serveur).
  sizingInfo: null,
  // Le moteur SERVEUR a-t-il une recommandation à appliquer ? (ex-`attenteSizingServeur`)
  attenteMoteur: false,
  // Refus du moteur, texte FR VERBATIM du serveur — jamais reformulé.
  motifMoteur: null,
  // Compteur (jamais les champs eux-mêmes) : un recalcul qui retombe sur le
  // MÊME compte de panneaux doit quand même relancer la composition.
  compositionSeq: 0,
  // Fenêtre d'UNE transition ouverte par RECALCUL_DEMANDE (voir invariant 3).
  recalcul: null,
  // RGEN3 — taille (kWc) DEMANDÉE sur la fiche du lead et posée au champ
  // panneaux : comme pour le devis automatique, elle vaut pour les DEUX
  // options (sans / avec batterie) tant que le vendeur ne la remplace pas.
  // `null` = la taille ne vient pas de la fiche.
  tailleLead: null,
})

const nombre = (v) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

/** kWc affiché pour un compte de panneaux (miroir de `onNbPanneauxChange`). */
const kwcDepuisPanneaux = (nbPanneaux, panelW) => {
  // QJR576 — LA conversion partagée (inverse de `panneauxPourKwc`).
  const puissance = kwcPourPanneaux(nombre(nbPanneaux), nombre(panelW))
  return puissance > 0 ? String(Math.round(puissance * 100) / 100) : ''
}

const avecTouche = (etat, champ, valeur = true) => ({
  ...etat, touche: { ...etat.touche, [champ]: valeur },
})

/** Mode canonique d'un `type_installation` de lead/profil, sinon null. */
export const modeDepuisTypeInstallation = (type) =>
  (MODES.includes(type) ? type : null)

/**
 * Transition de MARCHÉ — partagée par `MARCHE_CHANGE` et par l'application
 * d'un lead / d'un profil site, pour qu'elles vivent dans UNE SEULE
 * transition. C'est ce qui rend impossible le bug QJR38 (`applySiteProfile`
 * branchait sur le mode du rendu PRÉCÉDENT parce que `setState` ne
 * rafraîchit pas la constante fermée) : ici le mode visé EST dans l'état rendu.
 *
 * INVARIANT 2 — le défaut de scénario du marché ne s'applique QUE si le
 * scénario est encore INTACT (`!touche.scenario`).
 */
function appliquerMarche(etat, mode, { marquerTouche = false } = {}) {
  const cible = modeDepuisTypeInstallation(mode)
  if (!cible) return etat
  let suivant = marquerTouche ? avecTouche(etat, 'mode') : etat
  if (cible === suivant.modeInstallation) return suivant
  suivant = { ...suivant, modeInstallation: cible }
  // RGEN3 — la taille de la fiche ne pilote QUE le résidentiel.
  if (cible !== 'residentiel') suivant = { ...suivant, tailleLead: null }
  const defaut = DEFAUT_SCENARIO_PAR_MODE[cible]
  if (defaut && !suivant.touche.scenario) suivant = { ...suivant, scenario: defaut }
  return suivant
}

/**
 * Pose la puissance du panneau. RGEN3 — la taille de la fiche est une PUISSANCE :
 * un autre wattage recompte les panneaux pour la tenir (comme le devis auto) ;
 * sinon la puissance suit la frappe et la cible se recale sur le compte courant.
 * Aucun drapeau « touché » (comme aujourd'hui) ; `fixe` ferme seulement la porte
 * au défaut de la société (D-ACAL-169).
 */
function poserPuissancePanneau(etat, valeur, { fixe }) {
  const suivant = fixe ? { ...etat, panelWFixe: true } : etat
  const nTaille = tailleDemandeeParLead(suivant) != null
    ? panneauxPourKwc(suivant.tailleLead, valeur) : 0
  if (nTaille > 0) {
    return { ...suivant, panelW: valeur, nbPanneaux: String(nTaille),
      kwcCible: kwcDepuisPanneaux(nTaille, valeur) }
  }
  return {
    ...suivant, panelW: valeur,
    kwcCible: kwcDepuisPanneaux(suivant.nbPanneaux, valeur) || suivant.kwcCible,
  }
}

// H2 — changer de lead : la taille appartient au précédent, sauf TAPÉE par le vendeur (« Appliquer cette
// taille » n'est pas une frappe). Le résidentiel attend alors l'étude du lead suivant.
function sansTailleDuLeadPrecedent(etat) {
  if (etat.touche.nbPanneaux && !etat.tailleDEtude) return etat
  return {
    ...etat, touche: { ...etat.touche, nbPanneaux: false }, tailleDEtude: false, nbPanneaux: '', kwcCible: '',
    sizingInfo: null, tailleLead: null, motifMoteur: null, attenteMoteur: etat.modeInstallation === 'residentiel',
  }
}

/** Pose un compte de panneaux SANS marquer le drapeau (pré-remplissages). */
const poserPanneaux = (etat, n) => ({
  ...etat,
  nbPanneaux: String(n),
  kwcCible: kwcDepuisPanneaux(n, etat.panelW),
})

/**
 * Reducer. Toute action INCONNUE rend l'état inchangé (jamais d'exception :
 * un écran ne casse pas sur une action de trop).
 *
 * `recalcul` est une fenêtre d'UNE transition : toute action autre que
 * `RECALCUL_DEMANDE` la referme.
 */
// ACAL1260 — alimentation déduite d'une tension de plaque (V) ; '' si ambiguë.
// Seule règle tension → phases : aussi lue par `entreesPompageLead.js`
// (`plaque.phases` quand le lead ne sert que la tension).
export function tensionPlaque(v) {
  const n = Number(v)
  if (!(n > 0)) return ''
  if (n >= 360 && n <= 440) return 'tri'
  if (n >= 200 && n <= 250) return 'mono'
  return ''
}

export function sizingReducer(etat = ETAT_INITIAL, action = {}) {
  const base = etat.recalcul ? { ...etat, recalcul: null } : etat
  switch (action.type) {
    // ── Saisie du vendeur : la source la plus forte ────────────────────────
    case 'SAISI': {
      const { champ, valeur } = action
      switch (champ) {
        case 'nbPanneaux':
          // `onNbPanneauxChange` : rien n'est jamais « snappé » — le champ
          // garde EXACTEMENT ce qui est tapé ; la cible en kWc suit.
          return {
            ...avecTouche(base, 'nbPanneaux'),
            nbPanneaux: valeur,
            kwcCible: kwcDepuisPanneaux(valeur, base.panelW),
            sizingInfo: null,
            tailleLead: null, tailleDEtude: false,
          }
        case 'kwcCible': {
          // `onKwcCibleChange` : bidirectionnel, mais la conversion ne
          // s'applique qu'une fois le nombre lisible.
          const n = panneauxPourKwc(valeur, base.panelW)
          const suivant = { ...base, kwcCible: valeur }
          if (!(n > 0)) return suivant
          return {
            ...avecTouche(suivant, 'nbPanneaux'),
            nbPanneaux: String(n),
            sizingInfo: null,
            tailleLead: null, tailleDEtude: false,
          }
        }
        case 'panelW':
          // `fixe: false` : un RECALAGE interne de la cible (l'écran redit la
          // puissance courante) n'est pas une frappe — il ne ferme pas la porte
          // au panneau par défaut.
          return poserPuissancePanneau(base, valeur, { fixe: action.fixe !== false })
        case 'mode':
          return appliquerMarche(base, valeur, { marquerTouche: true })
        case 'scenario':
          return { ...avecTouche(base, 'scenario'), scenario: valeur }
        case 'structure':
          return { ...avecTouche(base, 'structure'), structure: valeur }
        // STKCAT10 — le sélecteur catalogue. MÊME drapeau que le bouton
        // acier/alu ci-dessus : le vendeur a choisi SA structure, quelle que
        // soit la commande par laquelle il l'a dite.
        case 'structureProduit':
          return {
            ...avecTouche(base, 'structure'),
            structureProduitId: valeur == null ? '' : String(valeur),
          }
        case 'tension':
          return { ...avecTouche(base, 'tension'), tension: valeur }
        case 'pompeAlim':
          return { ...avecTouche(base, 'pompeAlim'), pompeAlim: valeur }
        default:
          return base
      }
    }

    // ── Changement de marché (UI ou programmatique) ────────────────────────
    // `origine: 'utilisateur'` (défaut) marque `touche.mode` — c'est le seul
    // chemin où le commercial choisit lui-même son marché (`:3332`).
    case 'MARCHE_CHANGE':
      return appliquerMarche(base, action.mode, {
        marquerTouche: (action.origine ?? 'utilisateur') === 'utilisateur',
      })

    // ── Pré-remplissage depuis un LEAD (`applyLead`, :1478-1580) ───────────
    case 'LEAD_APPLIQUE': {
      const lead = action.lead || {}
      let s = base
      // 1. Mode du lead — seulement si le commercial n'a pas déjà choisi.
      if (!s.touche.mode) {
        const modeLead = modeDepuisTypeInstallation(lead.type_installation)
        if (modeLead) s = appliquerMarche(s, modeLead)
      }
      if (action.autreLead) s = sansTailleDuLeadPrecedent(s) // 2. le mode VISÉ est celui qu'on vient de produire.
      const modeCible = s.modeInstallation
      // 3. Scénario du lead : un choix DÉJÀ FAIT (tunnel) — jamais en pompage.
      if (!s.touche.scenario && modeCible !== 'agricole') {
        const scenarioLead = BATTERIE_LEAD_VERS_SCENARIO[String(lead.batterie_souhaitee ?? '')]
        if (scenarioLead) s = { ...s, scenario: scenarioLead }
      }
      // 4. Structure préférée.
      if (!s.touche.structure
          && (lead.structure_pref === 'acier' || lead.structure_pref === 'aluminium')) {
        s = { ...s, structure: lead.structure_pref }
      }
      // 4 bis. STKCAT10 — LE PRODUIT DE STRUCTURE épinglé sur le lead
      // (`structure_produit`, STKCAT9) : une pergola, un carport, un bac
      // lesté — tout ce que la préférence acier/alu ne sait pas dire.
      // VALIDÉ CONTRE LE CATALOGUE PORTÉ PAR L'ACTION (`action.structuresEligibles`,
      // la liste des ids réellement sélectionnables à l'écran) : un id
      // archivé, dépricé, détypé ou d'une autre société n'est JAMAIS appliqué
      // — le reducer ne va chercher aucun chiffre lui-même (règle du module),
      // c'est l'appelant qui lui apporte la liste. Sans liste (appelant qui ne
      // la passe pas encore), rien n'est appliqué : le repli acier/alu
      // ci-dessus reste seul aux commandes, comportement d'hier inchangé.
      if (!s.touche.structure) {
        const idLead = lead.structure_produit
        const eligibles = action.structuresEligibles
        if (idLead != null && idLead !== '' && Array.isArray(eligibles)
            && eligibles.some((id) => String(id) === String(idLead))) {
          s = { ...s, structureProduitId: String(idLead) }
        }
      }
      // 5. Tension du lead (CIQ426) : la colonne promue `tension_raccordement`
      //    (CIQ401) — plus le sac `web_questionnaire`. Une valeur que le site
      //    avait PRÉSÉLECTIONNÉE (`tension_source` = 'site_defaut_visible')
      //    n'est pas une déclaration : elle n'est pas appliquée. « ne_sait_pas »
      //    ou vide → la tension n'est pas touchée ; un geste du vendeur jamais écrasé.
      if (!s.touche.tension && lead.tension_source !== 'site_defaut_visible') {
        const t = String(lead.tension_raccordement ?? '').toLowerCase()
        if (t === 'bt' || t === 'mt') s = { ...s, tension: t }
      }
      // 6. Pompage : l'alimentation suit le raccordement tant qu'elle est intacte.
      if (modeDepuisTypeInstallation(lead.type_installation) === 'agricole'
          && !s.touche.pompeAlim) {
        if (lead.raccordement === 'monophase') s = { ...s, pompeAlim: 'mono' }
        else if (lead.raccordement === 'triphase') s = { ...s, pompeAlim: 'tri' }
        // ACAL1260 — sans raccordement déclaré, les phases relevées sur la
        // plaque de la pompe actuelle (`pompe_actuelle_phases`) choisissent.
        else if (lead.pompe_actuelle_phases === 'mono') s = { ...s, pompeAlim: 'mono' }
        else if (lead.pompe_actuelle_phases === 'tri') s = { ...s, pompeAlim: 'tri' }
        // ACAL1260 — tension seule relevée sur la plaque : 380/400 V ⇒ triphasé,
        // 220/230 V ⇒ monophasé ; une autre valeur n'écrit rien.
        else if (tensionPlaque(lead.pompe_actuelle_tension_v)) {
          s = { ...s, pompeAlim: tensionPlaque(lead.pompe_actuelle_tension_v) }
        }
        // ACAL1260 — à défaut, « Électricité au forage » de la fiche (`electricite_sur_place`, la colonne
        // que porte un lead agricole) ; « aucune » / « ne sait pas » n'écrivent rien.
        else if (lead.electricite_sur_place === 'monophase') s = { ...s, pompeAlim: 'mono' }
        else if (lead.electricite_sur_place === 'triphase') s = { ...s, pompeAlim: 'tri' }
      }
      // 7. Taille souhaitée (kWc) → panneaux, PRIORITAIRE sur la facture, et
      //    seulement tant que le champ n'a pas été touché. Ne pose PAS le
      //    drapeau (comportement actuel : un pré-remplissage n'est pas une saisie).
      const tailleKwc = nombre(lead.taille_souhaitee_kwc)
      const fromTaille = (!s.touche.nbPanneaux && tailleKwc > 0)
        ? panneauxPourKwc(tailleKwc, s.panelW) : 0
      if (fromTaille > 0) {
        s = poserPanneaux(s, fromTaille)
        if (modeCible === 'residentiel') s = { ...s, tailleLead: tailleKwc, attenteMoteur: false }
      }
      else if (!s.touche.nbPanneaux) s = { ...s, tailleLead: null }
      // 8. Facture : le résidentiel ATTEND le moteur serveur (U3-900, plus de
      //    repli « panneaux/900 MAD ») ; les autres marchés n'ont que le
      //    balayage local, résolu par l'appelant (`action.sizingLocal`).
      //    QJR208 — la branche « balayage local » (indus/commercial/agricole)
      //    reçoit la MÊME garde `!s.touche.nbPanneaux` que la transition
      //    miroir PROFIL_SITE_APPLIQUE (:276) : sans elle, appliquer un lead
      //    écrasait silencieusement un compte de panneaux DÉJÀ TAPÉ par le
      //    vendeur sur ces trois marchés. Le cas résidentiel (attente moteur)
      //    reste INCHANGÉ — ce n'est pas la branche visée par le défaut.
      if (nombre(lead.facture_hiver) > 0 && fromTaille <= 0) {
        if (modeCible === 'residentiel') {
          s = { ...s, sizingInfo: null, attenteMoteur: true, motifMoteur: null }
        } else if (!s.touche.nbPanneaux) {
          s = appliquerSizingLocal(s, action.sizingLocal)
        }
      }
      return s
    }

    // ── Pré-remplissage depuis le PROFIL SITE (`applySiteProfile`, :1588) ──
    // Miroir d'applyLead : mêmes garde-fous, sans scénario/structure/tension
    // ni taille souhaitée (le profil ne les porte pas).
    case 'PROFIL_SITE_APPLIQUE': {
      const p = action.profil
      if (!p) return base
      let s = base
      if (!s.touche.mode) {
        const modeProfil = modeDepuisTypeInstallation(p.type_installation)
        if (modeProfil) s = appliquerMarche(s, modeProfil)
      }
      const modeCible = s.modeInstallation
      if (modeDepuisTypeInstallation(p.type_installation) === 'agricole'
          && !s.touche.pompeAlim) {
        if (p.raccordement === 'monophase') s = { ...s, pompeAlim: 'mono' }
        else if (p.raccordement === 'triphase') s = { ...s, pompeAlim: 'tri' }
      }
      if (nombre(p.facture_hiver) > 0 && !s.touche.nbPanneaux) {
        s = (modeCible === 'residentiel')
          ? { ...s, sizingInfo: null, attenteMoteur: true, motifMoteur: null }
          : appliquerSizingLocal(s, action.sizingLocal)
      }
      return s
    }

    // ── La dernière facture tapée est EFFACÉE (carte factures) ──────────────
    // La taille d'une étude périmée ne reste pas : champ vide, comme un lead sans facture ;
    // l'attente prend la réponse suivante du moteur. Frappe et taille de la fiche tiennent.
    case 'CONSO_EFFACEE': {
      if (base.modeInstallation !== 'residentiel' || base.touche.nbPanneaux
          || tailleDemandeeParLead(base) != null) return base
      return { ...base, nbPanneaux: '', kwcCible: '', sizingInfo: null, motifMoteur: null, attenteMoteur: true }
    }

    // ── Le moteur SERVEUR a répondu ────────────────────────────────────────
    // INVARIANT 1 : une frappe manuelle gagne TOUJOURS — la réponse est
    // abandonnée, jamais appliquée par-dessus.
    case 'MOTEUR_A_REPONDU': {
      if (!base.attenteMoteur) return base
      // RGEN3 — la taille de la fiche tient comme une saisie : l'attente se
      // referme sans rien appliquer.
      if (base.touche.nbPanneaux || tailleDemandeeParLead(base) != null) {
        return { ...base, attenteMoteur: false }
      }
      const reco = action.recommandation || {}
      if (!(nombre(reco.panneaux) > 0)) return base
      let s = {
        ...base,
        attenteMoteur: false,
        motifMoteur: null,
        nbPanneaux: String(reco.panneaux),
      }
      if (reco.panel_watt) s = { ...s, panelW: String(reco.panel_watt), panelWFixe: true }
      if (reco.kwc != null) s = { ...s, kwcCible: String(reco.kwc) }
      return s
    }

    // ── Le moteur SERVEUR a refusé (motif FR VERBATIM, jamais un chiffre) ──
    case 'MOTEUR_A_REFUSE': {
      if (!base.attenteMoteur) return base
      if (base.touche.nbPanneaux || tailleDemandeeParLead(base) != null) {
        return { ...base, attenteMoteur: false }
      }
      return { ...base, attenteMoteur: false, motifMoteur: action.motif ?? null }
    }

    // ── Rejeu 23 — « Réessayer » après un moteur muet (délai, 5xx) : l'attente se rouvre ──
    // Seulement si elle s'était close sur un motif et qu'aucune taille ne tient (frappe ou fiche) : la
    // réponse de l'aperçu relancé remplira de nouveau, comme la première fois.
    case 'MOTEUR_RELANCE': {
      if (base.attenteMoteur || !base.motifMoteur) return base
      if (base.touche.nbPanneaux || tailleDemandeeParLead(base) != null) return base
      return { ...base, attenteMoteur: true, motifMoteur: null }
    }

    // ── « Appliquer cette taille » d'une ligne de dimensionnement (:2586) ──
    case 'TAILLE_APPLIQUEE': {
      const ligne = action.ligne || {}
      if (!(nombre(ligne.panneaux) > 0)) return base
      let s = {
        ...avecTouche(base, 'nbPanneaux'),
        sizingInfo: null,
        kwcCible: ligne.kwc != null ? String(ligne.kwc) : '',
        nbPanneaux: String(ligne.panneaux),
        attenteMoteur: false,
        tailleLead: null, tailleDEtude: true,
      }
      if (ligne.panel_watt) s = { ...s, panelW: String(ligne.panel_watt), panelWFixe: true }
      // Relance la composition par le chemin EXACT de l'Auto-remplir.
      return { ...s, compositionSeq: s.compositionSeq + 1 }
    }

    // ── D-ACAL-169 — le panneau par défaut de la société a été lu ──────────
    // Appliqué UNE fois, au départ d'un devis NEUF, et seulement si rien n'a
    // encore fixé le wattage (précédence au-dessus de `ETAT_INITIAL`). Le
    // vendeur a déjà tapé un compte de panneaux : son 710 d'écran devient SON
    // choix (jamais changé sous ses doigts) et le défaut n'est plus appliqué.
    // `pmaxWc` vient de `GET stock/panneau-par-defaut/` (`source: 'designe'`) —
    // l'appelant n'envoie rien d'autre ; sans wattage lisible : écran inchangé.
    case 'PANNEAU_DEFAUT_LU': {
      const watt = nombre(action.pmaxWc)
      if (!(watt > 0) || base.panelWFixe) return base
      if (base.touche.nbPanneaux) return { ...base, panelWFixe: true }
      return poserPuissancePanneau(base, String(watt), { fixe: false })
    }

    // ── Réouverture d'un brouillon (?edit=ID, :1706-1781) ──────────────────
    // Le mode ET le scénario du devis sont des choix DÉJÀ POSÉS : ils
    // ferment leurs drapeaux (sinon l'enregistrement suivant écrase le choix
    // du client par le défaut du marché). Le compte de panneaux relu des
    // lignes ne ferme PAS `touche.nbPanneaux` (comportement actuel vérifié,
    // `:2604-2607`).
    case 'REOUVERTURE': {
      const d = action.devis || {}
      // RGEN3 — un devis rouvert porte SES lignes : la taille de la fiche ne
      // décide plus rien. T4-X6-015 — seulement quand un COMPTE est relu (le
      // registre qui n'impose que le scénario ne l'efface pas) ; un devis qui
      // la suit encore la redit par `TAILLE_LEAD_RELUE`.
      let s = nombre(d.panneaux) > 0 ? { ...base, tailleLead: null } : base
      if (d.mode_installation) {
        s = appliquerMarche(s, d.mode_installation, { marquerTouche: true })
      }
      // QJR526 — le wattage LU sur les lignes du devis est posé AVANT le
      // compte : sinon kwcCible = n × 710 (défaut) et un 10 × 550 W revient
      // à 7,1 kWc au lieu de 5,5. Pas de drapeau propre (comme `SAISI panelW`).
      if (nombre(d.panel_watt) > 0) {
        s = { ...s, panelW: String(nombre(d.panel_watt)), panelWFixe: true }
      }
      if (nombre(d.panneaux) > 0) s = poserPanneaux(s, nombre(d.panneaux))
      // QJR526 — la structure du devis est un choix DÉJÀ fait : drapeau fermé
      // (une composition ultérieure ne la ramène pas au défaut acier).
      if (d.structure) s = { ...avecTouche(s, 'structure'), structure: d.structure }
      if (d.structureProduitId != null && d.structureProduitId !== '') {
        s = {
          ...avecTouche(s, 'structure'),
          structureProduitId: String(d.structureProduitId),
        }
      }
      if (SCENARIOS_VALIDES.includes(d.scenario)) {
        // AGV13 — le pompage n'a jamais de batterie : un devis agricole rouvert
        // revient en « Sans » (le sélecteur de scénario y est masqué).
        const sc = s.modeInstallation === 'agricole' ? SCENARIO_SANS : d.scenario
        s = { ...avecTouche(s, 'scenario'), scenario: sc }
      }
      return s
    }

    // ── T4-X6-015 — la fiche du lead d'un devis ROUVERT est relue ──────────
    // Le devis (résidentiel, compte jamais retapé) suit-il encore la taille
    // demandée sur la fiche ? Même conversion que `LEAD_APPLIQUE` sur le
    // wattage relu des lignes : rien n'est recompté, la taille est seulement
    // DITE (bandeau) et gardée jusqu'à « Recalculer », qui la nomme.
    case 'TAILLE_LEAD_RELUE': {
      const kwc = nombre(action.kwc)
      if (base.modeInstallation !== 'residentiel' || base.touche.nbPanneaux || !(kwc > 0)) return base
      const suit = panneauxPourKwc(kwc, base.panelW) === nombre(base.nbPanneaux)
      return suit ? { ...base, tailleLead: kwc } : base
    }

    // ── « Recalculer le dimensionnement » (:2647-2731) ─────────────────────
    // INVARIANT 3 — la valeur retenue (résolue par l'appelant : recommandation
    // SERVEUR en résidentiel, balayage local ailleurs) est posée, le drapeau
    // est ROUVERT POUR LA COMPOSITION QUI SUIT et sa valeur ANTÉRIEURE est
    // restaurée DANS LA MÊME TRANSITION : il n'existe plus aucune fenêtre
    // entre les deux instructions où une frappe puisse s'engouffrer.
    case 'RECALCUL_DEMANDE': {
      const retenu = action.retenu
      if (!retenu || !(nombre(retenu.nbPanneaux) > 0)) return base
      return {
        ...base,
        // `sizingInfo` reste NUL en résidentiel : son encart parle de « palier
        // retenu », une notion du balayage local qui ne décrit pas le moteur.
        sizingInfo: base.modeInstallation === 'residentiel' ? null : retenu,
        kwcCible: retenu.kwcOptimal != null ? String(retenu.kwcOptimal) : '',
        nbPanneaux: String(retenu.nbPanneaux),
        attenteMoteur: false,
        motifMoteur: null,
        // RGEN3 — « Recalculer » revient à la recommandation du moteur.
        tailleLead: null,
        // touche.nbPanneaux : INCHANGÉ (= restauré) — voir invariant 3.
        compositionSeq: base.compositionSeq + 1,
        recalcul: Object.freeze({
          seq: base.compositionSeq + 1,
          ignorerToucheNbPanneaux: true,
        }),
      }
    }

    default:
      return base
  }
}

/**
 * Balayage LOCAL (industriel/commercial/agricole) résolu par l'appelant :
 * `null` = rien de chiffrable → aucun compte posé et le justificatif est
 * effacé (jamais un chiffre supposé).
 */
function appliquerSizingLocal(etat, sizing) {
  if (!sizing || !(nombre(sizing.nbPanneaux) > 0)) return { ...etat, sizingInfo: null }
  return { ...poserPanneaux(etat, sizing.nbPanneaux), sizingInfo: sizing }
}

/**
 * Drapeau « nbPanneaux touché » TEL QUE LA COMPOSITION DOIT LE LIRE. Seule la
 * transition `RECALCUL_DEMANDE` le fait répondre `false` alors que l'état
 * conserve sa valeur réelle — c'est le déverrouillage explicite demandé par le
 * fondateur, borné à cette unique transition.
 */
export const toucheNbPanneauxPourComposition = (etat) =>
  (etat.recalcul?.ignorerToucheNbPanneaux
    ? false
    : (etat.touche.nbPanneaux || tailleDemandeeParLead(etat) != null))

/**
 * R5A-N2 — QUI décide du compte pour la composition, avec la MÊME lecture que
 * `toucheNbPanneauxPourComposition` : `'saisi'` (compte tapé), `'lead'` (taille
 * demandée sur la fiche, rien de tapé), sinon `null`.
 */
export const causeNbPanneauxPourComposition = (etat) => {
  if (!toucheNbPanneauxPourComposition(etat)) return null
  return etat.touche.nbPanneaux ? 'saisi' : 'lead'
}

/**
 * RGEN3 — la taille (kWc) demandée sur la fiche du lead qui décide ENCORE du
 * compte de panneaux, sinon `null`. Comme le devis automatique
 * (`creation_auto_residentiel`, source « taille_demandee ») : elle vaut pour
 * les deux options, et l'écran le DIT au vendeur.
 */
export const tailleDemandeeParLead = (etat) =>
  (Number(etat?.tailleLead) > 0 ? Number(etat.tailleLead) : null)

/** Liste ÉNUMÉRABLE des drapeaux posés — la lecture que six refs interdisaient. */
export const drapeauxPoses = (etat) =>
  DRAPEAUX_TOUCHE.filter((d) => !!etat.touche[d])
