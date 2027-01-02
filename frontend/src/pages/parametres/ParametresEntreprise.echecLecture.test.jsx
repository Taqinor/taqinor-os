import { describe, it, expect, afterEach, vi } from 'vitest'
// Harnais partagé en premier : ses `vi.mock` couvrent les API du montage.
import { rendreParametresEntreprise, echouerProfil } from '../../test/parametresEntrepriseHarness'
import { screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import crmApi from '../../api/crmApi'
import ventesApi from '../../api/ventesApi'
import installationsApi from '../../api/installationsApi'
import stockApi from '../../api/stockApi'
import customFieldsApi from '../../api/customFieldsApi'
import parametresApi from '../../api/parametresApi'

// TP-10 — une lecture ratée se dit près de son bloc, avec « Réessayer », et ne
// passe plus pour une liste vide.
const lectures = [
  crmApi.getAssignableUsers, crmApi.getCanaux, crmApi.getTags, crmApi.getMotifsPerte,
  installationsApi.getTypesIntervention, installationsApi.getChecklistEtapes,
  stockApi.getMarques, customFieldsApi.getDefs,
  ventesApi.getNiveauxRelance, ventesApi.numerotationPreview,
]
const refuser = (status) => lectures.forEach(fn =>
  fn.mockImplementation(() => Promise.reject({ response: { status } })))
const ECHEC = 'Chargement impossible.'
const ouvrir = (onglet) => rendreParametresEntreprise(undefined, `/?onglet=${onglet}`)

describe('TP-10 — échecs de lecture dits près du bloc', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it.each([
    ['leads', 4], ['avance', 4], ['stock', 1], ['messages', 1], ['devis', 1],
  ])('onglet %s : %i message(s) avec « Réessayer », aucune fausse liste vide', async (onglet, n) => {
    refuser(500)
    ouvrir(onglet)
    await waitFor(() => expect(screen.getAllByText(ECHEC)).toHaveLength(n), { timeout: 4000 })
    expect(screen.getAllByRole('button', { name: 'Réessayer' }).length).toBeGreaterThanOrEqual(n)
    expect(screen.queryByText('Aucun élément.')).toBeNull()
    expect(screen.queryByText('Aucun niveau configuré.')).toBeNull()
    expect(screen.queryByText('Aucun champ pour ce module')).toBeNull()
  })

  it('« Réessayer » relit la liste et retire le message', async () => {
    refuser(500)
    ouvrir('stock')
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    stockApi.getMarques.mockImplementation(() => Promise.resolve(
      { data: [{ id: 1, nom: 'Marque Relue', en_usage: 0 }] }))
    fireEvent.click(bouton)
    expect(await screen.findByDisplayValue('Marque Relue')).toBeTruthy()
    expect(screen.queryByText(ECHEC)).toBeNull()
  })

  it('accès refusé (403) : dit en clair, sans alerte ni « Réessayer »', async () => {
    refuser(403)
    ouvrir('stock')
    expect(await screen.findByText('Votre rôle ne donne pas accès à cette liste.')).toBeTruthy()
    expect(screen.queryByText(ECHEC)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })
})

// TP-09 — le bloc des messages ne reste plus sur « Chargement… ».
describe('TP-09 — messages clients illisibles', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('dit « Chargement impossible » puis relit avec « Réessayer »', async () => {
    parametresApi.getMessages.mockImplementation(
      () => Promise.reject({ response: { status: 500 } }))
    ouvrir('messages')
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.getByText(ECHEC)).toBeTruthy()
    expect(screen.queryByText('Chargement…')).toBeNull()
    parametresApi.getMessages.mockImplementation(() => Promise.resolve(
      { data: [{ cle: 'devis', label: 'Devis', corps_fr: 'Bonjour relu', corps_darija: '' }] }))
    fireEvent.click(bouton)
    expect(await screen.findByDisplayValue('Bonjour relu')).toBeTruthy()
    expect(screen.queryByText(ECHEC)).toBeNull()
  })
})

// C7 — lire n'est pas enregistrer : une lecture ratée du profil ne dit plus
// « Enregistrement impossible ».
describe('C7 — profil de la société illisible', () => {
  afterEach(() => { echouerProfil(null); cleanup(); vi.clearAllMocks() })

  it('dit « Chargement impossible », puis « Réessayer » relit le profil', async () => {
    echouerProfil(500)
    ouvrir('societe')
    expect(await screen.findByText('Les réglages de la société n’ont pas pu être lus.')).toBeTruthy()
    // Les valeurs par défaut ne passent pas pour les réglages de la société.
    expect(screen.getByTestId('parametres-formulaire')).toHaveClass('hidden')
    expect(screen.queryByText(/Enregistrement impossible/)).toBeNull()
    expect(screen.queryByText('Erreur interne.')).toBeNull()
    echouerProfil(null)
    fireEvent.click(screen.getAllByRole('button', { name: 'Réessayer' })[0])
    await waitFor(() => expect(
      screen.queryByText('Les réglages de la société n’ont pas pu être lus.')).toBeNull())
  })
})
