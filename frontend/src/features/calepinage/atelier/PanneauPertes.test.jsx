import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   CALX18 — L'ÉDITEUR DES POSTES DE PERTES.
   ----------------------------------------------------------------------------
   CE QUE CE TEST TIENT :
     * une ligne par poste du catalogue SERVI — le poste mensuel (« salissure »)
       en DOUZE champs, les autres en un pourcentage + une source ;
     * un poste ENTAMÉ (un pourcentage tapé) sans source est REFUSÉ avant tout
       envoi réseau, le champ pointé — règle fondateur du 08/09/2026 ;
     * le refus 400 du serveur (qui NOMME son champ) atterrit SOUS le même
       poste ;
     * le total affiché est celui des SEULS postes saisis, avec la mention
       exacte exigée par la tâche.
   ========================================================================== */

const CATALOGUE_TEST = [
  { poste: 'iam', libelle: 'Incidence (IAM)',
    reference: 'PVsyst — pertes du champ de modules et du système', mensuel: false },
  { poste: 'salissure', libelle: 'Salissure',
    reference: 'PVsyst — perte par salissure', mensuel: true },
  { poste: 'onduleur', libelle: 'Rendement onduleur',
    reference: 'PVsyst — pertes de l’onduleur', mensuel: false },
]

/* ACAL136 — les réponses viennent de `contract_samples/calepinage_pertes.json`
   (jamais écrites à la main) ; le catalogue (clé servie par la vue, absente de
   l'échantillon) est celui du test. */
const CONTRAT = exempleContrat('calepinage', 'calepinage_pertes')
const CONTRAT_VIDE = exempleContrat('calepinage', 'calepinage_pertes', 'exemple_non_simulable')

const REPONSE_VIDE = {
  ...CONTRAT_VIDE,
  postes: [],
  catalogue: CATALOGUE_TEST,
}

/* ACAL396 — le bouton de calcul du diagramme est sous `calepinage_gerer` (doublure : pas de Provider Redux). */
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

const pertes = vi.fn()
const enregistrerPertes = vi.fn()
const resultat = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      pertes: (...a) => pertes(...a),
      enregistrerPertes: (...a) => enregistrerPertes(...a),
      resultat: (...a) => resultat(...a),
    },
  },
}))

const { default: PanneauPertes } = await import('./PanneauPertes')
const { default: PanneauPertesUnifie } = await import('./PanneauPertesUnifie')

const rendre = () => render(
  <MemoryRouter><PanneauPertes calepinageId={1} /></MemoryRouter>,
)

const champPct = (poste) => screen.getByTestId(`cal-pertes-champ-${poste}`).querySelector('input')
const champSource = (poste) => screen.getByTestId(`cal-pertes-source-${poste}`).querySelector('select')

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('CALX18 — une ligne par poste du catalogue servi', () => {
  it('monte une ligne par poste, la salissure en douze champs mensuels', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    rendre()

    for (const item of CATALOGUE_TEST) {
      expect(await screen.findByTestId(`cal-pertes-poste-${item.poste}`)).toBeInTheDocument()
    }
    expect(champPct('iam')).toBeInTheDocument()
    expect(champSource('iam')).toBeInTheDocument()
    for (let i = 0; i < 12; i += 1) {
      expect(screen.getByTestId(`cal-pertes-salissure-mois-${i}`)).toBeInTheDocument()
    }
    // Aucun pas, aucune borne : la saisie n'est jamais snappée ni refusée.
    expect(champPct('iam')).toHaveAttribute('step', 'any')
  })
})

describe('CALX18 — un poste sans source est refusé AVANT tout envoi', () => {
  it('pointe le champ fautif et n’appelle jamais le serveur', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    rendre()
    await screen.findByTestId('cal-pertes-poste-iam')

    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    // Aucune source choisie pour « iam ».
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))

    const erreur = await screen.findByTestId('cal-pertes-erreur-iam')
    expect(erreur).toHaveTextContent('source')
    expect(screen.getByTestId('cal-pertes-bandeau')).toHaveTextContent('Incidence (IAM)')
    expect(screen.getByTestId('cal-pertes-bandeau').querySelector('a[href="#cal-pertes-iam"]'))
      .toBeTruthy()
    expect(enregistrerPertes).not.toHaveBeenCalled()
  })
})

