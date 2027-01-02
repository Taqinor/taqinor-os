import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import LiensASigner from './LiensASigner.jsx'
import { bilanDuLot, liensDe } from './liensSignature'

/* N1 — jamais « envoyé » quand rien n'est parti : circuit, liste et envoi en masse. */
const personne = (nom, extra) => ({
  id: nom, nom, email: `${nom}@x.ma`, role: 'signataire', statut: 'notifie', lien_signature: `https://erp/${nom}`, ...extra })

describe('LiensASigner', () => {
  it('circuit : chacun a son lien, et seul un envoi raté demande un geste', () => {
    render(<LiensASigner demande={{ routage: 'sequentiel', signataires: [
      personne('alice', { email_envoye: false }), personne('karim', { statut: 'en_attente', email_envoye: null }),
      personne('omar', { role: 'copie', email_envoye: true }), personne('zineb', { statut: 'signe' })] }} />)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByLabelText('Lien de signature de karim')).toHaveValue('https://erp/karim')
    expect(screen.getByText('Le courriel est parti à omar@x.ma.')).toBeInTheDocument()
    expect(screen.queryByText('zineb')).toBeNull()
    expect(screen.getByText(/Chaque signataire signe à son tour/)).toBeInTheDocument()
  })

  it('relue plus tard, la demande donne son lien sans rien affirmer de l’envoi', () => {
    const demande = { id: 3, signataire_nom: 'Leïla', signataire_email: 'l@x.ma', lien_signature: 'https://erp/l', email_envoye: null }
    render(<LiensASigner demande={demande} />)
    expect(screen.getByLabelText('Lien de signature de Leïla')).toBeInTheDocument()
    expect(screen.queryByText(/courriel/i)).toBeNull()
    // Un collègue ne reçoit pas le lien : rien à lui proposer.
    expect(liensDe({ ...demande, lien_signature: undefined })).toEqual([])
  })

  it('envoi en masse : les courriels non partis sont comptés à part', () => {
    const lot = (...partis) => ({ total: 3, nb_envoyes: 2, resultats: [
      ...partis.map((p) => ({ ok: true, email_envoye: p })), { ok: false }] })
    expect(bilanDuLot(lot(true, true))).toEqual([true, '2 demande(s) créée(s) sur 3, 2 courriel(s) parti(s).'])
    const [reussi, phrase] = bilanDuLot(lot(true, false))
    expect(reussi).toBe(false)
    expect(phrase).toContain('1 courriel(s) non parti(s)')
  })
})
