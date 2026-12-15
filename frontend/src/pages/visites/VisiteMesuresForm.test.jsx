// VT10 — le formulaire de mesures n'avale/ne rejette JAMAIS un nombre tapé
// (règle maison), et affiche l'erreur SERVEUR sous le champ fautif exact
// (PATCH .../mesures/ -> 400 {erreurs:{champ:message}}).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const { patchVisiteMesures } = vi.hoisted(() => ({ patchVisiteMesures: vi.fn() }))
vi.mock('../../api/visitesApi', () => ({
  default: { patchVisiteMesures: (...a) => patchVisiteMesures(...a) },
}))

// AVIS51 — la file persistée est simulée par `opsEnAttente` (reste réel ailleurs).
const { opsEnAttente } = vi.hoisted(() => ({ opsEnAttente: vi.fn() }))
vi.mock('../../features/visites/visitesOffline', async (importOriginal) => ({
  ...(await importOriginal()),
  opsEnAttente: (...a) => opsEnAttente(...a),
}))

import VisiteMesuresForm from './VisiteMesuresForm'
import { notifyOfflineOutboxChange } from '../../lib/offlineOutbox'
import { documentContrat } from '../../test/fixtures/contractSamples'
import { toast } from '../../ui/confirm'

beforeEach(() => { vi.clearAllMocks(); opsEnAttente.mockResolvedValue([]) })

