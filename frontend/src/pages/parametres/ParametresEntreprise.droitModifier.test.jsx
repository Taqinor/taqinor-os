import {
  definirProfil, rendreParametresAvecRouteur, rendreParametresEntreprise, updateProfile,
} from '../../test/parametresEntrepriseHarness'
import parametresApi from '../../api/parametresApi'
import crmApi from '../../api/crmApi'
import installationsApi from '../../api/installationsApi'
import notificationsApi from '../../api/notificationsApi'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { fireEvent, screen, cleanup, waitFor, act } from '@testing-library/react'
import { toast } from '../../ui/confirm'

// AERR169 — panneaux de l'onglet Notifications : chaque lecture répond vide (le
// test compte les lectures des règles de routage).
vi.mock('../../api/notificationsApi', () => ({
  default: new Proxy({}, {
    get: (t, k) => {
      if (k === 'then') return undefined
      if (typeof k === 'string' && !(k in t)) {
        t[k] = vi.fn(() => Promise.resolve({ data: k === 'suivi' ? { lignes: [] } : [] }))
      }
      return t[k]
    },
  }),
}))

/* APAR38 — l'écran Paramètres reflète le droit `parametres_modifier` (garde
   serveur ASEC31) : un Admin RH (palier responsable, sans le droit) voit la
   page en LECTURE SEULE (sans « Enregistrer », TP-42) ; un Directeur écrit. */

const PROFIL = {
  id: 1, nom: 'Démo', rib: 'RIB', tva_standard: 20, tva_panneaux: 10,
  updated_at: '2026-10-08T10:00:00Z',
}

describe('APAR38 — droit parametres_modifier', () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  it('Admin RH : lecture seule, aucun bouton Enregistrer, champs inertes', async () => {
    const { container } = rendreParametresEntreprise({
      role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir'],
    })
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    expect(screen.getByTestId('parametres-lecture-seule')).toHaveTextContent(/Lecture seule/)
    // Rien ne promet un bouton « Enregistrer » à qui ne peut rien changer.
    expect(screen.queryByTestId('settings-save-hint')).toBeNull()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(container.querySelector('input[name="nom"]')).toBeDisabled()
  })

  it('Directeur : écriture inchangée', async () => {
    const { container } = rendreParametresEntreprise({
      role: 'admin', role_nom: 'Directeur', permissions: ['parametres_modifier'],
    })
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    expect(screen.queryByTestId('parametres-lecture-seule')).toBeNull()
    fireEvent.change(container.querySelector('input[name="nom"]'), { target: { name: 'nom', value: 'Autre' } })
    expect(screen.getByRole('button', { name: /Enregistrer/ })).not.toBeDisabled()
    expect(container.querySelector('input[name="nom"]')).not.toBeDisabled()
  })

  it('compte hérité sans rôle fin (palier responsable) : comportement historique du serveur', async () => {
    const { container } = rendreParametresEntreprise({ role: 'responsable', role_nom: null, permissions: [] })
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    expect(screen.queryByTestId('parametres-lecture-seule')).toBeNull()
  })
})

describe("CCAT101 — ?onglet=<clé> ouvre l'onglet demandé", () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  it('?onglet=devis : onglet Devis (bloc Prestations C&I)', async () => {
    rendreParametresEntreprise({ role: 'admin', permissions: [] }, '/parametres?onglet=devis')
    await waitFor(() => expect(screen.getByTestId('prestations-ci')).toBeInTheDocument())
  })

  it.each(['/parametres?onglet=nimporte', '/parametres'])('%s : ouvre l’accueil des réglages', async (adresse) => {
    const { container } = rendreParametresEntreprise({ role: 'admin', permissions: [] }, adresse)
    expect(await screen.findByRole('heading', { name: 'Quel réglage cherchez-vous ?' })).toBeInTheDocument()
    expect(container.querySelector('input[name="nom"]')).toBeNull()
  })
})

describe('Sécurité du compte — changer son mot de passe part vraiment', () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  it('son formulaire n’est dans aucun autre (Chrome rechargerait la page sans rien envoyer)', async () => {
    rendreParametresEntreprise({ role: 'admin', permissions: [] }, '/parametres?onglet=securite_compte')
    const champ = await screen.findByLabelText('Mot de passe actuel')
    expect(champ.form.parentElement.closest('form')).toBeNull()
  })
})

