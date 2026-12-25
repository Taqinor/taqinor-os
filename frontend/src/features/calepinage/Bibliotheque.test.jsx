import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   CAL201 — LA BIBLIOTHÈQUE, NOURRIE PAR L'ÉCHANTILLON DE CONTRAT COMMITTÉ.
   ----------------------------------------------------------------------------
   `parametres_calepinage.json` (CAL45/CAL246) publie les quatre sections
   (`presets`, `kits`, `favoris_materiel` — et l'endpoint séparé « modèles »,
   CAL199) : ce test relit CET exemple committé, jamais un mock écrit à la
   main — exactement ce que le Done de la tâche exige.

   Ce qui est prouvé :
     1. les quatre listes se rendent depuis les DEUX endpoints réels ;
     2. sans `calepinage_gerer`, l'écran affiche « Lecture seule » et NE
        PROPOSE aucune création/édition — mais reste TOUJOURS lisible ;
     3. une société sans aucun réglage (sections vides) le DIT, sans jamais
        écrire « erreur » ni un tableau qui aurait l'air cassé.
   ========================================================================== */

const REGLAGES = exempleContrat('calepinage', 'parametres_calepinage')
const CATALOGUE = exempleContrat('calepinage', 'calepinage_catalogue_materiel')

const mocks = vi.hoisted(() => ({
  getParametres: vi.fn(),
  // ACAL960 — `GET calepinages/catalogue-materiel/` (échantillon committé).
  getCatalogue: vi.fn(),
  getModeles: vi.fn(),
  hasPermission: vi.fn(),
  // CALX30 — `GET/PUT parametres/profils-types/` (CAL149).
  getProfilsTypes: vi.fn(),
  putProfilsTypes: vi.fn(),
  // CALX43 — `PUT parametres/` : la SEULE porte d'écriture des deux sections.
  putParametres: vi.fn(),
  // ACAL185 — « Partir de ce modèle » : la porte UNIQUE `depuisModele`.
  depuisModele: vi.fn(),
  // CALX352 — « Marquer comme modèle » (porte `marquer-modele`, CALX42).
  marquerModele: vi.fn(),
  // ACAL185 — la recherche de calepinages (liste `?q=`) et des leads/clients.
  listeCalepinages: vi.fn(),
  getLeads: vi.fn(),
  searchClients: vi.fn(),
}))

vi.mock('../../api/crmApi', () => ({
  default: {
    getLeads: (...a) => mocks.getLeads(...a),
    searchClients: (...a) => mocks.searchClients(...a),
  },
}))

vi.mock('../../api/calepinageApi', () => ({
  default: {
    parametres: {
      get: (...a) => mocks.getParametres(...a),
      update: (...a) => mocks.putParametres(...a),
      catalogueMateriel: (...a) => mocks.getCatalogue(...a),
      profilsTypes: (...a) => mocks.getProfilsTypes(...a),
      enregistrerProfilsTypes: (...a) => mocks.putProfilsTypes(...a),
    },
    calepinages: {
      modeles: (...a) => mocks.getModeles(...a),
      depuisModele: (...a) => mocks.depuisModele(...a),
      marquerModele: (...a) => mocks.marquerModele(...a),
      list: (...a) => mocks.listeCalepinages(...a),
    },
  },
}))

vi.mock('../../hooks/useHasPermission', () => ({
  useHasPermission: (code) => mocks.hasPermission(code),
}))

const { default: Bibliotheque } = await import('./Bibliotheque')

const MODELES = [
  { id: 5, titre: 'Villa type R+1', statut_libelle: 'Validé' },
]
// ACAL185 — les réponses des portes, lues dans les échantillons COMMITTÉS.
const DETAIL = exempleContrat('calepinage', 'calepinage_detail')
const CONFLIT = exempleContrat('calepinage', 'calepinage_creation_conflit')
const LISTE = exempleContrat('calepinage', 'calepinage_liste')
const LIGNE = LISTE.results[0]

/* CALX30 — la forme SERVIE par `views/consommation.py` : un profil SAISI par
   la société, puis un profil de REPLI étiqueté « hypothèse interne » avec sa
   provenance (`services/profils_types.py`). */
const COURBE_24 = Array.from({ length: 24 }, () => 1 / 24)
const PROFILS = [
  {
    id: 3, cle: 'villa', libelle: 'Villa Casablanca', famille: 'residentiel',
    source: 'societe', provenance: 'Relevé de compteur, mars 2026',
    courbes: { annuel: COURBE_24 }, saisons: ['annuel'],
  },
  {
    id: null, cle: 'commercial', libelle: 'Commercial / tertiaire (repli)',
    famille: 'commercial', source: 'hypothese_interne',
    provenance: 'Profil de départ de l’application — une hypothèse, jamais une mesure.',
    courbes: { annuel: COURBE_24 }, saisons: ['annuel'],
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  // Défaut commun à TOUS les tests : la bibliothèque lit trois endpoints.
  mocks.getProfilsTypes.mockResolvedValue({ data: { profils: PROFILS } })
  mocks.getCatalogue.mockResolvedValue({ data: CATALOGUE })
})
afterEach(() => { cleanup() })

