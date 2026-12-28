/* global process */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import gestes from '../../../../../backend/django_core/apps/stock/contract_samples/gestes_stock.json'
import { bonDePose, exporterJournal, lectures } from '../commun/api'
import { ajouter, article, charge, deux, monter, preparer } from '../../../test/mouvementsStockHarness'
import { envoyer, garder, publier } from '../../../test/mouvementsStockMocks'

vi.mock('../../pwa/BarcodeScanner', async () => (await import('../../../test/mouvementsStockMocks')).scanner)
vi.mock('../../../api/stockApi', async () => (await import('../../../test/mouvementsStockMocks')).stockApi)
vi.mock('../commun/useEnvois', async () => (await import('../../../test/mouvementsStockMocks')).envois)
vi.mock('../commun/api', async (original) => (await import('../../../test/mouvementsStockMocks')).api(original))

beforeEach(preparer)

describe('Mouvements', () => {
  it('affiche le journal et la liste à charger telle que servie', async () => {
    monter('/stock/mouvements?geste=charger&chantier=41')
    const table = await screen.findByRole('table', { name: 'Mouvements' })
    const premiere = exempleContrat('stock', 'journal_stock').results[0]
    await waitFor(() => expect(table.textContent).toContain(premiere.articles[0].nom))
    expect(await screen.findByText(`${charge.installation.nom}, ${charge.installation.ville}`)).toBeTruthy()
    expect(screen.getByLabelText(`Quantité de ${charge.lignes[0].nom}`).value).toBe(String(charge.lignes[0].quantite))
    expect(lectures.aCharger).toHaveBeenCalledWith(41)
  })

  it('envoie le chargement avec les lignes et la camionnette servies', async () => {
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(bouton.disabled).toBe(false))
    fireEvent.click(bouton)
    await waitFor(() => expect(envoyer).toHaveBeenCalled())
    const { url, corps } = envoyer.mock.calls[0][0]
    expect(url).toBe('/stock/gestes/charger/')
    expect(corps.destination).toBe(charge.camionnette.id)
    expect(corps.installation).toBe(41)
    expect(corps.lignes.map((l) => l.produit)).toEqual(charge.lignes.map((l) => l.produit_id))
    expect(corps.company).toBeUndefined()
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('propose de charger quand même après un dépassement, avec la même clé', async () => {
    envoyer.mockRejectedValueOnce({ response: { data: { code: 'depassement', lignes: [{ produit_id: 5, message: 'Plus que le dépôt.' }] } } })
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(bouton.disabled).toBe(false))
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Charger quand même' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    expect(envoyer.mock.calls[1][0].corps.accepter_depassement).toBe(true)
    expect(envoyer.mock.calls[1][0].cle).toBe(envoyer.mock.calls[0][0].cle)
  })

  it('dit que le journal n’est pas arrivé et permet de réessayer', async () => {
    lectures.journal.mockRejectedValue(new Error('x'))
    monter('/stock/mouvements')
    expect(await screen.findByText('Les mouvements ne sont pas arrivés.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('une pose offre son bon, ouvert dans un onglet ; un refus se dit en clair', async () => {
    const [modele] = exempleContrat('stock', 'journal_stock').results
    const pose = { ...modele, cle: 'mouvement-900', genre: 'pose', date: '2026-12-26T17:20:00+01:00', annulee_par: null, annule_ligne: null }
    lectures.journal.mockResolvedValue({ count: 1, next: null, previous: null, results: [pose] })
    const onglet = { closed: false, close: vi.fn(), document: {} }
    vi.spyOn(window, 'open').mockReturnValue(onglet)
    URL.createObjectURL = vi.fn(() => 'blob:bon')
    URL.revokeObjectURL = vi.fn()
    bonDePose.mockResolvedValueOnce({ data: new Blob(['%PDF']) })
    monter('/stock/mouvements', [])
    const bouton = await screen.findByRole('button', { name: 'Voir le bon de pose' })
    fireEvent.click(bouton)
    await waitFor(() => expect(onglet.location).toBe('blob:bon'))
    expect(bonDePose).toHaveBeenCalledWith(pose.installation.id, '2026-12-26')
    bonDePose.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Aucune pose enregistrée ce jour-là pour ce chantier.' } } })
    fireEvent.click(bouton)
    expect(await screen.findByText('Aucune pose enregistrée ce jour-là pour ce chantier.')).toBeTruthy()
    expect(onglet.close).toHaveBeenCalled()
  })

  it('sans droit : pas de panneau, export grisé ; section nulle : ni zéro ni erreur', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...exempleContrat('stock', 'aujourdhui_stock'), a_charger: null, livraisons: null })
    monter('/stock/mouvements?geste=charger', [])
    await screen.findByRole('table', { name: 'Mouvements' })
    expect(screen.queryByRole('region', { name: 'Charger une camionnette' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Exporter' }).disabled).toBe(true)
  })
})

const depasse = (id) => ({ response: { data: { code: 'depassement', lignes: [{ produit_id: id, message: `Trop pour ${id}.` }] } } })
const entree = async () => {
  deux()
  monter('/stock/mouvements?geste=recevoir')
  await screen.findByRole('heading', { name: 'Entrée sans commande' })
  fireEvent.change(screen.getByLabelText('Raison (obligatoire)'), { target: { value: 'don' } })
  for (const id of [1, 2, 3]) await ajouter(id)
  return screen.getByRole('button', { name: 'Entrer 3 articles' })
}

describe('Mouvements — verdict', () => {
  it('2e ligne refusée, second appui : la 1re ne repart pas, chaque ligne garde sa clé', async () => {
    const bouton = await entree()
    envoyer.mockResolvedValueOnce({ etat: 'envoye' }).mockRejectedValueOnce({ response: { data: { detail: 'Refusé.' } } })
    fireEvent.click(bouton)
    await screen.findByText('Refusé.')
    expect(screen.queryByLabelText('Quantité de Câble A')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Entrer 2 articles' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(4))
    const envois = envoyer.mock.calls.map(([e]) => e)
    expect(envois.map((e) => e.corps.produit)).toEqual([1, 2, 2, 3])
    expect(envois[2].cle).toBe(envois[1].cle)
    expect(new Set([envois[0].cle, envois[1].cle, envois[3].cle]).size).toBe(3)
    expect(await screen.findByText('Entrée · 3 articles')).toBeTruthy()
  })

  it('« quand même » ne couvre que la ligne montrée : la suivante se remontre', async () => {
    const bouton = await entree()
    envoyer.mockRejectedValueOnce(depasse(1)).mockResolvedValueOnce({ etat: 'envoye' }).mockRejectedValueOnce(depasse(2))
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Entrer quand même' }))
    await screen.findByText('Trop pour 2.')
    expect(envoyer.mock.calls.map(([e]) => Boolean(e.corps.accepter_depassement))).toEqual([false, true, false])
  })

  it('sort plusieurs articles en un seul envoi, sans le chantier caché de l’adresse, avec une clé stable', async () => {
    deux()
    envoyer.mockRejectedValueOnce(depasse(1))
    monter('/stock/mouvements?geste=sortir&chantier=999')
    await ajouter(1)
    await ajouter(2)
    fireEvent.click(screen.getByRole('button', { name: 'Sortir 2 articles' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sortir quand même' }))
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    const [a, b] = envoyer.mock.calls.map(([e]) => e)
    expect(a.url).toBe('/stock/gestes/sortir/')
    expect(a.corps.installation).toBeNull()
    expect(a.corps.note).toBe('Dépannage')
    expect(a.corps.lignes).toEqual([{ produit: 1, quantite: 1 }, { produit: 2, quantite: 1 }])
    expect(b.cle).toBe(a.cle)
  })

  it('un geste gardé se dit en attente d’envoi, sans « Annuler » sur le panneau', async () => {
    deux()
    garder()
    monter('/stock/mouvements?geste=sortir')
    await ajouter(1)
    fireEvent.click(screen.getByRole('button', { name: 'Sortir 1 article' }))
    const bandeau = await screen.findByRole('status')
    expect(bandeau.textContent).toContain('En attente d\'envoi')
    expect(bandeau.textContent).not.toContain('Annuler')
  })

  it('sans stock_magasin : aucune ligne du journal ne propose « Annuler »', async () => {
    monter('/stock/mouvements', ['stock_mouvement'])
    await waitFor(() => expect(screen.getByRole('table', { name: 'Mouvements' }).textContent).toContain('Panneau'))
    expect(screen.queryByRole('button', { name: /^Annuler/ })).toBeNull()
  })

  it('« Annuler » garde la même clé après un refus', async () => {
    envoyer.mockRejectedValue({ response: { data: { detail: 'Non.' } } })
    monter('/stock/mouvements')
    const [bouton] = await screen.findAllByRole('button', { name: /^Annuler/ })
    fireEvent.click(bouton)
    await screen.findByText('Impossible : Non.')
    fireEvent.click(bouton)
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    expect(envoyer.mock.calls[0][0].cle).toBeTruthy()
    expect(envoyer.mock.calls[1][0].cle).toBe(envoyer.mock.calls[0][0].cle)
  })

  it('la casse refuse 1,5 sans rien envoyer et dit le stock du lieu choisi', async () => {
    lectures.lieux.mockResolvedValue([{ id: 7, nom: 'Camionnette Karim' }])
    lectures.produits.mockResolvedValue({ results: [article(1, 'Câble A', {
      stock_par_emplacement: [{ emplacement_id: 1, is_principal: true, quantite: 4 }, { emplacement_id: 7, quantite: 2 }],
    })] })
    monter('/stock/mouvements?geste=casse&article=1')
    await waitFor(() => expect(screen.getByText('4 au dépôt aujourd\'hui.')).toBeTruthy())
    fireEvent.change(screen.getByLabelText('Lieu'), { target: { value: '7' } })
    expect(screen.getByText(/^2 à .*Karim aujourd'hui\.$/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Quantité'), { target: { value: '1,5' } })
    expect(screen.getByRole('button', { name: 'Déclarer la casse' }).disabled).toBe(true)
  })

  it('une section non servie ou en panne ne dit jamais « aucun »', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...exempleContrat('stock', 'aujourdhui_stock'), a_charger: null, livraisons: null })
    lectures.produits.mockRejectedValue(new Error('x'))
    monter('/stock/mouvements?geste=charger')
    expect(await screen.findByText('Les chantiers à charger ne sont pas disponibles')).toBeTruthy()
    expect(screen.queryByText(/^Aucun chantier/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Recevoir' }))
    expect(await screen.findByText('Les livraisons attendues ne sont pas disponibles.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Réessayer' }).length).toBeGreaterThan(0)
  })

  it('exporte le journal avec tous les filtres affichés', async () => {
    exporterJournal.mockResolvedValue({ status: 202 })
    monter('/stock/mouvements?produit=1')
    fireEvent.click(await screen.findByRole('button', { name: 'Exporter' }))
    await waitFor(() => expect(exporterJournal).toHaveBeenCalled())
    expect(exporterJournal.mock.calls[0][0]).toMatchObject({ produit: '1' })
    expect(exporterJournal.mock.calls[0][0].date_min).toBeTruthy()
  })

  it('suit les pages du catalogue et met l’unité (pas son identifiant) sur la ligne ajoutée', async () => {
    lectures.produits.mockImplementation(({ page }) => Promise.resolve(page === 1
      ? { results: [article(1, 'Câble A')], next: 'x' } : { results: [article(2, 'Câble B')], next: null }))
    monter('/stock/mouvements?geste=sortir')
    await ajouter(2)
    expect(screen.getByLabelText('Quantité de Câble B').closest('label').textContent).toBe('m')
  })

  it('un scan qui n’est pas un article le dit ; le retour propose « Annuler »', async () => {
    deux()
    lectures.aRendre.mockResolvedValue([{ installation: { id: 37, nom: 'Usine' },
      lignes: [{ produit_id: 1, nom: 'Câble A', unite: 'm', a_rendre: 2, emplacement: { id: 7, nom: 'Camionnette' } }] }])
    monter('/stock/mouvements?geste=rendre&chantier=37')
    fireEvent.click(await screen.findByRole('button', { name: 'Rendre 1 article' }))
    const bandeau = await screen.findByRole('status')
    expect(bandeau.textContent).toContain('Annuler')
    fireEvent.click(screen.getByRole('button', { name: 'Sortir' }))
    fireEvent.click(screen.getByRole('button', { name: 'Scanner un article' }))
    fireEvent.click(await screen.findByRole('button', { name: 'lire' }))
    expect(await screen.findByText('Code X1 : ce n\'est pas un article.')).toBeTruthy()
  })

  it('« Commencé par » ne dit pas sur quel appareil : le serveur ne le sert pas', async () => {
    lectures.aCharger.mockResolvedValue({ ...charge, commence_par: 'Omar', articles_prets: 1, articles_total: 2 })
    monter('/stock/mouvements?geste=charger&chantier=41')
    const dit = await screen.findByText(/^Commencé par Omar/)
    expect(dit.textContent).toContain('Commencé par Omar : 1 prêt sur 2.')
    expect(dit.textContent).not.toContain('téléphone')
  })

  it('accorde « chargé » avec ce qui part', async () => {
    lectures.aCharger.mockResolvedValue({ ...charge, lignes: [{ ...charge.lignes[0], nom: 'Onduleur 6 kW', pret: false, quantite: 1 }] })
    monter('/stock/mouvements?geste=charger&chantier=41')
    expect(await screen.findByText(/marque aussi l'onduleur comme chargé\.$/)).toBeTruthy()
    envoyer.mockResolvedValue({ etat: 'envoye', donnees: { id: 5, lignes: [{}] } })
    fireEvent.click(screen.getByRole('button', { name: /^Charger 1 article/ }))
    expect((await screen.findByRole('status')).textContent).toContain('chargée · 1 article')
    expect(screen.getByRole('status').textContent).not.toContain('1 articles')
  })
})

/* Le journal avec un seul geste, aux articles donnés. */
const journalDe = (...articles) => {
  const j = exempleContrat('stock', 'journal_stock')
  const geste = j.results[0]
  lectures.journal.mockResolvedValue({ ...j, next: null, results: [{ ...geste, articles: articles.map((a) => ({ ...geste.articles[0], ...a })) }] })
}
const table = () => screen.getByRole('table', { name: 'Mouvements' })

describe('Mouvements — défauts vus contre un vrai serveur', () => {
  it('un geste de plusieurs articles grandit avec ses lignes et accorde chaque nom', async () => {
    journalDe({ produit_id: 1, nom: 'Panneau Jinko 710 Wc', nom_court: '', quantite: 1 },
      { produit_id: 2, nom: 'Connecteur MC4', nom_court: '', quantite: 40 })
    monter('/stock/mouvements')
    await waitFor(() => expect(table().textContent).toContain('40 connecteurs'))
    expect(table().textContent).toContain('1 panneau')
    const css = readFileSync(resolve(process.cwd(), 'src/styles/stock/84-mouvements-l5.css'), 'utf8')
    expect(css).toMatch(/\.mv-ligne\.mv-ligne--multi \{ height: auto; min-height: 44px; \}/)
    expect(table().querySelector('.mv-ligne--multi')).toBeTruthy()
  })

  it('« En tout après » négatif se lit « 0, il en manque 3 », jamais 3', async () => {
    journalDe({ en_tout: -3, unite: 'u' })
    monter('/stock/mouvements')
    await waitFor(() => expect(table().textContent).toContain('0, il en manque 3'))
  })

  it('« Mettre N » propose le disponible, puis le chiffre du serveur, avec un seul refus', async () => {
    lectures.produits.mockResolvedValue({ results: [article(1, 'Câble A', { quantite_disponible: 2 })] })
    envoyer.mockRejectedValue({ response: { data: { code: 'depassement', lignes: [{ produit_id: 1, disponible: 1, message: 'Trop.' }] } } })
    monter('/stock/mouvements?geste=sortir')
    await ajouter(1)
    fireEvent.change(screen.getByLabelText('Quantité de Câble A'), { target: { value: '3' } })
    expect(screen.getByRole('button', { name: 'Mettre 2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sortir 1 article' }))
    await screen.findByText('Trop.')
    expect(screen.getByRole('button', { name: 'Mettre 1' })).toBeTruthy()
    expect(screen.queryByText(/Il n'y en a que/)).toBeNull()
  })

  it('au-delà du besoin : la phrase du serveur, « Mettre 0 » (ce qui reste à prendre) et « quand même »', async () => {
    const refus = gestes.exemple_409_depassement_du_besoin
    const ligne = refus.lignes[0]
    lectures.produits.mockResolvedValue({ results: [article(ligne.produit_id, 'Onduleur', { quantite_disponible: ligne.au_lieu })] })
    envoyer.mockRejectedValue({ response: { status: 409, data: refus } })
    monter('/stock/mouvements?geste=sortir')
    await ajouter(ligne.produit_id)
    fireEvent.click(screen.getByRole('button', { name: 'Sortir 1 article' }))
    await screen.findByText(ligne.message)
    expect(screen.getByRole('button', { name: `Mettre ${ligne.disponible}` })).toBeTruthy()
    expect(screen.getByRole('button', { name: /quand même$/ })).toBeTruthy()
  })

  it('Recevoir liste d’abord les commandes en retard, avec le retard', async () => {
    monter('/stock/mouvements?geste=recevoir')
    const liens = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/stock/recevoir?commande='))
    await waitFor(() => expect(liens()).toHaveLength(2))
    expect(liens()[0].textContent).toContain('Pompes du Sud')
    expect(liens()[0].textContent).toContain('4 jours de retard')
  })

  it('sans camionnette connue, le bouton le dit, on la choisit, « Remis à » garde la personne', async () => {
    lectures.aCharger.mockResolvedValue({ ...charge, camionnette: null, equipe: 'Youssef Technicien' })
    lectures.lieux.mockResolvedValue([{ id: 9, nom: 'Camionnette 2', est_camionnette: true }])
    monter('/stock/mouvements?geste=charger&chantier=41')
    expect((await screen.findByRole('button', { name: /choisissez la camionnette$/ })).disabled).toBe(true)
    await screen.findByRole('option', { name: 'Camionnette 2' })
    fireEvent.change(screen.getByLabelText('Camionnette'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: /^Charger 2 articles/ }))
    await waitFor(() => expect(envoyer).toHaveBeenCalled())
    expect(envoyer.mock.calls[0][0].corps).toMatchObject({ destination: 9, remis_a: 'Youssef Technicien' })
  })

  it('deux camionnettes possibles (camionnette_raison) : le bureau le dit', async () => {
    expect(Object.keys(charge)).toContain('camionnette_raison')
    lectures.aCharger.mockResolvedValue({ ...charge, camionnette: null, camionnette_raison: 'plusieurs' })
    monter('/stock/mouvements?geste=charger&chantier=41')
    expect(await screen.findByText('Deux camionnettes sont possibles : choisissez celle qui part.')).toBeInTheDocument()
  })

  it('avant toute pose, Rendre n’affirme rien sur les camionnettes', async () => {
    lectures.aRendre.mockResolvedValue([])
    monter('/stock/mouvements?geste=rendre')
    expect(await screen.findByText("Aucun retour attendu : aucune pose n'a commencé.")).toBeTruthy()
  })

  it('le lien « Tout l’historique » (`article=`) filtre le journal sur cet article', async () => {
    monter('/stock/mouvements?article=5')
    await waitFor(() => expect(lectures.journal).toHaveBeenCalledWith(expect.objectContaining({ produit: '5' })))
  })

  it('« unité » ne suit pas un nombre de pièces', async () => {
    lectures.produits.mockResolvedValue({ results: [article(1, 'Onduleur 6 kW', { unite_stock: 'unité' })] })
    monter('/stock/mouvements?geste=sortir')
    await ajouter(1)
    expect(screen.getByLabelText('Quantité de Onduleur 6 kW').closest('label').textContent).toBe('')
  })

  it('« Annulation en attente d’envoi. » disparaît quand elle est passée', async () => {
    garder()
    monter('/stock/mouvements')
    fireEvent.click((await screen.findAllByRole('button', { name: /^Annuler/ }))[0])
    expect(await screen.findByText("Annulation en attente d'envoi.")).toBeTruthy()
    act(() => publier([]))
    await waitFor(() => expect(screen.queryByText("Annulation en attente d'envoi.")).toBeNull())
  })
})

describe('Mouvements — un numéro refusé', () => {
  it('dit la phrase du serveur à côté de l’article désigné et montre le numéro fautif, sans rien perdre', async () => {
    const body = gestes.refus_de_numero.etat_409
    lectures.aCharger.mockResolvedValue({ ...charge, lignes: [{ ...charge.lignes[0], produit_id: body.produit, quantite: 2, numeros_serie: [body.numero] }] })
    envoyer.mockRejectedValueOnce({ response: { status: 409, data: body } })
    monter('/stock/mouvements?geste=charger&chantier=41')
    const b = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await waitFor(() => expect(b.disabled).toBe(false))
    fireEvent.click(b)
    const dit = await screen.findByText(body.detail)
    expect(dit.closest('li').textContent).toContain(charge.lignes[0].nom)
    expect(screen.getByText(body.numero, { selector: 'mark' })).toBeInTheDocument()
    expect(screen.getByLabelText(`Quantité de ${charge.lignes[0].nom}`).value).toBe('2')
  })
})