describe('CALX18 — le refus 400 du serveur atterrit SOUS le bon poste', () => {
  it('un poste valide envoyé, refusé par le serveur, porte son message', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    enregistrerPertes.mockRejectedValue({
      response: { data: { iam: ['Le pourcentage du poste « iam » est illisible.'] } },
    })
    rendre()
    await screen.findByTestId('cal-pertes-poste-iam')

    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))

    expect(await screen.findByTestId('cal-pertes-erreur-iam'))
      .toHaveTextContent('illisible')
    expect(enregistrerPertes).toHaveBeenCalledTimes(1)
  })
})

/* Lot 62 (point 2) — un refus du serveur dont la clé ne nomme aucun poste affiché n'était dit QUE par la notification
   passagère (le bandeau montrait la clé brute) : il reste sous le bouton, en clair, jusqu'au geste suivant réussi.
   Le corps est celui du contrat (`contract_samples/calepinage_pertes.json › enregistrer_pertes.refus_sans_source`). */
describe('Lot 62 (point 2) — le refus du serveur qui ne nomme aucun poste reste DANS la page', () => {
  const REFUS = documentContrat('calepinage', 'calepinage_pertes').enregistrer_pertes.refus_sans_source
  const [[CLE, PHRASE]] = Object.entries(REFUS)

  it('dit la phrase servie sous le bouton après la notification, jamais la clé ; la réussite suivante l’efface', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    enregistrerPertes.mockRejectedValueOnce({ response: { status: 400, data: REFUS } })
      .mockResolvedValueOnce({ data: {} })
    rendre()
    await screen.findByTestId('cal-pertes-poste-iam')
    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))

    const refus = await screen.findByRole('alert')
    vi.useFakeTimers()
    vi.advanceTimersByTime(10_000) // la notification passagère (8 s) est partie
    vi.useRealTimers()
    expect(refus).toHaveAttribute('data-zone', 'pertes-refus')
    expect(refus).toHaveTextContent(PHRASE)
    expect(document.body).not.toHaveTextContent(CLE)

    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    expect(await screen.findByTestId('cal-pertes-message')).toHaveTextContent('Postes de pertes enregistrés.')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('CALX18 — le total est celui des postes SAISIS, avec sa mention', () => {
  it('additionne les postes saisis et affiche la mention exacte', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    rendre()
    await screen.findByTestId('cal-pertes-poste-iam')

    fireEvent.change(champPct('iam'), { target: { value: '2' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.change(champPct('onduleur'), { target: { value: '2.5' } })
    fireEvent.change(champSource('onduleur'), { target: { value: 'fiche' } })
    // « salissure » reste vide : le total ne le compte pas.

    await waitFor(() => {
      expect(screen.getByTestId('cal-pertes-total')).toHaveTextContent('4,5 %')
    })
    expect(screen.getByTestId('cal-pertes-mention')).toHaveTextContent(
      'ces postes ne sont plus transmis à PVGIS : la chaîne de pertes les '
      + 'applique un à un ; un poste devenu calculable par la chaîne '
      + 'y sera écarté et le dira',
    )
  })
})

describe('UN-CHIFFRE-EXPERT — un total servi prime sur la somme des postes saisis', () => {
  const postes = () => ({ data: { ...CONTRAT, catalogue: CATALOGUE_TEST } })
  const somme = String(CONTRAT.postes.reduce((a, p) => a + (p.mensuel ? p.mensuel[0] : p.pct), 0).toFixed(1)).replace('.', ',')

  it('« Pertes au total » dit la valeur servie ; la somme saisie est nommée pour ce qu’elle est, à la virgule', async () => {
    pertes.mockResolvedValue(postes())
    resultat.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_resultat', 'exemple') })
    rendre()

    const bloc = await screen.findByTestId('cal-pertes-total')
    await waitFor(() => expect(bloc).toHaveTextContent('Pertes au total20,1 %'))
    expect(bloc).toHaveTextContent(`Somme simple des postes saisis, avant calcul : ${somme} %`)
    expect(bloc).not.toHaveTextContent(/\d\.\d+ %|Total des postes saisis/)
  })

  it('simulation périmée : aucun total servi, seule la somme nommée', async () => {
    pertes.mockResolvedValue(postes())
    resultat.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime') })
    rendre()

    const bloc = await screen.findByTestId('cal-pertes-total')
    await waitFor(() => expect(resultat).toHaveBeenCalled())
    expect(bloc).toHaveTextContent(`Somme simple des postes saisis, avant calcul${somme} %`)
    expect(bloc).not.toHaveTextContent('Pertes au total')
  })
})

/* ACAL136 — le statut de chaque poste, le forçage signé, et l'aller-retour qui
   ne perd rien (poste hors catalogue, source null, références). */
describe('ACAL136 — statuts, forçage signé, aller-retour sans perte', () => {
  // Le catalogue du test ne connaît que `salissure` ; chaque autre poste du
  // contrat est « hors catalogue » — il doit survivre à l'enregistrement.
  const reponse = (extra = []) => ({
    data: {
      ...CONTRAT,
      postes: [...CONTRAT.postes, ...extra],
      catalogue: [CATALOGUE_TEST[1]],
    },
  })
  const attendu = (p) => {
    const poste = {
      poste: p.poste, libelle: p.libelle, pct: p.pct, source: p.source,
      reference: p.reference ?? '', mensuel: p.mensuel,
    }
    if (p.force) { poste.force = true; poste.motif_force = p.motif_force }
    return poste
  }

  it('aller-retour : hors catalogue et source null conservés', async () => {
    const neige = {
      mensuel: null, force: false, motif_force: '', etape: null, raison: '',
      poste: 'neige', libelle: 'Neige', pct: 1.5, source: null, reference: null, statut: 'non_source',
    }
    pertes.mockResolvedValue(reponse([neige]))
    enregistrerPertes.mockResolvedValue({ data: { ...CONTRAT, postes: CONTRAT.postes } })
    rendre()
    await screen.findByTestId('cal-pertes-poste-neige')

    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))

    await waitFor(() => expect(enregistrerPertes).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('cal-pertes-bandeau')).toBeNull()
    expect(enregistrerPertes.mock.calls[0][1]).toEqual({
      postes: [...CONTRAT.postes, neige].map(attendu),
    })
  })

  it('étape calculante en lecture seule', async () => {
    pertes.mockResolvedValue(reponse())
    rendre()
    await screen.findByTestId('cal-pertes-poste-temperature')

    expect(screen.getByTestId('acal136-statut-temperature')).toHaveTextContent(
      "Calculé par l'étape Thermique — votre saisie n'est pas appliquée",
    )
    expect(champPct('temperature')).toBeDisabled()
    expect(champSource('temperature')).toBeDisabled()
    expect(screen.getByTestId('acal136-forcer-temperature')).toBeInTheDocument()
    // Un poste appliqué reste éditable.
    expect(champPct('soiling')).not.toBeDisabled()
  })

  it('forcer exige un motif', async () => {
    pertes.mockResolvedValue(reponse())
    enregistrerPertes.mockResolvedValue({ data: { ...CONTRAT } })
    rendre()
    await screen.findByTestId('cal-pertes-poste-temperature')

    fireEvent.click(screen.getByTestId('acal136-forcer-temperature'))
    // Forcé : la ligne redevient éditable, mais le motif est obligatoire.
    expect(champPct('temperature')).not.toBeDisabled()
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    expect(await screen.findByTestId('cal-pertes-erreur-temperature')).toHaveTextContent('motif')
    expect(enregistrerPertes).not.toHaveBeenCalled()

    fireEvent.change(
      screen.getByTestId('acal136-motif-temperature').querySelector('input'),
      { target: { value: 'Mesure sur site du 12/03' } },
    )
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))

    await waitFor(() => expect(enregistrerPertes).toHaveBeenCalledTimes(1))
    const envoye = enregistrerPertes.mock.calls[0][1].postes.find((p) => p.poste === 'temperature')
    expect(envoye).toMatchObject({
      force: true, motif_force: 'Mesure sur site du 12/03', source: 'fiche', pct: 8,
    })
  })

  it('remplace le réglage société affiché', async () => {
    pertes.mockResolvedValue(reponse())
    rendre()
    await screen.findByTestId('cal-pertes-poste-wiring')

    expect(screen.getByTestId('acal136-statut-wiring'))
      .toHaveTextContent(/Remplace le réglage société \(2 %\)/)
  })

  it('hors chaîne : la raison servie est affichée', async () => {
    pertes.mockResolvedValue(reponse())
    rendre()
    await screen.findByTestId('cal-pertes-poste-degradation')

    expect(screen.getByTestId('acal136-statut-degradation'))
      .toHaveTextContent("Hors chaîne : N'agit pas sur la production de l'année 1.")
  })

  it('une ligne éditée sans source reste refusée, une ligne intacte à source null passe', async () => {
    pertes.mockResolvedValue(reponse())
    rendre()
    await screen.findByTestId('cal-pertes-poste-availability')

    // `availability` : source null servie — intacte, aucun refus.
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    await waitFor(() => expect(enregistrerPertes).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('cal-pertes-erreur-availability')).toBeNull()

    // Éditée : le pourcentage change, toujours sans source → refus nommé.
    enregistrerPertes.mockClear()
    fireEvent.change(champPct('availability'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    expect(await screen.findByTestId('cal-pertes-erreur-availability')).toHaveTextContent('source')
    expect(enregistrerPertes).not.toHaveBeenCalled()
  })
})

describe('ACAL44 — lecture seule (devis lié figé)', () => {
  it('lecture seule : Enregistrer désactivé', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    render(<MemoryRouter><PanneauPertes calepinageId={1} lectureSeule
      fermeture={{ etat: 'revisable', raison: 'Devis accepté : conception figée.' }} /></MemoryRouter>)

    const bouton = await screen.findByTestId('cal-pertes-enregistrer')
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('cal-pertes-lecture-seule'))
      .toHaveTextContent('Devis accepté : conception figée. « Réviser (nouvelle version) » rouvre l’écriture.')
    fireEvent.click(bouton)
    expect(enregistrerPertes).not.toHaveBeenCalled()
  })
})

