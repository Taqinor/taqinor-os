/* TR-36, TR-37, TR-68 — débloquer un compte, fermer tous ses appareils : mêmes gestes dans la liste et la fiche. */
import api from '../../api/axios'
import { toast } from '../../ui/confirm'
import { frenchError } from '../../lib/frenchError'
import { de } from '../../features/onboarding/priseEnMain/outils'
import { motDePasseReserve, nomDe } from './roleReserveDirecteur'

/** Le compte a-t-il des appareils qu'on peut fermer ? Jamais les siens (« Sécurité du compte »), ni ceux
 *  d'un Directeur sans en être un. Règle serveur : `authentication/services.py::exiger_deconnexion`. */
export const peutFermerAppareils = (compte, { soi, estDirecteur }) => compte.is_active && !!compte.last_login
  && compte.username !== soi && !motDePasseReserve(compte, estDirecteur)

/** Téléphone perdu : mêmes personnes. Règle serveur : `authentication/services.py::retirer_double_verification`. */
export const peutRetirerDoubleVerification = (compte, { soi, estDirecteur }) => compte.is_active
  && !!compte.totp_enabled && compte.username !== soi && !motDePasseReserve(compte, estDirecteur)

/** Rend le compte, ou `null` si rien n'a été fait. */
export async function retirerDoubleVerification(compte, askConfirm) {
  const ok = await askConfirm({
    title: `Retirer la double vérification ${de(nomDe(compte))} ?`,
    description: 'Pour un téléphone perdu ou changé. La personne se connecte avec son mot de passe seul, et la réactive dans « Mon compte ». Elle est prévenue et votre geste est noté. Vérifiez d\'abord que c\'est bien elle qui le demande. Téléphone perdu : fermez aussi tous ses appareils.',
    confirmLabel: 'Retirer la double vérification',
    cancelLabel: 'Annuler',
    destructive: true,
  })
  if (!ok) return null
  try {
    const { data } = await api.post(`/users/${compte.id}/retirer-double-verification/`, {}, { suppressErrorToast: true })
    toast.success(`La double vérification ${de(nomDe(compte))} est retirée.`)
    return data
  } catch (err) {
    toast.error(frenchError(err, 'La double vérification n\'a pas été retirée.'))
    return null
  }
}

/** Rend le compte débloqué, ou `null` si le serveur a refusé. */
export async function debloquerCompte(compte) {
  try {
    const { data } = await api.post(`/users/${compte.id}/debloquer/`, {}, { suppressErrorToast: true })
    toast.success(`Le compte ${de(nomDe(compte))} est débloqué : la personne peut se connecter.`)
    return data
  } catch (err) {
    toast.error(frenchError(err, 'Déblocage impossible.'))
    return null
  }
}

export async function fermerAppareils(compte, askConfirm) {
  const ok = await askConfirm({
    title: `Fermer tous les appareils ${de(nomDe(compte))} ?`,
    description: 'La personne est déconnectée tout de suite partout : téléphone, ordinateur, tablette. Son compte reste ouvert, elle se reconnecte avec son mot de passe. Un travail non enregistré est perdu.',
    confirmLabel: 'Fermer les appareils',
    cancelLabel: 'Annuler',
    destructive: true,
  })
  if (!ok) return
  try {
    const { data } = await api.post(`/users/${compte.id}/fermer-appareils/`, {}, { suppressErrorToast: true })
    toast.success(data.fermes === 0
      ? 'Aucun appareil n\'était connecté.'
      : `${data.fermes} ${data.fermes > 1 ? 'appareils fermés' : 'appareil fermé'} pour ${nomDe(compte)}.`)
  } catch (err) {
    toast.error(frenchError(err, 'Les appareils n\'ont pas été fermés.'))
  }
}
