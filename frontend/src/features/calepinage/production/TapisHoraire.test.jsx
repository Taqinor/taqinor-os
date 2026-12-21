import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { documentContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../../test/selectNatif'

/* ============================================================================
   CALX64 — LE TAPIS JOUR × HEURE ET LA JOURNÉE TYPE, VUS DU CONTRAT.
   ----------------------------------------------------------------------------
   Ce fichier tient les quatre invariants du « Done » :
     1. 8 760 points rendent 365 colonnes (une par jour du calendrier) ;
     2. série absente ⇒ état vide qui NOMME le geste (« Lancer la
        simulation ») et porte le motif ÉCRIT PAR LE SERVEUR ;
     3. la journée type de juin est plus haute que celle de décembre sur la
        fixture ;
     4. série agrégée au jour (CALX193, `tronquee: true`) ⇒ UNE seule ligne,
        et le motif de troncature est affiché.

   LA FIXTURE DE 8 760 POINTS EST SYNTHÉTIQUE, ET ASSUMÉE : elle ne décrit
   AUCUNE installation réelle (D-CALX 7). Ce sont les COLONNES qui viennent du
   contrat committé `calepinage_serie_horaire.json` (relu à sa source, comme
   le test backend `test_calx6_serie_horaire.py`) ; les valeurs, elles, sont
   une courbe en cloche d'essai dont le seul rôle est de rendre juin
   distinguable de décembre.
   ========================================================================== */

const CONTRAT = documentContrat('calepinage', 'calepinage_serie_horaire')

const exportCsv = vi.fn()
//: ACAL446 — la liste de colonnes demandée à la porte d'export (CALX313).
const COLONNES_DEMANDEES = 'annee,mois,jour,heure,production_kw,irradiance_plan_w_m2,charge_kwh,p_dc_kw'
//: ACAL1832 — `resultat`, `explications`, `pertes` et `parametres.get` servent le montage de l'écran Résultats entier.
vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      exportCsv: (...a) => exportCsv(...a), resultat: vi.fn(), explications: vi.fn(), pertes: vi.fn(), simuler: vi.fn(),
      enregistrerPertes: vi.fn(), designContext: vi.fn(), parcours: vi.fn(), get: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn() },
  },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

const { default: TapisHoraire } = await import('./TapisHoraire')
const { MoisParMois } = await import('./GraphiqueMensuel')
const { default: PanneauProduction } = await import('./PanneauProduction')
const { default: calepinageApi } = await import('../../../api/calepinageApi')
const { default: EtapeResultats } = await import('../atelier/coque/etapes/EtapeResultats')
const { oublierLecturesServies } = await import('../atelier/coque/etapes/panneaux/lectures')
const { declarerSource } = await import('../atelier/simulationFraiche')


beforeAll(polyfillResizeObserver)

// 2021 n'est PAS bissextile : douze mois, 365 jours — exactement 8 760 points
// au pas horaire, la borne que le contrat CALX142 décrit.
const JOURS_DU_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
//: Amplitude d'essai par mois — juin haut, décembre bas. AUCUNE mesure.
const AMPLITUDE_ESSAI = [3, 4, 5.5, 7, 8.5, 9.5, 9, 8.5, 7, 5.5, 4, 3]

function serieSynthetique() {
  const points = []
  for (let mois = 1; mois <= 12; mois += 1) {
    for (let jour = 1; jour <= JOURS_DU_MOIS[mois - 1]; jour += 1) {
      for (let heure = 0; heure < 24; heure += 1) {
        const arche = Math.max(0, Math.sin((Math.PI * (heure - 6)) / 12))
        const production = arche * AMPLITUDE_ESSAI[mois - 1]
        points.push({
          annee: 2021,
          mois,
          jour,
          heure,
          p_ac_kw: production,
          gi_w_m2: arche * 900,
          charge_kwh: null,
        })
      }
    }
  }
  return {
    pas_minutes: 60,
    tronquee: false,
    colonnes: CONTRAT.exemple.serie_horaire.colonnes,
    points,
  }
}

