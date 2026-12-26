import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import envois from '../../../../../backend/django_core/apps/stock/contract_samples/envois_commande.json'
import envoiFournisseur from '../../../../../backend/django_core/apps/stock/contract_samples/envoi_fournisseur.json'
import pasCetteFois from '../../../../../backend/django_core/apps/stock/contract_samples/pas_cette_fois.json'
import stockApi from '../../../api/stockApi'
import { adresses, lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import Achats from './Achats'
import { montant } from './achats/donnees'

const etat = vi.hoisted(() => ({ prix: true, envoyer: null }))
vi.mock('../useVoitPrixAchat', () => ({ default: () => etat.prix }))
vi.mock('../commun/useEnvois', () => ({ default: () => ({ envoyer: etat.envoyer }) }))
vi.mock('../../../api/stockApi', () => ({
  default: {
    getBonsCommandeFournisseur: vi.fn(), getBonCommandeFournisseur: vi.fn(), getFournisseurs: vi.fn(), getRetoursFournisseur: vi.fn(), getFacturesFournisseur: vi.fn(),
    getProduitPrixFournisseurs: vi.fn(), performanceFournisseur: vi.fn(),
  },
}))
vi.mock('../commun/api', async (importe) => ({
  ...(await importe()), lectures: { aujourdhui: vi.fn(), produit: vi.fn(), promis: vi.fn(), reclamations: vi.fn() },
}))

const SERVI = echantillon.exemple
const groupe = SERVI.a_commander.fournisseurs[0]
const article = groupe.articles[0]
/* Comme le socle : une panne sur un geste « gardable » rend { etat: 'garde' }, sinon elle est levée. */
const PANNE = { response: { status: 502, data: { detail: "L'e-mail n'est pas parti." } } }
const serveur = (enPanne = () => false, statut = 'brouillon') => vi.fn((geste) => {
  if (enPanne(geste)) return geste.gardable === false ? Promise.reject(PANNE) : Promise.resolve({ etat: 'garde' })
  return Promise.resolve({ etat: 'envoye', donnees: geste.url.includes('whatsapp') ? { wa_link: 'https://wa.me/212522000000', statut } : { id: 90, reference: 'CF-0090' } })
})
/* Le bon 90 tel que les écritures de l'écran l'ont laissé sur le serveur. */
function bonEcrit(statut = 'brouillon') {
  let lignes = []
  for (const g of etat.envoyer.mock.calls.map((c) => c[0])) {
    if (!g.corps?.lignes) continue
    lignes = g.corps.lignes.map((l, i) => ({ ...lignes.find((x) => x.id === l.id), id: l.id ?? 501 + i, ...l }))
  }
  return { id: 90, reference: 'CF-0090', statut, lignes }
}
const appels = (mot) => etat.envoyer.mock.calls.map((c) => c[0]).filter((g) => g.url.endsWith(mot))
const BONS = 'bons-commande-fournisseur/'
const BON = { id: 28, reference: 'CF-0028', statut: 'envoye', fournisseur_nom: 'Atlas Énergie', date_commande: '2020-01-02', date_livraison_prevue: '2020-01-06', lignes: [{ id: 1, produit_nom: 'Câble', quantite: 5 }] }
const relire = async () => {
  const c = await carte()
  await waitFor(() => expect(c.getByText(/× 620 =/)).toBeTruthy())
  return c
}
const envoyerCourriel = async (moi, c) => {
  await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
  await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
  await screen.findByText(/Envoyée à/)
  await moi.click(screen.getByRole('button', { name: 'Fermer' }))
}
const page = (results) => Promise.resolve({ data: { count: results.length, next: null, results } })

const ou = () => screen.getByTestId('adresse').textContent
const Temoin = () => <output data-testid="adresse">{useLocation().search}</output>

function monter(adresse = '/stock/achats') {
  const placeSousTitre = document.body.appendChild(document.createElement('div'))
  const placeAction = document.body.appendChild(document.createElement('div'))
  return render(
    <MemoryRouter initialEntries={[adresse]}>
      <ContexteStock.Provider value={{ config: {}, telephone: false, placeSousTitre, placeAction, poserTitre: () => {} }}>
        <Achats />
        <Temoin />
      </ContexteStock.Provider>
    </MemoryRouter>,
  )
}
const carte = () => screen.findByRole('heading', { level: 3, name: groupe.nom }).then((h) => within(h.closest('article')))

beforeEach(() => {
  etat.prix = true
  etat.envoyer = vi.fn(({ url }) => Promise.resolve({
    etat: 'envoye',
    donnees: url.includes('whatsapp') ? { wa_link: 'https://wa.me/212522000000', statut: 'brouillon' } : { id: 90, reference: 'CF-0090' },
  }))
  lectures.aujourdhui.mockResolvedValue(SERVI)
  lectures.produit.mockResolvedValue({ prix_achat: '620' })
  lectures.promis.mockResolvedValue({ lignes: [] })
  lectures.reclamations.mockResolvedValue([])
  stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([]))
  stockApi.getFournisseurs.mockImplementation(() => page([{ id: groupe.fournisseur_id, nom: groupe.nom, telephone: '0522000000', email: 'ventes@exemple.ma' }]))
  stockApi.getRetoursFournisseur.mockImplementation(() => page([]))
  stockApi.getFacturesFournisseur.mockImplementation(() => page([]))
  stockApi.getProduitPrixFournisseurs.mockResolvedValue({ data: [] })
  stockApi.performanceFournisseur.mockResolvedValue({ data: { otd_nb_mesures: 2, otd_a_lheure_pct: 100 } })
  stockApi.getBonCommandeFournisseur.mockImplementation(() => Promise.resolve({ data: bonEcrit() }))
  window.open = vi.fn()
})
afterEach(() => { cleanup(); document.body.innerHTML = ''; localStorage.clear(); vi.clearAllMocks() })

