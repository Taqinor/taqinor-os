// AGR420 — les entrées de pompage DÉCLARÉES ou MESURÉES d'un lead
// (`lead.entrees_pompage`, AGR404 ; contrat `crm/contract_samples/
// lead_pompage.json`) → les états du générateur agricole. Fonction PURE : le
// JS ne calcule rien de neuf (D-AGR-1), il recopie ce que le serveur a servi
// avec sa provenance. Une entrée absente n'écrit RIEN : aucun état n'est jamais
// rempli d'une région, d'une culture, d'une énergie ou d'une distance
// par défaut.
//
// Jamais recopiés : `pompe_actuelle_cv` dans un CV CIBLE (le CV du générateur
// reste la plaque de la pompe ACTUELLE) ni `pompage_heures_jour` dans les
// heures de pompage SOLAIRE (celles-ci ne viennent d'aucun lead) — T4-U3-022 :
// elles vont dans « Heures de pompage actuelles / jour » du besoin, leur place.
//
// T4-U3-022 — le BESOIN EN EAU du lead suit l'ordre du serveur
// (`core/pompage/conception.py::besoin_retenu`, celui du devis automatique) :
// volume déclaré (`besoin_eau_m3j`, jamais sa version DÉDUITE) ⇒ « Volume
// déclaré » ; sinon débit × heures de la pompe actuelle ⇒ « Pompe actuelle » ;
// sinon le débit souhaité seul (mode laissé vide, parité AGQ41).

import { tensionPlaque } from './sizingReducer.js'
import { totalPose } from '../../calepinage/surfacePose.js'

// colonne du lead → état d'écran du générateur (texte tel que tapé)
const ECRAN_PAR_COLONNE = {
  pompe_hmt_m: 'pompeHmt',
  pompe_debit_m3h: 'pompeDebit',
  niveau_statique_m: 'farmHmtStatic',
  profondeur_forage_m: 'pompeProfondeur',
  distance_forage_champ_m: 'pompeDistance',
  pompe_actuelle_cv: 'pompeCv',
  pompe_actuelle_type: 'pompeType',
  region_agricole: 'farmRegion',
  culture: 'farmCrop',
  surface_irriguee_ha: 'farmSurfaceHa',
  irrigation_methode: 'farmIrrigation',
}

// Libellés affichés à côté de chaque valeur pré-remplie.
export const LIBELLES_ENTREES_LEAD = {
  pompe_hmt_m: 'HMT (m)',
  pompe_debit_m3h: 'Débit souhaité (m³/h)',
  niveau_statique_m: 'Niveau statique (m)',
  profondeur_forage_m: 'Profondeur du forage (m)',
  distance_forage_champ_m: 'Distance forage–champ (m)',
  pompe_actuelle_cv: 'Pompe actuelle (CV, information)',
  pompe_actuelle_type: 'Type de pompe',
  region_agricole: 'Région',
  culture: 'Culture',
  surface_irriguee_ha: 'Surface irriguée (ha)',
  irrigation_methode: 'Irrigation',
  pompe_alim_actuelle: 'Énergie actuelle',
  butane_bouteilles_jour: 'Butane (bouteilles / jour d’irrigation)',
  carburant_litres_mois: 'Carburant (L / mois)',
  carburant_prix_unitaire_mad: 'Prix payé (MAD)',
  mois_irrigation: 'Mois d’irrigation',
  jours_irrigation_semaine: 'Jours d’irrigation / semaine',
  mode_pompe: 'Mode de pompe',
  pompe_actuelle_kw: 'Plaque : puissance (kW)',
  pompe_actuelle_tension_v: 'Plaque : tension (V)',
  pompe_actuelle_phases: 'Plaque : phases',
  debit_forage_m3h: 'Débit d’exploitation du forage (m³/h)',
  besoin_eau_m3j: 'Volume par jour (m³/jour)',
  pompe_actuelle_debit_m3h: 'Débit de la pompe actuelle (m³/h)',
  pompage_heures_jour: 'Heures de pompage actuelles / jour',
  profondeur_calage_m: 'Profondeur de calage (m)',
  diametre_tubage_mm: 'Diamètre du tubage (mm)',
  volume_reservoir_m3: 'Volume du réservoir (m³)',
}

