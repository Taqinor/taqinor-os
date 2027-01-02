// Nouveau fichier car : composant neuf
import { describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import DocumentsDuChantier from './DocumentsDuChantier'
import HistoriqueChantier from './HistoriqueChantier'
import { grouperSorties, phraseDuChangement, phraseDuTitre } from './phrases'

const lectures = vi.hoisted(() => ({ getSuiviClient: vi.fn(), getDocumentsVente: vi.fn(), getPieces: vi.fn() }))
vi.mock('../../../api/installationsApi', () => ({ default: { getSuiviClient: lectures.getSuiviClient, getDocumentsVente: lectures.getDocumentsVente } }))
vi.mock('../../../api/gedApi', () => ({ default: { getPieces: lectures.getPieces, getPiecesDemandees: () => Promise.resolve({ data: [] }), getPiecesAttendues: () => Promise.resolve({ data: [] }) } }))
vi.mock('../../../features/ged/droits', () => ({ useDroitGed: () => false, usePeutEnvoyerUnLien: () => false }))

const VENTE = exempleContrat('installations', 'chantier_documents_vente')
const ligne = (id, extra) => ({ id, created_at: '2026-12-01T10:00:00+00:00', user_nom: 'Salma', ...extra })
const solde = (id, extra) => ligne(id, {
  kind: 'note', field: 'reservation_soldee_vente', old_value: 'DEV-1', new_value: `${id}:1`,
  body: `Réservation SKU-${id} soldée par DEV-1`, ...extra,
})

describe('phraseDuChangement', () => {
  const pose = 'Date de pose prévue'
  it.each([
    ['Statut', '—', 'Signé', 'Étape : Signé'],
    ['Statut', 'Signé', 'Matériel commandé', 'Le chantier passe de « Signé » à « Matériel commandé »'],
    [pose, '', '2026-12-24', 'Pose prévue le jeudi 24 décembre'],
    [pose, '2026-12-23', '2026-12-24', 'Pose déplacée au jeudi 24 décembre (avant : mercredi 23 décembre)'],
    [pose, 'mercredi 23 décembre', null, 'Date de pose retirée (avant : mercredi 23 décembre)'],
    ['Technicien', null, 'Reda', 'Technicien : Reda'],
    ['Technicien', 'Salma', 'Reda', 'Technicien : Reda (avant : Salma)'],
    ['Technicien', 'Salma', '—', 'Technicien : effacé (avant : Salma)'],
  ])('%s : %s vers %s', (libelle, avant, apres, attendu) => {
    expect(phraseDuChangement({ libelle, avant, apres })).toBe(attendu)
  })

  it('phraseDuTitre lit « Libellé : A → B » et laisse tout autre titre tel quel', () => {
    expect(phraseDuTitre('Date de pose prévue : — → 2026-12-24')).toBe('Pose prévue le jeudi 24 décembre')
    for (const t of ['Chantier créé', 'Note : appeler le client', 'A → B', 'Statut : A → B → C']) {
      expect(phraseDuTitre(t)).toBe(t)
    }
  })
})

describe('grouperSorties', () => {
  it('six réservations soldées le même jour par la même vente = une ligne, à la place de la première', () => {
    const creation = ligne('c', { kind: 'creation', body: 'Chantier créé' })
    const r = grouperSorties([creation, ...[1, 2, 3, 4, 5, 6].map((i) => solde(i))])
    expect(r).toHaveLength(2)
    expect(r[0]).toBe(creation)
    expect(r[1].texte).toBe('Matériel sorti du stock : 6 lignes par la vente DEV-1')
  })

  it('jour, vente et sens séparent les groupes ; singulier et vente absente', () => {
    const r = grouperSorties([
      solde(1),
      solde(2, { new_value: '2:-1' }),
      solde(3, { old_value: '' }),
      solde(4, { created_at: '2026-11-30T10:00:00+00:00' }),
    ])
    expect(r.map((l) => l.texte)).toEqual([
      'Matériel sorti du stock : 1 ligne par la vente DEV-1',
      'Matériel rendu au stock : 1 ligne par la vente DEV-1',
      'Matériel sorti du stock : 1 ligne',
      'Matériel sorti du stock : 1 ligne par la vente DEV-1',
    ])
  })
})

describe('DocumentsDuChantier', () => {
  it('liste ce que la pastille compte : documents de la vente, comptes rendus, puis les pièces du chantier (DT-38)', async () => {
    lectures.getSuiviClient.mockResolvedValue({ data: { ...exempleContrat('installations', 'chantier_suivi_client'),
      documents: [exempleContrat('installations', 'chantier_suivi_client', 'exemple_document')] } })
    lectures.getDocumentsVente.mockResolvedValue({ data: VENTE })
    lectures.getPieces.mockResolvedValue({ data: [
      { source: 'piece', id: 1, nom: 'attestation.pdf', mime: 'application/pdf', url: '/api/pj/1/', date: '2026-12-24T10:00:00+00:00', auteur: 'Hamza', origine: null }] })
    render(<DocumentsDuChantier id={73} />)
    expect(await screen.findByRole('link', { name: 'Devis accepté' })).toHaveAttribute('href', VENTE.documents[0].url)
    expect(await screen.findByRole('link', { name: 'attestation.pdf' })).toHaveAttribute('href', '/api/pj/1/')
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      'Devis accepté · 01/12/2026', "Reçu de l'acompte · 02/12/2026", "Compte rendu d'intervention · 24/12/2026", expect.stringContaining('PDF · Hamza, 24/12/2026')])
    expect(lectures.getPieces).toHaveBeenCalledWith({ model: 'installations.installation', id: 73 })
  })

  it('sans le droit des montants : devis et reçu annoncés, jamais un lien', async () => {
    cleanup()
    lectures.getSuiviClient.mockResolvedValue({ data: { documents: [] } })
    lectures.getDocumentsVente.mockResolvedValue({ data: exempleContrat('installations', 'chantier_documents_vente', 'exemple_technicien') })
    lectures.getPieces.mockResolvedValue({ data: [] })
    render(<DocumentsDuChantier id={73} />)
    expect((await screen.findAllByRole('listitem')).map((l) => l.textContent)).toEqual([
      'Devis accepté · 01/12/2026 · accès réservé', "Reçu de l'acompte · 02/12/2026 · accès réservé"])
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('une lecture refusée se dit : la liste n’est jamais donnée pour vide', async () => {
    cleanup()
    lectures.getSuiviClient.mockResolvedValue({ data: { documents: [] } })
    lectures.getDocumentsVente.mockRejectedValue({ response: { status: 403 } })
    lectures.getPieces.mockResolvedValue({ data: [] })
    render(<DocumentsDuChantier id={73} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Une partie des documents')
    expect(screen.queryByText(/Aucun document/)).toBeNull()
  })
})

describe('HistoriqueChantier', () => {
  it('rend les lignes en phrases, sans « par ? » ni texte technique', () => {
    const { container } = render(<HistoriqueChantier historique={[
      ligne(10, { kind: 'note', body: 'Client absent' }),
      ligne(11, { kind: 'creation', body: 'Chantier créé', user_nom: null }),
      ligne(12, { kind: 'modification', field: 'statut', field_label: 'Statut', old_value: 'Signé', new_value: 'Posé' }),
      ...[1, 2, 3, 4, 5, 6].map((i) => solde(i)),
    ]} />)
    const texte = container.textContent
    expect(texte).toContain('📝 Note\u00a0: Client absent— par Salma · ')
    expect(texte).toContain('✨ Chantier créé— ')
    expect(texte).toContain('✏️ Le chantier passe de « Signé » à « Posé »')
    expect(texte.match(/Matériel sorti du stock : 6 lignes par la vente DEV-1/g)).toHaveLength(1)
    expect(texte).not.toContain('par ?')
    expect(texte).not.toContain('soldée')
  })

  it('saisie, Entrée et « Noter » remontent à l’appelant', async () => {
    const onNote = vi.fn()
    const onEnvoyer = vi.fn()
    render(<HistoriqueChantier note="" onNote={onNote} onEnvoyer={onEnvoyer} peutNoter />)
    const champ = screen.getByRole('textbox', { name: 'Écrire une note' })
    expect(champ).toHaveAttribute('placeholder', 'Écrire une note…')
    await userEvent.type(champ, 'a')
    expect(onNote).toHaveBeenCalledWith('a')
    await userEvent.type(champ, '{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Noter' }))
    expect(onEnvoyer).toHaveBeenCalledTimes(2)
  })

  it('sans droit de noter : ni champ ni bouton, et l’historique vide est dit', () => {
    render(<HistoriqueChantier peutNoter={false} />)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Aucune activité pour le moment.')).toBeInTheDocument()
  })
})