describe("TP-19 — l'adresse suit la section choisie", () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  const adresse = (router) => `${router.state.location.pathname}${router.state.location.search}`
  const choisir = (nom) => fireEvent.click(screen.getByRole('button', { name: nom }))
  const ouverte = () => screen.getByRole('navigation', { name: 'Sections des paramètres' })
    .querySelector('[aria-current="page"]').textContent

  it('choisir une section écrit l\'adresse ; Retour et Avancer changent de section', async () => {
    const { router } = rendreParametresAvecRouteur()
    await screen.findByRole('navigation', { name: 'Sections des paramètres' })
    choisir('Devis & Factures')
    expect(adresse(router)).toBe('/parametres?onglet=devis')
    choisir('Leads')
    expect(adresse(router)).toBe('/parametres?onglet=leads')
    await act(() => router.navigate(-1))
    expect(ouverte()).toBe('Devis & Factures')
    await act(() => router.navigate(1))
    expect(ouverte()).toBe('Leads')
  })

  // TP-21 — au bureau, la page était restée défilée au niveau du lien cliqué.
  it('choisir une section remonte en haut de la page', async () => {
    rendreParametresAvecRouteur()
    const titre = await screen.findByRole('heading', { level: 2, name: 'Société & identité' })
    const vises = []
    window.HTMLElement.prototype.scrollIntoView = function defile(o) { vises.push([this, o]) }
    choisir('Devis & Factures')
    delete window.HTMLElement.prototype.scrollIntoView
    expect(vises).toHaveLength(1)
    expect(vises[0][0]).toContainElement(titre)
    expect(vises[0][1]).toEqual({ block: 'start' })
  })

  it('saisie non enregistrée : rien au changement de section, question en quittant la page', async () => {
    const { container, router } = rendreParametresAvecRouteur()
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    fireEvent.change(container.querySelector('input[name="nom"]'), { target: { value: 'Nouveau nom' } })
    choisir('Devis & Factures')
    expect(adresse(router)).toBe('/parametres?onglet=devis')
    await act(() => router.navigate(-1))
    expect(container.querySelector('input[name="nom"]').value).toBe('Nouveau nom')
    expect(screen.queryByText('Modifications non enregistrées')).toBeNull()
    await act(() => router.navigate('/ailleurs'))
    expect(await screen.findByText('Modifications non enregistrées')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/parametres')
  })
})

describe('TP-28 — « Il reste à régler » (mise en route pour le Directeur) sur la page', () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  it.each([
    ['le droit de modifier', { role: 'admin', role_nom: 'Directeur', permissions: ['parametres_modifier'] }, 1, 0],
    ['le droit sans être Directeur', { role: 'responsable', role_nom: 'Adjoint', permissions: ['parametres_voir', 'parametres_modifier'] }, 0, 1],
    ['la lecture seule', { role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir'] }, 0, 0],
  ])('avec %s', async (_nom, compte, etapes, lectures) => {
    parametresApi.getResteARegler.mockClear()
    parametresApi.getMiseEnRoute.mockClear()
    rendreParametresEntreprise(compte, '/parametres')
    await screen.findByRole('navigation', { name: 'Sections des paramètres' })
    expect(parametresApi.getMiseEnRoute).toHaveBeenCalledTimes(etapes)
    expect(parametresApi.getResteARegler).toHaveBeenCalledTimes(lectures)
  })
})

describe('TP-22 — sous-titre sur les PDF', () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  it.each([
    ['societe', 1], ['devis', 0], ['documents', 0],
    ['securite_compte', 0], ['equipe', 0], ['leads', 0],
  ])('section « %s » : %i sous-titre', async (cle, nombre) => {
    rendreParametresEntreprise({ role: 'admin', permissions: [] }, `/parametres?onglet=${cle}`)
    await screen.findByRole('navigation', { name: 'Sections des paramètres' })
    expect(screen.queryAllByText(/en-tête de vos devis et factures PDF/)).toHaveLength(nombre)
  })
})

