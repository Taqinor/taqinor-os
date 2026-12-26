import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { Table } from './Table.jsx'
import DocumentsArchive from './DocumentsArchive'

const { archive, get } = vi.hoisted(() => ({ archive: vi.fn(), get: vi.fn() }))
vi.mock('../../api/reportingApi', () => ({ default: { getArchiveChantier: archive } }))
vi.mock('../../api/axios', () => ({ default: { get } }))
vi.mock('../../features/ventes/PdfCanvas', () => ({ default: () => <p>page du PDF</p> }))

/* J146 — Primitif de tableau partagé du reporting. */
describe('Table (primitif reporting J146)', () => {
  const columns = [
    { key: 'client', header: 'Client', cell: (r) => r.client },
    { key: 'total', header: 'Total', align: 'right', cell: (r) => `${r.total} DH` },
  ]
  const rows = [
    { client: 'ACME', total: 1000 },
    { client: 'Globex', total: 2000 },
  ]

  it('rend en-têtes et lignes', () => {
    render(<Table columns={columns} rows={rows} aria-label="Créances" />)
    expect(screen.getByRole('columnheader', { name: 'Client' })).toBeInTheDocument()
    expect(screen.getByText('ACME')).toBeInTheDocument()
    expect(screen.getByText('2000 DH')).toBeInTheDocument()
  })

  it('passe l\'index à cell()', () => {
    render(
      <Table
        columns={[{ key: 'n', header: 'N°', cell: (r, i) => `#${i}` }]}
        rows={rows}
        aria-label="Index"
      />,
    )
    expect(screen.getByText('#0')).toBeInTheDocument()
    expect(screen.getByText('#1')).toBeInTheDocument()
  })

  it('affiche l\'état vide quand rows est vide', () => {
    render(<Table columns={columns} rows={[]} empty={<span>Rien à afficher</span>} aria-label="Vide" />)
    expect(screen.getByText('Rien à afficher')).toBeInTheDocument()
  })

  it('enveloppe la table dans un conteneur scrollable (overflow-x-auto)', () => {
    const { container } = render(<Table columns={columns} rows={rows} aria-label="Scroll" />)
    expect(container.querySelector('.overflow-x-auto')).toBeTruthy()
  })

  it("n'a aucune violation d'accessibilité détectable", async () => {
    const { container } = render(
      <Table columns={columns} rows={rows} aria-label="Créances" caption="Table des créances" />,
    )
    const results = await axe(container)
    expect(results.violations).toEqual([])
  })
})

describe('Archive documentaire — aperçu d’un document', () => {
  const ouvrir = async () => {
    archive.mockResolvedValue({ data: { count: 1, documents: [
      { type: 'devis', reference: 'DEV-202612-0079', date: '2026-12-25', has_pdf: true, download_url: '/api/django/ventes/devis/79/proposal/' },
    ] } })
    render(<DocumentsArchive kind="chantier" id={79} />)
    fireEvent.click(await screen.findByRole('button', { name: /Aperçu/ }))
  }

  it('le document a une vraie hauteur de lecture, et Échap ferme la fenêtre', async () => {
    get.mockResolvedValue({ data: new Blob(['%PDF'], { type: 'application/pdf' }) })
    await ouvrir()
    const page = await screen.findByText('page du PDF')
    // La hauteur vient de cette zone : sans elle, l'aperçu se réduisait à une bande.
    expect(page.closest('.apx-pdf-preview')).not.toBeNull()
    expect(screen.getByRole('dialog', { name: 'Devis DEV-202612-0079' })).toBeInTheDocument()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('« Aperçu » seulement sur ce que le compte peut ouvrir', async () => {
    archive.mockResolvedValue({ data: { count: 3, documents: [
      { type: 'devis', reference: 'DEV-1', has_pdf: true, peut_ouvrir: false, download_url: '/api/django/ventes/devis/1/proposal/' },
      { type: 'bon_commande', reference: 'BC-1', has_pdf: false, peut_ouvrir: false, download_url: null },
      { type: 'pv_reception', reference: 'CH-1', has_pdf: true, peut_ouvrir: true, download_url: '/api/django/documents/chantiers/1/pv-reception/' },
    ] } })
    render(<DocumentsArchive kind="chantier" id={1} />)
    const ligne = async (ref) => (await screen.findByText(ref)).closest('tr')
    expect(within(await ligne('DEV-1')).queryByRole('button')).toBeNull()
    expect(await ligne('DEV-1')).toHaveTextContent('Pas accessible avec votre compte')
    expect(await ligne('BC-1')).toHaveTextContent('Pas de PDF')
    expect(within(await ligne('CH-1')).getByRole('button', { name: /Aperçu/ })).toBeInTheDocument()
  })

  it('un refus se lit, avec la raison du serveur', async () => {
    const detail = 'Vous n’avez pas la permission de lire ce document.'
    get.mockRejectedValue({ response: { status: 403, data: new Blob([JSON.stringify({ detail })], { type: 'application/json' }) } })
    await ouvrir()
    expect(await screen.findByText(detail)).toBeInTheDocument()
  })
})
