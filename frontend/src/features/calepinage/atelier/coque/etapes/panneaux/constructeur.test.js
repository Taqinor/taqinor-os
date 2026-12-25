/* ACAL2051 — la lecture de l'avis d'ombrage du constructeur : la perte DU RETRAIT, sa saison et son heure sont publiées par le
   script (`data-ombre-retrait`, `-saison`, `-heure`), lues telles quelles ; absentes, aucune clé (l'alerte garde son texte actuel). */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, renderHook, act, fireEvent, cleanup, waitFor, screen, within } from '@testing-library/react'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { phraseTaillesDuChiffrage } from '@roofpro/affichageErp'
import { DELAI_ATTENTE_CHIFFRE_MS, accorderNote, chiffreMaxEnAttente, contextePan, garderOmbre, gestes, lireConstructeur, ombreGardee, oublierOmbresGardees, phraseTaillesDeLaBande, signatureOmbre, useAttenteBornee, usePoseVivante } from './constructeur'
import { oublierLecturesServies, useCibleFactures } from './lectures'
import calepinageApi from '../../../../../../api/calepinageApi'
import { exempleContrat, reponseContrat } from '../../../../../../test/fixtures/contractSamples'
import EtapeResultats from '../EtapeResultats'
import { productionPubliee } from './sources'
import ToitTerrasse from './ToitTerrasse'

