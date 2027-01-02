// MRY29 — panneau KPI du Cockpit : premier contact (MRY19) + bilan des
// cadences (MRY21). Charge utile issue des contrats committés
// `apps/crm/contract_samples/kpi_premier_contact.json` /
// `kpi_cadences.json` (PACT10) — jamais un objet retapé à la main.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const CONTACT = exempleContrat('crm', 'kpi_premier_contact')
const CONTACT_VIDE = exempleContrat('crm', 'kpi_premier_contact', 'exemple_vide')
const CADENCES = exempleContrat('crm', 'kpi_cadences')
const CADENCES_VIDE = exempleContrat('crm', 'kpi_cadences', 'exemple_vide')

// Radix Select ne s'ouvre pas de façon fiable sous jsdom (portail + pointer
// events) — pattern établi (ventes/ListesPrixPage.test.jsx) : remplacer les
// primitives Select par un <select> natif pour piloter le choix en test, le
// reste de `../../ui` reste réel.
vi.mock('../../ui', async (importActual) => (await import('../../test/selectNatif'))
  .avecSelectNatifSimple(await importActual(), { role: 'combobox', label: 'Période', optionVide: false }))

vi.mock('../../api/crmApi', () => ({
  default: {
    getKpiPremierContact: vi.fn(),
    getKpiCadences: vi.fn(),
  },
}))

import crmApi from '../../api/crmApi'
import KpiRelancesPanel from './KpiRelancesPanel'

beforeEach(() => {
  crmApi.getKpiPremierContact.mockResolvedValue({ data: CONTACT })
  crmApi.getKpiCadences.mockResolvedValue({ data: CADENCES })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

// Plusieurs tuiles peuvent légitimement partager la même valeur numérique
// (ex. mediane_minutes_ouvrees=4 et signatures=4) : on lit la tuile PAR SON
// LIBELLÉ (la structure Metric — libellé puis valeur en frère suivant),
// jamais un texte nu ambigu.
const metricValue = (label) => screen.getByText(label).nextSibling.textContent

describe('MRY29 KpiRelancesPanel', () => {
  it('charge les deux KPI avec la période par défaut (30 jours)', async () => {
    render(<KpiRelancesPanel />)
    await waitFor(() => expect(crmApi.getKpiPremierContact).toHaveBeenCalledWith({ jours: '30' }))
    expect(crmApi.getKpiCadences).toHaveBeenCalledWith({ jours: '30' })
    await screen.findByText('Médiane (min ouvrées)')
    // Médiane (min ouvrées) et compteurs bruts, tels quels.
    expect(metricValue('Médiane (min ouvrées)')).toBe(String(CONTACT.mediane_minutes_ouvrees))
    expect(metricValue('Relances complètes')).toBe(String(CADENCES.cadences_completes))
    expect(metricValue('Devis envoyés')).toBe(String(CADENCES.devis_envoyes))
  })

  it.each([['equipe', /· toute l’équipe\./], ['vos_leads', /· vos leads\./]])(
    'L5F-076 : portée « %s » servie, dite sous le titre', async (portee, texte) => {
      crmApi.getKpiPremierContact.mockResolvedValue({ data: { ...CONTACT, portee } })
      render(<KpiRelancesPanel />)
      expect(await screen.findByText(texte)).toBeInTheDocument()
    })

  it('affiche « — » (jamais 0 %) quand le dénominateur est 0', async () => {
    crmApi.getKpiPremierContact.mockResolvedValue({ data: CONTACT_VIDE })
    crmApi.getKpiCadences.mockResolvedValue({ data: CADENCES_VIDE })
    render(<KpiRelancesPanel />)
    await waitFor(() => expect(crmApi.getKpiPremierContact).toHaveBeenCalled())
    const tirets = await screen.findAllByText('—')
    // 2 tirets côté contact (pct_sous_objectif, médiane) + nb_nuit_rappeles
    // + 2 côté cadences (joints_sous_5j_pct, perdus_avec_motif_pct) + tentatives.
    expect(tirets.length).toBeGreaterThanOrEqual(5)
    expect(screen.queryByText('0 %')).not.toBeInTheDocument()
  })

  it('L5S-164 sous 20 cas, « Joints » et « Perdus » disent le compte servi ; à 20, le pourcentage', async () => {
    crmApi.getKpiCadences.mockResolvedValue({ data: {
      ...CADENCES, joints_sous_5j: 11, leads_crees: 19, joints_sous_5j_pct: 57.9, perdus_avec_motif: 15, perdus: 20, perdus_avec_motif_pct: 75,
    } })
    render(<KpiRelancesPanel />)
    await screen.findByText('Joints sous 5 j ouvrés')
    expect(metricValue('Joints sous 5 j ouvrés')).toBe('11 sur 19')
    expect(metricValue('Perdus avec motif')).toMatch(/^75(,0)?\s%$/)
  })

  it('un changement de période refait les deux appels', async () => {
    render(<KpiRelancesPanel />)
    await waitFor(() => expect(crmApi.getKpiPremierContact).toHaveBeenCalledWith({ jours: '30' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Période' }), { target: { value: '7' } })
    await waitFor(() => expect(crmApi.getKpiPremierContact).toHaveBeenCalledWith({ jours: '7' }))
    expect(crmApi.getKpiCadences).toHaveBeenCalledWith({ jours: '7' })
  })

  it('affiche l\'objectif dynamique de la société dans le libellé', async () => {
    render(<KpiRelancesPanel />)
    expect(await screen.findByText(new RegExp(`Touchés en moins de ${CONTACT.objectif_minutes} min`)))
      .toBeInTheDocument()
  })

  it.each([[19, '12 sur 19', false], [20, '60,0 %', true]])('L5S-164 %i leads : « %s » (repère à côté : %s)', async (n, attendu, repere) => {
    crmApi.getKpiPremierContact.mockResolvedValue({ data: { ...CONTACT, nb_leads: n, nb_sous_objectif: 12, pct_sous_objectif: 60 } })
    render(<KpiRelancesPanel />)
    await screen.findByText('Médiane (min ouvrées)')
    expect(metricValue(/Touchés en moins de/).replace(/\s/g, ' ')).toBe(attendu)
    expect(Boolean(screen.queryByText(`12 sur ${n} leads`))).toBe(repere)
    expect(screen.getByText(`objectif : ${CONTACT.objectif_minutes} min`)).toBeInTheDocument()
  })

  it('F6 — sans objectif_minutes dans la réponse, le titre affiche « — » (jamais un 5 en dur)', async () => {
    const { objectif_minutes: _omis, ...contactSansObjectif } = CONTACT
    crmApi.getKpiPremierContact.mockResolvedValue({ data: contactSansObjectif })
    render(<KpiRelancesPanel />)
    await waitFor(() => expect(crmApi.getKpiPremierContact).toHaveBeenCalled())
    expect(await screen.findByText(/Objectif « rappelé en moins de — min ouvrées »/))
      .toBeInTheDocument()
    expect(screen.queryByText(/rappelé en moins de 5 min/)).not.toBeInTheDocument()
    expect(await screen.findByText('Touchés en moins de — min')).toBeInTheDocument()
  })

  it('échec réseau : le panneau le dit et « Réessayer » affiche les chiffres', async () => {
    crmApi.getKpiPremierContact.mockRejectedValueOnce(new Error('boom'))
    render(<KpiRelancesPanel />)
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Les chiffres de premier contact et de relances n’ont pas pu être chargés.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Médiane (min ouvrées)')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
