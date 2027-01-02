import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* CAD37 — la branche Ramadan est MORTE par défaut : `est_en_ramadan` renvoie
   faux tant que les DEUX dates ne sont pas saisies, et l'écran se contentait
   de dire « dates laissées vides = hors Ramadan » sans jamais rappeler de les
   remplir. Le calendrier hégirien glissant, il faut les retaper chaque année.

   Ce module verrouille les trois choses qui font que le remède tient :
     * sans dates pour l'année en cours, le rappel ET la proposition
       hégirienne s'affichent ;
     * la proposition ne POSE rien : elle remplit les champs au clic, et
       l'enregistrement reste un geste humain ;
     * avec des dates saisies, le bandeau disparaît (pas de bruit permanent).

   L'horloge est GELÉE : « pour l'année en cours » est exactement la question
   qu'une horloge vivante rend instable. */

import LeadsSection from './LeadsSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import { MemoryRouter } from 'react-router-dom'
import parametresApi from '../../api/parametresApi'
import crmApi from '../../api/crmApi'
import { periodesRamadan, proposerRamadan, datesRamadanASaisir }
  from '../../lib/hijriDate'

// Dimanche 21 septembre 2026 — l'année en cours des tests.
const AUJOURDHUI = new Date(Date.UTC(2026, 8, 21, 9, 0, 0))

const CHAMPS_VIDES = {
  default_owner: '', default_installer: '', referral_enabled: false,
  referral_reward: '', lead_sla_hours: '24',
  message_heure_debut: '08:30', appel_heure_debut: '09:00',
  appel_heure_fin: '20:00', vendredi_pause_debut: '11:30',
  vendredi_pause_fin: '15:00', ramadan_debut: '', ramadan_fin: '',
  ramadan_appel_debut: '09:00', ramadan_appel_fin: '15:00',
  premier_contact_objectif_min: '5',
}

const LISTES = {
  assignables: [], tags: [], newTag: '', motifs: [], newMotif: '',
  canaux: [], newCanal: '',
}

function noop() {}

function renderSection(form, setForm = noop, listes = {}) {
  return render(
    <LeadsSection
      form={form} set={noop} setForm={setForm}
      {...LISTES}
      setNewTag={noop} addTag={noop} nomTag={ligneNom} delTag={noop}
      archiveTag={noop} setTagColor={noop}
      setNewMotif={noop} addMotif={noop} nomMotif={ligneNom} delMotif={noop}
      archiveMotif={noop}
      setNewCanal={noop} addCanal={noop} nomCanal={ligneLibelle} delCanal={noop}
      archiveCanal={noop}
      {...listes}
    />,
    { wrapper: MemoryRouter },
  )
}

// Les lignes de listes reçoivent de la page de quoi se renommer.
const ligneNom = (ligne) => ({ ligne, champ: 'nom' })
const ligneLibelle = (ligne) => ({ ligne, champ: 'libelle' })