describe('ACAL396 — `onEnregistre` après un enregistrement réussi, jamais après un refus', () => {
  it('appelé une fois après succès', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    enregistrerPertes.mockResolvedValue({ data: {} })
    const onEnregistre = vi.fn()
    render(<MemoryRouter><PanneauPertes calepinageId={1} onEnregistre={onEnregistre} /></MemoryRouter>)
    await screen.findByTestId('cal-pertes-poste-iam')
    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    await waitFor(() => expect(onEnregistre).toHaveBeenCalledTimes(1))
  })

  it('jamais appelé après un refus du serveur', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    enregistrerPertes.mockRejectedValue({ response: { data: { iam: ['refusé'] } } })
    const onEnregistre = vi.fn()
    render(<MemoryRouter><PanneauPertes calepinageId={1} onEnregistre={onEnregistre} /></MemoryRouter>)
    await screen.findByTestId('cal-pertes-poste-iam')
    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    await screen.findByTestId('cal-pertes-erreur-iam')
    expect(onEnregistre).not.toHaveBeenCalled()
  })

  it('panneau unifié : enregistrer un poste relit le diagramme (bandeau « périmée ») sans changer d’onglet', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    enregistrerPertes.mockResolvedValue({ data: {} })
    // Réponses du CONTRAT `calepinage_resultat.json` (jamais un mock à la main) :
    // à jour, puis périmée après l'enregistrement du poste.
    const aJour = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    const perimee = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime')
    // Deux lectures à jour (l'écran de l'étape, puis le diagramme ouvert), puis la périmée.
    resultat.mockResolvedValueOnce({ data: aJour }).mockResolvedValueOnce({ data: aJour }).mockResolvedValue({ data: perimee })
    render(<MemoryRouter><PanneauPertesUnifie calepinageId={1} /></MemoryRouter>)
    // Étape Résultats (maquette) : le diagramme et l'édition des postes sont dans « Détail des pertes et réglages ».
    fireEvent.click(await screen.findByText('Détail des pertes et réglages'))
    await screen.findByTestId('cal143-panneau')
    expect(screen.queryByTestId('calx48-perime')).toBeNull()
    await screen.findByTestId('cal-pertes-poste-iam')
    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    expect((await screen.findAllByTestId('calx48-perime')).length).toBeGreaterThan(0)
    expect(resultat).toHaveBeenCalledTimes(4) // l'écran de l'étape ET le diagramme relisent
  })
})