vi.mock('../../../../../../api/calepinageApi', () => ({ default: {
  calepinages: { cibleFactures: vi.fn(), resultat: vi.fn(), explications: vi.fn(), designContext: vi.fn(), pertes: vi.fn(), get: vi.fn() },
  parametres: { get: vi.fn() },
} }))
vi.mock('../../../../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

function poserAvis({ bouton = true, data = {} } = {}) {
  document.body.innerHTML = `<div id="rp9-solar-access">${bouton ? 'Proposition : retirer les 2 modules sous le seuil de votre société <button id="rp9-solar-access-apply">Retirer</button>' : ''}</div>`
  Object.assign(document.getElementById('rp9-solar-access').dataset, data)
}

describe('ACAL2051 — lireConstructeur().ombre : la perte du retrait publiée', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('retrait, saison et heure publiés : lus, nombres entiers', () => {
    poserAvis({ data: { ombreRetrait: '12', ombreSaison: 'hiver', ombreHeure: '9' } })
    const { ombre } = lireConstructeur()
    expect(ombre).toMatchObject({ n: 2, origine: 'societe', perteRetrait: 12, saison: 'hiver', heure: 9 })
  })

  it('heure 0 publiée : lue (jamais prise pour une absence)', () => {
    poserAvis({ data: { ombreRetrait: '3', ombreSaison: 'été', ombreHeure: '0' } })
    expect(lireConstructeur().ombre.heure).toBe(0)
  })

  it('rien de publié : aucune clé de perte, le texte actuel reste', () => {
    poserAvis()
    const { ombre } = lireConstructeur()
    expect(ombre.n).toBe(2)
    expect(ombre).not.toHaveProperty('perteRetrait')
    expect(ombre).not.toHaveProperty('saison')
    expect(ombre).not.toHaveProperty('heure')
  })

  it('perte publiée sans saison : la perte seule, sans saison ni heure inventées', () => {
    poserAvis({ data: { ombreRetrait: '8', ombreHeure: '9' } })
    const { ombre } = lireConstructeur()
    expect(ombre.perteRetrait).toBe(8)
    expect(ombre).not.toHaveProperty('saison')
    expect(ombre).not.toHaveProperty('heure')
  })

  it('rejeu 18 — seuil publié (95, 92.5) : lu tel quel ; absent ou hors 0–100 : aucune clé', () => {
    poserAvis({ data: { ombreSeuil: '95' } })
    expect(lireConstructeur().ombre.seuil).toBe(95)
    poserAvis({ data: { ombreSeuil: '92.5' } })
    expect(lireConstructeur().ombre.seuil).toBe(92.5)
    poserAvis({ data: { ombreSeuil: '150' } })
    expect(lireConstructeur().ombre).not.toHaveProperty('seuil')
    poserAvis()
    expect(lireConstructeur().ombre).not.toHaveProperty('seuil')
  })

  it('ACAL1296 — l’ensemble des modules visés publié (`data-ombre-modules`) : lu tel quel, pour garder « Garder »', () => {
    poserAvis({ data: { ombreModules: 'nº5, nº6' } })
    expect(lireConstructeur().ombre).toMatchObject({ n: 2, modules: 'nº5, nº6' })
    poserAvis()
    expect(lireConstructeur().ombre).not.toHaveProperty('modules')
  })

  // Lot 69 (garder-cle) — « Garder » compare la CLÉ publiée (`data-ombre-cle` : pan | modules posés | centres visés), jamais
  // les libellés ; sans clé, il ne tient pas (redemander plutôt que taire des modules à l'ombre).
  describe('garder-cle — la mémoire de « Garder »', () => {
    beforeEach(() => { oublierOmbresGardees() })
    const avis = (data) => { poserAvis({ data }); return lireConstructeur().ombre }

    it('clé publiée : lue avec la proposition et avec « tous sous le seuil »', () => {
      expect(avis({ ombreModules: 'nº3, nº5', ombreCle: 'A|8|10,0;30,0' })).toMatchObject({ modules: 'nº3, nº5', cle: 'A|8|10,0;30,0' })
      poserAvis({ bouton: false, data: { ombreTous: '6', ombreSeuil: '98', ombreCle: 'A|6|0,0;10,0' } })
      expect(lireConstructeur().ombre).toMatchObject({ tous: 6, cle: 'A|6|0,0;10,0' })
    })

    it('pan A gardé : le pan B aux mêmes libellés ramène l’alerte ; l’ensemble inchangé reste gardé', () => {
      const panA = avis({ ombreModules: 'nº3, nº5', ombreCle: 'A|8|10,0;30,0' })
      garderOmbre('c1', panA)
      expect(ombreGardee('c1', avis({ ombreModules: 'nº3, nº5', ombreCle: 'A|8|10,0;30,0' }))).toBe(true)
      expect(ombreGardee('c1', avis({ ombreModules: 'nº3, nº5', ombreCle: 'B|8|10,0;30,0' }))).toBe(false)
      expect(ombreGardee('c2', panA)).toBe(false) // un autre dossier n'hérite de rien
    })

    it('re-pose repartie à nº1, mêmes libellés à d’autres places : l’alerte revient', () => {
      garderOmbre('c1', avis({ ombreModules: 'nº3, nº5', ombreCle: 'A|8|10,0;30,0' }))
      expect(ombreGardee('c1', avis({ ombreModules: 'nº3, nº5', ombreCle: 'A|8|-20,15;-40,15' }))).toBe(false)
      expect(ombreGardee('c1', avis({ ombreModules: 'nº3, nº5', ombreCle: 'A|9|10,0;30,0' }))).toBe(false) // un module posé de plus
    })

    it('deux pans gardés dans le même dossier : chacun reste gardé', () => {
      const a = avis({ ombreModules: 'nº3', ombreCle: 'A|8|10,0' })
      const b = avis({ ombreModules: 'nº3', ombreCle: 'B|8|10,0' })
      garderOmbre('c1', a); garderOmbre('c1', b)
      expect([ombreGardee('c1', a), ombreGardee('c1', b)]).toEqual([true, true])
    })

    it('sans clé publiée : « Garder » ne tient pas, même aux mêmes libellés', () => {
      const sansCle = avis({ ombreModules: 'nº3, nº5' })
      expect(signatureOmbre(sansCle)).toBeNull()
      garderOmbre('c1', sansCle)
      expect(ombreGardee('c1', avis({ ombreModules: 'nº3, nº5' }))).toBe(false)
    })
  })

  it('ACAL1296 — tous les modules sous le seuil (`data-ombre-tous`) : aucune proposition, mais un avis lu avec le seuil et sa source', () => {
    poserAvis({ bouton: false, data: { ombreTous: '6', ombreSeuil: '98' } })
    document.getElementById('rp9-solar-access').textContent = 'Aucun retrait proposé : les 6 module(s) de ce pan sont sous 98 % (seuil de ce dossier)'
    expect(lireConstructeur().ombre).toMatchObject({ n: 0, tous: 6, seuil: 98, origine: 'dossier' })
    poserAvis({ bouton: false, data: { ombreTous: '6' } }) // sans seuil publié : rien à dire
    expect(lireConstructeur().ombre).toBeNull()
  })

  it('sans proposition de retrait (sans seuil) : la perte annuelle d’ACAL1532 reste, sans clé du retrait', () => {
    poserAvis({ bouton: false, data: { ombrePerte: '7', ombreRetrait: '12' } })
    const { ombre } = lireConstructeur()
    expect(ombre).toEqual({ n: 0, origine: null, de: null, perte: 7 })
  })

  // ACAL2034 (rejeu 24) — simulation à jour : le script publie le taux SERVI (celui de Résultats, au dixième) et sa source.
  it('ACAL2034 — taux servi par la simulation (4.7, 0.6) : lu tel quel, dit « simulation » ; sans source : l’estimation', () => {
    poserAvis({ bouton: false, data: { ombrePerte: '4.7', ombreSource: 'simulation' } })
    expect(lireConstructeur().ombre).toEqual({ n: 0, origine: null, de: null, perte: 4.7, simulation: true })
    poserAvis({ bouton: false, data: { ombrePerte: '0.6', ombreSource: 'simulation' } })
    expect(lireConstructeur().ombre).toMatchObject({ perte: 0.6, simulation: true })
    poserAvis({ bouton: false, data: { ombrePerte: '0.6' } }) // une estimation sous 1 % reste tue, comme avant
    expect(lireConstructeur().ombre).toBeNull()
  })
})

