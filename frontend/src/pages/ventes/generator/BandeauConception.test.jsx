// AGEN12 — bandeau « La conception a changé » de l'écran devis. Les réponses
// mockées sont celles du contrat committé `conception_lead.json` (PACT10).
// Nouveau fichier car : composant neuf.
//
// Run : npx vitest run src/pages/ventes/generator/BandeauConception.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/ventesApi', () => ({
  default: { getConceptionLead: vi.fn(), mettreAJourConception: vi.fn(), reviserDevis: vi.fn() },
}))

import ventesApi from '../../../api/ventesApi'
import BandeauConception from './BandeauConception'
import { conceptionRangee, corpsApercuConception } from './hooks/useConceptionEcran'
import { useSaisiesSansLead } from './hooks/useVilleSansLead'
import ChampVilleSansLead from './ChampVilleSansLead'
import BandeauxEdition from './BandeauxEdition'
import CarteLeadClient from './CarteLeadClient'

const CONCEPTION = exempleContrat('ventes', 'conception_lead')
const MISE_A_JOUR = documentContrat('ventes', 'conception_lead').mettre_a_jour_conception.reponse
const LISTE = CONCEPTION.brouillons_a_mettre_a_jour[0]
const ECART = CONCEPTION.ecart_devis[0]
const panneaux = (q) => [{ id: 1, designation: 'Panneau Canadian Solar 710W', quantite: String(q), variante: '' }]

function rendre(devis, onMisAJour = vi.fn()) {
  const vue = render(<MemoryRouter><BandeauConception devis={devis} onMisAJour={onMisAJour} /></MemoryRouter>)
  return { ...vue, onMisAJour }
}

beforeEach(() => {
  vi.clearAllMocks()
  ventesApi.getConceptionLead.mockResolvedValue({ data: CONCEPTION })
  ventesApi.mettreAJourConception.mockResolvedValue({ data: MISE_A_JOUR })
})

