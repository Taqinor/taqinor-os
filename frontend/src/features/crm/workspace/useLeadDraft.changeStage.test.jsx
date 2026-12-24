import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { useEffect } from 'react'
import { renderHook, act } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { useLeadDraft } from './useLeadDraft'

// LW42 — `changeStage` : messages d'erreur fidèles. Avant ce fix, TOUT 400
// affichait le même toast fixe « Retour d'étape non autorisé » (un lead perdu
// verrouillé recevait le mauvais message) et toute autre panne (réseau,
// serveur, 400 sans detail) restait totalement silencieuse (clic muet en
// offline). Le fix surface `err.response.data.detail` quand présent, sinon un
// toast générique — jamais de silence.

vi.mock('../../../api/crmApi', () => ({
  default: {
    updateLead: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    getLead: vi.fn(),
  },
}))
// AERR119 — le toast « Annuler » est capturé (son `onUndo` est rejoué).
const undoToast = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('../../../lib/toast', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toastWithUndo: undoToast.fn }
})
vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, error: vi.fn(), success: vi.fn() } }
})

const LEAD_A = { id: 1, nom: 'Ali', stage: 'NEW', is_archived: false, date_modification: 'a' }

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { vi.clearAllMocks() })

describe('LW42 — changeStage messages d’erreur fidèles', () => {
  it('400 avec `detail` serveur → toast au TEXTE SERVEUR (pas le générique fixe)', async () => {
    crmApi.updateLead.mockRejectedValueOnce({
      response: { status: 400, data: { detail: 'Lead perdu — motif requis avant tout changement.' } },
    })
    const { result } = renderHook(() => useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED') })
    expect(toast.error).toHaveBeenCalledWith('Lead perdu — motif requis avant tout changement.')
  })

  it('ACVI9 — 409 sur `parc_raison` → toast au TEXTE SERVEUR', async () => {
    crmApi.updateLead.mockRejectedValueOnce({
      response: { status: 409, data: { parc_raison: ['Raison de mise au Froid obligatoire.'] } },
    })
    const { result } = renderHook(() => useLeadDraft({ lead: LEAD_A, mode: 'edit' }))
    await act(async () => { await result.current.changeStage('COLD') })
    expect(toast.error).toHaveBeenCalledWith('Raison de mise au Froid obligatoire.')
  })

  it('erreur réseau (pas de réponse) → toast GÉNÉRIQUE, jamais un clic muet', async () => {
    crmApi.updateLead.mockRejectedValueOnce(new Error('Network Error'))
    const { result } = renderHook(() => useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED') })
    expect(toast.error).toHaveBeenCalledWith("Échec du changement d'étape — réessayez.")
  })

  it('400 SANS `detail` → toast générique aussi (jamais silencieux)', async () => {
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 400, data: {} } })
    const { result } = renderHook(() => useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED') })
    expect(toast.error).toHaveBeenCalledWith("Échec du changement d'étape — réessayez.")
  })
})

// ORDRE FONDATEUR 2026-08-01 (reculer d'étape) — le MOTEUR transporte la
// réponse jusqu'au corps du PATCH, il ne la produit pas : il n'a pas d'UI, donc
// ne pose aucune question, et le marqueur est OMIS quand il est faux.
describe('changeStage — transport du marqueur confirme_recul', () => {
  it('une avancée reste un PATCH nu : { stage } seulement', async () => {
    const { result } = renderHook(() => useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED') })
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { stage: 'CONTACTED' })
  })

  it('une réponse « oui » (confirmeRecul) part dans le corps du PATCH', async () => {
    const { result } = renderHook(() => useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED', { confirmeRecul: true }) })
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { stage: 'CONTACTED', confirme_recul: true })
  })

  it('un confirmeRecul faux est omis du corps, et le moteur ne pose jamais de question', async () => {
    const confirmNatif = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { result } = renderHook(() => useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED', { confirmeRecul: false }) })
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { stage: 'CONTACTED' })
    expect(confirmNatif).not.toHaveBeenCalled()
    confirmNatif.mockRestore()
  })
})

