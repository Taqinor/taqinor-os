// Ce que montre la liste des factures : vues, recherche, filtres, tri et libellés.
// Pur (ni React ni réseau) ; les montants sont ceux du serveur, jamais recalculés.
import {
  dateCourte, enCentimes, lireMontantCherche, montantCorrespond, sansAccent, somme, trierPar,
} from '../triListe.js'
import { isOverdue, isPartiallyPaid, resteServi, retenueDue, STATUTS_HORS_ENCAISSEMENT } from './factureHelpers.js'

export const VUES_FACTURES = [
  { cle: 'toutes', libelle: 'Toutes' },
  { cle: 'en_retard', libelle: 'En retard' },
  { cle: 'a_payer', libelle: 'À payer' },
  { cle: 'payees', libelle: 'Payées' },
  { cle: 'annulees', libelle: 'Annulées' },
]

// Le détail que les cinq onglets ne disent pas, rangé sous « Filtres ».
export const ETATS_FACTURE = [
  { value: '', label: 'Tous les états' },
  { value: 'brouillon', label: 'Brouillons' },
  { value: 'emise', label: 'Émises, pas encore en retard' },
  { value: 'partielle', label: 'Partiellement payées' },
  { value: 'a_relancer', label: 'En retard, à relancer' },
]

export const TRIS_FACTURE = ['client', 'date', 'total', 'reste']

// Anciennes adresses `?statut=` du tableau de bord et vues enregistrées avant les cinq onglets.
const VUE_DE_STATUT = { en_retard: 'en_retard', overdue: 'en_retard', emise: 'a_payer', payee: 'payees', annulee: 'annulees' }
const ETATS = ETATS_FACTURE.map((e) => e.value)

/** Vue et état demandés par l'adresse (`vue`, `etat`, ou l'ancien `statut`). */
export function lireVue(params) {
  const statut = params.get('statut') || ''
  const vue = params.get('vue') || VUE_DE_STATUT[statut] || ''
  const etat = params.get('etat') || (VUE_DE_STATUT[statut] ? '' : statut)
  return {
    vue: VUES_FACTURES.some((v) => v.cle === vue) ? vue : 'toutes',
    etat: ETATS.includes(etat) ? etat : '',
  }
}

/** Configuration d'une vue enregistrée, y compris celles de l'ancien écran. */
export function adresseDeVue(configuration = {}) {
  const ancien = configuration.activeTab ?? ''
  return {
    vue: configuration.vue ?? VUE_DE_STATUT[ancien] ?? '',
    etat: configuration.etat ?? (ETATS.includes(ancien) && !VUE_DE_STATUT[ancien] ? ancien : ''),
    type: configuration.type ?? configuration.typeFilter ?? '',
    statut: '',
    // Une vue enregistrée avant la recherche et le tri laisse ceux de l'écran.
    ...(configuration.q === undefined ? {} : { q: configuration.q }),
    ...(configuration.tri === undefined ? {} : { tri: configuration.tri }),
  }
}

const estVivante = (f) => !STATUTS_HORS_ENCAISSEMENT.includes(f.statut)

const DANS_VUE = {
  toutes: (f) => f.statut !== 'annulee',
  en_retard: (f) => estVivante(f) && isOverdue(f),
  a_payer: estVivante,
  payees: (f) => f.statut === 'payee',
  annulees: (f) => f.statut === 'annulee',
}
const DANS_ETAT = {
  brouillon: (f) => f.statut === 'brouillon',
  emise: (f) => f.statut === 'emise' && !isOverdue(f),
  partielle: isPartiallyPaid,
  // Servi : échue, non contestée, non exclue des relances. C'est le groupe « factures en
  // retard » de la page « À faire » (`?vue=en_retard&etat=a_relancer`).
  a_relancer: (f) => f.a_relancer === true,
}

/** Recherche (référence, client, montant), type et état : ce que les onglets comptent. */
export function chercherFactures(factures, { q = '', type = '', etat = '' } = {}) {
  const texte = sansAccent(q)
  const montant = lireMontantCherche(q)
  return factures.filter((f) => (!type || f.type_facture === type)
    && (!etat || DANS_ETAT[etat](f))
    && (!texte || sansAccent(f.reference).includes(texte) || sansAccent(f.client_nom).includes(texte)
      || (montant !== null && (montantCorrespond(f.total_ttc, montant) || montantCorrespond(resteServi(f), montant)))))
}

/** `cible` : la facture d'un lien `?facture=` reste dans la liste, même annulée. */
export const dansVue = (factures, vue, cible = '') =>
  factures.filter((f) => DANS_VUE[vue](f) || (cible && String(f.id) === String(cible)))

export const compterVues = (factures) => Object.fromEntries(
  VUES_FACTURES.map(({ cle }) => [cle, factures.filter(DANS_VUE[cle]).length]))

