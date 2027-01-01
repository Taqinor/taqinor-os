// Nouveau fichier car : aucun fichier de test ne fige l'enregistrement automatique de la fiche vu de l'API.
// `useLeadDraft.erreur400.test.jsx` ne traite que le refus (400 / 409), `useLeadDraft.changeStage.test.jsx` le changement
// d'étape et l'ordre des réponses entre fiches (courses), `useLeadDraft.refreshServer.test.jsx` la seule relecture, et
// `draftCore.test.mjs` le réducteur pur, sans réseau ni horloge. Ici : ce qui part (un seul PATCH, les seuls champs
// changés, 1,5 s après la dernière frappe, rien en création), le départ (fermer ou changer de lead envoie le brouillon,
// un brouillon retrouvé attend un geste), la question avant de quitter, l'envoi à la sortie d'un champ (L5F-237) et l'état
// d'enregistrement à dire (L5F-236). Une fiche changée ailleurs : `useLeadDraft.conflitVersion.test.jsx`.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { renderHook, act, fireEvent } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { NEW_STAGE } from '../stages'
import { useLeadDraft } from './useLeadDraft'

// Seul le réseau est simulé, avec le toast et la question de sortie (réponse pilotée par test, « Rester » par défaut).
const question = vi.hoisted(() => ({ poser: vi.fn() }))
vi.mock('../../../api/crmApi', () => ({ default: { updateLead: vi.fn(), getLead: vi.fn() } }))
vi.mock('../../../ui', async (importOriginal) => {
  const reel = await importOriginal()
  return { ...reel, toast: { ...reel.toast, error: vi.fn(), success: vi.fn() } }
})
vi.mock('../../../ui/confirm', async (importOriginal) => {
  const reel = await importOriginal()
  return { ...reel, useConfirmDialog: () => ({ confirm: question.poser }) }
})

