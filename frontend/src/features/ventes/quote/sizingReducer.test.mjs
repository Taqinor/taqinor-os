// QJR87 — tests de la machine à états du dimensionnement. `node --test`
// uniquement (le reducer n'importe que `solar.js`, lui-même sans node_modules).
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sizingReducer, ETAT_INITIAL, DRAPEAUX_TOUCHE, drapeauxPoses,
  toucheNbPanneauxPourComposition, tailleDemandeeParLead,
  SCENARIO_LES_DEUX, SCENARIO_SANS, SCENARIO_AVEC,
} from './sizingReducer.js'
import { exempleContrat } from '../../../test/fixtures/contractSamples.js'

const red = (etat, ...actions) => actions.reduce(sizingReducer, etat)

test('état initial : les six ex-refs sont de l’ÉTAT, énumérable', () => {
  assert.deepEqual(DRAPEAUX_TOUCHE,
    ['mode', 'structure', 'tension', 'pompeAlim', 'nbPanneaux', 'scenario'])
  assert.deepEqual(Object.keys(ETAT_INITIAL.touche).sort(), [...DRAPEAUX_TOUCHE].sort())
  assert.deepEqual(drapeauxPoses(ETAT_INITIAL), [])
  assert.equal(ETAT_INITIAL.scenario, SCENARIO_LES_DEUX)
  assert.equal(ETAT_INITIAL.modeInstallation, 'residentiel')
})

test('une action inconnue rend l’état INCHANGÉ (un écran ne casse pas)', () => {
  assert.equal(sizingReducer(ETAT_INITIAL, { type: 'INEXISTANT' }), ETAT_INITIAL)
})

// ── SAISI ────────────────────────────────────────────────────────────────────

test('SAISI nbPanneaux : garde EXACTEMENT ce qui est tapé, dérive la cible', () => {
  const s = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '12' })
  assert.equal(s.nbPanneaux, '12')
  assert.equal(s.kwcCible, '8.52')            // 12 × 710 W
  assert.equal(s.touche.nbPanneaux, true)
  assert.equal(s.sizingInfo, null)
})

test('SAISI kwcCible : bidirectionnel, jamais « snappé »', () => {
  const s = red(ETAT_INITIAL, { type: 'SAISI', champ: 'kwcCible', valeur: '8.5' })
  assert.equal(s.kwcCible, '8.5')             // le champ garde la frappe
  assert.equal(s.nbPanneaux, '12')            // ceil(8500/710)
  assert.equal(s.touche.nbPanneaux, true)
  // Une frappe encore illisible ne pose RIEN.
  const p = red(ETAT_INITIAL, { type: 'SAISI', champ: 'kwcCible', valeur: '0,' })
  assert.equal(p.kwcCible, '0,')
  assert.equal(p.nbPanneaux, '')
  assert.equal(p.touche.nbPanneaux, false)
})

test('SAISI pose le drapeau du champ concerné, et lui seul', () => {
  for (const [champ, valeur] of [['structure', 'aluminium'], ['tension', 'mt'],
    ['pompeAlim', 'mono'], ['scenario', SCENARIO_AVEC]]) {
    const s = red(ETAT_INITIAL, { type: 'SAISI', champ, valeur })
    assert.deepEqual(drapeauxPoses(s), [champ])
    assert.equal(s[champ], valeur)
  }
})

// ── INVARIANT 1 — une frappe n'est JAMAIS écrasée par le moteur ──────────────

test('INVARIANT 1 : MOTEUR_A_REPONDU n’écrase JAMAIS un nbPanneaux SAISI', () => {
  const attente = { ...ETAT_INITIAL, attenteMoteur: true }
  const s = red(attente,
    { type: 'SAISI', champ: 'nbPanneaux', valeur: '9' },
    { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 21, kwc: 14.91, panel_watt: 710 } })
  assert.equal(s.nbPanneaux, '9')             // la frappe gagne
  assert.equal(s.attenteMoteur, false)        // l’attente est refermée
  assert.equal(s.motifMoteur, null)
})

test('INVARIANT 1 (bis) : MOTEUR_A_REFUSE n’épingle aucun motif sur une frappe', () => {
  const attente = { ...ETAT_INITIAL, attenteMoteur: true }
  const s = red(attente,
    { type: 'SAISI', champ: 'nbPanneaux', valeur: '9' },
    { type: 'MOTEUR_A_REFUSE', motif: 'Ville manquante.' })
  assert.equal(s.nbPanneaux, '9')
  assert.equal(s.attenteMoteur, false)
  assert.equal(s.motifMoteur, null)
})

test('sans frappe, la recommandation SERVEUR est appliquée telle quelle', () => {
  const s = sizingReducer({ ...ETAT_INITIAL, attenteMoteur: true },
    { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 21, kwc: 14.91, panel_watt: 550 } })
  assert.equal(s.nbPanneaux, '21')
  assert.equal(s.panelW, '550')
  assert.equal(s.kwcCible, '14.91')
  assert.equal(s.attenteMoteur, false)
  assert.equal(s.touche.nbPanneaux, false)    // le serveur ne « touche » rien
})

test('un refus du moteur porte le motif FR VERBATIM, et aucun chiffre', () => {
  const motif = 'Dimensionnement impossible : ville du client manquante.'
  const s = sizingReducer({ ...ETAT_INITIAL, attenteMoteur: true },
    { type: 'MOTEUR_A_REFUSE', motif })
  assert.equal(s.motifMoteur, motif)
  assert.equal(s.nbPanneaux, '')
  assert.equal(s.attenteMoteur, false)
})

