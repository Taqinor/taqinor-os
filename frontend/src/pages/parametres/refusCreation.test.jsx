import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, fireEvent, cleanup, within } from '@testing-library/react'

/* Formulaires de création : un refus du serveur se lit une seule fois, sous son
   champ, sans toast par-dessus ; la saisie reste. */

const { refus, dit, vide } = vi.hoisted(() => ({
  refus: (champ) => async () => {
    throw { response: { status: 400, data: { [champ]: ['Refus du serveur.'] } } }
  },
  dit: vi.fn(),
  vide: async () => ({ data: [] }),
}))
vi.mock('../../lib/toast', async (reel) => ({ ...(await reel()), toastErreurNonAffichee: dit }))
vi.mock('../../api/parametresApi', () => ({ default: {
  getTauxTva: vide, getConditionsPaiement: vide, getUnitesMesure: vide,
  getMessages: vide, getCadenceRelance: vide, getRealisations: vide,
  getProfile: async () => ({ data: {} }),
  createUniteMesure: refus('code'), createRealisation: refus('titre'),
} }))
vi.mock('../../api/coreApi', () => ({ default: { confidentialite: {
  registreTraitements: { list: vide, create: refus('code') },
  dsrRequests: { list: vide },
} } }))
vi.mock('../../api/axios', () => ({ default: { get: vide, post: refus('code') } }))
vi.mock('../../api/customFieldsApi', () => ({ default: { saveDef: refus('libelle') } }))
vi.mock('../../api/automationApi', () => ({ default: {
  getRules: vide, getRuns: vide, getApprovals: vide, getTemplates: vide,
  getWebhooks: vide, saveRule: refus('nom'),
} }))
vi.mock('../../api/publicapiApi', () => ({ default: {
  getKeys: vide, getWebhooks: vide, getChangelog: vide,
  getCatalogue: async () => ({ data: { scopes: [{ code: 'devis', label: 'Lire les devis' }], events: [] } }),
  getPlan: async () => ({ data: null }), getMonitoring: async () => ({ data: null }),
  createKey: refus('label'),
} }))

import ReferentielsSection from './ReferentielsSection'
import RealisationsSection from './RealisationsSection'
import ClientsSection from './ClientsSection'
import ConfidentialiteSection from './ConfidentialiteSection'
import AutomatisationsSection from './AutomatisationsSection'
import ApiWebhooksSection from './ApiWebhooksSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import ObjetsPersonnalisesPage from '../../features/parametres/ObjetsPersonnalisesPage'
import { isAnyFormDirty } from '../../ui/useDirtyGuard'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const saisir = (champ, valeur) => fireEvent.change(champ, { target: { value: valeur } })

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

const attendreRefus = async (champ, saisi) => {
  expect(await screen.findByTestId(`erreur-${champ}`)).toHaveTextContent('Refus du serveur.')
  expect(screen.getAllByText('Refus du serveur.')).toHaveLength(1)
  expect(screen.getByDisplayValue(saisi)).toBeInTheDocument()
  expect(dit).not.toHaveBeenCalled()
}

describe('refus d’une création sous son champ', () => {
  it('référentiels (unité de mesure)', async () => {
    renderAvecAuth(<ReferentielsSection />, ADMIN, { routeur: false, theme: true })
    const codes = await screen.findAllByPlaceholderText('Code')
    const ligne = within(codes.at(-1).parentElement.parentElement)
    saisir(codes.at(-1), 'kg')
    saisir(ligne.getByPlaceholderText('Libellé'), 'Kilo')
    fireEvent.click(ligne.getByRole('button', { name: /Ajouter/ }))
    await attendreRefus('code', 'kg')
  })

  const monter = (ecran) => renderAvecAuth(ecran, ADMIN, { routeur: false, theme: true })
  const saisirDans = async (texte, valeur) => saisir(await screen.findByPlaceholderText(texte), valeur)
  const cliquer = (name) => fireEvent.click(screen.getByRole('button', { name }))

  it('objets personnalisés, et la saisie en cours retient le départ', async () => {
    renderAvecAuth(<ObjetsPersonnalisesPage />, ADMIN, { theme: true })
    await saisirDans('Libellé de l\'objet (ex. Registre de clés)', 'Registre')
    expect(isAnyFormDirty()).toBe(true)
    cliquer(/Créer l'objet/)
    await attendreRefus('code', 'Registre')
  })

  it('réalisations', async () => {
    monter(<RealisationsSection />)
    await saisirDans('Titre (ex. Villa à Bouskoura)', 'Villa test')
    await saisirDans('Ville', 'Rabat')
    await saisirDans('Lien de la page publique', 'https://exemple.ma/a')
    cliquer(/Ajouter la réalisation/)
    await attendreRefus('titre', 'Villa test')
  })

  it('champs personnalisés des clients', async () => {
    monter(<ClientsSection />)
    await saisirDans('Libellé du champ', 'Secteur')
    // Le bouton « + » n'a que son icône : le dernier de la ligne.
    const ligne = screen.getByPlaceholderText('Libellé du champ').parentElement.parentElement
    fireEvent.click([...ligne.querySelectorAll('button')].at(-1))
    await attendreRefus('libelle', 'Secteur')
  })

  it('confidentialité (registre)', async () => {
    monter(<ConfidentialiteSection />)
    await saisirDans('Code (ex. leads_clients)', 'paie')
    await saisirDans('Finalité (ex. gestion des prospects)', 'Paie')
    await saisirDans('Base légale (ex. consentement, contrat)', 'Contrat')
    fireEvent.click(screen.getAllByRole('button', { name: /Ajouter/ })[0])
    await attendreRefus('code', 'paie')
  })

  it('automatisations (règle)', async () => {
    monter(<AutomatisationsSection />)
    await saisirDans('Nom de la règle', 'Relance')
    cliquer(/Ajouter la règle/)
    await attendreRefus('nom', 'Relance')
  })

  it('API (clé)', async () => {
    monter(<ApiWebhooksSection />)
    await saisirDans('Nom (ex. Logiciel de comptabilité)', 'Compta')
    // Une clé sans aucun droit ne servirait à rien : elle ne se crée pas.
    expect(screen.getByRole('button', { name: /Créer la clé/ })).toBeDisabled()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Lire les devis', hidden: true }))
    cliquer(/Créer la clé/)
    await attendreRefus('label', 'Compta')
  })
})
