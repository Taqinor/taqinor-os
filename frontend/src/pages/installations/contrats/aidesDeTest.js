// Aides communes aux tests de l'onglet Contrats (jamais importées par un écran).
import { beforeEach, afterEach, vi } from 'vitest'
import { toast } from '../../../ui'

/** Pose, pour chaque cas du `describe` appelant, un espion muet sur le toast de
 *  succès et sur celui d'avertissement ; rend l'objet `{ succes, avertir }`
 *  (rempli avant chaque cas, rendu au vrai toast après). */
export function espionnerToasts() {
  const espions = {}
  beforeEach(() => {
    espions.succes = vi.spyOn(toast, 'success').mockImplementation(() => {})
    espions.avertir = vi.spyOn(toast, 'warning').mockImplementation(() => {})
  })
  afterEach(() => { espions.succes.mockRestore(); espions.avertir.mockRestore() })
  return espions
}
