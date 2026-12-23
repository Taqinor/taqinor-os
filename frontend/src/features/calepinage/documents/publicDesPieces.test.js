import { describe, expect, it } from 'vitest'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import {
  PUBLIC_CLIENT, PUBLIC_DISTRIBUTEUR, PUBLIC_INTERNE, PUBLIC_POSE, publicDeLaPiece,
} from './publicDesPieces'

/* D107-9 — chaque pièce des deux inventaires dit à qui elle s'adresse ; un code neuf sans public fait échouer ce test. */
describe('publicDesPieces', () => {
  it('donne un public à chaque pièce des deux inventaires servis', () => {
    const publics = [PUBLIC_CLIENT, PUBLIC_POSE, PUBLIC_DISTRIBUTEUR, PUBLIC_INTERNE]
    const codes = [
      ...exempleContrat('calepinage', 'calepinage_documents', 'exemple').documents,
      ...exempleContrat('calepinage', 'calepinage_sorties', 'exemple').sorties,
    ].map((e) => e.code)
    expect(codes.length).toBeGreaterThan(0)
    for (const code of codes) expect(publics, code).toContain(publicDeLaPiece(code))
  })

  it('nomme le destinataire, et ne le devine jamais', () => {
    expect(publicDeLaPiece('manuel_proprietaire')).toBe('Pour le client')
    expect(publicDeLaPiece('plan_pose_pdf')).toBe('Pour l’équipe de pose')
    expect(publicDeLaPiece('schema_unifilaire')).toBe('Pour le distributeur d’électricité')
    expect(publicDeLaPiece('presentation_compacte')).toBe('Usage interne')
    expect(publicDeLaPiece('piece_inconnue')).toBeNull()
  })
})