test('Rejeu 23 — « Réessayer » après un moteur muet rouvre l’attente ; jamais sans motif ni par-dessus une frappe', () => {
  const muet = sizingReducer({ ...ETAT_INITIAL, attenteMoteur: true }, { type: 'MOTEUR_A_REFUSE', motif: 'Aperçu indisponible — Réessayer' })
  const relance = red(muet, { type: 'MOTEUR_RELANCE' })
  assert.deepEqual([relance.attenteMoteur, relance.motifMoteur], [true, null])
  assert.equal(red(relance, { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 5 } }).nbPanneaux, '5')
  assert.equal(red(ETAT_INITIAL, { type: 'MOTEUR_RELANCE' }), ETAT_INITIAL)
  const frappe = { ...muet, touche: { ...muet.touche, nbPanneaux: true } }
  assert.equal(red(frappe, { type: 'MOTEUR_RELANCE' }), frappe)
})

test('une réponse moteur hors attente ne touche à RIEN', () => {
  const s = sizingReducer(ETAT_INITIAL,
    { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 21 } })
  assert.equal(s, ETAT_INITIAL)
})

// ── INVARIANT 2 — MARCHE_CHANGE consulte scenarioTouched ─────────────────────

test('INVARIANT 2 : MARCHE_CHANGE consulte touche.scenario (choix préservé)', () => {
  const choisi = red(ETAT_INITIAL,
    { type: 'SAISI', champ: 'scenario', valeur: SCENARIO_AVEC },
    { type: 'MARCHE_CHANGE', mode: 'industriel' })
  assert.equal(choisi.modeInstallation, 'industriel')
  assert.equal(choisi.scenario, SCENARIO_AVEC)   // JAMAIS jeté en silence
})

test('INVARIANT 2 (bis) : un scénario INTACT prend bien le défaut du marché', () => {
  const inact = red(ETAT_INITIAL, { type: 'MARCHE_CHANGE', mode: 'industriel' })
  assert.equal(inact.scenario, SCENARIO_SANS)
  const retour = red(inact, { type: 'MARCHE_CHANGE', mode: 'residentiel' })
  assert.equal(retour.scenario, SCENARIO_LES_DEUX)
  // Pompage (AGV6) : « Sans batterie » (ni batterie ni onduleur), puis le retour
  // en résidentiel rend le défaut « Les deux ».
  const agri = red(ETAT_INITIAL, { type: 'MARCHE_CHANGE', mode: 'agricole' })
  assert.equal(agri.scenario, SCENARIO_SANS)
  assert.equal(red(agri, { type: 'MARCHE_CHANGE', mode: 'residentiel' }).scenario, SCENARIO_LES_DEUX)
})

test('MARCHE_CHANGE : même marché = aucune transition ; mode inconnu ignoré', () => {
  const s = red(ETAT_INITIAL, { type: 'SAISI', champ: 'scenario', valeur: SCENARIO_AVEC })
  assert.equal(sizingReducer(s, { type: 'MARCHE_CHANGE', mode: 'residentiel' }).scenario,
    SCENARIO_AVEC)
  assert.equal(sizingReducer(ETAT_INITIAL, { type: 'MARCHE_CHANGE', mode: 'spatial' }),
    ETAT_INITIAL)
})

test('MARCHE_CHANGE marque touche.mode seulement pour un choix UTILISATEUR', () => {
  assert.equal(red(ETAT_INITIAL,
    { type: 'MARCHE_CHANGE', mode: 'agricole' }).touche.mode, true)
  assert.equal(red(ETAT_INITIAL,
    { type: 'MARCHE_CHANGE', mode: 'agricole', origine: 'lead' }).touche.mode, false)
})

// ── INVARIANT 3 — RECALCUL_DEMANDE : rouvrir ET restaurer, même transition ───

test('INVARIANT 3 : RECALCUL_DEMANDE restaure le drapeau ANTÉRIEUR (true)', () => {
  const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '9' })
  assert.equal(tape.touche.nbPanneaux, true)
  const s = sizingReducer(tape,
    { type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 21, kwcOptimal: 14.91 } })
  // Rouvert POUR LA COMPOSITION…
  assert.equal(toucheNbPanneauxPourComposition(s), false)
  // …et restauré dans la MÊME transition : aucune fenêtre intermédiaire.
  assert.equal(s.touche.nbPanneaux, true)
  assert.equal(s.nbPanneaux, '21')
  assert.equal(s.kwcCible, '14.91')
  assert.equal(s.compositionSeq, tape.compositionSeq + 1)
})

test('INVARIANT 3 (bis) : un drapeau ANTÉRIEUR faux n’est pas verrouillé à true', () => {
  const s = sizingReducer(ETAT_INITIAL,
    { type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 21, kwcOptimal: 14.91 } })
  assert.equal(s.touche.nbPanneaux, false)
  assert.equal(toucheNbPanneauxPourComposition(s), false)
})

test('la fenêtre de recalcul dure UNE transition et se referme', () => {
  const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '9' })
  const s = sizingReducer(tape,
    { type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 21, kwcOptimal: 14.91 } })
  const apres = sizingReducer(s, { type: 'INEXISTANT' })
  assert.equal(apres.recalcul, null)
  assert.equal(toucheNbPanneauxPourComposition(apres), true)   // le vrai drapeau reprend
})

