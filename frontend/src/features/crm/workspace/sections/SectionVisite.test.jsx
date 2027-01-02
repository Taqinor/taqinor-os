// VISCAD5 — SectionVisite montre désormais le VRAI module visites en contenu
// principal (crmApi.getLeadVisites), les champs manuels legacy restent
// fonctionnels mais secondaires, et AppointmentBooker (RDV général) passe
// sous une disclosure repliée (`<details>`, jamais supprimé).
import {
  describe, it, expect, vi, afterEach,
} from 'vitest'
import {
  render, screen, cleanup, fireEvent, waitFor,
} from '@testing-library/react'
import { initState } from '../draftCore'
import { formatDate } from '../../../../lib/format'
import { documentContrat } from '../../../../test/fixtures/contractSamples'
import SectionVisite from './SectionVisite'

vi.mock('../AppointmentBooker', () => ({
  default: () => <div data-testid="booker" />,
}))
vi.mock('../../relances/PlanifierVisiteModal', () => ({
  // Stub minimal — le comportement de la modale est couvert par son propre
  // test (`PlanifierVisiteModal.test.jsx`) ; ici on vérifie seulement
  // qu'elle s'OUVRE depuis le bon bouton.
  default: ({ open }) => (open ? <div data-testid="planifier-modal-ouverte" /> : null),
}))

// FIXED API CONTRACT (VISCAD, backend construit en parallèle sur EXACTEMENT
// cette forme) : GET /crm/leads/<id>/visites/ -> {visites: [...]}.
const VISITES = [
  {
    id: 1, statut: 'brouillon', statut_libelle: 'Planifiée',
    date_prevue: '2026-09-22', date_realisee: null,
    commercial_nom: 'Karim', notes: '', retour_disponible: false,
  },
  {
    id: 2, statut: 'validee', statut_libelle: 'Validée',
    date_prevue: '2026-09-10', date_realisee: '2026-09-10',
    commercial_nom: 'Meryem', notes: 'Toiture terrasse, orientation sud confirmée.',
    retour_disponible: true,
  },
]

vi.mock('../../../../api/crmApi', () => ({
  default: {
    getLeadVisites: vi.fn(),
  },
}))
import crmApi from '../../../../api/crmApi'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const base = {
  setField: vi.fn(),
  errors: {},
  mode: 'edit',
  refData: { leadId: 1489 },
}

