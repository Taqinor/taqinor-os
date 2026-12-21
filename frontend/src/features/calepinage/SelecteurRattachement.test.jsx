import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../api/crmApi', () => ({
  default: { getLeads: vi.fn(), searchClients: vi.fn() },
}))

import crmApi from '../../api/crmApi'
import { reponseContrat } from '../../test/fixtures/contractSamples'
import SelecteurRattachement from './SelecteurRattachement'

beforeEach(() => { vi.clearAllMocks() })

describe('SelecteurRattachement (ACAL181)', () => {
  it('cherche les leads au SERVEUR et rend l’id choisi', async () => {
    // CRXB1 — la liste des leads porte son contrat (crm/lead_list.json) : la
    // charge utile vient de l'exemple committé, jamais retapée (PACT13).
    crmApi.getLeads.mockResolvedValue(reponseContrat('crm', 'lead_list'))
    const onChange = vi.fn()
    render(<SelecteurRattachement genre="lead" onChange={onChange} />)
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByText('Alaoui Karim'))
    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(crmApi.getLeads).toHaveBeenCalled()
    expect(onChange.mock.calls[0][0]).toBe('1489')
  })

  it('cherche les clients par searchClients et affiche le libellé courant', async () => {
    crmApi.searchClients.mockResolvedValue({ data: { results: [
      { id: 9, nom: 'Atlas', adresse: 'Casablanca' },
    ] } })
    const onChange = vi.fn()
    render(<SelecteurRattachement genre="client" valeur={3} libelle="Client actuel"
      onChange={onChange} />)
    expect(screen.getByRole('combobox')).toHaveTextContent('Client actuel')
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByText('Atlas'))
    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(crmApi.searchClients).toHaveBeenCalled()
    expect(onChange.mock.calls[0][0]).toBe('9')
  })

  it('T4-V1-011 — aucun client trouvé : la phrase dit ce que couvre la recherche et quoi faire', async () => {
    crmApi.searchClients.mockResolvedValue({ data: { results: [] } })
    render(<SelecteurRattachement genre="client" onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.type(screen.getByPlaceholderText('Rechercher…'), 'sans adresse')
    expect(await screen.findByText(
      'Aucun de vos clients ne correspond (vos clients : ceux que vous avez créés ou liés à vos leads et devis). Vérifiez l’orthographe, ou créez le client dans CRM › Clients.',
    )).toBeInTheDocument()
  })

  it('T4-V1-011 — la recherche d’entreprise rend aussi leads et fournisseurs : seuls les CLIENTS sont proposés', async () => {
    crmApi.searchClients.mockResolvedValue({ data: { results: [
      { source: 'lead', id: 41, nom: 'Atlas lead' },
      { source: 'fournisseur', id: 7, nom: 'Atlas fournisseur' },
      { source: 'client', id: 9, nom: 'Atlas client' },
    ] } })
    render(<SelecteurRattachement genre="client" onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('combobox'))
    expect(await screen.findByText('Atlas client')).toBeInTheDocument()
    expect(screen.queryByText('Atlas lead')).toBeNull()
    expect(screen.queryByText('Atlas fournisseur')).toBeNull()
  })

  it('D-ACAL-228 — un refus 403 de la recherche de lead dit quoi faire, sans « status code »', async () => {
    crmApi.getLeads.mockRejectedValue(Object.assign(new Error('Request failed with status code 403'), {
      response: { status: 403, data: { detail: 'Vous n’avez pas la permission.' } },
    }))
    render(<SelecteurRattachement genre="lead" onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('combobox'))
    expect(await screen.findByText(/Votre rôle ne permet pas de chercher un lead/)).toBeInTheDocument()
    expect(screen.queryByText(/status code/)).toBeNull()
  })
})
