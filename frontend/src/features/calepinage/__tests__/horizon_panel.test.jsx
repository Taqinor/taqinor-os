import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { todayLocalIso } from '../../../lib/dateLocale'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat, exempleContrat } from '../../../test/fixtures/contractSamples'
import { espions } from '../../../test/fixtures/calepinageApiMock'

/* ============================================================================
   CAL93 — L'HORIZON LOINTAIN : au moins deux points pour s'activer, jamais un
   horizon inventé, TOUJOURS un poste séparé de l'ombrage proche.

   CAL92 — le bouton « Récupérer depuis PVGIS » consomme
   `calepinageApi.calepinages.horizon(id)` (contrat
   `apps/calepinage/contract_samples/calepinage_horizon.json`, PACT13 : la
   charge utile vient de l'exemple COMMITTÉ, jamais d'un mock écrit à la
   main). La saisie manuelle reste possible ensuite.
   ========================================================================== */

// ACAL345 — la doublure partagée de `calepinageApi` (document + `horizon`).
const { layout, enregistrerLayoutCalepinage, enregistrerSectionLayout, horizon } = espions
vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/calepinageApiMock')).apiDocument({ horizon: true }))

// ACAL518 — faux capteurs (jsdom n'en a pas) : `DeviceOrientationEvent` absent = bloc absent.
const capteurs = { demarrerCapteurs: vi.fn(), lireVisee: vi.fn() }
vi.mock('../capteursTelephone', () => ({
  demarrerCapteurs: (...a) => capteurs.demarrerCapteurs(...a),
  lireVisee: (...a) => capteurs.lireVisee(...a),
}))

const {
  default: HorizonPanel,
} = await import('../HorizonPanel')
const {
  sortedHorizonPoints, horizonHeightAtAzimuth, horizonMaxHeightDeg, hourlyHorizonFactors, maskedHourCount,
} = await import('@rooflib/horizonEngine')
const { sunDirection: sunPosition } = await import('@rooflib/roofPro2')
const JOUR_EQUINOXE = 80

beforeEach(() => {
  vi.clearAllMocks()
  layout.mockResolvedValue({ data: { roof_layout: {}, empreinte_document: 'E0' } })
  enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
})
afterEach(() => { cleanup() })

const CONTRAT = 'calepinage_horizon'

/* ── 1. Le moteur pur (mêmes garanties que apps/web/tests/horizonEngine.test.ts) ── */

describe('CAL93 — horizonEngine (moteur partagé avec l’atelier)', () => {
  it('trie par azimut et écarte les points non finis', () => {
    const sorted = sortedHorizonPoints([
      { azimuthDeg: 200, heightDeg: 5 },
      { azimuthDeg: 10, heightDeg: 2 },
      { azimuthDeg: Number.NaN, heightDeg: 9 },
    ])
    expect(sorted.map((p) => p.azimuthDeg)).toEqual([10, 200])
  })

  it('interpole entre deux points, et boucle circulairement', () => {
    const pts = [{ azimuthDeg: 0, heightDeg: 0 }, { azimuthDeg: 180, heightDeg: 10 }]
    expect(horizonHeightAtAzimuth(pts, 90)).toBeCloseTo(5, 10)
  })

  it('moins de deux points ⇒ null (aucun horizon plat inventé)', () => {
    expect(horizonHeightAtAzimuth([], 90)).toBeNull()
  })

  it('hauteur maximale réelle, jamais recalculée ailleurs', () => {
    expect(horizonMaxHeightDeg([{ azimuthDeg: 0, heightDeg: 3 }, { azimuthDeg: 90, heightDeg: 12 }])).toBe(12)
  })

  it('sunPosition : à midi solaire à l’équinoxe, élévation ≈ 90 − latitude', () => {
    const lat = 33.5731
    const midi = sunPosition(lat, JOUR_EQUINOXE, 12)
    expect(Math.abs(midi.elevationDeg - (90 - lat))).toBeLessThan(1)
  })

  it('heures masquées (maskedHourCount) : 0 sans profil exploitable, > 0 avec un mur haut partout', () => {
    expect(maskedHourCount(hourlyHorizonFactors(33.5731, []))).toBe(0)
    const mur = [
      { azimuthDeg: 0, heightDeg: 60 }, { azimuthDeg: 90, heightDeg: 60 },
      { azimuthDeg: 180, heightDeg: 60 }, { azimuthDeg: 270, heightDeg: 60 },
    ]
    expect(maskedHourCount(hourlyHorizonFactors(33.5731, mur))).toBeGreaterThan(0)
  })
})

