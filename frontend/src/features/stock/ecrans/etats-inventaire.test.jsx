// ASTK334 — les états de l'inventaire et du comptage au téléphone (A2-ecrans-inventaire, « à dessiner plus tard »).
// Déjà testés ailleurs, non recopiés ici :
//   Inventaire.test.jsx : aucune raison d'avance et « Il manque 1 raison », attendu caché, deux personnes (409),
//     sans droit d'appliquer (bureau et téléphone), terminer, écarts corrigés, réponse coupée, panne avec « Réessayer ».
//   Inventaire.gestes.test.jsx : sans réseau et envoi refusé, nombre à virgule, « Appliquer » sans réseau,
//     compté par un collègue, reprise d'une feuille, lieu non permis au téléphone, saisie au clavier.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Inventaire from './Inventaire'
import { ContexteStock } from '../coque/contexteCoque'
import { lectures, ecrire } from '../commun/api'
import stockApi from '../../../api/stockApi'
import { useIsAdmin } from '../../../hooks/useHasPermission'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../commun/api', async (importOriginal) => ({
  ...(await importOriginal()),
  lectures: { lieux: vi.fn(), comptage: vi.fn(), produits: vi.fn(), journal: vi.fn(), aujourdhui: vi.fn() },
  ecrire: vi.fn(),
}))
vi.mock('../../../api/stockApi', () => ({ default: { resolveCode: vi.fn() } }))
vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdmin: vi.fn(), useHasPermission: () => true }))
vi.mock('../../pwa/BarcodeScanner', () => ({
  default: ({ onDetected }) => <button type="button" onClick={() => onDetected('CODE-1')}>lire le code</button>,
}))

const FEUILLE = exempleContrat('installations', 'comptage_par_lieu')
const LIEUX = exempleContrat('stock', 'lieux_stock')
const UNE = FEUILLE.lignes[0]
const NEUVE = { compte: false, quantite_comptee: null, quantite_theorique: null, ecart: null, compte_par: '', compte_le: null }
const SUIVANTE = { ...UNE, ...NEUVE, id: 52, produit: 16, designation: 'Variateur', nom_court: 'Variateur' }
const feuille = (...lignes) => ({ ...FEUILLE, lignes })

const monter = (telephone = false, url = `/stock/inventaire?comptage=${FEUILLE.id}`) => render(
  <MemoryRouter initialEntries={[url]}>
    <ContexteStock.Provider value={{ telephone, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
      <Inventaire />
    </ContexteStock.Provider>
  </MemoryRouter>,
)
const scanner = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Scanner' }))
  await userEvent.click(screen.getByRole('button', { name: 'lire le code' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  useIsAdmin.mockReturnValue(true)
  lectures.lieux.mockResolvedValue(LIEUX.lieux)
  lectures.comptage.mockResolvedValue(FEUILLE)
  lectures.produits.mockResolvedValue({ results: [] })
  lectures.journal.mockResolvedValue({ results: [] })
  lectures.aujourdhui.mockResolvedValue({})
  ecrire.mockResolvedValue({})
})

describe('Inventaire au bureau : les états', () => {
  it('feuille vide : la phrase, ni « 0 sur 0 » ni carte des écarts', async () => {
    lectures.comptage.mockResolvedValue(feuille())
    monter()
    expect(await screen.findByText('Aucun article sur cette feuille.')).toBeInTheDocument()
    expect(screen.queryByText(/0 sur 0/)).toBeNull()
    expect(screen.queryByRole('complementary', { name: 'Les écarts' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Trier par/ })).toBeNull()
  })

  it('erreur de lecture : « Réessayer », jamais un zéro à la place', async () => {
    lectures.lieux.mockRejectedValue(new Error('panne'))
    lectures.comptage.mockRejectedValue(new Error('panne'))
    monter()
    expect((await screen.findAllByRole('button', { name: /Réessayer/ })).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/\b0\b/)
  })

  it('aucun écart, tout compté : « Tout tombe juste » et « Terminer le comptage »', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, quantite_comptee: 9, ecart: 0 }))
    monter()
    expect(await screen.findByRole('heading', { name: 'Tout tombe juste' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Terminer le comptage' })).toBeEnabled()
  })

  it('écart déjà appliqué : l’heure est dite, le bouton est éteint', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, raison: 'casse', applique_le: '2026-12-28T08:41:00+00:00' }, SUIVANTE))
    monter()
    expect(await screen.findByRole('button', { name: /Déjà appliqué.*à 08:41/ })).toBeDisabled()
  })

  it('après « Appliquer » : « Enregistré » et le lien vers les mouvements', async () => {
    lectures.comptage.mockResolvedValueOnce(feuille({ ...UNE, raison: 'casse' }, SUIVANTE))
      .mockResolvedValue(feuille({ ...UNE, raison: 'casse', applique_le: '2026-12-28T08:41:00+00:00' }, SUIVANTE))
    monter()
    await userEvent.click(await screen.findByRole('button', { name: "Appliquer l'écart" }))
    expect(await screen.findByText('Enregistré, 1 article corrigé')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir les mouvements' })).toHaveAttribute('href', '/stock/mouvements')
  })

  it('erreur à l’application : « Rien n’a changé dans le stock », la raison du serveur, « Réessayer »', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, raison: 'casse' }))
    ecrire.mockRejectedValue({ response: { status: 400, data: { detail: 'La raison de Coffret DC manque.' } } })
    monter()
    await userEvent.click(await screen.findByRole('button', { name: "Appliquer l'écart" }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Rien n'a changé dans le stock. La raison de Coffret DC manque.")
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled()
    expect(screen.getByRole('radio', { name: 'Cassé' })).toBeChecked()
  })

  it('lieu que je ne compte pas : pas de « Compter », la phrase à la place', async () => {
    lectures.lieux.mockResolvedValue([{ ...LIEUX.lieux[0], peut_compter: false }])
    monter(false, '/stock/inventaire')
    expect(await screen.findByText('Vous ne comptez pas ce lieu.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Compter ce lieu' })).toBeNull()
  })

  it('tout premier comptage : le lien vers le démarrage guidé, absent dès qu’un lieu a été compté', async () => {
    lectures.lieux.mockResolvedValue([{ ...LIEUX.lieux[0], dernier_comptage: null }])
    const vue = monter(false, '/stock/inventaire')
    expect(await screen.findByRole('link', { name: 'Démarrage guidé' })).toHaveAttribute('href', '/stock/demarrage')
    vue.unmount()
    lectures.lieux.mockResolvedValue(LIEUX.lieux)
    monter(false, '/stock/inventaire')
    await screen.findByRole('button', { name: 'Compter ce lieu' })
    expect(screen.queryByRole('link', { name: 'Démarrage guidé' })).toBeNull()
  })

  it('camionnette sans rangement : la colonne « Emplacement » disparaît', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, rangement: null }))
    monter()
    expect(await screen.findByRole('button', { name: 'Trier par Article' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Trier par Emplacement' })).toBeNull()
  })
})