describe('VisiteMesuresForm — VT10', () => {
  it('accepte un nombre décimal tapé caractère par caractère sans le rejeter (step="any", noValidate)', async () => {
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    const input = screen.getByLabelText(/Longueur de la zone utile/i)
    // Une saisie décimale progressive (« 1 » puis « 2 » puis « , » puis « 5 »)
    // ne doit JAMAIS être tronquée ou rejetée par le champ.
    await user.type(input, '12.5')
    expect(input).toHaveValue(12.5)
    expect(input).toHaveAttribute('step', 'any')
    expect(input.closest('form')).toHaveAttribute('novalidate')
  })

  it('affiche l’erreur SERVEUR sous le champ fautif exact, jamais un message générique', async () => {
    patchVisiteMesures.mockRejectedValue({
      response: { data: { erreurs: { pente_deg: 'La pente doit être comprise entre 0 et 90°.' } } },
    })
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{ pente_deg: 15 }} onSaved={() => {}} />,
    )
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(await screen.findByText('La pente doit être comprise entre 0 et 90°.')).toBeInTheDocument()
  })

  it('un refus hors champ (statut) s’affiche en alerte (ALEA64)', async () => {
    patchVisiteMesures.mockRejectedValue({
      response: { data: { erreurs: { statut: 'Visite validée : mesures gelées.' } } },
    })
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{ pente_deg: 15 }} onSaved={() => {}} />,
    )
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Visite validée : mesures gelées.')
  })

  it('categorie sans schéma (general) ne rend rien — jamais un formulaire vide inventé', () => {
    const { container } = render(
      <VisiteMesuresForm visiteId={7} categorie="general" libelle="Général" valeurs={{}} onSaved={() => {}} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('lectureSeule désactive les champs et masque le bouton d’enregistrement', () => {
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} lectureSeule onSaved={() => {}} />,
    )
    expect(screen.getByLabelText(/Longueur de la zone utile/i)).toBeDisabled()
    expect(screen.queryByRole('button', { name: /enregistrer les mesures/i })).not.toBeInTheDocument()
  })

  // ERR-QAH-VISITES-COUVERTURE-ENUM-SANS-AFFORDANCE — « Type de couverture »
  // et « État de la couverture » étaient des champs texte libres qui
  // n'acceptaient que des codes internes (400 sur « Tuile »/« Bon état »,
  // sans jamais montrer les valeurs permises). Ils rendent désormais des
  // listes (role combobox, comme « Orientation »), plus jamais des textbox.
  it('« Type de couverture », « Orientation » et « État de la couverture » rendent des boutons, ni liste ni champ texte libre', () => {
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    // T16 (K8 paire 5) — jusqu'à 8 choix : des boutons à un toucher, plus de liste à dérouler.
    expect(screen.getByRole('group', { name: 'Type de couverture' })).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Orientation' })).getAllByRole('button')).toHaveLength(8)
    expect(screen.getByRole('group', { name: 'État de la couverture' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Type de couverture' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'État de la couverture' })).not.toBeInTheDocument()
    // T16 — la phrase dit que rien n'attend le bouton du bas.
    expect(screen.getByTestId('mesures-auto')).toHaveTextContent('s’enregistre quand vous quittez le champ')
    expect(screen.getByTestId('mesures-auto')).toHaveTextContent('Le bouton du bas est facultatif')
  })

  it('« Type de couverture » propose exactement les codes serveur (Tuile, Tôle, Bac acier, Béton, Fibrociment, Autre)', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    const groupe = screen.getByRole('group', { name: 'Type de couverture' })
    expect(within(groupe).getAllByRole('button').map((x) => x.textContent))
      .toEqual(['Tuile', 'Tôle', 'Bac acier', 'Béton', 'Fibrociment', 'Autre'])
    await user.click(within(groupe).getByRole('button', { name: 'Bac acier' }))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls.at(-1)[2].type_couverture).toBe('bac_acier')
  })

  it('« État de la couverture » propose exactement Bon/Moyen/Mauvais, en boutons ≥ 48 px', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    const groupe = screen.getByRole('group', { name: 'État de la couverture' })
    expect(within(groupe).getAllByRole('button').map((b) => b.textContent)).toEqual(['Bon', 'Moyen', 'Mauvais'])
    for (const b of within(groupe).getAllByRole('button')) expect(b.className).toMatch(/min-h-12/)
    await user.click(within(groupe).getByRole('button', { name: 'Moyen' }))
    expect(within(groupe).getByRole('button', { name: 'Moyen' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls.at(-1)[2].etat_couverture).toBe('moyen')
  })
})

// CIQ609 — enregistrer → rouvrir → enregistrer sans toucher = même PATCH
// (valeurs de l'`exemple_ci` du contrat partagé, jamais inventées).
describe('VisiteMesuresForm — CIQ609 (aller-retour stable)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const MESURES = contrat.exemple_ci.mesures

  it.each(['toiture_ci', 'tableau_general', 'comptage', 'cheminement', 'acces_securite'])(
    '%s : le 2e enregistrement sans toucher envoie exactement le même PATCH', async (categorie) => {
      patchVisiteMesures.mockResolvedValue({ data: {} })
      const user = userEvent.setup()
      const nonReleves = contrat.exemple_ci._non_releves
      const premier = render(
        <VisiteMesuresForm
          visiteId={7} categorie={categorie} libelle={categorie} gabarit="ci"
          valeurs={MESURES[categorie]} nonReleves={nonReleves} onSaved={() => {}}
        />,
      )
      await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
      const p1 = patchVisiteMesures.mock.calls[0][2]
      premier.unmount()
      // Le serveur rend la valeur normalisée (nombres, null) : on la remet telle quelle.
      render(
        <VisiteMesuresForm
          visiteId={7} categorie={categorie} libelle={categorie} gabarit="ci"
          valeurs={JSON.parse(JSON.stringify(p1))} nonReleves={nonReleves} onSaved={() => {}}
        />,
      )
      await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
      expect(patchVisiteMesures.mock.calls[1][2]).toEqual(p1)
    })

  it('le gabarit toiture n’envoie jamais « _non_releves » (le serveur le refuse)', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls[0][2]).not.toHaveProperty('_non_releves')
  })
})

// CIQ661 — supplément MT : même aller-retour stable, valeurs de `exemple_ci_mt`.
describe('VisiteMesuresForm — CIQ661 (supplément MT)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const MT = contrat.exemple_ci_mt

  it.each(Object.keys(contrat.gabarit_ci_supplement_mt))(
    '%s : le 2e enregistrement sans toucher envoie exactement le même PATCH', async (categorie) => {
      patchVisiteMesures.mockResolvedValue({ data: {} })
      const user = userEvent.setup()
      const premier = render(
        <VisiteMesuresForm
          visiteId={7} categorie={categorie} libelle={categorie} gabarit="ci"
          valeurs={MT.mesures[categorie]} nonReleves={MT._non_releves} onSaved={() => {}}
        />,
      )
      await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
      const p1 = patchVisiteMesures.mock.calls[0][2]
      premier.unmount()
      render(
        <VisiteMesuresForm
          visiteId={7} categorie={categorie} libelle={categorie} gabarit="ci"
          valeurs={JSON.parse(JSON.stringify(p1))} nonReleves={MT._non_releves} onSaved={() => {}}
        />,
      )
      await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
      expect(patchVisiteMesures.mock.calls[1][2]).toEqual(p1)
    })
})

