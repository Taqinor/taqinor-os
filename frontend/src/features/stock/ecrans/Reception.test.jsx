import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* Seul le transport est simulé ; la file d'envoi, le magasin et les écrans sont réels. */
const request = vi.fn()
const get = vi.fn()
vi.mock('../../../api/axios', () => ({ default: { request: (...a) => request(...a), get: (...a) => get(...a) } }))
vi.mock('../../pwa/BarcodeScanner', () => ({
  default: ({ onDetected }) => <button type="button" onClick={() => onDetected('SN-LU-1')}>lire le code</button>,
}))
const toastError = vi.fn()
vi.mock('../../../lib/toast', async (reel) => ({ ...(await reel()), toastError: (...a) => toastError(...a) }))

import { abandonner, lireEtat } from '../commun/fileEnvois'
import Reception from './Reception'
import RecevoirTelephone from './RecevoirTelephone'
import { BROUILLON, COMMANDE, CONTRAT, LU, PANNE, PLUS_TARD, REFUS_409, banc, bouton, boutonGarder, boutonValider,
  brouillon, champBon, ecrireBon, garder, monter, pasSurLaCommande, preparerBureau, preparerContrat, ranger, retour,
  tout, valider } from '../../../test/receptionStockHarness'

const envois = () => request.mock.calls.map(([c]) => [c.method, c.url, c.data])
beforeEach(() => preparerBureau(request, get, toastError))
afterEach(ranger)

describe('Recevoir au téléphone : numéro scanné', () => {
  it('le numéro lu par la caméra part avec la réception', async () => {
    get.mockImplementation((url) => {
      if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: [] } })
      if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], quantite: 1, produit_nom: 'Onduleur Deye 12 kW' }] } })
      return Promise.resolve({ data: { id: 1, nom: 'Onduleur Deye 12 kW', suivi_serie: true, numero_serie_obligatoire: true } })
    })
    monter(RecevoirTelephone)
    await userEvent.type(await screen.findByRole('textbox', { name: /^En bon état/ }), '1')
    await userEvent.click(await screen.findByRole('button', { name: 'Scanner' }))
    await userEvent.click(await screen.findByRole('button', { name: 'lire le code' }))
    expect(await screen.findByText('SN-LU-1')).toBeTruthy()
    await valider()
    await waitFor(() => expect(envois()[0]?.[2].receptions[0].numeros_serie).toEqual(['SN-LU-1']))
  })
})

describe('Recevoir au téléphone : ce qui se lit', () => {
  it('« Scanner » ne se propose que s’il manque un numéro', async () => {
    get.mockImplementation((url) => {
      if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: [] } })
      if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], quantite: 1, produit_nom: 'Onduleur Deye 12 kW' }] } })
      return Promise.resolve({ data: { id: 1, nom: 'Onduleur Deye 12 kW', suivi_serie: true, numero_serie_obligatoire: true } })
    })
    monter(RecevoirTelephone)
    await userEvent.type(await screen.findByRole('textbox', { name: /^En bon état/ }), '1')
    await userEvent.click(await screen.findByRole('button', { name: 'Scanner' }))
    await userEvent.click(await screen.findByRole('button', { name: 'lire le code' }))
    await screen.findByText('SN-LU-1')
    expect(screen.queryByRole('button', { name: 'Scanner' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Changer' })).toBeTruthy()
  })

  it.each([['70', '70 reçus, 2 encore attendus'], ['1', '1 reçu, 71 encore attendus'], ['71', '71 reçus, 1 encore attendu']])(
    'la carte repliée accorde %s reçus', async (n, phrase) => {
      banc.commande = { ...COMMANDE, lignes: [COMMANDE.lignes[0], { ...COMMANDE.lignes[0], id: 312, produit: 2, produit_nom: 'Rail 4,20 m' }] }
      monter(RecevoirTelephone)
      await userEvent.type(await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' }), n)
      await userEvent.click(screen.getByRole('button', { name: /^Ouvrir Rail/ }))
      expect(screen.getByText(phrase)).toBeTruthy()
    })
})

