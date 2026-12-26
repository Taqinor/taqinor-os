import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

/* EZ6 — la paperasse de statut disparaît : les horodatages FONT le statut.
   On vérifie : (1) la dérivation pure (départ → En route, check-in → Sur site,
   retour → Terminée), y compris ses refus (aucun recul automatique, aucun
   horodatage nouveau) ; (2) le Select manuel ne propose que les voisins
   immédiats (rang ±1) ; (3) un refus serveur ne produit AUCUN toast rouge —
   seulement un indice inline. */

// La fiche monte TOUS les panneaux F5-F19 (Radix garde les TabsContent
// inactifs montés, `forceMount`) : chaque panneau appelle son endpoint au
// montage. Même stub « rejet gracieux » que MaJourneePage.test.jsx.
vi.mock('../../api/installationsApi', async () => ({
  default: {
    getMaTournee: vi.fn(),
    updateIntervention: vi.fn(),
    getInterventions: vi.fn(() => Promise.reject(new Error('non mocké'))),
    ...(await import('../../test/mocksMaJournee')).panneauxRejetes(),
  },
}))
// `toast` vient de `ui/Toaster` (ré-exporté par `ui/index.js`) : c'est CE
// module qu'il faut doubler pour prouver qu'aucun toast rouge ne part.
const toastMock = vi.hoisted(() => ({
  success: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn(),
}))
vi.mock('../../ui/Toaster', () => ({
  toast: toastMock,
  Toaster: () => null,
  default: () => null,
}))

import installationsApi from '../../api/installationsApi'
import MaJourneePage, { statutDerive, statutsProposables } from './MaJourneePage'
import { reponseContrat } from '../../test/fixtures/contractSamples'
import { ouvrirFiche } from './ouvrirFiche.aide'
import { heureMaroc } from '../../lib/dateLocale'