test('RECALCUL_DEMANDE en résidentiel n’épingle AUCUN « palier retenu »', () => {
  const s = sizingReducer(ETAT_INITIAL,
    { type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 21, kwcOptimal: 14.91 } })
  assert.equal(s.sizingInfo, null)
  const indus = sizingReducer({ ...ETAT_INITIAL, modeInstallation: 'industriel' },
    { type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 21, kwcOptimal: 14.91 } })
  assert.deepEqual(indus.sizingInfo, { nbPanneaux: 21, kwcOptimal: 14.91 })
})

test('RECALCUL_DEMANDE sans valeur retenue ne pose RIEN (jamais un chiffre supposé)', () => {
  assert.equal(sizingReducer(ETAT_INITIAL, { type: 'RECALCUL_DEMANDE', retenu: null }),
    ETAT_INITIAL)
})

// ── LEAD_APPLIQUE ────────────────────────────────────────────────────────────

const LEAD = {
  type_installation: 'industriel',
  batterie_souhaitee: 'avec',
  structure_pref: 'aluminium',
  // CIQ426 — la tension se lit dans la colonne promue (CIQ401), plus dans le sac.
  tension_raccordement: 'mt',
  tension_source: 'declare',
  facture_hiver: '3000',
}

test('LEAD_APPLIQUE : mode/scénario/structure/tension du lead sur des champs INTACTS', () => {
  const s = sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead: LEAD, sizingLocal: null })
  assert.equal(s.modeInstallation, 'industriel')
  assert.equal(s.scenario, SCENARIO_AVEC)     // le choix du tunnel bat le défaut du marché
  assert.equal(s.structure, 'aluminium')
  assert.equal(s.tension, 'mt')
  assert.deepEqual(drapeauxPoses(s), [])      // un pré-remplissage ne « touche » rien
})

test('LEAD_APPLIQUE : aucun champ DÉJÀ TOUCHÉ n’est écrasé', () => {
  const touche = red(ETAT_INITIAL,
    { type: 'MARCHE_CHANGE', mode: 'residentiel' },              // pose touche.mode
    { type: 'SAISI', champ: 'scenario', valeur: SCENARIO_SANS },
    { type: 'SAISI', champ: 'structure', valeur: 'acier' },
    { type: 'SAISI', champ: 'tension', valeur: 'bt' })
  const s = sizingReducer(touche, { type: 'LEAD_APPLIQUE', lead: LEAD })
  assert.equal(s.modeInstallation, 'residentiel')
  assert.equal(s.scenario, SCENARIO_SANS)
  assert.equal(s.structure, 'acier')
  assert.equal(s.tension, 'bt')
})

test('LEAD_APPLIQUE : jamais de scénario en POMPAGE (ni batterie ni onduleur)', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'agricole', batterie_souhaitee: 'avec', raccordement: 'monophase' },
  })
  assert.equal(s.modeInstallation, 'agricole')
  assert.equal(s.scenario, SCENARIO_SANS)   // AGV6 : défaut pompage, pas le « avec » du lead
  assert.equal(s.pompeAlim, 'mono')
})

test('LEAD_APPLIQUE (ACAL1260) : sans raccordement, les phases de la pompe actuelle sélectionnent l\'alimentation', () => {
  const tri = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'agricole', pompe_actuelle_mode: 'existante', pompe_actuelle_cv: 7.5, pompe_actuelle_phases: 'tri' },
  })
  assert.equal(tri.pompeAlim, 'tri')
  const mono = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'agricole', pompe_actuelle_phases: 'mono' },
  })
  assert.equal(mono.pompeAlim, 'mono')
  // Le raccordement déclaré reste prioritaire, et un geste du vendeur n'est jamais écrasé.
  const racc = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'agricole', raccordement: 'monophase', pompe_actuelle_phases: 'tri' },
  })
  assert.equal(racc.pompeAlim, 'mono')
  const touche = { ...ETAT_INITIAL, pompeAlim: 'mono', touche: { ...ETAT_INITIAL.touche, pompeAlim: true } }
  const garde = sizingReducer(touche, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'agricole', pompe_actuelle_phases: 'tri' },
  })
  assert.equal(garde.pompeAlim, 'mono')
})

