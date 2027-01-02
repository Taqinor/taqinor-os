// Essai 5 (D6) — « Échec d'enregistrement » restait à côté de « ✓ Enregistré ». La vraie bibliothèque de bulles, sans simulacre.
import { describe, it, expect, afterEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { toast } from '../../../ui/Toaster'
import { voice } from '../../../lib/voice'
import useUnMessageDePanne from './useUnMessageDePanne'

const ECHEC = "Échec d'enregistrement — réessayez."
function Banc({ panne, etat }) { useUnMessageDePanne(panne, etat); return null }
const titres = () => toast.getToasts().map((b) => b.title)

describe('bulles d’échec d’enregistrement', () => {
  afterEach(() => toast.getToasts().forEach((b) => toast.dismiss(b.id)))

  it('panne puis retour : ni « Échec d’enregistrement » ni « Connexion perdue » à côté de « Enregistré »', async () => {
    const { rerender } = render(<Banc panne={{ echecs: 1 }} etat="erreur" />)
    await act(async () => { toast.error(ECHEC); toast.error(voice.networkError) })
    rerender(<Banc panne={{ echecs: 2 }} etat="erreur" />)
    expect(titres()).toEqual([voice.networkError]) // pendant la panne : une seule bulle
    rerender(<Banc panne={null} etat="enregistrement" />)
    rerender(<Banc panne={null} etat="enregistre" />)
    expect(titres()).toEqual([])
  })

  it('échec sans panne (refus sans motif), puis enregistrement réussi : la bulle d’échec part', async () => {
    const { rerender } = render(<Banc panne={null} etat="erreur" />)
    await act(async () => { toast.error(ECHEC) })
    rerender(<Banc panne={null} etat="enregistre" />)
    expect(titres()).toEqual([])
  })

  it('sans panne de cette fiche, « Connexion perdue » et les autres erreurs restent', async () => {
    const { rerender } = render(<Banc panne={null} etat="modifie" />)
    await act(async () => { toast.error(voice.networkError); toast.error('E-mail invalide.') })
    rerender(<Banc panne={null} etat="enregistre" />)
    expect(titres()).toEqual([voice.networkError, 'E-mail invalide.'])
  })
})