describe('AGEN12 — bandeau « La conception a changé »', () => {
  it('brouillon retouché : le bandeau, « Mettre à jour », puis ce qui est appliqué et ce qui ne l’est pas', async () => {
    const devis = { id: LISTE.devis, reference: LISTE.reference, statut: 'brouillon', lead: CONCEPTION.lead,
      lignes: panneaux(8) }
    const { onMisAJour } = rendre(devis)
    const bandeau = await screen.findByTestId('bandeau-conception')
    const cible = CONCEPTION.valeurs[CONCEPTION.option_retenue].nb_panneaux.valeur
    expect(bandeau.textContent).toContain(`La conception de ce lead a changé : panneaux 8 → ${cible}`)
    expect(bandeau.textContent).toContain(LISTE.motif)
    await act(async () => { fireEvent.click(screen.getByTestId('bandeau-conception-mettre-a-jour')) })
    expect(ventesApi.mettreAJourConception).toHaveBeenCalledWith(LISTE.devis)
    expect(onMisAJour).toHaveBeenCalled()
    const resultat = await screen.findByTestId('bandeau-conception-resultat')
    expect(resultat.textContent).toContain('Brouillon mis à jour sur la conception du lead.')
    expect(screen.getByTestId('bandeau-conception-non-appliquees').textContent)
      .toContain(MISE_A_JOUR.non_appliquees[0].raison)
  })

  it('longueur de câble inhabituelle : le nouveau total se confirme avant la mise à jour', async () => {
    const refus = exempleContrat('ventes', 'devis_reappliquer_lead', 'exemple_409_total')
    const dialogue = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    ventesApi.mettreAJourConception.mockImplementation((id, corps) => (corps
      ? Promise.resolve({ data: MISE_A_JOUR }) : Promise.reject({ response: { status: 409, data: refus } })))
    const { onMisAJour } = rendre({ id: LISTE.devis, reference: LISTE.reference, statut: 'brouillon',
      lead: CONCEPTION.lead, lignes: panneaux(8) })
    const cliquer = () => act(async () => {
      fireEvent.click(screen.getByTestId('bandeau-conception-mettre-a-jour')) })
    await screen.findByTestId('bandeau-conception')
    await cliquer()
    expect(String(dialogue.mock.calls[0][0])).toContain('Nouveau total')
    expect(onMisAJour).not.toHaveBeenCalled()
    await cliquer()
    expect(ventesApi.mettreAJourConception)
      .toHaveBeenLastCalledWith(LISTE.devis, { total_confirme: refus.nouveau_total_ttc })
    expect(onMisAJour).toHaveBeenCalled()
  })

  it('Lot 69 — brouillon du générateur porté à 12, conception à 15 / 17 : bandeau et « Mettre à jour »', async () => {
    const [option, autre] = Object.keys(CONCEPTION.valeurs)
    const servi = CONCEPTION.ecart_devis.find((e) => e.devis_ref === LISTE.reference)
    const ecarts = [{ ...servi, devis: 12, conception: 15, option }, { ...servi, devis: 12, conception: 17, option: autre }]
    ventesApi.getConceptionLead.mockResolvedValue({ data: { ...CONCEPTION, ecart_devis: [ECART, ...ecarts] } })
    rendre({ id: LISTE.devis, reference: LISTE.reference, statut: 'brouillon', lead: CONCEPTION.lead,
      lignes: panneaux(12) })
    const bandeau = await screen.findByTestId('bandeau-conception')
    expect(bandeau.textContent).toContain(
      'La conception de ce lead a changé : panneaux 12 → 15 sans batterie, 12 → 17 avec batterie.')
    expect(screen.getByTestId('bandeau-conception-mettre-a-jour').textContent).toBe('Mettre à jour')
  })

  it('brouillon intact (non listé) : aucun bandeau', async () => {
    const { container } = rendre({ id: 999, reference: 'DEV-X', statut: 'brouillon', lead: CONCEPTION.lead,
      lignes: panneaux(8) })
    await waitFor(() => expect(ventesApi.getConceptionLead).toHaveBeenCalledWith(CONCEPTION.lead))
    await act(async () => {})
    expect(container.textContent).toBe('')
  })

  it('devis envoyé dont la conception a bougé : « Réviser le devis », jamais « Mettre à jour »', async () => {
    rendre({ id: 14, reference: ECART.devis_ref, statut: 'envoye', lead: CONCEPTION.lead, lignes: panneaux(14) })
    const bandeau = await screen.findByTestId('bandeau-conception-envoye')
    expect(bandeau.textContent).toContain(`${ECART.valeur} ${ECART.devis} → ${ECART.conception}`)
    expect(screen.getByTestId('bandeau-conception-reviser').textContent).toBe('Réviser le devis')
    expect(screen.queryByTestId('bandeau-conception-mettre-a-jour')).toBeNull()
  })

  it('Lot 69 — calcul en file (200 « en_calcul ») : rien de rangé, aucun bandeau', async () => {
    const enCalcul = exempleContrat('ventes', 'conception_lead', 'exemple_en_calcul')
    expect(conceptionRangee(enCalcul)).toBeNull()
    expect(conceptionRangee(exempleContrat('ventes', 'conception_lead', 'exemple_aucune'))).toBeNull()
    expect(conceptionRangee(CONCEPTION)).toBe(CONCEPTION)
    ventesApi.getConceptionLead.mockResolvedValue({ data: enCalcul })
    const { container } = rendre({ id: LISTE.devis, reference: LISTE.reference, statut: 'brouillon',
      lead: CONCEPTION.lead, lignes: panneaux(8) })
    await waitFor(() => expect(ventesApi.getConceptionLead).toHaveBeenCalledWith(CONCEPTION.lead))
    await act(async () => {})
    expect(container.textContent).toBe('')
  })

  it('sans lead : rien n’est demandé', () => {
    const { container } = rendre({ id: 5, reference: 'DEV-Y', statut: 'brouillon', lead: null, lignes: [] })
    expect(container.textContent).toBe('')
    expect(ventesApi.getConceptionLead).not.toHaveBeenCalled()
  })
})

