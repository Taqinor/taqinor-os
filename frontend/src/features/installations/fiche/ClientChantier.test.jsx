import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import ClientChantier from './ClientChantier'

/* ACHT1204 — la carte lit les champs du détail existant (InstallationSerializer :
   client_nom, contact_site_*, site_adresse, site_ville, acces_instructions,
   gps_lat/gps_lng). Contrat partagé : n/a (aucune forme neuve). Valeurs fictives
   des maquettes (CORRECTIONS-1 §2). */

/* D-CHL5-94 — le client se corrige depuis la fiche, à tout statut ; le dialogue dit AVANT ce qui suit
   (contrat commité chantier_changement_client), et rien ne part tant qu'il ne l'a pas dit. */
vi.mock('../../../ui', async (origine) => (await import('../../../test/selectNatif')).avecSelectNatif(await origine()))
const http = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: http }))
const crm = vi.hoisted(() => ({ getClients: vi.fn() }))
vi.mock('../../../api/crmApi', () => ({ default: crm }))
const chantiers = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', () => ({ default: chantiers }))
vi.mock('../../../api/recordsApi', () => ({ default: { getAttachments: () => Promise.resolve({ data: [] }) } }))

import CorrigerClient from './CorrigerClient'
import FicheChantier from './FicheChantier'

const detail = {
  id: 101,
  client_nom: 'Bennani Youssef',
  contact_site_nom: 'Youssef Bennani',
  contact_site_telephone: '06 61 23 45 67',
  site_adresse: '14, rue des Orangers, Californie',
  site_ville: 'Casablanca',
  acces_instructions: 'Sonner au portail vert · chien dans le jardin',
  horaires_acces: null,
  gps_lat: null,
  gps_lng: null,
}

// Réponse du serveur « joignable » (useContactClient) pour un numéro.
const joignable = (tel, whatsapp = vi.fn()) => ({ present: true, ecrire: true, appeler: `tel:${tel}`, whatsapp, motif: null, refus: null })
const CONTACT = joignable('0661234567')

