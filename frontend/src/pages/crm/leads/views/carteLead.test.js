/* Nouveau fichier car : carteLead.js porte les règles pures de la carte lead
   (prochaine action, retard, ancienneté) ; LeadCard.rendu.test.jsx et
   KanbanView.test.jsx les regardent à travers le rendu, aucun fichier ne les
   appelle directement. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  ancienneteEtape, devisExpireAMarquer, etatDevisCarte, formatDepuis, minutesDepuis,
  prochaineAction, rappelDitEnL3, toucheEnRetard,
} from './carteLead'
import {
  COLD_STAGE, CONTACTED_STAGE, NEW_STAGE, QUOTE_SENT_STAGE,
} from '../../../../features/crm/stages'

describe('règles de la carte lead', () => {
  it('prochaine action : selon l’étape, « planifier » seulement sans relance', () => {
    expect(prochaineAction({ stage: NEW_STAGE })).toEqual({ label: 'À contacter', planifier: false })
    expect(prochaineAction({ stage: CONTACTED_STAGE }).label).toBe('Envoyer un devis')
    expect(prochaineAction({ stage: QUOTE_SENT_STAGE })).toEqual({ label: 'Planifier une relance', planifier: true })
    expect(prochaineAction({ stage: QUOTE_SENT_STAGE, relance_date: '2026-03-12' })).toBeNull()
    expect(prochaineAction({ stage: COLD_STAGE })).toBeNull()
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

  afterEach(() => { vi.useRealTimers() })

  it('L5F-151 — minutes depuis la création : minute entière, null si absente, illisible ou à venir', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-12T10:00:00Z'))
    expect(minutesDepuis('2026-03-12T09:47:30Z')).toBe(12)
    expect(minutesDepuis('2026-03-12T10:00:00Z')).toBe(0)
    expect(minutesDepuis('2026-03-12T10:05:00Z')).toBeNull()
    expect(minutesDepuis(null)).toBeNull()
    expect(minutesDepuis('pas une date')).toBeNull()
  })

  it('L5F-151 — libellé « il y a » : minutes sous 1 h, heures sous 24 h, puis jours', () => {
    expect([0, 59, 60, 1439, 1440, 4400].map(formatDepuis)).toEqual([
      'il y a 0 min', 'il y a 59 min', 'il y a 1 h', 'il y a 23 h', 'il y a 1 j', 'il y a 3 j',
    ])
  })

  it('L5F-151 — état du devis : brouillon ou envoyé seulement, refusés et remplacés ignorés', () => {
    expect(etatDevisCarte({ devis: [{ statut: 'brouillon', retenu: true }] }))
      .toEqual({ statut: 'brouillon', mots: 'Devis en brouillon' })
    expect(etatDevisCarte({
      devis: [{ statut: 'refuse' }, { statut: 'brouillon', is_active: false }, { statut: 'envoye', retenu: true }],
    })).toEqual({ statut: 'envoye', mots: 'Devis envoyé' })
    expect(etatDevisCarte({ devis: [{ statut: 'accepte' }] })).toBeNull()
    expect(etatDevisCarte({ devis: [{ statut: 'expire' }] })).toBeNull()
    expect(etatDevisCarte({})).toBeNull()
  })

  it('L5F-151 — « Rappel demandé » en 3e ligne : seulement quand rien n’est plus pressé', () => {
    expect(rappelDitEnL3({ stage: NEW_STAGE }, null)).toBe(true)
    expect(rappelDitEnL3({ stage: NEW_STAGE, relance_date: '2099-01-01' }, null)).toBe(false)
    expect(rappelDitEnL3({ stage: NEW_STAGE }, 5)).toBe(false)
    expect(rappelDitEnL3({ stage: NEW_STAGE, next_activity: {} }, 5)).toBe(true)
    expect(rappelDitEnL3({ stage: NEW_STAGE, parc_etat: 'en_service' }, null)).toBe(false)
  })

  it('L5F-151 — « Devis expiré » : le devis le plus récent, tu si plus pressé', () => {
    const expire = { stage: QUOTE_SENT_STAGE, devis: [{ statut: 'expire' }] }
    expect(devisExpireAMarquer(expire, false)).toBe(true)
    expect(devisExpireAMarquer(expire, true)).toBe(false)
    expect(devisExpireAMarquer({ ...expire, contact_preference: 'phone_ok' }, false)).toBe(false)
    expect(devisExpireAMarquer({ ...expire, touche_en_retard: true }, false)).toBe(false)
    expect(devisExpireAMarquer(
      { stage: QUOTE_SENT_STAGE, devis: [{ statut: 'envoye' }, { statut: 'expire' }] }, false,
    )).toBe(false)
  })
})
