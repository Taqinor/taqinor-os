import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { useEffect } from 'react'
import { renderHook, act, render, fireEvent, cleanup } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { toast as toasterToast } from '../../../ui/Toaster'
import { useLeadDraft } from './useLeadDraft'
import { getPrefetched, setPrefetched } from './leadPrefetch'
import StageControl from './StageControl'
import { COLD_STAGE, CONVERSION_STAGE, PIPELINE_STAGES, STAGE_LABELS } from '../stages'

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
// La question de sortie (« Abandonner les modifications ? ») : réponse pilotée par test, « Rester » par défaut.
const question = vi.hoisted(() => ({ poser: vi.fn() }))
vi.mock('../../../ui/confirm', async (importOriginal) => (
  { ...(await importOriginal()), useConfirmDialog: () => ({ confirm: question.poser }) }))

const LEAD_A = { id: 1, nom: 'Ali', stage: 'NEW', is_archived: false, date_modification: 'a' }

beforeEach(() => { vi.clearAllMocks(); question.poser.mockReset().mockResolvedValue(false) })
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
    const { message, description, duration, onUndo, onCommit } = undoToast.fn.mock.calls[0][0]
    // L5F-253 — le message de la liste et de la vue par étape, 10 s, le nom du lead dessous.
    expect([message, description, duration]).toEqual([`Passée de ${STAGE_LABELS.CONTACTED} à ${STAGE_LABELS.QUOTE_SENT}`, 'Benali Ahmed', 10000])
    expect(onCommit).toBeUndefined()
    await act(async () => { await onUndo() })
    expect(crmApi.updateLead).toHaveBeenNthCalledWith(2, 1, { stage: 'CONTACTED', undo: true })
    expect(result.current.state.server.stage).toBe('CONTACTED')
  })

  // L5F-274 — le titre date d'avant : un Froid avec raison offre désormais « Annuler »
  // (voir « passage au Froid depuis la fiche »), sauf en sortie de « Signé ».
  it('recul confirmé, ou sortie de « Signé » : pas d\'« Annuler »', async () => {
    const { result } = renderHook(() => useLeadDraft(AHMED, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('NEW', { confirmeRecul: true }) })
    const signe = renderHook(() => useLeadDraft(
      { ...AHMED, id: 43, stage: CONVERSION_STAGE }, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await signe.result.current.changeStage(COLD_STAGE, { parcRaison: 'pas_interesse' }) })
    expect(undoToast.fn).not.toHaveBeenCalled()
  })
})