/* Rejeu 25 — une pose libre de 5 enregistrée avec le besoin au plafond, quand 7 tiennent : la carte « Le plus de panneaux »
   annonçait les 5 posés, et son clic en posait 7. Mutant dit : `poseMax` rendu à « plafond ⇒ vrai » ⇒ rouge. */
describe('Rejeu 25 — « le plus » se lit sur la pose, pas sur le seul besoin au plafond', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const lire = (poses, tiennent) => {
    document.body.innerHTML = `<input id="rp9-need-input" value="400"><p id="rp9-need-note" ${tiennent == null ? '' : `data-tiennent="${tiennent}"`}></p>
      <p id="rp9-reco-panels">${poses} × 710 W</p><p id="rp9-reco-kwc">3,55 kWc</p>`
    const { max, memoire, besoin } = lireConstructeur()
    return { max, memoire: memoire.max, tiennent: besoin.tiennent }
  }
  it('5 posés quand 7 tiennent : pas « le plus », la carte chiffre les 7', () => {
    expect(lire(5, 7)).toEqual({ max: false, memoire: null, tiennent: 7 })
  })
  // Lot 59 — mutant dit : la lecture rendue à « possible : N posés » (lireBesoin) ⇒ rouge.
  it('lot 59 — sans `data-tiennent`, la note d’une pose plus petite dit le nombre de la carte (7), jamais les 5 posés', () => {
    document.body.innerHTML = `<input id="rp9-need-input" value="400"><p id="rp9-need-note">Le plus de panneaux possible : 7 ; la pose dessinée : 5 posés.</p>
      <p id="rp9-reco-panels">5 × 710 W</p><p id="rp9-reco-kwc">3,55 kWc</p>`
    expect(lireConstructeur()).toMatchObject({ max: false, besoin: { tiennent: 7 } })
  })
  it('7 posés quand 7 tiennent, ou capacité inconnue : « le plus »', () => {
    expect(lire(7, 7).max).toBe(true)
    expect(lire(5, null).max).toBe(true)
  })
})