// ACAL1261 — libellés français des VALEURS (clé machine → libellé), mêmes
// libellés que les sélecteurs de `PanneauAgricole.jsx`. Affichage seul :
// l'état d'écran garde la clé machine ; une valeur absente de la table
// s'affiche telle quelle.
export const LIBELLES_VALEURS_LEAD = {
  pompe_actuelle_type: { immergee: 'Immergée', surface: 'Surface' },
  pompe_alim_actuelle: {
    aucune: 'Aucune (nouveau forage)', butane: 'Butane', diesel: 'Gasoil',
    electrique: 'Réseau électrique',
  },
  mode_pompe: { neuve: 'Pompe neuve', existante: 'Pompe existante conservée' },
  // Servies au moteur en 1 / 3 (contrat lead_pompage), saisies mono / tri.
  pompe_actuelle_phases: { 1: 'Monophasé', 3: 'Triphasé', mono: 'Monophasé', tri: 'Triphasé' },
  irrigation_methode: { goutte: 'Goutte-à-goutte', aspersion: 'Aspersion', gravitaire: 'Gravitaire' },
  culture: {
    agrumes: 'Agrumes', maraichage: 'Maraîchage', olivier: 'Olivier',
    dattier: 'Dattier (palmier)', cereales: 'Céréales', luzerne: 'Luzerne / fourrage',
    arganier: 'Arganier',
  },
  region_agricole: {
    'souss-massa': 'Souss-Massa (Agadir)', doukkala: 'Doukkala (El Jadida)',
    tadla: 'Tadla (Béni Mellal)', saiss: 'Saïss (Fès-Meknès)', oriental: 'Oriental (Berkane)',
    'draa-tafilalet': 'Drâa-Tafilalet', 'gharb-loukkos': 'Gharb-Loukkos',
    haouz: 'Haouz (Marrakech)',
  },
}

const libelleValeur = (col, v) => {
  if (Array.isArray(v)) return v.join(', ')
  return LIBELLES_VALEURS_LEAD[col]?.[v] ?? String(v)
}

// T4-U3-022 — colonnes du besoin déclaré → chemin de `pompageSaisie.besoin`.
const BESOIN_PAR_COLONNE = {
  besoin_eau_m3j: 'besoin.volume_m3_jour',
  pompe_actuelle_debit_m3h: 'besoin.debit_actuel_m3h',
  pompage_heures_jour: 'besoin.heures_actuelles_jour',
}

// AGQ39 (D-AGQ-10) — colonne du lead → chemin de `pompageSaisie` (mode de
// pompe et plaque de la pompe ACTUELLE). Les phases arrivent du serveur en
// 1 / 3 (moteur) ; l'écran les choisit en « mono » / « tri ».
const SAISIE_PAR_COLONNE = {
  mode_pompe: 'mode_pompe',
  pompe_actuelle_kw: 'plaque.kw',
  pompe_actuelle_tension_v: 'plaque.tension_v',
  pompe_actuelle_phases: 'plaque.phases',
  // Saisies de l'atelier de calepinage seulement (`leadAvecAtelier`).
  profondeur_calage_m: 'source.profondeur_calage_m',
  diametre_tubage_mm: 'source.diametre_tubage_mm',
  volume_reservoir_m3: 'source.volume_reservoir_m3',
}
const PHASES_ECRAN = { 1: 'mono', 3: 'tri' }

