// LW9 — Moteur d'état PUR du Lead Workspace (blueprint D2).
//
// « La perte de données devient structurellement impossible. » Ce module ne
// contient AUCUN import (zéro React, zéro navigateur) : c'est un réducteur pur
// + quelques aides, testable en `node --test` (draftCore.test.mjs). Tout l'état
// mutable d'UN lead vit dans un seul objet keyé par `leadId`, remplacé
// ATOMIQUEMENT à la navigation (`LOAD_LEAD`) — aucun état satellite ne peut
// donc structurellement fuiter d'un lead à l'autre (bugs recon 05 P1#2/#4,
// P2#7/#8 tués par construction).
//
// Le hook React (`useLeadDraft.js`) branche les effets (PATCH réseau, debounce,
// miroir sessionStorage, garde stale) au-dessus de ce réducteur.

// Canal posé par défaut à la création (jamais null) — miroir de LeadForm.jsx.
export const DEFAULT_CANAL = 'walk_in'

// Les clés de CHAMP éditables du lead (miroir strict de buildInitialFields).
// `stage` en fait partie pour la LECTURE (valeur affichée), mais n'entre JAMAIS
// dans le `draft` (SET_FIELD l'ignore — c'est une action du StageControl).
export const TRACKED_KEYS = [
  // Contact
  'nom', 'prenom', 'societe', 'email', 'telephone', 'whatsapp', 'adresse',
  'ville', 'gps_lat', 'gps_lng',
  // EX-F-22 — un champ saisissable absent de cette liste est perdu à la création.
  'lien_maps', 'ville_reference', 'ne_plus_contacter',
  // Suivi commercial
  'stage', 'owner', 'canal', 'contact_preference', 'priorite', 'langue_preferee',
  // CAD65 — la civilité (facultative) décide de la salutation des messages.
  'civilite',
  'tags', 'motif_perte', 'perdu', 'relance_date', 'type_installation',
  'montant_estime', 'date_cloture_prevue',
  // Énergie
  'facture_hiver', 'facture_ete', 'ete_differente', 'conso_mensuelle_kwh',
  'tranche_onee', 'raccordement', 'regularisation_8221',
  // Questionnaire d'appel (L4) — occupation + équipements, tri-état : null =
  // pas encore posée.
  'occupation_jour',
  'equip_piscine', 'equip_piscine_pompe_kw',
  'equip_voiture_electrique', 'equip_ve_km_semaine',
  'equip_clim', 'equip_clim_pieces',
  'equip_chauffe_eau_electrique',
  // L-FRONT lot 4 (contrat L-BACK, 24/08) — grandeurs/créneaux pour
  // `estimation_conso` (moteur horaire) : puissance/créneau par équipement,
  // jamais de défaut chiffré (zéro chiffre inventé — le commercial saisit la
  // valeur réelle ou laisse vide).
  'equip_chauffe_eau_kw', 'equip_chauffe_eau_creneau',
  'equip_ve_chargeur_kw', 'equip_ve_creneau',
  'equip_clim_kw',
  'equip_piscine_heures_jour',
  // L-FRONT lot 5 (contrat L-BACK2, 24/08) — créneaux clim/piscine, même
  // granularité que le lot 4 ci-dessus, en enrichissement d'une couche déjà
  // active (jamais une paire requise).
  'equip_clim_creneau', 'equip_piscine_creneau',
  // Pompage (agricole) — AGR415 : TOUTES les colonnes du contrat partagé
  // `lead_pompage.json` (sauf `carburant_prix_declare_le`, posée par le
  // serveur : lecture seule). `pompe_cv` (alias déprécié, AGR401) n'est plus
  // écrit : la pompe ACTUELLE est `pompe_actuelle_cv`.
  'pompe_actuelle_cv', 'pompe_hmt_m', 'pompe_debit_m3h',
  'source_eau', 'niveau_statique_m', 'niveau_statique_source',
  'profondeur_forage_m', 'debit_forage_m3h', 'debit_forage_source',
  'besoin_eau_m3j', 'besoin_eau_source', 'culture', 'surface_irriguee_ha',
  'irrigation_methode', 'region_agricole', 'pompe_actuelle_type',
  'pompe_actuelle_debit_m3h', 'butane_bouteilles_jour',
  'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois', 'depense_electricite_pompe_mad_mois', 'depense_electricite_pompe_part_fixe_mad_mois',
  'mois_irrigation', 'jours_irrigation_semaine', 'mode_pompe', 'pompe_actuelle_kw',
  'pompe_actuelle_tension_v', 'pompe_actuelle_phases', 'distance_forage_champ_m', 'electricite_sur_place',
  'autorisation_prelevement', 'autorisation_numero', 'autorisation_debit_l_s',
  'autorisation_volume_m3_an', 'compteur_eau', 'projet_pompage',
  'deja_beneficiaire_fda', 'pompe_hmt_source',
  // Toiture & site
  'type_toiture', 'surface_toiture_m2', 'orientation', 'inclinaison_deg',
  'ombrage', 'ombrage_notes', 'nb_etages', 'structure_pref', 'structure_produit',
  'taille_souhaitee_kwc', 'batterie_souhaitee',
  // Visite
  'visite_prevue_le', 'visite_effectuee', 'visite_notes',
  // Divers
  'note', 'custom_data',
  // CAD149/CAD174 — vague 1 du script d'appel guidé (audit L3 du
  // 21/09/2026, huit champs CONFIRMÉS TELS QUELS par la décision fondateur
  // du 21/09/2026, CAD160). `help_text` de chaque champ (apps/crm/models.py)
  // EST la question orale — la question n'est PAS recopiée ici, l'écran la
  // lit depuis fieldLabels.js. Saisis principalement par
  // `PanneauScriptAppel.jsx` (CAD152/153, hors périmètre de cette lane) ;
  // déclarés ici pour que le brouillon de fiche les suive quand même s'ils
  // sont un jour édités depuis la fiche classique.
  'type_bien', 'objectif_projet', 'decideur', 'devis_concurrents',
  'equip_ve_statut', 'pompage_heures_jour', 'pompe_alim_actuelle',
  'carburant_litres_mois',
  // CAD144 — contact SECONDAIRE (coopérative, comité industriel) : champ
  // libre du Suivi commercial, qu'aucune cadence ne lit (contrat
  // `lead_contact_secondaire`).
  'contact_secondaire_nom', 'contact_secondaire_telephone',
  // CADV26 — les deux réponses orales du J10 (frein, déclencheur).
  'frein_principal', 'declencheur',
  // CAD150/CAD159 — les champs CAPTÉS PAR LE SITE deviennent éditables
  // (décision fondateur du 21/09/2026) : voir CHAMPS_SITE plus bas.
  'distributeur', 'bill_kwh', 'ownership', 'financing_intent',
  'project_timeline', 'facility_type', 'roof_age',
  // AGR524 — état du dossier d'aide FDA (interne, jamais montré au client).
  'dossier_subvention', 'dossier_subvention_le',
  // CIQ418 — les colonnes pro du contrat `lead_pro.json` (CIQ1) saisies par la
  // section « Professionnel » (les colonnes réutilisées sont déjà plus haut).
  'tension_raccordement', 'tension_source', 'compteur_puissance_kva',
  // Fondateur 24/11/2026 — estimation de la consommation par la puissance maximale.
  'puissance_max_appelee_kva', 'charge_moyenne_pct',
  'contrat_electricite', 'option_tarifaire_bt',
  'puissance_souscrite_source', 'categorie_commerciale', 'reponses_categorie',
  'secteur_industriel', 'export_ue_declare', 'regime_equipes', 'jours_ouverture',
  'heure_debut', 'heure_fin', 'fermeture_mois', 'equipements_hors_horaires',
  'type_surface', 'surface_source',
  'groupe_electrogene', 'groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois',
  'pv_existant_kwc', 'cos_phi', 'cos_phi_source', 'releve_conso', 'tva_recuperable',
  'ice', 'rc', 'if_fiscal', 'adresse_siege', 'fonction_contact',
  'contact_secondaire_fonction', 'contact_secondaire_email', 'facture_tranche_declaree',
]

// ── canonEq — égalité CANONIQUE (le cœur du « fini le phantom dirty ») ───────
// Compare deux valeurs de champ comme le ferait le serveur : '' ≡ null ≡
// undefined (vides), '30' ≡ 30 (numériques), objets par contenu (custom_data).
// Sans ça, un champ numérique re-tapé identique (30 → '30') resterait « dirty »
// et un `JSON.stringify` de ~50 clés à chaque rendu (smell recon 01 §6.6)
// prétendrait des modifications inexistantes.
function isEmpty(v) {
  return v === '' || v === null || v === undefined
}

function isNumericLike(v) {
  if (typeof v === 'number') return Number.isFinite(v)
  if (typeof v === 'string') {
    const t = v.trim()
    return t !== '' && !Number.isNaN(Number(t))
  }
  return false
}

