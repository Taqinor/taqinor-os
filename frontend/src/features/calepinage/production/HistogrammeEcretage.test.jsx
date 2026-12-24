/* ACAL737 — l'histogramme d'écrêtage : l'exemple du contrat rend barres,
   borne et phrase ; étape omise ⇒ motif ; périmée / guidé ⇒ rien. */
import { cloneElement } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act, screen, cleanup, within, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

// jsdom ne mesure rien : ResponsiveContainer est remplacé par un conteneur de 384 px
// (le panneau d'étape) qui impose sa largeur au tracé (convention BarArrondie.test).
const LARGEUR_PANNEAU = 384
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    ResponsiveContainer: ({ children, height }) => cloneElement(children, {
      width: LARGEUR_PANNEAU, height: typeof height === 'number' ? height : 220,
    }),
  }
})

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { resultat: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import HistogrammeEcretage, { HistogrammeEcretageVue } from './HistogrammeEcretage'
import { publierResultat } from '../atelier/simulationFraiche'

const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
const ecretage = () => structuredClone(
  exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple_entrees_onduleur').ecretage)
const etape = (entree, extra = {}) => ({ etape: 'ecretage', entree, motif_omission: '', ...extra })

const servir = (modifier) => {
  const data = { simule: true, simulation_perimee: false, cascade: { etapes: [etape(ecretage())] } }
  modifier?.(data)
  calepinageApi.calepinages.resultat.mockResolvedValue({ data })
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })

describe('HistogrammeEcretageVue (ACAL737)', () => {
  it('l\'exemple du contrat : phrase servie, table par classe, « au-dessus de la borne » en mots', () => {
    render(<HistogrammeEcretageVue etape={etape(ecretage())} />)
    expect(screen.getByTestId('acal737-phrase'))
      .toHaveTextContent('9,5 % de l\'énergie des panneaux est perdue : l\'onduleur plafonne à 5 kW')
    const lignes = screen.getAllByRole('row')
    expect(lignes).toHaveLength(5) // en-tête + 4 classes
    expect(within(lignes[1]).getByText(/1 – 1,25 kW/)).toBeInTheDocument()
    expect(lignes[1]).not.toHaveTextContent('au-dessus de la borne')
    expect(lignes[2]).not.toHaveTextContent('au-dessus de la borne') // 4,75 < 5
    expect(lignes[3]).toHaveTextContent('au-dessus de la borne') // de_kw = borne
    expect(lignes[4]).toHaveTextContent('au-dessus de la borne')
    expect(lignes[3]).toHaveTextContent('10,2 kWh')
    expect(screen.getByText(/rendement de conversion n'est pas retiré/)).toBeInTheDocument()
  })

  it('ACAL737 — l\'exemple du contrat rend les barres (une par classe) et la ligne verticale de la borne', async () => {
    render(<HistogrammeEcretageVue etape={etape(ecretage())} />)
    const g = screen.getByTestId('acal737-histogramme')
    await waitFor(() => expect(g.querySelectorAll('.recharts-bar-rectangle path')).toHaveLength(4))
    expect(g.querySelector('.recharts-reference-line')).not.toBeNull()
  })

  it('ACAL737 (20/12) — 25 classes : une étiquette d\'axe sur quatre, la ligne au bord de sa classe', async () => {
    const e = ecretage()
    e.distribution.classes = Array.from({ length: 25 }, (_, i) => ({
      de_kw: i * 0.25, a_kw: (i + 1) * 0.25, energie_kwh: 10 + i }))
    render(<HistogrammeEcretageVue etape={etape(e)} />)
    const g = screen.getByTestId('acal737-histogramme')
    await waitFor(() => expect(g.querySelectorAll('.recharts-bar-rectangle path')).toHaveLength(25))
    const ticks = [...g.querySelectorAll('.recharts-xAxis .recharts-cartesian-axis-tick-value')]
      .map((t) => t.textContent)
    expect(ticks).toHaveLength(7)
    expect(ticks.every((t) => !t.includes('–'))).toBe(true)
    expect(ticks[0]).toBe('0')
    const xBarre = (i) => Number(g.querySelectorAll('.recharts-bar-rectangle path')[i]
      .getAttribute('d').match(/^M\s*([\d.]+)/)[1])
    const ligne = g.querySelector('.recharts-reference-line line')
    const x = Number(ligne.getAttribute('x1'))
    expect(x).toBeLessThan(xBarre(20)) // borne 5 kW = classe 20
    expect(x).toBeGreaterThan(xBarre(19))
    const yHaut = Math.min(...[...g.querySelectorAll('.recharts-yAxis .recharts-cartesian-axis-tick-value')]
      .map((t) => Number(t.getAttribute('y')))) // haut de la zone des barres
    const etiquette = g.querySelector('.recharts-reference-line .recharts-label')
    expect(Number(etiquette.getAttribute('y'))).toBeLessThan(yHaut) // « Borne » au-dessus des barres
  })

  it('ACAL1617 — le tracé prend la largeur de son conteneur (384 px), sans largeur fixe de 640 px', async () => {
    render(<HistogrammeEcretageVue etape={etape(ecretage())} />)
    const g = screen.getByTestId('acal737-histogramme')
    await waitFor(() => expect(g.querySelectorAll('.recharts-bar-rectangle path')).toHaveLength(4))
    const surface = g.querySelector('svg.recharts-surface')
    expect(Number(surface.getAttribute('width'))).toBeLessThanOrEqual(LARGEUR_PANNEAU)
    expect(g.querySelector('.recharts-xAxis')).not.toBeNull() // étiquettes d'axe conservées
  })

  it('distribution null : le motif servi remplace le graphe ; étape omise : « Écrêtage non calculé »', () => {
    const entree = { ...ecretage(), distribution: null, motif_distribution: 'Aucune production à répartir.' }
    render(<HistogrammeEcretageVue etape={etape(entree)} />)
    expect(screen.getByTestId('acal737-sans-distribution')).toHaveTextContent('Aucune production à répartir.')
    expect(screen.queryByTestId('acal737-histogramme')).toBeNull()
    cleanup()
    render(<HistogrammeEcretageVue etape={etape(null, { motif_omission: 'Puissance AC de l\'onduleur inconnue.' })} />)
    expect(screen.getByTestId('acal737-omise'))
      .toHaveTextContent('Écrêtage non calculé : Puissance AC de l\'onduleur inconnue.')
  })

  it('mutant : une autre clé que part_ecretee_pct ne donne pas 9,5 %', () => {
    const d = ecretage()
    d.distribution.part_ecretee_pct = 12.3
    render(<HistogrammeEcretageVue etape={etape(d)} />)
    expect(screen.getByTestId('acal737-phrase')).toHaveTextContent('12,3 %')
  })
})

describe('HistogrammeEcretage (ACAL737) — monté sur le résultat', () => {
  it('expert + simulé : la carte s\'affiche', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    servir()
    render(<HistogrammeEcretage calepinageId={7} />)
    expect(await screen.findByTestId('acal737-carte')).toHaveTextContent('9,5 %')
  })

  it('N12 — une lecture publiée remplace la sienne sans requête de plus ; périmée, la carte se retire', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    servir()
    render(<HistogrammeEcretage calepinageId={7} />)
    expect(await screen.findByTestId('acal737-carte')).toHaveTextContent('9,5 %')
    const e = ecretage()
    e.distribution.part_ecretee_pct = 12.3
    const neuf = { simule: true, simulation_perimee: false, cascade: { etapes: [etape(e)] } }
    act(() => publierResultat(7, neuf))
    expect(screen.getByTestId('acal737-carte')).toHaveTextContent('12,3 %')
    act(() => publierResultat(7, { ...neuf, simulation_perimee: true }))
    expect(screen.queryByTestId('acal737-carte')).toBeNull()
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })

  it('guidé, périmée ou jamais simulée : rien', async () => {
    servir()
    render(<HistogrammeEcretage calepinageId={7} />)
    // Laisse le temps au résultat de se résoudre avant d'affirmer l'absence.
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(calepinageApi.calepinages.resultat).not.toHaveBeenCalled()
    expect(screen.queryByTestId('acal737-carte')).toBeNull()
    cleanup()
    localStorage.setItem(CLE_EXPERT, '1')
    servir((d) => { d.simulation_perimee = true })
    render(<HistogrammeEcretage calepinageId={7} />)
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    expect(screen.queryByTestId('acal737-carte')).toBeNull()
    cleanup()
    servir((d) => { d.simule = false })
    render(<HistogrammeEcretage calepinageId={7} />)
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('acal737-carte')).toBeNull()
  })
})