// Rejeu live AGQ41 (24/10) — le débit du forage du lead (`debit_forage_m3h`)
// alimente « Débit d'exploitation du forage » (`source.debit_exploitation_m3h`) ;
// son ORIGINE (`debit_forage_source`, servie sous `entree.origine`) alimente
// « Origine du débit » avec les 4 valeurs que le sélecteur de l'écran accepte.
// Sans origine servie, le sélecteur reste « Non renseigné » : la `provenance`
// de l'entrée n'est PAS une origine (elle retombe sur « client »/« site_web »
// quand la colonne source est vide) — jamais d'origine inventée.
const ORIGINES_DEBIT_FORAGE = ['essai', 'foreur', 'client', 'mesure_visite']

const vide = (v) => v === null || v === undefined || v === ''

const provenance = (e) => ({
  origine: 'lead', detail: e.provenance || null, date: e.date || null,
})

/**
 * `lead` (détail) → `{ ecran, eco, saisie, provenances }`, ou `null` quand le
 * lead ne sert aucune entrée.
 *  - `ecran` : `{cléÉtat: 'texte'}` pour les états `useState` du générateur ;
 *  - `eco`   : morceaux de l'état `ecoPompage` (→ `saisies_economie_pompage`,
 *    forme AGR3) avec la provenance `lead` ;
 *  - `saisie` : `{chemin: 'texte'}` pour `pompageSaisie` (mode de pompe et
 *    plaque, AGQ39) ;
 *  - `provenances` : `[{colonne, libelle, valeur, provenance}]` à afficher.
 */
