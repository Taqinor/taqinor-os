/* Réception — « Ce que nous avons vérifié ensemble » : les points d'essai
   RÉELLEMENT servis par la fiche de recette du chantier, en mots du client.
   Lecture seule ; la saisie reste la fiche de recette de l'onglet Jalons.

   Sources (aucune autre) :
   - IEC 62446-1 : `GET chantiers/{id}/recette/` (CommissioningRecordSerializer) —
     booléens à plat (`*_ok`, null = non renseigné), mesures (`continuite_terre_ohm`,
     `isolement_mohm`, `production_test_kw` / `production_attendue_kw`) et sections
     C&I du contrat `recette_ci.json` (`terre_installation_ohm`, `irradiance`,
     `energie`, `thermographie`, `limitation_injection`, `decouplage`,
     `echantillon_iv`, `comparaison`) ;
   - pompage : `GET chantiers/{id}/recette-pompage/` (contrat `recette_pompage.json`).
   Les valeurs attendues des chaînes (contrat `recette_valeurs_attendues.json`) ne
   servent qu'à PRÉ-REMPLIR la saisie I-V : l'écart lu ici est celui que le
   serveur a calculé (`comparaison`), jamais recalculé.

   Chaque point : { cle, titre, mesure, attendu, etat, mot }.
   etat : 'oui' (conforme) | 'non' (non conforme) | 'vide' (à renseigner) |
   'info' (relevé sans seuil : aucun verdict, jamais inventé). */

const vide = (v) => v === null || v === undefined || v === ''