describe('Achats', () => {
  it('montre les articles servis, le montant et la ponctualité prudente', async () => {
    monter()
    const c = await carte()
    expect(c.getByText(article.nom)).toBeTruthy()
    await waitFor(() => expect(c.getByText('2 livraisons, trop peu pour juger')).toBeTruthy())
    await waitFor(() => expect(c.getByText('prix visibles par vous seulement')).toBeTruthy())
    expect(c.getByText(/× 620 =/)).toBeTruthy()
  })

  it("par WhatsApp : ne dit « envoyée » qu'après confirmation", async () => {
    const moi = userEvent.setup()
    monter()
    const c = await carte()
    await waitFor(() => expect(c.getByText(/× 620 =/)).toBeTruthy())
    await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('radio', { name: /WhatsApp/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
    expect(etat.envoyer.mock.calls[0][0].corps).toEqual({
      fournisseur: groupe.fournisseur_id,
      lignes: groupe.articles.map((a) => ({ produit: a.produit_id, quantite: a.quantite, prix_achat_unitaire: 620 })),
    })
    expect(etat.envoyer.mock.calls[1][0].corps).toEqual({ marquer: false })
    expect(screen.queryByText(/Envoyée à/)).toBeNull()
    await moi.click(await screen.findByRole('button', { name: 'Oui, envoyée' }))
    expect(etat.envoyer.mock.calls[2][0].url).toContain('/90/confirmer-envoi/')
    expect(await screen.findByText(/Envoyée à/)).toBeTruthy()
  })

  it('courriel en panne : jamais « Envoyée », la raison, le bon gardé, et l’envoi refusé prend une clé neuve', async () => {
    const moi = userEvent.setup()
    etat.envoyer = serveur((g) => g.url.endsWith('envoyer-email/'))
    monter()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    expect((await screen.findByRole('alert')).textContent).toContain("Pas partie : L'e-mail n'est pas parti. Le bon CF-0090 est gardé en brouillon.")
    await moi.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(screen.queryByText(/Envoyée à/)).toBeNull()
    expect(appels(BONS)).toHaveLength(1)
    const essais = appels('envoyer-email/')
    expect(essais).toHaveLength(2)
    /* Le serveur rejoue la même réponse à la même clé : après un refus, elle ne partirait jamais. */
    expect(essais[0].cle).not.toBe(essais[1].cle)
    expect(essais[0].gardable).toBe(false)
  })

  it('confirmation en panne : jamais « Envoyée »', async () => {
    const moi = userEvent.setup()
    etat.envoyer = serveur((g) => g.url.endsWith('confirmer-envoi/'))
    monter()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('radio', { name: /WhatsApp/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
    await moi.click(await screen.findByRole('button', { name: 'Oui, envoyée' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Pas notée envoyée')
    expect(screen.queryByText(/Envoyée à/)).toBeNull()
  })

  it('brouillon en panne : sa raison, puis la même clé et un seul envoi au double appui', async () => {
    const moi = userEvent.setup()
    etat.envoyer = serveur(() => true)
    monter()
    const c = await relire()
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    expect((await c.findByRole('alert')).textContent).toContain("Brouillon pas gardé : L'e-mail")
    let finir
    etat.envoyer.mockImplementation(() => new Promise((ok) => { finir = ok }))
    await moi.dblClick(c.getByRole('button', { name: 'Garder en brouillon' }))
    expect(appels(BONS)).toHaveLength(2)
    expect(appels(BONS)[0].cle).toBe(appels(BONS)[1].cle)
    finir({ etat: 'envoye', donnees: { id: 90, reference: 'CF-0090' } })
    expect(await screen.findByText('CF-0090')).toBeTruthy()
  })

  it('un brouillon gardé puis envoyé est le même bon', async () => {
    const moi = userEvent.setup()
    monter()
    const c = await relire()
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await screen.findByText('CF-0090')
    await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    await screen.findByText(/Envoyée à/)
    expect(appels(BONS)).toHaveLength(1)
  })

  it('le serveur marque envoyée dès WhatsApp : il le dit et ne demande pas de confirmer', async () => {
    const moi = userEvent.setup()
    etat.envoyer = serveur(undefined, 'envoye')
    monter()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('radio', { name: /WhatsApp/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
    expect(await screen.findByText('Marquée envoyée par le serveur.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Oui, envoyée' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pas partie' })).toBeNull()
  })

  it('?article et ?articles : fournisseur par son id, quantité illisible ignorée', async () => {
    const moi = userEvent.setup()
    lectures.produit.mockImplementation((id) => Promise.resolve({ id, nom: `Article ${id}`, prix_achat: '620', fournisseur: { id: 7, nom: 'Atlas' }, quantite_disponible: 0 }))
    monter('/stock/achats?article=12&quantite=abc&articles=13:4')
    const c = within((await screen.findByRole('heading', { level: 3, name: 'Atlas' })).closest('article'))
    expect(c.getByLabelText('Quantité à commander : Article 12', { selector: 'input' }).value).toBe('')
    expect(c.getByLabelText('Quantité à commander : Article 13', { selector: 'input' }).value).toBe('4')
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    expect(appels(BONS)[0].corps.fournisseur).toBe(7)
  })

  it('disponible négatif : 0 et le manque ; le brouillon compte dans ce qu\'on vise', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: { fournisseurs: [{ ...groupe, articles: [{ ...article, unite: 'u', disponible: -2, seuil: 5, en_route: 1, en_brouillon: 3, quantite: 8 }] }] } })
    monter()
    const c = await carte()
    expect(c.queryByText('-2')).toBeNull()
    expect(c.getByText('il en manque 2')).toBeTruthy()
    expect(c.getByText('on vise 10,', { exact: false })).toBeTruthy()
  })

  it('fiches fournisseurs illisibles : « inconnu » et rien ne part', async () => {
    const moi = userEvent.setup()
    stockApi.getFournisseurs.mockImplementation(() => Promise.reject(PANNE))
    monter()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    expect(screen.getByRole('radio', { name: /Courriel : inconnu/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Envoyer par courriel' }).disabled).toBe(true)
    expect(screen.queryByText(/non renseigné/)).toBeNull()
  })

  it('sans la page du jour, un bon en retard se lit en retard', async () => {
    lectures.aujourdhui.mockRejectedValue(PANNE)
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([BON]))
    monter()
    expect(await screen.findByText(/En retard de \d/)).toBeTruthy()
    expect(screen.queryByText('Envoyée')).toBeNull()
  })

  it('relancer : un seul envoi au double appui, la panne se dit', async () => {
    const moi = userEvent.setup()
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([BON]))
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, en_retard: [{ bon_commande_id: 28, jours_de_retard: 3 }] })
    let rater
    etat.envoyer = vi.fn(() => new Promise((ok, ko) => { rater = ko }))
    monter()
    await moi.dblClick(await screen.findByRole('button', { name: 'Relancer' }))
    expect(etat.envoyer).toHaveBeenCalledTimes(1)
    expect(etat.envoyer.mock.calls[0][0].gardable).toBe(false)
    rater(PANNE)
    expect((await screen.findByRole('alert')).textContent).toContain("La relance n'a pas été préparée")
    expect(window.open).not.toHaveBeenCalled()
  })

  it('sans le droit sur les prix ni celui de commander : ni montant ni bouton', async () => {
    etat.prix = false
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, droits: { ...SERVI.droits, commander: false } })
    monter()
    const c = await carte()
    expect(c.queryByText(/DH/)).toBeNull()
    expect(c.queryByRole('button', { name: /Relire et envoyer/ })).toBeNull()
    expect(stockApi.getFacturesFournisseur).not.toHaveBeenCalled()
    expect(stockApi.getProduitPrixFournisseurs).not.toHaveBeenCalled()
  })

  it("section à commander nulle : ni « Rien à commander » ni carte", async () => {
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: null })
    monter()
    expect(await screen.findByText("La liste à commander n'est pas ouverte à votre compte.")).toBeTruthy()
    expect(screen.queryByText(/Rien à commander/)).toBeNull()
    expect(screen.queryByRole('article')).toBeNull()
  })

  const champ = (c, nom = article.nom) => c.getByLabelText(`Quantité à commander : ${nom}`, { selector: 'input' })
  it("un article venu de l'adresse, envoyé ou gardé, en sort : pas de second bon", async () => {
    const moi = userEvent.setup()
    /* Seul l'article venu de l'adresse va chez « Atlas » : l'échantillon sert aussi un article sans fournisseur. */
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: { ...SERVI.a_commander, sans_fournisseur: [] } })
    lectures.produit.mockImplementation((id) => Promise.resolve({ id, nom: `Article ${id}`, prix_achat: '620', fournisseur: { id: 7, nom: 'Atlas' }, quantite_disponible: 0 }))
    stockApi.getFournisseurs.mockImplementation(() => page([{ id: groupe.fournisseur_id, nom: groupe.nom, email: 'a@exemple.ma' }, { id: 7, nom: 'Atlas', email: 'b@exemple.ma' }]))
    monter(`/stock/achats?article=${article.produit_id}&quantite=5&articles=13:4`)
    const atlas = within((await screen.findByRole('heading', { level: 3, name: 'Atlas' })).closest('article'))
    await envoyerCourriel(moi, atlas)
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: 'Atlas' })).toBeNull())
    expect(ou()).not.toContain('13')
    const c = await relire()
    expect(champ(c).value).toBe('5')
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(ou()).toBe(''))
    expect(champ(c).value).toBe('5')
  })

  it("après l'envoi l'écran suit le serveur ; une quantité tapée et non envoyée reste", async () => {
    const moi = userEvent.setup()
    const autre = { ...article, produit_id: 999, nom: 'Onduleur', quantite: 2 }
    let propose = article.quantite
    lectures.aujourdhui.mockImplementation(() => Promise.resolve({
      ...SERVI, a_commander: { fournisseurs: [{ ...groupe, articles: [{ ...article, quantite: propose }] }, { fournisseur_id: 8, nom: 'Atlas', articles: [autre] }] },
    }))
    monter()
    const c = await relire()
    const atlas = within(screen.getByRole('heading', { level: 3, name: 'Atlas' }).closest('article'))
    await moi.clear(champ(atlas, 'Onduleur'))
    await moi.type(champ(atlas, 'Onduleur'), '3')
    await moi.clear(champ(c))
    await moi.type(champ(c), '4')
    propose = 6
    await envoyerCourriel(moi, c)
    await waitFor(() => expect(champ(c).value).toBe('6'))
    expect(champ(atlas, 'Onduleur').value).toBe('3')
  })

  it('un brouillon dont la quantité change est mis à jour, pas doublé', async () => {
    const moi = userEvent.setup()
    etat.envoyer = vi.fn(() => Promise.resolve({ etat: 'envoye', donnees: { id: 90, reference: 'CF-0090', lignes: [{ id: 501, produit: article.produit_id }] } }))
    monter()
    const c = await relire()
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await screen.findByText('CF-0090')
    await moi.clear(champ(c))
    await moi.type(champ(c), '11')
    await envoyerCourriel(moi, c)
    expect(appels(BONS)).toHaveLength(1)
    const maj = appels(`${BONS}90/`)
    expect(maj).toHaveLength(1)
    expect(maj[0]).toMatchObject({ methode: 'patch', gardable: false })
    expect(maj[0].corps.lignes[0]).toMatchObject({ id: 501, produit: article.produit_id, quantite: 11 })
  })

  it('« Brouillon gardé » reste quand le serveur retire la carte', async () => {
    const moi = userEvent.setup()
    monter()
    const c = await relire()
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: { fournisseurs: [] } })
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
    expect(screen.getByText('CF-0090')).toBeTruthy()
  })

  it("un article introuvable dans l'adresse se dit", async () => {
    lectures.produit.mockImplementation((id) => (id === 99 ? Promise.reject(PANNE) : Promise.resolve({ id, prix_achat: '620' })))
    monter('/stock/achats?articles=99:6')
    expect(await screen.findByText('Article n° 99 introuvable ou illisible : il n’est pas ajouté.')).toBeTruthy()
  })

  it.each([['sans', false], ['avec', true]])('gardé à 11 puis envoyé : le même bon part à 11, %s rechargement', async (_, recharger) => {
    const moi = userEvent.setup()
    const lignes = [{ id: 501, produit: article.produit_id, quantite: 11 }]
    etat.envoyer = vi.fn(() => Promise.resolve({ etat: 'envoye', donnees: { id: 90, reference: 'CF-0090', lignes } }))
    const premier = monter()
    let c = await relire()
    await moi.clear(champ(c))
    await moi.type(champ(c), '11')
    /* Le serveur rend le brouillon une fois créé, avec ses prix. */
    const rendu = { id: 90, reference: 'CF-0090', statut: 'brouillon', fournisseur: groupe.fournisseur_id, lignes: lignes.map((l) => ({ ...l, prix_achat_unitaire: '620' })) }
    stockApi.getBonCommandeFournisseur.mockImplementation(() => Promise.resolve({ data: rendu }))
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page(etat.envoyer.mock.calls.length ? [rendu] : []))
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await screen.findByText('CF-0090')
    expect(champ(c).value).toBe('11')
    if (recharger) {
      premier.unmount(); document.body.innerHTML = ''
      propose(0) // le serveur retire le brouillon de sa proposition
      monter()
      c = await relire()
      await waitFor(() => expect(champ(c).value).toBe('11'))
    }
    await envoyerCourriel(moi, c)
    expect(appels(BONS)).toHaveLength(1)
    expect(appels(BONS)[0].corps.lignes[0].quantite).toBe(11)
    expect(appels(`${BONS}90/`)).toHaveLength(0)
    expect(appels('/90/envoyer-email/')).toHaveLength(1)
  })

  /* Un serveur à état : ce que les relectures suivantes rendent dépend de ce qui a été écrit. */
  const LIGNE = { id: 501, produit: article.produit_id, quantite: String(article.quantite), prix_achat_unitaire: '620' }
  const CABLE = { id: 502, produit: 77, produit_nom: 'Variateur', quantite: '3', prix_achat_unitaire: '100' }
  /* Le serveur retire les brouillons de la quantité proposée : ici `reste` pour le premier article. */
  const propose = (reste) => lectures.aujourdhui.mockResolvedValue({
    ...SERVI, a_commander: { ...SERVI.a_commander, fournisseurs: SERVI.a_commander.fournisseurs.map((g) => ({ ...g, articles: g.articles.map((a) => (a.produit_id === article.produit_id ? { ...a, quantite: reste } : a)) })) },
  })
  function serveurAvec(bon, reste = 0) {
    const sur = { bon }
    if (bon?.statut === 'brouillon') propose(reste)
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page(sur.bon ? [sur.bon] : []))
    stockApi.getBonCommandeFournisseur.mockImplementation(() => Promise.resolve({ data: sur.bon }))
    return sur
  }
  const brouillon = (lignes) => ({ id: 90, reference: 'CF-0090', statut: 'brouillon', fournisseur: groupe.fournisseur_id, fournisseur_nom: groupe.nom, lignes })

  it('B1 : une ligne du brouillon que la carte ne proposait pas se voit, compte dans le total et se retire', async () => {
    const moi = userEvent.setup()
    serveurAvec(brouillon([LIGNE, CABLE]))
    monter()
    const c = await relire()
    await waitFor(() => expect(champ(c, 'Variateur').value).toBe('3'))
    await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
    const panneau = within(screen.getByRole('region', { name: `Commande pour ${groupe.nom}` }))
    expect(panneau.getByText(/variateur/i)).toBeTruthy()
    expect(panneau.getByText(/^3\s400/, { selector: 'strong' })).toBeTruthy()
    await moi.click(panneau.getByRole('button', { name: 'Fermer' }))
    await moi.clear(champ(c, 'Variateur'))
    await moi.type(champ(c, 'Variateur'), '0')
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(appels(`${BONS}90/`)).toHaveLength(1))
    expect(appels(`${BONS}90/`)[0].corps.lignes.map((l) => l.id)).toEqual([501])
  })

  it('B1 : une ligne ajoutée ailleurs juste avant l’envoi arrête le départ et se montre', async () => {
    const moi = userEvent.setup()
    const sur = serveurAvec(brouillon([LIGNE]))
    monter()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    sur.bon = brouillon([LIGNE, CABLE])
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    expect((await screen.findByRole('alert')).textContent).toContain('relisez les lignes et le total')
    expect(appels('envoyer-email/')).toHaveLength(0)
    const panneau = within(screen.getByRole('region', { name: `Commande pour ${groupe.nom}` }))
    expect(panneau.getByText(/variateur/i)).toBeTruthy()
    await moi.click(panneau.getByRole('button', { name: 'Réessayer' }))
    await screen.findByText(/Envoyée à/)
    expect(appels('envoyer-email/')).toHaveLength(1)
  })

  const perdue = (apres) => vi.fn((g) => {
    if (g.url.endsWith('envoyer-email/')) { apres(); return Promise.reject(new Error('Network Error')) }
    return Promise.resolve({ etat: 'envoye', donnees: brouillon([LIGNE]) })
  })
  /* Le bon créé se relit ; l'envoi, lui, reste sans réponse. */
  const perdu = (sur, statut) => {
    const mock = perdue(() => { sur.bon = { ...brouillon([LIGNE]), statut } })
    return vi.fn((g) => { if (g.url.endsWith(BONS)) sur.bon = brouillon([LIGNE]); return mock(g) })
  }

  it('B2 : réponse perdue, le serveur dit envoyée : jamais « Pas partie », pas de second envoi ni de second bon', async () => {
    const moi = userEvent.setup()
    const sur = serveurAvec(null)
    etat.envoyer = perdu(sur, 'envoye')
    monter(`/stock/achats?articles=${article.produit_id}:${article.quantite}`)
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    expect(await screen.findByText(/le serveur marque le bon CF-0090 envoyé/)).toBeTruthy()
    expect(screen.queryByText(/Pas partie/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Réessayer|Renvoyer/ })).toBeNull()
    expect(appels('envoyer-email/')).toHaveLength(1)
    await waitFor(() => expect(ou()).toBe(''))
  })

  it('B2 : réponse perdue, bon encore en brouillon : on ne sait pas, et renvoyer se demande : accord, `renvoyer` et clé neuve', async () => {
    const moi = userEvent.setup()
    const sur = serveurAvec(null)
    etat.envoyer = perdu(sur, 'brouillon')
    monter()
    const c = await relire()
    await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    expect((await screen.findByRole('alert')).textContent).toContain('On ne sait pas si le courriel est parti. Le serveur montre le bon CF-0090 encore en brouillon.')
    expect(screen.queryByText(/Pas partie/)).toBeNull()
    await moi.click(screen.getByRole('button', { name: 'Fermer' }))
    await moi.click(c.getByRole('button', { name: /Relire et envoyer/ }))
    expect(screen.queryByRole('button', { name: 'Envoyer par courriel' })).toBeNull()
    await moi.click(screen.getByRole('button', { name: 'Renvoyer quand même' }))
    expect(appels('envoyer-email/')).toHaveLength(1)
    await moi.click(screen.getByRole('button', { name: 'Oui, renvoyer' }))
    await waitFor(() => expect(appels('envoyer-email/')).toHaveLength(2))
    expect(appels('envoyer-email/')[1].corps).toEqual(envois.envoyer_email.corps)
    expect(appels('envoyer-email/')[0].cle).not.toBe(appels('envoyer-email/')[1].cle)
    expect(appels(BONS)).toHaveLength(1)
  })

  it('B3 : rien n’est gardé dans le navigateur ; un autre compte ne voit aucun brouillon', async () => {
    const moi = userEvent.setup()
    const premier = monter()
    await moi.click((await relire()).getByRole('button', { name: 'Garder en brouillon' }))
    await screen.findByText('CF-0090')
    expect(localStorage.length).toBe(0)
    premier.unmount(); document.body.innerHTML = ''
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => Promise.reject(PANNE))
    monter()
    await relire()
    expect(screen.queryByText('CF-0090')).toBeNull()
  })

  it('autre navigateur : le brouillon ouvert du fournisseur est repris, pas doublé', async () => {
    const moi = userEvent.setup()
    serveurAvec(brouillon([{ ...LIGNE, quantite: '11' }]))
    monter(`/stock/achats?articles=${article.produit_id}:5`)
    const c = await relire()
    await waitFor(() => expect(champ(c).value).toBe('11'))
    expect(screen.getByText('CF-0090')).toBeTruthy()
    await envoyerCourriel(moi, c)
    expect(appels(BONS)).toHaveLength(0)
    expect(appels(`${BONS}90/`)).toHaveLength(0)
    expect(appels('/90/envoyer-email/')).toHaveLength(1)
  })

  it('création sans réponse puis quantité changée : un seul brouillon', async () => {
    const moi = userEvent.setup()
    const sur = serveurAvec(null)
    etat.envoyer = vi.fn((g) => {
      if (g.url.endsWith(BONS)) { sur.bon = brouillon([{ ...LIGNE, quantite: String(g.corps.lignes[0].quantite) }]); return Promise.reject(new Error('Network Error')) }
      return Promise.resolve({ etat: 'envoye', donnees: sur.bon })
    })
    monter()
    const c = await relire()
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await c.findByRole('alert')
    /* La liste relue montre le brouillon que le serveur a bien créé. */
    expect(await screen.findByRole('link', { name: 'CF-0090' })).toBeTruthy()
    await moi.clear(champ(c))
    await moi.type(champ(c), '11')
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(appels(`${BONS}90/`)).toHaveLength(1))
    expect(appels(`${BONS}90/`)[0].corps.lignes[0]).toMatchObject({ id: 501, quantite: 11 })
    expect(appels(BONS)).toHaveLength(1)
  })

  it('B2 : un bon envoyé porte déjà l’article : pas de second bon sans le dire', async () => {
    const moi = userEvent.setup()
    serveurAvec({ ...brouillon([LIGNE]), statut: 'envoye' })
    monter()
    const c = within((await within(await screen.findByRole('region', { name: 'À commander' })).findByRole('heading', { level: 3, name: groupe.nom })).closest('article'))
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    expect((await c.findByRole('alert')).textContent).toContain('CF-0090, envoyé et pas encore reçu')
    expect(appels(BONS)).toHaveLength(0)
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(appels(BONS)).toHaveLength(1))
  })
})