describe('VISCAD5 SectionVisite', () => {
  it('liste les VRAIES visites (statut_libelle serveur, date, commercial, retour terrain)', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: VISITES } })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    await waitFor(() => expect(crmApi.getLeadVisites).toHaveBeenCalledWith(1489))
    expect(await screen.findByText('Planifiée')).toBeInTheDocument()
    expect(screen.getByText('Validée')).toBeInTheDocument()
    expect(screen.getByText(`Prévue le ${formatDate('2026-09-22')}`)).toBeInTheDocument()
    expect(screen.getByText(/Karim/)).toBeInTheDocument()
    expect(screen.getByText(/Toiture terrasse, orientation sud confirmée\./)).toBeInTheDocument()
  })

  it('les champs saisis à la main ont un titre en clair, sans « repli »', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    expect(await screen.findByText('Saisie à la main')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('repli')
  })

  it('aucune visite : message honnête, jamais une liste vide muette', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    expect(await screen.findByText('Aucune visite technique planifiée pour ce lead.')).toBeInTheDocument()
  })

  it('échec réseau : « Non chargé » et « Réessayer », jamais « Aucune visite »', async () => {
    crmApi.getLeadVisites.mockRejectedValue(new Error('boom'))
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    expect(await screen.findByText(/Non chargé/)).toHaveTextContent('Non chargé : visites')
    expect(screen.queryByText(/Aucune visite/)).not.toBeInTheDocument()
  })

  it('le bouton principal ouvre la modale de planification PARTAGÉE', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    await screen.findByText('Aucune visite technique planifiée pour ce lead.')
    expect(screen.queryByTestId('planifier-modal-ouverte')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Planifier la visite technique/ }))
    expect(screen.getByTestId('planifier-modal-ouverte')).toBeInTheDocument()
  })

  it('A3-02 — fiche d’exemple : le repère du geste est sur la date « Visite prévue le », le bouton y mène', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    const { unmount } = render(<SectionVisite state={initState({ lead: { id: 1489, exemple: true }, mode: 'edit' })} {...base} />)
    const date = screen.getByLabelText('Visite prévue le')
    expect(date).toHaveAccessibleDescription(/rien n’est réellement planifié/i)
    expect(date).toHaveAttribute('data-aide', 'geste-planifier-visite')
    // La fenêtre de planification est refusée sur l'exemple : le bouton mène à la date.
    fireEvent.click(screen.getByRole('button', { name: /Planifier la visite technique/ }))
    await waitFor(() => expect(date).toHaveFocus())
    expect(screen.queryByTestId('planifier-modal-ouverte')).toBeNull()
    unmount()
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    expect(screen.getByLabelText('Visite prévue le')).not.toHaveAttribute('data-aide')
  })

  it('Z34 — fiche d’exemple : au moment où le bouton mène à la date, l’écran dit quoi y faire', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    const lire = (lead) => render(<SectionVisite state={initState({ lead: { id: 1489, exemple: true, ...lead }, mode: 'edit' })} {...base} />)
    const { unmount } = lire()
    fireEvent.click(screen.getByRole('button', { name: /Planifier la visite technique/ }))
    const date = screen.getByLabelText('Visite prévue le')
    await waitFor(() => expect(date).toHaveFocus())
    expect(date).toHaveAccessibleDescription(
      'Choisissez la date d’aujourd’hui : elle s’enregistre toute seule. Rien n’est réellement planifié.')
    unmount()
    lire({ visite_prevue_le: '2026-12-27' })
    expect(screen.getByLabelText('Visite prévue le')).toHaveAccessibleDescription(
      'Date gardée. Notez maintenant la visite depuis l’onglet « Visite ». Rien n’est réellement planifié.')
  })

  it('Z34 — fiche d’exemple : « Visite effectuée » ne se coche pas à la main (le serveur le refuse)', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    const { unmount } = render(<SectionVisite state={initState({ lead: { id: 1489, exemple: true }, mode: 'edit' })} {...base} />)
    const coche = screen.getByRole('checkbox', { name: 'Visite effectuée' })
    expect(coche).toBeDisabled()
    expect(screen.getByText('Se coche quand la visite est notée faite, onglet « Visite ».')).toBeInTheDocument()
    unmount()
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    expect(screen.getByRole('checkbox', { name: 'Visite effectuée' })).toBeEnabled()
  })

  it('AppointmentBooker (RDV général) est REPLIÉ derrière une disclosure, jamais supprimé', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [] } })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    await screen.findByText('Aucune visite technique planifiée pour ce lead.')
    expect(screen.getByText('Autre rendez-vous (RDV général)')).toBeInTheDocument()
    // Toujours dans le DOM (jamais supprimé) — repliée par défaut (<details>
    // sans `open`, comme le patron `ContratsMaintenance.jsx` « Avancé »).
    expect(screen.getByTestId('booker')).toBeInTheDocument()
    const details = screen.getByText('Autre rendez-vous (RDV général)').closest('details')
    expect(details).not.toHaveAttribute('open')
  })

  it('les champs manuels legacy restent présents et fonctionnels', () => {
    const setField = vi.fn()
    render(
      <SectionVisite
        state={initState({ lead: { id: 1489, visite_notes: 'Toit accessible' }, mode: 'edit' })}
        {...base} setField={setField}
      />,
    )
    expect(document.getElementById('lf-visite-prevue')).toBeInTheDocument()
    expect(document.getElementById('lf-visite-notes').value).toBe('Toit accessible')
    fireEvent.change(document.getElementById('lf-visite-notes'), { target: { value: 'Accès confirmé' } })
    expect(setField).toHaveBeenCalledWith('visite_notes', 'Accès confirmé')
  })

  // CAD123 — [TRANCHÉ 21/09/2026] avertir, sans bloquer. Charge utile = le
  // contrat COMMITTÉ `apps/crm/contract_samples/lead_visites.json` (PACT10),
  // jamais un objet retapé.
  it('CAD123 — sans devis envoyé : l’avertissement NOMME la règle et le bouton reste actif', async () => {
    const sansDevis = documentContrat('crm', 'lead_visites').exemple_sans_devis
    crmApi.getLeadVisites.mockResolvedValue({ data: sansDevis })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    const note = await screen.findByTestId('visite-sans-devis')
    expect(note).toHaveTextContent(sansDevis.avertissement_sans_devis)
    expect(note).toHaveTextContent(/se propose APRÈS le devis/)
    expect(note).toHaveTextContent(sansDevis.rappel_juridique)
    // Avertir n'est pas bloquer : la planification s'ouvre normalement.
    const bouton = screen.getByRole('button', { name: /Planifier la visite technique/ })
    expect(bouton).toBeEnabled()
    fireEvent.click(bouton)
    expect(screen.getByTestId('planifier-modal-ouverte')).toBeInTheDocument()
  })

  it('CAD123 — un devis déjà envoyé : aucun avertissement', async () => {
    const avecDevis = documentContrat('crm', 'lead_visites').exemple
    crmApi.getLeadVisites.mockResolvedValue({ data: avecDevis })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    expect(await screen.findByText('Brouillon')).toBeInTheDocument()
    expect(screen.queryByTestId('visite-sans-devis')).toBeNull()
  })

  // AVIS334 — ligne cliquable + créneau + avertissement lisible + RDV général distinct.
  it('AVIS334 — chaque visite est un lien /visites/<id> qui dit son créneau', async () => {
    const avecDevis = documentContrat('crm', 'lead_visites').exemple
    crmApi.getLeadVisites.mockResolvedValue({ data: avecDevis })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    await screen.findByText('Brouillon')
    const lien = screen.getAllByTestId('section-visite-row')[0].closest('a')
      || screen.getAllByTestId('section-visite-row')[0].querySelector('a')
    expect(lien).toHaveAttribute('href', '/visites/12')
    expect(lien).toHaveTextContent('15:00–16:00')
  })

  it('AVIS334 — avertissement en jeton text-warning-text ; RDV général nommé sans « Planifier une visite »', async () => {
    const sansDevis = documentContrat('crm', 'lead_visites').exemple_sans_devis
    crmApi.getLeadVisites.mockResolvedValue({ data: sansDevis })
    render(<SectionVisite state={initState({ lead: { id: 1489 }, mode: 'edit' })} {...base} />)
    const note = await screen.findByTestId('visite-sans-devis')
    expect(note.querySelector('p').className).toMatch(/text-warning-text/)
    expect(screen.getByText(/rendez-vous qui n.est pas une visite technique/)).toBeInTheDocument()
  })

  it('en CRÉATION (pas de leadId) : ni liste de visites, ni disclosure RDV, aucun appel réseau', () => {
    render(
      <SectionVisite
        state={initState({ mode: 'create' })}
        setField={vi.fn()} errors={{}} mode="create" refData={{}}
      />,
    )
    expect(crmApi.getLeadVisites).not.toHaveBeenCalled()
    expect(screen.queryByTestId('booker')).toBeNull()
    expect(document.getElementById('lf-visite-prevue')).toBeInTheDocument()
  })
})