/* ── 2. L'écran ────────────────────────────────────────────────────────── */

const rendre = (props = {}) => render(
  <MemoryRouter><HorizonPanel calepinageId={7} {...props} /></MemoryRouter>,
)

function ajouter(azimut, hauteur) {
  fireEvent.change(screen.getByLabelText(/Azimut/), { target: { value: String(azimut) } })
  fireEvent.change(screen.getByLabelText(/Hauteur angulaire/), { target: { value: String(hauteur) } })
  fireEvent.click(screen.getByText('Ajouter le point'))
}

/** ACAL124 — un tour complet : 8 directions (0…315 pas 45), hauteur 5 + rang. */
function ajouterUnTour() {
  for (let rang = 0; rang < 8; rang += 1) ajouter(rang * 45, 5 + rang)
}

describe('CAL93 — l’écran', () => {
  it('affiche le diagramme et « — » tant qu’aucun point n’est saisi', async () => {
    rendre()
    await screen.findByTestId('cal-horizon')
    expect(screen.getByTestId('cal-horizon-diagramme')).toBeInTheDocument()
    expect(screen.getByTestId('cal-horizon-hauteur-max')).toHaveTextContent('—')
    expect(screen.getByTestId('cal-horizon-heures-masquees')).toHaveTextContent('—')
  })

  it('un seul point ne suffit pas : Enregistrer reste désactivé (ACAL124)', async () => {
    rendre()
    await screen.findByTestId('cal-horizon')
    ajouter(180, 15)
    const bouton = screen.getByText('Enregistrer le profil')
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
    expect(enregistrerLayoutCalepinage).not.toHaveBeenCalled()
  })

  it('un tour complet (8 directions) active le profil, persisté dans le document', async () => {
    rendre()
    await screen.findByTestId('cal-horizon')
    ajouterUnTour()

    expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(8)

    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [id, corps] = enregistrerSectionLayout.mock.calls[0]
    expect(id).toBe(7)
    // ACAL24 — le corps est {cle, valeur, base_empreinte} : jamais le document.
    expect(Object.keys(corps).sort()).toEqual(['base_empreinte', 'cle', 'valeur'])
    expect(corps.cle).toBe('horizonProfile')
    expect(corps.base_empreinte).toBe('E0')
    expect(corps.valeur.source).toBe('saisie')
    expect(corps.valeur.points).toHaveLength(8)
    expect(corps.valeur.hauteurMaxDeg).toBe(12)
    expect(enregistrerLayoutCalepinage).not.toHaveBeenCalled()
    expect(await screen.findByText(/simulation affichée est périmée : relancez-la \(Production › Lancer\)/)).toBeInTheDocument()
  })

  it('lecture en échec → Enregistrer désactivé, message affiché, aucun POST', async () => {
    layout.mockRejectedValue(new Error('500'))
    rendre()
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Conception illisible : rien n’est enregistré')
    const bouton = screen.getByText('Enregistrer le profil')
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
    expect(enregistrerLayoutCalepinage).not.toHaveBeenCalled()
  })

  it('pousse la clé écrite dans l’atelier vivant, avec le jeton de l’atelier', async () => {
    const documentVivant = { empreinte: 'EATELIER', appliquerSection: vi.fn() }
    rendre({ documentVivant })
    await screen.findByTestId('cal-horizon')
    ajouterUnTour()
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(documentVivant.appliquerSection).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1].base_empreinte).toBe('EATELIER')
    const [cle, valeur, empreinte] = documentVivant.appliquerSection.mock.calls[0]
    expect(cle).toBe('horizonProfile')
    expect(valeur.points).toHaveLength(8)
    expect(empreinte).toBe('E1')
  })

  it('jeton périmé (409) : la conception est relue, le message le dit', async () => {
    enregistrerSectionLayout.mockRejectedValue({
      response: { status: 409, data: { code: 'document_modifie' } },
    })
    rendre()
    await screen.findByTestId('cal-horizon')
    ajouterUnTour()
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    expect(await screen.findByText(/changé ailleurs/)).toBeInTheDocument()
    await waitFor(() => expect(layout).toHaveBeenCalledTimes(2))
  })

  it('ACAL280 — verrou 409 (devis accepté) : le motif serveur tel quel, aucune relecture', async () => {
    enregistrerSectionLayout.mockRejectedValue({ response: { status: 409, data: { roof_layout: ['Ce devis est accepté : révisez-le (V2) pour modifier sa conception.'] } } })
    rendre()
    await screen.findByTestId('cal-horizon')
    ajouterUnTour()
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    expect(await screen.findByText(/révisez-le \(V2\)/)).toBeInTheDocument()
    expect(screen.queryByText(/n’a pas pu être enregistré/)).toBeNull()
    expect(layout).toHaveBeenCalledTimes(1)
  })

  it('retirer un point le fait disparaître de la liste', async () => {
    rendre()
    await screen.findByTestId('cal-horizon')
    fireEvent.change(screen.getByLabelText(/Azimut/), { target: { value: '90' } })
    fireEvent.change(screen.getByLabelText(/Hauteur angulaire/), { target: { value: '20' } })
    fireEvent.click(screen.getByText('Ajouter le point'))
    expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(1)
    fireEvent.click(screen.getByLabelText(/Retirer le point/))
    expect(screen.getByText('Aucun point saisi.')).toBeInTheDocument()
  })

  it('RELIT un profil déjà enregistré et affiche sa hauteur maximale', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: {
          pin: { lat: 33.5731, lng: -7.5 },
          horizonProfile: {
            source: 'saisie',
            points: [{ azimuthDeg: 0, heightDeg: 5 }, { azimuthDeg: 180, heightDeg: 25 }],
            hauteurMaxDeg: 25,
          },
        },
      },
    })
    rendre()
    await screen.findByTestId('cal-horizon')
    await waitFor(() => expect(screen.getByTestId('cal-horizon-hauteur-max')).toHaveTextContent('25,0°'))
    expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(2)
  })

  it('champs libres de saisie (jamais de snap)', async () => {
    rendre()
    await screen.findByTestId('cal-horizon')
    expect(screen.getByLabelText(/Azimut/)).toHaveAttribute('step', 'any')
    expect(screen.getByLabelText(/Hauteur angulaire/)).toHaveAttribute('step', 'any')
  })
})

