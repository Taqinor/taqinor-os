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
// miroir sessionStorage, version lue et refus 409) au-dessus de ce réducteur.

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

export function dirtyKeys(state) {
  // Saleté CANONIQUE : une clé du draft textuellement différente mais
  // numériquement égale au serveur ('800' vs '800.00') n'est PAS sale — on
  // n'envoie rien, mais l'AFFICHAGE garde toujours le texte tapé (SET_FIELD).
  // MAJEUR2 — un champ en cours d'envoi n'est enregistré qu'à la réponse : retaper l'ancienne valeur entre-temps reste
  // à envoyer (l'envoi en vol, lui, écrira l'autre).
  // L5F-280 — de même pour un champ parti SANS réponse (`envoye`) : on ignore s'il a été écrit.
  const server = state.server || {}
  return Object.keys(state.draft || {})
    .filter((k) => has(state.inflight, k) || has(state.envoye, k) || !canonEq(state.draft[k], server[k]))
}

export function isDirty(state) {
  return dirtyKeys(state).length > 0
}

// L5F-136 — les champs qui voyagent ENSEMBLE : une valeur n'a de sens qu'avec l'autre. Quand le serveur en refuse un
// (400, 409 de règle) ou qu'un des deux a changé ailleurs (409 de version), tout le groupe attend ; les autres champs
// partent. Relue contre `LeadSerializer.validate` (`apps/crm/serializers_lead.py`, `fiche_ecritures.py`,
// `provenances_pompage.py`) ; deux groupes ne tiennent qu'à la charge envoyée (`toPayload`).
export const CHAMPS_ENSEMBLE = [
  ['perdu', 'motif_perte'],                          // « perdu » exige un motif (409 sur `motif_perte`)
  ['ete_differente', 'facture_ete'],                 // décocher « été différent » vide la facture d'été (`toPayload`)
  ['gps_lat', 'gps_lng'],                            // une position, ou son effacement (`effacer_gps`, `toPayload`)
  ['heure_debut', 'heure_fin'],                      // une plage de 0 h est refusée
  ['contrat_electricite', 'option_tarifaire_bt'],    // le bi-horaire exige le contrat force motrice
  ['categorie_commerciale', 'reponses_categorie'],   // les questions permises dépendent de la catégorie
  ['dossier_subvention', 'dossier_subvention_le'],   // déposé, accordé ou refusé : la date est obligatoire
  // Une origine se choisit avec sa valeur : le serveur refuse l'une par l'autre (colonne `_source`).
  ['niveau_statique_m', 'niveau_statique_source'],
  ['debit_forage_m3h', 'debit_forage_source'],
  ['besoin_eau_m3j', 'besoin_eau_source'],
  ['pompe_hmt_m', 'pompe_hmt_source'],
]

// Le champ et ceux qui voyagent avec lui.
export const groupeDe = (cle) => CHAMPS_ENSEMBLE.find((g) => g.includes(cle)) || [cle]

// L5F-138 — clés d'une réponse d'erreur qui ne nomment AUCUN champ : le texte libre, et l'enveloppe technique `error`
// ajoutée par `core/exceptions.py` à côté des champs.
export const CLES_SANS_CHAMP = ['detail', 'non_field_errors', 'error', 'code']

// Parmi les champs ENVOYÉS, ceux qu'un refus met en cause : nommés par le serveur, ou du groupe d'un champ nommé (il
// peut nommer celui qui MANQUAIT). Liste vide : le refus ne désigne aucun champ envoyé (`detail` seul…).
export function champsMisEnCause(reponse, envoyes) {
  if (!reponse || typeof reponse !== 'object' || Array.isArray(reponse)) return []
  return envoyes.filter((k) => groupeDe(k).some((membre) => !CLES_SANS_CHAMP.includes(membre) && has(reponse, membre)))
}

