import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   ACAL258 — DEUX PORTÉES : l'allée « gratuite » du moteur est un paramètre de CE calepinage
   (le DOCUMENT), le défaut société se règle à part, nommé et confirmé.
   Les réponses suivent les contrats committés (`moteur_calculer.json`,
   `parametres_calepinage.json`), jamais un objet tapé à la main.
   ========================================================================== */

const RESULTAT = exempleContrat('calepinage', 'moteur_calculer')
const REGLAGES = exempleContrat('calepinage', 'parametres_calepinage')

const getParametres = vi.fn()
const updateParametres = vi.fn()
const calculer = vi.fn()
const enregistrerLayout = vi.fn()
const enregistrerSection = vi.fn()
vi.mock('../../api/calepinageApi', () => ({
  default: {
    parametres: { get: (...a) => getParametres(...a), update: (...a) => updateParametres(...a) },
    moteur: { calculer: (...a) => calculer(...a) },
    calepinages: {
      enregistrerLayoutCalepinage: (...a) => enregistrerLayout(...a),
      enregistrerSectionLayout: (...a) => enregistrerSection(...a),
    },
  },
}))

let peutRegler = true
vi.mock('./commun/useReglagesSociete', () => ({ usePeutReglerSociete: () => peutRegler }))

const { default: PanneauAllees } = await import('./PanneauAllees')

beforeEach(() => { vi.clearAllMocks(); peutRegler = true })
afterEach(() => { cleanup() })

const ENTREE = { surfaces: [{ id: 'PAN-A' }] }
const ALLEE = RESULTAT.suggestions.find((s) => s.code === 'ALLEE_GRATUITE').action.patch.allee_m

function builder() {
  const document = {}
  return {
    document,
    appliquerSection: vi.fn((cle, valeur) => { document[cle] = valeur }),
    serializeLayout: vi.fn(() => ({ version: 2, ...document })),
  }
}

async function suggerer(props) {
  getParametres.mockResolvedValue({ data: REGLAGES })
  calculer.mockResolvedValue({ data: RESULTAT })
  render(<PanneauAllees entree={ENTREE} calepinageId={9} {...props} />)
  await screen.findByTestId('cal-panneau-allees')
  fireEvent.click(screen.getByTestId('cal-allees-rechercher'))
  await screen.findByTestId('cal-allees-suggestion')
  fireEvent.click(screen.getByTestId('cal-allees-appliquer-suggestion'))
}

describe('ACAL258 — la suggestion s’enregistre dans le document, pas dans la société', () => {
  it('l’allée s’écrit par la section alleeTechnique, jamais par le document entier', async () => {
    const b = builder()
    enregistrerSection.mockResolvedValue({ data: { empreinte_document: 'APRES' } })
    await suggerer({ builderApi: b, documentVivant: { empreinte: 'EMPREINTE-VIVANTE', appliquerSection: vi.fn() } })

    fireEvent.click(screen.getByTestId('cal-allees-enregistrer-calepinage'))

    await waitFor(() => expect(enregistrerSection).toHaveBeenCalledTimes(1))
    // ACAL364 — la SECTION `alleeTechnique` est postée, jamais le document entier…
    const [id, corps] = enregistrerSection.mock.calls[0]
    expect(id).toBe(9)
    // … sous le jeton du document vivant de l'atelier.
    expect(corps).toEqual({
      cle: 'alleeTechnique',
      valeur: { largeurM: ALLEE, source: 'suggestion_moteur' },
      base_empreinte: 'EMPREINTE-VIVANTE',
    })
    expect(enregistrerLayout).not.toHaveBeenCalled()
    // …et la société n'est JAMAIS écrite.
    expect(updateParametres).not.toHaveBeenCalled()
    expect(await screen.findByTestId('cal-allees-message-calepinage'))
      .toHaveTextContent('pour ce calepinage')
    expect(screen.queryByTestId('cal-allees-message')).toBeNull()
  })

  it('une allée tapée à la main porte la source « saisie »', async () => {
    const b = builder()
    enregistrerSection.mockResolvedValue({ data: {} })
    await suggerer({ builderApi: b, documentVivant: { empreinte: 'E' } })

    fireEvent.change(document.getElementById('cal-allees-largeur-calepinage'), { target: { value: '0.9' } })
    fireEvent.click(screen.getByTestId('cal-allees-enregistrer-calepinage'))

    await waitFor(() => expect(b.appliquerSection).toHaveBeenCalledWith('alleeTechnique', { largeurM: 0.9, source: 'saisie' }))
  })

  // Lot 22 (reprise 74ec38028) — un champ `type="number"` laisse le NAVIGATEUR lire la frappe : un Chrome en anglais
  // avale la virgule (« 0,9 » perdu). La largeur tapée à la française part en 0,9 m, telle qu'affichée.
  it('« 0,9 » tapé à la française part en 0,9 m (la virgule n’est jamais avalée)', async () => {
    const b = builder()
    enregistrerSection.mockResolvedValue({ data: {} })
    await suggerer({ builderApi: b, documentVivant: { empreinte: 'E' } })

    const champ = document.getElementById('cal-allees-largeur-calepinage')
    fireEvent.change(champ, { target: { value: '0,9' } })
    expect(champ).toHaveValue('0,9')
    fireEvent.click(screen.getByTestId('cal-allees-enregistrer-calepinage'))

    await waitFor(() => expect(b.appliquerSection).toHaveBeenCalledWith('alleeTechnique', { largeurM: 0.9, source: 'saisie' }))
  })

  it('un refus 409 du serveur s’affiche, mot pour mot', async () => {
    const b = builder()
    enregistrerSection.mockRejectedValue({ response: { status: 409, data: { roof_layout: ['Le devis lié est accepté.'] } } })
    await suggerer({ builderApi: b, documentVivant: { empreinte: 'E' } })

    fireEvent.click(screen.getByTestId('cal-allees-enregistrer-calepinage'))

    expect(await screen.findByTestId('cal-allees-message-calepinage')).toHaveTextContent('Le devis lié est accepté.')
  })

  it('sans atelier prêt, le DIT et n’écrit rien', async () => {
    await suggerer({ builderApi: null })

    fireEvent.click(screen.getByTestId('cal-allees-enregistrer-calepinage'))

    expect(await screen.findByTestId('cal-allees-message-calepinage')).toHaveTextContent('pas prêt')
    expect(enregistrerLayout).not.toHaveBeenCalled()
    expect(enregistrerSection).not.toHaveBeenCalled()
    expect(updateParametres).not.toHaveBeenCalled()
  })
})

