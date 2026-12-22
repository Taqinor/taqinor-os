/* Nouveau fichier car : EtapeResultats.test.jsx est un fichier mur (2535 lignes, budget de lignes nettes à zéro) et aucun autre module de test de l'étape Résultats n'existe ; ce module porte le cas de la phrase « N points électriques restent à régler ». */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, configure } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../../../test/fixtures/contractSamples'

vi.mock('../../../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), exportCsv: vi.fn(), simuler: vi.fn(), explications: vi.fn(),
      pertes: vi.fn(), enregistrerPertes: vi.fn(), designContext: vi.fn(), parcours: vi.fn(), get: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn() },
  },
}))
vi.mock('../../../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import calepinageApi from '../../../../../api/calepinageApi'
import EtapeResultats from './EtapeResultats'
import { oublierLecturesServies } from './panneaux/lectures'
import { declarerSource } from '../../simulationFraiche'

let versionDeTest = 0
const isolerLesLectures = () => { versionDeTest += 1; for (let i = 1; i <= 12; i += 1) declarerSource(i, `pe-${versionDeTest}`) }
const servir = (data) => calepinageApi.calepinages.resultat.mockResolvedValue({ data })
const Lieu = () => { const l = useLocation(); return <p data-testid="lieu">{l.search}</p> }
const rendre = (props = {}) => render(
  <MemoryRouter><EtapeResultats calepinageId={1} {...props} /><Lieu /></MemoryRouter>,
)

beforeEach(() => {
  configure({ asyncUtilTimeout: 8000 }); vi.clearAllMocks()
  isolerLesLectures()
  oublierLecturesServies()
  calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
  calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  calepinageApi.parametres.get.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup() })

describe('Étape Résultats — points électriques à régler (ACAL2171)', () => {
  it('ACAL2171 — la phrase, le bouton, le chiffre gardé ; 1 au singulier, 0 rien', async () => {
    servir(JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))))
    const manque = (nombre) => ({ parcours: { manque: [{ code: 'materiel_designe', etape: 'electrique', gravite: 'a_regler', nombre, message: 'm' }] } })
    rendre(manque(3))
    expect(await screen.findByTestId('cal-res-points-electriques')).toHaveTextContent('3 points électriques restent à régler : le résultat peut changer')
    expect(screen.getAllByText(/kWh/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByTestId('cal-res-points-electriques-aller'))
    expect(screen.getByTestId('lieu').textContent).toMatch(/onglet=/)
    cleanup(); rendre(manque(1))
    expect(await screen.findByTestId('cal-res-points-electriques')).toHaveTextContent('1 point électrique reste à régler : le résultat peut changer')
    cleanup(); rendre(manque(0)); await screen.findAllByText(/kWh/)
    expect(screen.queryByTestId('cal-res-points-electriques')).toBeNull()
  })
})