/** Le refus RÉEL de `views/export_csv.py` : corps JSON servi en BLOB. */
const refusServeur = (champ, motif) => ({
  response: {
    status: 400,
    data: { text: () => Promise.resolve(JSON.stringify({ [champ]: [motif] })) },
  },
})

const MOTIF_SANS_SERIE = (
  "La série horaire n'est pas disponible pour ce calepinage : lancez la "
  + "simulation avant d'exporter."
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

const rendre = (props = {}) => render(
  <MemoryRouter><TapisHoraire calepinageId={9} {...props} /></MemoryRouter>,
)

const pic = (mois) => Number(
  screen.getByTestId(`cal-tapis-pic-${mois}`).getAttribute('data-pic'))

describe('CALX64 — le tapis d’une année complète', () => {
  it('8 760 points rendent 365 colonnes, une par jour', async () => {
    rendre({ serie: serieSynthetique() })

    await screen.findByTestId('cal-tapis')
    expect(screen.getAllByTestId('cal-tapis-jour')).toHaveLength(365)
    // Aucun appel réseau : la série fournie suffit.
    expect(exportCsv).not.toHaveBeenCalled()
  }, 30_000)

  it('la journée type de JUIN est plus haute que celle de DÉCEMBRE', async () => {
    rendre({ serie: serieSynthetique() })

    await screen.findByTestId('cal-tapis-journee-type')
    expect(pic(6)).toBeGreaterThan(pic(12))
    expect(pic(6)).toBeGreaterThan(0)
  }, 30_000)

  it('la légende publie les bornes réellement observées, avec leur unité', async () => {
    rendre({ serie: serieSynthetique() })

    const legende = await screen.findByTestId('cal-tapis-legende')
    expect(legende).toHaveTextContent('kW')
    expect(legende).toHaveTextContent('365 jour(s)')
    expect(legende).toHaveTextContent('24 heures')
  }, 30_000)

  it('l’irradiance est une seconde lecture de la MÊME série', async () => {
    rendre({ serie: serieSynthetique() })

    fireEvent.click(await screen.findByTestId('cal-tapis-grandeur-gi_w_m2'))
    expect(screen.getByTestId('cal-tapis-legende')).toHaveTextContent('W/m²')
    expect(screen.getAllByTestId('cal-tapis-jour')).toHaveLength(365)
  }, 30_000)
})

describe('CALX64 — série absente', () => {
  it('état vide nommant « Lancer la simulation » et le motif DU SERVEUR', async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    rendre()

    const vide = await screen.findByTestId('cal-tapis-vide')
    expect(vide).toHaveTextContent('Lancer la simulation')
    expect(vide).toHaveTextContent('lancez la simulation')
    expect(screen.queryByTestId('cal-tapis-grille')).toBeNull()
  })

  it('une réponse sans tableau ne peint AUCUN zéro', async () => {
    exportCsv.mockResolvedValue({ data: '' })
    rendre()

    expect(await screen.findByTestId('cal-tapis-vide')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-tapis-grille')).toBeNull()
  })
})

describe('CALX64 — la série lue par la MÊME porte que le panneau Séries', () => {
  it('le CSV du serveur est relu tel quel, décimale française comprise', async () => {
    const csv = [
      'Provenance;Module Calepinage',
      '',
      'annee;mois;jour;heure;production_kw;irradiance_plan_w_m2;temperature_air_c',
      '2021;1;15;12;6,800;880,00;19,80',
      '2021;1;16;12;7,200;910,00;20,10',
    ].join('\r\n')
    exportCsv.mockResolvedValue({ data: csv })
    rendre()

    await screen.findByTestId('cal-tapis')
    expect(exportCsv).toHaveBeenCalledWith(9, 'horaire', COLONNES_DEMANDEES, { suppressErrorToast: true })
    expect(screen.getAllByTestId('cal-tapis-jour')).toHaveLength(2)
    // 6,800 et 7,200 kW sont les bornes RÉELLEMENT publiées par le fichier :
    // rien n'est arrondi vers un chiffre plus flatteur.
    const legende = screen.getByTestId('cal-tapis-legende')
    expect(legende).toHaveTextContent('6,80 kW')
    expect(legende).toHaveTextContent('7,20 kW')
  })
})

describe('ACAL1664 — la série lue depuis le CSV dit son pas du jour', () => {
  it('en-tête « Pas de temps : jour » ⇒ titre journalier, motif servi, aucune journée type', async () => {
    const motif = 'Série agrégée au jour : 175 320 points au pas de 60 min.'
    const csv = [
      'Provenance;Module Calepinage',
      `Pas de temps;jour (série agrégée au jour, fenêtre 2005-2020) — ${motif}`,
      'annee;mois;jour;heure;production_kw;irradiance_plan_w_m2',
      '2021;1;15;;41,200;880,00',
      '2021;1;16;;38,900;910,00',
    ].join('\r\n')
    exportCsv.mockResolvedValue({ data: csv })
    rendre()

    await screen.findByTestId('cal-tapis')
    expect(screen.getByRole('heading', { name: 'Série journalière (météo pluriannuelle)' })).toBeInTheDocument()
    expect(screen.getByTestId('cal-tapis-tronquee')).toHaveTextContent(motif)
    expect(screen.getAllByTestId('cal-tapis-jour')).toHaveLength(2)
    expect(screen.queryByTestId('cal-tapis-journee-type')).toBeNull()
  })

  it('un CSV sans ligne « Pas de temps » (série horaire) garde le titre « Série horaire » et aucun avertissement', async () => {
    const csv = [
      'Provenance;Module Calepinage',
      'annee;mois;jour;heure;production_kw;irradiance_plan_w_m2',
      '2021;1;15;12;6,800;880,00',
    ].join('\r\n')
    exportCsv.mockResolvedValue({ data: csv })
    rendre()

    await screen.findByTestId('cal-tapis')
    expect(screen.getByRole('heading', { name: 'Série horaire' })).toBeInTheDocument()
    expect(screen.queryByTestId('cal-tapis-tronquee')).toBeNull()
  })
})

describe('CALX64 — série agrégée au jour (CALX193)', () => {
  it('affiche UNE ligne par journée et publie le motif de troncature', async () => {
    const motif = 'Série agrégée au jour : 35 136 points au pas de 15 min.'
    rendre({
      serie: {
        pas_minutes: 1440,
        tronquee: true,
        motif_troncature: motif,
        colonnes: ['annee', 'mois', 'jour', 'p_ac_kw'],
        points: [
          { annee: 2021, mois: 1, jour: 15, heure: null, p_ac_kw: 41.2 },
          { annee: 2021, mois: 1, jour: 16, heure: null, p_ac_kw: 38.9 },
        ],
      },
    })

    await screen.findByTestId('cal-tapis')
    expect(screen.getByTestId('cal-tapis-tronquee')).toHaveTextContent(motif)
    expect(screen.getAllByTestId('cal-tapis-jour')).toHaveLength(2)
    expect(screen.getByTestId('cal-tapis-legende'))
      .toHaveTextContent('journée entière')
    // Aucune heure n'est reconstituée : pas de journée type.
    expect(screen.queryByTestId('cal-tapis-journee-type')).toBeNull()
  })
})

describe('CALX64 — le contrat committé', () => {
  it('nomme bien les deux colonnes que le tapis sait peindre', () => {
    const colonnes = CONTRAT.exemple.serie_horaire.colonnes
    expect(colonnes).toContain('p_ac_kw')
    expect(colonnes).toContain('gi_w_m2')
  })

  it('l’état « jamais simulé » du contrat porte une série VIDE', () => {
    expect(CONTRAT.exemple_vide.serie_horaire.points).toEqual([])
  })
})

describe('ERR-QAH-CALEPINAGE-EXPORT-CSV-400-PRODUCTION — un seul essai', () => {
  it('React StrictMode (dev) — qui rejoue le même effet une seconde fois '
    + 'sur le même montage — ne déclenche PAS une seconde requête, donc pas '
    + 'un second refus ni un second toast', async () => {
    exportCsv.mockRejectedValue(refusServeur(
      'roof_layout', 'Aucune géométrie enregistrée pour ce calepinage.'))

    render(
      <StrictMode>
        <MemoryRouter><TapisHoraire calepinageId={9} /></MemoryRouter>
      </StrictMode>,
    )

    const vide = await screen.findByTestId('cal-tapis-vide')
    expect(vide).toHaveTextContent('Lancer la simulation')
    // AVANT le correctif : StrictMode rejouait `charger()` une seconde fois
    // sur ce MÊME montage (aucun ``cleanup`` entre les deux passages), donc
    // une seconde requête ET un second toast d'erreur (bridge L53) pour un
    // geste que personne n'a demandé. Une seule tentative par étude, même
    // sous StrictMode.
    expect(exportCsv).toHaveBeenCalledTimes(1)
  })

  it('un id différent redéclenche bien une nouvelle tentative', async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    const { rerender } = render(
      <MemoryRouter><TapisHoraire calepinageId={9} /></MemoryRouter>,
    )
    await screen.findByTestId('cal-tapis-vide')
    expect(exportCsv).toHaveBeenCalledTimes(1)

    rerender(
      <MemoryRouter><TapisHoraire calepinageId={10} /></MemoryRouter>,
    )
    await waitFor(() => expect(exportCsv).toHaveBeenCalledTimes(2))
    expect(exportCsv).toHaveBeenNthCalledWith(2, 10, 'horaire', COLONNES_DEMANDEES, { suppressErrorToast: true })
  })
})

