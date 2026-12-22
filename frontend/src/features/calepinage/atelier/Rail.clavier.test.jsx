/* global process */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* ============================================================================
   CALX392 — LE RAIL D'ONGLETS SE PILOTE ENTIÈREMENT AU CLAVIER.
   ----------------------------------------------------------------------------
   Patron ARIA des onglets (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) :
     * `role="tablist"` + `aria-orientation`, un `role="tab"` par onglet avec
       `aria-selected` et `aria-controls`, le panneau en `role="tabpanel"` avec
       `aria-labelledby` ;
     * UN SEUL onglet tabulable à la fois (tabindex mobile) ;
     * Flèches qui bouclent, Début/Fin ; Entrée ou Espace OUVRE l'onglet
       focalisé (activation manuelle) et le focus part sur le panneau.

   LE TEST LIT LE RAIL RENDU (`getAllByRole('tab')`), jamais une liste écrite
   ici : un onglet ajouté au registre `atelier/onglets.js` est couvert sans
   rouvrir ce fichier. Il OUVRE chaque onglet, d'un bout à l'autre du rail,
   uniquement au clavier.

   L'API du module est doublée par le même proxy permissif que
   `Rail.test.jsx` : ce fichier juge le CLAVIER, pas le contenu des panneaux.
   ========================================================================== */

vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/proxyPermissif')).moduleApiPermissif())
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import Rail from './Rail'
import RailGuide from '../commun/RailGuide'

const rendreRail = () => render(
  <MemoryRouter initialEntries={['/calepinage/7']}>
    <Routes>
      <Route path="/calepinage/:id" element={<Rail />} />
    </Routes>
  </MemoryRouter>,
)

const onglets = () => screen.getAllByRole('tab')

/** Le tabindex mobile : UN seul onglet tabulable, et c'est `attendu`. */
function seulTabulable(attendu) {
  const tabulables = onglets().filter((onglet) => onglet.tabIndex === 0)
  expect(tabulables, 'plus d’un onglet (ou aucun) sur le chemin de la touche Tab')
    .toEqual([attendu])
}

/** `attendu` est le SEUL onglet sélectionné du rail. */
function seulSelectionne(attendu) {
  const selectionnes = onglets()
    .filter((onglet) => onglet.getAttribute('aria-selected') === 'true')
  expect(selectionnes).toEqual(attendu ? [attendu] : [])
}

/* CALX396 — l'aide du rail (le lien vers le lexique) précède la liste
   d'onglets : la touche Tab la traverse d'abord, puis entre dans le rail. */
async function entrerDansLeRail(utilisateur) {
  await utilisateur.tab()
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Lexique des termes du solaire' }))
  // ACAL393 — les cinq boutons d'étape précèdent la liste d'onglets.
  for (const cle of ['toit', 'panneaux', 'electrique', 'resultats', 'documents']) {
    await utilisateur.tab()
    expect(document.activeElement).toBe(screen.getByTestId(`cal-etape-${cle}`))
  }
  // ACAL394 — l'interrupteur « Mode expert » suit les boutons d'étape.
  await utilisateur.tab()
  expect(document.activeElement).toBe(screen.getByTestId('cal-mode-expert'))
  await utilisateur.tab()
}

afterEach(() => { cleanup() })

describe('CALX396 — l’aide du rail mène au lexique', () => {
  it('le lien d’aide mène à /aide/lexique — aucune définition dans une bulle', () => {
    rendreRail()
    const lien = screen.getByRole('link', { name: 'Lexique des termes du solaire' })
    expect(lien).toHaveAttribute('href', '/aide/lexique')
    expect(screen.getByTestId('cal-rail-lexique')).toBe(lien)
  })
})

