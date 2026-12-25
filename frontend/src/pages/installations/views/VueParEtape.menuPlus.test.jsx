// Nouveau fichier car : seul test de ce dossier qui monte la coque et ses vraies feuilles de style
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, within, fireEvent, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import config from '../../../features/installations/module.config.jsx'
import CoqueChantiers from '../../../features/installations/coque/CoqueChantiers'
import { MaterielCarte, VueParEtape } from './KanbanView'

/* Verdict 1 du lot 3 (G1) — en « Par étape », le menu « Plus » du rail s'ouvrait
   DERRIÈRE les colonnes. L'écran est monté dans sa coque avec les vraies feuilles
   du module ; jsdom ne peint pas, l'ordre de peinture est donc recalculé depuis
   les styles que les éléments reçoivent. */
vi.mock('../../../api/installationsApi', () => ({ default: { getChantiersMateriel: vi.fn(() => Promise.resolve({ data: {} })) } }))

const feuilles = []
afterEach(() => { cleanup(); feuilles.splice(0).forEach((s) => s.remove()) })
const poser = (texte) => {
  const s = document.createElement('style')
  s.textContent = texte
  document.head.appendChild(s)
  feuilles.push(s)
}

// Rang auquel un élément se peint dans la coque : celui de son ancêtre positionné et
// classé le plus proche de la coque ; à rang égal (0), l'ordre du document décide.
// `zIndex` reçu : un nombre, ou un jeton du barème (`var(--z-…)`, `calc(var(--z-…) + n)`) lu sur la racine ; sinon null.
const couche = (z) => {
  const texte = z.replace(/var\((--z-[\w-]+)\)/g, (_, jeton) => getComputedStyle(document.documentElement).getPropertyValue(jeton).trim())
  const nombres = texte.replace(/^calc\((.*)\)$/, '$1').split('+').map((n) => Number.parseInt(n, 10))
  return nombres.every(Number.isInteger) ? nombres.reduce((a, b) => a + b, 0) : null
}
const rang = (el, coque) => {
  let r = 0
  for (let n = el; n && n !== coque; n = n.parentElement) {
    const { position, zIndex } = getComputedStyle(n)
    const z = couche(zIndex)
    if (position === 'sticky' || position === 'fixed') r = z ?? 0
    else if (['relative', 'absolute'].includes(position) && z != null) r = z
  }
  return r
}

function monter() {
  for (const f of ['design/tokens', 'styles/chantiers/61-coque', 'styles/chantiers/63-tous-les-chantiers']) {
    poser(readFileSync(`${process.cwd()}/src/${f}.css`, 'utf8'))
  }
  const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
  const inst = { id: 1, reference: 'CH-1', client_nom: 'Villa Test', statut: 'signe' }
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/chantiers']}>
        <CoqueChantiers config={config}>
          <VueParEtape items={[inst]} synthese={{ en_cours: 13 }} restreint onOpen={vi.fn()} onChangeStatus={vi.fn()} onVue={vi.fn()} />
        </CoqueChantiers>
      </MemoryRouter>
    </Provider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Plus' }))
  return { coque: container.querySelector('.ch-coque'), menu: screen.getByRole('list', { name: 'Autres écrans du module' }) }
}

describe('« Par étape » · le menu « Plus » du rail', () => {
  it('passe devant tout ce que l’écran affiche : colonnes, cartes, messages', () => {
    const { coque, menu } = monter()
    const ecran = [...coque.querySelectorAll('.ch-coque__ecran, .ch-coque__ecran *')]
    expect(ecran.some((e) => e.matches('.cte-col'))).toBe(true)
    expect(menu.closest('.ch-coque__ecran')).toBeNull()
    const devant = Math.max(...ecran.map((e) => rang(e, coque)))
    expect(rang(menu, coque)).toBeGreaterThan(devant)
  })

  it('ses onze entrées sont des liens atteignables, « Toutes les applications » comprise', () => {
    const { menu } = monter()
    const liens = within(menu).getAllByRole('link')
    expect(liens).toHaveLength(11)
    expect(liens[0]).toHaveTextContent('Toutes les applications')
    for (const lien of liens) {
      lien.focus()
      expect(lien).toHaveFocus()
      expect(lien).toHaveAttribute('href')
    }
  })
})

describe('« Par étape » · pied de carte', () => {
  it.each([['complet', 'complet', '700'], ['pose', 'posé', '700'], ['partiel', '9 / 14', '600']])(
    'matériel %s : le vert se lit en gras, le reste en demi-gras', (etat, texte, graisse) => {
      poser(readFileSync(`${process.cwd()}/src/styles/chantiers/63-tous-les-chantiers.css`, 'utf8'))
      render(<div className="chantiers-v2"><p className="cte-pied"><MaterielCarte inst={{ statut: 'installe', materiel_resume: { etat, libelle: texte } }} /></p></div>)
      expect(getComputedStyle(screen.getByText(texte)).fontWeight).toBe(graisse)
    })
})
