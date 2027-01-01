/* CAL143 — le diagramme de pertes (cascade) du module calepinage.

   Ce qui est prouvé ici : chaque poste vient EXACTEMENT du contrat
   `apps/calepinage/contract_samples/calepinage_resultat.json`
   (`production.pertes`, PACT10/13 — `reponseContrat`), un poste non sourcé
   (`source: null`) reste NOMMÉ (jamais masqué) et sa colonne Source affiche
   « — », et l'absence de pertes (non simulé) dit pourquoi plutôt que
   d'afficher un graphe vide silencieux. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exempleContrat, fichierContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: { resultat: vi.fn(), simuler: vi.fn(), explications: vi.fn(), exportCsv: vi.fn() },
    moteur: { resultat: vi.fn() },
  },
}))

/* ACAL125 — le bouton de calcul est sous `calepinage_gerer` (doublure : pas de Provider Redux). */
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import stockApi from '../../../api/stockApi'
import DiagrammePertes from './DiagrammePertes'
import PanneauProduction from './PanneauProduction'
import { HAUTEUR_RESERVEE } from '../atelier/onglets'
import CartePostesPertes, { DuSoleilAuReseau } from './CartePostesPertes'
import ResultatIncomplet from './ResultatIncomplet'
import { refusDejaDansLaListe } from './ResultatIncomplet.helpers'
import ResultatAvantSimulation from './ResultatAvantSimulation'
import ResultatHeros from './ResultatHeros'
import { construireCascadeDetaillee } from './DiagrammePertes.helpers'
import { NOMS_PERTES, nomDePerte } from './nomsPertes'
import { peremptionDateeMontee } from './BandeauProvenanceProduction.helpers'
import { polyfillResizeObserver } from '../../../test/selectNatif'

beforeAll(polyfillResizeObserver)

const servir = (variante) => {
  calepinageApi.calepinages.resultat
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', variante))
}

/* CALX48 — `exemple` porte DÉSORMAIS aussi une `cascade` (CALX141), que le
   panneau affiche en PRIORITÉ (Done) : la liste plate reste testée ici avec
   son propre repli, `cascade` retirée — jamais une charge inventée, la même
   `exemple` du contrat, juste amputée de la clé que ces deux tests ne
   couvrent pas. */
const servirSansCascade = (variante = 'exemple') => {
  const donnees = exempleContrat('calepinage', 'calepinage_resultat', variante)
  delete donnees.cascade
  calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
}

const rendre = () => render(
  <MemoryRouter><DiagrammePertes calepinageId={1} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('DiagrammePertes (CAL143)', () => {
  it('ACAL437 — pendant le chargement : squelette sous role=status « Chargement… », puis le contenu le remplace', async () => {
    let servir_
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise((ok) => { servir_ = ok }))
    rendre()
    const etat = screen.getByRole('status', { name: 'Chargement…' })
    expect(etat.querySelector('.skeleton-shimmer'), 'la roue seule : aucun squelette').not.toBeNull()
    expect(etat.style.minHeight, 'la hauteur du contenu est réservée').toBe(HAUTEUR_RESERVEE)
    expect(screen.queryByTestId('cal143-cascade')).toBeNull()

    const donnees = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    delete donnees.cascade
    servir_({ data: donnees })
    await screen.findByTestId('cal143-cascade')
    expect(screen.queryByRole('status', { name: 'Chargement…' })).toBeNull()
    expect(screen.getByTestId('cal143-panneau').style.minHeight, 'pertes calculées').toBe(HAUTEUR_RESERVEE)
  })

  it('ACAL437 — pertes non calculées : même hauteur que le squelette, le vide se tient à la place du diagramme', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide') })
    rendre()
    const vide = await screen.findByText('Pertes non calculées')
    const panneau = screen.getByTestId('cal143-panneau')
    expect(panneau.style.minHeight).toBe(HAUTEUR_RESERVEE)
    expect(vide.closest('.flex-1')?.parentElement).toBe(panneau)
  })

  it.each(['exemple', 'exemple_perime', 'exemple_vide'])('ACAL437 — « %s » : Pertes et Production gardent la hauteur réservée par le squelette, rien ne remonte', async (cas) => {
    servir(cas)
    render(<MemoryRouter><DiagrammePertes calepinageId={1} /><PanneauProduction calepinageId={1} /></MemoryRouter>)
    for (const testId of ['cal143-panneau', 'cal236-panneau']) expect((await screen.findByTestId(testId)).style.minHeight, testId).toBe(HAUTEUR_RESERVEE)
  })

  it('affiche chaque poste du contrat, avec sa source', async () => {
    servirSansCascade()
    rendre()

    const cascade = await screen.findByTestId('cal143-cascade')
    const table = within(cascade).getByRole('table')
    // Postes exacts du contrat (`production.pertes`).
    expect(within(table).getByText('Horizon et ombrage proche')).toBeInTheDocument()
    expect(within(table).getByText('Échauffement cellule au-dessus du STC')).toBeInTheDocument()
    expect(within(table).getByText('Salissure et poussière')).toBeInTheDocument()
    expect(within(table).getByText('Rendement de conversion onduleur')).toBeInTheDocument()
    // Sources françaises lisibles, jamais le code brut.
    expect(within(table).getAllByText('Mesure').length).toBeGreaterThan(0)
    expect(within(table).getAllByText('Hypothèse').length).toBeGreaterThan(0)
  })

  it('poste non sourcé : nommé, jamais masqué, source affichée « — »', async () => {
    servirSansCascade()
    rendre()

    const cascade = await screen.findByTestId('cal143-cascade')
    const table = within(cascade).getByRole('table')
    // `availability` porte `source: null` dans l'exemple.
    expect(within(table).getByText('Indisponibilité réseau et maintenance')).toBeInTheDocument()
    const ligne = within(table).getByText('Indisponibilité réseau et maintenance').closest('tr')
    expect(within(ligne).getByText('—')).toBeInTheDocument()
  })

  it('non simulé (pertes vides) : dit pourquoi, jamais un graphe vide silencieux', async () => {
    servir('exemple_vide')
    rendre()

    await screen.findByTestId('cal143-panneau')
    expect(screen.getByText('Pertes non calculées')).toBeInTheDocument()
    expect(screen.getByText(
      'Calepinage non simulé : la pose est connue, la production ne l\'est pas.',
    )).toBeInTheDocument()
    expect(screen.queryByTestId('cal143-cascade')).toBeNull()
  })

  it('ACAL125 — jamais simulé sans poste (exemple_vide tel quel) : « Lancer » est actif', async () => {
    servir('exemple_vide')
    rendre()

    await screen.findByTestId('cal143-panneau')
    const bouton = screen.getByTestId('calx48-lancer-bouton')
    expect(bouton).not.toBeDisabled()
    expect(bouton).toHaveTextContent('Lancer la simulation')
  })

  it('ACAL125 — résultat frais : « Recalculer » est visible', async () => {
    servir('exemple')
    rendre()

    await screen.findByTestId('cal143-panneau')
    expect(screen.getByTestId('calx48-lancer-bouton')).toHaveTextContent('Recalculer')
  })

  it('ACAL52 — résultat incomplet : bandeau borne haute avec lien réglages', async () => {
    // Le `resultat` du contrat, avec production/simulation du contrat de
    // simulation « borne haute » (même construction que les autres helpers).
    const resultatBorneHaute = () => {
      const borneHaute = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute')
      return {
        ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'),
        production: borneHaute.production, simulation: borneHaute.simulation,
      }
    }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultatBorneHaute() })
    rendre()

    await screen.findByTestId('cal143-panneau')
    expect(screen.getByTestId('acal52-borne-haute')).toBeInTheDocument()
    expect(screen.getByTestId('acal52-lien-reglages'))
      .toHaveAttribute('href', '/calepinage/reglages#calx69-section-simulation')
    expect(screen.getAllByTestId('acal52-reglage').length).toBeGreaterThan(0)
  })

  it('ACAL52 — résultat complet : aucun bandeau', async () => {
    servir('exemple')
    rendre()

    await screen.findByTestId('cal143-panneau')
    expect(screen.queryByTestId('acal52-borne-haute')).toBeNull()
  })

  it('erreur réseau : message français, aucune valeur inventée', async () => {
    calepinageApi.calepinages.resultat.mockRejectedValue(new Error('boom'))
    rendre()

    expect(await screen.findByTestId('cal143-erreur')).toHaveTextContent(
      'Diagramme de pertes indisponible.',
    )
  })
})

/* CALX48 — `resultat['cascade'].etapes` (CALX141) prime sur la liste plate
   quand elle existe ; la liste plate reste le repli, en DISANT laquelle des
   deux est affichée. Le contrat `calepinage_pertes_cascade.json` (CALX141),
   PAS seulement `calepinage_resultat.json`, est importé ici pour la forme
   détaillée (rang, énergie avant/après, étape omise, gain). */
