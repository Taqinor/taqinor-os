import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), request: vi.fn() } }))
import api from '../../../api/axios'
import lecturesStock from '../../../../../backend/django_core/apps/stock/contract_samples/stock_lectures_enf15.json'
import gestes from '../../../../../backend/django_core/apps/stock/contract_samples/gestes_stock.json'
import series from '../../../../../backend/django_core/apps/installations/contract_samples/series_d_un_article.json'
import friseSerie from '../../../../../backend/django_core/apps/stock/contract_samples/frise_serie.json'
import echangeServi from '../../../../../backend/django_core/apps/stock/contract_samples/echanger_numero.json'
import { ContexteStock } from '../coque/contexteCoque'
import Numero from './Numero'
import NumeroTelephone from './NumeroTelephone'

const TRACE = lecturesStock.routes.produits_tracabilite.exemple
const BILAN = gestes.autres_routes.bilan.reponse_200
const CHANTIER = BILAN.installation.id
const SERIE = 'BAT-0001'
// Registre : la ligne de l'échantillon. Parc : aucun échantillon ; champs lus dans le serializer (sav).
const SERIE_SERVIE = series.exemple.results[0]
const APPAREIL = { id: 9, numero_serie: SERIE, produit: 1, produit_nom: 'Batterie 100Ah', installation: CHANTIER, client_nom: 'Atlas', date_pose: '2026-11-25', mis_au_rebut: false }
const ligne = (numero_serie, statut, installation = null) => ({ ...SERIE_SERVIE, id: numero_serie, produit: 1, produit_nom: 'Batterie 100Ah', numero_serie, bin_code: 'allée B', statut, installation, installation_nom: installation ? BILAN.installation.nom : null, reference_reception: 'REC-9' })
const PRODUIT = { id: 1, nom: 'Batterie 100Ah', sku: 'BAT-100', quantite_stock: 2, garantie_mois: 120 }
const page = (results) => ({ count: results.length, results })

let parc
let registre
let panne
let refus
let compteRegistre
let frise
// La frise de l'échantillon, rapportée au numéro du jeu d'essai.
const SERVIE = friseSerie.exemple
const friseDe = (numero, produit = 1, fiche = {}) => ({
  ...SERVIE, numero,
  appareils: [{ ...SERVIE.appareils[0], numero_serie: numero, produit_id: produit }],
  appareil: { ...SERVIE.appareil, numero_serie: numero, produit_id: produit, ...fiche },
})
const servir = async (url, { params } = {}) => {
  if (panne.some((p) => url.startsWith(p))) throw Object.assign(new Error('panne'), { response: { status: 500 } })
  if (refus.some((p) => url.startsWith(p))) throw Object.assign(new Error('refus'), { response: { status: 403 } })
  const q = params?.search ?? params?.numero_serie ?? ''
  if (url === '/stock/series/frise/') return { data: frise ?? page([]) }
  if (url === '/sav/equipements/') return { data: page(parc.filter((e) => e.numero_serie.includes(q))) }
  if (url === '/installations/series-entrepot/') { const trouves = registre.filter((e) => e.numero_serie.includes(q)); return { data: { count: compteRegistre ?? trouves.length, results: trouves } } }
  if (url === '/stock/produits/tracabilite/') return { data: TRACE }
  if (url === '/stock/produits/1/') return { data: PRODUIT }
  if (url === '/stock/gestes/bilan/') return { data: BILAN }
  if (url === '/stock/receptions-fournisseur/') return { data: page([{ reference: 'REC-9', bon_commande: 4, recu_par_username: 'omar' }]) }
  return { data: page([]) }
}

