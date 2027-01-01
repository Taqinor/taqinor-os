/* Les libellés du suivi commercial, écrits une seule fois. */
import { formatPersonName } from '../../../lib/format'

/** L5S-184 — un collègue tel qu'on l'affiche (`assignable-users`) : ses prénom et nom, sinon le `nom` servi ;
 *  l'identifiant de connexion seulement si rien d'autre n'est servi. */
export const nomPersonne = (u) => formatPersonName(u?.first_name, u?.last_name) || u?.nom || u?.username || ''

/** Le canal d'une touche (`etape.canal`), tel qu'il s'affiche. */
export const CANAL_LABELS = {
  appel: 'Appel',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  visite: 'Visite',
}

/** Les périodes offertes par le contrôle du suivi et la vue d'équipe. */
export const PERIODES_SUIVI = [
  { value: 7, label: '7 jours' },
  { value: 14, label: '14 jours' },
  { value: 30, label: '30 jours' },
]

// Les quatre raisons de « Classer » (maquette, D-SUIVI-15), chacune avec son code serveur (`Lead.ParcRaison`).
export const RAISONS_CLASSER = [
  ['pas_maintenant_sans_date', 'Projet repoussé'],
  ['trop_cher', 'Trop cher pour lui'],
  ['achete_ailleurs', 'Déjà équipé'],
  ['injoignable', 'Injoignable après plusieurs essais'],
]

/* L5S-161 — l'adresse du contrôle en page entière : la route du cockpit, sans entrée de plus au module. */
export const ADRESSE_CONTROLE = '/crm/cockpit?vue=controle'

/* L5S-165 — « Poser une suite » : les suivis que la route `relance/initialiser/` sait commencer. */
export const SUIVIS_A_POSER = [
  ['contact', 'Prise de contact'],
  ['apres_devis', 'Après devis'],
  ['reveil', 'Réveil'],
]
