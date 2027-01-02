// Nouveau fichier car : aucun fichier de test n'a un serveur qui tient une VERSION de la fiche (`lock_version`) et refuse
// en 409 `conflit_version` un enregistrement fait sur une version dépassée. `useLeadDraft.enregistrement.test.jsx` fige ce
// qui part quand la commerciale est seule, `useLeadDraft.erreur400.test.jsx` les refus de saisie,
// `useLeadDraft.changeStage.test.jsx` l'ordre des réponses entre fiches. Ici (L5F-280) : deux personnes, ou deux onglets,
// sur la même fiche. Rien de ce que l'autre a écrit n'est écrasé sans que la commerciale l'ait vu, et rien de ce qu'elle a
// tapé n'est perdu.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { PIPELINE_STAGES } from '../stages'
import { MESSAGE_FICHE_CHANGEE } from '../raisonsFroid'
import { useLeadDraft } from './useLeadDraft'
import { attendre } from '../../../test/tempsParPas'

const question = vi.hoisted(() => ({ poser: vi.fn() }))
vi.mock('../../../api/crmApi', () => ({ default: { updateLead: vi.fn(), getLead: vi.fn() } }))
vi.mock('../../../ui', async (importOriginal) => {
  const reel = await importOriginal()
  return { ...reel, toast: { ...reel.toast, error: vi.fn(), success: vi.fn() } }
})
vi.mock('../../../ui/confirm', async (importOriginal) => (
  { ...(await importOriginal()), useConfirmDialog: () => ({ confirm: question.poser }) }))
vi.mock('../../../lib/toast', async (importOriginal) => ({ ...(await importOriginal()), toastWithUndo: vi.fn() }))

const DELAI_MS = 1500
const [DEPART, VOULUE, AUTRE] = PIPELINE_STAGES
const CLE = 'taqinor.lead.draft.1'
const FICHE = {
  id: 1, nom: 'Ali', ville: 'Fès', societe: 'Atlas', email: null, montant_estime: 30, gps_lat: '33.1', gps_lng: '-5.1',
  stage: DEPART, is_archived: false, lock_version: 7,
}

// ── Le faux serveur ──────────────────────────────────────────────────────────
// Une fiche et sa version. Un PATCH qui porte une version dépassée est refusé, sans rien écrire ; un PATCH accepté monte la
// version de DEUX (le vrai serveur peut monter de plus d'une unité : le moteur ne doit pas supposer « + 1 »).
let enBase
let recus        // les corps reçus, dans l'ordre
let incidents    // par PATCH à venir : 'avant' (rien reçu), 'apres' (écrit, réponse perdue), ou une réponse de refus
let avantPatch   // ce que l'autre personne fait juste avant chaque PATCH
const HISTORIQUE = { chatter_recent: [{ id: 1 }], devis: [{ id: 3 }] }   // blocs du seul GET détail

const ailleurs = (champs = {}) => {
  const avant = { ...enBase }
  enBase = { ...enBase, ...champs, lock_version: enBase.lock_version + 1 }
  changes = Object.keys(champs).filter((k) => avant[k] !== champs[k])
}
let changes = []

const refusVersion = () => ({
  response: {
    status: 409,
    data: {
      detail: 'Cette fiche a été modifiée par quelqu\'un d\'autre.',
      code: 'conflit_version',
      lock_version: enBase.lock_version,
      actuel: { ...enBase },
      champs_changes: changes,
      error: { code: 'conflict', message: 'Conflit', fields: {}, request_id: 'x' },
    },
  },
})
const recevoir = async (id, corps) => {
  avantPatch?.()
  recus.push({ ...corps })
  const incident = incidents.shift()
  if (incident === 'avant') throw new Error('Network Error')
  const { lock_version: version, confirme_recul: _r, undo: _u, effacer_gps: _e, ...champs } = corps
  if (version !== undefined && version !== enBase.lock_version) throw refusVersion()
  if (incident?.response) throw incident
  enBase = { ...enBase, ...champs, lock_version: enBase.lock_version + 2 }
  if (incident === 'apres') throw new Error('Network Error')
  return { data: { ...enBase } }
}

const ouvrir = (lead = { ...FICHE, ...HISTORIQUE }, options = {}) => renderHook(
  () => useLeadDraft(lead, { mode: 'edit', currentUserId: 42, ...options }))
