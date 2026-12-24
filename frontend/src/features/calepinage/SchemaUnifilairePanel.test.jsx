/* CAL195 — le panneau « schéma unifilaire » du module calepinage.

   Ce qui est prouvé ici : l'écran AFFICHE ce que le serveur compose et
   n'invente rien. Le SVG serveur est inséré tel quel ; `svg: null` n'est
   jamais un cadre vide — les motifs du serveur (`manquantes`, `bloquants`)
   sont rendus AU CARACTÈRE PRÈS, jamais reformulés côté écran. */
import { fermetureAtelier, motifFermeture } from './conflitEcriture'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: { schemaUnifilaire: vi.fn(), sldDxf: vi.fn(), sldPdf: vi.fn(), enregistrerEditionSld: vi.fn(),
    // L'étape Documents montée entière (carte DXF, ACAL1721).
    documents: vi.fn(), sorties: vi.fn(), pretAEnvoyer: vi.fn(), resultat: vi.fn(),
    explications: vi.fn(() => Promise.resolve({ data: { entrees: [] } })) } },
}))

vi.mock('./documents/premierePagePdf', () => ({ default: vi.fn(() => Promise.resolve('data:image/png;base64,AAAA')) }))

// CALX236 — `telechargerBlob` est le SEUL point de sortie du navigateur
// (création de l'élément `<a>` + clic) : le mocker prouve QUOI est
// téléchargé (blob + nom), sans dépendre du DOM réel du téléchargement.
const telechargerBlob = vi.fn()
import { SANS_REPONSE } from './electrique/ecritureElectrique'
vi.mock('./exportImage', () => ({
  telechargerBlob: (...args) => telechargerBlob(...args),
}))

import calepinageApi from '../../api/calepinageApi'
import SchemaUnifilairePanel, {
  LARGEUR_CARACTERE, MotifsSchema, PAS_LIGNE_ETIQUETTE, PlancheSchema, SchemaEnBlocs, placeEtiquetteReseau, X_ETIQUETTE_RESEAU, largeurEtiquetteReseau,
} from './SchemaUnifilairePanel'
import {
  motifDuRefusDxf, corpsEdition, couperTexte, designationAffichee, ECHELLE_LISIBLE_MIN, echelleAjustee, echelleDeDepart, estHorsReseau, lignesCartouche, lignesLegende, phraseCoteReseau, planDepuisDocument, planSchemaEnBlocs,
} from './SchemaUnifilairePanel.helpers'
import { documentContrat, exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { fuseauMaroc, heureMaroc } from '../../lib/dateLocale'
import { OPTIONS_TELECHARGEMENT } from './documents/telechargement'
import { cartesGuide, chainesDansLeDxf } from './documents/cartesGuide'
import EtapeDocuments from './documents/EtapeDocuments'

const servir = (data) => {
  calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data })
}

const rendre = () => render(
  <MemoryRouter><SchemaUnifilairePanel calepinageId={12} /></MemoryRouter>,
)

/* CALX236 — jsdom n'implémente ni `getContext('2d')` ni `URL.createObjectURL`
   nativement (même constat que `features/ged/capture.js`) : on les stub
   globalement, comme `CameraCapture.test.jsx`/`DocumentScanCapture.test.jsx`
   du même dépôt. `FakeImage` déclenche `onload` en microtâche — aucun
   décodage d'image réel n'est nécessaire pour prouver le CÂBLAGE de l'export. */
class FakeImage {
  set src(_v) {
    this.width = 300
    this.height = 150
    queueMicrotask(() => this.onload?.())
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  globalThis.Image = FakeImage
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:fake-url')
  globalThis.URL.revokeObjectURL = vi.fn()
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }))
  HTMLCanvasElement.prototype.toBlob = vi.fn((cb) => cb({ type: 'image/png', size: 42 }))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SchemaUnifilairePanel (CAL195)', () => {
  it('insère le SVG composé par le SERVEUR, tel quel', async () => {
    servir({
      calepinage: 12, svg: '<svg data-testid="planche"><title>SLD</title></svg>',
      bloquants: [], manquantes: [],
    })

    rendre()

    const hote = await screen.findByTestId('cal195-svg')
    expect(hote.querySelector('svg')).not.toBeNull()
    expect(hote.textContent).toContain('SLD')
  })

  // Lot 20 — la planche serveur a une largeur propre (width/height en px) : dans le panneau étroit elle était COUPÉE à
  // droite (bandeau « Norme électrique… » compris). La planche défile à l'horizontale dans la largeur du panneau,
  // au lieu d'être rognée ; le panneau, lui, ne déborde pas de sa colonne.
  it('Lot 20 — la planche défile à l’horizontale dans la largeur du panneau, elle n’est pas rognée', async () => {
    servir({
      calepinage: 12, svg: '<svg width="1122" height="794"><text>Calibres et sections non calculés : aucune norme</text></svg>',
      bloquants: [], manquantes: [],
    })

    rendre()

    const hote = await screen.findByTestId('cal195-svg')
    expect(hote.className).toContain('overflow-x-auto')
    expect(hote.className).toContain('max-w-full')
    // Lot 21 — la planche (viewBox gardé) se met à l'échelle du panneau : plus de troncature à droite
    expect(hote.className).toContain('[&>svg]:max-w-full')
    expect(hote.className).toContain('[&>svg]:h-auto')
    expect(hote.className).not.toContain('[&>svg]:max-w-none')
    expect(screen.getByTestId('cal195-panneau').className).toContain('min-w-0')
  })

  // D7 (R86) — la vignette ne montre plus de libellés de 2-4 px : ils sont masqués, et un indice dit où les lire.
  it('D7 — la vignette masque les libellés illisibles et dit de cliquer pour les lire en grand', async () => {
    servir({
      calepinage: 12, svg: '<svg width="1122" height="794"><text>Coffret AC</text></svg>',
      bloquants: [], manquantes: [],
    })

    rendre()

    const vignette = await screen.findByTestId('cal195-svg')
    expect(vignette.className).toContain('[&_text]:hidden')
    expect(screen.getByTestId('cal195-agrandir-indice').textContent).toMatch(/vue agrandie/)
  })

  // R64 — dans l'onglet expert, la planche tient dans la largeur du panneau : une vignette illisible. Un clic
  // l'ouvre en GRAND, dans la planche de l'atelier (`PlancheSchema` : le même SVG, zoom et déplacement).
  it('R64 — un clic sur la vignette ouvre la planche en grand, avec son zoom, et Échap la referme', async () => {
    const user = userEvent.setup()
    servir({
      calepinage: 12, svg: '<svg width="1122" height="794"><text>Coffret AC</text></svg>',
      bloquants: [], manquantes: [],
    })

    rendre()

    const vignette = await screen.findByRole('button', { name: 'Agrandir le schéma unifilaire' })
    expect(vignette).toBe(screen.getByTestId('cal195-svg'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(vignette)

    const grand = await screen.findByRole('dialog')
    const vue = within(grand).getByTestId('csch-svg')
    expect(vue.querySelector('svg')).not.toBeNull()
    expect(vue.textContent).toContain('Coffret AC')
    expect(within(grand).getByRole('button', { name: 'Zoomer' })).toBeTruthy()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Au clavier aussi : la vignette est un bouton (Entrée l'ouvre).
    vignette.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('fiche incomplète : aucun schéma, et les motifs du SERVEUR mot pour mot', async () => {
    servir({
      calepinage: 12, svg: null, bloquants: [],
      manquantes: ['module : Isc (A)', 'onduleur : fenêtre MPPT'],
    })

    rendre()

    expect(await screen.findByTestId('cal195-manquantes')).toBeInTheDocument()
    expect(screen.getByText('module : Isc (A)')).toBeInTheDocument()
    expect(screen.getByText('onduleur : fenêtre MPPT')).toBeInTheDocument()
    expect(screen.queryByTestId('cal195-svg')).toBeNull()
  })

  it('conception non conforme : les bloquants du SERVEUR sont affichés', async () => {
    servir({
      calepinage: 12, svg: null, manquantes: [],
      bloquants: ['MPPT 1 : 3 chaînes pour une entrée admettant 17 A'],
    })

    rendre()

    expect(await screen.findByTestId('cal195-bloquants')).toBeInTheDocument()
    expect(screen.getByText(
      'MPPT 1 : 3 chaînes pour une entrée admettant 17 A')).toBeInTheDocument()
  })

  it('aucun schéma et aucun motif : on le dit, sans cadre vide', async () => {
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: [] })

    rendre()

    expect(await screen.findByTestId('cal195-sans-motif')).toBeInTheDocument()
    expect(screen.queryByTestId('cal195-svg')).toBeNull()
  })
})

describe('SchemaUnifilairePanel — croquis de principe grisé (ACAL1028)', () => {
  it('aucun onduleur désigné : le titre ne dit pas « fiche incomplète », le motif du serveur reste mot pour mot', async () => {
    const motif = 'onduleur : aucun onduleur désigné — désignez-le dans l’onglet Matériel électrique'
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: [motif] })

    rendre()

    const liste = await screen.findByTestId('cal195-manquantes')
    expect(within(liste).queryByText('Fiche technique incomplète')).toBeNull()
    expect(within(liste).getByText('Onduleur à désigner')).toBeInTheDocument()
    expect(screen.getByText(motif)).toBeInTheDocument()
  })

  // Lot 22 (reprise 5ba094734) — rien n'est posé : rien n'est « non conforme », le schéma n'est simplement pas encore là.
  const SANS_PANNEAU = 'Aucun panneau n\'est posé : posez les panneaux à l\'étape Panneaux, le schéma se dessinera ensuite.'
  const SANS_CHAINE = 'les chaînes de ce calepinage ne sont pas calculées, le schéma unifilaire n\'a donc rien à dessiner — '
    + 'ouvrez l\'étape Électrique pour voir ce qui manque.'

  it('aucun panneau posé : « Schéma pas encore disponible », jamais « non conforme », la phrase du serveur mot pour mot', async () => {
    servir({ calepinage: 12, svg: null, bloquants: [SANS_PANNEAU], manquantes: [] })

    rendre()

    const liste = await screen.findByTestId('cal195-bloquants')
    expect(within(liste).getByText('Schéma pas encore disponible')).toBeInTheDocument()
    expect(screen.queryByText(/non conforme/i)).toBeNull()
    expect(screen.getByText(SANS_PANNEAU)).toBeInTheDocument()
    // La page autonome ne sait pas ouvrir une étape de l'atelier : aucun lien.
    expect(screen.queryByRole('button', { name: 'Aller à l’étape Panneaux' })).toBeNull()
  })

  it('chaînes non calculées : même titre ; un vrai bloquant reste « Conception non conforme »', () => {
    render(<MotifsSchema donnees={{ bloquants: [SANS_CHAINE], manquantes: [] }} />)
    expect(screen.getByText('Schéma pas encore disponible')).toBeInTheDocument()
    expect(screen.queryByText(/non conforme/i)).toBeNull()
    cleanup()
    render(<MotifsSchema donnees={{ bloquants: ['MPPT 1 : 3 chaînes pour une entrée admettant 17 A'], manquantes: [] }} />)
    expect(screen.getByText('Conception non conforme')).toBeInTheDocument()
  })

  it('aucun panneau posé, dans l’atelier : le lien « Aller à l’étape Panneaux » appelle la navigation fournie', () => {
    const onPoserPanneaux = vi.fn()
    render(<MotifsSchema donnees={{ bloquants: [SANS_PANNEAU], manquantes: [] }} onPoserPanneaux={onPoserPanneaux} />)
    fireEvent.click(screen.getByRole('button', { name: 'Aller à l’étape Panneaux' }))
    expect(onPoserPanneaux).toHaveBeenCalledTimes(1)
  })

  it('fiche incomplète : croquis et légende AU-DESSUS de la liste, sans aucune valeur ni nombre', async () => {
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: ['module : Isc (A)'] })

    rendre()

    const croquis = await screen.findByTestId('acal1028-croquis')
    expect(screen.getByTestId('acal1028-legende')).toHaveTextContent(
      'Croquis de principe, sans valeur : votre schéma s’affichera quand les champs ci-dessous seront remplis.')
    expect(croquis.textContent).not.toMatch(/\d/)
    const liste = screen.getByTestId('cal195-manquantes')
    expect(croquis.compareDocumentPosition(liste) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // La liste du serveur reste mot pour mot.
    expect(screen.getByText('module : Isc (A)')).toBeInTheDocument()
  })

  it('ACAL1427 — croquis : cinq libellés en texte réel (14 px) dans une colonne, jamais un SVG mis à l’échelle', async () => {
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: ['module : Isc (A)'] })
    rendre()
    const croquis = await screen.findByTestId('acal1028-croquis')
    expect(croquis.querySelector('svg')).toBeNull()
    for (const nom of ['Modules', 'Coffret DC', 'Onduleur', 'Protections AC', 'Réseau']) {
      expect(within(croquis).getByText(nom)).toHaveClass('text-sm')
    }
    expect(within(croquis).getByRole('list')).toHaveClass('flex-col')
  })

  it('ACAL1427 — sous le croquis, la liste des 11 champs servis reste entière, mot pour mot', async () => {
    const onze = Array.from({ length: 11 }, (_, i) => `module : champ manquant ${i + 1}`)
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: onze })
    rendre()
    await screen.findByTestId('acal1028-croquis')
    const liste = screen.getByTestId('cal195-manquantes')
    for (const motif of onze) expect(within(liste).getByText(motif)).toBeInTheDocument()
    expect(within(liste).getAllByText(/^module : champ manquant \d+$/)).toHaveLength(11)
  })

  it('bloquants seuls, schéma réel ou rien à dire : aucun croquis', async () => {
    servir({ calepinage: 12, svg: null, manquantes: [], bloquants: ['MPPT 1 : 3 chaînes'] })
    rendre()
    await screen.findByTestId('cal195-bloquants')
    expect(screen.queryByTestId('acal1028-croquis')).toBeNull()
    cleanup()

    servir({ calepinage: 12, svg: '<svg><title>SLD</title></svg>', bloquants: [], manquantes: ['reste un manque'] })
    rendre()
    await screen.findByTestId('cal195-svg')
    expect(screen.queryByTestId('acal1028-croquis')).toBeNull()
    cleanup()

    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: [] })
    rendre()
    await screen.findByTestId('cal195-sans-motif')
    expect(screen.queryByTestId('acal1028-croquis')).toBeNull()
  })
})

