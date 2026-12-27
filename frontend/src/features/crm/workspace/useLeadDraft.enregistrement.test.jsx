// Nouveau fichier car : aucun fichier de test ne fige l'enregistrement automatique de la fiche vu de l'API.
// `useLeadDraft.erreur400.test.jsx` ne traite que le refus (400 / 409), `useLeadDraft.changeStage.test.jsx` le changement
// d'étape et l'ordre des réponses entre fiches (courses), `useLeadDraft.refreshServer.test.jsx` la seule relecture, et
// `draftCore.test.mjs` le réducteur pur, sans réseau ni horloge. Ici : ce qui part (un seul PATCH, les seuls champs
// changés, 1,5 s après la dernière frappe, rien en création), le départ (fermer ou changer de lead envoie le brouillon,
// un brouillon retrouvé attend un geste), la question avant de quitter et l'avertissement « modifiée ailleurs ».
// Gel du comportement ACTUEL avant restructuration : un défaut constaté est écrit tel quel et dit « tel quel ».
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { AxiosError } from 'axios'
import { toast as toastGlobal } from 'sonner'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import { finDeCoupure } from '../../../lib/apiError'
import { toast } from '../../../ui'
import { NEW_STAGE, PIPELINE_STAGES } from '../stages'
import { updateLead } from '../store/crmSlice'
import { useLeadDraft, oublierEchanges, departLecture, marquerFicheLue } from './useLeadDraft'
import { LOGOUT_EVENT } from './leadPrefetch'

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

const attendre = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
// Le temps passe par pas d'une demi-seconde : l'écran se met à jour entre deux essais, comme en vrai (d'un seul bond, les
// envois répétés d'une panne ne se voient pas).
const patienter = async (ms) => {
  for (let reste = ms; reste > 0; reste -= 500) await attendre(Math.min(500, reste))
}
const ouvrir = (lead = LEAD, options = {}) => renderHook(
  ({ fiche }) => useLeadDraft(fiche, { mode: fiche ? 'edit' : 'create', currentUserId: 42, ...options }),
  { initialProps: { fiche: lead } },
)
const miroir = (id) => JSON.parse(sessionStorage.getItem(CLE_MIROIR(id)))