/* ── 3. ACAL124 — tour complet exigé, provenance requalifiée ─────────────── */

/** Un profil PVGIS de 9 directions, tel que le document l'a enregistré. */
const PROFIL_PVGIS_9 = {
  source: 'pvgis',
  points: Array.from({ length: 9 }, (_, rang) => ({ azimuthDeg: rang * 40, heightDeg: 2 + rang / 2 })),
  hauteurMaxDeg: 6,
}

describe('ACAL517 — la provenance « relevé téléphone » de l’onglet Horizon', () => {
  const RELEVE = { mode: 'telephone', date: '2026-11-21', precisionDeg: 5 }
  const profilReleve = () => ({ ...PROFIL_PVGIS_9, source: 'saisie', releve: RELEVE })
  const ouvrir = async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { pin: { lat: 33.5731, lng: -7.5898 }, horizonProfile: profilReleve() }, empreinte_document: 'E0' },
    })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(9))
  }

  it('enregistrer sans geste garde `releve`', async () => {
    await ouvrir()
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1].valeur.releve).toEqual(RELEVE)
  })

  it('ajouter un point efface `releve`', async () => {
    await ouvrir()
    ajouter(350, 4)
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect('releve' in enregistrerSectionLayout.mock.calls[0][1].valeur).toBe(false)
  })

  it('retirer un point efface `releve`', async () => {
    await ouvrir()
    fireEvent.click(screen.getAllByLabelText(/Retirer le point/)[0])
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect('releve' in enregistrerSectionLayout.mock.calls[0][1].valeur).toBe(false)
  })
})

