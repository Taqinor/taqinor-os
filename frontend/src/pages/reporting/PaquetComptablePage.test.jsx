import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../test/selectNatif'

vi.mock('../../api/reportingApi', () => ({
  default: { paquetComptable: vi.fn(), paquetComptableFichier: vi.fn() },
}))
const deliver = vi.fn()
vi.mock('../../utils/downloadBlob', () => ({
  downloadBlobInGesture: () => ({ win: null, deliver }),
}))

import reportingApi from '../../api/reportingApi'
import PaquetComptablePage from './PaquetComptablePage'

beforeAll(polyfillResizeObserver)
afterEach(() => { cleanup(); vi.useRealTimers() })

const apercu = (patch = {}) => ({ ...exempleContrat('reporting', 'paquet_comptable'), ...patch })
const texte = () => document.body.textContent.replace(/\s/g, ' ')
const bouton = () => screen.getByRole('button', { name: 'Préparer le paquet de décembre' })
const pret = () => screen.findByText('Journal des ventes')

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 10, 9))
  reportingApi.paquetComptable.mockResolvedValue({ data: apercu() })
  reportingApi.paquetComptableFichier.mockResolvedValue({ data: new Blob(['zip']) })
})

describe('Paquet comptable', () => {
  it('demande le dernier mois clos et écrit pièces, rapprochements et PDF manquants', async () => {
    render(<PaquetComptablePage />)
    await pret()
    expect(reportingApi.paquetComptable).toHaveBeenCalledWith({ mois: '2026-12' })
    const t = texte()
    expect(t).toContain('mois clos')
    expect(t).toContain('à confirmer avec votre comptable')
    expect(t).toContain('412 320,00 MAD TTC')
    expect(t).toContain('balance-agee_au-2027-01-10.xlsx')
    expect(t).toContain('Total du journal = résumé de TVA')
    // R2 : l'état du paquet vient en tête, et la ligne des totaux ne parle que des totaux.
    const etat = t.indexOf('À vérifier avant envoi : Factures du mois en PDF')
    expect(etat).toBeGreaterThan(-1)
    expect(etat).toBeLessThan(t.indexOf('Journal des ventes'))
    expect(t).toContain('Totaux égaux')
    expect(t).not.toContain('Conforme')
    expect(t).toContain('FAC-202612-0007 (Ferme Atlas)')
    expect(t).not.toContain('—')
  })

  it('prépare le fichier du mois, et dit quand l’export échoue', async () => {
    render(<PaquetComptablePage />)
    await pret()
    fireEvent.click(bouton())
    await waitFor(() => expect(deliver).toHaveBeenCalledWith(
      expect.any(Blob), 'paquet-comptable_2026-12.zip'))
    reportingApi.paquetComptableFichier.mockRejectedValue(new Error('500'))
    fireEvent.click(bouton())
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent', "L'export n'a pas pu être fait. Réessayez.")
  })

  it('dit l’écart avec son montant', async () => {
    const [a] = apercu().rapprochements
    const phrase = 'Écart de 12 000,00 MAD TTC. Ne pas envoyer avant d’avoir trouvé la ligne.'
    reportingApi.paquetComptable.mockResolvedValue({
      data: apercu({ rapprochements: [{ ...a, conforme: false, phrase }] }),
    })
    render(<PaquetComptablePage />)
    await pret()
    expect(screen.getByText(phrase)).toBeTruthy()
  })

  it('mois vide : expliqué, sans bouton ; le mois en cours est dit non clos', async () => {
    reportingApi.paquetComptable.mockResolvedValue({ data: apercu({ vide: true }) })
    render(<PaquetComptablePage />)
    expect(await screen.findByText('Rien ce mois.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('option', { name: 'Janvier 2027 (mois non clos)' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Mois'), { target: { value: '2027-01' } })
    await waitFor(() => expect(reportingApi.paquetComptable).toHaveBeenLastCalledWith({ mois: '2027-01' }))
  })

  it('sans le droit d’exporter : bouton grisé et raison, sans code', async () => {
    reportingApi.paquetComptable.mockRejectedValue({
      response: { status: 403, data: { detail: 'Droit « Exporter » manquant (ventes_export).' } },
    })
    render(<PaquetComptablePage />)
    expect(await screen.findByText(
      "Votre rôle n'a pas le droit d'exporter. Demandez-le au directeur.")).toBeTruthy()
    expect(bouton().disabled).toBe(true)
    expect(texte()).not.toContain('ventes_export')
  })

  it('lecture en échec : « Réessayer » relit', async () => {
    reportingApi.paquetComptable.mockRejectedValueOnce(new Error('500'))
    render(<PaquetComptablePage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await pret()
  })
})