test('LEAD_APPLIQUE (ACAL1260) : « Électricité au forage » de la fiche choisit la tension d’alimentation (forme servie du lead agricole)', () => {
  // Forme réelle du lead servi (trace T6, lead à pompe existante 10 CV) : aucune plaque saisie,
  // `raccordement` absent, l'alimentation du site est portée par `electricite_sur_place`.
  const lead = {
    type_installation: 'agricole', projet_pompage: 'existant', pompe_actuelle_cv: '10.00',
    pompe_actuelle_phases: null, pompe_actuelle_kw: null, pompe_actuelle_tension_v: null,
    electricite_sur_place: 'triphase',
  }
  assert.equal(sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead }).pompeAlim, 'tri')
  assert.equal(sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE', lead: { ...lead, electricite_sur_place: 'monophase' } }).pompeAlim, 'mono')
  // « aucune » / « ne sait pas » n'écrivent rien ; le raccordement et la plaque restent prioritaires.
  assert.equal(sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE', lead: { ...lead, electricite_sur_place: 'ne_sait_pas' } }).pompeAlim, ETAT_INITIAL.pompeAlim)
  assert.equal(sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE', lead: { ...lead, pompe_actuelle_phases: 'mono' } }).pompeAlim, 'mono')
})

test('LEAD_APPLIQUE (ACAL1260) : la tension seule (380 V / 230 V) déduit l\'alimentation ; ambiguë ⇒ rien ; phases prioritaires', () => {
  const base = { type_installation: 'agricole' }
  const alim = (extra) => sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead: { ...base, ...extra } }).pompeAlim
  assert.equal(alim({ pompe_actuelle_tension_v: 380 }), 'tri')
  assert.equal(alim({ pompe_actuelle_tension_v: '400.00' }), 'tri')
  assert.equal(alim({ pompe_actuelle_tension_v: 230 }), 'mono')
  assert.equal(alim({ pompe_actuelle_tension_v: 12 }), ETAT_INITIAL.pompeAlim)
  assert.equal(alim({ pompe_actuelle_tension_v: 380, pompe_actuelle_phases: 'mono' }), 'mono')
})

test('LEAD_APPLIQUE : la taille souhaitée est PRIORITAIRE sur la facture', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', taille_souhaitee_kwc: '8', facture_hiver: '3000' },
  })
  assert.equal(s.nbPanneaux, '12')            // ceil(8000/710)
  assert.equal(s.attenteMoteur, false)        // aucune attente : la taille suffit
  assert.equal(s.touche.nbPanneaux, false)
})

test('RGEN3 : la taille du lead vaut pour les DEUX options, comme le devis automatique', () => {
  // Rejeu lead 2141 (16 kWc demandés, facture 4 000 MAD, « avec batterie ») :
  // l'écran posait 23 panneaux, puis Auto-remplir composait l'optimum AVEC du
  // moteur (17 panneaux) — trois chiffres pour un lead.
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', taille_souhaitee_kwc: '16', facture_hiver: '4000' },
  })
  assert.equal(s.nbPanneaux, '23')
  assert.equal(tailleDemandeeParLead(s), 16)
  assert.equal(s.touche.nbPanneaux, false)          // un pré-remplissage reste un pré-remplissage
  assert.equal(toucheNbPanneauxPourComposition(s), true)
  // Le vendeur tape : sa saisie remplace la taille de la fiche.
  const tape = red(s, { type: 'SAISI', champ: 'nbPanneaux', valeur: '20' })
  assert.equal(tailleDemandeeParLead(tape), null)
  // « Recalculer le dimensionnement » revient au moteur.
  const recalcule = red(s, { type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 17, kwcOptimal: 12.07 } })
  assert.equal(tailleDemandeeParLead(recalcule), null)
  assert.equal(toucheNbPanneauxPourComposition(recalcule), false)
  // Un lead SANS taille efface celle du lead précédent.
  const autre = sizingReducer(s, {
    type: 'LEAD_APPLIQUE', lead: { type_installation: 'residentiel', facture_hiver: '1500' },
  })
  assert.equal(tailleDemandeeParLead(autre), null)
  assert.equal(toucheNbPanneauxPourComposition(autre), false)
})

test('RGEN3 (critique Fable) : l’attente moteur se referme, le marché et le wattage gardent l’invariant', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', taille_souhaitee_kwc: '16', facture_hiver: '4000' },
  })
  // Une facture retapée arme l’attente : la réponse du moteur la referme
  // sans toucher au compte tenu par la fiche.
  const attente = { ...s, attenteMoteur: true }
  const repondu = sizingReducer(attente, { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 17, kwc: 12.07 } })
  assert.equal(repondu.attenteMoteur, false)
  assert.equal(repondu.nbPanneaux, '23')
  assert.equal(sizingReducer(attente, { type: 'MOTEUR_A_REFUSE', motif: 'x' }).motifMoteur, null)
  // Hors résidentiel, la taille de la fiche ne pilote rien.
  const indus = red(s, { type: 'MARCHE_CHANGE', mode: 'industriel' })
  assert.equal(tailleDemandeeParLead(indus), null)
  assert.equal(tailleDemandeeParLead(sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE', lead: { type_installation: 'agricole', taille_souhaitee_kwc: '16' },
  })), null)
  // Un autre wattage recompte les panneaux pour TENIR les 16 kWc.
  const w550 = red(s, { type: 'SAISI', champ: 'panelW', valeur: '550' })
  assert.equal(w550.nbPanneaux, '30')
  assert.equal(tailleDemandeeParLead(w550), 16)
})

test('LEAD_APPLIQUE résidentiel avec facture : ATTEND le moteur serveur (U3-900)', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', facture_hiver: '3000' },
  })
  assert.equal(s.attenteMoteur, true)
  assert.equal(s.nbPanneaux, '')              // RIEN n’est préremplié localement
  assert.equal(s.sizingInfo, null)
})

