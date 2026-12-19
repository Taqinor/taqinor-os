// Nouveau fichier car : vue neuve (ACHT1361 — téléphone « Fin de journée »).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FinDeJournee from './FinDeJournee'

vi.mock('../../../api/installationsApi', () => ({
  default: {
    noter: vi.fn(() => Promise.resolve({ data: {} })),
    noterIntervention: vi.fn(() => Promise.resolve({ data: {} })),
    retourDepot: vi.fn(() => Promise.resolve({ data: {} })),
    getLienRapportIntervention: vi.fn(),
  },
}))
vi.mock('../offline/fieldOutbox', () => ({
  FIELD_OPS: { RETOUR: 'intervention.retour' },
  withOfflineFallback: vi.fn((appel) => appel().then((data) => ({ queued: false, data }))),
}))
vi.mock('../offline/useFieldOutbox', () => ({
  useFieldOutbox: () => ({ online: false, pending: 2, pendingPhotos: 1, failed: [], flushing: false, flush: vi.fn() }),
}))

import installationsApi from '../../../api/installationsApi'
import { withOfflineFallback } from '../offline/fieldOutbox'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const arret = (variante) => ({
  ...reponseContrat('installations', 'ma_tournee_journee', variante).data.stops[0],
  installation: 12, client_nom: 'Usine Atlas Plast', statut: 'sur_site', contact_site_telephone: '0661000000',
})
const DATE = reponseContrat('installations', 'ma_tournee_journee').data.date

beforeEach(() => { vi.clearAllMocks() })

describe('FinDeJournee (ACHT1361)', () => {
  it('le bilan servi se remplit seul ; null se lit « à renseigner » ; un seul bouton or', () => {
    const stop = arret('exemple')
    const b = stop.bilan_du_jour
    const { container } = render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(within(auj).getByText(String(b.photos))).toBeInTheDocument()
    expect(within(auj).getByText(`${Math.floor(b.duree_sur_site_min / 60)}`)).toBeInTheDocument()
    expect(within(auj).getByText(`${String(b.duree_sur_site_min % 60).padStart(2, '0')}`)).toBeInTheDocument()
    // panneaux_poses et series.total : null servis → « à renseigner », jamais 0.
    expect(within(auj).getAllByText('à renseigner')).toHaveLength(2)
    expect(within(auj).getByText(`${b.checklist.faits} sur ${b.checklist.total}`)).toBeInTheDocument()
    expect(within(auj).getByText(String(b.series_jour))).toBeInTheDocument()
    expect(within(auj).getByText(String(b.series_total))).toBeInTheDocument()
    expect(container.querySelectorAll('.ch-fin__or')).toHaveLength(1)
    // ACHT1903 en attente : aucun choix de photos pour le client.
    expect(screen.queryByText(/choisissez|Le client reçoit/i)).not.toBeInTheDocument()
    expect(container.textContent).not.toMatch(/MAD|DH|prix|marge/i)
  })

  it("durée null ⇒ aucune durée affichée ; aucun bloc d'envoi de photos au client", () => {
    render(<FinDeJournee stop={arret('exemple_sans_donnee')} date={DATE} onRetour={() => {}} />)
    const auj = screen.getByRole('region', { name: "Aujourd'hui" })
    expect(within(auj).queryByText('sur site')).not.toBeInTheDocument()
    expect(auj.textContent).not.toMatch(/0\s*h\s*00/)
    expect(screen.queryByRole('region', { name: /Photos pour le client/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/choisissez|Le client reçoit/i)).not.toBeInTheDocument()
  })

  it('« Terminer la journée » : la note part au fil du chantier, le retour par la file hors ligne', async () => {
    const onTerminee = vi.fn()
    const stop = arret('exemple')
    render(<FinDeJournee stop={stop} date={DATE} onRetour={() => {}} onTerminee={onTerminee} />)
    expect(screen.getByRole('status')).toHaveTextContent("3 envois partiront dès qu'il y a du réseau")
    await userEvent.type(screen.getByLabelText("Note pour l'équipe de demain"), 'Reste la rangée nord.')
    await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
    await waitFor(() => expect(onTerminee).toHaveBeenCalledWith(stop))
    expect(installationsApi.noter).toHaveBeenCalledWith(12, 'Un mot pour demain : Reste la rangée nord.')
    expect(withOfflineFallback).toHaveBeenCalledWith(expect.any(Function), 'intervention.retour', { intervention: stop.id })
    expect(installationsApi.retourDepot).toHaveBeenCalledWith(stop.id)
  })

  it('le compte rendu part au client en deux gestes (lien public + WhatsApp)', async () => {
    installationsApi.getLienRapportIntervention.mockResolvedValue({ data: { url: 'https://x.ma/intervention-rapport/abc' } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<FinDeJournee stop={arret('exemple')} date={DATE} onRetour={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Envoyer le compte rendu/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/212661000000\?text=.*intervention-rapport/), '_blank', 'noopener')
    ouvrir.mockRestore()
  })
})