describe('ACAL893 — le défaut de la société se règle dans les Réglages, plus dans l’atelier', () => {
  it('l’atelier n’écrit plus le défaut : aucun bouton, aucun champ société, un lien vers Réglages › Allées', async () => {
    getParametres.mockResolvedValue({ data: { degagements: { retrait_rive_m: 0.5 } } })
    render(<PanneauAllees entree={ENTREE} calepinageId={9} builderApi={builder()} />)
    await screen.findByTestId('cal-panneau-allees')

    expect(screen.queryByTestId('cal-allees-enregistrer')).toBeNull()
    expect(screen.queryByTestId('cal-allees-societe')).toBeNull()
    expect(screen.queryByTestId('cal-allees-confirmer-societe')).toBeNull()
    expect(screen.queryByText('Enregistrer le défaut de la société')).toBeNull()
    expect(screen.getByRole('link', { name: 'Régler le défaut de la société' })).toHaveAttribute('href', '/calepinage/reglages/allees')
    // l'allée de CE calepinage reste dans l'atelier
    expect(screen.getByTestId('cal-allees-calepinage')).toBeInTheDocument()
    expect(updateParametres).not.toHaveBeenCalled()
  })

  it('sans le droit d’écrire les réglages de la société, aucun lien vers Réglages › Allées', async () => {
    peutRegler = false
    getParametres.mockResolvedValue({ data: { degagements: { retrait_rive_m: 0.5 } } })
    render(<PanneauAllees entree={ENTREE} calepinageId={9} builderApi={builder()} />)
    await screen.findByTestId('cal-panneau-allees')

    expect(screen.queryByTestId('acal893-lien-reglages')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Régler le défaut de la société' })).toBeNull()
    expect(screen.getByTestId('cal-allees-calepinage')).toBeInTheDocument()
  })
})

describe('Lot 69 — la marge en kWc se dit comme partout : formatKwc, deux décimales au plus', () => {
  it('la suggestion affiche le gain avec la virgule française et l\'unité du format commun', async () => {
    const reponse = structuredClone(RESULTAT)
    reponse.suggestions.find((s) => s.code === 'ALLEE_GRATUITE').gain_kwc = 3.555
    getParametres.mockResolvedValue({ data: REGLAGES })
    calculer.mockResolvedValue({ data: reponse })
    render(<PanneauAllees entree={ENTREE} calepinageId={9} />)
    await screen.findByTestId('cal-panneau-allees')
    fireEvent.click(screen.getByTestId('cal-allees-rechercher'))
    const carte = await screen.findByTestId('cal-allees-suggestion')
    expect(carte.textContent).toMatch(/3,56\s+kWc/)
    expect(carte.textContent).not.toMatch(/3\.555/)
  })
})