// Sérialisation déterministe (clés triées) — pour comparer deux objets
// custom_data indépendamment de l'ordre d'insertion des clés.
function stableStringify(o) {
  if (o === null || typeof o !== 'object') return JSON.stringify(o)
  if (Array.isArray(o)) return `[${o.map(stableStringify).join(',')}]`
  const keys = Object.keys(o).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`
}

export function canonEq(a, b) {
  const ea = isEmpty(a)
  const eb = isEmpty(b)
  if (ea || eb) return ea && eb
  if (typeof a === 'boolean' || typeof b === 'boolean') return Boolean(a) === Boolean(b)
  if (typeof a === 'object' || typeof b === 'object') return stableStringify(a) === stableStringify(b)
  if (isNumericLike(a) && isNumericLike(b)) return Number(a) === Number(b)
  return String(a) === String(b)
}

// ── Sélecteurs purs (draft superposé au serveur) ─────────────────────────────
const has = (obj, k) => obj != null && Object.prototype.hasOwnProperty.call(obj, k)

// Valeur AFFICHÉE d'un champ : la frappe non sauvée (`draft`) l'emporte, sinon
// la dernière vérité serveur.
export function getField(state, key) {
  if (has(state.draft, key)) return state.draft[key]
  return state.server ? state.server[key] : undefined
}

// D-CHL5-61 — le client ne veut plus être contacté. Cochée, la case vaut tout de
// suite ; décochée, elle ne rouvre WhatsApp qu'une fois ENREGISTRÉE.
export const leadOppose = (state) => Boolean(
  getField(state, 'ne_plus_contacter') || state.server?.ne_plus_contacter,
)

// T4-V1-001 — la liste des responsables possibles complétée par le responsable
// SERVI par le lead (`owner` + `owner_nom`) : un Commercial ne charge pas la
// liste des utilisateurs assignables (droit), le sélecteur disait alors « Non
// assigné » pour un lead qui a un responsable. Jamais de doublon ni de nom inventé.
export function usersAvecResponsable(users, server) {
  const liste = Array.isArray(users) ? users : []
  const id = server?.owner
  const nom = (server?.owner_nom || '').trim()
  if (id == null || id === '' || !nom) return liste
  if (liste.some((u) => String(u.id) === String(id))) return liste
  return [...liste, { id, username: nom, avatar_url: server.owner_avatar ?? null }]
}

// L'ensemble complet des champs éditables actuels (draft ∪ serveur), pour la
// soumission en création et le calcul de couplage été/hiver.
export function currentFields(state) {
  const out = {}
  for (const k of TRACKED_KEYS) out[k] = getField(state, k)
  return out
}

// ── Que faire d'un champ ? ───────────────────────────────────────────────────
// Par champ, la fiche connaît :
//   · la valeur ENREGISTRÉE qu'elle tient, `server[k]` : la dernière que le serveur lui a montrée (ligne de liste, lecture,
//     réponse d'une écriture). Sans brouillon, c'est elle que l'écran affiche ;
//   · la valeur VOULUE, `draft[k]` : la dernière frappe, affichée telle quelle ;
//   · les envois à l'ISSUE INCONNUE, `doutes[k].valeurs` : partis sans réponse, peut-être écrits quand même ;
//   · une écriture du champ EN ROUTE : `inflight` (cette fiche) ou `ailleurs` (fiche fermée avant la réponse, liste, kanban).
// Le REPÈRE d'une frappe est la valeur enregistrée que la fiche tient QUAND ELLE EST FAITE. Sans doute, `server[k]` le donne.
// Un doute le fige dans `doutes[k].origine` : posé au départ de l'envoi perdu, reposé à chaque frappe (`SET_FIELD`), jamais
// entre deux — une fiche reçue ensuite est jugée par `accueillir`, elle ne change pas une valeur remise en saisie à envoyer.
//
//   voulue ≠ repère              ENVOYER, toujours : un doute ne retient jamais une saisie.
//   voulue, à confirmer          ENVOYER de même, quoi que la fiche tenue porte (`aConfirmer`) : une saisie dont cette copie
//                                ne peut pas dire qu'elle est enregistrée. Un envoi perdu n'y change rien.
//   voulue = repère, sans doute  RIEN, et la valeur suivante du serveur est adoptée.
//   voulue = repère, un doute    RELIRE D'ABORD. Le serveur porte un envoi perdu : la valeur voulue part. Il porte le
//                                repère : rien. Il porte autre chose : un collègue a écrit, sa valeur est ADOPTÉE.
//   pas de frappe, `remise`      de même RELIRE D'ABORD : le repère était voulu quand la fiche a été fermée.
//   écriture du champ en route   une saisie part ; sinon ATTENDRE la réponse, qui dira s'il reste quelque chose à enregistrer.
const enCours = (state, k) => has(state.inflight, k) || has(state.ailleurs, k)
const repereDe = (state, k) => (has(state.doutes, k) ? state.doutes[k].origine : state.server?.[k])

function decision(state, k) {
  const voulue = has(state.draft, k)
  const saisie = voulue && !canonEq(state.draft[k], repereDe(state, k))
  if (enCours(state, k)) {
    // MAJEUR2 — un champ que cette fiche envoie n'est enregistré qu'à la réponse : l'ancienne valeur retapée entre-temps
    // reste à envoyer (l'envoi en vol, lui, écrira l'autre).
    if (saisie || (voulue && has(state.inflight, k))) return 'envoyer'
    return voulue ? 'attendre' : 'rien'
  }
  if (saisie || (voulue && state.aConfirmer?.includes(k))) return 'envoyer'
  return has(state.doutes, k) && (voulue || state.doutes[k].remise) ? 'relire' : 'rien'
}

// Saleté CANONIQUE : une clé du draft textuellement différente mais numériquement égale à son repère ('800' vs '800.00')
// n'est PAS sale — on n'envoie rien, mais l'AFFICHAGE garde toujours le texte tapé (SET_FIELD). Est sale ce qui part, et
// ce qui attend la réponse d'une écriture en route.
export function dirtyKeys(state) {
  return Object.keys(state.draft || {}).filter((k) => ['envoyer', 'attendre'].includes(decision(state, k)))
}
export const clesAEnvoyer = (state) => Object.keys(state.draft || {}).filter((k) => decision(state, k) === 'envoyer')
// Rien à envoyer, une relecture à faire.
export const aVerifier = (state) => Object.keys(state.doutes || {}).filter((k) => decision(state, k) === 'relire')

// `state.aConfirmer` — les champs dont la valeur voulue est une vraie saisie que la fiche tenue ne peut pas dire enregistrée :
// brouillon retrouvé dans la session et posé sur une fiche pas encore relue, ou saisie qu'une réponse plus ancienne que l'écran
// (`accueillir`, `ancienne`) semble porter. À enregistrer même égale à cette copie, jusqu'à ce qu'une lecture, ou la réponse
// d'une écriture de cette fiche, porte le champ.
//
// `state.doutes` — un envoi resté SANS RÉPONSE a peut-être été écrit. Par champ : `origine` = le repère (ci-dessus),
// `valeurs` = celles des envois perdus depuis, `remise` = le repère était voulu quand le brouillon a été rangé (il n'est
// alors plus dans le draft). Le repère ne part JAMAIS sans relire (`accueillir`) : un collègue a pu écrire entre-temps.
function douter(state, envoyees) {
  const doutes = { ...state.doutes }
  for (const [k, valeur] of Object.entries(envoyees)) {
    if (k === 'stage' || !TRACKED_KEYS.includes(k)) continue
    // Un envoi qui porte le repère même (valeur à confirmer, `aConfirmer`) ne laisse aucun doute : il n'a pas d'autre repère
    // que lui, et la valeur gardée avec ce doute passerait à la réouverture pour une remise, que la relecture abandonne.
    if (canonEq(valeur, repereDe(state, k))) continue
    const { valeurs = [], remise = false } = doutes[k] || {}
    doutes[k] = { origine: repereDe(state, k), valeurs: valeurs.some((x) => memeValeur(x, valeur)) ? valeurs : [...valeurs, valeur], remise }
  }
  return doutes
}
// Le serveur range un texte sans ses espaces de bord.
const memeValeur = (a, b) => canonEq(a, b) || canonEq(String(a ?? '').trim(), String(b ?? '').trim())

// Ce qui se garde en session : la seule saisie à enregistrer, et les doutes. Un envoi en route y compte déjà comme perdu
// (`enRoute`) : si la page est rechargée, sa réponse n'arrivera jamais. Hors rechargement, seul compte ainsi celui dont le
// champ a été remis à son repère pendant le vol, parti d'ici ou d'ailleurs : ce repère n'est écrit nulle part ailleurs, et la
// fiche rouverte sur une autre valeur du serveur le prendrait pour une saisie.
// Un repère ramené par la relecture (`state.ramenees`, cf. `accueillir`) sur une fiche qui attend encore un geste n'est pas
// une saisie : il se garde comme doute `remise`. L'ouverture suivante relira avant de le reproposer — d'ici là un collègue
// a pu écrire, et sa valeur resterait.
const rameneeSansGeste = (state, k) => state.restored && !state.touched && has(state.ramenees, k) && has(state.draft, k)
export const brouillonAGarder = (state) => Object.fromEntries(
  dirtyKeys(state).filter((k) => !rameneeSansGeste(state, k)).map((k) => [k, state.draft[k]]))
export function doutesAGarder(state, enRoute = false) {
  const comptes = Object.fromEntries(Object.entries({ ...state.ailleurs, ...state.inflight })
    .filter(([k]) => enRoute || (has(state.draft, k) && canonEq(state.draft[k], repereDe(state, k)))))
  const reste = (envois) => envois && Object.fromEntries(Object.entries(envois).filter(([k]) => !has(comptes, k)))
  const etat = { ...state, doutes: douter(state, comptes), inflight: reste(state.inflight), ailleurs: reste(state.ailleurs) }
  const remises = aVerifier(etat)
  const doutes = Object.fromEntries(Object.entries(etat.doutes || {}).map(([k, doute]) => [k, { ...doute, remise: remises.includes(k) }]))
  for (const k of Object.keys(etat.ramenees || {})) {
    if (rameneeSansGeste(etat, k)) doutes[k] = { origine: etat.draft[k], valeurs: [etat.ramenees[k]], remise: true }
  }
  return doutes
}

// La fiche rendue par le serveur, posée sur `avant`, l'état d'avant cette réponse. `encore` : une autre écriture du lead est en
// route, la réponse ne lève donc aucun doute. Sinon, pour un champ remis à l'origine après un envoi perdu : le serveur porte cet
// envoi (ou celui auquel il répond, `envoyees`), l'origine est à renvoyer ; il porte autre chose, sa valeur l'emporte.
// `ancienne` : la réponse d'une écriture partie d'ailleurs, peut-être rangée AVANT ce que la personne voyait en tapant. Elle rend
// la fiche d'alors et ne tranche que les champs que l'écriture portait : un brouillon retrouvé reste à confirmer, et une saisie
// reste une saisie même si cette fiche plus ancienne porte la même valeur (`aConfirmer`, jusqu'à une lecture).
function accueillir(avant, suivant, res, { encore = false, envoyees = null, ancienne = false } = {}) {
  if (!res) return suivant
  const sales = dirtyKeys(avant)
  const remises = aVerifier(suivant)
  const draft = { ...suivant.draft }
  const doutes = { ...suivant.doutes }
  const ramenees = { ...suivant.ramenees }
  let ramenee = false
  for (const k of encore ? [] : Object.keys(doutes)) {
    if (!has(res, k) || enCours(suivant, k)) continue
    const { origine, valeurs } = doutes[k]
    delete doutes[k]
    if (!remises.includes(k) || canonEq(res[k], origine)) continue
    if ((has(envoyees, k) && has(draft, k)) || valeurs.some((x) => memeValeur(x, res[k]))) {
      if (!has(draft, k) && !suivant.touched) ramenees[k] = res[k]   // ramené parce que le serveur portait cet envoi perdu
      draft[k] = has(draft, k) ? draft[k] : origine
      ramenee = true
    } else delete draft[k]
  }
  // Un champ remis à l'origine sans que rien ne soit parti n'est pas une saisie : une valeur plus récente du serveur l'emporte.
  for (const k of Object.keys(draft)) {
    if (has(avant.draft, k) && !sales.includes(k) && !has(avant.doutes, k) && has(res, k) && !canonEq(draft[k], res[k])) delete draft[k]
  }
  const tranche = (k) => has(ancienne ? envoyees : res, k)
  const tenues = ancienne ? clesAEnvoyer(avant).filter((k) => has(draft, k) && !tranche(k)) : []
  // R5A-N5b — ramenée sur une fiche ouverte sans geste, l'origine y attend un geste, comme tout brouillon retrouvé.
  return apaiser({
    ...suivant,
    draft,
    doutes,
    ramenees,
    aConfirmer: [...new Set([...(suivant.aConfirmer || []).filter((k) => encore || !tranche(k)), ...tenues])],
    restored: suivant.restored || (ramenee && !suivant.touched),
  })
}

// `fiche` a été lue après que le serveur a rangé `res` : sa date de modification est plus récente.
const lueApres = (fiche, res) => res?.date_modification != null && fiche?.date_modification != null
  && res.date_modification < fiche.date_modification

// Après une panne, plus rien à enregistrer : la fiche n'est plus en erreur ni en panne. (Un refus, lui, se lève par `REFUS_RESOLU`.)
function apaiser(state) {
  if (state.mode !== 'edit' || state.saveState !== 'error' || state.refused || state.ecartes || isDirty(state)) return state
  return { ...state, saveState: 'idle', saveError: null, panne: null }
}

export function isDirty(state) {
  return dirtyKeys(state).length > 0
}

// ALEA18 — signature de la charge qu'un flush enverrait (clés sales + valeurs
// du draft). Une charge refusée en 400 mémorise sa signature (`state.refused`) :
// l'autosave ne la renvoie JAMAIS tant que le brouillon n'a pas changé.
export function signatureCharge(state) {
  return JSON.stringify(
    dirtyKeys(state).sort().map((k) => [k, state.draft[k]]),
  )
}

// L5F-136 — les champs qui voyagent ENSEMBLE : une valeur n'a de sens qu'avec l'autre. Quand le serveur en refuse un,
// tout son groupe attend la correction ; les autres champs, eux, peuvent partir.
// Deux raisons d'être ici : la charge envoyée les lie (`toPayload`), ou une règle croisée du serveur les juge à deux.
export const CHAMPS_ENSEMBLE = [
  ['perdu', 'motif_perte'],                          // « perdu » exige un motif
  ['ete_differente', 'facture_ete'],                 // décocher « été différent » vide la facture d'été (`toPayload`)
  ['gps_lat', 'gps_lng'],                            // une position, ou son effacement (`effacer_gps`, posé par `toPayload`)
  ['heure_debut', 'heure_fin'],                      // une plage de 0 h est refusée
  ['contrat_electricite', 'option_tarifaire_bt'],    // le bi-horaire exige le contrat force motrice
  ['categorie_commerciale', 'reponses_categorie'],   // les questions permises dépendent de la catégorie
  ['dossier_subvention', 'dossier_subvention_le'],   // déposé, accordé ou refusé : la date est obligatoire
  // Une origine se choisit avec sa valeur ; partie seule, la valeur reçoit du serveur une origine que personne n'a choisie.
  ['niveau_statique_m', 'niveau_statique_source'],
  ['debit_forage_m3h', 'debit_forage_source'],
  ['besoin_eau_m3j', 'besoin_eau_source'],
  ['pompe_hmt_m', 'pompe_hmt_source'],
]

// Le champ et ceux qui voyagent avec lui.
const groupeDe = (cle) => CHAMPS_ENSEMBLE.find((g) => g.includes(cle)) || [cle]

// Le champ et son groupe portent-ils la même saisie dans ces deux brouillons ?
export const groupeInchange = (cle, avant, apres) => groupeDe(cle)
  .every((k) => JSON.stringify(avant?.[k]) === JSON.stringify(apres?.[k]))

// Ces clés d'une réponse de refus ne nomment aucun champ (`error` et `code` : la forme technique de l'erreur).
export const CLES_SANS_CHAMP = ['detail', 'non_field_errors', 'error', 'code']

// Le champ de la fiche qu'un nom d'erreur désigne. Un champ personnalisé est nommé par son code, inconnu de la fiche : c'est
// `custom_data` qui est en cause. Attribution fausse : `custom_data` attend à tort, le reste repart une fois de plus, pas davantage.
const champDe = (nom) => (TRACKED_KEYS.includes(nom) || CLES_SANS_CHAMP.includes(nom) ? nom : 'custom_data')

// Parmi les champs ENVOYÉS, ceux qu'un refus met en cause : nommés par le serveur, ou du groupe d'un champ nommé (il
// peut nommer celui qui MANQUAIT). Liste vide : le refus ne désigne aucun champ envoyé (`detail` seul…).
export function champsMisEnCause(reponse, envoyes) {
  if (!reponse || typeof reponse !== 'object' || Array.isArray(reponse)) return []
  const nommes = Object.keys(reponse).map(champDe)
  return envoyes.filter((k) => groupeDe(k).some((membre) => nommes.includes(membre)))
}

// L5F-137 — les champs MIS DE CÔTÉ après un refus (`state.ecartes`) : `valeurs` = la valeur refusée de chacun et celle de
// son groupe à ce moment-là, `erreurs` = { champ nommé: { brut, texte } }, `message` = le texte du dernier refus.
// Un champ mis de côté attend tant que ni lui ni son groupe n'a changé. La comparaison d'une saisie est STRICTE :
// « 33.5731100 » refusé puis corrigé en « 33.57311 » est une correction, même si le nombre est égal.
export function clesRetenues(state) {
  const { valeurs } = state.ecartes || {}
  if (!valeurs) return []
  const inchangee = (k) => has(valeurs, k) && (has(state.draft, k)
    ? JSON.stringify(state.draft[k]) === JSON.stringify(valeurs[k])
    : canonEq(getField(state, k), valeurs[k]))
  return dirtyKeys(state).filter((k) => groupeDe(k).every(inchangee))
}

// Les erreurs du serveur qui valent encore : celles d'un champ toujours mis de côté (ou de son groupe).
export function erreursRetenues(state) {
  const retenues = clesRetenues(state)
  return Object.fromEntries(Object.entries(state.ecartes?.erreurs || {})
    .filter(([nom]) => groupeDe(champDe(nom)).some((k) => retenues.includes(k))))
}

function mettreDeCote(state, { cles, erreurs }, message) {
  const valeurs = { ...state.ecartes?.valeurs }
  for (const k of cles.flatMap(groupeDe)) valeurs[k] = has(state.inflight, k) ? state.inflight[k] : getField(state, k)
  return { valeurs, erreurs: { ...erreursRetenues(state), ...erreurs }, message }
}

// Après un envoi réussi ou une saisie remise à sa valeur : s'il reste des champs mis de côté, la fiche reste en erreur et
// le message ne parle que d'eux ; sinon `propre` s'applique.
function apresRefus(state, propre) {
  if (!clesRetenues(state).length) return { ...state, ...propre, saveError: null, refused: null, ecartes: null }
  const erreurs = erreursRetenues(state)
  const noms = Object.keys(erreurs)
  const message = noms.length === Object.keys(state.ecartes.erreurs).length
    ? state.ecartes.message : erreurs[noms[0]]?.texte ?? state.ecartes.message
  return { ...state, saveState: 'error', saveError: message, refused: null, ecartes: { ...state.ecartes, erreurs, message } }
}

// Rien à renvoyer tout seul : la charge entière a été refusée telle quelle, ou il ne reste que des champs mis de côté.
export function chargeDejaRefusee(state) {
  const sales = dirtyKeys(state)
  if (!sales.length) return false
  return (!!state.refused && state.refused === signatureCharge(state)) || clesRetenues(state).length === sales.length
}

// L5F-140 — une PANNE (aucune réponse, ou une réponse qui n'est pas un refus de la saisie) se retente toute seule, de plus
// en plus rarement. `state.panne` = { echecs: échecs de suite, depuis: heure du dernier } ; un succès ou un refus l'efface.
// L5F-141 — `depuis: null` : le réseau vient de revenir, l'essai part sans attendre et les délais repartent du premier.
export const REPRISES_MS = [2000, 5000, 15000, 30000, 60000]

// Combien attendre avant l'envoi automatique : `delaiFrappe` après la dernière frappe et, en panne, jamais avant l'heure de
// l'essai suivant (taper ne la rapproche ni ne la repousse). Borné par le palier : une horloge reculée n'allonge rien.
export function delaiAvantEnvoi({ panne }, delaiFrappe, maintenant) {
  if (!panne) return delaiFrappe
  if (panne.depuis == null) return 0
  const palier = REPRISES_MS[Math.min(panne.echecs, REPRISES_MS.length) - 1]
  return Math.max(delaiFrappe, Math.min(palier, panne.depuis + palier - maintenant))
}

// VX249(b) — un champ « suggéré » : à la CRÉATION uniquement, une valeur par
// défaut VX93 (owner=moi, dernière ville) non encore touchée. Dérivé de l'état
// (pas d'état `touched` séparé) : dès que l'utilisateur édite, la clé entre
// dans `draft` et cesse d'être suggérée.
export function isSuggested(state, key) {
  return state.mode === 'create'
    && !has(state.draft, key)
    && !!(state.server && state.server[key])
}

/* ── Modèle de SECTION (round 5) ──────────────────────────────────────────────
   L'ORDRE DES SECTIONS NE BOUGE JAMAIS. C'est le verdict de la recherche
   design (Salesforce Path, HubSpot required-per-stage, et la littérature
   anti-réordonnancement : les menus adaptatifs d'Office 2000, Findlater &
   McGrenere, la mémoire spatiale chez NN/g) : un formulaire qui se réorganise
   selon le contexte détruit l'apprentissage moteur — on ne sait plus « où
   est » un champ, chaque ouverture est une relecture. L'intuition fondateur
   (« voir d'abord ce qui manque selon l'étape ») se livre donc autrement :
   un bandeau épinglé qui POINTE, et un repli automatique qui met de côté ce
   qui est fini. Jamais un déplacement.

   Ces trois tables sont PURES et vivent ici, avec `TRACKED_KEYS` dont elles
   sont le regroupement — les commentaires de section y étaient déjà, elles ne
   font que les rendre exécutables. Aucun import : le module reste testable en
   `node --test`. */

// Les champs éditables de chaque section du centre (regroupement de
// TRACKED_KEYS). `origine` en est absente : elle n'affiche que des données
// serveur, jamais un champ — et elle est déjà repliée par défaut.
// Segments professionnels : leur fiche porte la section « Professionnel »
// (donc l'ICE dans cette section) ; les autres types l'ont sous « Société ».
export const SEGMENTS_PRO = ['commercial', 'industriel']

export const SECTION_FIELDS = {
  contact: ['nom', 'prenom', 'societe', 'email', 'telephone', 'whatsapp',
    'adresse', 'ville', 'gps_lat', 'gps_lng'],
  // CAD149/CAD174 — `objectif_projet`/`decideur`/`devis_concurrents`
  // rejoignent le pipeline (questions de qualification commerciale, comme
  // priorité/tags), jamais l'énergie (elles ne chiffrent rien).
  pipeline: ['owner', 'canal', 'contact_preference', 'priorite',
    'langue_preferee', 'civilite', 'tags', 'motif_perte', 'relance_date',
    'type_installation', 'montant_estime', 'date_cloture_prevue',
    'objectif_projet', 'devis_concurrents',
    // CAD144 — le second interlocuteur (saisie libre, aucune automatisation).
    'contact_secondaire_nom', 'contact_secondaire_telephone',
    // CADV26 — vide = « pas encore posée ».
    'frein_principal', 'declencheur'],
  energie: ['facture_hiver', 'facture_ete', 'ete_differente',
    'conso_mensuelle_kwh', 'tranche_onee', 'raccordement', 'regularisation_8221',
    // CAD150 — captés par le site, désormais éditables (CHAMPS_SITE).
    'distributeur', 'bill_kwh'],
  // L4 — questionnaire d'appel (occupation + équipements piscine/VE/clim/
  // chauffe-eau). Les questions déjà couvertes par d'autres sections
  // (raccordement, factures) ne sont PAS dupliquées ici — voir la référence
  // d'ancrage dans SectionEquipements.
  equipements: ['occupation_jour', 'equip_piscine', 'equip_piscine_pompe_kw',
    'equip_voiture_electrique', 'equip_ve_km_semaine',
    'equip_clim', 'equip_clim_pieces', 'equip_chauffe_eau_electrique',
    'equip_chauffe_eau_kw', 'equip_chauffe_eau_creneau',
    'equip_ve_chargeur_kw', 'equip_ve_creneau',
    'equip_clim_kw',
    'equip_piscine_heures_jour',
    'equip_clim_creneau', 'equip_piscine_creneau',
    // CAD149/CAD174 — précise le « avez-vous OU prévoyez-vous » du véhicule
    // électrique juste au-dessus, jamais une question à part.
    'equip_ve_statut'],
  // CAD149/CAD174 — `pompage_heures_jour`/`pompe_alim_actuelle`/
  // `carburant_litres_mois` : promotions du sac `web_questionnaire` en
  // colonnes dédiées (vocabulaire déjà émis par le site, jamais inventé ici).
  // AGR415 — `decideur` est saisi dans le bloc « Règles & aides » du pompage
  // (le contrat `lead_pompage.json` le liste) : UNE section par champ.
  pompage: ['pompe_actuelle_cv', 'pompe_hmt_m', 'pompe_debit_m3h',
    'pompage_heures_jour', 'pompe_alim_actuelle', 'carburant_litres_mois',
    'source_eau', 'niveau_statique_m', 'niveau_statique_source',
    'profondeur_forage_m', 'debit_forage_m3h', 'debit_forage_source',
    'besoin_eau_m3j', 'besoin_eau_source', 'culture', 'surface_irriguee_ha',
    'irrigation_methode', 'region_agricole', 'pompe_actuelle_type',
    'pompe_actuelle_debit_m3h', 'butane_bouteilles_jour',
    'carburant_prix_unitaire_mad', 'depense_carburant_mad_mois', 'depense_electricite_pompe_mad_mois', 'depense_electricite_pompe_part_fixe_mad_mois',
    'mois_irrigation', 'jours_irrigation_semaine', 'mode_pompe', 'pompe_actuelle_kw',
    'pompe_actuelle_tension_v', 'pompe_actuelle_phases', 'distance_forage_champ_m', 'electricite_sur_place',
    'autorisation_prelevement', 'autorisation_numero', 'autorisation_debit_l_s',
    'autorisation_volume_m3_an', 'compteur_eau', 'projet_pompage',
    'deja_beneficiaire_fda', 'pompe_hmt_source', 'decideur'],
  // CAD149/CAD174 — `type_bien` REMPLACE l'idée d'un type de toit posable (`roof_type` n'existe plus côté fiche, QJR657)
  // posable (chemin fermé par la décision du 18/08/2026, voir
  // WEB_QUESTIONNAIRE_STRUCTURED_FIELDS plus bas) : le type de BIEN (villa/
  // appartement/immeuble/riad/ferme), pas le type de TOIT.
  toiture: ['type_toiture', 'surface_toiture_m2', 'orientation',
    'inclinaison_deg', 'ombrage', 'ombrage_notes', 'nb_etages',
    'structure_pref', 'structure_produit', 'taille_souhaitee_kwc',
    'batterie_souhaitee', 'type_bien'],
  visite: ['visite_prevue_le', 'visite_effectuee', 'visite_notes'],
  // CAD150 — la qualification captée par le site (CHAMPS_SITE hors énergie)
  // est éditable ici, avec sa provenance.
  // CIQ418 — `facility_type` (« Type de site (pro) ») est MASQUÉ de la fiche
  // (colonne morte) : la colonne reste, aucun champ ne la porte plus.
  divers: ['note', 'custom_data', 'ownership', 'financing_intent',
    'project_timeline', 'roof_age',
    'dossier_subvention', 'dossier_subvention_le'],
  // CIQ418 — « Professionnel » (lead commercial / industriel), contrat
  // `lead_pro.json`.
  pro: ['tension_raccordement', 'tension_source', 'compteur_puissance_kva',
    'puissance_max_appelee_kva', 'charge_moyenne_pct',
    'contrat_electricite', 'option_tarifaire_bt', 'puissance_souscrite_source', 'categorie_commerciale', 'reponses_categorie',
    'secteur_industriel', 'export_ue_declare', 'regime_equipes', 'jours_ouverture',
    'heure_debut', 'heure_fin', 'fermeture_mois', 'equipements_hors_horaires',
    'type_surface', 'surface_source',
    'groupe_electrogene', 'groupe_kva', 'groupe_litres_mois', 'groupe_depense_mad_mois',
    'pv_existant_kwc', 'cos_phi', 'cos_phi_source', 'releve_conso', 'tva_recuperable',
    'ice', 'rc', 'if_fiscal', 'adresse_siege', 'fonction_contact',
    'contact_secondaire_fonction', 'contact_secondaire_email', 'facture_tranche_declaree'],
}

// La section de TRAVAIL : on n'y touche jamais automatiquement. C'est là qu'on
// pilote l'affaire (étape, relance, montant) — la replier « parce qu'elle est
// remplie » reviendrait à ranger l'outil qu'on a en main.
export const SECTION_TRAVAIL = 'pipeline'

// Le « cœur » d'une section : le peu sans quoi elle n'est pas faite. Ce n'est
// PAS la liste de ses champs — remplir `ombrage_notes` ne rend pas une toiture
// renseignée. Une section sans cœur déclaré (visite, divers) se juge sur le
// VIDE : rien dedans = rien à voir pour l'instant.
const SECTION_COEUR = {
  contact: ['telephone', 'ville'],
  toiture: ['surface_toiture_m2', 'orientation', 'type_toiture'],
  // AGR403/AGR415 — repli quand aucune règle n'est servie (création) ; la
  // règle servie (`devis_auto.requis`) prime, voir sectionCoeurGroupes.
  pompage: ['pompe_hmt_m', 'pompe_debit_m3h'],
  visite: [],
  divers: [],
  // L4 — aucun champ n'est requis à lui seul (tous optionnels) : jugée sur le
  // vide, comme visite/divers.
  equipements: [],
}

// QJR601 — le cœur « énergie » n'est plus recopié d'apps/crm/devis_auto.py :
// il est LU dans la règle servie (`devis_auto.requis`, contrat
// devis_auto_pret.json) — des groupes « l'un des » (C&I : conso OU kWh du
// site, CAD166). Seuls les groupes dont un champ vit dans la section énergie
// comptent (en agricole, les champs requis sont dans « Pompage »).
export function sectionCoeurGroupes(state, id) {
  const requis = state?.server?.devis_auto?.requis
  if (id === 'pompage' && Array.isArray(requis)) {
    // AGR415 — en agricole, la règle servie (AGR403) vit dans « Pompage ».
    const champsPompage = SECTION_FIELDS.pompage
    const groupes = requis.filter((g) => Array.isArray(g) && g.some((k) => champsPompage.includes(k)))
    if (groupes.length) return groupes
  }
  if (id !== 'energie') return (SECTION_COEUR[id] ?? []).map((k) => [k])
  const champs = SECTION_FIELDS.energie
  if (!Array.isArray(requis)) return []
  return requis.filter((g) => Array.isArray(g) && g.some((k) => champs.includes(k)))
}

export function sectionCoeurKeys(state, id) {
  return sectionCoeurGroupes(state, id).flat()
}

// Même sémantique du vide que le serveur (`not lead.facture_hiver`) : un
// montant à 0 n'est PAS renseigné.
function rempliCommeServeur(v) {
  if (isEmpty(v)) return false
  if (typeof v === 'boolean') return v
  return !(isNumericLike(v) && Number(v) === 0)
}

export function sectionEstVide(state, id) {
  return (SECTION_FIELDS[id] ?? []).every((k) => isEmpty(getField(state, k)))
}

/**
 * sectionAutoRepliee — cette section doit-elle s'ouvrir REPLIÉE ?
 *
 * Uniquement consultée AU MONTAGE (SectionsPane) : replier une section pendant
 * que l'utilisatrice travaille dedans serait le pire des deux mondes — la
 * stabilité est la règle d'or, l'automatisme n'a droit qu'à l'instant zéro.
 *
 * @param {object} state        état du moteur (draft ∪ serveur)
 * @param {string} id           id de section du registre
 * @param {{porteUnManquant?: boolean}} ctx  la section est pointée par le bandeau
 * @returns {boolean}
 */
export function sectionAutoRepliee(state, id, { porteUnManquant = false } = {}) {
  // (0) la zone de travail ne se replie jamais toute seule.
  if (id === SECTION_TRAVAIL) return false
  // (0 bis) une section que le bandeau montre du doigt reste OUVERTE : la
  // replier serait se contredire dans le même écran.
  if (porteUnManquant) return false
  const coeur = sectionCoeurGroupes(state, id)
  // (a) son cœur est complet — il n'y a plus rien à y faire pour l'instant.
  // Énergie (QJR601) : chaque groupe « l'un des » servi a un champ rempli,
  // avec le vide du serveur (0 = manquant).
  if (coeur.length) {
    const rempli = id === 'energie' ? rempliCommeServeur : (v) => !isEmpty(v)
    return coeur.every((g) => g.some((k) => rempli(getField(state, k))))
  }
  // (b) pas de cœur déclaré : elle se replie si elle est VIDE.
  return sectionEstVide(state, id)
}

// ── Transformation de charge utile (PATCH partiel / création) ────────────────
// Miroir du transform de LeadForm.handleSubmit : '' | undefined → null, les
// booléens passent tels quels, et l'été suit l'hiver quand `ete_differente`
// est faux. `subset` = clés dirty (flush) OU tous les champs (création).
export function toPayload(subset) {
  const nullable = (v) => (v === '' || v === undefined ? null : v)
  const out = {}
  for (const [k, v] of Object.entries(subset)) {
    out[k] = typeof v === 'boolean' ? v : nullable(v)
  }
  if (has(out, 'ete_differente') && out.ete_differente === false) {
    out.facture_ete = null
  }
  // 08/09/2026 — vider un champ GPS est un geste EXPLICITE de l'utilisateur :
  // le flag laisse passer la garde serveur du 24/08 (qui continue de
  // protéger le GPS contre les imports/scripts/webhooks).
  if ((has(out, 'gps_lat') && out.gps_lat === null)
    || (has(out, 'gps_lng') && out.gps_lng === null)) {
    out.effacer_gps = true
  }
  return out
}

// Ces colonnes texte ont une valeur vide mais pas de `null` : en envoyer un ferait refuser la création entière.
const OMIS_SI_VIDES = ['lien_maps', 'ville_reference']

// La charge de CRÉATION : tous les champs de la fiche. `effacer_gps` n'y a pas de sens (aucun GPS n'existe encore).
export function chargeCreation(state) {
  const out = toPayload(currentFields(state))
  delete out.effacer_gps
  for (const k of OMIS_SI_VIDES) if (out[k] === null) delete out[k]
  return out
}

// ── Défauts de création (port 1:1 de buildInitialFields(null, uid)) ──────────
// Pur : la lecture localStorage de la dernière ville (VX93) est faite par le
// hook et passée en argument (`lastVille`).
export function buildCreateDefaults({ currentUserId = null, lastVille = '' } = {}) {
  return {
    nom: '', prenom: '', societe: '', email: '', telephone: '', whatsapp: '',
    adresse: '', ville: lastVille || '', gps_lat: '', gps_lng: '',
    lien_maps: '', ville_reference: '', ne_plus_contacter: false,
    stage: 'NEW',
    owner: currentUserId != null ? String(currentUserId) : '',
    canal: DEFAULT_CANAL,
    contact_preference: '',
    priorite: 'normale', langue_preferee: '', tags: '', motif_perte: '',
    // CAD65 — civilité inconnue à la création (⇒ null serveur, salutation neutre).
    civilite: '',
    perdu: false, relance_date: '', type_installation: '',
    montant_estime: '', date_cloture_prevue: '',
    facture_hiver: '', facture_ete: '', ete_differente: false,
    conso_mensuelle_kwh: '', tranche_onee: '', raccordement: '',
    regularisation_8221: false,
    // L4 — tri-état : '' (⇒ null serveur) = question pas encore posée, JAMAIS
    // false par défaut (false = « Non » répondu, une affirmation qu'on ne
    // fait pas tant que le commercial n'a rien demandé).
    occupation_jour: '',
    equip_piscine: '', equip_piscine_pompe_kw: '',
    equip_voiture_electrique: '', equip_ve_km_semaine: '',
    equip_clim: '', equip_clim_pieces: '',
    equip_chauffe_eau_electrique: '',
    // L-FRONT lot 4 — grandeurs/créneaux du contrat estimation_conso : aucune
    // valeur préremplie (zéro chiffre inventé).
    equip_chauffe_eau_kw: '', equip_chauffe_eau_creneau: '',
    equip_ve_chargeur_kw: '', equip_ve_creneau: '',
    equip_clim_kw: '',
    equip_piscine_heures_jour: '',
    // L-FRONT lot 5 — créneaux clim/piscine (contrat L-BACK2, 24/08).
    equip_clim_creneau: '', equip_piscine_creneau: '',
    pompe_actuelle_cv: '', pompe_hmt_m: '', pompe_debit_m3h: '',
    source_eau: '', niveau_statique_m: '', niveau_statique_source: '',
    profondeur_forage_m: '', debit_forage_m3h: '', debit_forage_source: '',
    besoin_eau_m3j: '', besoin_eau_source: '', culture: '', surface_irriguee_ha: '',
    irrigation_methode: '', region_agricole: '', pompe_actuelle_type: '',
    pompe_actuelle_debit_m3h: '', butane_bouteilles_jour: '',
    carburant_prix_unitaire_mad: '', depense_carburant_mad_mois: '', depense_electricite_pompe_mad_mois: '', depense_electricite_pompe_part_fixe_mad_mois: '',
    mois_irrigation: '', jours_irrigation_semaine: '', mode_pompe: '', pompe_actuelle_kw: '',
    pompe_actuelle_tension_v: '', pompe_actuelle_phases: '', distance_forage_champ_m: '', electricite_sur_place: '',
    autorisation_prelevement: '', autorisation_numero: '', autorisation_debit_l_s: '',
    autorisation_volume_m3_an: '', compteur_eau: '', projet_pompage: '',
    deja_beneficiaire_fda: '', pompe_hmt_source: '',
    type_toiture: '', surface_toiture_m2: '', orientation: '', inclinaison_deg: '',
    ombrage: '', ombrage_notes: '', nb_etages: '', structure_pref: '', structure_produit: null,
    taille_souhaitee_kwc: '', batterie_souhaitee: '',
    visite_prevue_le: '', visite_effectuee: false, visite_notes: '',
    note: '', custom_data: {},
    // CAD144 — contact secondaire : vide à la création (⇒ null serveur).
    contact_secondaire_nom: '', contact_secondaire_telephone: '',
    frein_principal: '', declencheur: '',
    // CAD150 — champs captés par le site : vides à la création manuelle.
    distributeur: '', bill_kwh: '', ownership: '', financing_intent: '',
    project_timeline: '', facility_type: '', roof_age: '',
    dossier_subvention: '', dossier_subvention_le: '',
  }
}

// ── initState — construit l'état ENTIER d'un lead (utilisé par LOAD_LEAD) ─────
// `restoredDraft` (optionnel) = brouillon orphelin retrouvé en sessionStorage
// ({ draft, note }) restauré avec le chip « Brouillon restauré ».
export function initState({
  lead = null,
  mode = lead ? 'edit' : 'create',
  currentUserId = null,
  lastVille = '',
  restoredDraft = null,
  ailleurs = null,
  verifiee = false,
  doutes = {},
} = {}) {
  const server = mode === 'create'
    ? buildCreateDefaults({ currentUserId, lastVille })
    : (lead || {})
  // L'origine remise après un envoi perdu n'est pas une saisie à reprendre : elle attend la relecture (`doutes`).
  const draft = Object.fromEntries(Object.entries(restoredDraft?.draft || {})
    .filter(([k, v]) => !has(doutes, k) || has(ailleurs, k) || !canonEq(v, doutes[k].origine)))
  const restored = Object.keys(draft).length > 0
  const etat = {
    leadId: lead && lead.id != null ? lead.id : null,
    mode,
    server,
    // draft SPARSE : uniquement les clés touchées.
    draft,
    inflight: null,          // { clé: valeur } envoyée, en attente | null
    ailleurs,                // { clé: valeur } qu'une autre fenêtre du même lead est en train d'enregistrer | null
    // cf. `douter`. Une valeur retrouvée égale au repère de son doute (gardée parce qu'une écriture du champ est en route) est
    // une remise : elle se relit, elle ne se confirme pas.
    aConfirmer: Object.keys(draft).filter((k) => !has(doutes, k) || !canonEq(draft[k], doutes[k].origine)),
    doutes: Object.fromEntries(Object.entries(doutes).map(([k, doute]) => (
      [k, { ...doute, remise: doute.remise || (has(restoredDraft?.draft, k) && !has(draft, k)) }]))),   // cf. `douter`
    ramenees: {},            // { clé: valeur que le serveur portait } — repères ramenés par la relecture, cf. `brouillonAGarder`
    saveState: 'idle',       // 'idle' | 'saving' | 'saved' | 'error'
    saveError: null,
    refused: null,           // ALEA18 — signature de la charge refusée en 400 | null
    ecartes: null,           // L5F-137 — champs mis de côté après un refus (cf. clesRetenues) | null
    panne: null,             // L5F-140 — essais ratés de suite (cf. delaiAvantEnvoi) | null
    stale: null,             // { theirs, at } | null (garde VX243c, keyée)
    nonRelue: false,         // MAJEUR2 — la dernière relecture de la fiche a échoué : l'écran le dit
    restored,                // chip « Brouillon restauré »
    // R5A-N5b — vrai dès le PREMIER geste de l'utilisateur sur cette fiche (saisie, ou « OK » du chip). Un brouillon restauré
    // de la session (sessionStorage) n'est jamais ENVOYÉ tout seul avant : ouvrir une fiche n'écrit rien sans geste.
    touched: false,
    composer: { note: restoredDraft && restoredDraft.note ? restoredDraft.note : '', file: null },
    wa: { selected: [], langue: (lead && lead.langue_preferee) || 'fr', preview: null },
    bill: { editing: false, hiver: '', ete: '', error: null },
  }
  // `verifiee` : la fiche que la page vient de lire vaut une relecture.
  return verifiee ? accueillir(etat, etat, server) : etat
}

// ── ERR-QAH-CRM-HISTORIQUE-VIDE-RELANCE — clés du GET détail seulement ─────
// Le PATCH (autosave d'un champ : « Relance le », responsable…) répond avec le
// sérialiseur d'ÉCRITURE, qui n'embarque NI `chatter_recent` NI `devis[]`
// (LW30 : RETRIEVE seulement). Remplacer `server` tel quel VIDAIT donc le
// panneau « Historique » (« Aucune activité pour le moment. ») jusqu'au
// rechargement. Une clé ABSENTE de la réponse est conservée ; une clé
// PRÉSENTE (même vide) fait foi — le serveur reste la seule vérité.
// MAJEUR2 — les blocs CALCULÉS du détail (conception/calepinage, bandeaux, entrées) sont gardés de même, puis
// relus au serveur après l'enregistrement (useLeadDraft.flush).
export const CLES_DETAIL_CALCULEES = [
  'conception', 'provenance_site', 'reponses_meta', 'entrees_pompage', 'identite_entreprise', 'entrees_ci',
  'indicateurs_internes', 'incoherence_segment', 'segment_suggere',
]
export const CLES_EMBARQUEES_RETRIEVE = ['chatter_recent', 'devis', ...CLES_DETAIL_CALCULEES]

export function fusionnerServeur(server, res) {
  if (!res) return server
  if (!server || typeof server !== 'object') return res
  let fusion = res
  for (const cle of CLES_EMBARQUEES_RETRIEVE) {
    if (!(cle in res) && cle in server) {
      if (fusion === res) fusion = { ...res }
      fusion[cle] = server[cle]
    }
  }
  return fusion
}

// ── applyFlushSuccess — la garde de navigation + « typed-during-flight » ─────
// Extrait pour être testable directement. `res` = lead renvoyé par le PATCH.
export function applyFlushSuccess(state, res, encore = false) {
  // Garde de navigation : une réponse pour un AUTRE lead est JETÉE — elle ne
  // peut pas corrompre le lead courant (course refreshLead/quickChangeStage,
  // recon 01 §6.3).
  if (res && res.id != null && state.leadId != null && res.id !== state.leadId) {
    return state
  }
  const inflight = state.inflight || {}
  const draft = { ...state.draft }
  for (const k of Object.keys(inflight)) {
    // « typed-during-flight » : une frappe DURANT le vol (draft[k] a changé)
    // reste dirty et repart au prochain flush. Sinon la clé est nettoyée et le
    // champ lit désormais la valeur (canonisée) du serveur.
    if (draft[k] === inflight[k]) delete draft[k]
  }
  return apresRefus(accueillir(state, {
    ...state,
    server: fusionnerServeur(state.server, res),
    draft,
    inflight: null,
    panne: null,
    restored: false,
    touched: true,
  }, res, { encore, envoyees: inflight }), { saveState: 'saved' })
}

// ── Le réducteur PUR ─────────────────────────────────────────────────────────
export function reducer(state, action) {
  switch (action.type) {
    // Remplacement ATOMIQUE de l'état entier (navigation J/K/◀▶, ouverture,
    // reset « créer un autre »). Rien ne survit d'un lead à l'autre.
    case 'LOAD_LEAD':
      return initState(action.payload || {})

    // MAJEUR2 — retour sur une fiche dont une écriture est encore attendue : SON état revient tel quel (saisie, envoi en
    // vol, statut) ; ce qui n'est pas de la saisie repart à neuf, comme à toute ouverture.
    case 'REPRENDRE': {
      const { etat } = action
      const { wa, bill, stale, nonRelue } = initState({ lead: etat.server, mode: 'edit' })
      return { ...etat, wa, bill, stale, nonRelue }
    }

    // MAJEUR2 — « Abandonner » : la saisie de cette fiche est jetée, rien ne reste à envoyer.
    case 'ABANDONNER':
      return { ...state, draft: {}, doutes: {}, inflight: null, saveState: 'idle', saveError: null, refused: null, ecartes: null, panne: null, restored: false }

    case 'SET_FIELD': {
      const { key, value } = action
      // `stage` n'entre JAMAIS dans le draft : c'est une action du StageControl
      // (flush-puis-PATCH dédié). Le bug LW2 (« blanchiment » d'édition) est
      // impossible ici par construction.
      if (key === 'stage') return state
      const draft = { ...state.draft }
      // TOUJOURS stocker le texte tapé (critique Fable #1) : supprimer la clé
      // quand canonEq(value, server) faisait REVENIR le texte serveur sous le
      // curseur (le backend sérialise les décimaux en CHAÎNES « 800.00 » —
      // taper « 800 » redevenait « 800.00 », effacer « .00 » était impossible,
      // « 30. » en route vers 30.5 mangeait le point). Le « phantom dirty »
      // reste tué : la SALETÉ est canonique (cf. dirtyKeys), jamais l'affichage.
      // À la création, un rattachement ne vaut que pour la ville qu'il accompagnait (en édition, le serveur l'efface).
      if (state.mode === 'create' && key === 'ville' && !canonEq(value, getField(state, 'ville')) && getField(state, 'ville_reference')) {
        draft.ville_reference = ''
      }
      draft[key] = value
      // Une frappe après une confirmation « ✓ Enregistré » remet le chip global
      // à « idle » ; on ne dégrade jamais 'saving'/'error' ici.
      const saveState = state.saveState === 'saved' ? 'idle' : state.saveState
      // Une frappe remplace le brouillon retrouvé, et ce que l'on voulait après un envoi perdu. Elle se juge contre la valeur
      // enregistrée que la fiche tient MAINTENANT (cf. `decision`) : le repère d'un doute plus ancien ne vaut plus pour elle.
      const aConfirmer = (state.aConfirmer || []).filter((k) => k !== key)
      const doutes = has(state.doutes, key)
        ? { ...state.doutes, [key]: { ...state.doutes[key], origine: state.server?.[key], remise: false } }
        : state.doutes
      return apaiser({ ...state, draft, saveState, aConfirmer, doutes, touched: true })
    }

    case 'FLUSH_START': {
      const keys = action.keys && action.keys.length ? action.keys : dirtyKeys(state)
      const inflight = {}
      for (const k of keys) inflight[k] = state.draft[k]
      return { ...state, inflight, saveState: 'saving', saveError: null }
    }

    case 'FLUSH_SUCCESS':
      return applyFlushSuccess(state, action.res, action.encore)

    case 'FLUSH_ERROR': {
      const inflight = state.inflight || {}
      // `inflight` retourne dans `draft` SANS écraser une frappe-en-vol : rien
      // n'est jamais perdu, le champ reste éditable.
      const draft = { ...inflight, ...state.draft }
      return apaiser({
        ...state,
        draft,
        inflight: null,
        saveState: 'error',
        saveError: action.error || "Échec d'enregistrement",
        refused: action.refused ?? null,
        panne: action.panneA == null ? null : { echecs: (state.panne?.echecs ?? 0) + 1, depuis: action.panneA },
        ecartes: action.ecartes ? mettreDeCote(state, action.ecartes, action.error) : state.ecartes ?? null,
        doutes: action.perdue ? douter(state, inflight) : state.doutes,
      })
    }

    // Écriture PONCTUELLE (changement d'étape, facture inline, refresh) : met à
    // jour la vérité serveur SANS toucher au draft — les éditions non sauvées
    // sont préservées (ne peut plus « blanchir » une édition, tue P1#1).
    case 'SET_SERVER': {
      const { res } = action
      if (res && res.id != null && state.leadId != null && res.id !== state.leadId) return state
      const server = fusionnerServeur(state.server, res)
      if (action.provisoire) return accueillir(state, { ...state, server }, res, { encore: true })   // lue pendant un envoi : ne confirme rien
      return accueillir(state, { ...state, server }, res, { encore: action.encore })
    }

    // Une autre fenêtre du même lead (la fiche fermée avant la réponse) enregistre `valeurs`…
    // Un champ de ce brouillon remis à l'origine n'est pas une saisie : l'écriture qui part est le dernier geste. Sauf si elle porte
    // cette origine même, encore à vérifier ici : refusée, elle resterait à demander.
    case 'AILLEURS': {
      const sales = dirtyKeys(state)
      const demandee = (k) => sales.includes(k) || (has(state.doutes, k) && memeValeur(state.draft[k], action.valeurs[k]))
      const draft = Object.fromEntries(Object.entries(state.draft).filter(([k]) => !has(action.valeurs, k) || demandee(k)))
      return { ...state, draft, ailleurs: action.valeurs }
    }
    // … et le serveur a répondu ; `reste` = ce que les autres écritures encore en route portent. Enregistré : ce que ce brouillon
    // demandait à l'identique est fait, le reste se juge contre la fiche rendue. Échec (`res` absent) : le brouillon reste entier ;
    // réponse `perdue`, l'envoi a pu être écrit quand même.
    case 'AILLEURS_FINI': {
      const { res, valeurs } = action
      const ailleurs = action.reste ?? null
      if (!res) return apaiser({ ...state, ailleurs, doutes: action.perdue ? douter(state, valeurs) : state.doutes })
      // Tapée ici, et une autre écriture du champ suit ou a déjà répondu : elle remplace celle-ci, la saisie reste à enregistrer.
      const remplacee = (k) => has(ailleurs, k) || (action.depassee && has(res, k) && !memeValeur(res[k], valeurs[k]))
      const fait = (k) => has(valeurs, k) && JSON.stringify(state.draft[k]) === JSON.stringify(valeurs[k])
        && !(remplacee(k) && !state.aConfirmer?.includes(k))
      // Rangée AVANT la fiche tenue (`date_modification`) : cette fiche a été lue après l'écriture, c'est elle qui dit ce que le
      // serveur porte. La réponse ne la remplace pas, et un doute se juge contre elle — jamais contre une fiche plus ancienne.
      const vue = lueApres(state.server, res) ? state.server : res
      const suivant = accueillir(state, {
        ...state,
        ailleurs,
        server: vue === res ? fusionnerServeur(state.server, res) : state.server,
        draft: Object.fromEntries(Object.entries(state.draft).filter(([k]) => !fait(k))),
      }, vue, { encore: action.encore, envoyees: valeurs, ancienne: true })
      return { ...suivant, restored: suivant.restored && isDirty(suivant) }
    }

    // MAJEUR2 — issue d'une relecture, pour CE lead seulement (même garde que SET_SERVER).
    case 'RELECTURE':
      return action.id === state.leadId ? { ...state, nonRelue: action.echec } : state

    case 'SET_STALE':
      return { ...state, stale: { theirs: action.theirs ?? null, at: action.at ?? null } }
    case 'CLEAR_STALE':
      return { ...state, stale: null }

    case 'CLEAR_RESTORED':
      return { ...state, restored: false }
    // R44-4 — la saisie refusée est revenue à la valeur enregistrée : plus rien à envoyer, l'erreur tombe.
    case 'REFUS_RESOLU':
      if (state.saveState !== 'error') return state
      return apresRefus(state, { saveState: 'idle' })

    // L5F-141 — le navigateur annonce le retour du réseau : sans panne en cours, rien ne change.
    case 'RESEAU_REVENU':
      return state.panne ? { ...state, panne: { echecs: 0, depuis: null } } : state

    // « Réessayer » : les champs mis de côté repartent avec le reste.
    case 'OUBLIER_ECARTES':
      return { ...state, ecartes: null }

    case 'SET_COMPOSER':
      return { ...state, composer: { ...state.composer, ...(action.patch || {}) } }
    case 'RESET_COMPOSER':
      return { ...state, composer: { note: '', file: null } }

    case 'WA_TOGGLE': {
      const set = new Set(state.wa.selected)
      if (set.has(action.id)) set.delete(action.id)
      else set.add(action.id)
      return { ...state, wa: { ...state.wa, selected: [...set] } }
    }
    case 'WA_LANGUE':
      return { ...state, wa: { ...state.wa, langue: action.langue } }
    case 'WA_PREVIEW':
      return { ...state, wa: { ...state.wa, preview: action.preview } }
    case 'WA_RESET':
      return { ...state, wa: { ...state.wa, selected: [], preview: null } }

    case 'BILL_START':
      return { ...state, bill: { editing: true, hiver: action.hiver ?? '', ete: action.ete ?? '', error: null } }
    case 'BILL_CANCEL':
      return { ...state, bill: { editing: false, hiver: '', ete: '', error: null } }
    case 'BILL_SET':
      return { ...state, bill: { ...state.bill, ...(action.patch || {}), error: null } }
    case 'BILL_ERROR':
      return { ...state, bill: { ...state.bill, error: action.error } }

    case 'SET_SAVE_STATE':
      return { ...state, saveState: action.saveState, saveError: action.error ?? null }

    default:
      return state
  }
}

export default reducer

// Champs d'origine web (taqinor.ma) en LECTURE SEULE — capturés par le site,
// jamais édités dans la fiche. Vit ICI (module logique pur) et non dans
// SectionDivers.jsx : exporter une constante depuis un fichier de composants
// casse la règle react-refresh/only-export-components du lint CI.
export const WEB_ORIGIN_FIELDS = [
  'bill_range_bucket', 'roi_band', 'utm_source', 'utm_medium', 'utm_campaign', 'fbclid',
]

// DÉCISION FONDATEUR 2026-08-18 — « toutes les questions et les détails
// doivent atteindre l'ERP » : colonnes structurées du questionnaire web
// (QK1/QW2/QW3), en LECTURE SEULE — capturées par le site, jamais éditées
// dans la fiche. Les libellés/le rendu vivent dans SectionWebQuestionnaire (sections/SectionDivers.jsx)
// ; cette liste sert ICI à décider si la section a quelque chose à montrer
// (SectionsPane), même patron que WEB_ORIGIN_FIELDS ci-dessus.
export const WEB_QUESTIONNAIRE_STRUCTURED_FIELDS = [
  'distributeur', 'roof_age', 'ownership', 'project_timeline', 'financing_intent',
  'futures_charges', 'facility_type', 'site_count', 'visit_window_part',
  'visit_window_week', 'client_ref', 'phone_is_foreign', 'page',
  'whatsapp_opt_in', 'consent_timestamp', 'utm_content', 'utm_term',
  'bill_kwh',
]

// ── CAD150/CAD159 — les champs CAPTÉS PAR LE SITE, toujours éditables ────────
// Décision fondateur du 21/09/2026 : ces champs se SAISISSENT sur la fiche
// (un lead Meta, un walk-in ou un appel entrant ne les a jamais reçus du
// site), mais une valeur venue du site n'est jamais écrasée SANS UN GESTE
// EXPLICITE : elle s'affiche « à confirmer », avec sa provenance (« saisie
// sur le site le … », servie par le serveur — `provenance_site`, contrat
// `lead_provenance_site`), et ne devient modifiable qu'après « Modifier ».
// Miroir de `crm.Lead.CHAMPS_SITE` (apps/crm/models.py).
// source-choix: crm.Lead.CHAMPS_SITE
export const CHAMPS_SITE = [
  'distributeur', 'roof_age', 'ownership', 'project_timeline',
  'financing_intent', 'facility_type', 'bill_kwh',
]

/**
 * etatChampSite — la provenance d'un champ capté par le site, et s'il doit
 * s'afficher « à confirmer » (verrouillé derrière un geste explicite).
 * Pur : lit seulement l'état du moteur.
 *
 * « À confirmer » = une provenance SITE existe, n'a pas été écrasée depuis
 * par un humain, le champ porte une valeur, et rien n'est en cours de frappe.
 * @returns {{provenance: object|null, aConfirmer: boolean}}
 */
export function etatChampSite(state, champ) {
  const provenance = (state.server && state.server.provenance_site
    && state.server.provenance_site[champ]) || null
  const aConfirmer = !!provenance
    && !provenance.ecrasee
    && !isEmpty(getField(state, champ))
    && !has(state.draft, champ)
  return { provenance, aConfirmer }
}

/**
 * CAD159 — [TRANCHÉ 21/09/2026] les champs du site encore à DEMANDER : ceux
 * de `champs` qui sont VIDES. Un champ déjà renseigné (par le site ou à la
 * main) n'y figure JAMAIS — la question n'est pas reposée, la valeur revient
 * « à confirmer » (`etatChampSite`). Même règle que `champs_a_poser` du
 * panneau d'appel côté serveur (`apps/crm/panneau_appel.py`). Pur.
 */
export function champsSiteAPoser(state, champs = CHAMPS_SITE) {
  return champs.filter((champ) => isEmpty(getField(state, champ)))
}

// ── CAD158 — la facture est enregistrée AU MOIS ──────────────────────────────
// Décision fondateur du 21/09/2026 (Q24) : une facture bimestrielle est
// ramenée au mois AU MOMENT DE LA SAISIE, aucun champ « périodicité » n'est
// stocké. Miroir EXACT de `crm.Lead.PERIODICITES_FACTURE` et de
// `apps/crm/services.facture_au_mois` (arrondi au centime, moitié vers le
// haut) — les deux côtés affirment le même exemple, contrat
// `lead_facture_periodicite.json`.
export const PERIODICITES_FACTURE = { mensuelle: 1, bimestrielle: 2 }

/** Montant MENSUEL (chaîne à 2 décimales) d'une facture déclarée sur
 *  `periodicite` ; '' pour une saisie vide ou illisible (rien n'est inventé). */
export function factureAuMois(montant, periodicite) {
  if (montant === '' || montant === null || montant === undefined) return ''
  const n = Number(String(montant).replace(',', '.'))
  const mois = PERIODICITES_FACTURE[periodicite]
  if (!Number.isFinite(n) || !mois) return ''
  return (Math.round((n * 100) / mois) / 100).toFixed(2)
}

// Une valeur « vide » au sens de cette section : '' / null / undefined / []
// / {} ne comptent jamais comme une réponse — RÈGLE DURE, jamais de « 0 » par
// défaut ni de placeholder pour ce qui n'a pas été répondu. Exportée : sert
// aussi bien ici (hasWebQuestionnaireData) que dans le composant de rendu,
// pour filtrer paire par paire web_questionnaire/web_estimate.
export function estValeurWebRenseignee(v) {
  if (v === undefined || v === null || v === '') return false
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'object') return Object.keys(v).length > 0
  return true
}

// La section « Réponses du questionnaire web » (SectionsPane) s'affiche si le
// JSON complet du questionnaire, l'estimation montrée au visiteur, OU l'une
// des colonnes structurées ci-dessus est non vide. Pure, testable en
// `node --test` — mêmes garanties que le calcul de hasWebOrigin.
export function hasWebQuestionnaireData(server) {
  const s = server || {}
  if (estValeurWebRenseignee(s.web_questionnaire)) return true
  if (estValeurWebRenseignee(s.web_estimate)) return true
  return WEB_QUESTIONNAIRE_STRUCTURED_FIELDS.some((k) => estValeurWebRenseignee(s[k]))
}
