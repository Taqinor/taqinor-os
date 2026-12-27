/* ACAL469 — l'onglet « Optimiser » : lance le balayage, suit le job, affiche la
   grille (couleur = rendement spécifique), applique l'optimum à l'atelier.

   Les charges servies viennent du contrat `calepinage_balayage.json` (ACAL388,
   `exemple` = accusé 202, `exemple_resultat` = résultat du job) — jamais d'un
   objet écrit à la main. Mutant visé : ne pas épingler l'azimut ⇒ échec. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { exempleContrat, fichierContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { balayer: vi.fn(), get: vi.fn() }, moteur: { resultat: vi.fn(), pose: vi.fn() } },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import PanneauOptimiser from './PanneauOptimiser'
import { documentSurfacePose, KIND_SOL } from '../surfacePose'

const accuse = () => exempleContrat('calepinage', 'calepinage_balayage', 'exemple')
const resultat = () => exempleContrat('calepinage', 'calepinage_balayage', 'exemple_resultat')

const servir = (res) => {
  calepinageApi.calepinages.balayer.mockResolvedValue({ data: accuse() })
  calepinageApi.moteur.resultat.mockResolvedValue({
    data: { ...accuse(), statut: 'done', progress_pct: 100, resultat: res },
  })
}

/* Lot 42 (R42-12) — le détail servi (`calepinage_detail.json`) : sans `pans_optimisables` par défaut (ancien
   serveur, comportement d'avant), avec la clé dans les tests R42-12. */
const DETAIL = () => exempleContrat('calepinage', 'calepinage_detail', 'exemple')
const servirDetail = (pans) => {
  const detail = DETAIL()
  if (pans === undefined) delete detail.pans_optimisables
  else detail.pans_optimisables = pans
  calepinageApi.calepinages.get.mockResolvedValue({ data: detail })
}

beforeEach(() => { vi.clearAllMocks(); servirDetail(undefined) })
afterEach(() => { cleanup(); window.localStorage.removeItem('calepinage.mode_expert.anonyme') })

// R42-12 (2028) — « Lancer » n'est actif qu'une fois le détail lu : on attend qu'il le soit avant de cliquer.
const lancerPret = () => waitFor(() => {
  const bouton = screen.getByTestId('acal469-lancer')
  expect(bouton).toBeEnabled()
  return bouton
})

