import { noterChoixPush, subscribeToPush } from '../../pwa/pushSubscribe'

const MESSAGES = {
  denied: 'Votre navigateur bloque les notifications de ce site. Autorisez-les dans ses réglages, puis réessayez.',
  unconfigured: 'L’envoi sur les appareils n’est pas encore branché.',
  unsupported: 'Ce navigateur ne sait pas afficher de notifications.',
}

/* Abonne vraiment cet appareil, depuis les réglages comme depuis la cloche
   (NT-29). À appeler dans le clic : iPhone l’exige. */
export async function activerPush() {
  const res = await subscribeToPush()
  if (!res.ok) {
    return { ok: false, message: MESSAGES[res.reason] || 'L’activation n’a pas abouti. Réessayez.' }
  }
  noterChoixPush(true)
  return { ok: true, message: 'Cet appareil vous préviendra.' }
}

export const surTelephone = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
