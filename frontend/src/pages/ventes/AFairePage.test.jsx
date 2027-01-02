// Ventes L5 — la page « À faire » : ses quatre états, ses gestes en deux clics, ses
// droits. Les données viennent du contrat partagé avec le test serveur.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import api from '../../api/axios'
import ventesApi from '../../api/ventesApi'
import { toast } from '../../ui'
import crmApi from '../../api/crmApi'
import { suiviDevis } from '../../features/ventes/aFaire/textesAFaire'
import { chargerAFaire, reinitialiserAFaire } from '../../features/ventes/aFaire/useAFaire'
import AFairePage from './AFairePage'

const PLEINE = exempleContrat('ventes', 'ventes_a_faire')
const vide = (g) => ({ ...g, count: 0, total: '0.00', lignes: [] })
const VIDE = {
  ...PLEINE, total: 0, factures_en_retard: vide(PLEINE.factures_en_retard),
  devis_a_facturer: vide(PLEINE.devis_a_facturer), chantiers_a_facturer: vide(PLEINE.chantiers_a_facturer),
  devis_sans_suite: vide(PLEINE.devis_sans_suite),
}
const MOTIFS = [
  { id: 1, nom: 'Spam/bot', archived: false, est_junk: true, en_usage: 90 },
  ...['Autre', 'Concurrent', 'Locataire', 'Prix', 'Reporté'].map((nom, i) => (
    { id: 10 + i, nom, archived: false, est_junk: false, en_usage: i })),
  { id: 4, nom: 'Trop cher', archived: false, est_junk: false, en_usage: 30 },
  { id: 5, nom: 'Vieux motif', archived: true, est_junk: false, en_usage: 50 },
]

// La page dit l'erreur : sans cette option, `api/axios.js` l'affiche une deuxième fois.
const UNE_FOIS = { suppressErrorToast: true }

const Adresse = () => {
  const { pathname, search } = useLocation()
  return <output data-testid="adresse">{pathname + search}</output>
}
const monter = (auth = {}, adresse = '/ventes/a-faire') => render(
  <Provider store={configureStore({
    reducer: { auth: (s = { role: 'admin', role_nom: null, permissions: [], user: { id: 1 }, ...auth }) => s },
  })}>
    <MemoryRouter initialEntries={[adresse]}><AFairePage /><Adresse /></MemoryRouter>
  </Provider>,
)
const ligne = async (nom) => (await screen.findByText(nom)).closest('li')
const bouton = (zone, name) => within(zone).getByRole('button', { name })

let onglet
beforeEach(() => {
  reinitialiserAFaire()
  onglet = { opener: 1, location: { href: '' }, close: vi.fn() }
  vi.spyOn(window, 'open').mockReturnValue(onglet)
  vi.spyOn(ventesApi, 'getAFaire').mockResolvedValue({ data: PLEINE })
  vi.spyOn(crmApi, 'getMotifsPerte').mockResolvedValue({ data: MOTIFS })
})
afterEach(() => vi.restoreAllMocks())