describe('Stock L5 — Achats : brouillon ouvert et quantité encore proposée', () => {
  const autre = { id: 601, produit: 77, produit_nom: 'Variateur', quantite: '3', prix_achat_unitaire: '100' }
  const meme = { id: 602, produit: article.produit_id, quantite: '2', prix_achat_unitaire: '620' }
  function avecBon(ligne, sert = SERVI) {
    const bon = { id: 80, reference: 'CF-0080', statut: 'brouillon', fournisseur: groupe.fournisseur_id, fournisseur_nom: groupe.nom, lignes: [ligne] }
    lectures.aujourdhui.mockResolvedValue(sert)
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([bon]))
    stockApi.getBonCommandeFournisseur.mockImplementation(() => Promise.resolve({ data: bon }))
  }
  const servi = (q) => ({ ...SERVI, a_commander: { fournisseurs: [{ ...groupe, articles: [{ ...article, quantite: q }] }] } })
  const champ = (c) => c.getByLabelText(`Quantité à commander : ${article.nom}`, { selector: 'input' })

  it('B4 : brouillon d’un autre article : la quantité servie reste', async () => {
    avecBon(autre, servi(5))
    monter()
    const c = await relire()
    await waitFor(() => expect(c.getByLabelText('Quantité à commander : Variateur', { selector: 'input' }).value).toBe('3'))
    expect(champ(c).value).toBe('5')
  })

  it('e : même article avec reste : la quantité du brouillon, le manque dit, ajouté d’un geste', async () => {
    const moi = userEvent.setup()
    avecBon(meme, servi(5))
    monter()
    const c = await relire()
    expect(await c.findByText('2 au brouillon, il en manque encore 5')).toBeTruthy()
    expect(champ(c).value).toBe('2')
    await moi.click(c.getByRole('button', { name: 'Ajouter 5' }))
    expect(champ(c).value).toBe('7')
    expect(c.getByText('2 déjà au brouillon, 5 en plus')).toBeTruthy()
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(etat.envoyer).toHaveBeenCalled())
    expect(etat.envoyer.mock.calls[0][0]).toMatchObject({ methode: 'patch', corps: { lignes: [{ id: 602, quantite: 7 }] } })
  })

  it('B4 : même article sans reste : ce que porte le brouillon', async () => {
    avecBon(meme, servi(0))
    monter()
    const c = await relire()
    await waitFor(() => expect(champ(c).value).toBe('2'))
    expect(c.getByText('2 déjà au brouillon')).toBeTruthy()
  })

  it('un fournisseur sans proposition garde la carte de son brouillon', async () => {
    avecBon({ ...meme, produit_nom: article.nom }, { ...SERVI, a_commander: { fournisseurs: [] } })
    monter()
    const c = await relire()
    await waitFor(() => expect(champ(c).value).toBe('2'))
  })

  it('lien avec une autre quantité que le brouillon : dit, et au choix', async () => {
    const moi = userEvent.setup()
    avecBon({ ...meme, quantite: '5' }, servi(0))
    monter(`/stock/achats?articles=${article.produit_id}:8`)
    const c = await relire()
    expect(await c.findByText('5 déjà au brouillon, 8 demandés')).toBeTruthy()
    expect(champ(c).value).toBe('5')
    await moi.click(c.getByRole('button', { name: 'Mettre 8' }))
    expect(champ(c).value).toBe('8')
    expect(c.queryByText(/demandés/)).toBeNull()
  })
})