describe('ERR-QAH-CALEPINAGE-EXPORT-CSV-400-PRODUCTION — geometriePresente', () => {
  it("geometriePresente={false} : aucun appel d'export, l'état vide "
    + "s'affiche directement", async () => {
    rendre({ geometriePresente: false })

    const vide = await screen.findByTestId('cal-tapis-vide')
    expect(vide).toHaveTextContent('Lancer la simulation')
    expect(exportCsv).not.toHaveBeenCalled()
  })

  it('geometriePresente={true} : un seul appel, comme avant', async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    rendre({ geometriePresente: true })

    await screen.findByTestId('cal-tapis-vide')
    expect(exportCsv).toHaveBeenCalledTimes(1)
    expect(exportCsv).toHaveBeenCalledWith(9, 'horaire', COLONNES_DEMANDEES, { suppressErrorToast: true })
  })

  it("ACAL767 : la lecture automatique ne lève aucun toast (option passée) et le motif servi reste visible", async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    rendre({ geometriePresente: true })

    const vide = await screen.findByTestId('cal-tapis-vide')
    expect(exportCsv.mock.calls[0][3]).toEqual({ suppressErrorToast: true })
    expect(vide).toHaveTextContent('lancez la simulation')
  })

  it('false puis true (simulation terminée) : la série est lue une fois', async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    const { rerender } = rendre({ geometriePresente: false })
    await screen.findByTestId('cal-tapis-vide')
    expect(exportCsv).not.toHaveBeenCalled()
    rerender(<MemoryRouter><TapisHoraire calepinageId={9} geometriePresente /></MemoryRouter>)
    await waitFor(() => expect(exportCsv).toHaveBeenCalledTimes(1))
  })

  it('prop absente (autre appelant) : comportement d’aujourd’hui, la porte '
    + 'reste ouverte', async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    rendre()

    await screen.findByTestId('cal-tapis-vide')
    expect(exportCsv).toHaveBeenCalledTimes(1)
  })
})