const taper = (h, champ, valeur) => act(() => { h.result.current.setField(champ, valeur) })
const relire = (h) => act(async () => { await h.result.current.loadFresh(1) })
const geste = async (h, nom, ...args) => {
  let rendu
  await act(async () => { rendu = await h.result.current[nom](...args) })
  return rendu
}
const conflits = (h) => h.result.current.conflits
const copie = () => JSON.parse(sessionStorage.getItem(CLE))
// Conflit tout prêt : « Rabat » tapé ici, « Agadir » écrit ailleurs, l'envoi automatique refusé.
const enConflit = async (options) => {
  const h = ouvrir(undefined, options)
  taper(h, 'ville', 'Rabat')
  ailleurs({ ville: 'Agadir' })
  await attendre(DELAI_MS)
  return h
}
const CONFLIT_VILLE = { champ: 'ville', valeurServeur: 'Agadir', valeurSaisie: 'Rabat', groupe: ['ville'] }

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  vi.clearAllMocks()
  question.poser.mockReset().mockResolvedValue(false)
  enBase = { ...FICHE }; recus = []; incidents = []; avantPatch = null; changes = []
  crmApi.updateLead.mockReset().mockImplementation(recevoir)
  crmApi.getLead.mockReset().mockImplementation(async () => ({ data: { ...enBase, ...HISTORIQUE } }))
})
afterEach(() => { vi.useRealTimers() })

