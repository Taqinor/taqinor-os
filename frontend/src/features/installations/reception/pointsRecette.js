/* Réception — « Ce que nous avons vérifié ensemble » : les points d'essai
   RÉELLEMENT servis par la fiche de recette du chantier, en mots du client
   (ACHT1405 : aucun mot de technicien dans un titre ; la valeur et son unité restent à côté).
   Lecture seule ; la saisie reste la fiche de recette de l'onglet Jalons.

   Sources (aucune autre) :
   - IEC 62446-1 : `GET chantiers/{id}/recette/` (CommissioningRecordSerializer) —
     booléens à plat (`*_ok`, null = non renseigné, dont les deux constats `etancheite_toit_ok` et `production_vue_client_ok`), mesures (`continuite_terre_ohm`,
     `isolement_mohm`, `production_test_kw` / `production_attendue_kw`) et sections
     C&I du contrat `recette_ci.json` (`terre_installation_ohm`, `irradiance`,
     `energie`, `thermographie`, `limitation_injection`, `decouplage`,
     `echantillon_iv`, `comparaison`) ;
   - pompage : `GET chantiers/{id}/recette-pompage/` (contrat `recette_pompage.json`).
   Les valeurs attendues des chaînes (contrat `recette_valeurs_attendues.json`) ne
   servent qu'à PRÉ-REMPLIR la saisie I-V : l'écart lu ici est celui que le
   serveur a calculé (`comparaison`), jamais recalculé.

   Les constats dits au client (`constatsClient`, `constatNettoye`) relisent la même
   fiche, plus la photo `chantier_nettoye` de la route de la réception.

   Chaque point : { cle, titre, mesure, attendu, etat, mot }.
   etat : 'oui' (conforme) | 'non' (non conforme) | 'vide' (à renseigner) |
   'info' (relevé sans seuil : aucun verdict, jamais inventé). */

const vide = (v) => v === null || v === undefined || v === ''

/** Nombre servi → texte français, sans arrondi (« 8.4 » → « 8,4 ») ; les zéros de fin de la base ne se disent pas (« 12.000 » → « 12 »). */
export function nombre(v) {
  if (vide(v)) return null
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  const [ent, fin = ''] = String(v).split('.')
  const dec = /^\d+$/.test(fin) ? fin.replace(/0+$/, '') : fin
  const groupes = String(Math.abs(Math.trunc(Number(ent)))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')
  return `${n < 0 ? '−' : ''}${groupes}${dec ? `,${dec}` : ''}`
}
const avecUnite = (v, unite) => (vide(v) ? null : `${nombre(v)} ${unite}`)

const MOTS = { oui: 'Conforme', non: 'Non conforme', vide: 'À renseigner', info: 'Mesure relevée' }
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

/** Les deux essais des câbles (sens de branchement, isolation) sur une ligne : l'essai refusé ou pas encore saisi est nommé. */
function pointCables(f, compte) {
  const essais = [['sens', f.polarite_ok], ['isolation', f.isolement_ok]]
  const dire = (valeurs, mot) => {
    const noms = essais.filter(([, v]) => valeurs.includes(v)).map(([nom]) => nom)
    return noms.length ? `${noms.join(' et ')} ${mot}${noms.length > 1 && mot === 'non conforme' ? 's' : ''}` : null
  }
  const reste = [dire([false], 'non conforme'), dire([null, undefined], 'à renseigner')].filter(Boolean).join(', ')
  return point('cables', 'Branchement et isolation des câbles', etatBooleens(essais.map(([, v]) => v)),
    compte, avecUnite(f.isolement_mohm, 'MΩ'), reste ? reste[0].toUpperCase() + reste.slice(1) : null)
}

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
    point('visuel', "Contrôle visuel de l'installation", etatBooleens(visuel.map((c) => f[c])), sur(visuel, 'points vus')),
    point('continuite', 'Mise à la terre vérifiée', etatVerdict(f.continuite_terre_ok), avecUnite(f.continuite_terre_ohm, 'Ω')),
    pointCables(f, sur(['polarite_ok', 'isolement_ok'], 'vérifiés')),
    point('production', "Production d'essai", etatVerdict(f.performance_ok),
      avecUnite(f.production_test_kw, 'kW relevés'), avecUnite(f.production_attendue_kw, 'kW attendus')),
    point('securite', "Coupure d'urgence et étiquettes de sécurité", etatBooleens(securite.map((c) => f[c])), sur(securite, 'vérifiés')),
  ]
}