// AVIS51 — après fermeture/réouverture, les mesures en file se relisent.
describe('VisiteMesuresForm — AVIS51 (relire la file au montage)', () => {
  const op = (visite, categorie, valeurs, serverError = null) => ({
    clientOpId: `op-${visite}-${categorie}`, opType: 'visite.mesures',
    payload: { visite, categorie, valeurs }, serverError,
  })

  it('superpose les valeurs en file de CETTE visite et dit « Enregistré sur l’appareil »', async () => {
    opsEnAttente.mockResolvedValue([op(49, 'toiture', { longueur_m: 10 })])
    render(
      <VisiteMesuresForm visiteId={49} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    expect(await screen.findByText(/Enregistré sur l’appareil/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Longueur de la zone utile/i)).toHaveValue(10)
    expect(opsEnAttente).toHaveBeenCalledWith(49)
  })

  it('AVIS51 (T2) : l’op PART de la file (opsEnAttente vide) → « Envoyé » et onSaved appelé, jamais l’ancien état', async () => {
    opsEnAttente.mockResolvedValueOnce([op(49, 'toiture', { longueur_m: 10 })]).mockResolvedValue([])
    const onSaved = vi.fn()
    render(
      <VisiteMesuresForm visiteId={49} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={onSaved} />,
    )
    expect(await screen.findByText(/Enregistré sur l’appareil/)).toBeInTheDocument()
    expect(onSaved).not.toHaveBeenCalled()
    act(() => { notifyOfflineOutboxChange() }) // la file se vide : l'op est partie
    const etat = await screen.findByTestId('etat-synchro')
    await vi.waitFor(() => expect(etat).toHaveAttribute('data-etat', 'envoye'))
    expect(etat).toHaveTextContent('Mesures : Envoyé')
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/Enregistré sur l’appareil/)).not.toBeInTheDocument()
  })
  it('ignore l’op d’une autre catégorie : champ vide, aucun état', async () => {
    opsEnAttente.mockResolvedValue([op(49, 'tableau', { longueur_m: 10 })])
    render(
      <VisiteMesuresForm visiteId={49} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    await screen.findByLabelText(/Longueur de la zone utile/i)
    await Promise.resolve()
    expect(screen.getByLabelText(/Longueur de la zone utile/i)).toHaveValue(null)
    expect(screen.queryByText(/Enregistré sur l’appareil/)).not.toBeInTheDocument()
  })

  it('une op refusée par le serveur montre « Échec » et « Réessayer »', async () => {
    opsEnAttente.mockResolvedValue([op(49, 'toiture', { longueur_m: 10 }, 'Refusé')])
    render(
      <VisiteMesuresForm visiteId={49} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  })
})

describe('VisiteMesuresForm — libellé servi (T2/E8)', () => {
  it('prend le libellé SERVI (checklist[].champs[].libelle), unité comprise, sans la doubler ; repli local sinon', () => {
    const { unmount } = render(
      <VisiteMesuresForm
        visiteId={49} categorie="local_onduleur" libelle="Emplacement onduleur" valeurs={{}} onSaved={() => {}}
        libelles={{ profondeur_degagement_cm: 'Profondeur de dégagement devant le mur (cm)' }}
      />,
    )
    expect(screen.getByLabelText('Profondeur de dégagement devant le mur (cm)')).toBeInTheDocument()
    expect(screen.queryByLabelText(/devant le mur \(cm\) \(cm\)/)).not.toBeInTheDocument()
    // un champ sans libellé servi garde le libellé local + son unité
    expect(screen.getByLabelText('Largeur du mur libre (cm)')).toBeInTheDocument()
    unmount()
    render(<VisiteMesuresForm visiteId={49} categorie="local_onduleur" libelle="Emplacement onduleur" valeurs={{}} onSaved={() => {}} />)
    expect(screen.getByLabelText('Profondeur de dégagement devant le mur (cm)')).toBeInTheDocument()
  })
})

// AVIS53 — avertir sans bloquer ; bornes lues de la déclaration servie, jamais inventées.
describe('VisiteMesuresForm — AVIS53 (valeur peu plausible)', () => {
  const BORNES = { calibre_disjoncteur_a: { max_plausible: 630 } }

  it('4040 A : avertissement doux sous le champ, et l’enregistrement part quand même', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="tableau" libelle="Tableau" valeurs={{}} bornes={BORNES} onSaved={() => {}} />,
    )
    await user.type(screen.getByLabelText(/Calibre du disjoncteur principal/i), '4040')
    expect(screen.getByText(/Valeur inhabituelle — vérifiez : 4040 A/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    await vi.waitFor(() => expect(patchVisiteMesures).toHaveBeenCalled())
  })

  it('sans borne servie : aucune alerte (jamais une borne inventée)', async () => {
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="tableau" libelle="Tableau" valeurs={{}} onSaved={() => {}} />,
    )
    await user.type(screen.getByLabelText(/Calibre du disjoncteur principal/i), '4040')
    expect(screen.queryByText(/Valeur inhabituelle/)).not.toBeInTheDocument()
  })

  it('champ numérique et « Toit plat » Oui / Non : cible tactile ≥ 48 px, unité à côté du champ, groupes titrés', () => {
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{ toit_plat: true }} onSaved={() => {}} />,
    )
    const longueur = screen.getByLabelText('Longueur de la zone utile (m)')
    expect(longueur.className).toMatch(/min-h-12/)
    expect(longueur.parentElement).toHaveTextContent(/^m$/)
    const toit = screen.getByRole('group', { name: 'Toit plat' })
    expect(within(toit).getByRole('button', { name: 'Oui' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(toit).getByRole('button', { name: 'Non' }).className).toMatch(/min-h-12/)
    for (const titre of ['Zone utile', 'Pente et orientation', 'Couverture']) {
      expect(screen.getByRole('heading', { name: titre })).toBeInTheDocument()
    }
  })
})