describe('ACAL218 — simulation périmée', () => {
  it('affiche le motif sans serie quand perime', async () => {
    const motif = 'simulation périmée : le document a changé depuis le calcul'
    // Même avec une série fournie : celle d'un ancien toit n'est pas montrée.
    rendre({ perime: true, motif, serie: serieSynthetique() })

    const carte = await screen.findByTestId('cal-tapis-perime')
    expect(carte).toHaveTextContent(motif)
    expect(screen.queryByTestId('cal-tapis')).toBeNull()
    expect(exportCsv).not.toHaveBeenCalled()
  }, 30_000)

  it('sans motif servi, un motif français par défaut', async () => {
    rendre({ perime: true })

    expect(await screen.findByTestId('cal-tapis-perime'))
      .toHaveTextContent('La simulation est périmée')
    expect(exportCsv).not.toHaveBeenCalled()
  })
})

describe('ACAL446 — la consommation servie est tracée', () => {
  const csv = (avecCharge) => [
    'Provenance;Module Calepinage',
    '',
    `annee;mois;jour;heure;production_kw;irradiance_plan_w_m2${avecCharge ? ';charge_kwh' : ''}`,
    ...[10, 11, 12, 13].map((h) => `2021;6;15;${h};5,${h};800,00${avecCharge ? `;0,${h}` : ''}`),
  ].join('\r\n')

  it('colonnes demandées avec charge_kwh : la ligne « Consommation » se trace', async () => {
    exportCsv.mockResolvedValue({ data: csv(true) })
    rendre()

    await screen.findByTestId('cal-tapis')
    expect(exportCsv).toHaveBeenCalledWith(9, 'horaire', COLONNES_DEMANDEES, { suppressErrorToast: true })
    expect(await screen.findByText('Consommation (kWh)')).toBeInTheDocument()
    expect(screen.queryByTestId('acal446-sans-charge')).toBeNull()
  })

  it('sans charge_kwh : aucune ligne et le motif servi est nommé', async () => {
    exportCsv.mockResolvedValue({ data: csv(false) })
    rendre({ motifConsommation: 'Aucune courbe de charge saisie.' })

    await screen.findByTestId('cal-tapis')
    expect(screen.queryByText('Consommation (kWh)')).toBeNull()
    expect(screen.getByTestId('acal446-sans-charge'))
      .toHaveTextContent('Consommation non tracée : Aucune courbe de charge saisie.')
  })
})

