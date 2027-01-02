// L'aperçu d'un e-mail suit la saisie, avant l'enregistrement ; le texte
// affiché est celui que rend le serveur, jamais un rendu refait à l'écran.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('../../api/parametresApi', () => ({ default: { apercuEmail: vi.fn(), essaiEmail: vi.fn() } }))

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

  it('« M’envoyer un essai » envoie le texte affiché et dit à quelle adresse', async () => {
    parametresApi.essaiEmail.mockResolvedValue({ data: { envoye_a: 'karim@atlas.ma' } })
    const { rerender } = render(<EmailApercu modele={MODELE} />)
    ouvrir()
    await screen.findByText('Rendu : Facture {reference}')
    fireEvent.click(screen.getByRole('button', { name: "M'envoyer un essai" }))
    expect(await screen.findByText(/Essai envoyé à karim@atlas\.ma/)).toBeInTheDocument()
    expect(parametresApi.essaiEmail).toHaveBeenCalledTimes(1)
    const [envoye] = parametresApi.essaiEmail.mock.calls[0]
    expect(envoye).toMatchObject({ cle: 'facture', langue: 'fr', sujet: 'Facture {reference}' })
    expect(JSON.stringify(envoye)).not.toContain('@')
    // Le texte a changé depuis : la phrase ne parle plus de lui.
    rerender(<EmailApercu modele={{ ...MODELE, sujet: 'Autre' }} />)
    await waitFor(() => expect(screen.queryByText(/Essai envoyé/)).toBeNull())
  })

  it('dit clairement pourquoi un essai n’est pas parti', async () => {
    parametresApi.essaiEmail.mockRejectedValue({ response: {
      status: 409, headers: {}, data: { detail: "L'envoi d'e-mails n'est pas encore branché : aucun essai n'est parti." },
    } })
    render(<EmailApercu modele={MODELE} />)
    ouvrir()
    await screen.findByText('Rendu : Facture {reference}')
    fireEvent.click(screen.getByRole('button', { name: "M'envoyer un essai" }))
    expect(await screen.findByText(/pas encore branché/)).toBeInTheDocument()
  })
})