/* ACAL979 — un poste non saisi cite le réglage société servi par `catalogue[].societe`
   (exemple du contrat `calepinage_pertes.json`) ; un poste saisi garde son texte. */
describe('ACAL979 — la valeur héritée du réglage société', () => {
  const CATALOGUE = exempleContrat('calepinage', 'calepinage_pertes').catalogue

  it('le poste Incidence dit « Réglage société : ASHRAE, b0 = 0,05 », la salissure « aucun », l’ohmique rien', async () => {
    pertes.mockResolvedValue({ data: { ...CONTRAT_VIDE, postes: [], catalogue: CATALOGUE } })
    rendre()
    expect(await screen.findByTestId('acal979-societe-iam')).toHaveTextContent('Réglage société : ASHRAE, b0 = 0,05')
    expect(screen.getByTestId('acal979-societe-salissure')).toHaveTextContent('Réglage société : aucun')
    expect(screen.getByTestId('cal-pertes-poste-ohmique_dc')).toBeInTheDocument()
    expect(screen.queryByTestId('acal979-societe-ohmique_dc')).toBeNull()
  })

  it('un poste SAISI garde son texte : aucune ligne « Réglage société »', async () => {
    const saisi = { poste: 'iam', libelle: 'Incidence (IAM)', pct: 3, source: 'saisie', reference: 'x', mensuel: null }
    pertes.mockResolvedValue({ data: { ...CONTRAT_VIDE, postes: [saisi], catalogue: CATALOGUE } })
    rendre()
    await screen.findByTestId('cal-pertes-poste-iam')
    expect(screen.queryByTestId('acal979-societe-iam')).toBeNull()
  })

  it('FERMETURE — sur une variante, le motif est celui de l’atelier, pas « figée »', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    render(<MemoryRouter><PanneauPertes calepinageId={1} lectureSeule
      fermeture={{ etat: 'variante', raison: 'Vous êtes sur une variante du calepinage.' }} /></MemoryRouter>)
    const motif = await screen.findByTestId('cal-pertes-lecture-seule')
    expect(motif).toHaveTextContent('Vous êtes sur une variante du calepinage. Ouvrez le calepinage principal pour modifier.')
    expect(motif).not.toHaveTextContent(/figée|Réviser|révisez/)
  })
})