describe('CAL201 — les quatre listes, depuis les DEUX endpoints réels', () => {
  it('rend les presets, kits et favoris du contrat committé, et les modèles', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)

    await waitFor(() => expect(screen.getByTestId('cal-bibliotheque')).toBeInTheDocument())

    for (const cle of Object.keys(REGLAGES.presets).filter((c) => c !== 'versions_conservees')) {
      expect(screen.getByTestId(`cal-biblio-preset-${cle}`)).toBeInTheDocument()
    }
    for (const kit of REGLAGES.kits) {
      expect(screen.getByTestId(`cal-biblio-kit-${kit.id}`)).toBeInTheDocument()
    }
    for (const cle of Object.keys(REGLAGES.favoris_materiel)) {
      expect(screen.getByTestId(`cal-biblio-favori-${cle}`)).toBeInTheDocument()
    }
    expect(screen.getByTestId('cal-biblio-modele-5')).toHaveTextContent('Villa type R+1')
  })

  it('T4-X3-004 — « versions conservées » est un réglage, jamais un préréglage fantôme', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getModeles.mockResolvedValue({ data: [] })
    // Seul réglage d'historique posé (puis remis à vide : la clé reste, à null).
    for (const versions of [30, null]) {
      cleanup()
      mocks.getParametres.mockResolvedValue({
        data: { ...REGLAGES, presets: { versions_conservees: versions } },
      })
      render(<Bibliotheque />)
      await waitFor(() => expect(screen.getByTestId('cal-bibliotheque')).toBeInTheDocument())
      expect(screen.queryByTestId('cal-biblio-preset-versions_conservees')).toBeNull()
      expect(screen.getByText(/Aucun preset réglé/)).toBeInTheDocument()
    }
  })

  it('un favori compte EXACTEMENT ses ids — jamais un total inventé', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    const cle = Object.keys(REGLAGES.favoris_materiel)[0]
    const attendu = REGLAGES.favoris_materiel[cle]
    const ligne = await screen.findByTestId(`cal-biblio-favori-${cle}`)
    expect(ligne).toHaveTextContent(`${attendu.length} produit(s)`)
    // T4-X3-005 — des NOMS de produits (catalogue servi), jamais « #412 ».
    const noms = CATALOGUE[cle].filter((p) => attendu.includes(p.id)).map((p) => p.libelle)
    expect(noms).toHaveLength(attendu.length)
    await waitFor(() => { for (const nom of noms) expect(ligne).toHaveTextContent(nom) })
    expect(ligne).not.toHaveTextContent('#')
    expect(ligne).toHaveTextContent('Modules')
    expect(ligne).not.toHaveTextContent(`${cle} —`)
  })

  it('T4-X3-005 — un préréglage se lit avec ses libellés et unités, pas ses clés techniques', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue({
      data: {
        ...REGLAGES,
        presets: { 'X3 preset test': { pitchDeg: 15, orientation: 'portrait', source: 'X3 test préréglage' } },
      },
    })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    const ligne = await screen.findByTestId('cal-biblio-preset-X3 preset test')
    expect(ligne).toHaveTextContent('Pente : 15 °')
    expect(ligne).toHaveTextContent('Orientation du module : portrait')
    expect(ligne).toHaveTextContent('Source : X3 test préréglage')
    expect(ligne).not.toHaveTextContent('pitchDeg')
    expect(ligne).not.toHaveTextContent('source :')
  })

  it('aucun kit disponible : le DIT, sans tableau cassé', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({
      data: { ...REGLAGES, kits: [] },
    })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    expect(await screen.findByText(/Aucun kit de pose disponible/))
      .toBeInTheDocument()
  })

  it('ACAL895 — un modèle d’exemple porte le badge « Exemple », un modèle ordinaire non', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({
      data: [{ ...MODELES[0], exemple: true }, { id: 99, titre: 'Mon modèle', exemple: false }],
    })
    render(<Bibliotheque />)

    expect(await screen.findByTestId(`cal-biblio-modele-exemple-${MODELES[0].id}`))
      .toHaveTextContent('Exemple')
    expect(screen.queryByTestId('cal-biblio-modele-exemple-99')).toBeNull()
  })

  it('ACAL895 — la clé `exemple` lue par l’écran est celle de l’échantillon calepinage_modeles', async () => {
    const ligne = exempleContrat('calepinage', 'calepinage_modeles')
    // La clé servie existe dans l'échantillon : sinon le test ne prouve rien.
    expect(Object.keys(ligne)).toContain('exemple')
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({
      data: [
        { ...ligne, exemple: true },
        { ...ligne, id: ligne.id + 1, titre: 'Mon modèle' },
      ],
    })
    render(<Bibliotheque />)

    expect(await screen.findByTestId(`cal-biblio-modele-exemple-${ligne.id}`))
      .toHaveTextContent('Exemple')
    // La ligne ordinaire de l'échantillon (`exemple: false`) n'a pas de badge.
    expect(screen.queryByTestId(`cal-biblio-modele-exemple-${ligne.id + 1}`)).toBeNull()
  })

  it('aucun modèle marqué : le DIT', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    expect(await screen.findByText(/Aucun calepinage n’est marqué modèle/))
      .toBeInTheDocument()
  })

  it('société sans aucun réglage : quatre sections vides, EXPLIQUÉES', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: {} })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    await waitFor(() => expect(screen.getByTestId('cal-bibliotheque')).toBeInTheDocument())
    expect(screen.getByText(/Aucun preset réglé/)).toBeInTheDocument()
    expect(screen.getByText(/Aucun matériel favori réglé/)).toBeInTheDocument()
  })

  it('Lot 22 — un refus du serveur sans motif dit quoi faire, sans numéro d’erreur', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)
    const bloc = await screen.findByTestId('cal-biblio-erreur')
    expect(bloc).toHaveTextContent('La bibliothèque n’a pas pu être chargée : réessayez.')
    expect(bloc.textContent).not.toMatch(/500|code/)
  })

  it('T4-X3-006 — un échec de chargement dit pourquoi et offre « Réessayer »', async () => {
    mocks.hasPermission.mockReturnValue(true)
    // Pile qui ne répond pas : aucune réponse HTTP, donc aucun motif serveur.
    mocks.getParametres.mockRejectedValueOnce(new Error('Network Error'))
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)

    const bloc = await screen.findByTestId('cal-biblio-erreur')
    expect(bloc).toHaveTextContent('La bibliothèque n’a pas pu être chargée.')
    expect(bloc).toHaveTextContent('Le serveur ne répond pas')
    await userEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByTestId('cal-biblio-modele-5')).toBeInTheDocument())
    expect(screen.queryByTestId('cal-biblio-erreur')).toBeNull()
  })

  it('une erreur serveur s’affiche telle quelle, jamais un texte fabriqué', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockRejectedValue({
      response: { data: { detail: 'Panne du serveur des réglages.' } },
    })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    expect(await screen.findByTestId('cal-biblio-erreur'))
      .toHaveTextContent('Panne du serveur des réglages.')
  })
})