const ETAT_ESSAI = { ok: 'oui', non_ok: 'non', a_faire: 'vide' }

function pointsCi(f, comparaison) {
  const out = []
  const terre = f.terre_installation_ohm
  if (!vide(terre)) out.push(point('terre', "Mise à la terre de l'installation", 'info', avecUnite(terre, 'Ω')))
  const irr = f.irradiance ?? {}
  const poa = irr.irradiance_poa_wm2 ?? f.irradiance_poa_wm2
  if (!vide(poa)) {
    const temp = irr.temperature_module_c ?? f.temperature_module_c
    out.push(point('irradiance', "Ensoleillement au moment de l'essai", 'info',
      [avecUnite(poa, 'W/m²'), vide(temp) ? null : `panneaux à ${nombre(temp)} °C`].filter(Boolean).join(' · ')))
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
    out.push(point('thermographie', 'Panneaux contrôlés à la caméra thermique', faite ? 'info' : 'vide',
      faite ? (th.constats ?? f.thermographie_constats ?? null) : null, null, faite ? 'Faite' : 'Non faite'))
  }
  for (const [cle, titre] of [['limitation_injection', "Limite de l'électricité envoyée au réseau"], ['decouplage', 'Arrêt automatique si le réseau est coupé']]) {
    const etat = f[cle]?.etat ?? f[`${cle}_etat`]
    if (ETAT_ESSAI[etat]) out.push(point(cle, titre, ETAT_ESSAI[etat]))
  }
  const iv = f.echantillon_iv ?? {}
  const ecart = comparaison?.ecart_iv_pmax_pct
  if (!vide(iv.essais_realises) || !vide(ecart)) {
    const defaut = comparaison?.defaut_detecte
    const etat = defaut === true ? 'non' : defaut === false ? 'oui' : 'info'
    out.push(point('iv', 'Production de chaque rangée de panneaux contrôlée', etat,
      vide(iv.essais_realises) ? null : `${iv.essais_realises} rangée${iv.essais_realises > 1 ? 's' : ''}${vide(iv.chaines) ? '' : ` sur ${iv.chaines}`} mesurée${iv.essais_realises > 1 ? 's' : ''}`,
      vide(ecart) ? null : `écart de puissance ${nombre(ecart)} %`,
      null))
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
      null))
  }
  if (!vide(f.hmt_mesuree_m)) {
    out.push(point('hmt', 'Hauteur de pompage', 'info', avecUnite(f.hmt_mesuree_m, 'm mesurés'), avecUnite(c.promesse?.hmt_m, 'm au devis')))
  }
  if (!vide(f.isolement_moteur_mohm) || !vide(f.isolement_ok)) {
    out.push(point('isolement_moteur', 'Isolation du moteur vérifiée', etatVerdict(f.isolement_ok), avecUnite(f.isolement_moteur_mohm, 'MΩ')))
  }
  if (!vide(f.sens_rotation_ok)) out.push(point('rotation', 'Moteur qui tourne dans le bon sens', etatVerdict(f.sens_rotation_ok)))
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

/** Les constats dits au client, chacun prouvé par un champ de la fiche. Un constat vide se dit « À renseigner » :
 *  ni vérifié, ni refusé, et `bilanConstats` le dit. `materiel` : le résumé servi du chantier (« 14 panneaux · 8,1 kWc »). */
