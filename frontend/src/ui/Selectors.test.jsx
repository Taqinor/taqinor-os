import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Select, SelectContent, SelectTrigger, SelectValue, SelectItem } from './Select'
import { Combobox } from './Combobox'
import { MultiSelect } from './MultiSelect'
import CarteLeadClient from '../pages/ventes/generator/CarteLeadClient'

/* G126 — États de chargement / erreur des sélecteurs. */
describe('G126 — Select : état de chargement', () => {
  it('affiche un spinner/squelette pendant un chargement asynchrone', () => {
    render(
      <Select defaultOpen>
        <SelectTrigger aria-label="Statut">
          <SelectValue placeholder="Choisir" />
        </SelectTrigger>
        <SelectContent loading loadingText="Chargement…">
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    )
    // L'état chargement est annoncé (role status) et l'item n'est pas rendu.
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getAllByText('Chargement…').length).toBeGreaterThan(0)
    expect(screen.queryByText('A')).not.toBeInTheDocument()
  })

  it('rend les options quand loading=false', () => {
    render(
      <Select defaultOpen>
        <SelectTrigger aria-label="Statut">
          <SelectValue placeholder="Choisir" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Option A</SelectItem>
        </SelectContent>
      </Select>,
    )
    expect(screen.getByText('Option A')).toBeInTheDocument()
  })
})

describe('G126 — Combobox : ligne d’erreur explicite', () => {
  it('affiche une erreur (role alert) au lieu d’un silence « Aucun résultat »', async () => {
    const onSearch = () => Promise.reject(new Error('Réseau indisponible'))
    render(<Combobox onSearch={onSearch} value={null} />)
    await userEvent.click(screen.getByRole('combobox'))
    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('Réseau indisponible')
    })
    expect(screen.queryByText('Aucun résultat')).not.toBeInTheDocument()
  })
})

describe('G126 — MultiSelect : ligne d’erreur explicite', () => {
  it('affiche une erreur (role alert) en cas d’échec de recherche', async () => {
    const onSearch = () => Promise.reject(new Error('Réseau indisponible'))
    render(<MultiSelect onSearch={onSearch} value={[]} />)
    await userEvent.click(screen.getByRole('combobox'))
    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('Réseau indisponible')
    })
    expect(screen.queryByText('Aucun résultat')).not.toBeInTheDocument()
  })
})

const clients = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `Client ${i + 1}` }))
// Comme la recherche d'entreprises : rien n'est demandé tant que rien n'est saisi.
const onSearch = async (q) => (q.trim() ? [{ value: '99', label: 'Trouvé au serveur' }] : [])

describe('R11-21 — la liste reçue s’affiche avant toute saisie', () => {
  it('31 clients reçus : les 31 sont proposés à l’ouverture, puis la recherche prend la main', async () => {
    render(<Combobox id="c" options={clients} onSearch={onSearch} emptyText="Aucun client dans vos données" />)
    await userEvent.click(screen.getByRole('combobox'))
    await waitFor(() => expect(screen.queryByText('Chargement…')).toBeNull())
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(31))
    expect(screen.queryByText('Aucun client dans vos données')).toBeNull()
    await userEvent.type(screen.getByRole('searchbox'), 'trou')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Trouvé au serveur' })).toBeInTheDocument())
    expect(screen.getAllByRole('option')).toHaveLength(1)
  })
})

/* C1 (critique du lot 93) — « Karim » puis Entrée ou Tab avant la réponse : l'écran dit « Chargement… » et le PREMIER lead de
   la liste précédente partait au devis, avec son client et sa facture. Joué sur les deux champs de la carte du générateur. */
describe('C1 — une recherche en vol : Entrée et Tab ne choisissent rien', () => {
  it.each([['gen-lead', 'applyLead'], ['gen-client', 'applyClient']])('%s', async (champ, applique) => {
    let repondre
    const chercher = (q) => (q === 'Karim' ? new Promise((ok) => { repondre = ok }) : Promise.resolve([{ value: '1', label: 'Premier de la liste' }]))
    const gestes = { applyLead: vi.fn(), applyClient: vi.fn() }
    const { container } = render(<CarteLeadClient clients={[]} leadsListe={[]} errors={{}} fHiver="" champVille={null}
      onSearchLead={chercher} onSearchClient={chercher} {...gestes} />)
    const ouvrir = () => userEvent.click(container.querySelector(`#${champ}`))
    await ouvrir()
    await screen.findByRole('option', { name: 'Premier de la liste' })
    await userEvent.type(screen.getByRole('searchbox'), 'Karim{Enter}')
    expect(screen.getByText('Chargement…')).toBeInTheDocument()
    expect(gestes[applique]).not.toHaveBeenCalled()
    await userEvent.keyboard('{Tab}')
    expect(gestes[applique]).not.toHaveBeenCalled()
    // La réponse arrivée, Entrée choisit bien celui qui est affiché.
    await waitFor(() => expect(repondre).toBeTypeOf('function'))
    repondre([{ value: '7', label: 'Karim' }])
    await screen.findByRole('option', { name: 'Karim' })
    screen.getByRole('searchbox').focus()
    await userEvent.keyboard('{Enter}')
    expect(gestes[applique]).toHaveBeenCalledTimes(1)
    expect(gestes[applique].mock.calls[0][0]).toBe('7')
  })
})