describe('PanneauOptimiser (ACAL469)', () => {
  it('Lancer poste le balayage, suit le job puis affiche la grille colorée et l’optimum', async () => {
    servir({ ...resultat(), grille: resultat().grille.map((l) => ({ inclinaison_deg: l.inclinaison_deg, p50_kwh: l.p50_kwh, rendement_specifique_kwh_kwc: l.rendement_specifique_kwh_kwc })) })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    await screen.findByTestId('acal469-grille')
    const [, corps] = calepinageApi.calepinages.balayer.mock.calls[0]
    expect(calepinageApi.calepinages.balayer.mock.calls[0][0]).toBe(7)
    expect(corps.pan).toBe(1)
    expect(corps.axes.map((a) => a.nom)).toEqual(['inclinaison_deg', 'azimut_deg'])
    const cases = screen.getAllByTestId('acal469-case')
    expect(cases).toHaveLength(2)
    expect(cases[0].style.background).not.toBe(cases[1].style.background)
    expect(screen.getByTestId('acal469-optimum')).toHaveTextContent('1 100,0 kWh/kWc')
    expect(screen.queryByTestId('acal469-incomplet')).toBeNull()
  })

  it('Lot 54 — la ligne `reference` du contrat est nommée « Pose actuelle », en tête ; aucune autre', async () => {
    servir(exempleContrat('calepinage', 'calepinage_balayage', 'exemple_resultat_pose_actuelle'))
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    const table = await screen.findByTestId('acal469-grille')
    const lignes = within(table).getAllByRole('row').slice(1)
    expect(lignes[0]).toHaveTextContent('25')
    expect(within(lignes[0]).getByTestId('lot54-pose-actuelle')).toHaveTextContent('Pose actuelle')
    expect(screen.getAllByTestId('lot54-pose-actuelle')).toHaveLength(1)
    expect(screen.getByTestId('acal469-optimum')).toHaveTextContent('(pose actuelle)')
    expect(table).not.toHaveTextContent('reference')
  })

  it('Lot 54 — sans ligne `reference` (contrat d’avant) : aucun libellé « Pose actuelle »', async () => {
    servir(resultat())
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    await screen.findByTestId('acal469-grille')
    expect(screen.queryByTestId('lot54-pose-actuelle')).toBeNull()
    expect(screen.getByTestId('acal469-optimum')).not.toHaveTextContent('pose actuelle')
  })

  it('Appliquer l’optimum épingle inclinaison ET azimut par appliquerSection(choixConception)', async () => {
    servir({
      // Lot 52 — deux cases : à une seule, aucun optimum n'est dit.
      grille: [{ inclinaison_deg: 20, azimut_deg: 180, p50_kwh: 1100, rendement_specifique_kwh_kwc: 1100 },
        { inclinaison_deg: 10, azimut_deg: 180, p50_kwh: 1000, rendement_specifique_kwh_kwc: 1000 }],
      optimum: { inclinaison_deg: 20, azimut_deg: 180, p50_kwh: 1100, rendement_specifique_kwh_kwc: 1100 },
      complete: true, socle_manquant: [],
    })
    const appliquerSection = vi.fn()
    // Lot 66 — l'atelier relit l'azimut servi tel quel : un seul geste, rien n'est retiré.
    const serializeLayout = () => ({ choixConception: { tilt: 20, azimuth: 180, epingles: ['tilt', 'azimuth'] } })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection, serializeLayout }} />)
    fireEvent.click(await lancerPret())
    fireEvent.click(await screen.findByTestId('acal469-appliquer'))
    expect(appliquerSection).toHaveBeenCalledTimes(1)
    expect(appliquerSection).toHaveBeenCalledWith('choixConception', {
      tilt: 20, azimuth: 180, epingles: ['tilt', 'azimuth'],
    })
    expect(screen.getByTestId('acal469-message')).toHaveTextContent('enregistrez le calepinage')
  })

  /* Lot 66 (ACAL813 clause 5, ACAL469) — l'atelier ne pose un pavage de toit qu'au sud ou aligné sur le toit : un
     azimut servi qu'il ne relit pas (150° ⇒ 180°) n'est jamais dit « appliqué » ni laissé épinglé à une autre valeur ;
     seule l'inclinaison reste épinglée et la phrase le dit. Même geste pour l'année et pour le mois. Mutant : ne pas
     relire l'atelier ⇒ rouge. */
  it.each([
    ['l’année', 'acal469-appliquer', ''],
    ['le mois', 'acal813-appliquer', '7'],
  ])('Lot 66 — Appliquer pour %s : azimut 150° relu 180° par l’atelier ⇒ seule l’inclinaison reste épinglée, dit en clair', async (_quoi, bouton, mois) => {
    const point = { inclinaison_deg: 15, azimut_deg: 150, p50_kwh: 1100, rendement_specifique_kwh_kwc: 1100 }
    servir({ grille: [point, { ...point, azimut_deg: 180, rendement_specifique_kwh_kwc: 1000 }], optimum: point,
      optimum_mois: point, ecart_mois_kwh: 0, complete: true, socle_manquant: [] })
    const appliquerSection = vi.fn()
    const serializeLayout = () => ({ choixConception: { tilt: 15, azimuth: 180, epingles: ['tilt', 'azimuth'] } })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection, serializeLayout }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: mois } })
    fireEvent.click(await lancerPret())
    fireEvent.click(await screen.findByTestId(bouton))
    expect(appliquerSection).toHaveBeenNthCalledWith(1, 'choixConception', { tilt: 15, azimuth: 150, epingles: ['tilt', 'azimuth'] })
    expect(appliquerSection).toHaveBeenLastCalledWith('choixConception', { tilt: 15, epingles: ['tilt'] })
    const message = screen.getByTestId('acal469-message')
    expect(message).toHaveTextContent('L’azimut de 150° n’a pas pu être appliqué')
    expect(message).not.toHaveTextContent('Optimum appliqué')
  })

  /* Lot 66 (point 2) — le pan BALAYÉ est le champ au sol `s1` (`pans_optimisables` servi : la « Zone 1 » n'est pas
     optimisable). L'optimum est posé sur CE champ — moteur relancé à 15° / 150°, surface remplacée à sa place — jamais
     dans `choixConception` (les pans de toit de l'atelier). Mutant : le champ balayé non retrouvé ⇒ échec. */
  it.each([
    ['l’année', 'acal469-appliquer', ''],
    ['le mois', 'acal813-appliquer', '7'],
  ])('Lot 66 — Appliquer pour %s sur un champ au sol balayé : ce champ est reposé à 15° / 150°, la Zone 1 intouchée', async (_quoi, bouton, mois) => {
    servirDetail(DETAIL().pans_optimisables)
    const point = { inclinaison_deg: 15, azimut_deg: 150, p50_kwh: 1100, rendement_specifique_kwh_kwc: 1100 }
    servir({ grille: [point, { ...point, azimut_deg: 180, rendement_specifique_kwh_kwc: 1000 }], optimum: point,
      optimum_mois: point, ecart_mois_kwh: 0, complete: true, socle_manquant: [] })
    const pose = exempleContrat('calepinage', 'pose', 'exemple_sol')
    calepinageApi.moteur.pose.mockResolvedValue({ data: pose })
    const champ = documentSurfacePose({
      repere: 's1', label: 'Champ au sol 1', largeurM: '20', profondeurM: '10', tiltDeg: '25', rowAzimuthDeg: '180',
      moduleLongM: '2.1', moduleCourtM: '1.1', puissanceWc: '550', modulesParTable: '2',
    }, pose, KIND_SOL)
    const appliquerSection = vi.fn()
    const serializeLayout = () => ({ choixConception: { tilt: 30, azimuth: 180, epingles: [] }, poseSurfaces: [champ] })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection, serializeLayout }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: mois } })
    fireEvent.click(await lancerPret())
    expect(calepinageApi.calepinages.balayer.mock.calls[0][1].pan).toBe(2)
    fireEvent.click(await screen.findByTestId(bouton))
    await waitFor(() => expect(appliquerSection).toHaveBeenCalled())
    expect(appliquerSection.mock.calls.map(([cle]) => cle)).toEqual(['poseSurfaces'])
    const [{ demande, sol }] = calepinageApi.moteur.pose.mock.calls[0]
    expect(demande.kits[0].inclinaison_deg).toBe(15)
    expect(demande.surfaces[0].azimut_deg).toBe(150)
    expect(sol).toEqual({ latitude_deg: DETAIL().contexte_geographique.pin.lat })
    const [[, surfaces]] = appliquerSection.mock.calls
    expect(surfaces).toHaveLength(1)
    expect(surfaces[0]).toMatchObject({ kind: 'sol', id: 's1', tiltDeg: 15, rowAzimuthDeg: 150 })
    expect(surfaces[0].engine.modules).toBe(pose.plans[0].modules)
    expect(screen.getByTestId('acal469-message')).toHaveTextContent('Inclinaison 15° et azimut 150° posés sur « Champ au sol 1 »')
  })

  /* Lot 90 (B27) — le champ passait de 110 à 88 panneaux sans un mot : le message dit le nombre avant → après, et se tait s'il tient. */
  it.each([
    [110, 88, 'Le nombre de panneaux change : 110 → 88 (78,65 → 62,92 kWc). Enregistrez le calepinage'],
    [88, 88, null],
  ])('B27 — « Appliquer pour ce mois » : %i → %i panneaux', async (avant, apres, phrase) => {
    const champ = { ...champSeme(), moduleWc: 715 }
    champ.engine = { ...champ.engine, modules: avant }
    servirDetail([{ numero: 1, cle: champ.id, libelle: champ.label, optimisable: true, motif: null }])
    const point = { inclinaison_deg: 35, azimut_deg: 180, p50_kwh: 1100, rendement_specifique_kwh_kwc: 1100 }
    servir({ grille: [point, { ...point, inclinaison_deg: 20, rendement_specifique_kwh_kwc: 1000 }], optimum: point,
      optimum_mois: point, ecart_mois_kwh: 0, complete: true, socle_manquant: [] })
    const pose = exempleContrat('calepinage', 'pose', 'exemple_sol')
    calepinageApi.moteur.pose.mockResolvedValue({ data: { ...pose, plans: [{ ...pose.plans[0], modules: apres }] } })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn(), serializeLayout: () => ({ poseSurfaces: [champ] }) }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '1' } })
    fireEvent.click(await lancerPret())
    fireEvent.click(await screen.findByTestId('acal813-appliquer'))
    const message = screen.getByTestId('acal469-message')
    await waitFor(() => expect(message).toHaveTextContent('posés sur'))
    if (phrase) expect(message).toHaveTextContent(phrase)
    else expect(message).not.toHaveTextContent('nombre de panneaux')
  })

  /* Lot 67 (e2-F1) — « Appliquer pour ce mois » sur la copie de « Exemple — champ au sol » : le champ SEMÉ (lu tel quel
     dans `exemples/champ_sol_sud.json`) part au moteur ; un champ sans dimensions du module est refusé en NOMMANT la
     surface par son nom affiché (jamais son identifiant) et en disant quoi remplir et où (D-ACAL-228). */
  const champSeme = () => JSON.parse(readFileSync(join(dirname(dirname(fichierContrat('calepinage', 'x'))), 'exemples', 'champ_sol_sud.json'), 'utf8')).poseSurfaces[0]
  it.each([
    ['le champ de l’exemple semé part au moteur', () => champSeme(), null],
    ['un pan occupe déjà tout le champ : la partie commune part en zone interdite', () => champSeme(), null, false, true],
    ['un champ sans module ni nom : refus qui dit quoi remplir et où', () => ({ ...champSeme(), label: '', moduleLongM: undefined, moduleCourtM: undefined }), ['ce champ au sol', '« Module — grand côté (m) » et « Module — petit côté (m) »', 'choisissez « Expert » (boutons « Guidé | Expert », en haut de l’écran ou dans le menu « Plus »), puis ouvrez l’étape Toit, onglet « Terrain »'], false],
    ['ACAL2160 — une ombrière : l’optimum n’est pas appliqué, le refus nomme l’étape, l’onglet et le mode', () => ({ ...champSeme(), kind: 'ombriere', label: 'Parking' }), ['« Parking » n’est pas un champ au sol', 'choisissez « Expert » (boutons « Guidé | Expert », en haut de l’écran ou dans le menu « Plus »), puis ouvrez l’étape Toit, onglet « Ombrière »'], false],
    ['ACAL2160 — une ombrière, en Expert : le refus nomme l’étape, l’onglet et le mode', () => ({ ...champSeme(), kind: 'ombriere', label: 'Parking' }), ['ouvrez l’étape Toit, onglet « Ombrière » (mode Expert)'], true],
    ['un champ sans module, en Expert : refus qui nomme l’étape, l’onglet et le mode (ACAL2160)', () => ({ ...champSeme(), label: '', moduleLongM: undefined, moduleCourtM: undefined }), ['ce champ au sol', 'ouvrez l’étape Toit, onglet « Terrain » (mode Expert)'], true],
  ])('Lot 67 — Appliquer pour ce mois : %s', async (_cas, surface, refus, expert = false, superpose = false) => {
    if (expert) window.localStorage.setItem('calepinage.mode_expert.anonyme', '1')
    const champ = surface()
    servirDetail([{ numero: 1, cle: champ.id, libelle: champ.label, optimisable: true, motif: null }])
    const point = { inclinaison_deg: 15, azimut_deg: 150, p50_kwh: 1100, rendement_specifique_kwh_kwc: 1100 }
    servir({ grille: [point, { ...point, azimut_deg: 180, rendement_specifique_kwh_kwc: 1000 }], optimum: point,
      optimum_mois: point, ecart_mois_kwh: 0, complete: true, socle_manquant: [] })
    calepinageApi.moteur.pose.mockResolvedValue({ data: exempleContrat('calepinage', 'pose', 'exemple_sol') })
    const serializeLayout = () => ({ poseSurfaces: [champ], zones: superpose ? [{ id: 'PAN-A', vertices: champ.vertices }] : [] })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn(), serializeLayout }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
    fireEvent.click(await lancerPret())
    fireEvent.click(await screen.findByTestId('acal813-appliquer'))
    const message = screen.getByTestId('acal469-message')
    if (!refus) {
      await waitFor(() => expect(calepinageApi.moteur.pose).toHaveBeenCalledTimes(1))
      expect(message).not.toHaveTextContent('n’est pas appliqué')
      // P102-01 — l'optimum posé sur le champ laisse vide ce qu'un pan occupe déjà.
      const interdites = calepinageApi.moteur.pose.mock.calls[0][0].demande.zones
      expect(interdites.length > 0).toBe(superpose)
      if (!superpose) return
      await waitFor(() => expect(message).toHaveTextContent('La partie commune avec le pan « Zone 1 » reste vide'))
      // le moteur n'a trouvé aucune place : le refus dit aussi que le pan occupe l'endroit
      calepinageApi.moteur.pose.mockResolvedValue({ data: { plans: [{ modules: 0, tables: [] }] } })
      fireEvent.click(screen.getByTestId('acal813-appliquer'))
      await waitFor(() => expect(message).toHaveTextContent(/n’est pas appliqué .*La partie commune avec le pan « Zone 1 » reste vide/))
      return
    }
    expect(calepinageApi.moteur.pose).not.toHaveBeenCalled()
    for (const morceau of refus) expect(message).toHaveTextContent(morceau)
    if (expert) expect(message).not.toHaveTextContent('choisissez « Expert »')
    expect(message).not.toHaveTextContent(champ.id)
  })

  it('un résultat incomplet est signalé avec le socle manquant', async () => {
    servir({ ...resultat(), complete: false, socle_manquant: ['pvgis'] })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    expect(await screen.findByTestId('acal469-incomplet')).toHaveTextContent('pvgis')
  })

  it('ACAL2115 — balayage arrêté au temps permis : les cases faites affichées, la phrase de ce qui manque', async () => {
    const motif = '1 case sur 2 calculée : le temps permis est atteint avant inclinaison 20°, rapport DC/AC 1,2.'
    const base = resultat()
    servir({ ...base, grille: base.grille.slice(0, 1), optimum: base.grille[0], etat: 'partiel',
      manque: { cases: [{ inclinaison_deg: 20, ratio_dc_ac: 1.2 }], raison: 'temps', motif } })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    expect(await screen.findByTestId('acal2115-partiel')).toHaveTextContent(motif)
    expect(screen.getByTestId('acal469-grille')).toBeInTheDocument()
    expect(screen.queryByText(/interrompu/)).toBeNull()
  })

  /* Lot 52 (point 2) — partiel à UNE case (la pose actuelle, calculée d'abord) : rien à comparer, donc ni
     « Optimum » ni écart du mois ni « Appliquer » ; l'écran dit le compte et le geste. À deux cases ou plus,
     l'optimum est dit « parmi les K cases calculées » (la règle du motif servi, `balayage.py::_manque`). */
  it.each([
    [1, null, '1 case calculée sur 6'],
    [2, 'Optimum parmi les 2 cases calculées', null],
  ])('Lot 52 — partiel à %i case(s) : optimum « %s », compte « %s »', async (faites, optimum, compte) => {
    const base = resultat()
    const ligne = (i) => ({ ...base.grille[1], inclinaison_deg: 10 * i })
    const grille = Array.from({ length: faites }, (_, i) => ligne(i))
    servir({ ...base, grille, optimum: grille[0], optimum_mois: grille[0], ecart_mois_kwh: 0, etat: 'partiel',
      manque: { cases: Array.from({ length: 6 - faites }, (_, i) => ({ inclinaison_deg: 50 + i })), raison: 'temps',
        motif: `${faites} case(s) sur 6 calculée(s) : le temps permis est atteint.` } })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn() }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
    fireEvent.click(await lancerPret())
    await screen.findByTestId('acal469-grille')
    const panneau = screen.getByTestId('acal469-panneau')
    if (optimum) expect(screen.getByTestId('acal469-optimum')).toHaveTextContent(optimum)
    else {
      expect(panneau.textContent).not.toMatch(/optimum|kWh en juillet/i)
      expect(screen.queryByTestId('acal469-appliquer')).toBeNull()
    }
    if (compte) expect(screen.getByTestId('lot52-cases')).toHaveTextContent(`${compte} : il faut au moins deux cases calculées pour les comparer. Relancez le balayage (« Lancer »)`)
    else expect(screen.queryByTestId('lot52-cases')).toBeNull()
  })

  /* ACAL813 (lot 69) — balayage ACHEVÉ avec des cases non calculées : la phrase du mois dit sur combien de cases elle
     repose et lesquelles manquent. Mutant : taire `manque.cases` dans la phrase ⇒ échec. */
  it('ACAL813 — cases en échec à la fin : la phrase du mois dit sa base et les cases manquantes', async () => {
    const base = resultat()
    const grille = [0, 1].map((i) => ({ ...base.grille[1], inclinaison_deg: 10 * i }))
    servir({ ...base, grille, optimum: grille[0], optimum_mois: grille[1], ecart_mois_kwh: 12, etat: 'partiel',
      manque: { cases: [{ inclinaison_deg: 50 }, { inclinaison_deg: 60 }], raison: 'temps',
        motif: '2 cases sur 4 calculées : le temps permis est atteint.' } })
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn() }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
    fireEvent.click(await lancerPret())
    const phrase = await screen.findByTestId('acal813-mois')
    expect(phrase).toHaveTextContent('pour juillet')
    expect(phrase).toHaveTextContent('sur 2 cases calculées sur 4 ; non calculées : 50°, 60°')
  })

  /* Lot 52 (point 5, dossier 2100) — une relecture du job qui expire (20 s d'axios) faisait dire « Le suivi du
     balayage a été interrompu. » sans plus jamais relire le job, dont les cases faites étaient publiées ensuite.
     Mutant : `surInterruption` qui conclut au premier échec ⇒ échec. */
  it.each([
    ['un échec isolé : relu seul 2 s plus tard', 1, false],
    ['3 échecs d’affilée : suivi perdu, « Relire le balayage » rend les cases', 3, true],
  ])('Lot 52 — %s', async (_cas, echecs, geste) => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const base = resultat()
      const enCours = { data: { ...accuse(), statut: 'running', progress_pct: 50, resultat: null } }
      calepinageApi.calepinages.balayer.mockResolvedValue({ data: accuse() })
      calepinageApi.moteur.resultat.mockResolvedValueOnce(enCours)
      for (let i = 0; i < echecs; i += 1) calepinageApi.moteur.resultat.mockRejectedValueOnce({ code: 'ECONNABORTED' })
      calepinageApi.moteur.resultat.mockResolvedValue({ data: { ...accuse(), statut: 'done', progress_pct: 100,
        resultat: { ...base, etat: 'partiel', manque: { cases: [{ inclinaison_deg: 30 }], raison: 'suivi', motif: '2 cases sur 3 calculées.' } } } })
      render(<PanneauOptimiser calepinageId={7} />)
      const lancer = await lancerPret()
      await act(async () => { fireEvent.click(lancer) })
      // Un pas de 2 s par relecture, dans `act` : chaque réponse est rendue avant la relecture suivante (navigateur).
      for (let i = 0; i <= echecs; i += 1) await act(() => vi.advanceTimersByTimeAsync(2000))
      if (geste) {
        expect(screen.getByTestId('lot52-suivi-perdu')).toHaveTextContent('Le suivi du balayage a été interrompu')
        fireEvent.click(screen.getByTestId('lot52-relire'))
      }
      expect(await screen.findByTestId('acal2115-partiel')).toHaveTextContent('2 cases sur 3 calculées.')
      expect(screen.getAllByTestId('acal469-case')).toHaveLength(2)
      expect(screen.queryByText(/interrompu/)).toBeNull()
      expect(calepinageApi.moteur.resultat).toHaveBeenCalledTimes(echecs + 2)
    } finally {
      vi.useRealTimers()
      calepinageApi.moteur.resultat.mockReset() // un échec ne laisse pas ses réponses « Once » aux tests suivants
    }
  })

  /* Lot 63 (ACAL2115) — le temps permis atteint, le serveur POURSUIT le balayage dans le même job (resté
     « running ») et publie les cases faites : l'écran les affiche pendant qu'il relit le job, sans « Relancez »
     ni « Appliquer » tant qu'il court, puis la grille complète. Mutant : n'afficher que le résultat final ⇒ échec. */
  it('Lot 63 — balayage poursuivi par le serveur : les cases faites s’affichent en cours, puis la grille complète', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const base = resultat()
      const motif = '1 case sur 2 calculée : le balayage se poursuit pour la dernière, elles s’affichent ici à mesure.'
      const partiel = { ...base, grille: base.grille.slice(0, 1), etat: 'partiel',
        manque: { cases: base.grille.slice(1, 2), raison: 'temps', motif } }
      calepinageApi.calepinages.balayer.mockResolvedValue({ data: accuse() })
      calepinageApi.moteur.resultat.mockResolvedValueOnce({ data: { ...accuse(), statut: 'running', progress_pct: 50, resultat: partiel } })
      calepinageApi.moteur.resultat.mockResolvedValue({ data: { ...accuse(), statut: 'done', progress_pct: 100, resultat: base } })
      render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn() }} />)
      const lancer = await lancerPret()
      await act(async () => { fireEvent.click(lancer) })
      expect(await screen.findByTestId('acal2115-partiel')).toHaveTextContent(motif)
      expect(screen.getAllByTestId('acal469-case')).toHaveLength(1)
      expect(screen.queryByTestId('lot52-cases')).toBeNull()
      expect(screen.queryByTestId('acal469-appliquer')).toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(2000))
      expect(screen.getAllByTestId('acal469-case')).toHaveLength(base.grille.length)
      expect(screen.queryByTestId('acal2115-partiel')).toBeNull()
      expect(calepinageApi.moteur.resultat).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
      calepinageApi.moteur.resultat.mockReset()
    }
  })

  /* ACAL813 (lot 69) — pendant le balayage, deux cases faites sur l'exemple du contrat suffisent à comparer : aucune
     conclusion (optimum, « X° pour juillet… ») ne s'affiche avant la fin. Mutant : retirer `!enCours` ⇒ échec. */
  it('ACAL813 — la conclusion du mois n’apparaît qu’une fois le balayage achevé, pas pendant', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const base = resultat()
      const motif = '2 cases sur 3 calculées : le balayage se poursuit, elles s’affichent ici à mesure.'
      const partiel = { ...base, grille: base.grille.slice(0, 2), etat: 'partiel',
        manque: { cases: base.grille.slice(2, 3), raison: 'temps', motif } }
      calepinageApi.calepinages.balayer.mockResolvedValue({ data: accuse() })
      calepinageApi.moteur.resultat.mockResolvedValueOnce({ data: { ...accuse(), statut: 'running', progress_pct: 50, resultat: partiel } })
      calepinageApi.moteur.resultat.mockResolvedValue({ data: { ...accuse(), statut: 'done', progress_pct: 100, resultat: base } })
      render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn() }} />)
      fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
      const lancer = await lancerPret()
      await act(async () => { fireEvent.click(lancer) })
      expect(await screen.findByTestId('acal2115-partiel')).toHaveTextContent(motif)
      expect(screen.getAllByTestId('acal469-case')).toHaveLength(2)
      expect(screen.queryByTestId('acal469-optimum')).toBeNull()
      expect(screen.queryByTestId('acal813-mois')).toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(2000))
      expect(screen.getByTestId('acal469-optimum')).toBeInTheDocument()
      expect(screen.getByTestId('acal813-mois')).toHaveTextContent('pour juillet')
    } finally {
      vi.useRealTimers()
      calepinageApi.moteur.resultat.mockReset()
    }
  })

  it('ACAL2115 — résultat complet (`manque: null` du contrat) : aucune phrase de cases manquantes', async () => {
    servir(resultat())
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    await screen.findByTestId('acal469-grille')
    expect(screen.queryByTestId('acal2115-partiel')).toBeNull()
  })

  /* ACAL813 — le critère « mois » (ACAL812). L'exemple du contrat porte un
     optimum du mois identique à celui de l'année : il est décalé ici pour que
     lire `optimum` au lieu de `optimum_mois` se voie (mutant). */
  it('ACAL813 — juillet poste `critere` et affiche « X° pour juillet, Y° pour l’année » et l’écart du mois', async () => {
    const res = resultat()
    const mois = { ...res.optimum_mois, inclinaison_deg: res.optimum.inclinaison_deg + 10 }
    servir({ ...res, optimum_mois: mois, ecart_mois_kwh: res.ecart_mois_kwh + 12 })
    const appliquerSection = vi.fn()
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection }} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
    fireEvent.click(await lancerPret())
    const phrase = await screen.findByTestId('acal813-mois')
    expect(calepinageApi.calepinages.balayer.mock.calls[0][1].critere).toEqual({ nom: 'mois', mois: 7 })
    expect(phrase).toHaveTextContent(
      `${mois.inclinaison_deg}° pour juillet, ${res.optimum.inclinaison_deg}° pour l’année : + 12 kWh en juillet`)
    // Lot 66 (point 5) — cible tactile de 44 px (`min-h-11`), comme la liste des mois. Mutant : classe retirée ⇒ échec.
    expect(screen.getByTestId('acal813-appliquer')).toHaveClass('min-h-11')
    fireEvent.click(screen.getByTestId('acal813-appliquer'))
    expect(appliquerSection).toHaveBeenCalledWith('choixConception', { tilt: mois.inclinaison_deg, epingles: ['tilt'] })
  })

  /* Lot 69 (point 4a) — un écart nul, ou qui s'arrondit à zéro, s'écrit « 0 kWh » sans signe. Mutant : signe toujours
     écrit ⇒ « + 0 kWh » ou « − 0 kWh » ⇒ échec. */
  it.each([0, 0.4, -0.3])('Lot 69 — écart du mois de %s kWh : « 0 kWh en juillet », sans signe', async (ecart) => {
    const res = resultat()
    const mois = { ...res.optimum_mois, inclinaison_deg: res.optimum.inclinaison_deg + 10 }
    servir({ ...res, optimum_mois: mois, ecart_mois_kwh: ecart })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
    fireEvent.click(await lancerPret())
    const phrase = await screen.findByTestId('acal813-mois')
    expect(phrase.textContent).toMatch(/l’année : 0 kWh en juillet$/)
    expect(phrase.textContent).not.toMatch(/[+−] 0 kWh/)
  })

  /* Lot 66 (point 3) — la grille balaie aussi l'azimut : la phrase du mois dit l'inclinaison ET l'azimut de chaque
     optimum (rose des vents + degrés servis). Mutant : l'azimut retiré de la phrase ⇒ échec. */
  it('Lot 66 — azimut balayé : « 15° orienté sud-est (150°) pour juillet, 20° orienté sud (180°) pour l’année »', async () => {
    const res = resultat()
    const annee = { ...res.optimum, azimut_deg: 180 }
    const mois = { ...res.optimum_mois, inclinaison_deg: 15, azimut_deg: 150 }
    servir({ ...res, grille: [annee, mois], optimum: annee, optimum_mois: mois })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.change(screen.getByLabelText('Optimiser pour le mois de'), { target: { value: '7' } })
    fireEvent.click(await lancerPret())
    expect(await screen.findByTestId('acal813-mois')).toHaveTextContent(
      `15° orienté sud-est (150°) pour juillet, ${annee.inclinaison_deg}° orienté sud (180°) pour l’année`)
  })

  it('ACAL813 — « Toute l’année » par défaut : aucun critère posté, aucune phrase du mois', async () => {
    servir(resultat())
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    await screen.findByTestId('acal469-optimum')
    expect(calepinageApi.calepinages.balayer.mock.calls[0][1]).not.toHaveProperty('critere')
    expect(screen.queryByTestId('acal813-mois')).toBeNull()
  })

  it('ACAL813 — la liste offre « Toute l’année » puis les 12 mois', () => {
    render(<PanneauOptimiser calepinageId={7} />)
    const options = within(screen.getByLabelText('Optimiser pour le mois de')).getAllByRole('option')
    expect(options).toHaveLength(13)
    expect(options[0]).toHaveTextContent('Toute l’année')
    expect(options[12]).toHaveTextContent('décembre')
  })

  /* ACAL1629 — la météo dite AVANT le bouton, jamais une clé de réglage. */
  it('ACAL1629 — une phrase d’avant-lancement dit ce que la météo permet, sans clé technique', () => {
    render(<PanneauOptimiser calepinageId={7} />)
    const phrase = screen.getByTestId('acal1629-meteo')
    expect(phrase).toHaveTextContent('une année type ou une série horaire')
    expect(phrase).toHaveTextContent('fenêtre météo à un an')
    expect(phrase.textContent).not.toMatch(/mode_meteo|gh_w_m2|gi_w_m2|parametres\./)
    const lancer = screen.getByTestId('acal469-lancer')
    expect(phrase.compareDocumentPosition(lancer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('ACAL1629 — un refus météo du balayage ne montre jamais la clé du réglage', async () => {
    calepinageApi.calepinages.balayer.mockRejectedValue({ response: { data: {
      'parametres.simulation.mode_meteo': ['L’optimisation demande une année type ou une série horaire : passez la fenêtre météo à un an (Réglages simulation).'],
    } } })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    const refus = await screen.findByTestId('acal469-refus')
    expect(refus).toHaveTextContent('passez la fenêtre météo à un an')
    expect(refus.textContent).not.toMatch(/mode_meteo|parametres\./)
  })

  /* ACAL1629 — l'échec du JOB de balayage : l'écran lit `elements[0].{champ, motif}` publiés
     par `_publier_echec` (charge `exemple_refus` du contrat de simulation, même route
     `moteur/resultat`). Phrases = `MOTIF_BALAYAGE_*` de `apps/calepinage/tasks.py`. */
  const echecDuJob = (champ, motif) => {
    const refus = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_refus')
    calepinageApi.calepinages.balayer.mockResolvedValue({ data: accuse() })
    calepinageApi.moteur.resultat.mockResolvedValue({
      data: { ...refus, message_erreur: motif, elements: [{ ...refus.elements[0], champ, motif }] },
    })
  }
  const lancerEtLireLeRefus = async () => {
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    return screen.findByTestId('acal469-refus')
  }

  it('ACAL1629 — job dépassé en temps : la phrase servie avec le geste, jamais le nom de l’exception', async () => {
    echecDuJob('', 'Le balayage a dépassé le temps permis : réduisez la grille (moins d\'inclinaisons ou d\'orientations) puis relancez-le.')
    const refus = await lancerEtLireLeRefus()
    expect(refus.textContent).toBe(
      'Le balayage a dépassé le temps permis : réduisez la grille (moins d\'inclinaisons ou d\'orientations) puis relancez-le.')
  })

  it('ACAL1629 — un ancien job qui publie « SoftTimeLimitExceeded() » ne le montre pas', async () => {
    echecDuJob('', 'SoftTimeLimitExceeded()')
    const refus = await lancerEtLireLeRefus()
    expect(refus.textContent).not.toContain('SoftTimeLimitExceeded')
    expect(refus.textContent).toContain('relancez')
    expect(refus.textContent).not.toMatch(/simulation/i)
  })

  /* ACAL1629 (suite) — la phrase de remplacement d'un nom d'exception brut parle du BALAYAGE
     dans cet onglet (l'onglet de la simulation garde la sienne : PanneauProduction.test.jsx). */
  it('ACAL1629 (suite) — un ancien job qui publie « KeyError: ’zones’ » dit que le balayage a échoué, jamais « la simulation »', async () => {
    echecDuJob('', "KeyError: 'zones'")
    const refus = await lancerEtLireLeRefus()
    expect(refus.textContent).toBe('Le balayage a échoué : relancez-le.')
  })

  it('ACAL1629 (suite) — la phrase du serveur pour une erreur inattendue du balayage passe telle quelle', async () => {
    const phrase = 'Le balayage a échoué sur une erreur inattendue du serveur : relancez-le ; si cela se reproduit, signalez-le à l\'administrateur.'
    echecDuJob('', phrase)
    const refus = await lancerEtLireLeRefus()
    expect(refus.textContent).toBe(phrase)
    expect(refus.textContent).not.toMatch(/simulation/i)
  })

  it('ACAL1629 — job refusé sur la météo pluriannuelle : la phrase seule, sans la clé publiée', async () => {
    echecDuJob('meteo.gi_w_m2', 'L\'optimisation demande une année type ou une série horaire : passez la fenêtre météo à un an (Réglages simulation).')
    const refus = await lancerEtLireLeRefus()
    expect(refus.textContent).toBe(
      'L\'optimisation demande une année type ou une série horaire : passez la fenêtre météo à un an (Réglages simulation).')
    for (const cle of ['meteo.', 'gi_w_m2', 'gh_w_m2']) expect(refus.textContent).not.toContain(cle)
  })

  /* Rejeu 18 — PVGIS injoignable : le serveur publie `champ: 'production'` (défaut de
     `PvgisIndisponible`) ; l'écran montre la phrase seule, jamais « production : ». */
  it('Rejeu 18 — job refusé par PVGIS injoignable : la phrase seule, sans « production : »', async () => {
    const phrase = 'PVGIS est injoignable ou trop lent à répondre : relancez le balayage dans un instant.'
    echecDuJob('production', phrase)
    const refus = await lancerEtLireLeRefus()
    expect(refus.textContent).toBe(phrase)
  })

  it('ACAL1629 (revue) — un champ pointé utile (axes.*) reste nommé', async () => {
    calepinageApi.calepinages.balayer.mockRejectedValue({ response: { data: {
      'axes.inclinaison_deg': ['Le minimum dépasse le maximum.'],
    } } })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    const refus = await screen.findByTestId('acal469-refus')
    expect(refus).toHaveTextContent('axes.inclinaison_deg : Le minimum dépasse le maximum.')
  })

  it('un refus 400 du serveur nomme le champ fautif', async () => {
    calepinageApi.calepinages.balayer.mockRejectedValue({ response: { data: { pan: ['Pan introuvable dans le document : 9.'] } } })
    render(<PanneauOptimiser calepinageId={7} />)
    fireEvent.click(await lancerPret())
    // Lot 42 (R42-12) — la phrase du serveur nomme déjà le pan : plus de préfixe brut « pan : ».
    await waitFor(() => expect(screen.getByTestId('acal469-refus').textContent).toBe('Pan introuvable dans le document : 9.'))
  })
})

/* Lot 63 (R27-8) — `dernier_balayage` du détail (`calepinage_detail.json`, exemples `exemple_dernier_balayage` et
   `exemple_dernier_balayage_perime`) : relu tel quel à la réouverture, sans rien relancer. Mutants : ignorer la clé, ou
   taire `perime` ⇒ rouge. */
describe('PanneauOptimiser — le dernier balayage relu à la réouverture (R27-8)', () => {
  const servirDernier = (cle) => {
    const detail = DETAIL()
    detail.dernier_balayage = exempleContrat('calepinage', 'calepinage_detail', cle)
    calepinageApi.calepinages.get.mockResolvedValue({ data: detail })
    return detail.dernier_balayage
  }

  it('à la réouverture, la grille du dernier balayage est relue avec son critère et sa date, sans relancer', async () => {
    servirDernier('exemple_dernier_balayage')
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn() }} />)
    const entete = await screen.findByTestId('lot63-dernier-balayage')
    expect(entete).toHaveTextContent('Dernier balayage du 20/12/2026')
    expect(entete).toHaveTextContent('optimisé pour juillet')
    expect(entete).toHaveTextContent('pan n° 2')
    expect(screen.getAllByTestId('acal469-case')).toHaveLength(2)
    expect(screen.getByTestId('acal469-optimum')).toHaveTextContent('1 100,0 kWh/kWc')
    expect(screen.getByTestId('acal813-mois')).toHaveTextContent('juillet')
    // Lot 66 (point 4) — la liste reprend le mois du dernier balayage servi, pas « Toute l’année ». Mutant : `''` ⇒ échec.
    expect(screen.getByLabelText('Optimiser pour le mois de')).toHaveValue('7')
    expect(screen.queryByTestId('lot63-perime')).toBeNull()
    expect(screen.getByTestId('acal469-appliquer')).toBeInTheDocument()
    expect(calepinageApi.calepinages.balayer).not.toHaveBeenCalled()
    expect(calepinageApi.moteur.resultat).not.toHaveBeenCalled()
  })

  it('la pose a changé depuis : la phrase servie le dit en clair et « Appliquer » n’est pas proposé', async () => {
    const dernier = servirDernier('exemple_dernier_balayage_perime')
    render(<PanneauOptimiser calepinageId={7} builderApi={{ appliquerSection: vi.fn() }} />)
    expect(await screen.findByTestId('lot63-perime')).toHaveTextContent(dernier.motif_perime)
    expect(screen.getAllByTestId('acal469-case')).toHaveLength(2)
    expect(screen.queryByTestId('acal469-appliquer')).toBeNull()
    expect(screen.queryByTestId('acal813-appliquer')).toBeNull()
  })

  it('un nouveau balayage lancé remplace le dernier relu', async () => {
    servirDernier('exemple_dernier_balayage_perime')
    servir(resultat())
    render(<PanneauOptimiser calepinageId={7} />)
    await screen.findByTestId('lot63-perime')
    fireEvent.click(await lancerPret())
    await waitFor(() => expect(calepinageApi.moteur.resultat).toHaveBeenCalled())
    await screen.findByTestId('acal469-grille')
    expect(screen.queryByTestId('lot63-dernier-balayage')).toBeNull()
    expect(screen.queryByTestId('lot63-perime')).toBeNull()
  })
})