describe('L5F-280 — chaque écriture porte la version lue', () => {
  it('le PATCH des champs porte la version détenue, à côté des seuls champs changés', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    expect(recus).toEqual([{ ville: 'Rabat', lock_version: 7 }])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('la seconde écriture porte la version RENDUE par la première, même montée de plus d’une unité', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    taper(h, 'nom', 'Ali B')
    await attendre(DELAI_MS)
    expect(recus).toEqual([{ ville: 'Rabat', lock_version: 7 }, { nom: 'Ali B', lock_version: 9 }])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('une écriture EN FILE lit la version à son départ, pas au moment où elle a été demandée', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await act(async () => { h.result.current.flush(); h.result.current.changeStage(VOULUE) })
    expect(recus).toEqual([{ ville: 'Rabat', lock_version: 7 }, { stage: VOULUE, lock_version: 9 }])
    expect(enBase).toMatchObject({ ville: 'Rabat', stage: VOULUE })
  })

  it('une fiche sans version s’enregistre comme avant : le corps ne porte que les champs', async () => {
    const { lock_version: _, ...sans } = FICHE
    const h = ouvrir(sans)
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    expect(recus).toEqual([{ ville: 'Rabat' }])
  })

  it('une lecture plus ANCIENNE que la fiche détenue n’est pas posée', async () => {
    const h = ouvrir()
    taper(h, 'nom', 'Ali B')
    await attendre(DELAI_MS)   // version 9 détenue
    crmApi.getLead.mockResolvedValueOnce({ data: { ...FICHE, ville: 'Ancienne', lock_version: 8 } })
    await relire(h)
    expect(h.result.current.field('nom')).toBe('Ali B')
    expect(h.result.current.field('ville')).toBe('Fès')
    expect(h.result.current.state.server.lock_version).toBe(9)
  })

  it('une réponse d’étape plus ancienne que la fiche détenue n’est pas posée', async () => {
    const h = ouvrir()
    crmApi.updateLead.mockResolvedValueOnce({ data: { ...FICHE, ville: 'Ancienne', stage: VOULUE, lock_version: 3 } })
    await geste(h, 'changeStage', VOULUE)
    expect(h.result.current.state.server).toMatchObject({ ville: 'Fès', lock_version: 7 })
  })
})

describe('L5F-280 — refus de version : le tri, champ par champ', () => {
  it('deux onglets, même champ : rien n’est écrasé, la saisie reste à l’écran, le conflit est montré', async () => {
    const h = await enConflit()
    expect(enBase.ville).toBe('Agadir')
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    expect(h.result.current.field('ville')).toBe('Rabat')
    expect(h.result.current.dirty).toBe(true)
    await attendre(120000)
    expect(recus).toHaveLength(1)   // le champ disputé ne repart jamais seul
    expect(enBase.ville).toBe('Agadir')
  })

  it('le refus pose la fiche actuelle mais garde l’historique et les devis, absents de la réponse', async () => {
    const h = await enConflit()
    expect(h.result.current.state.server).toMatchObject({ lock_version: 8, ville: 'Agadir', ...HISTORIQUE })
  })

  it('« Garder la mienne » : un PATCH avec la version détenue, et la saisie est au serveur', async () => {
    const h = await enConflit()
    await geste(h, 'garderLaMienne', 'ville')
    expect(recus.slice(1)).toEqual([{ ville: 'Rabat', lock_version: 8 }])
    expect(enBase.ville).toBe('Rabat')
    expect(conflits(h)).toEqual([])
    expect(h.result.current.saveState).toBe('saved')
    expect(h.result.current.dirty).toBe(false)
  })

  it('« Garder la mienne » alors que l’autre a encore changé CE champ : un nouveau conflit, rien d’écrasé', async () => {
    const h = await enConflit()
    ailleurs({ ville: 'Tanger' })
    await geste(h, 'garderLaMienne', 'ville')
    expect(enBase.ville).toBe('Tanger')
    expect(conflits(h)).toEqual([{ ...CONFLIT_VILLE, valeurServeur: 'Tanger' }])
    expect(h.result.current.field('ville')).toBe('Rabat')
  })

  it('« Prendre la sienne » : aucune écriture, la fiche est relue une fois, sa valeur s’affiche, le champ n’est plus modifié', async () => {
    const h = await enConflit()
    await geste(h, 'prendreLaSienne', 'ville')
    await attendre(10 * DELAI_MS)
    expect(recus).toHaveLength(1)
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    expect(h.result.current.field('ville')).toBe('Agadir')
    expect(h.result.current.dirty).toBe(false)
    expect(conflits(h)).toEqual([])
    expect(sessionStorage.getItem(CLE)).toBeNull()
  })

  // Essai 5 — fenêtre de conflit laissée ouverte, l'autre personne change ENCORE le champ : « Prendre la sienne »
  // montrait sa valeur d'avant, avec « ✓ Enregistré », jusqu'au rechargement.
  it('« Prendre la sienne » après un second changement ailleurs : sa valeur d’aujourd’hui, pas celle du refus', async () => {
    const h = await enConflit()
    ailleurs({ ville: 'Tanger' })
    await geste(h, 'prendreLaSienne', 'ville')
    await attendre(DELAI_MS)
    expect(h.result.current.field('ville')).toBe('Tanger')
    expect(h.result.current.state.server.ville).toBe('Tanger')
    expect(h.result.current.dirty).toBe(false)
    expect(conflits(h)).toEqual([])
    expect(recus).toHaveLength(1) // rien d'écrit
  })

  it('« Prendre la sienne » quand la relecture échoue : la valeur du refus reste, sans message ni plantage', async () => {
    const h = await enConflit()
    crmApi.getLead.mockRejectedValueOnce(new Error('Network Error'))
    await geste(h, 'prendreLaSienne', 'ville')
    await attendre(DELAI_MS)
    expect(h.result.current.field('ville')).toBe('Agadir')
    expect(conflits(h)).toEqual([])
  })

  it('retaper dans un champ en conflit ne l’envoie pas ; le conflit suit la nouvelle saisie', async () => {
    const h = await enConflit()
    taper(h, 'ville', 'Salé')
    await attendre(10 * DELAI_MS)
    await geste(h, 'flush')
    expect(recus).toHaveLength(1)
    expect(conflits(h)).toEqual([{ ...CONFLIT_VILLE, valeurSaisie: 'Salé' }])
  })

  it('pendant un conflit, les autres champs continuent de s’enregistrer', async () => {
    const h = await enConflit()
    taper(h, 'nom', 'Ali B')
    await attendre(DELAI_MS)
    expect(recus.slice(1)).toEqual([{ nom: 'Ali B', lock_version: 8 }])
    expect(enBase).toMatchObject({ nom: 'Ali B', ville: 'Agadir' })
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
  })

  it('deux champs tapés, un seul disputé : l’autre repart aussitôt avec la nouvelle version', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    taper(h, 'nom', 'Ali B')
    ailleurs({ ville: 'Agadir' })
    await attendre(DELAI_MS)
    expect(recus).toEqual([{ ville: 'Rabat', nom: 'Ali B', lock_version: 7 }, { nom: 'Ali B', lock_version: 8 }])
    expect(enBase).toMatchObject({ nom: 'Ali B', ville: 'Agadir' })
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
  })

  it('deux onglets, champs différents : aucun conflit, aucun message, les deux valeurs au serveur et à l’écran', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ societe: 'Rif' })
    await attendre(DELAI_MS)
    expect(enBase).toMatchObject({ ville: 'Rabat', societe: 'Rif' })
    expect(h.result.current.field('societe')).toBe('Rif')
    expect(conflits(h)).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
    expect(h.result.current.saveState).toBe('saved')
  })

  it('une note ou un appel ailleurs monte la version sans toucher aux champs : un refus, un renvoi réussi, aucun message', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs()
    await attendre(DELAI_MS)   // le renvoi part aussitôt, pas 1,5 s plus tard
    expect(recus).toEqual([{ ville: 'Rabat', lock_version: 7 }, { ville: 'Rabat', lock_version: 8 }])
    expect(enBase.ville).toBe('Rabat')
    expect(toast.error).not.toHaveBeenCalled()
    expect(conflits(h)).toEqual([])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('l’autre a écrit la même valeur : déjà enregistré, rien ne repart', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ ville: 'Rabat' })
    await attendre(10 * DELAI_MS)
    expect(recus).toHaveLength(1)
    expect(h.result.current.dirty).toBe(false)
    expect(conflits(h)).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('valeur reconnue « déjà enregistrée », puis changée ailleurs : la nôtre ne l’écrase pas en silence', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ ville: 'Rabat' })
    await attendre(DELAI_MS)          // rien à envoyer : la saisie vaut celle du serveur
    ailleurs({ ville: 'Agadir' })
    await relire(h)
    await attendre(10 * DELAI_MS)
    expect(enBase.ville).toBe('Agadir')
  })

  it('valeur reconnue « déjà enregistrée », retapée alors que l’autre l’a changée : conflit, rien d’écrasé', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ ville: 'Rabat' })
    await attendre(DELAI_MS)
    taper(h, 'ville', 'Salé')
    ailleurs({ ville: 'Agadir' })
    await attendre(10 * DELAI_MS)
    expect(enBase.ville).toBe('Agadir')
    expect(conflits(h)).toEqual([{ ...CONFLIT_VILLE, valeurSaisie: 'Salé' }])
  })

  it('trois renvois au plus : quatre requêtes, puis l’erreur, la saisie gardée, et plus rien ne part seul', async () => {
    avantPatch = () => ailleurs()   // la version monte avant CHAQUE envoi
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    expect(recus.map((c) => c.lock_version)).toEqual([7, 8, 9, 10])
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toBe(MESSAGE_FICHE_CHANGEE)
    expect(h.result.current.field('ville')).toBe('Rabat')
    await attendre(120000)
    expect(recus).toHaveLength(4)
    avantPatch = null
    await geste(h, 'retry')         // « Réessayer » reste possible
    expect(enBase.ville).toBe('Rabat')
    expect(h.result.current.saveState).toBe('saved')
  })
})

