import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderInstallationDetail as rendre } from '../../test/installationDetailHarness'
import { polyfillResizeObserver } from '../../test/selectNatif'
import AttestationsChantier from '../../features/installations/fiche/AttestationsChantier'
import DossierRemise from '../../features/installations/fiche/DossierRemise'
import { toast } from '../../ui/confirm'

/* ADOC73 — deux attestations distinctes (installation / fin de travaux) qui
   transmettent leur type, soumises à pvReady comme PV/BL/dossier, et le motif
   d'un 409 serveur affiché au lieu d'un aperçu vide. */

beforeAll(polyfillResizeObserver)

const docs = vi.hoisted(() => ({ attestation: vi.fn(), pvReceptionDefinitive: vi.fn(), dossierRemise: vi.fn(), piecesDossierRemise: vi.fn() }))
vi.mock('../../api/documentsApi', () => ({ default: docs }))
vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)
vi.mock('../../api/crmApi', async () => (await import('../../test/selectNatif')).crmApiMock)
vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)
vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
  },
}))
vi.mock('./ChantierGateTimeline', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('./ChantierChecklist', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../features/installations/offline/OfflineSyncIndicator', async () => (await import('../../test/selectNatif')).composantNul)

const ouvrirDocuments = async (user) => {
  await user.click(await screen.findByRole('tab', { name: /Documents/ }))
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('InstallationDetail — ADOC73 attestations', () => {
  it('fin de travaux transmet type=fin_travaux', async () => {
    docs.attestation.mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    rendre({ id: 7, reference: 'CH-7', statut: 'installe', annule: false })
    await ouvrirDocuments(user)
    await user.click(screen.getByRole('button', { name: 'Attestation de fin de travaux' }))
    await waitFor(() => expect(docs.attestation).toHaveBeenCalledWith(7, 'fin_travaux'))
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    await user.click(screen.getByRole('button', { name: 'Attestation d’installation' }))
    await waitFor(() => expect(docs.attestation).toHaveBeenLastCalledWith(7, 'installation'))
  })

  it('attestation désactivée tant que pvReady est faux', async () => {
    const user = userEvent.setup()
    rendre({ id: 8, reference: 'CH-8', statut: 'signe', annule: false })
    await ouvrirDocuments(user)
    expect(screen.getByRole('button', { name: 'Attestation de fin de travaux' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Attestation d’installation' })).toBeDisabled()
    expect(docs.attestation).not.toHaveBeenCalled()
  })

  it('un 409 affiche son motif', async () => {
    docs.attestation.mockRejectedValue({
      response: { status: 409, data: { detail: 'Réception non prononcée : attestation refusée.' } },
    })
    const user = userEvent.setup()
    rendre({ id: 9, reference: 'CH-9', statut: 'installe', annule: false })
    await ouvrirDocuments(user)
    await user.click(screen.getByRole('button', { name: 'Attestation de fin de travaux' }))
    expect(await screen.findByText('Réception non prononcée : attestation refusée.'))
      .toBeInTheDocument()
  })

  it('PV de réception définitive : bouton après la définitive seulement', async () => {
    // ACSV95 — absent avant la définitive, présent après ; ouvre l'aperçu du PDF définitive.
    docs.pvReceptionDefinitive.mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    const { unmount } = rendre({
      id: 11, reference: 'CH-11', statut: 'receptionne', annule: false,
      type_installation: 'industriel', date_reception_definitive: null })
    await user.click(await screen.findByRole('tab', { name: /Jalons/ }))
    expect(screen.queryByRole('button', { name: 'PV de réception définitive' })).toBeNull()
    unmount()
    rendre({
      id: 12, reference: 'CH-12', statut: 'receptionne', annule: false,
      type_installation: 'industriel', date_reception_definitive: '2026-11-06' })
    await user.click(await screen.findByRole('tab', { name: /Jalons/ }))
    await user.click(await screen.findByRole('button', { name: 'PV de réception définitive' }))
    await waitFor(() => expect(docs.pvReceptionDefinitive).toHaveBeenCalledWith(12))
  })
})

describe('DT-53 — dossier de remise composé', () => {
  it('tout est coché ; la pièce décochée n’est pas demandée', async () => {
    docs.piecesDossierRemise.mockResolvedValue({ data: [
      { cle: 'garanties', libelle: 'Garanties' }, { cle: 'monitoring', libelle: 'Accès au suivi de production' },
      { cle: 'pv_reception', libelle: 'PV de réception signé' }] })
    const ouvrirApercu = vi.fn()
    render(<DossierRemise installation={{ id: 7, reference: 'CH-7' }} pret ouvrirApercu={ouvrirApercu} />)
    await userEvent.click(screen.getByRole('button', { name: 'Dossier de remise' }))
    const acces = await screen.findByRole('checkbox', { name: 'Accès au suivi de production' })
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(3)
    await userEvent.click(acces)
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le dossier' }))
    expect(ouvrirApercu).toHaveBeenCalledWith('Dossier de remise', 'dossier-remise-CH-7.pdf', expect.any(Function))
    ouvrirApercu.mock.calls[0][2]()
    expect(docs.dossierRemise).toHaveBeenCalledWith(7, ['garanties', 'pv_reception'])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('rien à remettre encore : le refus du serveur est dit, aucune fenêtre', async () => {
    docs.piecesDossierRemise.mockRejectedValue({ response: { status: 409, data: { detail: 'Chantier annulé' } } })
    const dit = vi.spyOn(toast, 'error')
    render(<DossierRemise installation={{ id: 7, reference: 'CH-7' }} pret ouvrirApercu={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Dossier de remise' }))
    await waitFor(() => expect(dit).toHaveBeenCalledWith('Chantier annulé'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

/* D-CHL5-87 — l'attestation d'installation d'un chantier passé de A à B restait au nom de A, sans
   avertissement ni bouton pour la refaire. */
describe('AttestationsChantier — attestation au nom de l’ancien client', () => {
  const PHRASE = 'Établie au nom de l\'ancien client : à réémettre.'
  const REFAIRE = { name: 'Régénérer : Attestation d’installation' }
  const chantier = { id: 7, reference: 'CH-7', attestations_a_reemettre: { installation: PHRASE } }
  const rendreSeules = (props = {}) => {
    const suite = { ouvrirApercu: vi.fn(), onRegeneree: vi.fn() }
    render(<AttestationsChantier installation={chantier} pret peutRegenerer {...suite} {...props} />)
    return suite
  }
  beforeEach(() => { docs.attestation.mockResolvedValue({ data: 'pdf' }) })

  it('seule l’attestation au nom de l’ancien client est signalée et se régénère', async () => {
    const { ouvrirApercu, onRegeneree } = rendreSeules()
    expect(screen.getAllByText(PHRASE)).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /Régénérer/ })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', REFAIRE))
    expect(docs.attestation).toHaveBeenCalledWith(7, 'installation', { regenerer: true })
    await waitFor(() => expect(onRegeneree).toHaveBeenCalledTimes(1))
    expect(ouvrirApercu).toHaveBeenCalledWith('Attestation d’installation', 'attestation-installation-CH-7.pdf', expect.any(Function))
    // L'aperçu relit la version déposée : il n'en crée jamais une de plus.
    await ouvrirApercu.mock.calls[0][2]()
    expect(docs.attestation).toHaveBeenLastCalledWith(7, 'installation')
  })

  it('rien à refaire : ni phrase ni bouton', () => {
    rendreSeules({ installation: { ...chantier, attestations_a_reemettre: {} } })
    expect(screen.queryByText(PHRASE)).toBeNull()
    expect(screen.queryByRole('button', { name: /Régénérer/ })).toBeNull()
  })

  it('un compte qui ne gère pas le chantier lit la phrase, sans le bouton', () => {
    rendreSeules({ peutRegenerer: false })
    expect(screen.getByText(PHRASE)).toBeInTheDocument()
    expect(screen.queryByRole('button', REFAIRE)).toBeNull()
  })

  it('refus du serveur : sa phrase, et aucun aperçu', async () => {
    docs.attestation.mockRejectedValue({ response: { status: 409, data: new Blob([JSON.stringify({ detail: 'Chantier annulé' })]) } })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const { ouvrirApercu } = rendreSeules()
    await userEvent.click(screen.getByRole('button', REFAIRE))
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Chantier annulé'))
    expect(ouvrirApercu).not.toHaveBeenCalled()
    erreur.mockRestore()
  })
})
