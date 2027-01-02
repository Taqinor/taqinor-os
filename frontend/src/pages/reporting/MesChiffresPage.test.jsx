import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { documentContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../test/selectNatif'

vi.mock('../../api/reportingApi', () => ({
  default: { mesChiffres: vi.fn(), mesChiffresDetail: vi.fn() },
}))

import reportingApi from '../../api/reportingApi'
import MesChiffresPage from './MesChiffresPage'

beforeAll(polyfillResizeObserver)
afterEach(cleanup)

const page = (patch = {}) => ({ ...exempleContrat('reporting', 'mes_chiffres'), ...patch })
// Le détail a la forme de `regard_matin.json` § detail ; total = la carte « CA signé ».
const detail = () => ({
  ...documentContrat('reporting', 'regard_matin').detail.exemple,
  chiffre: 'devis_signes', base: 'HT', nombre: 2, montant: '89000.00',
})

beforeEach(() => {
  vi.clearAllMocks()
  reportingApi.mesChiffres.mockResolvedValue({ data: page() })
  reportingApi.mesChiffresDetail.mockResolvedValue({ data: detail() })
})

const SALMA = { role: 'normal', role_nom: 'Commercial', permissions: ['crm_voir', 'ventes_voir'] }
const monter = (auth = SALMA) => render(
  <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
    <MemoryRouter initialEntries={['/reporting/mes-chiffres']}><MesChiffresPage /></MemoryRouter>
  </Provider>,
)
const texte = () => document.body.textContent.replace(/\s/g, ' ')
const pret = () => screen.findByText('Taux de signature')

describe('Mes chiffres', () => {
  it('écrit les quatre chiffres, l’objectif HT et les relances, sans commission', async () => {
    monter()
    await pret()
    const t = texte()
    expect(t).toContain('Les chiffres de Salma (vous), et seulement les siens.')
    expect(t).toContain('503 000 MAD HT, du 1er au 10 janvier')
    expect(t).toContain('sans changement')
    expect(t).toContain('−45 000 MADcontre 134 000 MADdéfavorable')
    expect(t).toContain('33 %')
    expect(t).toContain('2 signés sur 6 envoyés')
    expect(t).toContain('−17 pointscontre 2 sur 4défavorable')
    expect(t).toContain('Où en est mon objectif de janvier ?')
    // La cible a été saisie en TTC : elle se dit, sans reste ni pourcentage.
    expect(t).toContain('Réalisé, HT89 000,00 MAD')
    expect(t).toContain('Cible, TTC300 000,00 MADsaisi TTC, à ressaisir')
    expect(t).not.toContain('% de la cible')
    expect(t).toContain('1 relance en retard')
    expect(t).toContain("3 relances aujourd'hui")
    expect(t).not.toMatch(/commission|à ce rythme|classement/i)
    expect(screen.queryByRole('link', { name: 'Ancien écran' })).toBeNull()
    expect(screen.queryByLabelText('Commercial')).toBeNull()
  })

  it('cible ressaisie en HT : reste et pourcentage reviennent', async () => {
    reportingApi.mesChiffres.mockResolvedValue({ data: page({ objectif: {
      du: '2027-01-01', au: '2027-01-31', cible: '250000.00', cible_base: 'HT',
      realise: '90000.00', base: 'HT', reste: '160000.00', pct: 36,
    } }) })
    monter()
    await pret()
    expect(texte()).toContain('Reste, HT160 000,00 MAD')
    expect(texte()).toContain('36 % de la cible')
    expect(texte()).not.toContain('à ressaisir')
  })

  it('R13 : le titre nomme la période de la CIBLE, avec son année hors de ce mois', async () => {
    const cible = { ...page().objectif, du: '2026-12-01', au: '2026-12-31' }
    for (const [objectif, periode, titre] of [
      [cible, { du: '2026-01-01', au: '2026-12-31' }, 'Où en est mon objectif de décembre 2026 ?'],
      [{ ...cible, du: '2026-10-01' }, { du: '2026-12-01', au: '2026-12-31' }, 'Où en est mon objectif du 4e trimestre 2026 ?'],
      [{ ...cible, du: '2026-01-01' }, { du: '2026-12-01', au: '2026-12-31' }, "Où en est mon objectif de l'année 2026 ?"],
      [null, { du: '2026-01-01', au: '2026-12-31' }, 'Où en est mon objectif ?'],
    ]) {
      reportingApi.mesChiffres.mockResolvedValue({ data: page({ objectif, periode }) })
      monter()
      await pret()
      expect(texte()).toContain(titre)
      cleanup()
    }
  })

  it('le volet porte la même période et un total égal à la carte', async () => {
    monter()
    await pret()
    fireEvent.click(screen.getAllByRole('button', { name: 'Voir les 2 devis' })[1])
    const total = await screen.findByTestId('total-volet')
    expect(total.textContent.replace(/\s/g, ' ')).toBe('89 000,00 MAD')
    expect(reportingApi.mesChiffresDetail)
      .toHaveBeenCalledWith({ chiffre: 'devis_signes', du: '2027-01-01', au: '2027-01-10' })
  })

  it('choisir un commercial et une période change l’appel et le volet', async () => {
    const commerciaux = [{ id: 7, nom: 'Salma' }, { id: 8, nom: 'Nadia' }]
    reportingApi.mesChiffres.mockResolvedValue({ data: page({ commerciaux }) })
    monter({ role: 'responsable', role_nom: 'Directeur', permissions: ['ventes_voir'] })
    await pret()
    expect(screen.getByRole('link', { name: 'Ancien écran' })).toHaveAttribute('href', '/reporting/commercial')
    fireEvent.change(screen.getByLabelText('Commercial'), { target: { value: '8' } })
    await waitFor(() => expect(reportingApi.mesChiffres).toHaveBeenLastCalledWith({ commercial: '8' }))
    await pret()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les envoyés (6)' }))
    await waitFor(() => expect(reportingApi.mesChiffresDetail).toHaveBeenLastCalledWith(
      { chiffre: 'devis_envoyes', du: '2027-01-01', au: '2027-01-10', commercial: '8' }))
  })

  it('sans cible : c’est dit ; droit absent : la carte disparaît', async () => {
    reportingApi.mesChiffres.mockResolvedValue({ data: page({
      objectif: null, absents: [{ cle: 'taux_signature', motif: 'Non lisible.' }],
    }) })
    monter()
    await screen.findByText('Aucune cible saisie dans le CRM pour janvier 2027, son trimestre ou son année.')
    expect(screen.queryByText('Taux de signature')).toBeNull()
  })

  it('le 1er du mois sans rien : « Voir décembre », jamais 0 %', async () => {
    reportingApi.mesChiffres.mockResolvedValue({ data: page({
      periode: { du: '2027-01-01', au: '2027-01-01' }, calcule_le: '2027-01-01T08:00:00+01:00',
      chiffres: [{ cle: 'taux_signature', pct: null, signes: 0, envoyes: 0, avant: null }],
      objectif: null, relances: null,
    }) })
    monter()
    await screen.findByText('Mois commencé, rien encore.')
    expect(texte()).not.toContain('0 %')
    fireEvent.click(screen.getByRole('button', { name: 'Voir décembre' }))
    await waitFor(() => expect(reportingApi.mesChiffres)
      .toHaveBeenLastCalledWith({ du: '2026-12-01', au: '2026-12-31' }))
  })

  it('un échec propose « Réessayer »', async () => {
    reportingApi.mesChiffres.mockRejectedValueOnce(new Error('500'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await pret()
  })
})