/* Lot 53 (ACAL1347, suite) — la pose vivante relisait `serializeLayout` toutes les 1,5 s, au repos comme pendant un glissé
   (111-150 ms à 500 modules) : elle suit maintenant LA garde du relevé de l'atelier (`gardeReleve.js`). Mutant dit : garde
   retirée du minuteur (relecture à chaque tic) ⇒ « repos » et « glissé » rouges. */
describe('Lot 53 — usePoseVivante sur la garde du relevé', () => {
  const doc = (n) => ({ zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: n, kwc: n * 0.5 } }] })
  const monter = () => {
    let courant = doc(12)
    const builderApi = { serializeLayout: vi.fn(() => courant) }
    const vue = renderHook(() => usePoseVivante(true, builderApi))
    return { builderApi, vue, changer: (n) => { courant = doc(n) } }
  }
  const avancer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('au repos, une fois la scène relevée : aucun serializeLayout pendant 10 s', async () => {
    vi.useFakeTimers()
    const { builderApi } = monter()
    await avancer(1600) // le premier relevé (scène jamais relevée)
    builderApi.serializeLayout.mockClear()
    await avancer(10000)
    expect(builderApi.serializeLayout).not.toHaveBeenCalled()
  })

  it('pendant un glissé : aucun serializeLayout ; relâché : la pose est relue', async () => {
    vi.useFakeTimers()
    const { builderApi, vue, changer } = monter()
    await avancer(1600)
    fireEvent.pointerDown(document.body)
    fireEvent.pointerMove(document.body, { buttons: 1 })
    builderApi.serializeLayout.mockClear()
    changer(13)
    await avancer(6000)
    expect(builderApi.serializeLayout).not.toHaveBeenCalled()
    fireEvent.pointerUp(document.body)
    await avancer(1600)
    expect(vue.result.current).toEqual({ panneaux: 13, kwc: '6,50 kWc' })
  })
})

/* Lot 61 (R26-1) — voisin de l'étape Panneaux (aucun `lectures.test.js`) : la relecture du premier calcul de la conception,
   par LA taille partagée `useCibleFactures` (`servi` = le design-context, aucune autre lecture). Onglet caché : la page ne
   relit rien ; au retour, elle relit aussitôt. Lead sans facture (le serveur ne dit pas `calcul_en_cours`) : aucune relecture. */
describe('Lot 61 (R26-1) — useCibleFactures : relectures du premier calcul de la conception', () => {
  let onglet = 'visible'
  const lues = () => calepinageApi.calepinages.cibleFactures.mock.calls.length
  const avancer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const montrer = (etat) => act(() => { onglet = etat; document.dispatchEvent(new Event('visibilitychange')) })
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    oublierLecturesServies()
    calepinageApi.calepinages.cibleFactures.mockReset()
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => onglet })
  })
  afterEach(() => { cleanup(); vi.useRealTimers(); onglet = 'visible'; delete document.visibilityState })

  it('onglet caché : aucune lecture pendant 1 min ; au retour : relue aussitôt, puis 3 s plus tard', async () => {
    calepinageApi.calepinages.cibleFactures.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple_en_cours'))
    const { result } = renderHook(() => useCibleFactures(7, { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900 } }))
    await waitFor(() => expect(result.current.calculEnCours).toBe(true))
    await montrer('hidden')
    await avancer(60000)
    expect(lues()).toBe(1)
    await montrer('visible')
    await avancer(500)
    expect(lues()).toBe(2)
    await avancer(3000)
    expect(lues()).toBe(3)
  })

  it('lead sans facture : rien à calculer, aucune relecture en 10 min', async () => {
    calepinageApi.calepinages.cibleFactures.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple_vide'))
    const { result } = renderHook(() => useCibleFactures(7, { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: null } }))
    await waitFor(() => expect(result.current.etat).toBe('ok'))
    await avancer(600000)
    expect(lues()).toBe(1)
    expect(result.current.calculEnCours).toBe(false)
  })
})

