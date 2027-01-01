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
    getAppointmentIcs: vi.fn(),
  },
}))
vi.mock('../../../ui/confirm', async (importOriginal) => ({
  ...(await importOriginal()),
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('../../../utils/downloadBlob', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadBlobInGesture: vi.fn(),
}))
vi.mock('../../../utils/fetchAllPages', () => ({
  default: vi.fn(),
}))

import crmApi from '../../../api/crmApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import AppointmentBooker from '../../../pages/crm/leads/AppointmentBooker'
import { toast } from '../../../ui/confirm'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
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

describe('« Ajouter à mon agenda » : la fenêtre s\'ouvre dans le geste', () => {
  const cliquerAgenda = async (reponse) => {
    fetchAllPages.mockResolvedValue([RDV])
    const attente = { win: { close: vi.fn() }, deliver: vi.fn() }
    downloadBlobInGesture.mockReturnValue(attente)
    crmApi.getAppointmentIcs.mockImplementation(reponse)
    render(<AppointmentBooker leadId={9} />)
    fireEvent.click(await screen.findByRole('button', { name: /Agenda/ }))
    // Sans attendre : la fenêtre est déjà ouverte, avant l'appel au serveur.
    expect(downloadBlobInGesture).toHaveBeenCalledTimes(1)
    expect(downloadBlobInGesture.mock.invocationCallOrder[0])
      .toBeLessThan(crmApi.getAppointmentIcs.mock.invocationCallOrder[0])
    return attente
  }

  it('livre le fichier du serveur dans cette fenêtre', async () => {
    const attente = await cliquerAgenda(() => Promise.resolve({ data: 'ics', headers: {} }))
    expect(crmApi.getAppointmentIcs).toHaveBeenCalledWith(5)
    await waitFor(() => expect(attente.deliver).toHaveBeenCalledWith('ics', 'rdv-5.ics'))
  })

  it('en échec, referme la fenêtre sans rien livrer', async () => {
    const attente = await cliquerAgenda(() => Promise.reject(new Error('réseau')))
    await waitFor(() => expect(attente.win.close).toHaveBeenCalledTimes(1))
    expect(attente.deliver).not.toHaveBeenCalled()
  })
})

describe('La saisie d\'un rendez-vous sans formulaire imbriqué', () => {
  const ouvrir = async () => {
    fetchAllPages.mockResolvedValue([])
    crmApi.createAppointment.mockReset()
    crmApi.createAppointment.mockResolvedValue({ data: {} })
    const vue = render(<AppointmentBooker leadId={9} />)
    const declencheur = await screen.findByRole('button', { name: /Planifier/ })
    expect(declencheur).toHaveAttribute('aria-expanded', 'false')
    expect(declencheur).toHaveAttribute('aria-controls', 'appt-booker-form')
    fireEvent.click(declencheur)
    expect(screen.getByRole('group', { name: 'Planifier un rendez-vous' }))
      .toHaveAttribute('id', 'appt-booker-form')
    expect(vue.container.querySelector('form')).toBeNull()
    fireEvent.change(screen.getByLabelText(/Date et heure/), { target: { value: '2030-11-14T10:00' } })
  }
  const PARTI = { lead: 9, scheduled_at: '2030-11-14T10:00', notes: '' }

  it.each([/Date et heure/, /Notes/])('Entrée dans le champ %s envoie, sans soumission native', async (champ) => {
    await ouvrir()
    // `false` : l'action par défaut du navigateur est bloquée.
    expect(fireEvent.keyDown(screen.getByLabelText(champ), { key: 'Enter' })).toBe(false)
    await waitFor(() => expect(crmApi.createAppointment.mock.calls).toEqual([[PARTI]]))
  })

  it('Entrée sur un bouton n\'envoie rien ; le clic sur « Confirmer » envoie', async () => {
    await ouvrir()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Annuler' }), { key: 'Enter' })
    expect(crmApi.createAppointment).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.createAppointment.mock.calls).toEqual([[PARTI]]))
  })
})

describe('Annulation d\'un rendez-vous : l\'échec se voit', () => {
  const annulerEtConfirmer = async () => {
    fetchAllPages.mockResolvedValue([RDV])
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AppointmentBooker leadId={9} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.updateAppointment).toHaveBeenCalledTimes(1))
  }

  it('bouton inerte pendant la requête ; en échec, message et liste inchangée', async () => {
    let refuser
    crmApi.updateAppointment.mockImplementationOnce(
      () => new Promise((_resolve, reject) => { refuser = reject }))
    await annulerEtConfirmer()
    expect(screen.getByRole('button', { name: 'Annulation…' })).toBeDisabled()
    refuser(new Error('réseau'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Annuler' })).toBeEnabled())
    expect(toast.error.mock.calls).toEqual([['Annulation du rendez-vous impossible — réessayez.']])
    expect(fetchAllPages).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Visites planifiées')).toBeInTheDocument()
  })

  it('en succès, la liste est relue et aucun message d\'erreur ne sort', async () => {
    await annulerEtConfirmer()
    await waitFor(() => expect(fetchAllPages).toHaveBeenCalledTimes(2))
    expect(toast.error).not.toHaveBeenCalled()
  })
})