// AVIS328 — mesures en un toucher, sans question inutile.
describe('VisiteMesuresForm — AVIS328 (Oui / Non en boutons, champs sans objet)', () => {
  const pompe = (valeurs) => render(
    <VisiteMesuresForm visiteId={7} categorie="pompe_existante" libelle="Pompe" gabarit="point_eau" valeurs={valeurs} onSaved={() => {}} />,
  )

  it('« Non » à « Une pompe est-elle déjà installée ? » masque les champs de la pompe actuelle', async () => {
    const user = userEvent.setup()
    pompe({ pompe_presente: true })
    expect(screen.getByLabelText('Type de la pompe actuelle')).toBeInTheDocument()
    const question = screen.getByRole('group', { name: 'Une pompe est-elle déjà installée ?' })
    await user.click(within(question).getByRole('button', { name: 'Non' }))
    expect(within(question).getByRole('button', { name: 'Non' })).toHaveAttribute('aria-pressed', 'true')
    for (const libelle of ['Type de la pompe actuelle', /Puissance de la pompe actuelle/, /Tension de la pompe actuelle/,
      'Alimentation de la pompe actuelle']) {
      expect(screen.queryByLabelText(libelle)).not.toBeInTheDocument()
    }
  })

  it('AVIS328 (T2) : champ masqué après saisie → vidé, `null` envoyé UNE fois puis plus jamais', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    pompe({ pompe_presente: true })
    await user.type(screen.getByLabelText(/Puissance de la pompe actuelle/), '5')
    const question = screen.getByRole('group', { name: 'Une pompe est-elle déjà installée ?' })
    await user.click(within(question).getByRole('button', { name: 'Non' }))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    const premier = patchVisiteMesures.mock.calls.at(-1)[2]
    expect(premier.pompe_actuelle_cv).toBeNull()
    expect(premier.pompe_presente).toBe(false)
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    const second = patchVisiteMesures.mock.calls.at(-1)[2]
    expect(Object.hasOwn(second, 'pompe_actuelle_cv')).toBe(false)
    // Réaffichés par « Oui », les champs sont VIDES (jamais l'ancien « 5 »).
    await user.click(within(question).getByRole('button', { name: 'Oui' }))
    expect(screen.getByLabelText(/Puissance de la pompe actuelle/)).toHaveValue(null)
  })

  it('AVIS328 (T2) : passer de Non à Oui dans le groupe n\'enregistre rien ; sortir du groupe enregistre une fois', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    pompe({ pompe_presente: true })
    const question = screen.getByRole('group', { name: 'Une pompe est-elle déjà installée ?' })
    await user.click(within(question).getByRole('button', { name: 'Non' }))
    await user.click(within(question).getByRole('button', { name: 'Oui' }))
    expect(patchVisiteMesures).not.toHaveBeenCalled()
    await user.click(screen.getByLabelText(/Puissance de la pompe actuelle/))
    await vi.waitFor(() => expect(patchVisiteMesures).toHaveBeenCalledTimes(1))
  })

  it('tri-état : « Oui » / « Non » en boutons ≥ 48 px, « Effacer » revient à « pas encore relevé »', async () => {
    const user = userEvent.setup()
    render(<VisiteMesuresForm visiteId={7} categorie="local_onduleur" libelle="Local" valeurs={{}} onSaved={() => {}} />)
    const groupe = screen.getByRole('group', { name: 'Local abrité' })
    expect(groupe).toHaveTextContent('pas encore relevé')
    const oui = within(groupe).getByRole('button', { name: 'Oui' })
    expect(oui.className).toMatch(/min-h-12/)
    expect(within(groupe).getByRole('button', { name: 'Non' }).className).toMatch(/min-h-12/)
    await user.click(oui)
    expect(oui).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(groupe).getByRole('button', { name: 'Effacer' }))
    expect(oui).toHaveAttribute('aria-pressed', 'false')
    expect(groupe).toHaveTextContent('pas encore relevé')
    expect(screen.queryByRole('combobox', { name: 'Local abrité' })).not.toBeInTheDocument()
  })

  it('« Débit non mesurable » coché (case AVANT le champ) : « Débit mesuré » désactivé et vidé', async () => {
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="point_eau" libelle="Point d'eau" gabarit="point_eau"
        valeurs={{ debit_mesure_m3h: 12 }} onSaved={() => {}} />,
    )
    const debit = screen.getByLabelText(/^Débit mesuré/)
    const caseDebit = screen.getByRole('checkbox', { name: 'Débit non mesurable sur place' })
    expect(caseDebit.compareDocumentPosition(debit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.click(caseDebit)
    expect(debit).toBeDisabled()
    expect(debit).toHaveValue(null)
    await user.click(screen.getByRole('checkbox', { name: 'Niveau non mesurable sur place' }))
    expect(screen.getByLabelText(/^Niveau statique/)).toBeDisabled()
  })

  it('CV et kW : UNE question, conversion affichée, aucune valeur écrite à la place du technicien', async () => {
    const user = userEvent.setup()
    pompe({ pompe_presente: true })
    const groupe = screen.getByRole('group', { name: 'Puissance de la pompe (l’une ou l’autre)' })
    await user.type(within(groupe).getByLabelText(/Puissance de la pompe actuelle/), '7.5')
    expect(groupe).toHaveTextContent('≈ 5,5 kW')
    expect(within(groupe).getByLabelText(/Puissance plaque/)).toHaveValue(null)
  })

  it('« Débit autorisé (L/s) » : conversion en m³/h affichée à côté', async () => {
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="administratif" libelle="Administratif" gabarit="point_eau" valeurs={{}} onSaved={() => {}} />,
    )
    await user.type(screen.getByLabelText(/Débit autorisé/), '2')
    expect(screen.getByText('≈ 7,2 m³/h')).toBeInTheDocument()
  })
})

