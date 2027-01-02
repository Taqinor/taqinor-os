/* L5F-225 — le bloc Énergie, en pur : ses champs, ce qui compte comme rempli et le
   texte d'une valeur. La liste des dix clés vient de `groupesFiche.js`. */
import { BLOC_ENERGIE } from './groupesFiche.js'
import { getField } from './draftCore.js'
import { manquantsDevis } from './missingFields.js'
import { SEGMENTS_PRO } from './reglesSections.js'
import { CHOIX_BATTERIE_SOUHAITEE } from './fieldLabels.js'
import { formatNumber } from '../../../lib/format.js'

// OFFGRID (backend crm.Lead.Raccordement.AUCUN = 'aucun') — site jamais raccordé au
// réseau : dérive le devis en composition hors réseau (DevisGenerator.jsx).
export const CHOIX_RACCORDEMENT = {
  monophase: 'Monophasé', triphase: 'Triphasé', inconnu: 'Je ne sais pas',
  aucun: 'Non raccordé (site isolé)',
}

// L4 (extension fondateur) — présence en journée, script d'appel. Mêmes clés que
// crm.Lead.OccupationJour et courbes_journalieres._occupation.
export const CHOIX_OCCUPATION_JOUR = {
  present: 'Présent en journée',
  absent: 'Absent en journée',
  partiel: 'Présence partielle (télétravail/mi-temps)',
}
const PRESENCE_COURTE = { present: 'Oui', absent: 'Non', partiel: 'Partielle' }

export const LIBELLES_ENERGIE = {
  // L5F-198 — décoché, la carte dit « Facture mensuelle » (`libelleFacture`).
  facture_hiver: 'Facture d’hiver',
  facture_ete: 'Facture d’été',
  raccordement: 'Raccordement',
  batterie_souhaitee: 'Batterie souhaitée',
  surface_toiture_m2: 'Surface du toit',
  equip_clim: 'Climatisation',
  equip_chauffe_eau_electrique: 'Chauffe-eau électrique',
  equip_piscine: 'Pompe ou piscine',
  equip_voiture_electrique: 'Voiture électrique',
  occupation_jour: 'Présence en journée',
}

// ALEA53 — le questionnaire d'appel résidentiel (présence, équipements) ne
// s'applique pas à un lead commercial ou industriel.
const QUESTIONS_RESIDENTIELLES = [
  'equip_clim', 'equip_chauffe_eau_electrique', 'equip_piscine', 'equip_voiture_electrique',
  'occupation_jour',
]

export function champsDuBloc(type) {
  return SEGMENTS_PRO.includes(type)
    ? BLOC_ENERGIE.filter((c) => !QUESTIONS_RESIDENTIELLES.includes(c))
    : BLOC_ENERGIE
}

export function valeurBloc(state, champ) {
  // Case « été différent » décochée à l'instant : l'été suit l'hiver, le montant
  // sera effacé à l'enregistrement (`toPayload`).
  if (champ === 'facture_ete' && state.draft?.ete_differente === false) return null
  return getField(state, champ)
}

// « Non » (false) et 0 sont des réponses ; seul le silence est vide.
export const estRempli = (v) => v !== null && v !== undefined && v !== ''

// Essai 2, n° 10 — le compte ne dit jamais « plein » quand « Il manque pour finir le devis » nomme un champ : un champ
// attendu de la carte ne compte pas comme rempli (« Je ne sais pas »…). Essai 5 — le total est celui des lignes de la
// carte (« 0 sur 11 » au-dessus de dix lignes) : un champ attendu d'ailleurs se compte à part (`ailleurs`).
export function compteEnergie(state) {
  const champs = champsDuBloc(getField(state, 'type_installation'))
  const attendus = new Set(manquantsDevis(state).map(({ champ }) => champ))
  const ailleurs = [...attendus].filter((c) => !champs.includes(c))
  return {
    champs,
    total: champs.length,
    ailleurs: ailleurs.length,
    remplis: champs.filter((c) => !attendus.has(c) && estRempli(valeurBloc(state, c))).length,
  }
}

const UNITES = { facture_hiver: 'MAD / mois', facture_ete: 'MAD / mois', surface_toiture_m2: 'm²' }
const CHOIX = {
  raccordement: CHOIX_RACCORDEMENT,
  batterie_souhaitee: CHOIX_BATTERIE_SOUHAITEE,
  occupation_jour: PRESENCE_COURTE,
}

/** `{ texte, unite }` d'une valeur remplie. */
export function texteValeur(champ, v) {
  if (typeof v === 'boolean') return { texte: v ? 'Oui' : 'Non' }
  if (champ === 'batterie_souhaitee' && v === 'avec') return { texte: 'Oui' }
  if (champ === 'batterie_souhaitee' && v === 'sans') return { texte: 'Non' }
  if (CHOIX[champ]) return { texte: CHOIX[champ][v] ?? String(v) }
  const n = Number(v)
  return {
    texte: Number.isFinite(n) ? formatNumber(n, { maxDecimals: 2 }) : String(v),
    unite: UNITES[champ],
  }
}
