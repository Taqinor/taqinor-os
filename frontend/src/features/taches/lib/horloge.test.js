import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { calerHorloge, maintenant } from './horloge'
import { aujourdhuiIso, heureSurJour } from './textes'

/* regles.md §4.11 « Horloge de l'appareil » : l'heure du serveur fait foi, même sur un téléphone mal réglé. */

const regler = (iso) => vi.setSystemTime(new Date(iso))

describe('l\'horloge de Tâches suit le serveur', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
  afterEach(() => { regler('2027-01-04T10:00:00Z'); calerHorloge('2027-01-04T10:00:00+00:00'); vi.useRealTimers() })

  it('téléphone en avance ou en retard d\'un jour : « aujourd\'hui » est le jour du serveur', () => {
    for (const faux of ['2027-01-05T10:00:00Z', '2027-01-03T10:00:00Z', '2019-06-01T00:00:00Z']) {
      regler(faux)
      calerHorloge('2027-01-04T10:00:00+00:00')
      expect(aujourdhuiIso()).toBe('2027-01-04')
      vi.advanceTimersByTime(0)
      vi.setSystemTime(Date.now() + 14 * 3600 * 1000) // l'écran reste ouvert : minuit passe au bon moment
      expect(aujourdhuiIso()).toBe('2027-01-05')
    }
  })

  it('fuseaux périmés sur l\'appareil (le Maroc encore à UTC+1) : l\'heure murale du serveur l\'emporte', () => {
    // mi-juin 2026 joue l'appareil périmé : il croit Casablanca à UTC+1, le serveur dit UTC+0
    regler('2026-06-15T23:30:00Z')
    expect(aujourdhuiIso()).toBe('2026-06-16')
    calerHorloge('2026-06-15T23:30:00+00:00')
    expect(aujourdhuiIso()).toBe('2026-06-15')
  })

  it('une heure déjà passée se juge à l\'heure du serveur', () => {
    regler('2027-01-04T18:00:00Z')
    calerHorloge('2027-01-04T10:00:00+00:00')
    expect(heureSurJour('15:00', '2027-01-04', '2027-01-03', '2027-01-04')).toBe('15:00')
  })

  it('quelques secondes de réponse ne décalent rien ; une valeur illisible non plus', () => {
    regler('2027-01-04T10:00:30Z')
    for (const lu of ['2027-01-04T10:00:00+00:00', undefined, 'hier', 12]) {
      calerHorloge(lu)
      expect(maintenant().toISOString()).toBe('2027-01-04T10:00:30.000Z')
    }
  })
})
