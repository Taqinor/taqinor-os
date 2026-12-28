import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { documentContrat, exempleContrat, fichierContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { readFileSync } from 'node:fs'
import { dateHeureMaroc } from '../../../lib/format'
import { join } from 'node:path'

/* CALX320 — le panneau « Documents » lit l'inventaire `documents/` (CALX291/321/322), distinct de `sorties/` (voir
   `PanneauDocuments.jsx`). PACT10/PACT13 — aucune charge utile retapée ici : les payloads viennent du document committé
   `contract_samples/calepinage_documents.json`, le même que `apps/calepinage/tests/test_calx291_contrat_documents.py`
   affirme (un mock écrit à la main serait une deuxième source de vérité). */

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      documents: vi.fn(),
      telechargerDocument: vi.fn(),
      exporterConception: vi.fn(),
      importerConception: vi.fn(),
      deposerImageDocument: vi.fn(), // CALX302
      remettreDocument: vi.fn(), // ACAL223
      sorties: vi.fn(), // ACAL228
      telechargerSortie: vi.fn(), // ACAL228
      composerPackTechnique: vi.fn(), // ACAL228
      declencherDocument: vi.fn(), // ACAL223
      apercuDocument: vi.fn(), // ACAL223
      pretAEnvoyer: vi.fn(), // ACAL1193
      explications: vi.fn(() => Promise.resolve({ data: { entrees: [] } })), // ACAL1193
      sldPdf: vi.fn(), // ACAL1723
      schemaUnifilaire: vi.fn(() => Promise.resolve({ data: { svg: null } })), // P93-04
      resultat: vi.fn(() => Promise.resolve({ data: null })), // ACAL1721 c2b — l'affectation publiée que lit le DXF
    },
  },
}))
vi.mock('../../../utils/downloadBlob', () => ({
  downloadBlob: vi.fn(),
  // Reprend la RÈGLE du vrai helper (lire `Content-Disposition`, jamais un
  // nom inventé) — assez fidèle pour prouver que le nom AFFICHÉ est bien
  // celui posé par le serveur, jamais un nom écrit en dur côté écran.
  filenameFromResponse: vi.fn((res, repli) => {
    const cd = res?.headers?.['content-disposition'] || ''
    return /filename="([^"]+)"/.exec(cd)?.[1] || `${repli}.bin`
  }),
}))

// ACAL1726 — pdfjs n'est pas chargé en test : la première page du PDF est une image servie par ce double.
// ACAL878 — le registre des explications est lu UNE fois par page (promesse de module) : un test peut imposer
// le sien ; sinon, le vrai crochet.
const registre = vi.hoisted(() => ({ force: null }))
vi.mock('../commun/useExplications', async (original) => {
  const vrai = await original()
  return { ...vrai, default: () => { const lu = vrai.default(); return registre.force ?? lu } }
})
vi.mock('./premierePagePdf', () => ({ default: vi.fn(() => Promise.resolve('data:image/png;base64,AAAA')) }))

import calepinageApi from '../../../api/calepinageApi'
import { downloadBlob, filenameFromResponse } from '../../../utils/downloadBlob'
import { ONGLETS } from '../atelier/onglets'
import { annoncerDevisGenere } from '../atelier/contexteAtelier'
import { OPTIONS_TELECHARGEMENT } from './telechargement'
import DocumentsExpert, { PanneauDocuments } from './PanneauDocuments'
import EtapeDocuments from './EtapeDocuments'
import PretAEnvoyer from '../commun/PretAEnvoyer'

const APP = 'calepinage'
const NOM = 'calepinage_documents'

// ACAL2174 — les états servis de la préparation du rapport, lus dans le même échantillon que le serveur.
const preparation = () => documentContrat(APP, 'rapport_etude').preparation
const reponseEnCours = () => ({ status: preparation().en_cours.statut, data: new Blob([JSON.stringify(preparation().en_cours.corps)]), headers: {} })
const documentDe = (variante, code) => exempleContrat(APP, NOM, variante).documents.find((d) => d.code === code)

const servirInventaire = (variante = 'exemple') => calepinageApi.calepinages.documents.mockResolvedValue(reponseContrat(APP, NOM, variante))

const rendre = (calepinageId = 1) => render(<MemoryRouter><PanneauDocuments calepinageId={calepinageId} /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PanneauDocuments — bascule sur `documents/` (CALX320)', () => {
  it('le contrat committé porte bien les DIX documents du lot 6', () => {
    const codes = exempleContrat(APP, NOM, 'exemple').documents.map((d) => d.code)
    expect(codes).toHaveLength(10)
    expect(codes).toEqual(['rapport_etude', 'rapport_ombrage', 'export_projet_json', 'plan_cablage', 'manuel_proprietaire',
      'document_asbuilt', 'dossier_fin_chantier', 'diagramme_pertes', 'presentation_compacte', 'pertes_en_postes'])
  })

  it('10 documents servis ⇒ 10 lignes, rien de plus', async () => {
    servirInventaire('exemple')

    rendre()

    await screen.findByTestId('cal-doc-sortie-rapport_etude')
    for (const code of exempleContrat(APP, NOM, 'exemple').documents.map((d) => d.code)) {
      expect(screen.getByTestId(`cal-doc-sortie-${code}`)).toBeTruthy()
    }
    // Les anciens codes de `sorties/` (CALX19-24) n'ont plus AUCUNE carte ici.
    expect(screen.queryByTestId('cal-doc-sortie-planche_pdf')).toBeNull()
    expect(screen.queryByTestId('cal-doc-sortie-pack_technique')).toBeNull()
  })

  it('un seul onglet `documents` est inscrit au registre', () => expect(ONGLETS.filter((o) => o.cle === 'documents')).toHaveLength(1))

  it('un document DISPONIBLE : bouton actif, aucun motif ni manque affichés', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValueOnce(reponseContrat(APP, 'calepinage_resultat', 'exemple_ecart_devis'))
    servirInventaire('exemple') // rapport_etude disponible=true ici

    rendre()

    const bouton = await screen.findByTestId('cal-docs-telecharger-rapport_etude')
    expect(bouton).toBeEnabled()
    expect(screen.queryByTestId('cal-docs-motif-rapport_etude')).toBeNull()
    expect(screen.queryByTestId('cal-doc-manque-rapport_etude')).toBeNull()
    expect(screen.getByTestId('cal-doc-sortie-rapport_etude')).toHaveTextContent('Pour le client') // DOC-PUBLIC
    await act(async () => {}) // DOC-DEVIS-ENVOYE-2 — le devis LIÉ est déjà dit par la coque : pas de doublon ici
    expect(screen.queryByText(/DEV-202610-0042/)).toBeNull()
  })

  it('sans conception (exemple_vide) : les DIX boutons sont inactifs, motif ET manque lisibles', async () => {
    servirInventaire('exemple_vide')

    rendre(2) // exemple_vide::calepinage = 2

    const bouton = await screen.findByTestId('cal-docs-telecharger-rapport_etude')
    expect(bouton).toBeDisabled()

    const attendu = documentDe('exemple_vide', 'rapport_etude')
    expect(screen.getByTestId('cal-docs-motif-rapport_etude'))
      .toHaveTextContent(attendu.motif_indisponible)
    expect(screen.getByTestId('cal-doc-manque-item-rapport_etude-roof_layout'))
      .toHaveTextContent(attendu.manque[0].libelle)
    expect(screen.getByTestId('cal-doc-manque-item-rapport_etude-roof_layout'))
      .toHaveTextContent(attendu.manque[0].ou_saisir)

    // Les DIX sont indisponibles ici ; celui de `rapport_etude` est sur sa carte.
    for (const code of exempleContrat(APP, NOM, 'exemple_vide').documents.map((d) => d.code).filter((c) => c !== 'rapport_etude')) {
      expect(screen.getByTestId(`cal-doc-bouton-${code}`)).toBeDisabled()
    }
  })

  it('ACAL942 — conception sans calcul (exemple_sans_calcul) : motif « il manque le calcul », geste nommé', async () => {
    servirInventaire('exemple_sans_calcul')

    rendre(2)

    const bouton = await screen.findByTestId('cal-docs-telecharger-rapport_etude')
    expect(bouton).toBeDisabled()
    const attendu = documentDe('exemple_sans_calcul', 'rapport_etude')
    expect(screen.getByTestId('cal-docs-motif-rapport_etude'))
      .toHaveTextContent('Conception enregistrée — il manque le calcul')
    expect(screen.getByTestId('cal-doc-manque-item-rapport_etude-resultat'))
      .toHaveTextContent(attendu.manque[0].ou_saisir)
  })

  it('« ou_saisir » devient un LIEN vers l’onglet que NOMME le serveur (`manque[].onglet`, ACAL14)', async () => {
    servirInventaire('exemple') // dossier_fin_chantier : pieces → onglet « documents »

    rendre()

    const manque = documentDe('exemple', 'dossier_fin_chantier').manque
      .find((m) => m.champ === 'pieces')
    expect(manque.onglet).toBe('documents')
    const lien = await screen.findByTestId('cal-doc-manque-lien-dossier_fin_chantier-pieces')
    expect(lien).toHaveAttribute('href', `/calepinage/1?onglet=${manque.onglet}`)
    expect(lien).toHaveTextContent(manque.ou_saisir)
  })

  it('l’onglet du lien est CELUI du contrat, jamais retrouvé dans la phrase : plan_cablage → « affectation »', async () => {
    servirInventaire('exemple')

    rendre()

    const manque = documentDe('exemple', 'plan_cablage').manque
      .find((m) => m.champ === 'electrique.chainage')
    expect(manque.onglet).toBe('affectation')
    const lien = await screen.findByTestId('cal-doc-manque-lien-plan_cablage-electrique.chainage')
    expect(lien).toHaveAttribute('href', '/calepinage/1?onglet=affectation')
  })

  it('un « manque » dont `onglet` vaut null (geste dans l’atelier 3D / Réglages) reste un texte SIMPLE, jamais un lien', async () => {
    servirInventaire('exemple')

    rendre()

    await screen.findByTestId('cal-doc-sortie-rapport_ombrage')
    const manque = documentDe('exemple', 'rapport_ombrage').manque[0]
    expect(manque.onglet).toBeNull()
    expect(screen.queryByTestId(`cal-doc-manque-lien-rapport_ombrage-${manque.champ}`)).toBeNull()
    // Le texte NOMMÉ (celui du contrat, jamais retapé ici) reste lisible
    // malgré l'absence de lien.
    expect(screen.getByTestId(`cal-doc-manque-item-rapport_ombrage-${manque.champ}`))
      .toHaveTextContent(manque.ou_saisir)
  })

  it('l’empreinte de la conception (layout_hash) s’affiche en tête de panneau', async () => {
    servirInventaire('exemple')

    rendre()

    const empreinte = await screen.findByTestId('cal-doc-empreinte')
    const attendu = exempleContrat(APP, NOM, 'exemple').layout_hash.slice(0, 12)
    expect(empreinte).toHaveTextContent(attendu)
  })

  it('sans conception (exemple_vide) : aucune empreinte affichée (layout_hash null)', async () => {
    servirInventaire('exemple_vide')

    rendre(2)

    await screen.findByTestId('cal-doc-sortie-rapport_etude')
    expect(screen.queryByTestId('cal-doc-empreinte')).toBeNull()
  })

  it('clic sur « Télécharger » : télécharge via l’endpoint du serveur, nommé par le serveur', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({
      data: new Blob(['%PDF-1.4']),
      headers: { 'content-disposition': 'attachment; filename="rapport-etude-1.pdf"' },
    })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))

    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    // ACAL223 : une carte à deux langues transmet `{langue}` (défaut = data.langue).
    expect(calepinageApi.calepinages.telechargerDocument)
      .toHaveBeenCalledWith(documentDe('exemple', 'rapport_etude').endpoint, { langue: 'fr' },
        expect.objectContaining({ timeout: 120000 }))
    expect(filenameFromResponse).toHaveBeenCalled()
    expect(downloadBlob.mock.calls[0][1]).toBe('rapport-etude-1.pdf')
  })

  it('deux pièces lancées l’une après l’autre : la réponse de la première est livrée avec son nom, et celle de la seconde aussi', async () => {
    servirInventaire('exemple')
    const reponse = (nom) => ({
      data: new Blob(['%PDF']), headers: { 'content-disposition': `attachment; filename="${nom}"` } })
    let finRapport
    let finManuel
    calepinageApi.calepinages.telechargerDocument
      .mockImplementationOnce(() => new Promise((resoudre) => { finRapport = resoudre }))
      .mockImplementationOnce(() => new Promise((resoudre) => { finManuel = resoudre }))
    rendre()
    fireEvent.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))
    fireEvent.click(screen.getByTestId('cal-doc-bouton-manuel_proprietaire'))
    expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledTimes(2)
    await act(async () => { finRapport(reponse('rapport.pdf')) })
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'rapport.pdf')
    // la roue du manuel tourne encore : celle du rapport seule s'est arrêtée
    expect(screen.getByTestId('cal-docs-telecharger-rapport_etude')).not.toBeDisabled()
    expect(screen.getByTestId('cal-doc-bouton-manuel_proprietaire')).toBeDisabled()
    await act(async () => { finManuel(reponse('manuel.pdf')) })
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'manuel.pdf')
    expect(downloadBlob).toHaveBeenCalledTimes(2)
  })

  it('refus serveur au téléchargement : le motif s’affiche SOUS la carte concernée, jamais en tête', async () => {
    servirInventaire('exemple')
    const corpsErreur = { resultat: 'Aucun résultat de moteur enregistré.' }
    calepinageApi.calepinages.telechargerDocument.mockRejectedValue({
      response: { status: 400, data: new Blob([JSON.stringify(corpsErreur)], { type: 'application/json' }) },
    })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))

    const carte = screen.getByTestId('cal-docs-telecharger-rapport_etude').closest('article')
    await waitFor(() => {
      expect(carte.querySelector('[data-testid="cal-docs-erreurs"]'))
        .toHaveTextContent('Aucun résultat de moteur enregistré.')
    })
    expect(screen.queryByTestId('cal-doc-erreur')).toBeNull() // pas de bandeau de tête
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('l’enveloppe `error` du handler global n’est jamais rendue (« [object Object] »)', async () => {
    servirInventaire('exemple')
    const motif = 'La conception vendue a changé : rien n’est rendu.'
    const corpsErreur = {
      calepinage: [motif],
      error: { code: 'conflict', message: motif, fields: {}, request_id: 'r-1' },
    }
    calepinageApi.calepinages.telechargerDocument.mockRejectedValue({
      response: { status: 409, data: new Blob([JSON.stringify(corpsErreur)], { type: 'application/json' }) },
    })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))

    const carte = screen.getByTestId('cal-docs-telecharger-rapport_etude').closest('article')
    await waitFor(() => {
      expect(carte.querySelector('[data-testid="cal-docs-erreurs"]')).toHaveTextContent(motif)
    })
    const erreurs = carte.querySelector('[data-testid="cal-docs-erreurs"]')
    expect(erreurs).not.toHaveTextContent('[object Object]')
    expect(erreurs.querySelectorAll('li')).toHaveLength(1)
  })

  it('Lot 22 — un refus à champ nommé montre le texte seul, jamais la clé du serveur', async () => {
    servirInventaire('exemple')
    const motif = 'Dessinez d’abord le toit.'
    calepinageApi.calepinages.telechargerDocument.mockRejectedValue({
      response: { status: 400, data: new Blob([JSON.stringify({ roof_layout: [motif] })], { type: 'application/json' }) },
    })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))

    const carte = screen.getByTestId('cal-docs-telecharger-rapport_etude').closest('article')
    const erreurs = await waitFor(() => {
      const bloc = carte.querySelector('[data-testid="cal-docs-erreurs"]')
      expect(bloc).toHaveTextContent(motif)
      return bloc
    })
    expect(erreurs.textContent).not.toMatch(/roof_layout/)
    expect(erreurs.querySelector('strong')).toBeNull()
  })
})

