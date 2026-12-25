import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor, cleanup, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* Revue chantier 26/10/2026 — suivi AUTOMATIQUE pendant la session
   d'intervention (en route / sur site), jamais caché (loi 09-08 / CNDP
   17-2014). Remplace l'interrupteur NTMOB9 (OFF par défaut). Vérifie :
   (1) rien hors session ouverte ; (2) avec `gps_consentement: 'actif'`,
   `watchPosition` démarre SEUL et la puce discrète « Suivi actif » s'affiche
   (fondateur 27/10/2026 — plus de gros bandeau ; refus de l'appareil ⇒ puce
   orange « Suivi interrompu ») ; (3) haute
   précision seulement sur site ; (4) `'a_accepter'` ⇒ carte de la notice,
   aucun suivi, et « J'ai lu et j'accepte » appelle `accepterConsentementGps`
   puis démarre le suivi ; (5) `'absent'` ⇒ ligne discrète ; (6) un 403 coupe
   le suivi ; (7) hors ligne ⇒ tampon puis lot au retour du réseau ; (8)
   « Mes positions du jour » se charge à l'ouverture du volet. La notice vient
   du contrat committé (PACT10), jamais d'une charge utile inventée. */

const pingPosition = vi.fn()
const pingPositionsBatch = vi.fn()
const getMonConsentementGps = vi.fn()
const accepterConsentementGps = vi.fn()
const getMesPositions = vi.fn()

vi.mock('../../api/installationsApi', () => ({
  default: {
    pingPosition: (...a) => pingPosition(...a),
    pingPositionsBatch: (...a) => pingPositionsBatch(...a),
    getMonConsentementGps: (...a) => getMonConsentementGps(...a),
    accepterConsentementGps: (...a) => accepterConsentementGps(...a),
    getMesPositions: (...a) => getMesPositions(...a),
  },
}))

import GpsTrackingToggle, { MesPositionsDuJour, viderTamponsGpsEnAttente } from './GpsTrackingToggle'

const watchPosition = vi.fn()
const clearWatch = vi.fn()
let enLigne = true
let compte = 5
const lireCompte = () => compte

const interv = (extra) => ({
  id: 7, statut: 'en_route', installation_reference: 'CH-2026-007',
  gps_consentement: 'actif', ...extra,
})

const position = { coords: { latitude: 33.5, longitude: -7.6, accuracy: 12 }, timestamp: 1767225600000 }

beforeEach(() => {
  for (const f of [pingPosition, pingPositionsBatch, getMonConsentementGps,
    accepterConsentementGps, getMesPositions, watchPosition, clearWatch]) f.mockReset()
  enLigne = true
  compte = 5
  window.localStorage.clear()
  getMonConsentementGps.mockResolvedValue(reponseContrat('installations', 'gps_mon_consentement'))
  vi.stubGlobal('navigator', {
    get onLine() { return enLigne },
    geolocation: { watchPosition, clearWatch },
  })
})

afterEach(() => {
  // Démonte AVANT de retirer le mock `navigator.geolocation` : le nettoyage
  // de l'effet (`clearWatch`) doit encore trouver le mock en place.
  cleanup()
  vi.unstubAllGlobals()
})

