import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Forbidden } from './Forbidden'
import { NOMS_DES_DROITS } from './nomsDesDroits'
import { adresseRefus } from '../router/moduleGating'

/* TP-30 — la page de refus dit ce qui manque et laisse revenir en arrière. */
const ouvrir = (adresse) => {
  window.history.pushState({}, '', adresse)
  render(<Forbidden />)
}

describe('Page « Accès refusé »', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('nomme en clair le droit qui manque, jamais son code', () => {
    ouvrir('/403?droit=journal_activite_voir')
    expect(screen.getByText(/le droit « Voir le journal d’activité »/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('journal_activite_voir')
  })

  it.each([['admin', /réservée à la direction/], ['responsable', /réservée aux responsables/]])(
    'palier « %s » : dit à qui la page est réservée', (reserve, phrase) => {
      ouvrir(`/403?reserve=${reserve}`)
      expect(screen.getByText(phrase)).toBeInTheDocument()
    })

  it.each(['/403', '/403?droit=inconnu_x', '/403?droit=toString'])(
    '%s : la phrase générale, sans rien recopier de l’adresse', (adresse) => {
      ouvrir(adresse)
      expect(screen.getByText(/Votre rôle ne permet pas/)).toBeInTheDocument()
      expect(document.body).not.toHaveTextContent('inconnu_x')
    })

  it('« Page précédente » revient en arrière', () => {
    const retour = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    ouvrir('/403')
    fireEvent.click(screen.getByRole('button', { name: 'Page précédente' }))
    expect(retour).toHaveBeenCalledOnce()
  })

  it('tout droit qui garde une route ou un menu a son nom en clair', () => {
    const configs = Object.values(import.meta.glob('/src/**/module.config.jsx', {
      query: '?raw', import: 'default', eager: true,
    })).join('\n')
    const codes = new Set([
      ...[...configs.matchAll(/\bperm: '(\w+)'/g)].map((m) => m[1]),
      ...[...configs.matchAll(/\bpermModule: '(\w+)'/g)].map((m) => `${m[1]}_voir`),
    ])
    expect(codes.size).toBeGreaterThan(5)
    expect([...codes].filter((c) => !NOMS_DES_DROITS[c])).toEqual([])
  })
})

describe('adresseRefus — la raison portée par l’adresse', () => {
  it.each([
    [{ roles: ['admin'] }, 'responsable', '/403?reserve=admin'],
    [{ roles: ['responsable', 'admin'] }, 'normal', '/403?reserve=responsable'],
    [{ roles: ['responsable', 'admin'], perm: 'crm_voir' }, 'responsable', '/403?droit=crm_voir'],
    [{ roles: ['admin'], perm: 'crm_voir' }, 'responsable', '/403?reserve=admin'],
    [{ permModule: 'stock' }, 'normal', '/403?droit=stock_voir'],
    [{}, 'normal', '/403'],
  ])('%o vu par « %s » → %s', (entree, palier, adresse) => {
    expect(adresseRefus(entree, palier)).toBe(adresse)
  })
})
