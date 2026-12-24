/* Nouveau fichier car : `ResumeAtelier.jsx` n'avait aucun module de test (seul `e2eHooks.test.mjs` cite son hook).
   R5B-N2 (rejeu du 26/11) — la feuille « Avancé » résumait « 5 panneaux · 3,55 kWc · — » (le pan de toit seul) pendant que la
   barre disait « 49 panneaux · 34,79 kWc » (toit + champ au sol + ombrière) : un seul compte pour tout le calepinage. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

let resultatServi = null
let p50Servi = null
let sceneModifiee = false
vi.mock('./simulationFraiche', () => ({
  useSimulationEtDuree: () => ({ p50: p50Servi, resultat: resultatServi }),
  usePoseModifiee: () => sceneModifiee,
}))

const { default: ResumeAtelier } = await import('./ResumeAtelier')

afterEach(() => { cleanup(); vi.useRealTimers(); resultatServi = null; p50Servi = null; sceneModifiee = false })

const DOCUMENT = {
  result: { panels: 5, kwc: 3.55 },
  zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 5, kwc: 3.55 } }],
  poseSurfaces: [
    { kind: 'sol', id: 's1', moduleWc: 710, engine: { modules: 28 } },
    { kind: 'ombriere', id: 'o1', moduleWc: 710, engine: { modules: 16 } },
  ],
}

describe('ResumeAtelier — un seul compte pour tout le calepinage (R5B-N2)', () => {
  it('toit 5 + sol 28 + ombrière 16 : « 49 panneaux · 34,79 kWc », jamais le pan seul', () => {
    render(<ResumeAtelier calepinageId={2} lireLayout={() => DOCUMENT} />)
    expect(screen.getByTestId('cal-resume-panneaux')).toHaveTextContent('49 panneaux')
    expect(screen.getByTestId('cal-resume-kwc').textContent.replace(/\s/g, ' ')).toBe('34,79 kWc (estimation)')
  })

  it('P90-7 — une seule puissance : le kWc SERVI (celui de l’en-tête) passe devant le compte du document', () => {
    // Document : 7 × 715 + 5 × 720 (module lu par défaut sur un pan sans `moduleId`) = 8,61 ; servi : 12 × 715 = 8,58.
    const document861 = { zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc: 8.605 } }] }
    const kwc = () => screen.getByTestId('cal-resume-kwc').textContent.replace(/\s/g, ' ')
    resultatServi = { pose: { total_modules: 12, kwc: 8.58 } }
    render(<ResumeAtelier calepinageId={2} lireLayout={() => document861} />)
    expect(kwc()).toBe('8,58 kWc')
    cleanup()
    // La pose a bougé depuis (autre compte) : le chiffre servi ne la décrit plus, le document reste.
    resultatServi = { pose: { total_modules: 11, kwc: 7.87 } }
    render(<ResumeAtelier calepinageId={2} lireLayout={() => document861} />)
    expect(kwc()).toBe('8,61 kWc (non enregistré)')
  })

  it('UN-CHIFFRE-FORMAT — scène modifiée après la lecture (plus de résultat servi) : le kWc recalculé se dit « non enregistré »', () => {
    const pan = { zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc: 8.58 } }] }
    const moins = { zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 11, kwc: 7.87 } }] }
    const kwc = () => screen.getByTestId('cal-resume-kwc').textContent.replace(/\s/g, ' ')
    let courant = pan
    const lire = () => courant
    resultatServi = { pose: { total_modules: 12, kwc: 8.58 } }
    vi.useFakeTimers()
    const vue = render(<ResumeAtelier calepinageId={2} lireLayout={lire} />)
    expect(kwc()).toBe('8,58 kWc')
    courant = moins
    sceneModifiee = true
    resultatServi = null // la lecture réelle ne sert plus de résultat tant que la scène diffère
    act(() => { vi.advanceTimersByTime(1100) })
    vue.rerender(<ResumeAtelier calepinageId={2} lireLayout={lire} />)
    expect(kwc()).toBe('7,87 kWc (non enregistré)')
  })

  it('UN-CHIFFRE-FORMAT — ouvert sur une scène déjà modifiée : « non enregistré » ; jamais sans scène modifiée ni pose lue', () => {
    const kwc = () => screen.getByTestId('cal-resume-kwc').textContent.replace(/\s/g, ' ')
    render(<ResumeAtelier calepinageId={2} lireLayout={() => DOCUMENT} />)
    expect(kwc()).toBe('34,79 kWc (estimation)')
    cleanup()
    sceneModifiee = true
    render(<ResumeAtelier calepinageId={2} lireLayout={() => DOCUMENT} />)
    expect(kwc()).toBe('34,79 kWc (non enregistré)')
  })

  it('UN-CHIFFRE-FORMAT — même compte, autre module, non enregistré : « non enregistré », comme l’en-tête', () => {
    const avec = (kwc) => ({ zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc } }] })
    const kwc = () => screen.getByTestId('cal-resume-kwc').textContent.replace(/\s/g, ' ')
    let courant = avec(8.64)
    const lire = () => courant
    resultatServi = { pose: { total_modules: 12, kwc: 8.64 } }
    vi.useFakeTimers()
    const vue = render(<ResumeAtelier calepinageId={2} lireLayout={lire} />)
    expect(kwc()).toBe('8,64 kWc')
    sceneModifiee = true
    resultatServi = null
    vue.rerender(<ResumeAtelier calepinageId={2} lireLayout={lire} />)
    expect(kwc()).toBe('8,64 kWc') // scène modifiée, même puissance : rien à signaler (l'en-tête non plus)
    courant = avec(6.96)
    act(() => { vi.advanceTimersByTime(1100) })
    expect(kwc()).toBe('6,96 kWc (non enregistré)')
  })

  it('UN-CHIFFRE-FORMAT — résultat pas encore lu ou illisible : le kWc du document se dit « estimation »', () => {
    const pan = { zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc: 8.605 } }] }
    const kwc = () => screen.getByTestId('cal-resume-kwc').textContent.replace(/\s/g, ' ')
    const vue = render(<ResumeAtelier calepinageId={2} lireLayout={() => pan} />)
    expect(kwc()).toBe('8,61 kWc (estimation)')
    resultatServi = { pose: { total_modules: 12, kwc: 8.58 } }
    vue.rerender(<ResumeAtelier calepinageId={2} lireLayout={() => pan} />)
    expect(kwc()).toBe('8,58 kWc')
  })

  it('P95-11 — un P50 servi à 0 : « Production non calculée », jamais « P50 0 kWh »', () => {
    p50Servi = 0
    render(<ResumeAtelier calepinageId={2} lireLayout={() => DOCUMENT} />)
    expect(screen.getByTestId('cal-resume-production')).toHaveTextContent('Production non calculée')
    expect(screen.getByTestId('cal-resume-atelier')).not.toHaveTextContent('P50 0')
  })

  it('aucune pose comptée sur le document : le `result` servi, comme avant', () => {
    render(<ResumeAtelier calepinageId={2} lireLayout={() => ({ result: { panels: 5, kwc: 3.55 } })} />)
    expect(screen.getByTestId('cal-resume-panneaux')).toHaveTextContent('5 panneaux')
  })
})

/* Lot 53 (ACAL1347, suite) — le résumé relisait `serializeLayout` CHAQUE seconde, au repos comme pendant un glissé (111-150 ms
   à 500 modules) : il suit maintenant LA garde du relevé de l'atelier (`gardeReleve.js`), et reste à jour après un geste.
   Mutant dit : garde retirée du minuteur (relecture à chaque tic) ⇒ « repos » et « glissé » rouges. */
