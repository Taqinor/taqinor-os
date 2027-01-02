import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { documentContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

/* ADOC114 — le devis à DEUX options demande le choix au client dans le dialogue
   d'acceptation et l'envoie dans `option` (contrat mes_devis_liste.json,
   variante `exemple_deux_options` + `acceptation`). Le « serveur de test »
   reproduit le 400 du contrat quand `option` manque. */

vi.mock('../../../api/portailApi', () => ({
  default: { devis: { liste: vi.fn(), accepter: vi.fn(), pdfUrl: (id) => `/pdf/${id}` } },
}))
const toastSpy = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../../ui', async (orig) => {
  const m = await orig()
  return { ...m, toast: { ...m.toast, success: toastSpy.success, error: toastSpy.error } }
})

import portailApi from '../../../api/portailApi'
import PortailClientDevis from './PortailClientDevis.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const contrat = documentContrat('portail', 'mes_devis_liste')

function serveur() {
  let accepte = false
  portailApi.devis.liste.mockImplementation(() => {
    const r = reponseContrat('portail', 'mes_devis_liste', 'exemple_deux_options')
    // Le choix de l'option est testé SEUL : l'identité d'entreprise (CIQ322)
    // que la ligne du contrat exige aussi a son propre fichier de test.
    r.data.results[0] = { ...r.data.results[0], exige_identite_entreprise: false }
    if (accepte) {
      r.data.results[0] = { ...r.data.results[0], accepte: true, acceptable: false, statut: 'accepte', statut_display: 'Accepté' }
    }
    return Promise.resolve(r)
  })
  portailApi.devis.accepter.mockImplementation((id, corps) => {
    if (!corps.option) {
      return Promise.reject({
        response: { status: 400, data: contrat.acceptation.reponses['400_option_manquante'] },
      })
    }
    accepte = true
    return Promise.resolve({ data: contrat.acceptation.reponses['200'] })
  })
}

function renderPage() {
  return render(
    <MemoryRouter><ThemeProvider><PortailClientDevis /></ThemeProvider></MemoryRouter>,
  )
}

describe('PortailClientDevis — PT-31 les deux prix', () => {
  it('deux options : deux prix avant tout appui ; accepté ou une seule option : un seul', async () => {
    const r = reponseContrat('portail', 'mes_devis_liste')
    const deux = r.data.results[0]
    r.data.results = [deux, { ...deux, id: 9, reference: 'DEV-SIGNE', accepte: true, acceptable: false }, r.data.results[1]]
    portailApi.devis.liste.mockResolvedValue(r)
    renderPage()
    await screen.findByText(deux.reference)
    const prix = screen.getAllByText(/total TTC :/i).map((e) => e.parentElement.textContent.replace(/\s/g, ' '))
    expect(prix).toHaveLength(4)
    expect(prix[0]).toMatch(/^Sans batterie, total TTC : 36.400/)
    expect(prix[1]).toMatch(/^Avec batterie, total TTC : 48.500/)
    expect(prix[2]).toMatch(/^Total TTC : 48.500/)
    expect(prix[3]).toMatch(/^Total TTC : 36.000/)
  })
})

describe('PortailClientDevis — ADVS20 empreinte du contenu lu', () => {
  it('renvoie la clé lue ; 409 empreinte_perimee : message et liste relue', async () => {
    const reponses = contrat.acceptation.reponses
    const r = reponseContrat('portail', 'mes_devis_liste')
    const mono = r.data.results[1]
    r.data.results = [{ ...r.data.results[0], deux_options: mono.deux_options, options: mono.options, exige_identite_entreprise: false }]
    portailApi.devis.liste.mockResolvedValue(r)
    portailApi.devis.accepter.mockRejectedValue({ response: { status: 409, data: reponses['409_empreinte_perimee'] } })
    renderPage()
    await screen.findByText(r.data.results[0].reference)
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    fireEvent.change(screen.getByLabelText('Votre nom'), { target: { value: 'K A' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer l’acceptation/ }))
    await waitFor(() => expect(portailApi.devis.accepter).toHaveBeenCalledTimes(1))
    expect(portailApi.devis.accepter.mock.calls[0][1].empreinte_contenu).toBe(r.data.results[0].empreinte_contenu)
    await waitFor(() => expect(portailApi.devis.liste).toHaveBeenCalledTimes(2))
    // AERR128 — le 409 est dit par le toast global (intercepteur axios) : pas de double.
    expect(toastSpy.error).not.toHaveBeenCalled()
  })
})