const DELAI_MS = 1500   // 1,5 s après la dernière frappe
const CLE_MIROIR = (id) => `taqinor.lead.draft.${id}`
const LEAD = { id: 1, nom: 'Ali', ville: 'Fès', montant_estime: 30, stage: NEW_STAGE, is_archived: false, date_modification: 'a' }
const LEAD_B = { id: 2, nom: 'Karim', ville: 'Rabat', stage: NEW_STAGE, is_archived: false, date_modification: 'a' }
const LIGNES = { 1: LEAD, 2: LEAD_B }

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
const ouvrir = (lead = LEAD, options = {}) => renderHook(
  ({ fiche }) => useLeadDraft(fiche, { mode: fiche ? 'edit' : 'create', currentUserId: 42, ...options }),
  { initialProps: { fiche: lead } },
)
const miroir = (id) => JSON.parse(sessionStorage.getItem(CLE_MIROIR(id)))

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  vi.clearAllMocks()
  question.poser.mockReset().mockResolvedValue(false)
  // Serveur factice : le PATCH rend la ligne avec ce qu'il a reçu ; le GET rend la ligne telle qu'ouverte.
  crmApi.updateLead.mockReset().mockImplementation((id, corps) => Promise.resolve({
    data: { ...LIGNES[id], ...corps, date_modification: 'b' },
  }))
  crmApi.getLead.mockReset().mockImplementation((id) => Promise.resolve({ data: { ...LIGNES[id] } }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('enregistrement automatique — ce qui part', () => {
  it('un seul PATCH, 1,5 s après la DERNIÈRE frappe, avec les seuls champs changés', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    await attendre(1000)
    act(() => { result.current.setField('ville', 'Rabat') })   // la frappe repousse l'envoi
    await attendre(DELAI_MS - 1)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    await attendre(1)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B', ville: 'Rabat' })
    expect(result.current.saveState).toBe('saved')
    expect(result.current.dirty).toBe(false)
    await attendre(10 * DELAI_MS)   // plus rien à envoyer : plus rien ne part
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(crmApi.getLead).not.toHaveBeenCalled()   // l'enregistrement automatique ne relit jamais la fiche avant d'écrire
  })

  it('pendant la frappe l’état reste « idle » ; il est « saving » tant que le PATCH n’a pas répondu, puis « saved »', async () => {
    let repondre
    crmApi.updateLead.mockImplementation((id, corps) => new Promise((resolve) => {
      repondre = () => resolve({ data: { ...LIGNES[id], ...corps, date_modification: 'b' } })
    }))
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(result.current.saveState).toBe('idle')
    expect(result.current.dirty).toBe(true)
    await attendre(DELAI_MS - 1)
    expect(result.current.saveState).toBe('idle')
    await attendre(1)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(result.current.saveState).toBe('saving')
    await attendre(10 * DELAI_MS)   // tant que le serveur n'a pas répondu : toujours « saving », aucun second envoi
    expect(result.current.saveState).toBe('saving')
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    await act(async () => { repondre(); await vi.advanceTimersByTimeAsync(0) })
    expect(result.current.saveState).toBe('saved')
  })

  it('une valeur retapée à l’identique (texte ou nombre) n’envoie rien', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali') })
    act(() => { result.current.setField('montant_estime', '30') })   // « 30 » tapé vaut le 30 du serveur
    expect(result.current.dirty).toBe(false)
    await attendre(10 * DELAI_MS)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(result.current.field('montant_estime')).toBe('30')   // l'écran garde le texte tapé
  })

  it('un champ vidé part à null', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', '') })
    await attendre(DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { ville: null })
  })

  it('après un enregistrement, une nouvelle frappe ne renvoie que le champ retouché', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    await attendre(DELAI_MS)
    act(() => { result.current.setField('ville', 'Rabat') })
    await attendre(DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
    expect(crmApi.updateLead).toHaveBeenNthCalledWith(2, 1, { ville: 'Rabat' })
  })

  it('l’enregistrement réussi prévient le parent avec la fiche rendue, et vide le brouillon gardé en session', async () => {
    const onSaved = vi.fn()
    const { result } = ouvrir(LEAD, { onSaved })
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(miroir(1)).toEqual({ draft: { nom: 'Ali B' }, note: '', base: { nom: 'Ali' } })
    await attendre(DELAI_MS)
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(onSaved).toHaveBeenCalledWith({ ...LEAD, nom: 'Ali B', date_modification: 'b' })
    expect(sessionStorage.getItem(CLE_MIROIR(1))).toBeNull()
  })

  it.each([
    ['refusé (403)', { response: { status: 403, data: { detail: 'Interdit' } } }],
    ['sans réponse', new Error('Network Error')],
  ])('enregistrement %s : le parent est prévenu du seul identifiant, pour relire ce lead', async (_, erreur) => {
    crmApi.updateLead.mockRejectedValue(erreur)
    const onSaved = vi.fn()
    const { result } = ouvrir(LEAD, { onSaved })
    act(() => { result.current.setField('nom', 'Ali B') })
    await attendre(DELAI_MS)
    expect(onSaved.mock.calls).toEqual([[undefined, 1]])
  })

  it('relecture demandée pour un lead que la fiche ne montre plus : rien n’est lu ici, le parent est prévenu', async () => {
    const onSaved = vi.fn()
    const { result } = ouvrir(LEAD_B, { onSaved })
    crmApi.getLead.mockClear()
    await act(async () => { await result.current.refreshServer(1) })
    expect(crmApi.getLead).not.toHaveBeenCalled()
    expect(onSaved.mock.calls).toEqual([[undefined, 1]])
  })

  it('mode création : rien ne part, ni au délai, ni à l’enregistrement demandé, ni à la fermeture', async () => {
    const { result, unmount } = ouvrir(null)
    act(() => { result.current.setField('nom', 'Nouveau') })
    await attendre(10 * DELAI_MS)
    let rendu
    await act(async () => { rendu = await result.current.flush() })
    expect(rendu).toBe(true)
    await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(crmApi.getLead).not.toHaveBeenCalled()
    expect(sessionStorage.length).toBe(0)   // rien n'est gardé en session pour une création
  })
})