describe('GpsTrackingToggle — suivi automatique (revue chantier 26/10/2026)', () => {
  it("n'affiche rien et ne suit pas hors session d'intervention ouverte", () => {
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv({ statut: 'prete' })} />)
    expect(screen.queryByTestId('gps-tracking-toggle')).not.toBeInTheDocument()
    expect(watchPosition).not.toHaveBeenCalled()
  })

  it("avec un consentement actif, démarre seul et affiche la puce discrète « Suivi actif »", async () => {
    watchPosition.mockImplementation((success) => { success(position); return 42 })
    pingPosition.mockResolvedValue({ data: {} })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)

    expect(watchPosition).toHaveBeenCalledTimes(1)
    expect(watchPosition.mock.calls[0][2]).toEqual(
      expect.objectContaining({ enableHighAccuracy: false }))
    // Fondateur 27/10/2026 — puce discrète au lieu du gros bandeau, jamais cachée.
    const puce = screen.getByTestId('gps-suivi-puce')
    expect(puce.textContent).toContain('Suivi actif')
    expect(puce.getAttribute('title')).toContain('intervention CH-2026-007')
    expect(puce.querySelector('.bg-success')).not.toBeNull()
    // lot 2 (fid-tel) — texte du téléphone à 13 px à la source (plus de surcharge CSS).
    expect(puce).toHaveClass('text-[13px]')
    expect(screen.queryByText(/Position partagée avec votre responsable/)).not.toBeInTheDocument()
    // Aucun interrupteur : le technicien n'a rien à faire.
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    await waitFor(() => expect(pingPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: 33.5, lng: -7.6, intervention: 7,
        captured_at: new Date(position.timestamp).toISOString(),
      })))
  })

  it('haute précision seulement sur site', () => {
    watchPosition.mockReturnValue(1)
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv({ statut: 'sur_site' })} />)
    expect(watchPosition.mock.calls[0][2]).toEqual(
      expect.objectContaining({ enableHighAccuracy: true }))
  })

  it("« Pourquoi ? » ouvre la notice servie par le serveur dans une fenêtre", async () => {
    const user = userEvent.setup()
    watchPosition.mockReturnValue(1)
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    await user.click(screen.getByRole('button', { name: /Pourquoi/ }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    const notice = await screen.findByTestId('gps-notice')
    expect(notice.textContent).toContain('non encore déclaré')
    expect(notice.textContent).toContain('30 jours')
  })

  it("appareil qui refuse la géolocalisation : puce orange « Suivi interrompu », aucun ping", () => {
    watchPosition.mockImplementation((_ok, echec) => { echec({ code: 1 }); return 8 })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    const puce = screen.getByTestId('gps-suivi-puce')
    expect(puce.textContent).toContain('Suivi interrompu — autorisez la géolocalisation')
    expect(puce.className).toContain('text-warning')
    expect(puce.querySelector('.bg-warning')).not.toBeNull()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(pingPosition).not.toHaveBeenCalled()
  })

  it("consentement à accepter : carte de la notice, aucun suivi, puis accord ⇒ suivi", async () => {
    const user = userEvent.setup()
    watchPosition.mockReturnValue(5)
    accepterConsentementGps.mockResolvedValue({ data: {} })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv({ gps_consentement: 'a_accepter' })} />)

    expect(await screen.findByTestId('gps-carte-accord')).toBeInTheDocument()
    expect(await screen.findByTestId('gps-notice')).toBeInTheDocument()
    expect(watchPosition).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /J'ai lu et j'accepte/ }))
    expect(accepterConsentementGps).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('gps-tracking-toggle')).toBeInTheDocument()
  })

  it("consentement absent : ligne discrète, aucun suivi", () => {
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv({ gps_consentement: 'absent' })} />)
    expect(screen.getByTestId('gps-non-active').textContent)
      .toContain('Suivi de position non activé pour vous')
    expect(watchPosition).not.toHaveBeenCalled()
  })

  it('un 403 serveur coupe le suivi (clearWatch) et le dit', async () => {
    watchPosition.mockImplementation((success) => { success(position); return 42 })
    pingPosition.mockRejectedValue({ response: { status: 403 } })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    await waitFor(() => expect(clearWatch).toHaveBeenCalledWith(42))
    expect(await screen.findByText(/refusé par le serveur/)).toBeInTheDocument()
  })

  it('hors ligne : garde la position puis l\'envoie en lot au retour du réseau', async () => {
    enLigne = false
    let rappel
    watchPosition.mockImplementation((success) => { rappel = success; return 3 })
    pingPositionsBatch.mockResolvedValue({ data: { enregistrees: 1, doublons: 0 } })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)

    act(() => { rappel(position) })
    expect(pingPosition).not.toHaveBeenCalled()

    enLigne = true
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(pingPositionsBatch).toHaveBeenCalledWith(7, [
      expect.objectContaining({ lat: 33.5, lng: -7.6, captured_at: expect.any(String) }),
    ]))
  })

  it('F2 : le tampon hors-ligne part AVANT le relevé live suivant', async () => {
    enLigne = false
    let rappel
    watchPosition.mockImplementation((success) => { rappel = success; return 3 })
    pingPositionsBatch.mockResolvedValue({ data: { enregistrees: 1, doublons: 0 } })
    pingPosition.mockResolvedValue({ data: {} })
    const now = vi.spyOn(Date, 'now').mockReturnValue(1767225600000)
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)

    act(() => { rappel(position) })
    expect(window.localStorage.getItem('gps-tampon-5-7')).not.toBeNull()

    enLigne = true
    now.mockReturnValue(1767225600000 + 61 * 1000) // throttle 60 s passé
    act(() => { rappel({ ...position, timestamp: 1767225661000 }) })
    await waitFor(() => expect(pingPosition).toHaveBeenCalledTimes(1))
    expect(pingPositionsBatch).toHaveBeenCalledTimes(1)
    expect(pingPositionsBatch.mock.invocationCallOrder[0])
      .toBeLessThan(pingPosition.mock.invocationCallOrder[0])
    expect(window.localStorage.getItem('gps-tampon-5-7')).toBeNull()
    now.mockRestore()
  })

  it('F3 : reprend au montage le tampon laissé dans localStorage et l\'envoie', async () => {
    const garde = [{ lat: 33.5, lng: -7.6, accuracy_m: 9, captured_at: '2026-10-26T09:00:00.000Z' }]
    window.localStorage.setItem('gps-tampon-5-7', JSON.stringify(garde))
    watchPosition.mockReturnValue(1)
    pingPositionsBatch.mockResolvedValue({ data: { enregistrees: 1, doublons: 0 } })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    await waitFor(() => expect(pingPositionsBatch).toHaveBeenCalledWith(7, garde))
    await waitFor(() => expect(window.localStorage.getItem('gps-tampon-5-7')).toBeNull())
  })

  it('F3 : session fermée hors ligne ⇒ le tampon survit au démontage puis part depuis « Ma journée »', async () => {
    enLigne = false
    let rappel
    watchPosition.mockImplementation((success) => { rappel = success; return 3 })
    pingPositionsBatch.mockResolvedValue({ data: { enregistrees: 1, doublons: 0 } })
    const { unmount } = render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    act(() => { rappel(position) })
    unmount()
    expect(pingPositionsBatch).not.toHaveBeenCalled()
    expect(JSON.parse(window.localStorage.getItem('gps-tampon-5-7'))).toHaveLength(1)

    enLigne = true
    await viderTamponsGpsEnAttente(null, lireCompte)
    expect(pingPositionsBatch).toHaveBeenCalledWith(7, [
      expect.objectContaining({ lat: 33.5, lng: -7.6 }),
    ])
    expect(window.localStorage.getItem('gps-tampon-5-7')).toBeNull()
  })

  it('ACHT1521 — journée finie : suivi coupé, aucune position envoyée, la puce le dit ; un nouveau départ le relance', async () => {
    let rappel
    watchPosition.mockImplementation((success) => { rappel = success; return 42 })
    pingPosition.mockResolvedValue({ data: {} })
    const surSite = interv({ statut: 'sur_site' })
    const { rerender } = render(<GpsTrackingToggle lireCompte={lireCompte} intervention={surSite} />)
    expect(watchPosition).toHaveBeenCalledTimes(1)
    expect(rappel).toBeTypeOf('function')

    rerender(<GpsTrackingToggle lireCompte={lireCompte} intervention={surSite} journeeFinie />)
    expect(clearWatch).toHaveBeenCalledWith(42)
    expect(watchPosition).toHaveBeenCalledTimes(1)
    expect(pingPosition).not.toHaveBeenCalled()
    const puce = screen.getByTestId('gps-suivi-puce')
    expect(puce).toHaveTextContent('Suivi arrêté · journée terminée')
    expect(puce).not.toHaveTextContent(/Suivi actif|interrompu/)

    rerender(<GpsTrackingToggle lireCompte={lireCompte} intervention={surSite} />)
    expect(watchPosition).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('gps-suivi-puce')).toHaveTextContent('Suivi actif')
  })

  it('ACHT1521 — journée finie hors ligne : les positions prises AVANT la fin partent au retour du réseau', async () => {
    enLigne = false
    let rappel
    watchPosition.mockImplementation((success) => { rappel = success; return 3 })
    pingPositionsBatch.mockResolvedValue({ data: { enregistrees: 1, doublons: 0 } })
    const { rerender } = render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    act(() => { rappel(position) })
    rerender(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} journeeFinie />)
    enLigne = true
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(pingPositionsBatch).toHaveBeenCalledTimes(1))
    expect(pingPositionsBatch.mock.calls[0][1]).toHaveLength(1)
    expect(pingPosition).not.toHaveBeenCalled()
  })

  // Le serveur dit la fin (`suivi_arrete_le`) : un point pris après elle serait refusé (409), il ne part pas.
  describe('fin servie par le serveur', () => {
    const FIN = '2026-10-26T10:00:00Z'
    const point = (iso) => ({ lat: 1, lng: 1, accuracy_m: 5, captured_at: iso })
    const AVANT = point('2026-10-26T09:59:00.000Z')
    const APRES = point('2026-10-26T10:01:00.000Z')
    beforeEach(() => { pingPositionsBatch.mockReset(); pingPositionsBatch.mockResolvedValue({ data: {} }) })
    it('suivi monté : le tampon d’avant la fin part, celui d’après est jeté', async () => {
      window.localStorage.setItem('gps-tampon-5-7', JSON.stringify([AVANT, APRES]))
      render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv({ suivi_arrete_le: FIN })} journeeFinie />)
      await waitFor(() => expect(pingPositionsBatch).toHaveBeenCalledTimes(1))
      expect(pingPositionsBatch).toHaveBeenCalledWith(7, [AVANT])
      await waitFor(() => expect(window.localStorage.getItem('gps-tampon-5-7')).toBeNull())
      expect(pingPosition).not.toHaveBeenCalled()
    })
    it('suivi démonté : même règle par arrêt, et la fin du technicien pour un arrêt absent de la tournée', async () => {
      window.localStorage.setItem('gps-tampon-5-8', JSON.stringify([AVANT, APRES]))
      window.localStorage.setItem('gps-tampon-5-9', JSON.stringify([APRES]))
      window.localStorage.setItem('gps-tampon-5-10', JSON.stringify([APRES]))
      await viderTamponsGpsEnAttente({
        journee_terminee_le: FIN,
        stops: [{ id: 8, journee_terminee_le: FIN, suivi_arrete_le: null }, { id: 10, journee_terminee_le: null, suivi_arrete_le: null }],
      }, lireCompte)
      expect(pingPositionsBatch.mock.calls).toEqual(expect.arrayContaining([[8, [AVANT]], [10, [APRES]]]))
      expect(pingPositionsBatch).toHaveBeenCalledTimes(2)
      expect(window.localStorage.getItem('gps-tampon-5-9')).toBeNull()
    })
  })

  describe('ACHT1953 — téléphone partagé : chacun ses positions', () => {
    const CLE = 'gps-tampon-5-7'
    const garde = [{ lat: 33.5, lng: -7.6, accuracy_m: 9, captured_at: '2026-10-26T09:00:00.000Z' }]
    beforeEach(() => { watchPosition.mockReturnValue(1); pingPositionsBatch.mockResolvedValue({ data: {} }) })

    it('sous un autre compte rien ne part et rien n’est perdu ; elles partent au retour de leur auteur', async () => {
      window.localStorage.setItem(CLE, JSON.stringify(garde))
      compte = 6
      const { unmount } = render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
      await viderTamponsGpsEnAttente(null, lireCompte)
      unmount()
      expect(pingPositionsBatch).not.toHaveBeenCalled()
      expect(JSON.parse(window.localStorage.getItem(CLE))).toEqual(garde)
      compte = 5
      await viderTamponsGpsEnAttente(null, lireCompte)
      expect(pingPositionsBatch.mock.calls).toEqual([[7, garde]])
      expect(window.localStorage.getItem(CLE)).toBeNull()
    })

    it('déconnexion pendant le suivi : le démontage n’envoie rien sous la session suivante', async () => {
      enLigne = false
      let rappel
      watchPosition.mockImplementation((success) => { rappel = success; return 3 })
      const { unmount } = render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
      act(() => { rappel(position) })
      enLigne = true
      compte = 6
      act(() => { window.dispatchEvent(new Event('online')) })
      unmount()
      expect(pingPositionsBatch).not.toHaveBeenCalled()
      expect(JSON.parse(window.localStorage.getItem(CLE))).toHaveLength(1)
    })

    it('le compte change entre deux lots, ou la session expire : le reste attend son auteur', async () => {
      const trente = Array.from({ length: 30 }, (_, i) => ({ ...garde[0], captured_at: new Date(1767225600000 + i * 60000).toISOString() }))
      window.localStorage.setItem(CLE, JSON.stringify(trente))
      pingPositionsBatch.mockImplementationOnce(async () => { compte = 6; return { data: {} } })
      await viderTamponsGpsEnAttente(null, lireCompte)
      expect(pingPositionsBatch).toHaveBeenCalledTimes(1)
      compte = 5
      pingPositionsBatch.mockRejectedValueOnce({ response: { status: 401 } })
      await viderTamponsGpsEnAttente(null, lireCompte)
      expect(JSON.parse(window.localStorage.getItem(CLE))).toEqual(trente.slice(20))
    })

    it('tampon d’avant, sans auteur connu : jamais envoyé, retiré ; sans compte lu, rien ne bouge', async () => {
      window.localStorage.setItem('gps-tampon-7', JSON.stringify(garde))
      await viderTamponsGpsEnAttente()
      expect(window.localStorage.getItem('gps-tampon-7')).not.toBeNull()
      await viderTamponsGpsEnAttente(null, lireCompte)
      expect(window.localStorage.getItem('gps-tampon-7')).toBeNull()
      expect(pingPositionsBatch).not.toHaveBeenCalled()
    })
  })

  it('démonter arrête watchPosition (clearWatch)', () => {
    watchPosition.mockReturnValue(99)
    const { unmount } = render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    unmount()
    expect(clearWatch).toHaveBeenCalledWith(99)
  })
})

