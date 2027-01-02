// Ce que montre la liste des encaissements : vues, recherche, filtres, tri et total.
// Pur (ni React ni réseau) ; les montants sont ceux du serveur, jamais recalculés.
import { dateFr, enCentimes, lireMontantCherche, montantCorrespond, sansAccent, somme, trierPar } from '../triListe.js'
import { montantPropose } from '../factureList/factureHelpers.js'

// AUD132 / AFAC18 — un paiement rejeté OU annulé (erreur de saisie) sort du payé,
// comme il sort de `Facture.montant_paye` côté serveur. Il reste visible et nommé.
export const estRejete = (p) => p.statut === 'rejete'
export const estAnnuleSaisie = (p) => p.statut === 'annule_saisie'
export const estCompte = (p) => !estRejete(p) && !estAnnuleSaisie(p)

export const VUES_PAIEMENTS = [
  { cle: 'tous', libelle: 'Tous' },
  { cle: 'recus', libelle: 'Reçus' },
  { cle: 'rejetes', libelle: 'Rejetés' },
]
const DANS_VUE = { tous: () => true, recus: estCompte, rejetes: estRejete }
export const lireVuePaiements = (brut) => (VUES_PAIEMENTS.some((v) => v.cle === brut) ? brut : 'tous')

export const TRIS_PAIEMENT = ['date', 'client', 'montant']
/** Sans tri demandé : le dernier paiement reçu d'abord. */
export const TRI_PAR_DEFAUT = { cle: 'date', sens: 'desc' }

/** Client, facture, montant ou date (« 05/01 »), puis les réglages de « Filtres ». */
export function chercherPaiements(paiements, { q = '', mode = '', du = '', au = '', client = '' } = {}) {
  const texte = sansAccent(q)
  const montant = lireMontantCherche(q)
  const correspond = (p) => !texte
    || [p.client_nom, p.facture_reference, p.reference].some((v) => sansAccent(v).includes(texte))
    || (texte.includes('/') && dateFr(p.date_paiement).startsWith(texte))
    || (montant !== null && montantCorrespond(p.montant, montant))
  return paiements.filter((p) => {
    const jour = p.date_paiement || ''
    return (!mode || p.mode === mode) && (!client || String(p.client) === client)
      && (!du || jour >= du) && (!au || jour <= au) && correspond(p)
  })
}

export const compterPaiements = (paiements) => Object.fromEntries(
  VUES_PAIEMENTS.map(({ cle }) => [cle, paiements.filter(DANS_VUE[cle]).length]))

const LECTEURS = {
  date: (p) => p.date_paiement ?? '',
  client: (p) => p.client_nom ?? '',
  montant: (p) => enCentimes(p.montant),
}
export const paiementsVisibles = (paiements, vue, tri) =>
  trierPar(paiements.filter(DANS_VUE[vue]), tri ?? TRI_PAR_DEFAUT, LECTEURS)

export const totalRecu = (paiements) => somme(paiements.filter(estCompte), (p) => p.montant)

/** Factures sur lesquelles un paiement peut être noté ; le montant exact cherché d'abord. */
export function facturesAEncaisser(factures, q = '') {
  const texte = sansAccent(q)
  const montant = lireMontantCherche(q)
  const exact = (f) => montant !== null && enCentimes(montantPropose(f)) === enCentimes(montant)
  return factures
    .filter((f) => ['emise', 'en_retard'].includes(f.statut) && f.encaissable !== false && enCentimes(f.montant_du) > 0)
    .filter((f) => !texte || sansAccent(f.client_nom).includes(texte) || sansAccent(f.reference).includes(texte)
      || (montant !== null && (montantCorrespond(montantPropose(f), montant) || montantCorrespond(f.total_ttc, montant))))
    .sort((a, b) => Number(exact(b)) - Number(exact(a))
      || String(a.date_echeance || '9999').localeCompare(String(b.date_echeance || '9999')) || b.id - a.id)
}
