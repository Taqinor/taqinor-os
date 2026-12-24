import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Tour 6 — textes libres : rien ne part sans changement, et un montant masqué ne se réécrit pas d'ici.
const api = vi.hoisted(() => Object.fromEntries([
  'getConsommation', 'modifierLigneConsommation', 'getMemos', 'modifierMemo', 'getFiche', 'renseignerFiche',
].map((nom) => [nom, vi.fn()])))
vi.mock('../../api/installationsApi', () => ({ default: api }))

import { ConsommationPanel, FichePanel, MemosPanel } from './InterventionCapturePanels'
import { fieldOutbox } from './offline/fieldOutbox'
import { readCache } from '../offlinesync/readCache'

const PHRASE = 'Ce texte contient un montant réservé au bureau : demandez au bureau de le modifier.'
const MASQUE = 'Remise [montant réservé au bureau] vue'
const CHAMPS = [
  ['justification de consommation', ConsommationPanel, 'modifierLigneConsommation', () => screen.findByPlaceholderText("Justification de l'écart"),
    (texte) => api.getConsommation.mockResolvedValue({ data: { valide: false, lignes: [
      { id: 5, designation: 'Câble', quantite_prevue: '10', quantite_utilisee: '12', ecart: '2', hors_tolerance: true, justification: texte }] } })],
  ['transcription de mémo', MemosPanel, 'modifierMemo', () => screen.findByPlaceholderText('Transcription (éditable)'),
    (texte) => api.getMemos.mockResolvedValue({ data: [{ id: 3, transcript: texte }] })],
  ['texte de la fiche', FichePanel, 'renseignerFiche', () => screen.findByLabelText(/Observation/),
    (texte) => api.getFiche.mockResolvedValue({ data: { id: 1, valeurs: [{ id: 11, champ_libelle: 'Observation', champ_type: 'texte', valeur: texte }] } })],
]

beforeEach(() => {
  for (const nom of ['modifierLigneConsommation', 'modifierMemo', 'renseignerFiche']) api[nom].mockResolvedValue({ data: {} })
})
afterEach(async () => { await Promise.all([fieldOutbox.clear(), readCache.vider()]); vi.clearAllMocks() })

describe.each(CHAMPS)('%s', (_nom, Panneau, envoi, champ, servir) => {
  it('quitté sans changement : aucun envoi ; modifié : un seul', async () => {
    servir('Rail coupé')
    render(<Panneau intervention={{ id: 42 }} />)
    const c = await champ()
    await userEvent.click(c)
    await userEvent.tab()
    expect(api[envoi]).not.toHaveBeenCalled()
    await userEvent.type(c, ' net')
    fireEvent.blur(c)
    await waitFor(() => expect(api[envoi]).toHaveBeenCalledTimes(1))
    expect(JSON.stringify(api[envoi].mock.calls[0])).toContain('Rail coupé net')
  })
  it('montant masqué : lecture seule, la phrase dite, aucun envoi', async () => {
    servir(MASQUE)
    render(<Panneau intervention={{ id: 42 }} />)
    const c = await champ()
    expect(c).toHaveAttribute('readonly')
    expect(c).toHaveValue(MASQUE)
    expect(screen.getByText(PHRASE)).toBeInTheDocument()
    await userEvent.type(c, ' x')
    fireEvent.blur(c)
    expect(api[envoi]).not.toHaveBeenCalled()
  })
})
