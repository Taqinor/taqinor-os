import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import contrat from '../../../../../backend/django_core/apps/portail/contract_samples/liens_envoyes.json'

vi.mock('../../../api/portailApi', () => ({ default: {
  dossier: { lien: vi.fn(), fermerLien: vi.fn() },
  admin: { liensEnvoyes: { liste: vi.fn(), couperSuivi: vi.fn() } },
} }))
vi.mock('../../../api/installationsApi', () => ({ default: {
  getLienClientIntervention: vi.fn(), getLienWhatsappChantier: vi.fn(),
} }))
import portailApi from '../../../api/portailApi'
import installationsApi from '../../../api/installationsApi'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'

const { exemple: suivi, exemple_dossier: dossier } = contrat
const ouvrir = (lignes) => {
  portailApi.admin.liensEnvoyes.liste.mockResolvedValue({ data: lignes })
  render(<MemoryRouter><ThemeProvider><ConfirmProvider><LiensEnvoyesAdmin /></ConfirmProvider></ThemeProvider></MemoryRouter>)
}
const bouton = async (nom) => (await screen.findAllByRole('button', { name: nom }))[0]

beforeEach(() => {
  installationsApi.getLienClientIntervention.mockResolvedValue({ data: { url: 'https://x.test/intervention/neuf' } })
  installationsApi.getLienWhatsappChantier.mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000' } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PT-44 — les liens envoyés', () => {
  it('dit qui redemande un lien, et si le client a ouvert sa page', async () => {
    ouvrir([suivi, dossier])
    expect((await screen.findAllByText('Nouveau lien demandé')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Dernière fois/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pas encore').length).toBeGreaterThan(0)
    expect(screen.queryByText(/jeton|token/i)).toBeNull()
  })

  it('« Envoyer » puis « Ouvrir WhatsApp » : deux gestes, avec le lien neuf', async () => {
    const fenetre = vi.spyOn(window, 'open').mockReturnValue(null)
    ouvrir([suivi])
    fireEvent.click(await bouton(/Envoyer à Nadia Alaoui/))
    const dialogue = await screen.findByRole('dialog')
    expect(dialogue).toHaveTextContent('https://x.test/intervention/neuf')
    expect(installationsApi.getLienWhatsappChantier).toHaveBeenCalledWith(12, expect.stringContaining('/neuf'))
    expect(fenetre).not.toHaveBeenCalled()
    fireEvent.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(fenetre).toHaveBeenCalledWith('https://wa.me/212600000000', '_blank', 'noopener')
  })

  it('« Votre dossier » montre des montants : jamais proposé au numéro du chantier', async () => {
    ouvrir([dossier])
    await bouton(/Copier le lien de Nadia Alaoui/)
    expect(screen.queryByRole('button', { name: /Envoyer/ })).toBeNull()
  })

  it('couper demande confirmation, puis ferme le bon lien', async () => {
    portailApi.admin.liensEnvoyes.couperSuivi.mockResolvedValue({})
    ouvrir([{ ...suivi, ouvert: true, demande_le: null }])
    fireEvent.click(await bouton(/Couper le lien de Nadia Alaoui/))
    const dialogue = await screen.findByRole('alertdialog')
    expect(portailApi.admin.liensEnvoyes.couperSuivi).not.toHaveBeenCalled()
    await new Promise((r) => { setTimeout(r, 450) })
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Couper le lien' }))
    await waitFor(() => expect(portailApi.admin.liensEnvoyes.couperSuivi).toHaveBeenCalledWith(31))
  })

  it('chantier annulé : aucun lien à refaire, la fiche à ouvrir', async () => {
    ouvrir([{ ...suivi, annule: true }])
    expect((await screen.findAllByText('Client à rappeler')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Envoyer|Copier le lien/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: /Chantier annulé/ })[0]).toHaveAttribute('href', '/chantiers?id=12')
  })
})
