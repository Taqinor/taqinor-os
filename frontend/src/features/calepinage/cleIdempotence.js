/* Lot 69 — la clé d'idempotence d'une CRÉATION envoyée depuis le téléphone (relevé de visite, atelier ou écran mobile).
   Elle est tirée AVANT le premier envoi et gardée tant que le corps ne change pas : si la réponse se perd, le renvoi (ou
   le passage en file) porte la MÊME clé et le serveur rend l'objet déjà créé au lieu d'en créer un second. */
import { makeOpId } from '../../lib/offlineOutbox'

/** `ref` : un `useRef(null)` propre à l'écran. Rend la clé du corps donné ; un corps modifié prend une clé neuve. */
export function cleDuCorps(ref, corps) {
  const empreinte = JSON.stringify(corps)
  if (ref.current?.empreinte !== empreinte) ref.current = { cle: makeOpId(), empreinte }
  return ref.current.cle
}

/** L'envoi a été pris : la création suivante aura sa propre clé. */
export function oublierCle(ref) { ref.current = null }