describe('ACAL738 — la puissance des panneaux et la limite de l’onduleur sont tracées', () => {
  const csv = (avecPdc) => [
    'Provenance;Module Calepinage',
    '',
    `annee;mois;jour;heure;production_kw;irradiance_plan_w_m2;charge_kwh${avecPdc ? ';p_dc_kw' : ''}`,
    ...[10, 11, 12, 13].map((h) => `2021;6;15;${h};4,${h};800,00;0,${h}${avecPdc ? `;6,${h}` : ''}`),
  ].join('\r\n')
  const cascade = { etapes: [{ etape: 'ecretage', entree: { borne_kw: 5 } }] }

  it('avec p_dc_kw et la borne : trois repères', async () => {
    exportCsv.mockResolvedValue({ data: csv(true) })
    rendre({ cascade })

    await screen.findByTestId('cal-tapis')
    expect(await screen.findByText('Puissance des panneaux (kW)')).toBeInTheDocument()
    expect(screen.getByText(/Limite de l.onduleur : 5 kW/)).toBeInTheDocument()
    expect(screen.queryByTestId('acal738-sans-panneaux')).toBeNull()
  })

  it('sans p_dc_kw : pas de courbe des panneaux, la phrase du manque est nommée', async () => {
    exportCsv.mockResolvedValue({ data: csv(false) })
    rendre({ cascade })

    await screen.findByTestId('cal-tapis')
    expect(screen.queryByText('Puissance des panneaux (kW)')).toBeNull()
    expect(screen.getByTestId('acal738-sans-panneaux'))
      .toHaveTextContent('Puissance des panneaux non tracée : la série servie ne porte pas la puissance des panneaux')
    expect(screen.getByText(/Limite de l.onduleur : 5 kW/)).toBeInTheDocument()
  })

  it('sans borne : pas de ligne de limite, le motif servi est nommé', async () => {
    exportCsv.mockResolvedValue({ data: csv(true) })
    rendre({ cascade: { etapes: [{ etape: 'ecretage', motif_omission: 'Aucun onduleur dimensionné.' }] } })

    await screen.findByTestId('cal-tapis')
    expect(screen.queryByText(/Limite de l.onduleur/)).toBeNull()
    expect(screen.getByTestId('acal738-sans-panneaux'))
      .toHaveTextContent('Puissance des panneaux non tracée : Aucun onduleur dimensionné.')
  })
})

