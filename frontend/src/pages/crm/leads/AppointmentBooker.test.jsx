import { describe, it, expect, vi, afterEach, onTestFinished } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

/* AERR105 — « Annuler » un rendez-vous demande une confirmation qui NOMME le
   rendez-vous ; `updateAppointment` ne part qu'après « Confirmer ». Sans
   ConfirmProvider, `useConfirm` retombe sur `window.confirm` (espionné ici). */

vi.mock('../../../api/crmApi', () => ({
  default: {
    getAppointments: vi.fn(),
    updateAppointment: vi.fn(() => Promise.resolve({ data: {} })),
    createAppointment: vi.fn(),
  },
}))
vi.mock('../../../utils/fetchAllPages', () => ({
  default: vi.fn(),
}))

import crmApi from '../../../api/crmApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import AppointmentBooker from './AppointmentBooker'
import { documentContrat } from '../../../test/fixtures/contractSamples'

const RDV = { id: 5, statut: 'planifie', scheduled_at: '2030-11-14T10:00:00', notes: '' }

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

describe('AppointmentBooker — AERR105', () => {
  it('Annuler un RDV : rien ne part sans confirmation nommée', async () => {
    fetchAllPages.mockResolvedValue([RDV])
    const confirmer = vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<AppointmentBooker leadId={9} />)
    const annuler = await screen.findByRole('button', { name: 'Annuler' })

    fireEvent.click(annuler)
    await waitFor(() => expect(confirmer).toHaveBeenCalledTimes(1))
    expect(confirmer.mock.calls[0][0]).toMatch(/14\/11/)
    expect(confirmer.mock.calls[0][0]).toMatch(/10:00/)
    expect(crmApi.updateAppointment).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.updateAppointment)
      .toHaveBeenCalledWith(5, { statut: 'annule' }))
    expect(crmApi.updateAppointment).toHaveBeenCalledTimes(1)
  })
})

describe('AERR176 — refus des notes sous les notes', () => {
  const planifier = async (refus) => {
    fetchAllPages.mockResolvedValue([])
    crmApi.createAppointment.mockRejectedValue({ response: { status: 400, data: refus } })
    render(<AppointmentBooker leadId={9} />)
    fireEvent.click(await screen.findByRole('button', { name: /Planifier/ }))
    fireEvent.change(document.getElementById('appt-scheduled-at'), { target: { value: '2030-11-14T10:00' } })
    fireEvent.change(document.getElementById('appt-notes'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await screen.findByRole('alert')
  }

  it('400 {notes} : #appt-notes invalide relié au message, la date reste valide', async () => {
    await planifier({ notes: ['Texte trop long.'] })
    const notes = document.getElementById('appt-notes')
    expect(notes).toHaveAttribute('aria-invalid', 'true')
    expect(notes).toHaveAttribute('aria-describedby', 'appt-error')
    expect(screen.getByRole('alert')).toHaveTextContent('Notes : Texte trop long.')
    const date = document.getElementById('appt-scheduled-at')
    expect(date).not.toHaveAttribute('aria-invalid', 'true')
    expect(date).not.toHaveAttribute('aria-describedby')
  })

  it('400 {scheduled_at} : la date seule est marquée', async () => {
    await planifier({ scheduled_at: ['Date invalide.'] })
    expect(document.getElementById('appt-scheduled-at')).toHaveAttribute('aria-invalid', 'true')
    expect(document.getElementById('appt-notes')).not.toHaveAttribute('aria-invalid', 'true')
  })
})

describe('D-CHL5-74 — un rendez-vous de plus remplace la visite déjà posée', () => {
  const planifier = async (reponse) => {
    fetchAllPages.mockResolvedValue([])
    crmApi.createAppointment.mockReset()
    crmApi.createAppointment.mockRejectedValueOnce({
      response: {
        status: 409,
        data: documentContrat('crm', 'lead_visite_planifier').exemple_visite_existante,
      },
    }).mockResolvedValueOnce({ data: {} })
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(reponse)
    render(<AppointmentBooker leadId={9} />)
    fireEvent.click(await screen.findByRole('button', { name: /Planifier/ }))
    fireEvent.change(document.getElementById('appt-scheduled-at'), { target: { value: '2030-11-14T10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(confirmer).toHaveBeenCalledTimes(1))
    expect(confirmer.mock.calls[0][0])
      .toContain('Une visite existe le 24/09/2026 à 9h30, avec Youssef Alami.')
  }

  it('accord : le même rendez-vous repart avec replanifier', async () => {
    await planifier(true)
    await waitFor(() => expect(crmApi.createAppointment).toHaveBeenLastCalledWith({
      lead: 9, scheduled_at: '2030-11-14T10:00', notes: '', replanifier: true,
    }))
    await waitFor(() => expect(document.getElementById('appt-booker-form')).toBeNull())
  })

  it('refus : rien ne repart, la saisie reste', async () => {
    await planifier(false)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled())
    expect(crmApi.createAppointment).toHaveBeenCalledTimes(1)
    expect(document.getElementById('appt-scheduled-at')).toHaveValue('2030-11-14T10:00')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('D-CHL5-61 — client qui ne veut plus être contacté : la confirmation du rendez-vous', () => {
  it('« Confirmer par WhatsApp » disparaît avec sa raison ; « Annuler » reste', async () => {
    fetchAllPages.mockResolvedValue([RDV])
    render(<AppointmentBooker leadId={9} oppose />)
    expect(await screen.findByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
    expect(screen.getByText('Ce client ne veut plus être contacté : pas de message WhatsApp.')).toBeInTheDocument()
  })
})

describe('L\'heure d\'un rendez-vous est celle du Maroc, jamais celle du poste', () => {
  it('11:00 reste 11:00 sur la ligne et dans la confirmation d\'annulation', async () => {
    const poste = globalThis.process.env.TZ
    globalThis.process.env.TZ = 'Europe/Paris'
    onTestFinished(() => { globalThis.process.env.TZ = poste ?? 'UTC' })
    fetchAllPages.mockResolvedValue([{ ...RDV, scheduled_at: '2026-12-28T11:00:00+00:00' }])
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<AppointmentBooker leadId={9} />)
    const annuler = await screen.findByRole('button', { name: 'Annuler' })
    expect(screen.getByText(/28 décembre 2026/)).toHaveTextContent('11:00')
    fireEvent.click(annuler)
    await waitFor(() => expect(confirmer).toHaveBeenCalledTimes(1))
    expect(confirmer.mock.calls[0][0]).toContain('28/12/2026 à 11:00')
  })
})
