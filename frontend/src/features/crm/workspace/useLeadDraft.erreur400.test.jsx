import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { useLeadDraft, oublierEchanges } from './useLeadDraft'
import fieldLabels from './fieldLabels'
import { useServerFieldErrors } from '../../../hooks/useServerFieldErrors'

// ALEA18 — l'autosave ne réémet JAMAIS une charge déjà refusée en 400 tant que
// le brouillon n'a pas changé (constaté en direct le 07/10/2026 : 15 PATCH 400
// identiques en ~20 s, toast répété) ; un enregistrement réussi efface l'erreur
// périmée sous les champs écrits. Serveur factice : il REFUSE (400) toute
// valeur de GPS à plus de 6 décimales et ACCEPTE le reste — on compte les
// requêtes reçues, jamais un espion sur `flush`.

vi.mock('../../../api/crmApi', () => ({
  default: { updateLead: vi.fn() },
}))
vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, error: vi.fn(), success: vi.fn() } }
})

const LEAD = { id: 1, nom: 'Ali', stage: 'NEW', is_archived: false, date_modification: 'a', gps_lat: null }

function serveurFactice() {
  crmApi.updateLead.mockImplementation((id, payload) => {
    const v = String(payload.gps_lat ?? '')
    if (v.split('.')[1]?.length > 6) {
      return Promise.reject({
        response: { status: 400, data: { gps_lat: ['Format invalide'] } },
      })
    }
    return Promise.resolve({ data: { id, gps_lat: payload.gps_lat, date_modification: 'b' } })
  })
}