describe('CAL201 — sans `calepinage_gerer`, lecture seule (Done de la tâche)', () => {
  it('affiche le badge « Lecture seule » et ne propose aucune édition', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)

    expect(await screen.findByTestId('cal-biblio-lecture-seule')).toBeInTheDocument()
    // Les quatre listes restent TOUJOURS visibles — lecture seule n'est pas
    // « rien à voir ».
    expect(screen.getByTestId('cal-biblio-modele-5')).toBeInTheDocument()
    expect(mocks.hasPermission).toHaveBeenCalledWith('calepinage_gerer')
  })

  it('D-ACAL-104 — « gérer » sans « approuver » : préréglages, favoris et profils se lisent seulement', async () => {
    mocks.hasPermission.mockImplementation((code) => code === 'calepinage_gerer')
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)

    expect(await screen.findByTestId('cal-reglages-lecture-seule')).toHaveTextContent('peuvent approuver un calepinage')
    expect(await screen.findByTestId('cal-biblio-modele-5')).toBeInTheDocument()
    for (const id of ['cal-biblio-presets-edition', 'cal-biblio-favoris-edition', 'cal-biblio-preset-ajouter']) {
      expect(screen.queryByTestId(id)).toBeNull()
    }
    // Le calepinage d'UN projet reste à qui peut gérer : « Marquer comme modèle » est toujours proposé.
    expect(screen.getByTestId('cal-biblio-marquer')).toBeInTheDocument()
  })

  it('avec `calepinage_gerer`, aucun badge « Lecture seule »', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    await waitFor(() => expect(screen.getByTestId('cal-bibliotheque')).toBeInTheDocument())
    expect(screen.queryByTestId('cal-biblio-lecture-seule')).toBeNull()
  })
})

/* ============================================================================
   CALX30 — LES PROFILS TYPES, ÉDITABLES, ET LE REPLI QUI RESTE UN REPLI.
   ========================================================================== */