test('LEAD_APPLIQUE industriel avec facture : balayage LOCAL fourni par l’appelant', () => {
  const sizingLocal = { nbPanneaux: 30, kwcOptimal: 21.3 }
  const s = sizingReducer(ETAT_INITIAL,
    { type: 'LEAD_APPLIQUE', lead: LEAD, sizingLocal })
  assert.equal(s.attenteMoteur, false)        // aucun moteur serveur pour ce marché
  assert.equal(s.nbPanneaux, '30')
  assert.deepEqual(s.sizingInfo, sizingLocal)
  // Rien de chiffrable : aucun compte posé, aucun justificatif inventé.
  const rien = sizingReducer(ETAT_INITIAL,
    { type: 'LEAD_APPLIQUE', lead: LEAD, sizingLocal: null })
  assert.equal(rien.nbPanneaux, '')
  assert.equal(rien.sizingInfo, null)
})

test('LEAD_APPLIQUE : une frappe antérieure bloque la reprise par la facture', () => {
  const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '9' })
  const s = sizingReducer(tape, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', taille_souhaitee_kwc: '8', facture_hiver: '3000' },
  })
  assert.equal(s.nbPanneaux, '9')
  // La facture arme quand même l’attente moteur, mais l’invariant 1 la neutralise.
  assert.equal(sizingReducer(s, {
    type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 21 },
  }).nbPanneaux, '9')
})

test('QJR208 : LEAD_APPLIQUE n’écrase JAMAIS un nbPanneaux DÉJÀ TAPÉ, sur les 3 marchés non résidentiels', () => {
  // Répro exacte du Done= : panneaux tapés = 22, LEAD_APPLIQUE avec un
  // balayage local différent (18) — AVANT le correctif, `appliquerSizingLocal`
  // était appelé sans garde et écrasait la saisie du vendeur avec 18.
  for (const type_installation of ['industriel', 'commercial', 'agricole']) {
    const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '22' })
    const s = sizingReducer(tape, {
      type: 'LEAD_APPLIQUE',
      lead: { type_installation, facture_hiver: '3000' },
      sizingLocal: { nbPanneaux: 18, kwcOptimal: 12.78 },
    })
    assert.equal(s.nbPanneaux, '22', `${type_installation} : la saisie du vendeur a été écrasée`)
    assert.equal(s.touche.nbPanneaux, true, `${type_installation} : le drapeau touché doit survivre`)
  }
})

test('QJR208 : le cas résidentiel (attente moteur) reste INCHANGÉ — ce n’est pas la branche visée', () => {
  // Épinglé tel quel : la branche résidentielle arme l’attente moteur même
  // par-dessus une saisie (l’invariant 1, testé plus haut, la neutralise déjà
  // à la transition MOTEUR_A_REPONDU) — QJR208 ne touche QUE le balayage local.
  const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '22' })
  const s = sizingReducer(tape, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', facture_hiver: '3000' },
  })
  assert.equal(s.attenteMoteur, true)
  assert.equal(s.nbPanneaux, '22')
})

// ── PROFIL_SITE_APPLIQUE (QJR38 : le mode VISÉ, pas celui du rendu précédent) ─

test('PROFIL_SITE_APPLIQUE industriel : chemin INDUSTRIEL, aucune attente serveur', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'PROFIL_SITE_APPLIQUE',
    profil: { type_installation: 'industriel', facture_hiver: '3000' },
    sizingLocal: { nbPanneaux: 30, kwcOptimal: 21.3 },
  })
  assert.equal(s.modeInstallation, 'industriel')
  assert.equal(s.attenteMoteur, false)        // le bug QJR38 armait une attente ici
  assert.equal(s.nbPanneaux, '30')
})

test('PROFIL_SITE_APPLIQUE résidentiel : attend le moteur ; profil vide = no-op', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'PROFIL_SITE_APPLIQUE',
    profil: { type_installation: 'residentiel', facture_hiver: '3000' },
  })
  assert.equal(s.attenteMoteur, true)
  assert.equal(sizingReducer(ETAT_INITIAL,
    { type: 'PROFIL_SITE_APPLIQUE', profil: null }), ETAT_INITIAL)
})

// ── TAILLE_APPLIQUEE / REOUVERTURE ───────────────────────────────────────────

test('TAILLE_APPLIQUEE : pose la ligne choisie, ferme le drapeau, relance la composition', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'TAILLE_APPLIQUEE',
    ligne: { panneaux: 18, kwc: 12.78, panel_watt: 710 },
  })
  assert.equal(s.nbPanneaux, '18')
  assert.equal(s.kwcCible, '12.78')
  assert.equal(s.touche.nbPanneaux, true)
  assert.equal(s.sizingInfo, null)
  assert.equal(s.compositionSeq, 1)
  // Une ligne sans panneaux ne fait RIEN.
  assert.equal(sizingReducer(ETAT_INITIAL, { type: 'TAILLE_APPLIQUEE', ligne: { panneaux: 0 } }),
    ETAT_INITIAL)
})

test('REOUVERTURE : mode et scénario du devis ferment leurs drapeaux', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE',
    devis: { mode_installation: 'industriel', scenario: SCENARIO_LES_DEUX, panneaux: 24 },
  })
  assert.equal(s.modeInstallation, 'industriel')
  assert.equal(s.scenario, SCENARIO_LES_DEUX)  // le choix du devis, PAS le défaut du marché
  assert.deepEqual(drapeauxPoses(s).sort(), ['mode', 'scenario'])
  assert.equal(s.nbPanneaux, '24')
  assert.equal(s.touche.nbPanneaux, false)     // relire les lignes n’est pas une saisie
})

