import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { bornesDe, cleDe, libellePeriode } from './periodes'
import { usePeriode } from './usePeriode'
import SelecteurPeriode from './SelecteurPeriode'
import VoirEnTableau from './VoirEnTableau'
import KpiCard from '../../../pages/reporting/KpiCard'
import { useChargementRapport } from '../../../pages/reporting/useChargementRapport'

afterEach(cleanup)

describe('périodes', () => {
  const nouvelAn = new Date(2027, 0, 1, 0, 30)
  it('le 1er janvier, « mois dernier » est décembre entier', () => {
    expect(bornesDe('mois_dernier', nouvelAn)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(bornesDe('trimestre_dernier', nouvelAn)).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(bornesDe('mois', nouvelAn)).toEqual({ from: '2027-01-01', to: '2027-01-01' })
  })
  it('écrit des dates et reconnaît la période choisie', () => {
    expect(libellePeriode({ from: '2026-12-01', to: '2026-12-31' })).toMatch(/^Du 01\/12\/2026 au 31\/12\/2026$/)
    expect(libellePeriode({ from: '', to: '' })).toBe('Depuis le début')
    expect(cleDe({ from: '2026-12-01', to: '2026-12-31' }, nouvelAn)).toBe('mois_dernier')
    expect(cleDe({ from: '2026-12-02', to: '' }, nouvelAn)).toBe('')
  })
})

function Page({ charger }) {
  const { periode, params, changer } = usePeriode()
  const { data, loading, error, recharger } = useChargementRapport(charger, params)
  const { search } = useLocation()
  return (
    <>
      <SelecteurPeriode periode={periode} onChange={changer} />
      <output data-testid="url">{search}</output>
      {loading ? 'chargement' : error ? <button onClick={recharger}>Réessayer</button> : data.n}
    </>
  )
}
const page = (charger, url = '/') => render(
  <MemoryRouter initialEntries={[url]}><Page charger={charger} /></MemoryRouter>)

describe('une période par page', () => {
  it('garde la période dans l’adresse et relance l’appel', async () => {
    const charger = vi.fn().mockResolvedValue({ data: { n: 'ok' } })
    page(charger, '/?autre=1')
    await screen.findByText('ok')
    expect(charger).toHaveBeenLastCalledWith({})
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-01' } })
    await waitFor(() => expect(charger).toHaveBeenLastCalledWith({ from: '2026-12-01' }))
    expect(screen.getByTestId('url').textContent).toBe('?autre=1&from=2026-12-01')
  })
  it('un échec propose « Réessayer », qui relance', async () => {
    const charger = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue({ data: { n: 'ok' } })
    page(charger)
    fireEvent.click(await screen.findByText('Réessayer'))
    await screen.findByText('ok')
  })
  it('ignore une date illisible dans l’adresse', async () => {
    const charger = vi.fn().mockResolvedValue({ data: { n: 'ok' } })
    page(charger, '/?from=hier')
    await screen.findByText('ok')
    expect(charger).toHaveBeenLastCalledWith({})
  })
})

describe('carte et tableau', () => {
  it('la carte écrit HT/TTC, la période, la définition au clic et le lien', async () => {
    render(<MemoryRouter><KpiCard label="Facturé" value="10 MAD" base="HT" periode="décembre 2026"
      definition="Factures moins avoirs." vers="/x" libelleVers="Voir les 3 factures" /></MemoryRouter>)
    screen.getByText('HT, décembre 2026')
    expect(screen.getByText('Voir les 3 factures').getAttribute('href')).toBe('/x')
    fireEvent.click(screen.getByLabelText('Définition : Facturé'))
    await screen.findByText('Factures moins avoirs.')
  })
  it('le graphique s’ouvre en tableau en un clic', () => {
    render(<VoirEnTableau titre="CA" columns={[{ key: 'm', header: 'Mois' }]} rows={[{ m: 'déc.' }]}>graphe</VoirEnTableau>)
    fireEvent.click(screen.getByText('Voir en tableau'))
    screen.getByText('déc.')
    expect(screen.queryByText('graphe')).toBeNull()
  })
})