// L5F-137 — champs MIS DE CÔTÉ après un refus : `state.ecartes[champ]` garde la valeur refusée. Tant que la saisie n'a
// pas changé, le champ (et son groupe) ne repart pas tout seul ; les autres partent. « Réessayer » renvoie tout.
const memeSaisie = (a, b) => stableStringify(a ?? null) === stableStringify(b ?? null)
export function clesEcartees(state) {
  const ecartes = state.ecartes || {}
  // Un groupe n'attend que tant qu'AUCUN de ses membres n'a bougé depuis le refus (corriger l'autre le renvoie).
  const valeur = (k) => (has(state.draft, k) ? state.draft[k] : state.server?.[k])
  const tenues = Object.keys(ecartes).filter((k) => has(state.draft, k)
    && groupeDe(k).every((m) => !has(ecartes, m) || memeSaisie(valeur(m), ecartes[m])))
  return dirtyKeys(state).filter((k) => groupeDe(k).some((m) => tenues.includes(m)))
}

// L5F-280 — champs EN CONFLIT (changés ici et ailleurs) : jamais envoyés tant que la commerciale n'a pas tranché.
export function clesEnConflit(state) {
  const conflits = state.conflits || {}
  return Object.keys(state.draft || {}).filter((k) => groupeDe(k).some((m) => has(conflits, m)))
}

// Ce qu'un envoi AUTOMATIQUE emporte : tout ce qui est à enregistrer, sauf les champs en conflit et les champs mis de
// côté. `force` (« Réessayer ») reprend les champs mis de côté ; un conflit ne se force jamais.
export function clesAEnvoyer(state, { force = false } = {}) {
  const retenues = new Set([...clesEnConflit(state), ...(force ? [] : clesEcartees(state))])
  return dirtyKeys(state).filter((k) => !retenues.has(k))
}

// ALEA18 — signature de la charge qu'un flush enverrait (clés à envoyer + valeurs
// du draft). Une charge refusée SANS champ nommé mémorise sa signature (`state.refused`) :
// l'autosave ne la renvoie JAMAIS tant que le brouillon n'a pas changé.
export function signatureCharge(state) {
  return JSON.stringify(
    clesAEnvoyer(state).sort().map((k) => [k, state.draft[k]]),
  )
}

// Un envoi automatique a-t-il quelque chose à emporter ? Non si rien n'est à envoyer, ou si cette charge exacte vient
// d'être refusée.
export function resteAEnvoyer(state) {
  if (!clesAEnvoyer(state).length) return false
  return !(state.refused && state.refused === signatureCharge(state))
}

// L5F-140 — une PANNE (aucune réponse, ou une réponse qui n'est pas un refus de la saisie) se retente toute seule, de plus
// en plus rarement. `state.panne` = { echecs: échecs de suite, depuis: heure du dernier } ; un succès ou un refus l'efface.
export const REPRISES_MS = [2000, 5000, 15000, 30000, 60000]

// Combien attendre avant l'envoi automatique : `delaiFrappe` après la dernière frappe et, en panne, jamais avant l'heure de
// l'essai suivant (taper ne la rapproche ni ne la repousse). Borné par le palier : une horloge reculée n'allonge rien.
export function delaiAvantEnvoi({ panne }, delaiFrappe, maintenant) {
  if (!panne) return delaiFrappe
  const palier = REPRISES_MS[Math.min(panne.echecs, REPRISES_MS.length) - 1]
  return Math.max(delaiFrappe, Math.min(palier, panne.depuis + palier - maintenant))
}