describe('SchemaUnifilairePanel — export PNG/SVG depuis le navigateur (CALX236)', () => {
  it('le bouton d’export est ABSENT tant que `svg` vaut `null`', async () => {
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: [] })

    rendre()

    await screen.findByTestId('cal195-sans-motif')
    expect(screen.queryByTestId('calx236-export')).toBeNull()
    expect(screen.queryByTestId('calx236-exporter-png')).toBeNull()
  })

  it('le clic appelle UNE FOIS l’export, et le nom de fichier porte la référence du calepinage', async () => {
    servir({
      calepinage: 12, svg: '<svg data-testid="planche"><title>SLD</title></svg>',
      bloquants: [], manquantes: [],
    })
    const user = userEvent.setup()

    rendre()

    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx236-exporter-png'))

    await vi.waitFor(() => expect(telechargerBlob).toHaveBeenCalledTimes(1))
    const [blob, nom] = telechargerBlob.mock.calls[0]
    expect(blob.type).toBe('image/png')
    expect(nom).toBe('calepinage-12-schema-unifilaire.png')
    expect(screen.queryByTestId('calx236-erreur-export')).toBeNull()
  })

  it('aucun appel réseau supplémentaire pour le PNG : `schemaUnifilaire` n’est appelée qu’UNE fois', async () => {
    servir({
      calepinage: 12, svg: '<svg data-testid="planche"><title>SLD</title></svg>',
      bloquants: [], manquantes: [],
    })
    const user = userEvent.setup()

    rendre()

    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx236-exporter-png'))
    await vi.waitFor(() => expect(telechargerBlob).toHaveBeenCalledTimes(1))

    expect(calepinageApi.calepinages.schemaUnifilaire).toHaveBeenCalledTimes(1)
  })

  it('le lien SVG télécharge le TEXTE déjà reçu, tel quel', async () => {
    const svg = '<svg data-testid="planche"><title>SLD</title></svg>'
    servir({ calepinage: 7, svg, bloquants: [], manquantes: [] })
    const user = userEvent.setup()

    rendre()

    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx236-telecharger-svg'))

    expect(telechargerBlob).toHaveBeenCalledTimes(1)
    const [blob, nom] = telechargerBlob.mock.calls[0]
    expect(blob.type).toBe('image/svg+xml;charset=utf-8')
    expect(nom).toBe('calepinage-7-schema-unifilaire.svg')
  })

  it('un échec de rastérisation revient en MOTIF affichable, jamais un écran cassé', async () => {
    servir({
      calepinage: 12, svg: '<svg data-testid="planche"><title>SLD</title></svg>',
      bloquants: [], manquantes: [],
    })
    HTMLCanvasElement.prototype.toBlob = vi.fn((cb) => cb(null))
    const user = userEvent.setup()

    rendre()

    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx236-exporter-png'))

    expect(await screen.findByTestId('calx236-erreur-export')).toHaveTextContent(
      'Rendu PNG indisponible',
    )
    expect(telechargerBlob).not.toHaveBeenCalled()
  })
})

/* CALX235 — le troisième bouton : le DXF, produit par le SERVEUR depuis le
   même dessin (le SVG et le DXF ne peuvent donc pas diverger). C'est le SEUL
   appel réseau de ce panneau, et le seul export que le navigateur ne sait pas
   fabriquer seul. */
describe('SchemaUnifilairePanel — export DXF (CALX235/236)', () => {
  const AVEC_SCHEMA = {
    calepinage: 7, svg: '<svg data-testid="planche"><title>SLD</title></svg>',
    bloquants: [], manquantes: [],
  }

  it('le bouton DXF est ABSENT tant que `svg` vaut `null`', async () => {
    servir({ calepinage: 12, svg: null, bloquants: [], manquantes: [] })

    rendre()

    await screen.findByTestId('cal195-sans-motif')
    expect(screen.queryByTestId('calx235-telecharger-dxf')).toBeNull()
  })

  it('le clic télécharge le fichier du SERVEUR, nommé d’après le calepinage', async () => {
    servir(AVEC_SCHEMA)
    const fichier = { type: 'image/vnd.dxf', size: 128 }
    calepinageApi.calepinages.sldDxf.mockResolvedValue({ data: fichier })
    const user = userEvent.setup()

    rendre()

    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx235-telecharger-dxf'))

    await vi.waitFor(() => expect(telechargerBlob).toHaveBeenCalledTimes(1))
    // L'appel porte l'identifiant de l'ÉCRAN (la route), le nom de fichier la
    // référence que CETTE réponse publie : les deux ne se confondent pas.
    expect(calepinageApi.calepinages.sldDxf).toHaveBeenCalledWith(12, OPTIONS_TELECHARGEMENT)
    const [blob, nom] = telechargerBlob.mock.calls[0]
    expect(blob).toBe(fichier)
    expect(nom).toBe('calepinage-7-schema-unifilaire.dxf')
  })

  it('ACAL1301 — « Télécharger (PDF) » livre le PDF du serveur ; un refus 409 le rend indisponible avec sa raison', async () => {
    servir(AVEC_SCHEMA)
    const fichier = { type: 'application/pdf', size: 64 }
    calepinageApi.calepinages.sldPdf.mockResolvedValueOnce({ data: fichier })
    const user = userEvent.setup()
    rendre()
    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx235-telecharger-pdf'))
    await vi.waitFor(() => expect(telechargerBlob).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.sldPdf).toHaveBeenCalledWith(12, OPTIONS_TELECHARGEMENT)
    expect(telechargerBlob.mock.calls[0][0]).toBe(fichier)
    expect(telechargerBlob.mock.calls[0][1]).toBe('calepinage-7-schema-unifilaire.pdf')
    const motif = 'schema : aucun onduleur désigné — aucun PDF produit.'
    calepinageApi.calepinages.sldPdf.mockRejectedValueOnce({
      response: { status: 409, data: { text: async () => JSON.stringify({ schema: motif }) } },
    })
    await user.click(screen.getByTestId('calx235-telecharger-pdf'))
    expect(await screen.findByTestId('calx235-pdf-indisponible')).toHaveTextContent(motif)
    expect(screen.getByTestId('calx235-telecharger-pdf')).toBeDisabled()
    expect(telechargerBlob).toHaveBeenCalledTimes(1)
  })

  it('un DXF trop long dit le délai en français (R3)', async () => {
    servir(AVEC_SCHEMA)
    calepinageApi.calepinages.sldDxf.mockRejectedValue({ code: 'ECONNABORTED' })
    const user = userEvent.setup()
    rendre()
    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx235-telecharger-dxf'))
    expect(await screen.findByTestId('calx236-erreur-export'))
      .toHaveTextContent("Le serveur n'a pas fini de préparer ce document en 2 minutes.")
  })

  it('un refus du serveur affiche SON motif, jamais un motif reformulé', async () => {
    servir(AVEC_SCHEMA)
    const motif = 'module : Isc (A) manque sur la fiche — aucun DXF produit.'
    calepinageApi.calepinages.sldDxf.mockRejectedValue({
      response: {
        status: 400,
        data: { text: async () => JSON.stringify({ schema: motif }) },
      },
    })
    const user = userEvent.setup()

    rendre()

    await screen.findByTestId('cal195-svg')
    await user.click(screen.getByTestId('calx235-telecharger-dxf'))

    expect(await screen.findByTestId('calx236-erreur-export'))
      .toHaveTextContent(motif)
    expect(telechargerBlob).not.toHaveBeenCalled()
  })

  it('motifDuRefusDxf ne devine rien quand le corps est illisible', async () => {
    await expect(motifDuRefusDxf(new Error('réseau')))
      .resolves.toContain('n’a pas pu être produit')
  })
})

/* ACAL161 — l'éditeur de libellés et de repères. Les réponses viennent de l'exemple COMMITTÉ
   `calepinage_sld.json` (avant et après édition), jamais d'un objet tapé à la main. */