describe('Recevoir au bureau', () => {
  it('ne préremplit rien, puis reçoit en un appel, les abîmés à part', async () => {
    monter(Reception)
    const bon = await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    expect(bon.value).toBe('')
    expect(screen.getByRole('button', { name: /Écrivez ce qui est arrivé/ }).disabled).toBe(true)
    await tout()
    expect(bon.value).toBe('72')
    const abimes = screen.getByRole('group', { name: 'Abîmés, Panneau 710' })
    await userEvent.click(abimes.querySelector('[aria-label="Un de plus"]'))
    expect(bon.value).toBe('71')
    await userEvent.click(boutonValider())
    await screen.findByText('Reçu : 71 panneaux.')
    expect(envois()).toEqual([['post', '/stock/bons-commande-fournisseur/31/recevoir/', {
      receptions: [{ ligne: 311, quantite: 71, abimes: { quantite: 1, suite: 'garde', attente: 'a_decider', numeros_serie: [], note: '' } }],
    }]])
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(envois()[1]).toEqual(['post', '/stock/receptions-fournisseur/90/annuler/', { statut_vu: 'confirme' }])
  })

  it('envoie le nombre compté et montre le trop reçu servi', async () => {
    monter(Reception)
    const bon = await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await userEvent.type(bon, '80')
    await userEvent.click(boutonValider())
    await screen.findByText('Panneau Jinko Tiger Neo 710 Wc : 8 en trop, non ajouté au stock.')
    expect(envois()[0][2].receptions).toEqual([{ ligne: 311, quantite: 80 }])
  })

  it('montre le refus du serveur et garde la saisie', async () => {
    request.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { detail: 'Contrôle qualité requis.' }, headers: {} } }))
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    await userEvent.click(boutonValider())
    expect((await screen.findByRole('alert')).textContent).toContain('Contrôle qualité requis.')
    expect(screen.getByRole('textbox', { name: 'En bon état, Panneau 710' }).value).toBe('72')
  })

  it('sans le droit, rien ne se saisit', async () => {
    monter(Reception, { permissions: ['stock_voir'] })
    await screen.findByText(/Vous n'avez pas le droit de réceptionner/)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('tient sans la fiche article', async () => {
    banc.articleEnPanne = true
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    expect(screen.queryByText('En stock')).toBeNull()
  })

  it('le brouillon repris part avec la réception ; non annulé, on le dit', async () => {
    banc.receptions = [BROUILLON]
    banc.reponseRecevoir = {}
    monter(Reception)
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'En bon état, Panneau 710' }).value).toBe('70'))
    await userEvent.click(boutonValider())
    await screen.findByText(/L'ancien brouillon REC-0077 n'a pas été annulé/)
    expect(envois()).toEqual([['post', '/stock/bons-commande-fournisseur/31/recevoir/', { brouillon: 77, receptions: [{ ligne: 311, quantite: 70 }] }]])
  })

  it('un brouillon plus ancien que la dernière réception ne se repropose pas', async () => {
    banc.receptions = [BROUILLON, { id: 80, reference: 'REC-0080', statut: 'confirme', date_creation: '2026-12-28T09:30:00Z' }]
    monter(Reception)
    await screen.findByText(/REC-0077 : brouillon antérieur à la dernière réception/)
    expect(screen.getByRole('textbox', { name: 'En bon état, Panneau 710' }).value).toBe('')
  })

  it('le résultat et la saisie ne passent pas à la commande suivante', async () => {
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    await userEvent.click(boutonValider())
    await screen.findByText('Reçu : 72 panneaux.')
    await act(async () => banc.aller('/stock/recevoir?commande=32'))
    expect((await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })).value).toBe('')
    expect(screen.queryByText('Reçu : 72 panneaux.')).toBeNull()
    await tout()
    await userEvent.click(boutonValider())
    await screen.findByText('Reçu : 72 panneaux.')
    const cles = request.mock.calls.map(([c]) => c.headers['Idempotency-Key'])
    expect(cles[0]).not.toBe(cles[1])
  })

  it('une livraison toute abîmée se valide', async () => {
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await userEvent.type(screen.getByRole('textbox', { name: 'Abîmés, Panneau 710' }), '72')
    await userEvent.click(screen.getByRole('button', { name: 'Un avoir' }))
    await userEvent.click(screen.getByRole('button', { name: 'Valider : 72 panneaux abîmés, rien en stock' }))
    await screen.findByText('Enregistré : 72 panneaux abîmés, rien en stock.')
    expect(envois()[0][2].receptions[0]).toMatchObject({ quantite: 0, abimes: { quantite: 72, attente: 'avoir' } })
  })

  it('sans commande, liste les livraisons attendues', async () => {
    monter(Reception, { url: '/stock/recevoir' })
    expect((await screen.findByRole('link', { name: 'Recevoir' })).getAttribute('href')).toBe('/stock/recevoir?commande=31')
  })
})