describe('CAD37 — dates de Ramadan : rappel et proposition', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(AUJOURDHUI)
  })

  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('affiche le rappel ET la proposition quand aucune date n’est saisie', () => {
    renderSection({ ...CHAMPS_VIDES })
    const rappel = screen.getByTestId('cad37-rappel-ramadan')
    expect(rappel).toBeInTheDocument()
    const attendu = proposerRamadan(AUJOURDHUI)
    expect(rappel).toHaveTextContent(attendu.debut.split('-').reverse().join('/'))
    expect(rappel).toHaveTextContent(attendu.fin.split('-').reverse().join('/'))
  })

  it('ne POSE aucune date : le clic remplit le formulaire, rien de plus', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const setForm = vi.fn()
    renderSection({ ...CHAMPS_VIDES }, setForm)

    // Avant le clic, les deux champs sont VIDES : rien n'a été posé au rendu.
    expect(screen.getByLabelText('Ramadan — début')).toHaveValue('')
    expect(screen.getByLabelText('Ramadan — fin')).toHaveValue('')
    expect(setForm).not.toHaveBeenCalled()

    await user.click(
      screen.getByRole('button', { name: /Utiliser cette proposition/i }))

    expect(setForm).toHaveBeenCalledTimes(1)
    const attendu = proposerRamadan(AUJOURDHUI)
    const suivant = setForm.mock.calls[0][0]({ ...CHAMPS_VIDES })
    expect(suivant.ramadan_debut).toBe(attendu.debut)
    expect(suivant.ramadan_fin).toBe(attendu.fin)
  })

  it('ne dit plus rien une fois les deux dates saisies pour l’année', () => {
    const periode = periodesRamadan(2026)[0]
    renderSection({
      ...CHAMPS_VIDES,
      ramadan_debut: periode.debut, ramadan_fin: periode.fin,
    })
    expect(screen.queryByTestId('cad37-rappel-ramadan')).toBeNull()
  })

  it('rappelle encore quand les dates datent de l’année précédente', () => {
    renderSection({
      ...CHAMPS_VIDES,
      ramadan_debut: '2025-03-01', ramadan_fin: '2025-03-30',
    })
    expect(screen.getByTestId('cad37-rappel-ramadan')).toBeInTheDocument()
  })
})

describe('CAD37 — le convertisseur hégirien ne fabrique aucune date fausse', () => {
  it('rend une période de Ramadan complète pour une année donnée', () => {
    const periodes = periodesRamadan(2026)
    expect(periodes).toHaveLength(1)
    expect(periodes[0].debut < periodes[0].fin).toBe(true)
    expect(periodes[0].anneeHegirienne).toMatch(/^\d{4}$/)
  })

  it('ne TRONQUE pas un Ramadan à cheval sur le 31 décembre', () => {
    // 2030 porte deux Ramadan : janvier, puis un qui déborde sur 2031.
    const periodes = periodesRamadan(2030)
    expect(periodes).toHaveLength(2)
    expect(periodes[1].debut.startsWith('2030-12')).toBe(true)
    expect(periodes[1].fin.startsWith('2031-')).toBe(true)
  })

  it('une année illisible ne lève jamais : tableau vide', () => {
    expect(periodesRamadan('pas une année')).toEqual([])
    expect(proposerRamadan('pas une date')).toBeNull()
  })

  it('deux dates manquantes valent « à saisir », deux dates de l’année non', () => {
    expect(datesRamadanASaisir('', '', AUJOURDHUI)).toBe(true)
    expect(datesRamadanASaisir('2026-02-18', '', AUJOURDHUI)).toBe(true)
    expect(datesRamadanASaisir('2026-02-18', '2026-03-19', AUJOURDHUI))
      .toBe(false)
  })
})