describe('SchemaUnifilairePanel — édition des libellés et repères (ACAL161)', () => {
  const AVANT = exempleContrat('calepinage', 'calepinage_sld', 'exemple')
  const APRES = exempleContrat('calepinage', 'calepinage_sld', 'exemple_apres_edition')
  const REFUS = exempleContrat('calepinage', 'calepinage_sld', 'refus_clef_inconnue')
  const champ = (rubrique, clef) => document.getElementById(`acal161-${rubrique}-${clef}`)

  it('modifier un libellé poste {libelles:{clef:texte}} et le SVG relu porte le texte', async () => {
    servir({ ...AVANT, svg: '<svg><text>Avant</text></svg>' })
    calepinageApi.calepinages.enregistrerEditionSld.mockResolvedValue({
      data: { ...APRES, svg: '<svg><text>Comptage renommé</text></svg>' },
    })

    rendre()
    // R64 D4 — chaque bloc est nommé par son libellé de la planche, jamais par sa clef technique.
    const champLibelle = await screen.findByLabelText('Libellé — Comptage de production')
    expect(screen.getByLabelText('Repère — Comptage de production')).toBeInTheDocument()
    const edition = screen.getByTestId('acal161-edition')
    for (const bloc of AVANT.blocs) {
      expect(within(edition).queryByText(new RegExp(`— ${bloc.clef}$`))).toBeNull()
    }
    await userEvent.clear(champLibelle)
    await userEvent.type(champLibelle, 'Comptage renommé')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))

    expect(calepinageApi.calepinages.enregistrerEditionSld)
      .toHaveBeenCalledWith(12, { libelles: { compteur_production: 'Comptage renommé' } }, { suppressErrorToast: true })
    // Le SVG relu (réponse du POST, édition appliquée) porte le texte.
    expect(await screen.findByText('Comptage renommé', { selector: 'text' })).toBeInTheDocument()
    expect(calepinageApi.calepinages.schemaUnifilaire).toHaveBeenCalledTimes(1)
  })

  it('délai dépassé sur l’édition : la planche est relue et dit ce qui est enregistré, sans refus', async () => {
    servir(AVANT)
    calepinageApi.calepinages.enregistrerEditionSld.mockRejectedValue({ code: 'ECONNABORTED' })

    rendre()
    await screen.findByTestId('acal161-edition')
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({
      data: {
        ...APRES,
        svg: '<svg><text>Comptage renommé</text></svg>',
        blocs: AVANT.blocs.map((b) => (b.clef === 'compteur_production' ? { ...b, titre: 'Comptage renommé' } : b)),
      },
    })
    await userEvent.clear(champ('libelles', 'compteur_production'))
    await userEvent.type(champ('libelles', 'compteur_production'), 'Comptage renommé')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))

    expect(await screen.findByText('Comptage renommé', { selector: 'text' })).toBeInTheDocument()
    expect(screen.queryByTestId('acal161-bandeau')).toBeNull()
  })

  const delaiPuisRelu = async (titre) => {
    servir(AVANT)
    calepinageApi.calepinages.enregistrerEditionSld.mockRejectedValue({ code: 'ECONNABORTED' })
    rendre()
    await screen.findByTestId('acal161-edition')
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({
      data: { ...AVANT, svg: '<svg><text>Relu</text></svg>', blocs: AVANT.blocs.map((b) => (b.clef === 'compteur_production' ? { ...b, titre } : b)) },
    })
  }

  it('délai dépassé, libellé tapé avec des espaces en trop : le serveur les réduit, c’est enregistré', async () => {
    await delaiPuisRelu('Comptage renommé')
    await userEvent.clear(champ('libelles', 'compteur_production'))
    await userEvent.type(champ('libelles', 'compteur_production'), 'Comptage  renommé ')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))
    expect(await screen.findByText('Relu', { selector: 'text' })).toBeInTheDocument()
    expect(screen.queryByTestId('acal161-bandeau')).toBeNull()
  })

  it('délai dépassé, libellé vidé : « pas confirmé », jamais « n’apparaît pas enregistrée »', async () => {
    await delaiPuisRelu('Comptage de production')
    await userEvent.clear(champ('libelles', 'compteur_production'))
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))
    expect((await screen.findByTestId('acal161-bandeau')).textContent).toBe(SANS_REPONSE)
  })

  it('délai dépassé et relecture en échec : un seul message, la relecture ne pose pas de bulle', async () => {
    await delaiPuisRelu('Comptage de production')
    calepinageApi.calepinages.schemaUnifilaire.mockRejectedValue(new Error('coupé'))
    await userEvent.type(champ('libelles', 'compteur_production'), ' bis')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))
    expect((await screen.findByTestId('acal161-bandeau')).textContent).toBe(SANS_REPONSE)
    expect(calepinageApi.calepinages.schemaUnifilaire).toHaveBeenLastCalledWith(12, { suppressErrorToast: true })
  })

  it('un repère modifié part, un champ vidé envoie null, sans toucher = aucun envoi', async () => {
    servir(AVANT)
    calepinageApi.calepinages.enregistrerEditionSld.mockResolvedValue({ data: APRES })

    rendre()
    await screen.findByTestId('acal161-edition')
    expect(screen.getByTestId('acal161-enregistrer')).toBeDisabled()

    await userEvent.clear(champ('reperes', 'ddr'))
    await userEvent.type(champ('reperes', 'disjoncteur_ac'), 'QAC2')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))

    const [, corps] = calepinageApi.calepinages.enregistrerEditionSld.mock.calls[0]
    expect(corps).toEqual({ reperes: { ddr: null, disjoncteur_ac: 'QAC1QAC2' } })
  })

  it('refus nommé sous le champ visé, mot pour mot', async () => {
    servir(AVANT)
    calepinageApi.calepinages.enregistrerEditionSld.mockRejectedValue({ response: { status: 400, data: REFUS } })

    rendre()
    await screen.findByTestId('acal161-edition')
    await userEvent.type(champ('libelles', 'ddr'), ' x')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))

    // La clef du refus de l'exemple est `edition.positions.coffret_ac` : aucune ligne ne la porte,
    // le message reste visible en bandeau, jamais avalé.
    expect(await screen.findByTestId('acal161-bandeau')).toHaveTextContent(REFUS['edition.positions.coffret_ac'])
  })

  it('un libellé refusé s’affiche sous son champ', async () => {
    servir(AVANT)
    calepinageApi.calepinages.enregistrerEditionSld.mockRejectedValue({
      response: { status: 400, data: { 'edition.libelles.ddr': 'Le libellé « ddr » ne peut pas contenir de montant.' } },
    })

    rendre()
    await screen.findByTestId('acal161-edition')
    await userEvent.type(champ('libelles', 'ddr'), ' 1000 MAD')
    await userEvent.click(screen.getByTestId('acal161-enregistrer'))

    expect(await screen.findByTestId('acal161-erreur-libelles-ddr')).toHaveTextContent('montant')
  })

  it('aucun éditeur sans bloc dessiné (svg nul)', async () => {
    servir({ calepinage: 12, svg: null, blocs: [], edition: {}, bloquants: [], manquantes: ['fiche'] })

    rendre()
    await screen.findByTestId('cal195-panneau')
    expect(screen.queryByTestId('acal161-edition')).toBeNull()
  })

  it('corpsEdition ne renvoie que les rubriques modifiées', () => {
    const blocs = [{ clef: 'a', titre: 'A', repere: '' }]
    expect(corpsEdition(blocs, { libelles: { a: 'A' }, reperes: {} })).toEqual({})
    expect(corpsEdition(blocs, { libelles: {}, reperes: { a: 'R1' } })).toEqual({ reperes: { a: 'R1' } })
  })
})