describe('L5F-280 — réponse perdue : notre propre écriture est reconnue', () => {
  it('écrit mais réponse perdue, puis retapé : le 409 ne montre pas un conflit avec nous-mêmes, la dernière frappe part', async () => {
    incidents = ['apres']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    expect(enBase.ville).toBe('Rabat')
    taper(h, 'ville', 'Salé')
    await attendre(5000)
    expect(enBase.ville).toBe('Salé')
    expect(conflits(h)).toEqual([])
    expect(recus.map((c) => [c.ville, c.lock_version])).toEqual([['Rabat', 7], ['Salé', 7], ['Salé', 9]])
    expect(h.result.current.saveState).toBe('saved')
  })

  it('écrit mais réponse perdue, rien retapé : reconnu au 409, la fiche dit « enregistré » et ne renvoie rien', async () => {
    incidents = ['apres']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    expect(h.result.current.saveState).toBe('error')
    await attendre(5000)
    expect(recus).toHaveLength(2)
    expect(h.result.current.dirty).toBe(false)
    expect(conflits(h)).toEqual([])
    expect(h.result.current.saveState).toBe('saved')   // le serveur a répondu et tient notre valeur
  })

  it('la panne est finie dès que le serveur répond, même par un refus de version : quitter un champ envoie de nouveau', async () => {
    incidents = ['apres']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS + 5000)
    taper(h, 'nom', 'Ali B')
    act(() => { h.result.current.quitterChamp() })
    await attendre(0)
    expect(recus.at(-1)).toMatchObject({ nom: 'Ali B' })
    expect(recus).toHaveLength(3)
  })

  it('réponse perdue, puis une relecture montre la valeur écrite : l’erreur tombe', async () => {
    incidents = ['apres']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    await relire(h)
    expect(h.result.current.dirty).toBe(false)
    expect(h.result.current.saveState).not.toBe('error')
    expect(h.result.current.etatEnregistrement).not.toBe('erreur')
  })

  it('réponse perdue puis valeur changée ailleurs : c’est un vrai conflit', async () => {
    incidents = ['apres']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    ailleurs({ ville: 'Agadir' })
    await attendre(5000)
    expect(enBase.ville).toBe('Agadir')
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
  })

  it('réponse perdue puis valeur remise à l’origine : elle repart, elle n’est pas donnée pour enregistrée', async () => {
    incidents = ['apres']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    taper(h, 'ville', 'Fès')
    expect(h.result.current.dirty).toBe(true)
    await attendre(5000)
    expect(enBase.ville).toBe('Fès')
    expect(h.result.current.dirty).toBe(false)
  })

  it('hors ligne puis retour : l’envoi porte l’ANCIENNE version, le serveur juge, l’autre n’est pas écrasé', async () => {
    incidents = ['avant']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    ailleurs({ ville: 'Agadir' })
    await act(async () => { window.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(0) })
    expect(recus.map((c) => c.lock_version)).toEqual([7, 7])
    expect(enBase.ville).toBe('Agadir')
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    expect(h.result.current.field('ville')).toBe('Rabat')
  })
})

