import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import EquipementsPage, { GarantiePill, EquipementDetail } from './EquipementsPage.jsx'
import { resolveScanTarget } from '../../features/sav/equipement'
import { GARANTIE_ETATS, garantieLabel } from '../../features/sav/equipement'
import savApi from '../../api/savApi'

// ADRG66 — doublures réseau de l'écran des équipements (les briques pures
// testées plus bas n'appellent aucune API).
vi.mock('../../features/sav/store/equipementsSlice', () => ({
  fetchEquipements: () => ({ type: 'equipements/fetch/noop' }),
}))
vi.mock('../../api/savApi', () => ({ default: {
  getTickets: vi.fn(() => Promise.resolve({ data: [] })),
  getEquipement: vi.fn(() => Promise.resolve({ data: {} })),
  getEquipementHistorique: vi.fn(() => Promise.resolve({ data: [] })),
  getEquipementCouverture: vi.fn(() => Promise.resolve({ data: {} })),
  deciderEquipementCouverture: vi.fn(),
  deciderTicketCouverture: vi.fn(),
  getDeuxGaranties: vi.fn(() => Promise.resolve({ data: {} })),
  saisirGarantieFabricant: vi.fn(),
} }))
vi.mock('../../api/installationsApi', () => ({ default: { getInstallations: vi.fn(() => Promise.resolve({ data: [] })) } }))
vi.mock('../../api/stockApi', () => ({ default: { getProduits: vi.fn(() => Promise.resolve({ data: [] })) } }))
vi.mock('../../api/importApi', () => ({ default: {} }))
vi.mock('./RegistreGarantiesDialog', () => ({ default: () => null }))
vi.mock('./EquipementFiabilitePanel', () => ({ default: () => null }))
vi.mock('../../components/ExcelImport', () => ({ default: () => null }))

/* J144 — refonte SAV : le parc d'équipements passe à StatusPill + DataTable.
   On verrouille la brique de présentation de l'état de garantie : ton + libellé
   FR explicite (la couleur n'est jamais le seul signal). */

const DOT_CLASS = {
  neutral: 'bg-muted-foreground', success: 'bg-success',
  warning: 'bg-warning', danger: 'bg-destructive',
}

describe('GarantiePill (J144 — état de garantie → ton + libellé FR)', () => {
  it('chaque état de garantie connu rend un libellé FR et un point coloré', () => {
    for (const etat of Object.keys(GARANTIE_ETATS)) {
      const { container, unmount } = render(<GarantiePill eq={{ garantie_etat: etat }} />)
      const hasKnownDot = Object.values(DOT_CLASS)
        .some((cls) => container.querySelector(`.${cls}`))
      expect(hasKnownDot).toBe(true)
      unmount()
    }
  })

  it('affiche le libellé FR « Hors garantie »', () => {
    render(<GarantiePill eq={{ garantie_etat: 'hors_garantie' }} />)
    expect(screen.getByText(garantieLabel({ garantie_etat: 'hors_garantie' }))).toBeInTheDocument()
  })

  it('rend le point coloré correspondant au ton (sous garantie → succès)', () => {
    const { container } = render(
      <GarantiePill eq={{ garantie_etat: 'sous_garantie', date_fin_garantie: '2030-01-01' }} />,
    )
    expect(container.querySelector(`.${DOT_CLASS.success}`)).toBeTruthy()
  })

  it('état manquant → ton neutre + libellé « non renseignée »', () => {
    const { container } = render(<GarantiePill eq={{}} />)
    expect(container.querySelector(`.${DOT_CLASS.neutral}`)).toBeTruthy()
    expect(screen.getByText(/non renseignée/i)).toBeInTheDocument()
  })
})

/* NTMOB15 — scan QR/code-barres natif : décision pure post-résolution
   (stock/produits/resolve/), testable sans monter toute la page. */
