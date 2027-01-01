// L'aperçu d'un e-mail suit la saisie, avant l'enregistrement ; le texte
// affiché est celui que rend le serveur, jamais un rendu refait à l'écran.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('../../api/parametresApi', () => ({ default: { apercuEmail: vi.fn() } }))

import parametresApi from '../../api/parametresApi'
import EmailApercu from './EmailApercu'

const MODELE = {
  cle: 'facture', label: 'Facture', sujet: 'Facture {reference}', corps: 'Bonjour {nom}',
  sujet_en: '', corps_en: '', sujet_ar: '', corps_ar: '',
}
const reponse = (champs) => ({
  data: { sujet: 'Facture EXEMPLE-001', corps: 'Bonjour Alami', remplaces: [], repli_francais: false, ...champs },
})
const ouvrir = () => fireEvent.click(screen.getByRole('button', { name: "Voir l'aperçu" }))

describe("EmailApercu : l'aperçu avant l'enregistrement", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    parametresApi.apercuEmail.mockImplementation((corps) => Promise.resolve(
      reponse({ sujet: `Rendu : ${corps.sujet}` })))
  })
  afterEach(cleanup)

  it('ne demande rien tant que l’aperçu est fermé', () => {
    render(<EmailApercu modele={MODELE} />)
    expect(parametresApi.apercuEmail).not.toHaveBeenCalled()
  })

  it('suit la saisie sans attendre l’enregistrement', async () => {
    const { rerender } = render(<EmailApercu modele={MODELE} />)
    ouvrir()
    expect(await screen.findByText('Rendu : Facture {reference}')).toBeInTheDocument()
    rerender(<EmailApercu modele={{ ...MODELE, sujet: 'Nouveau sujet' }} />)
    expect(await screen.findByText('Rendu : Nouveau sujet')).toBeInTheDocument()
    expect(screen.queryByText('Rendu : Facture {reference}')).toBeNull()
  })

  it('montre chaque langue et dit quand le français part à la place', async () => {
    render(<EmailApercu modele={MODELE} />)
    ouvrir()
    await screen.findByText('Rendu : Facture {reference}')
    parametresApi.apercuEmail.mockResolvedValue(reponse({ repli_francais: true }))
    fireEvent.click(screen.getByRole('radio', { name: 'Arabe' }))
    expect(await screen.findByText(/le client reçoit le texte français/)).toBeInTheDocument()
    expect(parametresApi.apercuEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({ cle: 'facture', langue: 'ar' }))
  })

  it('dit quand le texte standard part à la place du texte saisi', async () => {
    parametresApi.apercuEmail.mockResolvedValue(reponse({ corps: '', remplaces: ['corps'] }))
    render(<EmailApercu modele={MODELE} />)
    ouvrir()
    expect(await screen.findByText(/envoie son texte standard à la place/)).toBeInTheDocument()
  })

  it('montre le refus du serveur au lieu d’un ancien aperçu', async () => {
    const { rerender } = render(<EmailApercu modele={MODELE} />)
    ouvrir()
    await screen.findByText('Rendu : Facture {reference}')
    parametresApi.apercuEmail.mockRejectedValue({
      response: { status: 400, data: { corps: ['Mot inconnu : {xyz}.'] }, headers: {} },
    })
    rerender(<EmailApercu modele={{ ...MODELE, corps: '{xyz}' }} />)
    expect(await screen.findByText(/Mot inconnu : \{xyz\}/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Rendu : Facture {reference}')).toBeNull())
  })
})