/* ── ACAL1301 — le sous-écran « Schéma » : planche, légende et cartouche (maquette `Schema.dc.html`) ── */
describe('PlancheSchema, légende et cartouche (ACAL1301)', () => {
  const SVG = exempleContrat('calepinage', 'calepinage_sld').svg

  it('la planche insère le SVG SERVI entier, avec zoom ± et déplacement au clavier', async () => {
    render(<PlancheSchema balisage={{ __html: SVG }} note="Dessiné tout seul à partir du raccordement : 2 chaînes de 6 panneaux." />)
    const vue = screen.getByTestId('csch-vue')
    // Le SVG servi, entier : son `viewBox` est gardé (la planche le cadre sans le couper).
    expect(screen.getByTestId('csch-svg').querySelector('svg[viewBox="0 0 842 595"]')).not.toBeNull()
    expect(screen.getByTestId('csch-svg')).toHaveTextContent('Champ PV')
    expect(screen.getByRole('heading', { name: 'Schéma électrique' })).toBeTruthy()
    expect(screen.getByText('Des panneaux jusqu’au réseau · sans échelle')).toBeTruthy()
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Zoomer' }))
    expect(vue).toHaveAttribute('data-echelle', '1.25')
    await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
    await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
    expect(vue).toHaveAttribute('data-echelle', '0.8')
    vue.focus()
    await u.keyboard('{ArrowLeft}')
    expect(screen.getByTestId('csch-svg').style.transform).toContain('translate(40px, 0px)')
    expect(screen.getByText(/2 chaînes de 6 panneaux/)).toBeTruthy()
  })

  it('S2 — echelleAjustee : tout le dessin tient dans le cadre, jamais agrandi, 1 sans mesure', () => {
    expect(echelleAjustee(296, 872)).toBe(0.339)
    expect(echelleAjustee(436, 872)).toBe(0.5)
    expect(echelleAjustee(1200, 872)).toBe(1)
    expect(echelleAjustee(0, 872)).toBe(1)
    expect(echelleAjustee(undefined, 872)).toBe(1)
    expect(echelleAjustee(300, null)).toBe(1)
  })

  it('S2 — echelleDeDepart : plancher lisible 9/12 = 0,75 (le plus petit texte du dessin fait 12 px)', () => {
    expect(ECHELLE_LISIBLE_MIN).toBe(0.75)
    expect(echelleDeDepart(echelleAjustee(340, 872))).toBe(0.75) // téléphone : 0,389 -> plancher
    expect(echelleDeDepart(echelleAjustee(436, 872))).toBe(0.75) // 0,5 -> plancher
    expect(echelleDeDepart(echelleAjustee(780, 872))).toBe(0.894) // tablette empilée : ajustement pur
    expect(echelleDeDepart(echelleAjustee(1200, 872))).toBe(1)
  })

  it('S3 — echelleAjustee sur les DEUX dimensions : la plus petite des deux, le bas n’est jamais coupé', () => {
    expect(echelleAjustee(668, 872, 400, 640)).toBe(0.625) // tablette portrait : la hauteur limite (0,766 en largeur)
    expect(echelleAjustee(668, 872, 700, 640)).toBe(0.766) // hauteur suffisante : la largeur seule
    expect(echelleAjustee(1200, 872, 900, 640)).toBe(1)
    expect(echelleAjustee(668, 872, 0, 640)).toBe(0.766) // hauteur non mesurée : largeur seule
    expect(echelleAjustee(668, 872, 400, null)).toBe(0.766)
  })

  it('S3 — cadre mesuré en hauteur : l’échelle de départ la prend en compte et la vue réclame la hauteur du dessin', async () => {
    const haut = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(560)
    await avecCadre(780, async () => {
      render(<PlancheSchema dessin={<svg />} largeurDessin={872} hauteurDessin={800} />)
      const vue = screen.getByTestId('csch-vue')
      // largeur : 0,894 ; hauteur : 560 / 800 = 0,7 -> 0,7 est sous le plancher 0,75 : départ à 0,75
      await waitFor(() => expect(vue).toHaveAttribute('data-echelle', '0.75'))
      expect(vue.style.getPropertyValue('--csch-h-dessin')).toBe('600px')
    })
    haut.mockRestore()
  })

  const avecCadre = async (largeur, essai) => {
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(largeur)
    const ancien = globalThis.ResizeObserver
    globalThis.ResizeObserver = class { observe() {} disconnect() {} }
    try { await essai() } finally {
      clientWidth.mockRestore()
      globalThis.ResizeObserver = ancien
    }
  }

  it('S2 — cadre de tablette empilée (780 px) : le schéma en blocs tient en entier (ajustement pur), centré, le zoom reprend', async () => {
    await avecCadre(780, async () => {
      render(<PlancheSchema dessin={<svg />} largeurDessin={872} />)
      const vue = screen.getByTestId('csch-vue')
      await waitFor(() => expect(vue).toHaveAttribute('data-echelle', '0.894'))
      // P90-10 — l'échelle est portée par la taille du dessin : la boîte prend la taille DESSINÉE.
      expect(parseFloat(screen.getByTestId('csch-blocs').style.width)).toBeCloseTo(872 * 0.894, 3)
      expect(parseFloat(screen.getByTestId('csch-blocs').style.marginLeft)).toBeCloseTo(-436 * 0.894, 3)
      await userEvent.setup().click(screen.getByRole('button', { name: 'Zoomer' }))
      expect(Number(vue.getAttribute('data-echelle'))).toBeCloseTo(0.894 * 1.25, 3)
    })
  })

  it('S2 — téléphone (cadre 340 px) : départ au plancher lisible 0,75, calé à gauche ; le dézoom va jusqu’à l’ajustement complet', async () => {
    await avecCadre(340, async () => {
      render(<PlancheSchema dessin={<svg />} largeurDessin={872} />)
      const vue = screen.getByTestId('csch-vue')
      await waitFor(() => expect(vue).toHaveAttribute('data-echelle', '0.75'))
      const blocs = screen.getByTestId('csch-blocs')
      expect(blocs.style.left).toBe('0px')
      expect(blocs.style.transformOrigin).toBe('top left')
      const u = userEvent.setup()
      await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
      await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
      await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
      expect(Number(vue.getAttribute('data-echelle'))).toBeCloseTo(0.389, 2) // l'ajustement complet : tout le dessin visible
      expect(screen.getByRole('button', { name: 'Dézoomer' })).toBeDisabled()
    })
  })

  it('P90-1/2 — vue de tablette 500×376 : dessin 872×640 trop grand pour rester lisible, on le dit ; « Ajuster » revient à l’ouverture', async () => {
    const haut = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(376)
    await avecCadre(500, async () => {
      render(<PlancheSchema dessin={<svg />} largeurDessin={872} hauteurDessin={640} />)
      const vue = screen.getByTestId('csch-vue')
      await waitFor(() => expect(screen.getByTestId('csch-deborde')).toHaveTextContent('faites-le glisser'))
      expect(vue).toHaveAttribute('data-echelle', '0.75')
      const u = userEvent.setup()
      await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
      await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
      // 0,75 → 0,6 → l'ajustement complet (0,573), plus un 0,5 qui le sautait.
      expect(vue).toHaveAttribute('data-echelle', '0.573')
      vue.focus()
      await u.keyboard('{ArrowLeft}')
      await u.click(screen.getByRole('button', { name: 'Ajuster' }))
      expect(vue).toHaveAttribute('data-echelle', '0.75')
      expect(screen.getByTestId('csch-blocs').style.transform).toContain('translate(0px, 0px)')
    })
    haut.mockRestore()
  })

  it('P90-1 — vue assez grande : tout le dessin tient à l’ouverture, sans phrase de défilement', async () => {
    await avecCadre(780, async () => {
      render(<PlancheSchema dessin={<svg />} largeurDessin={872} />)
      await waitFor(() => expect(screen.getByTestId('csch-vue')).toHaveAttribute('data-echelle', '0.894'))
      expect(screen.queryByTestId('csch-deborde')).toBeNull()
    })
  })

  it('P90-10 — dessin et texte suivent UNE transformation : le `viewBox` du SVG, jamais un `scale()` CSS par-dessus', async () => {
    const plan = { ...planSchemaEnBlocs(exempleContrat('calepinage', 'calepinage_sld'), exempleContrat('calepinage', 'calepinage_resultat')), largeur: 872, hauteur: 640 }
    await avecCadre(780, async () => {
      render(<PlancheSchema dessin={<SchemaEnBlocs plan={plan} />} largeurDessin={872} hauteurDessin={640} />)
      await waitFor(() => expect(screen.getByTestId('csch-vue')).toHaveAttribute('data-echelle', '0.894'))
      const blocs = screen.getByTestId('csch-blocs')
      const svg = blocs.querySelector('svg')
      expect(blocs.style.transform).not.toContain('scale')
      expect(svg.getAttribute('viewBox')).toBe('0 0 872 640')
      expect(parseFloat(svg.style.width)).toBeCloseTo(872 * 0.894, 3)
      expect(parseFloat(svg.style.height)).toBeCloseTo(640 * 0.894, 3)
    })
  })

  it('P90-3 — le zoom des blocs ne suit pas dans le schéma détaillé, et se retrouve au retour', async () => {
    const u = userEvent.setup()
    const blocs = <PlancheSchema dessin={<svg />} largeurDessin={872} />
    const { rerender } = render(blocs)
    const echelle = () => screen.getByTestId('csch-vue').getAttribute('data-echelle')
    await u.click(screen.getByRole('button', { name: 'Dézoomer' }))
    expect(echelle()).toBe('0.8')
    rerender(<PlancheSchema balisage={{ __html: SVG }} />)
    expect(echelle()).toBe('1')
    await u.click(screen.getByRole('button', { name: 'Zoomer' }))
    rerender(blocs)
    expect(echelle()).toBe('0.8')
  })

  it('sans SVG : pas de zoom, les motifs (enfants) à la place', () => {
    render(<PlancheSchema balisage={null}><p>motif du serveur</p></PlancheSchema>)
    expect(screen.queryByRole('button', { name: 'Zoomer' })).toBeNull()
    expect(screen.getByText('motif du serveur')).toBeTruthy()
  })

  it('la légende ne nomme que les signes du SVG servi', () => {
    const plein = '<svg><line x1="0" y1="0" x2="1" y2="1" stroke="#1f3a5f"/></svg>'
    expect(lignesLegende(plein).map((l) => l.cle)).toEqual(['liaison'])
    const complet = `${plein.slice(0, -6)}<line x1="0" y1="0" x2="1" y2="0" stroke-dasharray="4 3"/><text>6,0 mm²</text></svg>`
    expect(lignesLegende(complet).map((l) => l.libelle)).toEqual([
      'Liaison entre deux organes', 'Liaison à la terre', 'Section du câble, puis sa longueur'])
    expect(lignesLegende(null)).toEqual([])
  })

  it('le cartouche lit le détail SERVI ; un champ non servi est omis (jamais une valeur inventée)', () => {
    const detail = structuredClone(exempleContrat('calepinage', 'calepinage_detail'))
    const le = detail.versions.derniere_le
    const heure = heureMaroc(le) // P94-08 — l'heure du Maroc, celle des documents
    expect(lignesCartouche(detail)).toEqual([
      { libelle: 'Projet', valeur: 'Toiture — bâtiment principal — Casablanca' },
      { libelle: 'Date', valeur: new Date(le).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: fuseauMaroc(le) }) },
      { libelle: 'Version', valeur: `Enregistrée à ${heure}` }, // l'empreinte technique n'est plus montrée quand l'heure est servie
      { libelle: 'Auteur', valeur: "Utilisateur d'essai" },
    ])
    detail.responsable = null
    detail.cree_par = null
    detail.layout_hash = ''
    detail.versions = null
    const sans = lignesCartouche(detail)
    expect(sans.map((l) => l.libelle)).toEqual(['Projet', 'Date'])
    expect(sans.find((l) => l.libelle === 'Date').valeur)
      .toBe(new Date(detail.modifie_le).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }))
    expect(lignesCartouche(null)).toEqual([])
  })
})