/* CIQ417 — responsable des leads commerciaux et industriels. */
describe('CIQ417 — responsable des leads commerciaux et industriels', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  const USERS = [
    { id: 7, username: 'sami', poste: 'Commercial' },
    { id: 9, username: 'meryem', poste: '' },
  ]

  function rendre(profile) {
    return render(
      <LeadsSection
        form={{ ...CHAMPS_VIDES }} set={noop} setForm={noop}
        {...LISTES} assignables={USERS} profile={profile}
        setNewTag={noop} addTag={noop} nomTag={ligneNom} delTag={noop}
        archiveTag={noop} setTagColor={noop}
        setNewMotif={noop} addMotif={noop} nomMotif={ligneNom} delMotif={noop}
        archiveMotif={noop}
        setNewCanal={noop} addCanal={noop} nomCanal={ligneLibelle} delCanal={noop}
        archiveCanal={noop}
      />,
      { wrapper: MemoryRouter },
    )
  }

  async function choisir(user, nom) {
    await user.click(screen.getByRole('combobox', {
      name: /Responsable des leads commerciaux et industriels/i }))
    await user.click(await screen.findByRole('option', { name: nom }))
  }

  it('choisir un utilisateur envoie PATCH {responsable_leads_pro} seul', async () => {
    const updateProfile = vi.spyOn(parametresApi, 'updateProfile')
      .mockResolvedValue({ data: { responsable_leads_pro: 7 } })
    vi.spyOn(parametresApi, 'getProfile')
      .mockResolvedValue({ data: { responsable_leads_pro: null } })
    const user = userEvent.setup()
    rendre({ responsable_leads_pro: null })
    await choisir(user, /sami/)
    expect(updateProfile).toHaveBeenCalledTimes(1)
    expect(updateProfile).toHaveBeenCalledWith({ responsable_leads_pro: 7 })
  })

  it('vider (« Comme les autres leads ») envoie null', async () => {
    const updateProfile = vi.spyOn(parametresApi, 'updateProfile')
      .mockResolvedValue({ data: { responsable_leads_pro: null } })
    vi.spyOn(parametresApi, 'getProfile')
      .mockResolvedValue({ data: { responsable_leads_pro: 7 } })
    const user = userEvent.setup()
    rendre({ responsable_leads_pro: 7 })
    await choisir(user, 'Comme les autres leads')
    expect(updateProfile).toHaveBeenCalledWith({ responsable_leads_pro: null })
  })

  it('enregistrer, rouvrir, enregistrer sans toucher : objet serveur identique', async () => {
    let serveur = { responsable_leads_pro: null }
    vi.spyOn(parametresApi, 'getProfile')
      .mockImplementation(async () => ({ data: { ...serveur } }))
    const updateProfile = vi.spyOn(parametresApi, 'updateProfile')
      .mockImplementation(async (patch) => {
        serveur = { ...serveur, ...patch }
        return { data: { ...serveur } }
      })
    const user = userEvent.setup()
    const premiere = rendre(null)
    await choisir(user, /sami/)
    const apres1 = { ...serveur }
    premiere.unmount()
    rendre(null)
    // Rouvert : le sélecteur reflète le serveur, sans aucune interaction.
    await waitFor(() => expect(screen.getByRole('combobox', {
      name: /Responsable des leads commerciaux et industriels/i,
    })).toHaveTextContent('sami'))
    // Aucun PATCH sans geste de l'utilisateur ; le serveur reste identique.
    expect(updateProfile).toHaveBeenCalledTimes(1)
    expect(serveur).toEqual(apres1)
  })

  it('une erreur 400 s’affiche sous le champ', async () => {
    vi.spyOn(parametresApi, 'getProfile')
      .mockResolvedValue({ data: { responsable_leads_pro: null } })
    vi.spyOn(parametresApi, 'updateProfile').mockRejectedValue({
      response: { status: 400, data: { responsable_leads_pro: ['Utilisateur inconnu.'] } },
    })
    const user = userEvent.setup()
    rendre({ responsable_leads_pro: null })
    await choisir(user, /sami/)
    const alerte = await screen.findByText('Utilisateur inconnu.')
    expect(alerte).toHaveAttribute('role', 'alert')
    expect(alerte).toHaveAttribute('id', 'pe-resp-leads-pro-err')
  })
})

