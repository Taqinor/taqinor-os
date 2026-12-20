/* Nouveau fichier car : EtapePanneaux.test.jsx dépasse 2 000 lignes et ne grossit plus ; aucun autre module de test ne
   rend l'étape Panneaux. On pose dans le document les seuls contrôles `rp9-*` que ces deux règles lisent. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../../../../api/calepinageApi', () => {
  const vide = () => vi.fn().mockResolvedValue({ data: {} })
  return { default: { calepinages: {
    designContext: vide(), cibleFactures: vide(), modulesDisponibles: vide(), entreeElectrique: vide(), resultat: vide(),
    explications: vide(), couverture: vide(),
  } } }
})

import { ContexteCoque } from '../../contexteCoque'
import EtapePanneaux from '../EtapePanneaux'
import { oublierLecturesServies } from './lectures'

let racine
let carte
function rendre({ mention = '', alerte = '' } = {}) {
  racine.innerHTML = `
    <input id="rp9-need-input" value="12"><p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p>
    <button data-orient="auto" aria-pressed="true">auto</button>
    <select id="rp9-pan-module-select"><option value="produit-1" selected>Jinko Tiger Neo 580 Wc</option></select>
    <span id="rp9-pan-module-mention">${mention}</span><span id="rp9-pan-module-erreur" hidden></span>
    <div id="rp9-solar-access">${alerte}</div>`
  return render(
    <MemoryRouter>
      <ContexteCoque.Provider value={{ noeuds: { surCarte: carte }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} />
      </ContexteCoque.Provider>
    </MemoryRouter>)
}
beforeEach(() => {
  racine = document.body.appendChild(document.createElement('div'))
  carte = document.body.appendChild(document.createElement('div'))
})
afterEach(() => { cleanup(); racine.remove(); carte.remove(); oublierLecturesServies() })

describe('étape Panneaux — maquette v2 (lot 64)', () => {
  // ACAL1829 — « Module posé : X. » ne redit pas le nom de la carte juste au-dessus ; les autres mentions restent dites.
  it.each([
    ['un seul modèle, celui de la carte', 'Module posé : Jinko Tiger Neo 580 Wc.', false],
    ['plusieurs modèles', 'Plusieurs modèles posés : Jinko Tiger Neo 580 Wc ; Trina 600 Wc.', true],
    ['autre modèle que la carte', 'Module posé : Trina 600 Wc.', true],
  ])('mention du module : %s', (_cas, texte, dite) => {
    rendre({ mention: texte })
    const bloc = screen.getByTestId('cal-panneaux-module')
    expect(bloc.querySelector('.cal-pan-module-nom')).toHaveTextContent('Jinko Tiger Neo 580 Wc')
    expect(within(bloc).queryByText(texte) !== null).toBe(dite)
  })

  // ACAL1296 / ACAL1829 — plus bas, l'alerte tombe sous le pli du panneau à 1440 × 900.
  it('alerte d’ombrage : juste après « Sens de pose », avant « Personnaliser la disposition »', () => {
    rendre({ alerte: '<div>Proposition — retirer les <span class="fig">2</span> module(s) dont l’accès solaire est sous 80 % (seuil de votre société)</div><button id="rp9-solar-access-apply">Retirer ces modules</button>' })
    const alerte = screen.getByTestId('cal-panneaux-ombre')
    expect(screen.getByTestId('cal-panneaux-sens-pose').closest('section').nextElementSibling).toBe(alerte)
    expect(alerte.compareDocumentPosition(screen.getByText('Personnaliser la disposition')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