describe('Comptage au téléphone : les états', () => {
  it('article neuf : attendu caché, bouton doré éteint « Entrez un nombre »', async () => {
    lectures.comptage.mockResolvedValue(feuille(SUIVANTE))
    monter(true)
    expect(await screen.findByRole('button', { name: 'Entrez un nombre' })).toBeDisabled()
    expect(screen.queryByText(/Le système en attendait/)).toBeNull()
  })

  it('article juste : « C’est le bon compte » ; un de plus : « 1 de plus »', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, quantite_comptee: 9, ecart: 0 }))
    const vue = monter(true, `/stock/inventaire?comptage=${FEUILLE.id}&ligne=51`)
    expect(await screen.findByText("C'est le bon compte")).toBeInTheDocument()
    vue.unmount()
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, quantite_comptee: 10, ecart: 1 }))
    monter(true, `/stock/inventaire?comptage=${FEUILLE.id}&ligne=51`)
    expect(await screen.findByText(/1 de plus/)).toBeInTheDocument()
  })

  it('article suivant lu avec un nombre entré : il est enregistré, « Revenir » y ramène', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, ...NEUVE }, SUIVANTE))
    ecrire.mockResolvedValue({ ...UNE })
    stockApi.resolveCode.mockResolvedValue({ data: { type: 'produit', id: 16 } })
    monter(true)
    await userEvent.type(await screen.findByRole('textbox', { name: 'Quantité comptée' }), '8')
    await scanner()
    expect(await screen.findByText('Article précédent : 8, enregistré')).toBeInTheDocument()
    expect(ecrire.mock.calls[0][2]).toMatchObject({ quantite_comptee: 8, compte: true })
    expect(screen.getByRole('region', { name: 'Article en cours : Variateur' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Revenir' }))
    expect(screen.getByRole('region', { name: `Article en cours : ${UNE.designation}` })).toBeInTheDocument()
  })

  it('article suivant lu sans nombre : rien n’est enregistré, « pas compté » est dit', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, ...NEUVE }, SUIVANTE))
    stockApi.resolveCode.mockResolvedValue({ data: { type: 'produit', id: 16 } })
    monter(true)
    await screen.findByRole('button', { name: 'Entrez un nombre' })
    await scanner()
    expect(await screen.findByText('Coffret DC 2E : pas compté')).toBeInTheDocument()
    expect(ecrire).not.toHaveBeenCalled()
  })

  it('code inconnu : « Chercher par le nom » ouvre la liste, « Continuer » ferme l’avis', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, ...NEUVE }, SUIVANTE))
    stockApi.resolveCode.mockRejectedValue({ response: { status: 404, data: { detail: 'Code inconnu dans cette société.' } } })
    monter(true)
    await screen.findByRole('button', { name: 'Entrez un nombre' })
    await scanner()
    expect(await screen.findByText('Code inconnu')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Chercher par le nom' }))
    expect(screen.getByRole('heading', { name: 'Tous les articles' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.queryByText('Code inconnu')).toBeNull()
  })

  it('code lu sans réseau : la panne est dite, jamais « Code inconnu »', async () => {
    lectures.comptage.mockResolvedValue(feuille({ ...UNE, ...NEUVE }))
    stockApi.resolveCode.mockRejectedValue(new Error('Network Error'))
    monter(true)
    await screen.findByRole('button', { name: 'Entrez un nombre' })
    await scanner()
    expect(await screen.findByText("Sans réseau : le code n'est pas lu.")).toBeInTheDocument()
    expect(screen.queryByText('Code inconnu')).toBeNull()
  })

  it('feuille vide : la phrase et la sortie, ni « 0 sur 0 » ni bouton doré', async () => {
    lectures.comptage.mockResolvedValue(feuille())
    monter(true)
    expect(await screen.findByText('Aucun article sur cette feuille.')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/0 sur 0/)
    expect(screen.queryByRole('button', { name: 'Entrez un nombre' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Finir plus tard' })).toBeInTheDocument()
  })

  it('erreur de lecture : « Réessayer », jamais un zéro à la place', async () => {
    lectures.comptage.mockRejectedValue(new Error('panne'))
    monter(true)
    await waitFor(() => expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument())
    expect(within(document.body).queryByText(/0 sur|Aucun article/)).toBeNull()
  })
})