describe('PanneauDocuments — versions (CALX322/CALX320)', () => {
  it('un document à UNE version affiche « Dernière version » et son téléchargement', async () => {
    servirInventaire('exemple') // rapport_etude porte UNE version dans le contrat

    rendre()

    const version = documentDe('exemple', 'rapport_etude').versions[0]
    const ligne = await screen.findByTestId(`cal-doc-version-rapport_etude-${version.numero}`)
    expect(ligne).toHaveTextContent('Dernière version')
    expect(ligne).toHaveTextContent(`v${version.numero}`)
    expect(screen.getByTestId(`cal-doc-version-telecharger-rapport_etude-${version.numero}`))
      .toHaveAttribute('href', `/api/django/records/attachments/${version.attachment}/download/`)
  })

  it('un document à DEUX versions offre les DEUX téléchargements', async () => {
    // PACT10 : la charge de BASE vient du contrat committé (clonée) — SEULE
    // la cardinalité de `versions[]` est étendue ici, avec la MÊME forme que
    // la version 1 déjà publiée (même précédent que
    // `PanneauProduction.test.jsx` qui compose deux variantes du contrat).
    const exemple = JSON.parse(JSON.stringify(exempleContrat(APP, NOM, 'exemple')))
    const rapport = exemple.documents.find((d) => d.code === 'rapport_etude')
    const version1 = rapport.versions[0]
    rapport.versions = [
      { ...version1, numero: 2, produit_le: '2026-09-20T09:00:00Z', attachment: 777 },
      version1,
    ]
    calepinageApi.calepinages.documents.mockResolvedValue({ data: exemple })

    rendre()

    const derniere = await screen.findByTestId('cal-doc-version-rapport_etude-2')
    expect(derniere).toHaveTextContent('Dernière version')
    const anterieure = screen.getByTestId('cal-doc-version-rapport_etude-1')
    expect(anterieure).toHaveTextContent('Version antérieure')
    expect(screen.getByTestId('cal-doc-version-telecharger-rapport_etude-2'))
      .toHaveAttribute('href', '/api/django/records/attachments/777/download/')
    expect(screen.getByTestId('cal-doc-version-telecharger-rapport_etude-1'))
      .toHaveAttribute('href', `/api/django/records/attachments/${version1.attachment}/download/`)
  })

  it('aucune version produite : rien ne s’affiche sous la carte', async () => {
    servirInventaire('exemple_vide')

    rendre(2)

    await screen.findByTestId('cal-doc-sortie-rapport_etude')
    expect(screen.queryByTestId('cal-doc-versions-rapport_etude')).toBeNull()
  })
})

describe('PanneauDocuments — images jointes (CALX302/CALX320)', () => {
  it('les images DÉJÀ déposées (contrat `images[]`) sont visibles, avec leur téléchargement', async () => {
    servirInventaire('exemple') // exemple::images = [{genre: 'ombrage', attachment: 512, ...}]

    rendre()

    const image = exempleContrat(APP, NOM, 'exemple').images[0]
    const item = await screen.findByTestId(`cal-doc-image-${image.genre}-${image.attachment}`)
    expect(item).toHaveTextContent('chaleur')
    expect(item.querySelector('a')).toHaveAttribute(
      'href', `/api/django/records/attachments/${image.attachment}/download/`,
    )
  })

  it('aucune image déposée (exemple_vide) : rien ne s’affiche', async () => {
    servirInventaire('exemple_vide')

    rendre(2)

    await screen.findByTestId('cal-doc-sortie-rapport_etude')
    expect(screen.queryByTestId('cal-doc-images-jointes')).toBeNull()
  })
})

describe('PanneauDocuments — joindre la carte de chaleur (CALX302)', () => {
  const rendreAvecBuilder = (builderApi, calepinageId = 1) => render(
    <MemoryRouter><PanneauDocuments calepinageId={calepinageId} builderApi={builderApi} /></MemoryRouter>,
  )

  it('sans builderApi, le bouton est désactivé et le dit', async () => {
    servirInventaire('exemple')

    rendreAvecBuilder(null)

    expect(await screen.findByTestId('cal-doc-bouton-joindre-ombrage')).toBeDisabled()
    expect(screen.getByTestId('cal-doc-images-outil-absent')).toBeInTheDocument()
  })

  it('clic → renderCarteAccesHd(2) puis dépôt genre « ombrage », confirmation affichée', async () => {
    servirInventaire('exemple')
    const blob = new Blob(['png-simule'], { type: 'image/png' })
    const renderCarteAccesHd = vi.fn().mockResolvedValue({ blob, width: 800, height: 600, scale: 2 })
    calepinageApi.calepinages.deposerImageDocument.mockResolvedValue({
      data: { ok: true, genre: 'ombrage', attachment: 512, depose_le: '2026-09-23T10:00:00Z' },
    })
    const utilisateur = userEvent.setup()

    rendreAvecBuilder({ renderCarteAccesHd })
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-joindre-ombrage'))

    // L62A-G1-03 — l'heure se lit en heure locale (dateHeureMaroc, comme la liste dessous), jamais l'ISO brut du serveur.
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-images-confirmation'))
        .toHaveTextContent(`Carte de chaleur jointe (${dateHeureMaroc('2026-09-23T10:00:00Z')}).`)
    })
    expect(screen.getByTestId('cal-doc-images-confirmation')).not.toHaveTextContent('T10:00:00Z')
    expect(renderCarteAccesHd).toHaveBeenCalledWith(2)
    expect(calepinageApi.calepinages.deposerImageDocument).toHaveBeenCalledWith(
      1, { genre: 'ombrage', fichier: expect.stringContaining('data:') },
    )
  })

  it('un refus serveur (champ nommé) s’affiche SOUS la carte, jamais en tête de panneau', async () => {
    servirInventaire('exemple')
    const blob = new Blob(['png-simule'], { type: 'image/png' })
    const renderCarteAccesHd = vi.fn().mockResolvedValue({ blob, width: 800, height: 600, scale: 2 })
    calepinageApi.calepinages.deposerImageDocument.mockRejectedValue({
      response: { status: 400, data: { genre: 'Genre d’image inconnu : « ombrage ».' } },
    })
    const utilisateur = userEvent.setup()

    rendreAvecBuilder({ renderCarteAccesHd })
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-joindre-ombrage'))

    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-images')).toHaveTextContent('Genre d’image inconnu')
    })
    expect(screen.queryByTestId('cal-doc-images-confirmation')).toBeNull()
  })

  it('ACAL726 — sans ombre saisie : le motif est servi et rien n’est déposé', async () => {
    servirInventaire('exemple')
    const renderCarteAccesHd = vi.fn().mockResolvedValue(null)
    const utilisateur = userEvent.setup()

    rendreAvecBuilder({ renderCarteAccesHd })
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-joindre-ombrage'))

    // R52 — « panneaux posés, pas d'ombre » : le refus nomme la vraie cause (aucune ombre ni obstacle saisi) et le geste
    // qui la lève, et ne dit plus « posez les panneaux » à qui les a déjà posés ; le cas « aucun panneau » reste dit, en parenthèse.
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-images')).toHaveTextContent('Aucune ombre ni aucun obstacle n’est saisi : la carte de chaleur n’a rien à teinter. Dans l’étape « Toit », ajoutez-en un avec sa hauteur, puis joignez la carte. (Elle reste aussi vide tant qu’aucun panneau n’est posé.)')
    })
    expect(screen.getByTestId('cal-doc-images')).not.toHaveTextContent('et posez les panneaux')
    expect(calepinageApi.calepinages.deposerImageDocument).not.toHaveBeenCalled()
  })

  it('ACAL1621 — jamais la vue 3D ordinaire sous le nom de carte de chaleur : sans rendu teinté, rien n’est déposé', async () => {
    servirInventaire('exemple')
    const blob = new Blob(['png-simule'], { type: 'image/png' })
    const renderImageHd = vi.fn().mockResolvedValue({ blob, width: 800, height: 600, scale: 2 })
    const utilisateur = userEvent.setup()

    rendreAvecBuilder({ renderImageHd })
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-joindre-ombrage'))

    expect(await screen.findByTestId('cal-doc-images')).toHaveTextContent('Outil non prêt')
    expect(renderImageHd).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.deposerImageDocument).not.toHaveBeenCalled()
  })
})

