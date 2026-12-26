// QJR570 — la confirmation de recomposition offre « garder » ET « prendre N
// (recalculé) » : le provider rend true / 'alternative' / false.
// Run : npx vitest run src/providers/ConfirmProvider.alternative.test.jsx
import { useEffect } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import ConfirmProvider from './ConfirmProvider'
import { useConfirm } from './confirm-context'
import { avecPasseOutre, demanderPasseOutre } from '../lib/passeOutre'
import axios, { AxiosError } from 'axios'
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

describe('P42-05 — « Passer outre » offre un motif, jamais exigé', () => {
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
     en-tête absent → refus marqué ; en-tête, avec ou sans motif → 200 (décision du 25/12/2026). */
  const servir = () => {
    const recues = []
    const premier = exempleContrat('installations', 'chantier_changer_statut', 'exemple')
    const adapter = async (config) => {
      const corps = JSON.parse(config.data)
      const marque = config.headers.get('X-Taqinor-Passe-Outre') ?? null
      recues.push({ marque, corps })
      const data = marque ? { ok: true } : premier
      const status = data.ok ? 200 : 409
      const response = { status, data, headers: {}, config, statusText: '' }
      if (status === 200) return response
      throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
    }
    return { recues, adapter }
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

  it('motif laissé vide : le geste repart avec la seule marque, sans seconde question', async () => {
    monter()
    const { recues, adapter } = servir()
    const p = api.patch('/installations/chantiers/7/', { statut: 'installe' }, { adapter })
    await userEvent.click(await screen.findByRole('button', { name: 'Passer outre' }))
    expect((await p).data).toEqual({ ok: true })
    expect(recues).toEqual([
      { marque: null, corps: { statut: 'installe' } },
      { marque: 'directeur', corps: { statut: 'installe' } },
    ])
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('une confirmation ordinaire n’a pas de champ motif', async () => {
    monter()
    await act(async () => { demander({ title: 'Simple' }) })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeEnabled()
  })
})

/* D4 (L5 Chantiers, lot 5, relecture en direct) — « Émettre » une facture par passe-outre AVEC un
   motif rendait « Type de média … non supporté » : le premier envoi, sans corps, laisse
   `application/x-www-form-urlencoded` sur la config axios, et le rejeu y mettait le motif.
   Vrai axios, transport remplacé : ce qui est lu ici est ce qui part sur le réseau. */
function client() {
  const envois = []
  const api = axios.create({
    adapter: async (config) => {
      envois.push({
        type: String(config.headers.getContentType() ?? ''),
        corps: config.data,
        enTete: config.headers.get('X-Taqinor-Passe-Outre'),
      })
      const response = { status: envois.length === 1 ? 409 : 200, data: {}, headers: {}, config }
      if (response.status === 409) throw Object.assign(new Error('409'), { config, response })
      return response
    },
  })
  return { api, envois }
}

async function refuseePuisRejouee(envoyer, motif) {
  const { api, envois } = client()
  const refus = await envoyer(api).catch((e) => e)
  const reponse = await api(avecPasseOutre(refus.config, motif))
  return { reponse, envois }
}

describe('passe-outre : le motif part dans un format que la route accepte', () => {
  it('POST sans corps (émettre, remettre en brouillon) : le motif part en JSON', async () => {
    const { reponse, envois } = await refuseePuisRejouee(
      (api) => api.post('/ventes/factures/1/emettre/'), 'Accord du client')
    expect(envois[0].type).toContain('application/x-www-form-urlencoded') // ce qu'axios pose seul
    expect(envois[1].type).toContain('application/json')
    expect(JSON.parse(envois[1].corps)).toEqual({ motif_passe_outre: 'Accord du client' })
    expect(envois[1].enTete).toBe('directeur')
    expect(reponse.status).toBe(200)
  })

  it('DELETE sans corps et PATCH avec corps : JSON aussi, le corps d’origine reste', async () => {
    const suppression = await refuseePuisRejouee((api) => api.delete('/x/1/'), 'Doublon')
    expect(suppression.envois[1].type).toContain('application/json')
    expect(JSON.parse(suppression.envois[1].corps)).toEqual({ motif_passe_outre: 'Doublon' })
    const modif = await refuseePuisRejouee((api) => api.patch('/x/1/', { note: 'a' }), 'Erreur de saisie')
    expect(modif.envois[1].type).toContain('application/json')
    expect(JSON.parse(modif.envois[1].corps)).toEqual({ note: 'a', motif_passe_outre: 'Erreur de saisie' })
  })

  it('sans motif : la requête repart telle quelle, sans corps', async () => {
    const { envois } = await refuseePuisRejouee((api) => api.post('/ventes/factures/1/emettre/'), true)
    expect(envois[1].corps).toBeUndefined()
    expect(envois[1].enTete).toBe('directeur')
  })

  it('envoi de fichier : jamais retypé en JSON', async () => {
    const form = new FormData()
    form.set('statut', 'installe')
    const { envois } = await refuseePuisRejouee((api) => api.post('/x/', form), 'Pose avancée')
    expect(envois[1].type).not.toContain('application/json')
    expect(envois[1].corps.get('motif_passe_outre')).toBe('Pose avancée')
  })

  it('en-têtes simples : l’ancien type est remplacé, jamais doublé', () => {
    const config = avecPasseOutre({ headers: { 'content-type': 'application/x-www-form-urlencoded', A: '1' } }, 'x')
    expect(config.headers).toEqual({
      A: '1', 'X-Taqinor-Passe-Outre': 'directeur', 'Content-Type': 'application/json',
    })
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