describe('PortailClientDevis — ADOC114 choix de l’option', () => {
  it('exige le choix, envoie option et recharge la liste « Accepté »', async () => {
    serveur()
    renderPage()
    await screen.findByText('DEV-202609-0012')
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    fireEvent.change(screen.getByLabelText('Votre nom'), { target: { value: 'Karim Alaoui' } })
    fireEvent.click(screen.getByRole('checkbox'))
    const valider = screen.getByRole('button', { name: /Confirmer l’acceptation/ })
    expect(valider.disabled).toBe(true) // aucune option choisie
    fireEvent.click(screen.getByLabelText('Avec batterie'))
    await waitFor(() => expect(valider.disabled).toBe(false))
    fireEvent.click(valider)
    await waitFor(() => expect(portailApi.devis.accepter).toHaveBeenCalledWith(
      413, contrat.acceptation.exemple_corps_deux_options,
    ))
    await waitFor(() => expect(toastSpy.success).toHaveBeenCalledWith('Devis accepté. Merci !'))
    // rechargé : le devis 413 n'a plus de bouton d'acceptation
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Accepter' })).toBeNull())
  })

  it('un devis mono-option garde le dialogue actuel (aucun choix)', async () => {
    // Devis envoyé mono-option : la ligne à accepter du contrat, avec les
    // valeurs mono-option de la seconde ligne du même contrat (false / null).
    const r = reponseContrat('portail', 'mes_devis_liste')
    const mono = r.data.results[1]
    r.data.results = [{ ...r.data.results[0], deux_options: mono.deux_options, options: mono.options, exige_identite_entreprise: false }]
    portailApi.devis.liste.mockResolvedValue(r)
    renderPage()
    await screen.findByText('DEV-202609-0012')
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    expect(screen.queryByLabelText('Avec batterie')).toBeNull()
    fireEvent.change(screen.getByLabelText('Votre nom'), { target: { value: 'K A' } })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('button', { name: /Confirmer l’acceptation/ }).disabled).toBe(false)
  })
})

/* APDF36 (C-APDF-005) — le dialogue affiche `conditions_titre` et les puces
   `conditions` de la liste (contrat mes_devis_liste.json, `exemple`), et la
   case « J’accepte ce devis et les conditions générales » part en
   `accepte_conditions`. Le faux serveur applique la règle d'APDF35 : sans
   `accepte_conditions`, 400 `400_conditions` du contrat, rien d'accepté. */
function serveurConditions({ refuse = false } = {}) {
  const etat = { accepte: false }
  portailApi.devis.liste.mockImplementation(() => {
    const r = reponseContrat('portail', 'mes_devis_liste')
    const mono = r.data.results[1]
    r.data.results = [{
      ...r.data.results[0], deux_options: mono.deux_options, options: mono.options,
      exige_identite_entreprise: false,
      ...(etat.accepte ? { accepte: true, acceptable: false, statut: 'accepte', statut_display: 'Accepté' } : {}),
    }]
    return Promise.resolve(r)
  })
  portailApi.devis.accepter.mockImplementation((id, corps) => {
    if (refuse || corps.accepte_conditions !== true) {
      return Promise.reject({
        response: { status: 400, data: contrat.acceptation.reponses['400_conditions'] },
      })
    }
    etat.accepte = true
    return Promise.resolve({ data: contrat.acceptation.reponses['200'] })
  })
  return etat
}

describe('PortailClientDevis — APDF36 conditions générales', () => {
  const ligne = contrat.exemple.results[0]

  it('affiche titre et puces, exige la case, envoie accepte_conditions et relit « Accepté »', async () => {
    const etat = serveurConditions()
    renderPage()
    await screen.findByText(ligne.reference)
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    const bloc = await screen.findByTestId('portail-devis-conditions')
    expect(bloc.textContent).toContain(ligne.conditions_titre)
    const puces = Array.from(bloc.querySelectorAll('li')).map((li) => li.textContent)
    expect(puces).toEqual(ligne.conditions)

    fireEvent.change(screen.getByLabelText('Votre nom'), { target: { value: 'Karim Alaoui' } })
    const valider = screen.getByRole('button', { name: /Confirmer l’acceptation/ })
    expect(valider.disabled).toBe(true) // case non cochée
    const caseConditions = screen.getByRole('checkbox', { name: /J’accepte ce devis et les conditions générales/ })
    fireEvent.click(caseConditions)
    await waitFor(() => expect(valider.disabled).toBe(false))
    fireEvent.click(valider)
    await waitFor(() => expect(portailApi.devis.accepter).toHaveBeenCalledTimes(1))
    const [id, corps] = portailApi.devis.accepter.mock.calls[0]
    expect(id).toBe(ligne.id)
    expect(corps.accepte_conditions).toBe(true)
    expect(etat.accepte).toBe(true)
    await waitFor(() => expect(toastSpy.success).toHaveBeenCalledWith('Devis accepté. Merci !'))
    // Persistance : la liste relue porte le statut « Accepté ».
    expect(await screen.findByText('Accepté')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Accepter' })).toBeNull()
  })

  it('le 400 du serveur : dit par l’intercepteur axios, pas de toast local en double (AERR128), rien d’accepté', async () => {
    const etat = serveurConditions({ refuse: true })
    renderPage()
    await screen.findByText(ligne.reference)
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    fireEvent.change(screen.getByLabelText('Votre nom'), { target: { value: 'Karim Alaoui' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Confirmer l’acceptation/ }))
    await waitFor(() => expect(portailApi.devis.accepter).toHaveBeenCalled())
    // AERR128 — un 400 servi est toasté par l'intercepteur global (api/axios,
    // mocké ici) ; l'écran ne le redit pas.
    await new Promise((r) => setTimeout(r, 0))
    expect(toastSpy.error).not.toHaveBeenCalled()
    expect(etat.accepte).toBe(false)
  })
})