describe('PanneauDocuments — contrat documents v2 (ACAL223)', () => {
  it('envoie la langue choisie en params au telechargement et a la remise', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    calepinageApi.calepinages.remettreDocument.mockResolvedValue({ data: { numero: 3 } })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.selectOptions(await screen.findByTestId('cal-doc-langue-rapport_etude'), 'en')
    await utilisateur.click(screen.getByTestId('cal-docs-telecharger-rapport_etude'))
    await waitFor(() => expect(calepinageApi.calepinages.telechargerDocument)
      .toHaveBeenCalledWith(documentDe('exemple', 'rapport_etude').endpoint, { langue: 'en' },
        expect.objectContaining({ timeout: 120000 })))
    await utilisateur.click(await screen.findByTestId('cal-doc-remettre-rapport_etude'))
    await waitFor(() => expect(calepinageApi.calepinages.remettreDocument)
      .toHaveBeenCalledWith(1, { code: 'rapport_etude', langue: 'en' }, OPTIONS_TELECHARGEMENT))
  })

  it('appelle POST pour une carte methode POST et affiche les signalements', async () => {
    servirInventaire('exemple')
    const doc = documentDe('exemple', 'dossier_fin_chantier')
    // Le contrat sert ce document indisponible : on le rend disponible en
    // gardant TOUTE sa forme (methode, endpoint) — jamais un payload à la main.
    calepinageApi.calepinages.documents.mockResolvedValue({
      data: {
        ...exempleContrat(APP, NOM, 'exemple'),
        documents: [{ ...doc, disponible: true, manque: [], motif_indisponible: null }],
      },
    })
    calepinageApi.calepinages.declencherDocument.mockRejectedValueOnce({ code: 'ECONNABORTED' })
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' }).mockRejectedValueOnce({ response: { status: 500, data: '<h1>Server Error</h1>' } })
      .mockResolvedValue({ data: {
        document: 9, nom: 'Dossier de fin de chantier', pieces: [{ code: 'plan_pose', libelle: 'Plan de pose', pages: 2 }],
        pages_attendues: 2, signalements: ['Recette IEC 62446-1 : à fournir par le chantier.'] } })
    const utilisateur = userEvent.setup()
    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-dossier_fin_chantier'))
    expect(await screen.findByTestId('cal-doc-erreurs')).toHaveTextContent('n’a pas pu être composé à temps')
    for (const phrase of [/connexion interrompue/i, /le serveur n’a pas pu composer ce document/i]) { // DOC-ECHEC-2 : en clair, avec le geste de reprise
      await utilisateur.click(screen.getByRole('button', { name: 'Réessayer' }))
      await waitFor(() => expect(screen.getByTestId('cal-doc-erreurs')).toHaveTextContent(phrase))
    }
    await utilisateur.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByTestId('cal-doc-post-signalements'))
      .toHaveTextContent('Recette IEC 62446-1')
    expect(calepinageApi.calepinages.declencherDocument).toHaveBeenCalledWith(doc.endpoint, undefined, { timeout: 120000, suppressErrorToast: true })
    expect(calepinageApi.calepinages.telechargerDocument).not.toHaveBeenCalled()
    expect(screen.getByTestId('cal-doc-post-lien-ged')).toHaveAttribute('href', '/ged')
  })

  it('ACAL878 — chaque pièce du dossier composé, avec ses pages, porte son « ? » (phrase du registre)', async () => {
    const entrees = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    registre.force = entrees
    onTestFinished(() => { registre.force = null })
    servirInventaire('exemple')
    const doc = documentDe('exemple', 'dossier_fin_chantier')
    calepinageApi.calepinages.documents.mockResolvedValue({
      data: {
        ...exempleContrat(APP, NOM, 'exemple'),
        documents: [{ ...doc, disponible: true, manque: [], motif_indisponible: null }],
      },
    })
    calepinageApi.calepinages.declencherDocument.mockResolvedValue({
      data: {
        document: 9, nom: 'Dossier de fin de chantier',
        pieces: [
          { code: 'plan_pose', libelle: 'Plan de pose', pages: 2 },
          { code: 'planche', libelle: 'Planche', pages: 1 },
        ],
        pages_attendues: 3, signalements: [],
      },
    })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-dossier_fin_chantier'))

    const lignes = [...(await screen.findByTestId('cal-doc-post-pieces')).querySelectorAll('li')]
    expect(lignes).toHaveLength(2)
    for (const li of lignes) {
      expect(li.querySelector('[data-grandeur="documents.pages"]')).not.toBeNull()
    }
    fireEvent.click(lignes[0].querySelector('[data-grandeur="documents.pages"]'))
    expect(await screen.findByText(/Le nombre de pages de cette pièce dans le dossier composé/)).toBeInTheDocument()
  })

  it('Remettre appelle remettreDocument puis recharge les versions', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.remettreDocument.mockResolvedValue({ data: { numero: 3 } })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-remettre-rapport_etude'))

    await waitFor(() => expect(calepinageApi.calepinages.documents).toHaveBeenCalledTimes(2))
    expect(calepinageApi.calepinages.remettreDocument)
      .toHaveBeenCalledWith(1, { code: 'rapport_etude', langue: 'fr' }, OPTIONS_TELECHARGEMENT)
  })

  // L62A-G2-03 — la remise rend le rapport (≈ 17 à 34 s) : elle part avec le délai des téléchargements (120 s), jamais
  // la coupure générale de 20 s qui affichait « Le serveur est resté injoignable » pour une remise faite ; pendant
  // l'attente, l'écran dit qu'elle est en cours.
  it('Remettre : délai des téléchargements et « en cours » dit à l’écran pendant l’attente (L62A-G2-03)', async () => {
    servirInventaire('exemple')
    let finir
    calepinageApi.calepinages.remettreDocument.mockReturnValue(new Promise((r) => { finir = r }))
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-remettre-rapport_etude'))
    expect(calepinageApi.calepinages.remettreDocument.mock.calls[0][2]).toEqual(OPTIONS_TELECHARGEMENT)
    expect(await screen.findByTestId('cal-doc-remise-retour-rapport_etude'))
      .toHaveTextContent('Remise en cours')
    expect(screen.queryByText('Le serveur est resté injoignable.')).toBeNull()
    await act(async () => { finir({ data: { numero: 1 } }) })
    await waitFor(() => expect(screen.getByTestId('cal-doc-remise-retour-rapport_etude'))
      .toHaveTextContent('Document remis : v1 est enregistrée.'))
  })

  it('Remettre dit à l’écran la version créée, puis « déjà remise » au second clic', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.remettreDocument
      .mockResolvedValueOnce({ data: documentContrat(APP, NOM).remise.exemple })
      .mockResolvedValueOnce({ data: documentContrat(APP, NOM).remise.exemple_deja_remise_200 })
    const utilisateur = userEvent.setup()

    rendre()
    const bouton = await screen.findByTestId('cal-doc-remettre-rapport_etude')
    await utilisateur.click(bouton)
    expect(await screen.findByTestId('cal-doc-remise-retour-rapport_etude'))
      .toHaveTextContent('Document remis : v3 est enregistrée. Version du 04/10/2026 09:00.') // DOC-VERSIONS-PLAN

    await utilisateur.click(screen.getByTestId('cal-doc-remettre-rapport_etude'))
    await waitFor(() => expect(screen.getByTestId('cal-doc-remise-retour-rapport_etude'))
      .toHaveTextContent('Déjà remise : ce document est identique à v3'))
  })

  it('lien d’onglet par clé manque[].onglet, texte simple quand null', async () => {
    servirInventaire('exemple')
    rendre()
    const lien = await screen.findByTestId('cal-doc-manque-lien-plan_cablage-electrique.chainage')
    expect(lien.getAttribute('href')).toContain('affectation')
    expect(screen.queryByTestId('cal-doc-manque-lien-rapport_ombrage-roof_layout.zones[].geometry.solarAccess.values'))
      .toBeNull()
  })

  it('carte francais seulement affiche la mention, sans selecteur', async () => {
    servirInventaire('exemple')
    rendre()
    expect(await screen.findByTestId('cal-doc-langue-fr-seul-manuel_proprietaire'))
      .toHaveTextContent('Ce document n’existe qu’en français')
    expect(screen.queryByTestId('cal-doc-langue-manuel_proprietaire')).toBeNull()
    expect(screen.getByTestId('cal-doc-langue-rapport_etude')).toBeInTheDocument()
  })

  it('Apercu appelle apercu-document avec code et langue', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.apercuDocument.mockResolvedValue({ data: '<html></html>' })
    const creer = vi.fn(() => 'blob:apercu')
    const ouvrir = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: creer }))
    const fenetre = vi.spyOn(window, 'open').mockImplementation(ouvrir)
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(within(await screen.findByTestId('cal-docs-liste')).getByRole('button', { name: 'Rapport d’étude' }))
    await utilisateur.click(await screen.findByTestId('cal-docs-apercu-rapport_etude'))

    await waitFor(() => expect(ouvrir).toHaveBeenCalled())
    expect(calepinageApi.calepinages.apercuDocument)
      .toHaveBeenCalledWith(1, 'rapport_etude', { langue: 'fr' }, OPTIONS_TELECHARGEMENT)
    fenetre.mockRestore()
    vi.unstubAllGlobals()
  })

  it('la carte plan_cablage propose le DXF', async () => {
    servirInventaire('exemple')
    const doc = documentDe('exemple', 'plan_cablage')
    calepinageApi.calepinages.documents.mockResolvedValue({
      data: {
        ...exempleContrat(APP, NOM, 'exemple'),
        documents: [{ ...doc, disponible: true, manque: [], motif_indisponible: null }],
      },
    })
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: new Blob(['0']), headers: {} })
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-autre-format-plan_cablage-dxf'))

    await waitFor(() => expect(calepinageApi.calepinages.telechargerDocument)
      .toHaveBeenCalledWith(doc.autres_formats[0].endpoint, undefined,
        expect.objectContaining({ timeout: 120000 })))
  })

  it("ACAL769 : un dépassement de délai dit quoi faire sur la carte, sans toast ; l'attente est annoncée", async () => {
    servirInventaire('exemple')
    let rejeter
    calepinageApi.calepinages.telechargerDocument.mockReturnValue(
      new Promise((_ok, ko) => { rejeter = ko }))
    const utilisateur = userEvent.setup()

    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))
    expect(await screen.findByTestId('cal-docs-attente')).toHaveTextContent("jusqu'à 2 minutes. Écoulé : 0 s") // DOC-ATTENTE
    expect(calepinageApi.calepinages.telechargerDocument.mock.calls[0][2])
      .toEqual({ timeout: 120000, suppressErrorToast: true })
    rejeter({ code: 'ECONNABORTED' })

    const carte = screen.getByTestId('cal-docs-telecharger-rapport_etude').closest('article')
    await waitFor(() => {
      expect(within(carte).getByTestId('cal-docs-erreurs'))
        .toHaveTextContent("Le serveur n'a pas fini de préparer ce document en 2 minutes")
    })
    expect(within(carte).getByTestId('cal-docs-erreurs')).not.toHaveTextContent('injoignable')
  })

  it.each([
    ['le fichier est proposé', false],
    ['l’échec est dit en clair', true],
  ])('P102-18 : as-built en tâche de fond (202) : « en préparation », bouton réactivé, %s', async (_cas, echec) => {
    servirInventaire('exemple')
    const { statut, corps } = preparation().echec
    const issue = calepinageApi.calepinages.telechargerDocument.mockResolvedValueOnce(reponseEnCours())
    if (echec) issue.mockRejectedValueOnce({ response: { status: statut, data: new Blob([JSON.stringify(corps)]) } })
    else issue.mockResolvedValueOnce({ status: 200, data: new Blob(['%PDF']), headers: {} })

    rendre()
    const bouton = await screen.findByTestId('cal-doc-bouton-document_asbuilt')
    const carte = screen.getByTestId('cal-doc-sortie-document_asbuilt')
    vi.useFakeTimers()
    try {
      await act(async () => { fireEvent.click(bouton) })
      expect(within(carte).getByTestId('acal769-attente')).toHaveTextContent('Préparation en cours. Écoulé') // DOC-ATTENTE-2 : après 202, aucun maximum
      expect(bouton).toBeDisabled()
      expect(downloadBlob).not.toHaveBeenCalled()
      await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
    } finally {
      vi.useRealTimers()
    }
    await waitFor(() => expect(bouton).toBeEnabled())
    expect(within(carte).queryByTestId('acal769-attente')).toBeNull()
    expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledTimes(2)
    if (echec) {
      const erreurs = await within(carte).findByTestId('cal-doc-erreurs')
      expect(erreurs.textContent).toBe(corps.resultat)
      expect(downloadBlob).not.toHaveBeenCalled()
    } else {
      expect(downloadBlob).toHaveBeenCalledTimes(1)
      expect(within(carte).queryByTestId('cal-doc-erreurs')).toBeNull()
    }
  })

  it('une version perimee est signalee, une version a jour aussi', async () => {
    servirInventaire('exemple')
    rendre()
    expect(await screen.findByTestId('cal-doc-version-rapport_etude-1')).toHaveTextContent('périmée')
    expect(screen.getByTestId('cal-doc-version-rapport_etude-2')).toHaveTextContent('à jour')
  })
})

describe('PanneauDocuments — section Images (ACAL225)', () => {
  it('ne propose plus le diagramme de pertes', async () => {
    servirInventaire('exemple')
    rendre()
    await screen.findByTestId('cal-doc-bouton-joindre-ombrage')
    expect(screen.queryByTestId('cal-doc-bouton-joindre-pertes')).toBeNull()
    expect(screen.queryByText(/Joindre le diagramme de pertes/)).toBeNull()
  })

  it('affiche le badge Perimee d’une image perimee, avec la consigne', async () => {
    servirInventaire('exemple')
    const image = exempleContrat(APP, NOM, 'exemple').images[0]
    calepinageApi.calepinages.documents.mockResolvedValue({
      data: {
        ...exempleContrat(APP, NOM, 'exemple'),
        images: [{ ...image, perimee: true }],
      },
    })
    rendre()
    const badge = await screen.findByTestId(`cal-doc-image-perimee-${image.genre}-${image.attachment}`)
    expect(badge).toHaveTextContent('Périmée')
    expect(screen.getByTestId(`cal-doc-image-${image.genre}-${image.attachment}`))
      .toHaveTextContent('Rejoindre depuis l’atelier')
  })

  it('une image a jour n’a aucun badge Perimee', async () => {
    servirInventaire('exemple') // images[0].perimee = false dans le contrat
    const image = exempleContrat(APP, NOM, 'exemple').images[0]
    rendre()
    await screen.findByTestId(`cal-doc-image-${image.genre}-${image.attachment}`)
    expect(screen.queryByTestId(`cal-doc-image-perimee-${image.genre}-${image.attachment}`)).toBeNull()
  })

  it('apres Joindre l’inventaire est recharge', async () => {
    servirInventaire('exemple')
    const blob = new Blob(['png-simule'], { type: 'image/png' })
    const renderImageHd = vi.fn().mockResolvedValue({ blob, width: 8, height: 6, scale: 2 })
    calepinageApi.calepinages.deposerImageDocument.mockResolvedValue({
      data: { ok: true, genre: 'ombrage', attachment: 512, depose_le: '2026-09-23T10:00:00Z' },
    })
    const utilisateur = userEvent.setup()
    render(<MemoryRouter><PanneauDocuments calepinageId={1} builderApi={{ renderCarteAccesHd: renderImageHd }} /></MemoryRouter>)

    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-joindre-ombrage'))

    await waitFor(() => expect(calepinageApi.calepinages.documents).toHaveBeenCalledTimes(2))
  })
})

describe('PanneauDocuments — section Plans et exports (ACAL228)', () => {
  const sortieDe = (code) =>
    exempleContrat(APP, 'calepinage_sorties', 'exemple').sorties.find((x) => x.code === code)

  const servirSorties = () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.sorties.mockResolvedValue(
      reponseContrat(APP, 'calepinage_sorties', 'exemple'))
  }

  it('affiche une carte par code de sorties/ avec son bouton', async () => {
    servirSorties()
    rendre()
    for (const code of ['planche_pdf', 'tableur_csv', 'pack_technique']) {
      expect(await screen.findByTestId(`cal-doc-bouton-${code}`)).toBeInTheDocument()
    }
    expect(screen.getByTestId('cal-doc-sorties-carte-plan_pose_pdf')).toHaveTextContent('Pour l’équipe de pose') // DOC-PUBLIC
    // sortie indisponible : motif servi, bouton inactif
    expect(screen.getByTestId('cal-doc-bouton-plan_masse_pdf')).toBeDisabled()
    expect(screen.getByTestId('cal-doc-sorties-motif-plan_masse_pdf'))
      .toHaveTextContent(sortieDe('plan_masse_pdf').motif_indisponible)
  })

  /* Lot 69 (ACAL1721), ACAL1834 — en Expert, la carte du DXF (celle du Guidé) dit ce que le fichier porte et quoi faire, une seule fois.
     Clé `dxf_porte_les_chaines` absente : l'affectation publiée (`resultat/`, vide ici) fait foi. */
  it.each([
    [false, 'chaque panneau numéroté, avec son pan.', true],
    [true, 'chaque panneau numéroté, avec son pan et sa chaîne.', false],
    [undefined, 'chaque panneau numéroté, avec son pan.', true],
  ])('Lot 69 — vue Expert, `dxf_porte_les_chaines` = %s : la carte DXF le dit', async (cle, phrase, avis) => {
    servirInventaire('exemple')
    const sorties = reponseContrat(APP, 'calepinage_sorties', 'exemple')
    const { dxf_porte_les_chaines: _retire, ...sansCle } = sorties.data
    calepinageApi.calepinages.sorties.mockResolvedValue({ ...sorties, data: cle === undefined ? sansCle : { ...sansCle, dxf_porte_les_chaines: cle } })
    rendre()
    expect((await screen.findByTestId('cal-docs-telecharger-dxf')).closest('article')).toHaveTextContent(phrase)
    const texteAvis = screen.queryByTestId('cal-docs-avis-dxf')
    if (avis) expect(texteAvis).toHaveTextContent('Affectez les chaînes à l’étape Électrique pour que le plan les porte.')
    else expect(texteAvis).toBeNull()
  })

  it('telecharge l’endpoint servi tel quel', async () => {
    servirSorties()
    calepinageApi.calepinages.telechargerSortie.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    const utilisateur = userEvent.setup()
    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-note_calcul'))
    await waitFor(() => expect(calepinageApi.calepinages.telechargerSortie)
      .toHaveBeenCalledWith(sortieDe('note_calcul_pdf').endpoint, undefined,
        { timeout: 120000, suppressErrorToast: true }))
    expect(downloadBlob).toHaveBeenCalled()
  })

  it('ACAL1534 — la pièce plan_lestage_pdf porte Aperçu et Télécharger, et l’aperçu ouvre le même PDF dans un onglet', async () => {
    servirInventaire('exemple')
    const sorties = reponseContrat(APP, 'calepinage_sorties', 'exemple')
    sorties.data.sorties = sorties.data.sorties.map((x) => (
      x.code === 'plan_lestage_pdf' ? { ...x, disponible: true, motif_indisponible: null } : x))
    calepinageApi.calepinages.sorties.mockResolvedValue(sorties)
    calepinageApi.calepinages.telechargerSortie.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const creer = vi.fn(() => 'blob:lestage')
    URL.createObjectURL = creer
    const utilisateur = userEvent.setup()
    rendre()
    expect(await screen.findByTestId('cal-doc-bouton-plan_lestage_pdf')).toBeEnabled()
    // les deux mots de la carte
    expect(screen.getByTestId('cal-doc-bouton-plan_lestage_pdf')).toHaveTextContent('Télécharger')
    expect(screen.getByTestId('cal-doc-sorties-apercu-plan_lestage_pdf')).toHaveTextContent('Aperçu')
    await utilisateur.click(await screen.findByTestId('cal-doc-sorties-apercu-plan_lestage_pdf'))
    await waitFor(() => expect(ouvrir).toHaveBeenCalledWith('blob:lestage', '_blank', 'noopener'))
    expect(calepinageApi.calepinages.telechargerSortie)
      .toHaveBeenCalledWith(sortieDe('plan_lestage_pdf').endpoint, undefined, { timeout: 120000, suppressErrorToast: true })
    // Télécharger : même fonction d'API, même endpoint, le blob est téléchargé (downloadBlob), pas d'onglet de plus.
    calepinageApi.calepinages.telechargerSortie.mockClear()
    downloadBlob.mockClear()
    ouvrir.mockClear()
    await utilisateur.click(screen.getByTestId('cal-doc-bouton-plan_lestage_pdf'))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.telechargerSortie).toHaveBeenCalledTimes(1)
    expect(calepinageApi.calepinages.telechargerSortie.mock.calls[0][0]).toBe(sortieDe('plan_lestage_pdf').endpoint)
    expect(ouvrir).not.toHaveBeenCalled()
    // une pièce qui n'est pas un PDF n'a pas d'Aperçu
    expect(screen.queryByTestId('cal-doc-sorties-apercu-dxf')).toBeNull()
    ouvrir.mockRestore()
  })

  it('pack technique appelle composerPackTechnique et affiche les signalements', async () => {
    servirSorties()
    calepinageApi.calepinages.composerPackTechnique.mockResolvedValue({
      data: {
        document: 4, nom: 'Dossier technique',
        pieces: [{ code: 'planche', libelle: 'Planche', pages: 1 }],
        pages_attendues: 1, signalements: ['Recette IEC 62446-1 produite par le chantier.'],
      },
    })
    const utilisateur = userEvent.setup()
    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-pack_technique'))
    expect(await screen.findByTestId('cal-doc-post-signalements'))
      .toHaveTextContent('Recette IEC 62446-1')
    expect(calepinageApi.calepinages.composerPackTechnique)
      .toHaveBeenCalledWith(1, { timeout: 120000, suppressErrorToast: true })
  })

  it('un bouton Remettre est propose pour les PDF du registre seulement', async () => {
    servirSorties()
    calepinageApi.calepinages.remettreDocument.mockResolvedValue({ data: {} })
    const utilisateur = userEvent.setup()
    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-remettre-planche_pdf'))
    await waitFor(() => expect(calepinageApi.calepinages.remettreDocument)
      .toHaveBeenCalledWith(1, { code: 'planche_pdf' }, OPTIONS_TELECHARGEMENT))
    expect(screen.queryByTestId('cal-doc-remettre-dxf')).toBeNull()
  })

  it('planche_png rasterise planche.svg', async () => {
    servirSorties()
    const png = new Blob(['png'], { type: 'image/png' })
    class FauxImage { set src(_v) { this.width = 3; this.height = 2; queueMicrotask(() => this.onload?.()) } }
    globalThis.Image = FauxImage
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:svg')
    globalThis.URL.revokeObjectURL = vi.fn()
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }))
    HTMLCanvasElement.prototype.toBlob = vi.fn((cb) => cb(png))
    calepinageApi.calepinages.telechargerSortie.mockResolvedValue({
      data: new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' }),
    })
    const utilisateur = userEvent.setup()
    rendre()
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-planche_png'))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(png, 'planche-calepinage-1.png'))
    expect(calepinageApi.calepinages.telechargerSortie)
      .toHaveBeenCalledWith(sortieDe('planche_png').endpoint, undefined,
        { timeout: 120000, suppressErrorToast: true })
  })

  it('R3-20 : un dépassement de délai sur une sortie dit quoi faire, en français', async () => {
    servirSorties()
    calepinageApi.calepinages.telechargerSortie.mockImplementation(() => new Promise((_ok, ko) => setTimeout(() => ko(
      Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })), 300)))
    const utilisateur = userEvent.setup()
    rendre()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-note_calcul'))
    expect(await screen.findByTestId('cal-docs-attente')).toHaveTextContent("jusqu'à 2 minutes. Écoulé :") // DOC-ATTENTE
    expect(await within(screen.getByTestId('cal-docs-telecharger-note_calcul').closest('article')).findByText(/n'a pas fini de préparer ce document en 2 minutes/)).toBeInTheDocument()
    expect(screen.queryByText(/timeout of/)).toBeNull()
  })
})