test('AGV13 — REOUVERTURE agricole : « Les deux » enregistré revient en Sans ; résidentiel inchangé', () => {
  const agri = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE',
    devis: { mode_installation: 'agricole', scenario: SCENARIO_LES_DEUX, panneaux: 12 },
  })
  assert.equal(agri.modeInstallation, 'agricole')
  assert.equal(agri.scenario, SCENARIO_SANS)
  const res = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE',
    devis: { mode_installation: 'residentiel', scenario: SCENARIO_LES_DEUX, panneaux: 12 },
  })
  assert.equal(res.scenario, SCENARIO_LES_DEUX)
})

test('QJR526 — REOUVERTURE : le wattage du devis est posé AVANT le compte (5,5 kWc, pas 7,1)', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE', devis: { panneaux: 10, panel_watt: 550 },
  })
  assert.equal(s.panelW, '550')
  assert.equal(s.kwcCible, '5.5')
  assert.equal(s.touche.nbPanneaux, false)
})

test('QJR526 — REOUVERTURE : structure et produit de structure du devis ferment touche.structure', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE',
    devis: { panneaux: 10, structure: 'aluminium', structureProduitId: '77' },
  })
  assert.equal(s.structure, 'aluminium')
  assert.equal(s.structureProduitId, '77')
  assert.equal(s.touche.structure, true)
  // Rien de lisible : le défaut reste, drapeau ouvert.
  const t = sizingReducer(ETAT_INITIAL, { type: 'REOUVERTURE', devis: { panneaux: 10 } })
  assert.equal(t.structure, 'acier')
  assert.equal(t.panelW, '710')
  assert.equal(t.touche.structure, false)
})

test('REOUVERTURE : un scénario hors contrat du moteur PDF est IGNORÉ', () => {
  const s = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE', devis: { scenario: 'Avec panneaux magiques' },
  })
  assert.equal(s.scenario, SCENARIO_LES_DEUX)
  assert.equal(s.touche.scenario, false)
})

/* ── STKCAT10 — LE PRODUIT DE STRUCTURE, VALIDÉ CONTRE LE CATALOGUE ─────────
   Décision fondateur 16/09/2026. Le reducer reste PUR : il ne va chercher
   aucun catalogue, c'est l'action qui lui apporte la liste des structures
   réellement sélectionnables (`structuresEligibles`). Il ne peut donc jamais
   poser sur le devis une structure que l'écran ne propose pas. */

const LEAD_PERGOLA = {
  type_installation: 'residentiel',
  structure_pref: 'aluminium',
  structure_produit: 71,
}

test('STKCAT10 — SAISI structureProduit : pose l’id ET le MÊME drapeau que le bouton acier/alu', () => {
  assert.equal(ETAT_INITIAL.structureProduitId, '')
  const s = sizingReducer(ETAT_INITIAL,
    { type: 'SAISI', champ: 'structureProduit', valeur: 71 })
  assert.equal(s.structureProduitId, '71')       // toujours une chaîne
  assert.deepEqual(drapeauxPoses(s), ['structure'])
  // Les SIX drapeaux restent SIX : un seul choix pour le vendeur.
  assert.deepEqual(Object.keys(s.touche).sort(), [...DRAPEAUX_TOUCHE].sort())
  // Vider le sélecteur (« Aucune structure ») rend la chaîne vide, pas null.
  const vide = sizingReducer(s, { type: 'SAISI', champ: 'structureProduit', valeur: '' })
  assert.equal(vide.structureProduitId, '')
})

test('STKCAT10 — LEAD_APPLIQUE : le produit épinglé n’est appliqué que s’il est ÉLIGIBLE', () => {
  const ok = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE', lead: LEAD_PERGOLA, structuresEligibles: [12, 71, 99],
  })
  assert.equal(ok.structureProduitId, '71')
  // Le repli acier/alu reste posé en parallèle : c'est lui qui décide si le
  // produit venait à disparaître du catalogue.
  assert.equal(ok.structure, 'aluminium')
  assert.deepEqual(drapeauxPoses(ok), [])        // un pré-remplissage ne « touche » rien

  // Id ABSENT de la liste (archivé, dépricé, détypé, autre société) : rien
  // n'est appliqué — jamais une structure que l'écran ne propose pas.
  const horsListe = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE', lead: LEAD_PERGOLA, structuresEligibles: [12, 99],
  })
  assert.equal(horsListe.structureProduitId, '')
  assert.equal(horsListe.structure, 'aluminium')

  // Aucune liste portée par l'action ⇒ comportement d'HIER, inchangé.
  const sansListe = sizingReducer(ETAT_INITIAL,
    { type: 'LEAD_APPLIQUE', lead: LEAD_PERGOLA })
  assert.equal(sansListe.structureProduitId, '')
  assert.equal(sansListe.structure, 'aluminium')

  // Lead SANS produit épinglé ⇒ rien, même avec une liste (aucun défaut posé).
  const sansProduit = sizingReducer(ETAT_INITIAL, {
    type: 'LEAD_APPLIQUE',
    lead: { type_installation: 'residentiel', structure_pref: 'acier' },
    structuresEligibles: [12, 71],
  })
  assert.equal(sansProduit.structureProduitId, '')
})

test('STKCAT10 — LEAD_APPLIQUE n’écrase JAMAIS une structure déjà choisie à l’écran', () => {
  const touche = sizingReducer(ETAT_INITIAL,
    { type: 'SAISI', champ: 'structureProduit', valeur: '12' })
  const s = sizingReducer(touche, {
    type: 'LEAD_APPLIQUE', lead: LEAD_PERGOLA, structuresEligibles: [12, 71],
  })
  assert.equal(s.structureProduitId, '12')
  assert.equal(s.structure, 'acier')   // le repli du lead non plus
})