// AVIS327 — des mesures tapées ne se perdent jamais en quittant la visite.
describe('VisiteMesuresForm — AVIS327 (enregistrement à la sortie du champ)', () => {
  const monter = () => {
    const router = createMemoryRouter([
      {
        path: '/visites/49',
        element: (
          <>
            <VisiteMesuresForm visiteId={49} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />
            <Link to="/ma-journee">Ma journée</Link>
          </>
        ),
      },
      { path: '/ma-journee', element: <p>Page Ma journée</p> },
    ], { initialEntries: ['/visites/49'] })
    return render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>)
  }

  it('10 / 6 / 20 puis « Ma journée » : une écriture par champ quitté, la dernière porte les trois valeurs', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    monter()
    await user.type(screen.getByLabelText(/Longueur de la zone utile/i), '10')
    await user.click(screen.getByLabelText(/Largeur de la zone utile/i))
    await user.keyboard('6')
    await user.click(screen.getByLabelText(/^Pente/i))
    await user.keyboard('20')
    await user.click(screen.getByRole('link', { name: 'Ma journée' }))
    // Jamais une requête par frappe (5 frappes, 3 champs quittés).
    await vi.waitFor(() => expect(patchVisiteMesures).toHaveBeenCalledTimes(3))
    expect(patchVisiteMesures.mock.calls[2][2]).toMatchObject({ longueur_m: 10, largeur_m: 6, pente_deg: 20 })
  })

  it('écriture encore en cours au moment de quitter : « Mesures non enregistrées — Rester / Quitter quand même »', async () => {
    patchVisiteMesures.mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    monter()
    await user.type(screen.getByLabelText(/Longueur de la zone utile/i), '10')
    await user.click(screen.getByRole('link', { name: 'Ma journée' }))
    expect(await screen.findByText('Mesures non enregistrées')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rester' }))
    expect(screen.getByLabelText(/Longueur de la zone utile/i)).toHaveValue(10)
    await user.click(screen.getByRole('link', { name: 'Ma journée' }))
    await user.click(await screen.findByRole('button', { name: 'Quitter quand même' }))
    expect(await screen.findByText('Page Ma journée')).toBeInTheDocument()
  })

  it('démontage sans sortie du champ : la saisie part quand même (même écriture, file comprise)', async () => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    const vue = render(
      <VisiteMesuresForm visiteId={49} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    await user.type(screen.getByLabelText(/Longueur de la zone utile/i), '10')
    expect(patchVisiteMesures).not.toHaveBeenCalled()
    vue.unmount()
    await vi.waitFor(() => expect(patchVisiteMesures).toHaveBeenCalledTimes(1))
    expect(patchVisiteMesures.mock.calls[0][2]).toMatchObject({ longueur_m: 10 })
  })
})

