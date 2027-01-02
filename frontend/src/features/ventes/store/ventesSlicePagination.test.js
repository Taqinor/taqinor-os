import { describe, it, expect, vi } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'

// ADEV35 — le store des bons de commande lit TOUTES les pages DRF
// `{count,next,results}` (sonde : count 57, 50 reçus sur la page 1) ; une
// liste de 10 éléments ne fait qu'une requête. Le vrai thunk + le vrai réducteur
// tournent ; seul le réseau (ventesApi) est simulé, avec la forme paginée réelle.
vi.mock('../../../api/ventesApi', () => ({
  default: { getBonsCommande: vi.fn(), getDevis: vi.fn(), getDevisSynthese: vi.fn(), getDevisOnglets: vi.fn(() => Promise.resolve({ data: null })) },
}))

import ventesApi from '../../../api/ventesApi'
import ventesReducer, { fetchBonsCommande, fetchDevis, rafraichirDevis } from './ventesSlice'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const bc = (i) => ({ id: i, reference: `BC-${i}` })
const store = () => configureStore({ reducer: { ventes: ventesReducer } })

describe('ADEV35 — fetchBonsCommande lit toutes les pages', () => {
  it('57 BC sur deux pages → 57 dans le store', async () => {
    ventesApi.getBonsCommande.mockImplementation(({ page } = {}) => Promise.resolve({
      data: page === 2
        ? { count: 57, next: null, results: Array.from({ length: 7 }, (_, i) => bc(51 + i)) }
        : { count: 57, next: '?page=2', results: Array.from({ length: 50 }, (_, i) => bc(i + 1)) },
    }))
    const s = store()
    await s.dispatch(fetchBonsCommande())
    expect(s.getState().ventes.bonsCommande).toHaveLength(57)
  })

  it('une liste de 10 éléments fait une seule requête', async () => {
    ventesApi.getBonsCommande.mockReset()
    ventesApi.getBonsCommande.mockResolvedValue({
      data: { count: 10, next: null, results: Array.from({ length: 10 }, (_, i) => bc(i + 1)) },
    })
    const s = store()
    await s.dispatch(fetchBonsCommande())
    expect(ventesApi.getBonsCommande).toHaveBeenCalledTimes(1)
    expect(s.getState().ventes.bonsCommande).toHaveLength(10)
  })
})