/* Lot 67 (point C) — un mot n'est jamais écrit en capitales pour insister ; seuls les sigles le sont. */
const motsEnCapitales = (texte) => texte.match(/(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu) ?? []
describe('CALX30 — profils types de consommation', () => {
  const rendreAvecDroit = async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)
    await waitFor(() => expect(screen.getByTestId('cal-biblio-profils-liste'))
      .toBeInTheDocument())
  }

  it('un profil de REPLI porte son étiquette et sa provenance', async () => {
    await rendreAvecDroit()

    expect(screen.getByTestId('cal-biblio-profil-repli-1'))
      .toHaveTextContent('Profil de départ')
    expect(screen.getByTestId('cal-biblio-profil-provenance-1'))
      .toHaveTextContent('une hypothèse, jamais une mesure')
    // Il n'est PAS éditable : aucun champ de saisie sur cette ligne.
    expect(screen.queryByTestId('cal-biblio-profil-cle-1')).toBeNull()
    expect(screen.queryByTestId('cal-biblio-profil-retirer-1')).toBeNull()
  })

  it('lot 67 — l’avertissement du profil de repli n’écrit aucun mot en capitales', async () => {
    await rendreAvecDroit()
    const avis = screen.getByTestId('cal-biblio-profil-provenance-1').nextElementSibling
    expect(avis).toHaveTextContent('Ce profil est une hypothèse, pas une mesure')
    expect(motsEnCapitales(avis.textContent)).toEqual([])
  })

  it('ACAL963 — aucun texte de la page ne contient un code CALnnn, un chemin .py ni « dépôt »', async () => {
    await rendreAvecDroit()
    const texte = document.body.textContent
    expect(texte).not.toMatch(/CAL\d+/)
    expect(texte).not.toMatch(/\.py\b/)
    expect(texte).not.toMatch(/dépôt/)
    expect(texte).not.toMatch(/HYPOTHÈSE INTERNE/)
    expect(texte).toContain('Marges, espacements et dégagements réutilisés')
  })

  it('ACAL990 — aucun texte rendu ne porte une clé, un chemin ni une valeur brute', async () => {
    await rendreAvecDroit()
    const texte = document.body.textContent
    for (const motif of [/::/, /\[\]/, /\?\./, /MODULES_PAR_CHAINE/, /degagements\./, /\bmartin_ruiz\b/, /\btmy\b/]) {
      expect(texte).not.toMatch(motif)
    }
  })

  it('un repli ne peut pas être présenté comme une mesure : il n’est jamais envoyé', async () => {
    mocks.putProfilsTypes.mockResolvedValue({ data: { profils: PROFILS } })
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-profils-enregistrer'))

    await waitFor(() => expect(mocks.putProfilsTypes).toHaveBeenCalled())
    const envoyes = mocks.putProfilsTypes.mock.calls[0][0]
    expect(envoyes).toHaveLength(1)
    expect(envoyes[0].cle).toBe('villa')
    // La courbe part sous le nom que le PUT attend (`courbe`), telle que le
    // serveur l'a servie — aucune valeur n'est arrondie ni inventée.
    expect(envoyes[0].courbe.annuel).toEqual(COURBE_24)
    expect(envoyes[0].provenance).toBe('Relevé de compteur, mars 2026')
  })

  it('l’enregistrement remonte l’erreur serveur SOUS le profil fautif', async () => {
    const MOTIF = 'Profil « villa » : La provenance est obligatoire.'
    mocks.putProfilsTypes.mockRejectedValue({
      response: { status: 400, data: { 'villa.provenance': [MOTIF] } },
    })
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-profils-enregistrer'))

    // Ligne 0 = le profil « villa » : c'est LÀ que le motif s'affiche.
    expect(await screen.findByTestId('cal-biblio-profil-erreur-0'))
      .toHaveTextContent(MOTIF)
    expect(screen.queryByTestId('cal-biblio-profils-erreur')).toBeNull()
  })

  it('un refus « profils[N] » retombe sur la bonne ligne malgré le repli', async () => {
    const MOTIF = 'Le profil n°1 n’a pas de clé.'
    mocks.putProfilsTypes.mockRejectedValue({
      response: { status: 400, data: { 'profils[0].cle': [MOTIF] } },
    })
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-profils-enregistrer'))

    expect(await screen.findByTestId('cal-biblio-profil-erreur-0'))
      .toHaveTextContent(MOTIF)
  })

  it('un refus qui ne vise aucun profil est dit sans être réécrit', async () => {
    const MOTIF = 'Les profils types se donnent en liste ordonnée.'
    mocks.putProfilsTypes.mockRejectedValue({
      response: { status: 400, data: { profils: [MOTIF] } },
    })
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-profils-enregistrer'))

    expect(await screen.findByTestId('cal-biblio-profils-erreur'))
      .toHaveTextContent(MOTIF)
  })

  it('« Ajouter un profil » ne remplit AUCUNE valeur par défaut', async () => {
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-profil-ajouter'))

    expect(screen.getByTestId('cal-biblio-profil-cle-2')).toHaveValue('')
    expect(screen.getByTestId('cal-biblio-profil-libelle-2')).toHaveValue('')
    expect(screen.getByTestId('cal-biblio-profil-provenance-2')).toHaveValue('')
    expect(screen.getByTestId('cal-biblio-profil-courbe-2')).toHaveValue('')
    expect(screen.getByTestId('cal-biblio-profil-famille-2')).toHaveValue('')
  })

  it('sans `calepinage_gerer` : consultation seule, aucun geste d’écriture', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    await waitFor(() => expect(screen.getByTestId('cal-biblio-profils-liste'))
      .toBeInTheDocument())
    expect(screen.queryByTestId('cal-biblio-profil-ajouter')).toBeNull()
    expect(screen.queryByTestId('cal-biblio-profils-enregistrer')).toBeNull()
    expect(screen.getByTestId('cal-biblio-profil-cle-0')).toBeDisabled()
  })

  it('aucun profil servi : le DIT, sans tableau cassé', async () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    mocks.getProfilsTypes.mockResolvedValue({ data: { profils: [] } })
    render(<Bibliotheque />)

    expect(await screen.findByText(/Aucun profil type servi/))
      .toBeInTheDocument()
  })
})

/* ============================================================================
   CALX43 — PRÉRÉGLAGES ET FAVORIS MATÉRIEL, ÉDITABLES PAR LA PORTE EXISTANTE.
   ----------------------------------------------------------------------------
   Ce qui est prouvé : sans le droit de gérer, tout reste en lecture avec le
   badge existant ; une valeur sans source est refusée et la LIGNE est
   pointée ; un préréglage neuf n'arrive avec AUCUNE valeur par défaut ; les
   entrées réservées de la section (`jeux`, `kits`) traversent intactes.
   ========================================================================== */