/* Les brouillons comme le lot 2 les tient : une clé rejouée rend la première réponse, un brouillon annulé sort. */
function serveurDeBrouillons(refuser = () => false) {
  const rejeux = new Map()
  let suivant = 500
  request.mockImplementation((c) => {
    const cle = c.headers['Idempotency-Key']
    if (rejeux.has(cle)) return Promise.resolve(rejeux.get(cle))
    const corrige = /receptions-fournisseur\/(\d+)\/$/.exec(c.url)
    let data = { ok: true }
    if (corrige && c.method === 'patch') {
      banc.receptions = banc.receptions.map((r) => (r.id === Number(corrige[1]) ? { ...r, lignes: c.data.lignes.map((l, i) => ({ id: r.id * 10 + i, ...l })) } : r))
      data = banc.receptions.find((r) => r.id === Number(corrige[1]))
    } else if (c.method === 'post') {
      if (refuser(c.data)) return Promise.reject(Object.assign(new Error('409'), { response: { status: 409, data: { detail: 'Dépasse le reste dû.' }, headers: {} } }))
      suivant += 1
      data = {
        id: suivant, reference: `REC-${suivant}`, statut: 'brouillon', date_creation: '2026-12-28T09:00:00Z',
        lignes: c.data.lignes.map((l, i) => ({ id: suivant * 10 + i, ...l })), abimes: [],
      }
      banc.receptions = [...banc.receptions, data]
    }
    rejeux.set(cle, { data })
    return Promise.resolve({ data })
  })
}
async function ecrireEtGarder(n) {
  const bon = await champBon()
  await userEvent.clear(bon)
  await userEvent.type(bon, String(n))
  const garder = screen.getByRole('button', { name: 'Garder en brouillon' })
  await userEvent.click(garder)
  await waitFor(() => expect(garder.disabled).toBe(false))
}

describe('Brouillon, reste dû et photos', () => {
  it('A : un brouillon gardé se corrige, un seul reste', async () => {
    banc.receptions = [BROUILLON]
    serveurDeBrouillons(() => banc.receptions.length > 0) // un second brouillon serait refusé : le reste dû est pris
    monter(Reception)
    await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await ecrireEtGarder(71)
    expect(banc.receptions.map((r) => r.lignes[0].quantite)).toEqual([71])
    expect(screen.queryByText('Dépasse le reste dû.')).toBeNull()
  })

  it('A : la suite des abîmés seule se modifie sur place', async () => {
    banc.receptions = [{ ...BROUILLON, abimes: [{ id: 5, ligne_reception: 901, quantite: 2, suite: 'garde', attente: 'a_decider', numeros_serie: [], note: 'coin fendu', photos: [] }] }]
    monter(Reception)
    await userEvent.click(await screen.findByRole('button', { name: 'Un remplacement' }))
    await userEvent.click(screen.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(envois()).toEqual([['patch', '/stock/receptions-fournisseur/77/', {
      lignes: [{ ligne_commande: 311, quantite: 70, numeros_serie: [], abimes: { quantite: 2, suite: 'garde', attente: 'remplacement', numeros_serie: [], note: 'coin fendu' } }],
      note: '', numero_bon: '', autres: [],
    }]]))
  })

  it("B : ce qu'un avoir a réglé n'est plus attendu", async () => {
    banc.commande = { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], quantite_recue: 70, quantite_restante: 0 }] }
    monter(Reception)
    await screen.findByText(/Tout est déjà reçu/)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('C : « Reçu » dit ce qui est entré', async () => {
    banc.reponseRecevoir = { abimes: [], trop_recu: [{ produit_id: 1, nom: 'Panneau 710', attendu: 2, compte: 72, entre: 2, en_trop: 70, point_id: 4 }] }
    monter(Reception)
    await champBon()
    await tout()
    await userEvent.click(boutonValider())
    await screen.findByText('Reçu : 2 panneaux.')
    screen.getByText('Panneau 710 : 70 en trop, non ajouté au stock.')
  })

  const photo = () => new File(['x'], 'bon.jpg', { type: 'image/jpeg' })
  const sansPhotos = (attendre = Promise.resolve()) => {
    const normal = request.getMockImplementation()
    request.mockImplementation((c) => (c.url.includes('/photos/') ? attendre.then(() => Promise.reject(PANNE)) : normal(c)))
  }

  it("G : une photo ratée se dit même après avoir quitté l'écran", async () => {
    let lacher
    sansPhotos(new Promise((r) => { lacher = r }))
    monter(Reception)
    await champBon()
    await userEvent.upload(screen.getByLabelText('Photo du bon'), photo())
    await tout()
    await userEvent.click(boutonValider())
    await screen.findByText('Reçu : 72 panneaux.')
    await act(async () => banc.aller('/stock/recevoir?commande=32'))
    await act(async () => lacher())
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('CF-0031 non envoyée')))
  })

  it('G : après Annuler, plus de « Réessayer » ; 0 abîmé avec une photo, on prévient', async () => {
    sansPhotos()
    monter(Reception)
    await champBon()
    const abimes = screen.getByRole('group', { name: 'Abîmés, Panneau 710' })
    await userEvent.click(abimes.querySelector('[aria-label="Un de plus"]'))
    await userEvent.upload(screen.getByLabelText('Photos des abîmés, Panneau 710'), photo())
    await userEvent.click(abimes.querySelector('[aria-label="Un de moins"]'))
    screen.getByText(/ne partiront pas : 0 abîmé/)
    await userEvent.upload(screen.getByLabelText('Photo du bon'), photo())
    await tout()
    await userEvent.click(boutonValider())
    await screen.findByRole('button', { name: 'Réessayer les photos' })
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await screen.findByText("Annulé : la réception n'est plus en stock.")
    expect(screen.queryByRole('button', { name: 'Réessayer les photos' })).toBeNull()
  })

  it("H : un brouillon périmé s'annule ici", async () => {
    banc.receptions = [BROUILLON, { id: 80, reference: 'REC-0080', statut: 'confirme', date_creation: '2026-12-28T09:30:00Z' }]
    monter(Reception)
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler le brouillon REC-0077' }))
    await waitFor(() => expect(screen.queryByText(/brouillon antérieur/)).toBeNull())
    expect(envois()).toEqual([['post', '/stock/receptions-fournisseur/77/annuler/', { statut_vu: 'brouillon' }]])
  })

  it('I : 70, puis 71, puis 70 laisse un brouillon à 70', async () => {
    serveurDeBrouillons()
    monter(Reception)
    for (const n of [70, 71, 70]) await ecrireEtGarder(n)
    expect(banc.receptions.map((r) => r.lignes[0].quantite)).toEqual([70])
  })

  it('J : la réception gardée qui part dit ce qui est entré', async () => {
    monter(Reception)
    await champBon()
    await tout()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const normal = request.getMockImplementation()
    request.mockRejectedValue(PANNE)
    await userEvent.click(boutonValider())
    await screen.findByText('Réception gardée sur cet appareil.')
    banc.receptions = [{
      id: 91, reference: 'REC-0091', statut: 'confirme', date_creation: '2026-12-28T10:00:00Z', lignes: [{ ligne_commande: 311, quantite: 72 }],
      trop_recu: [{ produit_id: 1, nom: 'Panneau 710', attendu: 2, compte: 72, entre: 2, en_trop: 70 }],
    }]
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    request.mockImplementation(normal)
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await screen.findByText('La réception gardée est partie : 2 panneaux en stock. Voici ce qui reste.')
    screen.getByText('Panneau 710 : 70 en trop, non ajouté au stock.')
  })
})

