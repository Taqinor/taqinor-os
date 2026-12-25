// QJR532 (Groupe QJR5, D-QJR5-1) — un devis ENVOYÉ s'ouvre et se corrige sur
// place dans l'Édition complète (bandeau non bloquant, enregistrement sans
// `statut`) ; un ACCEPTÉ affiche la raison serveur (`raison_non_modifiable`) et
// quitte l'écran. L'écran RÉEL est rendu ; le devis rouvert porte l'identité et
// les droits de l'exemple COMMITTÉ du contrat `devis_modifiabilite.json`
// (PACT10 — jamais un mock écrit à la main).
//
// Run : npx vitest run src/pages/ventes/DevisGeneratorEditEnvoye.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { toast } from '../../ui/confirm'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiAvecLead())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiEdition({
  apercuConception: vi.fn(() => Promise.reject(new Error('aucun aperçu'))),
}))

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'
import DevisGenerator from './DevisGenerator'
import { bancEdition } from './devisGenerator.testHelpers.jsx'


const { renderEdition, devisRouvert } = bancEdition({ DevisGenerator, stockApi, crmApi, ventesApi })

describe('QJR532 — un devis envoyé se corrige sur place', () => {
  it('envoyé : formulaire chargé, bandeau non bloquant, enregistrement SANS statut', async () => {
    const rouvert = devisRouvert('exemple_envoye')
    ventesApi.getDevisById.mockResolvedValue(rouvert)
    const erreur = vi.spyOn(toast, 'error')
    renderEdition(rouvert.data.id)
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    const bandeau = await screen.findByTestId('devis-envoye-banner')
    expect(bandeau.textContent).toMatch(/Devis envoyé le .*28/)
    expect(bandeau.textContent).toMatch(/visibles sur le lien de la proposition/)
    expect(bandeau.textContent).toMatch(/Le statut reste Envoyé/)
    expect(screen.queryByText(/nouvelle version/i)).toBeNull()
    expect(erreur).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer les modifications/ }))
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
    const [id, , { entete: payload }] = ventesApi.replaceLignesDevis.mock.calls.at(-1)
    expect(id).toBe(rouvert.data.id)
    expect(payload).not.toHaveProperty('statut')
  })

  it('brouillon : pas de bandeau « envoyé »', async () => {
    const rouvert = devisRouvert('exemple_brouillon')
    ventesApi.getDevisById.mockResolvedValue(rouvert)
    renderEdition(rouvert.data.id)
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    await screen.findByRole('button', { name: /Enregistrer les modifications/ })
    expect(screen.queryByTestId('devis-envoye-banner')).toBeNull()
  })

  it('accepté : toast de la raison serveur, retour, aucun formulaire d\'édition', async () => {
    const rouvert = devisRouvert('exemple_accepte')
    ventesApi.getDevisById.mockResolvedValue(rouvert)
    const erreur = vi.spyOn(toast, 'error')
    renderEdition(rouvert.data.id)
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Devis accepté : révisez-le'))
    await screen.findByText('APRES-ENREGISTREMENT')
    expect(ventesApi.patchDevis).not.toHaveBeenCalled()
  })
})

