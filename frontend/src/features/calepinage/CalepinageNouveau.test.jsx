import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReactReduxContext } from 'react-redux'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   CAL36 — créer un calepinage depuis un LEAD **ou** un CLIENT.
   ----------------------------------------------------------------------------
   Ce que ce fichier prouve, point par point du « Done » de la tâche :
     * créer sans lead NI client est impossible côté écran — et le refus SERVEUR
       (qui nomme le champ) s'affiche tel quel quand il arrive ;
     * un lead d'une autre société n'apparaît jamais : la recherche part au
       serveur, jamais dans une liste pré-chargée que l'écran filtrerait ;
     * le contexte géographique est LU, jamais deviné — pas d'épingle, pas de
       GPS ⇒ « non renseigné », et surtout aucun centre du Maroc inventé ;
     * un CLIENT n'a pas d'épingle de toiture : son point de départ est le
       géocodage de son adresse, et sans adresse rien n'est deviné ;
     * après création, l'écran redirige vers `/calepinage/:id`.
   ========================================================================== */

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  getLeads: vi.fn(),
  searchClients: vi.fn(),
  navigate: vi.fn(),
  // CALX352 — les deux listes de départ et la porte CALX351.
  modeles: vi.fn(),
  getParametres: vi.fn(),
  depuisModele: vi.fn(),
  optionsDepuisModele: vi.fn(),
  // ACAL183 — la vraie liste `?lead=`, la relecture du responsable, les agents.
  list: vi.fn(),
  duLead: vi.fn(),
  update: vi.fn(),
  getAssignableUsers: vi.fn(),
}))

vi.mock('react-router-dom', () => import('../../test/routerMock')
  .then((m) => m.routerAvecNavigate(() => mocks.navigate)))

vi.mock('../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      create: mocks.create,
      list: (...a) => mocks.list(...a),
      duLead: (...a) => mocks.duLead(...a),
      update: (...a) => mocks.update(...a),
      modeles: (...a) => mocks.modeles(...a),
      // T4-X9-011 — les options de la requête (2ᵉ argument) sont relevées à part : le corps reste comparé seul.
      depuisModele: (corps, options) => { mocks.optionsDepuisModele(options); return mocks.depuisModele(corps) },
    },
    parametres: { get: (...a) => mocks.getParametres(...a) },
  },
}))

vi.mock('../../api/crmApi', () => ({
  default: {
    getLeads: mocks.getLeads,
    searchClients: mocks.searchClients,
    getAssignableUsers: (...a) => mocks.getAssignableUsers(...a),
  },
}))

// ACAL2107 — le droit de lister les responsables assignables (route réservée du CRM) : accordé par défaut ici.
const droits = vi.hoisted(() => ({ assignables: true }))
vi.mock('../../hooks/useHasPermission', () => ({ useCanListAssignableUsers: () => droits.assignables }))

import CalepinageNouveau from './CalepinageNouveau'

// La personne connectée (identifiant 7) : lue du magasin, comme la liste (« Mes calepinages »).
const MAGASIN = { store: { getState: () => ({ auth: { user: { id: 7 } } }), subscribe: () => () => {}, dispatch: () => {} } }
const rendre = () => render(
  <ReactReduxContext.Provider value={MAGASIN}><MemoryRouter><CalepinageNouveau /></MemoryRouter></ReactReduxContext.Provider>,
)

// ACAL251 — chaque lead porte `repere_toit` tel que le SERVEUR le sert
// (contrat crm/contract_samples/lead_repere_toit.json).
const LEAD_AVEC_EPINGLE = {
  id: 1, nom: 'Lead', prenom: 'd’essai', ville: 'Casablanca',
  roof_point: { lat: 33.5, lng: -7.6 },
  repere_toit: { pin: { lat: 33.5, lng: -7.6 }, source: 'roof_point', contour_utilisable: false },
}
const LEAD_SANS_REPERE = {
  id: 2, nom: 'Lead', prenom: 'sans repère', ville: 'Berrechid',
  repere_toit: { pin: null, source: null, contour_utilisable: false },
}
// GPS corrigé B hors de l'épingle A : le serveur retient B (source « gps »).
const LEAD_GPS_SAISI = {
  id: 5, nom: 'Lead', prenom: 'GPS saisi', ville: 'Settat', gps_lat: '33.0', gps_lng: '-7.6',
  roof_point: { lat: 33.5, lng: -7.6 },
  repere_toit: { pin: { lat: 33.0, lng: -7.6 }, source: 'gps', contour_utilisable: false },
}
const LEAD_LAT_SEULE = {
  id: 6, nom: 'Lead', prenom: 'latitude seule', ville: 'Settat', gps_lat: '33.0',
  repere_toit: { pin: null, source: null, contour_utilisable: false },
}
const CLIENT_AVEC_ADRESSE = { id: 3, nom: 'Client', prenom: 'd’essai', adresse: '12 rue d’essai' }
const CLIENT_SANS_ADRESSE = { id: 4, nom: 'Client', prenom: 'sans adresse' }