describe('DiagrammePertes — cascade séquentielle (CALX48)', () => {
  const donneesAvecCascadeDetaillee = () => ({
    ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'),
    cascade: exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple').cascade,
  })

  it('cascade servie : rang, énergie avant/après, étape omise NOMMÉE avec son motif et une perte VIDE', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesAvecCascadeDetaillee() })
    rendre()

    const cascade = await screen.findByTestId('calx48-cascade-detaillee')
    const table = within(cascade).getByRole('table')

    // L'étape omise (spectral, D-CALX 16) reste NOMMÉE, jamais masquée.
    const ligneSpectrale = within(table).getByText('Correction spectrale').closest('tr')
    expect(within(ligneSpectrale).getByText(
      // ACAL1323 : le motif servi ne porte plus le code interne « D-CALX 16 » (texte client).
      "Effet spectral non modélisé : aucun modèle spectral n'est disponible, et aucun forfait n'est appliqué à sa place.",
    )).toBeInTheDocument()
    // « perte_pct vide » (Done CALX48) : jamais un 0 % qui prétendrait que
    // l'étape omise n'a rien coûté. NB : `toHaveTextContent('')` serait
    // TOUJOURS vrai (chaîne vide incluse dans tout texte) — on lit le
    // `textContent` normalisé directement.
    expect(ligneSpectrale.querySelector('td[data-label="Perte"]').textContent.trim()).toBe('')

    // Une étape calculée porte sa vraie énergie avant/après et sa perte.
    // `getByText` (pas `toHaveTextContent`) : son normaliseur ramène l'espace
    // fine insécable (U+202F) des milliers de `formatNumber` à une espace
    // normale AVANT comparaison — `toHaveTextContent` ne normalise que le DOM,
    // jamais la chaîne attendue (piège catalogué dans `LANE_RULES_CALX.md` §2).
    const ligneThermique = within(table).getByText(
      'Échauffement de la cellule au-dessus du STC',
    ).closest('tr')
    expect(within(ligneThermique).getByText('16 800 kWh')).toBeInTheDocument()
    expect(within(ligneThermique).getByText('15 456 kWh')).toBeInTheDocument()

    // Le gain bifacial reste visible (parité PVsyst : un gain se lit dans la
    // même cascade qu'une perte, jamais dans un tableau à part).
    expect(within(table).getByText('Gain bifacial en face arrière')).toBeInTheDocument()

    expect(screen.getByTestId('calx48-mention-source'))
      .toHaveTextContent('Chaîne de pertes calculée, étape par étape.')
  })

  it('ACAL444 : étape omise = ligne grisée « omise » avec son motif, sans barre ; aucune largeur fixe de 640 ; ligne dépliable', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesAvecCascadeDetaillee() })
    rendre()

    const cascade = await screen.findByTestId('calx48-cascade-detaillee')
    const lignes = within(cascade).getByTestId('acal444-lignes')
    expect(lignes.querySelectorAll('[width="640"]').length).toBe(0)
    expect(cascade.querySelector('.recharts-wrapper')).toBeNull()

    const omise = within(lignes).getByTestId('acal444-ligne-spectral')
    expect(omise).toHaveAttribute('data-omise', 'true')
    expect(within(omise).getByText('omise')).toBeInTheDocument()
    expect(omise.textContent).toContain("aucun modèle spectral n'est disponible")
    expect(omise.textContent).not.toContain('D-CALX')
    expect(within(omise).queryByTestId('acal444-barre-spectral')).toBeNull()

    const thermique = within(lignes).getByTestId('acal444-ligne-thermique')
    expect(within(thermique).getByTestId('acal444-barre-thermique')).toBeInTheDocument()
    expect(within(lignes).queryByTestId('acal444-detail-thermique')).toBeNull()
    fireEvent.click(within(thermique).getByRole('button'))
    const detail = within(lignes).getByTestId('acal444-detail-thermique')
    expect(detail.textContent).toContain('temp_coeff_pmax_pct_c')
    expect(detail.textContent).toContain('Fiche produit du module désigné (essai)')
    expect(within(detail).getByText('16 800 kWh')).toBeInTheDocument()
    expect(within(detail).getByText('15 456 kWh')).toBeInTheDocument()
  })

  const avecMppt = (entree) => {
    const d = donneesAvecCascadeDetaillee()
    d.cascade = { ...d.cascade, etapes: [
      ...d.cascade.etapes,
      { ...d.cascade.etapes[2], etape: 'mppt', libelle: 'Fenêtre MPPT', rang: 99, entree },
    ] }
    return d
  }

  it('ACAL735 : la ligne Fenêtre MPPT dépliée dit les heures et l’énergie sous le démarrage ; sans clés, aucune ligne', async () => {
    const mppt = exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple_entrees_onduleur').mppt
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: avecMppt(mppt) })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId('acal444-ligne-mppt')).getByRole('button'))
    const ligne = within(lignes).getByTestId('acal735-sous-demarrage')
    expect(ligne.textContent).toContain('2 heures')
    expect(ligne.textContent).toContain('2,0 kWh')
    expect(ligne.textContent).toContain("Information : cette énergie n'est pas retirée en plus")
    cleanup()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: avecMppt({ modele: 'x' }) })
    rendre()
    const lignes2 = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes2).getByTestId('acal444-ligne-mppt')).getByRole('button'))
    expect(within(lignes2).getByTestId('acal444-detail-mppt')).toBeInTheDocument()
    expect(within(lignes2).queryByTestId('acal735-sous-demarrage')).toBeNull()
  })

  it('ACAL1948 : la ligne « Reflet sur la vitre » dépliée dit l’entrée servie en objet, en phrase', async () => {
    const d = donneesAvecCascadeDetaillee()
    d.cascade = { ...d.cascade, etapes: [
      ...d.cascade.etapes,
      { ...d.cascade.etapes[2], etape: 'iam', libelle: 'IAM', rang: 98,
        entree: { modele: 'fresnel', indice_verre: 1.526, revetement_ar: true, table_iam: [{ angle_deg: 0, facteur: 1 }] } },
    ] }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId('acal444-ligne-iam')).getByRole('button'))
    const detail = within(lignes).getByTestId('acal444-detail-iam')
    expect(within(detail).getByText('Entrée')).toBeInTheDocument()
    expect(detail.textContent).toContain('Modèle de reflet Fresnel ; indice du verre 1,526 ; revêtement antireflet : oui')
    expect(detail.textContent).not.toContain('[object Object]')
  })

  it('ACAL464 : la ligne « Niveau d’irradiance » dépliée dit le calcul qui a servi, tel que servi', async () => {
    const servie = exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple_niveau_irradiance_une_diode')
      .cascade.etapes[0]
    const d = donneesAvecCascadeDetaillee()
    d.cascade = { ...d.cascade, etapes: [...d.cascade.etapes, servie] }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId('acal444-ligne-niveau_irradiance')).getByRole('button'))
    const calcul = within(lignes).getByTestId('acal464-calcul-niveau_irradiance')
    expect(within(calcul).getByText('Calcul')).toBeInTheDocument()
    expect(within(calcul).getByText(servie.entree.mention)).toBeInTheDocument()
    expect(within(lignes).getByTestId('acal444-detail-niveau_irradiance').textContent).not.toContain('[object Object]')
  })

  it('revue lot 6 (ACAL1654) : la ligne dépliée nomme la source par la table de l’écran — « Page publiée », jamais « texte »', async () => {
    const d = donneesAvecCascadeDetaillee()
    d.cascade = { ...d.cascade, etapes: d.cascade.etapes.map((e) => (e.etape === 'thermique' ? { ...e, source: 'texte' } : e)) }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId('acal444-ligne-thermique')).getByRole('button'))
    const detail = within(lignes).getByTestId('acal444-detail-thermique')
    const source = within(detail).getByText('Source').nextElementSibling
    expect(source).toHaveTextContent('Page publiée')
    expect(source.textContent).not.toBe('texte')
  })

  it('ACAL2170 — la ligne « Référence » dépliée ne dit ni « fondateur » ni numéro de décision', async () => {
    const d = donneesAvecCascadeDetaillee()
    const brute = 'Profil de départ — valeur supposée, acceptée par le fondateur (D-ACAL-82)'
    d.cascade = { ...d.cascade, etapes: d.cascade.etapes.map((e) => (e.etape === 'thermique' ? { ...e, reference: brute } : e)) }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId('acal444-ligne-thermique')).getByRole('button'))
    const reference = within(within(lignes).getByTestId('acal444-detail-thermique')).getByText('Référence').nextElementSibling
    expect(reference.textContent).not.toMatch(/fondateur|D-ACAL/i)
    expect(reference).toHaveTextContent('Profil de départ — valeur supposée, retenue')
  })

  /* ACAL1671 / ACAL1968 — la mention SERVIE d'une entrée (pose retenue du thermique, valeur supposée d'une perte)
     s'affiche telle quelle sous la ligne dépliée ; une entrée non supposée et sans mention n'ajoute rien. */
  const avecEntrees = (entrees) => {
    const d = donneesAvecCascadeDetaillee()
    d.cascade = { ...d.cascade, etapes: d.cascade.etapes.map((e) => (
      entrees[e.etape] ? { ...e, entree: { ...(typeof e.entree === 'object' ? e.entree : {}), ...entrees[e.etape] } } : e)) }
    return d
  }
  const deplier = async (poste) => {
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId(`acal444-ligne-${poste}`)).getByRole('button'))
    return within(lignes).getByTestId(`acal444-detail-${poste}`)
  }

  it('ACAL1671 : la ligne « Échauffement » dépliée dit la pose retenue, phrase servie telle quelle', async () => {
    const mention = 'par défaut — à confirmer : pose « champ au sol sur châssis » lue sur le document, ligne « Pose libre » de la table société.'
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: avecEntrees({ thermique: { mention } }) })
    rendre()
    const detail = await deplier('thermique')
    expect(within(detail).getByTestId('acal1671-mention-thermique')).toHaveTextContent(mention)
  })

  it('R69 : une perte comptée sur une partie des modules le dit sous sa ligne ; comptée partout : rien', async () => {
    const texte = 'Comptée sur 5 modules sur 49 seulement ; non comptée sur « Façade » (44 modules).'
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: avecEntrees({ thermique: { couverture: { texte } } }) })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    expect(within(lignes).getByTestId('r69-couverture-thermique')).toHaveTextContent(texte)
    cleanup()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesAvecCascadeDetaillee() })
    rendre()
    const sans = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    expect(within(sans).queryByTestId('r69-couverture-thermique')).toBeNull()
  })

  it('R69 : la version TABLEAU de la cascade porte la même réserve de couverture, mot pour mot, sur la ligne de l’étape', async () => {
    const texte = 'Comptée sur 5 modules sur 49 seulement ; non comptée sur « Façade » (44 modules).'
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: avecEntrees({ thermique: { couverture: { texte } } }) })
    rendre()
    const cascade = await screen.findByTestId('calx48-cascade-detaillee')
    const table = within(cascade).getByRole('table')
    const ligne = within(table).getByText('Échauffement de la cellule au-dessus du STC').closest('tr')
    expect(within(ligne).getByText(texte)).toBeInTheDocument()
    // Une étape comptée partout n'ajoute aucune réserve à la table.
    const autre = within(table).getByText('Gain bifacial en face arrière').closest('tr')
    expect(within(autre).queryByText(/Comptée sur/)).toBeNull()
    expect(within(table).getAllByText(/Comptée sur/)).toHaveLength(1)
  })

  it('ACAL1968 : une étape dont l’entrée est SUPPOSÉE affiche sa mention ; non supposée ou sans mention : rien', async () => {
    const mention = 'supposé — fiche sans tolérance de puissance, écart compté à 0 %.'
    const etape = donneesAvecCascadeDetaillee().cascade.etapes.find((e) => e.etape !== 'thermique' && !e.motif_omission)
    calepinageApi.calepinages.resultat.mockResolvedValue({
      data: avecEntrees({ [etape.etape]: { supposee: true, mention } }) })
    rendre()
    expect(within(await deplier(etape.etape)).getByTestId('acal1968-mention-supposee')).toHaveTextContent(mention)
    cleanup()
    calepinageApi.calepinages.resultat.mockResolvedValue({
      data: avecEntrees({ [etape.etape]: { supposee: false, mention } }) })
    rendre()
    expect(within(await deplier(etape.etape)).queryByTestId('acal1968-mention-supposee')).toBeNull()
  })

  it('ACAL735 : `entree` en objet : aucun plantage, « Entrée » non rendue', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: avecMppt({ modele: 'x' }) })
    rendre()
    const lignes = within(await screen.findByTestId('calx48-cascade-detaillee')).getByTestId('acal444-lignes')
    fireEvent.click(within(within(lignes).getByTestId('acal444-ligne-mppt')).getByRole('button'))
    expect(within(lignes).getByTestId('acal444-detail-mppt').textContent).not.toContain('Entrée')
  })

  it("ACAL750 : en mode expert, l'encadré liste les limites puis les étapes omises ; sans limites, les omises seules", async () => {
    localStorage.setItem('calepinage.mode_expert.anonyme', '1')
    try {
      const d = donneesAvecCascadeDetaillee()
      const limites = d.cascade.limites_connues
      expect(limites.length).toBeGreaterThan(0)
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
      rendre()
      const boite = await screen.findByTestId('acal750-limites')
      expect(boite).not.toHaveAttribute('open')
      for (const l of limites) expect(within(boite).getByText(l.texte_fr)).toBeInTheDocument()
      expect(within(boite).getByTestId('acal750-omises')).toHaveTextContent('Correction spectrale')
      cleanup()
      const sans = donneesAvecCascadeDetaillee()
      delete sans.cascade.limites_connues
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: sans })
      rendre()
      const seule = await screen.findByTestId('acal750-limites')
      expect(within(seule).queryByTestId('acal750-liste')).toBeNull()
      expect(within(seule).getByTestId('acal750-omises')).toBeInTheDocument()
    } finally { localStorage.removeItem('calepinage.mode_expert.anonyme') }
  })

  it('ACAL750 : hors mode expert, aucun encadré', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesAvecCascadeDetaillee() })
    rendre()
    await screen.findByTestId('calx48-cascade-detaillee')
    expect(screen.queryByTestId('acal750-limites')).toBeNull()
  })

  it('cascade absente : la liste plate (D-CALX 11) est affichée, avec la mention « postes saisis, non calculés »', async () => {
    servirSansCascade()
    rendre()

    await screen.findByTestId('cal143-cascade')
    expect(screen.queryByTestId('calx48-cascade-detaillee')).toBeNull()
    expect(screen.getByTestId('calx48-mention-source')).toHaveTextContent(
      'Postes saisis, non calculés',
    )
  })

  // Lot 50 (rejeu 19) — une phrase par état : sans poste saisi comme avec, ni « Pertes non calculées » ni « pas encore ».
  it.each([['sans poste saisi', []], ['avec postes saisis', exempleContrat('calepinage', 'calepinage_resultat', 'exemple').pertes]])(
    'simulation périmée (CALX70), %s : le bandeau daté seul, jamais « non calculées »', async (_cas, pertes) => {
      calepinageApi.calepinages.resultat.mockResolvedValue({
        data: { ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime'), pertes } })
      rendre()

      await screen.findByTestId('cal143-panneau')
      expect(screen.getByTestId('calx48-perime')).toHaveTextContent(
        'simulation périmée : le document ou un réglage de la société a changé depuis le calcul du 19/09/2026',
      )
      expect(screen.getByTestId('cal143-panneau')).not.toHaveTextContent(/non calculées|pas encore/)
      // Lot 52 (point 6) — l'onglet Pertes fait taire, lui aussi, la ligne non datée du bandeau de provenance.
      // L'inscription vit dans un effet passif de `BandeauPerime` : la phrase est au DOM avant lui (course vue en CI).
      await waitFor(() => expect(peremptionDateeMontee(1)).toBe(true))
    })

  it('ACAL873 — chaque étape de la cascade (hors Total) porte son « ? » qui dit la phrase du registre', async () => {
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: registre } })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesAvecCascadeDetaillee() })
    rendre()

    const table = within(await screen.findByTestId('calx48-cascade-detaillee')).getByRole('table')
    const lignes = [...table.querySelectorAll('tbody tr')]
    // Les lignes de départ et d'arrivée (« Irradiance incidente », « Électricité produite ») n'ont pas de rang.
    const total = lignes.filter((tr) => tr.querySelector('td[data-label="Rang"]')?.textContent.trim() === '—')
    expect(total.length).toBeGreaterThan(0)
    const etapes = lignes.filter((tr) => !total.includes(tr))
    expect(etapes.length).toBeGreaterThan(1)
    for (const tr of etapes) {
      expect(tr.querySelector('[data-grandeur="pertes.etape"]')).not.toBeNull()
    }
    // L'étape omise (spectral) porte aussi le sien, à côté de son motif servi.
    const spectrale = within(table).getByText('Correction spectrale').closest('tr')
    const bouton = spectrale.querySelector('[data-grandeur="pertes.etape"]')
    expect(bouton).not.toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByText(registre.find((e) => e.cle === 'pertes.etape').phrase)).toBeInTheDocument()
  })
})

/* ACAL140 — les barres viennent des énergies SERVIES (kwh_avant / kwh_apres),
   jamais d'une soustraction de pourcentages relatifs. */
describe('DiagrammePertes — barres depuis les énergies servies (ACAL140)', () => {
  const deuxEtapes = [
    { rang: 1, etape: 'a', libelle: 'Étape A', kwh_avant: 100, kwh_apres: 90, perte_pct: 10, gain: false, source: 'fiche', motif_omission: '' },
    { rang: 2, etape: 'b', libelle: 'Étape B', kwh_avant: 90, kwh_apres: 81, perte_pct: 10, gain: false, source: 'fiche', motif_omission: '' },
  ]

  it('énergie livrée = 100 − total_pct servi', async () => {
    const resultatDeuxEtapes = () => ({
      ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'),
      cascade: { ...exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple').cascade,
        etapes: deuxEtapes, total_pct: 19 },
    })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultatDeuxEtapes() })
    rendre()

    const cascade = await screen.findByTestId('calx48-cascade-detaillee')
    const table = within(cascade).getByRole('table')
    const ligne = within(table).getByText('Énergie livrée').closest('tr')
    expect(ligne.querySelector('td[data-label="Énergie restante"]').textContent).toMatch(/^81,0/)
    // ACAL1658 — la ligne d'arrivée dit l'énergie livrée (servie) et sa part, non « pertes totales ».
    expect(ligne.querySelector('td[data-label="Perte"]').textContent).toMatch(/^81 kWh · 81,0/)
    expect(ligne.textContent).not.toMatch(/pertes totales/)
    // La même ligne dans la liste de lignes (CascadePertesLignes), jumeau traité ensemble.
    const arrivee = within(cascade).getByTestId('acal444-ligne-arrivee')
    expect(arrivee.textContent).toMatch(/Énergie livrée.*81 kWh · 81,0/)
    expect(arrivee.textContent).not.toMatch(/pertes totales/)
    // La dernière colonne n'est plus libellée « Perte (cumulé) » à tort.
    expect(within(table).queryByText(/\(cumulé\)/)).toBeNull()
    // Les barres : 100 → 90 → 81, pas 100 → 90 → 80.
    const lignes = construireCascadeDetaillee(deuxEtapes, 19)
    expect(lignes[2].niveau).toBeCloseTo(81, 6)
    expect(lignes[3].valeur).toBeCloseTo(81, 6)
  })

  it('revue lot 6 — la source servie en CODE se nomme par la table de l’écran (« texte » → « Page publiée »)', async () => {
    const etapes = [
      { ...deuxEtapes[0], source: 'texte' },
      { ...deuxEtapes[1], source: 'societe' },
    ]
    const resultatAvecSources = () => ({
      ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'),
      cascade: { ...exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple').cascade,
        etapes, total_pct: 19 },
    })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultatAvecSources() })
    rendre()
    const table = within(await screen.findByTestId('calx48-cascade-detaillee')).getByRole('table')
    expect(within(table).getByText('Page publiée')).toBeInTheDocument()
    expect(within(table).getByText('Réglage société')).toBeInTheDocument()
    expect(within(table).queryByText('texte')).toBeNull()
  })

  it("R3-19 — une étape omise montre le texte lisible du serveur, jamais le chemin du motif", () => {
    const etapes = [
      { rang: 1, etape: 'a', libelle: 'Étape A', kwh_avant: 100, kwh_apres: 90, perte_pct: 10, gain: false, source: 'fiche', motif_omission: '' },
      {
        rang: 2, etape: 'b', libelle: 'Étape B', kwh_avant: 90, kwh_apres: null, perte_pct: null, gain: false, source: null,
        motif_omission: 'Omis. Champ manquant : « ombrage.shading12x24 ».',
        motif_lisible: "Omis. Champ manquant : « matrice d'ombrage 12 mois × 24 heures ».",
      },
      { rang: 3, etape: 'c', libelle: 'Étape C', kwh_avant: 90, kwh_apres: null, perte_pct: null, gain: false, source: null, motif_omission: 'Motif ancien servi sans texte lisible.' },
    ]
    const lignes = construireCascadeDetaillee(etapes, 10)
    expect(lignes[2].motif).toBe("Omis. Champ manquant : « matrice d'ombrage 12 mois × 24 heures ».")
    // Un serveur qui ne sert pas encore la clé : le motif servi, tel quel.
    expect(lignes[3].motif).toBe('Motif ancien servi sans texte lisible.')
  })

  it('gain bifacial au-dessus du niveau courant', () => {
    const etapes = [
      { rang: 1, etape: 'a', libelle: 'Perte', kwh_avant: 100, kwh_apres: 90, perte_pct: 10, gain: false, source: 'fiche', motif_omission: '' },
      { rang: 2, etape: 'bif', libelle: 'Gain bifacial', kwh_avant: 90, kwh_apres: 93, perte_pct: -3.33, gain: true, source: 'fiche', motif_omission: '' },
    ]
    const lignes = construireCascadeDetaillee(etapes, null)
    const gain = lignes[2]
    expect(gain.gain).toBe(true)
    // La barre démarre à 90 (niveau avant) et monte à 93 : au-dessus.
    expect(gain.base).toBeCloseTo(90, 6)
    expect(gain.base + gain.valeur).toBeCloseTo(93, 6)
    // Sans total_pct servi : dernier niveau en énergie.
    expect(lignes[3].valeur).toBeCloseTo(93, 6)
  })

  it('étape omise : hauteur nulle, niveau inchangé', () => {
    const etapes = [
      { rang: 1, etape: 'a', libelle: 'A', kwh_avant: 200, kwh_apres: 180, perte_pct: 10, gain: false, source: 'fiche', motif_omission: '' },
      { rang: 2, etape: 'o', libelle: 'Omise', kwh_avant: 180, kwh_apres: null, perte_pct: null, gain: false, source: null, motif_omission: 'pas de données' },
    ]
    const lignes = construireCascadeDetaillee(etapes, null)
    expect(lignes[2].valeur).toBe(0)
    expect(lignes[2].niveau).toBeCloseTo(90, 6)
  })
})