describe('CALX43 — édition des préréglages et des favoris', () => {
  const rendreAvecDroit = async (reglages = REGLAGES) => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: reglages })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)
    await waitFor(() => expect(screen.getByTestId('cal-biblio-presets-edition'))
      .toBeInTheDocument())
  }

  it('sans `calepinage_gerer` : lecture seule, le badge existant, aucune édition', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: [] })
    render(<Bibliotheque />)

    expect(await screen.findByTestId('cal-biblio-lecture-seule')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-biblio-presets-edition')).toBeNull()
    expect(screen.queryByTestId('cal-biblio-favoris-edition')).toBeNull()
    expect(screen.getByText(/la création\/édition des\s+presets n’est pas proposée ici/))
      .toBeInTheDocument()
  })

  it('un préréglage sans source est REFUSÉ et sa ligne est pointée', async () => {
    await rendreAvecDroit()

    // La ligne 0 vient du contrat committé et ne porte AUCUNE source.
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))

    expect(screen.getByTestId('cal-biblio-preset-erreur-0'))
      .toHaveTextContent('doit porter sa source')
    expect(mocks.getParametres).toHaveBeenCalledTimes(1)
    // Rien n'a été envoyé : le PUT n'est pas appelé sur une valeur sans source.
    expect(mocks.putParametres).not.toHaveBeenCalled()
  })

  it('avec sa source, le préréglage part — et `jeux`/`kits` traversent intacts', async () => {
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    await rendreAvecDroit({
      ...REGLAGES,
      presets: {
        ...REGLAGES.presets,
        jeux: [{ id: 'maison', nom: 'Jeu maison' }],
        kits: [{ id: 7 }],
      },
    })

    await userEvent.type(screen.getByTestId('cal-biblio-preset-source-0'),
      'Fiche produit du fabricant, 2026')
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalled())
    const corps = mocks.putParametres.mock.calls[0][0]
    const cle = Object.keys(REGLAGES.presets)[0]
    expect(corps.presets[cle].source).toBe('Fiche produit du fabricant, 2026')
    // Les deux entrées réservées sont RENVOYÉES telles quelles : éditer un
    // préréglage n'efface pas le catalogue de kits (leçon services/presets).
    expect(corps.presets.jeux).toEqual([{ id: 'maison', nom: 'Jeu maison' }])
    expect(corps.presets.kits).toEqual([{ id: 7 }])
    // La section `favoris_materiel` n'est PAS touchée par cet envoi.
    expect(corps.favoris_materiel).toBeUndefined()
  })

  it('« Ajouter un préréglage » n’invente AUCUNE valeur par défaut', async () => {
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-preset-ajouter'))

    expect(screen.getByTestId('cal-biblio-preset-cle-1')).toHaveValue('')
    // ACAL961 — aucun champ n'est posé d'office : la liste des champs est vide.
    expect(screen.getByTestId('cal-biblio-preset-champs-1').querySelectorAll('input, [data-testid^="acal961-inconnu"]')).toHaveLength(0)
    expect(screen.getByTestId('cal-biblio-preset-source-1')).toHaveValue('')
  })

  it('un préréglage sans nom est refusé en pointant SA ligne', async () => {
    await rendreAvecDroit()

    await userEvent.click(screen.getByTestId('cal-biblio-preset-ajouter'))
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))

    // La ligne 0 est fautive la première (pas de source) : on la corrige.
    await userEvent.type(screen.getByTestId('cal-biblio-preset-source-0'), 'Facture ONEE')
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))
    expect(screen.getByTestId('cal-biblio-preset-erreur-1'))
      .toHaveTextContent('n’a pas de nom')
  })

  it('le refus SERVEUR s’affiche tel quel, sans être réécrit', async () => {
    const MOTIF = 'Section de réglages inconnue : « presets ».'
    mocks.putParametres.mockRejectedValue({
      response: { status: 400, data: { presets: MOTIF } },
    })
    await rendreAvecDroit()

    await userEvent.type(screen.getByTestId('cal-biblio-preset-source-0'), 'Fiche produit')
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))

    expect(await screen.findByTestId('cal-biblio-presets-erreur'))
      .toHaveTextContent(MOTIF)
  })

  it('ACAL960 — les produits du catalogue sont cochés, jamais des identifiants tapés', async () => {
    await rendreAvecDroit()

    expect(await screen.findByTestId('acal960-liste-modules')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-biblio-favori-ids-0')).toBeNull()
    expect(screen.queryByTestId('cal-biblio-favori-role-0')).toBeNull()
    // Les favoris du contrat sont déjà cochés ; la fiche incomplète est signalée, cochable.
    expect(screen.getByTestId('acal960-coche-modules-412')).toBeChecked()
    expect(screen.getByTestId('acal960-coche-modules-418')).toBeChecked()
    expect(screen.getByTestId('acal960-incomplete-modules-418')).toBeInTheDocument()
    expect(screen.getByTestId('acal960-coche-modules-418')).not.toBeDisabled()
  })

  it('ACAL960 — cocher un module et un onduleur : `modules` et `onduleurs` partent, `panneau` reste', async () => {
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    await rendreAvecDroit({
      ...REGLAGES,
      favoris_materiel: { panneau: [7], modules: [], onduleurs: [] },
    })

    await userEvent.click(await screen.findByTestId('acal960-coche-modules-412'))
    await userEvent.click(screen.getByTestId('acal960-coche-onduleurs-901'))
    await userEvent.click(screen.getByTestId('cal-biblio-favoris-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalled())
    const corps = mocks.putParametres.mock.calls[0][0]
    expect(corps.favoris_materiel).toEqual({ panneau: [7], modules: [412], onduleurs: [901] })
    expect(corps.presets).toBeUndefined()
  })

  it('ACAL960 — une clé non lue par le serveur reste affichée et se retire', async () => {
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    await rendreAvecDroit({ ...REGLAGES, favoris_materiel: { panneau: [7] } })

    expect(await screen.findByTestId('acal960-autre-panneau')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('cal-biblio-favori-retirer-0'))
    await userEvent.click(screen.getByTestId('cal-biblio-favoris-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalled())
    expect(mocks.putParametres.mock.calls[0][0].favoris_materiel).toEqual({})
  })

  it('ACAL961 — le préréglage montre ses champs typés avec unité, le champ inconnu est gardé', async () => {
    mocks.putParametres.mockResolvedValue({ data: REGLAGES })
    await rendreAvecDroit()

    // `orientation` est reconnu (liste de choix) ; `panneau_w` ne l'est pas.
    expect(screen.getByTestId('acal961-champ-0-orientation')).toHaveValue('portrait')
    expect(screen.getByTestId('acal961-inconnu-0-panneau_w')).toHaveTextContent('Champ non reconnu')
    // Un champ avec unité est proposé, sans valeur inventée.
    await userEvent.selectOptions(screen.getByTestId('acal961-ajouter-0'), 'allee_m')
    expect(screen.getByText(/Allée \(m\)/)).toBeInTheDocument()
    expect(screen.getByTestId('acal961-champ-0-allee_m')).toHaveValue(null)
    await userEvent.type(screen.getByTestId('acal961-champ-0-allee_m'), '0.4')
    await userEvent.type(screen.getByTestId('cal-biblio-preset-source-0'), 'Fiche K2')
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))

    await waitFor(() => expect(mocks.putParametres).toHaveBeenCalled())
    const { villa_standard: envoye } = mocks.putParametres.mock.calls[0][0].presets
    expect(envoye).toEqual({
      panneau_w: 580, orientation: 'portrait', allee_m: 0.4, source: 'Fiche K2',
    })
  })

  it('ACAL961 — un champ reconnu non numérique est refusé sous sa ligne', async () => {
    await rendreAvecDroit()

    await userEvent.selectOptions(screen.getByTestId('acal961-ajouter-0'), 'pitchDeg')
    await userEvent.type(screen.getByTestId('cal-biblio-preset-source-0'), 'Fiche K2')
    // Un nombre invalide ne peut pas être saisi dans un champ numérique : on
    // force la valeur comme le ferait un collage.
    const champ = screen.getByTestId('acal961-champ-0-pitchDeg')
    champ.type = 'text'
    await userEvent.type(champ, 'abc')
    await userEvent.click(screen.getByTestId('cal-biblio-presets-enregistrer'))

    expect(screen.getByTestId('cal-biblio-preset-erreur-0')).toHaveTextContent('doit être un nombre')
    expect(mocks.putParametres).not.toHaveBeenCalled()
  })
})

/* ============================================================================
   CALX42 — « PARTIR DE CE MODÈLE », DEPUIS LA BIBLIOTHÈQUE.
   ========================================================================== */
describe('CALX42 — créer un calepinage depuis un modèle', () => {
  const rendreModeles = async (droit = true) => {
    mocks.hasPermission.mockReturnValue(droit)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)
    await waitFor(() => expect(screen.getByTestId('cal-biblio-modele-5'))
      .toBeInTheDocument())
  }

  it('sans `calepinage_gerer` : le bouton n’apparaît pas', async () => {
    await rendreModeles(false)
    expect(screen.queryByTestId('cal-biblio-modele-partir-5')).toBeNull()
  })

  it('lot 67 — « Partir de ce modèle » nomme le nouveau rattachement sans mot en capitales', async () => {
    await rendreModeles()
    await userEvent.click(screen.getByTestId('cal-biblio-modele-partir-5'))
    const depart = screen.getByTestId('cal-biblio-modele-depart-5')
    expect(depart).toHaveTextContent('choisissez le nouveau rattachement')
    expect(motsEnCapitales(depart.textContent)).toEqual([])
  })

  it('le rattachement est CHOISI — celui du modèle n’est jamais recopié', async () => {
    mocks.depuisModele.mockResolvedValue({ data: DETAIL })
    mocks.searchClients.mockResolvedValue({ data: { results: [
      { id: 12, nom: 'Atlas', adresse: 'Casablanca' },
    ] } })
    await rendreModeles()

    await userEvent.click(screen.getByTestId('cal-biblio-modele-partir-5'))
    const client = screen.getByTestId('cal-biblio-modele-client')
    await userEvent.click(within(client).getByRole('combobox'))
    await userEvent.click(await screen.findByText('Atlas'))
    await userEvent.click(screen.getByTestId('cal-biblio-modele-creer'))

    await waitFor(() => expect(mocks.depuisModele)
      .toHaveBeenCalledWith({ modele_id: 5, client_id: 12 }, { idempotencyKey: expect.any(String) }))
    // Le champ laissé vide n'est PAS envoyé : rien n'est deviné.
    expect(mocks.depuisModele.mock.calls[0][0].lead_id).toBeUndefined()
    // Le calepinage créé s'ouvre depuis ici.
    expect(await screen.findByTestId('cal-biblio-modele-ouvrir'))
      .toHaveAttribute('href', `/calepinage/${DETAIL.id}`)
  })

  it('crée depuis un modèle avec un lead choisi par le sélecteur', async () => {
    mocks.depuisModele.mockResolvedValue({ data: DETAIL })
    mocks.getLeads.mockResolvedValue({ data: { results: [
      { id: 41, nom: 'Alami', prenom: 'Sara', ville: 'Rabat' },
    ] } })
    await rendreModeles()

    await userEvent.click(screen.getByTestId('cal-biblio-modele-partir-5'))
    // Plus AUCUN identifiant tapé : ni champ « Lead (identifiant) » ni
    // « Client (identifiant) ».
    expect(screen.queryByText(/\(identifiant\)/)).toBeNull()
    const lead = screen.getByTestId('cal-biblio-modele-lead')
    await userEvent.click(within(lead).getByRole('combobox'))
    await userEvent.click(await screen.findByText('Alami Sara'))
    await userEvent.click(screen.getByTestId('cal-biblio-modele-creer'))

    await waitFor(() => expect(mocks.depuisModele)
      .toHaveBeenCalledWith({ modele_id: 5, lead_id: 41 }, { idempotencyKey: expect.any(String) }))
    expect(await screen.findByTestId('cal-biblio-modele-ouvrir'))
      .toHaveAttribute('href', `/calepinage/${DETAIL.id}`)
  })

  it('lot 70 — réponse perdue puis nouvel appui : la MÊME clé d’idempotence repart ; après un succès, une clé neuve', async () => {
    mocks.depuisModele
      .mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout' })
      .mockResolvedValue({ data: DETAIL })
    await rendreModeles()

    await userEvent.click(screen.getByTestId('cal-biblio-modele-partir-5'))
    await userEvent.click(screen.getByTestId('cal-biblio-modele-creer'))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledTimes(1))
    await userEvent.click(await screen.findByTestId('cal-biblio-modele-creer'))
    await waitFor(() => expect(mocks.depuisModele).toHaveBeenCalledTimes(2))
    const cle = (i) => mocks.depuisModele.mock.calls[i][1].idempotencyKey
    expect(cle(1)).toBe(cle(0))
  })

  it('409 lead déjà ouvert : « Ouvrir l’existant »', async () => {
    mocks.depuisModele.mockRejectedValue({
      response: { status: 409, data: CONFLIT },
    })
    mocks.getLeads.mockResolvedValue({ data: { results: [
      { id: 41, nom: 'Alami', prenom: 'Sara', ville: 'Rabat' },
    ] } })
    await rendreModeles()

    await userEvent.click(screen.getByTestId('cal-biblio-modele-partir-5'))
    const lead = screen.getByTestId('cal-biblio-modele-lead')
    await userEvent.click(within(lead).getByRole('combobox'))
    await userEvent.click(await screen.findByText('Alami Sara'))
    await userEvent.click(screen.getByTestId('cal-biblio-modele-creer'))

    expect(await screen.findByTestId('cal-biblio-modele-erreur'))
      .toHaveTextContent(CONFLIT.lead)
    expect(screen.getByTestId('cal-biblio-modele-ouvrir-existant'))
      .toHaveAttribute('href', `/calepinage/${CONFLIT.calepinage_existant}`)
  })

  it('refus serveur : le motif s’affiche tel quel, sous la saisie', async () => {
    const MOTIF = 'Créer un projet depuis un modèle exige un nouveau lead ou client.'
    mocks.depuisModele.mockRejectedValue({
      response: { status: 400, data: { client_id: MOTIF } },
    })
    await rendreModeles()

    await userEvent.click(screen.getByTestId('cal-biblio-modele-partir-5'))
    await userEvent.click(screen.getByTestId('cal-biblio-modele-creer'))

    expect(await screen.findByTestId('cal-biblio-modele-erreur'))
      .toHaveTextContent(MOTIF)
    expect(screen.queryByTestId('cal-biblio-modele-ouvrir')).toBeNull()
  })
})