describe('CALX392 — le rail d’onglets au clavier', () => {
  it('porte la sémantique ARIA des onglets, sans aucun panneau ouvert d’office', () => {
    rendreRail()
    const liste = screen.getByRole('tablist', { name: 'Onglets du calepinage' })
    expect(liste).toHaveAttribute('aria-orientation', 'horizontal')
    expect(onglets().length).toBeGreaterThan(0)
    for (const onglet of onglets()) {
      expect(onglet).toHaveAttribute('aria-selected', 'false')
      expect(onglet).toHaveAttribute('aria-controls')
    }
    expect(screen.queryByRole('tabpanel')).toBeNull()
    // Aucun data-testid historique n'a disparu.
    expect(screen.getByTestId('cal-rail-onglets')).toBeTruthy()
  })

  it('ouvre CHAQUE onglet au clavier, d’un bout à l’autre du rail', async () => {
    const utilisateur = userEvent.setup()
    rendreRail()
    const tous = onglets()

    // La touche Tab passe par l'aide du rail (CALX396), puis entre dans le
    // rail sur le PREMIER onglet.
    await entrerDansLeRail(utilisateur)
    expect(document.activeElement).toBe(tous[0])

    for (let rang = 0; rang < tous.length; rang += 1) {
      const onglet = onglets()[rang]
      expect(document.activeElement, `rang ${rang} : focus perdu`).toBe(onglet)
      seulTabulable(onglet)

      // Entrée (ou Espace, un rang sur deux) OUVRE l'onglet focalisé.
      await utilisateur.keyboard(rang % 2 === 0 ? '{Enter}' : ' ')
      await waitFor(() => expect(onglet).toHaveAttribute('aria-selected', 'true'))
      seulSelectionne(onglet)

      // Le focus part sur le panneau, relié à SON onglet.
      const panneau = screen.getByRole('tabpanel')
      await waitFor(() => expect(document.activeElement).toBe(panneau))
      expect(panneau).toHaveAttribute('aria-labelledby', onglet.id)
      expect(onglet).toHaveAttribute('aria-controls', panneau.id)

      // Maj+Tab ramène sur l'onglet ouvert — seul tabulable du rail.
      await utilisateur.tab({ shift: true })
      expect(document.activeElement).toBe(onglet)
      seulTabulable(onglet)

      if (rang < tous.length - 1) {
        // La flèche DÉPLACE le focus sans rien ouvrir (activation manuelle).
        await utilisateur.keyboard('{ArrowRight}')
        const suivant = onglets()[rang + 1]
        expect(document.activeElement).toBe(suivant)
        seulTabulable(suivant)
        seulSelectionne(onglet)
      }
    }

    // Au bout du rail, la flèche BOUCLE sur le premier onglet.
    await utilisateur.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(onglets()[0])
    seulTabulable(onglets()[0])
  }, 120_000)

  it('Début, Fin et la flèche gauche qui boucle', async () => {
    const utilisateur = userEvent.setup()
    rendreRail()
    const tous = onglets()
    await entrerDansLeRail(utilisateur)
    expect(document.activeElement).toBe(tous[0])

    await utilisateur.keyboard('{End}')
    expect(document.activeElement).toBe(tous[tous.length - 1])
    seulTabulable(tous[tous.length - 1])

    await utilisateur.keyboard('{Home}')
    expect(document.activeElement).toBe(tous[0])
    seulTabulable(tous[0])

    await utilisateur.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(tous[tous.length - 1])

    // Rien n'a été ouvert en parcourant le rail.
    seulSelectionne(null)
    expect(screen.queryByRole('tabpanel')).toBeNull()
  })
})

describe('ACAL1284 — le rail vertical d’étapes au clavier', () => {
  const rendreVertical = () => render(
    <MemoryRouter>
      <RailGuide vertical etapeActive="toit" etats={{}} onChoisir={() => {}} />
    </MemoryRouter>,
  )

  it('flèche bas / haut déplacent le focus d’une étape à l’autre, jusqu’à « Avancé », en bouclant', async () => {
    const utilisateur = userEvent.setup()
    rendreVertical()
    const boutons = within(screen.getByTestId('cal-rail-etapes')).getAllByRole('button')
    expect(boutons.length).toBeGreaterThanOrEqual(6)
    boutons[0].focus()
    await utilisateur.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(boutons[1])
    await utilisateur.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(boutons[0])
    await utilisateur.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(boutons[boutons.length - 1])
    expect(boutons[boutons.length - 1]).toBe(screen.getByTestId('cal-rail-avance'))
    await utilisateur.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(boutons[0])
  })
})

/* ACAL2164 — maquettes v2 Main et Documents : la tuile ACTIVE du rail (600, 12 px, dans 60 px) porte `letter-spacing: -0.02em` ;
   sans lui le mot « Documents » touche les bords de son bouton. On pose la feuille réelle dans le DOM et on lit le style calculé. */
describe('Rail — la tuile active serre ses lettres comme la maquette v2', () => {
  afterEach(() => { document.head.innerHTML = '' })

  it('la tuile active a -0.02em, les autres tuiles gardent l’espacement normal', () => {
    const feuille = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/50-coque-atelier.css'), 'utf8')
    const style = document.createElement('style')
    style.textContent = feuille
    document.head.appendChild(style)
    document.body.innerHTML = `<div class="cal-coque"><button class="cal-rail-etape" aria-current="step" id="a">Documents</button>`
      + '<button class="cal-rail-etape" id="b">Panneaux</button></div>'
    expect(getComputedStyle(document.getElementById('a')).getPropertyValue('letter-spacing')).toBe('-0.02em')
    expect(getComputedStyle(document.getElementById('b')).getPropertyValue('letter-spacing')).not.toBe('-0.02em')
  })
})