export function constatsClient(f, materiel = '') {
  const panneaux = /^\d[\d\s]* panneaux?(?= ·|$)/.exec(materiel ?? '')?.[0]
  const terre = f.continuite_terre_ohm ?? f.terre_installation_ohm
  const kw = f.production_test_kw
  const kwh = f.energie?.energie_mesuree_kwh ?? f.energie_mesuree_kwh
  // Une production relevée prouve la marche ; un essai de production refusé l'emporte.
  const marche = f.performance_ok === false ? 'non'
    : f.performance_ok === true || Number(kw) > 0 || Number(kwh) > 0 ? 'oui' : 'vide'
  const etatTerre = etatVerdict(f.continuite_terre_ok)
  return [
    point('panneaux', 'Panneaux fixés et alignés', etatVerdict(f.visuel_structure_ok), null, null,
      f.visuel_structure_ok === true ? (panneaux ? `${panneaux}, structure contrôlée` : 'Structure contrôlée') : null),
    point('etancheite', 'Étanchéité des passages de toit', etatVerdict(f.etancheite_toit_ok), null, null,
      f.etancheite_toit_ok === true ? 'vue sous le toit, rien qui goutte' : null),
    point('terre_client', 'Mise à la terre mesurée', etatTerre === 'vide' && !vide(terre) ? 'info' : etatTerre, avecUnite(terre, 'Ω')),
    point('onduleur', 'Onduleur en service', marche,
      avecUnite(kw, 'kW relevés') ?? avecUnite(kwh, 'kWh pendant les essais'), null, marche === 'oui' ? 'Il produit' : null),
    point('production_client', 'Production visible par le client', etatVerdict(f.production_vue_client_ok), null, null,
      f.production_vue_client_ok === true ? "sur l'application de son téléphone" : null),
  ]
}

/** « Chantier nettoyé » : prouvé par sa photo, et par elle seule. `reception` absente = la route n'a pas répondu. */
export function constatNettoye(reception) {
  const photo = reception?.chantier_nettoye
  if (!photo?.url) return point('nettoye', 'Chantier nettoyé', 'vide', null, null, reception ? null : 'Photo non lue')
  // L'heure servie est celle de l'ajout, pas de la prise de vue : la phrase dit « ajoutée ».
  const quand = new Date(photo.ajoutee_le)
  const dire = (options) => quand.toLocaleString('fr-FR', { ...options, timeZone: 'Africa/Casablanca' })
  const mot = `photo ajoutée le ${dire({ day: 'numeric', month: 'short' })} à ${dire({ hour: '2-digit', minute: '2-digit' })}`
  return { ...point('nettoye', 'Chantier nettoyé', 'oui', null, null, mot), photo: photo.url }
}

/** Le bilan des constats affichés : le compte s'arrête à ceux qui ont une donnée non refusée et dit ce qui manque,
 *  vert seulement quand chaque ligne est vérifiée. `signee` : la fiche est figée, les deux constats faits avec le
 *  client et jamais remplis (réception signée avant eux) sortent du compte. */
export function bilanConstats(servis, signee = false) {
  const constats = signee ? servis.filter((p) => p.etat !== 'vide' || !['etancheite', 'production_client'].includes(p.cle)) : servis
  const nombreDe = (etat) => constats.filter((p) => p.etat === etat).length
  const [oui, refuses, vides] = ['oui', 'non', 'vide'].map(nombreDe)
  const fondes = constats.length - refuses - vides
  const reste = [refuses ? `${refuses} non conforme${refuses > 1 ? 's' : ''}` : null, vides ? `${vides} à renseigner` : null].filter(Boolean)
  return {
    compte: [`${fondes} constat${fondes > 1 ? 's' : ''} sur ${constats.length}`, ...reste].join(', '),
    court: `${fondes} sur ${constats.length}`,
    aRenseigner: vides,
    complet: constats.length > 0 && oui === constats.length,
  }
}

/** Le bilan des essais jugés : « N essais sur M » (le compte dit ce qu'il compte), vert seulement quand AUCUN n'est refusé ni à renseigner, les refusés nommés.
 *  Sans point jugé, l'étape suit le résultat servi par la fiche. */
export function bilanRecette(points, fiche) {
  const juges = points.filter((p) => p.etat !== 'info')
  const conformes = juges.filter((p) => p.etat === 'oui').length
  const refuses = juges.filter((p) => p.etat === 'non').map((p) => p.titre)
  const passe = fiche?.passe === true || ['conforme', 'reserves'].includes(fiche?.resultat)
  return {
    compte: juges.length ? `${conformes} essai${conformes > 1 ? 's' : ''} sur ${juges.length}` : null,
    complet: juges.length > 0 && conformes === juges.length,
    fait: passe && conformes === juges.length,
    refuses: refuses.length ? `Non conforme${refuses.length > 1 ? 's' : ''} : ${refuses.join(', ')}` : null,
  }
}
