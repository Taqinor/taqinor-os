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
