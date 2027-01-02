import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd } from 'node:process'
import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ADRESSES_CLIENT, estAdresseClient, PAGES_CLIENT } from './adresses'
import HorsDuClient from './HorsDuClient'

// Chaque page remplacée par un témoin qui dit son propre chemin sous `src/`.
vi.mock('../../portail/dossier/DossierClientPage', () => ({ default: () => 'features/portail/dossier/DossierClientPage.jsx' }))
vi.mock('../../../pages/installations/InterventionSuiviPublicPage', () => ({ default: () => 'pages/installations/InterventionSuiviPublicPage.jsx' }))
vi.mock('../../../pages/installations/InterventionRapportPublicPage', () => ({ default: () => 'pages/installations/InterventionRapportPublicPage.jsx' }))
vi.mock('../../../pages/sav/TicketSuiviPage', () => ({ default: () => 'pages/sav/TicketSuiviPage.jsx' }))
vi.mock('../../../pages/sav/EquipementSignalerPage', () => ({ default: () => 'pages/sav/EquipementSignalerPage.jsx' }))
vi.mock('../../../pages/ventes/factureList/PagePaiementPublic', () => ({ default: () => 'pages/ventes/factureList/PagePaiementPublic.jsx' }))
vi.mock('../../../pages/installations/contrats/ActePublicPage', () => ({ default: () => 'pages/installations/contrats/ActePublicPage.jsx' }))
vi.mock('../../../pages/visites/PreVisitePublicPage', () => ({ default: () => 'pages/visites/PreVisitePublicPage.jsx' }))
vi.mock('../../../pages/crm/PublicBookingPage', () => ({ default: () => 'pages/crm/PublicBookingPage.jsx' }))
vi.mock('../../../pages/ged/PublicSignaturePage', () => ({ default: ({ mode }) => <><p>pages/ged/PublicSignaturePage.jsx</p><p>{`mode ${mode}`}</p></> }))
vi.mock('../../../pages/ged/PublicPartagePage', () => ({ default: () => 'pages/ged/PublicPartagePage.jsx' }))
vi.mock('../../../pages/ged/PublicDepotPage', () => ({ default: () => 'pages/ged/PublicDepotPage.jsx' }))
vi.mock('../../portail/PortailInvitationAccepter', () => ({ default: () => 'features/portail/PortailInvitationAccepter.jsx' }))

const src = (f) => join(cwd(), 'src', f)

describe('POI-2 — entrée des liens client', () => {
  it.each(Object.entries(PAGES_CLIENT))('%s affiche la page que le préchargement annonce', async (adresse, page) => {
    expect(existsSync(src(page)), page).toBe(true)
    window.history.pushState({}, '', adresse.replace(':token', 'jeton'))
    vi.resetModules() // le routeur du client lit l'adresse à son chargement
    const { default: AppliClient } = await import('./AppliClient')
    render(<AppliClient />)
    expect(await screen.findByText(page)).toBeInTheDocument()
    if (adresse.startsWith('/ged/sign')) expect(screen.getByText(adresse.includes('signataire') ? 'mode signataire' : /^mode undefined$/)).toBeInTheDocument()
  })

  it('chaque page est dans la feuille de styles du client', () => {
    const css = readFileSync(src('features/lien/entree/client.css'), 'utf8')
    const sources = [...css.matchAll(/@source "((?:\.\.\/)+)([^"]+)"/g)]
      .map((m) => ({ '../': 'features/lien/', '../../': 'features/', '../../../': '' }[m[1]] + m[2]).replace(/\*\*.*$/, ''))
    for (const page of Object.values(PAGES_CLIENT)) expect(sources.some((s) => page.startsWith(s)), page).toBe(true)
  })

  it('une adresse de l’application est redemandée au serveur, avec ses paramètres', async () => {
    const ouvrir = vi.fn()
    const routeur = createMemoryRouter([{ path: '*', element: <HorsDuClient ouvrir={ouvrir} /> }], { initialEntries: ['/login?next=%2Fa#b'] })
    render(<RouterProvider router={routeur} />)
    await waitFor(() => expect(ouvrir).toHaveBeenCalledWith('/login?next=%2Fa#b'))
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de votre page…')
  })

  it('un lien abîmé le dit, sans se recharger sans fin', () => {
    const ouvrir = vi.fn()
    const routeur = createMemoryRouter([{ path: '*', element: <HorsDuClient servie="/intervention/jeton/reste" ouvrir={ouvrir} /> }],
      { initialEntries: ['/intervention/jeton/reste'] })
    render(<RouterProvider router={routeur} />)
    expect(screen.getByRole('heading', { name: 'Ce lien est incomplet' })).toBeInTheDocument()
    expect(ouvrir).not.toHaveBeenCalled()
  })

  it('les liens déjà envoyés, anciens formats compris, reçoivent la page du client ; les écrans de l’équipe, jamais', () => {
    for (const adresse of ADRESSES_CLIENT) {
      const lien = adresse.replace(':token', 'r20260901_zhFDbpVJ5Za-S4uBjvmD1JMG')
      expect([estAdresseClient(lien), estAdresseClient(`${lien}/`)], lien).toEqual([true, true])
      // abîmé (segment en trop) : la page du client le dit, jamais « Se connecter »
      if (lien !== adresse) expect(estAdresseClient(`${lien}/abc`), lien).toBe(true)
    }
    for (const bureau of ['/', '/login', '/dashboard', '/interventions', '/interventions/12', '/dossiers/4', '/equipements/4',
      '/portail/client', '/portail/client/devis', '/ged/partage', '/ged/depot', '/ged', '/ged/signatures', '/ged/signature', '/dossier', '/portail/invitation/accepter/abc', '/assets/client-abc.js', '/client.html']) {
      expect(estAdresseClient(bureau), bureau).toBe(false)
    }
  })

  it('l’attente de l’écran est la même que celle du HTML brut : rien ne saute', () => {
    const html = readFileSync(join(cwd(), 'client.html'), 'utf8')
    expect(html).toContain('<p role="status" style="margin:0;padding:24px 20px;font:500 14px system-ui,sans-serif">Chargement de votre page…</p>')
  })
})
