import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError } from 'axios'
import api from '../../api/axios'
import { ENTETE_PASSE_OUTRE } from '../../lib/passeOutre'
import { renderInstallationDetail } from '../../test/installationDetailHarness'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* Critique du lot 4 — le motif écrit dans « Passer outre » arrive-t-il au serveur ?
   CHAÎNE RÉELLE : la fiche rendue, le vrai `installationsApi`, le vrai intercepteur de
   `api/axios.js`, le vrai dialogue commun ; seul le transport est simulé. Le serveur simulé
   suit le protocole du contrat `chantier_changer_statut.json::saut_motive` : 409 marqué sans
   l'en-tête, puis 409 `motif_requis` (le nom du champ) tant que le motif manque, puis 200.
   Pour chaque geste du Directeur : la requête finale porte le motif saisi, après UNE question,
   et le second 409 ne le perd pas. */

beforeAll(polyfillResizeObserver)

vi.mock('../../ui', async (importActual) => (await import('../../test/selectNatif'))
  .avecSelectNatifSimple(await importActual(), { role: 'combobox', idDuTrigger: true }))
vi.mock('./ChantierChecklist', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../features/installations/offline/OfflineSyncIndicator', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)
vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)
vi.mock('../../api/crmApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).crmApiMock.default,
    getClients: () => Promise.resolve({ data: { count: 2, results: [{ id: 12, nom: 'Client A' }, { id: 13, nom: 'Client B' }] } }),
  },
}))

const DIRECTEUR = {
  role: 'admin', role_nom: 'Directeur',
  permissions: ['installation_gerer', 'intervention_gerer', 'equipement_gerer', 'passe_outre_directeur', 'journal_activite_voir'],
}
const MOTIF = 'Erreur de saisie à la clôture'
const SANS_MOTIF = exempleContrat('installations', 'chantier_changer_statut', 'saut_motive').exemple_409_sans_motif
const MARQUE = { detail: 'Ce chantier est clôturé.', passe_outre: 'directeur', passe_outre_effet: 'Le changement sera inscrit au journal.' }
const SANS_MOTIF_REOUVERTURE = { statut: ['Réouverture refusée : un motif de réouverture est obligatoire.'] }

let chantier
let ecritures
let adapterAvant

const repondre = (config, status, data) => {
  const response = { status, data, headers: {}, config, statusText: '' }
  if (status < 400) return response
  throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
}
const transport = async (config) => {
  if (config.method === 'get') {
    return repondre(config, 200, /\/installations\/chantiers\/\d+\/$/.test(config.url) ? { ...chantier } : [])
  }
  const corps = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {})
  const marque = config.headers.get(ENTETE_PASSE_OUTRE) ?? null
  ecritures.push({ methode: config.method, url: config.url, marque, corps })
  if (corps.statut && chantier.statut === 'cloture' && !corps.motif_reouverture) return repondre(config, 409, SANS_MOTIF_REOUVERTURE)
  if (!marque) return repondre(config, 409, MARQUE)
  if (!corps.motif_passe_outre) return repondre(config, 409, SANS_MOTIF)
  return repondre(config, 200, { ...chantier })
}

beforeEach(() => {
  ecritures = []
  chantier = {
    id: 3, reference: 'CH-3', statut: 'cloture', annule: false, notes: '',
    puissance_installee_kwc: 6.5, cloture_verrouillee: true, client: 12, client_nom: 'Client A',
  }
  adapterAvant = api.defaults.adapter
  api.defaults.adapter = transport
})
afterEach(() => { cleanup(); api.defaults.adapter = adapterAvant })

// Le dialogue commun, UNE fois : motif écrit, « Passer outre ».
const passerOutre = async (user) => {
  const boite = await screen.findByRole('alertdialog', { name: /Passer outre/ })
  expect(boite).toHaveTextContent(MARQUE.detail)
  await user.type(within(boite).getByRole('textbox', { name: /Motif/ }), MOTIF)
  await user.click(within(boite).getByRole('button', { name: 'Passer outre' }))
}
// Trois écritures : refus marqué, refus `motif_requis`, puis la bonne, AVEC le motif — sans seconde question.
const motifArrive = async (methode, corpsAttendu) => {
  await waitFor(() => expect(ecritures.at(-1)).toEqual({
    methode, url: expect.any(String), marque: 'directeur', corps: { ...corpsAttendu, motif_passe_outre: MOTIF },
  }))
  const [premiere, seconde] = ecritures.slice(-3)
  expect(premiere.marque).toBeNull()
  expect(seconde).toMatchObject({ marque: 'directeur', corps: corpsAttendu })
  expect(seconde.corps).not.toHaveProperty('motif_passe_outre')
  await waitFor(() => expect(screen.queryByRole('alertdialog', { name: /Passer outre/ })).toBeNull())
  expect(screen.queryByText(SANS_MOTIF.detail)).toBeNull()
}

describe('Fiche chantier, Directeur — le motif du passe-outre arrive au serveur (chaîne réelle)', () => {
  it('client d’un chantier clôturé', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await user.selectOptions(await screen.findByLabelText('Client'), await screen.findByRole('option', { name: 'Client B' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer le client' }))
    await passerOutre(user)
    await motifArrive('patch', { client: 13 })
    expect(ecritures).toHaveLength(3)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('puissance d’un chantier clôturé (« Mettre à jour »)', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    const champ = await screen.findByLabelText('Puissance installée (kWc)')
    await user.clear(champ)
    await user.type(champ, '7')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await passerOutre(user)
    await motifArrive('patch', { puissance_installee_kwc: expect.anything() })
    expect(ecritures).toHaveLength(3)
  })

  it('suppression au-delà de « Planifié »', async () => {
    const user = userEvent.setup()
    chantier = { ...chantier, statut: 'en_cours', cloture_verrouillee: false }
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await user.click(await screen.findByRole('button', { name: 'Supprimer le chantier' }))
    await passerOutre(user)
    await motifArrive('delete', {})
    expect(ecritures).toHaveLength(3)
  })

  it('réouverture : le motif de réouverture ET le motif du passe-outre partent ensemble', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'receptionne')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await user.type(await screen.findByLabelText('Motif de réouverture (Directeur)'), 'Clôture par erreur')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await passerOutre(user)
    await motifArrive('patch', { statut: 'receptionne', motif_reouverture: 'Clôture par erreur' })
    expect(ecritures).toHaveLength(4)
  })

  it('annulation d’un chantier clôturé', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await user.click((await screen.findAllByRole('button', { name: /Annuler (le|ce) chantier/ }))[0])
    const boite = await screen.findByRole('alertdialog')
    await user.type(within(boite).getByRole('textbox'), 'Doublon')
    await user.click(within(boite).getByRole('button', { name: 'Annuler le chantier' }))
    await passerOutre(user)
    await motifArrive('post', { motif: 'Doublon' })
    expect(ecritures).toHaveLength(3)
  })
})