/* ACAL703 — la pastille « inhabituel » sur les lignes de l'onglet Pertes. */
describe('DiagrammePertes — pastille inhabituel (ACAL703)', () => {
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  afterEach(() => { try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })
  const servirAvecPlages = (plages) => {
    const donnees = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    donnees.cascade.plages = plages
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    return donnees.cascade.etapes
  }
  const BANDE = { min: 1, max: 3, unite: '%', url: 'https://exemple.test/source', date_lecture: '2026-11-01' }

  it('expert : pastille texte + infobulle + lien source sur l’étape hors bande ; rien sans entrée', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    const etapes = servirAvecPlages({
      etapes: { [exempleContrat('calepinage', 'calepinage_resultat', 'exemple').cascade.etapes[0].etape]: { statut: 'inhabituel', ...BANDE } },
      total: null, motif_absence: '',
    })
    rendre()
    await screen.findByTestId('calx48-cascade-detaillee')
    const id = etapes[0].etape
    const pastille = screen.getByTestId(`acal703-pastille-${id}`)
    expect(pastille).toHaveTextContent('inhabituel')
    expect(within(pastille).getByText('inhabituel')).toHaveAttribute('title', 'Hors de la plage publiée (1,0–3,0 %)')
    expect(within(pastille).getByText('Voir la page source')).toHaveAttribute('href', 'https://exemple.test/source')
    expect(screen.getAllByTestId(/^acal703-pastille-/)).toHaveLength(1)
  })

  it('guidé ou sans bande servie : aucune pastille', async () => {
    servirAvecPlages({ etapes: {}, total: null, motif_absence: 'aucune bande sourcée' })
    rendre()
    await screen.findByTestId('calx48-cascade-detaillee')
    expect(screen.queryAllByTestId(/^acal703-pastille-/)).toHaveLength(0)
  })

  it('« dans_la_plage » ne porte aucune pastille ; la ligne reporte la bande servie', () => {
    const etapes = [{ rang: 1, etape: 'a', libelle: 'A', kwh_avant: 200, kwh_apres: 190, perte_pct: 5, gain: false, source: 'fiche', motif_omission: '' }]
    const plage = { statut: 'dans_la_plage', ...BANDE }
    expect(construireCascadeDetaillee(etapes, null, { etapes: { a: plage } })[1].plage).toEqual(plage)
    expect(construireCascadeDetaillee(etapes, null, null)[1].plage).toBeNull()
  })
})

/* ACAL2074 — le motif « sans bande » servi par `cascade.plages.sans_bande`, lu de l'exemple du contrat. */
describe('DiagrammePertes — motif sans bande (ACAL2074)', () => {
  const servir = () => {
    const sans = exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple').cascade.plages.sans_bande
    const donnees = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    donnees.cascade.etapes[0].etape = sans[0].etape
    donnees.cascade.plages = { etapes: {}, total: null, motif_absence: 'aucune bande sourcée', sans_bande: sans }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    return { sans, autres: donnees.cascade.etapes.slice(1) }
  }

  it('le motif servi est dit à la ligne de l\u2019étape, et seulement là', async () => {
    const { sans, autres } = servir()
    rendre()
    await screen.findByTestId('calx48-cascade-detaillee')
    const motif = screen.getByTestId(`acal2074-sans-bande-${sans[0].etape}`)
    expect(motif).toHaveTextContent(sans[0].motif)
    expect(motif.textContent).not.toMatch(/ACAL|HTTP|https?:/)
    expect(screen.getAllByTestId(/^acal2074-sans-bande-/)).toHaveLength(1)
    expect(autres.length).toBeGreaterThan(0)
  })

  it("optimiseur omis (aucun déclaré) : la ligne dit le motif d'omission ET pourquoi aucune fourchette n'est affichée", async () => {
    const { sans } = servir()
    const donnees = (await calepinageApi.calepinages.resultat()).data
    const omis = donnees.cascade.etapes[0]
    Object.assign(omis, { etape: 'optimiseur', libelle: 'Optimiseur de puissance', perte_pct: null, kwh_apres: null, source: null,
      motif_lisible: '', motif_omission: "Aucun optimiseur n'est déclaré : aucune perte de conversion à compter." })
    rendre()
    await screen.findByTestId('calx48-cascade-detaillee')
    const ligne = screen.getByTestId('acal444-ligne-optimiseur')
    expect(ligne).toHaveAttribute('data-omise', 'true')
    expect(ligne.textContent).toContain("Aucun optimiseur n'est déclaré")
    expect(within(ligne).getByTestId('acal2074-sans-bande-optimiseur')).toHaveTextContent(sans[0].motif)
  })

  it('sans clé sans_bande servie : aucun motif', () => {
    const etapes = [{ rang: 1, etape: 'optimiseur', libelle: 'O', kwh_avant: 200, kwh_apres: 190, perte_pct: 5, gain: false, source: 'fiche', motif_omission: '' }]
    expect(construireCascadeDetaillee(etapes, null, { etapes: {} })[1].motifSansBande).toBeNull()
    expect(construireCascadeDetaillee(etapes, null, { etapes: {}, sans_bande: [{ etape: 'autre', motif: 'x' }] })[1].motifSansBande).toBeNull()
  })
})

/* ACAL696 / ACAL703 — la carte « Du soleil au réseau » (onglet Production) : postes bâtis dans le test (aucun exemple du contrat n'a de poste compté). */
describe('CartePostesPertes — valeurs et pastille (ACAL696, ACAL703)', () => {
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  afterEach(() => { try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })
  const cascadeAvecPostes = (plages = null) => {
    const c = exempleContrat('calepinage', 'calepinage_resultat', 'exemple').cascade
    c.postes_lisibles = {
      depart_kwh: 16800, arrivee_kwh: 13400, arrivee_pct: 79.9, total_pct: 20.1, motif_absence: '',
      postes: [{ poste: 'chaleur', libelle: 'Chaleur', perte_kwh: 900, perte_pct: 5.4, statut: 'compte', etapes: [] }],
    }
    c.total_pct = 20.1
    if (plages) c.plages = plages
    return c
  }
  const BANDE = { min: 1, max: 3, unite: '%', url: 'https://exemple.test/source', date_lecture: '2026-11-01' }

  it('ACAL696 — « 100 % » en tête, « − 5,4 % » sur le poste, « 79,9 % » en pied (arrivee_pct servi)', () => {
    localStorage.setItem(CLE_EXPERT, '1')
    render(<CartePostesPertes cascade={cascadeAvecPostes()} />)
    expect(screen.getByTestId('acal696-soleil')).toHaveTextContent(/100\s?%/)
    expect(screen.getByTestId('acal696-poste-chaleur')).toHaveTextContent(/−\s5,4\s?%/)
    expect(screen.getByTestId('acal696-arrivee')).toHaveTextContent(/79,9\s?%/)
  })

  it('ACAL703 — onglet Production : la pastille « inhabituel » est dans les lignes dépliées (expert)', () => {
    localStorage.setItem(CLE_EXPERT, '1')
    const c = cascadeAvecPostes()
    const id = c.etapes[0].etape
    c.plages = { etapes: { [id]: { statut: 'inhabituel', ...BANDE } }, total: null, motif_absence: '' }
    render(<CartePostesPertes cascade={c} />)
    fireEvent.click(screen.getByTestId('acal696-voir-etapes'))
    expect(screen.getByTestId(`acal703-pastille-${id}`)).toHaveTextContent('inhabituel')
  })

  it('ACAL703 — en guidé, aucune pastille même avec une bande « inhabituel » servie (onglet Pertes)', async () => {
    const donnees = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    const id = donnees.cascade.etapes[0].etape
    donnees.cascade.plages = { etapes: { [id]: { statut: 'inhabituel', ...BANDE } }, total: null, motif_absence: '' }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donnees })
    rendre()
    await screen.findByTestId('calx48-cascade-detaillee')
    expect(screen.queryAllByTestId(/^acal703-pastille-/)).toHaveLength(0)
  })
})

/* ACAL696 / ACAL703 — valeurs produites par le code le 15/12/2026 (script `exemple-resultat-pertes.py` : `simuler_calepinage` puis `plages_usuelles.evaluer` avec bandes injectées),
   à remplacer par l'exemple de contrat quand son ajout sera autorisé. */