// T4-X6-012 — devis commercial / industriel : la fiche du lead changée dans un AUTRE onglet ;
// le bandeau apparaît quand la fenêtre revient au premier plan (sans recharger la page) et
// après un enregistrement ; un brouillon non retouché qui a suivi le dit et se recharge.
describe('T4-X6-012 — bandeau relu au retour sur l’onglet (devis C&I)', () => {
  const ci = { id: LISTE.devis, reference: LISTE.reference, statut: 'brouillon', lead: CONCEPTION.lead,
    mode_installation: 'commercial', lignes: panneaux(14), updated_at: '2026-11-25T09:00:00Z' }
  const sansListe = { ...CONCEPTION, brouillons_a_mettre_a_jour: [], ecart_devis: [] }
  const revenir = async () => { await act(async () => { window.dispatchEvent(new Event('focus')) }) }

  it('brouillon retouché listé après le changement : bandeau au retour sur l’onglet', async () => {
    ventesApi.getConceptionLead.mockResolvedValueOnce({ data: sansListe })
    rendre(ci)
    await waitFor(() => expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('bandeau-conception')).toBeNull()
    await revenir()
    const bandeau = await screen.findByTestId('bandeau-conception')
    expect(bandeau.textContent).toContain('La conception de ce lead a changé')
    expect(screen.getByTestId('bandeau-conception-mettre-a-jour')).toBeTruthy()
  })

  it('après un enregistrement (jeton avancé) : relu, bandeau', async () => {
    ventesApi.getConceptionLead.mockResolvedValueOnce({ data: sansListe })
    const { rerender } = rendre(ci)
    await waitFor(() => expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1))
    rerender(<MemoryRouter><BandeauConception devis={{ ...ci, updated_at: '2026-11-25T09:05:00Z' }}
      onMisAJour={vi.fn()} /></MemoryRouter>)
    expect(await screen.findByTestId('bandeau-conception')).toBeTruthy()
  })

  it('brouillon non retouché : la version avance, il l’a suivie — « Recharger »', async () => {
    ventesApi.getConceptionLead.mockResolvedValueOnce({ data: sansListe })
      .mockResolvedValue({ data: { ...sansListe, version: CONCEPTION.version + 1 } })
    const { onMisAJour } = rendre(ci)
    await waitFor(() => expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1))
    await revenir()
    const suivi = await screen.findByTestId('bandeau-conception-suivi')
    expect(suivi.textContent).toContain('il suit la nouvelle conception')
    await act(async () => { fireEvent.click(screen.getByTestId('bandeau-conception-recharger')) })
    expect(onMisAJour).toHaveBeenCalled()
    expect(screen.queryByTestId('bandeau-conception-suivi')).toBeNull()
  })
})