describe('resolveScanTarget (NTMOB15 — décision pure post-résolution du scan)', () => {
  const items = [
    { id: 7, produit_nom: 'Onduleur Deye', numero_serie: 'SN-7' },
    { id: 12, produit_nom: 'Panneau 550W', numero_serie: 'SN-12' },
  ]

  it('code non-équipement (ex. produit/système) → erreur explicite', () => {
    expect(resolveScanTarget({ type: 'produit', id: 1 }, items))
      .toEqual({ action: 'error', message: 'Ce code ne correspond pas à un équipement.' })
  })

  it('réponse absente/malformée → erreur, jamais une exception', () => {
    expect(resolveScanTarget(null, items).action).toBe('error')
    expect(resolveScanTarget(undefined, items).action).toBe('error')
  })

  it('équipement déjà chargé localement → sélection directe (pas de 2e requête)', () => {
    const decision = resolveScanTarget({ type: 'equipement', id: 12 }, items)
    expect(decision).toEqual({ action: 'select', equipement: items[1] })
  })

  it('équipement scanné absent du parc local → repli fetch ciblé', () => {
    const decision = resolveScanTarget({ type: 'equipement', id: 99 }, items)
    expect(decision).toEqual({ action: 'fetch', id: 99 })
  })

  it('liste locale vide/absente ne casse jamais la décision', () => {
    expect(resolveScanTarget({ type: 'equipement', id: 5 }, [])).toEqual({ action: 'fetch', id: 5 })
    expect(resolveScanTarget({ type: 'equipement', id: 5 }, undefined)).toEqual({ action: 'fetch', id: 5 })
  })
})

/* ADRG66 (C-ADRG-009) — « Importer » crée des équipements : offert avec
   `equipement_gerer` seulement (repli palier pour un compte hérité). Codes des
   rôles LIVRÉS recopiés du registre (`apps/roles/permissions_registre.py`). */
describe('EquipementsPage — ADRG66 bouton « Importer »', () => {
  const monter = (auth) => render(
    <Provider store={configureStore({ reducer: {
      auth: (s = auth) => s,
      equipements: (s = { items: [], loading: false, error: null }) => s,
    } })}>
      <MemoryRouter><ThemeProvider><EquipementsPage /></ThemeProvider></MemoryRouter>
    </Provider>)

  it('Importer caché sans equipement_gerer (Commercial)', () => {
    monter({ role: 'normal', role_nom: 'Commercial', permissions: ['equipement_voir', 'sav_voir'] })
    expect(screen.getByRole('button', { name: /Étiquettes QR internes/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Importer/ })).toBeNull()
  })

  it('Importer présent avec equipement_gerer (Technicien responsable) et au palier hérité', () => {
    const { unmount } = monter({ role: 'responsable', role_nom: 'Technicien responsable',
      permissions: ['equipement_voir', 'equipement_gerer', 'sav_voir', 'sav_gerer'] })
    expect(screen.getByRole('button', { name: /Importer/ })).toBeInTheDocument()
    unmount()
    monter({ role: 'responsable', permissions: [] })
    expect(screen.getByRole('button', { name: /Importer/ })).toBeInTheDocument()
  })
})

describe("EquipementDetail — gestes d'écriture sous equipement_gerer", () => {
  const equipement = { id: 9, numero_serie: 'SN-4471', statut: 'en_service', nb_tickets_ouverts: 0 }
  const monter = (auth) => render(
    <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter><ThemeProvider>
        <EquipementDetail equipement={equipement} onClose={() => {}} onSaved={() => {}} />
      </ThemeProvider></MemoryRouter>
    </Provider>)

  it('sans equipement_gerer : ni Mettre à jour ni Corriger', () => {
    monter({ role: 'responsable', role_nom: 'Responsable', permissions: ['equipement_voir', 'sav_voir'] })
    expect(screen.getAllByRole('button', { name: 'Fermer' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Mettre à jour/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Corriger/ })).toBeNull()
  })

  it('avec equipement_gerer : les deux boutons sont présents', () => {
    monter({ role: 'responsable', role_nom: 'Technicien responsable',
      permissions: ['equipement_voir', 'equipement_gerer', 'sav_voir'] })
    expect(screen.getByRole('button', { name: /Mettre à jour/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Corriger/ })).toBeInTheDocument()
  })
})