/* R26-5 — site à deux parts : un pan (7 × 710 W = 4,97 kWc) + un champ au sol (18 × 710 W) = 25 panneaux, 17,75 kWc. La phrase du
   constructeur (sa carte ne compte que le pan) opposait CE pan à la conception du site : faux écart. TOTAL contre TOTAL. */
describe('R26-5 — la phrase des deux tailles de la bande Panneaux : le total du site, jamais le pan seul', () => {
  afterEach(() => { cleanup() })
  const PHRASE_DU_PAN = 'Production et économie calculées pour la conception du lead : 17,75 kWc — votre pose en compte 4,97 kWc.'
  const figures = { panneaux: 7, kwc: '4,97 kWc', tailles: PHRASE_DU_PAN }
  const conception = (kwc) => ({ kwc: { valeur: kwc, etat: 'servi' } })
  const siteLu = () => renderHook(() => usePoseVivante(true, { serializeLayout: () => ({
    zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 7, kwc: 4.97 } }],
    poseSurfaces: [{ kind: 'sol', id: 'sol-1', engine: { modules: 18 }, moduleWc: 710 }],
  }) })).result.current

  it('total du site égal à la conception : aucune phrase d’écart', () => {
    const site = siteLu()
    expect(site).toEqual({ panneaux: 25, kwc: '17,75 kWc' })
    expect(phraseTaillesDeLaBande(figures, site, conception(17.75), phraseTaillesDuChiffrage)).toBeNull()
  })
  it('total différent : l’écart dit avec le TOTAL du site, jamais les 4,97 kWc du pan', () => {
    expect(phraseTaillesDeLaBande(figures, siteLu(), conception(20), phraseTaillesDuChiffrage))
      .toBe('Production et économie calculées pour la conception du lead : 20,00 kWc — votre pose en compte 17,75 kWc.')
  })
  it('conception inconnue : aucune phrase (jamais celle du pan) ; un seul pan, le site : la phrase du constructeur reste', () => {
    expect(phraseTaillesDeLaBande(figures, siteLu(), null, phraseTaillesDuChiffrage)).toBeNull()
    expect(phraseTaillesDeLaBande(figures, { panneaux: 7, kwc: '4,97 kWc' }, conception(17.75), phraseTaillesDuChiffrage)).toBe(PHRASE_DU_PAN)
  })
})

/* R26-4 — la légende « Ensoleillement de chaque panneau » (carte.active) ne s'allume que si les modules PORTENT la teinte :
   bascule pressée mais `data-teinte-posee="non"` (aucun module teinté, ex. carte allumée avant le plan) ⇒ éteinte. */
describe('R26-4 — lireConstructeur().soleil.carte : la légende suit la teinte réellement posée', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const carte = (presse, teinte) => {
    document.body.innerHTML = `<button id="rp9-heatmap-toggle" aria-pressed="${presse}"${teinte ? ` data-teinte-posee="${teinte}"` : ''}></button>`
    return lireConstructeur().soleil.carte
  }

  it('pressée et teinte posée : allumée ; pressée sans teinte posée : éteinte ; non pressée : éteinte', () => {
    expect(carte(true, 'oui')).toEqual({ active: true })
    expect(carte(true, 'non')).toEqual({ active: false })
    expect(carte(false, 'oui')).toEqual({ active: false })
  })
})

describe('Lot 69 — accorderNote : le singulier s\'accorde dans la note de taille', () => {
  it('« 1 panneaux … seuls 1 tiennent » devient « 1 panneau … seul 1 tient »', () => {
    expect(accorderNote('Pour 1 panneaux, seuls 1 tiennent sur ce toit.')).toBe('Pour 1 panneau, seul 1 tient sur ce toit.')
  })
  it('ne touche ni le pluriel ni un nombre dont le 1 n\'est qu\'un chiffre', () => {
    const note = 'Pour 11 panneaux, seuls 11 tiennent ; 21 panneaux ; 1,5 panneaux ; seuls 12 tiennent.'
    expect(accorderNote(note)).toBe(note)
  })
})