// E7d (revue lot 4, M4) — « Mettre à jour » ne perd JAMAIS une saisie non enregistrée :
// avec des modifications à l'écran (`dirty`), il demande d'abord (enregistrer puis mettre à
// jour, ou annuler) ; il n'efface rien en silence. Les deux branches, sur le vrai bandeau
// d'édition (`BandeauxEdition`), puis sans modification : aucune question.
describe('M4 — « Mettre à jour » avec des modifications non enregistrées', () => {
  const devis = { id: LISTE.devis, reference: LISTE.reference, statut: 'brouillon', lead: CONCEPTION.lead,
    lignes: panneaux(8) }
  function rendreEdition({ dirty, choix, enregistre = true }) {
    const props = {
      clear: vi.fn(), setRechargeEdit: vi.fn(), confirm: vi.fn(() => Promise.resolve(choix)),
      enregistrer: vi.fn(() => Promise.resolve(enregistre)),
    }
    render(<MemoryRouter><BandeauxEdition editDevis={devis} dirty={dirty} conflitVerrou={null}
      setConflitVerrou={vi.fn()} forcerSansJetonRef={{ current: false }} handleSubmit={vi.fn()}
      brouillonProposable={false} restored={null} handleRestoreDraft={vi.fn()} discard={vi.fn()} savedAt={null}
      refsLoading={false} loadFailed={[]} saleWarnings={[]} {...props} /></MemoryRouter>)
    return props
  }
  const cliquer = async () => {
    await screen.findByTestId('bandeau-conception')
    await act(async () => { fireEvent.click(screen.getByTestId('bandeau-conception-mettre-a-jour')) })
  }

  it('modifications à l’écran + « Annuler » : rien n’est effacé, rien n’est mis à jour', async () => {
    const p = rendreEdition({ dirty: true, choix: false })
    await cliquer()
    expect(p.confirm).toHaveBeenCalledTimes(1)
    expect(p.confirm.mock.calls[0][0].confirmLabel).toBe('Enregistrer puis mettre à jour')
    expect(p.enregistrer).not.toHaveBeenCalled()
    expect(ventesApi.mettreAJourConception).not.toHaveBeenCalled()
    expect(p.clear).not.toHaveBeenCalled()
    expect(screen.getByTestId('bandeau-conception')).toBeTruthy()
  })

  it('modifications à l’écran + « Enregistrer puis mettre à jour » : enregistré AVANT la mise à jour', async () => {
    const p = rendreEdition({ dirty: true, choix: true })
    await cliquer()
    await waitFor(() => expect(ventesApi.mettreAJourConception).toHaveBeenCalledWith(LISTE.devis))
    expect(p.enregistrer.mock.invocationCallOrder[0])
      .toBeLessThan(ventesApi.mettreAJourConception.mock.invocationCallOrder[0])
    expect(p.clear).toHaveBeenCalled()
    expect(p.setRechargeEdit).toHaveBeenCalled()
  })

  it('enregistrement refusé (validation) : la mise à jour n’a pas lieu', async () => {
    const p = rendreEdition({ dirty: true, choix: true, enregistre: false })
    await cliquer()
    await waitFor(() => expect(p.enregistrer).toHaveBeenCalled())
    expect(ventesApi.mettreAJourConception).not.toHaveBeenCalled()
    expect(p.clear).not.toHaveBeenCalled()
  })

  it('aucune modification : mise à jour directe, aucune question', async () => {
    const p = rendreEdition({ dirty: false, choix: false })
    await cliquer()
    await waitFor(() => expect(ventesApi.mettreAJourConception).toHaveBeenCalledWith(LISTE.devis))
    expect(p.confirm).not.toHaveBeenCalled()
  })
})

// R28-2 — la version révisée DIT pourquoi sa production diffère du devis révisé : la phrase est
// servie telle quelle par le serveur (`ecart_inclinaison_revision`), jamais recomposée ici.
describe('R28-2 — écart d’inclinaison d’une version révisée', () => {
  const PHRASE = 'Production de cette version calculée à 20° (inclinaison supposée, règle en vigueur depuis le '
    + '3 décembre 2026) ; le devis DEV-X garde son calcul d’origine à 30° (inclinaison supposée avant le '
    + '3 décembre 2026) : à matériel égal, la production diffère pour cette raison.'
  const rendreV2 = (ecart) => render(<MemoryRouter><BandeauxEdition
    editDevis={{ id: 77, reference: 'DEV-Y', statut: 'brouillon', lead: null, lignes: [],
      ecart_inclinaison_revision: ecart }}
    conflitVerrou={null} setConflitVerrou={vi.fn()} forcerSansJetonRef={{ current: false }} handleSubmit={vi.fn()}
    brouillonProposable={false} restored={null} handleRestoreDraft={vi.fn()} discard={vi.fn()} savedAt={null}
    refsLoading={false} loadFailed={[]} saleWarnings={[]} clear={vi.fn()} setRechargeEdit={vi.fn()} /></MemoryRouter>)

  it('phrase servie : affichée telle quelle', () => {
    rendreV2(PHRASE)
    expect(screen.getByTestId('devis-ecart-inclinaison-revision').textContent).toBe(PHRASE)
  })

  it('phrase vide : rien', () => {
    rendreV2('')
    expect(screen.queryByTestId('devis-ecart-inclinaison-revision')).toBeNull()
  })
})

const refusVille = {
  champ: 'ville', villes: ['Casablanca', 'Rabat'],
  message: 'Ville inconnue du moteur : choisissez la ville dans le champ « Ville » du devis.',
}

