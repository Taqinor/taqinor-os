import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../commun/api', async (importer) => {
  const vrai = await importer()
  return { ...vrai, lectures: { ...vrai.lectures, aujourdhui: vi.fn() }, ecrire: vi.fn() }
})
import { ecrire, lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import points from '../../../../../backend/django_core/apps/stock/contract_samples/points_a_verifier.json'
import Aujourdhui from './Aujourdhui'

const SERVI = echantillon.exemple
const POINT = points.exemple.results[0]

let sous
function monter(donnees = SERVI) {
  lectures.aujourdhui.mockResolvedValue(donnees)
  sous = document.body.appendChild(document.createElement('div'))
  return render(
    <MemoryRouter><ContexteStock.Provider value={{ placeSousTitre: sous }}><Aujourdhui /></ContexteStock.Provider></MemoryRouter>)
}
const carte = (nom) => screen.findByRole('region', { name: nom })

beforeEach(() => { vi.clearAllMocks(); document.body.innerHTML = '' })

describe("Aujourd'hui", () => {
  it('écrit les lignes, le calcul servi et l’heure des chiffres', async () => {
    monter()
    const urgences = await carte('À faire, par urgence')
    for (const r of SERVI.en_retard) expect(urgences).toHaveTextContent(r.fournisseur)
    for (const c of SERVI.a_charger) expect(urgences).toHaveTextContent(c.installation.nom)
    const commander = await carte('À commander')
    for (const f of SERVI.a_commander.fournisseurs) for (const a of f.articles) expect(commander).toHaveTextContent(a.raison)
    expect(sous).toHaveTextContent('chiffres de')
    const n = SERVI.a_commander.fournisseurs.length
    expect(within(commander).getByRole('link', { name: n > 1 ? `Relire les ${n} commandes` : 'Relire la commande' })).toHaveAttribute('href', '/stock/achats')
  })

  it('N5 : un disponible négatif se dit « 0, il en manque N », comme sur Produits', async () => {
    const a = { ...SERVI.a_commander.fournisseurs[0].articles[0], unite: 'u', disponible: -20, raison: '-20 disponible, seuil 3, 0 en route' }
    monter({ ...SERVI, a_commander: { ...SERVI.a_commander, total: 1, fournisseurs: [{ ...SERVI.a_commander.fournisseurs[0], articles: [a] }], sans_fournisseur: [], bas_mais_en_route: [] } })
    const commander = await carte('À commander')
    expect(commander).toHaveTextContent('0 disponible, il en manque 20, seuil 3, 0 en route')
    expect(commander).not.toHaveTextContent('-20')
  })

  it('des articles sans fournisseur servi : le nombre de commandes ne s’annonce pas', async () => {
    const c = SERVI.a_commander
    monter({ ...SERVI, a_commander: { ...c, sans_fournisseur: [{ ...c.fournisseurs[0].articles[0], produit_id: 9001 }] } })
    expect(within(await carte('À commander')).getByRole('link', { name: 'Relire les commandes' })).toBeInTheDocument()
  })

  it('mène au geste demandé', async () => {
    monter()
    await carte('À faire, par urgence')
    const [retard] = SERVI.en_retard
    expect(screen.getByRole('link', { name: 'Relancer' })).toHaveAttribute('href', `/stock/achats?commande=${retard.bon_commande_id}`)
  })

  it('règle un point avec le corps attendu et dit Enregistré', async () => {
    ecrire.mockResolvedValue({})
    monter({ ...SERVI, a_verifier: { total: 1, lignes: [{ ...POINT, type: 'sortie' }] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Régler' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enregistré')
    expect(ecrire).toHaveBeenCalledWith('post', `/stock/a-verifier/${POINT.id}/regler/`, { note: '', decision: null }, expect.any(String))
  })

  it('montre le refus du serveur sur la ligne', async () => {
    ecrire.mockRejectedValue({ response: { status: 409, data: { detail: 'Déjà réglé.' } } })
    monter({ ...SERVI, a_verifier: { total: 1, lignes: [{ ...POINT, type: 'sortie' }] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Régler' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Déjà réglé.')
  })

  it('propose Réessayer quand la lecture échoue', async () => {
    lectures.aujourdhui.mockRejectedValueOnce(new Error('panne')).mockResolvedValue(SERVI)
    render(<MemoryRouter><Aujourdhui /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(lectures.aujourdhui).toHaveBeenCalledTimes(2))
    expect(await carte('À faire, par urgence')).toBeInTheDocument()
  })

  it('sans droit : ni bouton ni carte interdite', async () => {
    monter({ ...SERVI, droits: {}, a_commander: null, a_verifier: null, comptages: null, demandes: [], comptage_initial: null })
    await carte('À faire, par urgence')
    expect(screen.queryByRole('link', { name: 'Relancer' })).toBeNull()
    expect(await carte('À commander')).toHaveTextContent("Vous n'avez pas accès aux commandes.")
    expect(screen.queryByRole('region', { name: 'À vérifier' })).toBeNull()
  })

  it('avant la fin du premier comptage : aucun chiffre à commander', async () => {
    monter({ ...SERVI, comptage_initial: { comptes: 12, total: 64, fini: false } })
    const c = await carte('Le premier comptage')
    expect(c).toHaveTextContent('12 articles comptés sur 64')
    expect(within(c).getByRole('link', { name: 'Continuer le démarrage' })).toHaveAttribute('href', '/stock/demarrage')
    expect(screen.queryByRole('link', { name: /Relire/ })).toBeNull()
  })

  it('écrit les clés servies : délai, équipe, manque et demande', async () => {
    monter()
    const urgences = await carte('À faire, par urgence')
    const [riad] = SERVI.a_charger.filter((c) => c.manque.length)
    expect(urgences).toHaveTextContent(`${riad.installation.nom}, ${riad.installation.ville} : il manque 1 ${riad.manque[0].nom.replace('Coffret', 'coffret')}`)
    expect(urgences).toHaveTextContent('Pas encore commandé.')
    expect(urgences).toHaveTextContent('le jour de la pose')
    expect(urgences).toHaveTextContent(`Équipe ${SERVI.a_rendre[0].equipe}`)
    expect(await carte('À commander')).toHaveTextContent(`livre en ${SERVI.a_commander.fournisseurs[0].delai_jours} jours`)
    const verifier = await carte('À vérifier')
    expect(within(verifier).getByRole('link', { name: /Demande de l'Équipe Youssef/ })).toHaveAttribute('href', '/stock/achats')
    expect(verifier).toHaveTextContent('1 point à vérifier.')
  })

  it('range sous « Aujourd\'hui » un chantier posé ce jour, même chargé', async () => {
    const [c] = SERVI.a_charger
    monter({ ...SERVI, a_charger: [{ ...c, jour: 'aujourdhui', charge: true, installation: { ...c.installation, date_pose: '2026-12-28' } }] })
    const urgences = await carte('À faire, par urgence')
    expect(within(urgences).queryByRole('heading', { name: 'Demain et après' })).toBeNull()
  })

  it('un compte à qui tout est refusé arrive sur Produits', async () => {
    lectures.aujourdhui.mockResolvedValue({ ...SERVI, en_retard: null, livraisons: null, a_charger: null, a_rendre: null, a_commander: null, a_verifier: null, comptages: null, demandes: [], comptage_initial: null })
    render(<MemoryRouter initialEntries={['/stock/aujourdhui']}><Routes>
      <Route path="/stock/aujourdhui" element={<Aujourdhui />} />
      <Route path="/stock" element={<p>Écran Produits</p>} />
    </Routes></MemoryRouter>)
    expect(await screen.findByText('Écran Produits')).toBeInTheDocument()
  })

  it('une section refusée se dit, sans « Rien à faire »', async () => {
    monter({ ...SERVI, en_retard: null, livraisons: null, a_charger: [], a_rendre: [] })
    const urgences = await carte('À faire, par urgence')
    expect(urgences).toHaveTextContent("Achats : votre compte n'y a pas accès")
    expect(urgences).not.toHaveTextContent('Rien à faire')
    expect(urgences).not.toHaveTextContent('Chargements :')
  })

  it('« Rien à faire » seulement quand tout est lu, permis et vide', async () => {
    monter({ ...SERVI, en_retard: [], livraisons: [], a_charger: [], a_rendre: [], a_commander: { total: 0, fournisseurs: [] }, a_verifier: { total: 0, lignes: [] }, comptages: [], demandes: [] })
    expect(await carte('À faire, par urgence')).toHaveTextContent('Rien à faire pour le moment.')
  })

  it('avec des commandes à relire, la gauche vide ne dit pas « Rien à faire »', async () => {
    monter({ ...SERVI, en_retard: [], livraisons: [], a_charger: [], a_rendre: [] })
    expect(await carte('À faire, par urgence')).toHaveTextContent("Rien d'urgent pour le moment.")
  })

  it('garde une demande en texte libre, même sans rien d’autre à vérifier', async () => {
    const [d] = SERVI.demandes
    monter({ ...SERVI, a_verifier: null, comptages: null, droits: {}, demandes: [{ ...d, articles: [], deja_compris: null }] })
    const verifier = await carte('À vérifier')
    expect(verifier).toHaveTextContent(`Pour ${d.chantier}.`)
    expect(within(verifier).queryByRole('link')).toBeNull()
  })

  it('écrit l’unité de ce qui est déjà compris', async () => {
    const [f] = SERVI.a_commander.fournisseurs
    const cable = { ...f.articles[0], produit_id: 99, quantite: 500, unite: 'm' }
    const demande = { ...SERVI.demandes[0], articles: [{ produit_id: 99, nom: 'Câble solaire', quantite: 40, unite: 'm' }] }
    monter({ ...SERVI, a_commander: { ...SERVI.a_commander, fournisseurs: [{ ...f, articles: [cable] }] }, demandes: [demande] })
    expect(await carte('À vérifier')).toHaveTextContent('Déjà compris dans les 500 m à commander.')
  })

  it('garde la date de pose et l’équipe quand l’article arrive après la pose', async () => {
    const [c] = SERVI.a_charger.filter((x) => x.manque.length)
    const installation = { ...c.installation, date_pose: '2026-12-30' }
    const manque = [{ ...c.manque[0], commande: 'non', au_plus_tot: '2027-01-02' }]
    monter({ ...SERVI, a_charger: [{ ...c, installation, equipe: 'Youssef', manque }] })
    expect(await carte('À faire, par urgence')).toHaveTextContent(/au plus tôt .*, après la pose du mercredi 30, Équipe Youssef\./)
  })
})

describe('Aujourd’hui — commande sans date', () => {
  it('écrit « Sans date », jamais « null »', async () => {
    monter({ ...SERVI, livraisons: [{ bon_commande_id: 90, fournisseur: 'Atlas Solaire', date_prevue: null, articles: [{ nom: 'Panneau mono 450W' }] }] })
    expect(await screen.findByText(/^Sans date : /)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('null')
  })
})

describe("Aujourd'hui — le jour servi par `a_charger`", () => {
  const [villa] = SERVI.a_charger
  const chantier = (id, nom, jour, date_pose, plus = {}) => ({ ...villa, jour, installation: { ...villa.installation, id, nom, date_pose }, ...plus })

  it('range le retard sous « En retard » et le dit, la pose du jour avant la livraison, le chargé sans geste', async () => {
    monter({ ...SERVI, a_charger: [
      chantier(50, 'Ferme Tazi', 'en_retard', '2026-12-24'),
      chantier(51, 'Villa Amal', 'aujourdhui', '2026-12-28'),
      chantier(52, 'Riad Zitoun', 'aujourdhui', '2026-12-28', { charge: true, articles_total: 0, articles_prets: 0 }),
    ] })
    const urgences = await carte('À faire, par urgence')
    const groupe = (cle) => urgences.querySelector(`[data-groupe="${cle}"]`)
    expect(groupe('retard')).toHaveTextContent('Ferme Tazi')
    const tazi = within(groupe('retard')).getByText('Charger pour Ferme Tazi, Mohammedia').closest('li')
    expect(tazi).toHaveTextContent('En retard.')
    const textes = within(groupe('aujourdhui')).getAllByRole('listitem').map((li) => li.textContent)
    const rang = (motif) => textes.findIndex((t) => motif.test(t))
    expect(rang(/Villa Amal/)).toBeLessThan(rang(/Livraison/))
    const zitoun = within(urgences).getByText('Riad Zitoun, Mohammedia').closest('li')
    expect(zitoun).toHaveTextContent('Chargé')
    expect(within(zitoun).queryByRole('link')).toBeNull()
  })
})
