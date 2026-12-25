// QJR570 — la confirmation de recomposition offre « garder » ET « prendre N
// (recalculé) » : le provider rend true / 'alternative' / false.
// Run : npx vitest run src/providers/ConfirmProvider.alternative.test.jsx
import { useEffect } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import ConfirmProvider from './ConfirmProvider'
import { useConfirm } from './confirm-context'
import { avecPasseOutre, demanderPasseOutre } from '../lib/passeOutre'
import { AxiosError } from 'axios'
import api from '../api/axios'
import { exempleContrat } from '../test/fixtures/contractSamples'

const sonde = { demander: null }
function Sonde() {
  const confirm = useConfirm()
  useEffect(() => { sonde.demander = confirm }, [confirm])
  return null
}
const demander = (options) => sonde.demander(options)

const OPTIONS = {
  title: 'Garder vos saisies ?',
  confirmLabel: 'Recomposer en les gardant',
  alternativeLabel: 'Prendre N (recalculé)',
}

function monter() {
  render(<ConfirmProvider><Sonde /></ConfirmProvider>)
}

describe('P42-05 — « Passer outre » offre un motif, jamais exigé par l’écran', () => {
  it('motif facultatif : bouton actif sans motif ; le motif écrit est rendu ; champ vide au dialogue suivant', async () => {
    monter()
    let p
    await act(async () => { p = demanderPasseOutre('Ce chantier avance une étape à la fois.') })
    const valider = await screen.findByRole('button', { name: 'Passer outre' })
    expect(valider).toBeEnabled()
    expect(screen.getByRole('textbox', { name: 'Motif (facultatif)' })).not.toBeRequired()
    await userEvent.type(screen.getByRole('textbox', { name: /Motif/ }), ' Pose en avance ')
    await userEvent.click(valider)
    expect(await p).toBe('Pose en avance')

    await act(async () => { p = demanderPasseOutre('Ce document est figé.') })
    await userEvent.type(await screen.findByRole('textbox', { name: /Motif/ }), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Passer outre' }))
    expect(await p).toBe(true)

    await act(async () => { p = demanderPasseOutre('Ce document est figé.') })
    expect(await screen.findByRole('textbox', { name: /Motif/ })).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await p).toBe(false)
  })

  /* Le vrai client (`api/axios.js`) devant un serveur qui suit le contrat `chantier_changer_statut` :
     en-tête absent → refus marqué ; en-tête sans motif → il le demande ; les deux → 200. */
  const servir = () => {
    const recues = []
    const sansMotif = exempleContrat('installations', 'chantier_changer_statut', 'saut_motive').exemple_409_sans_motif
    const premier = exempleContrat('installations', 'chantier_changer_statut', 'exemple')
    const adapter = async (config) => {
      const corps = JSON.parse(config.data)
      const marque = config.headers.get('X-Taqinor-Passe-Outre') ?? null
      recues.push({ marque, corps })
      const data = marque ? (corps.motif_passe_outre ? { ok: true } : sansMotif) : premier
      const status = data.ok ? 200 : 409
      const response = { status, data, headers: {}, config, statusText: '' }
      if (status === 200) return response
      throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
    }
    return { recues, adapter, sansMotif }
  }

  it('le saut confirmé part avec la marque ET le motif, après une seule question', async () => {
    monter()
    const { recues, adapter } = servir()
    const p = api.patch('/installations/chantiers/7/', { statut: 'installe' }, { adapter })
    await userEvent.type(await screen.findByRole('textbox', { name: /Motif/ }), 'Chantier posé en avance')
    await userEvent.click(screen.getByRole('button', { name: 'Passer outre' }))
    expect((await p).data).toEqual({ ok: true })
    expect(recues.at(-1)).toEqual({ marque: 'directeur', corps: { statut: 'installe', motif_passe_outre: 'Chantier posé en avance' } })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('motif laissé vide : le geste repart ; si le serveur le réclame, sa phrase est posée et là le motif est exigé', async () => {
    monter()
    const { recues, adapter, sansMotif } = servir()
    const p = api.patch('/installations/chantiers/7/', { statut: 'installe' }, { adapter })
    await userEvent.click(await screen.findByRole('button', { name: 'Passer outre' }))
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent(sansMotif.detail))
    expect(recues.at(-1)).toEqual({ marque: 'directeur', corps: { statut: 'installe' } })
    expect(screen.getByRole('button', { name: 'Passer outre' })).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Motif (obligatoire)' }), 'Rattrapage')
    await userEvent.click(screen.getByRole('button', { name: 'Passer outre' }))
    expect((await p).data).toEqual({ ok: true })
    expect(recues).toHaveLength(3)
  })

  it('le serveur demande un motif jamais écrit : le dialogue s’ouvre avec sa phrase ; Annuler laisse le refus', async () => {
    monter()
    const { recues, adapter, sansMotif } = servir()
    const envoyer = () => api.patch('/installations/chantiers/7/', { statut: 'installe' }, avecPasseOutre({ adapter }))
    let p = envoyer()
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(sansMotif.detail)
    await userEvent.type(screen.getByRole('textbox', { name: /Motif/ }), 'Rattrapage')
    await userEvent.click(screen.getByRole('button', { name: 'Passer outre' }))
    expect((await p).data).toEqual({ ok: true })
    expect(recues.at(-1).corps.motif_passe_outre).toBe('Rattrapage')

    p = envoyer().catch((e) => e.response.status)
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    expect(await p).toBe(409)
  })

  it('une confirmation ordinaire n’a pas de champ motif', async () => {
    monter()
    await act(async () => { demander({ title: 'Simple' }) })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
  })
})

describe('QJR570 — confirmation à trois issues', () => {
  it('« Recomposer en les gardant » → true', async () => {
    monter()
    let p
    await act(async () => { p = demander(OPTIONS) })
    expect(screen.getByRole('button', { name: 'Prendre N (recalculé)' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Recomposer en les gardant' }))
    expect(await p).toBe(true)
  })

  it('« Prendre N (recalculé) » → "alternative"', async () => {
    monter()
    let p
    await act(async () => { p = demander(OPTIONS) })
    await userEvent.click(screen.getByRole('button', { name: 'Prendre N (recalculé)' }))
    expect(await p).toBe('alternative')
  })

  it('« Annuler » → false ; sans alternativeLabel, pas de troisième bouton', async () => {
    monter()
    let p
    await act(async () => { p = demander(OPTIONS) })
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await p).toBe(false)
    await act(async () => { p = demander({ title: 'Simple' }) })
    expect(screen.queryByRole('button', { name: /Prendre N/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await p).toBe(false)
  })
})