export function entreesPompageDuLead(lead) {
  const entrees = lead?.entrees_pompage?.entrees
  if (!Array.isArray(entrees) || entrees.length === 0) return null
  const ecran = {}
  const eco = {}
  const saisie = {}
  const provenances = []
  for (const e of entrees) {
    if (!e || vide(e.valeur)) continue
    const col = e.colonne
    const cle = ECRAN_PAR_COLONNE[col]
    if (cle) {
      // « ne sait pas » n'est pas un type de pompe : non transmis.
      if (col === 'pompe_actuelle_type' && e.valeur === 'ne_sait_pas') continue
      ecran[cle] = String(e.valeur)
    } else if (col === 'pompe_alim_actuelle') {
      eco.energie = String(e.valeur)
      eco.energieProvenance = provenance(e)
    } else if (col === 'butane_bouteilles_jour') {
      eco.quantite = String(e.valeur)
      eco.unite = 'bouteille_12kg'
      eco.periode = 'jour_irrigation'
    } else if (col === 'carburant_litres_mois') {
      eco.quantite = String(e.valeur)
      eco.unite = 'litre'
      eco.periode = 'mois'
    } else if (col === 'carburant_prix_unitaire_mad') {
      eco.prix = String(e.valeur)
      if (e.date) eco.dateDeclaration = e.date
    } else if (col === 'mois_irrigation') {
      if (!Array.isArray(e.valeur) || e.valeur.length === 0) continue
      eco.mois = e.valeur.map(Number)
      eco.moisProvenance = provenance(e)
    } else if (col === 'jours_irrigation_semaine') {
      // AGQ10 (D-AGQ-6) — les jours d'une conso « par jour d'irrigation ».
      eco.joursSemaine = String(e.valeur)
    } else if (col === 'debit_forage_m3h') {
      saisie['source.debit_exploitation_m3h'] = String(e.valeur)
      if (ORIGINES_DEBIT_FORAGE.includes(e.origine)) {
        saisie['source.debit_exploitation_origine'] = e.origine
      }
    } else if (BESOIN_PAR_COLONNE[col]) {
      // Le volume DÉDUIT (débit × heures, `provenance: 'derive'`) n'est pas
      // une déclaration : ses deux facteurs arrivent par leurs colonnes.
      if (col === 'besoin_eau_m3j' && e.provenance === 'derive') continue
      saisie[BESOIN_PAR_COLONNE[col]] = String(e.valeur)
    } else if (SAISIE_PAR_COLONNE[col]) {
      const valeur = col === 'pompe_actuelle_phases'
        ? PHASES_ECRAN[Number(e.valeur)] : String(e.valeur)
      if (!valeur) continue
      saisie[SAISIE_PAR_COLONNE[col]] = valeur
    } else {
      continue
    }
    provenances.push({
      colonne: col,
      libelle: LIBELLES_ENTREES_LEAD[col] || col,
      valeur: libelleValeur(col, e.valeur),
      provenance: provenance(e),
      ...(e.atelier ? { phrase: `${LIBELLES_ENTREES_LEAD[col] || col} : ${String(e.valeur).replace('.', ',')} — saisi dans l’atelier` } : {}),
    })
  }
  // ACAL1260 (D-ACAL-293, Reda 19/12/2026) — CV seuls : le kW que le SERVEUR
  // tire des CV (`kw_derive`, moteur normalisé) est écrit dans « Plaque :
  // puissance (kW) », dit « tiré des CV du lead » ; un kW relevé prime. Aucune
  // conversion CV → kW ici : un seul calcul, celui du serveur.
  const cvServi = entrees.find((e) => e?.colonne === 'pompe_actuelle_cv' && e.kw_derive != null)
  if (cvServi && !saisie['plaque.kw']) {
    saisie['plaque.kw'] = String(cvServi.kw_derive)
    provenances.push({
      colonne: 'pompe_actuelle_kw', libelle: LIBELLES_ENTREES_LEAD.pompe_actuelle_kw,
      valeur: `${String(cvServi.kw_derive).replace('.', ',')} (tiré des CV du lead)`,
      provenance: provenance(cvServi),
    })
  }
  // ACAL1260 — tension seule relevée sur la plaque : `plaque.phases` (la clé
  // que lit le serveur) suit la même règle que l'alimentation du générateur
  // (`tensionPlaque`) ; ambiguë ⇒ rien ; des phases relevées priment.
  if (!saisie['plaque.phases']) {
    const phases = tensionPlaque(saisie['plaque.tension_v'])
    if (phases) {
      saisie['plaque.phases'] = phases
      // Règle fondateur 17/11 : une phase tirée de la seule tension est une
      // SUPPOSITION, dite avec le champ de la fiche. Rien de dit quand le
      // raccordement ou « Électricité au forage » la déclarent.
      const declaree = ['monophase', 'triphase'].some(
        (v) => lead.raccordement === v || lead.electricite_sur_place === v)
      if (!declaree) {
        provenances.push({
          colonne: 'pompe_actuelle_phases', libelle: LIBELLES_ENTREES_LEAD.pompe_actuelle_phases,
          valeur: libelleValeur('pompe_actuelle_phases', phases),
          provenance: { origine: 'lead', detail: null, date: null },
          phrase: `Raccordement supposé ${phases === 'tri' ? 'triphasé' : 'monophasé'} `
            + `(pompe en ${saisie['plaque.tension_v']} V) : indiquez les phases du compteur `
            + 'sur la fiche du lead.',
        })
      }
    }
  }
  for (const phrase of lead.phrases_atelier || []) provenances.push({ colonne: phrase, phrase })
  if (provenances.length === 0) return null
  if (saisie['besoin.volume_m3_jour']) {
    saisie['besoin.mode'] = 'volume_declare'
  } else if (saisie['besoin.debit_actuel_m3h'] && saisie['besoin.heures_actuelles_jour']) {
    saisie['besoin.mode'] = 'pompe_actuelle'
  }
  return { ecran, eco, saisie, provenances }
}

/**
 * AGQ39 (D-AGQ-10) — mode de pompe et plaque du lead → `pompageSaisie` :
 * rend l'updater `(s) => s'` ; une saisie du vendeur (`libre` faux) n'est
 * jamais écrasée ; `poses` reçoit les chemins posés depuis le lead.
 */
