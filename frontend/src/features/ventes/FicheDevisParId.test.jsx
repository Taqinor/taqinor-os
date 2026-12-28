import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'

/* Écran de détail d'un devis (`/ventes/devis/:id`, lot 24). On monte la VRAIE fiche et la VRAIE liste des devis
   (restreinte à ce devis, `ficheId`) : seuls le réseau et le chargement de la liste (`fetchDevis`) sont doublés. */
vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).ventesSliceMock(importOriginal))
vi.mock('../../api/ventesApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    getDevisById: vi.fn(),
    getVariantes: vi.fn(() => Promise.resolve({ data: [] })),
    historiqueDevis: vi.fn(() => Promise.resolve({ data: [] })),
    refuserDevis: vi.fn(),
  }))
vi.mock('../../api/crmApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: [{ id: 5, nom: 'Trop cher' }] })),
  }))
vi.mock('../../api/uxviewsApi', async () =>
  (await import('../../test/mocksVentesEcrans.js')).uxviewsApiVide({ id: 1, ecran: 'ventes.devis' }))

import ventesApi from '../../api/ventesApi'
import uxviewsApi from '../../api/uxviewsApi'
import ventesReducer, { fetchDevis } from './store/ventesSlice'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { formatMAD } from '../../lib/format'
import FicheDevisParId from './FicheDevisParId'
import contratCalepinage from '../../../../backend/django_core/apps/calepinage/contract_samples/calepinage_du_devis.json'

const SECRET = 7391.55

const devisServi = (extra = {}) => ({
  id: 62, reference: 'DEV-FICHE-0062', statut: 'brouillon', is_active: true, is_expired: false,
  client_nom: 'Société Exemple', lead_nom: null, taux_tva: '20.00', remise_globale: '10.00',
  date_creation: '2026-12-01T09:00:00Z', date_expiration: '2026-12-31',
  total_ht: '2237.40', total_tva: '447.48', total_ttc: '2684.88', nb_options: 1,
  calepinage: { id: 14, titre: 'Toiture nord', reference: 'CAL-0014', a_jour: true },
  prix_achat: SECRET, marge: 1234.56,
  lignes: [
    { id: 1, type_ligne: 'produit', designation: 'Panneau 550 W', quantite: '2.00', prix_unitaire: '1000.00',
      remise: '0.00', total_ht: '2000.00', taux_tva: '20.00', optionnelle: false, prix_achat: SECRET },
    { id: 2, type_ligne: 'produit', designation: 'Onduleur hybride', quantite: '1.00', prix_unitaire: '500.00',
      remise: '0.00', total_ht: '500.00', taux_tva: '20.00', optionnelle: false, prix_achat: SECRET },
  ],
  ...extra,
})

function rendre({ chemin = '/ventes/devis/62', role = 'admin', role_nom = 'Directeur', permissions = [] } = {}) {
  const store = configureStore({
    reducer: {
      ventes: ventesReducer,
      auth: (s = { role, role_nom, permissions }) => s,
    },
  })
  const rendu = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[chemin]}>
        <ThemeProvider>
          <Routes>
            <Route path="/ventes/devis/:id" element={<FicheDevisParId />} />
            <Route path="/ventes/devis" element={<p>LISTE</p>} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
  return { ...rendu, store }
}