describe('le départ — fermer ou changer de lead envoie le brouillon', () => {
  it('fermer (démontage) avant 1,5 s : le brouillon part quand même, une fois', async () => {
    const { result, unmount } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B' })
    await attendre(10 * DELAI_MS)   // le délai en cours est annulé : pas de second envoi
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('changer de lead avant 1,5 s : la saisie part pour la fiche QUITTÉE, rien pour la nouvelle', async () => {
    const { result, rerender } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    await act(async () => { rerender({ fiche: LEAD_B }); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B' })
    expect(result.current.state.leadId).toBe(2)
    expect(result.current.field('nom')).toBe('Karim')
    expect(result.current.dirty).toBe(false)
    await attendre(10 * DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('rien de modifié : fermer ou changer de lead n’envoie rien', async () => {
    const { rerender, unmount } = ouvrir()
    await act(async () => { rerender({ fiche: LEAD_B }); await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  describe('brouillon retrouvé dans la session', () => {
    beforeEach(() => {
      sessionStorage.setItem(CLE_MIROIR(1), JSON.stringify({ draft: { nom: 'Ali retrouvé' }, note: 'à rappeler' }))
    })

    it('il est affiché et signalé, mais rien ne part sans geste : ni au délai, ni à la fermeture', async () => {
      const { result, unmount } = ouvrir()
      expect(result.current.state.restored).toBe(true)
      expect(result.current.field('nom')).toBe('Ali retrouvé')
      expect(result.current.state.composer.note).toBe('à rappeler')
      expect(result.current.dirty).toBe(true)
      await attendre(10 * DELAI_MS)
      await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      expect(miroir(1)).toEqual({ draft: { nom: 'Ali retrouvé' }, note: 'à rappeler' })   // le brouillon gardé en session reste
    })

    it('une saisie est un geste : le brouillon retrouvé part avec elle, 1,5 s après', async () => {
      const { result } = ouvrir()
      act(() => { result.current.setField('ville', 'Rabat') })
      await attendre(DELAI_MS - 1)
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      await attendre(1)
      expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali retrouvé', ville: 'Rabat' })
      expect(result.current.state.restored).toBe(false)
    })

    it('« OK » sur le signalement (clearRestored) est un geste : le brouillon part 1,5 s après', async () => {
      const { result } = ouvrir()
      act(() => { result.current.clearRestored() })
      expect(result.current.state.restored).toBe(false)
      await attendre(DELAI_MS - 1)
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      await attendre(1)
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali retrouvé' })
    })

    it('un geste puis la fermeture avant 1,5 s : le brouillon retrouvé part au démontage', async () => {
      const { result, unmount } = ouvrir()
      act(() => { result.current.setField('ville', 'Rabat') })
      await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali retrouvé', ville: 'Rabat' })
    })

    it('le brouillon gardé pour une autre fiche n’est pas repris', () => {
      const { result } = ouvrir(LEAD_B)
      expect(result.current.state.restored).toBe(false)
      expect(result.current.field('nom')).toBe('Karim')
    })
  })
})

describe('quitter la fiche (leaveGuard)', () => {
  const quitter = async (result, action) => {
    let rendu
    await act(async () => { rendu = await result.current.leaveGuard(action) })
    return rendu
  }

  it('rien de modifié : la sortie se fait tout de suite, sans requête ni question', async () => {
    const action = vi.fn()
    const { result } = ouvrir()
    expect(await quitter(result, action)).toBe(true)
    expect(action).toHaveBeenCalledTimes(1)
    expect(crmApi.getLead).not.toHaveBeenCalled()
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(question.poser).not.toHaveBeenCalled()
  })

  it('brouillon en cours : la fiche est enregistrée (PATCH) sans être relue avant, puis la sortie se fait', async () => {
    const ordre = []
    const action = vi.fn(() => ordre.push('sortie'))
    crmApi.getLead.mockImplementation((id) => { ordre.push('GET'); return Promise.resolve({ data: { ...LIGNES[id] } }) })
    crmApi.updateLead.mockImplementation((id, corps) => {
      ordre.push('PATCH')
      return Promise.resolve({ data: { ...LIGNES[id], ...corps, date_modification: 'b' } })
    })
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(await quitter(result, action)).toBe(true)
    expect(ordre).toEqual(['PATCH', 'sortie'])
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B' })
    expect(question.poser).not.toHaveBeenCalled()
  })

  it('enregistrement en échec : la question est posée ; « Rester » garde la fiche et la saisie', async () => {
    crmApi.updateLead.mockRejectedValue(new Error('Network Error'))
    const action = vi.fn()
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(await quitter(result, action)).toBe(false)
    expect(question.poser).toHaveBeenCalledTimes(1)
    expect(question.poser).toHaveBeenCalledWith({
      title: 'Abandonner les modifications ?',
      description: "L'enregistrement a échoué. Quitter en abandonnant les modifications non enregistrées ?",
      confirmLabel: 'Abandonner',
      cancelLabel: 'Rester',
      destructive: true,
    })
    expect(action).not.toHaveBeenCalled()
    expect(result.current.field('nom')).toBe('Ali B')
    expect(result.current.dirty).toBe(true)
    expect(result.current.saveState).toBe('error')
    expect(toast.error).toHaveBeenCalledWith("Échec d'enregistrement — réessayez.")
    // Parti sans réponse : la copie retient aussi la valeur envoyée, pour reconnaître notre écriture au retour.
    expect(miroir(1)).toEqual({ draft: { nom: 'Ali B' }, note: '', base: { nom: 'Ali' }, envoye: { nom: ['Ali B'] } })
  })

  it('« Abandonner » : la sortie se fait, la saisie et son brouillon gardé en session sont jetés, rien ne repart à la fermeture', async () => {
    crmApi.updateLead.mockRejectedValue(new Error('Network Error'))
    question.poser.mockResolvedValue(true)
    const action = vi.fn()
    const { result, unmount } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(await quitter(result, action)).toBe(true)
    expect(action).toHaveBeenCalledTimes(1)
    expect(result.current.dirty).toBe(false)
    expect(result.current.field('nom')).toBe('Ali')
    expect(sessionStorage.getItem(CLE_MIROIR(1))).toBeNull()
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    await act(async () => { unmount(); await vi.advanceTimersByTimeAsync(0) })
    await attendre(10 * DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('refus du serveur (400) à la sortie : même question que pour une panne', async () => {
    crmApi.updateLead.mockRejectedValue({ response: { status: 400, data: { nom: ['Trop long.'] } } })
    const action = vi.fn()
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(await quitter(result, action)).toBe(false)
    expect(question.poser).toHaveBeenCalledTimes(1)
    expect(question.poser.mock.calls[0][0].title).toBe('Abandonner les modifications ?')
    expect(action).not.toHaveBeenCalled()
  })

  it('sans action à faire, la réponse dit seulement si l’on peut sortir', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('nom', 'Ali B') })
    expect(await quitter(result, undefined)).toBe(true)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  describe('en création', () => {
    it('rien de saisi : la sortie se fait tout de suite', async () => {
      const action = vi.fn()
      const { result } = ouvrir(null)
      expect(await quitter(result, action)).toBe(true)
      expect(action).toHaveBeenCalledTimes(1)
    })

    it('saisie en cours : la question « Quitter sans enregistrer ? » est posée ; « Rester » garde la saisie', async () => {
      const action = vi.fn()
      const { result } = ouvrir(null)
      act(() => { result.current.setField('nom', 'Nouveau') })
      expect(await quitter(result, action)).toBe(false)
      expect(question.poser).toHaveBeenCalledTimes(1)
      expect(question.poser).toHaveBeenCalledWith({
        title: 'Quitter sans enregistrer ?',
        description: 'Modifications non enregistrées — quitter cette page ?',
        confirmLabel: 'Quitter',
        cancelLabel: 'Rester',
        destructive: true,
      })
      expect(action).not.toHaveBeenCalled()
      expect(result.current.field('nom')).toBe('Nouveau')
      expect(crmApi.updateLead).not.toHaveBeenCalled()
    })

    it('« Quitter » : la sortie se fait et rien n’est créé ni enregistré en douce', async () => {
      question.poser.mockResolvedValue(true)
      const action = vi.fn()
      const { result } = ouvrir(null)
      act(() => { result.current.setField('nom', 'Nouveau') })
      expect(await quitter(result, action)).toBe(true)
      expect(action).toHaveBeenCalledTimes(1)
      expect(crmApi.updateLead).not.toHaveBeenCalled()
    })
  })
})

describe('L5F-237 — quitter un champ envoie tout de suite', () => {
  let poses = []
  const poser = (balise) => { const el = document.createElement(balise); document.body.appendChild(el); poses.push(el); return el }
  // Sortie de champ telle que le navigateur la dit, minuteurs avancés de 0 ms.
  const sortirDe = async (el) => { act(() => { fireEvent.focusOut(el) }); await attendre(0) }
  afterEach(() => { poses.forEach((el) => el.remove()); poses = [] })

  it.each(['input', 'textarea', 'select'])('sortie d’un <%s> : le PATCH part sans attendre 1,5 s, une seule fois', async (balise) => {
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await sortirDe(poser(balise))
    expect(crmApi.updateLead.mock.calls).toEqual([[1, { ville: 'Rabat' }]])
    await attendre(10 * DELAI_MS)   // le minuteur de la frappe ne renvoie pas
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(result.current.saveState).toBe('saved')
  })

  it('la valeur écrite par la sortie elle-même part avec l’envoi', async () => {
    const { result } = ouvrir()
    const champ = poser('input')
    champ.addEventListener('focusout', () => result.current.setField('ville', 'Rabat'))
    await sortirDe(champ)
    expect(crmApi.updateLead.mock.calls).toEqual([[1, { ville: 'Rabat' }]])
  })

  it('`quitterChamp()` fait la même chose pour un composant sans champ natif : un PATCH, tout de suite', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await act(async () => { result.current.quitterChamp(); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead.mock.calls).toEqual([[1, { ville: 'Rabat' }]])
    await attendre(10 * DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('sortie d’un bouton : rien ne part avant le délai', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await sortirDe(poser('button'))
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    await attendre(DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
  })

  it('rien de modifié : la sortie d’un champ n’envoie rien', async () => {
    ouvrir()
    await sortirDe(poser('input'))
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('brouillon retrouvé sans geste : la sortie d’un champ n’envoie rien', async () => {
    sessionStorage.setItem(CLE_MIROIR(1), JSON.stringify({ draft: { nom: 'Ali retrouvé' }, note: '' }))
    const { result } = ouvrir()
    await sortirDe(poser('input'))
    await act(async () => { result.current.quitterChamp(); await vi.advanceTimersByTimeAsync(0) })
    expect(result.current.dirty).toBe(true)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('en création : la sortie d’un champ n’envoie rien', async () => {
    const { result } = ouvrir(null)
    act(() => { result.current.setField('nom', 'Nouveau') })
    await sortirDe(poser('input'))
    await act(async () => { result.current.quitterChamp(); await vi.advanceTimersByTimeAsync(0) })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })
})

describe('L5F-236 — l’état d’enregistrement à dire', () => {
  it('rien de saisi : « repos »', () => {
    expect(ouvrir().result.current.etatEnregistrement).toBe('repos')
  })

  it('« modifie » dès la frappe, sans attendre le délai, alors que `saveState` reste « idle »', () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    expect(result.current.etatEnregistrement).toBe('modifie')
    expect(result.current.saveState).toBe('idle')
  })

  it('« enregistrement » pendant le vol, « enregistre » seulement après la réponse du serveur', async () => {
    let repondre
    crmApi.updateLead.mockImplementation((id, corps) => new Promise((resolve) => {
      repondre = () => resolve({ data: { ...LIGNES[id], ...corps } })
    }))
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await attendre(DELAI_MS)
    expect(result.current.etatEnregistrement).toBe('enregistrement')
    await attendre(10 * DELAI_MS)
    expect(result.current.etatEnregistrement).toBe('enregistrement')
    await act(async () => { repondre(); await vi.advanceTimersByTimeAsync(0) })
    expect(result.current.etatEnregistrement).toBe('enregistre')
    expect(result.current.saveState).toBe('saved')
  })

  it('une frappe pendant le vol : une fois la réponse reçue, « modifie » et non « enregistre »', async () => {
    let repondre
    crmApi.updateLead.mockImplementation((id, corps) => new Promise((resolve) => {
      repondre = () => resolve({ data: { ...LIGNES[id], ...corps } })
    }))
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await attendre(DELAI_MS)
    act(() => { result.current.setField('ville', 'Salé') })
    await act(async () => { repondre(); await vi.advanceTimersByTimeAsync(0) })
    expect(result.current.etatEnregistrement).toBe('modifie')
  })

  it('« erreur » après un échec', async () => {
    crmApi.updateLead.mockRejectedValue(new Error('Network Error'))
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await attendre(DELAI_MS)
    expect(result.current.etatEnregistrement).toBe('erreur')
    expect(result.current.saveState).toBe('error')
  })

  it('« conflit » tant qu’un champ tapé ici a changé ailleurs, puis l’état suit le choix', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD, ville: 'Tanger' } })
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await act(async () => { await result.current.refreshServer() })
    expect(result.current.conflits).toHaveLength(1)
    expect(result.current.etatEnregistrement).toBe('conflit')
    act(() => { result.current.prendreLaSienne('ville') })
    expect(result.current.etatEnregistrement).toBe('repos')
  })
})

// L5F-183 — le canal d'une fiche neuve : vide ou le dernier choisi, jamais « Visite » d'office.
describe('création — le canal', () => {
  beforeEach(() => { localStorage.clear() })

  it('sans choix : la charge de création porte `canal: null`, pas `walk_in`', () => {
    const { result } = ouvrir(null)
    expect(result.current.field('canal')).toBe('')
    expect(result.current.createPayload().canal).toBeNull()
  })

  it('le canal choisi part tel quel et sert de départ à la fiche neuve suivante', () => {
    const { result } = ouvrir(null)
    act(() => { result.current.setField('canal', 'salon') })
    expect(result.current.createPayload().canal).toBe('salon')
    act(() => { result.current.resetForCreate() })
    expect(result.current.field('canal')).toBe('salon')
    const suivante = ouvrir(null)
    expect(suivante.result.current.createPayload().canal).toBe('salon')
  })

  it('le canal vidé avant de créer n’est pas repris ensuite', () => {
    localStorage.setItem('l5f.lead.canal', 'salon')
    const { result } = ouvrir(null)
    act(() => { result.current.setField('canal', '') })
    expect(result.current.createPayload().canal).toBeNull()
    expect(ouvrir(null).result.current.field('canal')).toBe('')
  })
})