export function appliquerSaisiePompageLead(saisie, libre, poses, poserSaisie) {
  const entrees = Object.entries(saisie || {})
  if (!entrees.length) return (s) => s
  return (s) => entrees.reduce((suite, [chemin, valeur]) => {
    const courant = chemin.split('.').reduce((n, k) => (n == null ? n : n[k]), suite)
    if (!libre(`saisie.${chemin}`, courant)) return suite
    poses[`saisie.${chemin}`] = valeur
    return poserSaisie(suite, chemin, valeur)
  }, s)
}

// Saisie de l'atelier de calepinage (`pompage_saisie`) → colonne du lead qu'elle remplace. Le type de pompe et
// l'alimentation n'y sont pas : le serveur y range aussi ses valeurs par défaut, le lead les donne.
const COLONNE_PAR_SAISIE_ATELIER = {
  hmt_saisie: 'pompe_hmt_m',
  debit_souhaite_m3h: 'pompe_debit_m3h',
  debit_exploitation_m3h: 'debit_forage_m3h',
  besoin_m3_jour: 'besoin_eau_m3j',
  profondeur_calage_m: 'profondeur_calage_m',
  diametre_tubage_mm: 'diametre_tubage_mm',
  volume_reservoir_m3: 'volume_reservoir_m3',
}

/** Ce qui manque à l'atelier avant de créer le devis agricole : `{ champ, pompe }` (`contexte` = design-context). */
export function manquesAtelierPompage(contexte) {
  return {
    champ: !(totalPose(contexte?.geometrie?.roof_layout)?.panneaux > 0),
    pompe: !contexte?.pompage_saisie,
  }
}

/**
 * Le lead dont les entrées de pompage suivent le dimensionnement rangé dans l'atelier (`contexte` = design-context) :
 * une valeur de l'atelier remplace celle de la fiche, une valeur identique garde la provenance de la fiche. Les
 * panneaux dessinés, les heures et ce qui manque sont dits en phrases : le générateur n'a pas de champ pour eux.
 * Le nombre de panneaux dessinés (`panneaux_atelier`) part à l'étude : le devis le reprend (P99-12).
 * Un calepinage d'un autre lead ne change rien.
 */
export function leadAvecAtelier(lead, contexte) {
  if (!lead || !contexte || String(contexte.calepinage?.lead ?? '') !== String(lead.id)) return lead
  const saisie = contexte.pompage_saisie || {}
  const entrees = [...(lead.entrees_pompage?.entrees || [])]
  for (const [cle, colonne] of Object.entries(COLONNE_PAR_SAISIE_ATELIER)) {
    const valeur = saisie[cle]
    if (vide(valeur)) continue
    const rang = entrees.findIndex((e) => e?.colonne === colonne)
    if (rang >= 0 && Number(entrees[rang].valeur) === Number(valeur) && entrees[rang].provenance !== 'derive') continue
    const entree = { colonne, valeur, atelier: true }
    if (rang >= 0) entrees[rang] = entree
    else entrees.push(entree)
  }
  const panneaux = totalPose(contexte.geometrie?.roof_layout)?.panneaux || 0
  const manques = manquesAtelierPompage(contexte)
  const phrases = [manques.champ ? 'Aucun panneau dessiné dans l’atelier : dessinez le champ dans le calepinage.'
    : `Panneaux dessinés dans l’atelier : ${panneaux}. Le devis en compte autant.`]
  if (manques.pompe) phrases.push('Aucun pompage calculé dans l’atelier : les valeurs viennent de la fiche du lead.')
  else if (!vide(saisie.heures_pompage)) {
    phrases.push(`Heures de pompage de l’atelier : ${String(saisie.heures_pompage).replace('.', ',')} h par jour. Le devis calcule l’eau avec le soleil du site.`)
  }
  return { ...lead, entrees_pompage: { ...lead.entrees_pompage, entrees }, phrases_atelier: phrases, panneaux_atelier: panneaux || null }
}