describe('FicheDevisParId — écran de détail d’un devis', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('montre l’en-tête, les lignes et la chaîne des totaux tels que servis, avec un seul appel de détail', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi() })
    rendre()
    expect(await screen.findByRole('heading', { level: 1, name: 'DEV-FICHE-0062' })).toBeTruthy()
    expect(screen.getByText('Client : Société Exemple')).toBeTruthy()
    expect(screen.getAllByText('Brouillon').length).toBeGreaterThan(0)
    expect(screen.getByText(/Valable jusqu’au/)).toBeTruthy()
    expect(screen.getByText('Panneau 550 W')).toBeTruthy()
    expect(screen.getByText('Onduleur hybride')).toBeTruthy()
    const totaux = screen.getByLabelText('Totaux du devis')
    const dans = (id) => totaux.querySelector(`[data-figure="${id}"]`)
    // Totaux NON ronds (palier d'arrondi du serveur) : montrés tels que servis, rien de dérivé des lignes.
    expect(dans('total_ht').textContent).toBe(formatMAD(2237.4))
    expect(dans('total_tva').textContent).toBe(formatMAD(447.48))
    expect(dans('total_ttc').textContent).toBe(formatMAD(2684.88))
    expect([...totaux.querySelectorAll('[data-figure]')].map((n) => n.dataset.figure))
      .toEqual(['total_ht', 'total_tva', 'total_ttc'])
    expect(within(totaux).queryByText(/Sous-total|Remise/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Retour à la liste des devis' })).toHaveAttribute('href', '/ventes/devis')
    expect(screen.getByTestId('lien-calepinage')).toHaveAttribute('href', '/calepinage/14')
    expect(ventesApi.getDevisById).toHaveBeenCalledTimes(1)
    expect(ventesApi.getDevisById).toHaveBeenCalledWith(62)
  })

  it('rejeu 23 — devis envoyé dont la pose de l’atelier diffère : la page dit pourquoi elle n’a pas été reprise', async () => {
    const { calepinage } = contratCalepinage.exemple_non_repris
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ statut: 'envoye', calepinage }) })
    rendre()
    expect((await screen.findByTestId('calepinage-non-reprise')).textContent).toBe(calepinage.non_reprise)
    cleanup()
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ calepinage: contratCalepinage.exemple_a_rejouer.calepinage }) })
    rendre()
    expect(await screen.findByTestId('lien-calepinage')).toBeTruthy()
    expect(screen.queryByTestId('calepinage-non-reprise')).toBeNull()
  })

  it('L93F-16 — la production du devis se lit sur sa page, une par option', async () => {
    const lue = async (variante) => {
      cleanup()
      ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ calepinage: contratCalepinage[variante].calepinage }) })
      rendre()
      await screen.findByTestId('lien-calepinage')
      return screen.queryByTestId('devis-production')?.textContent.replace(/\s/g, ' ') ?? null
    }
    expect(await lue('exemple')).toBe('Production estimée : 10 289 kWh par an')
    expect(await lue('exemple_partiel')).toBe('Production estimée : 10 289 kWh par an sans batterie, 5 581 avec')
    expect(await lue('exemple_inconnu')).toBeNull()
  })

  it('ACAL2148 — l’option avec batterie garde le calcul du devis : la page le dit, et se tait sinon', async () => {
    const { calepinage } = contratCalepinage.exemple_partiel
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ calepinage }) })
    rendre()
    expect((await screen.findByTestId('calepinage-origine-batterie')).textContent).toBe(calepinage.origine_batterie)
    cleanup()
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ calepinage: contratCalepinage.exemple.calepinage }) })
    rendre()
    expect(await screen.findByTestId('lien-calepinage')).toBeTruthy()
    expect(screen.queryByTestId('calepinage-origine-batterie')).toBeNull()
  })

  it('réutilise la liste des devis restreinte à CE devis : ses actions, sans charger la liste', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi() })
    const { store } = rendre()
    const section = await screen.findByLabelText('Actions sur le devis')
    // La ligne de la liste est celle de CE devis (et d'aucun autre), avec son menu d'actions habituel.
    const ligne = await within(section).findByText('DEV-FICHE-0062')
    expect(within(ligne.closest('tr')).getByRole('button', { name: /Plus d'actions/ })).toBeTruthy()
    expect(within(section).getAllByRole('row').length).toBe(2) // en-tête + ce devis
    expect(fetchDevis).not.toHaveBeenCalled()
    // Ni vues sauvegardées ni migration de vues : aucune requête de vues à l'ouverture d'un devis.
    expect(uxviewsApi.listSavedViews).not.toHaveBeenCalled()
    expect(uxviewsApi.createSavedView).not.toHaveBeenCalled()
    expect(store.getState().ventes.devis.map((d) => d.id)).toEqual([62])
    expect(screen.getByRole('button', { name: 'Aperçu du PDF' })).toBeTruthy()
  })

  it('n’affiche jamais de Sous-total ni de Remise dérivés : une remise globale ne change que les totaux servis', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ remise_globale: '10.00', total_ht: '2000.00', total_tva: '400.00', total_ttc: '2400.00' }) })
    rendre()
    const totaux = await screen.findByLabelText('Totaux du devis')
    expect(totaux.querySelector('[data-figure="sous_total_ht"]')).toBeNull()
    expect(totaux.querySelector('[data-figure="remise"]')).toBeNull()
    expect(totaux.querySelector('[data-figure="total_ht"]').textContent).toBe(formatMAD(2000))
    expect(totaux.querySelector('[data-figure="total_ttc"]').textContent).toBe(formatMAD(2400))
  })

  it('ne montre JAMAIS le prix d’achat ni la marge, même servis par l’API', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi() })
    rendre()
    await screen.findByRole('heading', { level: 1, name: 'DEV-FICHE-0062' })
    const texte = document.body.textContent
    expect(texte).not.toMatch(/prix_achat|prix d.achat|marge/i)
    expect(texte).not.toContain('7391')
    expect(texte).not.toContain('7 391')
    expect(texte).not.toContain('1234')
  })

  it('devis introuvable (404) : message clair et lien vers la liste, sans erreur technique', async () => {
    ventesApi.getDevisById.mockRejectedValue({ response: { status: 404 } })
    rendre({ chemin: '/ventes/devis/999' })
    expect(await screen.findByText('Ce devis est introuvable')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voir la liste des devis' })).toHaveAttribute('href', '/ventes/devis')
    expect(document.body.textContent).not.toMatch(/404|undefined|AxiosError/)
  })

  it('identifiant illisible : introuvable, sans appel serveur', async () => {
    rendre({ chemin: '/ventes/devis/abc' })
    expect(await screen.findByText('Ce devis est introuvable')).toBeTruthy()
    expect(ventesApi.getDevisById).not.toHaveBeenCalled()
  })

  it('réseau en échec : « Réessayer » garde le bloc, puis ouvre le devis', async () => {
    ventesApi.getDevisById.mockRejectedValueOnce({ message: 'Network Error' })
    rendre()
    expect(await screen.findByText('Ce devis n’a pas pu être ouvert')).toBeTruthy()
    expect(screen.queryByText('Ce devis est introuvable')).toBeNull()
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi() })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'DEV-FICHE-0062' })).toBeTruthy()
    await waitFor(() => expect(ventesApi.getDevisById).toHaveBeenCalledTimes(2))
  })

  // Revue du 15/12 : en mode fiche, « Ouvrir <réf> » (un refus qui nomme un autre devis) posait `?devis=` sur l'adresse
  // de la fiche, qui ne garde que son devis : le clic ne montrait rien. Il ouvre maintenant la fiche de l'autre devis.
  it('« Ouvrir <réf> » d\'un refus qui nomme un autre devis ouvre la fiche de cet autre devis', async () => {
    const user = userEvent.setup()
    ventesApi.getDevisById.mockImplementation((id) => Promise.resolve({ data: id === 90
      ? devisServi({ id: 90, reference: 'DEV-FICHE-0090', statut: 'brouillon' })
      : devisServi({ statut: 'envoye' }) }))
    ventesApi.refuserDevis.mockRejectedValue({ response: { status: 409, data: {
      detail: 'Ce devis a été remplacé par une nouvelle version.',
      successeur: { id: 90, reference: 'DEV-FICHE-0090' },
    } } })
    rendre({ permissions: ['ventes_valider'] })
    const section = await screen.findByLabelText('Actions sur le devis')
    await user.click(await within(section).findByRole('button', { name: /Refuser/ }))
    await waitFor(() => expect(screen.getByRole('combobox')).toBeTruthy())
    await user.click(screen.getByRole('combobox'))
    await user.click(await screen.findByText('Trop cher'))
    await user.click(screen.getByRole('button', { name: /Confirmer le refus/ }))
    await user.click(await screen.findByRole('button', { name: 'Ouvrir DEV-FICHE-0090' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'DEV-FICHE-0090' })).toBeTruthy()
    expect(ventesApi.getDevisById).toHaveBeenLastCalledWith(90)
    expect(screen.queryByRole('heading', { level: 1, name: 'DEV-FICHE-0062' })).toBeNull()
  })
})

describe('PEM44 — bandeau du devis d’essai', () => {
  const BANDEAU = 'Fiche d’exemple — rien n’est envoyé à un client'
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('un devis EXEMPLE- le montre', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi({ reference: 'EXEMPLE-62' }) })
    rendre()
    expect(await screen.findByRole('heading', { level: 1, name: 'EXEMPLE-62' })).toBeTruthy()
    expect(screen.getByRole('note')).toHaveTextContent(BANDEAU)
  })

  it('un vrai devis ne le montre pas', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: devisServi() })
    rendre()
    expect(await screen.findByRole('heading', { level: 1, name: 'DEV-FICHE-0062' })).toBeTruthy()
    expect(screen.queryByText(BANDEAU)).toBeNull()
  })
})
