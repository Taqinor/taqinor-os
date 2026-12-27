// Onglet « Contrats » : les charges utiles viennent TOUTES des exemples du
// contrat (apps/documents/contract_samples/*.json) via contractSamples.js —
// jamais un mock écrit à la main (garde CI check_api_shapes.py).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'
import { espionnerToasts } from './aidesDeTest'
import { AxiosError } from 'axios'
import api from '../../../api/axios'
import { finDeCoupure } from '../../../lib/apiError'
import { toast } from '../../../ui'

const { documentsApiMock } = vi.hoisted(() => ({
  documentsApiMock: {
    dossierContrats: vi.fn(),
    acte: vi.fn(),
    modifierActe: vi.fn(),
    pdfActe: vi.fn(),
    emettreActe: vi.fn(),
    rouvrirActe: vi.fn(),
    regenererActe: vi.fn(),
    signerActe: vi.fn(),
    marquerActeSigne: vi.fn(),
    enregistrerModeleActe: vi.fn(),
    whatsappActe: vi.fn(),
  },
}))
vi.mock('../../../api/documentsApi', () => ({ default: documentsApiMock }))
vi.mock('../../../features/installations/SignaturePad', () => ({
  default: () => <div>Zone de signature</div>,
}))

import ContratsChantier from './ContratsChantier'

const dossier = (variante = 'exemple') => structuredClone(exempleContrat('documents', 'dossier_contractuel', variante))
const refus = (variante) => ({
  response: { data: exempleContrat('documents', 'acte_contractuel', variante) },
})

const RESPONSABLE = { role: 'responsable', role_nom: 'Commercial responsable', permissions: [] }
// Le Directeur : rôle fin portant le droit dédié `passe_outre_directeur` (APOD17), que
// `useEstDirecteur` lira (APOD2), et « Voir le journal », lu d'ici là.
const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: ['passe_outre_directeur', 'journal_activite_voir'] }

function monter(props = {}, auth = RESPONSABLE) {
  const store = configureStore({
    reducer: { auth: () => auth },
  })
  return render(
    <Provider store={store}>
      <ContratsChantier installation={{ id: 12 }} {...props} />
    </Provider>,
  )
}

const carte = (titre) => screen.getByRole('heading', { name: titre }).closest('.contrats-acte')

beforeEach(() => {
  vi.clearAllMocks()
  documentsApiMock.dossierContrats.mockResolvedValue({ data: dossier() })
})
afterEach(() => cleanup())

