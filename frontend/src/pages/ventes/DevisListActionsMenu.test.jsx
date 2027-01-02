import { describe, it, expect, vi } from 'vitest'

// QX27 / V-E-10 — la rangée porte UN bouton, celui qui fait avancer la vente ; les gestes secondaires sont dans le
// menu « ••• ». Le menu et la table des actions sont EXÉCUTÉS, jamais lus dans leur source.
vi.mock('../../api/ventesApi.js', () => ({ default: {} }))

import { menuDevis } from './devisList/actionsDevis.js'
import { actionPrincipale } from './devisList/actionPrincipale.js'

const DROITS = { peutModifier: true, peutPdf: true, peutCreer: true, canValiderVente: true, role: 'admin' }
const devis = (extra) => ({ id: 1, reference: 'DEV-1', is_active: true, version: 1, remise_globale: '0', ...extra })
const libelles = (d) => {
  const menu = menuDevis(d, { ...DROITS, selectedIds: [] })
  return [...menu.tete, ...menu.groupes.flatMap((g) => g.entrees), ...menu.fin].map((e) => e.libelle)
}

describe('QX27 — les gestes secondaires sont dans le menu de la ligne', () => {
  it('un brouillon avec remise : e-mail, supérieur et approbation', () => {
    expect(libelles(devis({ statut: 'brouillon', remise_globale: '12' }))).toEqual(
      expect.arrayContaining(['Envoyer par email', 'Contacter mon supérieur', 'Approuver la remise']))
  })

  it('un devis accepté que le serveur dit révisable : « Réviser (nouvelle version) »', () => {
    expect(libelles(devis({ statut: 'accepte', revision_possible: true }))).toContain('Réviser (nouvelle version)')
  })
})

describe('V-E-10 — un seul bouton direct par état', () => {
  const facturable = { est_tete: true, peut: { facturer_acompte: true } }
  it.each([
    ['brouillon', {}, 'Envoyer'],
    ['envoye', {}, 'Relancer'],
    ['accepte', { vente: facturable }, 'Facturer'],
    ['refuse', {}, 'Voir le PDF'],
  ])('%s', (statut, extra, attendu) => {
    expect(actionPrincipale(devis({ statut, ...extra }), DROITS).libelle).toBe(attendu)
  })

  it('sans aucun droit, aucun bouton', () => {
    expect(actionPrincipale(devis({ statut: 'brouillon' }), { peutModifier: false, peutPdf: false })).toBeNull()
  })
})
