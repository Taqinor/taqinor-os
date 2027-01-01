import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { useLeadDraft } from './useLeadDraft'
import fieldLabels from './fieldLabels'

// La question de sortie (« Abandonner les modifications ? ») : « Rester » par défaut.
const question = vi.hoisted(() => ({ poser: vi.fn() }))
vi.mock('../../../ui/confirm', async (importOriginal) => (
  { ...(await importOriginal()), useConfirmDialog: () => ({ confirm: question.poser }) }))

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
  vi.useFakeTimers()
  sessionStorage.clear()
  vi.clearAllMocks()
  question.poser.mockReset().mockResolvedValue(false)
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

// Le refus vu par la commerciale : un seul envoi, un seul message qui nomme le champ, la saisie
// reste (écran, brouillon, brouillon gardé en session), « Réessayer » renvoie le même corps.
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
    expect(JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1'))).toEqual({ draft: { gps_lat: REFUSEE }, note: '', base: { gps_lat: null } })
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
    expect(JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1'))).toEqual({ draft: { gps_lat: REFUSEE }, note: '', base: { gps_lat: null } })
  })

  it('le refus ne retient que le champ refusé : un autre champ modifié part SEUL, le premier reste en erreur', async () => {
    const { result } = await refuser()
    act(() => { result.current.setField('nom', 'Ali B') })
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    expect(crmApi.updateLead).toHaveBeenLastCalledWith(1, { nom: 'Ali B' })
    expect(result.current.saveState).toBe('error')
    expect(result.current.state.saveError).toBe(`Non enregistré — « ${LIBELLE_GPS} » : Format invalide`)
    expect(result.current.field('gps_lat')).toBe(REFUSEE)
  })
})

// ── Un serveur qui tient SA fiche et applique une règle : `regle(corps)` rend les erreurs par champ, ou rien. La réponse
// 400 a la vraie forme : les champs, plus l'enveloppe technique `error` de `core/exceptions.py`.
const FICHE = {
  id: 1, nom: 'Ali', email: 'ali@exemple.ma', telephone: '212600000000', ville: 'Fès', note: null, facture_hiver: null,
  stage: 'NEW', is_archived: false, date_modification: 'a',
}
const DELAI_MS = 1500
const PANNE = "Échec d'enregistrement — réessayez."
const EMAIL_FAUX = 'ali@'
const ERREUR_EMAIL = 'Saisissez une adresse e-mail valide.'
const libelle = (champ) => fieldLabels[champ]?.label || champ
const nonEnregistre = (champ, erreur) => `Non enregistré — « ${libelle(champ)} » : ${erreur}`
const avecEnveloppe = (champs) => ({
  ...champs, error: { code: 'validation_error', message: 'Données invalides.', fields: champs, request_id: 'x' },
})
// Le temps avance par pas : React repose ses minuteurs entre deux `act`, pas au milieu d'un seul (sinon une attente de
// 60 s d'un bloc ne verrait qu'UN nouvel essai, et « rien ne repart » serait vrai d'office).
const PAS_MS = 500
const attendre = async (ms) => {
  let reste = ms
  do {
    const pas = Math.min(PAS_MS, reste); reste -= pas
    await act(async () => { await vi.advanceTimersByTimeAsync(pas) })
  } while (reste > 0)
}
const ouvrir = (options = {}, fiche = {}) => renderHook(
  () => useLeadDraft({ ...FICHE, ...fiche }, { mode: 'edit', currentUserId: 42, ...options }))
const taper = (h, champs) => act(() => {
  for (const [champ, valeur] of Object.entries(champs)) h.result.current.setField(champ, valeur)
})
const corps = () => crmApi.updateLead.mock.calls.map(([, envoye]) => envoye)
const copie = () => JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1'))
function serveurRegle(regle, fiche = {}) {
  let enBase = { ...FICHE, ...fiche }
  crmApi.updateLead.mockImplementation((id, envoye) => {
    const champs = regle(envoye)
    if (champs) return Promise.reject({ response: { status: 400, data: avecEnveloppe(champs) } })
    enBase = { ...enBase, ...envoye }
    return Promise.resolve({ data: { ...enBase } })
  })
}
const refuserEmailFaux = (envoye) => (envoye.email === EMAIL_FAUX ? { email: [ERREUR_EMAIL] } : null)