describe('ACAL124 — onglet Horizon : tour complet et provenance', () => {
  it('retirer un point d’un profil PVGIS l’enregistre en saisie', async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { pin: { lat: 33.5731, lng: -7.5898 }, horizonProfile: PROFIL_PVGIS_9 }, empreinte_document: 'E0' },
    })
    rendre()
    await screen.findByTestId('cal-horizon')
    await waitFor(() => expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(9))
    fireEvent.click(screen.getAllByLabelText(/Retirer le point/)[0])
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const { valeur } = enregistrerSectionLayout.mock.calls[0][1]
    expect(valeur.points).toHaveLength(8)
    expect(valeur.source).toBe('saisie')
  })

  it('ajouter un point à un profil PVGIS l’enregistre aussi en saisie', async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { horizonProfile: PROFIL_PVGIS_9 }, empreinte_document: 'E0' },
    })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(9))
    ajouter(350, 4)
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1].valeur.source).toBe('saisie')
  })

  it('moins de 8 directions : Enregistrer désactivé et message nommé', async () => {
    rendre()
    await screen.findByTestId('cal-horizon')
    ajouter(0, 5)
    ajouter(120, 5)
    ajouter(240, 5)
    const bouton = screen.getByText('Enregistrer le profil')
    expect(bouton).toBeDisabled()
    expect(screen.getByText(/Le calcul exige un tour complet : au moins 8 directions/)).toBeInTheDocument()
    fireEvent.click(bouton)
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
    // Deux relevés au même azimut ne comptent qu'UNE direction.
    for (const az of [60, 180, 300, 300]) ajouter(az, 6)
    expect(screen.getByText('Enregistrer le profil')).toBeDisabled()
    ajouter(30, 6) // 7 directions distinctes
    expect(screen.getByText('Enregistrer le profil')).toBeDisabled()
    ajouter(90, 6) // 8 : le tour est complet
    expect(screen.getByText('Enregistrer le profil')).not.toBeDisabled()
    expect(screen.queryByText(/Le calcul exige un tour complet/)).toBeNull()
  })

  it('aller-retour sans geste : horizonProfile identique', async () => {
    // 1. Enregistrer un tour complet.
    rendre()
    await screen.findByTestId('cal-horizon')
    ajouterUnTour()
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const premier = enregistrerSectionLayout.mock.calls[0][1].valeur
    cleanup()

    // 2. Rouvrir l'onglet sur ce que le serveur a stocké, enregistrer sans toucher.
    layout.mockResolvedValue({
      data: { roof_layout: { horizonProfile: JSON.parse(JSON.stringify(premier)) }, empreinte_document: 'E1' },
    })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(8))
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(2))
    const second = enregistrerSectionLayout.mock.calls[1][1].valeur
    expect(JSON.stringify(second)).toBe(JSON.stringify(premier))

    // 3. Même aller-retour pour un profil PVGIS intact : la source reste « pvgis ».
    cleanup()
    layout.mockResolvedValue({
      data: { roof_layout: { horizonProfile: PROFIL_PVGIS_9 }, empreinte_document: 'E2' },
    })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(9))
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(3))
    const troisieme = enregistrerSectionLayout.mock.calls[2][1].valeur
    expect(troisieme.source).toBe('pvgis')
    expect(troisieme.points).toEqual(PROFIL_PVGIS_9.points)
  })
})

describe('CAL92 — bouton « Récupérer depuis PVGIS »', () => {
  it('remplit le profil depuis l’exemple de contrat et affiche sa source', async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { pin: { lat: 33.5731, lng: -7.5898 } } },
    })
    horizon.mockResolvedValue(reponseContrat('calepinage', CONTRAT))
    rendre()
    await screen.findByTestId('cal-horizon')

    fireEvent.click(screen.getByText('Récupérer depuis PVGIS'))
    await waitFor(() => expect(horizon).toHaveBeenCalledWith(7))

    const exemple = exempleContrat('calepinage', CONTRAT)
    await waitFor(() =>
      expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(exemple.points.length))
    expect(screen.getByText(/Profil PVGIS récupéré/)).toBeInTheDocument()
  })

  it('sans épingle posée, le serveur rend `points: []` et le dit — rien n’est ajouté', async () => {
    horizon.mockResolvedValue(reponseContrat('calepinage', CONTRAT, 'exemple_vide'))
    rendre()
    await screen.findByTestId('cal-horizon')

    fireEvent.click(screen.getByText('Récupérer depuis PVGIS'))
    await waitFor(() => expect(horizon).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Aucun point saisi.')).toBeInTheDocument()
    expect(screen.getByText(
      /Aucune épingle n'est posée sur ce calepinage/,
    )).toBeInTheDocument()
  })

  it('la saisie manuelle reste possible après un appel PVGIS', async () => {
    horizon.mockResolvedValue(reponseContrat('calepinage', CONTRAT, 'exemple_vide'))
    rendre()
    await screen.findByTestId('cal-horizon')
    fireEvent.click(screen.getByText('Récupérer depuis PVGIS'))
    await waitFor(() => expect(horizon).toHaveBeenCalledTimes(1))

    fireEvent.change(screen.getByLabelText(/Azimut/), { target: { value: '90' } })
    fireEvent.change(screen.getByLabelText(/Hauteur angulaire/), { target: { value: '20' } })
    fireEvent.click(screen.getByText('Ajouter le point'))
    expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(1)
  })
})