describe('chiffreMaxEnAttente — « Le plus de panneaux » attend tant qu’une source peut répondre', () => {
  const pret = { tiennent: null, valeur: 12 }
  const ferme = { panFerme: true, resultatEnAttente: false }
  it('attend tant que l’outil n’affiche rien et que rien ne tient n’est dit : jamais la phrase de repli', () => {
    expect(chiffreMaxEnAttente({ besoin: pret, figures: { panneaux: null }, ...ferme })).toBe(true)
  })
  it('attend tant que resultat/ se lit, même sans outil de pose', () => {
    expect(chiffreMaxEnAttente({ besoin: null, figures: { panneaux: null }, resultatEnAttente: true })).toBe(true)
  })
  it('cesse d’attendre quand toutes les sources ont répondu sans chiffre : la phrase de repli peut s’afficher', () => {
    expect(chiffreMaxEnAttente({ besoin: pret, figures: { panneaux: 12 }, ...ferme })).toBe(false)
    expect(chiffreMaxEnAttente({ besoin: null, figures: { panneaux: null }, resultatEnAttente: false })).toBe(false)
  })
  it('n’attend pas l’outil sans pan fermé (champ au sol, calepinage neuf) : rien ne viendra, la phrase de fait s’affiche', () => {
    expect(chiffreMaxEnAttente({ besoin: pret, figures: { panneaux: null }, resultatEnAttente: false, panFerme: false })).toBe(false)
  })
  it('lireConstructeur dit si un pan est fermé (#rp9-add-area actif)', () => {
    document.body.innerHTML = '<input id="rp9-need-input" value="12"><p id="rp9-need-note"></p><button id="rp9-add-area"></button>'
    expect(lireConstructeur().panFerme).toBe(true)
    document.getElementById('rp9-add-area').disabled = true
    expect(lireConstructeur().panFerme).toBe(false)
    document.body.innerHTML = ''
    expect(lireConstructeur().panFerme).toBe(false)
  })
  it('n’attend pas quand rien ne tient : c’est une réponse', () => {
    expect(chiffreMaxEnAttente({ besoin: { tiennent: 0 }, figures: { panneaux: null }, resultatEnAttente: true })).toBe(false)
  })
})

describe('useAttenteBornee — l’attente du chiffre se termine sur un fait ou sur sa borne', () => {
  afterEach(() => { vi.useRealTimers() })
  it('un pan fermé qui ne calcule jamais : après la borne, l’attente cesse (la phrase de repli s’affiche)', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useAttenteBornee(true))
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(DELAI_ATTENTE_CHIFFRE_MS - 1) })
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toBe(false)
  })
  it('le chiffre arrive avant la borne : plus d’attente, et le minuteur est nettoyé', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ attente }) => useAttenteBornee(attente), { initialProps: { attente: true } })
    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current).toBe(true)
    rerender({ attente: false })
    expect(result.current).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('une nouvelle attente repart d’une borne entière', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ attente }) => useAttenteBornee(attente), { initialProps: { attente: true } })
    act(() => { vi.advanceTimersByTime(DELAI_ATTENTE_CHIFFRE_MS) })
    expect(result.current).toBe(false)
    rerender({ attente: false })
    rerender({ attente: true })
    expect(result.current).toBe(true)
  })
})