describe('EquipementDetail — AERR182 « Fermer » demande avant de perdre la saisie', () => {
  const equipement = { id: 9, numero_serie: 'SN-4471', statut: 'en_service', nb_tickets_ouverts: 0 }
  it('Fermer demande avant de perdre la saisie', async () => {
    const onClose = vi.fn()
    const auth = { role: 'responsable', role_nom: 'Technicien responsable',
      permissions: ['equipement_voir', 'equipement_gerer', 'sav_voir'] }
    render(
      <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <MemoryRouter><ThemeProvider><ConfirmProvider>
          <EquipementDetail equipement={equipement} onClose={onClose} onSaved={() => {}} />
        </ConfirmProvider></ThemeProvider></MemoryRouter>
      </Provider>)
    // Sans modification : fermeture directe.
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer' }).find((b) => b.closest('form')))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    fireEvent.change(screen.getByDisplayValue('SN-4471'), { target: { value: 'SN-9999' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer' }).find((b) => b.closest('form')))
    const boite = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByDisplayValue('SN-9999')).toBeInTheDocument()
  })

  it('« Quitter » ferme une seule fois la fiche modifiée', async () => {
    const onClose = vi.fn()
    const auth = { role: 'responsable', role_nom: 'Technicien responsable',
      permissions: ['equipement_voir', 'equipement_gerer', 'sav_voir'] }
    render(
      <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <MemoryRouter><ThemeProvider><ConfirmProvider>
          <EquipementDetail equipement={equipement} onClose={onClose} onSaved={() => {}} />
        </ConfirmProvider></ThemeProvider></MemoryRouter>
      </Provider>)
    fireEvent.change(screen.getByDisplayValue('SN-4471'), { target: { value: 'SN-9999' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer' }).find((b) => b.closest('form')))
    const boite = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite).getByRole('button', { name: 'Quitter' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })
})

describe('EquipementDetail — XS-F15 « Ce qui a déjà été fait » et XS-F26 supervision', () => {
  const equipement = { id: 9, numero_serie: 'SN-4471', statut: 'en_service', nb_tickets_ouverts: 0 }
  const monter = () => render(
    <Provider store={configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })}>
      <MemoryRouter><ThemeProvider>
        <EquipementDetail equipement={equipement} onClose={() => {}} onSaved={() => {}} />
      </ThemeProvider></MemoryRouter>
    </Provider>)
  const ligne = (type, n, extra = {}) => ({ type, date: `2026-0${9 - n}-10`, titre: `Titre ${n}`,
    reference: `REF-${n}`, statut: `Statut ${n}`, cible_id: 100 + n, ...extra })
  const historique = (data) => savApi.getEquipementHistorique.mockResolvedValueOnce({ data })
  const fiche = (supervision) => savApi.getEquipement.mockResolvedValueOnce({ data: { id: 9, supervision } })

  it('liste dans l’ordre du serveur, mot du type, liens tickets/pièces, dossier en texte', async () => {
    historique([ligne('ticket', 1), ligne('piece_remplacee', 2), ligne('remplacement', 3),
      ligne('dossier_fabricant', 4)])
    monter()
    const liste = await screen.findByRole('list', { name: 'Ce qui a déjà été fait' })
    expect(savApi.getEquipementHistorique).toHaveBeenCalledWith(9)
    const items = within(liste).getAllByRole('listitem')
    expect(items.map((li) => li.textContent.match(/Titre \d/)[0]))
      .toEqual(['Titre 1', 'Titre 2', 'Titre 3', 'Titre 4'])
    ;['Ticket', 'Pièce', 'Remplacement', 'Retour fabricant'].forEach((mot, i) => {
      expect(within(items[i]).getByText(mot, { exact: false })).toBeInTheDocument()
    })
    expect(within(liste).getAllByRole('link').map((a) => a.getAttribute('href')))
      .toEqual(['/sav?id=101', '/sav?id=102', '/sav?id=103'])
    expect(screen.queryByRole('button', { name: /Voir tout/ })).toBeNull()
  })

  it('cinq lignes puis « Voir tout »', async () => {
    historique([1, 2, 3, 4, 5, 6, 7].map((n) => ligne('ticket', n)))
    monter()
    const liste = await screen.findByRole('list', { name: 'Ce qui a déjà été fait' })
    expect(within(liste).getAllByRole('listitem')).toHaveLength(5)
    fireEvent.click(screen.getByRole('button', { name: 'Voir tout (7)' }))
    expect(within(liste).getAllByRole('listitem')).toHaveLength(7)
  })

  it('chargement, puis vide', async () => {
    let repondre
    savApi.getEquipementHistorique.mockReturnValueOnce(new Promise((r) => { repondre = r }))
    monter()
    expect(screen.getByText('Chargement de l’historique…')).toBeInTheDocument()
    expect(screen.queryByText('Rien n’a encore été fait sur cet appareil.')).toBeNull()
    repondre({ data: [] })
    expect(await screen.findByText('Rien n’a encore été fait sur cet appareil.')).toBeInTheDocument()
  })

  it('panne distincte du vide, « Réessayer » relit', async () => {
    savApi.getEquipementHistorique.mockRejectedValueOnce(new Error('coupure'))
    historique([ligne('ticket', 1)])
    fiche({ etat: 'eteinte', fournisseur: 'solis', derniere_synchro: null })
    monter()
    expect(await screen.findByText('L’historique n’a pas pu être lu.')).toBeInTheDocument()
    expect(screen.queryByText('Rien n’a encore été fait sur cet appareil.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Titre 1')).toBeInTheDocument()
  })

  const HEURE = 3600 * 1000
  it.each([
    [{ etat: 'reliee', fournisseur: 'fusionsolar', derniere_synchro: new Date(Date.now() - HEURE).toISOString() },
      /^Reliée à Huawei FusionSolar, dernière synchronisation le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}\.$/],
    [{ etat: 'reliee', fournisseur: 'solaredge', derniere_synchro: new Date(Date.now() - 49 * HEURE).toISOString() },
      /^Reliée à SolarEdge, dernière synchronisation le .+, il y a plus de 48 heures\.$/],
    [{ etat: 'reliee', fournisseur: 'autre', derniere_synchro: null },
      /^Reliée à autre, aucune synchronisation enregistrée\.$/],
    [{ etat: 'eteinte', fournisseur: 'solis', derniere_synchro: null }, /^Suivi éteint\.$/],
    [{ etat: 'a_verifier', fournisseur: null, derniere_synchro: null },
      /^À vérifier : aucune supervision enregistrée pour ce chantier\.$/],
  ])('supervision %o', async (supervision, texte) => {
    fiche(supervision)
    monter()
    expect(await screen.findByText(texte)).toBeInTheDocument()
    expect(savApi.getEquipement).toHaveBeenCalledWith(9)
  })

  it('supervision illisible : dit, avec « Réessayer »', async () => {
    savApi.getEquipement.mockRejectedValueOnce(new Error('coupure'))
    fiche({ etat: 'a_verifier', fournisseur: null, derniere_synchro: null })
    monter()
    expect(await screen.findByText('La supervision n’a pas pu être lue.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(/^À vérifier/)).toBeInTheDocument()
  })
})

const monterFiche = () => render(
  <Provider store={configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })}>
    <MemoryRouter><ThemeProvider>
      <EquipementDetail equipement={{ id: 9, numero_serie: 'SN-4471', statut: 'en_service', nb_tickets_ouverts: 0 }}
                        onClose={() => {}} onSaved={() => {}} />
    </ThemeProvider></MemoryRouter>
  </Provider>)

