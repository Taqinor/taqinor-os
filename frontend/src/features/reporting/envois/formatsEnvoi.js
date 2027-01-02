import { formatDate, formatDateTime } from '../../../lib/format'

/* D16 — textes de l'écran « Envois programmés » (jamais de code brut). */

export const HEURE_PAR_DEFAUT = 6

export const TON_STATUT = {
  envoye: 'success', echec: 'danger', non_configure: 'warning',
  sans_destinataire: 'warning', rien_a_envoyer: 'neutral',
}

export const libelle = (choix, valeur) => choix.find(([v]) => v === valeur)?.[1] ?? valeur

export function periodeTexte(du, au) {
  if (!au) return ''
  if (!du) return `au ${formatDate(au)}`
  if (du === au) return `du ${formatDate(du)}`
  return `du ${formatDate(du)} au ${formatDate(au)}`
}

export function rythmeTexte(rapport) {
  const heure = `à ${rapport.heure_envoi ?? HEURE_PAR_DEFAUT} h`
  if (rapport.schedule === 'daily') return `chaque jour ${heure}`
  if (rapport.schedule === 'weekly') return `chaque lundi ${heure}`
  if (rapport.schedule === 'monthly') {
    const jour = rapport.jour_du_mois ?? 1
    return `chaque ${jour === 1 ? '1er' : jour} du mois ${heure}`
  }
  return 'Non programmé'
}

export const dateHeure = (iso) => (iso ? formatDateTime(iso) : '')

export const adressesDe = (texte) => String(texte ?? '')
  .split(/[,;\n]/).map((a) => a.trim()).filter(Boolean)

/** Même numéro, écrit « 06 12 34 56 78 » ou « +212612345678 ». */
export const cleNumero = (numero) => String(numero ?? '').replace(/\D/g, '')
  .replace(/^00/, '').replace(/^212/, '').replace(/^0+/, '')

/** Comment un collègue est désigné sur ce canal : adresse ou numéro. */
export const CONTACT = {
  email: { champ: 'email', cle: (a) => a.toLowerCase() },
  whatsapp: { champ: 'telephone', cle: cleNumero },
}

export function destinatairesTexte(rapport, collegues) {
  const whatsapp = rapport.canal === 'whatsapp'
  const { champ, cle } = CONTACT[whatsapp ? 'whatsapp' : 'email']
  const noms = new Map(collegues.filter((c) => c[champ]).map((c) => [cle(c[champ]), c.nom]))
  const liste = adressesDe(whatsapp ? rapport.destinataires_whatsapp : rapport.recipients)
    .map((a) => noms.get(cle(a)) ?? a)
  return liste.join(', ') || 'Aucun destinataire'
}