describe('L5F-280 — une fiche reçue pendant la saisie est triée de la même façon', () => {
  it('relecture pendant la saisie, champ tapé changé ailleurs : conflit, aucun PATCH porteur de la version fraîche', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ ville: 'Agadir' })
    await relire(h)
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    await attendre(10 * DELAI_MS)
    expect(recus).toEqual([])
    expect(enBase.ville).toBe('Agadir')
  })

  it('même tri par `refreshServer` (après un devis, une facture)', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ ville: 'Agadir' })
    await geste(h, 'refreshServer')
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
  })

  it('même tri sur la réponse d’un changement d’étape', async () => {
    const h = await enConflit()
    await geste(h, 'prendreLaSienne', 'ville')
    taper(h, 'ville', 'Salé')
    // L'étape est acceptée et sa réponse montre que la ville a changé entre les deux envois.
    incidents = ['avant']
    crmApi.updateLead.mockImplementationOnce(recevoir).mockImplementationOnce(async (id, corps) => {
      enBase = { ...enBase, ville: 'Tanger', stage: corps.stage, lock_version: enBase.lock_version + 2 }
      return { data: { ...enBase } }
    })
    await geste(h, 'changeStage', VOULUE)
    await attendre(60000)
    expect(enBase.ville).toBe('Tanger')
    expect(conflits(h)).toEqual([{ champ: 'ville', valeurServeur: 'Tanger', valeurSaisie: 'Salé', groupe: ['ville'] }])
  })

  it('un champ non tapé ici est rechargé en silence, la saisie des autres reste et part', async () => {
    const h = ouvrir()
    taper(h, 'nom', 'Ali B')
    ailleurs({ ville: 'Agadir' })
    await relire(h)
    expect(h.result.current.field('ville')).toBe('Agadir')
    expect(conflits(h)).toEqual([])
    await attendre(DELAI_MS)
    expect(recus).toEqual([{ nom: 'Ali B', lock_version: 8 }])
  })

  it('valeur remise à l’origine puis changée ailleurs : celle du serveur est prise, rien ne part', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    taper(h, 'ville', 'Fès')
    ailleurs({ ville: 'Agadir' })
    await relire(h)
    await attendre(10 * DELAI_MS)
    expect(h.result.current.field('ville')).toBe('Agadir')
    expect(conflits(h)).toEqual([])
    expect(recus).toEqual([])
  })

  it('frappe pendant l’envoi, puis relecture : elle se compare à la valeur que l’envoi a écrite', async () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await act(async () => { h.result.current.flush(); h.result.current.setField('ville', 'Salé') })
    await relire(h)
    expect(conflits(h)).toEqual([])
    await attendre(DELAI_MS)
    expect(enBase.ville).toBe('Salé')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('saisie commencée sur une ligne PARTIELLE : la lecture de la MÊME version n’invente pas de conflit', async () => {
    const h = ouvrir({ id: 1, nom: 'Ali', stage: DEPART, lock_version: 7 })   // la liste ne sert pas la ville
    taper(h, 'ville', 'Rabat')
    await relire(h)                 // version 7 : personne n'a rien changé
    expect(conflits(h)).toEqual([])
    await attendre(DELAI_MS)
    expect(enBase.ville).toBe('Rabat')
  })
})

describe('L5F-280 — les champs groupés se trient en bloc', () => {
  it('latitude disputée, longitude tapée aussi : aucune ne part, seule la latitude est montrée, avec son groupe', async () => {
    const h = ouvrir()
    taper(h, 'gps_lat', '34.5')
    taper(h, 'gps_lng', '-6.5')
    taper(h, 'nom', 'Ali B')
    ailleurs({ gps_lat: '30.4' })
    await attendre(10 * DELAI_MS)
    expect(recus.slice(1)).toEqual([{ nom: 'Ali B', lock_version: 8 }])
    expect(enBase).toMatchObject({ gps_lat: '30.4', gps_lng: '-5.1' })
    expect(conflits(h)).toHaveLength(1)
    expect(conflits(h)[0]).toMatchObject({ champ: 'gps_lat', valeurServeur: '30.4', valeurSaisie: '34.5' })
    expect([...conflits(h)[0].groupe].sort()).toEqual(['gps_lat', 'gps_lng'])
  })

  it('« Garder la mienne » renvoie tout le groupe ensemble', async () => {
    const h = ouvrir()
    taper(h, 'gps_lat', '34.5')
    taper(h, 'gps_lng', '-6.5')
    ailleurs({ gps_lat: '30.4' })
    await attendre(DELAI_MS)
    await geste(h, 'garderLaMienne', 'gps_lat')
    expect(recus.at(-1)).toEqual({ gps_lat: '34.5', gps_lng: '-6.5', lock_version: 8 })
    expect(conflits(h)).toEqual([])
  })

  it('latitude en conflit, longitude tapée ENSUITE : elle attend elle aussi, jamais une position à moitié écrite', async () => {
    const h = ouvrir()
    taper(h, 'gps_lat', '34.5')
    ailleurs({ gps_lat: '30.4', gps_lng: '-9.6' })
    await attendre(DELAI_MS)
    expect(conflits(h).map((c) => c.champ)).toEqual(['gps_lat'])
    taper(h, 'gps_lng', '-6.5')
    await attendre(10 * DELAI_MS)
    expect(recus).toHaveLength(1)
    expect(enBase).toMatchObject({ gps_lat: '30.4', gps_lng: '-9.6' })
  })
})