describe('GpsTrackingToggle — puce compacte (téléphone, 390 px)', () => {
  const puceCompacte = (court, entier) => {
    const puce = screen.getByTestId('gps-suivi-puce')
    expect(puce).toHaveClass('flex-nowrap', 'whitespace-nowrap')
    expect(puce).not.toHaveClass('flex-wrap')
    const visible = puce.querySelector('span.truncate')
    expect(visible).toHaveTextContent(court)
    expect(visible).toHaveAttribute('aria-hidden', 'true')
    expect(visible).toHaveClass('min-w-0')
    expect(puce.querySelector('.sr-only').textContent).toContain(entier)
    expect(puce.getAttribute('title')).toContain(entier)
    return puce
  }

  it('actif : « Suivi actif » sur une ligne, libellé entier lu et en infobulle', () => {
    watchPosition.mockReturnValue(1)
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    const puce = puceCompacte('Suivi actif', 'Suivi actif')
    expect(puce.getAttribute('title')).toContain('intervention CH-2026-007')
  })

  it('refusé : texte court, libellé entier, et la marche à suivre en tête du dialogue', async () => {
    const user = userEvent.setup()
    watchPosition.mockImplementation((_ok, echec) => { echec({ code: 1 }); return 8 })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    puceCompacte('GPS à autoriser', 'Suivi interrompu — autorisez la géolocalisation')
    await user.click(screen.getByRole('button', { name: /Pourquoi/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'Autorisez la géolocalisation pour ce site dans les réglages de votre navigateur.')
  })

  it('appareil sans GPS : texte court et libellé entier', () => {
    vi.stubGlobal('navigator', { onLine: true })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    puceCompacte('Pas de GPS',
      'Suivi interrompu — géolocalisation indisponible sur cet appareil')
  })

  it('tour 3 — journée finie : plus de suivi, plus de puce', () => {
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} journeeFinie compact />)
    expect(screen.queryByTestId('gps-suivi-puce')).not.toBeInTheDocument()
    expect(watchPosition).not.toHaveBeenCalled()
  })

  it('tour 3 (J4) — toute la puce est le bouton « Pourquoi ? », 44 px de large au moins', () => {
    watchPosition.mockReturnValue(1)
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    const bouton = within(screen.getByTestId('gps-suivi-puce')).getByRole('button', { name: /Suivi actif.*Pourquoi/ })
    expect(bouton).toHaveClass('min-w-11')
    expect(bouton).toHaveTextContent('Suivi actif')
  })

  it('refus du serveur : la phrase lue ne porte qu’un seul point', async () => {
    watchPosition.mockImplementation((success) => { success(position); return 42 })
    pingPosition.mockRejectedValue({ response: { status: 409 } })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    const lu = () => screen.getByTestId('gps-suivi-puce').querySelector('.sr-only').textContent
    await waitFor(() => expect(lu()).toContain('n\'est plus en cours'))
    expect(lu()).toContain('n\'est plus en cours. Pourquoi ?')
    expect(lu()).not.toContain('..')
  })

  it('erreur serveur : aucune ligne sous la puce, message dans le title et le dialogue', async () => {
    const user = userEvent.setup()
    watchPosition.mockImplementation((success) => { success(position); return 42 })
    pingPosition.mockRejectedValue({ response: { status: 403 } })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    await waitFor(() => expect(clearWatch).toHaveBeenCalledWith(42))
    const puce = puceCompacte('Suivi interrompu', 'Suivi interrompu')
    expect(puce.getAttribute('title')).toMatch(/refusé par le serveur/)
    // Lu par les lecteurs d'écran, sans ligne visible de plus.
    expect(screen.getByText(/refusé par le serveur/)).toHaveClass('sr-only')
    expect(screen.getByTestId('gps-tracking-toggle').children).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /Pourquoi/ }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByText(/refusé par le serveur/)).toHaveAttribute('role', 'status')
  })

  it('position indisponible : jamais « Suivi actif » visible, puis retour dès un relevé', () => {
    let rappel
    let echouer
    watchPosition.mockImplementation((ok, echec) => { rappel = ok; echouer = echec; return 4 })
    pingPosition.mockResolvedValue({ data: {} })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} compact />)
    act(() => { echouer({ code: 2 }) })
    const puce = puceCompacte('Position indisponible', 'Suivi actif')
    expect(puce.getAttribute('title')).toContain('Position momentanément indisponible.')
    expect(puce.querySelector('.sr-only')).toHaveTextContent('Position momentanément indisponible.')
    act(() => { rappel(position) })
    puceCompacte('Suivi actif', 'Suivi actif')
  })

  it('suivi non activé : la ligne tient sur une ligne', () => {
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv({ gps_consentement: 'absent' })} compact />)
    const ligne = screen.getByTestId('gps-non-active')
    expect(ligne).toHaveClass('whitespace-nowrap')
    expect(ligne.querySelector('.truncate'))
      .toHaveTextContent('Suivi GPS non activé')
    expect(ligne.querySelector('.truncate')).toHaveAttribute('title', 'Suivi de position non activé pour vous')
  })

  it('sans « compact », le refus dit toujours le texte entier, sur le rendu actuel', () => {
    watchPosition.mockImplementation((_ok, echec) => { echec({ code: 1 }); return 8 })
    render(<GpsTrackingToggle lireCompte={lireCompte} intervention={interv()} />)
    const puce = screen.getByTestId('gps-suivi-puce')
    expect(puce).toHaveClass('flex-wrap')
    expect(puce).not.toHaveClass('whitespace-nowrap')
    expect(puce.querySelector('.truncate, .sr-only')).toBeNull()
    expect(puce).toHaveTextContent('Suivi interrompu — autorisez la géolocalisation')
    expect(puce).not.toHaveTextContent('GPS à autoriser')
  })
})