describe('Onglet Contrats', () => {
  it('rend les cinq lignes du dossier dans l’ordre, chacune avec son statut en mots', async () => {
    monter()
    await screen.findByText('Contrat d\'installation')
    const titres = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(titres).toEqual(dossier().actes.map((a) => a.titre))
    expect(titres).toHaveLength(5)
    expect(within(carte('Contrat d\'installation')).getByText('Signé le 24/11/2026 par Youssef EL EXEMPLE')).toBeInTheDocument()
    expect(within(carte('Réception des travaux')).getByText('Brouillon — le PDF porte la mention PROJET')).toBeInTheDocument()
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledWith(12)
  })

  it('acte signé à distance : le statut dit comment, quand et par qui', async () => {
    const d = dossier()
    d.actes[0] = { ...d.actes[0], mode_signature: 'distance' }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText("Contrat d'installation")
    // 17:40 UTC, affiché à l'heure du Maroc selon les données de fuseau de l'appareil.
    expect(within(carte("Contrat d'installation")).getByText(
      /^Signé à distance le 24\/11\/2026 à (17|18):40 par Youssef EL EXEMPLE$/,
    )).toBeInTheDocument()
  })

  it('affiche prix, réglé, reste et la prochaine action du serveur', async () => {
    monter()
    await screen.findByText(/Prochaine action/)
    expect(screen.getByText('98 500,00 DH')).toBeInTheDocument()
    expect(screen.getByText('29 550,00 DH')).toBeInTheDocument()
    expect(screen.getByText('68 950,00 DH')).toBeInTheDocument()
    expect(screen.getByText('Faire signer la livraison du matériel')).toBeInTheDocument()
  })

  it('montre côte à côte les deux versions de la livraison (étape 2)', async () => {
    monter()
    await screen.findByText('Livraison du matériel — reste à régler')
    const a = carte('Livraison du matériel — reste à régler')
    const b = carte('Livraison du matériel — 90 % réglés')
    expect(a.parentElement).toBe(b.parentElement)
    expect(a.parentElement).toHaveClass('contrats-parcours__variantes')
  })

  it('met visiblement de côté la version jumelle d’une livraison émise', async () => {
    const d = dossier()
    d.actes[1] = { ...d.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_emettre: false, peut_signer: true }
    d.actes[2] = { ...d.actes[2], ecarte: true }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText('Livraison du matériel — 90 % réglés')
    expect(within(carte('Livraison du matériel — 90 % réglés')).getByText(/Écartée/)).toBeInTheDocument()
    expect(within(carte('Livraison du matériel — reste à régler')).getByText('Émis le 15/12/2026')).toBeInTheDocument()
  })

  it('affiche le detail d’un refus 409 solde_non_regle, sur l’acte', async () => {
    const d = dossier()
    d.actes[4] = { ...d.actes[4], peut_emettre: true }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    documentsApiMock.emettreActe.mockRejectedValue(refus('exemple_409_solde_non_regle'))
    const user = userEvent.setup()
    monter()
    await screen.findByText('Quitus et certificat de garantie')
    await user.click(within(carte('Quitus et certificat de garantie')).getByRole('button', { name: 'Émettre' }))
    expect(await screen.findByText(/fige le texte et le PDF/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Émettre l’acte' }))
    const detail = exempleContrat('documents', 'acte_contractuel', 'exemple_409_solde_non_regle').detail
    const alerte = await within(carte('Quitus et certificat de garantie')).findByRole('alert')
    expect(alerte).toHaveTextContent(detail)
    expect(documentsApiMock.emettreActe).toHaveBeenCalledWith(35)
  })

  it('le sélecteur de langue demande le PDF arabe (langue ar), français par défaut', async () => {
    documentsApiMock.pdfActe.mockResolvedValue({ data: new Blob(['x']) })
    const ouvrirApercu = vi.fn()
    const user = userEvent.setup()
    monter({ ouvrirApercu })
    await screen.findByText('Contrat d\'installation')
    expect(screen.getByRole('button', { name: 'Français' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Aperçu (PDF)' }))
    await ouvrirApercu.mock.calls[0][2]()
    expect(documentsApiMock.pdfActe).toHaveBeenLastCalledWith(34, 'fr')
    await user.click(screen.getByRole('button', { name: 'العربية' }))
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Aperçu (PDF)' }))
    await ouvrirApercu.mock.calls[1][2]()
    expect(documentsApiMock.pdfActe).toHaveBeenLastCalledWith(34, 'ar')
  })

  const sansDroits = (d) => {
    d.actes = d.actes.map((a) => ({
      ...a, peut_modifier: false, peut_emettre: false, peut_signer: false, peut_rouvrir: false,
      peut_envoyer: false,
    }))
    return d
  }
  const GESTES_ECRITURE = ['Modifier', 'Émettre', 'Faire signer sur place', 'Signé sur papier', 'Régénérer', 'Rouvrir']

  it('F8 — un rôle en lecture seule (peut_* à false côté serveur) ne voit aucun bouton d’écriture', async () => {
    documentsApiMock.dossierContrats.mockResolvedValue({ data: sansDroits(dossier()) })
    monter()
    await screen.findByText("Contrat d'installation")
    for (const nom of GESTES_ECRITURE) expect(screen.queryByRole('button', { name: nom })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Envoyer par WhatsApp' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Aperçu (PDF)' })).toHaveLength(5)
  })

  it('rejeu N1 — technicien : montants servis à null et aucun geste, ni chiffre ni « Émettre cet acte »', async () => {
    const d = sansDroits(dossier())
    d.prix_ttc = null
    d.regle_ttc = null
    d.reste_ttc = null
    for (const a of d.actes) a.avertissements = []
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText(/Prochaine action/)
    expect(screen.queryByText('Prix')).toBeNull()
    expect(screen.queryByText('Reste')).toBeNull()
    expect(screen.queryByText(/DH|à préciser/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Émettre cet acte|Faire signer sur place/ })).toBeNull()
  })

  describe('ACHT1446 — deux cartes de livraison de même référence', () => {
    const livraisonsJumelles = () => {
      const d = sansDroits(dossier())
      d.actes[1] = { ...d.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z' }
      d.actes[2] = { ...d.actes[2], ecarte: true, titre: d.actes[1].titre, reference: d.actes[1].reference }
      return d
    }

    it('le technicien ne voit qu\'une carte de livraison quand l\'autre variante est écartée', async () => {
      const d = livraisonsJumelles()
      d.prix_ttc = null
      d.regle_ttc = null
      d.reste_ttc = null
      documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
      monter()
      await screen.findByText(/Prochaine action/)
      expect(screen.getAllByRole('heading', { name: d.actes[1].titre })).toHaveLength(1)
    })

    it('rejeu lot 2 R7 — deux brouillons de livraison (aucun écarté) : le technicien ne voit qu\'une carte', async () => {
      const d = sansDroits(dossier())
      d.prix_ttc = null
      d.regle_ttc = null
      d.reste_ttc = null
      d.actes[1] = { ...d.actes[1], statut: 'brouillon', ecarte: false, sans_montant: true }
      d.actes[2] = { ...d.actes[2], statut: 'brouillon', ecarte: false, sans_montant: true, titre: d.actes[1].titre, reference: d.actes[1].reference }
      documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
      monter()
      await screen.findAllByText(/Étape 2 sur/)
      expect(screen.getAllByRole('heading', { name: d.actes[1].titre })).toHaveLength(1)
      expect(screen.getAllByText(d.actes[1].reference)).toHaveLength(1)
    })

    it('le bureau garde les deux cartes, l\'écartée avec son badge', async () => {
      const d = livraisonsJumelles()
      documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
      monter()
      await screen.findByText(/Prochaine action/)
      expect(screen.getAllByRole('heading', { name: d.actes[1].titre })).toHaveLength(2)
    })
  })

  it('rejeu 4 C-b — acte non lisible : pas de « Prochaine action » à envoyer, une phrase neutre', async () => {
    const d = dossier()
    d.prix_ttc = null
    d.regle_ttc = null
    d.reste_ttc = null
    d.actes.forEach((a) => { a.lisible = false })
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText('Le contrat est suivi par le bureau.')
    expect(screen.queryByText(/Prochaine action/)).toBeNull()
  })

  it('rejeu 3 R2 — technicien responsable (écrit, sans le droit des prix) : ni aperçu, ni Modifier, ni Émettre, ni montant ; la liste et l’état restent', async () => {
    const d = dossier()
    d.prix_ttc = null
    d.regle_ttc = null
    d.reste_ttc = null
    for (const a of d.actes) {
      a.lisible = false
      a.avertissements = []
      a.document_ged_id = null
    }
    expect(d.actes.some((a) => a.peut_modifier || a.peut_emettre)).toBe(true)
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText("Contrat d'installation")
    expect(screen.getByText('Réception des travaux')).toBeInTheDocument()
    for (const nom of [...GESTES_ECRITURE, 'Aperçu (PDF)', 'Envoyer par WhatsApp', /Émettre cet acte|Faire signer sur place/, /Télécharger/]) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
    }
    expect(screen.queryByRole('group', { name: 'Langue des documents' })).toBeNull()
    expect(screen.queryByText(/DH|à préciser/)).toBeNull()
    expect(screen.getAllByText(/Ce document porte des montants/)).toHaveLength(d.actes.length)
    expect(documentsApiMock.acte).not.toHaveBeenCalled()
    expect(documentsApiMock.pdfActe).not.toHaveBeenCalled()
  })

  it('F8 — les gestes suivent les peut_* du serveur, jamais un drapeau local', async () => {
    monter()
    await screen.findByText("Contrat d'installation")
    expect(within(carte('Réception des travaux')).getByRole('button', { name: 'Modifier' })).toBeInTheDocument()
    expect(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' })).toBeInTheDocument()
  })

  it('chantier annulé : bandeau, et les gestes que le serveur retire (peut_* à false) disparaissent', async () => {
    const d = sansDroits(dossier())
    d.chantier.annule = true
    d.prochaine_action = null
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    expect(await screen.findByText(/Ce chantier est annulé/)).toBeInTheDocument()
    for (const nom of GESTES_ECRITURE) expect(screen.queryByRole('button', { name: nom })).toBeNull()
  })

  it('chantier sans devis : prix à préciser et avertissement serveur', async () => {
    documentsApiMock.dossierContrats.mockResolvedValue({ data: dossier('exemple_sans_devis') })
    monter()
    expect(await screen.findAllByText(/pas de devis accepté/)).not.toHaveLength(0)
    expect(screen.getAllByText('à préciser')).toHaveLength(3)
  })

  it('erreur de chargement : detail du serveur et bouton Réessayer', async () => {
    documentsApiMock.dossierContrats.mockRejectedValueOnce({
      response: { data: { detail: 'Accès refusé à ce chantier.', code: 'interdit' } },
    })
    const user = userEvent.setup()
    monter()
    expect(await screen.findByText('Accès refusé à ce chantier.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByText('Contrat d\'installation')).toBeInTheDocument())
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(2)
  })

  // ACTR72 — le serveur refuse le dossier d'un chantier annulé (409) : le bandeau, sans « Réessayer ».
  it('409 chantier_annule : bandeau, sans Réessayer', async () => {
    documentsApiMock.dossierContrats.mockRejectedValueOnce({
      response: { status: 409, data: exempleContrat('documents', 'acte_contractuel', 'exemple_409_chantier_annule') },
    })
    monter()
    expect(await screen.findByText(/Ce chantier est annulé : les actes non signés sont annulés/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/Chargement du dossier contractuel/)).toBeNull()
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(1)
  })

  it.each([[403], [404]])('C7 — dossier refusé au profil (%s) : « non accessible avec votre profil », pas de chargement ni de Réessayer', async (status) => {
    documentsApiMock.dossierContrats.mockRejectedValueOnce({
      response: { status, data: { detail: 'Not found.' } },
    })
    monter()
    expect(await screen.findByText(/non accessible avec votre profil/)).toBeInTheDocument()
    expect(screen.queryByText(/Chargement du dossier contractuel/)).toBeNull()
    expect(screen.queryByText('Not found.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(1)
  })

  it('F7 — chaque bouton d’une carte est relié au titre de son acte (aria-describedby)', async () => {
    monter()
    await screen.findByText("Contrat d'installation")
    for (const titre of ['Réception des travaux', "Contrat d'installation"]) {
      const entete = screen.getByRole('heading', { name: titre })
      const boutons = within(carte(titre)).getAllByRole('button')
      expect(boutons.length).toBeGreaterThan(0)
      for (const b of boutons) expect(b).toHaveAccessibleDescription(titre)
      expect(entete.id).toBeTruthy()
    }
  })

  // ACTR73 — après un refus d'état, les gestes affichés sont ceux d'un état périmé.
  it('refus 409 d’un geste : le dossier est relu, le refus reste', async () => {
    const detail = exempleContrat('documents', 'acte_contractuel', 'exemple_409_acte_fige').detail
    documentsApiMock.emettreActe.mockRejectedValue({
      response: { status: 409, data: exempleContrat('documents', 'acte_contractuel', 'exemple_409_acte_fige') },
    })
    const user = userEvent.setup()
    monter()
    await screen.findByText('Réception des travaux')
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(1)
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
    await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
    await waitFor(() => expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(2))
    expect(await within(carte('Réception des travaux')).findByRole('alert')).toHaveTextContent(detail)
  })

  it('acte régénéré ailleurs pendant la signature : le refus reste dans la fenêtre, le dossier est relu derrière', async () => {
    documentsApiMock.acte.mockResolvedValue({ data: exempleContrat('documents', 'acte_contractuel') })
    const detail = 'Cet acte a été modifié depuis son ouverture.'
    documentsApiMock.marquerActeSigne.mockRejectedValue({ response: { status: 409, data: { code: 'document_modifie', detail } } })
    const d = dossier()
    const acte = d.actes.find((a) => a.titre === 'Réception des travaux')
    Object.assign(acte, { statut: 'emis', peut_signer: true, version: 3 })
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    const user = userEvent.setup()
    monter()
    await screen.findByText('Réception des travaux')
    const relu = structuredClone(d)
    relu.actes.find((a) => a.id === acte.id).version = 4
    documentsApiMock.dossierContrats.mockResolvedValue({ data: relu })
    const signer = async () => {
      await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Signé sur papier' }))
      const nom = await screen.findByLabelText('Nom du signataire')
      await user.clear(nom)
      await user.type(nom, 'Client')
      await user.click(screen.getByRole('button', { name: 'Marquer signé' }))
    }
    await signer()
    expect(await screen.findByText(detail)).toBeInTheDocument()
    await waitFor(() => expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(2))
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await signer()
    expect(documentsApiMock.marquerActeSigne.mock.calls.map((c) => c[1].version)).toEqual([3, 4])
  })

  it('expiration d’un geste : le dossier est relu, l’état réel s’affiche avec une phrase', async () => {
    const emis = dossier()
    const rang = emis.actes.findIndex((a) => a.titre === 'Réception des travaux')
    emis.actes[rang] = { ...emis.actes[rang], statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_emettre: false }
    documentsApiMock.emettreActe.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    const user = userEvent.setup()
    monter()
    await screen.findByText('Réception des travaux')
    documentsApiMock.dossierContrats.mockResolvedValue({ data: emis })
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
    await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
    const alerte = await within(carte('Réception des travaux')).findByRole('alert')
    expect(alerte).toHaveTextContent('La réponse du serveur n’est pas arrivée. Le dossier a été relu')
    expect(alerte).not.toHaveTextContent('Réessayez')
    expect(within(carte('Réception des travaux')).queryByRole('button', { name: 'Émettre' })).toBeNull()
  })

  it('réponse perdue et dossier illisible : l’écran reste et le dit', async () => {
    documentsApiMock.emettreActe.mockRejectedValue(new Error('Network Error'))
    const user = userEvent.setup()
    monter()
    await screen.findByText('Réception des travaux')
    documentsApiMock.dossierContrats.mockRejectedValue(new Error('Network Error'))
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
    await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
    expect(await within(carte('Réception des travaux')).findByRole('alert'))
      .toHaveTextContent('le dossier n’a pas pu être relu')
  })

  // Le VRAI `documentsApi` et le vrai intercepteur de `api/axios.js`, transport coupé une fois le geste parti :
  // le message global « Connexion perdue … réessayez » ne s'ajoute pas à la phrase de l'acte, qui dit de vérifier.
  it.each([
    ['connexion coupée', 'ERR_NETWORK', false, 'vérifiez l’état de l’acte avant de recommencer'],
    ['délai dépassé', 'ECONNABORTED', false, 'vérifiez l’état de l’acte avant de recommencer'],
    ['relecture coupée aussi', 'ERR_NETWORK', true, 'rechargez la page avant de recommencer'],
  ])('réponse perdue (%s) : un seul message, celui de l’acte', async (_, code, relectureCoupee, phrase) => {
    const { default: reel } = await vi.importActual('../../../api/documentsApi')
    documentsApiMock.dossierContrats.mockImplementation(reel.dossierContrats)
    documentsApiMock.emettreActe.mockImplementation(reel.emettreActe)
    const global = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const adapterAvant = api.defaults.adapter
    finDeCoupure()
    let parti = false
    api.defaults.adapter = async (config) => {
      if (config.method !== 'get') parti = true
      if (config.method !== 'get' || (parti && relectureCoupee)) throw new AxiosError('Network Error', code, config)
      return { status: 200, data: dossier(), headers: {}, config, statusText: '' }
    }
    try {
      const user = userEvent.setup()
      monter()
      await screen.findByText('Réception des travaux')
      await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
      await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
      expect(await within(carte('Réception des travaux')).findByRole('alert')).toHaveTextContent(phrase)
      expect(parti).toBe(true)
      expect(global).not.toHaveBeenCalled()
    } finally {
      api.defaults.adapter = adapterAvant
      global.mockRestore()
      finDeCoupure()
    }
  })

  it('réponse perdue dans un dialogue de signature : le dossier est relu derrière la fenêtre', async () => {
    const d = dossier()
    const acte = d.actes.find((a) => a.titre === 'Réception des travaux')
    Object.assign(acte, { statut: 'emis', peut_signer: true, version: 3 })
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    documentsApiMock.marquerActeSigne.mockRejectedValue(new Error('Network Error'))
    const user = userEvent.setup()
    monter()
    await screen.findByText('Réception des travaux')
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Signé sur papier' }))
    await user.type(await screen.findByLabelText('Nom du signataire'), 'Client')
    await user.click(screen.getByRole('button', { name: 'Marquer signé' }))
    expect(await screen.findByText(/Le dossier a été relu/)).toBeInTheDocument()
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(2)
  })

  // ACTR74 — la fiche garde l'onglet monté quand on passe d'un chantier à l'autre.
  it('changer de chantier remet l’onglet à zéro', async () => {
    const deA = dossier()
    deA.actes[1] = { ...deA.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_emettre: false, peut_signer: true }
    const deB = dossier()
    deB.client = 'Mme Client DU CHANTIER HUIT'
    let servirB
    documentsApiMock.dossierContrats.mockImplementation((id) => (id === 7
      ? Promise.resolve({ data: deA })
      : new Promise((resolve) => { servirB = () => resolve({ data: deB }) })))
    documentsApiMock.acte.mockResolvedValue({ data: exempleContrat('documents', 'acte_contractuel') })
    documentsApiMock.emettreActe.mockRejectedValue(refus('exemple_409_solde_non_regle'))
    const store = configureStore({ reducer: { auth: () => RESPONSABLE } })
    const arbre = (id) => <Provider store={store}><ContratsChantier installation={{ id }} /></Provider>
    const user = userEvent.setup()
    const { rerender } = render(arbre(7))
    await screen.findByText('Réception des travaux')
    // Une erreur sur un acte de A…
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
    await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
    await within(carte('Réception des travaux')).findByRole('alert')
    // … et « Faire signer » ouvert sur A.
    await user.click(within(carte(deA.actes[1].titre)).getByRole('button', { name: 'Faire signer sur place' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Faire signer «')

    rerender(arbre(8))
    expect(screen.getByText(/Chargement du dossier contractuel/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(deA.client)).toBeNull()
    expect(documentsApiMock.dossierContrats).toHaveBeenLastCalledWith(8)
    servirB()
    expect(await screen.findByText('Mme Client DU CHANTIER HUIT')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // ACTR71 — ce qu'un geste a raté s'affiche et RESTE ; le résumé permanent ne passe pas pour un raté.
  describe('avertissements d’un geste', () => {
    const RATE = 'Le PDF n’a pas pu être rangé dans les documents du chantier : l’acte reste émis.'
    const detailActe = (surcharges) => ({
      data: { ...structuredClone(exempleContrat('documents', 'acte_contractuel')), ...surcharges },
    })
    const toasts = espionnerToasts()

    const emettre = async (user) => {
      monter()
      await screen.findByText('Réception des travaux')
      await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
      await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
      await waitFor(() => expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(2))
    }

    it('émettre : un avertissement du geste reste affiché, sans toast de succès', async () => {
      expect(detailActe().data.avertissements_geste).toEqual([])
      documentsApiMock.emettreActe.mockResolvedValue(detailActe({ avertissements_geste: [RATE, 'Seconde phrase.'] }))
      await emettre(userEvent.setup())
      expect(toasts.avertir).toHaveBeenCalledTimes(2)
      expect(toasts.avertir).toHaveBeenNthCalledWith(1, RATE, expect.objectContaining({ duration: Infinity }))
      expect(toasts.avertir).toHaveBeenNthCalledWith(2, 'Seconde phrase.', expect.objectContaining({ duration: Infinity }))
      expect(toasts.succes).not.toHaveBeenCalled()
    })

    it('émettre : sans raté du geste, le toast de succès — même si le résumé porte des avertissements', async () => {
      documentsApiMock.emettreActe.mockResolvedValue(detailActe({
        avertissements: ['La traduction arabe ne suit pas vos changements.'], avertissements_geste: [],
      }))
      await emettre(userEvent.setup())
      expect(toasts.succes).toHaveBeenCalledWith('Acte émis.', undefined)
      expect(toasts.avertir).not.toHaveBeenCalled()
    })

    it('rouvrir et régénérer (Directeur, acte signé) : le raté du geste remplace le succès', async () => {
      documentsApiMock.rouvrirActe.mockResolvedValue(detailActe({ avertissements_geste: [RATE] }))
      documentsApiMock.regenererActe.mockResolvedValue(detailActe({ avertissements_geste: [RATE] }))
      const user = userEvent.setup()
      monter({}, DIRECTEUR)
      await screen.findByText("Contrat d'installation")
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Rouvrir' }))
      await waitFor(() => expect(toasts.avertir).toHaveBeenCalledTimes(1))
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Régénérer' }))
      await waitFor(() => expect(toasts.avertir).toHaveBeenCalledTimes(2))
      expect(toasts.avertir).toHaveBeenLastCalledWith(RATE, expect.objectContaining({ duration: Infinity }))
      expect(toasts.succes).not.toHaveBeenCalled()
    })
  })

  it('F11 — la confirmation d’émission montre les avertissements de l’acte', async () => {
    const d = dossier()
    d.actes[3] = { ...d.actes[3], peut_emettre: true, avertissements: ['La traduction arabe ne suit pas vos changements.'] }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    const user = userEvent.setup()
    monter()
    await screen.findByText('Réception des travaux')
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Émettre' }))
    const boite = await screen.findByRole('alertdialog')
    expect(within(boite).getByText('La traduction arabe ne suit pas vos changements.')).toBeInTheDocument()
    expect(within(boite).getByRole('button', { name: 'Émettre l’acte' })).toBeInTheDocument()
  })

  it('F14 — la version écartée n’offre que l’aperçu et aucun avertissement périmé', async () => {
    const d = dossier()
    d.actes[1] = { ...d.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_emettre: false, peut_signer: true }
    d.actes[2] = { ...d.actes[2], ecarte: true, peut_modifier: true, peut_emettre: true, avertissements: ['Avertissement périmé.'] }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText('Livraison du matériel — 90 % réglés')
    const ecartee = carte('Livraison du matériel — 90 % réglés')
    expect(within(ecartee).getAllByRole('button').map((b) => b.textContent)).toEqual(['Aperçu (PDF)'])
    expect(within(ecartee).queryByText('Avertissement périmé.')).toBeNull()
  })

  it('F14 — « Rouvrir » demande confirmation avant d’appeler le serveur', async () => {
    const d = dossier()
    d.actes[1] = { ...d.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_rouvrir: true }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    documentsApiMock.rouvrirActe.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    monter()
    await screen.findByText('Livraison du matériel — reste à régler')
    await user.click(within(carte('Livraison du matériel — reste à régler')).getByRole('button', { name: 'Rouvrir' }))
    expect(documentsApiMock.rouvrirActe).not.toHaveBeenCalled()
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Rouvrir l’acte' }))
    expect(documentsApiMock.rouvrirActe).toHaveBeenCalledWith(d.actes[1].id)
  })

  it('« Régénérer » est offert sur un acte émis, demande confirmation, puis appelle le serveur', async () => {
    const d = dossier()
    d.actes[1] = { ...d.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_rouvrir: true }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    documentsApiMock.regenererActe.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    monter()
    await screen.findByText('Livraison du matériel — reste à régler')
    // Un brouillon ne se régénère pas : son aperçu est toujours à jour.
    expect(within(carte(d.actes[0].titre)).queryByRole('button', { name: 'Régénérer' })).toBeNull()
    await user.click(within(carte('Livraison du matériel — reste à régler')).getByRole('button', { name: 'Régénérer' }))
    expect(documentsApiMock.regenererActe).not.toHaveBeenCalled()
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Régénérer l’acte' }))
    expect(documentsApiMock.regenererActe).toHaveBeenCalledWith(d.actes[1].id)
    expect(documentsApiMock.rouvrirActe).not.toHaveBeenCalled()
  })

  it('passe-outre — un responsable ne voit ni Modifier ni Rouvrir sur un acte signé', async () => {
    monter()
    await screen.findByText("Contrat d'installation")
    const contrat = carte("Contrat d'installation")
    for (const nom of ['Modifier', 'Rouvrir', 'Régénérer']) {
      expect(within(contrat).queryByRole('button', { name: nom })).toBeNull()
    }
  })

  it('passe-outre — le Directeur voit Modifier, Rouvrir et Régénérer sur un acte signé ; la requête part, le dialogue commun demande', async () => {
    documentsApiMock.rouvrirActe.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    monter({}, DIRECTEUR)
    await screen.findByText("Contrat d'installation")
    const contrat = carte("Contrat d'installation")
    for (const nom of ['Modifier', 'Rouvrir', 'Régénérer']) {
      expect(within(contrat).getByRole('button', { name: nom })).toBeInTheDocument()
    }
    await user.click(within(contrat).getByRole('button', { name: 'Rouvrir' }))
    // Pas de confirmation locale : celle du passe-outre vient du refus du serveur.
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(documentsApiMock.rouvrirActe).toHaveBeenCalledWith(dossier().actes[0].id)
  })

  // APOD12 — le Directeur répond « Annuler » au dialogue commun : le 409 marqué revient tel quel.
  const refusMarque = () => ({
    config: {},
    response: {
      status: 409,
      data: { ...exempleContrat('documents', 'acte_contractuel', 'exemple_409_deja_signe'), passe_outre: 'directeur' },
    },
  })

  it('Annuler du passe-outre : aucun message sur l’acte ; un refus non marqué s’affiche comme avant', async () => {
    documentsApiMock.rouvrirActe.mockRejectedValueOnce(refusMarque())
    const user = userEvent.setup()
    monter({}, DIRECTEUR)
    await screen.findByText("Contrat d'installation")
    const contrat = () => carte("Contrat d'installation")
    await user.click(within(contrat()).getByRole('button', { name: 'Rouvrir' }))
    await waitFor(() => expect(documentsApiMock.rouvrirActe).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(within(contrat()).getByRole('button', { name: 'Rouvrir' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
    // Dossier inchangé : rien n'est relu, l'acte reste signé.
    expect(documentsApiMock.dossierContrats).toHaveBeenCalledTimes(1)
    // Le même 409 SANS la marque (ou déjà rejoué) reste un vrai refus, affiché.
    const sansMarque = refusMarque()
    delete sansMarque.response.data.passe_outre
    documentsApiMock.rouvrirActe.mockRejectedValueOnce(sansMarque)
    await user.click(within(contrat()).getByRole('button', { name: 'Rouvrir' }))
    expect(await within(contrat()).findByRole('alert')).toHaveTextContent(sansMarque.response.data.detail)
    const rejoue = { ...refusMarque(), config: { _passeOutre: true } }
    documentsApiMock.regenererActe.mockRejectedValueOnce(rejoue)
    await user.click(within(contrat()).getByRole('button', { name: 'Régénérer' }))
    await waitFor(() => expect(documentsApiMock.regenererActe).toHaveBeenCalled())
    expect(await within(contrat()).findByRole('alert')).toHaveTextContent(rejoue.response.data.detail)
  })

  it('F16 — l’aperçu s’intitule avec la référence de l’ACTE', async () => {
    const ouvrirApercu = vi.fn()
    const user = userEvent.setup()
    monter({ ouvrirApercu })
    await screen.findByText('Réception des travaux')
    const acte = dossier().actes.find((a) => a.titre === 'Réception des travaux')
    await user.click(within(carte('Réception des travaux')).getByRole('button', { name: 'Aperçu (PDF)' }))
    expect(ouvrirApercu.mock.calls[0][0]).toBe(`${acte.titre} — ${acte.reference} (brouillon — mention PROJET)`)
  })

  // ACTR77 — le Directeur enregistre un acte figé : il redevient brouillon, l'aperçu le dit.
  it('l’aperçu de l’éditeur suit le statut rendu par l’enregistrement', async () => {
    const detail = structuredClone(exempleContrat('documents', 'acte_contractuel'))
    const ligne = dossier().actes[0]
    expect(ligne.statut).toBe('signe')
    expect(detail.statut).toBe('brouillon')
    documentsApiMock.acte.mockResolvedValue({ data: { ...detail, statut: ligne.statut } })
    documentsApiMock.modifierActe.mockResolvedValue({ data: detail })
    const ouvrirApercu = vi.fn()
    const user = userEvent.setup()
    monter({ ouvrirApercu }, DIRECTEUR)
    await screen.findByText("Contrat d'installation")
    await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Modifier' }))
    const zone = await within(await screen.findByRole('group', { name: 'Conditions particulières' }))
      .findByLabelText('Conditions particulières')
    await user.type(zone, ' x')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(documentsApiMock.modifierActe).toHaveBeenCalled())
    const apercu = within(screen.getByRole('dialog')).getByRole('button', { name: 'Aperçu (PDF)' })
    await waitFor(() => expect(apercu).toBeEnabled())
    await user.click(apercu)
    expect(ouvrirApercu.mock.calls[0][0]).toBe(`${ligne.titre} — ${ligne.reference} (brouillon — mention PROJET)`)
  })

  describe('Envoyer par WhatsApp', () => {
    const envoi = () => exempleContrat('documents', 'acte_contractuel', 'exemple_whatsapp')
    let ouvrir
    beforeEach(() => {
      ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
      documentsApiMock.whatsappActe.mockResolvedValue({ data: envoi() })
    })
    afterEach(() => ouvrir.mockRestore())

    it('le geste suit peut_envoyer : offert sur l’acte signé, jamais sur un brouillon', async () => {
      monter()
      await screen.findByText("Contrat d'installation")
      expect(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' })).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Envoyer par WhatsApp' })).toHaveLength(1)
      expect(within(carte('Réception des travaux')).queryByRole('button', { name: 'Envoyer par WhatsApp' })).toBeNull()
    })

    // D-CHL5-66 — les phrases viennent du contrat partagé, que le serveur affirme aussi (test_contrats_client_oppose.py).
    it.each([['emis', /^Établi au nom de l'ancien client : à réémettre/], ['signe', /^Établi et signé au nom de l'ancien client/]])(
      'acte %s au nom de l’ancien client : envoi éteint avec la raison, aucune requête', async (statut, attendu) => {
        const raison = documentContrat('documents', 'dossier_contractuel').phrases_autre_client[statut]
        expect(raison).toMatch(attendu)
        const d = dossier()
        d.actes = [{ ...d.actes[0], statut, avertissements: [raison], peut_envoyer: false, peut_signer: false }]
        documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
        monter()
        await screen.findByText(d.actes[0].titre)
        const bouton = within(carte(d.actes[0].titre)).getByRole('button', { name: 'Envoyer par WhatsApp' })
        expect(bouton).toBeDisabled()
        expect(bouton).toHaveAttribute('title', raison)
        expect(within(carte(d.actes[0].titre)).getByText(raison)).toBeInTheDocument()
        await userEvent.setup().click(bouton)
        expect(documentsApiMock.whatsappActe).not.toHaveBeenCalled()
      })

    it('montre le message du serveur, puis n’ouvre WhatsApp qu’au clic « Ouvrir WhatsApp »', async () => {
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      const contrat = dossier().actes[0]
      await user.click(within(carte(contrat.titre)).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      expect(documentsApiMock.whatsappActe).toHaveBeenCalledWith(contrat.id, 'fr')
      const boite = await screen.findByRole('dialog')
      // L'exemple du contrat est signable : le dialogue dit que le client signe.
      expect(envoi().signable).toBe(true)
      expect(within(boite).getByText(`Faire signer par WhatsApp — ${contrat.reference}`)).toBeInTheDocument()
      expect(within(boite).getByText(/Rien n’est encore envoyé.*le signe sur son téléphone/)).toBeInTheDocument()
      expect(within(boite).getByText(/Voici votre document/)).toHaveTextContent(envoi().url)
      expect(ouvrir).not.toHaveBeenCalled()
      await user.click(within(boite).getByRole('button', { name: 'Ouvrir WhatsApp' }))
      expect(ouvrir).toHaveBeenCalledWith(envoi().wa_url, '_blank', 'noopener')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    // ACTR46 — numéro et durée lus AVANT d'ouvrir WhatsApp, tels que le serveur les sert.
    it.each([[30, 'pendant 30 jours'], [7, 'pendant 7 jours'], [1, 'pendant 1 jour :']])(
      'le dialogue dit le numéro et la durée servis (%s)', async (duree, attendu) => {
        expect(envoi().duree_jours).toBe(30)
        documentsApiMock.whatsappActe.mockResolvedValue({ data: { ...envoi(), duree_jours: duree } })
        const user = userEvent.setup()
        monter()
        await screen.findByText("Contrat d'installation")
        await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' }))
        const boite = await screen.findByRole('dialog')
        const texte = within(boite).getByText(/Rien n’est encore envoyé/)
        expect(texte).toHaveTextContent(`À : ${envoi().phone}.`)
        expect(texte).toHaveTextContent(attendu)
        if (duree !== 30) expect(texte).not.toHaveTextContent('30 jours')
        expect(within(boite).getByRole('button', { name: 'Ouvrir WhatsApp' })).toBeEnabled()
        expect(ouvrir).not.toHaveBeenCalled()
      },
    )

    it('durée ou numéro non servis : le dialogue les tait, sans rien inventer', async () => {
      const { duree_jours: _d, phone: _p, ...sans } = envoi()
      documentsApiMock.whatsappActe.mockResolvedValue({ data: sans })
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      const texte = within(await screen.findByRole('dialog')).getByText(/Rien n’est encore envoyé/)
      expect(texte).not.toHaveTextContent(/jours?\b/)
      expect(texte).not.toHaveTextContent('À :')
      expect(texte).toHaveTextContent('Le lien ouvre l’acte sans compte :')
    })

    // ACTR47 (D-ACTR-12) — un client « ne plus contacter » : l'agent le lit, l'envoi reste possible.
    it('client opposé : avertissement, envoi possible', async () => {
      expect(envoi().client_oppose).toBe(false)
      documentsApiMock.whatsappActe.mockResolvedValue({ data: { ...envoi(), client_oppose: true } })
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      const boite = await screen.findByRole('dialog')
      expect(within(boite).getByRole('alert')).toHaveTextContent(
        'Ce client a demandé à ne plus être contacté : n’envoyez que ce document contractuel.',
      )
      const bouton = within(boite).getByRole('button', { name: 'Ouvrir WhatsApp' })
      expect(bouton).toBeEnabled()
      expect(ouvrir).not.toHaveBeenCalled()
      await user.click(bouton)
      expect(ouvrir).toHaveBeenCalledWith(envoi().wa_url, '_blank', 'noopener')
    })

    it('client non opposé : aucun avertissement dans le dialogue', async () => {
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      const boite = await screen.findByRole('dialog')
      expect(within(boite).queryByRole('alert')).toBeNull()
      expect(within(boite).queryByText(/ne plus être contacté/)).toBeNull()
    })

    it('acte non signable depuis le lien (signé, quitus) : le dialogue remet le document', async () => {
      documentsApiMock.whatsappActe.mockResolvedValue({ data: { ...envoi(), signable: false } })
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      const contrat = dossier().actes[0]
      await user.click(within(carte(contrat.titre)).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      const boite = await screen.findByRole('dialog')
      expect(within(boite).getByText(`Envoyer par WhatsApp — ${contrat.reference}`)).toBeInTheDocument()
      expect(within(boite).getByText(/Rien n’est encore envoyé/)).not.toHaveTextContent(/signe/)
    })

    it('acte émis à faire signer : le geste s’appelle « Faire signer par WhatsApp »', async () => {
      const d = dossier()
      d.actes[1] = {
        ...d.actes[1], statut: 'emis', emis_le: '2026-12-15T09:00:00Z',
        peut_emettre: false, peut_signer: true, peut_envoyer: true,
      }
      documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      const livraison = carte(d.actes[1].titre)
      expect(within(livraison).queryByRole('button', { name: 'Envoyer par WhatsApp' })).toBeNull()
      // L'acte déjà signé garde « Envoyer » : le lien ne fait plus que le remettre.
      expect(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' })).toBeInTheDocument()
      await user.click(within(livraison).getByRole('button', { name: 'Faire signer par WhatsApp' }))
      expect(documentsApiMock.whatsappActe).toHaveBeenCalledWith(d.actes[1].id, 'fr')
    })

    it('demande le lien dans la langue choisie pour les documents', async () => {
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      await user.click(screen.getByRole('button', { name: 'العربية' }))
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      expect(documentsApiMock.whatsappActe).toHaveBeenCalledWith(dossier().actes[0].id, 'ar')
    })

    it('client sans numéro : le refus du serveur s’affiche sur l’acte, rien ne s’ouvre', async () => {
      documentsApiMock.whatsappActe.mockRejectedValue(refus('exemple_409_sans_telephone'))
      const user = userEvent.setup()
      monter()
      await screen.findByText("Contrat d'installation")
      await user.click(within(carte("Contrat d'installation")).getByRole('button', { name: 'Envoyer par WhatsApp' }))
      const alerte = await within(carte("Contrat d'installation")).findByRole('alert')
      expect(alerte).toHaveTextContent(exempleContrat('documents', 'acte_contractuel', 'exemple_409_sans_telephone').detail)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(ouvrir).not.toHaveBeenCalled()
    })
  })

  it('D-CHL5-18 — technicien : livraison et réception « Version sans montant » avec les gestes servis ; contrat et quitus fermés', async () => {
    const d = dossier('exemple_technicien')
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText("Contrat d'installation")
    // ACHT1446 (rejeu lot 2 R7) — une seule carte de livraison (deux variantes servies sous le même titre) + la réception.
    expect(screen.getAllByText('Version sans montant')).toHaveLength(2)
    expect(within(carte('Réception des travaux')).getByRole('button', { name: 'Faire signer par WhatsApp' })).toBeInTheDocument()
    expect(within(carte('Réception des travaux')).getByRole('button', { name: 'Aperçu (PDF)' })).toBeInTheDocument()
    expect(within(carte('Réception des travaux')).queryByRole('button', { name: 'Modifier' })).toBeNull()
    for (const titre of ["Contrat d'installation", 'Quitus et certificat de garantie']) {
      expect(within(carte(titre)).queryAllByRole('button')).toHaveLength(0)
      expect(within(carte(titre)).getByText(/Ce document porte des montants/)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Émettre cet acte' })).toBeInTheDocument()
    expect(screen.queryByText(/DH|à préciser/)).toBeNull()
  })

  it('D-CHL5-18 — prochaine action sur le contrat : « Le contrat est suivi par le bureau. »', async () => {
    const d = dossier('exemple_technicien')
    d.prochaine_action = { acte_id: d.actes[0].id, type: d.actes[0].type, libelle: 'Faire signer le contrat' }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    expect(await screen.findByText('Le contrat est suivi par le bureau.')).toBeInTheDocument()
    // ACHT1446 (rejeu lot 2 R7) — une seule carte de livraison (deux variantes servies sous le même titre) + la réception.
    expect(screen.getAllByText('Version sans montant')).toHaveLength(2)
  })

  it('quitus émis puis rouvert : la carte dit qu’il est redevenu brouillon, avec la raison servie, et n’offre pas « Émettre »', async () => {
    const d = dossier()
    const quitus = d.actes.find((a) => a.type === 'cloture_garanties')
    Object.assign(quitus, { statut: 'brouillon', version: 2, peut_emettre: false, peut_signer: false, ecarte: false,
      avertissements: ["Le prix n'est pas réglé en totalité : 11 040,00 DH restent dus. Le quitus ne peut pas être émis."] })
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    await screen.findByText("Contrat d'installation")
    const c = within(carte(quitus.titre))
    expect(c.getByText('La version 1 avait été émise ; elle ne vaut plus : ce document est redevenu un brouillon.')).toBeInTheDocument()
    expect(c.getByText(/11 040,00 DH restent dus\. Le quitus ne peut pas être émis\./)).toBeInTheDocument()
    expect(c.queryByRole('button', { name: 'Émettre' })).toBeNull()
    expect(screen.getAllByText(/redevenu un brouillon/)).toHaveLength(1)
  })

  it('contrat signé que la vente dément : l’avenant est la prochaine action, sa raison sur la carte, aucun faux geste', async () => {
    const d = dossier()
    const contrat = d.actes[0]
    Object.assign(contrat, { statut: 'signe', version: 1, peut_emettre: false, peut_signer: false,
      avertissements: ['Le prix a changé depuis la signature de cet acte : faites signer un avenant.'] })
    d.prochaine_action = { acte_id: contrat.id, type: contrat.type, libelle: 'Faire signer un avenant au contrat' }
    documentsApiMock.dossierContrats.mockResolvedValue({ data: d })
    monter()
    expect(await screen.findByText(/Faire signer un avenant au contrat/)).toBeInTheDocument()
    expect(within(carte(contrat.titre)).getByText(/faites signer un avenant\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Émettre cet acte|Faire signer sur place/ })).toBeNull()
  })
})