describe('EtapeDocuments — l’écran guidé de la maquette (ACAL1193)', () => {
  const pret = exempleContrat(APP, 'calepinage_pret_a_envoyer', 'exemple')
  // Dix contrôles, comme la maquette : le contrat porte un modèle de ligne par état, décliné par code.
  const CODES = ['visite_validee', 'pentes_confirmees', 'kwc_coherent', 'taille_sans_facture', 'ombrage_chiffre',
    'tension_froid', 'ratio_dc_ac', 'chutes_tension', 'ecart_pvgis', 'simulation_fraiche']
  const [, modeleARegler, , modeleOk] = pret.controles
  const dixControles = () => CODES.map((code, i) => ({
    ...(i === 1 ? modeleARegler : modeleOk),
    code,
    libelle: `Contrôle ${code}`,
    valeur_texte: `Valeur ${i}`,
    ...(i === 1 ? { cible: { etape: 'toit', onglet: 'releve', champ: '' } } : {}),
  }))
  const servir = (controles = dixControles()) => {
    servirInventaire('exemple')
    calepinageApi.calepinages.sorties.mockResolvedValue(reponseContrat(APP, 'calepinage_sorties', 'exemple'))
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue({
      data: {
        ...pret,
        controles,
        nombre_bloquants: controles.filter((c) => c.etat === 'bloquant').length,
        nombre_a_regler: controles.filter((c) => c.etat === 'a_regler').length,
        pret: false,
      },
    })
  }
  const monter = (props = {}) => render(
    <MemoryRouter>
      <EtapeDocuments calepinageId={1} actionDevis={<button type="button">Générer le devis</button>} {...props} />
    </MemoryRouter>,
  )
  const controlesVisibles = (racine) => [...racine.querySelectorAll('button, a[href], input, select, textarea, summary')]
    .filter((e) => !e.disabled && !e.hidden)

  it('étape Documents guidée, tout au vert ⇒ au plus 24 contrôles ; N points à régler ⇒ 24 + (N − 1) (D-ACAL-281)', async () => {
    // Même définition que `mesurerPremierEcran` (e2e) : bouton, lien, champ, liste, onglet ; un repli fermé n'a pas de boîte.
    const compter = async (aRegler) => {
      servir(dixControles().map((c, i) => (i < aRegler
        ? { ...modeleARegler, code: c.code, libelle: c.libelle, valeur_texte: c.valeur_texte, cible: { etape: 'toit', onglet: 'releve', champ: '' } }
        : { ...modeleOk, code: c.code, libelle: c.libelle, valeur_texte: c.valeur_texte })))
      calepinageApi.calepinages.apercuDocument.mockResolvedValue({ data: new Blob(['x']) })
      const { container, unmount } = monter()
      await screen.findByTestId('cal-docs-liste')
      await waitFor(() => expect(screen.getByTestId('cal-documents-synthese')).toHaveTextContent('sur 10'))
      const compte = [...container.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')]
        .filter((e) => !e.hidden && !e.closest('details:not([open])')).length
      unmount()
      return compte
    }
    expect(await compter(0)).toBeLessThanOrEqual(24)
    for (const n of [1, 3]) expect(await compter(n)).toBeLessThanOrEqual(24 + (n - 1))
  })

  it('deux colonnes : « Prêt à envoyer ? » rangé par étape à gauche, les documents à droite', async () => {
    servir()
    monter()
    const gauche = await screen.findByTestId('cal-docs-controles')
    expect(await within(gauche).findByRole('heading', { name: 'Prêt à envoyer ?' })).toBeTruthy()
    expect(screen.getByTestId('cal-documents-synthese')).toHaveTextContent('9 contrôles sur 10 sont bons.')
    expect(within(gauche).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['Toit', 'Panneaux — 2 bons', 'Électrique — 3 bons', 'Résultats — 3 bons']) // ACAL1725 : sans point ⇒ replié ; R81 : `ombrage_chiffre` se range sous Résultats
    expect(gauche).toHaveTextContent('1 point à régler (toutes les étapes)') // B44
    expect(within(screen.getByTestId('cal-pret-ligne-pentes_confirmees'))
      .getByRole('button', { name: 'Régler dans Toit' })).toBeTruthy()
    expect(within(gauche).getByRole('group', { name: 'Légende' })).toHaveTextContent('BonÀ réglerBloque le devis')
    expect(within(screen.getByTestId('cal-etape-documents-devis'))
      .getByRole('button', { name: 'Générer le devis' })).toBeTruthy()
    expect(gauche).toHaveTextContent('Le point à régler n’empêche pas le devis')
    const droite = await screen.findByTestId('cal-docs-liste')
    expect(within(droite).getByRole('heading', { level: 2 })).toHaveTextContent('Documents du projet')
    const cartes = within(droite).getAllByTestId('cal-docs-carte')
    expect(cartes.map((c) => c.dataset.document))
      .toEqual(['plan_pose', 'schema', 'note_calcul', 'rapport_etude', 'dxf'])
    for (const carte of cartes) {
      expect(carte.querySelector('svg[aria-hidden="true"]')).toBeTruthy() // la vignette
      expect(within(carte).getByRole('button', { name: /Télécharger/ })).toBeTruthy()
    }
    expect(within(within(droite).getByTestId('cal-docs-colonne-apercu')).queryByTestId('cal-docs-public-plan_pose')).toBeNull() // L93 : son titre le dit déjà ; les autres pièces : ACAL1723 ci-dessous
    // ACAL1726 — « Aperçu » et « Télécharger » du document choisi vivent dans la colonne d'aperçu, plus sur la carte
    expect(within(cartes[0]).queryByRole('button', { name: 'Aperçu' })).toBeNull()
    const apercu = within(droite).getByTestId('cal-docs-colonne-apercu')
    expect(within(apercu).getByRole('button', { name: 'Aperçu' })).toBeTruthy()
    expect(droite).toHaveTextContent('Le devis remis au client ne se fait pas ici : il est créé à partir du devis, avec ses prix. « Générer le devis » prépare ce devis avec ce calepinage.')
    expect(droite.querySelectorAll('[data-vignette]')).toHaveLength(6) // cinq cartes + la feuille de l'aperçu
    // ACAL1307 — le DXF choisi montre l'image servie par la clé `apercu` de son entrée ; « Aperçu » l'ouvre en grand
    const servie = exempleContrat(APP, 'calepinage_sorties').sorties.find((s) => s.code === 'dxf').apercu
    calepinageApi.calepinages.telechargerSortie.mockImplementation((adresse) => Promise.resolve({ data: new Blob([adresse === servie ? '<svg/>' : 'autre']) }))
    await userEvent.setup().click(within(droite).getByRole('button', { name: 'Plan au format DXF' }))
    const dxf = within(droite).getByTestId('cal-docs-colonne-apercu')
    expect((await within(dxf).findByRole('img')).src).toBe(`data:image/svg+xml;base64,${btoa('<svg/>')}`)
    expect(dxf).toHaveTextContent('Aperçu du plan')
    const [ouvrir, creer] = [vi.spyOn(window, 'open').mockReturnValue(null), vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:dxf')]
    onTestFinished(() => { ouvrir.mockRestore(); creer.mockRestore() })
    await userEvent.setup().click(within(dxf).getByRole('button', { name: 'Aperçu' }))
    await waitFor(() => expect(creer.mock.calls.at(-1)?.[0].type).toBe('image/svg+xml'))
  })

  it('ACAL1931 : inventaire des plans illisible — les cinq cartes restent, les pièces de sorties grisées avec leur motif', async () => {
    servir()
    calepinageApi.calepinages.apercuDocument.mockResolvedValue({ data: new Blob(['x']) }) // autonome : l'aperçu de l'écran est lu
    calepinageApi.calepinages.sorties.mockRejectedValue(new Error('500'))
    monter()
    const droite = await screen.findByTestId('cal-docs-liste')
    await waitFor(() => expect(within(droite).getAllByTestId('cal-docs-carte')).toHaveLength(5))
    const cartes = within(droite).getAllByTestId('cal-docs-carte')
    expect(cartes.map((c) => c.dataset.document)).toEqual(['plan_pose', 'schema', 'note_calcul', 'rapport_etude', 'dxf'])
    for (const cle of ['plan_pose', 'note_calcul', 'dxf']) {
      expect(screen.getByTestId(`cal-docs-telecharger-${cle}`)).toBeDisabled()
      expect(screen.getByTestId(`cal-docs-motif-${cle}`)).toHaveTextContent(/^Liste non lue : rechargez la page\.$/)
    }
  })

  it('ACAL1931 : un nouvel enregistrement relit l’inventaire des plans', async () => {
    servir()
    const { rerender } = monter({ enregistreLe: '2026-11-23T11:18:00Z' })
    await screen.findByTestId('cal-docs-liste')
    const avant = calepinageApi.calepinages.sorties.mock.calls.length
    rerender(
      <MemoryRouter>
        <EtapeDocuments calepinageId={1} enregistreLe="2026-11-23T12:40:00Z" actionDevis={<button type="button">Générer le devis</button>} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(calepinageApi.calepinages.sorties.mock.calls.length).toBeGreaterThan(avant))
  })

  it('ACAL1931 — l’en-tête dit la version enregistrée la plus récente après un nouvel enregistrement', async () => {
    servir()
    calepinageApi.calepinages.apercuDocument.mockResolvedValue({ data: new Blob(['x']) })
    const { rerender } = monter({ enregistreLe: '2026-11-23T11:18:00Z' })
    expect(await screen.findByText(/version enregistrée le 23\/11 à 11:18\./)).toBeTruthy()
    rerender(
      <MemoryRouter>
        <EtapeDocuments calepinageId={1} enregistreLe="2026-11-23T12:40:00Z" actionDevis={<button type="button">Générer le devis</button>} />
      </MemoryRouter>,
    )
    expect(await screen.findByText(/version enregistrée le 23\/11 à 12:40\./)).toBeTruthy()
    expect(screen.queryByText(/11:18/)).toBeNull()
  })

  // ACAL942 — « Enregistrer le calepinage » : les cartes Schéma électrique et Rapport d'étude restaient sur l'inventaire
  // d'avant la sauvegarde. Chaque enregistrement relit `documents/` ; la liste ne se vide ni pendant la relecture ni si elle échoue.
  it('ACAL942 : un enregistrement relit `documents/` — la liste reste affichée pendant la relecture, puis la carte se met à jour', async () => {
    servir()
    const { rerender } = monter({ enregistreLe: '2026-11-23T11:18:00Z' })
    await screen.findByTestId('cal-docs-liste')
    expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Il manque : Schéma unifilaire (chaînage électrique)')
    const avant = calepinageApi.calepinages.documents.mock.calls.length
    const apres = reponseContrat(APP, NOM, 'exemple')
    apres.data.documents = apres.data.documents.map((d) => (d.code === 'plan_cablage' ? { ...d, disponible: true, manque: [] } : d))
    let servirApres
    calepinageApi.calepinages.documents.mockImplementation(() => new Promise((resolve) => { servirApres = () => resolve(apres) }))
    rerender(
      <MemoryRouter>
        <EtapeDocuments calepinageId={1} enregistreLe="2026-11-23T12:40:00Z" actionDevis={<button type="button">Générer le devis</button>} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(calepinageApi.calepinages.documents.mock.calls.length).toBeGreaterThan(avant))
    // Pendant la relecture : les cinq cartes sont toujours là, sans écran d'attente.
    expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(5)
    expect(screen.getByTestId('cal-docs-pastille-schema')).toBeTruthy()
    servirApres()
    await waitFor(() => expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Prêt · PDF'))
    expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(5)
  })

  // Rejeu 16 — « Générer le devis » (201) calcule le résultat : les cartes se relisent seules, sans rechargement de page ni remontage.
  it('Rejeu 16 : le devis généré (annoncerDevisGenere) relit `documents/` — « Il manque … » devient « Prêt · PDF » sans remontage', async () => {
    servir()
    monter({ enregistreLe: '2026-11-23T11:18:00Z' })
    await screen.findByTestId('cal-docs-liste')
    expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Il manque : Schéma unifilaire (chaînage électrique)')
    const apres = reponseContrat(APP, NOM, 'exemple')
    apres.data.documents = apres.data.documents.map((d) => (d.code === 'plan_cablage' ? { ...d, disponible: true, manque: [] } : d))
    calepinageApi.calepinages.documents.mockResolvedValue(apres)
    const avant = calepinageApi.calepinages.documents.mock.calls.length
    act(() => annoncerDevisGenere(1))
    await waitFor(() => expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Prêt · PDF'))
    expect(calepinageApi.calepinages.documents.mock.calls.length).toBeGreaterThan(avant)
  })

  it('ACAL942 : la relecture après un enregistrement échoue — la liste reste affichée, sans bandeau d’erreur qui la remplace', async () => {
    servir()
    const { rerender } = monter({ enregistreLe: '2026-11-23T11:18:00Z' })
    await screen.findByTestId('cal-docs-liste')
    const avant = calepinageApi.calepinages.documents.mock.calls.length
    calepinageApi.calepinages.documents.mockRejectedValue(new Error('500'))
    rerender(
      <MemoryRouter>
        <EtapeDocuments calepinageId={1} enregistreLe="2026-11-23T12:40:00Z" actionDevis={<button type="button">Générer le devis</button>} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(calepinageApi.calepinages.documents.mock.calls.length).toBeGreaterThan(avant))
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(screen.queryByTestId('cal-doc-erreur')).toBeNull()
    expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(5)
  })

  it('ACAL1726 : la colonne d’aperçu montre le document choisi ; un clic sur une carte le change, la note bleue est dans la colonne', async () => {
    servir()
    const utilisateur = userEvent.setup()
    monter()
    const colonne = await screen.findByTestId('cal-docs-colonne-apercu')
    expect(colonne).toHaveAttribute('data-document', 'plan_pose')
    expect(within(colonne).getByText('Plan de pose pour l’équipe')).toBeTruthy()
    expect(within(colonne).getByTestId('cal-docs-info-devis')).toBeTruthy()
    expect(screen.getAllByTestId('cal-docs-carte').filter((c) => c.dataset.choisie === 'oui').map((c) => c.dataset.document))
      .toEqual(['plan_pose'])
    await utilisateur.click(screen.getByRole('button', { name: 'Schéma électrique' }))
    expect(screen.getByTestId('cal-docs-colonne-apercu')).toHaveAttribute('data-document', 'schema')
    expect(screen.getByRole('button', { name: 'Schéma électrique' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Plan de pose pour l’équipe' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('ACAL1726 : chaque carte porte sa pastille « Prêt · PDF » ou « Il manque : … » (le libellé servi)', async () => {
    const recu = reponseContrat(APP, 'calepinage_resultat', 'exemple_ecart_devis'); recu.data.conception.devis_lie = null // non lié
    calepinageApi.calepinages.resultat.mockResolvedValueOnce(recu)
    servir()
    monter()
    await screen.findByTestId('cal-docs-liste')
    expect(screen.getByTestId('cal-docs-pastille-plan_pose')).toHaveTextContent('Prêt · PDF')
    expect(screen.getByTestId('cal-docs-pastille-rapport_etude')).toHaveTextContent('Prêt · PDF')
    // `plan_cablage` n'est pas prêt dans l'exemple du contrat : son manque est celui du serveur, mot pour mot
    expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Il manque : Schéma unifilaire (chaînage électrique)')
    expect(documentDe('exemple', 'plan_cablage').manque[0].libelle).toBe('Schéma unifilaire (chaînage électrique)')
    expect(screen.getByTestId('cal-docs-liste')).not.toHaveTextContent('Pour l’équipe de pose') // L93 : le titre de la carte le dit déjà
    expect(await screen.findByText('Le devis DEV-202610-0042 envoyé du lead n’est pas lié à ce calepinage.')).toBeInTheDocument()
  })

  it('N2 : la carte « Schéma électrique » d’un pompage est « sans objet », jamais « Il manque » ni un bouton de téléchargement actif', async () => {
    servir()
    const motif = "Un pompage n'a pas de schéma d'onduleur : il n'y a ni schéma unifilaire ni plan de câblage à produire."
    const servi = reponseContrat(APP, NOM, 'exemple')
    // La forme que le serveur sert pour un pompage (vérifiée sur `inventaire_des_documents`) : indisponible, manque vide.
    servi.data.documents = servi.data.documents.map((d) => (d.code === 'plan_cablage'
      ? { ...d, disponible: false, manque: [], motif_indisponible: motif } : d))
    calepinageApi.calepinages.documents.mockResolvedValue(servi)
    monter()
    await screen.findByTestId('cal-docs-liste')
    expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Sans objet pour ce projet')
    expect(screen.getByTestId('cal-docs-motif-schema')).toHaveTextContent(motif)
    expect(screen.getByTestId('cal-docs-telecharger-schema')).toBeDisabled()
  })

  it('une simulation PÉRIMÉE se dit « à relancer », jamais « sans objet » ; un autre motif sans manque : « Pas encore prête »', async () => {
    servir()
    const servi = reponseContrat(APP, NOM, 'exemple')
    servi.data.documents = servi.data.documents.map((d) => {
      if (d.code === 'rapport_etude') return { ...d, disponible: false, manque: [], motif_indisponible: 'simulation périmée : la conception a changé.' }
      if (d.code === 'plan_cablage') return { ...d, disponible: false, manque: [], motif_indisponible: 'Un autre motif servi.' }
      return d
    })
    calepinageApi.calepinages.documents.mockResolvedValue(servi)
    monter()
    await screen.findByTestId('cal-docs-liste')
    expect(screen.getByTestId('cal-docs-pastille-rapport_etude')).toHaveTextContent('Simulation à relancer')
    expect(screen.getByTestId('cal-docs-pastille-rapport_etude')).not.toHaveTextContent('Sans objet')
    expect(screen.getByTestId('cal-docs-pastille-schema')).toHaveTextContent('Sans objet pour ce projet')
    expect(screen.getByTestId('cal-docs-motif-rapport_etude')).toHaveTextContent('simulation périmée')
  })

  it('ACAL1726 : la pièce PDF choisie (Plan de pose) montre la première page du vrai PDF ; PDF refusé : le modèle de page reste', async () => {
    servir()
    calepinageApi.calepinages.telechargerSortie.mockResolvedValue({ data: new Blob(['%PDF-1.4']) })
    monter()
    const colonne = await screen.findByTestId('cal-docs-colonne-apercu')
    const feuille = await within(colonne).findByTestId('cal-docs-colonne-feuille-pdf')
    const img = feuille.querySelector('img')
    expect(img).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(within(colonne).getByTestId('cal-docs-colonne-legende')).toHaveTextContent(/^Aperçu de la première page$/)
    cleanup(); calepinageApi.calepinages.telechargerSortie.mockRejectedValue(new Error('500')); calepinageApi.calepinages.telechargerSortie.mockClear()
    monter()
    const colonne2 = await screen.findByTestId('cal-docs-colonne-apercu')
    expect(await within(colonne2).findByText('La première page n’a pas pu être lue. « Aperçu » relance sa préparation.')).toBeInTheDocument() // L93 : le modèle ne passe plus pour l'aperçu
    expect(within(colonne2).getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Modèle de page de ce document')
    expect(within(colonne2).queryByTestId('cal-docs-colonne-feuille-pdf')).toBeNull()
  })

  it('ACAL1726 : une pièce à aperçu HTML montre sa première page réelle (cadre isolé) ; sinon le modèle de page, dit comme tel', async () => {
    servir()
    calepinageApi.calepinages.apercuDocument.mockResolvedValue({ data: '<html><head></head><body><section class="page-de-garde">Rapport servi</section><section>Sommaire</section></body></html>' })
    const utilisateur = userEvent.setup()
    monter()
    const colonne = await screen.findByTestId('cal-docs-colonne-apercu')
    expect(within(colonne).getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Modèle de page de ce document')
    expect(within(colonne).queryByTestId('cal-docs-colonne-feuille-reelle')).toBeNull() // PDF de `sorties/` : pas d'aperçu HTML
    await utilisateur.click(screen.getByRole('button', { name: 'Rapport d’étude' }))
    const reelle = await screen.findByTestId('cal-docs-colonne-feuille-reelle')
    const cadre = reelle.querySelector('iframe')
    const servi = new DOMParser().parseFromString(cadre.getAttribute('srcdoc'), 'text/html'), page = [servi.querySelector('style'), ...servi.body.children]; document.body.append(...page) // L93H-2 : la garde seule, comme la page 1 du PDF
    expect(page.slice(1).map((e) => getComputedStyle(e).display)).toEqual(['block', 'none']); page.forEach((e) => e.remove())
    expect(readFileSync('src/styles/calepinage/55-etape-documents.css', 'utf8')).toContain('width: min(304px, calc(100cqh / 1.414))') // la feuille suit la hauteur du cadre
    expect(cadre.getAttribute('sandbox')).toBe('') // aucun script du document servi ne s'exécute
    expect(screen.getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Aperçu de la première page')
    expect(calepinageApi.calepinages.apercuDocument).toHaveBeenCalledWith(1, 'rapport_etude', { langue: expect.any(String) }, OPTIONS_TELECHARGEMENT)
  })

  it('ACAL1726 : aperçu HTML refusé par le serveur — le modèle de page reste, jamais une feuille vide', async () => {
    servir()
    calepinageApi.calepinages.apercuDocument.mockRejectedValue(new Error('500'))
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByRole('button', { name: 'Rapport d’étude' }))
    await waitFor(() => expect(calepinageApi.calepinages.apercuDocument).toHaveBeenCalled())
    expect(screen.queryByTestId('cal-docs-colonne-feuille-reelle')).toBeNull()
    expect(screen.getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Modèle de page de ce document')
  })

  it('ACAL1726 : le Plan de pose, servi mais pas prêt, s’ouvre quand même en premier avec son motif ; le modèle de page tient lieu d’aperçu', async () => {
    servir()
    const sorties = exempleContrat(APP, 'calepinage_sorties', 'exemple')
    calepinageApi.calepinages.sorties.mockResolvedValue({ data: {
      ...sorties,
      sorties: sorties.sorties.map((x) => (x.code === 'plan_pose_pdf'
        ? { ...x, disponible: false, motif_indisponible: 'Posez des panneaux pour dessiner le plan.' } : x)),
    } })
    monter()
    const colonne = await screen.findByTestId('cal-docs-colonne-apercu')
    expect(colonne).toHaveAttribute('data-document', 'plan_pose')
    expect(within(colonne).getByTestId('cal-docs-colonne-motif')).toHaveTextContent('Posez des panneaux pour dessiner le plan.')
    expect(within(colonne).getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Modèle de page de ce document')
  })

  it('ACAL1726 : une pièce indisponible choisie dit son motif servi en entier dans la colonne, boutons inactifs', async () => {
    servir()
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByRole('button', { name: 'Schéma électrique' }))
    const colonne = screen.getByTestId('cal-docs-colonne-apercu')
    expect(within(colonne).getByTestId('cal-docs-colonne-motif')).toHaveTextContent(screen.getByTestId('cal-docs-motif-schema').textContent)
    expect(within(colonne).getByTestId('cal-docs-colonne-telecharger-schema')).toBeDisabled()
    expect(within(colonne).getByTestId('cal-docs-apercu-schema')).toBeDisabled()
  })

  it('ACAL1834 : l’anneau de progression dit la part de contrôles bons ; la carte ouverte porte l’état « choisie »', async () => {
    servir()
    monter()
    const anneau = await screen.findByTestId('cal-docs-anneau')
    expect(anneau).toHaveAttribute('aria-label', '9 contrôles bons sur 10')
    expect(screen.getAllByTestId('cal-docs-carte').filter((c) => c.dataset.choisie === 'oui')).toHaveLength(1)
  })

  it('aucune empreinte en guidé ; « Faits à partir de … » seulement si l’heure est relayée', async () => {
    servir()
    const { unmount } = monter()
    await screen.findByTestId('cal-docs-liste')
    expect(screen.queryByTestId('cal-doc-empreinte')).toBeNull()
    expect(screen.queryByText(/Faits à partir de la version enregistrée/)).toBeNull()
    unmount()
    monter({ enregistreLe: '2026-11-22T14:41:00Z' })
    expect(await screen.findByText(/Faits à partir de la version enregistrée le 22\/11 à 14:41\./)).toBeTruthy()
  })

  it('télécharger passe par les helpers existants, mêmes options et mêmes textes d’erreur', async () => {
    servir()
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalled())
    expect(calepinageApi.calepinages.telechargerDocument.mock.calls[0][2])
      .toEqual({ timeout: 120000, suppressErrorToast: true })
    calepinageApi.calepinages.telechargerSortie.mockRejectedValue(
      Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
    await utilisateur.click(screen.getByTestId('cal-docs-telecharger-note_calcul'))
    expect(await screen.findByText(/n'a pas fini de préparer ce document en 2 minutes/)).toBeTruthy()
  })

  it('« Télécharger » de la colonne reste occupé pendant l’Aperçu en vol, puis livre le fichier au nom du serveur (jamais un UUID)', async () => {
    servir()
    vi.spyOn(window, 'open').mockImplementation(() => null)
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:uuid')
    let finApercu
    calepinageApi.calepinages.telechargerSortie
      .mockResolvedValueOnce({ data: new Blob(['%PDF']), headers: {} }) // la première page de la colonne
      .mockImplementationOnce(() => new Promise((resoudre) => { finApercu = resoudre })) // l'Aperçu, en vol
      .mockResolvedValueOnce({
        data: new Blob(['%PDF']), headers: { 'content-disposition': 'attachment; filename="calepinage-1-plan.pose.pdf"' } })
    const utilisateur = userEvent.setup()
    monter()
    const telecharger = await screen.findByTestId('cal-docs-colonne-telecharger-plan_pose')
    await waitFor(() => expect(telecharger).not.toBeDisabled())
    await utilisateur.click(screen.getByTestId('cal-docs-apercu-plan_pose'))
    await waitFor(() => expect(calepinageApi.calepinages.telechargerSortie).toHaveBeenCalledTimes(2))
    expect(telecharger).toBeDisabled()
    expect(telecharger).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Préparation de l’aperçu, patientez…')).toBeInTheDocument() // P101-15
    await act(async () => { finApercu({ data: new Blob(['%PDF']), headers: {} }) })
    await waitFor(() => expect(telecharger).not.toBeDisabled())
    await utilisateur.click(telecharger)
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'calepinage-1-plan.pose.pdf'))
  })

  it('un Aperçu refusé libère « Télécharger » de la colonne : il ne reste pas grisé', async () => {
    servir()
    calepinageApi.calepinages.telechargerSortie
      .mockResolvedValueOnce({ data: new Blob(['%PDF']), headers: {} }) // la première page de la colonne
      .mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })) // l'Aperçu, refusé
    const utilisateur = userEvent.setup()
    monter()
    const telecharger = await screen.findByTestId('cal-docs-colonne-telecharger-plan_pose')
    await waitFor(() => expect(telecharger).not.toBeDisabled())
    await utilisateur.click(screen.getByTestId('cal-docs-apercu-plan_pose'))
    await waitFor(() => expect(calepinageApi.calepinages.telechargerSortie).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(telecharger).not.toBeDisabled())
    expect(telecharger).not.toHaveAttribute('aria-busy', 'true')
  })

  it('sans en-tête lisible, le nom de repli est « <document>-<identifiant>.pdf », jamais le code nu ni un UUID', async () => {
    servir()
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByTestId('cal-docs-telecharger-rapport_etude'))
    await waitFor(() => expect(filenameFromResponse).toHaveBeenCalled())
    expect(filenameFromResponse.mock.calls[0][1]).toBe('rapport-etude-1.pdf')
  })

  it('une préparation de plus d’une minute et demie dit qu’elle continue, sans « Relancer » ; il n’apparaît qu’après l’échec, et jamais deux requêtes en vol', async () => {
    servir()
    let echoue
    calepinageApi.calepinages.telechargerDocument
      .mockImplementationOnce(() => new Promise((_, rejeter) => { echoue = rejeter }))
      .mockImplementationOnce(() => new Promise(() => {}))
    monter()
    const icone = await screen.findByTestId('cal-docs-telecharger-rapport_etude')
    vi.useFakeTimers()
    try {
      fireEvent.click(icone)
      fireEvent.click(icone) // deux gestes d'affilée : une seule requête
      expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('cal-docs-attente')).toHaveTextContent(/Préparation en cours/)
      await act(async () => { vi.advanceTimersByTime(91000) })
      expect(screen.getByTestId('cal-docs-attente')).toHaveTextContent('elle continue, patientez. Écoulé : 1 min 31 s') // DOC-ATTENTE
      expect(screen.queryByTestId('cal-docs-attente-relancer')).toBeNull()
      await act(async () => { echoue({ code: 'ECONNABORTED' }) })
      vi.useRealTimers() // `findBy` sonde par minuterie : elle doit redevenir réelle
      fireEvent.click(await screen.findByTestId('cal-docs-attente-relancer'))
      expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('ACAL2174 — « en cours » s’interroge jusqu’au fichier : pas de « Relancer » pendant, un seul téléchargement', async () => {
    servir()
    calepinageApi.calepinages.telechargerDocument
      .mockResolvedValueOnce(reponseEnCours())
      .mockResolvedValueOnce({ status: 200, data: new Blob(['%PDF']), headers: {} })
    monter()
    const icone = await screen.findByTestId('cal-docs-telecharger-rapport_etude')
    vi.useFakeTimers()
    try {
      await act(async () => { fireEvent.click(icone) })
      expect(downloadBlob).not.toHaveBeenCalled()
      expect(screen.getByTestId('cal-docs-attente')).toHaveTextContent('Préparation en cours. Écoulé') // DOC-ATTENTE-2
      expect(screen.queryByTestId('cal-docs-attente-relancer')).toBeNull()
      await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
      expect(calepinageApi.calepinages.telechargerDocument).toHaveBeenCalledTimes(2)
      expect(downloadBlob).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('ACAL2174 — « en cours » puis échec : le motif servi en clair et « Relancer »', async () => {
    servir()
    calepinageApi.calepinages.telechargerDocument
      .mockResolvedValueOnce(reponseEnCours())
      .mockRejectedValueOnce({ response: { status: preparation().echec.statut,
        data: new Blob([JSON.stringify(preparation().echec.corps)]) } })
    monter()
    const icone = await screen.findByTestId('cal-docs-telecharger-rapport_etude')
    vi.useFakeTimers()
    try {
      await act(async () => { fireEvent.click(icone) })
      await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    } finally {
      vi.useRealTimers()
    }
    expect(await screen.findByTestId('cal-docs-attente-relancer')).toBeVisible()
    expect(screen.getByText(preparation().echec.corps.resultat)).toBeVisible()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('une pièce indisponible est grisée avec son motif servi, jamais un bouton mort', async () => {
    servir()
    const sorties = reponseContrat(APP, 'calepinage_sorties', 'exemple')
    sorties.data.sorties = sorties.data.sorties.map((x) => (x.code === 'dxf'
      ? { ...x, disponible: false, motif_indisponible: 'Aucune conception enregistrée.' } : x))
    calepinageApi.calepinages.sorties.mockResolvedValue(sorties)
    monter()
    expect(await screen.findByTestId('cal-docs-telecharger-dxf')).toBeDisabled()
    expect(screen.getByTestId('cal-docs-motif-dxf')).toHaveTextContent('Aucune conception enregistrée.')
    expect(screen.queryByTestId('cal-docs-apercu-dxf')).toBeNull() // le DXF n’a pas d’aperçu
  })

  // Suite des écrans v2 (24/11) — à 1440 × 900, trois pièces indisponibles faisaient défiler la colonne des cartes
  // (769 px dans 746, la carte DXF coupée) : le motif tient sur une ligne dans la carte, la colonne prend toute la hauteur.
  it('colonne des cartes : la section remplit sa colonne ; le motif d’une carte sur UNE ligne, en entier dans l’aperçu', async () => {
    const style = document.createElement('style')
    style.textContent = readFileSync('src/styles/calepinage/55-etape-documents.css', 'utf8')
    document.head.appendChild(style)
    try {
      servir()
      const sorties = reponseContrat(APP, 'calepinage_sorties', 'exemple')
      const long = 'Conception enregistrée — il manque le calcul : lancez la simulation à l’étape Résultats, puis revenez ici.'
      sorties.data.sorties = sorties.data.sorties.map((x) => ({ ...x, disponible: false, motif_indisponible: long }))
      calepinageApi.calepinages.sorties.mockResolvedValue(sorties)
      monter()
      const motif = await screen.findByTestId('cal-docs-motif-dxf')
      const c = getComputedStyle(motif)
      expect([c.whiteSpace, c.overflow, c.textOverflow]).toEqual(['nowrap', 'hidden', 'ellipsis'])
      expect(getComputedStyle(screen.getByTestId('cal-docs-liste')).flexGrow).toBe('1')
      fireEvent.click(within(motif.closest('[data-testid="cal-docs-carte"]')).getByRole('button', { pressed: false }))
      expect(await screen.findByTestId('cal-docs-colonne-motif')).toHaveTextContent(long) // le motif servi, en entier
    } finally {
      style.remove()
    }
  })

  /* Lot 69 (ACAL1721, relecture resultats-41) — à 1440 × 900 l'avis de la carte DXF se lisait « Enregistrez le cal… » :
     il passe à la ligne, jamais coupé par l'ellipse du motif. Mutant : retirer `.cdoc-carte-avis` de la règle ⇒ échec. */
  it('Lot 69 — l’avis de la carte DXF passe à la ligne, sans ellipse ; le motif garde la sienne', async () => {
    const style = document.createElement('style')
    style.textContent = readFileSync('src/styles/calepinage/55-etape-documents.css', 'utf8')
    document.head.appendChild(style)
    try {
      servir() // le contrat sert `dxf_porte_les_chaines: false`
      monter()
      const avis = await screen.findByTestId('cal-docs-avis-dxf')
      expect(avis).toHaveTextContent('Affectez les chaînes à l’étape Électrique pour que le plan les porte.')
      const c = getComputedStyle(avis)
      expect([c.whiteSpace, c.overflow, c.textOverflow]).toEqual(['normal', 'visible', 'clip'])
    } finally {
      style.remove()
    }
  })

  /* ACAL2154 (écran, lot 73) — la carte DXF dont le fichier sortira SANS chaînes ne dit pas « Prêt » en vert : pastille d'avertissement
     (celle des autres cartes qui manquent de quelque chose), et son invitation est un bouton qui mène à l'affectation des chaînes. */
  it('ACAL2154 — carte DXF sans chaîne : pastille d’avertissement (pas « Prêt » vert) et bouton « Affecter les chaînes » vers l’affectation', async () => {
    servir() // le contrat sert `dxf_porte_les_chaines: false`, cause `sans_affectation`
    const Ou = () => <output data-testid="ou">{useLocation().search}</output>
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <Routes>
          <Route path="/calepinage/:id" element={<><EtapeDocuments calepinageId={1} /><Ou /></>} />
        </Routes>
      </MemoryRouter>,
    )
    const pastille = await screen.findByTestId('cal-docs-pastille-dxf')
    expect(pastille).toHaveAttribute('data-ton', 'manque')
    expect(pastille.textContent).not.toMatch(/^Prêt/)
    await userEvent.click(within((await screen.findByTestId('cal-docs-avis-dxf')).closest('article')).getByRole('button', { name: 'Affecter les chaînes' }))
    expect(screen.getByTestId('ou')).toHaveTextContent('?onglet=affectation')
  })

  it('ACAL1301 — deux pièces servies sur cinq : les cartes gardent 148 px de haut, elles ne s’étirent pas à la colonne ; cinq pièces : rangées égales qui remplissent', async () => {
    const style = document.createElement('style')
    style.textContent = readFileSync('src/styles/calepinage/55-etape-documents.css', 'utf8')
    document.head.appendChild(style)
    try {
      servir()
      const sorties = reponseContrat(APP, 'calepinage_sorties', 'exemple')
      const toutes = sorties.data.sorties
      sorties.data.sorties = toutes.slice(0, 2)
      calepinageApi.calepinages.sorties.mockResolvedValue(sorties)
      monter()
      await screen.findByTestId('cal-docs-liste')
      expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(2)
      expect(getComputedStyle(document.querySelector('.cdoc-cartes')).gridAutoRows).toBe('minmax(min-content, 148px)')
    } finally {
      style.remove()
    }
  })

  // T4-X7-009 — tablette (1180 × 820 et 820 × 1180) : la liste des cartes mesurait 4 px (flex-basis 0 dans une colonne de
  // hauteur automatique) — le rapport d'étude ne s'atteignait pas. Sous 1 300 px, les cartes prennent leur hauteur.
  it('T4-X7-009 — sous 1 300 px, la liste des cartes prend la hauteur de ses cartes (jamais une boîte de 4 px)', async () => {
    const brut = document.createElement('style')
    // ACAL1312 — les `@media` de l'étape vivent dans la feuille 56, importée APRÈS la 55 (index.css) : même ordre ici.
    brut.textContent = ['55-etape-documents.css', '56-coque-responsive.css']
      .map((f) => readFileSync(`src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(brut)
    const regles = [...brut.sheet.cssRules]
    const style = document.createElement('style')
    // L'ORDRE DE LA FEUILLE est gardé : le bloc ≤ 1300 px posé avant les règles de base était battu par elles (rejeu R5D).
    style.textContent = regles.flatMap((r) => (r.type !== 4 ? [r.cssText]
      : /max-width: 1300px/.test(r.conditionText) ? [...r.cssRules].map((x) => x.cssText) : [])).join(' ')
    brut.remove()
    document.head.appendChild(style)
    try {
      servir()
      monter()
      await screen.findByTestId('cal-docs-liste')
      const c = getComputedStyle(document.querySelector('.cdoc-cartes'))
      expect([c.flexGrow, c.flexShrink, c.flexBasis]).toEqual(['0', '0', 'auto'])
      expect(c.overflowY).toBe('visible')
      expect(screen.getAllByTestId('cal-docs-carte')).toHaveLength(5)
    } finally {
      style.remove()
    }
  })

  it('D-ACAL-106 — la note de la colonne ne promet ni devis ni prix à qui n\'a pas `calepinage_gerer`', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const boutique = (permissions) => configureStore({ reducer: { auth: (s = { role: 'technicien', permissions }) => s } })
    servir()
    render(
      <Provider store={boutique(['calepinage_voir'])}>
        <MemoryRouter><EtapeDocuments calepinageId={1} actionDevis={null} /></MemoryRouter>
      </Provider>,
    )
    const note = await screen.findByTestId('cal-docs-info-devis')
    expect(note).toHaveTextContent('Ces documents ne sont pas le devis remis au client.')
    expect(note.textContent).not.toMatch(/prix|Générer le devis/)
  })

  it('D-ACAL-106 — le pied « Générer le devis » de l\'étape : absent pour le Technicien, présent avec calepinage_gerer', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const boutique = (permissions) => configureStore({ reducer: { auth: (s = { role: 'technicien', permissions }) => s } })
    servir()
    const monterAvec = (permissions) => render(
      <Provider store={boutique(permissions)}>
        <MemoryRouter><EtapeDocuments calepinageId={1} actionDevis={<button type="button">Générer le devis</button>} /></MemoryRouter>
      </Provider>,
    )
    const { unmount } = monterAvec(['calepinage_voir', 'calepinage_releve'])
    await screen.findByTestId('cal-docs-controles')
    expect(screen.queryByTestId('cal-etape-documents-devis')).toBeNull()
    unmount()
    monterAvec(['calepinage_voir', 'calepinage_gerer'])
    expect(await screen.findByTestId('cal-etape-documents-devis')).toBeInTheDocument()
  })

  it('ACAL1193 — contrôles visibles de l’écran guidé : au plus 26 (la maquette v2 en dessine 24 ; + les trois lignes de groupe repliées, ACAL1725)', async () => {
    servir()
    const { container } = monter()
    await screen.findByTestId('cal-docs-liste')
    await screen.findByTestId('cal-pret-ligne-visite_validee')
    const n = controlesVisibles(container).length
    // dix « ? », « Régler dans Toit », trois lignes de groupe repliées, « Générer le devis », « Aperçu » + « Télécharger » de la colonne, cinq titres de carte, cinq icônes de téléchargement
    console.info(`ACAL1193 contrôles visibles (écran guidé, 10 contrôles) : ${n} :: ${controlesVisibles(container).map((e) => e.getAttribute('aria-label') || e.textContent.trim()).join(' | ')}`)
    expect(n).toBeLessThanOrEqual(26)
  })
  // Lot 38 (D1-5, D1-7) — la colonne « Documents du projet » ne s'étire plus sur la hauteur des contrôles : au-dessus de 1 300 px
  // elle est alignée en haut avec la hauteur de la fenêtre (maquette v2), donc téléchargements et note bleue sans défilement.
  it('ACAL1834 — au-dessus de 1 300 px, la colonne des documents a sa hauteur de fenêtre, sans s’étirer sur les contrôles', () => {
    const brut = document.createElement('style')
    brut.textContent = readFileSync('src/styles/calepinage/56-coque-responsive.css', 'utf8') // ACAL1312 : les `@media` y sont
    document.head.appendChild(brut)
    const large = [...brut.sheet.cssRules].find((r) => r.type === 4 && /min-width: 1301px/.test(r.conditionText))
    brut.remove()
    expect(large, 'bloc ≥ 1301 px absent').toBeTruthy()
    const regle = [...large.cssRules].find((r) => /cdoc-colonne:last-child/.test(r.selectorText))
    expect(regle.style.alignSelf).toBe('start')
    // la hauteur (`max(…, 100dvh - 104px)`) est ignorée par jsdom : elle se mesure à l'écran (rejeu D1-5 / D1-7)
  })
  // Lot 40 (fidélité Documents, point 1) — « Générer le devis → » et sa légende ne passent plus sous la flottaison.
  it('lot 40 — au-dessus de 900 px, le pied de « Prêt à envoyer ? » colle au bas de la fenêtre', () => {
    const brut = document.createElement('style')
    brut.textContent = readFileSync('src/styles/calepinage/56-coque-responsive.css', 'utf8')
    document.head.appendChild(brut)
    const bloc = [...brut.sheet.cssRules].find((r) => r.type === 4 && /min-width: 901px/.test(r.conditionText)
      && [...r.cssRules].some((x) => x.selectorText === '.cdoc-pret > .cdoc-pied'))
    brut.remove()
    expect(bloc, 'bloc ≥ 901 px du pied absent').toBeTruthy()
    const regle = [...bloc.cssRules].find((x) => x.selectorText === '.cdoc-pret > .cdoc-pied')
    expect(regle.style.position).toBe('sticky')
    expect(regle.style.bottom).toBe('0px')
    expect(regle.style.background).toBe('var(--cal-surface)')
  })
  it('ACAL1193 — niveau essentiel (mode expert éteint) : mêmes contrôles que la mesure d’écran (désactivés compris), au plus 22', async () => {
    servir()
    const { container } = monter()
    await screen.findByTestId('cal-docs-liste')
    await screen.findByTestId('cal-pret-ligne-visite_validee')
    // le sélecteur de `e2e/calepinage-mesures-ecran.spec.js` (SEL), sans filtre sur `disabled`
    const tous = [...container.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')]
      .filter((e) => !e.hidden && !e.closest('[hidden]'))
    const noms = tous.map((e) => e.getAttribute('aria-label') || e.textContent.trim()).join(' | ')
    expect(tous.length, `${tous.length} contrôles visibles (22 au plus) : ${noms}`).toBeLessThanOrEqual(22)
  })
  it('F4 — gabarit de la maquette : aucune marge propre à l’écran, vignettes à plat', async () => {
    const css = readFileSync('src/styles/calepinage/55-etape-documents.css', 'utf8')
      .split(String.fromCharCode(13)).join('')
    const bloc = (sel) => {
      const debut = css.lastIndexOf(`${sel} {`)
      return debut < 0 ? '' : css.slice(debut, css.indexOf('}', debut))
    }
    expect(bloc('.cdoc-ecran')).not.toMatch(/padding/) // le centre de l'atelier donne déjà 24 / 28 px
    // ACAL1725 — plus de défilement interne : la règle est figée par `themeAtelier.test.mjs` (déclarations parsées)
    expect(bloc('.cdoc-pied')).toMatch(/flex: none/) // la légende et « Générer le devis » ne défilent pas
    servir()
    monter()
    await screen.findByTestId('cal-docs-liste')
    expect(document.querySelectorAll('[data-vignette]')).toHaveLength(6) // cinq cartes + la feuille de l'aperçu
  })
  it('ACAL1834 — mode Expert : les MÊMES cartes que l’écran guidé, au même état, et la première page suit la langue choisie en Expert', async () => {
    const lire = async (ecran) => {
      servir()
      const { unmount } = render(<MemoryRouter>{ecran}</MemoryRouter>)
      const liste = await screen.findByTestId('cal-docs-liste')
      await waitFor(() => expect(screen.getByTestId('cal-docs-pastille-plan_pose')).toHaveTextContent('Prêt · PDF'))
      return { html: within(liste).getAllByTestId('cal-docs-carte').map((c) => c.outerHTML), liste, unmount }
    }
    const guide = await lire(<EtapeDocuments calepinageId={1} />)
    guide.unmount()
    const expert = await lire(<DocumentsExpert calepinageId={1} />)
    expect(expert.html).toEqual(guide.html)
    calepinageApi.calepinages.apercuDocument.mockImplementation((id, code, { langue }) => Promise.resolve({ data: `<p>${langue}</p>` }))
    // L93K-1834-2 — l'aperçu, empilé au-dessus des cartes, vient dans la vue avec la carte choisie.
    const amenes = []
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function amener() { amenes.push(this.dataset.document) }
    onTestFinished(() => { Element.prototype.scrollIntoView = avant })
    await userEvent.click(within(expert.liste).getByRole('button', { name: 'Rapport d’étude' }))
    await waitFor(() => expect(amenes).toContain('rapport_etude'))
    await waitFor(() => expect(expert.liste.querySelector('iframe')?.srcdoc).toBe('<p>fr</p>'))
    await userEvent.selectOptions(screen.getByTestId('cal-doc-langue-rapport_etude'), 'en')
    await waitFor(() => expect(expert.liste.querySelector('iframe')?.srcdoc).toBe('<p>en</p>'))
    // J2 : la liste sous les cartes ne répète ni « Télécharger », ni « Aperçu », ni la ligne du DXF ; elle garde la remise, dont l'erreur s'écrit là.
    for (const c of ['bouton-rapport_etude', 'apercu-rapport_etude', 'bouton-plan_pose_pdf', 'sorties-apercu-plan_pose_pdf', 'bouton-note_calcul_pdf', 'sorties-carte-dxf']) expect(screen.queryByTestId(`cal-doc-${c}`)).toBeNull()
    for (const c of ['remettre-rapport_etude', 'remettre-plan_pose_pdf', 'bouton-plan_cablage']) expect(screen.getByTestId(`cal-doc-${c}`)).toBeInTheDocument()
    calepinageApi.calepinages.remettreDocument.mockRejectedValue({ response: { status: 400, data: { code: ['Remise refusée.'] } } })
    await userEvent.click(screen.getByTestId('cal-doc-remettre-plan_pose_pdf'))
    expect(await within(screen.getByTestId('cal-doc-sorties-carte-plan_pose_pdf')).findByText('Remise refusée.')).toBeInTheDocument()
    expect(expert.liste).not.toHaveTextContent('Remise refusée.')
  })
  it('mode Expert : enveloppe `cal-documents-expert` = « Prêt à envoyer ? » (compte `cal-documents-synthese`, groupes) puis le panneau, sans « Générer le devis »', async () => {
    servir()
    render(<MemoryRouter><DocumentsExpert calepinageId={1} enregistreLe="2026-11-23T12:40:00Z" /></MemoryRouter>)
    const racine = screen.getByTestId('cal-documents-expert')
    expect(racine.children).toHaveLength(2)
    expect(await within(racine).findByTestId('cal-pret-a-envoyer')).toBeInTheDocument()
    expect(within(racine).getByTestId('cal-documents-synthese')).toHaveTextContent('9 contrôles sur 10 sont bons.')
    expect(within(racine).getByTestId('cal-pret-groupes')).toBeInTheDocument() // `groupes` relayé
    expect(await within(racine).findByTestId('cal-doc-conception')).toBeInTheDocument() // le panneau d'origine, monté dans la même enveloppe
    expect(within(racine).getAllByTestId('cal-docs-liste')).toHaveLength(1) // ACAL1834 : les cartes, puis ce que l'Expert a en plus
    expect(within(racine).queryByRole('button', { name: 'Générer le devis' })).toBeNull()
    expect(calepinageApi.calepinages.sorties).toHaveBeenCalled() // `enregistreLe` relayé au panneau, qui relit `sorties/`
  })
  it('PretAEnvoyer `filtre` : seule l’étape demandée, compte compris ; sans `groupes` la présentation d’origine', async () => {
    servir()
    render(<MemoryRouter><PretAEnvoyer calepinageId={1} testIdCompte="compte" filtre="electrique" /></MemoryRouter>)
    // tension_froid, ratio_dc_ac, chutes_tension (tous ok) : « Prêt à envoyer », aucun autre contrôle
    expect(await screen.findByTestId('compte')).toHaveTextContent('Prêt à envoyer')
    expect(screen.queryByTestId('cal-pret-ligne-visite_validee')).toBeNull()
    expect(screen.queryByTestId('cal-pret-groupe-electrique')).toBeNull() // pas `groupes` : présentation d'origine
    expect(screen.getByTestId('cal-pret-reussis')).toHaveTextContent('Voir les 3 contrôles réussis')
  })
})

describe('EtapeDocuments — la carte « Schéma électrique » livre le schéma dessiné (ACAL1723)', () => {
  const pret = exempleContrat(APP, 'calepinage_pret_a_envoyer', 'exemple')
  const servirPieceCablagePrete = () => {
    const inventaire = structuredClone(reponseContrat(APP, NOM, 'exemple'))
    const cablage = inventaire.data.documents.find((d) => d.code === 'plan_cablage')
    cablage.disponible = true
    cablage.manque = []
    cablage.motif_indisponible = ''
    calepinageApi.calepinages.documents.mockResolvedValue(inventaire)
    calepinageApi.calepinages.sorties.mockResolvedValue(reponseContrat(APP, 'calepinage_sorties', 'exemple'))
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue({ data: { ...pret, controles: pret.controles.filter((c) => c.etat !== 'bloquant') } })
  }
  const monter = () => render(
    <MemoryRouter>
      <EtapeDocuments calepinageId={1} actionDevis={<button type="button">Générer le devis</button>} />
    </MemoryRouter>,
  )

  it('sans simulation, la carte du schéma est prête quand Électrique le dessine ; le plan de câblage attend', async () => {
    servirPieceCablagePrete()
    const inventaire = await calepinageApi.calepinages.documents()
    Object.assign(inventaire.data.documents.find((d) => d.code === 'plan_cablage'), {
      disponible: false, motif_indisponible: 'Il manque le calcul.',
      manque: [{ champ: 'resultat', libelle: 'Résultat de calcul enregistré (simulation)', ou_saisir: '', onglet: null }] })
    calepinageApi.calepinages.documents.mockResolvedValue(inventaire)
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: { svg: '<svg/>' } })
    monter()
    const bouton = await screen.findByTestId('cal-docs-telecharger-schema')
    await waitFor(() => expect(bouton).not.toBeDisabled())
    fireEvent.click(screen.getByRole('button', { name: 'Schéma électrique' })); expect(screen.getByTestId('cal-docs-plan-cablage-schema')).toBeDisabled()
  })

  it('« Télécharger » de la carte appelle le PDF du schéma unifilaire, jamais le plan de câblage', async () => {
    servirPieceCablagePrete()
    calepinageApi.calepinages.sldPdf.mockResolvedValue({
      data: new Blob(['%PDF']), headers: { 'content-disposition': 'attachment; filename="calepinage-1-schema.pdf"' } })
    const utilisateur = userEvent.setup()
    monter()
    const bouton = await screen.findByTestId('cal-docs-telecharger-schema')
    await waitFor(() => expect(bouton).not.toBeDisabled())
    await utilisateur.click(bouton)
    await waitFor(() => expect(calepinageApi.calepinages.sldPdf).toHaveBeenCalledWith(1, OPTIONS_TELECHARGEMENT))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'calepinage-1-schema.pdf'))
    expect(calepinageApi.calepinages.telechargerDocument).not.toHaveBeenCalled()
  })

  // P94-06 — « Prêt · PDF », puis un refus « pas exportable » au clic : la carte lit la condition servie de l'export.
  it('schéma que l’export refuserait : pas « Prêt », la raison servie, aucun téléchargement', async () => {
    const { refuse, exportable } = documentContrat(APP, NOM).schema_unifilaire
    servirPieceCablagePrete()
    const inventaire = (await calepinageApi.calepinages.documents()).data
    calepinageApi.calepinages.documents.mockResolvedValue({ data: { ...inventaire, schema_unifilaire: refuse } })
    const { unmount } = monter()
    const pastille = await screen.findByTestId('cal-docs-pastille-schema')
    expect(pastille).toHaveTextContent('Pas encore prête')
    expect(screen.getByTestId('cal-docs-motif-schema')).toHaveTextContent(refuse.motif_indisponible)
    expect(screen.getByTestId('cal-docs-telecharger-schema')).toBeDisabled()
    unmount()
    calepinageApi.calepinages.documents.mockResolvedValue({ data: { ...inventaire, schema_unifilaire: exportable } })
    monter()
    expect(await screen.findByTestId('cal-docs-pastille-schema')).toHaveTextContent('Prêt · PDF')
  })

  // D-ACAL-374 — facteur d'émission sans source ou sans date : la carte du rapport dit quel réglage renseigner.
  it('CO₂ omis : la carte du rapport d’étude dit quel réglage renseigner', async () => {
    const { motif } = documentContrat(APP, NOM).co2_omis.facteur_incomplet
    servirPieceCablagePrete()
    const inventaire = (await calepinageApi.calepinages.documents()).data
    calepinageApi.calepinages.documents.mockResolvedValue({ data: { ...inventaire, co2_omis: { motif } } })
    monter()
    expect(await screen.findByTestId('cal-docs-avis-rapport_etude')).toHaveTextContent(motif)
    // … et mène au réglage qui lève l’omission.
    expect(screen.getByTestId('cal-docs-avis-lien-rapport_etude')).toHaveAttribute('href', '/calepinage/reglages#facteur-co2'); fireEvent.click(screen.getByRole('button', { name: 'Rapport d’étude' })); expect(screen.getByTestId('cal-docs-colonne-apercu')).toHaveTextContent(motif) // L93 : entier dans l'aperçu
  })

  it('L93K (ACAL1834) — Expert : la phrase CO₂ une seule fois, sur la carte ; « Rendu 3D » se télécharge', async () => {
    const { motif } = documentContrat(APP, NOM).co2_omis.facteur_incomplet
    servirPieceCablagePrete()
    const inventaire = (await calepinageApi.calepinages.documents()).data
    calepinageApi.calepinages.documents.mockResolvedValue({ data: { ...inventaire, co2_omis: { motif } } })
    calepinageApi.calepinages.sorties.mockResolvedValue({ data: exempleContrat(APP, 'calepinage_sorties') })
    calepinageApi.calepinages.telechargerSortie.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    render(<MemoryRouter><DocumentsExpert calepinageId={1} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-docs-avis-rapport_etude')).toHaveTextContent(motif)
    expect(screen.queryByTestId('cal-doc-co2-omis')).toBeNull()
    await userEvent.click(await screen.findByTestId('cal-doc-bouton-image_3d'))
    await waitFor(() => expect(calepinageApi.calepinages.telechargerSortie.mock.calls.map(([url]) => url))
      .toContain('/api/django/calepinage/calepinages/41/roof-image/fichier/'))
  })

  it('un lien « Plan de câblage » reste à côté de la carte du schéma et télécharge la pièce `plan_cablage`, comme en Expert', async () => {
    servirPieceCablagePrete()
    calepinageApi.calepinages.telechargerDocument.mockResolvedValue({
      data: new Blob(['x']), headers: { 'content-disposition': 'attachment; filename="plan-manuel.pdf"' } })
    const utilisateur = userEvent.setup()
    monter()
    await screen.findAllByTestId('cal-docs-carte'); expect(screen.queryByText('Plan de câblage')).toBeNull() // L93 : comme la maquette
    await utilisateur.click(screen.getByRole('button', { name: 'Schéma électrique' })); const lien = await screen.findByTestId('cal-docs-plan-cablage-schema')
    expect(lien).toHaveTextContent('Plan de câblage'); expect(screen.getByTestId('cal-docs-public-schema')).toHaveTextContent(/^Pour /)
    await waitFor(() => expect(lien).not.toBeDisabled())
    await utilisateur.click(lien)
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'plan-manuel.pdf'))
    expect(downloadBlob).toHaveBeenCalledTimes(1) // le schéma n'est lu que pour son aperçu
    expect(calepinageApi.calepinages.telechargerDocument.mock.calls[0][0]).toEqual(expect.stringContaining('plan'))
  })

  it('R52 (ACAL1726) — la carte Schéma choisie montre la première page du VRAI schéma (les octets de « Télécharger »), jamais le seul modèle de page', async () => {
    servirPieceCablagePrete()
    calepinageApi.calepinages.sldPdf.mockResolvedValue({ data: new Blob(['%PDF']) })
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByRole('button', { name: 'Schéma électrique' }))
    const colonne = screen.getByTestId('cal-docs-colonne-apercu')
    const feuille = await within(colonne).findByTestId('cal-docs-colonne-feuille-pdf')
    expect(feuille.querySelector('img')).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(within(colonne).getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Aperçu de la première page')
    expect(calepinageApi.calepinages.sldPdf).toHaveBeenCalledWith(1, OPTIONS_TELECHARGEMENT)
    // la feuille suit les proportions de la vraie page (un PDF paysage n'est plus noyé dans un cadre portrait)
    expect(feuille.className).toContain('cdoc-feuille-image')
  })

  it('R52 (ACAL1726) — schéma refusé à l’aperçu : le modèle de page reste, dit comme tel, jamais une feuille vide', async () => {
    servirPieceCablagePrete()
    calepinageApi.calepinages.sldPdf.mockRejectedValue(new Error('409'))
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByRole('button', { name: 'Schéma électrique' }))
    await waitFor(() => expect(calepinageApi.calepinages.sldPdf).toHaveBeenCalled())
    const colonne = screen.getByTestId('cal-docs-colonne-apercu')
    expect(within(colonne).getByTestId('cal-docs-colonne-legende')).toHaveTextContent('Modèle de page de ce document')
    expect(within(colonne).queryByTestId('cal-docs-colonne-feuille-pdf')).toBeNull()
  })

  it('R52 (ACAL1726) — feuille à proportions réelles et cartes qui tiennent à la ligne de flottaison (structure de la feuille de style)', () => {
    const css = readFileSync('src/styles/calepinage/55-etape-documents.css', 'utf8').split(String.fromCharCode(13)).join('')
    const bloc = (sel) => {
      const debut = css.lastIndexOf(`${sel} {`)
      return debut < 0 ? '' : css.slice(debut, css.indexOf('}', debut))
    }
    expect(bloc('.cdoc-feuille-image')).toMatch(/aspect-ratio: auto/)
    expect(bloc('.cdoc-feuille-image > img')).toMatch(/height: auto/)
    // la carte ne dépasse pas sa vignette (89 px) + ses marges : 109 px, et non 124, pour que la cinquième tienne
    expect(bloc('.cdoc-carte')).toMatch(/min-height: 109px/)
    // rejeu lot 40 — cartes d'UNE hauteur (132/148/143 vus) : rangées égales, jamais sous leur contenu, sans part flex propre
    expect(css).toMatch(/\.cdoc-cartes \{[^}]*display: grid; grid-auto-rows: minmax\(min-content, 1fr\)/)
    expect(bloc('.cdoc-carte')).not.toMatch(/flex: 1 0 auto/)
  })

  it('« Aperçu » de la colonne ouvre l’onglet AVANT la réponse, y pose le PDF puis révoque l’URL ; un refus ferme l’onglet et est dit sous la carte', async () => {
    servirPieceCablagePrete()
    const onglet = { location: { href: '' }, close: vi.fn(), opener: 'x' }
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => onglet)
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:schema')
    globalThis.URL.revokeObjectURL = vi.fn()
    const minuteurs = vi.spyOn(globalThis, 'setTimeout')
    let rendre
    calepinageApi.calepinages.sldPdf
      .mockResolvedValueOnce({ data: new Blob(['%PDF']) }) // R52 — la première page de l'aperçu de la colonne (choisir la carte la lit)
      .mockImplementationOnce(() => new Promise((resoudre) => { rendre = () => resoudre({ data: new Blob(['%PDF']) }) }))
      .mockRejectedValueOnce({ response: { status: 409, data: { onduleur: 'Le schéma unifilaire n’est pas exportable.' } } })
    const utilisateur = userEvent.setup()
    monter()
    await utilisateur.click(await screen.findByRole('button', { name: 'Schéma électrique' }))
    await waitFor(() => expect(screen.getByTestId('cal-docs-apercu-schema')).not.toBeDisabled())
    await utilisateur.click(screen.getByTestId('cal-docs-apercu-schema'))
    // L'onglet est déjà ouvert alors que le serveur n'a pas encore répondu (le geste du clic n'est pas perdu).
    expect(ouvrir).toHaveBeenCalledWith('', '_blank')
    expect(onglet.opener).toBeNull()
    expect(onglet.location.href).toBe('')
    rendre()
    await waitFor(() => expect(onglet.location.href).toBe('blob:schema'))
    expect(globalThis.URL.revokeObjectURL).not.toHaveBeenCalled()
    const revoquer = minuteurs.mock.calls.find(([, delai]) => delai === 60000)
    expect(revoquer).toBeTruthy()
    revoquer[0]()
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:schema')
    await waitFor(() => expect(screen.getByTestId('cal-docs-apercu-schema')).not.toBeDisabled())
    await utilisateur.click(screen.getByTestId('cal-docs-apercu-schema'))
    expect(await screen.findByText(/n’est pas exportable/)).toBeTruthy()
    expect(onglet.close).toHaveBeenCalledTimes(1)
    ouvrir.mockRestore()
    minuteurs.mockRestore()
  })
})

/* Reprise de 9609fe480 — un autre calepinage est un autre panneau : une lecture de B en échec ne garde rien de A. */
describe('PanneauDocuments — changer de calepinage (reprise 9609fe480)', () => {
  it('A lu, puis B dont la lecture échoue : l’erreur de B, aucune carte de A', async () => {
    calepinageApi.calepinages.documents.mockImplementation((id) => (String(id) === '1'
      ? Promise.resolve(reponseContrat(APP, NOM, 'exemple'))
      : Promise.reject(new Error('lecture refusée'))))
    const { rerender } = render(<MemoryRouter><PanneauDocuments calepinageId={1} /></MemoryRouter>)
    await screen.findByTestId('cal-doc-sortie-rapport_etude')
    rerender(<MemoryRouter><PanneauDocuments calepinageId={7} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-doc-erreur')).toBeTruthy()
    expect(calepinageApi.calepinages.documents).toHaveBeenCalledWith(7, expect.anything())
    expect(screen.queryByTestId('cal-doc-panneau')).toBeNull()
    expect(document.querySelectorAll('[data-testid^="cal-doc-sortie-"]')).toHaveLength(0)
    expect(screen.queryByTestId('cal-doc-empreinte')).toBeNull()
  })
})

it('D107-9 — l’Expert range chaque pièce sous le public servi', async () => {
  servirInventaire('exemple'); calepinageApi.calepinages.sorties.mockResolvedValue(reponseContrat('calepinage', 'calepinage_sorties', 'exemple'))
  const { unmount } = render(<MemoryRouter><PanneauDocuments calepinageId={1} guide /></MemoryRouter>); await screen.findAllByTestId('cal-docs-carte'); expect(screen.queryByText(/Voir les autres/)).toBeNull(); unmount() // L93 : la maquette
  localStorage.setItem('calepinage.mode_expert.anonyme', '1'); render(<MemoryRouter><PanneauDocuments calepinageId={1} guide /></MemoryRouter>); await screen.findByTestId('cal-doc-groupe-client')
  const groupe = (cle) => within(screen.getByTestId(`cal-doc-groupe-${cle}`))
  expect(groupe('client').getByTestId('cal-doc-sortie-rapport_etude').parentElement).toHaveTextContent('Pour le client')
  expect(groupe('distributeur').getByTestId('cal-doc-sorties-carte-note_calcul_pdf')).toBeInTheDocument()
  expect(groupe('interne').getByTestId('cal-doc-bouton-kml')).toBeInTheDocument()
  localStorage.clear()
})

describe('PanneauDocuments — export/import du document de conception (CALX28)', () => {
  it('les deux boutons sont toujours visibles, HORS de l’inventaire (`disponible` ne les gouverne pas)', async () => {
    servirInventaire('exemple_vide') // tout le reste est indisponible ici
    rendre(2)
    expect(await screen.findByTestId('cal-doc-bouton-export-layout')).toBeEnabled()
    expect(screen.getByTestId('cal-doc-bouton-import-layout')).toBeEnabled()
  })

  it('exporter télécharge le document TEL QUEL en JSON', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.exporterConception.mockResolvedValue({
      data: { roof_layout: { version: 2, zones: [] }, layout_hash: 'abc123', schema_version: 2 },
    })
    const utilisateur = userEvent.setup()
    rendre(1)
    await utilisateur.click(await screen.findByTestId('cal-doc-bouton-export-layout'))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.exporterConception).toHaveBeenCalledWith(1)
    expect(downloadBlob.mock.calls[0][1]).toBe('conception-calepinage-1.json')
    const contenu = JSON.parse(await downloadBlob.mock.calls[0][0].text())
    expect(contenu.layout_hash).toBe('abc123')
  })

  it('importer un document valide confirme l’enregistrement', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.importerConception.mockResolvedValue({
      data: { calepinage: 1, layout_hash: 'nouveau-hash', inchange: false },
    })
    const utilisateur = userEvent.setup()
    rendre(1)
    const document = { version: 2, zones: [] }
    const fichier = new File([JSON.stringify(document)], 'conception.json', { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception-confirmation'))
        .toHaveTextContent('Conception importée et enregistrée.')
    })
    expect(calepinageApi.calepinages.importerConception).toHaveBeenCalledWith(1, document)
  })

  // ACAL2062 (rejeu 15, défaut 3) — le serveur nomme l'endroit en mots (`io_layout._phrase_erreur_schema`), plus le chemin pointé.
  it('un document invalide nomme l’endroit du premier défaut en mots, sans chemin pointé, et n’écrase rien', async () => {
    servirInventaire('exemple')
    calepinageApi.calepinages.importerConception.mockRejectedValue({
      response: {
        status: 400,
        data: { 'zones.0.vertices': 'Document refusé : toit 1, sommets : trop peu de sommets.' },
      },
    })
    const utilisateur = userEvent.setup()
    rendre(1)
    const fichier = new File([JSON.stringify({ version: 2, zones: [{}] })], 'conception.json',
      { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception')).toHaveTextContent('Document refusé : toit 1, sommets')
    })
    expect(screen.getByTestId('cal-doc-conception')).not.toHaveTextContent(/zones\.0|\w\.\w|\[|_/)
    expect(screen.queryByTestId('cal-doc-conception-confirmation')).toBeNull()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('T4-X5-009 — un fichier sans toit n’écrase rien et ne remplace qu’après confirmation en mots', async () => {
    servirInventaire('exemple')
    const message = 'Ce fichier ne décrit aucun toit (ni contour ni pan) : l’importer effacerait le toit déjà '
      + 'dessiné. Rien n’a été enregistré.'
    calepinageApi.calepinages.importerConception
      .mockRejectedValueOnce({
        response: { status: 409, data: { roof_layout: message, confirmation_requise: true } },
      })
      .mockResolvedValueOnce({ data: { calepinage: 1, layout_hash: 'h2', inchange: false } })
    const utilisateur = userEvent.setup()
    rendre(1)
    const document = { version: 2, zones: [] }
    const fichier = new File([JSON.stringify(document)], 'conception.json', { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)
    const avis = await screen.findByTestId('cal-doc-conception-remplacement')
    expect(avis).toHaveTextContent('Rien n’a été enregistré.')
    expect(avis).not.toHaveTextContent('confirmation_requise')
    expect(screen.queryByTestId('cal-doc-conception-confirmation')).toBeNull()
    await utilisateur.click(screen.getByTestId('cal-doc-bouton-remplacer-toit'))
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception-confirmation'))
        .toHaveTextContent('Conception importée et enregistrée.')
    })
    expect(calepinageApi.calepinages.importerConception).toHaveBeenLastCalledWith(
      1, { roof_layout: document, remplacer_toit: true })
    expect(screen.queryByTestId('cal-doc-conception-remplacement')).toBeNull()
  })

  it('un JSON illisible est refusé AVANT tout appel serveur, même régime d’erreur', async () => {
    servirInventaire('exemple')
    const utilisateur = userEvent.setup()
    rendre(1)
    const fichier = new File(['{ceci n\'est pas du JSON'], 'conception.json', { type: 'application/json' })
    await utilisateur.upload(await screen.findByTestId('cal-doc-fichier-import-layout'), fichier)
    await waitFor(() => {
      expect(screen.getByTestId('cal-doc-conception')).toHaveTextContent('JSON valide')
    })
    expect(calepinageApi.calepinages.importerConception).not.toHaveBeenCalled()
  })
})