describe('M1 — contextePan : le pan ouvert et ce que portent les autres', () => {
  const T = [[0, 0], [1, 0], [1, 1]]
  const Z1 = { id: 'a1', label: 'Zone 1', vertices: T, geometry: { count: 8, panels: Array.from({ length: 8 }, () => ({})), moduleId: 'p-715' } }
  const Z2 = { id: 'a2', label: 'Zone 2', vertices: T, geometry: { count: 0, panels: [] } }
  it('pan ouvert vide, la pose est sur un autre : les deux sont nommés', () => {
    expect(contextePan({ activeAreaId: 'a2', zones: [Z1, Z2] })).toEqual({
      nom: 'Zone 2', designation: 'le pan Zone 2', ailleurs: '8 panneaux posés sur Zone 1',
      autres: [{ nom: 'Zone 1', panneaux: 8, moduleId: 'p-715' }],
    })
  })
  it('un pan déjà appelé « Pan … » n’est pas nommé deux fois ; un seul panneau s’accorde', () => {
    const un = { ...Z1, geometry: { count: 1, panels: [{}] } }
    const pan = contextePan({ activeAreaId: 'a2', zones: [un, { ...Z2, label: 'Pan nord' }] })
    expect(pan.designation).toBe('Pan nord')
    expect(pan.ailleurs).toBe('1 panneau posé sur Zone 1')
  })
  it('aucun autre pan ne porte de panneau : rien n’est dit ailleurs', () => {
    expect(contextePan({ activeAreaId: 'a1', zones: [Z1, Z2] }).ailleurs).toBe('')
  })
  it('un seul pan tracé, pan sans nom, ou document illisible : null', () => {
    expect(contextePan({ activeAreaId: 'a1', zones: [Z1, { id: 'a2', label: 'Zone 2', vertices: [] }] })).toBeNull()
    expect(contextePan({ activeAreaId: 'a2', zones: [Z1, { ...Z2, label: ' ' }] })).toBeNull()
    for (const d of [null, undefined, {}, { zones: 'x' }]) expect(contextePan(d)).toBeNull()
  })
})

describe('P98-07 — « Ajouter un panneau » : le besoin du script, un de plus que la pose', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('écrit pose + 1 dans le champ ; sans pose lue, rien', () => {
    document.body.innerHTML = '<input id="rp9-need-input" value="12">'
    gestes.ajouterUnPanneau(9)
    expect(document.getElementById('rp9-need-input').value).toBe('10')
    expect(gestes.ajouterUnPanneau(undefined)).toBe(false)
  })
})

/* ANNULER-RETRAIT — « Retirer un panneau » passe par le champ du besoin. Un geste fait par code est un geste FINI :
   il dit `input` (le script pose) puis `change` (le geste est clos), sinon deux retraits d'affilée ne font qu'un seul
   pas d'« Annuler » (l'historique des réglages attend la validation de la saisie). */
describe('ANNULER-RETRAIT — un retrait par le champ du besoin est un geste clos', () => {
  it('« Retirer un panneau » dit input puis change sur le champ du besoin', () => {
    document.body.innerHTML = '<input id="rp9-need-input" value="23">'
    const champ = document.getElementById('rp9-need-input')
    const dits = []
    for (const type of ['input', 'change']) champ.addEventListener(type, () => dits.push(`${type}:${champ.value}`))
    expect(gestes.retirerUnPanneau(23)).toBe(true)
    expect(gestes.retirerUnPanneau(22)).toBe(true)
    expect(dits).toEqual(['input:22', 'change:22', 'input:21', 'change:21'])
  })
})

/* GUIDE-PUISSANCE — sans modèle choisi le serveur ne sert aucun kWc alors que la bande Panneaux en affiche un : Résultats dit
   le MÊME (la pose lue sur le constructeur, au même compte de panneaux), jamais « à renseigner ». */
describe('GUIDE-PUISSANCE — Résultats, « Ce qui est déjà sûr »', () => {
  afterEach(() => { cleanup() })

  const rendre = (panneauxEcran) => {
    // La forme servie vient du contrat `calepinage_resultat` ; seuls les champs du cas sont posés.
    const servi = structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
    servi.simule = false
    servi.pertes = []
    servi.pose = { total_modules: 26, kwc: null, pans: [] }
    servi.production = { total: { kwc: null } }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi })
    for (const nom of ['explications', 'designContext', 'pertes', 'get']) calepinageApi.calepinages[nom].mockResolvedValue({ data: {} })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    const zone = { geometry: { panels: Array.from({ length: panneauxEcran }, () => ({})), count: panneauxEcran, kwc: panneauxEcran * 0.72 } }
    const builderApi = { serializeLayout: () => ({ zones: [zone] }) }
    render(createElement(MemoryRouter, null, createElement(EtapeResultats, { calepinageId: 40, builderApi })))
  }
  const tuile = async () => within(await screen.findByTestId('acal700-sur')).getByText('Puissance').parentElement

  it('même compte à l’écran : la puissance de la bande Panneaux', async () => {
    rendre(26)
    const puissance = await tuile()
    await waitFor(() => expect(puissance).toHaveTextContent('18,72'))
    expect(puissance).not.toHaveTextContent('à renseigner')
  })

  it('autre compte à l’écran : aucun kWc emprunté à une autre pose', async () => {
    rendre(20)
    expect(await tuile()).toHaveTextContent('à renseigner')
  })
})