/* ============================================================================
   CALX352 — « MARQUER COMME MODÈLE », DEPUIS LA BIBLIOTHÈQUE.
   ========================================================================== */
describe('CALX352 — marquer un calepinage comme modèle', () => {
  const rendreBiblio = async (droit = true) => {
    mocks.hasPermission.mockReturnValue(droit)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    render(<Bibliotheque />)
    await waitFor(() => expect(screen.getByTestId('cal-biblio-modele-5'))
      .toBeInTheDocument())
  }

  it('sans `calepinage_gerer` : le geste n’est pas proposé', async () => {
    await rendreBiblio(false)
    expect(screen.queryByTestId('cal-biblio-marquer')).toBeNull()
  })

  // ACAL185 — le calepinage se CHOISIT dans la liste servie (`?q=`) :
  // la réponse est l'échantillon committé `calepinage_liste.json`.
  const choisir = async () => {
    const choix = screen.getByTestId('cal-biblio-marquer-choix')
    await userEvent.click(within(choix).getByRole('combobox'))
    await userEvent.click(await screen.findByText(LIGNE.titre))
  }

  it('marque un calepinage choisi dans la liste comme modèle', async () => {
    mocks.listeCalepinages.mockResolvedValue({ data: LISTE })
    mocks.marquerModele.mockResolvedValue({ data: { calepinage: LIGNE.id, modele: true } })
    await rendreBiblio()
    mocks.getModeles.mockResolvedValue({
      data: [...MODELES, { id: LIGNE.id, titre: LIGNE.titre }],
    })

    await choisir()
    expect(mocks.listeCalepinages).toHaveBeenCalled()
    expect(mocks.listeCalepinages.mock.calls[0][0]).toHaveProperty('q')
    await userEvent.click(screen.getByTestId('cal-biblio-marquer-bouton'))

    await waitFor(() => expect(mocks.marquerModele)
      .toHaveBeenCalledWith(String(LIGNE.id)))
    expect(await screen.findByTestId(`cal-biblio-modele-${LIGNE.id}`))
      .toHaveTextContent(LIGNE.titre)
  })

  it('rien de choisi : rien n’est envoyé, le motif est sous le sélecteur', async () => {
    await rendreBiblio()
    await userEvent.click(screen.getByTestId('cal-biblio-marquer-bouton'))
    expect(await screen.findByTestId('cal-biblio-marquer-erreur'))
      .toHaveTextContent(/Choisissez le calepinage/)
    expect(mocks.marquerModele).not.toHaveBeenCalled()
  })

  it('refus serveur : le motif s’affiche tel quel, sous le sélecteur', async () => {
    const MOTIF = 'Pas trouvé.'
    mocks.listeCalepinages.mockResolvedValue({ data: LISTE })
    mocks.marquerModele.mockRejectedValue({ response: { status: 404, data: { detail: MOTIF } } })
    await rendreBiblio()
    await choisir()
    await userEvent.click(screen.getByTestId('cal-biblio-marquer-bouton'))
    expect(await screen.findByTestId('cal-biblio-marquer-erreur')).toHaveTextContent(MOTIF)
  })
})