describe('L5F-280 — champ refusé par une règle ET version dépassée', () => {
  const EMAIL_REFUSE = { response: { status: 400, data: { email: ['Saisissez une adresse e-mail valide.'] } } }
  const emailRefuse = async () => {
    incidents = [EMAIL_REFUSE]
    const h = ouvrir()
    taper(h, 'email', 'ali@')
    await attendre(DELAI_MS)
    expect(h.result.current.saveState).toBe('error')
    return h
  }

  it('« Réessayer » sur une version dépassée : le champ repart avec la nouvelle version, il n’est pas abandonné en route', async () => {
    const h = await emailRefuse()
    ailleurs()                       // une note ailleurs : personne n'a touché à l'e-mail
    await geste(h, 'retry')
    expect(recus.at(-1)).toEqual({ email: 'ali@', lock_version: 8 })
    expect(enBase.email).toBe('ali@')
  })

  it('un conflit sur un autre champ n’efface pas l’erreur de l’e-mail : une fois tranché, elle est toujours dite', async () => {
    const h = await emailRefuse()
    taper(h, 'ville', 'Rabat')
    ailleurs({ ville: 'Agadir' })
    await attendre(DELAI_MS)
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    await geste(h, 'prendreLaSienne', 'ville')
    expect(h.result.current.field('email')).toBe('ali@')
    expect(h.result.current.saveState).toBe('error')
    expect(h.result.current.state.saveError).toContain('Saisissez une adresse e-mail valide.')
  })
})

describe('L5F-280 — quitter la fiche', () => {
  it('la sortie envoie sans relire la fiche', async () => {
    const action = vi.fn()
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    expect(await geste(h, 'leaveGuard', action)).toBe(true)
    expect(crmApi.getLead).not.toHaveBeenCalled()
    expect(action).toHaveBeenCalledTimes(1)
    expect(enBase.ville).toBe('Rabat')
  })

  it.each(['garderLaMienne', 'prendreLaSienne'])(
    'un conflit retient la sortie sans poser « Abandonner ? » ; une fois tranché (%s), elle marche', async (choix) => {
      const action = vi.fn()
      const h = ouvrir()
      taper(h, 'ville', 'Rabat')
      ailleurs({ ville: 'Agadir' })
      expect(await geste(h, 'leaveGuard', action)).toBe(false)
      expect(conflits(h)).toEqual([CONFLIT_VILLE])
      expect(question.poser).not.toHaveBeenCalled()
      expect(action).not.toHaveBeenCalled()
      await geste(h, choix, 'ville')
      expect(await geste(h, 'leaveGuard', action)).toBe(true)
      expect(action).toHaveBeenCalledTimes(1)
      expect(enBase.ville).toBe(choix === 'garderLaMienne' ? 'Rabat' : 'Agadir')
    })

  it('version dépassée sans champ disputé : la sortie aboutit du premier coup', async () => {
    const action = vi.fn()
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    ailleurs({ societe: 'Rif' })
    expect(await geste(h, 'leaveGuard', action)).toBe(true)
    expect(enBase).toMatchObject({ ville: 'Rabat', societe: 'Rif' })
  })

  it('fermer la fiche avec un conflit : rien ne part, la saisie reste dans la copie de session', async () => {
    const h = await enConflit()
    await act(async () => { h.unmount(); await vi.advanceTimersByTimeAsync(0) })
    expect(recus).toHaveLength(1)
    expect(copie().draft).toEqual({ ville: 'Rabat' })
  })
})

describe('L5F-280 — copie de session et réouverture', () => {
  const COPIE = { draft: { ville: 'Rabat' }, note: '', base: { ville: 'Fès' }, version: 7 }
  const deposer = (c) => sessionStorage.setItem(CLE, JSON.stringify(c))

  it('la copie garde la saisie, la note, la valeur d’origine de chaque champ tapé et la version lue', () => {
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    expect(copie()).toEqual(COPIE)
  })

  it('ce qui est parti sans réponse est gardé aussi', async () => {
    incidents = ['avant']
    const h = ouvrir()
    taper(h, 'ville', 'Rabat')
    await attendre(DELAI_MS)
    expect(copie()).toEqual({ ...COPIE, envoye: { ville: ['Rabat'] } })
  })

  it('rouverte, rien n’a changé ailleurs : le brouillon est affiché, rien ne part sans geste, pas de conflit', async () => {
    deposer(COPIE)
    const h = ouvrir()
    await relire(h)
    await attendre(10 * DELAI_MS)
    expect(h.result.current.field('ville')).toBe('Rabat')
    expect(conflits(h)).toEqual([])
    expect(recus).toEqual([])
  })

  it('rouverte alors que le champ a changé ailleurs : le conflit se voit dès la lecture d’ouverture, sans requête', async () => {
    deposer(COPIE)
    ailleurs({ ville: 'Agadir' })
    const h = ouvrir()              // la ligne de la liste date d'avant
    await relire(h)
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    expect(h.result.current.field('ville')).toBe('Rabat')
    await attendre(10 * DELAI_MS)
    expect(recus).toEqual([])
  })

  it('une ligne de liste plus ANCIENNE que la copie ne juge pas le brouillon : la lecture fraîche, si', async () => {
    // À la version 7 la ville valait « Fès » ; la saisie a remis l'ancienne valeur « Casa », que la liste montre encore.
    deposer({ ...COPIE, draft: { ville: 'Casa' } })
    ailleurs({ ville: 'Agadir' })
    const h = ouvrir({ ...FICHE, ville: 'Casa', lock_version: 5 })
    await relire(h)
    expect(conflits(h)).toEqual([{ ...CONFLIT_VILLE, valeurSaisie: 'Casa' }])
    act(() => { h.result.current.clearRestored() })
    await attendre(DELAI_MS)
    expect(enBase.ville).toBe('Agadir')
  })

  it('une ancienne copie, sans valeur d’origine : pas de conflit inventé, le brouillon part après un geste', async () => {
    deposer({ draft: { ville: 'Rabat' }, note: '' })
    ailleurs({ ville: 'Agadir' })
    const h = ouvrir()
    await relire(h)
    expect(conflits(h)).toEqual([])
    expect(h.result.current.field('ville')).toBe('Rabat')
    await attendre(10 * DELAI_MS)
    expect(recus).toEqual([])
    act(() => { h.result.current.clearRestored() })
    await attendre(DELAI_MS)
    expect(enBase.ville).toBe('Rabat')
  })

  it('réponse perdue, fiche fermée puis rouverte : notre écriture est reconnue, pas de conflit avec nous-mêmes', async () => {
    deposer({ ...COPIE, draft: { ville: 'Salé' }, envoye: { ville: ['Rabat'] } })
    ailleurs({ ville: 'Rabat' })    // c'était notre envoi
    const h = ouvrir()
    await relire(h)
    expect(conflits(h)).toEqual([])
    act(() => { h.result.current.clearRestored() })
    await attendre(DELAI_MS)
    expect(enBase.ville).toBe('Salé')
  })
})