/* Radix Tabs sélectionne sur `mousedown` (pas sur `click`) : un
   `fireEvent.click` seul laisserait l'onglet Lead actif et le test échouerait
   sur un symptôme qui n'existe pas dans le navigateur. */
const allerSurOnglet = (nom) => {
  const onglet = screen.getByRole('tab', { name: nom })
  fireEvent.mouseDown(onglet)
  fireEvent.click(onglet)
}

const choisirDansCombobox = async (nomChamp, libelleOption) => {
  fireEvent.click(screen.getByRole('combobox', { name: nomChamp }))
  fireEvent.click(await screen.findByText(libelleOption))
}

/* CALX352 — un MODÈLE tel que `modeles()` le sert (CalepinageSerializer :
   `layout_nb_panneaux`, `layout_hash`). */
const MODELE = {
  id: 5, titre: 'Villa type R+1', layout_nb_panneaux: 12,
  layout_hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9',
}
/* Les réglages société : l'échantillon COMMITTÉ (préréglage nommé
   `villa_standard`), jamais une forme tapée à la main. */
const REGLAGES = exempleContrat('calepinage', 'parametres_calepinage')
/* La réponse de `depuis-modele` : le DÉTAIL agrégé du contrat committé. */
const DETAIL = exempleContrat('calepinage', 'calepinage_detail')

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getLeads.mockResolvedValue({
    data: [LEAD_AVEC_EPINGLE, LEAD_SANS_REPERE, LEAD_GPS_SAISI, LEAD_LAT_SEULE],
  })
  mocks.searchClients.mockResolvedValue({ data: [CLIENT_AVEC_ADRESSE, CLIENT_SANS_ADRESSE] })
  mocks.create.mockResolvedValue({ data: { id: 77 } })
  mocks.list.mockResolvedValue({ data: { count: 0, results: [] } })
  mocks.duLead.mockResolvedValue({ data: { lead: 1, calepinage: null, a_faire: 'creer' } })
  mocks.update.mockResolvedValue({ data: {} })
  mocks.getAssignableUsers.mockResolvedValue({ data: [{ id: 7, username: 'sami' }] })
  mocks.modeles.mockResolvedValue({ data: [MODELE] })
  mocks.getParametres.mockResolvedValue({ data: REGLAGES })
  mocks.depuisModele.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
})

/* Les deux listes arrivent APRÈS le premier rendu : on attend qu'elles
   soient servies avant d'y choisir quoi que ce soit. */
const attendreChoix = async () => {
  await waitFor(() => expect(screen.getByLabelText(/Partir d’un modèle/)).not.toBeDisabled())
  await waitFor(() => expect(screen.getByLabelText(/Jeu de réglages société/)).not.toBeDisabled())
}

