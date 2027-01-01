// @vitest-environment jsdom
// L5F-128 — « Aucun lead ne correspond » n'est écrit que si c'est vrai : toutes
// les vues passent par ce seul état vide.
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import EtatVideVueLeads from './EtatVideVueLeads'
import CarteView from './CarteView'
import ForecastView from './ForecastView'
import { NombresExacts, RechercheEnCours } from '../nombresExacts'

afterEach(cleanup)
const SANS_RESULTAT = 'Aucun lead ne correspond à ces filtres.'

describe('EtatVideVueLeads (L5F-128)', () => {
  it.each([
    ['état vide seul', EtatVideVueLeads], ['carte', CarteView], ['prévision', ForecastView],
  ])('%s, société sans aucun lead : « Aucun lead encore », pas « ne correspond »', (_nom, Vue) => {
    render(createElement(Vue, { leads: [], totalLeads: 0, onClearFilters: () => {} }))
    expect(screen.getByText('Aucun lead encore')).toBeInTheDocument()
    expect(screen.queryByText(SANS_RESULTAT)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Effacer les filtres' })).toBeNull()
  })

  it.each([['carte', CarteView], ['prévision', ForecastView]])(
    '%s filtrée à zéro : la phrase et « Effacer les filtres »', (_nom, Vue) => {
      render(createElement(Vue, { leads: [], totalLeads: 5, onClearFilters: () => {} }))
      expect(screen.getByText(SANS_RESULTAT)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Effacer les filtres' })).toBeInTheDocument()
    })

  it('une recherche pendant la lecture : « Recherche… », jamais « aucun »', () => {
    render(
      <NombresExacts.Provider value={false}>
        <RechercheEnCours.Provider value><EtatVideVueLeads totalLeads={0} /></RechercheEnCours.Provider>
      </NombresExacts.Provider>,
    )
    expect(screen.getByText('Recherche…')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/aucun/i)
  })
})