describe('VisiteMesuresForm — T5/V2 (un seul message pour un envoi mis en file)', () => {
  it('envoi mis en file (503) : l’état « Enregistré sur l’appareil » suffit, aucun toast « mises en file »', async () => {
    const succes = vi.spyOn(toast, 'success').mockImplementation(() => {})
    patchVisiteMesures.mockRejectedValue({ response: { status: 503, data: '<html>503</html>' } })
    opsEnAttente.mockResolvedValue([{
      clientOpId: 'op-7-toiture', opType: 'visite.mesures',
      payload: { visite: 7, categorie: 'toiture', valeurs: { pente_deg: 15 } }, serverError: null,
    }])
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{ pente_deg: 15 }} onSaved={() => {}} />,
    )
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(await screen.findByText(/Enregistré sur l’appareil/)).toBeInTheDocument()
    expect(succes).not.toHaveBeenCalledWith(expect.stringMatching(/mises en file/))
    succes.mockRestore()
  })
})

describe('VisiteMesuresForm — T5/V5 (un clic = un envoi)', () => {
  it('sortie de champ (sans cible de focus, iOS) puis clic sur « Enregistrer » : UN seul PATCH', async () => {
    let fin
    patchVisiteMesures.mockImplementation(() => new Promise((res) => { fin = () => res({ data: { data: {} } }) }))
    const user = userEvent.setup()
    render(
      <VisiteMesuresForm visiteId={7} categorie="toiture" libelle="Toiture" valeurs={{}} onSaved={() => {}} />,
    )
    const champ = screen.getByLabelText(/Longueur de la zone utile/i)
    await user.type(champ, '12')
    fireEvent.blur(champ) // un bouton ne prend pas le focus : relatedTarget = null
    fireEvent.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    fireEvent.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    await vi.waitFor(() => expect(patchVisiteMesures).toHaveBeenCalled())
    fin()
    await act(async () => { await Promise.resolve() })
    expect(patchVisiteMesures).toHaveBeenCalledTimes(1)
  })
})
