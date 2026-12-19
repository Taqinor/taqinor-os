// Nouveau fichier car : vue neuve (ACHT1321, vue « Matériel » de tous les chantiers).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const mocks = vi.hoisted(() => ({ get: vi.fn(), commanderBesoin: vi.fn(), peutAcheter: true }))

vi.mock('../../stock/useVoitPrixAchat', () => ({ usePermissionAchats: () => mocks.peutAcheter }))
vi.mock('../../../api/installationsApi', () => ({
  default: {
    getChantiersMateriel: (...a) => mocks.get(...a),
    commanderBesoin: (...a) => mocks.commanderBesoin(...a),
  },
}))

import MaterielChantiers from './MaterielChantiers'

const reponse = (modif) => {
  const r = structuredClone(reponseContrat('installations', 'chantiers_materiel'))
  if (modif) modif(r.data)
  return r
}
const rendre = async (r = reponse()) => {
  mocks.get.mockResolvedValue(r)
  const vue = render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
  await screen.findByText('À commander maintenant')
  return vue
}

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.peutAcheter = true })

describe('MaterielChantiers — contrat chantiers_materiel.json', () => {
  it('aucun prix rendu, même si la réponse en portait un', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_commander.forEach((a) => { a.prix_achat = 1234.5; a.prix_achat_min = 1234 })
    }))
    const texte = container.textContent
    expect(texte).not.toMatch(/1\s?234/)
    expect(texte).not.toMatch(/\b(DH|MAD|HT|TTC)\b|€/)
  })

  it('un seul bouton or : « Préparer la commande (3 articles) »', async () => {
    const { container } = await rendre()
    const ors = container.querySelectorAll('.mat-bouton-or')
    expect(ors).toHaveLength(1)
    expect(ors[0].textContent).toBe('Préparer la commande (3 articles)')
  })

  it('un chantier sans nomenclature dit « à renseigner », jamais « complet »', async () => {
    await rendre(reponse((d) => {
      const c = d.chantiers.find((x) => x.etat === 'complet')
      Object.assign(c, { etat: 'sans_nomenclature', articles_ok: null, articles_total: null, ligne_etat: null })
    }))
    const ligne = screen.getByText('Nomenclature vide : à renseigner').closest('li')
    expect(within(ligne).queryByText(/complet/i)).toBeNull()
  })

  it('sans le droit d’acheter : aucun geste de commande, la raison est dite', async () => {
    mocks.peutAcheter = false
    const { container } = await rendre()
    expect(container.querySelector('.mat-bouton-or')).toBeNull()
    expect(screen.queryByRole('button', { name: /Commander les manques/ })).toBeNull()
    expect(screen.getByText(/réservé aux personnes qui ont le droit d.acheter/)).toBeTruthy()
  })

  it('« Préparer la commande » ouvre le geste existant commander-besoin, un appel par chantier', async () => {
    mocks.commanderBesoin
      .mockResolvedValueOnce({ data: { bons_commande: [{ id: 9, reference: 'BCF-2026-0009', fournisseur_nom: 'Fournisseur A' }] } })
      .mockResolvedValueOnce({ data: { bons_commande: [{ id: 10, reference: 'BCF-2026-0010', fournisseur_nom: null }] } })
    const { container } = await rendre()
    const u = userEvent.setup()
    await u.click(container.querySelector('.mat-bouton-or'))
    expect(within(screen.getByRole('dialog')).getByText(/Vous relisez la commande avant tout envoi/)).toBeTruthy()
    expect(mocks.commanderBesoin).not.toHaveBeenCalled()
    await u.click(screen.getByRole('button', { name: 'Créer les bons en brouillon' }))
    await screen.findByText('2 bons de commande créés en brouillon')
    expect(screen.getByRole('link', { name: 'BCF-2026-0009' })).toBeTruthy()
    expect(mocks.commanderBesoin).toHaveBeenCalledWith(103, { produits: [81, 12] })
    expect(mocks.commanderBesoin).toHaveBeenCalledWith(105, { produits: [82] })
  })
})
