import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError } from 'axios'
import api from '../../api/axios'
import { CHAMP_MOTIF_PASSE_OUTRE, ENTETE_PASSE_OUTRE } from '../../lib/passeOutre'
import { renderInstallationDetail } from '../../test/installationDetailHarness'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* Décision du fondateur (25/12/2026) — le motif du passe-outre est FACULTATIF, tracé s'il est
   écrit, jamais exigé ; écrit, il part TOUJOURS avec le geste (`motif_passe_outre`, corps).
   CHAÎNE RÉELLE : la fiche rendue, le vrai `installationsApi`, le vrai intercepteur de
   `api/axios.js`, le vrai dialogue commun ; seul le transport est simulé. Le serveur simulé :
   409 marqué sans l'en-tête, 200 avec (motif ou non). Pour chaque geste du Directeur : la
   requête rejouée porte le motif saisi, après UNE fenêtre, jamais une seconde. */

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
const MARQUE = { detail: 'Ce chantier est clôturé.', passe_outre: 'directeur', passe_outre_effet: 'Le changement sera inscrit au journal.' }
const APERCU = { ...reponseContrat('installations', 'chantier_changement_client').data, a_reemettre: ['Attestation témoin'] }
const SANS_MOTIF_REOUVERTURE = { statut: ['Réouverture refusée : un motif de réouverture est obligatoire.'] }

let chantier
let ecritures
let adapterAvant
let cleRefusee // route stricte simulée : 400 tant que le corps porte le motif

const repondre = (config, status, data) => {
  const response = { status, data, headers: {}, config, statusText: '' }
  if (status < 400) return response
  throw new AxiosError('refus', 'ERR_BAD_REQUEST', config, null, response)
}
const transport = async (config) => {
  if (config.method === 'get') {
    if (config.url.endsWith('/changement-client/')) return repondre(config, 200, APERCU)
    return repondre(config, 200, /\/installations\/chantiers\/\d+\/$/.test(config.url) ? { ...chantier } : [])
  }
  const corps = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {})
  const marque = config.headers.get(ENTETE_PASSE_OUTRE) ?? null
  ecritures.push({ methode: config.method, url: config.url, marque, corps })
  if (corps.statut && chantier.statut === 'cloture' && !corps.motif_reouverture) return repondre(config, 409, SANS_MOTIF_REOUVERTURE)
  if (!marque) return repondre(config, 409, MARQUE)
  if (cleRefusee && CHAMP_MOTIF_PASSE_OUTRE in corps) return repondre(config, 400, { [CHAMP_MOTIF_PASSE_OUTRE]: ["Champ inconnu : il ne s'écrit pas ici."] })
  return repondre(config, 200, { ...chantier })
}

beforeEach(() => {
  ecritures = []
  cleRefusee = false
  chantier = {
    id: 3, reference: 'CH-3', statut: 'cloture', annule: false, notes: '',
    puissance_installee_kwc: 6.5, cloture_verrouillee: true, client: 12, client_nom: 'Client A',
  }
  adapterAvant = api.defaults.adapter
  api.defaults.adapter = transport
})
afterEach(() => { cleanup(); api.defaults.adapter = adapterAvant })

// D-CHL5-94 — le client se change par son dialogue, une fois lu ce qui va suivre.
const corrigerLeClient = async (user) => {
  await user.click(await screen.findByRole('button', { name: 'Corriger le client' }))
  await screen.findByRole('option', { name: 'Client B' })
  await user.selectOptions(screen.getByLabelText('Nouveau client'), '13')
  await screen.findByText('Attestation témoin')
  await user.click(screen.getByRole('button', { name: 'Changer le client' }))
}
// Le dialogue commun, UNE fois : motif proposé « (facultatif) », « Passer outre » offert sans lui.
const passerOutre = async (user, motif = MOTIF) => {
  const boite = await screen.findByRole('alertdialog', { name: /Passer outre/ })
  expect(boite).toHaveTextContent(MARQUE.detail)
  const champ = within(boite).getByRole('textbox', { name: 'Motif (facultatif)' })
  expect(within(boite).getByRole('button', { name: 'Passer outre' })).toBeEnabled()
  if (motif) await user.type(champ, motif)
  await user.click(within(boite).getByRole('button', { name: 'Passer outre' }))
}
// Deux écritures : le refus marqué, puis LA MÊME avec l'en-tête ET le motif écrit. Aucune seconde fenêtre.
const motifArrive = async (methode, corpsAttendu, motif = MOTIF) => {
  const attendu = motif ? { ...corpsAttendu, [CHAMP_MOTIF_PASSE_OUTRE]: motif } : corpsAttendu
  await waitFor(() => expect(ecritures.at(-1)).toEqual({
    methode, url: expect.any(String), marque: 'directeur', corps: attendu,
  }))
  if (!motif) expect(ecritures.at(-1).corps).not.toHaveProperty(CHAMP_MOTIF_PASSE_OUTRE)
  expect(ecritures.at(-2)).toMatchObject({ methode, marque: null, corps: corpsAttendu })
  await waitFor(() => expect(screen.queryByRole('alertdialog', { name: /Passer outre/ })).toBeNull())
  expect(screen.queryByText('Motif (obligatoire)')).toBeNull()
}

describe('Fiche chantier, Directeur — le motif écrit du passe-outre part toujours avec le geste (chaîne réelle)', () => {
  it('client d’un chantier clôturé', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await corrigerLeClient(user)
    await passerOutre(user)
    await motifArrive('patch', { client: 13 })
    expect(ecritures).toHaveLength(2)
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
    expect(ecritures).toHaveLength(2)
  })

  it('suppression au-delà de « Planifié »', async () => {
    const user = userEvent.setup()
    chantier = { ...chantier, statut: 'en_cours', cloture_verrouillee: false }
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await user.click(await screen.findByRole('button', { name: 'Supprimer le chantier' }))
    await passerOutre(user)
    await motifArrive('delete', {})
    expect(ecritures).toHaveLength(2)
  })

  it('réouverture : le motif de réouverture ET le motif du passe-outre partent ensemble', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await user.selectOptions(await screen.findByLabelText('Statut'), 'receptionne')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await user.type(await screen.findByLabelText('Motif de la réouverture (Directeur)'), 'Clôture par erreur')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await passerOutre(user)
    await motifArrive('patch', { statut: 'receptionne', motif_reouverture: 'Clôture par erreur' })
    expect(ecritures).toHaveLength(3)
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
    expect(ecritures).toHaveLength(2)
  })

  it('motif laissé vide : le geste passe, sans motif dans le corps et sans seconde fenêtre', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await corrigerLeClient(user)
    await passerOutre(user, '')
    await motifArrive('patch', { client: 13 }, '')
    expect(ecritures).toHaveLength(2)
  })

  it('route qui refuse la clé du motif (400 qui la nomme) : le geste repart une fois sans elle et passe', async () => {
    const user = userEvent.setup()
    cleRefusee = true
    renderInstallationDetail({ ...chantier }, DIRECTEUR)
    await corrigerLeClient(user)
    await passerOutre(user)
    await waitFor(() => expect(ecritures).toHaveLength(3))
    expect(ecritures[1].corps).toEqual({ client: 13, [CHAMP_MOTIF_PASSE_OUTRE]: MOTIF })
    expect(ecritures[2]).toMatchObject({ marque: 'directeur', corps: { client: 13 } })
    expect(ecritures[2].corps).not.toHaveProperty(CHAMP_MOTIF_PASSE_OUTRE)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