describe('Un collègue a validé entre-temps', () => {
  it.each([['au bureau', Reception], ['au téléphone', RecevoirTelephone]])('%s : qui, quand, combien ; la saisie ne repart pas', async (_, Ecran) => {
    monter(Ecran)
    await userEvent.type(await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' }), '72')
    banc.receptions = [brouillon(72, { id: 301, reference: 'REC-0301', statut: 'confirme', recu_par_username: 'reda', modifiee_le: LU })]
    request.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { detail: 'Seul un BCF envoyé peut recevoir.' }, headers: {} } }))
    await userEvent.click(await screen.findByRole('button', { name: /^Valider/ }))
    expect(await screen.findByText(/^Reda l’a déjà validée à \d{2}:\d{2} : 72 panneaux\. Vos nombres ne sont pas partis\.$/)).toBeInTheDocument()
    expect(screen.queryByText(/BCF/)).toBeNull()
    expect(screen.getByRole('button', { name: /^Valider/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Relire/ })).toBeInTheDocument()
  })
})

describe('Un numéro ou `autres` refusé n’est pas un conflit de brouillon', () => {
  const dejaEnStock = CONTRAT.refus_de_numero.deja_en_stock_409
  it.each([
    ['au bureau, sur un numéro', Reception, '.rec-ligne', dejaEnStock],
    ['au téléphone, sur un numéro', RecevoirTelephone, '.rect-ouvert', dejaEnStock],
    ['au bureau, sur `autres`', Reception, null, { detail: 'Article déjà sur la commande.', autres: ['Article déjà sur la commande.'] }],
  ])('409 %s : la saisie reste modifiable', async (_, Ecran, ligne, body) => {
    banc.commande = { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], produit: dejaEnStock.produit }] }
    banc.receptions = [brouillon(70)]
    request.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: body, headers: {} } }))
    monter(Ecran)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await userEvent.click(await screen.findByRole('button', { name: /^Valider/ }))
    const dit = await screen.findByText(body.detail, { exact: false })
    if (ligne) {
      expect(dit.closest(ligne)).not.toBeNull()
      expect(screen.getByText(body.numero, { selector: '.rec-fautif' })).toBeInTheDocument()
      const bon = screen.getByRole('textbox', { name: 'En bon état, Panneau 710' })
      await userEvent.clear(bon)
      expect(screen.queryByText(body.numero, { selector: '.rec-fautif' })).toBeNull()
      await userEvent.type(bon, '70')
    }
    expect(screen.queryByRole('button', { name: /^Relire/ })).toBeNull()
    expect(boutonValider().disabled).toBe(false)
  })
})