describe('À faire — les quatre états', () => {
  it('remplie : quatre groupes, leurs comptes, leurs montants et leur liste, en un seul appel', async () => {
    monter()
    expect(await screen.findByText('Jeudi 14 janvier, 12 choses à régler')).toBeInTheDocument()
    const attendu = [
      ['Factures en retard', '3', /107.150 MAD à recevoir/, '/ventes/a-faire?groupe=factures_en_retard'],
      ['Devis acceptés à facturer', '2', /241.200 MAD à facturer/, '/ventes/a-faire?groupe=devis_a_facturer'],
      ['Chantiers à facturer', '3', /69.100 MAD à facturer/, '/ventes/a-faire?groupe=chantiers_a_facturer'],
      ['Devis sans suite prévue', '4', /312.500 MAD, rien dans la file du CRM/, '/ventes/a-faire?groupe=devis_sans_suite'],
    ]
    for (const [titre, compte, resume, lien] of attendu) {
      const zone = screen.getByRole('region', { name: titre })
      expect(within(zone).getByText(compte)).toBeInTheDocument()
      expect(within(zone).getByText(resume)).not.toHaveClass('hidden') // 390 px aussi
      expect(within(zone).getByRole('link')).toHaveAttribute('href', lien)
    }
    expect(ventesApi.getAFaire).toHaveBeenCalledTimes(1)
  })

  it('remplie : ce qui est écrit dit ce qu’on sait, jamais plus', async () => {
    monter()
    const attendu = {
      'Riad Zitoun': ['En retard de 17 jours', 'Message préparé le 12/01. Envoyé ?', /déjà payé 40.000/],
      'Salma Idrissi': ['En retard de 9 jours', 'Dernière relance le 09/01', /^Hors 2.750 MAD de retenue de garantie$/],
      'Karim Tazi': ['En retard de 1 jour', 'Jamais relancée', 'Pas de relance WhatsApp : numéro de téléphone invalide'],
      'Villa Anfa': ['Accepté le 12/01', 'Signé par le client', /^Facture de 44.400 MAD en brouillon, pas encore émise$/],
      'Hind Bennis': ['Accepté le 13/01', "Accord saisi par l'équipe"],
      'Hicham Lahlou': ['Réceptionné le 18/12', 'Pas encore facturé : Solde', /^Facture de 9.300 MAD en brouillon, pas encore émise$/],
      'Sara Benjelloun': ['Clôturé', 'Pas encore facturé : Matériel, Solde'],
      'Omar Alaoui': ['Envoyé le 08/01', 'Ouvert 1 fois, le 09/01. A lu : économies, options'],
      'Nadia Fassi': ['Expire dans 6 jours', "Pas d'ouverture vue. Relancé le 05/01"],
      'Leila Berrada': ['Envoyé le 10/01', "Pas d'ouverture vue", 'Pas de relance WhatsApp : ne plus contacter'],
    }
    for (const [nom, textes] of Object.entries(attendu)) {
      const zone = await ligne(nom)
      for (const t of textes) expect(within(zone).getAllByText(t)[0]).toBeInTheDocument()
    }
  })

  it('parties lues : trois au plus, rien sans mesure, rien sans ouverture', () => {
    const d = { ...PLEINE.devis_sans_suite.lignes[2], message_prepare_le: null }
    expect(suiviDevis(d, '2027-01-14'))
      .toBe('Ouvert 5 fois, la dernière hier. A lu : économies, options, signature et 1 autre partie')
    expect(suiviDevis({ ...d, parties_lues: [] }, '2027-01-14')).toBe('Ouvert 5 fois, la dernière hier')
    expect(suiviDevis({ ...d, nombre_vues: 0 }, '2027-01-14')).toBe("Pas d'ouverture vue")
  })

  it('« Voir la liste » : ce groupe seul, toutes ses lignes, et le retour à la page', async () => {
    monter({}, '/ventes/a-faire?groupe=devis_a_facturer')
    const zone = await screen.findByRole('region', { name: 'Devis acceptés à facturer' })
    expect(ventesApi.getAFaire).toHaveBeenCalledWith('devis_a_facturer')
    expect(within(zone).getAllByRole('listitem')).toHaveLength(PLEINE.devis_a_facturer.count)
    expect(screen.queryByRole('region', { name: 'Factures en retard' })).toBeNull()
    await userEvent.click(screen.getByRole('link', { name: 'Tout afficher' }))
    expect(await screen.findByRole('region', { name: 'Factures en retard' })).toBeInTheDocument()
    await waitFor(() => expect(ventesApi.getAFaire).toHaveBeenLastCalledWith(null))
  })

  it('« Voir la liste » d’un groupe réglé entre-temps : le dit, sans prétendre que tout l’est', async () => {
    ventesApi.getAFaire.mockResolvedValue({
      data: { ...PLEINE, total: 7, devis_a_facturer: vide(PLEINE.devis_a_facturer) } })
    monter({}, '/ventes/a-faire?groupe=devis_a_facturer')
    expect(await screen.findByRole('heading', { name: 'Plus rien dans cette liste' })).toBeInTheDocument()
    expect(screen.queryByText('Tout est réglé')).toBeNull()
  })

  it('facture d’une personne à ne plus contacter : la ligne le dit, le rappel reste possible', async () => {
    monter()
    const avis = 'A demandé à ne plus être contacté'
    const facture = await ligne('Salma Idrissi')
    expect(facture).toHaveTextContent(avis)
    expect(bouton(facture, 'Relancer')).toBeInTheDocument()
    expect(await ligne('Riad Zitoun')).not.toHaveTextContent(avis)
  })

  it('remplie : un seul bouton doré, et pas de relance vers une personne opposée', async () => {
    monter()
    const facture = bouton(await ligne('Riad Zitoun'), 'Oui, envoyé')
    const devis = bouton(await ligne('Youssef Amrani'), 'Oui, envoyé')
    expect(facture).toHaveClass('bg-primary')
    expect(devis).not.toHaveClass('bg-primary')
    const opposee = await ligne('Leila Berrada')
    expect(within(opposee).queryByRole('button', { name: 'Relancer' })).toBeNull()
    expect(bouton(opposee, 'Il a dit non')).toBeInTheDocument()
    const sansNumero = await ligne('Karim Tazi')
    expect(within(sansNumero).queryByRole('button', { name: 'Relancer' })).toBeNull()
    expect(bouton(sansNumero, 'Déjà payée')).toBeInTheDocument()
  })

  it('remplie : la référence du document se lit aussi au téléphone', async () => {
    monter()
    await ligne('Riad Zitoun')
    for (const groupe of ['factures_en_retard', 'devis_a_facturer', 'chantiers_a_facturer', 'devis_sans_suite']) {
      for (const l of PLEINE[groupe].lignes) expect(screen.getByText(l.reference)).not.toHaveClass('hidden')
    }
  })

  it('message préparé puis numéro effacé : « Oui, envoyé » reste, rouvrir le message non', async () => {
    const [prete, ...autres] = PLEINE.factures_en_retard.lignes
    ventesApi.getAFaire.mockResolvedValue({ data: { ...PLEINE, factures_en_retard: {
      ...PLEINE.factures_en_retard,
      lignes: [{ ...prete, relance_bloquee: 'Numéro de téléphone invalide' }, ...autres] } } })
    monter()
    const zone = await ligne('Riad Zitoun')
    expect(bouton(zone, 'Oui, envoyé')).toBeInTheDocument()
    await userEvent.click(bouton(zone, 'Autres actions pour Riad Zitoun'))
    expect(await screen.findByRole('menuitem', { name: 'Ouvrir la facture' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Rouvrir le message' })).toBeNull()
  })

  it('vide : tout est réglé, et où continuer', async () => {
    ventesApi.getAFaire.mockResolvedValue({ data: VIDE })
    monter()
    expect(await screen.findByRole('heading', { name: 'Tout est réglé' })).toBeInTheDocument()
    expect(screen.getByText('Jeudi 14 janvier')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ouvrir la file du CRM' })).toBeInTheDocument()
  })

  it('non chargée : jamais « tout est réglé » ; « Réessayer » relit', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    ventesApi.getAFaire.mockRejectedValueOnce(new Error('réseau'))
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent("La page n'a pas pu s'ouvrir")
    expect(screen.queryByText('Tout est réglé')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Jeudi 14 janvier, 12 choses à régler')).toBeInTheDocument()
  })

  it('en chargement : la place est tenue', () => {
    ventesApi.getAFaire.mockReturnValue(new Promise(() => {}))
    monter()
    expect(screen.getByText('Chargement…')).toBeInTheDocument()
    expect(screen.getByTestId('a-faire-chargement')).toHaveAttribute('aria-busy', 'true')
  })
})

it('À faire — le menu qui relit garde la liste ouverte entière', async () => {
  monter({}, '/ventes/a-faire?groupe=devis_sans_suite')
  await screen.findByRole('region', { name: 'Devis sans suite prévue' })
  await act(() => chargerAFaire({ force: true, compte: 1 }))
  expect(ventesApi.getAFaire).toHaveBeenLastCalledWith('devis_sans_suite')
})

describe('À faire — chaque ligne se règle en deux clics', () => {
  it('facture : « Relancer » ouvre WhatsApp, « Oui, envoyé » note la relance', async () => {
    vi.spyOn(ventesApi, 'whatsappFacture').mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000001?text=x' } })
    vi.spyOn(ventesApi, 'relancerFacture').mockResolvedValue({ data: {} })
    monter()
    await userEvent.click(bouton(await ligne('Salma Idrissi'), 'Relancer'))
    await waitFor(() => expect(onglet.location.href).toBe('https://wa.me/212600000001?text=x'))
    expect(ventesApi.whatsappFacture).toHaveBeenCalledWith(12, { modele: 'relance' }, UNE_FOIS)
    expect(ventesApi.relancerFacture).not.toHaveBeenCalled() // ouvrir n'est pas envoyer
    await userEvent.click(bouton(await ligne('Riad Zitoun'), 'Oui, envoyé'))
    await waitFor(() => expect(ventesApi.relancerFacture).toHaveBeenCalledWith(11, {}, UNE_FOIS))
    await waitFor(() => expect(ventesApi.getAFaire).toHaveBeenCalledTimes(3))
  })

  it('devis : « préparée » au premier clic, « envoyée » seulement quand la personne le dit', async () => {
    vi.spyOn(ventesApi, 'whatsappPreviewDevis').mockResolvedValue({
      data: { wa_url: 'https://wa.me/212600000002?text=premier', message_relance: 'Bonjour' },
    })
    vi.spyOn(ventesApi, 'noterDevis').mockResolvedValue({ data: {} })
    monter()
    await userEvent.click(bouton(await ligne('Omar Alaoui'), 'Relancer'))
    await waitFor(() => expect(onglet.location.href).toMatch(/^https:\/\/wa\.me\/212600000002\?text=Bonjour/))
    expect(ventesApi.noterDevis.mock.calls).toEqual(
      [[31, 'Relance du devis DEV-202701-0001 préparée par WhatsApp.', UNE_FOIS]])
    await userEvent.click(bouton(await ligne('Youssef Amrani'), 'Oui, envoyé'))
    await waitFor(() => expect(ventesApi.noterDevis).toHaveBeenLastCalledWith(
      33, 'Relance du devis DEV-202701-0002 envoyée par WhatsApp.', UNE_FOIS))
  })

  it('relance refusée par le serveur : l’onglet se ferme, aucune trace', async () => {
    vi.spyOn(ventesApi, 'whatsappPreviewDevis').mockRejectedValue(
      { response: { status: 409, data: { detail: 'Numéro invalide.' } } })
    vi.spyOn(ventesApi, 'noterDevis')
    monter()
    await userEvent.click(bouton(await ligne('Omar Alaoui'), 'Relancer'))
    await waitFor(() => expect(onglet.close).toHaveBeenCalled())
    expect(ventesApi.noterDevis).not.toHaveBeenCalled()
  })

  it('relance de facture refusée : UN seul message, celui du serveur', async () => {
    const adaptateur = api.defaults.adapter
    api.defaults.adapter = (config) => Promise.reject(Object.assign(new Error('409'), {
      config, isAxiosError: true,
      response: { status: 409, data: { detail: 'Numéro de téléphone invalide.' }, config, headers: {} } }))
    const erreurs = vi.spyOn(toast, 'error').mockImplementation(() => {})
    try {
      monter()
      await userEvent.click(bouton(await ligne('Salma Idrissi'), 'Relancer'))
      await waitFor(() => expect(onglet.close).toHaveBeenCalled())
      await waitFor(() => expect(erreurs).toHaveBeenCalled())
      expect(erreurs.mock.calls.map(([texte]) => texte)).toEqual(['Numéro de téléphone invalide.'])
    } finally {
      api.defaults.adapter = adaptateur
    }
  })

  it('« Déjà payée » : le montant dû est prérempli, le second clic enregistre', async () => {
    vi.spyOn(ventesApi, 'enregistrerPaiement').mockResolvedValue({ data: {} })
    monter()
    await userEvent.click(bouton(await ligne('Salma Idrissi'), 'Déjà payée'))
    const fenetre = await screen.findByRole('dialog')
    await userEvent.click(within(fenetre).getByRole('button', { name: /^enregistrer/i }))
    await waitFor(() => expect(ventesApi.enregistrerPaiement).toHaveBeenCalledWith(
      12, expect.objectContaining({ montant: 26250 })))
  })

  it('« Facturer » ouvre la fenêtre existante sur ce devis', async () => {
    vi.spyOn(ventesApi, 'apercuFacturerVente').mockReturnValue(new Promise(() => {}))
    monter()
    await userEvent.click(bouton(await ligne('Hind Bennis'), 'Facturer'))
    expect(await screen.findByRole('dialog')).toHaveTextContent('DEV-202701-0005')
    expect(ventesApi.apercuFacturerVente).toHaveBeenCalledWith(22)
  })

  it('chantier terminé, devis en révision : la somme reste visible, « Facturer » fait place à la révision', async () => {
    monter({}, '/ventes/a-faire?groupe=chantiers_a_facturer')
    const ligne = (await screen.findByText('Anas Berrada')).closest('li')
    expect(ligne).toHaveTextContent(/16.800 MAD/)
    expect(ligne).toHaveTextContent('Devis révisé DEV-202701-0006 (brouillon) : à faire accepter avant de facturer')
    expect(within(ligne).queryByRole('button', { name: /Facturer/ })).not.toBeInTheDocument()
    await userEvent.click(within(ligne).getByRole('button', { name: 'Ouvrir la révision' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent('/ventes/devis?devis=44')
  })

  it('chantier terminé : « Facturer » ouvre la vente, le menu ouvre le chantier ou le devis', async () => {
    vi.spyOn(ventesApi, 'apercuFacturerVente').mockReturnValue(new Promise(() => {}))
    monter({}, '/ventes/a-faire?groupe=chantiers_a_facturer')
    const zone = await screen.findByRole('region', { name: 'Chantiers à facturer' })
    expect(within(zone).getAllByRole('listitem')).toHaveLength(PLEINE.chantiers_a_facturer.count)
    await userEvent.click(bouton(zone, 'Autres actions pour Hicham Lahlou'))
    expect(await screen.findByRole('menuitem', { name: 'Ouvrir le chantier' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Ouvrir le devis' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(bouton(await ligne('Hicham Lahlou'), 'Facturer'))
    expect(await screen.findByRole('dialog')).toHaveTextContent('DEV-202610-0014')
    expect(ventesApi.apercuFacturerVente).toHaveBeenCalledWith(24)
  })
})

describe('À faire — « Il a dit non »', () => {
  const ouvrir = async () => {
    vi.spyOn(ventesApi, 'refuserDevis').mockResolvedValue({ data: {} })
    monter()
    await userEvent.click(bouton(await ligne('Omar Alaoui'), 'Il a dit non'))
    return screen.findByRole('dialog')
  }

  it('deux clics suffisent, sans motif', async () => {
    const fenetre = await ouvrir()
    expect(fenetre).toHaveTextContent(/Omar Alaoui, 84.000 MAD/)
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Noter le refus' }))
    await waitFor(() => expect(ventesApi.refuserDevis).toHaveBeenCalledWith(31, {}, UNE_FOIS))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('un motif se choisit d’un appui ; les motifs archivés ne sont pas proposés', async () => {
    const fenetre = await ouvrir()
    await userEvent.click(await within(fenetre).findByRole('radio', { name: 'Trop cher' }))
    expect(within(fenetre).queryByRole('radio', { name: 'Vieux motif' })).toBeNull()
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Noter le refus' }))
    await waitFor(() => expect(ventesApi.refuserDevis).toHaveBeenCalledWith(31, { motif: 'Trop cher' }, UNE_FOIS))
  })

  it('cinq motifs d’abord, les plus utilisés ; « Tous les motifs » montre le reste', async () => {
    const fenetre = await ouvrir()
    await within(fenetre).findByRole('radio', { name: 'Trop cher' })
    const choix = () => within(fenetre).getAllByRole('radio').map((r) => r.textContent)
    expect(choix()).toEqual(['Trop cher', 'Reporté', 'Prix', 'Locataire', 'Concurrent', 'Je ne sais pas'])
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Tous les motifs' }))
    expect(choix()).toEqual(
      ['Trop cher', 'Reporté', 'Prix', 'Locataire', 'Concurrent', 'Autre', 'Spam/bot', 'Je ne sais pas'])
  })

  it('« Je ne sais pas » part sans motif', async () => {
    const fenetre = await ouvrir()
    await userEvent.click(within(fenetre).getByRole('radio', { name: 'Je ne sais pas' }))
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Noter le refus' }))
    await waitFor(() => expect(ventesApi.refuserDevis).toHaveBeenCalledWith(31, {}, UNE_FOIS))
  })
})

it('À faire — un rôle en lecture seule voit les lignes sans les gestes', async () => {
  monter({ role: 'normal', role_nom: 'Viewer', permissions: ['ventes_voir'] })
  const zone = await ligne('Salma Idrissi')
  expect(within(zone).queryByRole('button', { name: /relancer|payée/i })).toBeNull()
  expect(screen.queryByRole('button', { name: /facturer|dit non|envoyé/i })).toBeNull()
})