describe('EquipementDetail — D3 / XS-F9 « Qui paie ? »', () => {
  const ligne = (nom, verdict, source, extra = {}) => ({ ligne: nom, verdict, source,
    fin: null, decide_par: null, decide_le: null, motif: '', ...extra })
  const couverture = (extra = {}) => ({
    date_reference: '2026-12-29', ticket: { id: 7, reference: 'SAV-2027-0007' }, peut_decider: false,
    lignes: [
      ligne('materiel', 'couvert', 'Garantie de l’équipement', { fin: '2031-03-14' }),
      ligne('main_oeuvre', 'a_confirmer', 'Garantie de pose'),
      ligne('deplacement', 'a_confirmer', 'Rien d’écrit au dossier'),
    ], ...extra })
  const sert = (data) => savApi.getEquipementCouverture.mockResolvedValueOnce({ data })
  const RIEN = 'Tant que ce n’est pas décidé, n’annoncez rien de payant au client.'

  it('trois lignes dans l’ordre, le jour du jugement, et la demande au responsable', async () => {
    sert(couverture())
    monterFiche()
    const liste = await screen.findByRole('list', { name: 'Qui paie ?' })
    expect(savApi.getEquipementCouverture).toHaveBeenCalledWith(9)
    const lignes = within(liste).getAllByRole('listitem').map((li) => li.textContent)
    expect(lignes[0]).toMatch(/^Matériel.*Couvert.*Fin 14\/03\/2031.*D’après : Garantie de l’équipement/)
    expect(lignes[1]).toMatch(/^Main-d’œuvre.*À confirmer.*Fin pas encore fixée.*Garantie de pose/)
    expect(lignes[2]).toMatch(/^Déplacement.*À confirmer.*Rien d’écrit au dossier/)
    expect(screen.getByText('Jugé au 29/12/2026, jour d’ouverture du ticket SAV-2027-0007.')).toBeInTheDocument()
    expect(screen.getByText(RIEN)).toBeInTheDocument()
    expect(screen.getByText('Demander à un responsable de confirmer')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Décider la couverture' })).toBeNull()
  })

  it('le responsable décide avec un motif, sur le ticket retenu', async () => {
    sert(couverture({ peut_decider: true }))
    const apres = couverture({ peut_decider: true })
    apres.lignes[1] = ligne('main_oeuvre', 'couvert', 'Décision sur ce ticket',
      { decide_par: 'Meryem', decide_le: '2026-12-30', motif: 'Pose de moins d’un an' })
    savApi.deciderTicketCouverture.mockResolvedValueOnce({ data: apres })
    monterFiche()
    fireEvent.click(await screen.findByRole('button', { name: 'Décider la couverture' }))
    const boite = await screen.findByRole('dialog', { name: 'Décider la couverture' })
    expect(within(boite).getByText('Main-d’œuvre, ticket SAV-2027-0007. Aujourd’hui : à confirmer.')).toBeInTheDocument()
    const enregistrer = within(boite).getByRole('button', { name: 'Enregistrer la décision' })
    // Ni réponse ni motif préremplis.
    expect(within(boite).queryAllByRole('radio', { checked: true, name: /^(Couvert|Payant)/ })).toHaveLength(0)
    expect(enregistrer).toBeDisabled()
    fireEvent.click(within(boite).getByRole('radio', { name: /^Couvert/ }))
    expect(enregistrer).toBeDisabled()
    fireEvent.change(within(boite).getByLabelText('Motif (obligatoire)'), { target: { value: 'Pose de moins d’un an' } })
    fireEvent.click(enregistrer)
    await waitFor(() => expect(savApi.deciderTicketCouverture).toHaveBeenCalledWith(7,
      { ligne: 'main_oeuvre', verdict: 'couvert', motif: 'Pose de moins d’un an' }))
    expect(await screen.findByText('Décidé par Meryem le 30/12/2026. Motif : Pose de moins d’un an')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Décider la couverture' })).toBeNull()
    expect(savApi.deciderEquipementCouverture).not.toHaveBeenCalled()
  })

  it('facture déjà faite : l’avertissement du serveur reste à l’écran après la décision', async () => {
    const TEXTE = 'La facture FAC-7 existe déjà sur ce ticket et fait payer la main-d’œuvre.'
    sert(couverture({ peut_decider: true, avertissement: '' }))
    savApi.deciderTicketCouverture.mockResolvedValueOnce(
      { data: couverture({ peut_decider: true, avertissement: TEXTE }) })
    monterFiche()
    fireEvent.click(await screen.findByRole('button', { name: 'Décider la couverture' }))
    const boite = await screen.findByRole('dialog', { name: 'Décider la couverture' })
    expect(screen.queryByText(TEXTE)).toBeNull()
    fireEvent.click(within(boite).getByRole('radio', { name: /^Couvert/ }))
    fireEvent.change(within(boite).getByLabelText('Motif (obligatoire)'), { target: { value: 'Geste' } })
    fireEvent.click(within(boite).getByRole('button', { name: 'Enregistrer la décision' }))
    expect(await screen.findByText(TEXTE)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTE)
    expect(screen.queryByRole('dialog', { name: 'Décider la couverture' })).toBeNull()
  })

  it('sans ticket : décision sur l’équipement, et le refus du serveur est dit', async () => {
    sert(couverture({ peut_decider: true, ticket: null }))
    savApi.deciderEquipementCouverture.mockRejectedValueOnce(
      { response: { data: { fin: ['La fin précède le jour où la garantie est jugée.'] } } })
    monterFiche()
    expect(await screen.findByText('Jugé au 29/12/2026.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Décider la couverture' }))
    const boite = await screen.findByRole('dialog', { name: 'Décider la couverture' })
    fireEvent.click(within(boite).getByRole('radio', { name: /^Couvert/ }))
    fireEvent.change(within(boite).getByLabelText('Fin de couverture, si couvert'), { target: { value: '2026-01-01' } })
    fireEvent.change(within(boite).getByLabelText('Motif (obligatoire)'), { target: { value: 'Geste' } })
    fireEvent.click(within(boite).getByRole('button', { name: 'Enregistrer la décision' }))
    await waitFor(() => expect(savApi.deciderEquipementCouverture).toHaveBeenCalledWith(9,
      { ligne: 'main_oeuvre', verdict: 'couvert', motif: 'Geste', fin: '2026-01-01' }))
    expect(await within(boite).findByText(/La fin précède le jour/)).toBeInTheDocument()
  })

  it('lecture en panne : dite, et relue', async () => {
    savApi.getEquipementCouverture.mockRejectedValueOnce(new Error('coupure'))
    savApi.getEquipementCouverture.mockResolvedValueOnce({ data: couverture() })
    monterFiche()
    expect(await screen.findByText('La couverture n’a pas pu être lue.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Relire la couverture' }))
    expect(await screen.findByRole('list', { name: 'Qui paie ?' })).toBeInTheDocument()
  })
})

