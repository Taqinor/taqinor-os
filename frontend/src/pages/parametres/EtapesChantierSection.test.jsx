import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { AxiosError } from 'axios'
import { toast } from 'sonner'
import api from '../../api/axios'

/* CH5 — smoke de l'éditeur d'étapes/gates chantier : il se monte, charge les
   étapes, montre les commandes de configuration au Directeur et les cache à un
   non-Directeur (lecture seule). */

/* PACT10 / CHT23 — la charge utile vient de l'exemple COMMITTÉ
   (`apps/installations/contract_samples/etapes_chantier.json`), jamais d'un
   objet retapé à la main. */
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const ETAPES = exempleContrat('installations', 'etapes_chantier').results

vi.mock('../../api/installationsApi', () => ({
  default: {
    getStagesChantier: vi.fn(),
    saveStageChantier: vi.fn(async () => ({ data: {} })),
    deleteStageChantier: vi.fn(async () => ({ data: {} })),
  },
}))

import installationsApi from '../../api/installationsApi'
import { ThemeProvider } from '../../design/ThemeProvider'
import EtapesChantierSection from './EtapesChantierSection'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

function makeStore({
  role = 'admin', role_nom = 'Directeur', permissions = ['passe_outre_directeur'],
} = {}) {
  return configureStore({
    reducer: {
      auth: (s = { role, role_nom, permissions, user: null }) => s,
    },
  })
}

const renderSection = async (opts = {}) => {
  await act(async () => {
    render(
      <Provider store={makeStore(opts)}>
        <ThemeProvider>
          <EtapesChantierSection />
        </ThemeProvider>
      </Provider>,
    )
  })
}

beforeEach(() => {
  installationsApi.getStagesChantier.mockClear()
  installationsApi.saveStageChantier.mockClear()
  installationsApi.getStagesChantier.mockResolvedValue(
    reponseContrat('installations', 'etapes_chantier'))
})
afterEach(() => cleanup())