const CASCADE_PRODUITE = JSON.parse(String.raw`{"etapes":[{"libelle":"Masque lointain (ligne d'horizon)","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"L'horizon vient du modèle de terrain de PVGIS, qui l'a déjà retranché de l'irradiance rendue : le retrancher ici le compterait deux fois.","rang":1,"etape":"horizon","kwh_avant":93.038,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Ombrage proche (matrice 12×24)","gain":false,"source":"document","entree":{"matrice":"12×24","origine":"atelier 3D (roofPro11, serializeShading)","convention":"1 = plein soleil, 0 = entièrement masqué","cases_ombrees":288,"facteur_minimal":0.95,"heures_ombrees":60,"heures_lues":96,"composantes_touchees":"gb_i_w_m2 seule (le diffus et le réfléchi ne sont pas masqués)"},"reference":"HelioScope — Shade Modeling : les ombres d'obstruction sont calculées et appliquées sur chaque module du champ, à chaque heure — https://help-center.helioscope.com/hc/en-us/articles/7899937559443-Shade-Modeling. Convention de la matrice : atelier 3D du constructeur 3D (roofPro11, serializeShading), 1 = plein soleil, 0 = masqué.","motif_omission":"","rang":2,"etape":"ombrage_proche","kwh_avant":93.038,"kwh_apres":89.317,"perte_kwh":3.721,"perte_pct":4.0},{"libelle":"Accès solaire, module par module","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"L'ombre sur chaque panneau n'est pas encore calculée : l'écart d'ombre entre les chaînes n'est pas connu. Lancez le calcul des ombres du toit pour le connaître (un panneau non calculé n'est pas un panneau sans ombre). Champ manquant : « ombrage.solarAccess ».","rang":3,"etape":"acces_module","kwh_avant":89.317,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Ombrage du diffus (vue du ciel)","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Le document de toiture ne porte aucun facteur de vue du ciel : l'ombrage de la lumière diffuse n'est pas calculé, et rien n'est supposé. Champ manquant : « ombrage.skyViewFactor ».","rang":4,"etape":"ombrage_diffus","kwh_avant":89.317,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Auto-ombrage entre rangées","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"L'auto-ombrage entre rangées se calcule sur la géométrie des rangées posées (pas, inclinaison, côté de table dans la pente) : elle est incomplète dans le document, et aucune ombre n'est supposée à sa place. Champ manquant : « zones[].geometry.panelSlopeLenM (côté de table dans la pente) ».","rang":5,"etape":"inter_rangees","kwh_avant":89.317,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Gain bifacial en face arrière","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"La fiche du module ne déclare aucune bifacialité (« bifacialite_pct ») : ce module est monofacial, il n'a pas de face arrière à compter. Rien ne manque — l'étape est simplement sans objet ici.","rang":6,"etape":"bifacial","kwh_avant":89.317,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Incidence (IAM)","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"La base de temps de la série n'est pas déclarée : PVGIS rend ses heures en heure locale standard (« localtime=1 ») et le décalage du site n'est pas posé. Sans lui, l'angle d'incidence serait calculé à la mauvaise heure. Champ manquant : « meteo.heure.decalage_minutes ».","rang":7,"etape":"iam","kwh_avant":89.317,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Correction spectrale","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Effet spectral non modélisé : aucun modèle spectral n'est disponible, et aucun forfait n'est appliqué à sa place.","rang":8,"etape":"spectral","kwh_avant":89.317,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Salissure","gain":false,"source":"note interne","entree":{"mode":"mensuelle","valeurs_pct":[9.0,9.0,9.0,9.0,9.0,9.0,9.0,9.0,9.0,9.0,9.0,9.0],"mois":["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"],"moyenne_pct":9.0,"source_du_reglage":"note interne","origine_du_reglage":"societe","reference_saisie":"réglage d essai","colonnes_appliquees":["p_w","gi_w_m2","gb_i_w_m2","gd_i_w_m2","gr_i_w_m2"],"nettoyages_par_an":null,"source_nettoyages":null,"avertissement_inclinaison":""},"reference":"PVsyst — Soiling loss : la salissure se saisit en facteurs de perte MENSUELS, très dépendants de la pluviométrie, sans valeur universelle par défaut (https://www.pvsyst.com/help/project-design/array-and-system-losses/soiling-loss.html) ; Aurora — System Losses : « Shading, snow, and soiling losses can all be specified on an annual OR monthly basis. The default is annual. » (https://help.aurorasolar.com/hc/en-us/articles/220450107-System-Losses).","motif_omission":"","rang":9,"etape":"salissure","kwh_avant":89.317,"kwh_apres":81.278,"perte_kwh":8.039,"perte_pct":9.0},{"libelle":"Couverture de neige","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune valeur mensuelle de neige saisie (avec sa source) pour cette société : l'étape figure dans la cascade pour être VUE, et reste omise tant que les mois ne sont pas renseignés (0 % par défaut ferait croire à un calcul). Champ manquant : « simulation.neige_mensuelle_pct ».","rang":10,"etape":"neige","kwh_avant":81.278,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Niveau d'irradiance","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune courbe de rendement à éclairement partiel n'est publiée sur la fiche de Module d essai : le rendement de la fiche est celui du STC seul, et rien ne permet de dire ce que le module rend sous faible éclairement. L'étape est omise — aucun forfait n'est appliqué à sa place. Champ manquant : « fiche_module.rendement_par_irradiance ».","rang":11,"etape":"niveau_irradiance","kwh_avant":81.278,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Échauffement des modules","gain":false,"source":"fiche","entree":{"modele":"faiman","provenance":"fiche","mention":"coefficient de fiche appliqué à une pose non caractérisée : la société n'a pas saisi de Uc/Uv pour ce type de pose.","ligne_table":null,"type_pose":"surimposition","champ_type_pose":"plans[].type_pose","types_pose_lus":["surimposition"],"reglage_societe":null,"parametres":{"uc_w_m2k":29.0,"uv_w_m3sk":null,"temp_coeff_pmax_pct_c":-0.35},"pct_pondere_irradiance":1.097,"heures_retenues":60,"heures_sans_temperature":0,"heures_avec_vent":60,"hypotheses":["la fiche ne donne pas Uv : l'effet du vent est ignoré (hypothèse conservatrice, Uv = 0)"],"temperature_cellule_moyenne_c":24.97,"temperature_cellule_max_c":35.09,"colonne_publiee":"t_cell_c"},"reference":"PVsyst — Array thermal losses : les valeurs U sont « fitted to measurements » et l'effet typique va de −0,2 à −0,4 %/°C (https://www.pvsyst.com/help/project-design/array-and-system-losses/array-thermal-losses/index.html) ; PV*SOL — Module temperature : ΔT de 20 K en photovoltaïque flottant à 43 K en toiture intégrée non ventilée (https://help.valentin-software.com/pvsol/en/calculation/pv-modules/module-temperature/).","motif_omission":"","rang":12,"etape":"thermique","kwh_avant":81.278,"kwh_apres":80.386,"perte_kwh":0.892,"perte_pct":1.097},{"libelle":"Qualité module","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune tolérance de puissance n'est publiée sur la fiche de Module d essai : rien ne dit de combien la puissance réelle des modules s'écarte du nominal. L'étape est omise — aucun forfait n'est appliqué à sa place. Champ manquant : « fiche_module.tolerance_pmax_min_pct ».","rang":13,"etape":"qualite_module","kwh_avant":80.386,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"LID (première exposition)","gain":false,"source":"texte","entree":{"techno_lue":"p-type PERC","ligne_retenue":"p-type PERC","supposee":false,"mention":"","pct":2.0,"source_de_la_ligne":"texte","reference_de_la_ligne":"Table d essai","source_du_reglage":"note interne"},"reference":"PVsyst — LID loss : le LID ne concerne que le cristallin dopé bore de type p, les technologies de type n n'étant pas affectées, et PVsyst ne propose aucune valeur de LID par défaut (https://www.pvsyst.com/help/project-design/array-and-system-losses/lid-loss.html).","motif_omission":"","rang":14,"etape":"lid","kwh_avant":80.386,"kwh_apres":78.778,"perte_kwh":1.608,"perte_pct":2.0},{"libelle":"Dispersion de fabrication (mismatch)","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune dispersion de fabrication saisie pour cette société : l'étape est omise et la série ressort inchangée : aucun pourcentage par défaut n'est appliqué à la place. Champ manquant : « reglages_simulation.mismatch_fabricant_pct ».","rang":15,"etape":"mismatch_fabricant","kwh_avant":78.778,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Dispersion d'ombrage (I-V par chaîne)","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"L'ombre sur chaque panneau n'est pas encore calculée : l'écart d'ombre entre les chaînes n'est pas connu. Lancez le calcul des ombres du toit pour le connaître (un panneau non calculé n'est pas un panneau sans ombre). Champ manquant : « ombrage.solarAccess ».","rang":16,"etape":"mismatch_ombrage","kwh_avant":78.778,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Diodes de chaîne","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Les diodes se calculent par sous-chaînes : il faut le nombre de sous-chaînes de la fiche du module et l'accès solaire par bande du document. L'un des deux manque : aucun forfait n'est appliqué à leur place.","rang":17,"etape":"diodes","kwh_avant":78.778,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Optimiseurs de puissance","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucun optimiseur n'est déclaré (ni produit pour le document, ni module marqué) : aucune perte de conversion à compter.","rang":18,"etape":"optimiseur","kwh_avant":78.778,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Pertes ohmiques DC","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les calculer.","rang":19,"etape":"ohmique_dc","kwh_avant":78.778,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Fenêtre MPPT","gain":false,"source":"fiche","entree":{"heures_examinees":60,"heures_hors_plage":0,"heures_sous_demarrage":0,"energie_sous_demarrage_kwh":null,"energie_sous_demarrage_deja_retiree_kwh":null,"mois_le_plus_concerne":null,"tension_min_v":480.41,"tension_max_v":513.5,"champ":"serie.points[].t_cell_c","fenetre_mppt_v":{"min":150.0,"max":800.0},"tension_chaine_stc_v":498.0,"coefficient_pct_par_c":-0.35,"formule":"Vmp(T) = Vmp_STC · (1 + coeff/100 · (T − 25.0 °C))"},"reference":"PV*SOL — Inverters : « le programme vérifie à chaque pas de simulation si la tension MPP du champ peut être atteinte par l'onduleur » (https://help.valentin-software.com/pvsol/en/calculation/inverters/)","motif_omission":"","rang":20,"etape":"mppt","kwh_avant":78.778,"kwh_apres":78.778,"perte_kwh":0.0,"perte_pct":0.0},{"libelle":"Rendement onduleur","gain":false,"source":"fiche","entree":{"champ":"fiche_onduleur.rendement_euro_pct","modele":"rendement européen appliqué à plat","rendement_pct":97.0,"motif":"Aucune courbe de rendement n'est publiée sur la fiche : le rendement européen est une valeur unique, une moyenne pondérée de la norme, appliquée à plat à chaque heure. Elle ne distingue pas une heure à pleine charge d'une heure à 10 % de charge."},"reference":"PV*SOL — Inverters : P_AC = P_DC · η_nominal · η_relatif, le rendement relatif étant une courbe de la puissance d'entrée (https://help.valentin-software.com/pvsol/en/calculation/inverters/)","motif_omission":"","rang":21,"etape":"onduleur","kwh_avant":78.778,"kwh_apres":76.415,"perte_kwh":2.363,"perte_pct":3.0},{"libelle":"Écrêtage","gain":false,"source":"fiche","entree":{"borne_kw":10.0,"base_borne":"fiche_onduleur.ac_kw","mention":"cos φ non saisi : la borne d'écrêtage reste la puissance ACTIVE de l'onduleur. Aucun cos φ n'est supposé — saisissez « raccordement.cos_phi_impose » et sa source « raccordement.source_cos_phi » au raccordement pour borner l'injection sur la puissance apparente.","puissance_ac_kw":10.0,"nombre_onduleurs":1,"colonne_plafonnee":"p_ac_kw","colonne_ecretage":"ecretage_kw","ecretage_pct":0.0,"heures_ecretees":0.0,"portee_heures":"annee_moyenne","declassement":{"applique":false,"mention":"déclassement thermique non modélisé — fiche incomplète"},"distribution":{"borne_kw":10.0,"largeur_kw":0.5,"classes":[{"de_kw":0.5,"a_kw":1.0,"energie_kwh":2.043},{"de_kw":1.0,"a_kw":1.5,"energie_kwh":4.626},{"de_kw":1.5,"a_kw":2.0,"energie_kwh":7.162},{"de_kw":2.0,"a_kw":2.5,"energie_kwh":9.648},{"de_kw":3.0,"a_kw":3.5,"energie_kwh":12.086},{"de_kw":3.5,"a_kw":4.0,"energie_kwh":14.476},{"de_kw":4.0,"a_kw":4.5,"energie_kwh":16.819},{"de_kw":4.5,"a_kw":5.0,"energie_kwh":9.556}],"energie_totale_kwh":76.415,"energie_ecretee_kwh":0.0,"part_ecretee_pct":0.0},"motif_distribution":""},"reference":"HelioScope — Understanding DC/AC Ratio : table chiffrée de la perte par écrêtage selon le ratio (1,18 → 0,1 % ; 1,50 → 2,2 %) (https://help-center.helioscope.com/hc/en-us/articles/8198321934867-Understanding-DC-AC-Ratio) ; Aurora publie l'énergie écrêtée dans son diagramme de pertes (https://aurorasolar.com/blog/choosing-the-right-size-inverter-for-your-solar-design-a-primer-on-inverter-clipping/). Chiffres cités, jamais repris : la perte publiée ici est celle de cette série.","motif_omission":"","rang":22,"etape":"ecretage","kwh_avant":76.415,"kwh_apres":76.415,"perte_kwh":0.0,"perte_pct":0.0},{"libelle":"Pertes ohmiques AC","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les calculer.","rang":23,"etape":"ohmique_ac","kwh_avant":76.415,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Transformateur","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"transformateur non déclaré : déclarez-le ou répondez ‘pas de transformateur’","rang":24,"etape":"transformateur","kwh_avant":76.415,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Auxiliaires","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune puissance d'auxiliaires saisie : les trois champs « auxiliaires_w_constants », « auxiliaires_w_par_kw » et « auxiliaires_w_nuit » sont vides, et la fiche de l'onduleur ne publie pas de consommation de nuit exploitable. L'étape est omise — un pourcentage ne décrit pas une énergie soutirée. Champ manquant : « auxiliaires_w_constants / auxiliaires_w_par_kw / auxiliaires_w_nuit ».","rang":25,"etape":"auxiliaires","kwh_avant":76.415,"kwh_apres":null,"perte_kwh":null,"perte_pct":null},{"libelle":"Indisponibilité","gain":false,"source":null,"entree":null,"reference":null,"motif_omission":"Aucune fenêtre d'arrêt saisie pour cette installation : l'indisponibilité se décrit par des périodes datées. Aucun forfait de départ n'est réglé non plus. Champ manquant : « simulation.indisponibilite_fenetres ».","rang":26,"etape":"indisponibilite","kwh_avant":76.415,"kwh_apres":null,"perte_kwh":null,"perte_pct":null}],"ordre":["horizon","ombrage_proche","acces_module","ombrage_diffus","inter_rangees","bifacial","iam","spectral","salissure","neige","niveau_irradiance","thermique","qualite_module","lid","mismatch_fabricant","mismatch_ombrage","diodes","optimiseur","ohmique_dc","mppt","onduleur","ecretage","ohmique_ac","transformateur","auxiliaires","indisponibilite"],"total_pct":17.9,"postes_non_sources":[],"hash_entree":"a0d70730dd971676e6aef06f36d387c9462cd19f1170621b3437d4402904deff","etapes_omises":["horizon","acces_module","ombrage_diffus","inter_rangees","bifacial","iam","spectral","neige","niveau_irradiance","qualite_module","mismatch_fabricant","mismatch_ombrage","diodes","optimiseur","ohmique_dc","ohmique_ac","transformateur","auxiliaires","indisponibilite"],"irradiation_incidente_kwh_m2":10.92,"limites_connues":[{"code":"pas_horaire","texte_fr":"La simulation travaille à l'heure : un passage nuageux de quelques minutes n'est pas vu, et le pas du quart d'heure est refusé à l'export.","texte_en":"The simulation runs hourly: a cloud passing for a few minutes is not seen, and the quarter-hour step is refused on export."},{"code":"suiveurs","texte_fr":"Toute pose est fixe : aucun suiveur solaire n'est modélisé.","texte_en":"Every mounting is fixed: no solar tracker is modelled."},{"code":"courbe_iv","texte_fr":"Le panneau suit les coefficients de sa fiche, pas une courbe courant-tension cellule par cellule.","texte_en":"The module follows its datasheet coefficients, not a cell-by-cell current-voltage curve."},{"code":"charges_structure","texte_fr":"Vent et neige sur la structure : saisis par la société, aucune valeur n'est tirée d'une norme.","texte_en":"Wind and snow on the structure: entered by the company, no value is taken from a standard."}],"postes_lisibles":{"depart_kwh":93.038,"arrivee_kwh":76.415,"arrivee_pct":82.133,"total_pct":17.9,"postes":[{"poste":"ombres_proches","libelle":"Ombres proches","perte_kwh":3.7,"perte_pct":4.0,"statut":"partiel","cause":"déjà compté : horizon du site ; non calculé : ombre par panneau ; non calculé : vue du ciel ; non calculé : géométrie des rangées","etapes":[{"etape":"horizon","libelle":"Masque lointain (ligne d'horizon)","motif_omission":"L'horizon vient du modèle de terrain de PVGIS, qui l'a déjà retranché de l'irradiance rendue : le retrancher ici le compterait deux fois."},{"etape":"acces_module","libelle":"Accès solaire, module par module","motif_omission":"L'ombre sur chaque panneau n'est pas encore calculée : l'écart d'ombre entre les chaînes n'est pas connu. Lancez le calcul des ombres du toit pour le connaître (un panneau non calculé n'est pas un panneau sans ombre). Champ manquant : « ombrage.solarAccess »."},{"etape":"ombrage_diffus","libelle":"Ombrage du diffus (vue du ciel)","motif_omission":"Le document de toiture ne porte aucun facteur de vue du ciel : l'ombrage de la lumière diffuse n'est pas calculé, et rien n'est supposé. Champ manquant : « ombrage.skyViewFactor »."},{"etape":"inter_rangees","libelle":"Auto-ombrage entre rangées","motif_omission":"L'auto-ombrage entre rangées se calcule sur la géométrie des rangées posées (pas, inclinaison, côté de table dans la pente) : elle est incomplète dans le document, et aucune ombre n'est supposée à sa place. Champ manquant : « zones[].geometry.panelSlopeLenM (côté de table dans la pente) »."},{"etape":"mismatch_ombrage","libelle":"Dispersion d'ombrage (I-V par chaîne)","motif_omission":"L'ombre sur chaque panneau n'est pas encore calculée : l'écart d'ombre entre les chaînes n'est pas connu. Lancez le calcul des ombres du toit pour le connaître (un panneau non calculé n'est pas un panneau sans ombre). Champ manquant : « ombrage.solarAccess »."}]},{"poste":"poussiere","libelle":"Poussière","perte_kwh":8.05,"perte_pct":8.64,"statut":"partiel","cause":"non renseigné : neige du site","etapes":[{"etape":"neige","libelle":"Couverture de neige","motif_omission":"Aucune valeur mensuelle de neige saisie (avec sa source) pour cette société : l'étape figure dans la cascade pour être VUE, et reste omise tant que les mois ne sont pas renseignés (0 % par défaut ferait croire à un calcul). Champ manquant : « simulation.neige_mensuelle_pct »."}]},{"poste":"chaleur","libelle":"Chaleur","perte_kwh":0.9,"perte_pct":0.959,"statut":"compte","cause":"","etapes":[]},{"poste":"cables_et_onduleur","libelle":"Câbles et onduleur","perte_kwh":2.35,"perte_pct":2.54,"statut":"partiel","cause":"non calculé : câbles ; non calculé : sortie de l'onduleur ; non renseigné : transformateur","etapes":[{"etape":"ohmique_dc","libelle":"Pertes ohmiques DC","motif_omission":"Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les calculer."},{"etape":"ohmique_ac","libelle":"Pertes ohmiques AC","motif_omission":"Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les calculer."},{"etape":"transformateur","libelle":"Transformateur","motif_omission":"transformateur non déclaré : déclarez-le ou répondez ‘pas de transformateur’"}]},{"poste":"autres","libelle":"Autres pertes","perte_kwh":1.6,"perte_pct":1.728,"statut":"partiel","cause":"sans objet : face arrière du module ; non renseigné : heure du site ; non modélisé : modèle spectral ; non renseigné : fiche du module ; non renseigné : dispersion des modules ; sans objet : optimiseurs ; non renseigné : consommation des auxiliaires ; non renseigné : périodes d'arrêt","etapes":[{"etape":"bifacial","libelle":"Gain bifacial en face arrière","motif_omission":"La fiche du module ne déclare aucune bifacialité (« bifacialite_pct ») : ce module est monofacial, il n'a pas de face arrière à compter. Rien ne manque — l'étape est simplement sans objet ici."},{"etape":"iam","libelle":"Incidence (IAM)","motif_omission":"La base de temps de la série n'est pas déclarée : PVGIS rend ses heures en heure locale standard (« localtime=1 ») et le décalage du site n'est pas posé. Sans lui, l'angle d'incidence serait calculé à la mauvaise heure. Champ manquant : « meteo.heure.decalage_minutes »."},{"etape":"spectral","libelle":"Correction spectrale","motif_omission":"Effet spectral non modélisé : aucun modèle spectral n'est disponible, et aucun forfait n'est appliqué à sa place."},{"etape":"niveau_irradiance","libelle":"Niveau d'irradiance","motif_omission":"Aucune courbe de rendement à éclairement partiel n'est publiée sur la fiche de Module d essai : le rendement de la fiche est celui du STC seul, et rien ne permet de dire ce que le module rend sous faible éclairement. L'étape est omise — aucun forfait n'est appliqué à sa place. Champ manquant : « fiche_module.rendement_par_irradiance »."},{"etape":"qualite_module","libelle":"Qualité module","motif_omission":"Aucune tolérance de puissance n'est publiée sur la fiche de Module d essai : rien ne dit de combien la puissance réelle des modules s'écarte du nominal. L'étape est omise — aucun forfait n'est appliqué à sa place. Champ manquant : « fiche_module.tolerance_pmax_min_pct »."},{"etape":"mismatch_fabricant","libelle":"Dispersion de fabrication (mismatch)","motif_omission":"Aucune dispersion de fabrication saisie pour cette société : l'étape est omise et la série ressort inchangée : aucun pourcentage par défaut n'est appliqué à la place. Champ manquant : « reglages_simulation.mismatch_fabricant_pct »."},{"etape":"diodes","libelle":"Diodes de chaîne","motif_omission":"Les diodes se calculent par sous-chaînes : il faut le nombre de sous-chaînes de la fiche du module et l'accès solaire par bande du document. L'un des deux manque : aucun forfait n'est appliqué à leur place."},{"etape":"optimiseur","libelle":"Optimiseurs de puissance","motif_omission":"Aucun optimiseur n'est déclaré (ni produit pour le document, ni module marqué) : aucune perte de conversion à compter."},{"etape":"auxiliaires","libelle":"Auxiliaires","motif_omission":"Aucune puissance d'auxiliaires saisie : les trois champs « auxiliaires_w_constants », « auxiliaires_w_par_kw » et « auxiliaires_w_nuit » sont vides, et la fiche de l'onduleur ne publie pas de consommation de nuit exploitable. L'étape est omise — un pourcentage ne décrit pas une énergie soutirée. Champ manquant : « auxiliaires_w_constants / auxiliaires_w_par_kw / auxiliaires_w_nuit »."},{"etape":"indisponibilite","libelle":"Indisponibilité","motif_omission":"Aucune fenêtre d'arrêt saisie pour cette installation : l'indisponibilité se décrit par des périodes datées. Aucun forfait de départ n'est réglé non plus. Champ manquant : « simulation.indisponibilite_fenetres »."}]}],"motif_absence":""},"a_renseigner":{"etapes_comptees":7,"etapes_a_compter":21,"lignes":[{"etape":"niveau_irradiance","libelle":"Niveau d'irradiance","nature":"fiche_panneau","section":"fiche_module","cle":"rendement_par_irradiance","libelle_champ":"rendement_par_irradiance","unite":"","ou_trouver":"Fiche technique du panneau : champ « rendement_par_irradiance », à lire sur la fiche du fabricant","cible":{"onglet":"fiches","champ":"rendement_par_irradiance"}},{"etape":"qualite_module","libelle":"Qualité module","nature":"fiche_panneau","section":"fiche_module","cle":"tolerance_pmax_min_pct","libelle_champ":"tolerance_pmax_min_pct","unite":"","ou_trouver":"Fiche technique du panneau : champ « tolerance_pmax_min_pct », à lire sur la fiche du fabricant","cible":{"onglet":"fiches","champ":"tolerance_pmax_min_pct"}},{"etape":"mismatch_fabricant","libelle":"Dispersion de fabrication (mismatch)","nature":"reglage_societe","section":"simulation","cle":"mismatch_fabricant_pct","libelle_champ":"Mismatch de fabrication entre modules","unite":"%","ou_trouver":"Où lire la valeur : PVsyst — Array and system losses. Aucune valeur n'est proposée ici.","cible":{"onglet":"reglages","champ":"mismatch_fabricant_pct"}},{"etape":"indisponibilite","libelle":"Indisponibilité","nature":"reglage_societe","section":"simulation","cle":"indisponibilite_fenetres","libelle_champ":"Fenêtres d'arrêt de l'installation (début, fin, motif)","unite":"","ou_trouver":"Où lire la valeur : PVsyst — Unavailability loss (des périodes d'arrêt explicites, jamais un forfait annuel). Aucune valeur n'est proposée ici.","cible":{"onglet":"reglages","champ":"indisponibilite_fenetres"}}],"non_localisables":[{"etape":"acces_module","libelle":"Accès solaire, module par module","champ":"ombrage.solarAccess","motif":"« ombrage.solarAccess » n'est ni un réglage de la société ni un champ de la fiche du panneau : il se corrige sur le calepinage lui-même."},{"etape":"ombrage_diffus","libelle":"Ombrage du diffus (vue du ciel)","champ":"ombrage.skyViewFactor","motif":"« ombrage.skyViewFactor » n'est ni un réglage de la société ni un champ de la fiche du panneau : il se corrige sur le calepinage lui-même."},{"etape":"inter_rangees","libelle":"Auto-ombrage entre rangées","champ":"zones[].geometry.panelSlopeLenM (côté de table dans la pente)","motif":"« zones[].geometry.panelSlopeLenM (côté de table dans la pente) » n'est ni un réglage de la société ni un champ de la fiche du panneau : il se corrige sur le calepinage lui-même."},{"etape":"bifacial","libelle":"Gain bifacial en face arrière","champ":"","motif":"L'étape ne nomme aucun champ manquant."},{"etape":"iam","libelle":"Incidence (IAM)","champ":"meteo.heure.decalage_minutes","motif":"« meteo.heure.decalage_minutes » n'est ni un réglage de la société ni un champ de la fiche du panneau : il se corrige sur le calepinage lui-même."},{"etape":"mismatch_ombrage","libelle":"Dispersion d'ombrage (I-V par chaîne)","champ":"ombrage.solarAccess","motif":"« ombrage.solarAccess » n'est ni un réglage de la société ni un champ de la fiche du panneau : il se corrige sur le calepinage lui-même."},{"etape":"ohmique_dc","libelle":"Pertes ohmiques DC","champ":"","motif":"L'étape ne nomme aucun champ manquant."},{"etape":"ohmique_ac","libelle":"Pertes ohmiques AC","champ":"","motif":"L'étape ne nomme aucun champ manquant."},{"etape":"transformateur","libelle":"Transformateur","champ":"","motif":"L'étape ne nomme aucun champ manquant."},{"etape":"auxiliaires","libelle":"Auxiliaires","champ":"auxiliaires_w_constants / auxiliaires_w_par_kw / auxiliaires_w_nuit","motif":"« auxiliaires_w_constants / auxiliaires_w_par_kw / auxiliaires_w_nuit » n'est ni un réglage de la société ni un champ de la fiche du panneau : il se corrige sur le calepinage lui-même."}]},"plages":{"etapes":{"salissure":{"statut":"inhabituel","min":1.0,"max":3.0,"unite":"%","url":"https://exemple.invalid/bande-d-essai-salissure","date_lecture":"2026-12-15","citation":"Bande d essai injectee, non publiee."}},"total":{"statut":"dans_la_plage","min":10.0,"max":25.0,"unite":"%","url":"https://exemple.invalid/bande-d-essai-total","date_lecture":"2026-12-15","citation":"Bande d essai injectee, non publiee."},"motif_absence":""}}`)