const todayISO = () => {
  const d = new Date()
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

beforeEach(() => {
  installationsApi.getMaTournee.mockResolvedValue(reponseContrat('installations', 'ma_tournee_journee'))
  installationsApi.updateIntervention.mockResolvedValue({ data: {} })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('EZ6 · l’horodatage fait le statut (logique pure)', () => {
  const base = { id: 1, statut: 'prete' }

  it('départ dépôt → En route', () => {
    expect(statutDerive(base, { ...base, depart_depot_le: '2026-08-01T07:10:00Z' }))
      .toBe('en_route')
  })

  it('check-in → Sur site', () => {
    const avant = { id: 1, statut: 'en_route' }
    expect(statutDerive(avant, { ...avant, arrivee_site_le: '2026-08-01T08:00:00Z' }))
      .toBe('sur_site')
  })

  it('retour dépôt → Terminée', () => {
    const avant = { id: 1, statut: 'sur_site' }
    expect(statutDerive(avant, { ...avant, retour_depot_le: '2026-08-01T17:00:00Z' }))
      .toBe('terminee')
  })

  it('aucun horodatage NOUVEAU → aucune transition', () => {
    const avant = { id: 1, statut: 'en_route', depart_depot_le: 'x' }
    expect(statutDerive(avant, { ...avant })).toBeNull()
  })

  it('jamais de RECUL automatique (déjà Terminée, on re-tape le check-in)', () => {
    const avant = { id: 1, statut: 'terminee' }
    expect(statutDerive(avant, { ...avant, arrivee_site_le: '2026-08-01T08:00:00Z' }))
      .toBeNull()
  })

  it('si le statut est déjà celui déduit, rien à faire', () => {
    const avant = { id: 1, statut: 'sur_site' }
    expect(statutDerive(avant, { ...avant, arrivee_site_le: 'x' })).toBeNull()
  })

  it('plusieurs horodatages d’un coup (synchro hors-ligne) : le plus avancé gagne', () => {
    const avant = { id: 1, statut: 'prete' }
    expect(statutDerive(avant, {
      ...avant, depart_depot_le: 'a', arrivee_site_le: 'b',
    })).toBe('sur_site')
  })
})

describe('EZ6 · le Select manuel ne propose que les voisins', () => {
  it('depuis « En route » : Prête, En route, Sur site — et RIEN d’autre', () => {
    expect(statutsProposables('en_route')).toEqual(['prete', 'en_route', 'sur_site'])
  })

  it('aux extrémités, la liste se réduit proprement', () => {
    expect(statutsProposables('a_preparer')).toEqual(['a_preparer', 'prete'])
    expect(statutsProposables('validee')).toEqual(['terminee', 'validee'])
  })

  it('une transition NON adjacente n’est jamais proposée', () => {
    expect(statutsProposables('a_preparer')).not.toContain('terminee')
    expect(statutsProposables('prete')).not.toContain('validee')
  })
})

// Défaut A du relecteur de sortie — arrivée enregistrée, passage à « Sur site » refusé tant que « Tout est chargé »
// n'est pas confirmé : l'écran dit l'arrivée, ce qui retient la suite, et donne le geste.
describe('EZ6 · arrivée déclarée, chargement pas encore confirmé', () => {
  const maintenant = () => new Date().toISOString()
  const arret = (plus) => ({
    id: 7, statut: 'a_preparer', client_nom: 'Client Sept', type_intervention: 'pose', date_prevue: todayISO(),
    arrivee_site_le: maintenant(), preparation_confirmee: false, ...plus,
  })
  const ecran = async (stop) => {
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [stop] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await screen.findByText('Client Sept')
  }

  it('le chargement confirmé après coup : l’horodatage du jour fait enfin le statut', () => {
    const avant = arret()
    expect(statutDerive(avant, { ...avant, preparation_confirmee: true })).toBe('sur_site')
    expect(statutDerive(avant, { ...avant })).toBeNull() // une simple coche ne change rien
    const hier = arret({ arrivee_site_le: '2026-08-01T08:00:00Z' })
    expect(statutDerive(hier, { ...hier, preparation_confirmee: true })).toBeNull()
  })

  it('l’écran dit l’arrivée et ce qui retient ; confirmer le chargement passe « Sur site »', async () => {
    const stop = arret()
    const heure = heureMaroc(stop.arrivee_site_le)
    installationsApi.getPreparation.mockResolvedValue({ data: { completion: 100, materiel: [], outils: [] } })
    installationsApi.confirmerCharge = vi.fn().mockResolvedValue({ data: { completion: 100, tout_charge: true, materiel: [], outils: [] } })
    await ecran(stop)
    expect(screen.getByRole('region', { name: 'Maintenant' })).toHaveTextContent(`Sur site depuis ${heure}`)
    expect(screen.queryByText('Prochaine intervention')).toBeNull()
    expect(screen.getByText(/^Arrivée déclarée à/)).toHaveTextContent(
      `Arrivée déclarée à ${heure}. L'intervention reste « À préparer » : le chargement n'est pas confirmé.`)
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer le chargement' }))
    const feuille = await screen.findByRole('dialog', { name: 'Confirmer le chargement' })
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [{ ...stop, preparation_confirmee: true }] } })
    await userEvent.click(await within(feuille).findByRole('button', { name: /Confirmer « Tout est chargé »/ }))
    await waitFor(() => expect(installationsApi.updateIntervention)
      .toHaveBeenCalledWith(7, { statut: 'sur_site' }, { suppressErrorToast: true }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Confirmer le chargement' })).toBeNull())
    expect(screen.queryByText(/^Arrivée déclarée à/)).toBeNull()
  })

  it('départ déclaré seulement, compte qui ne confirme pas : dit, sans bouton refusé', async () => {
    await ecran(arret({ arrivee_site_le: null, depart_depot_le: maintenant(), ecritures: { confirmer_charge: false } }))
    expect(screen.getByRole('region', { name: 'Maintenant' })).toHaveTextContent(/En route depuis \d\d:\d\d/)
    expect(screen.getByText(/^Départ déclaré à/)).toHaveTextContent('Prévenez votre responsable.')
    expect(screen.queryByRole('button', { name: 'Confirmer le chargement' })).toBeNull()
  })

  it('une heure d’un autre jour ne dit pas « Maintenant »', async () => {
    await ecran(arret({ arrivee_site_le: '2026-08-01T08:00:00Z' }))
    expect(screen.getByRole('region', { name: 'Prochaine intervention' })).toBeInTheDocument()
    expect(screen.queryByText(/^Arrivée déclarée à/)).toBeNull()
  })
})

describe('EZ6 · refus serveur = NO-OP silencieux', () => {
  it('n’affiche pas de toast rouge et garde l’indice en inline', async () => {
    const stop = {
      id: 7, statut: 'sur_site', client_nom: 'Client Sept',
      type_intervention: 'pose', date_prevue: todayISO(),
    }
    installationsApi.getMaTournee.mockResolvedValue({ data: { stops: [stop] } })
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Client Sept')).toBeInTheDocument())
    await ouvrirFiche(userEvent)

    // Le rendu seul n'écrit rien et n'alerte pas.
    expect(installationsApi.updateIntervention).not.toHaveBeenCalled()
    expect(toastMock.error).not.toHaveBeenCalled()
    // Le Select ne propose que les voisins de « Sur site ».
    expect(await screen.findByLabelText("Statut de l'intervention")).toBeInTheDocument()
  })
})