describe('Stock L5 — Achats : le même article sur deux cartes', () => {
  const CASA = 'Électro Casa'
  const servi = (q) => ({ ...SERVI, a_commander: { fournisseurs: [{ ...groupe, articles: [{ ...article, quantite: q }] }] } })
  const champ = (c) => c.getByLabelText(`Quantité à commander : ${article.nom}`, { selector: 'input' })
  const laCarte = async (nom) => within((await within(await screen.findByRole('region', { name: 'À commander' })).findByRole('heading', { level: 3, name: nom })).closest('article'))
  async function deuxCartes(reste, auBrouillon, adresse) {
    const bon = {
      id: 80, reference: 'CF-0080', statut: 'brouillon', fournisseur: 999, fournisseur_nom: CASA,
      lignes: [{ id: 601, produit: article.produit_id, produit_nom: article.nom, quantite: String(auBrouillon), prix_achat_unitaire: '9700' }],
    }
    lectures.aujourdhui.mockResolvedValue(servi(reste))
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([bon]))
    stockApi.getBonCommandeFournisseur.mockImplementation(() => Promise.resolve({ data: bon }))
    monter(adresse)
    const casa = await laCarte(CASA)
    return { casa, atlas: await laCarte(groupe.nom) }
  }

  it('B5 : le brouillon d’un autre fournisseur ne change ni la quantité ni le prix, et le bon part tel quel', async () => {
    const moi = userEvent.setup()
    const { atlas, casa } = await deuxCartes(4, 2)
    await waitFor(() => expect(atlas.getByText('4 × 620 = 2 480 DH', { normalizer: (t) => t.replace(/\s+/g, ' ').trim() })).toBeTruthy())
    expect(champ(atlas).value).toBe('4')
    expect(champ(casa).value).toBe('2')
    expect(atlas.queryByText(/déjà au brouillon/)).toBeNull()
    await moi.click(atlas.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(etat.envoyer).toHaveBeenCalled())
    expect(etat.envoyer.mock.calls[0][0].corps).toMatchObject({ fournisseur: groupe.fournisseur_id, lignes: [{ quantite: 4, prix_achat_unitaire: 620 }] })
  })

  it('B5 : un brouillon plus gros que le reste chez l’autre fournisseur ne s’ajoute pas ici', async () => {
    const { atlas, casa } = await deuxCartes(1, 12)
    await waitFor(() => expect(champ(casa).value).toBe('12'))
    expect(champ(atlas).value).toBe('1')
  })

  it('B5 : le même article tapé sur deux cartes garde deux quantités', async () => {
    const moi = userEvent.setup()
    const { atlas, casa } = await deuxCartes(4, 2)
    await moi.clear(champ(atlas)); await moi.type(champ(atlas), '3')
    await moi.clear(champ(casa)); await moi.type(champ(casa), '7')
    expect(champ(atlas).value).toBe('3')
    await moi.click(casa.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(etat.envoyer).toHaveBeenCalled())
    expect(etat.envoyer.mock.calls[0][0].corps.lignes).toEqual([{ id: 601, produit: article.produit_id, quantite: 7 }])
    expect(champ(atlas).value).toBe('3')
  })

  it('B5 : la quantité d’un lien reste sur la carte qui propose, même après avoir gardé l’autre', async () => {
    const moi = userEvent.setup()
    const { atlas, casa } = await deuxCartes(4, 2, `/stock/achats?articles=${article.produit_id}:8`)
    await waitFor(() => expect(champ(atlas).value).toBe('8'))
    expect(champ(casa).value).toBe('2')
    await moi.click(casa.getByRole('button', { name: 'Garder en brouillon' }))
    await within(screen.getByRole('region', { name: 'À commander' })).findByText('CF-0080')
    await waitFor(() => expect(casa.getByRole('button', { name: 'Garder en brouillon' }).disabled).toBe(true))
    expect(ou()).toBe(`?articles=${article.produit_id}:8`)
    expect(champ(atlas).value).toBe('8')
  })
})