describe('PanneauOptimiser — les pans servis (R42-12, `pans_optimisables`)', () => {
  it('Lot 69 — projet entièrement au sol : « champ » ; un dossier de toiture ou mixte garde « pan » mot pour mot', async () => {
    servirDetail([{ numero: 1, cle: 'c1', libelle: 'Champ A', optimisable: true, motif: null }])
    const sol = { poseSurfaces: [{ id: 'c1', kind: 'sol', label: 'Champ A' }] }
    const { unmount } = render(<PanneauOptimiser calepinageId={7} builderApi={{ serializeLayout: () => sol }} />)
    expect(await screen.findByLabelText('Champ n°')).toBeInTheDocument()
    expect(within(screen.getByTestId('acal469-pan-choix')).getAllByRole('option')[0].textContent).toBe('Champ A (champ n° 1)')
    unmount()
    const toit = { poseSurfaces: [{ id: 'c1', kind: 'toit', label: 'Champ A' }] }
    render(<PanneauOptimiser calepinageId={7} builderApi={{ serializeLayout: () => toit }} />)
    expect(await screen.findByLabelText('Pan n°')).toBeInTheDocument()
  })

  it('le pan est choisi parmi les pans servis : libellé + numéro, le premier optimisable par défaut, posté tel quel', async () => {
    servirDetail(DETAIL().pans_optimisables)
    servir(resultat())
    render(<PanneauOptimiser calepinageId={7} />)
    const choix = await screen.findByTestId('acal469-pan-choix')
    expect(calepinageApi.calepinages.get).toHaveBeenCalledTimes(1)
    const options = within(choix).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Zone 1 (pan n° 1)', 'Champ au sol 1 (pan n° 2)'])
    expect(options[0]).toBeDisabled()
    expect(options[1]).not.toBeDisabled()
    expect(choix).toHaveValue('2')
    fireEvent.click(await lancerPret())
    await screen.findByTestId('acal469-optimum')
    expect(calepinageApi.calepinages.balayer.mock.calls[0][1].pan).toBe(2)
  })

  it('un pan non optimisable reste listé, désactivé, et son motif se lit sans ouvrir la liste', async () => {
    servirDetail(DETAIL().pans_optimisables)
    render(<PanneauOptimiser calepinageId={7} />)
    const motif = await screen.findByTestId('acal469-pan-motif')
    expect(motif.textContent).toBe('Zone 1 (pan n° 1) : La pente de ce pan est imposée par le toit : rien à balayer.')
    expect(screen.getByTestId('acal469-lancer')).not.toBeDisabled()
    expect(screen.queryByTestId('acal469-aucun-pan')).toBeNull()
  })

  it('aucun pan optimisable : « Lancer » est désactivé et une phrase le dit AVANT tout clic', async () => {
    const pans = DETAIL().pans_optimisables.map((p) => ({ ...p, optimisable: false, motif: p.motif ?? 'Ce pan est en façade : son orientation est imposée.' }))
    servirDetail(pans)
    render(<PanneauOptimiser calepinageId={7} />)
    const phrase = await screen.findByTestId('acal469-aucun-pan')
    expect(phrase).toHaveTextContent('Aucun pan de ce calepinage ne se prête à l’optimisation')
    const lancer = screen.getByTestId('acal469-lancer')
    expect(lancer).toBeDisabled()
    expect(phrase.compareDocumentPosition(lancer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByTestId('acal469-pan-motif')).toHaveLength(2)
    fireEvent.click(lancer)
    expect(calepinageApi.calepinages.balayer).not.toHaveBeenCalled()
  })

  it('document sans pan (liste servie vide) : « Lancer » désactivé, la phrase le dit', async () => {
    servirDetail([])
    render(<PanneauOptimiser calepinageId={7} />)
    expect(await screen.findByTestId('acal469-aucun-pan')).toHaveTextContent('aucun pan')
    expect(screen.getByTestId('acal469-lancer')).toBeDisabled()
  })

  it('ancien serveur (clé absente) : le champ « Pan n° » libre d’aujourd’hui, pan 1 par défaut', async () => {
    render(<PanneauOptimiser calepinageId={7} />)
    await waitFor(() => expect(calepinageApi.calepinages.get).toHaveBeenCalledWith(7))
    expect(await screen.findByLabelText('Pan n°')).toHaveValue(1)
    expect(screen.queryByTestId('acal469-pan-choix')).toBeNull()
    expect(screen.getByTestId('acal469-lancer')).not.toBeDisabled()
  })

  /* R42-12 (2028) — le champ libre et un « Lancer » actif pendant la lecture du détail (ou après son échec) faisaient
     poster un pan deviné, refusé en 409. Tant que le détail n'est pas lu : ni champ libre, ni Lancer actif. */
  it('lecture du détail en cours : ni champ « Pan n° » libre, ni « Lancer » actif, la phrase le dit', async () => {
    calepinageApi.calepinages.get.mockReturnValue(new Promise(() => {}))
    render(<PanneauOptimiser calepinageId={7} />)
    expect(await screen.findByTestId('acal469-pans-lecture')).toHaveTextContent('Lecture des pans')
    expect(screen.queryByLabelText('Pan n°')).toBeNull()
    const lancer = screen.getByTestId('acal469-lancer')
    expect(lancer).toBeDisabled()
    fireEvent.click(lancer)
    expect(calepinageApi.calepinages.balayer).not.toHaveBeenCalled()
  })

  it('lecture du détail en 5xx : « le serveur a rencontré une erreur », Lancer désactivé, Réessayer relit les pans', async () => {
    calepinageApi.calepinages.get.mockRejectedValueOnce({ response: { status: 500 } })
    servirDetail(DETAIL().pans_optimisables)
    render(<PanneauOptimiser calepinageId={7} />)
    const echec = await screen.findByTestId('acal469-pans-echec')
    expect(echec).toHaveTextContent('le serveur a rencontré une erreur ; réessayez dans un instant')
    expect(screen.queryByLabelText('Pan n°')).toBeNull()
    expect(screen.getByTestId('acal469-lancer')).toBeDisabled()
    fireEvent.click(within(echec).getByTestId('acal469-pans-reessayer'))
    expect(await screen.findByTestId('acal469-pan-choix')).toHaveValue('2')
    expect(calepinageApi.calepinages.get).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('acal469-pans-echec')).toBeNull()
  })

  it('lecture du détail sans réponse (réseau) : « vérifiez la connexion », jamais le champ libre', async () => {
    calepinageApi.calepinages.get.mockRejectedValueOnce(new Error('Network Error'))
    render(<PanneauOptimiser calepinageId={7} />)
    expect(await screen.findByTestId('acal469-pans-echec')).toHaveTextContent('vérifiez la connexion')
    expect(screen.queryByLabelText('Pan n°')).toBeNull()
    expect(screen.getByTestId('acal469-lancer')).toBeDisabled()
  })
})