describe('R11-20 — la ville d’un devis sans lead', () => {
  it('le refus de ville fait apparaître le champ « Ville », qu’il nomme ; la saisie reste affichée ensuite', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<ChampVilleSansLead refus={refusVille} value="" onChange={onChange} />)
    expect(screen.getByText(refusVille.message)).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Ville'))
    await userEvent.click(await screen.findByRole('option', { name: 'Rabat' }))
    expect(onChange).toHaveBeenCalledWith('Rabat')
    rerender(<ChampVilleSansLead refus={null} value="Rabat" onChange={onChange} />)
    expect(screen.getByLabelText('Ville')).toHaveTextContent('Rabat')
    expect(screen.queryByText(refusVille.message)).toBeNull()
  })

  it('sans refus de ville, aucun champ', () => {
    render(<ChampVilleSansLead refus={{ champ: 'facture_hiver' }} value="" onChange={() => {}} />)
    expect(screen.queryByLabelText('Ville')).toBeNull()
  })

  it('l’aperçu sans lead part avec le client choisi et la ville saisie ; avec un lead, ni l’un ni l’autre', () => {
    const base = { modeInstallation: 'residentiel', fHiver: '1234.5', clientId: '12', ville: 'Rabat' }
    expect(corpsApercuConception(base)).toMatchObject({
      client: 12, entrees: { facture_hiver: '1234.5', ville: 'Rabat', type_installation: 'residentiel' },
    })
    const avecLead = corpsApercuConception({ ...base, leadId: '7' })
    expect(avecLead.client).toBeUndefined()
    expect(avecLead.entrees.ville).toBeUndefined()
    expect(corpsApercuConception({ modeInstallation: 'residentiel', clientId: '12', ville: 'Rabat' })).toBeNull()
  })

  it('la ville et les phases saisies ne suivent pas un autre client ; un devis rouvert les rend', () => {
    const enregistrees = { client: '1', ville: 'Agadir', phase: 'monophase' }
    const { result, rerender } = renderHook((id) => useSaisiesSansLead(id, enregistrees), { initialProps: '1' })
    expect([result.current.ville, result.current.phase]).toEqual(['Agadir', 'monophase'])
    act(() => result.current.setVille('Rabat'))
    act(() => result.current.setPhase(''))
    expect([result.current.ville, result.current.phase]).toEqual(['Rabat', ''])
    rerender('2')
    expect([result.current.ville, result.current.phase]).toEqual(['', ''])
  })

  it('devis rouvert : la ville enregistrée s’affiche sans refus ; « Phases du compteur » en résidentiel', () => {
    const { rerender } = render(<ChampVilleSansLead refus={null} value="Agadir" onChange={() => {}} />)
    expect(screen.getByText('Agadir')).toBeTruthy()
    expect(screen.queryByText('Phases du compteur')).toBeNull()
    rerender(<ChampVilleSansLead refus={null} value="" onChange={() => {}} phase="" onPhase={() => {}} />)
    expect(screen.getByText('Phases du compteur')).toBeTruthy()
  })
})

const rendreCarteClient = (props) => render(
  <CarteLeadClient
    clients={[]} saving={false} errors={{}} editDevis={{ client_nom: 'Client Essai' }}
    leadId="" clientId="5" leadsListe={[]} selectedLead={null} selectedClient={null}
    champVille={{ refus: null, value: 'Agadir', onChange: () => {}, phase: 'triphase', onPhase: () => {} }}
    {...props}
  />,
)

describe('R11-20 — devis SANS lead rouvert', () => {
  it('« Ville » et « Phases du compteur » restent à l\'écran avec un editId', () => {
    rendreCarteClient({ editId: 77 })
    expect(screen.getByText('Ville')).toBeTruthy()
    expect(screen.getByText('Phases du compteur')).toBeTruthy()
  })

  it('devis avec lead : aucun des deux champs', () => {
    rendreCarteClient({ editId: 77, leadId: '12' })
    expect(screen.queryByText('Ville')).toBeNull()
    expect(screen.queryByText('Phases du compteur')).toBeNull()
  })

  it('une valeur vidée à la main est signalée, pas une valeur jamais saisie', () => {
    const { result } = renderHook(() => useSaisiesSansLead('5', { client: '5', ville: 'Agadir', phase: 'triphase' }))
    expect([result.current.villeVidee, result.current.phaseVidee]).toEqual([false, false])
    act(() => result.current.setVille(''))
    act(() => result.current.setPhase(''))
    expect([result.current.ville, result.current.villeVidee]).toEqual(['', true])
    expect([result.current.phase, result.current.phaseVidee]).toEqual(['', true])
  })
})
