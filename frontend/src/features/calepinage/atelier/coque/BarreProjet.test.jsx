/* Nouveau fichier car : aucun test existant ne porte `BarreProjet` (ACAL2023).
   « Montrer au client » s'ouvre depuis la barre : l'entrée ne porte AUCUN chiffre et ne calcule AUCUNE estimation — elle ouvre la
   vue client (`/calepinage/:id/client`), qui lit la conception courante servie (client/VueClient.test.jsx, ACAL2023). */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import BarreProjet from './BarreProjet'
import { sousTitrePose } from './projet'

afterEach(cleanup)

const rendre = () => render(
  <MemoryRouter initialEntries={['/calepinage/7']}>
    <Routes>
      <Route path="/calepinage/:id" element={(
        <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa Bennani" sousTitre="5 panneaux · 3,55 kWc"
          onExpert={() => {}} />
      )} />
    </Routes>
  </MemoryRouter>,
)

describe('BarreProjet — l’entrée « Montrer au client »', () => {
  it('ouvre la vue client du calepinage, sans chiffre ni estimation propres', () => {
    rendre()
    const entree = screen.getByTestId('cal-barre-montrer-client')
    expect(entree).toHaveAttribute('href', '/calepinage/7/client')
    expect(entree).toHaveTextContent('Montrer au client')
    expect(entree.textContent).not.toMatch(/\d|kWh|%|MAD|estimation/)
  })
})

describe('BarreProjet — D4 : le bouton du haut pendant la création du devis', () => {
  it('dit « Génération… » et ne se reclique pas tant qu’une création est en cours', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    const surDevis = vi.fn()
    const monter = (devisEnCours) => render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes>
            <Route path="/calepinage/:id" element={(
              <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}}
                onDevis={surDevis} devisEnCours={devisEnCours} />
            )} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(false)
    expect(screen.getByTestId('cal-generer-devis-haut')).toHaveTextContent('Générer le devis')
    expect(screen.getByTestId('cal-generer-devis-haut')).not.toBeDisabled()
    unmount()
    monter(true)
    const haut = screen.getByTestId('cal-generer-devis-haut')
    expect(haut).toHaveTextContent('Génération…')
    expect(haut).toBeDisabled()
    haut.click()
    expect(surDevis).not.toHaveBeenCalled()
  })
})

describe('BarreProjet — « Générer le devis » selon le droit (D-ACAL-106)', () => {
  it('sans `calepinage_gerer` (Technicien) le bouton n\'est pas proposé ; avec, il l\'est', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const boutique = (permissions) => configureStore({ reducer: { auth: (s = { role: 'technicien', permissions }) => s } })
    const monter = (permissions) => render(
      <Provider store={boutique(permissions)}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes>
            <Route path="/calepinage/:id" element={(
              <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}} onDevis={() => {}} />
            )} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(['calepinage_voir', 'calepinage_releve'])
    expect(screen.queryByTestId('cal-generer-devis-haut')).toBeNull()
    unmount()
    monter(['calepinage_voir', 'calepinage_gerer'])
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeInTheDocument()
  })
})

describe('en-tête du projet — la pose ENREGISTRÉE, le brouillon dit à part (ACAL2079)', () => {
  // Le serveur tient 23 panneaux et un onduleur de 5 kW ; la scène non enregistrée en porte 27.
  const servi = { pose: { total_modules: 23, kwc: 16.56 }, electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] } }

  it('un brouillon différent : l’enregistré reste dit tel quel, le brouillon est étiqueté « non enregistré »', () => {
    const ligne = sousTitrePose(servi, { panneaux: 27, kwc: '19,44 kWc' })
    expect(ligne).toBe('23 panneaux · 16,56 kWc · 1 onduleur 5 kW · non enregistré : 27 panneaux')
    expect(ligne).not.toMatch(/19,44/) // le kWc du brouillon n'est jamais dit à la place du kWc enregistré
  })

  it('un brouillon identique ou absent : la ligne enregistrée seule, sans mention', () => {
    const seule = '23 panneaux · 16,56 kWc · 1 onduleur 5 kW'
    expect(sousTitrePose(servi, { panneaux: 23, kwc: '16,56 kWc' })).toBe(seule)
    expect(sousTitrePose(servi, null)).toBe(seule)
  })

  it('un brouillon vidé : « aucun panneau » est dit non enregistré, l’enregistré reste', () => {
    expect(sousTitrePose(servi, { panneaux: 0, kwc: null }))
      .toBe('23 panneaux · 16,56 kWc · 1 onduleur 5 kW · non enregistré : aucun panneau')
  })

  it('rien d’enregistré : le brouillon est dit non enregistré (jamais comme une pose enregistrée), sans onduleur inventé', () => {
    expect(sousTitrePose(null, { panneaux: 5, kwc: '3,60 kWc' })).toBe('non enregistré : 5 panneaux')
    expect(sousTitrePose(null, { panneaux: 0, kwc: null })).toBe('Aucun panneau posé')
    expect(sousTitrePose(null, null)).toBe('')
  })

  it('pompage : jamais d’onduleur, l’enregistré et le brouillon restent séparés', () => {
    expect(sousTitrePose(servi, { panneaux: 27, kwc: null }, { pompage: true }))
      .toBe('23 panneaux · 16,56 kWc · non enregistré : 27 panneaux')
  })
})