describe('PanneauPertes — écriture restée sans réponse', () => {
  const EXPIRE = { code: 'ECONNABORTED' }
  const saisir = async () => {
    rendre()
    await screen.findByTestId('cal-pertes-poste-iam')
    fireEvent.change(champPct('iam'), { target: { value: '3.5' } })
    fireEvent.change(champSource('iam'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
  }

  it('la relecture porte les postes envoyés : dit enregistré', async () => {
    let ecrits = null
    pertes.mockImplementation(async () => ({ data: ecrits ? { ...REPONSE_VIDE, postes: ecrits } : REPONSE_VIDE }))
    enregistrerPertes.mockImplementation(async (id, corps) => { ecrits = corps.postes; throw EXPIRE })
    await saisir()
    expect(await screen.findByText('Postes de pertes enregistrés.')).toBeInTheDocument()
    expect(screen.queryByText(/Enregistrement refusé/)).toBeNull()
  })

  /* `reference` est éditée, envoyée et relue : seule changée et non écrite, elle ne peut pas passer pour enregistrée. */
  it.each([
    ['non écrite', 'Ma note', 'Mon ancienne note', false],
    ['écrite (le serveur ôte les espaces de bord)', '  Ma note ', 'Ma note', true],
    ['vidée (le serveur remet celle du catalogue)', ' ', CATALOGUE_TEST[0].reference, true],
  ])('seule la référence change, %s', async (_cas, tapee, relue, reussie) => {
    const poste = (reference) => ({ poste: 'iam', libelle: 'Incidence (IAM)', pct: 3, source: 'saisie', reference, mensuel: null })
    let servi = poste('Mon ancienne note')
    pertes.mockImplementation(async () => ({ data: { ...REPONSE_VIDE, postes: [servi] } }))
    enregistrerPertes.mockImplementation(async () => { servi = poste(relue); throw EXPIRE })
    rendre()
    const champ = (await screen.findByTestId('acal136-reference-iam')).querySelector('input')
    fireEvent.change(champ, { target: { value: tapee } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    expect(await screen.findByText(reussie ? 'Postes de pertes enregistrés.' : /n’est pas confirmé/, {}, { timeout: 4500 }))
      .toBeInTheDocument()
    if (!reussie) expect(champ).toHaveValue(tapee)
  })

  /* Poste mensuel : l'envoi n'a pas de `pct`, le serveur y range la moyenne (`services/pertes.py`). */
  it.each([['les douze mois écrits', 0, true], ['un mois différent', 1, false]])('poste mensuel, %s', async (_cas, ecart, reussie) => {
    let servi = null
    pertes.mockImplementation(async () => ({ data: { ...REPONSE_VIDE, postes: servi ? [servi] : [] } }))
    enregistrerPertes.mockImplementation(async (id, { postes: [envoye] }) => {
      expect(envoye).not.toHaveProperty('pct')
      servi = { ...envoye, pct: 2, mensuel: envoye.mensuel.map((v, i) => (i === 0 ? v + ecart : v)) }
      throw EXPIRE
    })
    rendre()
    await screen.findByTestId('cal-pertes-poste-salissure')
    for (let i = 0; i < 12; i += 1) {
      fireEvent.change(screen.getByTestId(`cal-pertes-salissure-mois-${i}`), { target: { value: '2' } })
    }
    fireEvent.change(champSource('salissure'), { target: { value: 'pvgis' } })
    fireEvent.click(screen.getByTestId('cal-pertes-enregistrer'))
    expect(await screen.findByText(reussie ? 'Postes de pertes enregistrés.' : /n’est pas confirmé/, {}, { timeout: 4500 }))
      .toBeInTheDocument()
  })

  it('la relecture montre l’ancien état : l’échec est dit en clair, jamais un refus', async () => {
    pertes.mockResolvedValue({ data: REPONSE_VIDE })
    enregistrerPertes.mockRejectedValue(EXPIRE)
    await saisir()
    expect(await screen.findByText(/n’est pas confirmé/, {}, { timeout: 4500 })).toBeInTheDocument()
    expect(screen.queryByText(/Enregistrement refusé/)).toBeNull()
    expect(screen.queryByText('Postes de pertes enregistrés.')).toBeNull()
  })
})