describe('CalepinageNouveau (CAL36)', () => {
  it('ACAL2107 — sans le droit de lister les responsables assignables, la route réservée n\'est pas lue (plus de 403)', async () => {
    droits.assignables = false
    try {
      rendre()
      await screen.findByRole('tab', { name: 'Lead' })
      await new Promise((r) => setTimeout(r, 30))
      expect(mocks.getAssignableUsers).not.toHaveBeenCalled()
    } finally { droits.assignables = true }
  })

  it('ouvre sur l’onglet Lead, avec les deux onglets disponibles', () => {
    rendre()
    expect(screen.getByRole('tab', { name: 'Lead' })).toHaveAttribute('data-state', 'active')
    expect(screen.getByRole('tab', { name: 'Client' })).toBeInTheDocument()
  })

  it('T4-X3-016 — le menu « Responsable » ne demande que ceux qui peuvent ouvrir un calepinage', async () => {
    rendre()
    await waitFor(() => expect(mocks.getAssignableUsers).toHaveBeenCalledWith({ permission: 'calepinage_voir' }))
  })

  it('T4-X3-016 — une fois le lead choisi, le menu « Responsable » est relu avec CE lead (visite du technicien)', async () => {
    rendre()
    await waitFor(() => expect(mocks.getAssignableUsers).toHaveBeenCalledWith({ permission: 'calepinage_voir' }))
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    await waitFor(() => expect(mocks.getAssignableUsers)
      .toHaveBeenCalledWith({ permission: 'calepinage_voir', lead: String(LEAD_AVEC_EPINGLE.id) }))
  })

  it('la recherche de LEADS part au SERVEUR (seul bornage société possible)', async () => {
    rendre()
    fireEvent.click(screen.getByRole('combobox', { name: 'Lead rattaché au calepinage' }))
    await waitFor(() => expect(mocks.getLeads).toHaveBeenCalled())
    // Aucun filtrage local : l'écran n'a jamais de liste complète en main.
    // ALEA39 — /crm/leads/ lit search (SearchFilter DRF), jamais q.
    expect(mocks.getLeads.mock.calls[0][0]).toHaveProperty('search')
  })

  it('la recherche de CLIENTS part au SERVEUR', async () => {
    rendre()
    allerSurOnglet('Client')
    fireEvent.click(screen.getByRole('combobox', { name: 'Client rattaché au calepinage' }))
    await waitFor(() => expect(mocks.searchClients).toHaveBeenCalled())
  })

  it('CRÉER SANS RIEN est impossible : l’erreur se pose SOUS le champ et le bandeau le NOMME', async () => {
    rendre()
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('erreur-lead')).toHaveTextContent(/Choisissez le lead/)
    expect(screen.getByRole('alert')).toHaveTextContent('Lead')
    expect(screen.getByRole('button', { name: /Corriger le champ « Lead »/ })).toBeInTheDocument()
    // Rien n'est envoyé au serveur.
    expect(mocks.depuisModele).not.toHaveBeenCalled()
  })

  it('T4-U4-014 — le responsable laissé vide : la phrase suit le rattachement (lead : son propriétaire ; client : aucun)', () => {
    rendre()
    expect(screen.getByTestId('cal-nouveau-responsable')).toHaveTextContent('Laissé vide, le responsable est le propriétaire du lead.')
    allerSurOnglet('Client')
    const bloc = screen.getByTestId('cal-nouveau-responsable')
    expect(bloc).toHaveTextContent('Laissé vide, le calepinage reste sans responsable.')
    expect(bloc).not.toHaveTextContent(/lead/i)
  })

  it('sur l’onglet CLIENT, le champ nommé est « Client », pas « Lead »', async () => {
    rendre()
    allerSurOnglet('Client')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('erreur-client')).toHaveTextContent(/Choisissez le client/)
    expect(screen.queryByTestId('erreur-lead')).not.toBeInTheDocument()
  })

  it('un LEAD choisi affiche sa ville et la SOURCE de son repère', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    expect(await screen.findByText('Casablanca')).toBeInTheDocument()
    expect(screen.getByText(/Épingle posée par le client/)).toBeInTheDocument()
  })

  it('un LEAD sans repère affiche « non renseigné » — aucune coordonnée inventée', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead sans repère')
    expect(await screen.findByText('non renseigné')).toBeInTheDocument()
  })

  it('source du repère GPS corrigé : celle SERVIE, même quand le lead porte une épingle', async () => {
    // ACAL251 — réintroduire « roof_point prime » afficherait l'épingle : échec.
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead GPS saisi')
    expect(await screen.findByText('Coordonnées GPS corrigées')).toBeInTheDocument()
    expect(screen.queryByText(/Épingle posée par le client/)).not.toBeInTheDocument()
  })

  it('une LATITUDE SEULE n’est pas une position : rien n’est complété', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead latitude seule')
    expect(await screen.findByText('non renseigné')).toBeInTheDocument()
    expect(screen.queryByText(/Coordonnées GPS/)).not.toBeInTheDocument()
  })

  it('l’onglet Client ne promet aucun géocodage serveur et n’affiche pas de « Source du repère »', async () => {
    // ACAL336 — aucun géocodage n'existe : l'adresse PRÉREMPLIT la recherche
    // de l'atelier, c'est l'utilisateur qui place le bâtiment.
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    expect(await screen.findByText('12 rue d’essai')).toBeInTheDocument()
    expect(screen.getByTestId('cal-nouveau-client-repere')).toHaveTextContent(
      'Un client ne porte pas d’épingle de toiture : son adresse préremplit la recherche de l’atelier, placez le bâtiment sur la carte',
    )
    expect(screen.queryByText(/Géocodage/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/géocodage/)).not.toBeInTheDocument()
    expect(screen.getByTestId('cal-nouveau-client-repere').parentElement)
      .not.toHaveTextContent('Source du repère')
  })

  it('un CLIENT sans adresse : « non renseigné », rien n’est deviné', async () => {
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client sans adresse')
    await waitFor(() => expect(screen.getAllByText('non renseigné').length).toBeGreaterThan(0))
    expect(screen.queryByText(/Géocodage de l’adresse du client/)).not.toBeInTheDocument()
    // ACAL336 — sans adresse, rien de faux : la phrase « son adresse
    // préremplit… » n'est pas affichée.
    expect(screen.queryByTestId('cal-nouveau-client-repere')).not.toBeInTheDocument()
  })

  it('créer depuis un LEAD envoie `{lead_id}` par depuisModele et redirige vers `/calepinage/:id`', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ lead_id: '1' }))
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${DETAIL.id}`)
  })

  // R5B-N1 (rejeu 26/11) — `clients/search/` sert aussi les LEADS (`source: 'lead'`) : l'onglet Client proposait
  // « R5B-1 » (lead #1238) et `depuis-modele` répondait 404 « Client introuvable (#1238) ». Seuls les clients sont offerts.
  it('R5B-N1 — l’onglet Client ne propose que des clients (jamais un lead servi par la recherche d’entreprise)', async () => {
    mocks.searchClients.mockResolvedValue({ data: { results: [
      { source: 'lead', id: 1238, nom: 'R5B-1' }, { source: 'client', ...CLIENT_AVEC_ADRESSE },
    ] } })
    rendre()
    allerSurOnglet('Client')
    fireEvent.click(screen.getByRole('combobox', { name: 'Client rattaché au calepinage' }))
    const client = await screen.findByText('Client d’essai')
    expect(screen.queryByText('R5B-1')).toBeNull()
    fireEvent.click(client)
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ client_id: '3' }))
  })

  it('créer depuis un CLIENT envoie `{client_id}` — jamais les deux à la fois', async () => {
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ client_id: '3' }))
    expect(mocks.depuisModele.mock.calls[0][0]).not.toHaveProperty('lead_id')
  })

  // T4-X9-011 — « Le serveur n'a pas répondu. Réessayez dans un instant. » alors que le calepinage AVAIT été créé : suivre
  // « Réessayez » faisait un doublon. La route ne porte pas de clé d'idempotence : l'écran cherche ce qu'il vient de créer.
  it('T4-X9-011 — pas de réponse mais calepinage créé : retrouvé (même client, même nom, créé à l’instant), jamais « Réessayez »', async () => {
    mocks.depuisModele.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })
    mocks.list.mockResolvedValue({ data: { results: [{ id: 1975, titre: 'X9-o Calepinage sans lead', reference: 'CAL-2611-1975', cree_par: 7 }] } })
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.change(screen.getByLabelText(/Nom du calepinage/), { target: { value: 'X9-o Calepinage sans lead' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    const carte = await screen.findByTestId('cal-nouveau-retrouve')
    expect(carte).toHaveTextContent('CAL-2611-1975')
    const [params] = mocks.list.mock.calls.at(-1)
    expect(params).toMatchObject({ client: '3', ordering: '-created_at' })
    expect(typeof params.depuis).toBe('string')
    expect(screen.queryByText(/Réessayez/)).toBeNull()
    expect(mocks.optionsDepuisModele).toHaveBeenCalledWith({ silencieuxExpiration: true, idempotencyKey: expect.any(String) }) // pas de toast « … réessayez »
    expect(screen.queryByRole('button', { name: /Créer le calepinage/ })).toBeNull() // aucun second envoi possible ici
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le calepinage créé' }))
    expect(mocks.navigate).toHaveBeenCalledWith('/calepinage/1975')
  })

  // ACAL2047 — un second envoi de la MÊME création porte la MÊME clé : le serveur rend le même calepinage.
  it('ACAL2047 — sans réponse puis renvoi : la même clé d’idempotence repart ; après un succès, une clé neuve', async () => {
    mocks.depuisModele.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout' })
    mocks.list.mockResolvedValue({ data: { results: [] } })
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.optionsDepuisModele).toHaveBeenCalledTimes(2))
    const [premier, second] = mocks.optionsDepuisModele.mock.calls.map(([o]) => o.idempotencyKey)
    expect(premier).toBeTruthy()
    expect(second).toBe(premier)
  })

  it('ACAL2047 — renvoi accueilli par le 409 « en cours » : message dédié et la MÊME clé repart au troisième envoi', async () => {
    mocks.depuisModele
      .mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout' })
      .mockRejectedValueOnce({ response: { status: 409, data: { code: 'idempotency_en_cours', detail: 'Une requête identique est déjà en cours de traitement.' } } })
    mocks.list.mockResolvedValue({ data: { results: [] } })
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    const creer = () => fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    creer()
    await waitFor(() => expect(mocks.optionsDepuisModele).toHaveBeenCalledTimes(1))
    await screen.findByRole('alert')
    creer()
    expect(await screen.findByText(/Création en cours/)).toBeInTheDocument()
    creer()
    await waitFor(() => expect(mocks.optionsDepuisModele).toHaveBeenCalledTimes(3))
    const cles = mocks.optionsDepuisModele.mock.calls.map(([o]) => o.idempotencyKey)
    expect(cles[1]).toBe(cles[0])
    expect(cles[2]).toBe(cles[0])
  })

  it('T4-X9-011 — pas de réponse et rien de retrouvé : la liste est désignée avant tout nouvel essai', async () => {
    mocks.depuisModele.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout' })
    mocks.list.mockResolvedValue({ data: { results: [] } })
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByText(/Vérifiez la liste des calepinages avant de recommencer/)).toBeInTheDocument()
    expect(screen.queryByText(/Réessayez dans un instant/)).toBeNull()
  })

  // Relecture finale du lot 4 (mineur 6) — sans nom tapé, l'écran ouvrait le premier calepinage du même client créé dans
  // les deux minutes : ce pouvait être celui d'un collègue. Seul un calepinage créé PAR la personne connectée est le sien.
  it('pas de réponse : le calepinage qu’un collègue vient de créer sur le même client n’est jamais présenté comme le mien', async () => {
    mocks.depuisModele.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout' })
    mocks.list.mockResolvedValue({ data: { results: [{ id: 1980, titre: '', reference: 'CAL-2611-1980', cree_par: 12 }] } })
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByText(/Vérifiez la liste des calepinages avant de recommencer/)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-nouveau-retrouve')).toBeNull()
  })

  it('pas de réponse, sans nom tapé : le mien (créé par moi) est retrouvé parmi ceux des collègues', async () => {
    mocks.depuisModele.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout' })
    mocks.list.mockResolvedValue({ data: { results: [
      { id: 1980, titre: '', reference: 'CAL-2611-1980', cree_par: 12 },
      { id: 1981, titre: '', reference: 'CAL-2611-1981', cree_par: 7 },
    ] } })
    rendre()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('cal-nouveau-retrouve')).toHaveTextContent('CAL-2611-1981')
  })

  it('le nom facultatif ne part QUE s’il est saisi', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.change(screen.getByLabelText(/Nom du calepinage/), { target: { value: '  Hangar 2  ' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    // ERR-QAH-CALEPINAGE-NOM-CREATION-PERDU — le champ RÉEL (modèle ET
    // sérialiseur) est `titre` : `nom` n'existe pas en écriture, le serveur
    // l'ignorait donc en silence (201 avec `titre: ''`, « Calepinage #N »
    // partout). Même clé que la branche « depuis un modèle ».
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ lead_id: '1', titre: 'Hangar 2' }))
  })

  it('le REFUS SERVEUR nommant le champ s’affiche SOUS ce champ, tel quel', async () => {
    mocks.depuisModele.mockRejectedValue({
      response: { data: { lead: ['Indiquez un lead ou un client, jamais les deux.'] } },
    })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('erreur-lead'))
      .toHaveTextContent('Indiquez un lead ou un client, jamais les deux.')
    expect(screen.getByRole('button', { name: /Corriger le champ « Lead »/ })).toBeInTheDocument()
  })

  it('un refus GLOBAL (`detail`) s’affiche dans le bandeau, sans texte fabriqué', async () => {
    mocks.depuisModele.mockRejectedValue({ response: { data: { detail: 'Module désactivé pour votre société.' } } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Module désactivé pour votre société.')
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('choisir une cible EFFACE l’erreur posée sur ce champ', async () => {
    rendre()
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('erreur-lead')).toBeInTheDocument()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    await waitFor(() => expect(screen.queryByTestId('erreur-lead')).not.toBeInTheDocument())
  })
})

/* ============================================================================
   CALX352 — PARTIR D'UN MODÈLE et/ou d'un JEU DE RÉGLAGES société.
   ----------------------------------------------------------------------------
     * aucun choix fait ⇒ la création d'aujourd'hui (`create`), inchangée ;
     * un modèle choisi affiche son nombre de modules et son empreinte AVANT
       validation, puis part par la porte CALX351 (`depuis-modele`), dont la
       réponse est le DÉTAIL du contrat committé ;
     * les deux formes de jeux de réglages sont offertes (liste `jeux` et
       préréglages nommés), jamais `kits` ni un interrupteur ;
     * un refus serveur nommant `preset_id` s'affiche SOUS le champ du jeu.
   ========================================================================== */
describe('CalepinageNouveau — modèle et jeu de réglages (CALX352)', () => {
  it('aucun choix fait : UNE seule porte (depuisModele), sans modèle ni jeu envoyés', async () => {
    rendre()
    await attendreChoix()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ lead_id: '1' }))
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('un modèle choisi affiche son nombre de modules et son empreinte avant validation', async () => {
    rendre()
    await attendreChoix()
    expect(screen.queryByTestId('cal-nouveau-modele-apercu')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Partir d’un modèle/), { target: { value: '5' } })
    const apercu = await screen.findByTestId('cal-nouveau-modele-apercu')
    expect(apercu).toHaveTextContent('12')
    expect(apercu).toHaveTextContent(MODELE.layout_hash.slice(0, 12))
    expect(mocks.depuisModele).not.toHaveBeenCalled()
  })

  it('un modèle sans nombre de modules connu : « non renseigné », rien n’est deviné', async () => {
    mocks.modeles.mockResolvedValue({ data: [{ id: 9, titre: 'Hangar', layout_nb_panneaux: null, layout_hash: '' }] })
    rendre()
    await attendreChoix()
    fireEvent.change(screen.getByLabelText(/Partir d’un modèle/), { target: { value: '9' } })
    const apercu = await screen.findByTestId('cal-nouveau-modele-apercu')
    expect(apercu).toHaveTextContent('non renseigné')
  })

  it('créer depuis un modèle part par `depuis-modele` et ouvre le calepinage servi', async () => {
    rendre()
    await attendreChoix()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.change(screen.getByLabelText(/Partir d’un modèle/), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele)
      .toHaveBeenCalledWith({ lead_id: '1', modele_id: '5' }))
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${DETAIL.id}`)
  })

  it('un jeu de réglages SEUL part aussi par la porte CALX351, sur le client choisi', async () => {
    rendre()
    await attendreChoix()
    allerSurOnglet('Client')
    await choisirDansCombobox('Client rattaché au calepinage', 'Client d’essai')
    fireEvent.change(screen.getByLabelText(/Jeu de réglages société/), {
      target: { value: 'villa_standard' },
    })
    fireEvent.change(screen.getByLabelText(/Nom du calepinage/), { target: { value: 'Hangar 2' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({
      client_id: '3', preset_id: 'villa_standard', titre: 'Hangar 2',
    }))
  })

  it('les deux formes de jeux sont offertes — jamais `kits` ni un interrupteur', async () => {
    mocks.getParametres.mockResolvedValue({
      data: {
        ...REGLAGES,
        presets: {
          jeux: [{ id: 'villa', nom: 'Villa tuiles' }],
          hangar: { orientation: 'paysage', source: 'Fiche pose' },
          kits: [{ id: 3 }],
          feu_vert_bureau_etudes: true,
          approbation_exigee: false,
        },
      },
    })
    rendre()
    await attendreChoix()
    const select = screen.getByLabelText(/Jeu de réglages société/)
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.value)
    expect(options).toEqual(['', 'villa', 'hangar'])
  })

  it('aucun modèle ni jeu enregistré : l’écran le DIT, la création reste possible', async () => {
    mocks.modeles.mockResolvedValue({ data: [] })
    mocks.getParametres.mockResolvedValue({ data: { ...REGLAGES, presets: {} } })
    rendre()
    await attendreChoix()
    expect(screen.getByTestId('cal-nouveau-modeles-vide')).toBeInTheDocument()
    expect(screen.getByTestId('cal-nouveau-jeux-vide')).toBeInTheDocument()
  })

  it('un refus serveur nommant `preset_id` s’affiche SOUS le champ du jeu, et le bandeau le NOMME', async () => {
    mocks.depuisModele.mockRejectedValue({
      response: { data: { preset_id: 'Jeu de réglages inconnu : « villa_standard ».' } },
    })
    rendre()
    await attendreChoix()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.change(screen.getByLabelText(/Jeu de réglages société/), {
      target: { value: 'villa_standard' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('erreur-preset'))
      .toHaveTextContent('Jeu de réglages inconnu : « villa_standard ».')
    expect(screen.getByRole('button', { name: /Corriger le champ « Jeu de réglages société »/ }))
      .toBeInTheDocument()
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('une liste de départ indisponible ne bloque pas la création ordinaire', async () => {
    mocks.modeles.mockRejectedValue(new Error('réseau'))
    mocks.getParametres.mockRejectedValue(new Error('réseau'))
    rendre()
    await attendreChoix()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ lead_id: '1' }))
  })
})