describe('Stock L5 — Achats : points d, e, f', () => {
  const CASA = 'Électro Casa'
  const champ = (c) => c.getByLabelText(`Quantité à commander : ${article.nom}`, { selector: 'input' })
  const region = async () => within(await screen.findByRole('region', { name: 'À commander' }))
  const laCarte = async (nom) => within((await (await region()).findByRole('heading', { level: 3, name: nom })).closest('article'))
  const casa = (q) => ({ ...groupe, fournisseur_id: 999, nom: CASA, articles: [{ ...article, quantite: q }] })
  const sert = (...groupesServis) => ({ ...SERVI, a_commander: { fournisseurs: groupesServis } })
  const atlas = (q) => ({ ...groupe, articles: [{ ...article, quantite: q }] })
  const bonChez = (fournisseur, nom, q) => ({
    id: 90, reference: 'CF-0090', statut: 'brouillon', fournisseur, fournisseur_nom: nom,
    lignes: [{ id: 501, produit: article.produit_id, produit_nom: article.nom, quantite: String(q), prix_achat_unitaire: '620' }],
  })
  function serveur(servi) {
    const sur = { bon: null, servi }
    lectures.aujourdhui.mockImplementation(() => Promise.resolve(sur.servi))
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page(sur.bon ? [sur.bon] : []))
    stockApi.getBonCommandeFournisseur.mockImplementation(() => Promise.resolve({ data: sur.bon }))
    return sur
  }

  it('e : baissé de 6 à 3, gardé, rechargé : 3 partent, le manque est dit', async () => {
    const moi = userEvent.setup()
    const sur = serveur(sert(atlas(6)))
    etat.envoyer = vi.fn((g) => {
      if (g.url.endsWith(BONS)) { sur.bon = bonChez(groupe.fournisseur_id, groupe.nom, g.corps.lignes[0].quantite); sur.servi = sert(atlas(3)) }
      return Promise.resolve({ etat: 'envoye', donnees: sur.bon })
    })
    const premier = monter()
    let c = await relire()
    await moi.clear(champ(c))
    await moi.type(champ(c), '3')
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    await screen.findByText('CF-0090')
    premier.unmount(); document.body.innerHTML = ''
    monter()
    c = await relire()
    expect(await c.findByText('3 au brouillon, il en manque encore 3')).toBeTruthy()
    expect(champ(c).value).toBe('3')
    expect(c.getByRole('button', { name: 'Ajouter 3' })).toBeTruthy()
    await envoyerCourriel(moi, c)
    expect(appels(BONS)).toHaveLength(1)
    expect(appels(`${BONS}90/`)).toHaveLength(0)
    expect(sur.bon.lignes[0].quantite).toBe('3')
  })

  it('d : le lien va à la carte qui a le brouillon ouvert, et le dit', async () => {
    const sur = serveur(sert(casa(6), atlas(6)))
    sur.bon = bonChez(groupe.fournisseur_id, groupe.nom, 2)
    monter(`/stock/achats?articles=${article.produit_id}:7`)
    const a = await laCarte(groupe.nom)
    expect(await a.findByText(`7 demandés, mis chez ${groupe.nom}`)).toBeTruthy()
    expect(a.getByRole('button', { name: 'Mettre 7' })).toBeTruthy()
    const autre = await laCarte(CASA)
    expect(champ(autre).value).toBe('6')
    expect(autre.queryByText(/mis chez/)).toBeNull()
  })

  it('d : sans brouillon, la première carte ; garder l’autre ne déplace pas le lien', async () => {
    const moi = userEvent.setup()
    const sur = serveur(sert(casa(6), atlas(6)))
    etat.envoyer = vi.fn(() => { sur.bon = bonChez(groupe.fournisseur_id, groupe.nom, 6); return Promise.resolve({ etat: 'envoye', donnees: sur.bon }) })
    monter(`/stock/achats?articles=${article.produit_id}:7`)
    const premiere = await laCarte(CASA)
    expect(await premiere.findByText(`7 demandés, mis chez ${CASA}`)).toBeTruthy()
    expect(champ(premiere).value).toBe('7')
    const autre = await laCarte(groupe.nom)
    await moi.click(autre.getByRole('button', { name: 'Garder en brouillon' }))
    await (await region()).findByText('CF-0090')
    await waitFor(() => expect(stockApi.getBonsCommandeFournisseur.mock.calls.length).toBeGreaterThan(1))
    expect(champ(premiere).value).toBe('7')
  })

  it('f : une quantité tapée dont la ligne disparaît se dit, sans rien envoyer pour elle', async () => {
    const moi = userEvent.setup()
    const sur = serveur(sert(casa(6), atlas(6)))
    etat.envoyer = vi.fn(() => {
      sur.bon = bonChez(999, CASA, 7); sur.servi = sert()
      return Promise.resolve({ etat: 'envoye', donnees: sur.bon })
    })
    monter()
    const a = await laCarte(groupe.nom)
    await moi.clear(champ(a)); await moi.type(champ(a), '3')
    const c = await laCarte(CASA)
    await moi.clear(champ(c)); await moi.type(champ(c), '7')
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    expect(await screen.findByText(`3 × ${article.nom} tapé chez ${groupe.nom} : la ligne n’est plus à commander, rien n’est envoyé.`)).toBeTruthy()
    expect(etat.envoyer).toHaveBeenCalledTimes(1)
  })
})