describe('L5F-280 — changement d’étape', () => {
  it('fiche changée ailleurs, étape inchangée : le changement aboutit avec la nouvelle version, sans message', async () => {
    const h = ouvrir()
    ailleurs({ ville: 'Agadir' })
    await geste(h, 'changeStage', VOULUE)
    expect(recus).toEqual([{ stage: VOULUE, lock_version: 7 }, { stage: VOULUE, lock_version: 8 }])
    expect(enBase.stage).toBe(VOULUE)
    expect(h.result.current.state.server).toMatchObject({ stage: VOULUE, ville: 'Agadir' })
    expect(toast.error).not.toHaveBeenCalled()
    expect(conflits(h)).toEqual([])
  })

  const etapeDisputee = async (options) => {
    const h = ouvrir(undefined, options)
    ailleurs({ stage: AUTRE })
    await geste(h, 'changeStage', VOULUE)
    return h
  }

  it('étape changée ailleurs : rien n’est forcé, pas de toast quand l’écran montre les conflits, le conflit porte les deux étapes', async () => {
    const h = await etapeDisputee({ conflitsMontres: true })
    expect(recus).toHaveLength(1)
    expect(enBase.stage).toBe(AUTRE)
    expect(h.result.current.state.server.stage).toBe(AUTRE)
    expect(toast.error).not.toHaveBeenCalled()
    expect(conflits(h)).toHaveLength(1)
    expect(conflits(h)[0]).toMatchObject({ champ: 'stage', valeurServeur: AUTRE, valeurSaisie: VOULUE })
  })

  it('« Garder la mienne » sur l’étape rend l’étape voulue et n’envoie rien : c’est l’écran qui rejoue', async () => {
    const h = await etapeDisputee()
    expect(await geste(h, 'garderLaMienne', 'stage')).toEqual({ stage: VOULUE })
    expect(conflits(h)).toEqual([])
    expect(recus).toHaveLength(1)
    await geste(h, 'changeStage', VOULUE, { confirmeRecul: true })
    expect(recus.at(-1)).toEqual({ stage: VOULUE, confirme_recul: true, lock_version: 8 })
    expect(enBase.stage).toBe(VOULUE)
  })

  it('« Prendre la sienne » sur l’étape retire le conflit, sans requête', async () => {
    const h = await etapeDisputee()
    await geste(h, 'prendreLaSienne', 'stage')
    expect(conflits(h)).toEqual([])
    expect(h.result.current.state.server.stage).toBe(AUTRE)
    expect(recus).toHaveLength(1)
  })

  it('un conflit d’étape n’empêche pas de quitter la fiche, même avec une saisie à enregistrer', async () => {
    const action = vi.fn()
    const h = await etapeDisputee()
    taper(h, 'ville', 'Rabat')
    expect(await geste(h, 'leaveGuard', action)).toBe(true)
    expect(action).toHaveBeenCalledTimes(1)
    expect(enBase.ville).toBe('Rabat')
    expect(question.poser).not.toHaveBeenCalled()
  })
})