describe('ACHT1204 — ClientChantier', () => {
  it('nom, adresse, consignes et trois gestes ; « WhatsApp » demande son lien à l’appui, sans adresse wa.me écrite', () => {
    render(<ClientChantier installation={detail} contact={CONTACT} />)
    expect(screen.getByRole('heading', { name: 'Bennani Youssef' })).toBeInTheDocument()
    expect(screen.getByText(/14, rue des Orangers, Californie, Casablanca/)).toBeInTheDocument()
    expect(screen.getByText(/Sonner au portail vert/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:0661234567')
    expect(document.querySelector('a[href*="wa.me"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }))
    expect(CONTACT.whatsapp).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Itinéraire' }).getAttribute('href'))
      .toBe(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('14, rue des Orangers, Californie, Casablanca')}`)
    expect(screen.queryByText(/suivi par/)).toBeNull()
    expect(screen.queryByText(/DH/)).toBeNull()
  })

  it('client_site servi (contrat chantier_pret_a_poser) : la personne en titre, la ville une seule fois', () => {
    const { client_site: site } = reponseContrat('installations', 'chantier_pret_a_poser').data
    render(<ClientChantier installation={{ ...detail, client_nom: 'Villa Bennani — Casablanca', client_site: site }} contact={joignable(site.telephone)} />)
    expect(screen.getByRole('heading', { name: site.nom })).toBeInTheDocument()
    expect(screen.getByText(`suivi par ${site.suivi_par}`)).toBeInTheDocument()
    const infos = screen.getByText(/rue des Orangers/)
    expect(infos.textContent.match(/Casablanca/g)).toHaveLength(1)
    expect(infos).toHaveTextContent(site.acces)
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', `tel:${site.telephone}`)
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['+212 6 61 00 00 00', 'Appeler', 'Itinéraire'])
    expect(screen.getByRole('link', { name: `Appeler ${site.suivi_par}, +212 6 61 00 00 00` })).toHaveAttribute('href', 'tel:+212661000000')
  })

  it('numéro du collègue vide, ou servi sans son nom : aucun lien d’appel à côté de « suivi par »', () => {
    const { client_site: site } = reponseContrat('installations', 'chantier_pret_a_poser').data
    const { rerender } = render(<ClientChantier installation={{ ...detail, client_site: { ...site, suivi_par_telephone: null } }} />)
    expect(screen.getByText(`suivi par ${site.suivi_par}`)).toBeInTheDocument()
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Itinéraire'])
    rerender(<ClientChantier installation={{ ...detail, commercial_nom: 'Salma', client_site: { ...site, suivi_par: null } }} />)
    expect(screen.getByText('suivi par Salma')).toBeInTheDocument()
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Itinéraire'])
  })

  it('adresse du chantier portant déjà la ville : la ville n’est pas répétée', () => {
    render(<ClientChantier installation={{ ...detail, site_adresse: '14, rue des Orangers, Casablanca' }} />)
    expect(screen.getByText(/rue des Orangers/).textContent.match(/Casablanca/g)).toHaveLength(1)
  })

  it('sans téléphone ni Appeler ni WhatsApp', () => {
    render(<ClientChantier installation={{ ...detail, contact_site_telephone: '' }} contact={{ present: false, appeler: null, whatsapp: null, motif: null, refus: null }} />)
    expect(screen.queryByText('Appeler')).toBeNull()
    expect(screen.queryByText('WhatsApp')).toBeNull()
    expect(screen.getByRole('link', { name: 'Itinéraire' })).toBeInTheDocument()
  })

  it('champs non servis (sans client_pii_voir) ⇒ ni adresse, ni consignes, ni bouton', () => {
    render(<ClientChantier installation={{ id: 101 }} />)
    expect(screen.getByRole('heading', { name: 'Client à renseigner' })).toBeInTheDocument()
    expect(screen.queryByText(/Appeler|WhatsApp|Itinéraire/)).toBeNull()
    expect(screen.queryByRole('paragraph')).toBeNull()
  })

  it('GPS servi ⇒ itinéraire vers le point ; « suivi par » seulement s’il est servi', () => {
    render(<ClientChantier installation={{ ...detail, gps_lat: '33.573110', gps_lng: '-7.589843', commercial_nom: 'Salma' }} />)
    expect(screen.getByRole('link', { name: 'Itinéraire' }))
      .toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=33.573110,-7.589843')
    expect(screen.getByText('suivi par Salma')).toBeInTheDocument()
  })

  it('client opposé : « Appeler » et « WhatsApp » fermés, motif lisible à côté, itinéraire gardé', () => {
    const motif = 'Contact refusé : la personne a demandé à ne plus être contactée'
    render(<ClientChantier installation={detail} contact={{ present: true, appeler: null, whatsapp: null, motif, refus: motif }} />)
    for (const nom of ['Appeler', 'WhatsApp']) {
      expect(screen.getByRole('button', { name: nom })).toBeDisabled()
      expect(screen.getByRole('button', { name: nom })).toHaveAccessibleDescription(motif)
    }
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Itinéraire'])
  })

  it('sans le droit d’écrire au client : « WhatsApp » n’est pas proposé, « Appeler » reste', () => {
    render(<ClientChantier installation={detail} contact={{ ...joignable('0661234567', null), ecrire: false }} />)
    expect(screen.queryByText('WhatsApp')).toBeNull()
    expect(screen.getByRole('link', { name: 'Appeler' })).toBeInTheDocument()
  })

  it('sans réponse du serveur : le numéro seul n’ouvre aucun geste', () => {
    render(<ClientChantier installation={detail} />)
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Itinéraire'])
  })
})

const apercu = reponseContrat('installations', 'chantier_changement_client').data
const CLIENTS = [{ id: 7, nom: 'Bennani', prenom: 'Youssef' }, { id: 9, nom: 'Alaoui', prenom: 'Sara' }, { id: 11, nom: 'Tazi', prenom: '' }]
const CHANTIER = { id: 101, client: 7, statut: 'planifie', client_nom: 'Youssef Bennani', cloture_verrouillee: false }

const enveloppe = (auth, noeud) => (
  <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}><MemoryRouter>{noeud}</MemoryRouter></Provider>
)
const monter = (onFait = vi.fn()) => {
  render(enveloppe({ role: 'responsable', permissions: ['installation_gerer'] }, <CorrigerClient installation={CHANTIER} onFait={onFait} />))
  return onFait
}
const ouvrir = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Corriger le client' }))
  const dialogue = await screen.findByRole('alertdialog')
  await waitFor(() => expect(within(dialogue).getByLabelText('Nouveau client')).toBeEnabled())
  return dialogue
}
const choisir = (dialogue, id) => fireEvent.change(within(dialogue).getByLabelText('Nouveau client'), { target: { value: String(id) } })
const VIDE = { brouillons: [], documents_deplaces: [], a_reemettre: [], restent: [], rien_ne_passe: true }
const lireGroupes = (dialogue) => within(dialogue).queryAllByRole('list')
  .map((l) => [l.getAttribute('aria-label'), within(l).getAllByRole('listitem').map((li) => li.textContent)])
const changer = (dialogue) => fireEvent.click(within(dialogue).getByRole('button', { name: 'Changer le client' }))

beforeAll(polyfillResizeObserver)
beforeEach(() => {
  vi.clearAllMocks()
  http.get.mockResolvedValue({ data: apercu })
  crm.getClients.mockResolvedValue({ data: { results: CLIENTS, count: CLIENTS.length, next: null } })
  chantiers.updateInstallation = vi.fn(() => Promise.resolve({ data: { ...CHANTIER, client: 9 } }))
  chantiers.getChantierFil = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_fil')))
  chantiers.getChantierArgent = vi.fn(() => Promise.resolve({ data: null }))
})

describe('D-CHL5-94 — CorrigerClient', () => {
  it('dit ce qui suit avant de changer, puis enregistre le client choisi et lui seul', async () => {
    const onFait = monter()
    expect(crm.getClients).not.toHaveBeenCalled()
    const dialogue = await ouvrir()
    expect(within(dialogue).queryByRole('option', { name: 'Bennani Youssef' })).toBeNull()
    choisir(dialogue, 9)
    await within(dialogue).findAllByRole('list')
    expect(lireGroupes(dialogue)).toEqual([
      ["S'établiront au nom de Sara Alaoui", apercu.brouillons],
      ["Passent sur l'espace client de Sara Alaoui", apercu.documents_deplaces],
      ['À réémettre au nom de Sara Alaoui', apercu.a_reemettre],
      ['Restent au nom de Youssef Bennani', apercu.restent.map((r) => `${r.piece} : ${r.a_faire}`)],
    ])
    expect(within(dialogue).queryByText(/Aucun document/)).toBeNull()
    expect(http.get).toHaveBeenCalledWith('/installations/chantiers/101/changement-client/', expect.objectContaining({ params: { client: '9' } }))
    expect(chantiers.updateInstallation).not.toHaveBeenCalled()
    changer(dialogue)
    await waitFor(() => expect(onFait).toHaveBeenCalledTimes(1))
    expect(chantiers.updateInstallation).toHaveBeenCalledWith(101, { client: 9 }, { suppressErrorToast: true })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  // A-01 — « les documents suivent » puis « aucun document ne change » : une seule chose vraie, nommée.
  it('seuls un devis et une facture : aucun document ne passe, et les deux sont nommés avec leur geste', async () => {
    http.get.mockResolvedValue({ data: { ...apercu, ...VIDE, restent: apercu.restent.slice(0, 2) } })
    monter()
    const dialogue = await ouvrir()
    expect(dialogue).not.toHaveTextContent(/suivent/)
    choisir(dialogue, 9)
    expect(await within(dialogue).findByText('Aucun document ne passe à Sara Alaoui.')).toBeInTheDocument()
    expect(lireGroupes(dialogue)).toEqual([['Restent au nom de Youssef Bennani', [
      'Devis DEV-2026-0012 : à réviser au nom de Sara Alaoui',
      'Facture FAC-2026-0030 : à refaire, par un avoir puis une nouvelle facture au nom de Sara Alaoui',
    ]]])
    expect(dialogue).not.toHaveTextContent(/suivent|ne change de client/)
  })

  it('un acte signé dont le PDF passe : la phrase « Aucun document ne passe » n’est pas dite', async () => {
    http.get.mockResolvedValue({ data: { ...apercu, ...VIDE, restent: apercu.restent.slice(3, 4), rien_ne_passe: false } })
    monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    expect(await within(dialogue).findByText(/même s'il passe sur l'espace client de Sara Alaoui/)).toBeInTheDocument()
    expect(within(dialogue).queryByText(/Aucun document/)).toBeNull()
  })

  it('des pièces au nom de deux anciens clients se lisent sous chacun', async () => {
    const [devis, facture] = apercu.restent
    http.get.mockResolvedValue({ data: { ...apercu, ...VIDE, restent: [devis, { ...facture, au_nom_de: 'Omar Tazi' }] } })
    monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    await within(dialogue).findAllByRole('list')
    expect(lireGroupes(dialogue).map(([titre]) => titre)).toEqual(['Restent au nom de Youssef Bennani', 'Restent au nom de Omar Tazi'])
  })

  it('rien ne part sans client choisi, ni tant que ce qui suit n’est pas arrivé', async () => {
    http.get.mockReturnValue(new Promise(() => {}))
    monter()
    const dialogue = await ouvrir()
    changer(dialogue)
    expect(within(dialogue).getByRole('alert')).toHaveTextContent('Choisissez le nouveau client.')
    choisir(dialogue, 9)
    changer(dialogue)
    expect(within(dialogue).getByRole('alert')).toHaveTextContent('Attendez de voir')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(chantiers.updateInstallation).not.toHaveBeenCalled()
  })

  it('la réponse d’un premier choix ne s’affiche pas sous le second', async () => {
    let premiere
    http.get.mockImplementationOnce(() => new Promise((r) => { premiere = r }))
      .mockResolvedValueOnce({ data: { ...apercu, ...VIDE } })
    monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    choisir(dialogue, 11)
    expect(await within(dialogue).findByText("Aucun document n'est concerné : seul le client du chantier change.")).toBeInTheDocument()
    premiere({ data: apercu })
    await Promise.resolve()
    expect(within(dialogue).queryByText(apercu.documents_deplaces[0])).toBeNull()
  })

  it('un refus du serveur se lit sur la carte et le choix est gardé', async () => {
    chantiers.updateInstallation.mockRejectedValue({ response: { status: 400, data: { detail: 'Le chantier est clôturé.' } } })
    const onFait = monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    await within(dialogue).findByRole('list', { name: /À réémettre/ })
    changer(dialogue)
    expect(await screen.findByRole('alert')).toHaveTextContent('Le chantier est clôturé.')
    expect(onFait).not.toHaveBeenCalled()
    expect(within(await ouvrir()).getByLabelText('Nouveau client')).toHaveValue('9')
  })

  it('« Annuler » du passe-outre n’est pas dit comme un échec', async () => {
    chantiers.updateInstallation.mockRejectedValue({ response: { status: 409, data: { detail: 'Chantier clôturé.', passe_outre: 'directeur' } } })
    monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    await within(dialogue).findByRole('list', { name: /À réémettre/ })
    changer(dialogue)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Corriger le client' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('liste des clients illisible : dit, avec « Réessayer »', async () => {
    crm.getClients.mockRejectedValueOnce(new Error('coupure'))
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Corriger le client' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("La liste des clients n'a pas pu être lue.")
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByLabelText('Nouveau client')).toBeEnabled())
  })
})

describe('D-CHL5-94 — qui voit « Corriger le client » sur la fiche', () => {
  const BUREAU = { role: 'responsable', role_nom: 'Responsable', permissions: ['installation_voir', 'installation_gerer'] }
  const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: [...BUREAU.permissions, 'passe_outre_directeur'] }
  const ADMINISTRATEUR = { role: 'admin', role_nom: 'Administrateur', permissions: BUREAU.permissions }
  const CLOTURE = { statut: 'cloture', cloture_verrouillee: true }
  const TECHNICIEN = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }
  it.each([
    ['bureau, avant clôture', BUREAU, {}, true, false],
    ['bureau, après clôture', BUREAU, CLOTURE, false, true],
    ['Administrateur, après clôture', ADMINISTRATEUR, CLOTURE, false, true],
    ['Directeur, après clôture', DIRECTEUR, CLOTURE, true, false],
    ['Technicien', TECHNICIEN, { peut_modifier: false }, false, false],
    ['Technicien, après clôture', TECHNICIEN, { ...CLOTURE, peut_modifier: false }, false, false],
  ])('%s', async (_nom, auth, etat, attendu, phrase) => {
    render(enveloppe(auth, <FicheChantier installation={{ ...CHANTIER, ...etat }} />))
    const carte = await screen.findByRole('region', { name: 'Le client' })
    expect(within(carte).queryAllByRole('button', { name: 'Corriger le client' })).toHaveLength(attendu ? 1 : 0)
    expect(within(carte).queryAllByText('Chantier clôturé : seul le Directeur corrige le client ou rouvre le chantier.')).toHaveLength(phrase ? 1 : 0)
  })
})