describe("Étapes chantier — « Ajouter » n'écrit que l'étape", () => {
  const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: ['parametres_modifier', 'passe_outre_directeur'] }
  beforeEach(() => {
    definirProfil(PROFIL)
    updateProfile.mockReset()
    updateProfile.mockResolvedValue({ data: PROFIL })
    installationsApi.saveStageChantier.mockReset()
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  const saisir = async (libelle) => {
    rendreParametresEntreprise(DIRECTEUR, '/parametres?onglet=etapes_chantier')
    const champ = await screen.findByPlaceholderText('Nouvelle étape…')
    fireEvent.change(champ, { target: { value: libelle } })
    return champ
  }

  it.each([
    ['le bouton', () => fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))],
    ['la touche Entrée', (champ) => {
      // Le navigateur soumet le <form> quand Entrée n'est pas retenue.
      if (fireEvent.keyDown(champ, { key: 'Enter' })) fireEvent.submit(champ.form)
    }],
  ])('%s : une seule écriture, jamais le profil de la société', async (_, geste) => {
    installationsApi.saveStageChantier.mockResolvedValue({ data: {} })
    const champ = await saisir('Contrôle final')
    geste(champ)
    await waitFor(() => expect(installationsApi.saveStageChantier).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(champ).toHaveValue(''))
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('refus 403 : la raison du serveur, aucun message de succès', async () => {
    const erreur = vi.spyOn(toast, 'error')
    installationsApi.saveStageChantier.mockRejectedValue({ response: {
      status: 403, data: { detail: 'Configuration réservée au Directeur.', code: 'droit_manquant' } } })
    await saisir('Contrôle final')
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() => expect(erreur).toHaveBeenCalledWith('Configuration réservée au Directeur.'))
    expect(updateProfile).not.toHaveBeenCalled()
    expect(screen.queryByText(/enregistré avec succès/)).toBeNull()
  })

  it("une section qui s'enregistre seule ne soumet jamais le profil ; l'onglet Société, si", async () => {
    const champ = await saisir('Contrôle final')
    fireEvent.submit(champ.form)
    expect(updateProfile).not.toHaveBeenCalled()
    cleanup()
    const { container } = rendreParametresEntreprise(DIRECTEUR)
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    fireEvent.change(container.querySelector('input[name="nom"]'), { target: { name: 'nom', value: 'Autre' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
  })
})

describe('ERR-PARAM-ASSIGNABLE-USERS-403 — liste des assignables', () => {
  beforeEach(() => { definirProfil(PROFIL); crmApi.getAssignableUsers.mockClear() })
  afterEach(cleanup)

  it('Admin RH (sans droit crm) : getAssignableUsers non appelé', async () => {
    const { container } = rendreParametresEntreprise({
      role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir'],
    }, '/parametres?onglet=avance')
    await waitFor(() => expect(container.querySelector('#pe-onee')).not.toBeNull())
    expect(crmApi.getAssignableUsers).not.toHaveBeenCalled()
  })

  // ADRG113 — codes du Commercial responsable du registre (crm_voir seul = Lecteur, refusé).
  it('Commercial responsable (crm_voir + écriture crm) : getAssignableUsers appelé', async () => {
    const { container } = rendreParametresEntreprise({
      role: 'responsable', role_nom: 'Commercial responsable', permissions: ['crm_voir', 'crm_creer', 'crm_modifier'],
    }, '/parametres?onglet=avance')
    await waitFor(() => expect(container.querySelector('#pe-onee')).not.toBeNull())
    expect(crmApi.getAssignableUsers).toHaveBeenCalled()
  })

  // ADRG111 — types d'intervention et étapes de checklist : LectureDuModule installations.
  it("Commercial responsable (sans code installations) : ni types d'intervention ni étapes de checklist lus", async () => {
    installationsApi.getTypesIntervention.mockClear(); installationsApi.getChecklistEtapes.mockClear()
    const { container } = rendreParametresEntreprise({
      role: 'responsable', role_nom: 'Commercial responsable',
      permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'parametres_voir', 'reporting_voir'],
    }, '/parametres?onglet=avance')
    await waitFor(() => expect(container.querySelector('#pe-onee')).not.toBeNull())
    expect(installationsApi.getTypesIntervention).not.toHaveBeenCalled()
    expect(installationsApi.getChecklistEtapes).not.toHaveBeenCalled()
    cleanup()
    rendreParametresEntreprise({ role: 'admin', role_nom: 'Directeur', permissions: ['installation_voir', 'parametres_modifier'] },
      '/parametres?onglet=avance')
    await waitFor(() => expect(installationsApi.getTypesIntervention).toHaveBeenCalled())
    expect(installationsApi.getChecklistEtapes).toHaveBeenCalled()
  })
})

describe('Chaque rubrique ne lit que ses listes', () => {
  const listes = () => ({
    etiquettes: crmApi.getTags.mock.calls.length, motifs: crmApi.getMotifsPerte.mock.calls.length,
    canaux: crmApi.getCanaux.mock.calls.length, types: installationsApi.getTypesIntervention.mock.calls.length,
  })
  beforeEach(() => {
    definirProfil(PROFIL)
    ;[crmApi.getTags, crmApi.getMotifsPerte, crmApi.getCanaux, installationsApi.getTypesIntervention]
      .forEach((lecture) => lecture.mockClear())
  })
  afterEach(cleanup)

  it('Société n’en lit aucune ; Leads lit les siennes une fois, même rouverte', async () => {
    const { container, router } = rendreParametresAvecRouteur('/parametres?onglet=societe')
    await waitFor(() => expect(container.querySelector('input[name="nom"]')).not.toBeNull())
    expect(listes()).toEqual({ etiquettes: 0, motifs: 0, canaux: 0, types: 0 })
    for (const onglet of ['leads', 'societe', 'leads']) {
      await act(async () => { await router.navigate(`/parametres?onglet=${onglet}`) })
    }
    expect(listes()).toEqual({ etiquettes: 1, motifs: 1, canaux: 1, types: 0 })
  })
})

describe('AERR169 — le profil relu ne remonte pas les sections', () => {
  beforeEach(() => definirProfil(PROFIL))
  afterEach(cleanup)

  it('?onglet=notifications : les règles de routage ne sont lues qu’une fois', async () => {
    notificationsApi.getRoutingRules.mockClear()
    rendreParametresEntreprise({ role: 'admin', role_nom: 'Directeur', permissions: ['parametres_modifier'] },
      '/parametres?onglet=notifications')
    await waitFor(() => expect(notificationsApi.getRoutingRules).toHaveBeenCalled())
    // Laisse le profil se résoudre : l'ancien `if (loading) return <Spinner/>` démontait puis remontait la section.
    await new Promise((r) => setTimeout(r, 50))
    expect(notificationsApi.getRoutingRules).toHaveBeenCalledTimes(1)
  })
})