// Tirage à graine fixe : la commerciale et une autre personne agissent au hasard, le réseau tombe, les réponses se perdent.
// Trois règles : (i) une valeur de l'autre n'est écrasée que si la commerciale l'a eue sous les yeux (affichée quand elle a
// commencé à taper, ou montrée par le conflit qu'elle a tranché) ; (ii) une saisie non écrite est toujours à l'écran ;
// (iii) tout finit par être écrit une fois les conflits tranchés. Une faute porte sa graine et ses gestes, donc se rejoue.
describe('L5F-280 — deux personnes au hasard', () => {
  const alea = (graine) => () => {
    graine = (graine + 0x6D2B79F5) | 0
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const CHAMPS = ['ville', 'societe', 'gps_lat', 'gps_lng']
  const jouer = async (graine) => {
    const hasard = alea(graine); const tire = (l) => l[Math.floor(hasard() * l.length)]
    const fautes = []; const trace = []
    const vu = Object.fromEntries(CHAMPS.map((k) => [k, new Set([FICHE[k]])]))   // valeurs que la commerciale connaît
    const voulu = {}; let n = 0
    sessionStorage.clear(); enBase = { ...FICHE }; recus = []; incidents = []
    const faute = (quoi) => fautes.push(`${graine} ${quoi} : ${trace.join(' ')}`)
    crmApi.updateLead.mockImplementation(async (id, corps) => {
      const avant = enBase
      try { return await recevoir(id, corps) } finally {
        if (enBase !== avant) {
          for (const k of CHAMPS) {
            if (!(k in corps)) continue
            if (!vu[k].has(avant[k]) && avant[k] !== corps[k]) faute(`(i) ${k} ${avant[k]} écrasé par ${corps[k]}`)
            vu[k].add(corps[k])
            if (voulu[k] === corps[k]) delete voulu[k]
          }
        }
      }
    })
    const h = ouvrir()
    const trancher = async (choix, c) => {
      for (const m of c.groupe) {
        if (choix === 'garderLaMienne') vu[m].add(h.result.current.state.server[m])
        else delete voulu[m]
      }
      trace.push(`${choix}:${c.champ}`)
      await geste(h, choix, c.champ)
    }
    const jeux = {
      taper: () => {
        const k = tire(CHAMPS); const v = `moi${n += 1}`
        vu[k].add(h.result.current.field(k)); vu[k].add(v); voulu[k] = v
        trace.push(`${k}=${v}`); taper(h, k, v)
      },
      autre: () => {
        const k = tire(CHAMPS); const v = hasard() < 0.25 && voulu[k] ? voulu[k] : `autre${n += 1}`
        trace.push(`AILLEURS ${k}=${v}`); ailleurs({ [k]: v })
        if (voulu[k] === v) delete voulu[k]
      },
      noteAilleurs: () => { trace.push('NOTE'); ailleurs() },
      attendre: () => { trace.push('délai'); return attendre(DELAI_MS) },
      relire: () => { trace.push('relire'); return relire(h) },
      panne: () => { const i = tire(['avant', 'apres']); trace.push(`panne ${i}`); incidents.push(i) },
      etape: () => { trace.push('étape'); return geste(h, 'changeStage', tire([DEPART, VOULUE])) },
      trancher: () => {
        const c = conflits(h)[0]
        return c && c.champ !== 'stage' ? trancher(tire(['garderLaMienne', 'prendreLaSienne']), c) : undefined
      },
    }
    for (let i = 0; i < 14; i += 1) {
      await jeux[tire(['taper', 'taper', 'taper', 'autre', 'autre', 'noteAilleurs', 'attendre', 'attendre', 'relire', 'panne', 'etape', 'trancher'])]()
      for (const [k, v] of Object.entries(voulu)) if (h.result.current.field(k) !== v) faute(`(ii) ${k}≠${v} à l'écran`)
    }
    incidents = []
    for (let i = 0; i < 8; i += 1) {
      await attendre(61000)
      const c = conflits(h).find(({ champ }) => champ !== 'stage')
      if (c) await trancher('garderLaMienne', c)
    }
    for (const [k, v] of Object.entries(voulu)) if (enBase[k] !== v) faute(`(iii) ${k}=${v} jamais écrit (${enBase[k]})`)
    h.unmount()
    return fautes
  }

  it('300 parties (graines 1 à 300) : rien d’écrasé en silence, rien de perdu', async () => {
    const fautes = []
    for (let graine = 1; graine <= 300; graine += 1) fautes.push(...await jouer(graine))
    expect(fautes).toEqual([])
  }, 60000)
})

describe('L5F-280 — un conflit n’est jamais muet', () => {
  it('écran sans affichage des conflits : un seul toast par champ disputé, pas un de plus aux relectures', async () => {
    const h = await enConflit()
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    await relire(h)
    await attendre(60000)
    expect(toast.error.mock.calls).toEqual([[MESSAGE_FICHE_CHANGEE]])
  })

  it('écran qui montre `conflits` lui-même (`conflitsMontres`) : aucun toast', async () => {
    const h = await enConflit({ conflitsMontres: true })
    expect(conflits(h)).toEqual([CONFLIT_VILLE])
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe('L5F-280 — l’ancien avertissement « modifiée ailleurs » n’existe plus', () => {
  it.each(['checkStale', 'saveAnyway', 'dismissStale'])('le moteur ne rend plus `%s`', (nom) => {
    expect(ouvrir().result.current).not.toHaveProperty(nom)
  })

  it('l’état ne porte plus `stale`', () => {
    expect(ouvrir().result.current.state).not.toHaveProperty('stale')
  })
})