const sansFournisseur = (plus) => ({ ...SERVI, a_commander: { ...SERVI.a_commander, fournisseurs: [], sans_fournisseur: [{ ...article, ...plus }] } })
const carteDe = async (nom) => within((await screen.findByRole('heading', { level: 3, name: nom })).closest('article'))

describe('Stock L5 — Achats : défauts vus au bureau', () => {
  it('B17 : « Choisir un fournisseur » reste un bouton, « unité » ne s’écrit pas, le nom entier est en title', async () => {
    lectures.aujourdhui.mockResolvedValue(sansFournisseur({ unite: 'unité', en_stock: 280, disponible: 280 }))
    monter()
    const c = await carteDe('Sans fournisseur')
    expect(c.getByRole('link', { name: 'Choisir un fournisseur' }).parentElement.className).toBe('st-achats__gestes')
    expect(c.queryByText('unité')).toBeNull()
    expect(c.getByText(article.nom).getAttribute('title')).toBe(article.nom)
  })
})

describe('Stock L5 — Achats : fournisseur habituel et prix absent', () => {
  it('B16 : servie « sans fournisseur », la ligne va chez le fournisseur habituel de la fiche, sans prix et sans 0', async () => {
    lectures.aujourdhui.mockResolvedValue(sansFournisseur())
    lectures.produit.mockResolvedValue({ prix_achat: null, fournisseur: 7, fournisseur_nom: 'SunPro Maroc' })
    monter()
    const c = await carteDe('SunPro Maroc')
    expect(screen.queryByRole('heading', { name: 'Sans fournisseur' })).toBeNull()
    expect(c.queryByRole('link', { name: 'Choisir un fournisseur' })).toBeNull()
    expect(c.getAllByText('prix à renseigner')).toHaveLength(2)
    expect(c.queryByText(/DH/)).toBeNull()
    expect(c.getByRole('button', { name: /Relire et envoyer/ }).disabled).toBe(false)
  })
})