describe('CAL201 — l’écran est ATTEIGNABLE', () => {
  it('le module déclare la route `/calepinage/bibliotheque` avec ses rôles', async () => {
    const { default: config } = await import('./module.config.jsx')
    const route = config.routes.find((r) => r.path === '/calepinage/bibliotheque')
    expect(route, 'route de la bibliothèque absente du module').toBeTruthy()
    expect(Array.isArray(route.roles) && route.roles.length > 0).toBe(true)
  })

  it('un item de nav PERMANENT mène à `/calepinage/bibliotheque`', async () => {
    const { default: config } = await import('./module.config.jsx')
    const item = config.nav.items.find((i) => i.to === '/calepinage/bibliotheque')
    expect(item, 'entrée de nav de la bibliothèque absente').toBeTruthy()
  })
})

describe('Lot 69 — lectures en échec de la bibliothèque', () => {
  const preparer = () => {
    mocks.hasPermission.mockReturnValue(true)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
  }

  it('catalogue en échec : « Réessayer » le relit', async () => {
    preparer()
    mocks.getCatalogue.mockReset()
    mocks.getCatalogue.mockRejectedValueOnce(new Error('500'))
    mocks.getCatalogue.mockResolvedValue({ data: CATALOGUE })
    render(<Bibliotheque />)
    const avis = await screen.findByTestId('acal960-catalogue-erreur')
    await userEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('acal960-catalogue-erreur')).toBeNull())
    expect(mocks.getCatalogue).toHaveBeenCalledTimes(2)
  })

  it('marquage réussi puis relecture en échec : liste « pas à jour », jamais un refus', async () => {
    preparer()
    mocks.listeCalepinages.mockResolvedValue({ data: LISTE })
    mocks.marquerModele.mockResolvedValue({ data: { calepinage: LIGNE.id, modele: true } })
    render(<Bibliotheque />)
    await screen.findByTestId('cal-biblio-modele-5')
    mocks.getModeles.mockRejectedValueOnce(new Error('500'))
    await userEvent.click(within(screen.getByTestId('cal-biblio-marquer-choix')).getByRole('combobox'))
    await userEvent.click(await screen.findByText(LIGNE.titre))
    await userEvent.click(screen.getByTestId('cal-biblio-marquer-bouton'))

    const avis = await screen.findByTestId('cal-biblio-modeles-perimes')
    expect(avis).toHaveTextContent('pas à jour')
    expect(screen.queryByTestId('cal-biblio-marquer-erreur')).toBeNull()
    expect(screen.getByTestId('cal-biblio-modele-5')).toBeInTheDocument()
    mocks.getModeles.mockResolvedValue({ data: [...MODELES, { id: LIGNE.id, titre: LIGNE.titre }] })
    await userEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId(`cal-biblio-modele-${LIGNE.id}`)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-biblio-modeles-perimes')).toBeNull()
    expect(mocks.marquerModele).toHaveBeenCalledTimes(1)
  })
})

describe('Lot 69 — catalogue illisible en lecture seule', () => {
  it('dit l’échec, « Réessayer » relit le catalogue', async () => {
    mocks.hasPermission.mockReturnValue(false)
    mocks.getParametres.mockResolvedValue({ data: REGLAGES })
    mocks.getModeles.mockResolvedValue({ data: MODELES })
    mocks.getCatalogue.mockReset()
    mocks.getCatalogue.mockRejectedValueOnce(new Error('500'))
    mocks.getCatalogue.mockResolvedValue({ data: CATALOGUE })
    render(<Bibliotheque />)
    const avis = await screen.findByTestId('acal960-catalogue-erreur')
    expect(screen.getByTestId('cal-biblio-favoris-liste')).toBeInTheDocument()
    await userEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('acal960-catalogue-erreur')).toBeNull())
    expect(mocks.getCatalogue).toHaveBeenCalledTimes(2)
  })
})
