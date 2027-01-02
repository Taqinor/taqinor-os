/* Accessibilité des réglages : chaque contrôle de chaque rubrique a un nom, et
   deux contrôles d'une même rubrique ne portent jamais le même nom sans que le
   groupe qui les contient les distingue (« Supprimer » de quoi ?). Les listes
   répondent deux lignes, pour que les boutons répétés soient vraiment rendus. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { computeAccessibleName } from 'dom-accessibility-api'
import userEvent from '@testing-library/user-event'

vi.mock('../../api/installationsApi', async () => ({ default: (await import('../../test/listesReglages')).apiDeuxLignes() }))
vi.mock('../../api/crmApi', async () => ({ default: (await import('../../test/listesReglages')).apiDeuxLignes() }))
vi.mock('../../api/outillageApi', async () => ({ default: (await import('../../test/listesReglages')).apiDeuxLignes() }))
vi.mock('../../api/stockApi', async () => ({ default: (await import('../../test/listesReglages')).apiDeuxLignes() }))
vi.mock('../../api/customFieldsApi', async () => ({ default: (await import('../../test/listesReglages')).apiDeuxLignes() }))

import { definirProfil, rendreParametresEntreprise } from '../../test/parametresEntrepriseHarness'
import { ErreursChamps } from './valeursAvant'
import { Input } from '../../ui'
import { Field, ReferentielBlock, UploadZone } from './peComponents'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const CONTROLES = 'button, input:not([type="hidden"]), select, textarea, [role="switch"], [role="combobox"]'
const GROUPES = '[role="group"][aria-label], section[aria-label], form[aria-label], li'

const visibles = (racine) => [...racine.querySelectorAll(CONTROLES)]
  .filter((x) => !x.closest('[aria-hidden="true"]') && x.tabIndex !== -1)

const chemin = (x) => {
  const noms = []
  for (let g = x.parentElement?.closest(GROUPES); g; g = g.parentElement?.closest(GROUPES)) {
    noms.push(g.getAttribute('aria-label') ?? '')
  }
  return noms.join(' < ')
}

// Un texte indicatif compte comme nom (norme AccName), faute de mieux.
const nomDe = (x) => (computeAccessibleName(x) || x.getAttribute('placeholder') || '').trim()

const sansNom = (racine) => visibles(racine)
  .filter((x) => !nomDe(x))
  .map((x) => x.outerHTML.slice(0, 140))

const ambigus = (racine) => {
  const vus = new Map()
  for (const x of visibles(racine)) {
    const cle = `${x.tagName} ${nomDe(x)} < ${chemin(x)}`
    vus.set(cle, (vus.get(cle) ?? 0) + 1)
  }
  return [...vus].filter(([, n]) => n > 1).map(([cle]) => cle)
}

const RUBRIQUES = [
  'societe', 'devis', 'documents', 'leads', 'clients', 'avance', 'tarification',
  'checklists', 'etapes_chantier', 'kits', 'shotlist', 'securite', 'stock',
]

describe('Accessibilité des réglages', () => {
  afterEach(() => { cleanup(); definirProfil({}) })

  it.each(RUBRIQUES)('%s : chaque contrôle a un nom, et un seul par groupe', async (onglet) => {
    definirProfil({ nom: 'Atlas Essai' })
    let rendu
    await act(async () => {
      rendu = rendreParametresEntreprise({ role: 'admin', role_nom: 'Directeur', permissions: [] }, `/?onglet=${onglet}`)
    })
    await act(async () => { await new Promise((r) => { queueMicrotask(r) }) })
    await vi.waitFor(() => expect(visibles(rendu.container).length).toBeGreaterThan(3))
    expect(sansNom(rendu.container)).toEqual([])
    expect(ambigus(rendu.container)).toEqual([])
  })

  it('un champ relie son refus et sa limite', () => {
    render(
      <ErreursChamps.Provider value={{ duree: 'Trop long.' }}>
        <Field label="Durée" champ="duree" limite="De 0 à 365 jours."><Input /></Field>
      </ErreursChamps.Provider>,
    )
    const champ = screen.getByLabelText('Durée')
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    expect(champ).toHaveAccessibleDescription(/Trop long\..*De 0 à 365 jours\./)
  })

  it('le dépôt d’un logo se fait au clavier', async () => {
    const user = userEvent.setup()
    render(<UploadZone label="Logo" hint="PNG" onUpload={vi.fn()} onDelete={vi.fn()} />)
    await user.tab()
    expect(screen.getByLabelText('Choisir un fichier : Logo')).toHaveFocus()
  })

  it('dans un référentiel, chaque ligne nomme ses boutons et « Annuler » a un nom', async () => {
    const user = userEvent.setup()
    render(
      <ConfirmProvider>
        <ReferentielBlock title="Catégories" items={[{ id: 1, nom: 'Câbles' }, { id: 2, nom: 'Rails' }]}
          onRead={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />
      </ConfirmProvider>,
    )
    expect(ambigus(document.body)).toEqual([])
    await user.click(screen.getAllByRole('button', { name: 'Renommer' })[0])
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
  })
})
