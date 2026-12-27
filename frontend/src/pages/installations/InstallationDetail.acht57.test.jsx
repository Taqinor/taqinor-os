import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { renderInstallationDetail } from '../../test/installationDetailHarness'
import { polyfillResizeObserver } from '../../test/selectNatif'
import api from '../../api/axios'
import { ETAPES_SANS_GEL } from './SupprimerChantierDirecteur'

/* ACHT57 — « Mettre à jour » n'envoie que le DIFF des champs modifiés, le
   formulaire se resynchronise après chaque rafraîchissement, et les champs
   gelés sont grisés quand cloture_verrouillee. Test COMPORTEMENTAL : un faux
   serveur en mémoire applique le corps reçu au chantier (il pose les dates à
   l'avancée et refuse le champ gelé d'un chantier clôturé), puis relecture. */

beforeAll(polyfillResizeObserver)

// ACHT67 — contrat partagé importé (PACT13), jamais un mock de forme écrit à la main.
const lireContrat = (nom) => JSON.parse(readFileSync(
  resolve(process.cwd(), '..', 'backend', 'django_core', 'apps', 'installations', 'contract_samples', nom),
  'utf-8',
))
const CONTRAT_DIVERGENCE = lireContrat('installation_divergence_devis.json')
// APOD13 — étapes où la suppression est permise sans passe-outre (liste du serveur).
const CONTRAT_SUPPRESSION = lireContrat('chantier_suppression_etapes.json')

const APERCU = lireContrat('chantier_changement_client.json').exemple

const db = {}
const fakeServer = vi.hoisted(() => ({ advance: null, patches: [], suppressions: [] }))

vi.mock('./ChantierGateTimeline', () => ({
  default: ({ installationId, onAdvanced }) => (
    <button type="button" onClick={async () => {
      fakeServer.advance(installationId)
      await onAdvanced()
    }}>Avancer (stepper)</button>
  ),
}))

vi.mock('./ChantierChecklist', async () => (await import('../../test/selectNatif')).composantNul)
vi.mock('../../features/installations/offline/OfflineSyncIndicator', async () => (await import('../../test/selectNatif')).composantNul)

vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).installationsLecturesVides,
    getInstallation: (id) => Promise.resolve({ data: { ...db[id] } }),
    deleteInstallation: (id) => { fakeServer.suppressions.push(id); return Promise.resolve({}) },
    updateInstallation: (id, body) => {
      const row = db[id]
      fakeServer.patches.push(body)
      if (fakeServer.refusClient && 'client' in body) return Promise.reject({ response: fakeServer.refusClient })
      if ('client' in body) row.client_nom = { 12: 'Client A', 13: 'Client B' }[body.client]
      if (row.cloture_verrouillee && 'puissance_installee_kwc' in body) {
        return Promise.reject({ response: { data: { puissance_installee_kwc: ['Champ gelé.'] } } })
      }
      Object.assign(row, body)
      return Promise.resolve({ data: { ...row } })
    },
  },
}))
vi.mock('../../api/savApi', async () => (await import('../../test/selectNatif')).savApiMock)
// APOD11 — les clients servis au sélecteur du Directeur (forme paginée DRF).
vi.mock('../../api/crmApi', async () => ({
  default: {
    ...(await import('../../test/selectNatif')).crmApiMock.default,
    getClients: () => Promise.resolve({ data: { count: 2, results: [{ id: 12, nom: 'Client A' }, { id: 13, nom: 'Client B' }] } }),
  },
}))
// Radix Select ne s'ouvre pas sous jsdom : seul le sélecteur de client devient natif.
vi.mock('../ventes/ElementsListeVentes', async (orig) => ({
  ...(await orig()),
  SelectClient: ({ clients, value, onValueChange, id }) => (
    <select id={id} value={value} onChange={(e) => onValueChange(e.target.value)}>
      {clients.map((c) => <option key={c.id} value={String(c.id)}>{c.nom}</option>)}
    </select>
  ),
}))
vi.mock('../../api/ventesApi', async () => (await import('../../test/selectNatif')).ventesApiMock)

const renderDetail = (row) => renderInstallationDetail({ ...row })
// Passe-outre du directeur (03/12/2026) — le Directeur porte le droit dédié
// `passe_outre_directeur` (APOD17), que `useEstDirecteur` lira (APOD2), et « Voir le
// journal », lu d'ici là ; l'Administrateur à rôle fin ne porte ni l'un ni l'autre.
const CODES_CHANTIER = ['installation_gerer', 'intervention_gerer', 'equipement_gerer']
const AUTH_EQUIPE = { role: 'admin', role_nom: 'Administrateur', permissions: CODES_CHANTIER }
const AUTH_DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: [...CODES_CHANTIER, 'passe_outre_directeur', 'journal_activite_voir'] }