describe('CartePostesPertes — cascade produite par le serveur (ACAL696, ACAL703)', () => {
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  beforeEach(() => localStorage.setItem(CLE_EXPERT, '1'))
  afterEach(() => { try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })

  it('ACAL696 — cinq barres chiffrées, « autres » partiel dit ses étapes non comptées', () => {
    render(<CartePostesPertes cascade={CASCADE_PRODUITE} />)
    const postes = CASCADE_PRODUITE.postes_lisibles.postes
    expect(postes).toHaveLength(5)
    for (const p of postes) {
      expect(screen.getByTestId(`acal696-barre-${p.poste}`).style.width).toBe(`${p.perte_pct}%`)
      expect(screen.getByTestId(`acal696-poste-${p.poste}`).textContent.replace(/\s/g, ' ')).toMatch(/− [\d]+,\d %/)
    }
    const autres = postes.find((p) => p.poste === 'autres')
    expect(autres.statut).toBe('partiel')
    expect(screen.getByTestId('acal696-partiel-autres')).toHaveTextContent(`+ ${autres.etapes.length} étapes non comptées`)
  })

  it('ACAL703 — salissure « inhabituel » avec lien source, aucune pastille sur les étapes sans bande', () => {
    render(<CartePostesPertes cascade={CASCADE_PRODUITE} />)
    fireEvent.click(screen.getByTestId('acal696-voir-etapes'))
    const pastille = screen.getByTestId('acal703-pastille-salissure')
    expect(pastille).toHaveTextContent('inhabituel')
    expect(within(pastille).getByText('Voir la page source')).toHaveAttribute('href', CASCADE_PRODUITE.plages.etapes.salissure.url)
    expect(screen.getAllByTestId(/^acal703-pastille-/)).toHaveLength(1)
  })

  it('ACAL703 — sous « Pertes totales » : « Dans la plage habituelle » (total servi dans_la_plage), rien sans total', () => {
    const { rerender } = render(<ResultatHeros total={exempleContrat('calepinage', 'calepinage_resultat', 'exemple').production.total}
      simule plages={CASCADE_PRODUITE.plages} />)
    expect(screen.getByTestId('acal703-total-plage')).toHaveTextContent('Dans la plage habituelle')
    rerender(<ResultatHeros total={exempleContrat('calepinage', 'calepinage_resultat', 'exemple').production.total}
      simule plages={{ ...CASCADE_PRODUITE.plages, total: null }} />)
    expect(screen.queryByTestId('acal703-total-plage')).toBeNull()
  })
})

/* ACAL1652 — la fenêtre MPPT se lit « Plage de tension de l'onduleur » (ce que le calcul fait : couper ce qui sort de la plage
   de tension), jamais « Réglage de la puissance » ; le terme servi reste en infobulle. */
describe('nomsPertes — la fenêtre MPPT en clair (ACAL1652)', () => {
  it('l’étape « mppt » se lit « Plage de tension de l’onduleur », le terme servi reste en infobulle', () => {
    expect(nomDePerte('mppt', 'Fenêtre MPPT')).toEqual({ nom: 'Plage de tension de l’onduleur', technique: 'Fenêtre MPPT' })
    expect(JSON.stringify(NOMS_PERTES)).not.toContain('Réglage de la puissance')
  })
})

/* ACAL1303 — « Voir les N étapes » (carte « Du soleil au réseau ») ouvre la cascade complète ; le même bouton la referme.
   ACAL1305 — la barre « N étapes sur M » du résultat incomplet n'est dite que si le serveur sert LES DEUX comptes. */