describe('L5F-136 — un champ refusé retient celui qui voyage avec lui', () => {
  it('latitude refusée : la longitude attend avec elle, la ville part seule', async () => {
    serveurRegle((envoye) => ('gps_lat' in envoye ? { gps_lat: ['Format invalide'] } : null))
    const h = ouvrir({}, { gps_lat: null, gps_lng: null })
    taper(h, { gps_lat: '33.57', gps_lng: '-7.58', ville: 'Rabat' })
    await attendre(DELAI_MS)
    await attendre(60000)
    expect(corps()).toEqual([{ gps_lat: '33.57', gps_lng: '-7.58', ville: 'Rabat' }, { ville: 'Rabat' }])
    expect(h.result.current.field('gps_lng')).toBe('-7.58')
    expect(h.result.current.dirty).toBe(true)
  })

  // Dossier de subvention déposé sans sa date : le serveur nomme la date, qui n'a pas été envoyée.
  const dateObligatoire = (envoye) => (
    envoye.dossier_subvention && !envoye.dossier_subvention_le ? { dossier_subvention_le: ['Date obligatoire.'] } : null)
  const SANS_DOSSIER = { dossier_subvention: null, dossier_subvention_le: null }

  it('le serveur nomme le champ qui MANQUAIT : celui qui est parti attend, les autres partent', async () => {
    serveurRegle(dateObligatoire, SANS_DOSSIER)
    const h = ouvrir({}, SANS_DOSSIER)
    taper(h, { dossier_subvention: 'depose', ville: 'Rabat' })
    await attendre(DELAI_MS)
    await attendre(60000)
    expect(corps()).toEqual([{ dossier_subvention: 'depose', ville: 'Rabat' }, { ville: 'Rabat' }])
    expect(h.result.current.saveState).toBe('error')
  })

  it('le champ qui manquait est rempli : le groupe entier part, l’erreur s’efface', async () => {
    serveurRegle(dateObligatoire, SANS_DOSSIER)
    const h = ouvrir({}, SANS_DOSSIER)
    taper(h, { dossier_subvention: 'depose' })
    await attendre(DELAI_MS)
    taper(h, { dossier_subvention_le: '2026-10-01' })
    await attendre(DELAI_MS)
    expect(corps().slice(1)).toEqual([{ dossier_subvention: 'depose', dossier_subvention_le: '2026-10-01' }])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('heure de fin refusée puis heure de DÉBUT corrigée : les deux repartent', async () => {
    const PLAGE = { heure_debut: 8, heure_fin: 18 }
    serveurRegle((envoye) => (
      'heure_fin' in envoye && String(envoye.heure_fin) === '8' && !('heure_debut' in envoye) ? { heure_fin: ['Plage de 0 h.'] } : null), PLAGE)
    const h = ouvrir({}, PLAGE)
    taper(h, { heure_fin: '8' })
    await attendre(DELAI_MS)
    taper(h, { heure_debut: '6' })
    await attendre(DELAI_MS)
    expect(corps().slice(1)).toEqual([{ heure_fin: '8', heure_debut: '6' }])
    expect(h.result.current.saveState).toBe('saved')
  })
})

describe('L5F-137 — un champ refusé ne retient pas les autres', () => {
  const SAISIE = { email: EMAIL_FAUX, facture_hiver: '900', note: 'Rappeler mardi' }
  const jouer = async (options) => {
    serveurRegle(refuserEmailFaux)
    const h = ouvrir(options)
    taper(h, SAISIE)
    await attendre(DELAI_MS)   // au délai : le refus, et AUSSITÔT le second envoi
    return h
  }

  it('e-mail faux, facture et note tapés : un refus, puis facture et note partent aussitôt ; deux requêtes en tout', async () => {
    await jouer()
    expect(corps()).toEqual([SAISIE, { facture_hiver: '900', note: 'Rappeler mardi' }])
    await attendre(120000)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
  })

  it('seul l’e-mail reste en erreur : message qui le nomme, saisie gardée, un seul toast', async () => {
    const h = await jouer()
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toBe(nonEnregistre('email', ERREUR_EMAIL))
    expect(h.result.current.field('email')).toBe(EMAIL_FAUX)
    expect(h.result.current.state.server).toMatchObject({ facture_hiver: '900', note: 'Rappeler mardi', email: 'ali@exemple.ma' })
    expect(toast.error.mock.calls).toEqual([[nonEnregistre('email', ERREUR_EMAIL)]])
  })

  it('la copie de session ne garde que l’e-mail', async () => {
    await jouer()
    expect(copie()).toEqual({ draft: { email: EMAIL_FAUX }, note: '', base: { email: 'ali@exemple.ma' } })
  })

  it('le succès des autres champs n’efface pas l’erreur sous l’e-mail', async () => {
    const onFieldsSaved = vi.fn()
    await jouer({ onFieldsSaved })
    expect(onFieldsSaved.mock.calls.flat(2).sort()).toEqual(['facture_hiver', 'note'])
  })

  it('corriger l’e-mail le renvoie, seul, et l’erreur s’efface', async () => {
    const onFieldsSaved = vi.fn()
    const h = await jouer({ onFieldsSaved })
    taper(h, { email: 'ali@autre.ma' })
    await attendre(DELAI_MS)
    expect(corps().slice(2)).toEqual([{ email: 'ali@autre.ma' }])
    expect(h.result.current.saveState).toBe('saved')
    expect(h.result.current.state.saveError).toBeNull()
    expect(onFieldsSaved).toHaveBeenLastCalledWith(['email'])
  })

  it('« Réessayer » renvoie l’e-mail avec le reste de la saisie', async () => {
    const h = await jouer()
    taper(h, { ville: 'Rabat' })
    let rendu
    await act(async () => { rendu = await h.result.current.retry() })
    expect(corps()[2]).toEqual({ email: EMAIL_FAUX, ville: 'Rabat' })
    expect(rendu).toBe(false)
    expect(h.result.current.state.server.ville).toBe('Rabat')   // refusé avec l'e-mail, puis reparti sans lui
  })

  it('deux champs refusés, un seul corrigé : le message ne nomme plus que celui qui attend encore', async () => {
    serveurRegle((envoye) => {
      const champs = { ...refuserEmailFaux(envoye), ...(envoye.telephone === '12' ? { telephone: ['Numéro invalide.'] } : {}) }
      return Object.keys(champs).length ? champs : null
    })
    const h = ouvrir()
    taper(h, { email: EMAIL_FAUX, telephone: '12' })
    await attendre(DELAI_MS)
    expect(h.result.current.state.saveError).toBe(`${nonEnregistre('email', ERREUR_EMAIL)} (+ 1 autre)`)
    taper(h, { email: 'ali@autre.ma' })
    await attendre(DELAI_MS)
    expect(corps()[1]).toEqual({ email: 'ali@autre.ma' })
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toBe(nonEnregistre('telephone', 'Numéro invalide.'))
  })

  it('refus sans champ nommé (`detail` seul) : toute la charge attend, et repart entière à la frappe suivante', async () => {
    crmApi.updateLead.mockImplementationOnce(() => Promise.reject({ response: { status: 400, data: { detail: 'Lead verrouillé.' } } }))
    crmApi.updateLead.mockImplementation((id, envoye) => Promise.resolve({ data: { ...FICHE, ...envoye } }))
    const h = ouvrir()
    taper(h, { facture_hiver: '900', note: 'Rappeler' })
    await attendre(DELAI_MS)
    await attendre(60000)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(h.result.current.state.saveError).toBe('Lead verrouillé.')
    taper(h, { ville: 'Rabat' })
    await attendre(DELAI_MS)
    expect(corps()[1]).toEqual({ facture_hiver: '900', note: 'Rappeler', ville: 'Rabat' })
    expect(h.result.current.saveState).toBe('saved')
  })
})

describe('L5F-138 — l’enveloppe technique du refus n’est pas un champ', () => {
  it('un champ faux : le message le nomme, sans « (+ 1 autre) »', async () => {
    serveurRegle(refuserEmailFaux)
    const h = ouvrir()
    taper(h, { email: EMAIL_FAUX })
    await attendre(DELAI_MS)
    expect(h.result.current.state.saveError).toBe(nonEnregistre('email', ERREUR_EMAIL))
    expect(toast.error.mock.calls).toEqual([[nonEnregistre('email', ERREUR_EMAIL)]])
  })

  it('deux champs faux : « (+ 1 autre) », l’enveloppe n’est pas comptée', async () => {
    serveurRegle((envoye) => (envoye.email ? { email: [ERREUR_EMAIL], telephone: ['Numéro invalide.'] } : null))
    const h = ouvrir()
    taper(h, { email: EMAIL_FAUX, telephone: '12' })
    await attendre(DELAI_MS)
    expect(h.result.current.state.saveError).toBe(`${nonEnregistre('email', ERREUR_EMAIL)} (+ 1 autre)`)
  })

  it('le relais vers les champs ne porte pas la clé `error`', async () => {
    serveurRegle(refuserEmailFaux)
    const onFieldErrors = vi.fn()
    const h = ouvrir({ onFieldErrors })
    taper(h, { email: EMAIL_FAUX })
    await attendre(DELAI_MS)
    expect(onFieldErrors.mock.calls).toEqual([[{ email: [ERREUR_EMAIL] }]])
  })
})

describe('L5F-139 — un nom vidé se dit « Nom requis »', () => {
  // Le vrai serveur refuse un nom nul avec le texte technique de DRF.
  const jouer = async (saisie, options) => {
    serveurRegle((envoye) => ('nom' in envoye && !envoye.nom ? { nom: ['Ce champ ne peut être nul.'] } : null))
    const h = ouvrir(options)
    taper(h, saisie)
    await attendre(DELAI_MS)
    return h
  }

  it.each([['vidé', ''], ['réduit à des espaces', '   ']])('nom %s : aucune requête, ni au délai ni ensuite', async (_, nom) => {
    const h = await jouer({ nom })
    await attendre(120000)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(h.result.current.field('nom')).toBe(nom)
  })

  it('« Nom requis » est dit sous le champ et dans l’état, le texte technique nulle part', async () => {
    const onFieldErrors = vi.fn()
    const h = await jouer({ nom: '' }, { onFieldErrors })
    expect(onFieldErrors.mock.calls).toEqual([[{ nom: ['Nom requis'] }]])
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toBe(nonEnregistre('nom', 'Nom requis'))
    expect(JSON.stringify([toast.error.mock.calls, onFieldErrors.mock.calls, h.result.current.state.saveError])).not.toContain('nul')
  })

  it('un autre champ tapé en même temps part quand même, l’erreur du nom reste dite', async () => {
    const h = await jouer({ nom: '', ville: 'Rabat' })
    expect(corps()).toEqual([{ ville: 'Rabat' }])
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toBe(nonEnregistre('nom', 'Nom requis'))
  })

  it('remettre un nom l’enregistre et efface l’erreur sous le champ', async () => {
    const onFieldsSaved = vi.fn()
    const h = await jouer({ nom: '' }, { onFieldsSaved })
    taper(h, { nom: 'Ali B' })
    await attendre(DELAI_MS)
    expect(corps()).toEqual([{ nom: 'Ali B' }])
    expect(h.result.current.saveState).toBe('saved')
    expect(h.result.current.state.saveError).toBeNull()
    expect(onFieldsSaved).toHaveBeenLastCalledWith(['nom'])
  })

  it('remettre le nom d’ORIGINE efface l’erreur sans rien envoyer', async () => {
    const onFieldsSaved = vi.fn()
    const h = await jouer({ nom: '' }, { onFieldsSaved })
    taper(h, { nom: 'Ali' })
    await attendre(DELAI_MS)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(h.result.current.saveState).toBe('idle')
    expect(onFieldsSaved).toHaveBeenLastCalledWith(['nom'])
  })

  // Le moteur n'envoie jamais un nom vide, même forcé : la réponse « Ce champ ne peut être nul » ne peut pas lui revenir.
  it('« Réessayer » sur un nom vidé : rien ne part, le message redit « Nom requis »', async () => {
    const h = await jouer({ nom: '' })
    let rendu
    await act(async () => { rendu = await h.result.current.retry() })
    expect(rendu).toBe(false)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(h.result.current.state.saveError).toBe(nonEnregistre('nom', 'Nom requis'))
    expect(toast.error).toHaveBeenLastCalledWith(nonEnregistre('nom', 'Nom requis'))
  })
})

// Une panne : aucune réponse, ou une erreur du serveur (5xx). `depart` note l'heure de chaque requête.
const SANS_REPONSE = new Error('Network Error')
const ERREUR_500 = { response: { status: 500, data: {} } }
let departs = []
const enPanne = (erreur = SANS_REPONSE) => {
  departs = []
  crmApi.updateLead.mockImplementation(() => { departs.push(Date.now()); return Promise.reject(erreur) })
}
const revenir = () => crmApi.updateLead.mockImplementation((id, envoye) => {
  departs.push(Date.now())
  return Promise.resolve({ data: { ...FICHE, ...envoye } })
})

describe('L5F-140 — une panne se retente de moins en moins souvent, et se dit une fois', () => {
  const tomber = async (erreur, options) => {
    enPanne(erreur)
    const h = ouvrir(options)
    taper(h, { ville: 'Rabat' })
    return h
  }

  it.each([['sans réponse', SANS_REPONSE], ['erreur 500', ERREUR_500]])('%s : cinq requêtes au plus en 60 s', async (_, erreur) => {
    await tomber(erreur)
    await attendre(60000)
    expect(departs.length).toBeGreaterThan(1)   // l'envoi repart bien tout seul
    expect(departs.length).toBeLessThanOrEqual(5)
  })

  it('les essais s’espacent de 2, 5, 15, 30 puis 60 s', async () => {
    await tomber()
    for (let i = 0; i < 6; i += 1) await attendre(60000)
    const ecarts = departs.slice(1).map((t, i) => t - departs[i])
    expect(ecarts.slice(0, 6)).toEqual([2000, 5000, 15000, 30000, 60000, 60000])
  })

  it('un seul toast pour toute la panne ; les essais automatiques demandent aussi le silence au client HTTP', async () => {
    await tomber()
    await attendre(60000)
    expect(toast.error.mock.calls).toEqual([[PANNE]])
    const [premier, ...suivants] = crmApi.updateLead.mock.calls
    expect(premier).toEqual([1, { ville: 'Rabat' }])
    expect(suivants.length).toBeGreaterThan(0)
    for (const appel of suivants) expect(appel).toEqual([1, { ville: 'Rabat' }, { suppressErrorToast: true }])
  })

  it('la saisie reste, aucune erreur n’est posée sous un champ', async () => {
    const onFieldErrors = vi.fn()
    const h = await tomber(SANS_REPONSE, { onFieldErrors })
    await attendre(60000)
    expect(h.result.current.field('ville')).toBe('Rabat')
    expect(copie().draft).toEqual({ ville: 'Rabat' })
    expect(h.result.current.saveState).toBe('error')
    expect(onFieldErrors).not.toHaveBeenCalled()
  })

  it('le serveur répond enfin : l’état repasse à « saved » tout seul, et plus rien ne part', async () => {
    const h = await tomber()
    await attendre(10000)
    revenir()
    await attendre(30000)
    expect(h.result.current.saveState).toBe('saved')
    expect(h.result.current.state.saveError).toBeNull()
    expect(h.result.current.dirty).toBe(false)
    const recues = departs.length
    await attendre(120000)
    expect(departs).toHaveLength(recues)
  })

  it('taper pendant la panne ne multiplie pas les essais', async () => {
    const h = await tomber()
    for (let i = 0; i < 30; i += 1) { taper(h, { ville: `Rabat ${i}` }); await attendre(2000) }
    expect(departs.length).toBeLessThanOrEqual(5)
    expect(h.result.current.field('ville')).toBe('Rabat 29')
  })

  it('une nouvelle panne après un enregistrement réussi est annoncée à son tour', async () => {
    const h = await tomber()
    await attendre(DELAI_MS)
    revenir()
    await attendre(5000)
    expect(h.result.current.saveState).toBe('saved')
    enPanne()
    taper(h, { ville: 'Salé' })
    await attendre(DELAI_MS)
    expect(toast.error.mock.calls).toEqual([[PANNE], [PANNE]])
  })

  it('fermer pendant la panne pose toujours la question, et « Rester » garde la saisie', async () => {
    const h = await tomber()
    await attendre(10000)
    const fermer = vi.fn()
    let rendu
    await act(async () => { rendu = await h.result.current.leaveGuard(fermer) })
    expect(rendu).toBe(false)
    expect(question.poser).toHaveBeenCalledTimes(1)
    expect(question.poser.mock.calls[0][0].title).toBe('Abandonner les modifications ?')
    expect(fermer).not.toHaveBeenCalled()
    expect(h.result.current.field('ville')).toBe('Rabat')
  })
})

describe('L5F-141 — retour du réseau et refus de droit', () => {
  const reseauRevient = () => act(async () => {
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
  })
  const DROIT = 'Non enregistré : vous n\'avez pas le droit de modifier cette fiche.'

  it('« online » pendant une panne : l’envoi part tout de suite, une seule fois', async () => {
    enPanne()
    const h = ouvrir()
    taper(h, { ville: 'Rabat' })
    await attendre(10000)
    const avant = departs.length
    revenir()
    await reseauRevient()
    expect(departs).toHaveLength(avant + 1)
    expect(h.result.current.saveState).toBe('saved')
    await reseauRevient()
    await attendre(120000)
    expect(departs).toHaveLength(avant + 1)
  })

  it('hors panne, « online » n’envoie rien, même avec une saisie qui attend son délai', async () => {
    revenir(); departs = []
    const h = ouvrir()
    await reseauRevient()
    taper(h, { ville: 'Rabat' })
    await reseauRevient()
    expect(departs).toHaveLength(0)
    await attendre(DELAI_MS)
    expect(departs).toHaveLength(1)
  })

  it('403 : une requête, aucun nouvel essai en 120 s ni au retour du réseau', async () => {
    enPanne({ response: { status: 403, data: { detail: 'Interdit' } } })
    const h = ouvrir()
    taper(h, { ville: 'Rabat' })
    await attendre(120000)
    await reseauRevient()
    expect(departs).toHaveLength(1)
    expect(h.result.current.field('ville')).toBe('Rabat')
  })

  it('403 : le message parle du droit, pas d’une panne ni du texte technique', async () => {
    enPanne({ response: { status: 403, data: { detail: 'Interdit' } } })
    const h = ouvrir()
    taper(h, { ville: 'Rabat' })
    await attendre(DELAI_MS)
    expect(toast.error.mock.calls).toEqual([[DROIT]])
    expect(h.result.current.state.saveError).toBe(DROIT)
    expect(h.result.current.saveState).toBe('error')
  })
})