// AERR119 (D-AERR-2) — une avancée par les touches 1-4 / le menu d'étape offre
// « Annuler » comme le kanban : toast nommé, PATCH inverse avec `undo`.
describe('changeStage — Annuler comme le kanban (AERR119)', () => {
  const AHMED = { id: 1, prenom: 'Ahmed', nom: 'Benali', stage: 'CONTACTED', date_modification: 'a' }

  it('avancée : toast nommé + Annuler qui renvoie l\'étape d\'origine avec undo', async () => {
    crmApi.updateLead
      .mockResolvedValueOnce({ data: { ...AHMED, stage: 'QUOTE_SENT' } })
      .mockResolvedValueOnce({ data: { ...AHMED, stage: 'CONTACTED' } })
    const { result } = renderHook(() => useLeadDraft(AHMED, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('QUOTE_SENT') })
    expect(crmApi.updateLead).toHaveBeenNthCalledWith(1, 1, { stage: 'QUOTE_SENT' })
    expect(undoToast.fn).toHaveBeenCalledTimes(1)
    const { message, onUndo, onCommit } = undoToast.fn.mock.calls[0][0]
    expect(message).toBe('Lead « Ahmed Benali » → Devis envoyé')
    expect(onCommit).toBeUndefined()
    await act(async () => { await onUndo() })
    expect(crmApi.updateLead).toHaveBeenNthCalledWith(2, 1, { stage: 'CONTACTED', undo: true })
    expect(result.current.state.server.stage).toBe('CONTACTED')
  })

  it('recul confirmé ou Froid avec raison : pas d\'« Annuler »', async () => {
    const { result } = renderHook(() => useLeadDraft(AHMED, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('NEW', { confirmeRecul: true }) })
    await act(async () => { await result.current.changeStage('COLD', { parcRaison: 'pas_interesse' }) })
    expect(undoToast.fn).not.toHaveBeenCalled()
  })
})

// MAJEUR2 — une relecture partie AVANT une écriture locale, et revenue après, ne remet jamais l'ancienne valeur.
describe('MAJEUR2 — aucune relecture périmée n’écrase un état plus récent', () => {
  const LEAD = { id: 1, nom: 'Ali', stage: 'NEW', is_archived: false, conception: { kwc: 5 }, date_modification: 'a' }
  const lu = (stage, kwc) => ({ data: { ...LEAD, stage, conception: { kwc } } })
  const differe = () => { let r; const p = new Promise((x) => { r = x }); return [p, r] }
  const ouvrir = () => {
    crmApi.updateLead.mockImplementation((id, corps) => Promise.resolve({ data: { id: 1, stage: 'NEW', ...corps } }))
    return renderHook(() => useLeadDraft(LEAD, { mode: 'edit', currentUserId: 42 })).result
  }

  it('changement d’étape pendant la relecture de l’autosauvegarde : la nouvelle étape reste, le détail est relu', async () => {
    const [p, repondre] = differe()
    crmApi.getLead.mockReturnValueOnce(p).mockResolvedValue(lu('CONTACTED', 7))
    const hook = ouvrir()
    act(() => { hook.current.setField('facture_hiver', '900') })
    await act(async () => { await hook.current.changeStage('CONTACTED') })
    await act(async () => { repondre(lu('NEW', 5)) })
    expect(hook.current.state.server.stage).toBe('CONTACTED')
    expect(hook.current.state.server.conception.kwc).toBe(7)
  })

  it('« Annuler » l’étape pendant une relecture : l’étape annulée ne revient pas', async () => {
    const [p, repondre] = differe()
    crmApi.getLead.mockReturnValueOnce(p).mockResolvedValue(lu('NEW', 5))
    const hook = ouvrir()
    await act(async () => { await hook.current.changeStage('CONTACTED') })
    let relu
    act(() => { relu = hook.current.refreshServer() })
    await act(async () => { await undoToast.fn.mock.calls[0][0].onUndo() })
    await act(async () => { repondre(lu('CONTACTED', 5)); await relu })
    expect(hook.current.state.server.stage).toBe('NEW')
  })

  it('ouverture (loadFresh) en vol, puis point-write (patchServer) : la lecture d’avant ne l’écrase pas', async () => {
    const [p, repondre] = differe()
    crmApi.getLead.mockReturnValueOnce(p).mockResolvedValue(lu('CONTACTED', 5))
    const hook = ouvrir()
    let relu
    act(() => { relu = hook.current.loadFresh(1) })
    act(() => { hook.current.patchServer({ ...LEAD, stage: 'CONTACTED' }) })
    await act(async () => { repondre(lu('NEW', 5)); await relu })
    expect(hook.current.state.server.stage).toBe('CONTACTED')
  })

  it('deux relectures : la plus ancienne, revenue en dernier, est ignorée', async () => {
    const [p, repondre] = differe()
    crmApi.getLead.mockReturnValueOnce(p).mockResolvedValue(lu('CONTACTED', 7))
    const hook = ouvrir()
    let relu
    act(() => { relu = hook.current.loadFresh(1) })
    await act(async () => { await hook.current.refreshServer() })
    await act(async () => { repondre(lu('NEW', 5)); await relu })
    expect(hook.current.state.server.stage).toBe('CONTACTED')
    expect(hook.current.state.server.conception.kwc).toBe(7)
  })
})