beforeEach(() => {
  db[1] = { id: 1, reference: 'CH-1', statut: 'materiel_commande', annule: false, notes: '' }
  db[2] = { id: 2, reference: 'CH-2', statut: 'en_cours', annule: false, notes: '' }
  db[3] = {
    id: 3, reference: 'CH-3', statut: 'installe', annule: false, notes: '',
    puissance_installee_kwc: 6.5, cloture_verrouillee: true, client: 12, client_nom: 'Client A',
  }
  fakeServer.patches = []
  fakeServer.refusClient = null
  fakeServer.suppressions = []
  db[4] = { id: 4, reference: 'CH-4', statut: 'installe', annule: false, notes: '' }
  // ACHT67 : bom gelée (10 panneaux) ; divergence servie par le détail.
  db[5] = {
    id: 5, reference: 'CH-5', statut: 'planifie', annule: false, notes: '', devis: 88, client: 12,
    bom: [{ produit_id: 412, designation: 'Panneau monocristallin 550 Wc', quantite: 10 }],
    ...CONTRAT_DIVERGENCE.exemple,
  }
  db[6] = { ...db[5], id: 6, reference: 'CH-6', ...CONTRAT_DIVERGENCE.exemple_concordant }
  // APRF37 : le détail porte les blocs que la LIGNE de liste sert à null.
  db[7] = {
    id: 7, reference: 'CH-7', statut: 'planifie', annule: false, notes: '',
    regime_suggere: { code: 'accord_raccordement', label: 'Accord de raccordement' },
    calepinage: { calepinage_id: 7, kwc: 8.64, nb_modules: 12, planche_url: '/calepinage/7', plan_pose_url: '/ventes/devis/103/3d' },
    dossier_8221_resume: { source: 'saisie_chantier' },
  }
  db[8] = { ...db[3], id: 8, reference: 'CH-8', cloture_verrouillee: false, peut_modifier: false }
  fakeServer.advance = (id) => {
    if (id === 1) Object.assign(db[1], { statut: 'planifie', date_pose_prevue: '2026-10-20' })
    if (id === 2) Object.assign(db[2], { statut: 'installe', date_pose_reelle: '2026-10-09' })
    if (id === 4) Object.assign(db[4], { date_mise_en_service: '2026-10-10', mes_tension: 400 })
  }
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('InstallationDetail — ACHT57 diff + resynchronisation', () => {
  it.each([
    [1, 'planifie', 'date_pose_prevue', '2026-10-20'],
    [2, 'installe', 'date_pose_reelle', '2026-10-09'],
  ])('chantier %i : avancer au stepper puis modifier Notes ne recule pas le statut', async (id, statut, dateKey, dateVal) => {
    const user = userEvent.setup()
    renderDetail(db[id])
    await user.click(await screen.findByRole('tab', { name: /Jalons/ }))
    await user.click(await screen.findByRole('button', { name: 'Avancer (stepper)' }))
    await user.click(screen.getByRole('tab', { name: /Aperçu/ }))
    await user.type(await screen.findByLabelText('Notes'), 'RAS')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(db[id].notes).toBe('RAS'))
    expect(db[id].statut).toBe(statut)
    expect(db[id][dateKey]).toBe(dateVal)
  })

  it('chantier clôturé : champ gelé grisé et enregistrement réussi', async () => {
    const user = userEvent.setup()
    // Passe-outre (03/12/2026) : un compte hérité « admin » est Directeur ; le
    // gel de l'ÉQUIPE se vérifie avec un Administrateur à rôle fin.
    renderInstallationDetail({ ...db[3] }, AUTH_EQUIPE)
    expect(await screen.findByLabelText('Puissance installée (kWc)')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Supprimer le chantier' })).toBeNull()
    await user.type(screen.getByLabelText('Notes'), 'Clos')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(db[3].notes).toBe('Clos'))
    expect(db[3].puissance_installee_kwc).toBe(6.5)
    expect(screen.queryByText(/Champ gelé/)).toBeNull()
  })

  it('chantier clôturé, Directeur : champ gelé modifiable (note) et suppression offerte', async () => {
    renderInstallationDetail({ ...db[3] }, AUTH_DIRECTEUR)
    expect(await screen.findByLabelText('Puissance installée (kWc)')).toBeEnabled()
    expect(screen.getByText(/Chantier clôturé : modifiable par vous seul/)).toBeInTheDocument()
    const supprimer = screen.getByRole('button', { name: 'Supprimer le chantier' })
    // Passe 2 bureau (G2) : jamais le rouge plein dans le pied collant.
    expect(supprimer.className).not.toMatch(/\bbg-destructive\b/)
  })

  // D-CHL5-95 — ce que /auth/me/ sert à un super-administrateur sans rôle : les droits du Directeur livré.
  it('chantier clôturé, super-administrateur sans rôle : les gestes du Directeur, pas la lecture seule', async () => {
    const roles = JSON.parse(readFileSync('../backend/django_core/apps/roles/golden/registre_permissions.json', 'utf8'))
      .registres_roles.CANONICAL_SYSTEM_ROLES
    const permissions = roles.find(([nom]) => nom === 'Directeur')[1]
    const gestes = async (auth) => {
      const vue = renderInstallationDetail({ ...db[3] }, auth)
      expect(await screen.findByLabelText('Puissance installée (kWc)')).toBeEnabled()
      expect(screen.queryByText(/Lecture seule/)).toBeNull()
      const noms = screen.getAllByRole('button').map((b) => [b.textContent, b.disabled])
      vue.unmount()
      return noms
    }
    const duDirecteur = await gestes({ role: 'admin', role_nom: 'Directeur', permissions })
    expect(duDirecteur.map(([nom]) => nom)).toEqual(expect.arrayContaining(['Mettre à jour', 'Corriger le client']))
    expect(await gestes({ role: 'admin', role_nom: null, permissions, user: { is_superuser: true } })).toEqual(duDirecteur)
  })

  // D-CHL5-94 — le client se corrige par son dialogue : rien ne part avant qu'il ait dit ce qui suit.
  const ouvrirLeChoix = async (user) => {
    await user.click(await screen.findByRole('button', { name: 'Corriger le client' }))
    await screen.findByRole('option', { name: 'Client B' })
    return screen.getByLabelText('Nouveau client')
  }

  it.each([
    ['chantier clôturé, Directeur', 3, AUTH_DIRECTEUR, 'Client A'],
    ['chantier non clôturé, Directeur', 5, AUTH_DIRECTEUR, '—'],
    ['chantier non clôturé, équipe', 5, AUTH_EQUIPE, '—'],
  ])('%s : aperçu lu, puis client changé par `updateInstallation` avec `{client}` seul', async (_cas, id, auth, nom) => {
    const user = userEvent.setup()
    let servir
    const lire = vi.spyOn(api, 'get').mockImplementation(() => new Promise((r) => { servir = r }))
    renderInstallationDetail({ ...db[id] }, auth)
    expect(await screen.findByLabelText('Client')).toHaveValue(nom)
    await user.selectOptions(await ouvrirLeChoix(user), '13')
    expect(lire).toHaveBeenCalledWith(`/installations/chantiers/${id}/changement-client/`,
      expect.objectContaining({ params: { client: '13' } }))
    await user.click(screen.getByRole('button', { name: 'Changer le client' }))
    expect(fakeServer.patches).toEqual([])
    servir({ data: APERCU })
    expect(await screen.findByText(APERCU.a_reemettre[0])).toBeInTheDocument()
    // Le même texte que sur la carte de la fiche : ce qui reste à l'ancien client est nommé.
    expect(screen.getByRole('list', { name: 'Restent au nom de Youssef Bennani' })).toHaveTextContent('Devis DEV-2026-0012 : à réviser')
    await user.click(screen.getByRole('button', { name: 'Changer le client' }))
    await waitFor(() => expect(fakeServer.patches).toEqual([{ client: 13 }]))
    // Fiche relue sur B : le champ suit le serveur.
    await waitFor(() => expect(screen.getByLabelText('Client')).toHaveValue('Client B'))
  })

  it.each([
    [409, { detail: 'Ce client a une facture en cours sur ce chantier : changement refusé.' }],
    [403, { detail: "Vous n'avez pas le droit de changer le client d'un chantier clôturé.", code: 'droit_manquant' }],
  ])('chantier clôturé, Directeur : refus %i du serveur dit en français, choix gardé', async (status, data) => {
    const user = userEvent.setup()
    vi.spyOn(api, 'get').mockResolvedValue({ data: APERCU })
    const changer = async () => {
      await screen.findByText(APERCU.a_reemettre[0])
      await user.click(screen.getByRole('button', { name: 'Changer le client' }))
    }
    fakeServer.refusClient = { status, data }
    renderInstallationDetail({ ...db[3] }, AUTH_DIRECTEUR)
    await user.selectOptions(await ouvrirLeChoix(user), '13')
    await changer()
    expect(await screen.findByRole('alert')).toHaveTextContent(data.detail)
    expect(db[3].client).toBe(12)
    // « Annuler » du passe-outre (409 marqué) : le refus précédent s'efface, rien n'est dit.
    fakeServer.refusClient = { status: 409, data: { ...data, passe_outre: 'directeur' } }
    expect(await ouvrirLeChoix(user)).toHaveValue('13')
    await changer()
    await waitFor(() => expect(fakeServer.patches).toHaveLength(2))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(await ouvrirLeChoix(user)).toHaveValue('13')
  })

  it.each([
    ['équipe, chantier clôturé', 3, AUTH_EQUIPE, 'Client A', 1],
    ['fiche en lecture pour ce compte', 8, AUTH_EQUIPE, 'Client A', 0],
  ])('%s : client en lecture, aucun geste', async (_cas, id, auth, nom, phrase) => {
    renderInstallationDetail({ ...db[id] }, auth)
    const champ = await screen.findByLabelText('Client')
    expect(champ).toHaveAttribute('readonly')
    expect(champ).toHaveValue(nom)
    expect(screen.queryByRole('button', { name: 'Corriger le client' })).toBeNull()
    expect(screen.queryAllByText('Chantier clôturé : seul le Directeur corrige le client ou rouvre le chantier.')).toHaveLength(phrase)
  })

  // ACHT102 — le formulaire « mise en service » suit le serveur comme `fields`.
  it('le formulaire mes suit le serveur après refresh et garde la saisie en cours', async () => {
    const user = userEvent.setup()
    renderDetail(db[4])
    await user.click(await screen.findByRole('tab', { name: /Jalons/ }))
    await user.type(await screen.findByLabelText('Production test'), '12')
    await user.click(await screen.findByRole('button', { name: 'Avancer (stepper)' }))
    await waitFor(() => expect(screen.getByLabelText('Date de mise en service')).toHaveValue('2026-10-10'))
    expect(screen.getByLabelText('Tension')).toHaveValue(400)
    expect(screen.getByLabelText('Production test')).toHaveValue(12)
  })
})

describe('InstallationDetail — APOD13 étapes supprimables : écran = contrat', () => {
  it('liste écran = contrat', () => {
    expect(CONTRAT_SUPPRESSION.etapes_sans_gel.length).toBeGreaterThan(0)
    expect([...ETAPES_SANS_GEL].sort()).toEqual([...CONTRAT_SUPPRESSION.etapes_sans_gel].sort())
  })

  it.each(CONTRAT_SUPPRESSION.etapes_sans_gel)('étape « %s » du contrat : confirmation locale avant toute requête', async (statut) => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...db[1], statut }, AUTH_DIRECTEUR)
    await user.click(await screen.findByRole('button', { name: 'Supprimer le chantier' }))
    expect(await screen.findByText('Supprimer définitivement le chantier CH-1 ?')).toBeInTheDocument()
    expect(fakeServer.suppressions).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(fakeServer.suppressions).toEqual([1]))
  })

  it('étape hors contrat (« en_cours ») : la requête part sans question, le serveur demande', async () => {
    const user = userEvent.setup()
    renderInstallationDetail({ ...db[2] }, AUTH_DIRECTEUR)
    await user.click(await screen.findByRole('button', { name: 'Supprimer le chantier' }))
    await waitFor(() => expect(fakeServer.suppressions).toEqual([2]))
    expect(screen.queryByText(/Supprimer définitivement le chantier/)).toBeNull()
  })
})

describe('InstallationDetail — ACHT67 divergence_devis servi par le détail', () => {
  it('aucune bannière quand le serveur dit diverge:false', async () => {
    renderDetail(db[6])
    await screen.findByRole('tab', { name: /Jalons/ })
    expect(screen.queryByText(/Devis modifié/)).toBeNull()
  })

  it('bannière listant les lignes en écart quand diverge:true (rien recalculé côté écran)', async () => {
    renderDetail(db[5])
    expect(await screen.findByText(/Devis modifié/)).toBeInTheDocument()
    expect(screen.getByText(/Panneau monocristallin 550 Wc : 10 gelés \/ 14 au devis/)).toBeInTheDocument()
  })
})

describe('InstallationDetail — APRF37 détail relu à l’ouverture', () => {
  it('une ligne de liste SANS régime ni calepinage affiche « Suggéré » et la carte après lecture du détail', async () => {
    renderDetail({ id: 7, reference: 'CH-7', statut: 'planifie', annule: false, notes: '',
      regime_suggere: null, calepinage: null, dossier_8221_resume: null })
    expect(await screen.findByText('Accord de raccordement')).toBeInTheDocument()
    expect(screen.getByText('Calepinage retenu')).toBeInTheDocument()
  })
})