describe('EquipementDetail — D17 / XS-F23 deux dates de garantie', () => {
  const deux = (extra = {}) => ({ client_fin: '2031-03-14', fabricant_debut: null, fabricant_fin: null,
    fabricant_source: '', fabricant_plus_court: false, fabricant_fini_client_couvert: false,
    peut_modifier: false, ...extra })
  const sert = (data) => savApi.getDeuxGaranties.mockResolvedValueOnce({ data })
  const COURT = 'Le fabricant s’arrête avant notre garantie au client.'
  const FINI = 'Le fabricant ne couvre plus, alors que le client est encore couvert.'
  const zone = () => screen.findByRole('region', { name: 'Garanties' })

  it('date du fabricant inconnue : « À confirmer », sans avertissement ni saisie', async () => {
    sert(deux())
    monterFiche()
    const z = await zone()
    expect(savApi.getDeuxGaranties).toHaveBeenCalledWith(9)
    expect(z.textContent).toMatch(/Envers le client14\/03\/2031/)
    expect(z.textContent).toMatch(/Par le fabricantÀ confirmer/)
    expect(within(z).queryByText(COURT)).toBeNull()
    expect(within(z).queryByRole('button')).toBeNull()
  })

  it('fabricant plus court, puis déjà fini : deux signaux distincts', async () => {
    sert(deux({ fabricant_debut: '2025-11-02', fabricant_fin: '2030-11-02',
      fabricant_source: 'Facture fournisseur', fabricant_plus_court: true }))
    const vue = monterFiche()
    let z = await zone()
    expect(z.textContent).toMatch(/Par le fabricant02\/11\/2030/)
    expect(within(z).getByText('Depuis le 02/11/2025 · Facture fournisseur')).toBeInTheDocument()
    expect(within(z).getByText(COURT)).toBeInTheDocument()
    expect(within(z).queryByText(FINI)).toBeNull()
    vue.unmount()
    sert(deux({ fabricant_fin: '2026-01-02', fabricant_source: 'Fiche', fabricant_plus_court: true,
      fabricant_fini_client_couvert: true }))
    monterFiche()
    z = await zone()
    expect(within(z).getByText(COURT)).toBeInTheDocument()
    expect(within(z).getByText(FINI)).toBeInTheDocument()
  })

  it('saisie : fin et source obligatoires, rien de prérempli, refus du serveur dit', async () => {
    sert(deux({ peut_modifier: true }))
    savApi.saisirGarantieFabricant
      .mockRejectedValueOnce({ response: { data: { fin: ['La fin précède le départ.'] } } })
      .mockResolvedValueOnce({ data: deux({ peut_modifier: true, fabricant_fin: '2030-11-02',
        fabricant_source: 'Facture' }) })
    monterFiche()
    fireEvent.click(await screen.findByRole('button', { name: 'Saisir la garantie du fabricant' }))
    const fin = screen.getByLabelText('Fin chez le fabricant')
    const source = screen.getByLabelText('Source (obligatoire)')
    const enregistrer = screen.getByRole('button', { name: 'Enregistrer la date du fabricant' })
    expect([fin.value, source.value, screen.getByLabelText('Départ (facultatif)').value]).toEqual(['', '', ''])
    fireEvent.change(fin, { target: { value: '2030-11-02' } })
    expect(enregistrer).toBeDisabled()
    fireEvent.change(source, { target: { value: 'Facture' } })
    fireEvent.click(enregistrer)
    expect(await screen.findByText(/La fin précède le départ/)).toBeInTheDocument()
    fireEvent.click(enregistrer)
    await waitFor(() => expect(savApi.saisirGarantieFabricant)
      .toHaveBeenLastCalledWith(9, { fin: '2030-11-02', source: 'Facture' }))
    expect(await screen.findByRole('button', { name: 'Corriger la garantie du fabricant' })).toBeInTheDocument()
  })
})