// ── CIQ426 — tension : la colonne promue, jamais le sac ni un défaut du site ──
// Fixtures tirées du contrat partagé lead_pro.json (check_api_shapes).
const LEAD_PRO = exempleContrat('crm', 'lead_pro', 'exemple_industriel')

test('CIQ426 : colonne « mt », source déclarée → tension « mt »', () => {
  const lead = { ...LEAD_PRO, tension_raccordement: 'mt', tension_source: 'declare' }
  const s = sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead, sizingLocal: null })
  assert.equal(s.tension, 'mt')
})

test('CIQ426 : colonne lue même source « facture » (contrat lead_pro)', () => {
  const s = sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead: LEAD_PRO, sizingLocal: null })
  assert.equal(s.tension, LEAD_PRO.tension_raccordement)
})

test('CIQ426 : colonne « mt » préselectionnée par le site (site_defaut_visible) → tension intacte', () => {
  const lead = { ...LEAD_PRO, tension_raccordement: 'mt', tension_source: 'site_defaut_visible' }
  const s = sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead, sizingLocal: null })
  assert.equal(s.tension, ETAT_INITIAL.tension)
})

test('CIQ426 : sac {tension_raccordement:"mt"} sans colonne → tension intacte', () => {
  const lead = {
    ...LEAD_PRO, tension_raccordement: null, tension_source: null,
    web_questionnaire: { tension_raccordement: 'mt' },
  }
  const s = sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead, sizingLocal: null })
  assert.equal(s.tension, ETAT_INITIAL.tension)
})

test('CIQ426 : « ne_sait_pas » ou vide → tension intacte', () => {
  for (const t of ['ne_sait_pas', '', null]) {
    const lead = { ...LEAD_PRO, tension_raccordement: t, tension_source: 'declare' }
    const s = sizingReducer(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead, sizingLocal: null })
    assert.equal(s.tension, ETAT_INITIAL.tension)
  }
})

test('CIQ426 : un geste du vendeur (touche.tension) n’est jamais écrasé', () => {
  const touche = red(ETAT_INITIAL, { type: 'SAISI', champ: 'tension', valeur: 'bt' })
  const lead = { ...LEAD_PRO, tension_raccordement: 'mt', tension_source: 'declare' }
  const s = sizingReducer(touche, { type: 'LEAD_APPLIQUE', lead, sizingLocal: null })
  assert.equal(s.tension, 'bt')
})

test('T4-X6-015 — un devis ROUVERT qui suit la taille demandée sur la fiche la DIT (bandeau), et la garde jusqu’à « Recalculer »', () => {
  // Rejeu X6-r : 6 kWc demandés, devis automatique 9 × 710 W = 6,39 kWc.
  const rouvert = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE', devis: { mode_installation: 'residentiel', panneaux: 9, panel_watt: 710 },
  })
  assert.equal(tailleDemandeeParLead(rouvert), null)
  const relu = sizingReducer(rouvert, { type: 'TAILLE_LEAD_RELUE', kwc: '6' })
  assert.equal(tailleDemandeeParLead(relu), 6)
  assert.equal(relu.nbPanneaux, '9')                 // rien n'est recompté : les lignes décident
  assert.equal(relu.touche.nbPanneaux, false)
  // Un devis qui ne suit PAS la taille de la fiche ne la prétend pas.
  const autreTaille = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE', devis: { mode_installation: 'residentiel', panneaux: 4, panel_watt: 710 },
  })
  assert.equal(tailleDemandeeParLead(sizingReducer(autreTaille, { type: 'TAILLE_LEAD_RELUE', kwc: '6' })), null)
  // Ni hors résidentiel, ni après une frappe, ni sans taille.
  const commercial = sizingReducer(ETAT_INITIAL, {
    type: 'REOUVERTURE', devis: { mode_installation: 'commercial', panneaux: 9, panel_watt: 710 },
  })
  assert.equal(tailleDemandeeParLead(sizingReducer(commercial, { type: 'TAILLE_LEAD_RELUE', kwc: '6' })), null)
  assert.equal(tailleDemandeeParLead(red(rouvert,
    { type: 'SAISI', champ: 'nbPanneaux', valeur: '9' }, { type: 'TAILLE_LEAD_RELUE', kwc: '6' })), null)
  assert.equal(tailleDemandeeParLead(sizingReducer(rouvert, { type: 'TAILLE_LEAD_RELUE', kwc: '' })), null)
  // Le registre qui n'impose que le scénario ne l'efface pas ; un compte imposé, si.
  assert.equal(tailleDemandeeParLead(sizingReducer(relu, { type: 'REOUVERTURE', devis: { scenario: SCENARIO_SANS } })), 6)
  assert.equal(tailleDemandeeParLead(sizingReducer(relu, { type: 'REOUVERTURE', devis: { panneaux: 12 } })), null)
})

// ── D-ACAL-169 — le panneau par défaut de la société, puissance de départ ───────
// Précédence : tapé > devis rouvert > moteur / conception > défaut > '710'.

const DEFAUT = { type: 'PANNEAU_DEFAUT_LU', pmaxWc: 715 }