describe('Recevoir au téléphone', () => {
  it('en ligne : un seul appel avec la clé', async () => {
    monter(RecevoirTelephone)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    await userEvent.dblClick(boutonValider())
    await screen.findByText('Reçu : 72 panneaux.')
    expect(envois()).toEqual([['post', '/stock/bons-commande-fournisseur/31/recevoir/', { receptions: [{ ligne: 311, quantite: 72 }] }]])
    expect(request.mock.calls[0][0].headers['Idempotency-Key']).toBeTruthy()
  })

  it('sans réseau : la réception gardée se voit à la réouverture et ne se ressaisit pas', async () => {
    monter(RecevoirTelephone)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    request.mockRejectedValue(PANNE)
    await userEvent.click(boutonValider())
    await screen.findByText('Réception gardée sur le téléphone.')
    expect(screen.queryByRole('button', { name: /^Valider/ })).toBeNull()
    cleanup()
    monter(RecevoirTelephone)
    await screen.findByText(/Ne la ressaisissez pas/)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(JSON.parse(localStorage.getItem('taqinor-field-outbox:module:stock-gestes'))).toHaveLength(1)
    cleanup()
    monter(Reception)
    await screen.findByText('Réception gardée sur cet appareil.')
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

/* Relecture 3 : abîmés, brouillon remplacé, « Autre chose ». */
describe('Réception, relecture 3', () => {
  const abimes = () => screen.getByRole('group', { name: 'Abîmés, Panneau 710' })
  const refus409 = (detail) => Object.assign(new Error('409'), { response: { status: 409, data: { detail }, headers: {} } })

  describe('Relecture 3', () => {
    it('1 : un nombre d’abîmés à 3 chiffres se resserre au lieu d’être coupé', async () => {
      banc.commande = { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], quantite: 200 }] }
      monter(Reception)
      await champBon()
      await userEvent.type(screen.getByRole('textbox', { name: 'Abîmés, Panneau 710' }), '188')
      expect(abimes().className).toContain('rec-pas--long')
    })

    it.each([['bureau', Reception], ['téléphone', RecevoirTelephone]])('2 : un nombre refusé éteint « Valider » et « Garder » (%s)', async (_, Ecran) => {
      monter(Ecran)
      await champBon()
      await tout()
      if (Ecran === RecevoirTelephone) await userEvent.click(screen.getByRole('button', { name: 'Signaler un abîmé' }))
      const champ = screen.getByRole('textbox', { name: 'Abîmés, Panneau 710' })
      await userEvent.clear(champ)
      await userEvent.type(champ, '1.5')
      expect(boutonValider().disabled).toBe(true)
      expect(boutonGarder().disabled).toBe(true)
      await userEvent.click(abimes().querySelector('[aria-label="Un de plus"]'))
      expect(boutonValider().disabled).toBe(false)
      expect(boutonGarder().disabled).toBe(false)
    })

    it('3 : un brouillon se remplace en une seule écriture, au même numéro', async () => {
      banc.receptions = [{ ...BROUILLON, modifiee_le: '2026-12-28T08:54:00Z' }]
      monter(Reception)
      await waitFor(async () => expect((await champBon()).value).toBe('70'))
      await ecrireBon(71)
      await userEvent.click(boutonGarder())
      await waitFor(() => expect(envois()).toEqual([['patch', '/stock/receptions-fournisseur/77/', {
        lignes: [{ ligne_commande: 311, quantite: 71, numeros_serie: [], abimes: null }],
        note: '', numero_bon: '', autres: [], modifiee_le_lu: '2026-12-28T08:54:00Z',
      }]]))
    })

    it('3 : modifié par un collègue, rien n’est écrasé ; on dit qui, quand, et on relit', async () => {
      banc.receptions = [BROUILLON]
      request.mockRejectedValue(refus409('Modifié par Sara à 09:12, après votre lecture.'))
      monter(Reception)
      await waitFor(async () => expect((await champBon()).value).toBe('70'))
      await ecrireBon(71)
      await userEvent.click(boutonGarder())
      await screen.findByText('Modifié par Sara à 09:12, après votre lecture.')
      expect(envois()).toHaveLength(1)
      expect(boutonValider().disabled).toBe(true)
      banc.receptions = [{ ...BROUILLON, lignes: [{ ...BROUILLON.lignes[0], quantite: 68 }] }]
      await userEvent.click(screen.getByRole('button', { name: /Relire/ }))
      await waitFor(async () => expect((await champBon()).value).toBe('68'))
      expect(boutonValider().disabled).toBe(false)
    })

    it.each([['bureau', Reception], ['téléphone', RecevoirTelephone]])('4 : « Autre chose » part avec la réception, puis se règle (%s)', async (_, Ecran) => {
      banc.reponseRecevoir = { abimes: [], trop_recu: [{ produit_id: 9, nom: 'Câble 6 mm²', attendu: 0, compte: 3, entre: 0, en_trop: 3, point_id: 12 }] }
      monter(Ecran)
      await champBon()
      await tout()
      await userEvent.click(screen.getByRole('button', { name: 'Autre chose est arrivé' }))
      await userEvent.type(screen.getByRole('searchbox', { name: "Chercher l'article arrivé" }), 'cab')
      await userEvent.click(await screen.findByRole('button', { name: 'Câble 6 mm²' }))
      expect(boutonValider().disabled).toBe(true)
      await userEvent.type(screen.getByRole('textbox', { name: 'Quantité arrivée, Câble 6 mm²' }), '3')
      await userEvent.click(boutonValider())
      await screen.findByText('Câble 6 mm² : 3, pas sur la commande, non ajouté au stock.')
      expect(envois()[0][2]).toEqual({ receptions: [{ ligne: 311, quantite: 72 }], autres: [{ produit: 9, quantite: 3, numeros_serie: [] }] })
      await userEvent.click(screen.getByRole('button', { name: 'Rendre' }))
      await screen.findByText('Noté : à rendre.')
      expect(envois()[1]).toEqual(['post', '/stock/a-verifier/12/regler/', { note: '', decision: 'rendre' }])
    })

    it('4 : « Autre chose » se garde dans le brouillon', async () => {
      banc.receptions = [BROUILLON]
      monter(Reception)
      await waitFor(async () => expect((await champBon()).value).toBe('70'))
      await userEvent.click(screen.getByRole('button', { name: 'Autre chose est arrivé' }))
      await userEvent.type(screen.getByRole('searchbox'), 'cab')
      await userEvent.click(await screen.findByRole('button', { name: 'Câble 6 mm²' }))
      await userEvent.type(screen.getByRole('textbox', { name: 'Quantité arrivée, Câble 6 mm²' }), '2')
      await userEvent.click(boutonGarder())
      await waitFor(() => expect(envois()[0]?.[2].autres).toEqual([{ produit: 9, quantite: 2, numeros_serie: [] }]))
    })
  })
})

/* Relecture 4 : le serveur du contrat. */
describe('Réception, relecture 4', () => {
  beforeEach(() => preparerContrat(request, get))
  const appels = (methode) => request.mock.calls.map(([c]) => c).filter((c) => c.method === methode)

  const gardeLocale = () => Object.keys(localStorage).filter((k) => k.startsWith('stock-gestes:brouillon:'))

  describe('« Garder » sans réseau : sur l’appareil, jamais dans la file', () => {
    for (const [nom, Ecran] of [['bureau', Reception], ['téléphone', RecevoirTelephone]]) {
      it(`${nom} : deux fois hors ligne = un seul brouillon, le dernier nombre`, async () => {
        monter(Ecran)
        await champBon()
        banc.enLigne = false
        await ecrireBon(70)
        await garder()
        await screen.findByText('Gardé sur cet appareil, pas encore sur la commande.')
        await ecrireBon(71)
        await garder()
        expect(request).not.toHaveBeenCalled()
        expect(gardeLocale()).toHaveLength(1)
        await retour()
        await waitFor(() => expect(gardeLocale()).toHaveLength(0))
        expect(appels('post')).toHaveLength(1)
        expect(banc.receptions.map((r) => r.lignes[0].quantite)).toEqual([71])
      })
    }

    it('rouvert : la saisie est reprise, l’écran le dit, puis l’enregistre ; aucun prix sur l’appareil', async () => {
      const vue = monter()
      await champBon()
      banc.enLigne = false
      await ecrireBon(64)
      await garder()
      await pasSurLaCommande()
      expect(localStorage.getItem(gardeLocale()[0])).not.toMatch(/prix|SECRET/)
      vue.unmount()
      banc.enLigne = true
      banc.reseau = 'coupe' // le serveur ne répond pas : la saisie reste, et l'écran le dit
      monter()
      await screen.findByText('Repris de ce que vous aviez gardé sur cet appareil, pas encore sur la commande.')
      expect((await champBon()).value).toBe('64')
      await retour()
      await waitFor(() => expect(banc.receptions.map((r) => r.lignes[0].quantite)).toEqual([64]))
      expect(await screen.findByText(/enregistré sur la commande/)).toBeTruthy()
    })

    it('brouillon existant : 71 puis 72 hors ligne, un seul PATCH de 72', async () => {
      banc.receptions = [brouillon(70)]
      monter()
      await champBon()
      banc.enLigne = false
      await ecrireBon(71)
      await garder()
      await ecrireBon(72)
      await garder()
      await retour()
      await waitFor(() => expect(banc.receptions[0].lignes[0].quantite).toBe(72))
      expect(appels('patch')).toHaveLength(1)
      expect(appels('post')).toHaveLength(0)
    })

    it('réponse perdue puis autre nombre : le 409 contre soi-même se résout sans retaper', async () => {
      banc.receptions = [brouillon(70)]
      monter()
      await ecrireBon(71)
      banc.reseau = 'perdu'
      await garder()
      await pasSurLaCommande()
      banc.reseau = 'ok'
      await ecrireBon(72)
      await garder()
      await waitFor(() => expect(banc.receptions[0].lignes[0].quantite).toBe(72))
      expect(screen.queryByText(REFUS_409)).toBeNull()
      expect((await champBon()).value).toBe('72')
      expect(gardeLocale()).toHaveLength(0)
    })

    it('création restée sans réponse : on relit avant de créer, jamais deux brouillons', async () => {
      monter()
      await ecrireBon(71)
      banc.reseau = 'perdu'
      await garder()
      await pasSurLaCommande()
      banc.reseau = 'ok'
      await ecrireBon(72)
      await garder()
      await waitFor(() => expect(banc.receptions[0].lignes[0].quantite).toBe(72))
      expect(banc.receptions).toHaveLength(1)
      expect(appels('post')).toHaveLength(1)
    })

    it('un collègue a modifié entre-temps : rien n’est écrasé, c’est dit', async () => {
      banc.receptions = [brouillon(70)]
      monter()
      await ecrireBon(71)
      Object.assign(banc.receptions[0], { modifiee_le: PLUS_TARD, lignes: [{ id: 901, ligne_commande: 311, quantite: 40 }] })
      await garder()
      await screen.findByText(REFUS_409)
      expect(banc.receptions[0].lignes[0].quantite).toBe(40)
    })

    it('« Valider » hors ligne part dans la file avec le brouillon, et efface la saisie de l’appareil', async () => {
      banc.receptions = [brouillon(70)]
      monter()
      await champBon()
      banc.enLigne = false
      await ecrireBon(71)
      await garder()
      await pasSurLaCommande()
      banc.reseau = 'coupe'
      await valider()
      await screen.findByText('Réception gardée sur cet appareil.')
      expect(gardeLocale()).toHaveLength(0)
      await retour()
      await waitFor(() => expect(appels('post').length).toBeGreaterThan(1)) // l'essai hors ligne, puis celui qui passe
      expect(appels('post').filter((c) => !c.url.endsWith('/recevoir/'))).toHaveLength(0)
      expect(appels('post').at(-1).data).toMatchObject({ brouillon: 77, modifiee_le_lu: LU, receptions: [{ ligne: 311, quantite: 71 }] })
    })

    it('la déconnexion vide la saisie gardée (préfixe `stock-gestes:`)', async () => {
      const { PREFIXES_VIDES_A_LA_DECONNEXION } = await import('../../../providers/session-bridge')
      monter()
      banc.enLigne = false
      await ecrireBon(3)
      await garder()
      expect(PREFIXES_VIDES_A_LA_DECONNEXION.some((p) => gardeLocale()[0].startsWith(p))).toBe(true)
    })
  })

  describe('le reste', () => {
    it('2. recevoir envoie `modifiee_le_lu` tel que servi ; 409 : dit, et « Relire »', async () => {
      banc.receptions = [brouillon(70)]
      monter()
      const c = await champBon()
      await waitFor(() => expect(c.value).toBe('70')) // le brouillon est repris après l'affichage du champ
      Object.assign(banc.receptions[0], { modifiee_le: PLUS_TARD })
      await valider()
      expect(appels('post')[0].data).toMatchObject({ brouillon: 77, modifiee_le_lu: LU })
      await screen.findByText(REFUS_409)
      expect(bouton(/^Relire/)).toBeTruthy()
    })

    for (const [nom, Ecran] of [['bureau', Reception], ['téléphone', RecevoirTelephone]]) {
      it(`4. ${nom} : un article non commandé seul est accepté, « Valider » s’allume`, async () => {
        monter(Ecran)
        await champBon()
        await userEvent.click(bouton('Autre chose est arrivé'))
        await userEvent.type(screen.getByRole('searchbox'), 'câble')
        await userEvent.click(await screen.findByRole('button', { name: /Câble 6 mm²/ }))
        await userEvent.type(screen.getByRole('textbox', { name: 'Quantité arrivée, Câble 6 mm²' }), '2')
        expect(screen.queryByText(/au moins un article de la commande/)).toBeNull()
        expect(bouton(/^Valider/).disabled).toBe(false)
        await valider()
        await waitFor(() => expect(appels('post')).toHaveLength(1))
        expect(appels('post')[0].data).toMatchObject({ receptions: [], autres: [expect.objectContaining({ quantite: 2 })] })
      })
    }

    it('5. la recherche montre les articles de la commande éteints, « Déjà sur la commande »', async () => {
      monter()
      await champBon()
      await userEvent.click(bouton('Autre chose est arrivé'))
      await userEvent.type(screen.getByRole('searchbox'), 'a')
      const deja = await screen.findByRole('button', { name: /Panneau 710.*Déjà sur la commande/ })
      expect(deja.disabled).toBe(true)
      expect(screen.getByRole('button', { name: /Câble 6 mm²/ }).disabled).toBe(false)
    })

    it('6. « Relire » remet le champ à la valeur relue, sans « 1.5 » resté affiché', async () => {
      banc.receptions = [brouillon(50)]
      monter()
      await waitFor(async () => expect((await champBon()).value).toBe('50'))
      Object.assign(banc.receptions[0], { modifiee_le: PLUS_TARD })
      await valider()
      await screen.findByText(REFUS_409)
      await ecrireBon('1.5')
      await userEvent.click(bouton(/^Relire/))
      await waitFor(async () => expect((await champBon()).value).toBe('50'))
      expect(screen.queryByText('Un nombre entier seulement')).toBeNull()
    })
  })
})

/* Relecture 5 : réponse perdue puis envoi hors ligne. */
describe('Réception, relecture 5', () => {
  beforeEach(() => preparerContrat(request, get, { inscrireRecue: true }))
  const appels = (methode) => request.mock.calls.map(([c]) => c).filter((c) => c.method === methode)

  /* La réponse au « Garder » se perd (le serveur a écrit), puis « Valider » hors ligne. */
  async function garderPerduPuisValider(garde, valide) {
    monter()
    if (banc.receptions.length) await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await ecrireBon(garde)
    banc.reseau = 'perdu'
    await garder()
    await pasSurLaCommande()
    banc.enLigne = false
    banc.reseau = 'coupe'
    await ecrireBon(valide)
    await valider()
    await screen.findByText('Réception gardée sur cet appareil.')
    await retour()
  }
  const recus = () => appels('post').filter((c) => c.url.endsWith('/recevoir/'))
  async function abandonnerLeRefus() {
    await screen.findByText('Réception refusée par le serveur.')
    await act(() => abandonner(lireEtat().refuses[0].cle))
  }

  describe('relecture 5', () => {
    it('1. refus abandonné : la commande est relue, 69 reste, « Valider » part en un geste', async () => {
      banc.receptions = [brouillon(70)]
      await garderPerduPuisValider(71, 69)
      await abandonnerLeRefus()
      expect(await screen.findByText('Votre brouillon a été enregistré à 71 entre-temps.')).toBeTruthy()
      expect((await champBon()).value).toBe('69')
      await valider()
      await waitFor(() => expect(banc.receptions.some((r) => r.statut === 'confirme')).toBe(true))
      expect(recus().at(-1).data).toMatchObject({ brouillon: 77, modifiee_le_lu: PLUS_TARD, receptions: [{ ligne: 311, quantite: 69 }] })
    })

    it('1. modifié par un collègue : 69 reste, mais « Relire » avant d’écrire', async () => {
      banc.receptions = [brouillon(70)]
      monter()
      await waitFor(async () => expect((await champBon()).value).toBe('70'))
      banc.enLigne = false
      banc.reseau = 'coupe'
      await ecrireBon(69)
      await valider()
      await screen.findByText('Réception gardée sur cet appareil.')
      Object.assign(banc.receptions[0], { modifiee_le: PLUS_TARD, lignes: [{ id: 901, ligne_commande: 311, quantite: 40 }] })
      await retour()
      await abandonnerLeRefus()
      expect(await screen.findByRole('button', { name: /^Relire/ })).toBeTruthy()
      expect((await champBon()).value).toBe('69')
      expect(bouton(/^Valider/).disabled).toBe(true)
      expect(screen.queryByText(/Votre brouillon a été enregistré/)).toBeNull()
    })

    it('2. création sans réponse puis « Valider » hors ligne : le message de succès propose d’annuler le brouillon', async () => {
      await garderPerduPuisValider(71, 71)
      await screen.findByText(/Votre brouillon REC-0077 est resté ouvert/)
      await userEvent.click(bouton('Annuler le brouillon'))
      await waitFor(() => expect(appels('post').some((c) => c.url.endsWith('/80/annuler/'))).toBe(true))
      expect(screen.queryByRole('button', { name: /^Annuler le brouillon/ })).toBeNull()
    })

    for (const article of ['Onduleur Deye 12 kW', 'Crochet de toiture']) {
      it(`3. « Garder » ${article} : rien ne dit les numéros de série perdus, ni « non ajouté au stock »`, async () => {
        const [trop] = CONTRAT.autre_arrive.trop_recu
        get.mockImplementation((url) => {
          if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: [] } })
          if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: COMMANDE })
          return Promise.resolve({ data: { id: trop.produit_id, nom: url.includes(`/produits/${trop.produit_id}/`) ? article : 'Panneau 710' } })
        })
        request.mockImplementation(({ url }) => Promise.resolve({ data: url.endsWith('/recevoir/')
          ? { reception: CONTRAT.exemple.reception, trop_recu: [trop], abimes: [] } : {} }))
        monter()
        await ecrireBon(1)
        await valider()
        await userEvent.click(await screen.findByRole('button', { name: 'Garder' }))
        expect(await screen.findByText(/Noté : à garder\./)).toBeTruthy()
        expect(screen.queryByText(/numéros de série ne sont pas encore enregistrés/)).toBeNull()
        expect(screen.queryByText(/non ajouté au stock/)).toBeNull()
      })
    }
  })
})
