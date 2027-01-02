import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../ui/Toaster'
import useEnvois from './useEnvois'

vi.mock('../ui/Toaster', () => ({ toast: { error: vi.fn(), info: vi.fn() } }))

const fichier = (nom, contenu = nom) => Object.assign(new File([contenu], nom), { contenu })

describe('CHE-2 — trente fichiers d’un coup', () => {
  let rayon
  let reseau
  const envoyer = (f) => {
    if (!reseau) return Promise.reject(new Error('Network Error'))
    if (f.name === 'faux.pdf') return Promise.reject({ response: { status: 400, data: { file: 'Format non supporté.' } } })
    rayon.push(f)
    if (rayon.length === 8) reseau = false // le fichier est arrivé, la coupure suit
    return Promise.resolve()
  }
  const dejaLa = async (f) => {
    const la = reseau && rayon.find((r) => r.contenu === f.contenu)
    return la ? { id: 1, nom: la.name, endroit: 'dossier Contrats' } : null
  }
  beforeEach(() => { rayon = []; reseau = true; vi.clearAllMocks() })

  it('réseau coupé puis rendu : chaque fichier est arrivé une fois, ou dit pourquoi non', async () => {
    const { result } = renderHook(() => useEnvois(envoyer, vi.fn(), dejaLa))
    const choisis = [...Array.from({ length: 26 }, (_, i) => fichier(`Scan_${i}.pdf`)),
      fichier('Scan_3 (1).pdf', 'Scan_3.pdf'), fichier('faux.pdf')]
    const refus = ['film.mp4', 'liste.xlsx'].map((nom) => ({ file: fichier(nom), error: `Refusé (${nom}).` }))
    await act(() => result.current.ajouter(choisis, { refus }))
    expect(rayon).toHaveLength(8)
    expect(result.current.lignes).toHaveLength(30)
    reseau = true
    await act(() => result.current.reessayer())
    const par = (etat) => result.current.lignes.filter((l) => l.etat === etat)
    expect([par('fait').length, par('deja').length, par('rate').length]).toEqual([26, 1, 3])
    expect(new Set(rayon.map((f) => f.contenu)).size).toBe(26)
    expect(rayon).toHaveLength(26)
    expect(par('rate').map((l) => l.motif)).toEqual(['Format non supporté.', 'Refusé (film.mp4).', 'Refusé (liste.xlsx).'])
  })

  it('fenêtre fermée en route : un doublon non renvoyé se dit quand même', async () => {
    const { result, unmount } = renderHook(() => useEnvois(envoyer, vi.fn(), dejaLa))
    rayon.push(fichier('CIN.pdf'))
    let fin
    act(() => { fin = result.current.ajouter([fichier('CIN (1).pdf', 'CIN.pdf')]) })
    unmount()
    await fin
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Déjà dans la bibliothèque, pas renvoyé : CIN (1).pdf.'))
  })
})