test('D-ACAL-169 — devis NEUF : la puissance de départ est celle du défaut, aucun drapeau « touché »', () => {
  const s = red(ETAT_INITIAL, DEFAUT)
  assert.equal(s.panelW, '715')
  assert.equal(s.panelWFixe, false)             // le serveur choisira lui-même (la composition n'envoie rien)
  assert.deepEqual(drapeauxPoses(s), [])
  // Un compte déjà posé (pré-remplissage) est reconverti à la puissance du défaut.
  const apresLead = red(ETAT_INITIAL,
    { type: 'LEAD_APPLIQUE', lead: { taille_souhaitee_kwc: 7.15 } }, DEFAUT)
  assert.equal(red(ETAT_INITIAL, { type: 'LEAD_APPLIQUE', lead: { taille_souhaitee_kwc: 7.15 } }).nbPanneaux, '11') // 710 W
  assert.equal(apresLead.nbPanneaux, '10')     // 715 W : la fiche demande une PUISSANCE
  assert.equal(apresLead.kwcCible, '7.15')
})

test('D-ACAL-169 — sans défaut désigné : l’écran reste byte-identique (710)', () => {
  assert.equal(ETAT_INITIAL.panelW, '710')
  assert.equal(ETAT_INITIAL.panelWFixe, false)
  for (const pmaxWc of [undefined, null, 0, '', 'abc']) {
    assert.equal(sizingReducer(ETAT_INITIAL, { type: 'PANNEAU_DEFAUT_LU', pmaxWc }), ETAT_INITIAL)
  }
})

test('D-ACAL-169 — un wattage TAPÉ gagne toujours, avant ou après la lecture du défaut', () => {
  const avant = red(ETAT_INITIAL, { type: 'SAISI', champ: 'panelW', valeur: '600' }, DEFAUT)
  assert.equal(avant.panelW, '600')
  assert.equal(avant.panelWFixe, true)
  const apres = red(ETAT_INITIAL, DEFAUT, { type: 'SAISI', champ: 'panelW', valeur: '600' })
  assert.equal(apres.panelW, '600')
  assert.equal(apres.panelWFixe, true)
  // Taper la valeur du défaut est aussi une frappe : le serveur reçoit alors ce wattage.
  assert.equal(red(ETAT_INITIAL, DEFAUT, { type: 'SAISI', champ: 'panelW', valeur: '715' }).panelWFixe, true)
})

test('D-ACAL-169 — le recalage interne de la cible (fixe:false) n’est pas une frappe', () => {
  const s = red(ETAT_INITIAL, { type: 'SAISI', champ: 'panelW', valeur: '710', fixe: false })
  assert.equal(s.panelWFixe, false)
  assert.equal(red(s, DEFAUT).panelW, '715')
})

test('D-ACAL-169 — un devis ROUVERT garde le wattage de SON panneau (jamais le défaut)', () => {
  const rouvert = red(ETAT_INITIAL,
    { type: 'REOUVERTURE', devis: { mode_installation: 'residentiel', panneaux: 10, panel_watt: 550 } }, DEFAUT)
  assert.equal(rouvert.panelW, '550')
  assert.equal(rouvert.kwcCible, '5.5')
  assert.equal(rouvert.panelWFixe, true)
})

test('D-ACAL-169 — la recommandation du moteur / une taille appliquée passent avant le défaut', () => {
  const moteur = red({ ...ETAT_INITIAL, attenteMoteur: true },
    { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 9, panel_watt: 700, kwc: 6.3 } }, DEFAUT)
  assert.equal(moteur.panelW, '700')
  assert.equal(moteur.panelWFixe, true)
  const taille = red(ETAT_INITIAL,
    { type: 'TAILLE_APPLIQUEE', ligne: { panneaux: 8, panel_watt: 620, kwc: 4.96 } }, DEFAUT)
  assert.equal(taille.panelW, '620')
  // Un moteur qui répond SANS wattage ne ferme pas la porte : le défaut s'applique ensuite.
  const sansWatt = red({ ...ETAT_INITIAL, attenteMoteur: true },
    { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 9, kwc: 6.4 } }, DEFAUT)
  assert.equal(sansWatt.panelW, '715')
})

test('D-ACAL-169 — un compte de panneaux déjà TAPÉ garde son 710 : le défaut ne change rien sous ses doigts', () => {
  const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '12' }, DEFAUT)
  assert.equal(tape.panelW, '710')
  assert.equal(tape.kwcCible, '8.52')
  assert.equal(tape.panelWFixe, true)           // la composition enverra donc 710, jamais le choix du serveur
})

test('CONSO_EFFACEE : la taille d’étude périmée repart vide et attend le moteur ; une taille TAPÉE tient', () => {
  const moteur = red({ ...ETAT_INITIAL, attenteMoteur: true },
    { type: 'MOTEUR_A_REPONDU', recommandation: { panneaux: 10, kwc: 7.1 } })
  const efface = red(moteur, { type: 'CONSO_EFFACEE' })
  assert.equal(efface.nbPanneaux, '')
  assert.equal(efface.kwcCible, '')
  assert.equal(efface.attenteMoteur, true)
  const tape = red(ETAT_INITIAL, { type: 'SAISI', champ: 'nbPanneaux', valeur: '13' })
  assert.equal(red(tape, { type: 'CONSO_EFFACEE' }), tape)
})
