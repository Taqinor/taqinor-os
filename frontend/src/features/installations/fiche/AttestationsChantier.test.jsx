// Nouveau fichier car : composant neuf
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AttestationsChantier from './AttestationsChantier'

/* D-CHL5-87 — l'attestation d'installation d'un chantier passé de A à B restait au nom de A, sans
   avertissement ni bouton pour la refaire. */
const { api, erreur } = vi.hoisted(() => ({ api: { attestation: vi.fn() }, erreur: vi.fn() }))
vi.mock('../../../api/documentsApi', () => ({ default: api }))
vi.mock('../../../ui/confirm', () => ({ toast: { error: erreur } }))

const PHRASE = 'Établie au nom de l\'ancien client : à réémettre.'
const REFAIRE = { name: 'Régénérer : Attestation d’installation' }
const chantier = { id: 7, reference: 'CH-7', attestations_a_reemettre: { installation: PHRASE } }
const rendre = (props = {}) => {
  const suite = { ouvrirApercu: vi.fn(), onRegeneree: vi.fn() }
  render(<AttestationsChantier installation={chantier} pret peutRegenerer {...suite} {...props} />)
  return suite
}

beforeEach(() => { api.attestation.mockResolvedValue({ data: 'pdf' }) })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AttestationsChantier', () => {
  it('seule l’attestation au nom de l’ancien client est signalée et se régénère', async () => {
    const { ouvrirApercu, onRegeneree } = rendre()
    expect(screen.getAllByText(PHRASE)).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /Régénérer/ })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', REFAIRE))
    expect(api.attestation).toHaveBeenCalledWith(7, 'installation', { regenerer: true })
    await waitFor(() => expect(onRegeneree).toHaveBeenCalledTimes(1))
    expect(ouvrirApercu).toHaveBeenCalledWith('Attestation d’installation', 'attestation-installation-CH-7.pdf', expect.any(Function))
    // L'aperçu relit la version déposée : il n'en crée jamais une de plus.
    await ouvrirApercu.mock.calls[0][2]()
    expect(api.attestation).toHaveBeenLastCalledWith(7, 'installation')
  })

  it('rien à refaire : ni phrase ni bouton', () => {
    rendre({ installation: { ...chantier, attestations_a_reemettre: {} } })
    expect(screen.queryByText(PHRASE)).toBeNull()
    expect(screen.queryByRole('button', { name: /Régénérer/ })).toBeNull()
  })

  it('un compte qui ne gère pas le chantier lit la phrase, sans le bouton', () => {
    rendre({ peutRegenerer: false })
    expect(screen.getByText(PHRASE)).toBeInTheDocument()
    expect(screen.queryByRole('button', REFAIRE)).toBeNull()
  })

  it('refus du serveur : sa phrase, et aucun aperçu', async () => {
    api.attestation.mockRejectedValue({ response: { status: 409, data: new Blob([JSON.stringify({ detail: 'Chantier annulé' })]) } })
    const { ouvrirApercu } = rendre()
    await userEvent.click(screen.getByRole('button', REFAIRE))
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Chantier annulé'))
    expect(ouvrirApercu).not.toHaveBeenCalled()
  })
})
