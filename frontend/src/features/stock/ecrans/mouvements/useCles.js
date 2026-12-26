/* Une clé d'envoi stable par chose à envoyer : la même à chaque appui, neuve seulement après un succès. */
import { useState } from 'react'
import { makeOpId } from '../../../../lib/offlineOutbox'

export default function useCles() {
  const [cles] = useState(() => new Map())
  return {
    de: (id) => cles.get(id) || cles.set(id, makeOpId()).get(id),
    fini: (id) => cles.delete(id),
  }
}