describe('ResumeAtelier — sur la garde du relevé (lot 53)', () => {
  const pan = (n) => ({ zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: n, kwc: n * 0.5 } }] })
  const avancer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const monter = () => {
    let courant = pan(5)
    const lireLayout = vi.fn(() => courant)
    render(<ResumeAtelier calepinageId={2} lireLayout={lireLayout} />)
    return { lireLayout, changer: (n) => { courant = n == null ? null : pan(n) } }
  }

  it('au repos, une fois la scène relevée : aucune lecture pendant 10 s', async () => {
    vi.useFakeTimers()
    const { lireLayout } = monter()
    await avancer(1100)
    lireLayout.mockClear()
    await avancer(10000)
    expect(lireLayout).not.toHaveBeenCalled()
  })

  it('pendant un glissé : aucune lecture ; relâché : le résumé dit la nouvelle pose', async () => {
    vi.useFakeTimers()
    const { lireLayout, changer } = monter()
    await avancer(1100)
    fireEvent.pointerDown(document.body)
    fireEvent.pointerMove(document.body, { buttons: 1 })
    lireLayout.mockClear()
    changer(9)
    await avancer(5000)
    expect(lireLayout).not.toHaveBeenCalled()
    expect(screen.getByTestId('cal-resume-panneaux')).toHaveTextContent('5 panneaux')
    fireEvent.pointerUp(document.body)
    await avancer(1100)
    expect(screen.getByTestId('cal-resume-panneaux')).toHaveTextContent('9 panneaux')
  })

  it("glissé qui ôte le focus d'un champ (blur d'un élément, pas de la fenêtre) : toujours aucune lecture", async () => {
    vi.useFakeTimers()
    const { lireLayout, changer } = monter()
    await avancer(1100)
    const champ = document.createElement('input')
    document.body.appendChild(champ)
    fireEvent.pointerDown(document.body)
    fireEvent.blur(champ) // mesuré au navigateur (run 3) : le glissé de la carte ôte le focus d'un champ
    fireEvent.pointerMove(document.body, { buttons: 1 })
    lireLayout.mockClear()
    changer(9)
    await avancer(5000)
    expect(lireLayout).not.toHaveBeenCalled()
    fireEvent.blur(window) // la fenêtre perd le focus : le glissé est relâché, la pose relue
    await avancer(1100)
    expect(screen.getByTestId('cal-resume-panneaux')).toHaveTextContent('9 panneaux')
    champ.remove()
  })

  it('scène pas encore hydratée (aucun document) : relue au tic suivant, sans attendre un geste', async () => {
    vi.useFakeTimers()
    const { changer } = monter()
    changer(null)
    await avancer(1100) // tic sans document : rien de relevé
    changer(7) // la scène s'hydrate, sans aucun geste
    await avancer(1100)
    expect(screen.getByTestId('cal-resume-panneaux')).toHaveTextContent('7 panneaux')
  })
})