// R11-20 — devis SANS lead rouvert : la ville et les phases restent corrigeables
// (brouillon comme envoyé, même règle que le reste du formulaire), et la ville
// prise chez le client est DITE.
describe('R11-20 — devis sans lead rouvert : « Ville » et « Phases du compteur »', () => {
  const ouvrir = (variante, etudeParams, villeDuClient = '') => {
    const rouvert = devisRouvert(variante)
    Object.assign(rouvert.data, { lead: null, lead_nom: '', client: 7, client_nom: 'Client de test',
      mode_installation: 'residentiel', etude_params: etudeParams })
    ventesApi.getDevisById.mockResolvedValue(rouvert)
    ventesApi.apercuConception.mockResolvedValue({ data: { etat: 'complet', valeurs: {},
      lieu: { villes: ['Agadir', 'Oujda'], ville_du_client: villeDuClient } } })
    renderEdition(rouvert.data.id)
    return rouvert
  }
  const enregistrer = async () => {
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer les modifications/ }))
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
    return ventesApi.replaceLignesDevis.mock.calls.at(-1)[2].etude_params
  }

  it.each(['exemple_brouillon', 'exemple_envoye'])('%s : les deux champs, valeurs enregistrées, modifiables', async (v) => {
    ouvrir(v, { site: { ville: 'Agadir' }, phases: 'triphase' })
    const ville = await screen.findByLabelText('Ville')
    await waitFor(() => expect(ville).toHaveTextContent('Agadir'))
    expect(screen.getByLabelText('Phases du compteur')).toHaveTextContent('Triphasé')
    await userEvent.click(ville)
    await userEvent.click(await screen.findByRole('option', { name: 'Oujda' }, { timeout: 5000 }))
    expect(screen.getByText('Ville retenue pour le calcul : Oujda (au dernier enregistrement : Agadir)')).toBeTruthy()
    expect((await enregistrer()).site).toEqual({ ville: 'Oujda' })
  })

  it('ville effacée : l’ancienne ne reste pas enregistrée', async () => {
    ouvrir('exemple_brouillon', { site: { ville: 'Agadir' } })
    await waitFor(async () => expect(await screen.findByLabelText('Ville')).toHaveTextContent('Agadir'))
    await userEvent.click(screen.getByRole('button', { name: 'Effacer la sélection' }))
    expect((await enregistrer()).site).toBeNull()
  })

  it('brouillon sans ville saisie : la ville prise chez le client est dite', async () => {
    // Avec une facture : le lieu vient de l'aperçu de l'écran.
    ouvrir('exemple_brouillon', { factures_hiver_ete: { hiver_mad: 1800, ete_differente: false } }, 'Agadir')
    expect(await screen.findByText('Ville retenue pour le calcul : Agadir (fiche du client)',
      {}, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByLabelText('Ville')).toBeTruthy()
  })

  it('envoyé sans ville saisie : le document ne suit pas le client, rien ne le prétend', async () => {
    ouvrir('exemple_envoye', {}, 'Agadir')
    await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 5000 })
    await userEvent.click(await screen.findByLabelText('Ville'))
    await screen.findByRole('option', { name: 'Oujda' }, { timeout: 5000 })
    expect(screen.queryByText(/Ville retenue pour le calcul/)).toBeNull()
  })

  // Une seule valeur à l'écran et au PDF : l'aperçu d'un devis parti se calcule avec
  // la ville figée du document, jamais avec la fiche du client d'aujourd'hui.
  const FACTURES = { factures_hiver_ete: { hiver_mad: 1800, ete_differente: false } }
  const FIGEE = { ville_calcul: { ville: 'Agadir', reference: 'Agadir' } }
  const apercuChiffre = async () => {
    let corps
    await waitFor(() => {
      corps = ventesApi.apercuConception.mock.calls.map((c) => c[0]).findLast((c) => c.entrees.facture_hiver)
      expect(corps).toBeTruthy()
    }, { timeout: 5000 })
    return corps
  }

  it.each([['ville figée', FIGEE, 'Agadir'], ['aucune ville figée', {}, undefined]])(
    'envoyé, %s : l’aperçu ne demande pas la ville de la fiche du client', async (_, etude, ville) => {
      ventesApi.apercuConception.mockClear()
      ouvrir('exemple_envoye', { ...FACTURES, ...etude }, 'Casablanca')
      const corps = await apercuChiffre()
      expect(corps.entrees.ville).toBe(ville)
      expect(corps).not.toHaveProperty('client')
    })

  it('brouillon : l’aperçu suit la fiche du client, pas une ville figée', async () => {
    ventesApi.apercuConception.mockClear()
    ouvrir('exemple_brouillon', { ...FACTURES, ...FIGEE }, 'Casablanca')
    const corps = await apercuChiffre()
    expect(corps.entrees.ville).toBeUndefined()
    expect(corps.client).toBe(7)
  })

  it('envoyé, ville effacée : la ville du document reste, et elle est dite', async () => {
    ventesApi.apercuConception.mockClear()
    ouvrir('exemple_envoye', { ...FACTURES, ...FIGEE, site: { ville: 'Agadir' } })
    await waitFor(async () => expect(await screen.findByLabelText('Ville')).toHaveTextContent('Agadir'))
    await userEvent.click(screen.getByRole('button', { name: 'Effacer la sélection' }))
    expect(screen.getByText('Ville retenue pour le calcul : Agadir')).toBeTruthy()
    expect((await apercuChiffre()).entrees.ville).toBe('Agadir')
  })

  it('devis avec lead : aucun des deux champs', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert('exemple_brouillon'))
    renderEdition(devisRouvert('exemple_brouillon').data.id)
    await screen.findByRole('button', { name: /Enregistrer les modifications/ })
    expect(screen.queryByLabelText('Ville')).toBeNull()
    expect(screen.queryByLabelText('Phases du compteur')).toBeNull()
  })
})
