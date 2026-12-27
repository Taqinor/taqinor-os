import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { AxiosError } from 'axios'
import { toast } from 'sonner'
import api from '../../api/axios'
import { ThemeProvider } from '../../design/ThemeProvider'
import EtapesChantierSection from './EtapesChantierSection'

/* ZB-1 — clé d'étape en doublon : le message commun (intercepteur) et l'écran
   disaient tous deux le refus, sous le nom technique « Cle ». On passe par la
   VRAIE instance axios (seul le transport est simulé). */

const adapterAvant = api.defaults.adapter
afterEach(() => { cleanup(); api.defaults.adapter = adapterAvant; vi.restoreAllMocks() })

const PHRASE = "Cette clé d'étape existe déjà."

describe('ZB-1 — un doublon de clé se dit une seule fois, sous « Clé »', () => {
  it('« Ajouter » un libellé déjà pris : un seul message', async () => {
    const etape = { id: 1, cle: 'etude_site', libelle: 'Étude site', ordre: 0, actif: true, bloquant: false, protege: false }
    api.defaults.adapter = async (config) => {
      if (config.method === 'get') {
        return { status: 200, data: { results: [etape], next: null }, headers: {}, config, statusText: '' }
      }
      const response = { status: 409, data: { cle: [PHRASE] }, headers: {}, config, statusText: '' }
      throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
    }
    const erreurs = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const store = configureStore({
      reducer: { auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: ['passe_outre_directeur'], user: null }) => s },
    })
    await act(async () => {
      render(<Provider store={store}><ThemeProvider><EtapesChantierSection /></ThemeProvider></Provider>)
    })
    await screen.findByDisplayValue('Étude site')
    fireEvent.change(screen.getByPlaceholderText('Nouvelle étape…'), { target: { value: 'Etude site' } })
    fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
    await waitFor(() => expect(erreurs).toHaveBeenCalled())
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(erreurs.mock.calls.map((c) => c[0])).toEqual([`Clé : ${PHRASE}`])
  })
})