/* ── F3 (tour 2) — le schéma EN BLOCS de la maquette `Schema.dc.html`, composé depuis les données SERVIES ── */
describe('planSchemaEnBlocs / SchemaEnBlocs (maquette Schema, tour 2)', () => {
  const echantillons = () => ({
    schema: structuredClone(exempleContrat('calepinage', 'calepinage_sld')),
    resultat: structuredClone(exempleContrat('calepinage', 'calepinage_resultat')),
  })

  it('blocs servis seulement : chaînes rangées 1..n avec LEUR couleur servie, coffrets, onduleur, compteur, TGBT', () => {
    const { schema, resultat } = echantillons()
    // La table servie donne les chaînes dans l'ordre des modules : la 2 avant la 1.
    resultat.electrique.affectation.reverse()
    const plan = planSchemaEnBlocs(schema, resultat)
    expect(plan.chaines.map((c) => [c.chaine, c.nombre, c.couleur, c.mppt])).toEqual([
      [1, 2, 'rgb(30, 144, 255)', 1], [2, 2, 'rgb(255, 140, 0)', 2]])
    expect(plan.chaines[0].libelle).toBe('Chaîne 1 · 2 panneaux')
    expect(plan.chaines[0].detail).toBe('2 × 720 Wc') // chainage.puissance_module_wc servi
    // Le coffret DC est servi sans organe de protection : la boîte dit ce que le serveur en publie.
    expect(plan.coffretDc.organes).toEqual([])
    expect(plan.coffretDc.detail.join(' ')).toBe('2 chaîne(s) raccordée(s)')
    // Côté réseau : disjoncteur + différentiel servis (aucun parafoudre AC : non dessiné), compteur, TGBT ; pas de « reseau ».
    expect(plan.blocsAc.map((b) => b.cle)).toEqual(['coffret_ac', 'compteur', 'tgbt'])
    expect(plan.blocsAc[0].organes.map((o) => [o.nom, o.detail])).toEqual([
      ['Disjoncteur', 'calibre : note de calcul'], ['Différentiel', 'protège les personnes']])
    expect(plan.onduleur.puissance).toBe('10 kW')
    expect(plan.onduleur.designation).toEqual([]) // le bloc servi s'appelle « Onduleur » : pas répété
    expect(plan.onduleur.entrees).toBe('2 entrées : 1 et 2')
    // Tient dans la planche de 1440 × 900 sans réduire le texte (≈ 880 × 680 px utiles).
    expect(plan.largeur).toBeLessThanOrEqual(880)
    expect(plan.hauteur).toBeLessThanOrEqual(680)
  })

  it('sections : écrites seulement si TOUS les tronçons du côté la partagent ; longueur seulement pour un tronçon unique', () => {
    const { schema, resultat } = echantillons()
    let plan = planSchemaEnBlocs(schema, resultat)
    const etiquettes = (p) => p.liaisons.filter((l) => l.etiquette).map((l) => l.etiquette.lignes.join(' / '))
    // DC : 6 mm² partout ; AC : deux tronçons de 10 mm² ⇒ section, mais AUCUNE longueur attribuée.
    expect(etiquettes(plan)).toEqual(['6 mm²', 'entrée 1 · 6 mm²', '6 mm²', 'entrée 2 · 6 mm²', '10 mm²'])
    resultat.troncons.troncons[1].section_mm2 = 4 // deux sections DC différentes
    resultat.troncons.troncons = resultat.troncons.troncons.filter((t) => t.id !== 'ch4') // un seul tronçon AC
    plan = planSchemaEnBlocs(schema, resultat)
    expect(etiquettes(plan)).toEqual(['entrée 1', 'entrée 2', '10 mm² / 35 m'])
    resultat.troncons = null // aucun cheminement : aucune section, aucune longueur
    plan = planSchemaEnBlocs(schema, resultat)
    expect(etiquettes(plan)).toEqual(['entrée 1', 'entrée 2'])
    expect(plan.legende.map((l) => l.cle)).not.toContain('section')
  })

  it('légende = ce que le dessin emploie ; terre seulement si le schéma servi en trace une', () => {
    const { schema, resultat } = echantillons()
    let plan = planSchemaEnBlocs(schema, resultat)
    expect(plan.terre).toBeNull()
    expect(plan.legende.map((l) => l.libelle)).toEqual([
      'Chaîne 1 · entrée 1', 'Chaîne 2 · entrée 2', 'Côté réseau (courant alternatif)', 'Section du câble, puis sa longueur'])
    expect(plan.legende[0].couleur).toBe('rgb(30, 144, 255)')
    schema.svg = schema.svg.replace('</svg>', '<line x1="0" y1="0" x2="9" y2="0" stroke-dasharray="4 3"/></svg>')
    plan = planSchemaEnBlocs(schema, resultat)
    expect(plan.terre.libelle).toBe('Terre : coffrets, onduleur et structure')
    expect(plan.legende.map((l) => l.cle)).toContain('terre')
  })

  it('rien de servi pour dessiner (aucun onduleur ou aucune chaîne) ⇒ null : l’écran garde le schéma détaillé', () => {
    const { schema, resultat } = echantillons()
    expect(planSchemaEnBlocs({ ...schema, blocs: schema.blocs.filter((b) => b.clef !== 'onduleur') }, resultat)).toBeNull()
    resultat.electrique.affectation = []
    expect(planSchemaEnBlocs(schema, resultat)).toBeNull()
    expect(planSchemaEnBlocs(null, null)).toBeNull()
  })

  it('quatre chaînes de quinze (calepinage de revue) : rangées compactes, le dessin tient toujours dans la planche', () => {
    const { schema, resultat } = echantillons()
    resultat.electrique.affectation = [3, 1, 4, 2].flatMap((chaine) => Array.from({ length: 15 }, (_, i) => ({
      module: `m${chaine}-${i}`, chaine, mppt: chaine, onduleur: 1, couleur_chaine: `rgb(${chaine}, 0, 0)` })))
    const plan = planSchemaEnBlocs(schema, resultat)
    expect(plan.chaines.map((c) => c.chaine)).toEqual([1, 2, 3, 4])
    expect(plan.chaines.every((c) => c.glyphes.n === 15 && c.glyphes.l > 8)).toBe(true)
    expect(plan.hauteur).toBeLessThanOrEqual(690)
    expect(plan.largeur).toBeLessThanOrEqual(880)
  })

  it('le dessin : textes de 12 à 20 px, un clic ouvre la section où la valeur se règle, un glisser n’ouvre rien', () => {
    const { schema, resultat } = echantillons()
    const plan = planSchemaEnBlocs(schema, resultat)
    const onOuvrir = vi.fn()
    render(<PlancheSchema balisage={{ __html: schema.svg }} dessin={<SchemaEnBlocs plan={plan} onOuvrir={onOuvrir} />} />)
    const blocs = screen.getByTestId('csch-blocs')
    for (const texte of ['Côté panneaux · courant continu', 'Côté réseau · courant alternatif', 'Coffret côté panneaux',
      'Coffret côté réseau', 'Onduleur', '10 kW', 'continu → alternatif', 'Chaîne 1 · 2 panneaux', 'entrée 1 · 6 mm²']) {
      expect(blocs).toHaveTextContent(texte)
    }
    // Aucune classe de texte sous 12 px dans le dessin.
    const classes = [...blocs.querySelectorAll('text')].map((t) => t.getAttribute('class'))
    expect(classes.every((c) => /csch-t(12|14|16|20)/.test(c))).toBe(true)
    // Le SVG détaillé du serveur n'est pas monté dans cette vue.
    expect(screen.queryByTestId('csch-svg')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Chaîne 1 · 2 panneaux, entrée 1/ }))
    expect(onOuvrir).toHaveBeenLastCalledWith('controle-chaine')
    fireEvent.keyDown(screen.getByTestId('csch-bloc-onduleur'), { key: 'Enter' })
    expect(onOuvrir).toHaveBeenLastCalledWith('materiel-electrique')
    fireEvent.click(screen.getByTestId('csch-bloc-coffret_ac'))
    expect(onOuvrir).toHaveBeenLastCalledWith('equipements-electriques')
    onOuvrir.mockClear()
    const vue = screen.getByTestId('csch-vue')
    const chaine = screen.getByTestId('csch-chaine-2')
    fireEvent.pointerDown(chaine, { clientX: 10, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(chaine, { clientX: 60, clientY: 10, pointerId: 1 })
    fireEvent.pointerUp(chaine, { clientX: 60, clientY: 10, pointerId: 1 })
    fireEvent.click(chaine)
    expect(onOuvrir).not.toHaveBeenCalled()
    expect(blocs.style.transform).toContain('translate(50px, 0px)')
    expect(vue).toHaveAttribute('data-vue', 'blocs')
     // Lot 40 (point 8, `Schema.dc.html`) — chaque libellé de bande sur sa pastille (h 24, rayon 12), la chaîne en carte rayon 14
    const pastilles = [...document.querySelectorAll('.csch-bande-pastille')]
    expect(pastilles.length).toBe(document.querySelectorAll('.csch-bande').length)
    pastilles.forEach((p) => { expect(p.getAttribute('height')).toBe('24'); expect(p.getAttribute('rx')).toBe('12') })
    expect(chaine.querySelector('.csch-zone').getAttribute('rx')).toBe('14')
  })

  it('côté réseau pas encore servi : réseau, compteur et coffret EN CREUX, sans aucune valeur ; servi, ils les remplace', () => {
    const { schema, resultat } = echantillons()
    schema.blocs = schema.blocs.filter((b) => !['disjoncteur_ac', 'parafoudre_ac', 'ddr', 'compteur_production', 'tgbt', 'reseau'].includes(b.clef))
    resultat.simule = false
    resultat.hors_reseau = null // jamais simulé : le site est raccordé au réseau tant qu'on n'a pas dit le contraire
    resultat.troncons = null
    const plan = planSchemaEnBlocs(schema, resultat)
    expect(plan.coteReseauACalculer).toBe(true)
    expect(plan.blocsAc.map((b) => [b.cle, b.aCalculer])).toEqual([['coffret_ac', true], ['compteur', true], ['reseau', true]])
    // Aucune étiquette de section ni de longueur ; la légende n'annonce pas un trait « réseau » servi.
    expect(plan.liaisons.filter((l) => l.aCalculer).every((l) => l.etiquette === null)).toBe(true)
    expect(plan.legende.map((l) => l.cle)).not.toContain('ac')
    const aCalculer = vi.fn()
    render(<PlancheSchema balisage={{ __html: schema.svg }}
      dessin={<SchemaEnBlocs plan={plan} coteReseau={{ texte: phraseCoteReseau(resultat), onOuvrir: aCalculer }} />} />)
    const blocs = screen.getByTestId('csch-blocs')
    for (const texte of ['Coffret côté réseau', 'Compteur', 'Réseau du', 'distributeur']) expect(blocs).toHaveTextContent(texte)
    expect(blocs.querySelectorAll('[data-a-calculer="true"]')).toHaveLength(3)
    expect(blocs.textContent).not.toMatch(/mm²| \d+ m(?![a-zé])/)
    expect(screen.getByTestId('csch-a-calculer')).toHaveTextContent('Lancez la simulation pour dimensionner le côté réseau')
    fireEvent.click(screen.getByTestId('csch-a-calculer'))
    expect(aCalculer).toHaveBeenCalledTimes(1) // ouvre l'étape Résultats (onglet production)
  })

  it('côté réseau : site déclaré hors réseau ⇒ rien dessiné ; simulé sans norme ⇒ la phrase nomme la norme', () => {
    const { schema, resultat } = echantillons()
    schema.blocs = schema.blocs.filter((b) => !['disjoncteur_ac', 'compteur_production', 'tgbt', 'reseau', 'ddr'].includes(b.clef))
    resultat.hors_reseau = { banque: null, jours_autonomie: 2 } // bloc chiffré, sans `motif_absence`
    expect(estHorsReseau(resultat)).toBe(true)
    const plan = planSchemaEnBlocs(schema, resultat)
    expect(plan.coteReseauACalculer).toBe(false)
    expect(plan.blocsAc).toEqual([])
    resultat.hors_reseau = { motif_absence: 'Ce calepinage n’est pas déclaré hors réseau' }
    expect(estHorsReseau(resultat)).toBe(false)
    expect(phraseCoteReseau({ simule: true })).toMatch(/norme électrique/)
    expect(phraseCoteReseau({ simule: false })).toMatch(/Lancez la simulation/)
  })

  it('couperTexte : mots entiers, n lignes au plus, … au bout', () => {
    expect(couperTexte('Huawei Onduleur réseau Huawei 50kW TRIPHASE', 22, 3)).toEqual(['Huawei Onduleur réseau', 'Huawei 50kW TRIPHASE'])
    expect(couperTexte('Compteur de production', 12)).toEqual(['Compteur de', 'production'])
    expect(couperTexte('un deux trois quatre cinq', 5, 2)).toEqual(['un', 'deux…'])
    expect(couperTexte(null, 10)).toEqual([])
  })

  it('S3 — une valeur ne quitte jamais son unité, le « … » tombe sur un mot, la marque répétée est écrite une fois', () => {
    expect(couperTexte('Parafoudre In 20 kA, Up ≤ 1,5 kV', 22, 2)).toEqual(['Parafoudre In 20 kA,', 'Up ≤ 1,5 kV'])
    expect(couperTexte('Parafoudre In 20 kA, Up ≤ 1,5 kV', 14, 3).every((l) => !/^(kV|kA|V)\b/.test(l))).toBe(true)
    expect(couperTexte('3P + N + T · 400 V', 16, 3)).toEqual(['3P + N + T ·', '400 V'])
    const longue = couperTexte('Onduleur hybride très long designation supercalifragilistic extra', 20, 2)
    expect(longue).toEqual(['Onduleur hybride', 'très long…'])
    expect(designationAffichee('Deye Onduleur hybride Deye 20kW Triphasé')).toBe('Onduleur hybride Deye 20kW Triphasé')
    expect(designationAffichee('Deye SUN-10K-SG05LP3')).toBe('Deye SUN-10K-SG05LP3')
    // Un mot seul plus long que la ligne est coupé à la largeur de la ligne.
    expect(couperTexte('SUN2000-100KTL-M2-ABCDEFGH', 10, 3)).toEqual(['SUN2000-10', '0KTL-M2-AB', 'CDEFGH'])
  })
})

