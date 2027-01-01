import { expect } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import DevisList from './DevisList'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* Aides de test PARTAGÉES des écrans « liste des devis » : rendu dans un store
   minimal (ventes + auth Directeur) et ouverture du menu « Plus d'actions » d'une
   ligne. Les `vi.mock` restent dans chaque fichier de test (ils s'appliquent
   aussi à ce module). Un seul endroit — jamais recopié test par test. */

export function renderListAvecStore(store) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/ventes/devis']}>
        <ThemeProvider>
          <DevisList />
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

export function renderList(devis) {
  const store = configureStore({
    reducer: {
      ventes: (s = { devis, loading: false, error: null }) => s,
      auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: [] }) => s,
    },
  })
  return renderListAvecStore(store)
}

const rangee = (cible) => (typeof cible === 'string' ? screen.getByText(cible).closest('tr') : cible)

// `cible` : la référence d'un devis de la liste, ou l'élément qui porte son menu (rangée, panneau, carte).
export async function ouvrirMenu(cible) {
  // `userEvent` direct, sans `setup()` : `setup` remplacerait le presse-papiers que le test a posé.
  const user = userEvent
  await user.click(within(rangee(cible)).getByRole('button', { name: /Plus d'actions/ }))
  await screen.findByRole('menu')
  return user
}

const estGroupe = (e) => e.getAttribute('aria-haspopup') === 'menu'
const nomDe = (e) => e.getAttribute('aria-label') ?? e.textContent.trim()

// Lot 8 — parcourt le menu OUVERT, groupes compris : `vu(entrée, groupe)` est appelé à chaque entrée ; il rend vrai
// pour s'arrêter là, l'entrée encore affichée.
async function parcourirMenu(vu) {
  const premier = screen.getAllByRole('menuitem')
  for (const e of premier) if (vu(e, null)) return e
  for (const groupe of premier.filter(estGroupe)) {
    fireEvent.click(groupe)
    const contenu = await waitFor(() => {
      const id = groupe.getAttribute('aria-controls')
      expect(id && document.getElementById(id)).toBeTruthy()
      return document.getElementById(id)
    })
    for (const e of within(contenu).getAllByRole('menuitem')) if (vu(e, nomDe(groupe))) return e
  }
  return null
}

// L'entrée du menu qui porte ce nom, où qu'elle soit rangée (menu resté ouvert), ou null.
export async function entreeDuMenu(cible, nom) {
  await ouvrirMenu(cible)
  return parcourirMenu((e) => !estGroupe(e) && (nom instanceof RegExp ? nom.test(nomDe(e)) : nomDe(e) === nom))
}

// Ouvre le menu et choisit l'entrée, comme le fait la personne : menu, groupe s'il le faut, entrée.
export async function choisir(cible, nom) {
  const entree = await entreeDuMenu(cible, nom)
  if (!entree) throw new Error(`« ${nom} » n'est dans aucun groupe du menu`)
  fireEvent.click(entree)
}

// Tout ce que le menu propose : { tete: [noms du premier niveau], groupes: { nom: [entrées] }, toutes: [noms] }.
export async function contenuDuMenu(cible) {
  const user = await ouvrirMenu(cible)
  const tete = []
  const groupes = {}
  await parcourirMenu((e, groupe) => {
    if (groupe) (groupes[groupe] ??= []).push(nomDe(e))
    else tete.push(nomDe(e))
    return false
  })
  while (screen.queryAllByRole('menu').length > 0) await user.keyboard('{Escape}')
  return { tete, groupes, toutes: [...tete.filter((n) => !groupes[n]), ...Object.values(groupes).flat()] }
}

// Lot 7 — la maquette range derrière « Filtres » ce qu'elle ne dessine pas (statut, versions remplacées, vues, board,
// synthèse) ; lot 8 — les informations qui faisaient varier la hauteur des rangées sont dans le devis ouvert à côté.
export function ouvrirFiltres() {
  fireEvent.click(screen.getByRole('button', { name: 'Filtres' }))
}

export function ouvrirDetails(reference) {
  // Par le nom du bouton : liste compacte, la référence n'est plus écrite dans la rangée.
  fireEvent.click(screen.getByRole('button', { name: (nom) => nom.startsWith(`Ouvrir le devis ${reference},`) }))
  return screen.getByRole('complementary', { name: `Devis ${reference}` })
}