describe('Stock L5 — Achats : les mots', () => {
  it('B21 : le bouton doré dit l’article en entier ; le démarrage ne se dit pas au-dessus de propositions', async () => {
    const sansNomCourt = { ...groupe, articles: [{ ...article, nom_court: '' }] }
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, a_commander: { ...SERVI.a_commander, fournisseurs: [sansNomCourt] }, comptage_initial: { fini: false, comptes: 0, total: 13 } })
    monter()
    const c = await carte()
    expect(c.getByRole('button', { name: `Relire et envoyer : ${article.quantite} onduleurs réseau Huawei 6 kW` })).toBeTruthy()
    expect(screen.queryByText(/comptés sur/)).toBeNull()
  })

  it('B21 : réponse perdue sur « Garder en brouillon » : on ne sait pas, et les bons se relisent', async () => {
    const moi = userEvent.setup()
    etat.envoyer = vi.fn(() => Promise.reject({ message: 'Network Error' }))
    monter()
    const c = await relire()
    const avant = stockApi.getBonsCommandeFournisseur.mock.calls.length
    await moi.click(c.getByRole('button', { name: 'Garder en brouillon' }))
    expect((await screen.findByRole('alert')).textContent).toContain('On ne sait pas s’il est gardé'.replace('’', "'"))
    expect(screen.queryByText(/pas gardé/)).toBeNull()
    await waitFor(() => expect(stockApi.getBonsCommandeFournisseur.mock.calls.length).toBeGreaterThan(avant + 1))
  })
})

describe('Stock L5 — Achats : la relance', () => {
  it('B19 : après WhatsApp, « L’avez-vous envoyé ? » ; oui appelle la confirmation d’envoi', async () => {
    const moi = userEvent.setup()
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([{ ...BON, nb_relances: 2 }]))
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, en_retard: [{ bon_commande_id: 28, jours_de_retard: 3 }] })
    monter()
    expect(await screen.findByText(/relancée 2 fois/)).toBeTruthy()
    await moi.click(await screen.findByRole('button', { name: 'Relancer' }))
    expect(appels('confirmer-envoi/')).toHaveLength(0)
    await moi.click(await screen.findByRole('button', { name: 'Oui, envoyée' }))
    expect(appels('confirmer-envoi/')[0]).toMatchObject({ corps: { canal: 'whatsapp' }, gardable: false })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Oui, envoyée' })).toBeNull())
  })
})

/* Le câble de l'échantillon : fournisseur habituel connu par sa fiche, sans tarif. */
const cable = SERVI.a_commander.sans_fournisseur[0]
const sansTarif = () => lectures.produit.mockImplementation((id) => Promise.resolve(id === cable.produit_id ? { prix_achat: null, fournisseur: groupe.fournisseur_id } : { prix_achat: '620' }))

