import {
  definirProfil, rendreParametresEntreprise, updateProfile,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import parametresApi from '../../api/parametresApi'

/* APAR39 — le profil société envoie les valeurs TAPÉES telles quelles : vider
   « SLA lead » n'envoie plus 0 (SLA désactivé) en silence, taper 0 dans le
   tarif ONEE n'est plus remplacé par 1.75. Le serveur juge (400 sous le
   champ). */

// AERR134 — l'onglet « Modèles brandés » lit `api/axios` directement.
const { axiosGet } = vi.hoisted(() => ({ axiosGet: vi.fn() }))
vi.mock('../../api/axios', () => ({
  default: { get: axiosGet, post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const PROFIL = {
  id: 1, nom: 'Démo', rib: 'RIB', tva_standard: 20, tva_panneaux: 10,
  lead_sla_hours: 24, onee_tarif_kwh: 1.75, productible_kwh_kwc: 1600,
  updated_at: '2026-10-08T10:00:00Z',
}

async function ouvrirOnglet(container, libelle, champ) {
  await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
  fireEvent.click(screen.getAllByRole('button', { name: libelle })[0])
  await waitFor(() => expect(container.querySelector(`input[name="${champ}"]`)).not.toBeNull())
  return container.querySelector(`input[name="${champ}"]`)
}

describe('APAR39 — valeurs tapées telles quelles', () => {
  beforeEach(() => {
    definirProfil(PROFIL)
    updateProfile.mockImplementation(() => Promise.reject({ response: { data: {
      lead_sla_hours: ['Un nombre entier valide est requis.'] } } }))
  })
  afterEach(() => { cleanup(); updateProfile.mockReset() })

  it('SLA lead vidé : part vide (jamais 0 en silence)', async () => {
    const { container } = rendreParametresEntreprise()
    const sla = await ouvrirOnglet(container, 'Leads', 'lead_sla_hours')
    fireEvent.change(sla, { target: { name: 'lead_sla_hours', value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
    expect(updateProfile.mock.calls[0][0]).toEqual({ lead_sla_hours: '', updated_at: PROFIL.updated_at })
    // Le refus serveur se lit sous son champ.
    expect(await screen.findByTestId('erreur-lead_sla_hours')).toHaveTextContent('Un nombre entier valide est requis.')
  })

  it('SLA 1.5 : part 1.5 (le serveur juge), jamais tronqué', async () => {
    const { container } = rendreParametresEntreprise()
    const sla = await ouvrirOnglet(container, 'Leads', 'lead_sla_hours')
    fireEvent.change(sla, { target: { name: 'lead_sla_hours', value: '1.5' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
    expect(updateProfile.mock.calls[0][0].lead_sla_hours).toBe(1.5)
  })

  it('tarif ONEE 0 : part 0, jamais 1.75', async () => {
    const { container } = rendreParametresEntreprise()
    const onee = await ouvrirOnglet(container, 'Calculs, chantiers et champs', 'onee_tarif_kwh')
    fireEvent.change(onee, { target: { name: 'onee_tarif_kwh', value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
    expect(updateProfile.mock.calls[0][0].onee_tarif_kwh).toBe(0)
  })
})

describe('AERR72 — la saisie d’une section autonome survit au changement d’onglet', () => {
  beforeEach(() => { definirProfil(PROFIL) })
  afterEach(() => { cleanup(); updateProfile.mockReset() })

  it('texte tapé dans Documents, passage par Leads et retour : toujours là', async () => {
    const { container } = rendreParametresEntreprise()
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Modèles de documents' })[0])
    const champ = await screen.findByLabelText(/^Badge \(page 1\)/)
    fireEvent.change(champ, { target: { value: 'Validité : 45 jours' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Leads' })[0])
    await waitFor(() => expect(container.querySelector('input[name="lead_sla_hours"]')).not.toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Modèles de documents' })[0])
    expect(await screen.findByDisplayValue('Validité : 45 jours')).toBeVisible()
  })

  it('AERR158 — corps de modèle d’e-mail gardé après aller-retour d’onglet', async () => {
    parametresApi.getEmailTemplates.mockImplementation(() => Promise.resolve({ data: [
      { cle: 'envoi_devis', label: 'Envoi devis', sujet: 'Votre devis', corps: 'Bonjour' },
    ] }))
    const { container } = rendreParametresEntreprise()
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Email' })[0])
    const corps = await screen.findByDisplayValue('Bonjour')
    fireEvent.change(corps, { target: { value: 'Bonjour {client} — modifié' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Leads' })[0])
    await waitFor(() => expect(container.querySelector('input[name="lead_sla_hours"]')).not.toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Email' })[0])
    // Le modèle revient replié : sa ligne dit qu'il reste à enregistrer.
    const garde = await screen.findByDisplayValue('Bonjour {client} — modifié')
    const pli = garde.closest('details')
    expect(within(pli).getByText('À enregistrer')).toBeVisible()
    fireEvent.click(pli.querySelector('summary'))
    expect(garde).toBeVisible()
  })

  it('corps de modèle brandé gardé après aller-retour d’onglet', async () => {
    axiosGet.mockImplementation((url) => Promise.resolve({ data: url === '/core/branded-templates/'
      ? [{ id: 7, kind: 'email', code: 'relance', nom: 'Relance', sujet: '', corps: 'Bonjour', actif: true }]
      : [] }))
    const { container } = rendreParametresEntreprise()
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Modèles brandés' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Relance' }))
    const corps = await screen.findByPlaceholderText('Corps')
    fireEvent.change(corps, { target: { value: 'Bonjour {client} — offre' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Traductions' })[0])
    await waitFor(() => expect(screen.queryByPlaceholderText('Corps')).not.toBeVisible())
    fireEvent.click(screen.getAllByRole('button', { name: 'Modèles brandés' })[0])
    expect(await screen.findByDisplayValue('Bonjour {client} — offre')).toBeVisible()
  })
})