// TP-42 — étiquettes, motifs et canaux : écriture réservée à l'administrateur.
describe('TP-42 référentiels des leads en lecture seule', () => {
  afterEach(() => cleanup())

  const monter = (auth) => renderAvecAuth(
    <LeadsSection
      form={{ ...CHAMPS_VIDES }} set={noop} setForm={noop} {...LISTES}
      tags={[{ id: 1, nom: 'Chaud', en_usage: 0 }]}
      motifs={[{ id: 2, nom: 'Prix', en_usage: 0 }]}
      canaux={[{ id: 3, libelle: 'Salon', en_usage: 0 }]}
      setNewTag={noop} addTag={noop} nomTag={ligneNom} delTag={noop}
      archiveTag={noop} setTagColor={noop}
      setNewMotif={noop} addMotif={noop} nomMotif={ligneNom} delMotif={noop}
      archiveMotif={noop}
      setNewCanal={noop} addCanal={noop} nomCanal={ligneLibelle} delCanal={noop}
      archiveCanal={noop}
    />, auth)

  it('responsable : les listes se lisent, sans geste', () => {
    monter({ role: 'responsable', role_nom: 'Chef', permissions: ['parametres_modifier'] })
    expect(screen.getByDisplayValue('Chaud')).toBeDisabled()
    expect(screen.getByDisplayValue('Prix')).toBeDisabled()
    expect(screen.getByDisplayValue('Salon')).toBeDisabled()
    expect(screen.getByLabelText('Couleur de l\'étiquette Chaud')).toBeDisabled()
    for (const p of ['Nouvelle étiquette', 'Nouveau motif', 'Nouveau canal']) {
      expect(screen.queryByPlaceholderText(p)).toBeNull()
    }
    expect(screen.queryByRole('button', { name: /(Archiver|Supprimer) (l|le)/ })).toBeNull()
    expect(screen.getAllByTestId('section-lecture-seule').length).toBeGreaterThanOrEqual(2)
  })

  it('administrateur : rien ne change', () => {
    monter({ role: 'admin', role_nom: null, permissions: [] })
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
    expect(screen.getByDisplayValue('Chaud')).toBeEnabled()
    expect(screen.getByPlaceholderText('Nouveau canal')).toBeInTheDocument()
  })
})

describe('Listes des leads au téléphone', () => {
  afterEach(cleanup)
  it('la ligne d’une étiquette tient sur une ligne, le compte sous le nom', () => {
    renderSection(CHAMPS_VIDES, noop,
      { tags: [{ id: 1, nom: 'Attend la banque / l’organisme', couleur: '#2563eb', en_usage: 2 }] })
    const ligne = screen.getByRole('group', { name: 'Attend la banque / l’organisme' })
    expect(ligne).not.toHaveClass('flex-wrap')
    expect(screen.getByText('2 lead(s)').parentElement).toHaveClass('flex-col')
    // le nom long est redit en entier sous le champ, au téléphone
    expect(screen.getByText('Attend la banque / l’organisme', { selector: '[aria-hidden]' })).toHaveClass('sm:hidden')
  })

  it('une liste repliée dit combien elle contient et quelques noms', () => {
    renderSection(CHAMPS_VIDES, noop, {
      tags: ['Chaud', 'Froid', 'Urgent', 'Devis'].map((nom, i) => ({ id: i + 1, nom, en_usage: 0 })),
    })
    const titre = screen.getByText('Étiquettes (4)')
    expect(titre.closest('details')).not.toHaveAttribute('open')
    expect(screen.getByText('Chaud, Froid, Urgent…')).toBeInTheDocument()
    // l'ajout reste hors du repli
    expect(screen.getByPlaceholderText('Nouvelle étiquette').closest('details')).toBeNull()
  })
})

describe('Modèles et équipes au téléphone', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })
  it('la ligne du nom passe à la ligne au lieu d’écraser le champ', async () => {
    vi.spyOn(crmApi, 'getMessageTemplates').mockResolvedValue({
      data: [{ id: 1, nom: 'Relance après visite', corps: '', langue: 'fr' }],
    })
    vi.spyOn(crmApi, 'getEquipes').mockResolvedValue({
      data: [{ id: 2, nom: 'Équipe de Casablanca', actif: true, membres: [] }],
    })
    renderSection(CHAMPS_VIDES)
    expect((await screen.findByDisplayValue('Relance après visite')).parentElement)
      .toHaveClass('flex-wrap')
    expect((await screen.findByText('Équipe de Casablanca')).parentElement).toHaveClass('flex-wrap')
  })
})

describe('Grand écran : la longue carte « Leads » a des titres de groupe', () => {
  afterEach(() => cleanup())
  it('nomme chaque groupe de champs', () => {
    renderSection(CHAMPS_VIDES)
    for (const nom of ['Attribution', 'Parrainage', 'Premier contact',
      'Heures de contact', 'Répartition automatique']) {
      expect(screen.getByRole('heading', { level: 4, name: nom })).toBeInTheDocument()
    }
  })
})