describe('Stock L5 — Achats : pas cette fois, conditionnement, total partiel', () => {
  it('dit « au moins … » sans compter le prix absent, et la phrase servie du conditionnement ; jamais « 0 DH »', async () => {
    const moi = userEvent.setup()
    sansTarif()
    monter()
    const c = await relire()
    expect(c.getByText(cable.arrondi)).toBeTruthy()
    expect(c.getByText('Total').parentElement.textContent).toBe(`Totalau moins ${montant(620 * article.quantite)} DH`)
    for (const nom of [article.nom, cable.nom]) {
      const q = c.getByRole('textbox', { name: `Quantité à commander : ${nom}` })
      await moi.clear(q); await moi.type(q, '0')
    }
    expect(c.queryByText('Total')).toBeNull()
  })

  it('« Pas cette fois » part vers le serveur, la ligne écartée se voit et se défait', async () => {
    const moi = userEvent.setup()
    sansTarif()
    monter()
    const c = await relire()
    const avant = lectures.aujourdhui.mock.calls.length
    await moi.click(c.getByRole('button', { name: `Pas cette fois : ${cable.nom}` }))
    const parti = etat.envoyer.mock.calls[0][0]
    expect(parti).toMatchObject({ url: adresses.pasCetteFois(pasCetteFois.exemple.produit_id), gardable: false })
    expect(parti.corps).toBeUndefined()
    await waitFor(() => expect(lectures.aujourdhui.mock.calls.length).toBeGreaterThan(avant))
    const ecartee = SERVI.a_commander.ecartees[0]
    await moi.click(screen.getByRole('button', { name: `Annuler : ${ecartee.nom}` }))
    expect(etat.envoyer.mock.calls[1][0]).toMatchObject({ methode: 'delete', url: adresses.pasCetteFois(ecartee.produit_id) })
  })

  it('un refus du serveur se dit en clair', async () => {
    const moi = userEvent.setup()
    etat.envoyer = vi.fn(() => Promise.reject({ response: { status: 409, data: { detail: 'Aucune proposition en cours.' } } }))
    monter()
    const c = await relire()
    await moi.click(c.getByRole('button', { name: `Pas cette fois : ${article.nom}` }))
    expect((await screen.findByRole('alert')).textContent).toContain('Aucune proposition en cours.')
  })
})

describe('Stock L5 — Achats : ce que le serveur sait de l’envoi et de la relance', () => {
  const servi = envois.exemple
  const brouillonDouteux = () => ({
    id: 90, reference: 'CF-0090', statut: 'brouillon', fournisseur: groupe.fournisseur_id, fournisseur_nom: groupe.nom,
    envoi: envois.envoyer_email.reponse_409.derniere_tentative, derniere_relance: null, etat_affiche: 'brouillon',
    lignes: groupe.articles.map((a, i) => ({ id: 501 + i, produit: a.produit_id, quantite: String(a.quantite), prix_achat_unitaire: '620' })),
  })
  const enRetard = (plus) => {
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([{ ...BON, fournisseur: groupe.fournisseur_id, ...servi, ...plus }]))
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, en_retard: [{ bon_commande_id: 28, jours_de_retard: 3 }] })
  }

  it('après rechargement, le doute se dit sur la page et renvoyer demande un accord', async () => {
    const moi = userEvent.setup()
    const bon = brouillonDouteux()
    stockApi.getBonsCommandeFournisseur.mockImplementation(() => page([bon]))
    stockApi.getBonCommandeFournisseur.mockResolvedValue({ data: bon })
    monter()
    expect(await screen.findByText(/on ne sait pas si le courriel est parti .*par Reda/)).toBeTruthy()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    expect(screen.queryByRole('button', { name: 'Envoyer par courriel' })).toBeNull()
    await moi.click(screen.getByRole('button', { name: 'Renvoyer quand même' }))
    await moi.click(screen.getByRole('button', { name: 'Oui, renvoyer' }))
    await waitFor(() => expect(appels('envoyer-email/')).toHaveLength(1))
    expect(appels('envoyer-email/')[0].corps).toEqual({ renvoyer: true })
  })

  it('409 « envoi_inconnu » : la phrase du serveur, pas « Pas partie »', async () => {
    const moi = userEvent.setup()
    const refus = envois.envoyer_email.reponse_409
    const sur = serveur()
    etat.envoyer = vi.fn((g) => (g.url.endsWith('envoyer-email/') ? Promise.reject({ response: { status: 409, data: refus } }) : sur(g)))
    monter()
    await moi.click((await relire()).getByRole('button', { name: /Relire et envoyer/ }))
    await moi.click(screen.getByRole('button', { name: 'Envoyer par courriel' }))
    expect((await screen.findByRole('alert')).textContent).toBe(refus.detail)
    expect(screen.getByRole('button', { name: 'Renvoyer quand même' })).toBeTruthy()
  })

  it('l’histoire d’une commande dit l’envoi et la dernière relance servis', async () => {
    enRetard()
    monter()
    expect(await screen.findByText(/Envoyée dimanche 20.* par courriel, par Reda .*dernière relance jeudi 24.* par WhatsApp/)).toBeTruthy()
  })

  it('relancer par WhatsApp : `relance: true`, puis la confirmation', async () => {
    const moi = userEvent.setup()
    enRetard()
    monter()
    await moi.click(await screen.findByRole('button', { name: 'Relancer' }))
    await moi.click(screen.getByRole('button', { name: 'Par WhatsApp' }))
    expect(appels('whatsapp/')[0].corps).toEqual(envoiFournisseur.relance.corps)
    await moi.click(await screen.findByRole('button', { name: 'Oui, envoyée' }))
    expect(appels('confirmer-envoi/')[0].corps).toEqual({ canal: 'whatsapp' })
  })

  it('relancer par courriel : `relance: true`, sans seconde confirmation (le serveur la compte à l’envoi)', async () => {
    const moi = userEvent.setup()
    enRetard()
    monter()
    await moi.click(await screen.findByRole('button', { name: 'Relancer' }))
    await moi.click(screen.getByRole('button', { name: 'Par courriel' }))
    expect(appels('envoyer-email/')[0]).toMatchObject({ corps: { relance: true }, gardable: false })
    expect(await screen.findByText('Relance envoyée par courriel.')).toBeTruthy()
    expect(appels('confirmer-envoi/')).toHaveLength(0)
  })

  it('relance : un 409 se dit en clair ; au sort inconnu, renvoyer demande un accord', async () => {
    const moi = userEvent.setup()
    enRetard()
    const refus = envois.envoyer_email.reponse_409
    etat.envoyer = vi.fn((g) => (g.corps.renvoyer ? Promise.resolve({ etat: 'envoye', donnees: {} }) : Promise.reject({ response: { status: 409, data: refus } })))
    monter()
    await moi.click(await screen.findByRole('button', { name: 'Relancer' }))
    await moi.click(screen.getByRole('button', { name: 'Par courriel' }))
    expect((await screen.findByRole('alert')).textContent).toContain(refus.detail)
    await moi.click(screen.getByRole('button', { name: 'Renvoyer quand même' }))
    await waitFor(() => expect(appels('envoyer-email/')).toHaveLength(2))
    expect(appels('envoyer-email/')[1].corps).toEqual({ relance: true, renvoyer: true })
    expect(appels('envoyer-email/')[1].cle).not.toBe(appels('envoyer-email/')[0].cle)
  })
})