beforeEach(() => {
  oublierEchanges()   // un envoi laissé sans réponse par un test ne retient pas ceux du suivant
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
    expect(miroir(1)).toEqual({ draft: { nom: 'Ali B' }, note: '' })
    await attendre(DELAI_MS)
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(onSaved).toHaveBeenCalledWith({ ...LEAD, nom: 'Ali B', date_modification: 'b' })
    expect(sessionStorage.getItem(CLE_MIROIR(1))).toBeNull()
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

// Une fiche fermée laisse partir son envoi ; rouverte avant la réponse, elle repart d'une lecture d'AVANT cet envoi. Le serveur
// factice écrit en base quand on lui dit de répondre, et compte les envois en route en même temps.
describe('fiche fermée puis rouverte avant la réponse de l’envoi', () => {
  let base, enRoute, ensemble
  const villes = () => crmApi.updateLead.mock.calls.map(([, corps]) => corps.ville)
  const taper = (h, ville) => act(() => { h.result.current.setField('ville', ville) })
  const repondre = (issue = 'ok') => act(async () => { enRoute.shift()(issue); await vi.advanceTimersByTimeAsync(0) })
  // Première ouverture : « Rabat » est parti, sans réponse encore.
  const envoyerRabat = async () => {
    const h = ouvrir()
    taper(h, 'Rabat')
    await attendre(DELAI_MS)
    expect(villes()).toEqual(['Rabat'])
    return h
  }
  const rouvrir = () => ouvrir({ ...LEAD })
  beforeEach(() => {
    base = { ...LEAD }; enRoute = []; ensemble = 0
    crmApi.getLead.mockImplementation(() => Promise.resolve({ data: { ...base } }))
    crmApi.updateLead.mockImplementation((id, corps) => new Promise((ok, ko) => {
      enRoute.push((issue) => {
        if (issue !== 'ok') { ko(new Error('réseau')); return }
        base = { ...base, ...corps, date_modification: `${base.date_modification}+` }
        ok({ data: { ...base } })
      })
      ensemble = Math.max(ensemble, enRoute.length)
    }))
  })

  it('ancienne valeur remise avant de fermer : elle finit en base, à l’écran, et le brouillon n’est vidé qu’alors', async () => {
    const premiere = await envoyerRabat()
    taper(premiere, 'Fès')
    premiere.unmount()
    const h = rouvrir()
    await attendre(0)
    expect(miroir(1)).toEqual({ draft: { ville: 'Fès' }, note: '' })
    await repondre()
    expect(villes()).toEqual(['Rabat', 'Fès'])
    expect(miroir(1)).toEqual({ draft: { ville: 'Fès' }, note: '' })   // pas encore confirmé
    await repondre()
    expect(base.ville).toBe('Fès')
    expect(h.result.current.field('ville')).toBe('Fès')
    expect(h.result.current.dirty).toBe(false)
    expect(h.result.current.state.restored).toBe(false)
    expect(miroir(1)).toBeNull()
  })

  it('ancienne valeur retapée après la réouverture : elle part après la réponse, jamais deux envois à la fois', async () => {
    (await envoyerRabat()).unmount()
    const h = rouvrir()
    taper(h, 'Fès')
    expect(h.result.current.dirty).toBe(true)
    await attendre(10 * DELAI_MS)
    expect(villes()).toEqual(['Rabat'])
    await repondre(); await repondre()
    expect(villes()).toEqual(['Rabat', 'Fès'])
    expect(base.ville).toBe('Fès')
    expect(ensemble).toBe(1)
    expect(h.result.current.dirty).toBe(false)
  })

  it('ancienne valeur retapée puis fiche refermée aussitôt : elle part quand même', async () => {
    (await envoyerRabat()).unmount()
    const h = rouvrir()
    taper(h, 'Fès')
    h.unmount()
    await repondre(); await repondre()
    expect(base.ville).toBe('Fès')
    expect(miroir(1)).toBeNull()
  })

  it('valeur enregistrée après la réouverture : l’écran la montre, et la sortie ne dit pas « modifiée ailleurs »', async () => {
    (await envoyerRabat()).unmount()
    const h = rouvrir(); const fermer = vi.fn()
    act(() => { h.result.current.setField('nom', 'Ali B') })
    await act(async () => { h.result.current.leaveGuard(fermer) })
    expect(fermer).not.toHaveBeenCalled()
    await repondre(); await repondre()
    expect(h.result.current.state.stale).toBeNull()
    expect(fermer).toHaveBeenCalledTimes(1)
    expect(base).toMatchObject({ ville: 'Rabat', nom: 'Ali B' })
    expect(h.result.current.field('ville')).toBe('Rabat')
  })

  it('l’envoi échoue après la réouverture : la saisie reste à l’écran et dans le brouillon', async () => {
    (await envoyerRabat()).unmount()
    const h = rouvrir()
    await repondre('panne')
    expect(h.result.current.field('ville')).toBe('Rabat')
    expect(h.result.current.dirty).toBe(true)
    expect(miroir(1)).toEqual({ draft: { ville: 'Rabat' }, note: '' })
    h.unmount()
  })

  // Ouverture par adresse : la page lit la fiche, puis la passe au moteur. L'écriture de la fiche fermée croise cette lecture.
  describe('la page a lu la fiche avant la fin de cet envoi', () => {
    const partir = () => { const depart = departLecture(1); const lue = { ...base }; return () => marquerFicheLue(lue, depart) }
    const ouvrirLue = (fiche) => {
      const h = ouvrir(fiche)
      act(() => { h.result.current.loadFresh(1) })
      return h
    }

    it('réponse arrivée avant l’ouverture : la valeur enregistrée est à l’écran dès le premier rendu, puis relue', async () => {
      (await envoyerRabat()).unmount()
      const arriver = partir()
      await repondre()
      const h = ouvrirLue(arriver())
      expect(h.result.current.field('ville')).toBe('Rabat')
      await attendre(0)
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      expect(h.result.current.field('ville')).toBe('Rabat')
      taper(h, 'Fès')   // la valeur lue avant l'envoi : une vraie correction
      await attendre(DELAI_MS); await repondre()
      expect(base.ville).toBe('Fès')
    })

    it('ancienne valeur retapée puis fiche refermée avant la relecture : elle part', async () => {
      (await envoyerRabat()).unmount()
      const arriver = partir()
      await repondre()
      const h = ouvrirLue(arriver())
      taper(h, 'Fès')
      h.unmount()
      await attendre(0); await repondre()
      expect(base.ville).toBe('Fès')
      expect(miroir(1)).toBeNull()
    })

    it('réponse arrivée après l’ouverture : une relecture suit, jamais avant la réponse', async () => {
      (await envoyerRabat()).unmount()
      const h = ouvrirLue(partir()())
      await attendre(0)
      expect(crmApi.getLead).not.toHaveBeenCalled()
      await repondre()
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      expect(h.result.current.field('ville')).toBe('Rabat')
      expect(h.result.current.dirty).toBe(false)
    })

    it('étape changée puis fiche fermée : l’étape enregistrée est à l’écran, et l’ancienne peut être remise', async () => {
      const [avant, apres] = PIPELINE_STAGES
      const premiere = ouvrir()
      act(() => { premiere.result.current.changeStage(apres) })
      await attendre(0)
      expect(enRoute).toHaveLength(1)
      premiere.unmount()
      const arriver = partir()
      await repondre()
      const h = ouvrirLue(arriver())
      expect(h.result.current.field('stage')).toBe(apres)
      await attendre(0)
      expect(h.result.current.field('stage')).toBe(apres)
      question.poser.mockResolvedValue(true)   // revenir en arrière se confirme
      act(() => { h.result.current.changeStage(avant) })
      await attendre(0); await repondre()
      expect(base.stage).toBe(avant)
    })

    it('aucun envoi pendant la lecture : la fiche lue par la page n’est pas redemandée', async () => {
      (await envoyerRabat()).unmount()
      await repondre()
      const h = ouvrirLue(partir()())
      await attendre(0)
      expect(crmApi.getLead).not.toHaveBeenCalled()
      expect(h.result.current.field('ville')).toBe('Rabat')
    })

    // Le kanban et la fenêtre « perdu » écrivent par le store, sans passer par la fiche.
    const deplacerDansLeKanban = (stage) => { updateLead({ id: 1, data: { stage } })(vi.fn(), () => ({}), undefined) }

    it('étape changée dans le kanban pendant cette lecture : la fiche se relit après la réponse et montre la nouvelle', async () => {
      const [, apres] = PIPELINE_STAGES
      const arriver = partir()
      deplacerDansLeKanban(apres)
      await attendre(0)
      const h = ouvrirLue(arriver())
      await repondre()
      await attendre(0)
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      expect(h.result.current.field('stage')).toBe(apres)
    })

    it('étape du kanban enregistrée avant l’arrivée de cette lecture : la nouvelle est à l’écran dès le premier rendu', async () => {
      const [, apres] = PIPELINE_STAGES
      const arriver = partir()
      deplacerDansLeKanban(apres)
      await attendre(0)
      await repondre()
      const h = ouvrirLue(arriver())
      expect(h.result.current.field('stage')).toBe(apres)
      await attendre(0)
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      expect(h.result.current.field('stage')).toBe(apres)
    })

    it('écriture du kanban refusée : l’enregistrement de la fiche n’en est pas retenu', async () => {
      const h = ouvrir()
      deplacerDansLeKanban(PIPELINE_STAGES[1])
      await attendre(0)
      taper(h, 'Rabat')
      await attendre(DELAI_MS - 1)
      expect(enRoute).toHaveLength(1)
      await repondre('panne'); await attendre(1); await repondre()
      expect(base).toMatchObject({ ville: 'Rabat', stage: NEW_STAGE })
      expect(h.result.current.dirty).toBe(false)
    })

    it('brouillon gardé déjà égal à la fiche lue : rien à envoyer ni à relire, le brouillon est vidé', async () => {
      sessionStorage.setItem(CLE_MIROIR(1), JSON.stringify({ draft: { ville: 'Fès' }, note: '' }))
      const h = ouvrirLue(partir()())
      await attendre(0)
      expect(h.result.current.dirty).toBe(false)
      expect(miroir(1)).toBeNull()
      expect(crmApi.getLead).not.toHaveBeenCalled()
    })
  })

  // Le corps de la fiche est masqué tant que `loadFresh` n'a pas rendu la main (LeadWorkspace).
  const relireALOuverture = (h) => {
    const suite = { rendue: false }
    act(() => { h.result.current.loadFresh(1).then(() => { suite.rendue = true }) })
    return suite
  }

  it('envoi sans réponse : la fiche s’affiche après 1 s, dite non relue et complétée, puis se relit seule à la réponse', async () => {
    (await envoyerRabat()).unmount()
    base = { ...base, email: 'essai@example.com', stage: PIPELINE_STAGES[1] }   // ce que la ligne de liste ne sait pas
    const h = rouvrir()
    const relecture = relireALOuverture(h)
    await attendre(500)
    expect(relecture.rendue).toBe(false)
    await attendre(600)
    expect(relecture.rendue).toBe(true)
    expect(h.result.current.state.nonRelue).toBe(true)
    expect(h.result.current.field('email')).toBe('essai@example.com')
    expect(h.result.current.field('stage')).toBe(PIPELINE_STAGES[1])
    expect(h.result.current.field('ville')).toBe('Rabat')   // la saisie en route reste à l'écran et dans le brouillon
    expect(miroir(1)).toEqual({ draft: { ville: 'Rabat' }, note: '' })
    base = { ...base, email: 'neuf@example.com' }
    await repondre()
    expect(h.result.current.state.nonRelue).toBe(false)
    expect(h.result.current.field('email')).toBe('neuf@example.com')
    expect(miroir(1)).toBeNull()
  })

  it('envoi qui répond avant 1 s : une seule relecture, après lui, sans avertissement', async () => {
    (await envoyerRabat()).unmount()
    const h = rouvrir()
    const relecture = relireALOuverture(h)
    await attendre(900)
    expect(crmApi.getLead).not.toHaveBeenCalled()
    await repondre()
    expect(relecture.rendue).toBe(true)
    await attendre(5000)
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    expect(h.result.current.state.nonRelue).toBe(false)
    expect(h.result.current.field('ville')).toBe('Rabat')
  })

  it('réponse à 0,9 s et relecture lente : la fiche attend sa relecture, jamais une ligne ancienne montrée sans le dire', async () => {
    (await envoyerRabat()).unmount()
    crmApi.getLead.mockImplementation(() => new Promise((ok) => { setTimeout(() => ok({ data: { ...base } }), 500) }))
    const relecture = relireALOuverture(rouvrir())
    await attendre(900)
    await repondre()
    await attendre(300)
    expect(relecture.rendue).toBe(false)
    await attendre(300)
    expect(relecture.rendue).toBe(true)
  })

  it('lecture faite pendant l’attente et revenue après la réponse : elle n’écrase pas ce qui vient d’être enregistré', async () => {
    (await envoyerRabat()).unmount()
    const lectures = []
    crmApi.getLead.mockImplementation(() => new Promise((ok) => { const lue = { ...base }; lectures.push(() => ok({ data: lue })) }))
    const h = rouvrir()
    relireALOuverture(h)
    await attendre(1100)
    expect(lectures).toHaveLength(1)
    await repondre()
    expect(lectures).toHaveLength(2)
    await act(async () => { lectures[1](); await vi.advanceTimersByTimeAsync(0); lectures[0](); await vi.advanceTimersByTimeAsync(0) })
    expect(h.result.current.field('ville')).toBe('Rabat')
    expect(h.result.current.dirty).toBe(false)
    expect(h.result.current.state.nonRelue).toBe(false)
  })

  // Kanban, liste et fenêtre « perdu » écrivent par le store : une écriture de plus sur le même lead, à côté de celles de la fiche.
  describe('le store écrit ce lead en même temps', () => {
    const ecrireParLeStore = async (data) => {
      updateLead({ id: 1, data })(vi.fn(), () => ({}), undefined)
      await attendre(0)
    }
    const [, ETAPE] = PIPELINE_STAGES

    it('la fiche fermée et la liste écrivent le même champ ; rouverte, la valeur choisie en dernier est enregistrée', async () => {
      (await envoyerRabat()).unmount()
      await ecrireParLeStore({ ville: 'Agadir' })
      const h = rouvrir()
      taper(h, 'Agadir'); taper(h, 'Rabat')
      await repondre()
      expect(h.result.current.dirty).toBe(true)   // « Rabat » est enregistrée, mais « Agadir » va la remplacer
      await repondre()
      expect(base.ville).toBe('Agadir')
      await attendre(DELAI_MS); await repondre()
      expect(base.ville).toBe('Rabat')
      expect(h.result.current.field('ville')).toBe('Rabat')
      expect(h.result.current.dirty).toBe(false)
    })

    it.each(['fiche restée ouverte', 'fiche fermée'])('valeur d’origine remise pendant que la liste écrit le champ, %s : elle part après la réponse', async (cas) => {
      const h = ouvrir()
      await ecrireParLeStore({ ville: 'Rabat' })
      taper(h, 'Agadir'); taper(h, 'Fès')
      if (cas === 'fiche fermée') h.unmount()
      await attendre(5 * DELAI_MS)
      expect(villes()).toEqual(['Rabat'])
      await repondre()
      await attendre(DELAI_MS); await repondre()
      expect(base.ville).toBe('Fès')
      expect(miroir(1)).toBeNull()
    })

    it.each(['fiche restée ouverte', 'fiche fermée'])('écriture de la liste sans réponse, valeur d’origine remise, %s : relue, rien n’écrase le collègue', async (cas) => {
      const h = ouvrir()
      await ecrireParLeStore({ ville: 'Rabat' })
      taper(h, 'Agadir'); taper(h, 'Fès')
      if (cas === 'fiche fermée') h.unmount()
      base = { ...base, ville: 'Tanger' }   // un collègue
      await repondre('panne')
      await attendre(DELAI_MS); await attendre(DELAI_MS)
      expect(villes()).toEqual(['Rabat'])
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      expect(miroir(1)).toBeNull()
      if (cas === 'fiche restée ouverte') expect(h.result.current.field('ville')).toBe('Tanger')
    })

    it('écriture du kanban sans réponse : la saisie de la fiche part à son heure, au plus 1,5 s après le kanban', async () => {
      const h = ouvrir()
      await ecrireParLeStore({ stage: ETAPE })
      taper(h, 'Rabat')
      await attendre(DELAI_MS)
      expect(villes()).toEqual([undefined, 'Rabat'])
      h.unmount()
    })

    it('écriture du kanban sans réponse : quitter la fiche n’attend pas plus, sans « modifiée ailleurs »', async () => {
      const h = ouvrir()
      await ecrireParLeStore({ stage: ETAPE })
      base = { ...base, stage: ETAPE, date_modification: 'a+' }   // écrite, mais la réponse tarde
      taper(h, 'Rabat')
      const sortir = vi.fn()
      act(() => { h.result.current.leaveGuard(sortir) })
      await attendre(DELAI_MS)
      expect(villes()).toEqual([undefined, 'Rabat'])
      enRoute.pop()('ok')
      await attendre(0)
      expect(sortir).toHaveBeenCalledTimes(1)
      expect(h.result.current.state.stale).toBeNull()
      expect(base).toMatchObject({ ville: 'Rabat', stage: ETAPE })
    })

    it('réponses croisées de la fiche fermée et de la liste ; rouverte, la valeur choisie en dernier est enregistrée', async () => {
      const reponses = []
      crmApi.updateLead.mockReset().mockImplementation(() => new Promise((ok) => { reponses.push(ok) }))
      const ecrite = (ville, date_modification) => ({ data: { ...LEAD, ville, date_modification } })
      const fermee = ouvrir()
      taper(fermee, 'Rabat')
      fermee.unmount()
      await attendre(0)
      await ecrireParLeStore({ ville: 'Agadir' })
      const h = rouvrir()
      taper(h, 'Agadir'); taper(h, 'Rabat')
      reponses[1](ecrite('Agadir', 'c')); await attendre(0)   // écrite en second, rendue en premier
      reponses[0](ecrite('Rabat', 'b')); await attendre(0)
      expect(h.result.current.field('ville')).toBe('Rabat')
      expect(h.result.current.dirty).toBe(true)
      await attendre(DELAI_MS)
      expect(villes()).toEqual(['Rabat', 'Agadir', 'Rabat'])
    })

    it('réponse du kanban arrivée après celle d’un envoi plus récent : la fiche garde le plus récent', async () => {
      const h = ouvrir()
      const kanban = { ...LEAD, ville: 'Agadir', stage: ETAPE, date_modification: 'b' }
      let repondreAuKanban
      crmApi.updateLead.mockReset()
        .mockImplementationOnce(() => new Promise((ok) => { repondreAuKanban = ok }))
        .mockResolvedValueOnce({ data: { ...kanban, ville: 'Rabat', date_modification: 'c' } })
      await ecrireParLeStore({ ville: 'Agadir', stage: ETAPE })
      taper(h, 'Rabat')
      await attendre(DELAI_MS)
      expect(villes()).toEqual(['Agadir', 'Rabat'])
      repondreAuKanban({ data: kanban })
      await attendre(0)
      expect(h.result.current.field('ville')).toBe('Rabat')
      expect(h.result.current.field('stage')).toBe(ETAPE)
      expect(h.result.current.dirty).toBe(false)
    })
  })
})

// Ce que l'utilisateur veut pour un champ (sa dernière frappe) est à enregistrer tant que le SERVEUR ne l'a pas confirmé. Une
// copie périmée (ligne de liste, lecture d'avant), même si elle montre déjà cette valeur, ne le confirme pas.
describe('valeur voulue, égale à une copie périmée de la fiche', () => {
  const LECTURE_MS = 200
  let base, enRoute, perdues
  const taper = (h, ville) => act(() => { h.result.current.setField('ville', ville) })
  const repondre = (issue = 'ok') => act(async () => { enRoute.shift()(issue); await vi.advanceTimersByTimeAsync(0) })
  const rouvrir = () => {   // depuis la ligne de liste d'AVANT les enregistrements, relue à l'ouverture comme à l'écran
    const h = ouvrir({ ...LEAD })
    act(() => { h.result.current.loadFresh(1) })
    return h
  }
  beforeEach(() => {
    base = { ...LEAD }; enRoute = []; perdues = 0
    crmApi.getLead.mockImplementation(() => new Promise((ok) => {
      const lue = { ...base }
      setTimeout(() => ok({ data: lue }), LECTURE_MS)
    }))
    crmApi.updateLead.mockImplementation((id, corps) => new Promise((ok, ko) => {
      enRoute.push((issue) => {
        base = { ...base, ...corps, date_modification: `${base.date_modification}+` }   // écrit, même si la réponse se perd
        if (issue === 'perdue') { perdues += 1; ko(new Error('réseau')) } else ok({ data: { ...base } })
      })
    }))
  })
  afterEach(() => { vi.restoreAllMocks() })

  // « Rabat » est en base ; la liste montre encore « Fès ». Une étape part, « Fès » est remis pendant ce temps, on ferme.
  const remettreFesPuisFermer = async () => {
    const h = ouvrir()
    taper(h, 'Rabat')
    await attendre(DELAI_MS); await repondre()
    expect(base.ville).toBe('Rabat')
    act(() => { h.result.current.changeStage(PIPELINE_STAGES[1]) })
    await attendre(0)
    taper(h, 'Fès')
    h.unmount()
  }

  it.each([['refermée avant sa relecture', true], ['laissée ouverte', false]])(
    'remise pendant un autre envoi, fiche rouverte depuis la liste puis %s : elle finit en base', async (_, refermee) => {
      await remettreFesPuisFermer()
      const h = rouvrir()
      await attendre(100)
      if (refermee) h.unmount()
      expect(miroir(1)).toEqual({ draft: { ville: 'Fès' }, note: '' })
      await repondre()
      expect(enRoute).toHaveLength(1)
      await repondre()
      await attendre(10 * DELAI_MS)
      expect(base.ville).toBe('Fès')
      expect(miroir(1)).toBeNull()
      if (!refermee) expect(h.result.current.dirty).toBe(false)
    })

  it('session du navigateur indisponible : la valeur voulue est gardée quand même et finit en base', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('stockage bloqué') })
    await remettreFesPuisFermer()
    rouvrir().unmount()
    await repondre()
    expect(enRoute).toHaveLength(1)
    await repondre()
    expect(base.ville).toBe('Fès')
  })

  // La valeur dont une frappe se distingue est la dernière que le serveur a CONFIRMÉE, pas celle de la ligne de liste.
  it.each([['enregistrée par cette fiche', true, 'Fès'], ['écrite par un collègue', false, 'Rabat']])(
    '« Rabat » %s ; « Fès » retapé après la réouverture, avant la relecture, puis fiche refermée', async (_, parNous, enBase) => {
      if (parNous) {
        const premiere = ouvrir()
        taper(premiere, 'Rabat')
        await attendre(DELAI_MS); await repondre()
        premiere.unmount()
      } else base = { ...LEAD, ville: 'Rabat', date_modification: `${LEAD.date_modification}+` }
      const h = rouvrir()
      taper(h, 'Tanger'); taper(h, 'Fès')
      h.unmount()
      await attendre(0)
      expect(enRoute).toHaveLength(parNous ? 1 : 0)
      if (parNous) await repondre()
      expect(base.ville).toBe(enBase)
      expect(miroir(1)).toBeNull()
    })

  it('réponse perdue après l’écriture, puis ancienne valeur remise : relue, puis elle repart', async () => {
    const h = ouvrir()
    taper(h, 'Rabat')
    await attendre(DELAI_MS)
    taper(h, 'Fès')
    await repondre('perdue')
    expect(base.ville).toBe('Rabat')
    expect(h.result.current.dirty).toBe(false)   // rien ne part sans relire
    await attendre(DELAI_MS + LECTURE_MS)
    expect(h.result.current.dirty).toBe(true)
    await attendre(10 * DELAI_MS)   // l'envoi suivant attend la reprise après une panne
    await repondre()
    expect(base.ville).toBe('Fès')
    expect(h.result.current.dirty).toBe(false)
  })

  it('réponse perdue de la fiche déjà fermée, ancienne valeur retapée à la réouverture : relue, puis elle repart', async () => {
    const premiere = ouvrir()
    taper(premiere, 'Rabat')
    premiere.unmount()
    const h = rouvrir()
    taper(h, 'Fès')
    await repondre('perdue')
    expect(perdues).toBe(1)
    expect(h.result.current.dirty).toBe(false)
    await attendre(10 * DELAI_MS)
    await attendre(10 * DELAI_MS)
    await repondre()
    expect(base.ville).toBe('Fès')
  })

  it('relue au serveur, la valeur voulue y est déjà : rien ne part et le brouillon gardé est vidé', async () => {
    sessionStorage.setItem(CLE_MIROIR(1), JSON.stringify({ draft: { ville: 'Fès' }, note: '' }))
    const h = rouvrir()
    await attendre(0)
    expect(miroir(1)).toEqual({ draft: { ville: 'Fès' }, note: '' })   // la ligne de liste ne suffit pas
    await attendre(LECTURE_MS)
    expect(h.result.current.dirty).toBe(false)
    expect(miroir(1)).toBeNull()
    expect(enRoute).toHaveLength(0)
  })
})