/** Nombre servi → texte français, sans arrondi ni rognage (« 8.4 » → « 8,4 »). */
export function nombre(v) {
  if (vide(v)) return null
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  const [ent, dec] = String(v).split('.')
  const groupes = String(Math.abs(Math.trunc(Number(ent)))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')
  return `${n < 0 ? '−' : ''}${groupes}${dec ? `,${dec}` : ''}`
}
const avecUnite = (v, unite) => (vide(v) ? null : `${nombre(v)} ${unite}`)

const MOTS = { oui: 'Conforme', non: 'Non conforme', vide: 'À renseigner', info: 'Relevé, sans verdict' }
const point = (cle, titre, etat, mesure = null, attendu = null, mot = null) => (
  { cle, titre, etat, mot: mot ?? MOTS[etat], mesure, attendu })

/** Plusieurs booléens nullables → un état (un faux = non conforme). */
function etatBooleens(vals) {
  if (vals.some((v) => v === false)) return 'non'
  if (vals.length && vals.every((v) => v === true)) return 'oui'
  return 'vide'
}
const etatVerdict = (v) => (v === true ? 'oui' : v === false ? 'non' : 'vide')

const IEC_BOOLEENS = [
  'doc_dossier_ok', 'doc_schema_ok', 'doc_datasheets_ok', 'visuel_structure_ok', 'visuel_cablage_ok',
  'visuel_terre_ok', 'continuite_terre_ok', 'polarite_ok', 'isolement_ok', 'performance_ok',
  'securite_coupure_ok', 'securite_signalisation_ok',
]
const IEC_MESURES = ['continuite_terre_ohm', 'isolement_mohm', 'production_test_kw', 'production_attendue_kw']

function pointsIec(f) {
  // Points IEC : rendus dès qu'UN essai ou une mesure est saisi (les vides
  // disent alors « À renseigner ») ; aucun s'ils sont tous vides.
  if (![...IEC_BOOLEENS, ...IEC_MESURES].some((c) => !vide(f[c]))) return []
  const sur = (cles, mot) => `${cles.filter((c) => f[c] === true).length} sur ${cles.length} ${mot}`
  const docs = ['doc_dossier_ok', 'doc_schema_ok', 'doc_datasheets_ok']
  const visuel = ['visuel_structure_ok', 'visuel_cablage_ok', 'visuel_terre_ok']
  const securite = ['securite_coupure_ok', 'securite_signalisation_ok']
  return [
    point('documents', 'Documents du dossier', etatBooleens(docs.map((c) => f[c])), sur(docs, 'présents')),
    point('visuel', 'Inspection visuelle', etatBooleens(visuel.map((c) => f[c])), sur(visuel, 'points vus')),
    point('continuite', 'Continuité de terre', etatVerdict(f.continuite_terre_ok), avecUnite(f.continuite_terre_ohm, 'Ω mesurés')),
    point('polarite', 'Polarité', etatVerdict(f.polarite_ok)),
    point('isolement', "Résistance d'isolement", etatVerdict(f.isolement_ok), avecUnite(f.isolement_mohm, 'MΩ mesurés')),
    point('production', "Production d'essai", etatVerdict(f.performance_ok),
      avecUnite(f.production_test_kw, 'kW relevés'), avecUnite(f.production_attendue_kw, 'kW attendus')),
    point('securite', 'Coupure et signalisation', etatBooleens(securite.map((c) => f[c])), sur(securite, 'vérifiés')),
  ]
}

const ETAT_ESSAI = { ok: 'oui', non_ok: 'non', a_faire: 'vide' }

function pointsCi(f, comparaison) {
  const out = []
  const terre = f.terre_installation_ohm
  if (!vide(terre)) out.push(point('terre', "Terre de l'installation", 'info', avecUnite(terre, 'Ω mesurés')))
  const irr = f.irradiance ?? {}
  const poa = irr.irradiance_poa_wm2 ?? f.irradiance_poa_wm2
  if (!vide(poa)) {
    const temp = irr.temperature_module_c ?? f.temperature_module_c
    out.push(point('irradiance', 'Ensoleillement pendant les essais', 'info',
      [avecUnite(poa, 'W/m²'), vide(temp) ? null : `modules à ${nombre(temp)} °C`].filter(Boolean).join(' · ')))
  }
  const en = f.energie ?? {}
  const kwh = en.energie_mesuree_kwh ?? f.energie_mesuree_kwh
  if (!vide(kwh)) {
    out.push(point('energie', 'Énergie produite pendant les essais', 'info',
      [avecUnite(kwh, 'kWh'), vide(en.pr_mesure) ? null : `rendement ${nombre(en.pr_mesure)}`].filter(Boolean).join(' · '),
      vide(en.pr_modele_devis) ? null : `${nombre(en.pr_modele_devis)} au devis`,
      `Relevé ${en.libelle || "à titre d'information"}`))
  }
  const th = f.thermographie ?? {}
  const faite = th.faite ?? f.thermographie_faite
  if (faite === true || faite === false) {
    out.push(point('thermographie', 'Thermographie des panneaux', faite ? 'info' : 'vide',
      faite ? (th.constats ?? f.thermographie_constats ?? null) : null, null, faite ? 'Faite' : 'Non faite'))
  }
  for (const [cle, titre] of [['limitation_injection', "Limitation d'injection"], ['decouplage', 'Découplage']]) {
    const etat = f[cle]?.etat ?? f[`${cle}_etat`]
    if (ETAT_ESSAI[etat]) out.push(point(cle, titre, ETAT_ESSAI[etat]))
  }
  const iv = f.echantillon_iv ?? {}
  const ecart = comparaison?.ecart_iv_pmax_pct
  if (!vide(iv.essais_realises) || !vide(ecart)) {
    const defaut = comparaison?.defaut_detecte
    const etat = defaut === true ? 'non' : defaut === false ? 'oui' : 'info'
    out.push(point('iv', 'Courbes I-V des chaînes', etat,
      vide(iv.essais_realises) ? null : `${iv.essais_realises} chaîne${iv.essais_realises > 1 ? 's' : ''}${vide(iv.chaines) ? '' : ` sur ${iv.chaines}`} mesurée${iv.essais_realises > 1 ? 's' : ''}`,
      vide(ecart) ? null : `écart de puissance ${nombre(ecart)} %`,
      etat === 'info' ? 'Relevé, sans seuil fixé' : null))
  }
  return out
}

function pointsPompage(f) {
  const out = []
  const c = f.comparaison ?? {}
  if (!vide(f.debit_mesure_m3h)) {
    const attendu = c.debit_attendu_a_hmt_mesuree_m3h ?? c.promesse?.debit_hmt_m3h
    const etat = c.hors_seuil === true ? 'non' : c.hors_seuil === false ? 'oui' : 'info'
    out.push(point('debit', "Débit d'eau", etat, avecUnite(f.debit_mesure_m3h, 'm³/h mesurés'),
      [avecUnite(attendu, 'm³/h attendus'), vide(c.ecart_debit_pct) ? null : `écart ${nombre(c.ecart_debit_pct)} %`].filter(Boolean).join(' · ') || null,
      etat === 'info' ? 'Relevé, sans seuil fixé' : null))
  }
  if (!vide(f.hmt_mesuree_m)) {
    out.push(point('hmt', 'Hauteur de pompage', 'info', avecUnite(f.hmt_mesuree_m, 'm mesurés'), avecUnite(c.promesse?.hmt_m, 'm au devis')))
  }
  if (!vide(f.isolement_moteur_mohm) || !vide(f.isolement_ok)) {
    out.push(point('isolement_moteur', 'Isolement du moteur', etatVerdict(f.isolement_ok), avecUnite(f.isolement_moteur_mohm, 'MΩ mesurés')))
  }
  if (!vide(f.sens_rotation_ok)) out.push(point('rotation', 'Sens de rotation', etatVerdict(f.sens_rotation_ok)))
  if (!vide(f.test_marche_a_sec_ok)) out.push(point('marche_sec', 'Protection contre la marche à sec', etatVerdict(f.test_marche_a_sec_ok)))
  const phases = [f.courant_phase_1_a, f.courant_phase_2_a, f.courant_phase_3_a].filter((v) => !vide(v))
  if (phases.length) {
    out.push(point('courant', 'Courant du moteur', 'info', `${phases.map(nombre).join(' / ')} A`, avecUnite(f.courant_plaque_a, 'A sur la plaque')))
  }
  return out
}

/** Points servis par la fiche (`recette` = réponse brute de la route). */
export default function pointsRecette(recette, { agricole = false } = {}) {
  const fiche = recette && Object.prototype.hasOwnProperty.call(recette, 'record')
    ? recette.record : (recette?.id ? recette : null)
  if (!fiche) return { fiche: null, points: [] }
  if (agricole) return { fiche, points: pointsPompage(fiche) }
  // `comparaison` est servie dans la fiche ; le contrat la range aussi à côté.
  return { fiche, points: [...pointsIec(fiche), ...pointsCi(fiche, fiche.comparaison ?? recette.comparaison)] }
}
