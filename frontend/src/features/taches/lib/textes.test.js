import { describe, expect, it } from 'vitest'

import { phraseRappel,
  accord, aujourdhuiIso, duree, echeanceTexte, ecartJours, heure, heureDite, jourCourt, jourLong, jourNomme,
} from './textes'

/* TCH46 — formats de texte de l'app Tâches : « jour », « heure », « durée », accords. Les sorties
   attendues viennent de `reference/textes.md` « Conventions d'écriture » (écrites ici à la main,
   jour de référence : mardi 17 novembre 2026). Le JUMEAU Python (`moteur/gabarits.py`, TCH30) doit
   donner les mêmes sorties sur les mêmes dates : à rejouer côté serveur quand TCH30 sera sur `main`
   (ce fichier n'existe pas encore dans ce lot, la comparaison mot pour mot n'est pas faite ici). */

const AUJOURDHUI = '2026-11-17'

// 10 dates : [date, attendu de jourCourt]
const DIX_DATES = [
  ['2026-11-17', "aujourd'hui"],
  ['2026-11-18', 'demain'],
  ['2026-11-19', 'jeu. 19'],
  ['2026-11-23', 'lun. 23'],
  ['2026-11-30', 'lun. 30'], // 13 jours : dans la fenêtre
  ['2026-12-01', 'mar. 1 déc.'], // 14 jours : au-delà
  ['2026-12-25', 'ven. 25 déc.'],
  ['2026-11-16', 'lun. 16 nov.'], // hier : passé, la même forme que « mar. 1 déc. »
  ['2026-11-12', 'jeu. 12 nov.'],
  ['2027-01-04', '04/01/2027'], // autre année
]

describe('TCH46 — jours', () => {
  it.each(DIX_DATES)('jourCourt(%s) = « %s »', (iso, attendu) => {
    expect(jourCourt(iso, AUJOURDHUI)).toBe(attendu)
  })

  it('jourNomme ne dit jamais « aujourd\'hui » ni « demain » : « Reporter à lun. 23 », « → lun. 23 »', () => {
    expect(jourNomme('2026-11-18', AUJOURDHUI)).toBe('mer. 18')
    expect(jourNomme('2026-11-23', AUJOURDHUI)).toBe('lun. 23')
    expect(jourNomme('2026-12-01', AUJOURDHUI)).toBe('mar. 1 déc.')
  })

  it('jourLong : le jour au-dessus du titre, majuscule initiale', () => {
    expect(jourLong('2026-11-20')).toBe('Vendredi 20 novembre')
    expect(jourLong('2026-11-17')).toBe('Mardi 17 novembre')
    expect(jourLong('2026-12-01')).toBe('Mardi 1 décembre')
  })

  it('ecartJours compte en jours entiers, sans dérive d\'heure d\'été', () => {
    expect(ecartJours('2026-11-19', AUJOURDHUI)).toBe(2)
    expect(ecartJours('2026-11-16', AUJOURDHUI)).toBe(-1)
    expect(ecartJours('2026-03-30', '2026-03-28')).toBe(2)
    expect(ecartJours('pas une date', AUJOURDHUI)).toBeNull()
  })

  it('aujourdhuiIso rend le jour de Casablanca, appareil en UTC', () => {
    const avant = globalThis.process.env.TZ
    // Instants choisis pour valoir avec l'ancienne comme avec la nouvelle tzdata (Maroc à UTC+0 depuis 09/2026)
    const jour = (tz, instant) => { globalThis.process.env.TZ = tz; return aujourdhuiIso(new Date(instant)) }
    try {
      expect(jour('UTC', '2026-06-01T23:30:00Z')).toBe('2026-06-02') // Casablanca UTC+1
      expect(jour('UTC', '2027-02-15T23:30:00Z')).toBe('2027-02-15') // Ramadan : UTC+0
      expect(jour('Pacific/Kiritimati', '2026-12-05T12:00:00Z')).toBe('2026-12-05') // appareil déjà au 6
      expect(jour('America/Los_Angeles', '2026-12-06T03:00:00Z')).toBe('2026-12-06') // appareil encore au 5
      expect(jour('Africa/Casablanca', '2026-06-01T23:30:00Z')).toBe('2026-06-02')
    } finally {
      if (avant === undefined) delete globalThis.process.env.TZ
      else globalThis.process.env.TZ = avant
    }
  })

  it('une date vide ou invalide ne produit aucun texte', () => {
    expect(jourCourt(null, AUJOURDHUI)).toBe('')
    // autour du nouvel an, l'année n'est pas dite à treize jours au plus
    expect(jourCourt('2026-12-31', '2027-01-04')).toBe('jeu. 31 déc.')
    expect(jourCourt('2026-12-21', '2027-01-04')).toBe('21/12/2026')
    expect(jourCourt('2027-01-05', '2026-12-30')).toBe('mar. 5')
    expect(jourCourt('', AUJOURDHUI)).toBe('')
    expect(echeanceTexte(null, AUJOURDHUI)).toBeNull()
  })
})

describe('TCH46 — heures et durées', () => {
  it('« 10:00 » sur une puce, « 10 h » / « 10 h 30 » dans une phrase lue', () => {
    expect(heure('10:00:00')).toBe('10:00')
    expect(heure('9:05')).toBe('09:05')
    expect(heure(null)).toBe('')
    expect(heureDite('10:00')).toBe('10 h')
    expect(heureDite('10:30')).toBe('10 h 30')
    expect(heureDite('09:05')).toBe('9 h 05')
  })

  it('« 45 min », « 1 h », « 3 h 10 » ; rien pour 0 ou null', () => {
    expect(duree(45)).toBe('45 min')
    expect(duree(60)).toBe('1 h')
    expect(duree(190)).toBe('3 h 10')
    expect(duree(0)).toBe('')
    expect(duree(null)).toBe('')
  })
})

describe('TCH46 — accords et échéances', () => {
  it('0 et 1 au singulier, 2 et plus au pluriel', () => {
    expect(accord(0, 'tâche')).toBe('0 tâche')
    expect(accord(1, 'faite')).toBe('1 faite')
    expect(accord(2, 'faite')).toBe('2 faites')
    expect(accord(3, 'cheval', 'chevaux')).toBe('3 chevaux')
  })

  it('échéance : rouge (alerte) aujourd\'hui ou dépassée, « fort » sinon', () => {
    expect(echeanceTexte('2026-11-17', AUJOURDHUI)).toEqual({ texte: "échéance aujourd'hui", ton: 'alerte' })
    expect(echeanceTexte('2026-11-12', AUJOURDHUI)).toEqual({ texte: 'échéance dépassée le 12/11', ton: 'alerte' })
    expect(echeanceTexte('2026-11-23', AUJOURDHUI)).toEqual({ texte: 'échéance lun. 23', ton: 'fort' })
    expect(echeanceTexte('2026-11-18', AUJOURDHUI)).toEqual({ texte: 'échéance demain', ton: 'fort' })
  })
})

describe('TT-71 — un rappel qui insiste compte pour un', () => {
  const r = (heure) => ({ jour: '2026-11-17', heure, ancre: '', statut: 'en_attente' })

  it('ne dit pas « (+2) » pour ses deux relances, mais compte un autre rappel', () => {
    expect(phraseRappel([r('16:30'), r('16:40'), r('16:50')], '2026-11-17')).toBe('Rappel 16:30')
    expect(phraseRappel([r('16:30'), r('16:40'), r('18:00')], '2026-11-17')).toBe('Rappel 16:30 (+1)')
  })
})