describe('CH5 EtapesChantierSection', () => {
  it('charge et liste les étapes du cycle de vie', async () => {
    await renderSection()
    await waitFor(() =>
      expect(installationsApi.getStagesChantier).toHaveBeenCalled())
    expect(screen.getByDisplayValue('Visite technique')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Mise en service')).toBeInTheDocument()
    // Le badge « Bloquant » apparaît pour l'étape de mise en service.
    expect(screen.getByText('Bloquant')).toBeInTheDocument()
    // ACHT1929 — aucun mot anglais à l'écran.
    expect(screen.getByText('Étapes du chantier')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/\bgates?\b/i)
  })

  it('montre les commandes de configuration au Directeur', async () => {
    await renderSection({ role: 'admin', role_nom: 'Directeur' })
    await waitFor(() =>
      expect(screen.getByDisplayValue('Visite technique')).toBeInTheDocument())
    // Le champ d'ajout d'étape est présent.
    expect(screen.getByPlaceholderText('Nouvelle étape…')).toBeInTheDocument()
  })

  // Le serveur refuse l'Administrateur en 403 (`est_directeur`) : rien ne lui est offert.
  it.each([
    { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] },
    { role: 'admin', role_nom: 'Administrateur', permissions: ['roles_gerer', 'parametres_modifier'] },
  ])('passe en lecture seule pour un non-Directeur ($role_nom)', async (compte) => {
    await renderSection(compte)
    await waitFor(() =>
      expect(screen.getByDisplayValue('Visite technique')).toBeInTheDocument())
    // Message lecture seule + pas de champ d'ajout.
    expect(screen.getByText(/lecture seule/i)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Nouvelle étape…')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Rendre|Désactiver|Activer|Monter|Descendre|Supprimer/ })).toBeNull()
    expect(screen.getByDisplayValue('Visite technique')).toBeDisabled()
  })

  it('enregistre le renommage d’une étape au blur', async () => {
    await renderSection()
    const input = await screen.findByDisplayValue('Visite technique')
    fireEvent.change(input, { target: { value: 'Étude de site' } })
    fireEvent.blur(input)
    await waitFor(() =>
      expect(installationsApi.saveStageChantier).toHaveBeenCalledWith(
        1, { libelle: 'Étude de site' }))
  })

  // CHT23 — seuils de comptage configurables (photos_min / checklist_pct_min),
  // affichés pour l'étape bloquante à `exige_photos`/`exige_checklist` du
  // contrat (id 2, « Mise en service »).
  it('affiche les seuils photos/checklist du contrat pour l’étape bloquante', async () => {
    await renderSection()
    await screen.findByDisplayValue('Mise en service')
    const stage = ETAPES.find((s) => s.id === 2)
    expect(screen.getByLabelText('Photos minimum'))
      .toHaveValue(stage.photos_min)
    expect(screen.getByLabelText('% de checklist minimum'))
      .toHaveValue(stage.checklist_pct_min)
  })

  it('enregistre le nombre de photos minimum au blur', async () => {
    await renderSection()
    const input = await screen.findByLabelText('Photos minimum')
    fireEvent.change(input, { target: { value: '5' } })
    fireEvent.blur(input)
    await waitFor(() =>
      expect(installationsApi.saveStageChantier).toHaveBeenCalledWith(
        2, { photos_min: 5 }))
  })

  it('enregistre le pourcentage de checklist minimum au blur', async () => {
    await renderSection()
    const input = await screen.findByLabelText('% de checklist minimum')
    fireEvent.change(input, { target: { value: '60' } })
    fireEvent.blur(input)
    await waitFor(() =>
      expect(installationsApi.saveStageChantier).toHaveBeenCalledWith(
        2, { checklist_pct_min: 60 }))
  })

  it('désactive les seuils en lecture seule', async () => {
    await renderSection({ role: 'normal', role_nom: 'Technicien', permissions: [] })
    await screen.findByLabelText('Photos minimum')
    expect(screen.getByLabelText('Photos minimum')).toBeDisabled()
    expect(screen.getByLabelText('% de checklist minimum')).toBeDisabled()
  })
})

/* ZB-1 — clé d'étape en doublon : le message commun (intercepteur) et l'écran
   disaient tous deux le refus, sous le nom technique « Cle ». L'écriture passe
   par la VRAIE api et la vraie instance axios (seul le transport est simulé). */
describe('ZB-1 — un doublon de clé se dit une seule fois, sous « Clé »', () => {
  const PHRASE = "Cette clé d'étape existe déjà."

  it('« Ajouter » un libellé déjà pris : un seul message', async () => {
    const reel = (await vi.importActual('../../api/installationsApi')).default
    installationsApi.saveStageChantier.mockImplementationOnce(reel.saveStageChantier)
    const adapterAvant = api.defaults.adapter
    api.defaults.adapter = async (config) => {
      const response = { status: 409, data: { cle: [PHRASE] }, headers: {}, config, statusText: '' }
      throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
    }
    const erreurs = vi.spyOn(toast, 'error').mockImplementation(() => {})
    try {
      await renderSection()
      fireEvent.change(screen.getByPlaceholderText('Nouvelle étape…'), { target: { value: 'Visite technique' } })
      fireEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
      await waitFor(() => expect(erreurs).toHaveBeenCalled())
      await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
      expect(erreurs.mock.calls.map((c) => c[0])).toEqual([`Clé : ${PHRASE}`])
    } finally {
      api.defaults.adapter = adapterAvant
      erreurs.mockRestore()
    }
  })
})

describe('Étapes chantier au téléphone', () => {
  it('la ligne d’une étape passe à la ligne au lieu d’écraser son nom', async () => {
    await renderSection()
    // La boîte du champ (refus sous le champ) s’intercale entre le champ et la ligne.
    expect(screen.getByDisplayValue(ETAPES[0].libelle).parentElement.parentElement).toHaveClass('flex-wrap')
  })
})

describe('Étapes chantier — champ d’une ligne', () => {
  it('rien sans changement, refus sous le champ, conflit dans les deux sens', async () => {
    const premiere = ETAPES.find((s) => s.id === 1)
    let servi = ETAPES
    installationsApi.getStagesChantier.mockImplementation(async () => ({ data: servi }))
    await act(async () => {
      render(
        <Provider store={makeStore()}>
          <ThemeProvider><ConfirmProvider><EtapesChantierSection /></ConfirmProvider></ThemeProvider>
        </Provider>,
      )
    })
    const champ = await screen.findByDisplayValue(premiere.libelle)
    fireEvent.blur(champ)
    expect(installationsApi.saveStageChantier).not.toHaveBeenCalled()

    installationsApi.saveStageChantier.mockRejectedValueOnce(Object.assign(new Error('400'), {
      response: { status: 400, data: { libelle: ['Ce nom est déjà pris.'] } },
    }))
    fireEvent.change(champ, { target: { value: 'Mon nom' } })
    fireEvent.blur(champ)
    expect(await screen.findByTestId('erreur-libelle')).toHaveTextContent('Ce nom est déjà pris.')
    expect(champ).toHaveValue('Mon nom')
    installationsApi.saveStageChantier.mockClear()

    servi = ETAPES.map((s) => (s.id === 1 ? { ...s, libelle: 'Nom du collègue' } : s))
    fireEvent.blur(champ)
    fireEvent.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Garder ma version' })).toBeNull())
    expect(installationsApi.saveStageChantier).not.toHaveBeenCalled()
    expect(champ).toHaveValue('Mon nom')

    fireEvent.blur(champ)
    fireEvent.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(installationsApi.saveStageChantier)
      .toHaveBeenCalledWith(1, { libelle: 'Mon nom' }))
  })
})