// MAJEUR2 — l'ordre se juge PAR LEAD : enregistrer A puis ouvrir B (ou revenir sur A) finit toujours sur le détail complet.
describe('MAJEUR2 — lectures et écritures ordonnées par lead', () => {
  const LIGNE = { 1: { id: 1, nom: 'Ali', stage: 'NEW' }, 2: { id: 2, nom: 'Karim', stage: 'NEW' } }
  let base, envois
  const detail = (id, plus) => ({ ...LIGNE[id], prenom: `Prénom ${id}`, conception: { kwc: id }, ...plus })
  const differe = () => { let ok, ko; const p = new Promise((r, x) => { ok = r; ko = x }); return { p, ok, ko } }
  // Serveur factice : un GET rend ce qui est en base à son DÉPART ; un PATCH écrit en base quand on y répond.
  const lire = (id) => {
    const d = differe(); const vu = { ...base[id] }
    envois.push({ verbe: 'GET', id, repondre: () => d.ok({ data: vu }), echouer: () => d.ko(new Error('réseau')) })
    return d.p
  }
  const ecrire = (id, corps) => {
    const d = differe()
    envois.push({
      verbe: 'PATCH', id, corps, echouer: () => d.ko({ response: { status: 500, data: {} } }),
      repondre: () => { base[id] = { ...base[id], ...corps }; d.ok({ data: { ...LIGNE[id], ...corps } }) },
    })
    return d.p
  }
  const verbes = () => envois.map((e) => `${e.verbe} ${e.id}`)
  const repondre = (i, geste = 'repondre') => act(async () => { envois[i][geste]() })
  const ouvrir = (id = 1) => renderHook(({ lead }) => {
    const draft = useLeadDraft(lead, { mode: 'edit', currentUserId: 42 })
    const { loadFresh } = draft
    useEffect(() => { loadFresh(lead.id) }, [lead.id, loadFresh])   // comme LeadWorkspace
    return draft
  }, { initialProps: { lead: LIGNE[id] } })
  const serveur = (h) => h.result.current.state.server
  // Fiche 1 ouverte et lue, un champ modifié et son PATCH parti (envois : GET 1, PATCH 1).
  const enregistrer = async (champ = 'facture_hiver', valeur = '900') => {
    const h = ouvrir()
    await repondre(0)
    act(() => { h.result.current.setField(champ, valeur) })
    await act(async () => { h.result.current.flush() })
    expect(verbes()).toEqual(['GET 1', 'PATCH 1'])
    return h
  }
  beforeEach(() => {
    sessionStorage.clear(); envois = []; base = { 1: detail(1), 2: detail(2) }
    crmApi.getLead.mockReset().mockImplementation(lire); crmApi.updateLead.mockReset().mockImplementation(ecrire)
  })

  it('A→B pendant l’enregistrement de A : la réponse de A n’écarte pas la lecture d’ouverture de B', async () => {
    const h = await enregistrer()
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await repondre(1)
    for (let i = envois.length - 1; i > 1; i -= 1) await repondre(i)   // la plus récente d'abord
    expect(serveur(h)).toMatchObject({ id: 2, prenom: 'Prénom 2', conception: { kwc: 2 } })
    expect(verbes()).toEqual(['GET 1', 'PATCH 1', 'GET 2'])             // rien n'est relu pour une fiche quittée
  })

  it('A→B→A pendant l’enregistrement de A : A finit sur son détail complet et la valeur enregistrée', async () => {
    const h = await enregistrer()
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await act(async () => { h.rerender({ lead: { ...LIGNE[1] } }) })
    base[1].conception = { kwc: 9 }
    await repondre(1)
    for (let i = envois.length - 1; i > 1; i -= 1) await repondre(i)
    expect(serveur(h)).toMatchObject({ id: 1, prenom: 'Prénom 1', facture_hiver: '900', conception: { kwc: 9 } })
    expect(h.result.current.dirty).toBe(false)
    expect(envois.length).toBeLessThanOrEqual(5)
  })

  it('retour sur A : l’enregistrement d’avant ne vaut pas pour ce qui est tapé depuis', async () => {
    const h = await enregistrer()
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await act(async () => { h.rerender({ lead: { ...LIGNE[1] } }) })
    act(() => { h.result.current.setField('facture_hiver', '950') })
    await act(async () => { h.result.current.flush() })
    expect(verbes().filter((v) => v === 'PATCH 1')).toHaveLength(1)   // une écriture à la fois par lead
    await repondre(1)
    const suivant = envois.findIndex((e) => e.verbe === 'PATCH' && e.corps.facture_hiver === '950')
    expect(suivant).toBeGreaterThan(1)
    await repondre(suivant, 'echouer')
    expect(h.result.current.state.draft.facture_hiver).toBe('950')
    expect(h.result.current.dirty).toBe(true)
  })

  it('frappe pendant l’enregistrement puis changement de fiche : la suite de la saisie part pour A, rien sous B', async () => {
    const h = await enregistrer()
    act(() => { h.result.current.setField('ville', 'Rabat') })
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await repondre(1)
    expect(envois.filter((e) => e.verbe === 'PATCH').map((e) => [e.id, e.corps])).toEqual([
      [1, { facture_hiver: '900' }], [1, { ville: 'Rabat' }],
    ])
    expect(JSON.parse(sessionStorage.getItem('taqinor.lead.draft.1')).draft).toEqual({ ville: 'Rabat' })
    await repondre(envois.findIndex((e) => e.corps?.ville))
    expect(sessionStorage.getItem('taqinor.lead.draft.1')).toBeNull()
    expect(h.result.current.state).toMatchObject({ leadId: 2, draft: {}, saveState: 'idle', inflight: null })
  })

  it('une lecture revenue pendant qu’une écriture est en vol attend : elle est rejouée après, une seule fois', async () => {
    const h = await enregistrer()
    act(() => { h.result.current.refreshServer() })
    await repondre(1)
    const i = verbes().lastIndexOf('GET 1')
    base[1].conception = { kwc: 9 }
    await act(async () => { h.result.current.changeStage('CONTACTED') })
    base[1].prenom = 'Plus récent'
    await repondre(i)                                            // lue avant l'étape : rien n'est posé
    expect(serveur(h).stage).toBe('NEW')
    expect(serveur(h).conception.kwc).toBe(1)
    await repondre(verbes().lastIndexOf('PATCH 1'))
    await repondre(envois.length - 1)
    expect(serveur(h)).toMatchObject({ stage: 'CONTACTED', prenom: 'Plus récent', conception: { kwc: 9 } })
    expect(verbes().filter((v) => v === 'GET 1').length).toBeLessThanOrEqual(5)
  })

  it('cinq écritures de suite croisent la relecture : elle aboutit, un GET de plus par écriture au plus', async () => {
    const h = ouvrir()
    for (let n = 1; n <= 5; n += 1) {
      const lecture = envois.length - 1
      act(() => { h.result.current.patchServer({ ...LIGNE[1], n }) })
      await repondre(lecture)
    }
    await repondre(envois.length - 1)
    expect(serveur(h).prenom).toBe('Prénom 1')
    expect(envois).toHaveLength(6)
  })

  it('lecture impossible : l’écran le sait, la saisie reste, et une relecture réussie lève l’avertissement', async () => {
    const h = ouvrir()
    act(() => { h.result.current.setField('ville', 'Rabat') })
    await repondre(0, 'echouer')
    expect(h.result.current.state.nonRelue).toBe(true)
    expect(h.result.current.state.draft.ville).toBe('Rabat')
    act(() => { h.result.current.loadFresh(1) })
    await repondre(1)
    expect(h.result.current.state.nonRelue).toBe(false)
    expect(serveur(h).prenom).toBe('Prénom 1')
    expect(h.result.current.state.draft.ville).toBe('Rabat')
  })

  it('la relecture la plus récente échoue, une plus ancienne aboutit : l’avertissement reste', async () => {
    const h = ouvrir()
    await act(async () => { h.result.current.refreshServer() })
    await repondre(1, 'echouer')
    await repondre(0)
    expect(serveur(h).prenom).toBe('Prénom 1')
    expect(h.result.current.state.nonRelue).toBe(true)
  })

  it('l’échec de lecture de A n’avertit pas sur la fiche de B', async () => {
    const h = ouvrir()
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await repondre(0, 'echouer')
    expect(h.result.current.state.nonRelue).toBe(false)
    await repondre(1)
    expect(serveur(h).prenom).toBe('Prénom 2')
  })

  it('frappe pendant la vérification de sortie : la nouvelle valeur part, elle n’est pas donnée pour enregistrée', async () => {
    const h = ouvrir()
    await repondre(0)
    act(() => { h.result.current.setField('ville', 'Rab') })
    act(() => { h.result.current.leaveGuard(() => {}) })
    act(() => { h.result.current.setField('ville', 'Rabat') })
    await repondre(1)
    expect(envois[2]).toMatchObject({ verbe: 'PATCH', corps: { ville: 'Rabat' } })
  })

  it('changement de fiche pendant la vérification de sortie : B n’est pas marquée en cours d’enregistrement', async () => {
    const h = ouvrir()
    await repondre(0)
    act(() => { h.result.current.setField('ville', 'Rabat') })
    act(() => { h.result.current.leaveGuard(() => {}) })
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await repondre(1)
    expect(h.result.current.state.leadId).toBe(2)
    expect(h.result.current.state.saveState).toBe('idle')
    expect(verbes().filter((v) => v === 'PATCH 1')).toHaveLength(1)
  })
})
