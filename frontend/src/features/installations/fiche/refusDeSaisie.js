import { MESSAGE_ECRITURE_EXPIREE, getApiError } from '../../../lib/apiError'

/* T10-3 — le refus d'enregistrer la fiche, avec le nom du champ tel que l'écran l'écrit et sans
   tournure technique (« Horaires acces : Assurez-vous que ce champ comporte… »). */
const CHAMPS = {
  site_adresse: 'Adresse du site', site_ville: 'Ville', contact_site_nom: 'Contact sur site',
  contact_site_telephone: 'Téléphone du contact', acces_instructions: 'Consignes d’accès', horaires_acces: 'Horaires d’accès',
  date_pose_prevue: 'Pose prévue le', date_pose_reelle: 'Pose réelle le', puissance_installee_kwc: 'Puissance installée (kWc)',
  labour_jours_estimes: 'Jours-homme estimés', labour_jours_reels: 'Jours-homme réels', regime_8221: 'Régime',
  niveau_tension: 'Niveau de tension', puissance_souscrite_kva: 'Puissance souscrite (kVA)', raccordement_reseau: 'Raccordement au réseau',
  dossier_statut: 'Statut du dossier', dossier_reference: 'Référence / N° de dossier', dossier_operateur: 'Opérateur / interlocuteur',
  dossier_date_depot: 'Date de dépôt', dossier_date_approbation: 'Date d’approbation', notes: 'Notes',
}
const enClair = (message) => String(message)
  .replace(/^Assurez-vous que ce champ comporte au plus (\d+) caractères?.*$/, '$1 caractères au plus, raccourcissez le texte.')

/** `corps` : ce que rend le thunk (`response.data`, ou le message d'axios sans réponse). */
export function refusDeSaisie(corps, repli) {
  if (typeof corps === 'string' && /^timeout of \d+ms exceeded$/.test(corps)) return MESSAGE_ECRITURE_EXPIREE
  const { message, fieldErrors } = getApiError({ response: { data: corps } }, repli)
  const phrases = Object.entries(fieldErrors ?? {}).filter(([cle]) => Object.hasOwn(CHAMPS, cle))
    .map(([cle, texte]) => `${CHAMPS[cle]} : ${enClair(texte)}`)
  return phrases.length ? phrases.join(' ') : message
}