/* ── LOT 6 — le MÊME dessin, lu sur le document `schema_electrique` du contrat (ventes/schema_electrique.json) ── */
describe('planDepuisDocument — le document schema_electrique (lot 6)', () => {
  const doc = (option, variante = 'exemple') => structuredClone(
    exempleContrat('ventes', 'schema_electrique', variante).schema_electrique.options[option])
  const dessiner = (plan) => {
    render(<PlancheSchema balisage={null} dessin={<SchemaEnBlocs plan={plan} />} />)
    return screen.getByTestId('csch-blocs')
  }

  it('avec batterie : quatre chaînes aux quatre couleurs du contrat, onduleur, côté réseau ET la carte batterie', () => {
    const plan = planDepuisDocument(doc('avec_batterie'))
    expect(plan.chaines.map((c) => [c.chaine, c.nombre, c.couleur, c.mppt])).toEqual([
      [1, 12, 'rgb(36, 130, 214)', 1], [2, 12, 'rgb(232, 125, 33)', 1],
      [3, 12, 'rgb(46, 163, 89)', 2], [4, 12, 'rgb(184, 64, 158)', 2]])
    expect(plan.onduleur.designation.join(' ')).toBe('Deye SUN-20K-SG05LP3')
    expect(plan.onduleur.entrees).toBe('2 entrées : 1 et 2')
    expect(plan.blocsAc.map((b) => b.cle)).toEqual(['coffret_ac', 'compteur', 'tgbt', 'reseau'])
    expect(plan.batterie.lignes).toEqual(['Dyness BX51100', '3 unités', '15,36 kWh au total', '51,2 V'])
    expect(plan.legende.map((l) => l.libelle)).toContain('Liaison batterie')
    // La carte est dans la bande courant continu, à gauche de l'onduleur, et ne le recouvre pas.
    expect(plan.batterie.x + plan.batterie.l).toBeLessThan(plan.onduleur.x)
    expect(plan.batterie.y + plan.batterie.h).toBeLessThan(plan.bandes[0].h)
    const blocs = dessiner(plan)
    for (const texte of ['Batterie', 'Dyness BX51100', '3 unités', '15,36 kWh au total', '51,2 V',
      'Chaîne 4 · 12 panneaux', 'Côté réseau · courant alternatif', 'Compteur ONEE']) {
      expect(blocs).toHaveTextContent(texte)
    }
    expect(screen.getByTestId('csch-bloc-batterie')).toBeInTheDocument()
    expect(screen.getByTestId('csch-lien-batterie')).toBeInTheDocument()
    // La batterie n'ajoute aucune largeur : le côté réseau reste dans la planche de 1440 px.
    expect(plan.largeur).toBeLessThanOrEqual(880)
  })

  it('02/12/2026 — devis ouvert : l\'ATS servi au bout du coffret côté réseau et « Compteur SRM » sont dessinés', () => {
    const d = doc('avec_batterie')
    d.coffret_ac.organes.push({ clef: 'ats', repere: null, titre: 'Inverseur de source automatique (ATS)',
      calibre: null, quantite: 1 })
    d.reseau = { titre: 'Compteur SRM', detail: 'injection / soutirage' }
    const plan = planDepuisDocument(d)
    const coffret = plan.blocsAc.find((b) => b.cle === 'coffret_ac')
    expect(coffret.organes.at(-1)).toMatchObject({ clef: 'ats', nom: 'Inverseur ATS' })
    expect(coffret.organes).toHaveLength(d.coffret_ac.organes.length)
    const blocs = dessiner(plan)
    for (const texte of ['Inverseur ATS', 'Compteur SRM']) expect(blocs).toHaveTextContent(texte)
    expect(blocs).not.toHaveTextContent('Compteur ONEE')
    // Trois organes côté réseau : la bande garde ses 300 px et la terre sa place (rien ne bouge).
    const ac = plan.bandes.find((b) => b.cle === 'ac')
    expect(ac.h).toBe(300)
    expect(plan.terre.y).toBe(ac.y + 267)
  })

  it('02/12/2026 — quatre organes côté réseau : la bande et la terre descendent, le coffret n\'est jamais coupé', () => {
    const d = doc('avec_batterie')
    d.coffret_ac.organes.push(
      { clef: 'ddr', repere: 'DDR1', titre: 'Différentiel type A', calibre: null, quantite: 1 },
      { clef: 'ats', repere: null, titre: 'Inverseur de source automatique (ATS)', calibre: null, quantite: 1 },
    )
    const plan = planDepuisDocument(d)
    const coffret = plan.blocsAc.find((b) => b.cle === 'coffret_ac')
    expect(coffret.organes).toHaveLength(4)
    const ac = plan.bandes.find((b) => b.cle === 'ac')
    expect(coffret.y + coffret.h).toBeLessThan(plan.terre.y)
    expect(plan.terre.y).toBe(coffret.y + coffret.h + 23)
    expect(ac.y + ac.h).toBe(plan.hauteur)
    expect(ac.h).toBe(plan.terre.y - ac.y + 33)
  })

  it('sans batterie : aucune carte, aucune liaison, aucune ligne de légende « batterie »', () => {
    const plan = planDepuisDocument(doc('sans_batterie'))
    expect(plan.batterie).toBeUndefined()
    expect(plan.chaines.map((c) => c.nombre)).toEqual([18, 17])
    expect(plan.legende.map((l) => l.libelle)).not.toContain('Liaison batterie')
    dessiner(plan)
    expect(screen.queryByTestId('csch-bloc-batterie')).toBeNull()
    expect(screen.queryByTestId('csch-lien-batterie')).toBeNull()
  })

  it('une valeur null est omise, jamais remplacée : niveau standard (tension et calibres absents)', () => {
    const d = doc('avec_batterie', 'exemple_standard')
    const plan = planDepuisDocument(d)
    expect(plan.batterie.lignes).toEqual(['Dyness BX51100', '3 unités', '15,36 kWh au total'])
    d.batterie.capacite_kwh = null
    d.batterie.designation = null
    expect(planDepuisDocument(d).batterie.lignes).toEqual(['3 unités'])
    // Sections nulles : aucune étiquette « mm² » ni longueur sur les liaisons.
    expect(plan.liaisons.every((l) => !l.etiquette?.lignes.some((t) => /mm²| m$/.test(t)))).toBe(true)
    expect(dessiner(plan).textContent).not.toMatch(/—|–|\bnull\b|undefined|NaN/)
  })

  it('champ sans découpage : UN champ au nombre réel de panneaux, aucune chaîne inventée, côté réseau en creux', () => {
    const plan = planDepuisDocument(doc('sans_batterie', 'exemple_champ_sans_repartition'))
    expect(plan.chaines).toHaveLength(1)
    expect(plan.chaines[0].libelle).toBe('Champ · 35 panneaux')
    expect(plan.chaines[0].couleur).toBeNull()
    expect(plan.chaines[0].mppt).toBeNull()
    expect(plan.coteReseauACalculer).toBe(true)
    expect(plan.blocsAc.every((b) => b.aCalculer)).toBe(true)
    expect(plan.legende[0].libelle).toBe('Champ de panneaux')
  })

  it('hors réseau : rien côté réseau ; sans panneau ni chaîne : null', () => {
    const d = doc('avec_batterie')
    d.cote_reseau = { etat: 'hors_reseau', motif: null }
    d.coffret_ac = null; d.compteur_production = null; d.tgbt = null; d.reseau = null
    const plan = planDepuisDocument(d)
    expect(plan.blocsAc).toEqual([])
    expect(plan.coteReseauACalculer).toBe(false)
    const vide = doc('sans_batterie', 'exemple_champ_sans_repartition')
    vide.panneaux.nombre = 0
    expect(planDepuisDocument(vide)).toBeNull()
    expect(planDepuisDocument(null)).toBeNull()
    expect(planDepuisDocument({})).toBeNull()
  })

  it('aucun montant : le dessin ne contient ni prix ni devise, avec ou sans batterie', () => {
    for (const option of ['avec_batterie', 'sans_batterie']) {
      cleanup()
      const texte = dessiner(planDepuisDocument(doc(option))).textContent
      expect(texte).not.toMatch(/\bDH\b|\bMAD\b|€|\$|\bprix\b|\bHT\b|\bTTC\b|\bachat\b/i)
    }
  })

  it('un libellé édité (parafoudre DC renommé) s\'affiche par le chemin du document', () => {
    const plan = planDepuisDocument(doc('avec_batterie'), { parafoudre_dc: 'Protection foudre toit' })
    expect(plan.coffretDc.organes.find((o) => o.clef === 'parafoudre_dc').nom).toBe('Protection foudre toit')
    expect(plan.coffretDc.organes.find((o) => o.clef === 'sectionneur_dc').nom).toBe('Sectionneur')
    expect(dessiner(plan)).toHaveTextContent('Protection foudre toit')
  })

  it('ACAL1551 — la coupure d’urgence DC servie (organe_dc) est dessinée dans le coffret DC sous SA désignation', () => {
    const d = doc('avec_batterie')
    d.coffret_dc.organes.push({ clef: 'organe_dc', repere: 'SOC1', titre: 'Coupure d’urgence DC (arrêt rapide)', calibre: null, quantite: 1 })
    const plan = planDepuisDocument(d)
    const organe = plan.coffretDc.organes.find((o) => o.clef === 'organe_dc')
    expect(organe.nom).toBe('Coupure d’urgence DC (arrêt rapide)')
    expect(organe.detail).toBe('décision société')
    expect(plan.coffretDc.organes.map((o) => o.clef).at(-1)).toBe('organe_dc')
    expect(dessiner(plan)).toHaveTextContent('Coupure d’urgence DC (arrêt rapide)')
  })

  // lot22 (R76 D1) — « (arrêt rapide) » sortait de la boîte de l'organe et se lisait sous l'étiquette « entrée 1 » : le nom se coupe
  // en lignes DANS la boîte (<= 17 caractères, la place de 14 px dans 196 - 54 - 12 px) et le détail descend sous la dernière ligne.
  it('R76 D1 — le nom long de la coupure d’urgence tient en deux lignes dans la boîte, le détail dessous, sans rien qui dépasse', () => {
    const d = doc('avec_batterie')
    d.coffret_dc.organes.push({ clef: 'organe_dc', repere: 'SOC1', titre: 'Coupure d’urgence DC (arrêt rapide)', calibre: null, quantite: 1 })
    const racine = dessiner(planDepuisDocument(d))
    const coffret = racine.querySelector('[data-testid="csch-bloc-coffret_dc"]')
    const noms = [...coffret.querySelectorAll('text.csch-t14')].filter((t) => t.textContent.includes('Coupure'))
    expect(noms).toHaveLength(1)
    const lignes = [...noms[0].querySelectorAll('tspan')].map((t) => t.textContent.trim())
    expect(lignes).toEqual(['Coupure d’urgence', 'DC (arrêt rapide)'])
    expect(Math.max(...lignes.map((l) => l.length))).toBeLessThanOrEqual(17)
    // Le détail est une ligne de texte SOUS la dernière ligne du nom, et la boîte de l'organe contient le tout.
    const detail = [...coffret.querySelectorAll('text.csch-attenue')].find((t) => t.textContent === 'décision société')
    const boite = noms[0].parentElement.querySelector('rect.csch-organe')
    const haut = Number(boite.getAttribute('y'))
    const dernierNom = Number(noms[0].getAttribute('y')) + 14
    expect(Number(detail.getAttribute('y'))).toBeGreaterThanOrEqual(dernierNom + 12)
    expect(Number(detail.getAttribute('y'))).toBeLessThanOrEqual(haut + Number(boite.getAttribute('height')) - 4)
  })

  it.each([100, 400])('champ de %i panneaux : tuiles bornées et lisibles, le nombre écrit reste le vrai', (n) => {
    const d = doc('sans_batterie', 'exemple_champ_sans_repartition')
    d.panneaux.nombre = n
    const plan = planDepuisDocument(d)
    const g = plan.chaines[0].glyphes
    expect(g.n).toBeLessThanOrEqual(24)
    expect(g.l).toBeGreaterThan(3)
    expect(plan.chaines[0].libelle).toBe(`Champ · ${n} panneaux`)
    expect(plan.chaines[0].detail).toBe(`${n} × 715 Wc`)
    const blocs = dessiner(plan)
    const tuiles = [...blocs.querySelectorAll('rect.csch-glyphe')]
    expect(tuiles).toHaveLength(g.n)
    expect(tuiles.every((t) => Number(t.getAttribute('width')) > 0)).toBe(true)
  })

  it('étage moyenne tension : ses blocs entre le coffret et le compteur, « à confirmer », sans rien recouvrir', () => {
    const d = doc('avec_batterie')
    d.etage_mt = [
      { clef: 'cellule_mt', titre: 'Cellule MT', detail: 'à confirmer' },
      { clef: 'transfo', titre: 'Transformateur MT/BT', detail: 'à confirmer' }]
    const base = planDepuisDocument(doc('avec_batterie'))
    const plan = planDepuisDocument(d)
    expect(plan.blocsAc.map((b) => b.cle)).toEqual(['coffret_ac', 'mt-cellule_mt', 'mt-transfo', 'compteur', 'tgbt', 'reseau'])
    // Aucun recouvrement horizontal dans la chaîne alternative, de la gauche vers l'onduleur.
    const rangee = [...plan.blocsAc].sort((a, b) => a.x - b.x)
    rangee.forEach((b, i) => {
      const suivant = rangee[i + 1] ?? plan.onduleur
      expect(b.x + b.l).toBeLessThan(suivant.x)
    })
    expect(Math.min(...plan.blocsAc.map((b) => b.x))).toBeGreaterThanOrEqual(0)
    // Les blocs côté réseau n'ont pas bougé ; l'onduleur et la batterie ont glissé de la largeur ajoutée.
    expect(plan.blocsAc.find((b) => b.cle === 'reseau').x).toBe(base.blocsAc.find((b) => b.cle === 'reseau').x)
    const w = plan.largeur - base.largeur
    expect(plan.onduleur.x - base.onduleur.x).toBe(w)
    expect(plan.batterie.x - base.batterie.x).toBe(w)
    // Chaque liaison alternative relie deux blocs voisins ; les entrées des chaînes atteignent l'onduleur déplacé.
    expect(plan.liaisons.filter((l) => /^ac\d/.test(l.cle))).toHaveLength(6)
    expect(plan.liaisons.filter((l) => l.couleur).map((l) => l.points.at(-1)[0]).filter((x) => x === plan.onduleur.x).length).toBeGreaterThan(0)
    const blocs = dessiner(plan)
    expect(blocs).toHaveTextContent('Cellule MT')
    expect(blocs).toHaveTextContent('Transformateur')
    expect(screen.getByTestId('csch-bloc-mt-cellule_mt')).toHaveTextContent('à confirmer')
    // Basse tension : aucun bloc MT.
    expect(base.blocsAc.some((b) => b.aConfirmer)).toBe(false)
  })

  it('plusieurs groupes d\'onduleurs : tous listés, aucun total ni puissance d\'un seul groupe', () => {
    const d = doc('avec_batterie')
    d.onduleurs.push({ designation: 'Huawei SUN2000-10KTL', puissance_kw: 10, nombre: 2, nb_entrees: 2 })
    const plan = planDepuisDocument(d)
    expect(plan.onduleur.puissance).toBeNull()
    expect(plan.onduleur.entrees).toBeNull()
    expect(plan.onduleur.designation.join(' ')).not.toContain('…')
    expect(plan.onduleur.designation.join(' ')).toMatch(/^1 × Deye.*SUN-20K-SG05LP3.*20 kW 2 × Huawei.*SUN2000-10KTL.*10 kW$/)
    const blocs = dessiner(plan)
    expect(blocs).toHaveTextContent('SUN2000-10KTL')
    expect(blocs).toHaveTextContent('SUN-20K-SG05LP3')
  })

  it('deux dessins montés ensemble : un identifiant de flèche par instance', () => {
    const plan = planDepuisDocument(doc('avec_batterie'))
    render(<><SchemaEnBlocs plan={plan} /><SchemaEnBlocs plan={plan} /></>)
    const ids = [...document.querySelectorAll('marker')].map((m) => m.id)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
    const liens = [...document.querySelectorAll('[data-testid="csch-lien-batterie"]')]
    expect(liens.map((l) => l.getAttribute('marker-end'))).toEqual(ids.map((i) => `url(#${i})`))
  })

  // Tous les états que porte `calepinage_sld.json` (clés `exemple*`), puis leurs variantes extrêmes : chacun se dessine sans
  // lever, sans « undefined / NaN / null » à l'écran ; un état sans document (`exemple_vide`) ne dessine rien.
  const etats = Object.keys(documentContrat('calepinage', 'calepinage_sld')).filter((k) => k.startsWith('exemple'))
  const variantes = {
    tel_quel: () => {},
    onduleur_sans_fiche: (d) => { d.onduleurs = [{ designation: null, puissance_kw: null, nombre: null, nb_entrees: null }] },
    micro_onduleurs: (d) => { d.onduleurs = [{ designation: 'Micro-onduleur 400 W', puissance_kw: 0.4, nombre: 24, nb_entrees: 1 }] },
    cote_reseau_a_calculer: (d) => {
      Object.assign(d, { coffret_ac: null, compteur_production: null, tgbt: null, reseau: null,
        cote_reseau: { etat: 'a_calculer', motif: 'Le côté réseau n’est pas encore dimensionné.' } })
    },
    champ_de_300_panneaux: (d) => { d.chaines_reparties = false; d.chaines = []; d.panneaux.nombre = 300 },
    sans_module: (d) => { d.panneaux.module = { designation: null, puissance_wc: null } },
  }
  describe.each(etats)('état « %s » de calepinage_sld.json', (etat) => {
    it.each(Object.keys(variantes))('%s : dessiné sans lever', (variante) => {
      const d = structuredClone(exempleContrat('calepinage', 'calepinage_sld', etat).schema_electrique)
      if (d === null) { expect(planDepuisDocument(d)).toBeNull(); return }
      variantes[variante](d)
      const plan = planDepuisDocument(d, {})
      expect(plan).not.toBeNull()
      expect(dessiner(plan).textContent).not.toMatch(/undefined|NaN|\bnull\b/)
    })
  })

  it('aucun onduleur servi : aucun bloc onduleur inventé (pas de plan)', () => {
    const d = doc('avec_batterie')
    d.onduleurs = []
    expect(planDepuisDocument(d)).toBeNull()
  })

  it('un clic sur la batterie ouvre la section où elle se règle', () => {
    const onOuvrir = vi.fn()
    render(<PlancheSchema balisage={null} dessin={<SchemaEnBlocs plan={planDepuisDocument(doc('avec_batterie'))} onOuvrir={onOuvrir} />} />)
    fireEvent.click(screen.getByTestId('csch-bloc-batterie'))
    expect(onOuvrir).toHaveBeenLastCalledWith('materiel-electrique')
  })
})

