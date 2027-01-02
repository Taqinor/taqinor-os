import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import contrat from '../../../../../backend/django_core/apps/portail/contract_samples/liens_envoyes.json'
import remise from '../../../../../backend/django_core/apps/portail/contract_samples/lien_suivi_a_remettre.json'

vi.mock('../../../api/portailApi', () => ({ default: {
  dossier: { lien: vi.fn(), ouvrirLien: vi.fn(), fermerLien: vi.fn() },
  admin: { liensEnvoyes: { liste: vi.fn(), remettreSuivi: vi.fn(), couperSuivi: vi.fn() } },
} }))
import portailApi from '../../../api/portailApi'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { toast } from '../../../ui'
import LiensEnvoyesAdmin from './LiensEnvoyesAdmin'

const { exemple: suivi, exemple_dossier: dossier } = contrat
const ouvrir = (lignes, props) => {
  portailApi.admin.liensEnvoyes.liste.mockResolvedValue({ data: lignes })
  render(<MemoryRouter><ThemeProvider><ConfirmProvider><LiensEnvoyesAdmin {...props} /></ConfirmProvider></ThemeProvider></MemoryRouter>)
}
const bouton = async (nom) => (await screen.findAllByRole('button', { name: nom }))[0]

beforeEach(() => {
  portailApi.admin.liensEnvoyes.remettreSuivi.mockResolvedValue({ data: remise.exemple })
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

  it('MAQ-1 — « Votre dossier » redemandé : « Copier » en refait un neuf et relit la liste', async () => {
    const ecrire = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: ecrire } })
    portailApi.dossier.ouvrirLien.mockResolvedValue({ data: { url: 'https://exemple.test/dossier/neuf', message: 'Bonjour Nadia Alaoui, voici votre dossier : https://exemple.test/dossier/neuf' } })
    ouvrir([{ ...dossier, ouvert: false, demande_le: '2027-01-02' }])
    expect((await screen.findAllByText('Nouveau lien demandé')).length).toBeGreaterThan(0)
    fireEvent.click(await bouton(/Copier le message et le lien de Nadia Alaoui/))
    await waitFor(() => expect(ecrire).toHaveBeenCalledWith('Bonjour Nadia Alaoui, voici votre dossier : https://exemple.test/dossier/neuf'))
    await waitFor(() => expect(portailApi.admin.liensEnvoyes.liste).toHaveBeenCalledTimes(2))
    vi.unstubAllGlobals()
  })

  it('questions M et S — la commerciale envoie et copie le lien de ses clients, sans pouvoir le couper', async () => {
    ouvrir([suivi, { ...suivi, id: 99, annule: true }], { commerciale: true })
    expect((await screen.findAllByText('Chantier annulé')).length).toBeGreaterThan(0)
    expect(await bouton(/^Envoyer à Nadia Alaoui/)).toBeInTheDocument()
    expect(await bouton(/^Copier/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Couper/ })).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/demandez à un responsable/)).toBeInTheDocument()
  })

  it('MAQ-4 — trois vues comptées : tous, redemandés, pas encore ouverts', async () => {
    ouvrir([suivi, { ...dossier, client_nom: 'Omar Tazi' }])
    fireEvent.click(await screen.findByRole('button', { name: 'Nouveau lien demandé · 1' }))
    expect(screen.queryByText('Omar Tazi')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pas encore ouverts · 1' }))
    expect(screen.queryAllByText('Omar Tazi').length).toBeGreaterThan(0)
    expect(screen.queryByText('Nadia Alaoui')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tous · 2' }))
    expect(screen.queryAllByText('Nadia Alaoui').length).toBeGreaterThan(0)
  })

  it('« Envoyer » puis « Ouvrir WhatsApp » : deux gestes, avec le lien neuf', async () => {
    const fenetre = vi.spyOn(window, 'open').mockReturnValue(null)
    ouvrir([suivi])
    fireEvent.click(await bouton(/Envoyer à Nadia Alaoui/))
    const dialogue = await screen.findByRole('dialog')
    expect(dialogue).toHaveTextContent(remise.exemple.message)
    expect(portailApi.admin.liensEnvoyes.remettreSuivi).toHaveBeenCalledWith(31, false, undefined)
    expect(fenetre).not.toHaveBeenCalled()
    fireEvent.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(fenetre).toHaveBeenCalledWith(remise.exemple.wa_url, '_blank', 'noopener')
    // La demande du client est close par l'envoi, pas par la lecture du message.
    expect(portailApi.admin.liensEnvoyes.remettreSuivi.mock.calls).toEqual([[31, false, undefined], [31, true]])
  })

  it('BUR-3 — client sans numéro : aucun WhatsApp vide, la raison est dite', async () => {
    portailApi.admin.liensEnvoyes.remettreSuivi.mockResolvedValue({
      data: { ...remise.exemple, wa_url: null, motif: "Ce client n'a pas de numéro." } })
    const dit = vi.spyOn(toast, 'error')
    ouvrir([suivi])
    fireEvent.click(await bouton(/Envoyer à Nadia Alaoui/))
    await waitFor(() => expect(dit).toHaveBeenCalledWith(expect.stringMatching(/pas de numéro.*Copiez le lien/)))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('« Votre dossier » montre des montants : jamais proposé au numéro du chantier', async () => {
    ouvrir([dossier])
    await bouton(/Copier le message et le lien de Nadia Alaoui/)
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

  it('question V — lien coupé : qui et quand, puis une confirmation, avant un lien neuf', async () => {
    const coupe = contrat.exemple_coupe
    ouvrir([coupe, { ...coupe, id: 33, demande_le: '2027-01-02' }], { commerciale: true })
    expect((await screen.findAllByText('Lien coupé, le client en demande un nouveau')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Pas encore')).toBeNull()
    expect((await screen.findAllByText(/par Salma Idrissi, le/)).length).toBeGreaterThan(0)
    fireEvent.click(await bouton(/^Envoyer à Nadia Alaoui/))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(/coupé par Salma Idrissi le/)
    expect(portailApi.admin.liensEnvoyes.remettreSuivi).not.toHaveBeenCalled()
    await new Promise((r) => { setTimeout(r, 450) })
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Laisser coupé' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(portailApi.admin.liensEnvoyes.remettreSuivi).not.toHaveBeenCalled()
    fireEvent.click(await bouton(/^Envoyer à Nadia Alaoui/))
    const encore = await screen.findByRole('alertdialog')
    await new Promise((r) => { setTimeout(r, 450) })
    fireEvent.click(within(encore).getByRole('button', { name: 'Donner un nouveau lien' }))
    await waitFor(() => expect(portailApi.admin.liensEnvoyes.remettreSuivi).toHaveBeenCalledWith(32, false, 812))
  })

  it('chantier annulé : aucun lien à refaire, la fiche à ouvrir', async () => {
    ouvrir([{ ...suivi, annule: true }])
    expect((await screen.findAllByText('Client à rappeler')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Envoyer|Copier le lien/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: /Chantier annulé/ })[0]).toHaveAttribute('href', '/chantiers?id=12')
  })
})

describe('F4 — la recherche', () => {
  it('trouve par le nom du client puis par la référence du chantier', async () => {
    ouvrir([suivi, { ...dossier, client: 77, client_nom: 'Autre Personne' }])
    await screen.findAllByText('Autre Personne')
    fireEvent.change(screen.getAllByPlaceholderText('Rechercher…')[0], { target: { value: suivi.client_nom } })
    await waitFor(() => expect(screen.queryByText('Autre Personne')).toBeNull())
    expect(screen.getAllByText(suivi.client_nom).length).toBeGreaterThan(0)
    fireEvent.change(screen.getAllByPlaceholderText('Rechercher…')[0], { target: { value: suivi.objet } })
    await waitFor(() => expect(screen.getAllByText(suivi.client_nom).length).toBeGreaterThan(0))
    expect(screen.queryByText('Autre Personne')).toBeNull()
  })
})
