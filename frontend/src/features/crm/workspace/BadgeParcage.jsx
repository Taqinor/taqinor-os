import { Badge } from '../../../ui'

/* ACVI74 — l'état de parcage SERVI (`parc_etat`, `parc_raison`, `parc_jusqu_au`,
   contrat `crm/contract_samples/lead.json`), lu sur la carte kanban et le rail :
   écrit par le seul `parquer_lead` côté serveur, jamais ici. */
const RAISONS = {
  injoignable: 'Injoignable après plusieurs essais',
  pas_maintenant_sans_date: 'Projet repoussé',
  plus_tard_date: 'Plus tard (date du client)',
  budget: 'Budget',
  trop_cher: 'Trop cher pour lui',
  concurrent: 'Concurrent',
  achete_ailleurs: 'Déjà équipé',
  non_proprietaire: 'Non propriétaire',
  pas_de_toit: 'Pas de toit',
  technique: 'Raison technique',
  faux_numero: 'Faux numéro',
  doublon: 'Doublon',
  test: 'Fiche de test',
  archive_odoo: 'Contact Odoo froid archivé',
  liste_froide_sans_reponse: 'Liste froide : deux appels sans réponse',
}

// Une date seule, sans fuseau : jamais décalée d'un jour par un `new Date()`.
const jourFr = (iso) => iso.split('-').reverse().join('/')

export default function BadgeParcage({ lead, archive = 'Archive' }) {
  const etat = lead?.parc_etat
  if (!etat) return null
  const libelle = etat === 'standby'
    ? (lead.parc_jusqu_au ? `En attente jusqu'au ${jourFr(lead.parc_jusqu_au)}` : 'En attente')
    : { nurture: 'Nurture', archive }[etat] ?? etat
  const raison = RAISONS[lead.parc_raison]
  return (
    <Badge tone="neutral" data-testid="badge-parcage" title={raison}>{libelle}</Badge>
  )
}