describe('ACAL1301 — la phrase du côté réseau tient dans le dessin, entière, sans passer sous une carte', () => {
  it('ACAL1301 sans norme : la phrase est rendue sur plusieurs lignes dont aucune ne dépasse la largeur disponible', () => {
    const schema = structuredClone(exempleContrat('calepinage', 'calepinage_sld'))
    const resultat = structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
    schema.blocs = schema.blocs.filter((b) => !['disjoncteur_ac', 'parafoudre_ac', 'ddr', 'compteur_production', 'tgbt', 'reseau'].includes(b.clef))
    resultat.simule = false
    resultat.hors_reseau = null
    resultat.troncons = null
    const plan = planSchemaEnBlocs(schema, resultat)
    const phrase = 'Le côté réseau n’est pas encore dimensionné : choisissez la norme électrique dans les réglages du calepinage de votre société.'
    const { container } = render(<SchemaEnBlocs plan={plan} coteReseau={{ texte: phrase, onOuvrir: null }} />)
    const texte = screen.getByTestId('csch-a-calculer')
    const lignes = [...texte.querySelectorAll('tspan')].map((n) => n.textContent.trim())
    expect(lignes.length).toBeGreaterThan(1)
    expect(lignes.join(' ')).toBe(phrase) // la phrase ENTIÈRE, rien de coupé
    const { x, y } = placeEtiquetteReseau(plan, plan.bandes.find((b) => b.cle === 'ac').y + 22)
    const dispo = largeurEtiquetteReseau(plan, y, x)
    const coffret = plan.blocsAc.find((c) => c.cle === 'coffret_ac')
    expect(coffret.x - x).toBeGreaterThan(dispo) // la carte du coffret borne bien la largeur
    for (const l of lignes) expect(l.length * LARGEUR_CARACTERE).toBeLessThanOrEqual(dispo)
    expect(x + dispo).toBeLessThanOrEqual(coffret.x)
    expect(container.querySelectorAll('tspan[x]').length).toBe(lignes.length)
  })

  it('ACAL1301 la phrase du côté réseau tient dans la boîte Réseau du distributeur ou sous elle, sans la recouvrir', () => {
    const schema = structuredClone(exempleContrat('calepinage', 'calepinage_sld'))
    const resultat = structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
    schema.blocs = schema.blocs.filter((b) => !['disjoncteur_ac', 'parafoudre_ac', 'ddr', 'compteur_production', 'tgbt', 'reseau'].includes(b.clef))
    resultat.simule = false
    resultat.hors_reseau = null
    resultat.troncons = null
    const plan = planSchemaEnBlocs(schema, resultat)
    const phrase = 'Le côté réseau n’est pas encore dimensionné : choisissez la norme électrique dans les réglages du calepinage de votre société.'
    render(<SchemaEnBlocs plan={plan} coteReseau={{ texte: phrase, onOuvrir: null }} />)
    const boite = plan.blocsAc.find((b) => b.aCalculer && /distributeur/.test((b.titre ?? []).join(' ')))
    expect(boite).toBeDefined()
    const lignes = [...screen.getByTestId('csch-a-calculer').querySelectorAll('tspan')]
    const y0 = Number(screen.getByTestId('csch-a-calculer').getAttribute('y'))
    const bas = y0 + (lignes.length - 1) * PAS_LIGNE_ETIQUETTE + 4
    const haut = y0 - 12
    const gauche = Number(lignes[0].getAttribute('x'))
    const droite = gauche + Math.max(...lignes.map((n) => n.textContent.trim().length)) * LARGEUR_CARACTERE
    const recouvre = gauche < boite.x + boite.l && droite > boite.x && haut < boite.y + boite.h && bas > boite.y
    const dedans = gauche >= boite.x && droite <= boite.x + boite.l && haut >= boite.y && bas <= boite.y + boite.h
    const dessous = haut >= boite.y + boite.h
    expect(dedans || dessous || !recouvre).toBe(true)
    expect(recouvre ? dedans || dessous : true).toBe(true)
    expect(lignes.map((n) => n.textContent.trim()).join(' ')).toBe(phrase)
  })
})

