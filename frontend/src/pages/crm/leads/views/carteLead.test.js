/* Nouveau fichier car : carteLead.js porte les règles pures de la carte lead
   (signal, prochaine action, retard, ancienneté) ; LeadCard.rendu.test.jsx et
   KanbanView.test.jsx les regardent à travers le rendu, aucun fichier ne les
   appelle directement. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  ancienneteEtape, jourPasse, prochaineAction, signalFor, toucheEnRetard,
} from './carteLead'
import {
  COLD_STAGE, CONTACTED_STAGE, NEW_STAGE, QUOTE_SENT_STAGE,
} from '../../../../features/crm/stages'

afterEach(() => { vi.useRealTimers() })

describe('règles de la carte lead', () => {
  it('signal : la précédence va du perdu à la suggestion d’étape, sinon rien', () => {
    const tout = {
      perdu: true, relanceEnRetard: true, rappelDemande: true,
      action: { label: 'À contacter' },
    }
    expect(signalFor(tout).label).toBe('Perdu')
    expect(signalFor({ ...tout, perdu: false }).label).toBe('Relance en retard')
    expect(signalFor({ action: tout.action })).toEqual({ tone: 'muted', glyph: '→', label: 'À contacter' })
    expect(signalFor({ slaMinutes: 0, slaEnRetard: true }).tone).toBe('danger')
    expect(signalFor({})).toBeNull()
  })

  it('prochaine action : selon l’étape, « planifier » seulement sans relance', () => {
    expect(prochaineAction({ stage: NEW_STAGE })).toEqual({ label: 'À contacter', planifier: false })
    expect(prochaineAction({ stage: CONTACTED_STAGE }).label).toBe('Envoyer un devis')
    expect(prochaineAction({ stage: QUOTE_SENT_STAGE })).toEqual({ label: 'Planifier une relance', planifier: true })
    expect(prochaineAction({ stage: QUOTE_SENT_STAGE, relance_date: '2026-03-12' })).toBeNull()
    expect(prochaineAction({ stage: COLD_STAGE })).toBeNull()
  })

  it('jour passé : hier l’est, aujourd’hui ne l’est pas', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 12, 9, 0))
    expect(jourPasse('2026-03-11')).toBe(true)
    expect(jourPasse('2026-03-12')).toBe(false)
  })

  it('« aujourd’hui » est le jour du Maroc, pas celui du poste', () => {
    const avant = globalThis.process.env.TZ
    // Poste à UTC+13 ; au Maroc (UTC+1) il est 23 h 30 le 12 juin.
    globalThis.process.env.TZ = 'Pacific/Auckland'
    try {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-06-12T22:30:00Z'))
      expect(new Date().getDate()).toBe(13)
      expect(jourPasse('2026-06-12')).toBe(false)
      expect(jourPasse('2026-06-11')).toBe(true)
    } finally {
      globalThis.process.env.TZ = avant
    }
  })

  it('retard de relance : le verdict du serveur, jamais une date', () => {
    expect(toucheEnRetard({ relance_date: '2000-01-01' })).toBe(false)
    expect(toucheEnRetard({ touche_en_retard: true })).toBe(true)
    expect(toucheEnRetard({ touche_en_retard: true, jours_ouvres_retard: 0 })).toBe(false)
    expect(toucheEnRetard({ jours_ouvres_retard: 1 })).toBe(true)
  })

  it('ancienneté : âge brut dans l’étape, jamais de stagnation sur un perdu', () => {
    const vieux = { stage: NEW_STAGE, stage_since_days: 400 }
    expect(ancienneteEtape(vieux, false)).toEqual({ ageJours: 400, rot: 'danger' })
    expect(ancienneteEtape(vieux, true)).toEqual({ ageJours: 400, rot: 'ok' })
    expect(ancienneteEtape({ stage: NEW_STAGE }, false)).toEqual({ ageJours: null, rot: 'ok' })
  })
})