describe('Résultats — carte « Du soleil au réseau » et barre de progression (ACAL1303, ACAL1305)', () => {
  const BORNE = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute')

  it('ACAL1303 — clic sur « Voir les N étapes » : une ligne par étape de la cascade, bouton « Masquer les étapes », aria-expanded', () => {
    render(<DuSoleilAuReseau cascade={BORNE.cascade} />)
    const n = BORNE.cascade.etapes.length
    expect(n).toBeGreaterThan(0)
    const bouton = screen.getByRole('button', { name: `Voir les ${n} étapes` })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('acal444-lignes')).toBeNull()
    fireEvent.click(bouton)
    expect(screen.getByRole('button', { name: 'Masquer les étapes' })).toHaveAttribute('aria-expanded', 'true')
    const liste = screen.getByTestId('acal444-lignes')
    for (const e of BORNE.cascade.etapes) {
      expect(within(liste).getByTestId(`acal444-ligne-${e.etape}`)).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Masquer les étapes' }))
    expect(screen.queryByTestId('acal444-lignes')).toBeNull()
  })

  it('ACAL1303 — cascade ouverte : aucune clé technique (lid, ohmique_dc, qualite_module) ni code de tâche (CALX) à l\u2019écran', () => {
    const cascade = exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple').cascade
    expect(cascade.etapes.map((e) => e.etape)).toContain('ohmique_dc')
    render(<DuSoleilAuReseau cascade={cascade} />)
    fireEvent.click(screen.getByRole('button', { name: `Voir les ${cascade.etapes.length} étapes` }))
    const liste = screen.getByTestId('acal444-lignes')
    for (const e of cascade.etapes) expect(within(liste).getByTestId(`acal444-ligne-${e.etape}`)).toBeInTheDocument()
    const texte = document.body.textContent
    // Les lignes se touchent dans le texte brut (« …compter.ohmique_dc0,8 % ») : pas de \b, une borne de lettres.
    expect(texte).not.toMatch(/ohmique_dc|qualite_module|(^|[^a-zà-ÿ_])lid([^a-zà-ÿ_]|$)/i)
    expect(texte).not.toMatch(/CALX/)
  })

  it('ACAL1655 — une étape omise « Champ manquant : « fiche_module.x_inconnu » » : la liste dit « Une donnée manque », jamais le chemin ; « Renseigner » garde le champ', () => {
    // Forme SERVIE (`avec_motifs_lisibles`, test_calx141_contrat_cascade.py::test_acal1655_chemin_inconnu_*) : un motif
    // d'un ancien serveur qui porterait encore le chemin ne l'emporte jamais sur `motif_lisible`.
    const omise = {
      rang: 2, etape: 'ombrage_proche', libelle: 'Ombrage proche', kwh_avant: 90, kwh_apres: null, perte_pct: null, gain: false,
      source: null, motif_omission: 'Aucune matrice. Champ manquant : « fiche_module.x_inconnu ».', motif_lisible: 'Aucune matrice. Une donnée manque.',
    }
    const cascade = { ...BORNE.cascade, etapes: [BORNE.cascade.etapes[0], omise] }
    render(<DuSoleilAuReseau cascade={cascade} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 2 étapes' }))
    const ligne = within(screen.getByTestId('acal444-lignes')).getByTestId('acal444-ligne-ombrage_proche')
    expect(ligne).toHaveTextContent('Une donnée manque')
    expect(document.body.textContent).not.toMatch(/fiche_module|x_inconnu/)
    cleanup()
    const a = BORNE.cascade.a_renseigner
    const ligneARenseigner = { ...a.lignes[0], cible: { onglet: 'fiches', champ: 'x_inconnu' }, motif: 'Une donnée manque.' }
    rendreIncomplet({ ...a, lignes: [ligneARenseigner] })
    expect(screen.getByRole('link', { name: 'Renseigner' }).getAttribute('href')).toContain('x_inconnu')
    expect(document.body.textContent).not.toMatch(/fiche_module/)
  })

  const rendreIncomplet = (aRenseigner) => render(
    <MemoryRouter>
      <ResultatIncomplet calepinageId={1} data={{ production: BORNE.production, cascade: { ...BORNE.cascade, a_renseigner: aRenseigner } }} />
    </MemoryRouter>,
  )

  /* ACAL2144 — sans coefficient sur la fiche, le résultat incomplet NOMME le champ à remplir et « Renseigner » mène à la
     fiche du panneau au catalogue (là où la valeur se saisit), pas à l'étape Panneaux qui n'a aucun champ de ce nom. */
  it('ACAL2144 — une ligne de la fiche du panneau nomme le champ et « Renseigner » mène à la fiche au catalogue', () => {
    const ligne = {
      ...BORNE.cascade.a_renseigner.lignes[0], nature: 'fiche_panneau', motif: undefined, section: 'fiche_module',
      cle: 'temp_coeff_pmax_pct_c', cible: { onglet: 'fiches', champ: 'temp_coeff_pmax_pct_c' },
    }
    const aRenseigner = { ...BORNE.cascade.a_renseigner, lignes: [ligne] }
    const monter = (parcours) => render(
      <MemoryRouter>
        <ResultatIncomplet calepinageId={1} parcours={parcours}
          data={{ production: BORNE.production, cascade: { ...BORNE.cascade, a_renseigner: aRenseigner } }} />
      </MemoryRouter>,
    )
    monter({ manque: [{ code: 'fiche_panneau', cible: { produit_id: 42 } }] })
    expect(screen.getByTestId('acal700-ligne'))
      .toHaveTextContent('Absent de la fiche du panneau : Coefficient de température de Pmax (%/°C)')
    expect(screen.getByRole('link', { name: 'Renseigner' })).toHaveAttribute('href', '/stock?produit=42&champ=temp_coeff_pmax_pct_c')
    cleanup()
    // Le produit servi sur la ligne elle-même passe avant celui du parcours.
    aRenseigner.lignes = [{ ...ligne, cible: { ...ligne.cible, produit_id: 7 } }]
    monter({ manque: [{ code: 'fiche_panneau', cible: { produit_id: 42 } }] })
    expect(screen.getByRole('link', { name: 'Renseigner' })).toHaveAttribute('href', '/stock?produit=7&champ=temp_coeff_pmax_pct_c')
    cleanup()
    aRenseigner.lignes = [ligne]
    // L92K-5 — aucun panneau connu : pas de fiche à ouvrir, le geste est de choisir le panneau (jamais `/stock` nu, qui
    // ouvrait le premier article venu, une batterie).
    monter(null)
    expect(screen.queryByRole('link', { name: 'Renseigner' })).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Choisir le panneau' })[0].getAttribute('href')).toMatch(/^\/calepinage\/1\?/)
  })

  it('Q3 (ACAL700) — panneau retiré du catalogue : la ligne le dit et mène au choix du panneau, jamais « Renseigner » vers une fiche absente', async () => {
    const lu = vi.spyOn(stockApi, 'getProduit').mockRejectedValue({ response: { status: 404 } })
    try {
      rendreIncomplet({ ...BORNE.cascade.a_renseigner, lignes: [{ ...BORNE.cascade.a_renseigner.lignes[0], nature: 'fiche_panneau', motif: undefined,
        cle: 'temp_coeff_pmax_pct_c', cible: { produit_id: 1273, champ: 'temp_coeff_pmax_pct_c' } }] })
      expect(await screen.findByText('Le panneau n’est plus au catalogue : sa fiche ne peut pas être complétée')).toBeInTheDocument()
      expect(lu).toHaveBeenCalledWith(1273)
      expect(screen.queryByRole('link', { name: 'Renseigner' })).toBeNull()
      expect(screen.getAllByRole('link', { name: 'Choisir le panneau' })[0].getAttribute('href')).toMatch(/^\/calepinage\/1\?/)
      expect(screen.getByTestId('acal1833-compteur')).toHaveTextContent(/^\d+ à régler$/) // L94 (T5) — un geste à faire, pas une « valeur vide »
    } finally { lu.mockRestore() }
  })

  it('L93 (ACAL1833, dossier 981) — panneau retiré, deux lignes : la cause une fois ; le refus qui ne dit qu’elle n’a plus d’encadré', async () => {
    const lu = vi.spyOn(stockApi, 'getProduit').mockRejectedValue({ response: { status: 404 } })
    const ligne = (etape, cle) => ({ ...BORNE.cascade.a_renseigner.lignes[0], etape, libelle: etape, cle, nature: 'fiche_panneau', motif: undefined, cible: { produit_id: 1273, champ: cle } })
    const a = { ...BORNE.cascade.a_renseigner, lignes: [ligne('thermique', 'temp_coeff_pmax_pct_c'), ligne('lid', 'lid_pct')] }
    try {
      rendreIncomplet(a)
      expect(await screen.findAllByText(/n’est plus au catalogue/)).toHaveLength(1)
      expect(screen.getByText('Même panneau, même raison')).toBeInTheDocument()
    } finally { lu.mockRestore() }
    const data = (motif) => ({ cascade: { a_renseigner: a }, conception_refusee: { champ: 'plans', motif, nature: 'alerte' } })
    expect(refusDejaDansLaListe(data('Le moteur n’a pas pu recalculer cette conception : produit 1273 introuvable dans le catalogue.'), null)).toBe(true)
    expect(refusDejaDansLaListe(data('Produit 99 introuvable dans le catalogue.'), null)).toBe(false)
    expect(refusDejaDansLaListe(data('La tension dépasse la limite de l’onduleur.'), null)).toBe(false)
  })

  it('ACAL700 — la phrase du plafond s’accorde : « 1 perte n’est pas… », « 2 pertes ne sont pas… »', () => {
    const phrase = (socle) => {
      const vue = render(<MemoryRouter><ResultatIncomplet calepinageId={1} data={{
        production: { ...BORNE.production, total: { ...BORNE.production.total, socle_manquant: socle } }, cascade: BORNE.cascade }} /></MemoryRouter>)
      const texte = screen.getByTestId('acal700-plafond').textContent
      vue.unmount()
      return texte
    }
    expect(phrase(['salissure'])).toBe("C'est un plafond : 1 perte n'est pas encore comptée. Le chiffre réel sera plus bas.")
    expect(phrase(['salissure', 'lid'])).toBe("C'est un plafond : 2 pertes ne sont pas encore comptées. Le chiffre réel sera plus bas.")
  })

  /* L62A-G2-05 — le banc lisait 19 (« C'est un plafond »), 8 (« à renseigner ») et 7 (rapport, « Prêt à envoyer ? »)
     pour UN résultat. Le nombre servi est la longueur de `production.total.socle_manquant` : la phrase, le compteur et
     « et K autres » le disent tous ; une ligne hors socle est listée (on peut la renseigner) mais n'est pas comptée. */
  it('L62A-G2-05 — un seul nombre à l’écran : celui du socle servi, pas les étapes de la cascade ni les champs listés', () => {
    const a = BORNE.cascade.a_renseigner
    const chaleur = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_ligne_a_renseigner_avec_motif')
    const socle = ['salissure', 'mismatch_fabricant', 'lid', 'ohmique_dc', 'ohmique_ac', 'qualite_module', 'indisponibilite']
    const production = { ...BORNE.production, total: { ...BORNE.production.total, socle_manquant: socle } }
    const aRenseigner = { ...a, etapes_comptees: 12, etapes_a_compter: 31, lignes: [...a.lignes, chaleur] }
    render(<MemoryRouter><ResultatIncomplet calepinageId={1} onVoirEtapes={() => {}}
      data={{ production, cascade: { ...BORNE.cascade, a_renseigner: aRenseigner } }} /></MemoryRouter>)
    expect(screen.getByTestId('acal700-plafond')).toHaveTextContent("C'est un plafond : 7 pertes ne sont pas encore comptées.")
    expect(screen.getByTestId('acal700-plafond')).toHaveAttribute('title', '3 à renseigner ici.')
    expect(screen.getByTestId('acal1833-compteur')).toHaveTextContent(/^7 à renseigner$/)
    expect(screen.getByTestId('acal700-autres')).toHaveTextContent('et 4 autres')
    // Toutes les lignes restent renseignables ; la ligne hors socle est dite facultative, sans rang ni compte.
    const lignes = screen.getAllByTestId('acal700-ligne')
    expect(lignes).toHaveLength(4)
    expect(lignes.map((l) => l.querySelector('.cal-resinc-rang').textContent)).toEqual(['1', '2', '3', ''])
    expect(screen.getByTestId('acal700-liste')).toHaveTextContent('FacultativesLe résultat est complet sans elles.')
    // Aucun autre nombre de pertes à l'écran : ni 19 (31 − 12) ni 4 (lignes). « 3 réglages vides » compte des réglages.
    const nombres = [...document.body.textContent.matchAll(/(\d+) (?:pertes?|à renseigner)/g)].map((m) => m[1])
    expect(new Set(nombres)).toEqual(new Set(['7']))
  })

  it('B26 / L92M (M8) — « 1 perte manquante » : sa rangée porte son NOM et le rang 1, jamais « et 1 autre » ; la facultative n’est jamais une pastille', () => {
    const a = BORNE.cascade.a_renseigner
    const faible = { ...a.lignes[0], etape: 'niveau_irradiance', libelle: 'Bas éclairement', cle: 'niveau_irradiance' }
    const production = { ...BORNE.production, total: { ...BORNE.production.total, socle_manquant: ['Échauffement des modules'] } }
    const etapes = [...(BORNE.cascade.etapes ?? []), { etape: 'thermique', libelle: 'Échauffement des modules' }]
    render(<MemoryRouter><ResultatIncomplet calepinageId={1} onVoirEtapes={() => {}}
      data={{ production, cascade: { ...BORNE.cascade, etapes, a_renseigner: { ...a, lignes: [faible] } } }} /></MemoryRouter>)
    expect(screen.getByTestId('acal700-plafond')).toHaveTextContent("C'est un plafond : 1 perte n'est pas encore comptée. Le chiffre réel sera plus bas.")
    expect([...screen.getByTestId('acal1833-manques').children].map((n) => n.textContent)).toEqual(['Chaleur des panneaux'])
    expect(screen.getByTestId('acal700-autres')).toHaveTextContent('1Chaleur des panneauxPerte manquante, dans le détail du calculVoir les étapes')
    expect(screen.getByTestId('acal1833-compteur')).toHaveTextContent(/^1 valeur vide$/)
    expect(screen.getByTestId('acal700-liste')).not.toHaveTextContent('et 1 autre')
    expect(screen.getByTestId('acal700-liste')).toHaveTextContent(/Facultatives.*Lumière faible/)
    // L94 (V1, dossiers 752 et 907) — la raison enregistrée et le geste qui la lève, sur la ligne et dans les deux blocs absents.
    cleanup()
    const muette = { etape: 'thermique', libelle: 'Échauffement des modules', motif_omission: 'La météo ne donne pas la température de l\'air (relancez la simulation ou déposez un fichier météo) : perte thermique non calculée. Champ manquant : « serie_horaire.gi_w_m2 et serie_horaire.t2m_c ».' }
    render(<MemoryRouter><ResultatIncomplet calepinageId={7} onVoirEtapes={() => {}}
      data={{ production, cascade: { ...BORNE.cascade, etapes: [muette], a_renseigner: { ...a, lignes: [faible] } } }} /></MemoryRouter>)
    expect(screen.getByTestId('acal700-autres').textContent).toBe('1Chaleur des panneauxLa météo ne donne pas la température de l\'air (relancez la simulation ou déposez un fichier météo).Déposer un fichier météo')
    expect(screen.getAllByRole('link', { name: 'Déposer un fichier météo' }).map((l) => l.getAttribute('href'))).toEqual(Array(3).fill('/calepinage/7?onglet=series&champ=cal-series-depot-fichier'))
    expect(screen.getByTestId('acal1833-compteur')).toHaveTextContent(/^1 à régler$/)
  })

  it('ACAL1305 — « N étapes sur M » seulement si `etapes_comptees` ET `etapes_a_compter` sont servis', () => {
    const a = BORNE.cascade.a_renseigner
    expect(a.lignes.length).toBeGreaterThan(0)
    // Les deux comptes servis : la barre dit les deux nombres du serveur.
    rendreIncomplet({ ...a, etapes_comptees: 4, etapes_a_compter: 21 })
    expect(screen.getByTestId('acal700-progression')).toHaveTextContent('hors 14 facultatives vides4 étapes sur 7') // 21 servies, 3 pertes au socle
    // L93 (ACAL1833) — autant de cases vides que de pertes qui manquent : « 9 sur 22 » en montrait 13 pour une seule perte.
    expect(screen.getByTestId('acal700-progression').querySelectorAll('[data-fait="non"]')).toHaveLength(BORNE.production.total.socle_manquant.length)
    cleanup()
    // Un compte non servi, ou les deux : aucune barre, aucun « undefined » ni « NaN » à l'écran.
    for (const [comptees, aCompter] of [[4, null], [null, 21], [undefined, undefined]]) {
      rendreIncomplet({ ...a, etapes_comptees: comptees, etapes_a_compter: aCompter })
      expect(screen.getByTestId('acal700-incomplet')).toBeInTheDocument()
      expect(screen.queryByTestId('acal700-progression')).toBeNull()
      expect(document.body.textContent).not.toMatch(/undefined|NaN|null/)
      cleanup()
    }
  })

  it('ACAL1619 — la ligne chaleur RENDUE dans « Pour un résultat complet » ouvre les Réglages simulation aux coefficients par type de pose', () => {
    const chaleur = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_ligne_a_renseigner_avec_motif')
    expect(chaleur.cible).toEqual({ onglet: 'reglages', champ: 'thermique_par_pose' })
    const a = BORNE.cascade.a_renseigner
    rendreIncomplet({ ...a, lignes: [...a.lignes, chaleur] })
    const ligne = screen.getAllByTestId('acal700-ligne').find((l) => l.textContent.includes(chaleur.libelle))
    expect(ligne).toBeTruthy()
    expect(within(ligne).getByRole('link', { name: 'Renseigner' }))
      .toHaveAttribute('href', '/calepinage/reglages#calx69-thermique_par_pose')
  })

  it('ACAL1305 — le chiffre « au plus » et sa phrase sont dans la MÊME carte (la carte sombre), pas deux blocs voisins', () => {
    rendreIncomplet(BORNE.cascade.a_renseigner)
    const carte = screen.getByTestId('acal700-valeur').closest('.cal-resinc-plafond')
    expect(carte).not.toBeNull()
    expect(screen.getByTestId('acal700-plafond').closest('.cal-resinc-plafond')).toBe(carte)
    expect(screen.getByTestId('acal700-etiquette').closest('.cal-resinc-plafond')).toBe(carte)
    // « Ce qui est déjà sûr » est une AUTRE carte : ni le chiffre ni la phrase n'y glissent.
    expect(within(screen.getByTestId('acal700-sur')).queryByTestId('acal700-plafond')).toBeNull()
  })

  it('ACAL1305 (D-ACAL-233) — « Ce qui est déjà sûr » s\u2019affiche toujours ; une valeur non servie y est dite « à renseigner », jamais inventée', () => {
    // Rien de servi pour la pose, l'électrique ni les ombres : le bloc est là, sans panneaux ni puissance inventés.
    const production = { ...BORNE.production, total: { ...BORNE.production.total, kwc: null } }
    render(
      <MemoryRouter>
        <ResultatIncomplet calepinageId={1} data={{ production, cascade: BORNE.cascade }} />
      </MemoryRouter>,
    )
    const sur = screen.getByTestId('acal700-sur')
    expect(within(sur).getByText('Ce qui est déjà sûr')).toBeInTheDocument()
    expect(within(sur).getByText('Ombres proches').parentElement).toHaveTextContent('à renseigner')
    for (const nom of ['Panneaux', 'Puissance', 'Raccordement']) {
      expect(within(sur).getByText(nom).parentElement).toHaveTextContent('à renseigner')
    }
    expect(sur.textContent).not.toMatch(/undefined|NaN|null/)
    cleanup()
    // Les faits servis, eux, s'y lisent : la pose servie donne Panneaux et Puissance.
    render(
      <MemoryRouter>
        <ResultatIncomplet calepinageId={1} data={{ production: BORNE.production, cascade: BORNE.cascade, pose: { total_modules: 16, kwc: 8.64 } }} />
      </MemoryRouter>,
    )
    const surServi = screen.getByTestId('acal700-sur')
    expect(within(surServi).getByText('Panneaux').parentElement).toHaveTextContent('16')
    expect(within(surServi).getByText('Puissance').parentElement).toHaveTextContent(/8,64/)
  })
})

/* Lot 41 — l'état « pas encore simulé » de la même maquette (ResultatsIncomplet.dc.html) : ACAL1286 mesurait 34 contrôles
   à l'étape Résultats guidée d'un calepinage neuf (15 lignes × « ? » + lien). Au plus 3 lignes, « Renseigner » seul, le
   reste derrière UN « Voir les valeurs », les lignes qui bloquent d'abord ; les lignes `divers` de même titre (ACAL1623 :
   une par phrase servie) réunies en UNE ligne qui dit combien, sans perdre une phrase. Ici dans le test d'un écran voisin :
   EtapeResultats.test.jsx dépasse 2 000 lignes (FICHIER_MUR) et un fichier neuf demande une tâche cochée (test_placement). */
const DIVERS_41 = [
  ['tension de circuit ouvert du module absente : 49,5 V supposés', 'fiches'],
  ['courant de court-circuit du module absent : 13,9 A supposés', 'fiches'],
  ['onduleur non désigné : plage MPPT de dossier supposée', 'materiel-electrique'],
  ['longueur de dossier (16 modules par chaîne) : repli assumé', 'production'],
  ['allée technique non réglée : 0,60 m supposés', 'reglages'],
  ['température de cellule de dossier supposée', 'reglages'],
  ['albédo du sol non renseigné : 0,20 supposé', 'production'],
  ['tension de circuit ouvert du module absente : 49,5 V supposés', 'materiel-electrique'],
  ['onduleur non désigné : plage MPPT de dossier supposée', 'production'],
]
const ligne41 = (code, gravite, message, onglet, champ = '') => ({ code, message, etape: 'resultats', gravite, nombre: 1, cible: { onglet, champ } })
const divers41 = ([message, onglet]) => ligne41('divers', 'info', message, onglet)
// Quinze lignes affichées (plus `production_non_simulee`, que la carte sombre porte déjà) ; une seule `bloquant`, servie en 13e.
const QUINZE_41 = () => [
  ligne41('norme_absente', 'a_regler', 'aucune norme électrique sélectionnée : les calculs qui en dépendent sont OMIS', 'reglages', 'norme'),
  ligne41('production_non_simulee', 'a_regler', 'Production non simulée dans ce résultat.', 'production'),
  ligne41('acces_solaire_absent', 'info', 'Le document de toiture ne porte aucun accès solaire par module.', 'production'),
  ligne41('coefficients_non_sources', 'info', 'températures de référence, non sourcées', 'reglages'),
  ligne41('verdict_electrique', 'a_regler', 'À compléter', 'verdict-electrique'),
  ligne41('chutes_tension', 'a_regler', "aucun cheminement n'est tracé sur ce plan", 'cheminement-cables'),
  ...DIVERS_41.slice(0, 7).map(divers41),
  ligne41('reglage_manquant', 'bloquant', 'salissure : aucune valeur pour votre société', 'reglages', 'salissure'),
  ...DIVERS_41.slice(7).map(divers41),
]
const rendreAvant41 = (manque = QUINZE_41()) => render(
  <MemoryRouter><ResultatAvantSimulation calepinageId={5} parcours={{ manque }}
    data={exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide')} /></MemoryRouter>,
)

describe('ResultatAvantSimulation — « Pour un résultat complet » à la maquette (lot 41)', () => {
  it('quinze lignes servies : 3 lignes visibles, « Renseigner » seul, le reste derrière « Voir les valeurs »', () => {
    const { container } = rendreAvant41()
    const bloc = screen.getByTestId('cal-avant-liste')
    const lignes = within(bloc).getAllByTestId('cal-avant-ligne')
    expect(lignes).toHaveLength(3)
    expect(lignes[0]).toHaveAttribute('data-code', 'reglage_manquant')
    for (const l of lignes) {
      expect(within(l).getAllByRole('link')).toHaveLength(1)
      expect(within(l).queryByRole('button')).toBeNull()
    }
    expect(screen.queryByText('?')).toBeNull()
    expect(within(bloc).getByText('et 4 autres')).toBeInTheDocument() // 6 lignes + 1 groupe, 3 visibles
    const voir = within(bloc).getByRole('button', { name: 'Voir les valeurs' })
    expect(voir).toHaveAttribute('aria-expanded', 'false')
    // Ce bloc : 3 « Renseigner » + « Voir les valeurs » + « Lancer la simulation » = 5 ; l'étape entière rendue en mesurait 8 (≤ 12).
    const controles = container.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="tab"]')
    expect(controles.length).toBe(5)
    fireEvent.click(voir)
    expect(voir).toHaveAttribute('aria-expanded', 'true')
    for (const m of QUINZE_41().filter((x) => x.code !== 'production_non_simulee')) expect(bloc.textContent).toContain(m.message)
  })

  it('neuf lignes « divers » de même titre : UNE ligne « 9 valeurs supposées », chaque phrase une fois, UN lien par écran à ouvrir', () => {
    rendreAvant41()
    const bloc = screen.getByTestId('cal-avant-liste')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    const lignes = within(bloc).getAllByTestId('cal-avant-ligne')
    expect(lignes).toHaveLength(7)
    expect(bloc).not.toHaveTextContent('une valeur supposée')
    const groupe = lignes.filter((l) => l.getAttribute('data-code') === 'divers')
    expect(groupe).toHaveLength(1)
    expect(groupe[0].querySelector('.cal-resinc-nom')).toHaveTextContent('À vérifier : 9 valeurs supposées par le calcul')
    // R41-17 — deux phrases servies identiques (autre cible) : UNE ligne « × 2 », jamais deux fois le même texte.
    // R41-24 — les phrases se rangent sous LE premier écran exact qui les corrige (un seul chemin par correction) ;
    // l'onglet Production nu est l'écran même : ces phrases-là n'ont pas de lien, et viennent en dernier.
    const [t, c, o, l, a, te, al] = [...new Set(DIVERS_41.map(([message]) => message))]
    expect(within(groupe[0]).getAllByTestId('cal-avant-servi').map((n) => n.textContent)).toEqual([t, c, o, a, te, l, al])
    expect(within(groupe[0]).getAllByTestId('cal-avant-servi').filter((n) => n.parentElement.textContent.endsWith(' × 2'))).toHaveLength(2)
    const liens = within(groupe[0]).getAllByTestId('cal-avant-renseigner')
    expect(liens.map((x) => `${x.textContent} → ${x.getAttribute('href')}`)).toEqual([
      'Ouvrir Fiches équipements → /calepinage/5?onglet=fiches',
      'Ouvrir Matériel électrique → /calepinage/5?onglet=materiel-electrique',
      'Ouvrir Réglages de la société → /calepinage/reglages'])
    expect(new Set(liens.map((x) => x.getAttribute('aria-label'))).size).toBe(3)
    expect(liens[0]).toHaveAttribute('aria-label', `Ouvrir Fiches équipements : ${t} ; ${c}`)
  })

  // R41-17 — au rejeu, le bloc déplié répétait un même texte et onze liens portaient le même libellé : chaque
  // supposition dit SA phrase, chaque lien dit où il mène, et des phrases identiques font UNE ligne « × n ».
  const DIVERS = (message, onglet, champ = '') => ligne41('divers', 'info', message, onglet, champ)
  const rendreSupposees = (manque) => {
    rendreAvant41(manque)
    const bloc = screen.getByTestId('cal-avant-liste')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    return within(bloc).getAllByTestId('cal-avant-ligne').find((l) => l.getAttribute('data-code') === 'divers')
  }

  it('R41-17 : chaque supposition dépliée a sa phrase et son lien nommé, tous distincts', () => {
    const ligne = rendreSupposees([
      DIVERS('tension du module : la fiche ne la donne pas, valeur de repli', 'materiel-electrique', 'tension_module'),
      DIVERS('longueur de dossier (16 modules par chaîne) : repli assumé', 'verdict-electrique', 'longueur_chaine'),
      DIVERS('La météo est au pas de 60 min', 'production'),
      DIVERS('températures de référence supposées', 'reglages'),
      DIVERS('albédo du site : valeur standard', 'production', 'albedo'),
      DIVERS('rendement de l’onduleur : valeur du catalogue', 'materiel-electrique', 'rendement'),
      DIVERS('pertes de câbles : repli', 'cheminement-cables'),
    ])
    const phrases = within(ligne).getAllByTestId('cal-avant-servi').map((n) => n.textContent.trim())
    expect(phrases).toHaveLength(7)
    expect(new Set(phrases).size).toBe(7)
    // R41-24 — l'onglet Production nu (l'écran même) n'est pas un lien : 6 écrans exacts, 6 liens, noms visibles distincts.
    const liens = within(ligne).getAllByRole('link')
    expect(liens).toHaveLength(6)
    const noms = liens.map((a) => a.getAttribute('aria-label') || a.textContent.trim())
    expect(new Set(noms).size).toBe(6)
    expect(new Set(liens.map((a) => a.textContent.trim())).size).toBe(6)
    expect(liens.map((a) => a.getAttribute('href'))).not.toContain('/calepinage/5?onglet=production')
    expect(noms.join(' ')).not.toMatch(/tension_module|longueur_chaine|materiel-electrique|_/)
  })

  it('R41-17 : des phrases servies identiques font UNE ligne « × n », leurs liens distincts restent accessibles', () => {
    const meme = 'La météo est au pas de 60 min'
    const ligne = rendreSupposees([
      DIVERS(meme, 'production'), DIVERS(meme, 'reglages'), DIVERS(meme, 'materiel-electrique'),
      DIVERS('albédo du site : valeur standard', 'production', 'albedo'),
    ])
    const phrases = within(ligne).getAllByTestId('cal-avant-servi')
    expect(phrases).toHaveLength(2)
    expect(phrases[0].parentElement.textContent.replace(/\s+/g, ' ').trim()).toBe('La météo est au pas de 60 min × 3')
    // R41-24 — une phrase, UN chemin : le premier écran exact (Réglages) ; l'albédo garde son champ exact.
    const liens = within(ligne).getAllByRole('link')
    expect(liens.map((a) => `${a.textContent} → ${a.getAttribute('href')}`)).toEqual([
      'Ouvrir Réglages de la société → /calepinage/reglages', 'Ouvrir Production → /calepinage/5?onglet=production&champ=albedo'])
    expect(new Set(liens.map((a) => a.getAttribute('aria-label'))).size).toBe(2)
  })

  /* R41-24 (rejeu 4) — les valeurs absentes d'une fiche arrivaient en lignes `divers` vers l'onglet Production : la même
     phrase sept fois, deux chemins (« Paramètres > Données », « Stock → Catalogue »), six « Renseigner ». Le serveur les
     sert nommées (`fiche_panneau`, `fiche_onduleur`) ; l'écran en fait UNE ligne par fiche, chaque valeur une fois, et UN
     lien qui dit où il mène : la fiche du produit au catalogue (`/stock`, seule route du catalogue). */
  const FICHE = (code, message) => ligne41(code, 'info', message, 'materiel-electrique')
  const VALEURS_PANNEAU = ['Tension à vide (Voc) du panneau', 'Courant de court-circuit (Isc) du panneau',
    'Coefficient de la tension à vide (β Voc) du panneau : valeur supposée -0,290 %/°C']
  const MANQUE_FICHES = () => [
    { ...ligne41('fiche_panneau', 'a_regler', 'Fiche du panneau incomplète : tension à vide (Voc), courant de court-circuit (Isc)', 'materiel-electrique'), etape: 'electrique' },
    FICHE('fiche_panneau', VALEURS_PANNEAU[0]), FICHE('fiche_onduleur', 'Tension max MPPT de l’onduleur'),
    FICHE('fiche_panneau', VALEURS_PANNEAU[1]), FICHE('fiche_panneau', VALEURS_PANNEAU[2]),
    DIVERS('longueur de dossier (16 modules par chaîne) : repli assumé', 'production'),
    DIVERS('albédo du site : valeur standard', 'production', 'albedo'),
  ]

  it('R41-24 : une ligne par fiche, chaque valeur nommée une fois, UN lien « Compléter la fiche … dans le catalogue »', () => {
    rendreAvant41(MANQUE_FICHES())
    const bloc = screen.getByTestId('cal-avant-liste')
    const replie = within(bloc).getAllByTestId('cal-avant-ligne').find((l) => l.getAttribute('data-code') === 'fiche_panneau')
    expect(within(replie).getByRole('link', { name: 'Compléter la fiche du panneau dans le catalogue' })).toHaveAttribute('href', '/stock')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    const lignes = within(bloc).getAllByTestId('cal-avant-ligne')
    const de = (code) => lignes.filter((l) => l.getAttribute('data-code') === code)
    expect(de('fiche_panneau')).toHaveLength(1)
    expect(de('fiche_onduleur')).toHaveLength(1)
    const [panneau] = de('fiche_panneau')
    expect(panneau.querySelector('.cal-resinc-nom')).toHaveTextContent('Fiche du panneau à compléter')
    expect(within(panneau).getAllByTestId('cal-avant-servi').map((n) => n.textContent)).toEqual(VALEURS_PANNEAU)
    expect(within(panneau).getAllByRole('link').map((a) => `${a.textContent} → ${a.getAttribute('href')}`))
      .toEqual(['Compléter la fiche du panneau dans le catalogue → /stock'])
    expect(within(de('fiche_onduleur')[0]).getAllByRole('link').map((a) => `${a.textContent} → ${a.getAttribute('href')}`))
      .toEqual(['Compléter la fiche de l’onduleur dans le catalogue → /stock'])
    // Rendu : noms visibles et accessibles tous distincts, aucune phrase deux fois, aucun lien vers l'onglet Production nu.
    const liens = within(bloc).getAllByRole('link')
    expect(new Set(liens.map((a) => a.textContent.trim())).size).toBe(liens.length)
    expect(new Set(liens.map((a) => a.getAttribute('aria-label') || a.textContent.trim())).size).toBe(liens.length)
    expect(liens.map((a) => a.getAttribute('href'))).not.toContain('/calepinage/5?onglet=production')
    const servies = within(bloc).getAllByTestId('cal-avant-servi').map((n) => n.textContent)
    expect(new Set(servies).size).toBe(servies.length)
    expect(bloc.textContent).not.toMatch(/Paramètres > Données|Stock → Catalogue|fiche_|Renseigner/)
  })

  it('R42-11 : le produit désigné servi, le lien ouvre SA fiche et dit son nom ; inconnu, le catalogue', () => {
    // Le serveur sert le produit dans la cible des lignes de sa fiche (`produit_id`, `produit_nom` si connu).
    const avec = (m, cible) => ({ ...m, cible: { ...m.cible, ...cible } })
    const [ctrl, voc, mppt, ...reste] = MANQUE_FICHES()
    rendreAvant41([ctrl, avec(voc, { produit_id: 7, produit_nom: 'Marque P550' }), avec(mppt, { produit_id: 9 }), ...reste])
    fireEvent.click(within(screen.getByTestId('cal-avant-liste')).getByRole('button', { name: 'Voir les valeurs' }))
    const liens = screen.getAllByTestId('cal-avant-ligne').filter((l) => l.getAttribute('data-code')?.startsWith('fiche'))
      .map((l) => within(l).getByRole('link')).map((a) => `${a.textContent} → ${a.getAttribute('href')}`)
    expect(liens).toEqual(['Compléter la fiche du panneau Marque P550 dans le catalogue → /stock?produit=7',
      'Compléter la fiche de l’onduleur dans le catalogue → /stock?produit=9'])
  })

  it('R41-24 : la fiche incomplète du seul contrôle électrique garde sa phrase et mène au catalogue', () => {
    rendreAvant41([{ ...ligne41('fiche_onduleur', 'a_regler', 'Fiche de l’onduleur incomplète : tension max MPPT', 'materiel-electrique'), etape: 'electrique' }])
    const bloc = screen.getByTestId('cal-avant-liste')
    const [ligne] = within(bloc).getAllByTestId('cal-avant-ligne')
    expect(ligne.querySelector('.cal-resinc-nom')).toHaveTextContent('Fiche de l’onduleur à compléter')
    expect(within(ligne).getByRole('link', { name: 'Compléter la fiche de l’onduleur dans le catalogue' })).toHaveAttribute('href', '/stock')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    expect(within(ligne).getAllByTestId('cal-avant-servi').map((n) => n.textContent)).toEqual(['Fiche de l’onduleur incomplète : tension max MPPT'])
  })

  /* R42-11 (rejeu 6) — déplié, six « Renseigner » et la fiche du panneau demandée trois fois par deux chemins (le ratio
     non calculé et « Longueur des chaînes à confirmer … complétez-les » la redemandaient). Le `manque` ci-dessous est
     celui que sert la chaîne serveur pure (resultat_calepinage → controles_electriques → regrouper_manque), exécutée
     hors base : panneau sans Voc, sans coefficients de température ni tolérance, onduleur sans rendement. */
  const NORME_42 = "Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. Choisissez une norme dans les réglages du calepinage de votre société pour les calculer."
  const ELEC_42 = (code, message, onglet) => ({ ...ligne41(code, 'a_regler', message, onglet), etape: 'electrique' })
  // R42-11 (reste a) — le Dossier électrique et la Terre servaient la phrase de norme vers deux onglets sans norme : UNE
  // ligne `norme_absente` (`nombre` 2 = les deux contrôles), vers le choix de la norme des réglages de la société.
  const SERVI_42 = [
    { ...ELEC_42('norme_absente', NORME_42, 'reglages'), cible: { onglet: 'reglages', champ: 'norme' }, nombre: 2 },
    ELEC_42('fiche_panneau', 'Fiche du panneau incomplète : tension circuit ouvert — Voc (V)', 'materiel-electrique'),
    ELEC_42('fiche_panneau', 'Fiche du panneau incomplète : tension circuit ouvert — Voc (V), coefficient de température Voc (%/°C), coefficient de température Pmax (%/°C)', 'materiel-electrique'),
    ligne41('acces_solaire_absent', 'info', "L'ombre sur chaque panneau n'est pas encore calculée : l'écart d'ombre entre les chaînes n'est pas connu. Lancez le calcul des ombres du toit pour le connaître (un panneau non calculé n'est pas un panneau sans ombre).", 'production'),
    ligne41('fiche_panneau', 'info', 'Tension circuit ouvert — Voc (V) du panneau', 'materiel-electrique'),
    ligne41('coefficients_non_sources', 'info', 'températures habituelles supposées : celles du site ne sont pas connues', 'reglages'),
    ligne41('production_non_simulee', 'a_regler', "La production n'est pas encore calculée : lancez la simulation à l'étape Résultats pour connaître ce que l'installation produira.", 'production'),
    ligne41('fiche_panneau', 'info', 'Coefficient de température Voc (%/°C) du panneau', 'materiel-electrique'),
    ligne41('fiche_panneau', 'info', 'Coefficient de température Pmax (%/°C) du panneau', 'materiel-electrique'),
  ]
  const nomAccessible = (n) => (n.getAttribute('aria-label') || n.textContent).replace(/\s+/g, ' ').trim()

  it('R42-11 : aucun « Renseigner » seul, noms distincts, la fiche du panneau demandée par UNE ligne et UN chemin', () => {
    rendreAvant41(SERVI_42)
    const bloc = screen.getByTestId('cal-avant-liste')
    const replies = [...bloc.querySelectorAll('a[href], button')].map(nomAccessible)
    expect(replies).not.toContain('Renseigner')
    expect(new Set(replies).size).toBe(replies.length)
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    const controles = [...bloc.querySelectorAll('a[href], button')]
    const noms = controles.map(nomAccessible)
    expect(noms).not.toContain('Renseigner')
    expect(controles.map((n) => n.textContent.trim())).not.toContain('Renseigner') // déplié : le texte VISIBLE dit où
    expect(new Set(noms).size).toBe(noms.length)
    const lignes = within(bloc).getAllByTestId('cal-avant-ligne')
    const panneau = lignes.filter((l) => /fiche (du panneau|du module)/i.test(l.textContent))
    expect(panneau).toHaveLength(1)
    expect(lignes.filter((l) => /(fiche|celle) de l[’']onduleur/i.test(l.textContent)).length).toBeLessThanOrEqual(1)
    expect(within(panneau[0]).getAllByTestId('cal-avant-servi').map((n) => n.textContent)).toEqual([
      'Tension circuit ouvert — Voc (V) du panneau', 'Coefficient de température Voc (%/°C) du panneau',
      'Coefficient de température Pmax (%/°C) du panneau'])
    expect(within(panneau[0]).getAllByRole('link').map((a) => `${a.textContent} → ${a.getAttribute('href')}`))
      .toEqual(['Compléter la fiche du panneau dans le catalogue → /stock'])
    expect(/Paramètres/.test(bloc.textContent) && /Catalogue/i.test(bloc.textContent)).toBe(false)
    const norme = lignes.filter((l) => l.textContent.includes('Choisir la norme électrique'))
    expect(norme).toHaveLength(1)
    expect(within(norme[0]).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/calepinage/reglages#norme'])
  })
})

/* P102-03 (reste) — une longueur SAISIE que le calcul ne compte pas encore n'est pas un tracé à compléter : la ligne dit
   la phrase servie (`cables._saisies_non_comptees`), avec la date ou le geste qui la fera compter. */
describe('Ce qui manque — une longueur saisie, pas encore comptée', () => {
  const SAISIE = "liaison DC (panneaux → onduleur) — longueur saisie : 80,0 m ; longueur utilisée : aucune, la chute de tension n'est pas calculée. La longueur saisie ne compte pas encore : "

  it.each([
    'elle comptera pour tout calcul fait à partir du 24/12/2026.',
    'la longueur du tracé comptera pour tout calcul fait à partir du 24/12/2026.',
    'relancez le calcul pour la compter.',
  ])('dit la phrase servie, jamais « le tracé des câbles » (%s)', async (suite) => {
    const { manqueClair } = await import('./nomsPertes')
    const lue = manqueClair({ code: 'chutes_tension', message: SAISIE + suite })
    expect(lue.titre).toBe('Longueur de câble saisie, pas encore comptée')
    expect(lue.ligne).toBe(SAISIE + suite)
    expect(lue.technique).toBe('')
  })

  it('aucune longueur ni tracé : le tracé des câbles reste à compléter', async () => {
    const { manqueClair } = await import('./nomsPertes')
    expect(manqueClair({ code: 'chutes_tension', message: "aucun cheminement n'est tracé sur ce plan" }).titre).toBe('À compléter : le tracé des câbles')
  })
})

// ACAL700 — sans simulation, l'avertissement du calcul et le contrôle électrique disent chacun « aucune norme » avec sa
// phrase : le serveur en sert DEUX lignes `norme_absente` (il ne fond que les phrases identiques). Un geste : une ligne.
describe('ResultatAvantSimulation — un même geste ne se liste qu’une fois (ACAL700)', () => {
  const calcul = 'aucune norme électrique sélectionnée : les calculs qui en dépendent sont OMIS'
  const controle = 'Aucune norme électrique n’est choisie : les câbles et les protections ne sont pas calculés.'

  it('deux « norme_absente » vers le même champ : UNE ligne, les deux phrases servies restent lisibles', () => {
    rendreAvant41([
      ligne41('norme_absente', 'a_regler', calcul, 'reglages', 'norme'),
      ligne41('norme_absente', 'a_regler', controle, 'reglages', 'norme'),
    ])
    const bloc = screen.getByTestId('cal-avant-liste')
    expect(within(bloc).getAllByTestId('cal-avant-ligne')).toHaveLength(1)
    fireEvent.click(within(bloc).getByRole('button', { name: 'Voir les valeurs' }))
    expect(within(bloc).getAllByTestId('cal-avant-servi').map((n) => n.textContent)).toEqual([calcul, controle])
  })

  it('même titre, destinations différentes : les deux gestes restent', () => {
    rendreAvant41([
      ligne41('norme_absente', 'a_regler', calcul, 'reglages', 'norme'),
      ligne41('terre_protections', 'a_regler', 'aucune norme pour la terre', 'decisions-electriques'),
    ])
    expect(within(screen.getByTestId('cal-avant-liste')).getAllByTestId('cal-avant-ligne')).toHaveLength(2)
  })
})