describe('ACAL518 — « Relever au téléphone » (faux capteur)', () => {
  afterEach(() => { window.DeviceOrientationEvent = undefined })
  const ouvrir = async () => {
    window.DeviceOrientationEvent = function Evt() {}
    capteurs.demarrerCapteurs.mockResolvedValue({ ok: true })
    rendre()
    await screen.findByTestId('cal-horizon')
    fireEvent.click(await screen.findByTestId('horizon-tel-demarrer'))
    return screen.findByTestId('horizon-tel-visees')
  }

  it('sans capteur : le bloc est absent', async () => {
    window.DeviceOrientationEvent = undefined
    rendre()
    await screen.findByTestId('cal-horizon')
    expect(screen.queryByTestId('horizon-tel')).toBeNull()
  })

  it('sans précision déclarée : le bouton de visée est désactivé et le dit', async () => {
    await ouvrir()
    expect(screen.getByTestId('horizon-tel-viser')).toBeDisabled()
    expect(screen.getByTestId('horizon-tel-sans-precision')).toHaveTextContent('Déclarez la précision')
  })

  // La date du relevé est celle du jour au fuseau de la société (Africa/Casablanca, UTC+1 en décembre), pas la date
  // UTC : horloge figée à 23:30 UTC (déjà le lendemain à Casablanca) et à midi UTC. Seul `Date` est figé, les
  // minuteries de testing-library restent réelles.
  it.each([
    ['23:30 UTC', '2026-12-18T23:30:00Z', null],
    ['midi UTC', '2026-12-18T12:00:00Z', '2026-12-18'],
  ])('10 visées (%s) : 10 points, relevé téléphone avec la précision déclarée, écrit à l’enregistrement', async (_n, instant, jourFige) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))
    // À 23:30 UTC le jour de Casablanca dépend des données de fuseau de la machine (UTC+1 ici, UTC+0 sur la CI) :
    // l'attendu est alors le jour que rend la fonction de la maison, jamais un jour écrit en dur.
    const jour = jourFige ?? todayLocalIso()
    onTestFinished(() => { vi.useRealTimers() })
    await ouvrir()
    fireEvent.change(screen.getByTestId('horizon-tel-precision'), { target: { value: '10' } })
    for (let i = 0; i < 10; i += 1) {
      capteurs.lireVisee.mockReturnValue({ azimutDeg: i * 36, hauteurDeg: 4 + i })
      fireEvent.click(screen.getByTestId('horizon-tel-viser'))
    }
    expect(screen.getByTestId('cal-horizon-points').children).toHaveLength(10)
    expect(screen.getByTestId('horizon-tel-compte')).toHaveTextContent('Visée 10 sur 8 minimum')
    fireEvent.click(screen.getByText('Enregistrer le profil'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const valeur = enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(valeur.points).toHaveLength(10)
    expect(valeur.releve).toEqual({ mode: 'telephone', date: jour, precisionDeg: 10 })
  })

  it('un trou dans le tour est nommé avant l’enregistrement', async () => {
    await ouvrir()
    fireEvent.change(screen.getByTestId('horizon-tel-precision'), { target: { value: '10' } })
    for (const az of [0, 20, 40, 60, 80, 100]) {
      capteurs.lireVisee.mockReturnValue({ azimutDeg: az, hauteurDeg: 5 })
      fireEvent.click(screen.getByTestId('horizon-tel-viser'))
    }
    expect(screen.getByTestId('horizon-tel-compte')).toHaveTextContent('il manque une visée vers 230°')
  })
})

describe('CAL93 — l’écran est ATTEIGNABLE', () => {
  it('le module déclare la route `/calepinage/:id/horizon` avec ses rôles', async () => {
    const { default: config } = await import('../module.config.jsx')
    const route = config.routes.find((r) => r.path === '/calepinage/:id/horizon')
    expect(route, 'route horizon absente du module').toBeTruthy()
    expect(Array.isArray(route.roles) && route.roles.length > 0).toBe(true)
  })
})