/** Reste à payer servi : zéro pour un brouillon (rien n'est encore réclamé). */
export const resteAPayer = (f) => (estVivante(f) ? resteServi(f) : 0)
export const totalReste = (factures) => somme(factures, resteAPayer)
/** Retenues de garantie des mêmes factures : dues plus tard, hors du reste à payer. */
export const retenueAPart = (f) => (estVivante(f) ? retenueDue(f) : 0)
export const totalRetenues = (factures) => somme(factures, retenueAPart)

const rang = (f) => {
  if (!estVivante(f)) return f.statut === 'brouillon' ? 2 : 3
  return isOverdue(f) ? 0 : 1
}

/** Sans tri demandé : les plus en retard d'abord, puis l'échéance la plus proche. */
function parUrgence(a, b) {
  const ecart = rang(a) - rang(b)
  if (ecart) return ecart
  if (rang(a) === 0) return (b.jours_retard || 0) - (a.jours_retard || 0) || enCentimes(resteAPayer(b)) - enCentimes(resteAPayer(a))
  if (rang(a) === 1) return String(a.date_echeance || '9999').localeCompare(String(b.date_echeance || '9999'))
  return String(b.date_emission || '').localeCompare(String(a.date_emission || '')) || b.id - a.id
}

const LECTEURS = {
  client: (f) => f.client_nom ?? '',
  date: (f) => f.date_emission ?? '',
  total: (f) => enCentimes(f.total_ttc),
  reste: (f) => enCentimes(resteAPayer(f)),
}
export const trierFactures = (factures, tri) =>
  (tri ? trierPar(factures, tri, LECTEURS) : [...factures].sort(parUrgence))

const TYPES = { complete: 'Facture entière', acompte: 'Acompte', intermediaire: 'Acompte intermédiaire', solde: 'Solde' }
export const typeFacture = (f) => TYPES[f.type_facture] ?? f.type_facture_display ?? 'Facture'

const STATUTS = { brouillon: 'Brouillon', emise: 'Émise', payee: 'Payée', en_retard: 'En retard', annulee: 'Annulée' }

/** Pastille de la facture : une émise échue se lit « En retard ». */
export function statutAffiche(f) {
  const cle = estVivante(f) && isOverdue(f) ? 'en_retard' : f.statut
  return { cle, libelle: STATUTS[cle] ?? f.statut_display ?? cle }
}

export const paiementsComptes = (f) => (Array.isArray(f.paiements) ? f.paiements : [])
  .filter((p) => p && !['rejete', 'annule_saisie'].includes(p.statut))

/** La phrase sous la pastille : le retard, l'échéance, ou le jour du paiement. */
export function precisionStatut(f, aujourdhui) {
  const { cle } = statutAffiche(f)
  if (cle === 'en_retard') {
    const jours = f.jours_retard || 0
    return jours > 0 ? `de ${jours} jour${jours > 1 ? 's' : ''}` : ''
  }
  if (cle === 'emise') return f.date_echeance ? `à payer avant le ${dateCourte(f.date_echeance, aujourdhui)}` : 'sans échéance'
  if (cle === 'brouillon') return 'pas encore émise'
  if (cle !== 'payee') return ''
  const dernier = paiementsComptes(f).map((p) => p.date_paiement || '').sort().at(-1)
  return dernier ? `le ${dateCourte(dernier, aujourdhui)}` : ''
}

/** La dernière relance, sur la ligne : un message préparé n'est jamais dit envoyé. */
export function texteRelance(f, aujourdhui) {
  if (!estVivante(f)) return ''
  if (f.message_prepare_le) return `message préparé le ${dateCourte(f.message_prepare_le, aujourdhui)}`
  return f.derniere_relance ? `relancée le ${dateCourte(f.derniere_relance, aujourdhui)}` : ''
}

const signe = (montant, sens) => ({ montant: Math.abs(montant) / 100, sens: montant < 0 ? -sens : sens })

/** Ce qui sépare le montant facturé du reste, hors paiements (listés un par un) : chaque
    ligne du décompte servi qui n'est pas nulle, avec son sens. */
export function lignesDecompte(f) {
  const d = f.decompte ?? {}
  const ecart = enCentimes(d.ecart)
  return [
    ['Notes de débit', d.notes_debit, 1],
    ['Escompte accordé', d.escomptes, -1],
    ['Avances affectées', d.avances, -1],
    ['Avoirs', d.avoirs ?? f.avoirs_total, -1],
    ['Retenue à la source', d.retenues_subies, -1],
    ['Abandon de créance', d.abandons, -1],
    ['Retenue de garantie, due plus tard', d.retenue_garantie, -1],
    [ecart < 0 ? 'Trop-perçu' : f.statut === 'annulee' ? 'Facture annulée' : 'Soldée sans paiement noté', d.ecart, -1],
  ].filter(([, valeur]) => enCentimes(valeur) !== 0)
    .map(([libelle, valeur, sens]) => ({ libelle, ...signe(enCentimes(valeur), sens) }))
}
