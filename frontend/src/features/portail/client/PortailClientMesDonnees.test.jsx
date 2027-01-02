import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

/* ADOC141 — recherche du shell client + export « Mes données »
   (contrat recherche_portail.json ; l'export est un binaire). */

vi.mock('../../../api/portailApi', () => ({
  default: {
    recherche: vi.fn(),
    devis: { liste: vi.fn(), pdfUrl: () => '#' },
    exportMesDonneesUrl: () => '/api/django/portail/client/mes-donnees/export/',
  },
}))

import portailApi from '../../../api/portailApi'
import PortailClientRecherche from './PortailClientRecherche.jsx'
import PortailClientDevis from './PortailClientDevis.jsx'
import PortailClientMesDonnees from './PortailClientMesDonnees.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderRecherche() {
  return render(
    <MemoryRouter><ThemeProvider><PortailClientRecherche /></ThemeProvider></MemoryRouter>,
  )
}

describe('PortailClientRecherche — ADOC141', () => {
  it('« 0012 » affiche le groupe Devis, le résultat mène à ce devis, pas seulement à la liste (PT-37)', async () => {
    portailApi.recherche.mockResolvedValue(reponseContrat('portail', 'recherche_portail'))
    renderRecherche()
    fireEvent.change(screen.getByLabelText('Rechercher dans mon espace'), { target: { value: '0012' } })
    fireEvent.click(screen.getByRole('button', { name: /Rechercher/ }))
    await waitFor(() => expect(portailApi.recherche).toHaveBeenCalledWith('0012'))
    const lien = await screen.findByRole('link', { name: 'DEV-202609-0012' })
    expect(lien.getAttribute('href')).toBe('/portail/client/devis#devis-413')
    expect(screen.getByRole('region', { name: 'Devis' })).toBeTruthy()
    // les groupes vides n'affichent rien
    expect(screen.queryByRole('region', { name: 'Factures' })).toBeNull()
  })

  it('PT-37 — toucher un résultat amène la carte trouvée à l’écran et ferme les résultats', async () => {
    const defiler = vi.fn()
    Element.prototype.scrollIntoView = defiler
    try {
      portailApi.recherche.mockResolvedValue(reponseContrat('portail', 'recherche_portail'))
      portailApi.devis.liste.mockResolvedValue(reponseContrat('portail', 'mes_devis_liste'))
      render(
        <MemoryRouter><ThemeProvider>
          <PortailClientRecherche />
          <Routes><Route path="/portail/client/devis" element={<PortailClientDevis />} /><Route path="*" element={null} /></Routes>
        </ThemeProvider></MemoryRouter>,
      )
      const toucher = async () => {
        fireEvent.change(screen.getByLabelText('Rechercher dans mon espace'), { target: { value: '0012' } })
        fireEvent.click(screen.getByRole('button', { name: /Rechercher/ }))
        fireEvent.click(await screen.findByRole('link', { name: 'DEV-202609-0012' }))
      }
      await toucher()
      await waitFor(() => expect(document.activeElement).toHaveAttribute('id', 'devis-413'))
      expect(defiler).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('region', { name: 'Devis' })).toBeNull()
      await toucher() // la même liste, déjà ouverte
      await waitFor(() => expect(defiler).toHaveBeenCalledTimes(2))
    } finally { delete Element.prototype.scrollIntoView }
  })

  it('un mot vide n’appelle pas le serveur et n’affiche rien', async () => {
    portailApi.recherche.mockResolvedValue(reponseContrat('portail', 'recherche_portail', 'exemple_vide'))
    renderRecherche()
    fireEvent.click(screen.getByRole('button', { name: /Rechercher/ }))
    expect(portailApi.recherche).not.toHaveBeenCalled()
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('aucun résultat : message, pas de groupe', async () => {
    portailApi.recherche.mockResolvedValue(reponseContrat('portail', 'recherche_portail', 'exemple_vide'))
    renderRecherche()
    fireEvent.change(screen.getByLabelText('Rechercher dans mon espace'), { target: { value: 'zzz' } })
    fireEvent.click(screen.getByRole('button', { name: /Rechercher/ }))
    expect(await screen.findByText('Aucun résultat.')).toBeTruthy()
  })
})

describe('PortailClientMesDonnees — ADOC141', () => {
  it('le bouton Exporter pointe sur l’export zip du serveur', () => {
    render(<MemoryRouter><ThemeProvider><PortailClientMesDonnees /></ThemeProvider></MemoryRouter>)
    const lien = screen.getByRole('link', { name: /Exporter mes données/ })
    expect(lien.getAttribute('href')).toBe('/api/django/portail/client/mes-donnees/export/')
    expect(lien.hasAttribute('download')).toBe(true)
  })
})
