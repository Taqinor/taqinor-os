import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'

/* CAD113 — dans l'éditeur de cadence, un refus serveur ne part plus en toast
   générique.

   `patch()` — utilisée par TOUS les champs édités en place — remettait la
   valeur précédente et affichait `data.detail ?? 'Modification impossible.'`,
   alors que le sérialiseur renvoie ses erreurs PAR CHAMP
   (`validate_delai_minutes`, `apps/parametres/serializers_referentiels.py`) :
   `detail` était `undefined` et le message EXACT du serveur était jeté. C'est
   le cas d'école de la règle fondateur du 08/09 — « le champ fautif, le
   message exact, jamais un refus muet » — sur le seul écran de configuration
   de cadence du CRM.

   Ce module verrouille les trois faits :
     * le message EXACT du serveur s'affiche SOUS le champ `delai_minutes` ;
     * un bandeau NOMME le champ fautif et y renvoie ;
     * une erreur NON liée à un champ (réseau, 500) garde une phrase claire.
   Plus l'avertissement « cadence muette » du même geste. */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getMessages: vi.fn(async () => ({ data: [] })),
    getCadenceRelance: vi.fn(),
    updateCadenceRelanceEtape: vi.fn(),
    createCadenceRelanceEtape: vi.fn(async () => ({ data: {} })),
    deleteCadenceRelanceEtape: vi.fn(async () => ({ data: {} })),
  },
}))
vi.mock('../../ui/confirm', () => ({
  useConfirmDialog: () => ({ confirm: vi.fn() }),
  toast: { error: vi.fn(), success: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import { toast } from '../../ui/confirm'
import { ThemeProvider } from '../../design/ThemeProvider'
import CadenceRelanceEditor from './CadenceRelanceEditor'
import { monterEditeur } from './cadenceRelance.testHelpers.jsx'

/** Le message EXACT du sérialiseur (validate_delai_minutes). */
const MESSAGE_SERVEUR = (
  'Le délai en minutes doit rester sous 1440 (24 h) — au-delà, utiliser le '
  + 'délai en jours.'
)

const BARREAU = {
  id: 52, cadence: 'contact', ordre: 2, delai_jours: 0, delai_minutes: 3,
  heure_cible: null, canal: 'appel', libelle: "Appel d'ouverture",
  template_cle: '', dimanche_ok: false, actif: true,
}

let listeCourante = [BARREAU]

beforeEach(() => {
  listeCourante = [BARREAU]
  parametresApi.getCadenceRelance.mockReset()
  parametresApi.getCadenceRelance.mockImplementation(async (cadence) => ({
    data: cadence === 'contact' ? listeCourante : [],
  }))
  parametresApi.updateCadenceRelanceEtape.mockReset()
  toast.error.mockClear()
})
afterEach(() => cleanup())

const renderEditor = async () => {
  await monterEditeur(CadenceRelanceEditor)
  await screen.findByDisplayValue("Appel d'ouverture")
}

const user = async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  return userEvent.setup()
}

/** Reproduit une 400 DRF de VALIDATION : objet {champ: [messages]}. */
const refus400 = (corps) => Object.assign(new Error('400'), {
  response: { status: 400, data: corps },
})

const taperDelaiMinutes = async (valeur) => {
  const u = await user()
  const champ = screen.getByLabelText('Délai (min)', { selector: '#cre-min-52' })
  await u.clear(champ)
  await u.type(champ, String(valeur))
  await u.tab()
}

describe('CAD113 — le champ fautif, le message exact', () => {
  it('lit TOUTES les pages de la cadence (51 barreaux ⇒ le 51e est affiché)', async () => {
    const tout = Array.from({ length: 51 }, (_, i) => ({
      ...BARREAU, id: 300 + i, ordre: i + 1, libelle: `Étape ${i + 1}`,
    }))
    parametresApi.getCadenceRelance.mockImplementation(async (cadence, { page = 1 } = {}) => ({
      data: cadence !== 'contact' ? [] : {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
      },
    }))
    render(<ThemeProvider><CadenceRelanceEditor /></ThemeProvider>)
    expect(await screen.findByDisplayValue('Étape 51')).toBeInTheDocument()
  })

  it('affiche le message du serveur SOUS le champ delai_minutes', async () => {
    parametresApi.updateCadenceRelanceEtape.mockRejectedValue(
      refus400({ delai_minutes: [MESSAGE_SERVEUR] }))
    await renderEditor()
    await taperDelaiMinutes(1500)
    const message = await screen.findByText(MESSAGE_SERVEUR, {
      selector: '#cre-min-52-err',
    })
    expect(message).toBeInTheDocument()
    // Le champ se déclare invalide et pointe son message.
    const champ = screen.getByLabelText('Délai (min)', { selector: '#cre-min-52' })
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    expect(champ).toHaveAttribute('aria-describedby', expect.stringContaining('cre-min-52-err'))
  })

  it('dit la limite sous les yeux, et envoie un délai négatif tel quel : le serveur le refuse', async () => {
    parametresApi.updateCadenceRelanceEtape.mockRejectedValue(
      refus400({ delai_minutes: [MESSAGE_SERVEUR] }))
    await renderEditor()
    expect(screen.getByLabelText('Délai (min)', { selector: '#cre-min-52' }))
      .toHaveAccessibleDescription('Un délai va de 0 à 3 650 jours, plus 0 à 1 439 minutes.')
    await taperDelaiMinutes(-5)
    expect(parametresApi.updateCadenceRelanceEtape).toHaveBeenCalledWith(52, { delai_minutes: -5 })
    await screen.findByText(MESSAGE_SERVEUR, { selector: '#cre-min-52-err' })
  })

  it('nomme le champ dans un bandeau qui y renvoie', async () => {
    parametresApi.updateCadenceRelanceEtape.mockRejectedValue(
      refus400({ delai_minutes: [MESSAGE_SERVEUR] }))
    await renderEditor()
    await taperDelaiMinutes(1500)
    const lien = await screen.findByRole('link', {
      name: new RegExp(`Délai \\(min\\) : ${MESSAGE_SERVEUR.slice(0, 20)}`),
    })
    expect(lien).toHaveAttribute('href', '#cre-min-52')
  })

  it('ne jette plus le message dans un toast générique', async () => {
    parametresApi.updateCadenceRelanceEtape.mockRejectedValue(
      refus400({ delai_minutes: [MESSAGE_SERVEUR] }))
    await renderEditor()
    await taperDelaiMinutes(1500)
    await screen.findByText(MESSAGE_SERVEUR, { selector: '#cre-min-52-err' })
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('garde une phrase claire pour une erreur non liée à un champ', async () => {
    parametresApi.updateCadenceRelanceEtape.mockRejectedValue(
      Object.assign(new Error('boom'), { response: { status: 500, data: null } }))
    await renderEditor()
    await taperDelaiMinutes(7)
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      'La modification n’a pas pu être enregistrée — réessayez.'))
  })

  it('avertit quand TOUS les barreaux de la cadence sont désactivés', async () => {
    listeCourante = [{ ...BARREAU, actif: false }]
    await renderEditor()
    expect(
      await screen.findByText(/ne programmera plus aucune relance/i),
    ).toBeInTheDocument()
  })

  it('n’avertit pas tant qu’un barreau reste actif', async () => {
    await renderEditor()
    expect(screen.queryByText(/ne programmera plus aucune relance/i)).toBeNull()
  })
})

describe('TP-39 cadence : le résultat se dit sur la ligne', () => {
  it('réseau coupé : saisie intacte, phrase sous le champ', async () => {
    parametresApi.updateCadenceRelanceEtape.mockRejectedValue(new Error('Network Error'))
    await renderEditor()
    await taperDelaiMinutes(7)
    expect(await screen.findByText(/Non enregistré, votre saisie est gardée\./,
      { selector: '#cre-min-52-err' })).toBeInTheDocument()
    expect(document.getElementById('cre-min-52')).toHaveValue(7)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('succès : « Enregistré » paraît sur la ligne', async () => {
    parametresApi.updateCadenceRelanceEtape.mockResolvedValue({ data: {} })
    await renderEditor()
    await taperDelaiMinutes(7)
    expect(await screen.findByRole('status')).toHaveTextContent('Enregistré')
  })
})