// T4-X4-005 — l'écran Devis demande UNE page (jamais toutes) et la synthèse
// servie de son en-tête ; une synthèse en échec ne vide pas la page, une page
// en échec ne vide pas les lignes déjà affichées.
describe('T4-X4-005 — fetchDevis(requete) : une page et sa synthèse', () => {
  const requete = { page: 2, page_size: 25, actifs: 1 }
  const page = (n) => ({ data: { count: 60, next: null, results: Array.from({ length: n }, (_, i) => ({ id: i + 1 })) } })

  it('une seule requête de page, compte et synthèse rangés', async () => {
    ventesApi.getDevis.mockReset().mockResolvedValue(page(25))
    ventesApi.getDevisSynthese.mockReset().mockResolvedValue({ data: exempleContrat('ventes', 'devis_synthese') })
    const s = store()
    await s.dispatch(fetchDevis(requete))
    await vi.waitFor(() => expect(s.getState().ventes.devisSynthese).not.toBeNull())
    expect(ventesApi.getDevis).toHaveBeenCalledTimes(1)
    expect(ventesApi.getDevis.mock.calls[0][0]).toEqual(requete)
    const v = s.getState().ventes
    expect(v.devis).toHaveLength(25)
    expect(v.devisCount).toBe(60)
    expect(v.devisRequete).toEqual(requete)
    expect(v.devisSynthese.total).toBe(exempleContrat('ventes', 'devis_synthese').total)
    expect(v.devisSyntheseEchec).toBe(false)
  })

  it('synthèse en échec : la page arrive quand même, échec signalé', async () => {
    ventesApi.getDevis.mockReset().mockResolvedValue(page(3))
    ventesApi.getDevisSynthese.mockReset().mockRejectedValue(new Error('500'))
    const s = store()
    await s.dispatch(fetchDevis(requete))
    expect(s.getState().ventes.devis).toHaveLength(3)
    await vi.waitFor(() => expect(s.getState().ventes.devisSyntheseEchec).toBe(true))
    expect(s.getState().ventes.devisSyntheseChargement).toBe(false)
  })

  // Revue de la liste : la synthèse (≈ 11 s à froid) ne retarde PAS la page ; en
  // attendant elle est « en calcul » (pas un échec), puis rangée à son arrivée.
  it('synthèse lente : la page est là tout de suite, « en calcul » puis rangée', async () => {
    vi.useFakeTimers()
    try {
      ventesApi.getDevis.mockReset().mockResolvedValue(page(5))
      ventesApi.getDevisSynthese.mockReset().mockImplementation(() => new Promise((resolve) => {
        setTimeout(() => resolve({ data: exempleContrat('ventes', 'devis_synthese') }), 30000)
      }))
      const s = store()
      await s.dispatch(fetchDevis(requete))
      let v = s.getState().ventes
      expect(v.devis).toHaveLength(5)
      expect(v.devisSyntheseChargement).toBe(true)
      expect(v.devisSyntheseEchec).toBe(false)
      expect(v.devisSynthese).toBeNull()
      await vi.advanceTimersByTimeAsync(31000)
      v = s.getState().ventes
      expect(v.devisSyntheseChargement).toBe(false)
      expect(v.devisSynthese.total).toBe(exempleContrat('ventes', 'devis_synthese').total)
    } finally { vi.useRealTimers() }
  })

  it('synthèse qui échoue après la limite : alors seulement l’échec est posé', async () => {
    vi.useFakeTimers()
    try {
      ventesApi.getDevis.mockReset().mockResolvedValue(page(2))
      ventesApi.getDevisSynthese.mockReset().mockImplementation(() => new Promise((_, rejeter) => {
        setTimeout(() => rejeter(new Error('timeout')), 60000)
      }))
      const s = store()
      await s.dispatch(fetchDevis(requete))
      await vi.advanceTimersByTimeAsync(30000)
      expect(s.getState().ventes.devisSyntheseEchec).toBe(false)
      await vi.advanceTimersByTimeAsync(31000)
      expect(s.getState().ventes.devisSyntheseEchec).toBe(true)
    } finally { vi.useRealTimers() }
  })

  it('page en échec : les lignes déjà affichées restent, l’erreur est posée', async () => {
    ventesApi.getDevis.mockReset().mockResolvedValueOnce(page(4)).mockRejectedValueOnce({ message: 'timeout' })
    ventesApi.getDevisSynthese.mockReset().mockResolvedValue({ data: exempleContrat('ventes', 'devis_synthese') })
    const s = store()
    await s.dispatch(fetchDevis(requete))
    await s.dispatch(fetchDevis({ ...requete, page: 3 }))
    expect(s.getState().ventes.devis).toHaveLength(4)
    expect(s.getState().ventes.error).toBe('timeout')
  })

  // Lot 7 — onglets et total de la vue (`GET devis/onglets/`) : mêmes filtres que la page, sans page ni tri.
  const onglets = (nombre) => ({
    onglets: [{ cle: 'tous', nombre }], vue: { nombre, total_ttc: 1000, totaux_a_jour: true, totaux_en_attente: 0 },
    vieux_brouillons: 10, brouillons_ranges: 0, corriges_non_relus: 1, client: null,
  })
  const preparer = () => {
    ventesApi.getDevis.mockReset().mockResolvedValue(page(2))
    ventesApi.getDevisSynthese.mockReset().mockResolvedValue({ data: exempleContrat('ventes', 'devis_synthese') })
  }

  it('onglets : demandés avec les filtres de la vue, pas relus pour une autre page ou un autre tri', async () => {
    preparer()
    ventesApi.getDevisOnglets.mockReset().mockResolvedValue({ data: onglets(60) })
    const s = store()
    const vue = { ...requete, brouillons: 'recents', onglet: 'a_envoyer' }
    await s.dispatch(fetchDevis(vue))
    await vi.waitFor(() => expect(s.getState().ventes.devisOnglets?.vue.nombre).toBe(60))
    expect(ventesApi.getDevisOnglets.mock.calls[0][0]).toEqual({ actifs: 1, brouillons: 'recents', onglet: 'a_envoyer' })
    await s.dispatch(fetchDevis({ ...vue, page: 3, tri: '-total' }))
    expect(ventesApi.getDevisOnglets).toHaveBeenCalledTimes(1)
  })

  it('onglets : la réponse d’une vue quittée n’est jamais posée ; un échec n’affiche pas les anciens nombres', async () => {
    preparer()
    let repondre
    ventesApi.getDevisOnglets.mockReset()
      .mockImplementationOnce(() => new Promise((resolve) => { repondre = resolve }))
      .mockResolvedValueOnce({ data: onglets(4) })
      .mockRejectedValueOnce(new Error('500'))
    const s = store()
    await s.dispatch(fetchDevis(requete))
    await s.dispatch(fetchDevis({ ...requete, onglet: 'a_envoyer' }))
    repondre({ data: onglets(60) })
    await vi.waitFor(() => expect(s.getState().ventes.devisOnglets?.vue.nombre).toBe(4))
    await s.dispatch(fetchDevis({ ...requete, onglet: 'jamais_ouverts' }))
    await vi.waitFor(() => expect(s.getState().ventes.devisOnglets).toBeNull())
    expect(s.getState().ventes.devis).toHaveLength(2)
  })

  // Revue du 02/01/2027 (M3) — la synthèse ne dépend d'aucun filtre : chaque clic la relançait, et chaque lecture
  // annulée continuait de tourner au serveur (5 à 21 s, deux 502 mesurés).
  it('synthèse : lue une fois pour dix filtres ; relue pour la même vue, après un geste, au bout d’une minute', async () => {
    preparer()
    ventesApi.getDevisOnglets.mockReset().mockResolvedValue({ data: onglets(60) })
    ventesApi.getDevisById = vi.fn(() => Promise.resolve({ data: { id: 1 } }))
    const s = store()
    const lue = (n) => vi.waitFor(() => {
      expect(ventesApi.getDevisSynthese).toHaveBeenCalledTimes(n)
      expect(s.getState().ventes.devisSyntheseChargement).toBe(false)
    })
    await s.dispatch(fetchDevis(requete)); await lue(1)
    for (let p = 3; p < 13; p += 1) await s.dispatch(fetchDevis({ ...requete, q: `n${p}` }))
    await lue(1)
    await s.dispatch(fetchDevis({ ...requete, q: 'n12' })); await lue(2)
    await s.dispatch(rafraichirDevis(1))
    await s.dispatch(fetchDevis(requete)); await lue(3)
    const maintenant = Date.now()
    const horloge = vi.spyOn(Date, 'now').mockReturnValue(maintenant + 61_000)
    await s.dispatch(fetchDevis({ ...requete, q: 'plus tard' })); await lue(4)
    horloge.mockRestore()
  })

  it('synthèse : changer de filtre pendant sa lecture ne l’annule pas et n’en lance pas une seconde', async () => {
    preparer()
    let repondre
    ventesApi.getDevisOnglets.mockReset().mockResolvedValue({ data: onglets(60) })
    ventesApi.getDevisSynthese.mockReset().mockImplementation(() => new Promise((r) => { repondre = r }))
    const s = store()
    const premiere = s.dispatch(fetchDevis(requete))
    premiere.abort()
    await s.dispatch(fetchDevis({ ...requete, statut_effectif: 'envoye' }))
    expect(ventesApi.getDevisSynthese).toHaveBeenCalledTimes(1)
    expect(ventesApi.getDevisSynthese.mock.calls[0][0]?.signal).toBeUndefined()
    repondre({ data: exempleContrat('ventes', 'devis_synthese') })
    await vi.waitFor(() => expect(s.getState().ventes.devisSynthese).not.toBeNull())
  })

  it('m1 — une autre vue se lit : les nombres d’avant sont retirés, sauf ceux que le filtre ne touche pas', async () => {
    preparer()
    ventesApi.getDevisOnglets.mockReset().mockResolvedValueOnce({ data: onglets(60) }).mockReturnValue(new Promise(() => {}))
    const s = store()
    const lus = () => s.getState().ventes.devisOnglets
    await s.dispatch(fetchDevis(requete))
    await vi.waitFor(() => expect(lus()?.vue.nombre).toBe(60))
    expect(s.getState().ventes.devisOngletsLecture).toBe(false)
    await s.dispatch(fetchDevis({ ...requete, onglet: 'a_envoyer' }))
    expect([lus().vue, lus().onglets.length, lus().vieux_brouillons, s.getState().ventes.devisOngletsLecture]).toEqual([null, 1, 10, true])
    await s.dispatch(fetchDevis({ ...requete, onglet: 'a_envoyer', statut_effectif: 'envoye' }))
    expect([lus().onglets, lus().vieux_brouillons]).toEqual([null, 10])
    await s.dispatch(fetchDevis({ ...requete, client: 3 }))
    expect([lus().vieux_brouillons, lus().corriges_non_relus]).toEqual([null, null])
  })

  // Réponses tardives : seule celle de la requête COURANTE est posée, les autres ne remplacent rien.
  describe('une réponse qui n’est plus attendue ne remplace rien', () => {
    const autre = { ...requete, onglet: 'a_envoyer' }
    const lignes = (ids, count) => ({ data: { count, next: null, results: ids.map((id) => ({ id })) } })
    const promesses = () => {
      const faites = []
      ventesApi.getDevisOnglets.mockReset().mockResolvedValue({ data: onglets(1) })
      ventesApi.getDevisSynthese.mockReset().mockResolvedValue({ data: exempleContrat('ventes', 'devis_synthese') })
      ventesApi.getDevis.mockReset().mockImplementation(() => new Promise((oui, non) => faites.push({ oui, non })))
      return faites
    }
    const partie = (faites, n) => vi.waitFor(() => expect(faites).toHaveLength(n))

    it('page d’une vue quittée, puis son échec : ni lignes, ni compte, ni erreur', async () => {
      const faites = promesses()
      const s = store()
      const lente = s.dispatch(fetchDevis(requete))
      const ratee = s.dispatch(fetchDevis({ ...requete, page: 3 }))
      const courante = s.dispatch(fetchDevis(autre))
      await partie(faites, 3)
      faites[2].oui(lignes([7], 1)); await courante
      faites[0].oui(lignes([1, 2], 60)); await lente
      faites[1].non({ message: 'timeout' }); await ratee
      const v = s.getState().ventes
      expect(v.devis.map((d) => d.id)).toEqual([7])
      expect([v.devisCount, v.devisRequete, v.error, v.loading]).toEqual([1, autre, null, false])
    })

    it('« toutes les pages » du tableau de bord : posées quand il les attend, pas sur la page de la liste', async () => {
      const faites = promesses()
      const s = store()
      const page1 = s.dispatch(fetchDevis(requete))
      const tout = s.dispatch(fetchDevis())
      await partie(faites, 2)
      faites[1].oui(lignes([1, 2, 3], 3)); await tout
      faites[0].oui(lignes([9], 60)); await page1
      expect(s.getState().ventes.devis.map((d) => d.id)).toEqual([1, 2, 3])
      expect(s.getState().ventes.devisRequete).toBeNull()
      const tard = s.dispatch(fetchDevis())
      await partie(faites, 3)
      const liste = s.dispatch(fetchDevis(autre))
      await partie(faites, 4)
      faites[3].oui(lignes([7], 1)); await liste
      faites[2].oui(lignes([1, 2, 3], 3)); await tard
      expect(s.getState().ventes.devis.map((d) => d.id)).toEqual([7])
    })

    it('un geste pendant un changement de vue relit les nombres de la vue DEMANDÉE', async () => {
      const faites = promesses()
      ventesApi.getDevisById = vi.fn(() => Promise.resolve({ data: { id: 1 } }))
      const s = store()
      const une = s.dispatch(fetchDevis(requete))
      await partie(faites, 1)
      faites[0].oui(lignes([1], 1)); await une
      s.dispatch(fetchDevis(autre))
      ventesApi.getDevisOnglets.mockClear()
      await s.dispatch(rafraichirDevis(1))
      expect(ventesApi.getDevisOnglets.mock.lastCall[0]).toEqual({ actifs: 1, onglet: 'a_envoyer' })
    })
  })
})