/* TOIT-PLAT (enquête) — ce que rend l'atelier React avec un résultat servi de toit plat (inclinaison 0, azimut 0 ou null,
   est-ouest) : les angles ne sont lus par aucune tuile de production ; seul l'état de la simulation décide. */
describe('TOIT-PLAT — l’atelier sur un toit plat', () => {
  afterEach(() => { cleanup(); document.body.innerHTML = '' })

  const plat = (inclinaison, azimut) => {
    const servi = structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
    Object.assign(servi.pose.pans[0], { inclinaison_deg: inclinaison, azimut_deg: azimut })
    servi.pose.pans.length = 1
    servi.pose.total_modules = servi.pose.pans[0].modules
    return servi
  }
  const rendre = (servi) => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi })
    for (const nom of ['explications', 'designContext', 'pertes', 'get']) calepinageApi.calepinages[nom].mockResolvedValue({ data: {} })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    render(createElement(MemoryRouter, null, createElement(EtapeResultats, { calepinageId: 41, builderApi: { serializeLayout: () => ({ zones: [] }) } })))
  }

  it.each([['à plat, plein nord noté 0', 0, 0], ['à plat, azimut null', 0, null], ['est-ouest', 10, 90]])(
    '%s : la puce de l’étape Panneaux lit le P50 servi', (_cas, inclinaison, azimut) => {
      const servi = plat(inclinaison, azimut)
      expect(productionPubliee(servi)).toMatchObject({ p50: servi.production.total.p50_kwh, panneaux: servi.pose.total_modules })
    })

  it('simulation périmée : rien de publié (la puce passe au constructeur), jamais l’ancien chiffre', () => {
    const perime = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime'))
    expect(productionPubliee(perime)).toBeNull()
  })

  it('le « — » du constructeur avec sa cause n’est pas lu comme un chiffre de production', () => {
    document.body.innerHTML = '<dd id="rp9-reco-prod">—production au prochain enregistrement</dd>'
    expect(lireConstructeur().productionKwh ?? null).toBeNull()
  })

  it.each([['à plat, azimut 0', 0, 0], ['à plat, azimut null', 0, null]])('%s : la tuile de Résultats lit le P50, jamais « — »', async (_cas, inclinaison, azimut) => {
    const servi = plat(inclinaison, azimut)
    rendre(servi)
    const heros = await screen.findByTestId('cal-resultats-tuiles')
    const attendu = Math.round(servi.production.total.p50_kwh).toLocaleString('fr-FR').replace(/\s/g, '\\s?')
    await waitFor(() => expect(heros.textContent).toMatch(new RegExp(attendu)))
  })

  it.each([['inclinaison 0', { tiltDeg: 0 }, 'Inclinaison des panneaux : 0°'], ['inclinaison absente : ni 0° ni 22°', {}, null]])(
    'ToitTerrasse, %s', (_cas, geometrie, ligne) => {
      const documentOutil = { activeAreaId: 'z1', zones: [{ id: 'z1', roofType: 'flat', geometry: { count: 8, family: 'south', ...geometrie } }] }
      render(createElement(MemoryRouter, null, createElement(ToitTerrasse, { documentOutil })))
      const bloc = screen.getByTestId('cal-panneaux-toit-terrasse')
      if (ligne) expect(bloc).toHaveTextContent(ligne)
      else expect(bloc).not.toHaveTextContent('Inclinaison des panneaux')
    })
})
