// QJR532 (Groupe QJR5, D-QJR5-1) — un devis ENVOYÉ s'ouvre et se corrige sur
// place dans l'Édition complète (bandeau non bloquant, enregistrement sans
// `statut`) ; un ACCEPTÉ affiche la raison serveur (`raison_non_modifiable`) et
// quitte l'écran. L'écran RÉEL est rendu ; le devis rouvert porte l'identité et
// les droits de l'exemple COMMITTÉ du contrat `devis_modifiabilite.json`
// (PACT10 — jamais un mock écrit à la main).
//
// Run : npx vitest run src/pages/ventes/DevisGeneratorEditEnvoye.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { toast } from '../../ui/confirm'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiAvecLead())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiEdition({
    getHistoriqueConfigurationDevis: vi.fn(() => Promise.resolve({ data: { snapshots: [] } })),
}))

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'
import DevisGenerator from './DevisGenerator'
import { bancEdition } from './devisGenerator.testHelpers.jsx'
import { exempleContrat } from '../../test/fixtures/contractSamples'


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

// D1 (relecture lot 5) — le Directeur enregistre un ACCEPTÉ sans rien changer : aucune écriture ne part
// (le PDF du client dirait « Modifié … après acceptation »). Une vraie retouche part par le chemin normal.
describe('D1 — un accepté enregistré sans rien changer', () => {
  // Compte hérité sans rôle fin, palier admin : Directeur (`useEstDirecteur`).
  const directeur = bancEdition({ DevisGenerator, stockApi, crmApi, ventesApi, role: 'admin', roleNom: '' })

  /** L'accepté rouvert ; `scenario` absent du devis, comme sur le devis relu. */
  async function ouvrirAccepte() {
    const rouvert = directeur.devisRouvert('exemple_accepte')
    delete rouvert.data.etude_params.scenario
    ventesApi.getDevisById.mockResolvedValue(rouvert)
    directeur.renderEdition(rouvert.data.id)
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    return screen.findByRole('button', { name: /Enregistrer les modifications/ })
  }

  it('sans changement : rien n’est écrit, et l’écran le dit', async () => {
    const info = vi.spyOn(toast, 'info')
    await userEvent.click(await ouvrirAccepte())
    await waitFor(() => expect(info).toHaveBeenCalledWith(expect.stringMatching(/Aucune modification/)))
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(ventesApi.patchEtudeParams).not.toHaveBeenCalled()
    expect(ventesApi.patchDevis).not.toHaveBeenCalled()
  })

  // ADNV40 — « Revenir à cette version » offert au Directeur, comme le BOQ et les lots.
  it('ADNV40 — l’historique offre « Revenir à cette version » au Directeur', async () => {
    const snap = exempleContrat('ventes', 'devis_historique_configuration').snapshots[0]
    ventesApi.getHistoriqueConfigurationDevis.mockResolvedValue({ data: { snapshots: [
      { ...snap, id: 90, date: '2026-09-29T08:00:00+00:00' }, { ...snap, id: 91 },
    ] } })
    await ouvrirAccepte()
    await screen.findByTestId('historique-configuration')
    expect(screen.getByRole('button', { name: /Revenir à cette version/ })).toBeTruthy()
  })

  it('une quantité changée : l’enregistrement part', async () => {
    const bouton = await ouvrirAccepte()
    const quantite = screen.getAllByDisplayValue('8')[0]
    await userEvent.click(quantite)
    fireEvent.change(quantite, { target: { value: '9' } })
    await userEvent.click(bouton)
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
  })
})