const monter = (Ecran, n, role = 'admin', fin = {}) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role, role_legacy: role, permissions: [], ...fin }) } })}>
    <MemoryRouter initialEntries={[`/stock/numero?n=${n}`]}>
      <ContexteStock.Provider value={{ config: {}, telephone: Ecran === NumeroTelephone, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
        <Ecran />
      </ContexteStock.Provider>
    </MemoryRouter>
  </Provider>)

beforeEach(() => {
  parc = [APPAREIL]
  registre = [ligne(SERIE, 'sorti', CHANTIER), ligne('BAT-0002', 'en_stock'), ligne('BAT-0003', 'reserve', CHANTIER)]
  panne = []
  refus = []
  compteRegistre = undefined
  frise = undefined
  api.get.mockReset().mockImplementation(servir)
  api.request.mockReset().mockResolvedValue({ data: { id: 77 } })
})

describe('Numero — bureau', () => {
  it('montre la vie de l’appareil avec les seules étapes servies', async () => {
    monter(Numero, SERIE)
    expect(await screen.findByRole('heading', { level: 1, name: SERIE })).toBeInTheDocument()
    expect(screen.getByText('Reçu de Dyness')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir la réception' })).toHaveAttribute('href', '/stock/achats?commande=4')
    expect(screen.getByText(`Posé à ${BILAN.installation.nom}, ${BILAN.installation.ville}`)).toBeInTheDocument()
    expect(screen.getByText('10 ans')).toBeInTheDocument()
    expect(screen.getByText('2 en stock, 2 numéros : le compte est juste.')).toBeInTheDocument()
    expect(screen.queryByText(/Chargé/)).toBeNull()
  })

  it('signaler une panne ouvre la demande de garantie, qu’on peut annuler', async () => {
    monter(Numero, SERIE)
    fireEvent.click(await screen.findByRole('button', { name: 'Signaler une panne au fabricant' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.request).toHaveBeenCalledTimes(2))
    expect(api.request.mock.calls[0][0]).toMatchObject({ method: 'post', url: '/sav/warranty-claims/', data: { equipement: 9 } })
    expect(api.request.mock.calls[1][0]).toMatchObject({ method: 'delete', url: '/sav/warranty-claims/77/' })
  })

  it('dit le refus du serveur', async () => {
    api.request.mockRejectedValue({ response: { status: 403, data: {} } })
    monter(Numero, SERIE)
    fireEvent.click(await screen.findByRole('button', { name: 'Signaler une panne au fabricant' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('sans le droit d’écrire : pas de signalement, le geste mène au chantier', async () => {
    monter(Numero, SERIE, 'normal')
    const garantie = (await screen.findByRole('heading', { name: 'Garantie' })).closest('section')
    expect(screen.queryByRole('button', { name: 'Signaler une panne au fabricant' })).toBeNull()
    expect(within(garantie).getByRole('link', { name: 'Ouvrir le chantier' })).toHaveAttribute('href', `/chantiers?id=${CHANTIER}`)
    expect(screen.queryByRole('button', { name: 'Imprimer l’étiquette' })).toBeNull()
  })

  it('une lecture en panne retire sa zone, sans zéro', async () => {
    panne = ['/sav/warranty-claims/']
    monter(Numero, SERIE)
    await screen.findByRole('heading', { level: 1, name: SERIE })
    expect(screen.queryByText(/Réclamation/)).toBeNull()
    expect(screen.queryByText(/aucune réclamation/)).toBeNull()
  })

  it('numéro inconnu, numéro partiel, panne', async () => {
    const inconnu = monter(Numero, 'ZZZ')
    expect(await screen.findByText("Ce numéro n'est pas chez nous.")).toBeInTheDocument()
    inconnu.unmount()
    const partiel = monter(Numero, 'BAT-000')
    expect(await screen.findByText('3 numéros contiennent « BAT-000 ».')).toBeInTheDocument()
    partiel.unmount()
    panne = ['/sav/equipements/', '/installations/series-entrepot/']
    monter(Numero, SERIE)
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  })
})

describe('Numero — la frise servie', () => {
  it('montre les étapes de la planche, avec le lieu et la personne', async () => {
    frise = friseDe(SERIE)
    monter(Numero, SERIE)
    expect(await screen.findByText('Chargé dans la camionnette Karim')).toBeInTheDocument()
    expect(screen.getByText('Reçu d\'Atlas Solaire')).toBeInTheDocument()
    expect(screen.getByText(/avec 7 autres · par Omar/)).toBeInTheDocument()
    expect(screen.getByText('Posé à Villa Tazi, Rabat')).toBeInTheDocument()
    expect(screen.getByText(/25 novembre · par Karim/)).toBeInTheDocument()
    expect(screen.getByText('33 jours après la pose')).toBeInTheDocument()
    expect(screen.queryByText('Reçu de Dyness')).toBeNull()
    expect(screen.queryByText(/fabricant \?|Photo/)).toBeNull()
  })

  it('sans fournisseur servi, « Reçu » et rien à sa place ; un numéro connu d’elle seule n’est pas « hors registre »', async () => {
    const recu = { ...SERVIE.appareil.frise[0], reception: { ...SERVIE.appareil.frise[0].reception, fournisseur_nom: null } }
    const rendu = { ...SERVIE.appareil.frise[1], etape: 'rendu', date: '2026-12-11', chantier: null, lieu: null }
    parc = []
    registre = []
    frise = friseDe('ZZ-1', 1, { etat: 'libre', chantier: null, jours_depuis_la_pose: null, frise: [recu, rendu] })
    monter(Numero, 'ZZ-1')
    expect(await screen.findByText('Reçu')).toBeInTheDocument()
    expect(screen.getByText('Rendu')).toBeInTheDocument()
    expect(screen.queryByText(/Atlas Solaire|Dyness/)).toBeNull()
    expect(screen.queryByText(/pas au registre/)).toBeNull()
  })

  it('au téléphone, les mêmes étapes', async () => {
    frise = friseDe(SERIE)
    monter(NumeroTelephone, SERIE, 'normal')
    expect(await screen.findByText('Chargé dans la camionnette Karim')).toBeInTheDocument()
    expect(screen.getByText('Reçu au dépôt')).toBeInTheDocument()
  })

  it.each([['bureau', Numero], ['téléphone', NumeroTelephone]])('l’échange se lit aux deux numéros, avec le chantier et la personne (%s)', async (_nom, Ecran) => {
    const { exemple, corps } = echangeServi
    const pris = exemple.appareil.frise.find((e) => e.etape === 'echange')
    const rendu = { ...pris, echange: { pris: false, numero: corps.numero } }
    for (const [numero, etape, titre] of [
      [corps.numero, pris, `Échangé contre ${corps.numero_promis}`], [corps.numero_promis, rendu, `Remplacé par ${corps.numero}`],
    ]) {
      frise = friseDe(numero, 1, { frise: [etape] })
      const { unmount } = monter(Ecran, numero)
      expect(await screen.findByText(titre)).toBeInTheDocument()
      expect(screen.getByText(/26.* · pour Villa Tazi · par Karim$/)).toBeInTheDocument()
      unmount()
    }
  })
})

describe('Numero — ce qu’on sait et ce qu’on ne sait pas', () => {
  const titre = () => screen.findByRole('heading', { level: 1, name: SERIE })

  it('une date ancienne porte son année', async () => {
    parc = [{ ...APPAREIL, date_pose: '2024-03-05' }]
    monter(Numero, SERIE)
    await titre()
    expect(screen.getAllByText(/5 mars 2024/).length).toBeGreaterThan(0)
  })

  it('un appareil remplacé n’est ni « Posé » ni compté dans les posés', async () => {
    parc = [{ ...APPAREIL, statut: 'remplace' }]
    monter(Numero, SERIE)
    await titre()
    expect(screen.getByText('Remplacé', { selector: '.st-num__heros strong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Posés 0' })).toBeInTheDocument()
  })

  it('un appareil au rebut reste connu', async () => {
    parc = [{ ...APPAREIL, mis_au_rebut: true }]
    monter(Numero, SERIE)
    await titre()
    expect(screen.getByText('Au rebut', { selector: '.st-num__heros strong' })).toBeInTheDocument()
    expect(api.get.mock.calls.filter(([u]) => u === '/sav/equipements/').every(([, o]) => o.params.rebut === 'tous')).toBe(true)
  })

  it('parc refusé (403) : ni « Sorti », ni « 0 posé », ni « aucune réclamation »', async () => {
    refus = ['/sav/']
    monter(Numero, SERIE)
    await titre()
    expect(screen.getByText('Posé ou sorti', { selector: '.st-num__heros strong' })).toBeInTheDocument()
    expect(screen.getByText(/Votre compte ne voit pas le parc installé\. La pose/)).toBeInTheDocument()
    expect(screen.queryByText(/aucune réclamation|0 posé/)).toBeNull()
  })

  it('sorti et absent du parc : les réclamations ne sont pas affirmées', async () => {
    parc = []
    monter(Numero, SERIE)
    await titre()
    expect(screen.getByText('Sorti', { selector: '.st-num__heros strong' })).toBeInTheDocument()
    expect(screen.queryByText(/aucune réclamation|0 posé/)).toBeNull()
  })

  it('une liste coupée dit au moins le compte du serveur', async () => {
    compteRegistre = 120
    monter(Numero, 'BAT-000')
    expect(await screen.findByText('Au moins 120 numéros contiennent « BAT-000 ».')).toBeInTheDocument()
  })

  it('accorde au singulier et dit qui a reçu', async () => {
    registre = [ligne(SERIE, 'sorti', CHANTIER)]
    monter(Numero, SERIE)
    await titre()
    expect(screen.getByText(/1 reçu, 0 en stock, 1 posé$/)).toBeInTheDocument()
    expect(screen.getByText(/par Omar/)).toBeInTheDocument()
  })

  it('« Voir le numéro » montre les numéros relevés au chantier', async () => {
    monter(Numero, SERIE)
    fireEvent.click(await screen.findByRole('button', { name: 'Voir le numéro' }))
    expect(screen.getByRole('button', { name: SERIE })).toBeInTheDocument()
  })

  it('signaler : un double appui n’envoie qu’une demande, le second essai garde la même clé', async () => {
    api.request.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    monter(Numero, SERIE)
    const bouton = await screen.findByRole('button', { name: 'Signaler une panne au fabricant' })
    fireEvent.click(bouton)
    fireEvent.click(bouton)
    await screen.findByRole('alert')
    expect(api.request).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Signaler une panne au fabricant' }))
    await waitFor(() => expect(api.request).toHaveBeenCalledTimes(2))
    const cle = (i) => api.request.mock.calls[i][0].headers?.['Idempotency-Key']
    expect(cle(0)).toBeTruthy()
    expect(cle(1)).toBe(cle(0))
  })
})

describe('Numero — téléphone', () => {
  it('un numéro libre alors qu’un chantier en attend un autre', async () => {
    monter(NumeroTelephone, 'BAT-0002', 'normal')
    expect(await screen.findByRole('heading', { name: 'En stock, libre' })).toBeInTheDocument()
    expect(screen.getByText('BAT-0003')).toBeInTheDocument()
    expect(screen.getByText('Dépôt, allée B')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: `Charger pour ${BILAN.installation.nom}` })).toHaveAttribute('href', `/stock/charger?chantier=${CHANTIER}`)
  })
})

describe('Numero — droits et relevés du chantier', () => {
  it('un technicien devant un appareil posé peut signaler un problème', async () => {
    monter(NumeroTelephone, SERIE, 'normal', { role_nom: 'Technicien', permissions: ['equipement_voir', 'sav_voir', 'sav_gerer'] })
    expect(await screen.findByRole('button', { name: 'Signaler un problème' })).toBeInTheDocument()
  })

  it('un rôle sans écriture SAV n’a pas le bouton, même au palier responsable', async () => {
    monter(NumeroTelephone, SERIE, 'responsable', { role_nom: 'Commercial', permissions: ['equipement_voir', 'ventes_creer'] })
    expect(await screen.findByRole('link', { name: 'Ouvrir la fiche article' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Signaler un problème' })).toBeNull()
  })

  it.each([
    ['rien de posé au bilan : jamais « 0 sur 0 »', 0, [{ mis_au_rebut: true }], '0 relevé'],
    ['un remplaçant relevé : jamais « 1 à relever »', 2, [{ statut: 'remplace' }, { id: 10, numero_serie: 'REMPLACANT-1' }], '1 relevé'],
  ])('%s', async (_, pose, appareils, dit) => {
    const article = BILAN.lignes.find((l) => l.pose > 0)
    parc = appareils.map((a) => ({ ...APPAREIL, produit: article.produit_id, ...a }))
    registre = [{ ...ligne(SERIE, 'sorti', CHANTIER), produit: article.produit_id }]
    api.get.mockImplementation(async (url, options) => {
      if (url === `/stock/produits/${article.produit_id}/`) return { data: { ...PRODUIT, id: article.produit_id } }
      const r = await servir(url, options)
      return r?.data?.pose_dite ? { data: { ...r.data, lignes: r.data.lignes.map((l) => (l.produit_id === article.produit_id ? { ...l, pose } : l)) } } : r
    })
    monter(Numero, SERIE)
    expect((await screen.findAllByText(dit)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/ sur (0|2)$/)).toBeNull()
    expect(screen.queryByText(/à relever/)).toBeNull()
  })
  it.each([['remplacé', { statut: 'remplace' }], ['au rebut', { mis_au_rebut: true }]])('un appareil %s garde la ligne de son article, sans compter', async (_, etat) => {
    const article = BILAN.lignes.find((l) => l.pose > 0)
    parc = [{ ...APPAREIL, produit: article.produit_id, ...etat }]
    registre = [{ ...ligne(SERIE, 'sorti', CHANTIER), produit: article.produit_id }]
    api.get.mockImplementation(async (url, options) => (url === `/stock/produits/${article.produit_id}/`
      ? { data: { ...PRODUIT, id: article.produit_id } } : servir(url, options)))
    monter(Numero, SERIE)
    expect(await screen.findByText(`0 relevé sur ${article.pose}`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Voir (le|les)/ })).toBeNull()
  })
})

describe('Numero — téléphone, parc refusé', () => {
  it('le magasinier lit « non lisible », jamais « aucune réclamation »', async () => {
    refus = ['/sav/']
    monter(NumeroTelephone, SERIE, 'normal')
    expect(await screen.findByRole('heading', { name: 'Posé ou sorti' })).toBeInTheDocument()
    expect(screen.getByText('Votre compte ne voit pas le parc installé.', { selector: '.st-numtel__reclamation' })).toBeInTheDocument()
    expect(screen.queryByText(/Réclamation : aucune/)).toBeNull()
  })
})

describe('Numero — absent des réponses, pas « pas chez nous »', () => {
  it('dit que le numéro n’est pas au registre, et le parc refusé', async () => {
    refus = ['/sav/equipements/']
    monter(Numero, 'ZZZ')
    expect(await screen.findByText("Ce numéro n'est pas au registre du dépôt.")).toBeInTheDocument()
    expect(screen.getByText('Votre compte ne voit pas le parc installé.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('pas chez nous')
  })
})

describe('Numero — garantie de l’appareil', () => {
  const carte = async () => (await screen.findByRole('heading', { name: 'Garantie' })).closest('section')

  it('lit d’abord la garantie servie par l’appareil', async () => {
    parc = [{ ...APPAREIL, date_fin_garantie_effective: '2027-09-27', garantie_etat: 'sous_garantie' }]
    monter(Numero, SERIE)
    const garantie = await carte()
    expect(garantie).toHaveTextContent('Sous garantie')
    expect(garantie).toHaveTextContent('jusqu’au lundi 27 septembre 2027')
    expect(garantie).not.toHaveTextContent('durée saisie sur l')
    expect(garantie).not.toHaveTextContent('Départ à confirmer')
  })

  it('au téléphone aussi, même sans durée sur l’article', async () => {
    parc = [{ ...APPAREIL, date_fin_garantie_effective: '2027-09-27', garantie_etat: 'sous_garantie' }]
    const durable = PRODUIT.garantie_mois
    PRODUIT.garantie_mois = null
    try {
      monter(NumeroTelephone, SERIE)
      expect(await screen.findByText(/^Garantie :/)).toHaveTextContent('Garantie : sous garantie jusqu’au lundi 27 septembre 2027')
      expect(document.body).not.toHaveTextContent('non renseignée')
    } finally { PRODUIT.garantie_mois = durable }
  })
})

describe('Numero — article non suivi par numéro', () => {
  it('ne dit jamais que le compte ne tombe pas juste', async () => {
    registre = []
    PRODUIT.suivi_serie = false
    try {
      monter(Numero, SERIE)
      expect(await screen.findByText('Cet article n’est pas suivi par numéro de série.')).toBeInTheDocument()
      expect(screen.queryByText(/le compte/)).toBeNull()
    } finally { delete PRODUIT.suivi_serie }
  })
})

describe('Numero — photo de l’étiquette', () => {
  it('la vignette quand elle est servie, rien sinon', async () => {
    expect(friseSerie.exemple.appareil.photo_etiquette).toBeNull()
    frise = friseDe(SERIE)
    const sans = monter(Numero, SERIE)
    await screen.findByRole('heading', { name: 'Garantie' })
    expect(screen.queryByText('Photo de l’étiquette')).toBeNull()
    sans.unmount()
    frise = friseDe(SERIE, 1, { photo_etiquette: { url: '/media/etiquette.jpg' } })
    monter(Numero, SERIE)
    expect(await screen.findByRole('img', { name: 'Photo de l’étiquette' })).toHaveAttribute('src', '/media/etiquette.jpg')
    expect(screen.getByRole('link', { name: 'Photo de l’étiquette' })).toHaveAttribute('href', '/media/etiquette.jpg')
  })
})

const ATTENDU = friseSerie.element_de_attendus
const libreAttendu = (attendus = [ATTENDU]) => friseDe('BAT-0002', 1, { etat: 'libre', chantier: null, depuis: null, jours_depuis_la_pose: null, attendus })
const PRENDRE = `Prendre celui-ci pour ${ATTENDU.chantier.nom}`

describe('Numero — numéros attendus servis', () => {
  it('dit le chantier et le numéro servis par `attendus`', async () => {
    frise = libreAttendu()
    monter(NumeroTelephone, 'BAT-0002')
    expect(await screen.findByRole('heading', { name: `${ATTENDU.chantier.nom} attend un autre numéro` })).toBeInTheDocument()
    expect(screen.getByText(ATTENDU.numero_serie)).toBeInTheDocument()
  })

  it('`attendus` vide : aucun chantier n’attend', async () => {
    frise = libreAttendu([])
    monter(NumeroTelephone, 'BAT-0002')
    await screen.findByRole('heading', { name: 'Sa vie' })
    expect(screen.queryByText(/attend un autre numéro/)).toBeNull()
  })
})

describe('Numero — « Prendre celui-ci »', () => {
  const appels = () => api.request.mock.calls.map(([c]) => c)
  const corps = { installation: ATTENDU.chantier.id, produit: 1, numero_promis: ATTENDU.numero_serie, numero: 'BAT-0002' }

  it('échange le numéro, garde la clé après un refus, et « Annuler » inverse avec une autre clé', async () => {
    frise = libreAttendu()
    const refus409 = { detail: 'Ce numéro vient de bouger.', produit: 1, numero: ATTENDU.numero_serie }
    api.request.mockRejectedValueOnce({ response: { status: 409, data: refus409 } }).mockResolvedValue({ data: friseSerie.exemple })
    monter(NumeroTelephone, 'BAT-0002')
    fireEvent.click(await screen.findByRole('button', { name: PRENDRE }))
    expect(await screen.findByRole('alert')).toHaveTextContent(refus409.detail)
    fireEvent.click(screen.getByRole('button', { name: PRENDRE }))
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(appels()).toHaveLength(3))
    const [un, deux, trois] = appels()
    expect(un).toMatchObject({ method: 'post', url: '/stock/gestes/echanger-numero/', data: corps })
    expect(deux.data).toEqual(corps)
    expect(deux.headers['Idempotency-Key']).toBe(un.headers['Idempotency-Key'])
    expect(trois.data).toEqual({ ...corps, numero_promis: 'BAT-0002', numero: ATTENDU.numero_serie })
    expect(trois.headers['Idempotency-Key']).not.toBe(un.headers['Idempotency-Key'])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull())
  })

  it('un double appui n’envoie qu’un échange', async () => {
    frise = libreAttendu()
    api.request.mockReturnValue(new Promise(() => {}))
    monter(NumeroTelephone, 'BAT-0002')
    const bouton = await screen.findByRole('button', { name: PRENDRE })
    fireEvent.click(bouton)
    fireEvent.click(bouton)
    expect(appels()).toHaveLength(1)
  })
})