describe('cartesGuide — causes et mentions de la carte DXF (ACAL1721, ACAL2154, ACAL1726)', () => {
  const sorties = [{ code: 'dxf', disponible: true, format: 'dxf' }]

  it('Lot 69 — la clé servie `dxf_porte_les_chaines` fausse : la carte dit quoi faire ; en recalcul, elle dit d’attendre', () => {
    const sansChaine = cartesGuide([], sorties, { chainesDansLeDxf: false }).find((c) => c.cle === 'dxf')
    expect(sansChaine.avis).toBe('Enregistrez le calepinage pour que le plan porte les chaînes.')
    expect(sansChaine.mention).toBeUndefined()
    const enRecalcul = cartesGuide([], sorties, { chainesDansLeDxf: false, enRecalcul: true }).find((c) => c.cle === 'dxf')
    expect(enRecalcul.avis).toMatch(/se recalcule/)
    expect(enRecalcul.mention).toBe('Provisoire — conception en recalcul')
    const avecChaine = cartesGuide([], sorties, { chainesDansLeDxf: true }).find((c) => c.cle === 'dxf')
    expect(avecChaine.avis).toBeUndefined()
  })

  it('ACAL2154 — enregistré sans chaîne affectée : l’avis dit d’affecter les chaînes ; non enregistré : d’enregistrer', () => {
    const avis = (cause, enRecalcul = false) => cartesGuide([], sorties, { chainesDansLeDxf: false, causeSansChaine: cause, enRecalcul })
      .find((c) => c.cle === 'dxf').avis
    expect(avis('sans_affectation')).toBe('Affectez les chaînes à l’étape Électrique pour que le plan les porte.')
    expect(avis('non_enregistre')).toBe('Enregistrez le calepinage pour que le plan porte les chaînes.')
    expect(avis(null)).toBe('Enregistrez le calepinage pour que le plan porte les chaînes.')
    expect(avis('sans_affectation', true)).toMatch(/se recalcule/)
    expect(avis('en_recalcul')).toMatch(/se recalcule/)
    expect(avis('planche_refusee')).toBe('Le plan ne peut pas être produit : la raison est donnée plus bas.')
    // Lot 73 (E) — chaînes non calculables (onduleur absent) : la cause servie et SON geste, jamais « Affecter les chaînes ».
    const dxf = cartesGuide([], sorties, { causeSansChaine: 'chaines_non_calculables', motifSansChaine: { cause: 'onduleur non désigné',
      geste: 'Choisir le module et l’onduleur', cible: { onglet: 'materiel-electrique' } } }).find((c) => c.cle === 'dxf')
    expect([dxf.avis, dxf.aAffecter, dxf.reglage]).toEqual(['Le plan ne porte pas les chaînes : onduleur non désigné', undefined,
      { geste: 'Choisir le module et l’onduleur', onglet: 'materiel-electrique' }])
  })

  it('ACAL1726 — la carte du plan de pose ne promet « chaînes en couleur » que si un câblage existe', () => {
    const plan = [{ code: 'plan_pose_pdf', disponible: true, format: 'pdf' }]
    const carte = (chaines) => cartesGuide([], plan, { chainesDansLeDxf: chaines }).find((c) => c.cle === 'plan_pose')
    expect(carte(true).description).toMatch(/chaînes en couleur/)
    const sans = carte(false)
    expect(sans.description).not.toMatch(/couleur/)
    expect(sans.avis).toBeUndefined()
  })

  it('Lot 69 — conception en recalcul : le schéma et le DXF portent « Provisoire », pas le plan de pose ni la note', () => {
    const toutes = [{ code: 'plan_pose_pdf', disponible: true, format: 'pdf' }, { code: 'note_calcul_pdf', disponible: true, format: 'pdf' },
      ...sorties]
    const cartes = cartesGuide([{ code: 'plan_cablage', disponible: true }], toutes, { chainesDansLeDxf: true, enRecalcul: true })
    expect(cartes.filter((c) => c.mention).map((c) => c.cle).sort()).toEqual(['dxf', 'schema'])
    expect(cartesGuide([{ code: 'plan_cablage', disponible: true }], toutes, { enRecalcul: false }).some((c) => c.mention)).toBe(false)
  })
})

describe('cartesGuide — la carte Schéma ne promet pas une section absente du PDF (ACAL1723, R52)', () => {
  const carteSchema = (documents) => cartesGuide(documents, []).find((c) => c.cle === 'schema')

  it('prête ou non, la carte ne promet jamais « la section de chaque câble » : aucune clé servie ne dit que le PDF la porte', () => {
    const prete = carteSchema([{ code: 'plan_cablage', disponible: true }]).description
    const manque = carteSchema([{ code: 'plan_cablage', disponible: false }]).description
    for (const description of [prete, manque]) {
      expect(description.includes('section')).toBe(false)
      expect(description.includes('câble')).toBe(false)
      expect(description.endsWith('PDF.')).toBe(true)
    }
    expect(prete.startsWith('Des panneaux au compteur')).toBe(true)
  })
})

describe('cartesGuide — la carte DXF ne promet pas une chaîne absente (ACAL1721)', () => {
  const APP = 'calepinage'
  const NOM = 'calepinage_documents'
  const sorties = [{ code: 'dxf', disponible: true, format: 'dxf' }]
  const carteDxf = (documents, chaines) => cartesGuide(documents, sorties, { chainesDansLeDxf: chaines })
    .find((c) => c.cle === 'dxf')
  // La MÊME donnée servie que l'export : `GET resultat/` › `electrique.affectation` (le DXF lit `resultat_calepinage`).
  const resultatServi = exempleContrat(APP, 'calepinage_resultat', 'exemple')
  const sansAffectation = { ...resultatServi, electrique: { ...resultatServi.electrique, affectation: [] } }

  it('chainesDansLeDxf : vrai seulement si l’affectation publiée donne une chaîne à un module', () => {
    expect(chainesDansLeDxf(resultatServi)).toBe(true)
    expect(chainesDansLeDxf(sansAffectation)).toBe(false)
    expect(chainesDansLeDxf({ electrique: { affectation: [{ module: 'z1#1', chaine: null }] } })).toBe(false)
    expect(chainesDansLeDxf(null)).toBe(false)
  })

  it('L66R-G1-02 — conception en recalcul : le DXF n’écrit aucune chaîne, la carte n’en promet aucune', () => {
    expect(chainesDansLeDxf({ ...resultatServi, conception: { ...(resultatServi.conception ?? {}), en_recalcul: true } })).toBe(false)
    expect(chainesDansLeDxf({ ...resultatServi, conception: { ...(resultatServi.conception ?? {}), en_recalcul: false } })).toBe(true)
  })

  it('avec des chaînes publiées, la carte promet le pan ET la chaîne', () => {
    const { description } = carteDxf([{ code: 'plan_cablage', disponible: true }], true)
    expect(description.includes('son pan et sa chaîne')).toBe(true)
  })

  it('sans chaîne publiée, la carte promet le numéro et le pan, jamais la chaîne', () => {
    const { description } = carteDxf([{ code: 'plan_cablage', disponible: true }], false)
    expect(description.includes('chaîne')).toBe(false)
    expect(description.includes('avec son pan')).toBe(true)
  })

  // L62A ACAL1721 c2b — le constat : pièce `plan_cablage` pas prête, mais le câblage est publié (le DXF porte CHAINE).
  it('plan de câblage indisponible mais chaînes publiées : la carte promet la chaîne que le fichier porte', () => {
    const { description } = carteDxf([{ code: 'plan_cablage', disponible: false }], true)
    expect(description.includes('son pan et sa chaîne')).toBe(true)
  })

  // L'écran monté (l'appelant réel de `cartesGuide`) : la carte lit l'affectation de `resultat/`, pas `plan_cablage`.
  it.each([
    [true, false, 'chaque panneau numéroté, avec son pan et sa chaîne.', true],
    [false, true, 'chaque panneau numéroté, avec son pan.', false],
  ])('écran guidé monté, chaînes publiées = %s (plan_cablage prêt = %s) : la carte DXF dit « %s »', async (publiees, pret, phrase, chaine) => {
    const inventaire = exempleContrat(APP, NOM, 'exemple')
    calepinageApi.calepinages.documents.mockResolvedValue({
      data: { ...inventaire, documents: inventaire.documents.map((d) => (d.code === 'plan_cablage' ? { ...d, disponible: pret } : d)) },
    })
    // Lot 69 — le serveur dit lui-même si le DXF porte les chaînes : la clé servie l'emporte sur la lecture de `resultat/`.
    const sortiesServies = reponseContrat(APP, 'calepinage_sorties', 'exemple')
    calepinageApi.calepinages.sorties.mockResolvedValue({ ...sortiesServies, data: { ...sortiesServies.data, dxf_porte_les_chaines: publiees } })
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(reponseContrat(APP, 'calepinage_pret_a_envoyer', 'exemple'))
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: publiees ? resultatServi : sansAffectation })
    render(<MemoryRouter><EtapeDocuments calepinageId={1} actionDevis={<button type="button">Générer le devis</button>} /></MemoryRouter>)
    const liste = await screen.findByTestId('cal-docs-liste')
    await waitFor(() => {
      const carte = within(liste).getAllByTestId('cal-docs-carte').find((c) => c.dataset.document === 'dxf')
      expect(carte).toHaveTextContent(phrase)
      expect(within(carte).queryByTestId('cal-docs-avis-dxf') !== null).toBe(!chaine)
    })
  })
})

it('FERMETURE — « Enregistrer » du schéma dit la raison de l’atelier (dossier archivé, pas « conception figée »)', async () => {
  servir(exempleContrat('calepinage', 'calepinage_sld', 'exemple'))
  const fermeture = fermetureAtelier({ archive: true, raison_lecture_seule: 'Calepinage archivé : restaurez-le avant toute modification.' })
  render(<MemoryRouter><SchemaUnifilairePanel calepinageId={12} lectureSeule fermeture={fermeture} /></MemoryRouter>)
  expect(await screen.findByTestId('acal161-enregistrer')).toHaveAttribute('title', motifFermeture(fermeture))
})

describe('FERMETURE — schéma d’un dossier fermé sans panneau : le constat, sans consigne (R5-4)', () => {
  it('ni « posez les panneaux » ni bouton', () => {
    render(<MotifsSchema ferme donnees={{ bloquants: ['Aucun panneau n\'est posé : posez les panneaux à l\'étape Panneaux, le schéma se dessinera ensuite.'], manquantes: [] }}
      onPoserPanneaux={() => {}} />)
    expect(screen.getByRole('listitem')).toHaveTextContent(/^Aucun panneau n['’]est posé\.$/)
    expect(screen.queryByRole('button', { name: /étape Panneaux/ })).toBeNull()
  })
})
