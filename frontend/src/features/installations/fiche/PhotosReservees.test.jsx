// Nouveau fichier car : règle neuve partagée par la fiche et la réception (sortie de lot 5, D3)
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import FilChantier from './FilChantier'
import Verifications from '../reception/Verifications'

const ADMIN_VENTES = { user: { portee: 'interne' }, role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_voir', 'ventes_creer'] }
const TECHNICIEN = { user: { portee: 'interne' }, role: 'normal', role_nom: 'Technicien', permissions: ['intervention_gerer'] }
const sous = (auth, noeud) => render(<Provider store={configureStore({ reducer: { auth: () => auth } })}>{noeud}</Provider>)

const fil = {
  compteurs: {},
  entrees: [{ id: 'p1', genre: 'photo', date_heure: '2026-12-22T10:00:00+01:00', titre: '3 photos ajoutées',
    vignettes: [{ id: 1, url: '/api/django/records/attachments/1/download/', nom: 'Toit' }] }],
}
const verifs = (
  <Verifications id={101} courant="non" lecture={{ fiche: null, points: [{ cle: 'x', titre: 'Essai', etat: 'oui', mot: 'conforme' }] }}
    bilan={{ compte: null, complet: false, refuses: null }} resultat={null} dateEssai={null} agricole
    reception={{ chantier_nettoye: { id: 9, url: '/api/django/installations/interventions/7/photos/9/fichier/', ajoutee_le: '2026-12-22T10:00:00+01:00' } }} />
)

describe('D3 — une photo que le serveur refuse à ce profil n’est jamais demandée', () => {
  it.each([['fil de la fiche', <FilChantier key="f" fil={fil} />], ['réception', verifs]])('Admin Ventes, %s : la phrase, aucune image ni lien', (_ou, noeud) => {
    const { container } = sous(ADMIN_VENTES, noeud)
    expect(screen.getByText('Photos réservées à l’équipe du chantier')).toBeInTheDocument()
    expect(container.querySelector('img, a[href*="attachments"], a[href*="fichier"]')).toBeNull()
  })

  it.each([['fil de la fiche', <FilChantier key="f" fil={fil} />], ['réception', verifs]])('Technicien, %s : la photo est montrée', (_ou, noeud) => {
    const { container } = sous(TECHNICIEN, noeud)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(screen.queryByText('Photos réservées à l’équipe du chantier')).toBeNull()
  })
})