// ── L5F-280 — la version lue, et le TRI d'une fiche qui a changé ailleurs ───────
// Le serveur refuse (409 `conflit_version`) un enregistrement fait sur une version dépassée. L'écran envoie donc la
// `lock_version` qu'il détient, et trie chaque champ tapé quand une fiche plus récente lui arrive (refus, relecture,
// réponse d'une autre écriture). Par champ, dans cet ordre :
//   actuel = saisie            → déjà enregistré : plus rien à défendre
//   actuel = base              → personne d'autre n'y a touché : il repart
//   actuel ∈ envoye            → c'est NOTRE écriture, réponse perdue : la dernière frappe repart
//   saisie = base              → valeur remise à l'origine : celle du serveur est prise
//   sinon                      → CONFLIT : non envoyé, montré, la saisie gardée
// `base[champ]` = valeur du serveur à la PREMIÈRE frappe ; sans base connue (ancienne copie de session) le champ repart
// comme avant. Un groupe (`CHAMPS_ENSEMBLE`) est trié EN BLOC : un conflit sur l'un retient tout le groupe.
// `res` = ce que le serveur vient de rendre : un champ qu'il ne porte pas n'est pas jugé.
export function versionDe(fiche) {
  const v = fiche ? fiche.lock_version : null
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

// Une réponse dont la version est INFÉRIEURE à celle détenue est plus ancienne que l'écran : jamais posée.
export function plusAncienne(server, res) {
  const tenue = versionDe(server)
  const recue = versionDe(res)
  return tenue != null && recue != null && recue < tenue
}

function verdictChamp(state, res, k) {
  const actuel = res[k]
  const saisie = state.draft[k]
  if (canonEq(actuel, saisie)) return 'enregistre'
  if (!has(state.base, k)) return 'garder'
  if (canonEq(actuel, state.base[k])) return 'garder'
  if ((state.envoye?.[k] || []).some((v) => canonEq(v, actuel))) return 'notre'
  if (canonEq(saisie, state.base[k])) return 'prendre'
  return 'conflit'
}

export function trierSaisie(state, res) {
  if (!res || typeof res !== 'object' || state.mode !== 'edit') return state
  const draft = { ...state.draft }
  const base = { ...(state.base || {}) }
  const envoye = { ...(state.envoye || {}) }
  const conflits = { ...(state.conflits || {}) }
  const vus = new Set()
  for (const k of Object.keys(state.draft || {})) {
    if (vus.has(k)) continue
    const groupe = groupeDe(k).filter((m) => has(state.draft, m) && !has(state.inflight, m) && has(res, m))
    groupe.forEach((m) => vus.add(m))
    const verdicts = Object.fromEntries(groupe.map((m) => [m, verdictChamp(state, res, m)]))
    const enConflit = groupe.some((m) => verdicts[m] === 'conflit')
    for (const m of groupe) {
      const v = verdicts[m]
      if (enConflit) {
        // Tout le groupe attend ; seul le champ réellement disputé est montré (`lie` : retenu avec lui).
        if (v === 'conflit') conflits[m] = { actuelle: res[m] }
        else if (v !== 'enregistre') conflits[m] = { actuelle: res[m], lie: true }
        else delete conflits[m]
        continue
      }
      delete conflits[m]
      if (v === 'enregistre') { base[m] = res[m]; delete envoye[m] }
      else if (v === 'notre') { base[m] = res[m]; delete envoye[m] }
      else if (v === 'prendre') { delete draft[m]; delete base[m]; delete envoye[m] }
    }
  }
  return { ...state, draft, base, envoye, conflits }
}

// Pose une fiche rendue par le serveur (lecture, écriture d'étape, `actuel` d'un refus de version) : jamais une plus
// ancienne que celle détenue ; la saisie est gardée et triée.
export function poserServeur(state, res) {
  if (!res) return state
  if (res.id != null && state.leadId != null && res.id !== state.leadId) return state
  if (plusAncienne(state.server, res)) return state
  return trierSaisie({ ...state, server: fusionnerServeur(state.server, res) }, res)
}

// Les conflits à MONTRER, un par champ disputé : sa valeur au serveur, la saisie gardée, et les champs retenus avec lui.
export function conflitsAMontrer(state) {
  const conflits = state.conflits || {}
  return Object.keys(conflits).filter((k) => !conflits[k].lie).map((k) => (k === 'stage'
    ? { champ: 'stage', valeurServeur: conflits[k].actuelle, valeurSaisie: conflits[k].voulue, groupe: ['stage'] }
    : {
      champ: k,
      valeurServeur: conflits[k].actuelle,
      valeurSaisie: state.draft[k],
      groupe: groupeDe(k).filter((m) => has(conflits, m)),
    }))
}

// L5F-236 — l'état de l'enregistrement à DIRE dans le bandeau, dérivé (jamais un état de plus à tenir) :
//   'conflit'        un champ a changé ici et ailleurs, la commerciale doit trancher
//   'enregistrement' un envoi est en vol
//   'erreur'         le dernier envoi a échoué ou a été refusé (`saveError` dit pourquoi)
//   'modifie'        une saisie attend son envoi — vrai DÈS la frappe
//   'enregistre'     le serveur a répondu, rien n'attend
//   'repos'          rien à dire
export function etatEnregistrement(state) {
  if (conflitsAMontrer(state).length) return 'conflit'
  if (state.inflight || state.saveState === 'saving') return 'enregistrement'
  if (state.saveState === 'error') return 'erreur'
  if (state.mode === 'edit' && isDirty(state)) return 'modifie'
  if (state.saveState === 'saved') return 'enregistre'
  return 'repos'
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
// L5F-183 — le canal part VIDE (null au serveur) ou au dernier canal choisi par cette personne (`lastCanal`, lu par le
// hook) : jamais « Visite » d'office.
export function buildCreateDefaults({ currentUserId = null, lastVille = '', lastCanal = '' } = {}) {
  return {
    nom: '', prenom: '', societe: '', email: '', telephone: '', whatsapp: '',
    adresse: '', ville: lastVille || '', gps_lat: '', gps_lng: '',
    lien_maps: '', ville_reference: '', ne_plus_contacter: false,
    stage: 'NEW',
    owner: currentUserId != null ? String(currentUserId) : '',
    canal: lastCanal || '',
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
  lastCanal = '',
  restoredDraft = null,
} = {}) {
  const server = mode === 'create'
    ? buildCreateDefaults({ currentUserId, lastVille, lastCanal })
    : (lead || {})
  const restored = !!(restoredDraft
    && restoredDraft.draft
    && Object.keys(restoredDraft.draft).length)
  const etat = {
    leadId: lead && lead.id != null ? lead.id : null,
    mode,
    server,
    // draft SPARSE : uniquement les clés touchées.
    draft: restored ? { ...restoredDraft.draft } : {},
    inflight: null,          // { clé: valeur } envoyée, en attente | null
    saveState: 'idle',       // 'idle' | 'saving' | 'saved' | 'error'
    saveError: null,
    refused: null,           // ALEA18 — signature de la charge refusée sans champ nommé | null
    // L5F-280 — par champ tapé : la valeur du serveur à la première frappe (`base`), les valeurs parties sans réponse
    // (`envoye`), et les champs changés ici ET ailleurs (`conflits`), jusqu'au geste de la commerciale.
    base: restored && restoredDraft.base ? { ...restoredDraft.base } : {},
    envoye: restored && restoredDraft.envoye ? { ...restoredDraft.envoye } : {},
    conflits: {},
    ecartes: {},             // L5F-137 — champs mis de côté après un refus : { champ: valeur refusée }
    messagesEcartes: {},     // { champ: message du refus } pour les champs mis de côté (redit tant qu'ils attendent)
    panne: null,             // L5F-140 — essais ratés de suite (cf. delaiAvantEnvoi) | null
    nonRelue: false,         // MAJEUR2 — la dernière relecture de la fiche a échoué : l'écran le dit
    restored,                // chip « Brouillon restauré »
    // R5A-N5b — vrai dès le PREMIER geste de l'utilisateur sur cette fiche (saisie, ou « OK » du chip). Un brouillon restauré
    // de la session (sessionStorage) n'est jamais ENVOYÉ tout seul avant : ouvrir une fiche n'écrit rien sans geste.
    touched: false,
    composer: { note: restoredDraft && restoredDraft.note ? restoredDraft.note : '', file: null },
    wa: { selected: [], langue: (lead && lead.langue_preferee) || 'fr', preview: null },
    bill: { editing: false, hiver: '', ete: '', error: null },
  }
  // Brouillon retrouvé : il est comparé tout de suite à la fiche reçue (un champ changé ailleurs depuis se voit).
  // Une ligne de liste plus ANCIENNE que la copie ne juge rien : la lecture d'ouverture le fera.
  return restored && !plusAncienne({ lock_version: restoredDraft.version }, server) ? trierSaisie(etat, server) : etat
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
export function applyFlushSuccess(state, res) {
  // Garde de navigation : une réponse pour un AUTRE lead est JETÉE — elle ne
  // peut pas corrompre le lead courant (course refreshLead/quickChangeStage,
  // recon 01 §6.3).
  if (res && res.id != null && state.leadId != null && res.id !== state.leadId) {
    return state
  }
  const inflight = state.inflight || {}
  const draft = { ...state.draft }
  const base = { ...(state.base || {}) }
  const envoye = { ...(state.envoye || {}) }
  const ecartes = { ...(state.ecartes || {}) }
  const ancienne = plusAncienne(state.server, res)
  for (const k of Object.keys(inflight)) {
    // « typed-during-flight » : une frappe DURANT le vol (draft[k] a changé)
    // reste dirty et repart au prochain flush. Sinon la clé est nettoyée et le
    // champ lit désormais la valeur (canonisée) du serveur.
    if (draft[k] === inflight[k]) { delete draft[k]; delete base[k] }
    // Frappe pendant l'envoi : elle repart de la valeur que le serveur vient de rendre.
    else if (res && has(res, k)) base[k] = res[k]
    else base[k] = inflight[k]
    delete envoye[k]
    delete ecartes[k]
  }
  const suite = {
    ...state,
    server: ancienne ? state.server : fusionnerServeur(state.server, res),
    draft,
    base,
    envoye,
    ecartes,
    inflight: null,
    saveState: 'saved',
    saveError: null,
    refused: null,
    panne: null,
    restored: false,
  }
  const triee = ancienne ? suite : trierSaisie(suite, res)
  // L5F-137 — un champ mis de côté attend toujours : l'envoi des autres a réussi, l'erreur du champ reste dite.
  return apaiser(triee)
}

// L5F-137 — l'erreur à dire tant qu'un champ mis de côté attend : celle du premier qui attend encore.
export function erreurEnAttente(state) {
  const attendent = clesEcartees(state)
  const messages = state.messagesEcartes || {}
  const cle = Object.keys(messages).find((k) => attendent.includes(k))
  return cle ? messages[cle] : null
}

// Après un envoi réussi ou un refus de version trié : l'erreur d'un champ mis de côté reste dite ; sinon, plus rien à
// envoyer = enregistré.
function apaiser(state) {
  const erreur = erreurEnAttente(state)
  if (erreur) return { ...state, saveState: 'error', saveError: erreur }
  const propre = { ...state, messagesEcartes: {} }
  return dirtyKeys(propre).length ? propre : { ...propre, saveState: 'saved' }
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
      const { wa, bill, nonRelue } = initState({ lead: etat.server, mode: 'edit' })
      return { ...etat, wa, bill, nonRelue }
    }

    // MAJEUR2 — « Abandonner » : la saisie de cette fiche est jetée, rien ne reste à envoyer.
    case 'ABANDONNER':
      return {
        ...state, draft: {}, inflight: null, saveState: 'idle', saveError: null, refused: null, restored: false,
        base: {}, envoye: {}, conflits: state.conflits?.stage ? { stage: state.conflits.stage } : {}, ecartes: {},
        messagesEcartes: {}, panne: null,
      }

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
      // L5F-280 — première frappe sur ce champ : on retient ce que le serveur en disait.
      let base = state.base || {}
      if (state.mode === 'edit' && !has(state.draft, key) && !has(base, key) && has(state.server, key)) {
        base = { ...base, [key]: state.server ? state.server[key] : undefined }
      }
      draft[key] = value
      // Une frappe après une confirmation « ✓ Enregistré » remet le chip global
      // à « idle » ; on ne dégrade jamais 'saving'/'error' ici.
      const saveState = state.saveState === 'saved' ? 'idle' : state.saveState
      return { ...state, draft, base, saveState, touched: true }
    }

    case 'FLUSH_START': {
      const keys = action.keys && action.keys.length ? action.keys : dirtyKeys(state)
      const inflight = {}
      for (const k of keys) inflight[k] = state.draft[k]
      return { ...state, inflight, saveState: 'saving', saveError: null }
    }

    case 'FLUSH_SUCCESS':
      return applyFlushSuccess(state, action.res)

    case 'FLUSH_ERROR': {
      const inflight = state.inflight || {}
      // `inflight` retourne dans `draft` SANS écraser une frappe-en-vol : rien
      // n'est jamais perdu, le champ reste éditable.
      const draft = { ...inflight, ...state.draft }
      // L5F-137 — champs que le refus met en cause : mis de côté avec la valeur refusée.
      const ecartes = { ...(state.ecartes || {}) }
      const messages = { ...(state.messagesEcartes || {}) }
      for (const k of action.ecartes || []) {
        if (!has(inflight, k)) continue
        for (const m of groupeDe(k)) {
          ecartes[m] = has(inflight, m) ? inflight[m] : (has(state.draft, m) ? state.draft[m] : state.server?.[m])
        }
        messages[k] = action.messages?.[k] ?? action.error
      }
      // L5F-280 — parti sans réponse : on ignore si c'est écrit. La valeur est retenue pour reconnaître notre écriture.
      const envoye = { ...(state.envoye || {}) }
      if (action.sansReponse) {
        for (const k of Object.keys(inflight)) envoye[k] = [...(envoye[k] || []), inflight[k]].slice(-5)
      }
      return {
        ...state,
        draft,
        ecartes,
        envoye,
        inflight: null,
        saveState: 'error',
        saveError: action.error || "Échec d'enregistrement",
        messagesEcartes: messages,
        refused: action.refused ?? null,
        panne: action.panneA == null ? null : { echecs: (state.panne?.echecs ?? 0) + 1, depuis: action.panneA },
      }
    }

    // L5F-139 — un champ retenu AVANT l'envoi (nom vidé) : mis de côté comme un refus, sans requête.
    case 'ECARTER': {
      const ecartes = { ...(state.ecartes || {}) }
      for (const k of action.cles || []) if (has(state.draft, k)) ecartes[k] = state.draft[k]
      const messages = { ...(state.messagesEcartes || {}) }
      for (const k of action.cles || []) messages[k] = action.error
      return { ...state, ecartes, messagesEcartes: messages, saveState: 'error', saveError: action.error }
    }

    // L5F-280 — refus de version : rien n'a été écrit. La saisie en vol revient au brouillon, la fiche actuelle est
    // posée et chaque champ tapé est trié (cf. trierSaisie).
    case 'CONFLIT_VERSION': {
      const inflight = state.inflight || {}
      const retour = { ...state, draft: { ...inflight, ...state.draft }, inflight: null, saveState: 'idle', saveError: null }
      return apaiser({ ...poserServeur(retour, action.actuel), panne: null })
    }

    // L'étape demandée ici alors qu'elle a changé ailleurs : jamais forcée, montrée.
    case 'CONFLIT_ETAPE':
      return { ...state, conflits: { ...(state.conflits || {}), stage: { actuelle: action.actuelle, voulue: action.voulue } } }

    // « Garder la mienne » : la valeur de l'autre devient la base, la saisie repart avec la version détenue.
    // « Prendre la sienne » : la saisie est retirée, la valeur du serveur s'affiche. Toujours pour le groupe entier.
    case 'TRANCHER_CONFLIT': {
      const conflits = { ...(state.conflits || {}) }
      if (!has(conflits, action.champ)) return state
      if (action.champ === 'stage') { delete conflits.stage; return { ...state, conflits } }
      const draft = { ...state.draft }
      const base = { ...(state.base || {}) }
      const envoye = { ...(state.envoye || {}) }
      for (const m of groupeDe(action.champ)) {
        if (!has(conflits, m)) continue
        if (action.garder) base[m] = conflits[m].actuelle
        else { delete draft[m]; delete base[m] }
        delete envoye[m]
        delete conflits[m]
      }
      return { ...state, draft, base, envoye, conflits, touched: true }
    }

    // Écriture PONCTUELLE (changement d'étape, facture inline, refresh) : met à
    // jour la vérité serveur SANS toucher au draft — les éditions non sauvées
    // sont préservées (ne peut plus « blanchir » une édition, tue P1#1).
    // L5F-280 — une fiche plus ancienne que celle détenue n'est pas posée ; la saisie est triée contre la nouvelle.
    case 'SET_SERVER': {
      const suite = poserServeur(state, action.res)
      // Une relecture montre que tout ce qui était parti sans réponse est écrit : la panne est levée.
      return suite.panne && !dirtyKeys(suite).length ? { ...suite, panne: null, saveState: 'idle', saveError: null } : suite
    }

    // MAJEUR2 — issue d'une relecture, pour CE lead seulement (même garde que SET_SERVER).
    case 'RELECTURE':
      return action.id === state.leadId ? { ...state, nonRelue: action.echec } : state

    case 'CLEAR_RESTORED':
      return { ...state, restored: false }
    // R44-4 — la saisie refusée est revenue à la valeur enregistrée : plus rien à envoyer, l'erreur tombe.
    case 'REFUS_RESOLU':
      if (state.saveState !== 'error') return state
      return { ...state, saveState: 'idle', saveError: null, refused: null, messagesEcartes: {} }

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