// MAJEUR2 — une relecture partie AVANT une écriture locale, et revenue après, ne remet jamais l'ancienne valeur.
describe('sortie de « Signé » depuis la fiche (essai 4)', () => {
  const SIGNE = { ...LEAD_A, stage: CONVERSION_STAGE, lock_version: 7, devis: [{ id: 3, statut: 'accepte', retenu: true }] }
  // Le serveur dés-accepte le devis (il écrit la fiche) avant de revérifier la version reçue : toute version est refusée.
  const serveur = () => crmApi.updateLead.mockImplementation((id, corps) => ('lock_version' in corps
    ? Promise.reject({ response: { status: 409, data: { code: 'conflit_version', detail: 'La fiche a changé depuis son ouverture.', lock_version: 8,
      actuel: { ...SIGNE, lock_version: 8, devis: [{ id: 3, statut: 'envoye', retenu: true }] } } } })
    : Promise.resolve({ data: { ...SIGNE, stage: corps.stage, lock_version: 9, devis: [{ id: 3, statut: 'envoye', retenu: true }] } })))

  it('« Ramener » part sans version : un seul PATCH, accepté, l’étape change', async () => {
    serveur()
    const { result } = renderHook(() => useLeadDraft(SIGNE, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('QUOTE_SENT', { confirmeRecul: true }) })
    expect(crmApi.updateLead.mock.calls).toEqual([[1, { stage: 'QUOTE_SENT', confirme_recul: true }]])
    expect(result.current.state.server.stage).toBe('QUOTE_SENT')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('les autres changements d’étape gardent la version', async () => {
    const { result } = renderHook(() => useLeadDraft({ ...LEAD_A, lock_version: 7 }, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('CONTACTED') })
    expect(crmApi.updateLead.mock.calls[0][1]).toEqual({ stage: 'CONTACTED', lock_version: 7 })
  })

  it('sortie refusée par le serveur : un message, et la fiche est RELUE (le devis affiché reste « accepté »)', async () => {
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Une facture est émise sur ce devis.' } } })
    crmApi.getLead.mockResolvedValue({ data: SIGNE })
    const { result } = renderHook(() => useLeadDraft(SIGNE, { mode: 'edit', currentUserId: 42 }))
    await act(async () => { await result.current.changeStage('QUOTE_SENT', { confirmeRecul: true }) })
    expect(toast.error).toHaveBeenCalledWith('Une facture est émise sur ce devis.')
    await act(async () => { await Promise.resolve() })
    expect(crmApi.getLead).toHaveBeenCalledWith(1, { suppressErrorToast: true })
    expect(result.current.state.server.stage).toBe(CONVERSION_STAGE)
    expect(result.current.state.server.devis[0].statut).toBe('accepte')
  })
})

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

  it('ouverture (loadFresh) en vol, puis écriture d’étape : la lecture d’avant ne l’écrase pas', async () => {
    const [p, repondre] = differe()
    crmApi.getLead.mockReturnValueOnce(p).mockResolvedValue(lu('CONTACTED', 5))
    const hook = ouvrir()
    let relu
    act(() => { relu = hook.current.loadFresh(1) })
    await act(async () => { await hook.current.changeStage('CONTACTED') })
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
  let base, envois, repondu, lignes   // `lignes` : la liste du parent, remise à jour par `onSaved`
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
      refuser: () => d.ko({ response: { status: 400, data: { ville: ['Refusée.'] } } }),
      repondre: () => { base[id] = { ...base[id], ...corps }; d.ok({ data: repondu(id, corps) }) },
    })
    return d.p
  }
  const verbes = () => envois.map((e) => `${e.verbe} ${e.id}`)
  const repondre = (i, geste = 'repondre') => act(async () => { envois[i][geste]() })
  const ouvrir = (id = 1) => renderHook(({ lead }) => {
    const draft = useLeadDraft(lead, { mode: 'edit', currentUserId: 42, onSaved: (res) => { if (res) lignes[res.id] = res } })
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
    sessionStorage.clear(); envois = []; base = { 1: detail(1), 2: detail(2) }; repondu = (id, corps) => ({ ...LIGNE[id], ...corps })
    lignes = { ...LIGNE }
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
      expect(envois[lecture].verbe).toBe('GET')
      await act(async () => { h.result.current.changeStage(PIPELINE_STAGES[1 + (n % 2)]) })
      await repondre(lecture)                       // lue avant l'écriture : rien n'est posé
      expect(serveur(h).prenom).toBeUndefined()
      await repondre(verbes().lastIndexOf('PATCH 1'))
    }
    await repondre(envois.length - 1)
    expect(serveur(h)).toMatchObject({ prenom: 'Prénom 1', stage: PIPELINE_STAGES[2] })
    expect(verbes().filter((v) => v === 'PATCH 1')).toHaveLength(5)
    expect(verbes().filter((v) => v === 'GET 1')).toHaveLength(6)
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

  it('frappe pendant l’envoi de sortie : la nouvelle valeur n’est pas donnée pour enregistrée, elle part à la fermeture', async () => {
    const h = ouvrir()
    await repondre(0)
    act(() => { h.result.current.setField('ville', 'Rab') })
    act(() => { h.result.current.leaveGuard(() => {}) })
    act(() => { h.result.current.setField('ville', 'Rabat') })
    expect(envois[1]).toMatchObject({ verbe: 'PATCH', corps: { ville: 'Rab' } })
    await repondre(1)
    expect(h.result.current.dirty).toBe(true)
    expect(h.result.current.field('ville')).toBe('Rabat')
    await act(async () => { h.unmount() })
    expect(villes()).toEqual(['Rab', 'Rabat'])
  })

  it('changement de fiche pendant l’envoi de sortie : B n’est pas marquée en cours d’enregistrement', async () => {
    const h = ouvrir()
    await repondre(0)
    act(() => { h.result.current.setField('ville', 'Rabat') })
    act(() => { h.result.current.leaveGuard(() => {}) })
    await act(async () => { h.rerender({ lead: LIGNE[2] }) })
    await repondre(1)
    expect(h.result.current.state.leadId).toBe(2)
    expect(h.result.current.state.saveState).toBe('idle')
    expect(envois.filter((e) => e.verbe === 'PATCH').map((e) => [e.id, e.corps])).toEqual([[1, { ville: 'Rabat' }]])
  })

  // La saisie appartient au LEAD : une écriture en file ne porte aucune valeur, elle lit la dernière voulue en partant.
  const aller = (h, id) => act(async () => { h.rerender({ lead: { ...lignes[id] } }) })
  const taper = (h, champ, valeur) => act(() => { h.result.current.setField(champ, valeur) })
  const repondreTout = async () => { for (let i = 0; i < envois.length; i += 1) await repondre(i) }
  const villes = () => envois.filter((e) => e.corps && 'ville' in e.corps).map((e) => e.corps.ville)
  const miroir = (id) => sessionStorage.getItem(`taqinor.lead.draft.${id}`)

  it.each([['autosauvegarde de la 3', false], ['nouveau départ vers B', true]])(
    'valeur 1 en vol, 2 tapée, B, retour, 3 tapée (%s) : la 2 ne part jamais après la 3', async (_, repartir) => {
      const h = await enregistrer('ville', 'v1')
      taper(h, 'ville', 'v2')
      await aller(h, 2)
      await aller(h, 1)
      taper(h, 'ville', 'v3')
      if (repartir) await aller(h, 2)
      else await act(async () => { h.result.current.flush() })
      await repondreTout()
      expect(villes()).toEqual(['v1', 'v3'])
      expect(base[1].ville).toBe('v3')
      expect(miroir(1)).toBeNull()
    })

  it('l’ancienne valeur retapée pendant l’envoi, puis changement de fiche : c’est elle qui reste en base', async () => {
    base[1].ville = 'Agadir'
    const h = await enregistrer('ville', 'Rabat')
    taper(h, 'ville', 'Agadir')
    expect(h.result.current.dirty).toBe(true)
    await aller(h, 2)
    await repondreTout()
    expect(villes()).toEqual(['Rabat', 'Agadir'])
    expect(base[1].ville).toBe('Agadir')
  })

  it('envoi de A en échec pendant que B est affichée : A garde sa saisie, rien ne s’affiche sous B', async () => {
    const h = await enregistrer('ville', 'Rabat')
    await aller(h, 2)
    await repondre(1, 'echouer')
    for (let i = envois.length - 1; i > 1; i -= 1) await repondre(i, envois[i].verbe === 'PATCH' ? 'echouer' : 'repondre')
    expect(toast.error).not.toHaveBeenCalled()
    expect(h.result.current.state).toMatchObject({ leadId: 2, draft: {}, saveState: 'idle' })
    await aller(h, 1)
    expect(h.result.current.state).toMatchObject({ draft: { ville: 'Rabat' }, restored: true })
  })

  it('retour sur A pendant son enregistrement : pas de « Brouillon restauré » une fois la valeur en base', async () => {
    const h = await enregistrer('ville', 'Rabat')
    await aller(h, 2)
    await aller(h, 1)
    expect(h.result.current.state).toMatchObject({ saveState: 'saving', draft: { ville: 'Rabat' } })
    await repondreTout()
    expect(h.result.current.state).toMatchObject({ restored: false, saveState: 'saved', draft: {} })
    expect(villes()).toEqual(['Rabat'])
  })

  it('« Fermer » sur A puis lien vers B pendant l’envoi de sortie : ni question, ni fermeture de B', async () => {
    const h = ouvrir(); const fermer = vi.fn()
    await repondre(0)
    taper(h, 'ville', 'Rabat')
    act(() => { h.result.current.leaveGuard(fermer) })
    await aller(h, 2)
    await repondreTout()
    expect(question.poser).not.toHaveBeenCalled()
    expect(fermer).not.toHaveBeenCalled()
    expect(base[1].ville).toBe('Rabat')
  })

  it('« Abandonner » répondu après un changement de fiche : la saisie de B reste', async () => {
    let trancher
    question.poser.mockImplementation(() => new Promise((r) => { trancher = r }))
    const h = ouvrir(); const fermer = vi.fn()
    await repondre(0)
    taper(h, 'ville', 'Rabat')
    act(() => { h.result.current.leaveGuard(fermer) })
    await repondre(1, 'echouer')
    expect(question.poser).toHaveBeenCalledTimes(1)
    await aller(h, 2)
    taper(h, 'ville', 'Fès')
    await act(async () => { trancher(true) })
    expect(fermer).not.toHaveBeenCalled()
    expect(h.result.current.state.draft.ville).toBe('Fès')
    expect(JSON.parse(miroir(2)).draft).toEqual({ ville: 'Fès' })
  })

  it('« Abandonner » sur sa fiche : la saisie est vidée, rien ne part ensuite', async () => {
    question.poser.mockResolvedValue(true)
    const h = ouvrir(); const fermer = vi.fn(() => h.unmount())
    await repondre(0)
    taper(h, 'ville', 'Rabat')
    act(() => { h.result.current.leaveGuard(fermer) })
    await repondre(1, 'echouer')
    expect(question.poser).toHaveBeenCalledTimes(1)
    expect(fermer).toHaveBeenCalledTimes(1)
    expect(villes()).toEqual(['Rabat'])
    expect(miroir(1)).toBeNull()
  })

  it('enregistrements demandés pendant un envoi : un seul en file, donc deux échecs au plus', async () => {
    const h = await enregistrer('ville', 'Rabat')
    taper(h, 'ville', 'Salé')
    await act(async () => { h.result.current.flush(); h.result.current.flush(); h.result.current.flush() })
    for (let i = 1; i < envois.length; i += 1) await repondre(i, 'echouer')
    expect(villes()).toEqual(['Rabat', 'Salé'])
  })

  it('A refusée (400) alors que B est affichée : le même corps ne repart pas, la saisie reste au miroir', async () => {
    const h = await enregistrer('ville', 'Rabat')
    await aller(h, 2)
    crmApi.updateLead.mockClear()
    await repondre(1, 'refuser')
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(miroir(1)).toContain('Rabat')
  })

  // Chaque écriture fait monter `lock_version` en base, comme le vrai serveur (de plus de 1 : rien ne suppose « +1 »).
  const versionner = () => {
    let n = 1; base[1].lock_version = n
    repondu = (id, corps) => { n += 2; base[id].lock_version = n; return { ...LIGNE[id], ...corps, lock_version: n } }
  }

  it('sortie demandée pendant notre propre envoi : notre écriture n’est pas prise pour celle d’un autre', async () => {
    versionner()
    const h = await enregistrer('ville', 'Rabat'); const fermer = vi.fn()
    taper(h, 'ville', 'Salé')
    await act(async () => { h.result.current.leaveGuard(fermer) })
    await repondreTout()
    expect(h.result.current.conflits).toEqual([])
    expect(fermer).toHaveBeenCalledTimes(1)
    expect(base[1].ville).toBe('Salé')
    expect(envois.filter((e) => e.verbe === 'PATCH').map((e) => e.corps.lock_version)).toEqual([1, 3])
  })

  it('étape changée pendant l’envoi de sortie : les deux écritures passent l’une après l’autre, sans conflit', async () => {
    versionner()
    const h = ouvrir(); const fermer = vi.fn()
    await repondre(0)
    taper(h, 'ville', 'Rabat')
    await act(async () => { h.result.current.leaveGuard(fermer) })
    await act(async () => { h.result.current.changeStage('CONTACTED') })
    expect(verbes().filter((v) => v === 'PATCH 1')).toHaveLength(1)
    await repondreTout()
    expect(h.result.current.conflits).toEqual([])
    expect(fermer).toHaveBeenCalledTimes(1)
    expect(base[1]).toMatchObject({ ville: 'Rabat', stage: 'CONTACTED' })
    expect(envois.filter((e) => e.verbe === 'PATCH').map((e) => e.corps)).toEqual([
      { ville: 'Rabat', lock_version: 1 }, { stage: 'CONTACTED', lock_version: 3 },
    ])
  })

  it('retour sur A pendant son envoi : une modification d’un autre utilisateur est encore vue à la sortie', async () => {
    versionner()
    const h = await enregistrer('ville', 'Rabat'); const fermer = vi.fn()
    await aller(h, 2); await aller(h, 1)
    await repondreTout()
    const dejaRepondus = envois.length
    base[1] = { ...base[1], ville: 'Tanger', lock_version: 50 }
    crmApi.updateLead.mockImplementationOnce(() => Promise.reject({ response: { status: 409, data: {
      detail: 'Fiche modifiée.', code: 'conflit_version', lock_version: 50, actuel: { ...base[1] }, champs_changes: ['ville'],
    } } }))
    taper(h, 'ville', 'Salé')
    await act(async () => { h.result.current.leaveGuard(fermer) })
    for (let i = dejaRepondus; i < envois.length; i += 1) await repondre(i)
    expect(h.result.current.conflits).toEqual([
      { champ: 'ville', valeurServeur: 'Tanger', valeurSaisie: 'Salé', groupe: ['ville'] }])
    expect(fermer).not.toHaveBeenCalled()
    expect(question.poser).not.toHaveBeenCalled()
    expect(villes()).toEqual(['Rabat'])
    expect(base[1].ville).toBe('Tanger')
  })

  it.each(['repondre', 'echouer'])('après une écriture (%s), la copie pré-chargée du lead est jetée', async (issue) => {
    const h = await enregistrer('ville', 'Rabat')
    setPrefetched(1, detail(1)); setPrefetched(2, detail(2))
    await repondre(1, issue)
    expect(getPrefetched(1)).toBeFalsy()
    expect(getPrefetched(2)).toBeTruthy()
    h.unmount()
  })

  // Tirage à graine fixe : gestes et ordre des réponses au hasard, puis toutes les réponses arrivent. Les six invariants
  // sont vérifiés après chaque geste ; une faute porte sa graine et la suite des gestes, donc elle se rejoue.
  const alea = (graine) => () => {
    graine = (graine + 0x6D2B79F5) | 0
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const jouer = async (graine) => {
    const fautes = []; const trace = []; const fini = new Set()
    const hasard = alea(graine); const tire = (liste) => liste[Math.floor(hasard() * liste.length)]
    const voulu = { 1: {}, 2: {} }; const calculs = { 1: 0, 2: 0 }
    let courant = 1; let ouvertures = 1; let gestes = 0
    sessionStorage.clear(); envois = []; base = { 1: detail(1), 2: detail(2) }; lignes = { ...LIGNE }
    repondu = (id) => { const { conception: _, ...sans } = base[id]; return sans }
    const h = ouvrir(); const etat = () => h.result.current.state
    const faute = (quoi) => fautes.push(`${graine} ${quoi} : ${trace.join(' ')}`)
    question.poser.mockImplementation(async ({ description }) => {
      if (etat().leadId !== courant || !h.result.current.dirty) faute(`question sans objet (${description})`)
      return false
    })
    const attendus = () => envois.map((_, i) => i).filter((i) => !fini.has(i))
    const servir = async (i, geste) => {
      const { verbe, id, corps } = envois[i]
      fini.add(i); trace.push(`${geste}#${i}:${verbe}${id}`)
      // Un champ enregistré recalcule la conception ; un changement d'étape, non.
      if (verbe === 'PATCH' && geste === 'repondre' && !corps.stage) base[id].conception = { kwc: calculs[id] += 10 }
      await repondre(i, geste)
    }
    const verifier = () => {
      if (serveur(h).id !== courant) faute('i')
      for (const [k, v] of Object.entries(voulu[courant])) if (h.result.current.field(k) !== v) faute(`iii affichée ${k}≠${v}`)
      const enVol = attendus().filter((i) => envois[i].verbe === 'PATCH').map((i) => envois[i].id)
      if (new Set(enVol).size !== enVol.length) faute('ii deux écritures à la fois')
    }
    const jeux = {
      taper: () => {
        const k = tire(['ville', 'societe']); const v = tire(['a', 'b', 'c', 'd'])   // peu de valeurs : on retape l'ancienne
        voulu[courant][k] = v; trace.push(`${k}${courant}=${v}`); taper(h, k, v)
      },
      flush: () => act(async () => { h.result.current.flush() }),
      relire: () => act(async () => { h.result.current.refreshServer() }),
      etape: () => { gestes += 1; return act(async () => { h.result.current.changeStage(tire(['CONTACTED', 'QUOTE_SENT', 'NEW'])) }) },
      sortir: () => act(async () => { h.result.current.leaveGuard(() => {}) }),
      ouvrir: () => { courant = 3 - courant; ouvertures += 1; return aller(h, courant) },
    }
    for (let n = 0; n < 16; n += 1) {
      const libres = attendus()
      if (hasard() < 0.42 && libres.length) await servir(tire(libres), hasard() < 0.12 ? 'echouer' : 'repondre')
      else {
        const geste = tire(['taper', 'taper', 'taper', 'flush', 'flush', 'relire', 'etape', 'sortir', 'ouvrir', 'ouvrir'])
        if (geste !== 'taper') { trace.push(geste); gestes += 1 }
        await jeux[geste]()
      }
      verifier()
    }
    for (let tours = 0; attendus().length; tours += 1) {
      if (tours > 80) { faute('v boucle'); break }
      await servir(attendus()[0], 'repondre'); verifier()
    }
    const compte = (verbe) => envois.filter((e) => e.verbe === verbe).length
    if (compte('GET') > ouvertures + gestes + 2 * compte('PATCH')) faute(`v ${compte('GET')} GET`)
    if (!etat().nonRelue) {                                                    // vi : sinon l'écran le dit
      if (serveur(h).prenom !== `Prénom ${courant}`) faute('iv détail')
      if (serveur(h).conception?.kwc !== base[courant].conception.kwc) faute('ii conception périmée')
      if (serveur(h).stage !== base[courant].stage) faute('ii étape périmée')
    }
    for (const id of [1, 2]) {
      const garde = { ...JSON.parse(miroir(id) || '{}').draft, ...(id === courant ? etat().draft : {}) }
      for (const [k, v] of Object.entries(voulu[id])) if ((garde[k] ?? base[id][k]) !== v) faute(`iii perdue ${id}.${k}=${v}`)
    }
    h.unmount()
    return fautes
  }
  it('400 parties au hasard (graines 1 à 400) : les six invariants tiennent', async () => {
    const avis = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fautes = []
    for (let graine = 1; graine <= 400; graine += 1) fautes.push(...await jouer(graine))
    avis.mockRestore()
    expect(fautes).toEqual([])
  }, 60000)
})

// Gel avant restructuration — l'ordre du changement d'étape quand une saisie est en cours : le brouillon d'abord, l'étape
// ensuite, puis « Annuler ». Étapes lues dans `stages.js`. Comportement ACTUEL, écrit tel quel.
describe('changement d’étape avec une saisie en cours — brouillon, puis étape, puis « Annuler »', () => {
  const [PREMIERE, DEUXIEME, TROISIEME] = PIPELINE_STAGES
  const FICHE = { id: 1, prenom: 'Salma', nom: 'Essai', ville: 'Fès', stage: DEUXIEME, is_archived: false, date_modification: 'a' }
  const corps = () => crmApi.updateLead.mock.calls.map(([, c]) => c)
  const ouvrir = (lead = FICHE, options = {}) => renderHook(() => useLeadDraft(lead, { mode: 'edit', currentUserId: 42, ...options }))

  beforeEach(() => {
    sessionStorage.clear()
    // Serveur factice : il garde ce qu'il a enregistré et rend la fiche entière.
    let enBase = { ...FICHE }
    crmApi.updateLead.mockReset().mockImplementation((id, c) => {
      const { undo: _undo, confirme_recul: _recul, ...champs } = c
      enBase = { ...enBase, ...champs, date_modification: 'b' }
      return Promise.resolve({ data: { ...enBase } })
    })
  })
  afterEach(() => { cleanup(); sessionStorage.clear() })

  it('le brouillon part d’abord, seul ; l’étape ensuite, seule ; « Annuler » renvoie l’étape d’origine', async () => {
    const onSaved = vi.fn()
    const { result } = ouvrir(FICHE, { onSaved })
    act(() => { result.current.setField('ville', 'Rabat') })
    await act(async () => { await result.current.changeStage(TROISIEME) })
    expect(corps()).toEqual([{ ville: 'Rabat' }, { stage: TROISIEME }])
    expect(crmApi.updateLead.mock.calls.every(([id]) => id === 1)).toBe(true)
    expect(result.current.state.server.stage).toBe(TROISIEME)
    expect(result.current.state.server.ville).toBe('Rabat')
    expect(result.current.dirty).toBe(false)
    expect(onSaved).toHaveBeenCalledTimes(2)   // une fois pour le brouillon, une fois pour l'étape
    expect(onSaved).toHaveBeenLastCalledWith(expect.objectContaining({ id: 1, stage: TROISIEME }), 1)
    expect(undoToast.fn).toHaveBeenCalledTimes(1)
    const { message, onUndo } = undoToast.fn.mock.calls[0][0]
    expect(message).toMatch(new RegExp(`^Passée de .+ à ${STAGE_LABELS[TROISIEME]}$`))
    await act(async () => { await onUndo() })
    expect(corps()).toEqual([{ ville: 'Rabat' }, { stage: TROISIEME }, { stage: DEUXIEME, undo: true }])
    expect(result.current.state.server.stage).toBe(DEUXIEME)
    expect(result.current.state.server.ville).toBe('Rabat')   // « Annuler » ne défait que l'étape, pas la saisie
    expect(onSaved).toHaveBeenCalledTimes(3)
    expect(onSaved).toHaveBeenLastCalledWith(expect.objectContaining({ id: 1, stage: DEUXIEME }), 1)
  })

  it('étape refusée : le parent est prévenu du seul identifiant, pour relire ce lead', async () => {
    const onSaved = vi.fn()
    const { result } = ouvrir(FICHE, { onSaved })
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Interdit' } } })
    await act(async () => { await result.current.changeStage(TROISIEME) })
    expect(onSaved.mock.calls).toEqual([[undefined, 1]])
  })

  it('« Annuler » en échec : un message, l’étape nouvelle reste', async () => {
    const onSaved = vi.fn()
    const { result } = ouvrir(FICHE, { onSaved })
    await act(async () => { await result.current.changeStage(TROISIEME) })
    crmApi.updateLead.mockRejectedValueOnce(new Error('Network Error'))
    await act(async () => { await undoToast.fn.mock.calls[0][0].onUndo() })
    expect(toast.error).toHaveBeenCalledWith('Annulation impossible — vérifiez votre connexion.')
    expect(result.current.state.server.stage).toBe(TROISIEME)
    expect(onSaved).toHaveBeenLastCalledWith(undefined, 1)
  })

  // Essai 5 — « Annuler » du premier de deux déplacements : 409, puis « vérifiez votre connexion » à tort.
  it('« Annuler » refusé par le serveur : ses mots, jamais « vérifiez votre connexion »', async () => {
    const { result } = ouvrir()
    await act(async () => { await result.current.changeStage(TROISIEME) })
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'On ne recule pas une étape.' } } })
    await act(async () => { await undoToast.fn.mock.calls[0][0].onUndo() })
    expect(toast.error).toHaveBeenCalledWith('On ne recule pas une étape.')
    expect(toast.error).not.toHaveBeenCalledWith('Annulation impossible — vérifiez votre connexion.')
  })

  it('un second déplacement retire le message « Annuler » du premier dès son départ, avant la réponse du serveur', async () => {
    const retire = vi.spyOn(toasterToast, 'dismiss')
    undoToast.fn.mockReturnValueOnce('message-1')
    const { result } = ouvrir()
    await act(async () => { await result.current.changeStage(TROISIEME) })
    let repondre
    crmApi.updateLead.mockImplementationOnce(() => new Promise((r) => { repondre = r }))
    let second
    await act(async () => { second = result.current.changeStage(PIPELINE_STAGES[3]); await Promise.resolve() })
    expect(retire).toHaveBeenCalledWith('message-1')
    await act(async () => { repondre({ data: { id: 1, stage: PIPELINE_STAGES[3] } }); await second })
    retire.mockRestore()
  })

  it('l’étape n’entre jamais dans le brouillon : sans saisie, un seul PATCH, celui de l’étape', async () => {
    const { result } = ouvrir()
    await act(async () => { await result.current.changeStage(TROISIEME) })
    expect(corps()).toEqual([{ stage: TROISIEME }])
    expect(result.current.state.draft).toEqual({})
    expect(result.current.dirty).toBe(false)
  })

  describe('passage au Froid depuis la fiche', () => {
    const MOTIF = 'pas_interesse'
    const auFroid = async (depart = FICHE) => {
      const { result } = ouvrir(depart)
      act(() => { result.current.setField('ville', 'Rabat') })
      await act(async () => { await result.current.changeStage(COLD_STAGE, { parcRaison: MOTIF }) })
      return result
    }

    it('la même écriture qu’avant : le brouillon, puis l’étape et sa raison, rien de plus', async () => {
      const result = await auFroid()
      expect(corps()).toEqual([{ ville: 'Rabat' }, { stage: COLD_STAGE, parc_raison: MOTIF }])
      expect(result.current.state.server.stage).toBe(COLD_STAGE)
      expect(result.current.dirty).toBe(false)
    })

    it('« Annuler » est offert une fois et renvoie l’étape d’origine avec `undo`', async () => {
      const result = await auFroid()
      expect(undoToast.fn).toHaveBeenCalledTimes(1)
      const { message, onUndo } = undoToast.fn.mock.calls[0][0]
      expect(message).toMatch(new RegExp(`^Passée de .+ à ${STAGE_LABELS[COLD_STAGE]}$`))
      // Le serveur rend aussi la raison d'avant : la fiche prend sa réponse, sans autre lecture.
      crmApi.updateLead.mockImplementationOnce((id, c) => Promise.resolve(
        { data: { ...FICHE, ville: 'Rabat', stage: c.stage, parc_raison: null, date_modification: 'c' } }))
      crmApi.getLead.mockClear()
      await act(async () => { await onUndo() })
      expect(corps().slice(2)).toEqual([{ stage: DEUXIEME, undo: true }])
      expect(result.current.state.server).toMatchObject({ stage: DEUXIEME, parc_raison: null, ville: 'Rabat' })
    })

    it('annulation en échec : un message, le lead reste au Froid', async () => {
      const result = await auFroid()
      crmApi.updateLead.mockRejectedValueOnce(new Error('Network Error'))
      await act(async () => { await undoToast.fn.mock.calls[0][0].onUndo() })
      expect(toast.error).toHaveBeenCalledWith('Annulation impossible — vérifiez votre connexion.')
      expect(result.current.state.server.stage).toBe(COLD_STAGE)
    })

    it('depuis « Signé » : pas d’« Annuler »', async () => {
      await auFroid({ ...FICHE, stage: CONVERSION_STAGE })
      expect(corps()[1]).toEqual({ stage: COLD_STAGE, parc_raison: MOTIF })
      expect(undoToast.fn).not.toHaveBeenCalled()
    })
  })

  it('même étape, ou fiche en création : rien ne part, pas même le brouillon', async () => {
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await act(async () => { await result.current.changeStage(DEUXIEME) })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(result.current.dirty).toBe(true)
    const creation = renderHook(() => useLeadDraft(null, { mode: 'create', currentUserId: 42 }))
    act(() => { creation.result.current.setField('nom', 'Nouveau') })
    await act(async () => { await creation.result.current.changeStage(TROISIEME) })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    expect(undoToast.fn).not.toHaveBeenCalled()
  })

  it('tel quel : brouillon refusé (400), l’étape part quand même et la saisie refusée reste', async () => {
    // Comportement ACTUEL figé, pas un souhait : le résultat de l'enregistrement du brouillon n'est pas regardé.
    crmApi.updateLead.mockImplementationOnce(() => Promise.reject({ response: { status: 400, data: { ville: ['Refusée.'] } } }))
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await act(async () => { await result.current.changeStage(TROISIEME) })
    expect(corps()).toEqual([{ ville: 'Rabat' }, { stage: TROISIEME }])
    expect(result.current.state.server.stage).toBe(TROISIEME)
    expect(result.current.field('ville')).toBe('Rabat')
    expect(result.current.dirty).toBe(true)
    expect(toast.error).toHaveBeenCalledTimes(1)   // le refus du brouillon ; l'étape, elle, a réussi
    expect(undoToast.fn).toHaveBeenCalledTimes(1)
  })

  it('étape refusée après un brouillon enregistré : le brouillon reste enregistré, un message, pas d’« Annuler »', async () => {
    crmApi.updateLead
      .mockImplementationOnce((id, c) => Promise.resolve({ data: { ...FICHE, ...c, date_modification: 'b' } }))
      .mockImplementationOnce(() => Promise.reject({ response: { status: 400, data: { detail: 'Étape refusée.' } } }))
    const { result } = ouvrir()
    act(() => { result.current.setField('ville', 'Rabat') })
    await act(async () => { await result.current.changeStage(TROISIEME) })
    expect(corps()).toEqual([{ ville: 'Rabat' }, { stage: TROISIEME }])
    expect(result.current.state.server.stage).toBe(DEUXIEME)
    expect(result.current.state.server.ville).toBe('Rabat')
    expect(toast.error).toHaveBeenCalledWith('Étape refusée.')
    expect(undoToast.fn).not.toHaveBeenCalled()
  })

  // Les touches 1 à 4 — le vrai contrôle d'étape (`StageControl`) branché sur le vrai moteur : elles n'ont plus aucun effet,
  // l'étape se change par « Changer l'étape ».
  describe('les touches 1 à 4', () => {
    function Fiche({ lead }) {
      const draft = useLeadDraft(lead, { mode: 'edit', currentUserId: 42 })
      return (
        <div>
          <button type="button" onClick={() => draft.setField('ville', 'Rabat')}>saisir</button>
          <StageControl state={draft.state} onChangeStage={draft.changeStage} onSigne={() => {}} />
        </div>
      )
    }
    const frapper = async (touche) => {
      const vue = render(<Fiche lead={FICHE} />)
      fireEvent.click(vue.getByRole('button', { name: 'saisir' }))
      fireEvent.keyDown(document, { key: touche })
      await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
      return vue
    }

    it.each(['1', '2', '3', '4'])(
      'touche %s : aucune requête, aucun toast, l’étape reste, la saisie attend son délai',
      async (key) => {
        const vue = await frapper(key)
        expect(crmApi.updateLead).not.toHaveBeenCalled()
        expect(undoToast.fn).not.toHaveBeenCalled()
        expect(vue.getByRole('group', { name: 'Étape du lead' })).toHaveTextContent(STAGE_LABELS[DEUXIEME])
      },
    )

    it('une touche hors de 1 à 4, ou avec Ctrl, ne change pas l’étape', async () => {
      render(<Fiche lead={FICHE} />)
      fireEvent.keyDown(document, { key: '5' })
      fireEvent.keyDown(document, { key: '3', ctrlKey: true })
      await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
      expect(crmApi.updateLead).not.toHaveBeenCalled()
    })

    it('la première étape de la liste sert bien de recul depuis la deuxième', () => {
      expect(PIPELINE_STAGES.indexOf(PREMIERE)).toBeLessThan(PIPELINE_STAGES.indexOf(DEUXIEME))
    })
  })
})

// L5F-231 — le vrai contrôle sur le vrai moteur : deux gestes depuis une barre, puis le message « Annuler ».
describe('L5F-231 — changer depuis une barre', () => {
  function Parcours() {
    const draft = useLeadDraft(LEAD_A, { mode: 'edit', currentUserId: 42 })
    return <StageControl state={draft.state} onChangeStage={draft.changeStage} onSigne={() => {}} />
  }

  it('ouvrir n’écrit rien ; choisir écrit l’étape et propose « Annuler »', async () => {
    const cible = PIPELINE_STAGES[2]
    const vue = render(<Parcours />)
    fireEvent.keyDown(vue.container.querySelector(`.lw-etapes__pas[data-etape="${cible}"]`), { key: 'Enter' })
    const item = await vue.findByRole('menuitem', { name: STAGE_LABELS[cible] })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    await act(async () => { fireEvent.click(item) })
    expect(crmApi.updateLead).toHaveBeenCalledWith(1, { stage: cible })
    expect(undoToast.fn).toHaveBeenCalledTimes(1)
  })
})
