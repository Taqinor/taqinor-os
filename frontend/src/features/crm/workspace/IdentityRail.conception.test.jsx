import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react'
import { initState } from './draftCore'
import IdentityRail from '../../../test/FicheIdentite'
import { useLeadDraft } from './useLeadDraft'
import crmApi from '../../../api/crmApi'
import calepinageApi from '../../../api/calepinageApi'
import ventesApi from '../../../api/ventesApi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* PV22 — chip « conception 3D » du rail identité. Les données viennent du bloc
   `conception` {kwc, image_url} DÉJÀ servi par la fiche lead (PV78) : aucun
   appel réseau n'est ajouté. NULL-SAFE : sans conception, le chip n'existe pas
   — jamais un « 0 kWc », jamais une vignette vide. */

vi.mock('../../../hooks/useHasPermission', () => ({
  useIsAdminOrResponsable: () => true,
}))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getLeadDuplicates: vi.fn(() => Promise.resolve({ data: [] })),
    getLeadClientMatch: vi.fn(() => Promise.resolve({ data: [] })),
    mergeLeads: vi.fn(() => Promise.resolve({ data: {} })),
    getLead: vi.fn(),
    updateLead: vi.fn(),
  },
}))
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { depuisLead: vi.fn() } },
}))
vi.mock('../../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
vi.mock('../../../components/AssigneePicker', () => ({
  default: () => <div data-testid="assignee" />,
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

const makeState = (over = {}) => initState({
  lead: {
    id: 7, nom: 'Karim', prenom: 'B.', ville: 'Agadir',
    telephone: '0612345678', is_archived: false,
    devis_auto: { pret: false, message: 'Renseignez la facture.' },
    ...over,
  },
  mode: 'edit',
})

describe('PV22 — chip conception 3D (IdentityRail)', () => {
  it('ACAL273 / R2-11 — « vendus » seulement si le devis est accepté, sinon « devisés », « conçus » sans devis', () => {
    const { unmount } = render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 5.5, image_url: null, calepinage: null,
            devis: { id: 4, reference: 'DV-4', statut: 'accepte' },
          },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('5,50 kWc vendus')
    unmount()
    const brouillon = render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 5.5, image_url: null, calepinage: { id: 12, statut: 'brouillon' },
            devis: { id: 4, reference: 'DV-4', statut: 'brouillon', kwc: 5.5 },
          },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('5,50 kWc devisés')
    brouillon.unmount()
    render(
      <IdentityRail
        state={makeState({
          conception: { kwc: 8.52, image_url: null, calepinage: { id: 12, statut: 'brouillon' } },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('8,52 kWc conçus')
  })

  it('Y-3 — sans pose, la pastille dit un besoin estimé, jamais « conçus »', () => {
    const sansPose = render(
      <IdentityRail
        state={makeState({
          facture_hiver: '1500',
          conception: { kwc: 5.72, image_url: null, calepinage: null, devis: null, estime: true },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    const chip = screen.getByTestId('lw-chip-conception')
    expect(chip).toHaveTextContent('Besoin estimé d’après la facture : 5,72 kWc')
    expect(chip).not.toHaveTextContent('conçus')
    sansPose.unmount()
    render(
      <IdentityRail
        state={makeState({
          conception: { kwc: 5.72, image_url: null, calepinage: null, devis: null, estime: true },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('Besoin estimé : 5,72 kWc')
  })

  it('lot 51 — « devisés » dit les kWc du devis (4 panneaux), jamais ceux de la conception (11 panneaux)', () => {
    const pose = (devis) => render(
      <IdentityRail
        state={makeState({
          conception: { kwc: 7.81, image_url: null, calepinage: { id: 12, statut: 'brouillon' }, devis },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    const devise = pose({ id: 4, reference: 'DV-4', statut: 'brouillon', kwc: 2.84 })
    const chip = screen.getByTestId('lw-chip-conception')
    expect(chip).toHaveTextContent('2,84 kWc devisés')
    expect(chip).not.toHaveTextContent('7,81')
    devise.unmount()
    pose({ id: 4, reference: 'DV-4', statut: 'brouillon', kwc: null })
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('7,81 kWc conçus')
    expect(screen.getByTestId('lw-chip-conception')).not.toHaveTextContent('devisés')
  })

  it('ACAL2021 — jamais « vendus » quand le devis accepté porte une autre puissance que la conception', () => {
    const autre = render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 21.6, image_url: null, calepinage: null,
            devis: { id: 4, reference: 'DV-4', statut: 'accepte', kwc: 15.75 },
          },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    const chip = screen.getByTestId('lw-chip-conception')
    expect(chip).not.toHaveTextContent('vendus')
    expect(chip).toHaveTextContent('21,60 kWc conçus · devis accepté 15,75 kWc')
    expect(chip).toHaveAttribute('title', 'Puissance conçue sur le calepinage ouvert de ce lead')
    autre.unmount()
    const illisible = render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 21.6, image_url: null, calepinage: null,
            devis: { id: 4, reference: 'DV-4', statut: 'accepte', kwc: null },
          },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-chip-conception')).not.toHaveTextContent('vendus')
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('21,60 kWc conçus')
    illisible.unmount()
    render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 15.75, image_url: null, calepinage: null,
            devis: { id: 4, reference: 'DV-4', statut: 'accepte', kwc: 15.75 },
          },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('15,75 kWc vendus')
  })

  it('R2-10 — la fiche montre le calepinage (référence, un clic) et le devis, devis ou non', () => {
    render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 5.5, image_url: null,
            calepinage: { id: 25, statut: 'brouillon', reference: 'CAL-2611-0025' },
            devis: { id: 71, reference: 'DV-71', statut: 'envoye' },
          },
          devis: [{ id: 71, reference: 'DV-71', statut: 'envoye', total_ttc: 1000, retenu: true }],
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    expect(screen.getByTestId('lw-lien-calepinage')).toHaveTextContent('CAL-2611-0025')
    expect(screen.getByTestId('lw-lien-calepinage')).toHaveAttribute('href', '/calepinage/25')
    expect(screen.getByTestId('lw-lien-devis')).toHaveAttribute('href', '/ventes/devis?devis=71')
  })

  // Lot 69 (toit neuf) — la porte du rail dit ce qu'elle fait : un calepinage existe ⇒ « Ouvrir le calepinage », sinon « Dessiner le toit ».
  it('Lot 69 — calepinage existant : le bouton du rail s’appelle « Ouvrir le calepinage » ; sans calepinage : « Dessiner le toit »', () => {
    const { unmount } = render(
      <IdentityRail state={makeState({ conception: { kwc: 5.5, image_url: null, calepinage: { id: 25, statut: 'brouillon' } } })} onAction={vi.fn()} users={[]} />,
    )
    expect(screen.getByRole('button', { name: /Ouvrir le calepinage/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Dessiner le toit/ })).toBeNull()
    unmount()
    render(<IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    expect(screen.getByRole('button', { name: /Dessiner le toit/ })).toBeInTheDocument()
  })

  it('P99-03 — lead de pompage : « Dessiner le champ au sol »', () => {
    render(<IdentityRail state={makeState({ type_installation: 'agricole' })} onAction={vi.fn()} users={[]} />)
    expect(screen.getByRole('button', { name: /Dessiner le champ au sol/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Dessiner le toit/ })).toBeNull()
  })

  it('lead sans calepinage : aucune ligne Calepinage', () => {
    render(<IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-lien-calepinage')).toBeNull()
  })

  it('affiche les kWc conçus et la vignette du toit servis par la fiche', () => {
    render(
      <IdentityRail
        state={makeState({
          conception: {
            kwc: 7.7, image_url: 'https://minio.test/toit-7.png',
            calepinage: { id: 12, statut: 'brouillon' },
          },
        })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    const chip = screen.getByTestId('lw-chip-conception')
    // VX75 — les kWc passent par le formateur partagé (2 décimales, virgule
    // française), comme partout ailleurs où l'app affiche une puissance
    // crête (variante AO, choix de devis, générateur). « 7,7 » était la
    // concaténation brute d'avant.
    expect(chip).toHaveTextContent('7,70 kWc conçus')
    const vignette = chip.querySelector('img')
    expect(vignette).toHaveAttribute('src', 'https://minio.test/toit-7.png')
    // Décorative : jamais annoncée deux fois par le lecteur d'écran.
    expect(vignette).toHaveAttribute('alt', '')
  })

  it('sans image : le chip reste, la vignette disparaît', () => {
    render(
      <IdentityRail
        state={makeState({ conception: { kwc: 12, image_url: '', calepinage: { id: 3, statut: 'valide' } } })}
        onAction={vi.fn()}
        users={[]}
      />,
    )
    const chip = screen.getByTestId('lw-chip-conception')
    expect(chip).toHaveTextContent('12,00 kWc conçus')
    expect(chip.querySelector('img')).toBeNull()
  })

  it('aucune conception (bloc absent, null, ou 0 kWc) : aucun chip', () => {
    const { rerender } = render(
      <IdentityRail state={makeState()} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-chip-conception')).toBeNull()

    rerender(
      <IdentityRail
        state={makeState({ conception: { kwc: null, image_url: '' } })}
        onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-chip-conception')).toBeNull()

    rerender(
      <IdentityRail
        state={makeState({ conception: { kwc: 0, image_url: '' } })}
        onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-chip-conception')).toBeNull()
  })
})

/* MAJEUR2 — la réponse du PATCH (autosauvegarde de la facture) n'embarque pas `conception` : la fiche garde son
   calepinage pendant le recalcul, puis relit le détail ; « Ouvrir le calepinage » l'ouvre (200, calepinage existant). */
describe('MAJEUR2 — le calepinage reste sur la fiche après l’enregistrement', () => {
  const calepinage = { id: 12, statut: 'brouillon', reference: 'CAL-2026-12' }
  const lead = {
    id: 7, nom: 'Karim', telephone: '0612345678', is_archived: false,
    conception: { kwc: 5.72, image_url: null, calepinage, devis: null },
  }
  let draft
  function Fiche() {
    draft = useLeadDraft(lead, { mode: 'edit' })
    return <IdentityRail state={draft.state} onAction={vi.fn()} users={[]} />
  }

  it('garde kWc, référence et bouton, relit le détail, et ouvre le calepinage existant', async () => {
    const onglet = { location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(onglet)
    // Sérialiseur d'écriture : aucune des clés « détail seulement ».
    crmApi.updateLead.mockResolvedValue({ data: { id: 7, nom: 'Karim', facture_hiver: '900' } })
    let repondreDetail
    crmApi.getLead.mockReturnValue(new Promise((resolve) => { repondreDetail = resolve }))
    calepinageApi.calepinages.depuisLead.mockResolvedValue({
      status: 200, data: { calepinage: 12, reference: 'CAL-2026-12', lead: 7, cree: false },
    })

    render(<Fiche />)
    act(() => { draft.setField('facture_hiver', '900') })
    await act(async () => { await draft.flush() })

    // Pendant la relecture : rien ne s'efface.
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('5,72 kWc conçus')
    expect(screen.getByTestId('lw-lien-calepinage')).toHaveTextContent('CAL-2026-12')
    expect(screen.queryByText(/Dessiner le toit/)).toBeNull()

    // Après : le chiffre relu au serveur fait foi.
    await act(async () => {
      repondreDetail({ data: { ...lead, facture_hiver: '900', conception: { ...lead.conception, kwc: 6.1 } } })
    })
    expect(screen.getByTestId('lw-chip-conception')).toHaveTextContent('6,10 kWc conçus')

    fireEvent.click(screen.getByRole('button', { name: 'Calepinage — Ouvrir le calepinage' }))
    await waitFor(() => expect(onglet.location.href).toBe('/calepinage/12'))
  })
})

/* MAJEUR2b — le navigateur bloque la nouvelle fenêtre (`window.open` rend null) : le serveur a répondu 200, l'écran
   le dit et donne un lien direct vers l'atelier. */
describe('MAJEUR2b — fenêtre bloquée : jamais un clic sans effet', () => {
  it('dit que la fenêtre est bloquée et offre le lien vers le calepinage', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    calepinageApi.calepinages.depuisLead.mockResolvedValue({ status: 200, data: { calepinage: 12, cree: false } })
    const conception = { kwc: 5.72, calepinage: { id: 12, reference: 'CAL-2026-12' }, devis: null }
    render(<IdentityRail state={makeState({ conception })} onAction={vi.fn()} users={[]} />)
    expect(screen.queryByTestId('lw-calepinage-bloque')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Calepinage — Ouvrir le calepinage' }))

    const message = await screen.findByTestId('lw-calepinage-bloque')
    expect(message).toHaveTextContent('Le navigateur a bloqué la nouvelle fenêtre.')
    expect(screen.getByRole('link', { name: 'Ouvrir le calepinage ici' })).toHaveAttribute('href', '/calepinage/12')
  })
})

describe('L5F-229 — la pastille de puissance pendant un recalcul', () => {
  const conception = { kwc: 5.5, image_url: null, calepinage: null, devis: null }

  it.each([
    ['version périmée', () => ({ ...exempleContrat('ventes', 'conception_lead'), perimee: true }), true],
    ['calcul en file', () => ({ etat: 'en_calcul', code: 'conception_en_calcul' }), true],
    ['version à jour', () => ({ ...exempleContrat('ventes', 'conception_lead'), perimee: false }), false],
  ])('%s', async (_cas, reponse, enCours) => {
    const lu = vi.spyOn(ventesApi, 'getConceptionLead').mockResolvedValue({ data: reponse() })
    const { unmount } = render(<IdentityRail state={makeState({ conception })} onAction={vi.fn()} users={[]} />)
    await waitFor(() => expect(lu).toHaveBeenCalled())
    await act(async () => { await Promise.resolve() })
    const pastille = screen.getByTestId('lw-chip-conception')
    expect(pastille).toHaveTextContent('5,50 kWc conçus')
    if (enCours) expect(pastille).toHaveTextContent('· calcul en cours')
    else expect(pastille).not.toHaveTextContent('calcul en cours')
    unmount()
    lu.mockRestore()
  })
})