beforeEach(() => {
  oublierEchanges()   // un envoi laissé sans réponse par un test ne retient pas ceux du suivant
  vi.useFakeTimers()
  sessionStorage.clear()
  vi.clearAllMocks()
  serveurFactice()
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('ALEA18 — autosave et refus 400', () => {
  it('une charge refusée n’est envoyée qu’une fois, avec un seul toast', async () => {
    const onFieldErrors = vi.fn()
    const { result } = renderHook(() => useLeadDraft(LEAD, {
      mode: 'edit', currentUserId: 42, onFieldErrors,
    }))
    act(() => { result.current.setField('gps_lat', '33.5731104') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(result.current.saveState).toBe('error')
    expect(onFieldErrors).toHaveBeenCalledTimes(1)
    // 15 s de plus sans toucher : toujours une seule requête.
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('corriger le champ renvoie une charge différente ; le succès efface l’erreur du champ', async () => {
    const onFieldsSaved = vi.fn()
    const { result } = renderHook(() => useLeadDraft(LEAD, {
      mode: 'edit', currentUserId: 42, onFieldsSaved,
    }))
    act(() => { result.current.setField('gps_lat', '33.5731104') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(onFieldsSaved).not.toHaveBeenCalled()

    act(() => { result.current.setField('gps_lat', '33.573110') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    expect(result.current.saveState).toBe('saved')
    expect(onFieldsSaved).toHaveBeenCalledWith(['gps_lat'])
  })

  it('un refus d’ÉTAT (409, règle que le schéma ne dit pas) se lit comme un 400 : une seule requête, champ nommé', async () => {
    // ERR-ENF11-FUZZ-CRM — « heure de fin avant l'heure de début » répond 409 avec
    // les mêmes erreurs par champ : l'autosauvegarde ne doit pas réémettre en boucle.
    crmApi.updateLead.mockImplementation(() => Promise.reject({
      response: { status: 409, data: { heure_fin: ['« Heure de fin » : elle doit être après l’heure de début.'] } },
    }))
    const onFieldErrors = vi.fn()
    const { result } = renderHook(() => useLeadDraft(LEAD, {
      mode: 'edit', currentUserId: 42, onFieldErrors,
    }))
    act(() => { result.current.setField('heure_fin', '3') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(onFieldErrors).toHaveBeenCalledWith({
      heure_fin: ['« Heure de fin » : elle doit être après l’heure de début.'],
    })
    expect(toast.error).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('R43-7 — plage refusée (8 → 8), heure remise à sa valeur, puis un autre succès : l’alerte de la plage s’efface', async () => {
    // Le 409 tombe sous « heure de fin » ; l'heure revient à la valeur enregistrée (plus rien à envoyer pour elle) et le
    // succès suivant porte un AUTRE champ : l'alerte de la plage ne doit pas lui survivre.
    crmApi.updateLead.mockImplementationOnce(() => Promise.reject({
      response: { status: 409, data: { heure_fin: ['plage de 0 h'] } },
    }))
    crmApi.updateLead.mockImplementation((id, payload) => Promise.resolve({ data: { id, ...payload, date_modification: 'b' } }))
    const onFieldsSaved = vi.fn()
    const { result } = renderHook(() => useLeadDraft({ ...LEAD, heure_debut: 8, heure_fin: 18 }, {
      mode: 'edit', currentUserId: 42, onFieldsSaved,
    }))
    act(() => { result.current.setField('heure_fin', '8') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(onFieldsSaved).not.toHaveBeenCalled()
    act(() => { result.current.setField('heure_fin', 18) })
    act(() => { result.current.setField('nom', 'Ali B') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(result.current.saveState).toBe('saved')
    expect(onFieldsSaved.mock.calls.flat(2)).toEqual(expect.arrayContaining(['nom', 'heure_fin']))
  })

  it('R44-4 — plage refusée (8 → 8) puis fin remise à 22 sans aucun envoi : l’alerte et le chip d’erreur tombent', async () => {
    crmApi.updateLead.mockImplementation(() => Promise.reject({
      response: { status: 409, data: { heure_fin: ['plage de 0 h'] } },
    }))
    const onFieldsSaved = vi.fn()
    const { result } = renderHook(() => useLeadDraft({ ...LEAD, heure_debut: 8, heure_fin: 22 }, {
      mode: 'edit', currentUserId: 42, onFieldsSaved,
    }))
    act(() => { result.current.setField('heure_fin', '8') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(result.current.saveState).toBe('error')
    expect(onFieldsSaved).not.toHaveBeenCalled()
    act(() => { result.current.setField('heure_fin', '22') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(onFieldsSaved).toHaveBeenCalledWith(['heure_fin'])
    expect(result.current.saveState).not.toBe('error')
  })

  it('« Réessayer » (flush forcé) reste possible sur une charge refusée', async () => {
    const { result } = renderHook(() => useLeadDraft(LEAD, { mode: 'edit', currentUserId: 42 }))
    act(() => { result.current.setField('gps_lat', '33.5731104') })
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    await act(async () => { await result.current.retry() })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
  })
})

// Gel avant restructuration — le refus vu par la commerciale : un seul envoi, un seul message qui nomme le champ, la saisie
// reste (écran, brouillon, brouillon gardé en session), « Réessayer » renvoie le même corps. Comportement ACTUEL, défauts compris.
describe('refus 400 ou 409 — un message, la saisie reste, « Réessayer » renvoie', () => {
  const REFUSEE = '33.5731104'   // sept décimales : refusée par le serveur factice
  const LIBELLE_GPS = fieldLabels.gps_lat?.label || 'gps_lat'
  const refuser = async (options = {}) => {
    const h = renderHook(() => useLeadDraft(LEAD, { mode: 'edit', currentUserId: 42, ...options }))
    act(() => { h.result.current.setField('gps_lat', REFUSEE) })
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    return h
  }

  it('le message nomme le champ refusé, à l’identique dans le toast et dans l’état de la fiche', async () => {
    const { result } = await refuser()
    const message = `Non enregistré — « ${LIBELLE_GPS} » : Format invalide`
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith(message)
    expect(result.current.state.saveError).toBe(message)
    expect(result.current.saveState).toBe('error')
  })

  it('la saisie reste : à l’écran, dans le brouillon et dans la brouillon gardé en session', async () => {
    const { result } = await refuser()
    expect(result.current.field('gps_lat')).toBe(REFUSEE)
    expect(result.current.dirty).toBe(true)
    expect(result.current.state.draft).toEqual({ gps_lat: REFUSEE })
    expect(JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1'))).toEqual({ draft: { gps_lat: REFUSEE }, note: '' })
  })

  it('le refus est relayé au champ avec la réponse du serveur, une fois', async () => {
    const onFieldErrors = vi.fn()
    await refuser({ onFieldErrors })
    expect(onFieldErrors).toHaveBeenCalledTimes(1)
    expect(onFieldErrors).toHaveBeenCalledWith({ gps_lat: ['Format invalide'] })
  })

  it('plusieurs champs refusés : le message nomme le premier et compte les autres', async () => {
    crmApi.updateLead.mockImplementation(() => Promise.reject({
      response: { status: 400, data: { gps_lat: ['Format invalide'], gps_lng: ['Format invalide'], nom: ['Trop long.'] } },
    }))
    await refuser()
    expect(toast.error).toHaveBeenCalledWith(`Non enregistré — « ${LIBELLE_GPS} » : Format invalide (+ 2 autres)`)
  })

  it('refus sans champ (`detail` seul) : le texte du serveur est affiché tel quel', async () => {
    crmApi.updateLead.mockImplementation(() => Promise.reject({
      response: { status: 400, data: { detail: 'Lead verrouillé.' } },
    }))
    const { result } = await refuser()
    expect(toast.error).toHaveBeenCalledWith('Lead verrouillé.')
    expect(result.current.state.saveError).toBe('Lead verrouillé.')
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('« Réessayer » renvoie le MÊME corps ; un nouveau refus redit le message une fois, sans boucle', async () => {
    const { result } = await refuser()
    let rendu
    await act(async () => { rendu = await result.current.retry() })
    expect(rendu).toBe(false)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    expect(crmApi.updateLead.mock.calls[1]).toEqual(crmApi.updateLead.mock.calls[0])
    expect(crmApi.updateLead).toHaveBeenLastCalledWith(1, { gps_lat: REFUSEE })
    expect(toast.error).toHaveBeenCalledTimes(2)
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    expect(result.current.field('gps_lat')).toBe(REFUSEE)
  })

  it('« Réessayer » accepté cette fois : la fiche est enregistrée et la brouillon gardé en session vidée', async () => {
    const { result } = await refuser()
    crmApi.updateLead.mockImplementation((id, payload) => Promise.resolve({ data: { id, ...payload, date_modification: 'b' } }))
    let rendu
    await act(async () => { rendu = await result.current.retry() })
    expect(rendu).toBe(true)
    expect(result.current.saveState).toBe('saved')
    expect(result.current.state.saveError).toBeNull()
    expect(result.current.dirty).toBe(false)
    expect(sessionStorage.getItem('taqinor.lead.draft.1')).toBeNull()
  })

  it('une charge refusée ne repart pas à la fermeture de la fiche', async () => {
    const { unmount } = await refuser()
    await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1'))).toEqual({ draft: { gps_lat: REFUSEE }, note: '' })
  })

  it('le refus ne retient que SA charge : un autre champ modifié part seul', async () => {
    const { result } = await refuser()
    act(() => { result.current.setField('nom', 'Ali B') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    expect(crmApi.updateLead).toHaveBeenLastCalledWith(1, { nom: 'Ali B' })
  })

  it('tel quel : une panne (ni 400 ni 409) n’est pas un refus, l’envoi repart seul toutes les 1,5 s avec un message à chaque fois', async () => {
    // Comportement ACTUEL figé, pas un souhait : sans réponse du serveur, rien ne retient la charge. Le même PATCH repart à
    // chaque délai et le même toast revient, tant que la fiche est ouverte et que la panne dure.
    crmApi.updateLead.mockImplementation(() => Promise.reject(new Error('Network Error')))
    const onFieldErrors = vi.fn()
    const { result } = await refuser({ onFieldErrors })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith("Échec d'enregistrement — réessayez.")
    expect(onFieldErrors).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(4)
    expect(toast.error).toHaveBeenCalledTimes(4)
    expect(crmApi.updateLead.mock.calls.every(([id, corps]) => id === 1 && corps.gps_lat === REFUSEE)).toBe(true)
    expect(result.current.field('gps_lat')).toBe(REFUSEE)
  })
})

// L5F-137 — un champ faux n'en retient plus d'autres. Le serveur factice refuse un e-mail sans « @ » et une plage de 0 h,
// avec l'enveloppe `error` que l'ERP joint à ses erreurs par champ ; il accepte le reste et compte les corps reçus.
describe('L5F-137 — le champ refusé est mis de côté, les autres partent aussitôt', () => {
  const FICHE = { ...LEAD, email: '', facture_hiver: null, note: '', heure_debut: 7, heure_fin: 18 }
  const FAUX = 'essai-sans-arobase'
  const refus = (status, champs) => Promise.reject({ response: { status, data: {
    ...champs, error: { code: 'validation_error', message: 'Refusé', fields: champs, request_id: 'r1' },
  } } })
  let base
  const corps = () => crmApi.updateLead.mock.calls.map(([, c]) => c)
  const miroir = () => JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1'))?.draft
  const attendre = (ms = 1500) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const taper = (h, valeurs) => act(() => { Object.entries(valeurs).forEach(([k, v]) => h.result.current.setField(k, v)) })
  const ouvrir = (options = {}) => renderHook(() => useLeadDraft(FICHE, { mode: 'edit', currentUserId: 42, ...options }))
  const accepter = (id, envoye) => {
    base = { ...base, ...envoye, date_modification: `d${crmApi.updateLead.mock.calls.length}` }
    return Promise.resolve({ data: { ...base } })
  }
  const serveur = (id, envoye) => {
    if (envoye.email && !envoye.email.includes('@')) return refus(400, { email: ['Saisissez une adresse e-mail valide.'] })
    const { heure_debut: debut, heure_fin: fin } = { ...base, ...envoye }
    if (String(debut) === String(fin)) return refus(409, { heure_fin: ['plage de 0 h'] })
    return accepter(id, envoye)
  }
  beforeEach(() => { base = { ...FICHE }; crmApi.updateLead.mockImplementation(serveur) })

  it('e-mail faux, facture et note : un refus puis un envoi réussi, seul l’e-mail reste en erreur', async () => {
    const onFieldErrors = vi.fn(); const onFieldsSaved = vi.fn(); const onSaved = vi.fn()
    const h = ouvrir({ onFieldErrors, onFieldsSaved, onSaved })
    taper(h, { email: FAUX, facture_hiver: '900', note: 'Rappeler jeudi' })
    await attendre()
    expect(corps()).toEqual([
      { email: FAUX, facture_hiver: '900', note: 'Rappeler jeudi' },
      { facture_hiver: '900', note: 'Rappeler jeudi' },
    ])
    expect(base).toMatchObject({ facture_hiver: '900', note: 'Rappeler jeudi', email: '' })
    expect(h.result.current.state.draft).toEqual({ email: FAUX })
    expect(miroir()).toEqual({ email: FAUX })
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toContain(fieldLabels.email.label)
    expect(onFieldErrors).toHaveBeenCalledTimes(1)
    expect(onFieldsSaved.mock.calls).toEqual([[['facture_hiver', 'note']]])   // l'alerte de l'e-mail n'est pas effacée
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledTimes(1)
    await attendre(15000)
    expect(corps()).toHaveLength(2)
  })

  it('une saisie de plus part sans l’e-mail ; l’e-mail corrigé part seul et l’erreur tombe', async () => {
    const onFieldsSaved = vi.fn()
    const h = ouvrir({ onFieldsSaved })
    taper(h, { email: FAUX, note: 'a' })
    await attendre()
    taper(h, { societe: 'Essai' })
    await attendre()
    expect(corps().slice(2)).toEqual([{ societe: 'Essai' }])
    expect(h.result.current.saveState).toBe('error')
    expect(toast.error).toHaveBeenCalledTimes(1)
    taper(h, { email: 'essai@example.com' })
    await attendre()
    expect(corps().slice(3)).toEqual([{ email: 'essai@example.com' }])
    expect(h.result.current.saveState).toBe('saved')
    expect(h.result.current.dirty).toBe(false)
    expect(onFieldsSaved).toHaveBeenLastCalledWith(['email'])
    expect(miroir()).toBeUndefined()
  })

  it('les heures voyagent ensemble : la plage refusée attend entière, corriger le début renvoie les deux', async () => {
    const h = ouvrir()
    taper(h, { heure_debut: '8', heure_fin: '8', note: 'a' })
    await attendre()
    expect(corps().slice(1)).toEqual([{ note: 'a' }])
    expect(h.result.current.state.draft).toEqual({ heure_debut: '8', heure_fin: '8' })
    taper(h, { heure_debut: '6' })
    await attendre()
    expect(corps().slice(2)).toEqual([{ heure_debut: '6', heure_fin: '8' }])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('le début remis à l’heure enregistrée libère la fin', async () => {
    const h = ouvrir()
    taper(h, { heure_debut: '8', heure_fin: '8' })
    await attendre()
    taper(h, { heure_debut: 7 })
    await attendre()
    expect(corps().slice(1)).toEqual([{ heure_fin: '8' }])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('deux refus à la suite (400 puis 409) : le reste est enregistré, chaque champ garde son erreur', async () => {
    const onFieldErrors = vi.fn()
    const h = ouvrir({ onFieldErrors })
    taper(h, { email: FAUX, heure_fin: '7', note: 'a' })
    await attendre()
    expect(corps().slice(1)).toEqual([{ heure_fin: '7', note: 'a' }, { note: 'a' }])
    expect(onFieldErrors.mock.lastCall[0]).toMatchObject({ email: ['Saisissez une adresse e-mail valide.'], heure_fin: ['plage de 0 h'] })
    // L'heure corrigée est enregistrée : le message ne parle plus que de l'e-mail.
    taper(h, { heure_fin: '19' })
    await attendre()
    expect(h.result.current.state.draft).toEqual({ email: FAUX })
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toContain(fieldLabels.email.label)
    await attendre(15000)
    expect(corps()).toHaveLength(4)
  })

  it('deux champs refusés, l’un remis à sa valeur : son alerte tombe, l’autre reste en erreur', async () => {
    crmApi.updateLead.mockImplementation((id, envoye) => (
      envoye.email ? refus(400, { email: ['E-mail faux.'], heure_fin: ['Heure fausse.'] }) : accepter(id, envoye)))
    const onFieldsSaved = vi.fn()
    const h = ouvrir({ onFieldsSaved })
    taper(h, { email: FAUX, heure_fin: '99', note: 'a' })
    await attendre()
    onFieldsSaved.mockClear()
    taper(h, { email: '' })
    await attendre(15000)
    expect(onFieldsSaved.mock.calls).toEqual([[['email']]])
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toContain('Heure fausse.')
    expect(h.result.current.state.saveError).not.toContain('E-mail faux.')
    expect(corps()).toHaveLength(2)
  })

  it('l’e-mail corrigé PENDANT l’envoi refusé : les autres champs repartent aussitôt, lui après l’attente habituelle', async () => {
    let rendre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((_, ko) => { rendre = ko }))
    const h = ouvrir()
    taper(h, { email: FAUX, note: 'a' })
    await attendre()
    taper(h, { email: 'essai@example.com' })
    await act(async () => { await refus(400, { email: ['E-mail faux.'] }).catch(rendre) })
    expect(corps().slice(1)).toEqual([{ note: 'a' }])
    expect(h.result.current.dirty).toBe(true)
    await attendre()
    expect(corps().slice(2)).toEqual([{ email: 'essai@example.com' }])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('l’e-mail refusé puis retapé lettre par lettre : un seul envoi de plus, 1,5 s après la dernière', async () => {
    crmApi.updateLead.mockImplementation((id, envoye) => new Promise((ok, ko) => {
      setTimeout(() => (envoye.email && !envoye.email.endsWith('.com') ? refus(400, { email: ['E-mail faux.'] }) : accepter(id, envoye)).then(ok, ko), 300)
    }))
    const h = ouvrir()
    taper(h, { email: 'essai' })
    await attendre(1600)   // l'envoi est parti, son refus arrive pendant la frappe
    let texte = 'essai'
    for (const lettre of '@example.com') {
      texte += lettre
      taper(h, { email: texte })
      await attendre(200)
    }
    expect(corps()).toEqual([{ email: 'essai' }])
    await attendre(5000)
    expect(corps().slice(1)).toEqual([{ email: 'essai@example.com' }])
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(h.result.current.saveState).toBe('saved')
  })

  it('un autre champ retapé pendant l’envoi refusé attend lui aussi ; un second refus sans champ ne le bloque pas', async () => {
    let rendre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((_, ko) => { rendre = ko }))
    crmApi.updateLead.mockImplementationOnce(() => refus(400, { detail: 'Refusé.' }))
    const h = ouvrir()
    taper(h, { email: FAUX, note: 'a', societe: 'Essai' })
    await attendre()
    taper(h, { note: 'ab' })
    await act(async () => { await refus(400, { email: ['E-mail faux.'] }).catch(rendre) })
    expect(corps().slice(1)).toEqual([{ societe: 'Essai' }])
    await attendre()
    expect(corps().slice(2)).toEqual([{ note: 'ab', societe: 'Essai' }])
    expect(h.result.current.state.draft).toEqual({ email: FAUX })
  })

  it('sortie demandée pendant l’envoi refusé, e-mail corrigé entre-temps : pas « tout est enregistré »', async () => {
    let rendre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((_, ko) => { rendre = ko }))
    const h = ouvrir()
    taper(h, { email: FAUX, note: 'a' })
    let rendu
    await act(async () => { h.result.current.flush().then((r) => { rendu = r }) })
    taper(h, { email: 'essai@example.com' })
    await act(async () => { await refus(400, { email: ['E-mail faux.'] }).catch(rendre) })
    expect(corps().slice(1)).toEqual([{ note: 'a' }])
    expect(rendu).toBe(false)
  })

  it('champ personnalisé refusé (l’erreur porte son code) : les autres champs sont enregistrés, corriger le champ le renvoie', async () => {
    crmApi.updateLead.mockImplementation((id, envoye) => (
      envoye.custom_data?.profondeur_essai === 'abc' ? refus(400, { profondeur_essai: ['Nombre attendu.'] }) : accepter(id, envoye)))
    const h = ouvrir()
    taper(h, { custom_data: { profondeur_essai: 'abc' }, facture_hiver: '900', note: 'a' })
    await attendre(20000)
    expect(corps().slice(1)).toEqual([{ facture_hiver: '900', note: 'a' }])
    expect(h.result.current.state.draft).toEqual({ custom_data: { profondeur_essai: 'abc' } })
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toContain('Nombre attendu.')
    expect(toast.error).toHaveBeenCalledTimes(1)
    taper(h, { custom_data: { profondeur_essai: 12 } })
    await attendre()
    expect(corps().slice(2)).toEqual([{ custom_data: { profondeur_essai: 12 } }])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('« Réessayer » renvoie tout, l’e-mail compris ; il rend `false` tant qu’un champ reste refusé', async () => {
    const h = ouvrir()
    taper(h, { email: FAUX, note: 'a' })
    await attendre()
    taper(h, { societe: 'Essai' })
    let rendu
    await act(async () => { rendu = await h.result.current.retry() })
    expect(corps().slice(2)).toEqual([{ email: FAUX, societe: 'Essai' }, { societe: 'Essai' }])
    expect(rendu).toBe(false)
    expect(h.result.current.state.draft).toEqual({ email: FAUX })
  })

  it('fiche fermée avec un e-mail refusé et une saisie neuve : seule la saisie neuve part, l’e-mail reste en session', async () => {
    const h = ouvrir()
    taper(h, { email: FAUX, note: 'a' })
    await attendre()
    taper(h, { societe: 'Essai' })
    await act(async () => { h.unmount(); await vi.advanceTimersByTimeAsync(0) })
    expect(corps().slice(2)).toEqual([{ societe: 'Essai' }])
    expect(miroir()).toEqual({ email: FAUX })
  })

  it('fiche quittée pendant l’envoi refusé : les autres champs partent quand même, rien ne s’affiche sur la suivante', async () => {
    let rendre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((_, ko) => { rendre = ko }))
    const h = renderHook(({ lead }) => useLeadDraft(lead, { mode: 'edit', currentUserId: 42 }), { initialProps: { lead: FICHE } })
    taper(h, { email: FAUX, note: 'a' })
    await attendre()
    await act(async () => { h.rerender({ lead: { ...FICHE, id: 2 } }) })
    await act(async () => { await refus(400, { email: ['E-mail faux.'] }).catch(rendre) })
    expect(crmApi.updateLead.mock.calls.slice(1)).toEqual([[1, { note: 'a' }]])
    expect(miroir()).toEqual({ email: FAUX })
    expect(toast.error).not.toHaveBeenCalled()
    expect(h.result.current.saveState).toBe('idle')
  })

  it('« perdu » sans motif et e-mail refusé : ni l’un ni l’autre ne repart à chaque frappe', async () => {
    const h = ouvrir()
    taper(h, { email: FAUX, note: 'a' })
    await attendre()
    taper(h, { perdu: true })
    await attendre(6000)
    expect(corps()).toHaveLength(2)
    taper(h, { motif_perte: 'Prix' })
    await attendre()
    expect(corps().slice(2)).toEqual([{ perdu: true, motif_perte: 'Prix' }])
  })

  // Fiche fermée pendant l'envoi, puis rouverte : la suite de l'ancien envoi ne porte que ce que l'utilisateur veut encore.
  describe('fiche fermée puis rouverte pendant l’envoi refusé', () => {
    const lent = (ms) => crmApi.updateLead.mockImplementationOnce((id, envoye) => new Promise((ok, ko) => {
      setTimeout(() => serveur(id, envoye).then(ok, ko), ms)
    }))
    const rouvrir = async () => {
      const ancienne = ouvrir()
      taper(ancienne, { email: FAUX, note: 'lundi' })
      await attendre(100)
      ancienne.unmount()
      await attendre(300)
      return renderHook(() => useLeadDraft(base, { mode: 'edit', currentUserId: 42 }))
    }

    it.each([500, 1500, 2500, 4000])('refus rendu en %i ms : « mardi », tapé après la réouverture, reste enregistré', async (ms) => {
      lent(ms)
      const h = await rouvrir()
      taper(h, { email: 'essai@example.com', note: 'mardi' })
      await attendre(20000)
      expect(base).toMatchObject({ email: 'essai@example.com', note: 'mardi' })
      expect(corps().slice(1)).toEqual([{ email: 'essai@example.com', note: 'mardi' }])
      expect(h.result.current.saveState).toBe('saved')
      expect(miroir()).toBeUndefined()
    })

    it('rien touché après la réouverture : la suite part quand même', async () => {
      lent(1500)
      await rouvrir()
      await attendre(20000)
      expect(corps().slice(1)).toEqual([{ note: 'lundi' }])
      expect(miroir()).toEqual({ email: FAUX })
    })

    it('un seul des champs retapé : l’autre part encore', async () => {
      lent(1500)
      const ancienne = ouvrir()
      taper(ancienne, { email: FAUX, note: 'lundi', societe: 'Essai' })
      await attendre(100)
      ancienne.unmount()
      const h = ouvrir()
      taper(h, { note: 'mardi' })
      await attendre(20000)
      expect(corps()[1]).toEqual({ societe: 'Essai' })
      expect(base).toMatchObject({ note: 'mardi', societe: 'Essai' })
    })
  })
})

// L5F-138 — la réponse réelle de l'ERP joint une enveloppe technique `error` aux erreurs par champ : ce n'est pas un champ.
describe('L5F-138 — l’enveloppe `error` du serveur ne compte pas comme un champ', () => {
  const refuserAvecEnveloppe = async (champs, saisie) => {
    crmApi.updateLead.mockImplementation(() => Promise.reject({ response: { status: 400, data: {
      ...champs, error: { code: 'validation_error', message: 'Refusé', fields: champs, request_id: 'r1' },
    } } }))
    const h = renderHook(() => useLeadDraft(LEAD, { mode: 'edit', currentUserId: 42 }))
    act(() => { Object.entries(saisie).forEach(([k, v]) => h.result.current.setField(k, v)) })
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    return h
  }

  it('un seul champ faux : pas de « (+ 1 autre) »', async () => {
    const { result } = await refuserAvecEnveloppe({ email: ['Adresse invalide.'] }, { email: 'faux' })
    const message = `Non enregistré — « ${fieldLabels.email.label} » : Adresse invalide.`
    expect(toast.error).toHaveBeenCalledWith(message)
    expect(result.current.state.saveError).toBe(message)
  })

  it('deux champs faux : « (+ 1 autre) »', async () => {
    await refuserAvecEnveloppe(
      { email: ['Adresse invalide.'], telephone: ['Numéro invalide.'] }, { email: 'faux', telephone: 'x' })
    expect(toast.error).toHaveBeenCalledWith(
      `Non enregistré — « ${fieldLabels.email.label} » : Adresse invalide. (+ 1 autre)`)
  })
})

// L5F-139 — nom vidé sur une fiche existante : le serveur répond « nul » (ou « vide » pour des espaces) ; l'écran dit
// « Nom requis », comme à la création. Les erreurs par champ passent par le vrai `useServerFieldErrors`.
describe('L5F-139 — nom vidé : « Nom requis »', () => {
  const vider = async (saisie, refusNom) => {
    crmApi.updateLead.mockImplementation((id, envoye) => {
      if (!('nom' in envoye)) return Promise.resolve({ data: { ...LEAD, ...envoye, date_modification: 'b' } })
      const champs = { nom: [refusNom] }
      return Promise.reject({ response: { status: 400, data: {
        ...champs, error: { code: 'validation_error', message: 'Refusé', fields: champs, request_id: 'r1' },
      } } })
    })
    const h = renderHook(() => {
      const champs = useServerFieldErrors()
      return { champs, ...useLeadDraft(LEAD, { mode: 'edit', currentUserId: 42, onFieldErrors: champs.setFromResponse }) }
    })
    act(() => { Object.entries(saisie).forEach(([k, v]) => h.result.current.setField(k, v)) })
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    return h
  }
  const MESSAGE = 'Non enregistré — « Nom » : Nom requis'

  it.each([
    ['nom vidé', '', 'Ce champ ne peut être nul.'],
    ['nom fait d’espaces', '   ', 'Ce champ ne peut être vide.'],
  ])('%s : « Nom requis » sous le champ et dans le message', async (_cas, nom, refusNom) => {
    const { result } = await vider({ nom }, refusNom)
    expect(result.current.champs.errors.nom).toBe('Nom requis')
    expect(result.current.state.saveError).toBe(MESSAGE)
    expect(toast.error.mock.calls).toEqual([[MESSAGE]])
  })

  it('les autres champs partent, le message reste « Nom requis »', async () => {
    const { result } = await vider({ nom: '', societe: 'Essai' }, 'Ce champ ne peut être nul.')
    expect(crmApi.updateLead).toHaveBeenLastCalledWith(1, { societe: 'Essai' })
    expect(result.current.state.saveError).toBe(MESSAGE)
    expect(result.current.champs.errors.nom).toBe('Nom requis')
  })

  it('un nom saisi mais refusé garde le texte du serveur', async () => {
    const { result } = await vider({ nom: 'Essai' }, 'Trop long.')
    expect(result.current.champs.errors.nom).toBe('Trop long.')
    expect(result.current.state.saveError).toBe('Non enregistré — « Nom » : Trop long.')
  })
})