/* ACAL2115 (R42-19, rejeu 7) — la grille par défaut (10-40 pas 10 × 150-210 pas 30 = 12 cases) dépassait le temps permis
   (127,9 s sur 2105, 107,8 s sur 2100, limite douce Celery 120 s). La grille proposée reste sous la borne de cases ; une
   grille plus grande est dite AVANT le lancement, avec une grille qui tient. Mutant : grille 10-40 / 150-210 rétablie ⇒ échec. */
describe('ACAL2115 — grille par défaut bornée par le temps permis', () => {
  const cases = () => ['inclinaison_deg', 'azimut_deg'].reduce((n, axe) => {
    const v = (cle) => Number(screen.getByLabelText(cle, { selector: `#acal469-${axe}-${cle}` }).value)
    return n * (Math.floor((v('max') - v('min')) / v('pas') + 1e-9) + 1)
  }, 1)

  /* Lot 63 — la borne vient du serveur (`balayage_tour` du détail : la limite que PORTE la tâche et les cases d'un tour,
     `tasks.py::tour_de_balayage`), jamais d'un « 8 » écrit ici. Mutant : borne écrite en dur ⇒ échec. */
  const TOUR = () => DETAIL().balayage_tour

  it('ACAL2115 grille par défaut ⇒ nombre de cases dans un tour servi', async () => {
    render(<PanneauOptimiser calepinageId={7} />)
    await lancerPret()
    expect(cases() + 1).toBeLessThanOrEqual(TOUR().cases) // + la pose actuelle, calculée en premier
    expect(screen.queryByTestId('acal2115-grille-longue')).toBeNull()
  })

  it('ACAL2115 grille trop grande ⇒ la phrase dit le tour servi avant « Lancer » et propose la grille qui tient', async () => {
    render(<PanneauOptimiser calepinageId={7} />)
    await lancerPret()
    fireEvent.change(document.querySelector('#acal469-inclinaison_deg-pas'), { target: { value: '5' } })
    const phrase = screen.getByTestId('acal2115-grille-longue')
    expect(phrase.textContent).toContain(`au-delà de ${TOUR().cases} cases, un tour de ${TOUR().limite_s} s ne suffit pas`)
    expect(phrase.textContent).toMatch(/se poursuit seul/)
    fireEvent.click(within(phrase).getByRole('button'))
    expect(screen.queryByTestId('acal2115-grille-longue')).toBeNull()
  })

  it('Lot 63 — un autre tour servi ⇒ l’écran dit CE tour (même la grille par défaut le dépasse)', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: { ...DETAIL(), balayage_tour: { limite_s: 300, cases: 3 } } })
    render(<PanneauOptimiser calepinageId={7} />)
    await lancerPret()
    expect(screen.getByTestId('acal2115-grille-longue').textContent)
      .toContain('au-delà de 3 cases, un tour de 300 s ne suffit pas')
  })
})