describe('MesPositionsDuJour (droit d\'accès)', () => {
  it("ne charge rien tant que le volet est fermé, puis liste mes positions", async () => {
    const user = userEvent.setup()
    getMesPositions.mockResolvedValue({
      data: [{
        id: 1, technicien: 3, technicien_nom: 'ahmed', intervention: 7,
        lat: '33.573150', lng: '-7.589800', accuracy_m: '8.00',
        captured_at: '2026-10-26T09:15:00+01:00', distance_site_km: '0.005',
        hors_perimetre: false,
      }],
    })
    render(<MesPositionsDuJour />)
    expect(getMesPositions).not.toHaveBeenCalled()
    await user.click(screen.getByText('Mes positions du jour'))
    await waitFor(() => expect(getMesPositions).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(/0\.005 km du chantier/)).toBeInTheDocument()
  })

  it('heure du Maroc sur chaque position : UTC+0 en hiver, UTC+1 à l’été 2026', async () => {
    getMesPositions.mockResolvedValue({ data: [
      { id: 1, lat: 33.5, lng: -7.6, captured_at: '2026-12-24T08:12:00Z', distance_site_km: 1 },
      { id: 2, lat: 33.5, lng: -7.6, captured_at: '2026-07-24T08:12:00Z', distance_site_km: 2 },
    ] })
    render(<MesPositionsDuJour />)
    await userEvent.setup().click(screen.getByText('Mes positions du jour'))
    expect(await screen.findByText(/^08:12 — 1 km/)).toBeInTheDocument()
    expect(screen.getByText(/^09:12 — 2 km/)).toBeInTheDocument()
  })

  it('lecture en échec : le volet dit quoi faire, et le rouvrir relit', async () => {
    getMesPositions.mockRejectedValueOnce(new Error('hors ligne')).mockResolvedValue({ data: [] })
    render(<MesPositionsDuJour />)
    const user = userEvent.setup()
    const volet = screen.getByText('Mes positions du jour')
    await user.click(volet)
    expect(await screen.findByText(/Fermez puis rouvrez « Mes positions du jour »/)).toBeInTheDocument()
    await user.click(volet)
    await user.click(volet)
    expect(await screen.findByText(/Aucune position relevée/)).toBeInTheDocument()
    expect(screen.queryByText(/Chargement impossible/)).toBeNull()
  })
})