// Un envoi resté sans réponse a peut-être été écrit. La valeur d'origine remise ensuite n'est jamais envoyée sans relire : elle
// ne part que si le serveur porte la valeur de cet envoi. Sinon un collègue a pu écrire, et sa valeur reste.
describe('valeur remise à l’origine après un envoi sans réponse', () => {
  const CLE_DOUTE = 'taqinor.lead.doute.1'
  let base, envoi, lecture, repondre
  const taper = (h, valeurs) => act(() => { Object.entries(valeurs).forEach(([k, v]) => h.result.current.setField(k, v)) })
  const collegue = (ville) => { base = { ...base, ville, date_modification: `${base.date_modification}+` } }
  const ecrire = (corps) => { base = { ...base, ...corps, date_modification: `${base.date_modification}+` }; return { ...base } }
  const envois = () => crmApi.updateLead.mock.calls.map(([, corps]) => corps)
  const rouvrir = () => { const h = ouvrir({ ...LEAD }); act(() => { h.result.current.loadFresh(1) }); return h }
  const sortir = async (h) => { const action = vi.fn(); await act(async () => { await h.result.current.leaveGuard(action) }); return action }
  beforeEach(() => {
    base = { ...LEAD }; envoi = 'ok'; lecture = 'ok'
    crmApi.getLead.mockImplementation(async () => { if (lecture !== 'ok') throw new Error('réseau'); return { data: { ...base } } })
    crmApi.updateLead.mockImplementation(async (id, corps) => {
      // La réponse attend `repondre`. « rangé » : écrit au départ, elle rend la fiche d'alors. « en route » : elle se perd,
      // l'envoi écrit à ce moment-là ('écrit') ou jamais.
      if (envoi === 'rangé') { const rendue = ecrire(corps); return new Promise((ok) => { repondre = () => ok({ data: rendue }) }) }
      if (envoi === 'en route') {
        return new Promise((ok, ko) => { repondre = (issue) => { if (issue === 'écrit') ecrire(corps); ko(new Error('réseau')) } })
      }
      if (typeof envoi === 'number') throw Object.assign(new Error('refus'), { response: { status: envoi, data: { detail: 'refus' } } })
      if (envoi !== 'jamais écrit') base = { ...base, ...corps, date_modification: `${base.date_modification}+` }
      if (envoi !== 'ok') throw new Error('réseau')
      return { data: { ...base } }
    })
  })
  // « Rabat » part, sans réponse ; « Fès », la valeur d'origine, est remise.
  const remettre = async (issue, h = ouvrir()) => {
    envoi = issue
    taper(h, { ville: 'Rabat' })
    await attendre(DELAI_MS)
    expect(envois()).toEqual([{ ville: 'Rabat' }])
    taper(h, { ville: 'Fès' })
    return h
  }

  it('jamais écrit, un collègue a mis Agadir : relue une fois, rien ne part, Agadir s’affiche, sortie sans question', async () => {
    const h = await remettre('jamais écrit')
    expect(h.result.current.dirty).toBe(false)
    expect(h.result.current.saveState).toBe('idle')
    collegue('Agadir'); envoi = 'ok'
    await attendre(20 * DELAI_MS)
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    expect(envois()).toHaveLength(1)
    expect(base.ville).toBe('Agadir')
    expect(h.result.current.field('ville')).toBe('Agadir')
    expect(await sortir(h)).toHaveBeenCalledTimes(1)
    expect(question.poser).not.toHaveBeenCalled()
    expect(miroir(1)).toBeNull()
    expect(sessionStorage.getItem(CLE_DOUTE)).toBeNull()
  })

  it.each([['fiche ouverte', false], ['fiche fermée aussitôt', true]])(
    'écrit malgré la panne (%s) : relue, puis « Fès » est renvoyé', async (_, fermee) => {
      const h = await remettre('écrit')
      envoi = 'ok'
      if (fermee) h.unmount()
      await attendre(10 * DELAI_MS)
      await attendre(10 * DELAI_MS)
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      expect(envois()).toEqual([{ ville: 'Rabat' }, { ville: 'Fès' }])
      expect(base.ville).toBe('Fès')
      expect(miroir(1)).toBeNull()
      expect(sessionStorage.getItem(CLE_DOUTE)).toBeNull()
    })

  it('jamais écrit et personne n’a rien changé : relue une fois, rien ne part', async () => {
    const h = await remettre('jamais écrit')
    envoi = 'ok'
    await attendre(20 * DELAI_MS)
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    expect(envois()).toHaveLength(1)
    expect(h.result.current.field('ville')).toBe('Fès')
    expect(sessionStorage.getItem(CLE_DOUTE)).toBeNull()
  })

  it('fiche fermée pendant la panne, puis rouverte après un collègue : la note tapée part seule', async () => {
    lecture = 'panne'
    const premiere = await remettre('jamais écrit')
    premiere.unmount()
    await attendre(0)
    expect(miroir(1)).toBeNull()
    expect(JSON.parse(sessionStorage.getItem(CLE_DOUTE)).ville.valeurs).toEqual(['Rabat'])
    collegue('Agadir'); envoi = 'ok'; lecture = 'ok'
    const h = rouvrir()
    expect(h.result.current.state.restored).toBe(false)
    await attendre(0)
    expect(h.result.current.field('ville')).toBe('Agadir')
    taper(h, { note: 'n9' })
    await attendre(DELAI_MS)
    expect(envois().slice(1)).toEqual([{ note: 'n9' }])
    expect(base.ville).toBe('Agadir')
  })

  // La même fiche, rouverte depuis une ligne de liste À JOUR : l'écran montre « Agadir », et « Fès » y est une vraie saisie.
  it.each([['relecture encore en échec', 'panne'], ['relecture rendue après la frappe', 'ok']])(
    'fiche fermée pendant la panne, rouverte depuis une ligne à jour (%s) : « Fès » retapé par-dessus « Agadir » part', async (_, relecture) => {
      lecture = 'panne'
      const premiere = await remettre('jamais écrit')
      premiere.unmount()
      await attendre(0)
      collegue('Agadir'); envoi = 'ok'; lecture = relecture
      const h = ouvrir({ ...base })
      act(() => { h.result.current.loadFresh(1) })
      expect(h.result.current.field('ville')).toBe('Agadir')
      taper(h, { ville: 'Fès' })
      expect(h.result.current.dirty).toBe(true)
      await attendre(DELAI_MS)
      expect(envois().slice(1)).toEqual([{ ville: 'Fès' }])
      expect(base.ville).toBe('Fès')
      expect(h.result.current.field('ville')).toBe('Fès')
      expect(h.result.current.saveState).toBe('saved')
      await attendre(20 * DELAI_MS)
      expect(envois()).toHaveLength(2)
      expect(sessionStorage.getItem(CLE_DOUTE)).toBeNull()
    })

  it('écrit malgré la panne, origine remise, relecture en échec : la fiche se dit non relue ; « Réessayer » tranche', async () => {
    const h = await remettre('écrit')
    lecture = 'panne'; envoi = 'ok'
    await attendre(10 * DELAI_MS)
    expect(base.ville).toBe('Rabat')
    expect(h.result.current.field('ville')).toBe('Fès')
    expect(h.result.current.state.nonRelue).toBe(true)   // l'écran ne dit pas ce que le serveur a : il le signale
    lecture = 'ok'
    await act(async () => { await h.result.current.loadFresh(1) })   // le « Réessayer » de l'avertissement
    await attendre(DELAI_MS)
    expect(h.result.current.state.nonRelue).toBe(false)
    expect(envois()).toEqual([{ ville: 'Rabat' }, { ville: 'Fès' }])
    expect(base.ville).toBe('Fès')
  })

  // « Fès » ramené par la relecture attend un geste. Fiche refermée sans geste : il reste un doute, relu à l'ouverture suivante.
  it.each([['un collègue a écrit entre-temps : sa valeur reste, seule la note part', 'Agadir'], ['personne n’a écrit : « Fès » est reproposé et part avec la note', null]])(
    'origine ramenée par la relecture, fiche refermée sans geste, puis rouverte — %s', async (_, ecrite) => {
      lecture = 'panne'
      const premiere = await remettre('écrit')
      premiere.unmount()
      await attendre(0)
      envoi = 'ok'; lecture = 'ok'
      const deuxieme = rouvrir()
      await attendre(10 * DELAI_MS)
      expect(deuxieme.result.current.field('ville')).toBe('Fès')
      expect(deuxieme.result.current.state.restored).toBe(true)
      deuxieme.unmount()
      await attendre(10 * DELAI_MS)
      expect(envois()).toHaveLength(1)
      if (ecrite) collegue(ecrite)
      const h = rouvrir()
      await attendre(10 * DELAI_MS)
      expect(h.result.current.field('ville')).toBe(ecrite || 'Fès')
      expect(h.result.current.state.restored).toBe(!ecrite)
      taper(h, { note: 'n9' })
      await attendre(DELAI_MS)
      expect(envois().slice(1)).toEqual([ecrite ? { note: 'n9' } : { ville: 'Fès', note: 'n9' }])
      expect(base.ville).toBe(ecrite || 'Fès')
    })

  // « Agadir » vole encore quand « Fès » est remis : cette valeur n'est pas une saisie, et le reste après une réouverture.
  it.each([['jamais écrit : la valeur du collègue reste', 'perdu', 'Rabat'], ['écrit : « Fès » repart', 'écrit', 'Fès']])(
    'origine remise pendant un envoi encore en route, fiche refermée, un collègue écrit, rouverte depuis une ligne à jour — envoi %s', async (_, issue, finale) => {
      envoi = 'en route'
      const premiere = ouvrir()
      taper(premiere, { ville: 'Agadir' })
      premiere.unmount()
      await attendre(0)
      expect(envois()).toEqual([{ ville: 'Agadir' }])
      envoi = 'ok'
      const deuxieme = ouvrir({ ...LEAD })
      taper(deuxieme, { ville: 'Fès' })
      deuxieme.unmount()
      await attendre(0)
      if (issue === 'perdu') collegue('Rabat')
      const h = ouvrir({ ...base, ville: issue === 'perdu' ? 'Rabat' : 'Fès' })
      taper(h, { note: 'n9' })
      await attendre(DELAI_MS)
      expect(envois()).toHaveLength(1)             // les écritures d'un lead se suivent : la note attend la réponse
      await act(async () => { repondre(issue); await vi.advanceTimersByTimeAsync(0) })
      await attendre(10 * DELAI_MS)
      expect(Object.assign({}, ...envois().slice(1))).toEqual(issue === 'écrit' ? { ville: 'Fès', note: 'n9' } : { note: 'n9' })
      expect(base.ville).toBe(finale)
      expect(h.result.current.field('ville')).toBe(finale)
    })

  // La même remise, tapée sur la fiche même qui envoie « Agadir », refermée avant la réponse.
  it.each([['jamais écrit : la valeur du collègue reste', 'perdu', 'Rabat'], ['écrit : « Fès » repart', 'écrit', 'Fès']])(
    'origine remise pendant son propre envoi encore en route, fiche refermée, un collègue écrit, rouverte depuis une ligne à jour — envoi %s', async (_, issue, finale) => {
      envoi = 'en route'
      const premiere = ouvrir()
      taper(premiere, { ville: 'Agadir' })
      await attendre(DELAI_MS)
      expect(envois()).toEqual([{ ville: 'Agadir' }])
      taper(premiere, { ville: 'Fès' })
      premiere.unmount()
      await attendre(0)
      envoi = 'ok'
      if (issue === 'perdu') collegue('Rabat')
      const h = ouvrir({ ...base, ville: issue === 'perdu' ? 'Rabat' : 'Fès' })
      taper(h, { note: 'n9' })
      await attendre(DELAI_MS)
      expect(envois()).toHaveLength(1)
      await act(async () => { repondre(issue); await vi.advanceTimersByTimeAsync(0) })
      await attendre(10 * DELAI_MS)
      expect(Object.assign({}, ...envois().slice(1))).toEqual(issue === 'écrit' ? { ville: 'Fès', note: 'n9' } : { note: 'n9' })
      expect(base.ville).toBe(finale)
      expect(h.result.current.field('ville')).toBe(finale)
    })

  // La ligne ouverte a été lue APRÈS l'envoi rangé : la réponse de cet envoi, plus ancienne, ne dit rien de plus qu'elle.
  it.each([['personne n’écrit ensuite', null], ['un collègue écrit ensuite', 'Agadir']])(
    'envoi rangé, un collègue remet l’origine, fiche rouverte depuis une ligne à jour, origine retapée : la réponse plus ancienne ne la renvoie pas — %s', async (_, ensuite) => {
      envoi = 'rangé'
      const premiere = ouvrir()
      taper(premiere, { ville: 'Rabat' })
      premiere.unmount()
      await attendre(0)
      expect(envois()).toEqual([{ ville: 'Rabat' }])
      collegue('Fès'); envoi = 'ok'
      const h = ouvrir({ ...base })
      expect(h.result.current.field('ville')).toBe('Rabat')
      taper(h, { ville: 'Fès' })
      if (ensuite) collegue(ensuite)
      await act(async () => { repondre(); await vi.advanceTimersByTimeAsync(0) })
      await attendre(10 * DELAI_MS)
      expect(envois()).toHaveLength(1)
      expect(base.ville).toBe(ensuite || 'Fès')
    })

  // La réponse d'un envoi parti AVANT la saisie rend la fiche d'alors : elle ne dit pas qu'un brouillon retrouvé est enregistré.
  it('saisie par-dessus la valeur d’un collègue, fiche fermée en panne puis rouverte depuis une ligne ancienne : la réponse d’un envoi plus ancien ne l’efface pas', async () => {
    envoi = 'rangé'
    const premiere = ouvrir()
    taper(premiere, { ville: 'Rabat' })
    premiere.unmount()
    await attendre(0)
    ecrire({ nom: 'Cid' })                       // un collègue, après l'envoi rangé
    envoi = 503; lecture = 'panne'
    const deuxieme = ouvrir({ ...base })         // ligne à jour : « Cid » à l'écran
    taper(deuxieme, { nom: 'Ali' })
    deuxieme.unmount()
    await attendre(0)
    const h = ouvrir({ ...LEAD, ville: 'Rabat' })   // ligne d'avant le collègue, relecture en panne
    act(() => { h.result.current.loadFresh(1) })
    await act(async () => { repondre(); await vi.advanceTimersByTimeAsync(0) })
    await attendre(DELAI_MS)
    expect(miroir(1)?.draft).toEqual({ nom: 'Ali' })
    expect(h.result.current.field('nom')).toBe('Ali')
    envoi = 'ok'; lecture = 'ok'
    taper(h, { note: 'n9' })
    await attendre(20 * DELAI_MS)
    expect(base.nom).toBe('Ali')
    expect(h.result.current.field('nom')).toBe('Ali')
    expect(miroir(1)).toBeNull()
  })

  // Même réponse ancienne, reçue par la fiche qui vient de taper : ce qu'elle rend pour un champ qu'elle ne portait pas date d'avant
  // la valeur affichée, la saisie reste à envoyer.
  it('saisie sur une fiche rouverte pendant un envoi encore en route, aussitôt refermée : la réponse de cet envoi ne l’efface pas', async () => {
    envoi = 'rangé'
    const premiere = ouvrir()
    taper(premiere, { ville: 'Rabat' })
    premiere.unmount()
    await attendre(0)
    expect(envois()).toEqual([{ ville: 'Rabat' }])
    const repondreAuPremier = repondre
    ecrire({ nom: 'Cid' })                       // un collègue, après l'envoi rangé
    envoi = 'ok'
    const h = ouvrir({ ...base })                // ligne à jour : « Cid » à l'écran
    taper(h, { nom: 'Ali' })
    h.unmount()
    await act(async () => { repondreAuPremier(); await vi.advanceTimersByTimeAsync(0) })
    await attendre(20 * DELAI_MS)
    expect(envois().slice(1)).toEqual([{ nom: 'Ali' }])
    expect(base.nom).toBe('Ali')
    expect(miroir(1)).toBeNull()
  })

  it('brouillon retrouvé sur une ligne ancienne, envoi perdu, fiche refermée puis rouverte : la saisie repart, la relecture ne l’abandonne pas', async () => {
    sessionStorage.setItem(CLE_MIROIR(1), JSON.stringify({ draft: { nom: 'Ali' }, note: '' }))
    base = { ...base, nom: 'Cid' }               // un collègue ; la ligne ouverte, plus ancienne, dit encore « Ali »
    envoi = 'jamais écrit'; lecture = 'panne'
    const premiere = ouvrir()
    act(() => { premiere.result.current.clearRestored() })
    await attendre(DELAI_MS)
    expect(envois()).toEqual([{ nom: 'Ali' }])
    premiere.unmount()
    await attendre(0)
    envoi = 'ok'; lecture = 'ok'
    const h = rouvrir()
    await attendre(DELAI_MS)
    taper(h, { note: 'n9' })
    await attendre(20 * DELAI_MS)
    expect(base.nom).toBe('Ali')
    expect(h.result.current.field('nom')).toBe('Ali')
    expect(miroir(1)).toBeNull()
  })

  it('déconnexion : le doute gardé en session ne passe pas à la personne suivante, qui n’envoie que sa saisie', async () => {
    lecture = 'panne'
    const premiere = await remettre('écrit')
    premiere.unmount()
    await attendre(0)
    expect(sessionStorage.getItem(CLE_DOUTE)).not.toBeNull()
    act(() => { window.dispatchEvent(new Event(LOGOUT_EVENT)) })
    expect(sessionStorage.getItem(CLE_DOUTE)).toBeNull()
    envoi = 'ok'; lecture = 'ok'
    const h = rouvrir()
    await attendre(10 * DELAI_MS)
    expect(h.result.current.field('ville')).toBe('Rabat')
    expect(h.result.current.state.restored).toBe(false)
    taper(h, { note: 'B' })
    await attendre(DELAI_MS)
    expect(envois().slice(1)).toEqual([{ note: 'B' }])
    expect(base.ville).toBe('Rabat')
  })

  it('lecture d’ouverture en échec pendant qu’une relecture de doute est en route, en échec elle aussi : la fiche se dit non relue', async () => {
    const dormir = (ms) => new Promise((fin) => { setTimeout(fin, ms) })
    crmApi.getLead.mockImplementation(async () => { await dormir(20000); throw new Error('réseau') })
    const h = ouvrir()
    act(() => { h.result.current.loadFresh(1) })
    await attendre(200)
    envoi = 'jamais écrit'
    taper(h, { ville: 'Rabat' })
    await attendre(16300)          // parti à 1,7 s, resté sans réponse
    taper(h, { ville: 'Fès' })     // la relecture du doute part à 18 s ; la lecture d'ouverture échoue à 20 s, elle à 38 s
    await attendre(30000)
    expect(crmApi.getLead).toHaveBeenCalledTimes(2)
    expect(h.result.current.state.nonRelue).toBe(true)
  })

  it('page rechargée après la panne, envoi écrit : « Fès » revient comme brouillon et part au premier geste', async () => {
    lecture = 'panne'
    const premiere = await remettre('écrit')
    premiere.unmount()
    await attendre(0)
    oublierEchanges()   // la page est rechargée : il ne reste que la session du navigateur
    envoi = 'ok'; lecture = 'ok'
    const h = rouvrir()
    await attendre(10 * DELAI_MS)
    expect(h.result.current.field('ville')).toBe('Fès')
    expect(h.result.current.state.restored).toBe(true)
    // Tant qu'aucun geste ne l'a confirmé, « Fès » reste gardé comme une valeur à vérifier, pas comme une saisie.
    expect(miroir(1)).toBeNull()
    expect(JSON.parse(sessionStorage.getItem(CLE_DOUTE))).toEqual({ ville: { origine: 'Fès', valeurs: ['Rabat'], remise: true } })
    expect(envois()).toHaveLength(1)   // ouvrir une fiche n'écrit rien
    act(() => { h.result.current.clearRestored() })
    await attendre(DELAI_MS)
    expect(envois().slice(1)).toEqual([{ ville: 'Fès' }])
  })

  it('panne de dix minutes : un seul envoi, une seule relecture ; au retour du réseau, une de plus tranche', async () => {
    lecture = 'panne'
    const h = await remettre('écrit')
    await attendre(600000)
    expect(envois()).toHaveLength(1)
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    expect(h.result.current.dirty).toBe(false)
    expect(h.result.current.saveState).toBe('idle')
    envoi = 'ok'; lecture = 'ok'
    act(() => { window.dispatchEvent(new Event('online')) })
    await attendre(0)
    await attendre(DELAI_MS)
    expect(crmApi.getLead).toHaveBeenCalledTimes(2)
    expect(envois().slice(1)).toEqual([{ ville: 'Fès' }])
  })

  it.each([400, 403])('le serveur répondrait ensuite %s : rien n’est envoyé, la fiche n’est pas en erreur et l’on sort', async (statut) => {
    const h = await remettre('jamais écrit')
    envoi = statut
    await attendre(20 * DELAI_MS)
    expect(envois()).toHaveLength(1)
    expect(h.result.current.saveState).toBe('idle')
    expect(await sortir(h)).toHaveBeenCalledTimes(1)
    expect(question.poser).not.toHaveBeenCalled()
  })

  it('« Fès » remis pendant l’envoi, réponse perdue : pas d’erreur, la relecture tranche', async () => {
    let perdre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((_, ko) => { perdre = () => ko(new Error('réseau')) }))
    const h = ouvrir()
    taper(h, { ville: 'Rabat' })
    await attendre(DELAI_MS)
    taper(h, { ville: 'Fès' })
    expect(h.result.current.dirty).toBe(true)   // l'envoi est chez le serveur
    collegue('Agadir')
    await act(async () => { perdre(); await vi.advanceTimersByTimeAsync(0) })
    expect(h.result.current.saveState).toBe('idle')
    expect(toast.error).not.toHaveBeenCalled()
    await attendre(20 * DELAI_MS)
    expect(envois()).toHaveLength(1)
    expect(h.result.current.field('ville')).toBe('Agadir')
  })

  it('jamais envoyée : remise avant l’envoi sur une fiche non relue, rien ne part et la relecture suivante l’emporte', async () => {
    lecture = 'panne'
    const h = rouvrir()
    await attendre(0)
    taper(h, { ville: 'Rabat' }); taper(h, { ville: 'Fès' })
    expect(h.result.current.dirty).toBe(false)
    expect(miroir(1)).toBeNull()
    collegue('Agadir'); lecture = 'ok'
    await attendre(10 * DELAI_MS)
    await act(async () => { await h.result.current.refreshServer() })
    await attendre(10 * DELAI_MS)
    expect(envois()).toEqual([])
    expect(h.result.current.field('ville')).toBe('Agadir')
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

  it('brouillon en cours : la fiche est relue (GET), puis enregistrée (PATCH), puis la sortie se fait', async () => {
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
    expect(ordre).toEqual(['GET', 'PATCH', 'sortie'])
    expect(crmApi.getLead).toHaveBeenCalledWith(1)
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
    expect(miroir(1)).toEqual({ draft: { nom: 'Ali B' }, note: '' })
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

  describe('la fiche a changé ailleurs (checkStale)', () => {
    const modifieeAilleurs = (plus = {}) => crmApi.getLead.mockResolvedValue({
      data: { ...LEAD, ville: 'Tanger', date_modification: 'z', ...plus },
    })

    it('à la sortie : avertissement avec l’auteur et la date, on reste, ni PATCH ni question', async () => {
      modifieeAilleurs({ updated_by_nom: 'Sara' })
      const action = vi.fn()
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      expect(await quitter(result, action)).toBe(false)
      expect(result.current.state.stale).toEqual({ theirs: 'Sara', at: 'z' })
      expect(action).not.toHaveBeenCalled()
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      expect(question.poser).not.toHaveBeenCalled()
      expect(result.current.field('nom')).toBe('Ali B')   // la saisie reste
      expect(result.current.state.server.ville).toBe('Fès')   // la fiche lue n'est pas posée à l'écran
    })

    it('auteur inconnu : l’avertissement est posé sans nom ; un lead archivé ailleurs donne le nom de qui l’a archivé', async () => {
      modifieeAilleurs()
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      expect(await quitter(result, vi.fn())).toBe(false)
      expect(result.current.state.stale).toEqual({ theirs: null, at: 'z' })
      act(() => { result.current.dismissStale() })
      modifieeAilleurs({ archived_by_nom: 'Omar' })
      expect(await quitter(result, vi.fn())).toBe(false)
      expect(result.current.state.stale).toEqual({ theirs: 'Omar', at: 'z' })
    })

    it('« Enregistrer quand même » (saveAnyway) : l’avertissement tombe et le PATCH part sans relecture', async () => {
      modifieeAilleurs({ updated_by_nom: 'Sara' })
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      await quitter(result, vi.fn())
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
      let rendu
      await act(async () => { rendu = await result.current.saveAnyway() })
      expect(rendu).toBe(true)
      expect(result.current.state.stale).toBeNull()
      expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B' })
      expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    })

    it('fermer l’avertissement (dismissStale) ne fait partir aucune requête et garde la saisie', async () => {
      modifieeAilleurs({ updated_by_nom: 'Sara' })
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      await quitter(result, vi.fn())
      act(() => { result.current.dismissStale() })
      expect(result.current.state.stale).toBeNull()
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      expect(result.current.dirty).toBe(true)
    })

    it('tel quel : l’avertissement affiché n’arrête pas l’enregistrement automatique, qui part au délai', async () => {
      // Comportement ACTUEL figé, pas un souhait : la sortie est retenue, mais le délai de 1,5 s armé par la frappe court
      // toujours et son PATCH écrit par-dessus la modification faite ailleurs, avertissement encore à l'écran.
      modifieeAilleurs({ updated_by_nom: 'Sara' })
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      await quitter(result, vi.fn())
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      await attendre(DELAI_MS)
      expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B' })
      expect(result.current.state.stale).toEqual({ theirs: 'Sara', at: 'z' })
    })

    it('relecture impossible à la sortie : l’enregistrement part quand même et la sortie se fait', async () => {
      crmApi.getLead.mockRejectedValue(new Error('Network Error'))
      const avertir = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const action = vi.fn()
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      expect(await quitter(result, action)).toBe(true)
      expect(crmApi.updateLead).toHaveBeenCalledWith(1, { nom: 'Ali B' })
      expect(action).toHaveBeenCalledTimes(1)
      expect(result.current.state.stale).toBeNull()
      avertir.mockRestore()
    })

    it('notre propre enregistrement ne compte pas pour une modification faite ailleurs', async () => {
      // Le PATCH rend la date « b » ; le serveur la rend ensuite à la relecture : ce n'est pas quelqu'un d'autre.
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      await attendre(DELAI_MS)
      crmApi.getLead.mockResolvedValue({ data: { ...LEAD, nom: 'Ali B', date_modification: 'b' } })
      act(() => { result.current.setField('ville', 'Rabat') })
      expect(await quitter(result, vi.fn())).toBe(true)
      expect(result.current.state.stale).toBeNull()
      expect(crmApi.updateLead).toHaveBeenNthCalledWith(2, 1, { ville: 'Rabat' })
    })

    it('enregistrement demandé avec vérification (flush checkStale) : même avertissement, rend false', async () => {
      modifieeAilleurs({ updated_by_nom: 'Sara' })
      const { result } = ouvrir()
      act(() => { result.current.setField('nom', 'Ali B') })
      let rendu
      await act(async () => { rendu = await result.current.flush({ checkStale: true }) })
      expect(rendu).toBe(false)
      expect(result.current.state.stale).toEqual({ theirs: 'Sara', at: 'z' })
      expect(crmApi.updateLead).not.toHaveBeenCalled()
    })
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

// Une panne : le serveur ne répond pas (réseau coupé) ou répond 5xx. Ce n'est pas un refus, l'envoi est retenté tout seul.
describe('panne : les nouveaux essais s’espacent, la saisie reste', () => {
  const PANNE = "Échec d'enregistrement — réessayez."
  const MUET = { suppressErrorToast: true }   // un essai automatique ne fait rien dire à l'intercepteur global
  const couper = () => crmApi.updateLead.mockImplementation(() => Promise.reject(new Error('Network Error')))
  const retablir = () => crmApi.updateLead.mockImplementation((id, corps) => Promise.resolve({
    data: { ...LIGNES[id], ...corps, date_modification: 'b' },
  }))
  const envois = () => crmApi.updateLead.mock.calls.length
  const taper = (h, cle, valeur) => act(() => { h.result.current.setField(cle, valeur) })
  const enPanne = async (options) => {
    couper()
    const h = ouvrir(LEAD, options)
    taper(h, 'nom', 'Ali B')
    await patienter(DELAI_MS)
    return h
  }

  it('60 s de panne : 5 requêtes au plus, un seul message, la saisie reste à l’écran et en session', async () => {
    const h = await enPanne()
    await patienter(60000 - DELAI_MS)
    expect(envois()).toBeLessThanOrEqual(5)
    expect(toast.error.mock.calls).toEqual([[PANNE]])
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.field('nom')).toBe('Ali B')
    expect(h.result.current.dirty).toBe(true)
    expect(miroir(1)).toEqual({ draft: { nom: 'Ali B' }, note: '' })
  })

  it('les essais repartent 2, 5, 15, 30 puis 60 s après chaque échec, et toutes les 60 s ensuite', async () => {
    await enPanne()
    let attendus = 1
    for (const secondes of [2, 5, 15, 30, 60, 60]) {
      await patienter(secondes * 1000 - 1)
      expect(envois()).toBe(attendus)
      await patienter(1)
      attendus += 1
      expect(envois()).toBe(attendus)
    }
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('une erreur 500 est une panne comme une autre : mêmes délais, un seul message', async () => {
    crmApi.updateLead.mockImplementation(() => Promise.reject({ response: { status: 500 } }))
    const h = ouvrir()
    taper(h, 'nom', 'Ali B')
    await patienter(60000)
    expect(envois()).toBe(5)
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('le serveur répond de nouveau : l’essai suivant enregistre tout seul, plus rien ne part ensuite', async () => {
    const h = await enPanne()
    retablir()
    await patienter(2000)
    expect(envois()).toBe(2)
    expect(crmApi.updateLead).toHaveBeenLastCalledWith(1, { nom: 'Ali B' }, MUET)
    expect(h.result.current.saveState).toBe('saved')
    expect(h.result.current.dirty).toBe(false)
    expect(sessionStorage.getItem(CLE_MIROIR(1))).toBeNull()
    await patienter(120000)
    expect(envois()).toBe(2)
  })

  it('après une reprise réussie, une nouvelle panne repart du premier délai et se dit de nouveau', async () => {
    const h = await enPanne()
    await patienter(7000)   // deux échecs de plus : le délai suivant serait de 15 s
    retablir()
    await patienter(15000)
    expect(h.result.current.saveState).toBe('saved')
    couper()
    taper(h, 'ville', 'Rabat')
    const avant = envois()
    await patienter(DELAI_MS + 2000)
    expect(envois()).toBe(avant + 2)
    expect(toast.error).toHaveBeenCalledTimes(2)
  })

  it('taper pendant la panne ne relance pas d’essai avant l’heure ; l’essai suivant porte aussi la frappe', async () => {
    const h = await enPanne()
    await patienter(7000)   // trois essais faits, le prochain dans 15 s
    expect(envois()).toBe(3)
    taper(h, 'ville', 'Rabat')
    await patienter(5000)
    taper(h, 'ville', 'Salé')
    await patienter(9999)
    expect(envois()).toBe(3)
    expect(miroir(1).draft).toEqual({ nom: 'Ali B', ville: 'Salé' })
    await patienter(1)
    expect(crmApi.updateLead).toHaveBeenLastCalledWith(1, { nom: 'Ali B', ville: 'Salé' }, MUET)
    expect(envois()).toBe(4)
  })

  it('« Réessayer » part tout de suite et redit l’échec : c’est un geste', async () => {
    const h = await enPanne()
    await act(async () => { await h.result.current.retry() })
    expect(envois()).toBe(2)
    expect(toast.error).toHaveBeenCalledTimes(2)
    await patienter(5000)   // l'essai automatique qui suit, lui, reste muet
    expect(envois()).toBe(3)
    expect(toast.error).toHaveBeenCalledTimes(2)
  })

  it('fermer pendant la panne pose toujours la question ; « Rester » garde la saisie et les essais continuent', async () => {
    const h = await enPanne()
    await patienter(7000)
    const action = vi.fn()
    let rendu
    await act(async () => { rendu = await h.result.current.leaveGuard(action) })
    expect(rendu).toBe(false)
    expect(question.poser).toHaveBeenCalledTimes(1)
    expect(action).not.toHaveBeenCalled()
    expect(h.result.current.field('nom')).toBe('Ali B')
    expect(miroir(1).draft).toEqual({ nom: 'Ali B' })
    retablir()
    await patienter(30000)
    expect(h.result.current.saveState).toBe('saved')
  })

  it('fermer l’onglet pendant la panne : le navigateur est toujours prié de demander', async () => {
    await enPanne()
    await patienter(20000)
    const sortie = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(sortie)
    expect(sortie.defaultPrevented).toBe(true)
  })

  it('un refus (400) reçu pendant la reprise se dit et arrête les essais', async () => {
    await enPanne()
    crmApi.updateLead.mockImplementation(() => Promise.reject({ response: { status: 400, data: { nom: ['Trop long.'] } } }))
    await patienter(120000)
    expect(envois()).toBe(2)
    expect(toast.error).toHaveBeenCalledTimes(2)
    expect(toast.error.mock.lastCall[0]).toContain('Trop long.')
  })

  // Le client HTTP et son intercepteur sont les VRAIS ici : seule la réponse du serveur est simulée.
  describe('le message de l’intercepteur global ne se répète pas à chaque essai', () => {
    const adaptateur = api.defaults.adapter
    let patchs
    let messageGlobal
    let fiche
    beforeEach(async () => {
      const { default: reel } = await vi.importActual('../../../api/crmApi')
      crmApi.updateLead.mockImplementation(reel.updateLead)
      finDeCoupure()   // l'intercepteur ne dit une coupure qu'une fois : chaque test part d'un réseau qui marchait
      patchs = 0
      messageGlobal = vi.spyOn(toastGlobal, 'error').mockImplementation(() => {})
      vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: async () => ({}) })))
    })
    afterEach(async () => {
      // Fermer envoie la saisie restante : on attend cet envoi ici, sinon son message tombe dans le test suivant.
      await act(async () => { fiche.unmount(); await vi.advanceTimersByTimeAsync(0) })
      api.defaults.adapter = adaptateur
      messageGlobal.mockRestore()
      vi.unstubAllGlobals()
    })
    const repondre = (code, reponse) => {
      api.defaults.adapter = async (config) => {
        patchs += 1
        throw new AxiosError(code, code, config, {}, reponse && { headers: {}, config, ...reponse })
      }
    }
    const saisir = async () => {
      fiche = ouvrir()
      const h = fiche
      taper(h, 'nom', 'Ali B')
      await patienter(DELAI_MS)
      return h
    }

    it.each([
      ['erreur 503', 'ERR_BAD_RESPONSE', { status: 503, data: '<html>' }, 2],
      ['réseau coupé', 'ERR_NETWORK', undefined, 1],
      ['délai dépassé', 'ECONNABORTED', undefined, 2],
    ])('%s : le premier échec se dit, les essais automatiques se taisent, un geste le redit', async (_cas, code, reponse, apresGeste) => {
      repondre(code, reponse)
      const h = await saisir()
      expect(patchs).toBe(1)
      expect(messageGlobal).toHaveBeenCalledTimes(1)
      expect(toast.error).toHaveBeenCalledTimes(1)
      await patienter(60000 - DELAI_MS)
      expect(patchs).toBe(5)
      expect(messageGlobal).toHaveBeenCalledTimes(1)
      act(() => { window.dispatchEvent(new Event('online')) })
      await attendre(0)
      expect(patchs).toBe(6)
      expect(messageGlobal).toHaveBeenCalledTimes(1)
      expect(toast.error).toHaveBeenCalledTimes(1)
      await act(async () => { await h.result.current.retry() })
      expect(patchs).toBe(7)
      expect(toast.error).toHaveBeenCalledTimes(2)
      expect(messageGlobal).toHaveBeenCalledTimes(apresGeste)
    })

    it('un refus (400) reçu par un essai automatique se dit toujours', async () => {
      repondre('ERR_BAD_RESPONSE', { status: 503, data: '<html>' })
      await saisir()
      repondre('ERR_BAD_REQUEST', { status: 400, data: { nom: ['Trop long.'] } })
      await patienter(2000)
      expect(patchs).toBe(2)
      expect(toast.error.mock.lastCall[0]).toContain('Trop long.')
    })

    // L'intercepteur se tait sur un essai automatique : si la fiche affichée a changé entre-temps, personne d'autre ne le dit.
    it.each([
      [400, { nom: ['Trop long.'] }, 'Trop long.'],
      [403, { detail: 'Accès retiré.' }, 'Accès retiré.'],
      [409, { nom: ['Déjà pris.'] }, 'Déjà pris.'],
    ])('un refus (%i) reçu quand une autre fiche est affichée se dit une fois, avec le nom du lead', async (status, data, texte) => {
      repondre('ERR_BAD_RESPONSE', { status: 503, data: '<html>' })
      const onFieldErrors = vi.fn()
      fiche = ouvrir(LEAD, { onFieldErrors })
      taper(fiche, 'ville', 'Rabat')
      await patienter(DELAI_MS)
      let refuser
      api.defaults.adapter = (config) => {
        patchs += 1
        return new Promise((_, rejeter) => {
          refuser = () => rejeter(new AxiosError('x', 'ERR_BAD_REQUEST', config, {}, { status, data, headers: {}, config }))
        })
      }
      await patienter(2000)   // l'essai automatique est chez le serveur
      expect(patchs).toBe(2)
      toast.error.mockClear(); messageGlobal.mockClear()
      fiche.rerender({ fiche: LEAD_B })
      await act(async () => { refuser(); await vi.advanceTimersByTimeAsync(5000) })
      const dits = [...toast.error.mock.calls, ...messageGlobal.mock.calls].map(([message]) => message)
      expect(dits).toHaveLength(1)
      expect(dits[0]).toContain(texte)
      expect(dits[0]).toContain('Ali')
      expect(onFieldErrors).not.toHaveBeenCalled()   // aucune erreur de champ sous l'autre fiche
      expect(patchs).toBe(2)
    })

    it('une panne reçue quand une autre fiche est affichée reste muette : la saisie est gardée en session', async () => {
      repondre('ERR_BAD_RESPONSE', { status: 503, data: '<html>' })
      await saisir()
      toast.error.mockClear(); messageGlobal.mockClear()
      await patienter(1500)
      let echouer
      api.defaults.adapter = (config) => new Promise((_, rejeter) => {
        echouer = () => rejeter(new AxiosError('x', 'ERR_BAD_RESPONSE', config, {}, { status: 503, data: '<html>', headers: {}, config }))
      })
      await patienter(500)
      fiche.rerender({ fiche: LEAD_B })
      await act(async () => { echouer(); await vi.advanceTimersByTimeAsync(0) })
      expect(toast.error).not.toHaveBeenCalled()
      expect(messageGlobal).not.toHaveBeenCalled()
      expect(miroir(1).draft).toEqual({ nom: 'Ali B' })
    })
  })

  describe('le réseau revient (événement `online`)', () => {
    const enLigne = async () => {
      act(() => { window.dispatchEvent(new Event('online')) })
      await attendre(0)
    }

    it('l’envoi part tout de suite, une seule fois, sans attendre le délai', async () => {
      const h = await enPanne()
      await patienter(22000)   // le prochain essai n'est que dans 30 s
      const avant = envois()
      retablir()
      await enLigne()
      expect(envois()).toBe(avant + 1)
      expect(h.result.current.saveState).toBe('saved')
      await enLigne()
      await patienter(120000)
      expect(envois()).toBe(avant + 1)
      expect(toast.error).toHaveBeenCalledTimes(1)
    })

    it('réseau annoncé mais serveur encore muet : un envoi, sans message, et les délais repartent de 2 s', async () => {
      await enPanne()
      await patienter(22000)
      const avant = envois()
      await enLigne()
      expect(envois()).toBe(avant + 1)
      await patienter(1999)
      expect(envois()).toBe(avant + 1)
      await patienter(1)
      expect(envois()).toBe(avant + 2)
      expect(toast.error).toHaveBeenCalledTimes(1)
    })

    it('pendant un essai déjà parti : aucun envoi en double', async () => {
      await enPanne()
      crmApi.updateLead.mockImplementation(() => new Promise(() => {}))
      await patienter(2000)
      expect(envois()).toBe(2)
      await enLigne()
      await patienter(10000)
      expect(envois()).toBe(2)
    })

    it('hors panne il n’envoie rien : ni sans saisie, ni pour un brouillon retrouvé, ni avant le délai d’une frappe', async () => {
      sessionStorage.setItem(CLE_MIROIR(2), JSON.stringify({ draft: { nom: 'Karim retrouvé' }, note: '' }))
      const h = ouvrir()
      ouvrir(LEAD_B)
      await enLigne()
      taper(h, 'nom', 'Ali B')
      await enLigne()
      await patienter(DELAI_MS - 1)
      expect(envois()).toBe(0)
    })

    it('fiche fermée : l’événement n’envoie plus rien', async () => {
      const h = await enPanne()
      await act(async () => { h.unmount(); await vi.advanceTimersByTimeAsync(0) })
      const avant = envois()
      await enLigne()
      await patienter(120000)
      expect(envois()).toBe(avant)
      expect(miroir(1).draft).toEqual({ nom: 'Ali B' })
    })
  })
})

describe('refus de droit (403)', () => {
  const SERVI = "Vous n'avez pas la permission d'effectuer cette action."
  const refuser = async (data) => {
    crmApi.updateLead.mockImplementation(() => Promise.reject({ response: { status: 403, data } }))
    const onFieldErrors = vi.fn()
    const h = ouvrir(LEAD, { onFieldErrors })
    act(() => { h.result.current.setField('nom', 'Ali B') })
    await patienter(120000)
    return { ...h, onFieldErrors }
  }

  it.each([
    ['le texte servi est gardé', { detail: SERVI }, SERVI],
    ['réponse sans texte', undefined, 'vous ne pouvez pas modifier cette fiche.'],
  ])('une seule requête et un seul message, qui parle du droit : %s', async (_cas, data, suite) => {
    const h = await refuser(data)
    const message = `Non enregistré, droit insuffisant : ${suite}`
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(toast.error.mock.calls).toEqual([[message]])
    expect(h.result.current.state.saveError).toBe(message)
    expect(h.onFieldErrors).not.toHaveBeenCalled()
    expect(h.result.current.field('nom')).toBe('Ali B')   // la saisie reste
    expect(miroir(1).draft).toEqual({ nom: 'Ali B' })
  })

  it('le retour du réseau ne le relance pas ; « Réessayer » le peut', async () => {
    const h = await refuser({ detail: SERVI })
    await act(async () => { window.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(5000) })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    await act(async () => { await h.result.current.retry() })
    expect(crmApi.updateLead).toHaveBeenCalledTimes(2)
  })

  it('la valeur remise à celle du serveur : l’erreur tombe sans requête', async () => {
    const h = await refuser({ detail: SERVI })
    act(() => { h.result.current.setField('nom', 'Ali') })
    await patienter(DELAI_MS)
    expect(crmApi.updateLead).toHaveBeenCalledTimes(1)
    expect(h.result.current.saveState).toBe('idle')
  })
})