/* ACAL1832 — la bascule « Année / Journée type » de « Mois par mois » (maquette v2 Resultats.dc.html) :
   la MÊME porte `export-csv/?quoi=horaire` et la MÊME journée type que le tapis ; absente quand la série n'est pas lisible. */
describe('ACAL1832 — « Mois par mois » : bascule Année / Journée type', () => {
  const csvJuillet = [
    'Provenance;Module Calepinage',
    '',
    'annee;mois;jour;heure;production_kw;irradiance_plan_w_m2;charge_kwh;p_dc_kw',
    '2021;7;1;11;4,000;800,00;;',
    '2021;7;2;11;6,000;900,00;;',
    '2021;7;1;12;8,000;950,00;;',
    '2021;7;2;12;8,000;950,00;;',
  ].join('\r\n')
  const rendreMois = () => render(
    <MemoryRouter><MoisParMois data={reponseContrat('calepinage', 'calepinage_resultat', 'exemple').data} calepinageId={9} /></MemoryRouter>,
  )

  it('série lisible : « Année » pressé, « Journée type » montre la moyenne heure par heure du mois choisi', async () => {
    exportCsv.mockResolvedValue({ data: csvJuillet })
    rendreMois()
    const groupe = await screen.findByRole('group', { name: 'Période' })
    expect(exportCsv).toHaveBeenCalledWith(9, 'horaire', COLONNES_DEMANDEES, { suppressErrorToast: true })
    expect(screen.getByRole('button', { name: 'Année' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('cal-res-journee-type')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Juillet' }))
    fireEvent.click(screen.getByRole('button', { name: 'Journée type' }))
    expect(groupe).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Journée type' })).toHaveAttribute('aria-pressed', 'true')
    const journee = screen.getByTestId('cal-res-journee-type')
    expect(journee).toHaveTextContent('Journée type de Juillet')
    // 11 h : moyenne (4 + 6) / 2 = 5 ; 12 h : 8 — valeurs du fichier, jamais recalculées.
    expect(screen.getByTestId('cal-res-journee-heure-11')).toHaveAttribute('data-kw', '5')
    expect(screen.getByTestId('cal-res-journee-heure-12')).toHaveAttribute('data-kw', '8')
    expect(screen.queryByTestId('cal-res-journee-heure-3')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Année' }))
    expect(screen.queryByTestId('cal-res-journee-type')).toBeNull()
  })

  it('série refusée : aucune bascule', async () => {
    exportCsv.mockRejectedValue(refusServeur('points', MOTIF_SANS_SERIE))
    rendreMois()
    await screen.findByTestId('cal-resultats-mois')
    await waitFor(() => expect(exportCsv).toHaveBeenCalled())
    expect(screen.queryByRole('group', { name: 'Période' })).toBeNull()
  })

  it('simulation périmée : la porte n\u2019est pas ouverte', async () => {
    const data = { ...reponseContrat('calepinage', 'calepinage_resultat', 'exemple').data, simulation_perimee: true }
    render(<MemoryRouter><MoisParMois data={data} calepinageId={9} /></MemoryRouter>)
    await screen.findByTestId('cal-resultats-mois')
    expect(exportCsv).not.toHaveBeenCalled()
    expect(screen.queryByRole('group', { name: 'Période' })).toBeNull()
  })
})

/* ACAL1303 — « Mois par mois » trace les douze valeurs SERVIES, chacune à son mois (jamais décalée d'un rang).
   ACAL1832 — sur l'écran réel la bascule « Année / Journée type » vient de l'identifiant de la ROUTE (`/calepinage/:id`) :
   l'écran ne passe jamais `calepinageId` à `MoisParMois`. */
describe('« Mois par mois » — lu sur les valeurs servies sur la route (ACAL1303, ACAL1832)', () => {
  const donneesServies = () => reponseContrat('calepinage', 'calepinage_resultat', 'exemple').data

  it('ACAL1303 — chaque barre de production a la hauteur de la valeur servie de SON mois', () => {
    const data = donneesServies()
    const servis = data.production.mensuel.map((m) => m.p50_kwh)
    expect(servis).toHaveLength(12)
    expect(new Set(servis).size).toBeGreaterThan(8)
    render(<MemoryRouter><MoisParMois data={data} calepinageId={null} /></MemoryRouter>)
    const paires = [...screen.getByTestId('cal-resultats-mois').querySelectorAll('.cal-res-mois-paire')]
    expect(paires).toHaveLength(12)
    const hauteurs = paires.map((p) => parseFloat(p.querySelector('.cal-res-barre').style.height))
    // Même échelle pour les douze : hauteur / valeur servie est la même constante pour tous les mois.
    const echelle = hauteurs[0] / servis[0]
    expect(echelle).toBeGreaterThan(0)
    hauteurs.forEach((hauteur, i) => { expect(hauteur / servis[i]).toBeCloseTo(echelle, 6) })
  })

  it('ACAL1832 — écran Résultats monté sous /calepinage/:id : la série horaire est lue pour l’id de la route, la bascule est offerte', async () => {
    declarerSource(9, 'test-tapis-route')
    oublierLecturesServies()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: donneesServies() })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    exportCsv.mockResolvedValue({ data: [
      'annee;mois;jour;heure;production_kw;irradiance_plan_w_m2;charge_kwh;p_dc_kw',
      '2021;7;1;11;4,000;800,00;;', '2021;7;2;11;6,000;900,00;;',
    ].join('\r\n') })
    render(
      <MemoryRouter initialEntries={['/calepinage/9']}>
        <Routes><Route path="/calepinage/:id" element={<EtapeResultats calepinageId={9} />} /></Routes>
      </MemoryRouter>,
    )
    await screen.findByRole('group', { name: 'Période' })
    // Lot 69 : l’écran passe l’id du calepinage ouvert (nombre) — même calepinage que celui de la route (texte).
    const appel = exportCsv.mock.calls.find((c) => String(c[0]) === '9' && c[1] === 'horaire')
    expect(appel).toBeDefined()
    expect(appel.slice(2)).toEqual([COLONNES_DEMANDEES, { suppressErrorToast: true }])
    expect(exportCsv.mock.calls.every((c) => String(c[0]) === '9')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Juillet' }))
    fireEvent.click(screen.getByRole('button', { name: 'Journée type' }))
    expect(screen.getByTestId('cal-res-journee-heure-11')).toHaveAttribute('data-kw', '5')
  })
})

describe('ACAL781 — « Charges ajoutées » est placée SOUS la journée type', () => {
  it('dans PanneauProduction, la ligne calx-charges-ajoutees vient après le bloc de la journée type', async () => {
    const rep = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    const sim = reponseContrat('calepinage', 'calepinage_simulation', 'exemple').data
    rep.data.consommation = JSON.parse(JSON.stringify(sim.consommation))
    calepinageApi.calepinages.resultat.mockResolvedValue(rep)
    exportCsv.mockResolvedValue({ data: [
      'Provenance;Module Calepinage', '',
      'annee;mois;jour;heure;production_kw;irradiance_plan_w_m2;charge_kwh',
      ...[10, 11, 12, 13].map((h) => `2021;6;15;${h};5,${h};800,00;0,${h}`),
    ].join('\r\n') })
    render(<MemoryRouter><PanneauProduction calepinageId={1} /></MemoryRouter>)

    const ligne = await screen.findByTestId('calx-charges-ajoutees')
    const journee = await screen.findByTestId('cal-tapis-journee-type')
    // La ligne SUIT la journée type dans le document.
    expect(journee.compareDocumentPosition(ligne) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