describe('CalepinageNouveau — une seule porte et « Ouvrir l’existant » (ACAL183)', () => {
  const LISTE = exempleContrat('calepinage', 'calepinage_liste')
  const CONFLIT = exempleContrat('calepinage', 'calepinage_creation_conflit')

  it('propose Ouvrir l’existant quand le lead a un calepinage ouvert', async () => {
    mocks.list.mockResolvedValue({ data: LISTE })
    const ligne = LISTE.results[0]
    mocks.duLead.mockResolvedValue({ data: { lead: 1, calepinage: { calepinage: ligne.id }, a_faire: 'dessiner' } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    expect(await screen.findByTestId('cal-nouveau-existant')).toBeInTheDocument()
    expect(mocks.list).toHaveBeenCalledWith({ lead: '1' })
    // Créer est REMPLACÉ par l'encart.
    expect(screen.queryByRole('button', { name: /Créer le calepinage/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir l’existant/ }))
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${ligne.id}`)
  })

  // Un calepinage ouvert que la liste ne montre pas (hors de la vue de l'utilisateur) : la liste est vide, mais le serveur
  // le dit par `du-lead` (`a_faire: rien`, sans identifiant ni nom). Le formulaire le dit AVANT le clic, sans bouton « Créer ».
  it('lead dont le calepinage ouvert est hors de ma vue : dit avant le clic, sans nom, sans création possible', async () => {
    mocks.list.mockResolvedValue({ data: { count: 0, results: [] } })
    mocks.duLead.mockResolvedValue({ data: { lead: 1, calepinage: null, a_faire: 'rien' } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    const encart = await screen.findByTestId('cal-nouveau-existant')
    expect(encart.textContent).toMatch(/autre responsable/)
    expect(screen.queryByRole('button', { name: /Ouvrir l’existant/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Créer le calepinage/ })).toBeNull()
    expect(mocks.duLead).toHaveBeenCalledWith('1')
  })

  // Écart antérieur : la liste ne retire pas les MODÈLES, le contrôle serveur (`_ouverts`) si. « Créer » ne suit que `du-lead`.
  it('lead qui n’a qu’un MODÈLE : la liste le montre, `du-lead` dit « creer » : « Créer » reste, pas d’« Ouvrir l’existant »', async () => {
    mocks.list.mockResolvedValue({ data: LISTE })
    mocks.duLead.mockResolvedValue({ data: { lead: 1, calepinage: null, a_faire: 'creer' } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    await waitFor(() => expect(mocks.duLead).toHaveBeenCalledWith('1'))
    await waitFor(() => expect(mocks.list).toHaveBeenCalledWith({ lead: '1' }))
    expect(screen.getByRole('button', { name: /Créer le calepinage/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ouvrir l’existant/ })).toBeNull()
    expect(screen.queryByTestId('cal-nouveau-existant')).toBeNull()
  })

  it('directeur qui voit tout : le calepinage ouvert servi par `du-lead` est proposé en « Ouvrir l’existant »', async () => {
    const ligne = LISTE.results[0]
    mocks.list.mockResolvedValue({ data: LISTE })
    mocks.duLead.mockResolvedValue({ data: { lead: 1, calepinage: { calepinage: ligne.id }, a_faire: 'simuler' } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(await screen.findByRole('button', { name: /Ouvrir l’existant/ }))
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${ligne.id}`)
    expect(screen.queryByRole('button', { name: /Créer le calepinage/ })).toBeNull()
  })

  it('`du-lead` en échec (500) : le formulaire reste utilisable et le 409 du serveur fait foi', async () => {
    mocks.list.mockResolvedValue({ data: LISTE })
    mocks.duLead.mockRejectedValue({ response: { status: 500 } })
    mocks.depuisModele.mockRejectedValue({ response: { status: 409, data: CONFLIT } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    await waitFor(() => expect(mocks.duLead).toHaveBeenCalled())
    expect(screen.queryByTestId('cal-nouveau-existant')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('cal-nouveau-existant')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('cal-nouveau-ouvrir-existant'))
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${CONFLIT.calepinage_existant}`)
  })

  it('crée par depuisModele pour le cas sans modèle', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({ lead_id: '1' }))
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('le responsable choisi est écrit puis le calepinage s’ouvre', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    const zone = screen.getByTestId('cal-nouveau-responsable')
    fireEvent.click(zone.querySelector('button'))
    fireEvent.click(await screen.findByText('sami'))
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.update)
      .toHaveBeenCalledWith(DETAIL.id, { responsable: 7 }))
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${DETAIL.id}`)
  })

  it('jeu de réglages actif sans modèle, aide affichée, preset_id envoyé', async () => {
    // ACAL186 (D-ACAL-20) — sans modèle, le champ reste ACTIF et dit ce que
    // le jeu fera : il est mémorisé et s'applique à chaque pan dessiné.
    rendre()
    await attendreChoix()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    const champ = screen.getByLabelText(/Jeu de réglages société/)
    expect(champ).not.toBeDisabled()
    expect(screen.getByLabelText(/Partir d’un modèle/)).toHaveValue('')
    expect(screen.getByTestId('cal-nouveau-preset-aide'))
      .toHaveTextContent('S’applique à chaque pan que vous dessinerez.')
    fireEvent.change(champ, { target: { value: 'villa_standard' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledWith({
      lead_id: '1', preset_id: 'villa_standard',
    }))
  })

  it('affiche l’encart sur un 409 calepinage_existant', async () => {
    mocks.depuisModele.mockRejectedValue({ response: { status: 409, data: CONFLIT } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    fireEvent.click(screen.getByRole('button', { name: /Créer le calepinage/ }))
    expect(await screen.findByTestId('cal-nouveau-existant')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('cal-nouveau-ouvrir-existant'))
    expect(mocks.navigate).toHaveBeenCalledWith(`/calepinage/${CONFLIT.calepinage_existant}`)
  })
})

describe('CalepinageNouveau — carte « déjà un calepinage » et pied d’action (lot 70)', () => {
  const LISTE = exempleContrat('calepinage', 'calepinage_liste')

  it('la carte « déjà un calepinage » est JUSTE SOUS le champ du lead, avant le nom et les listes facultatives, et le pied d’action est le dernier bloc', async () => {
    mocks.list.mockResolvedValue({ data: LISTE })
    mocks.duLead.mockResolvedValue({ data: { lead: 1, calepinage: { calepinage: LISTE.results[0].id }, a_faire: 'dessiner' } })
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    const carte = await screen.findByTestId('cal-nouveau-existant')
    const champLead = document.getElementById('cal-nouveau-lead')
    const suit = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(suit(champLead, carte)).toBe(true)
    expect(suit(carte, screen.getByLabelText(/Nom du calepinage/))).toBe(true)
    expect(suit(carte, screen.getByLabelText(/Partir d’un modèle/))).toBe(true)
    const pied = document.querySelector('.cal-nouveau-actions')
    expect(suit(screen.getByLabelText(/Jeu de réglages société/), pied)).toBe(true)
    expect(pied.lastElementChild).toBe(screen.getByRole('button', { name: 'Annuler' }))
    // « Ouvrir l’existant » est dans le pied (collé en bas sur téléphone), la carte ne porte que le message.
    expect(pied).toContainElement(screen.getByRole('button', { name: /Ouvrir l’existant/ }))
    expect(carte.querySelector('button')).toBeNull()
  })

  it('sans calepinage existant : ni carte, et « Créer le calepinage » est dans le pied d’action', async () => {
    rendre()
    await choisirDansCombobox('Lead rattaché au calepinage', 'Lead d’essai')
    expect(screen.queryByTestId('cal-nouveau-existant')).toBeNull()
    expect(document.querySelector('.cal-nouveau-actions')).toContainElement(screen.getByRole('button', { name: /Créer le calepinage/ }))
  })
})
