// Nouveau fichier car : composant partagé neuf (page publique à jeton + aperçu interne).
import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { INSTALLATION_STATUSES, statusLabel } from '../statuses'

const api = vi.hoisted(() => ({ getInterventionPublique: vi.fn() }))
// fin-ecrans — la page de suivi lit par la variante silencieuse (même endpoint).
api.getInterventionPubliqueSilencieuse = api.getInterventionPublique
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import SuiviClient from './SuiviClient'
import InterventionSuiviPublicPage from '../../../pages/installations/InterventionSuiviPublicPage'

/* ACHT1371 — « Suivi du client » : les sept étapes avec les MOTS DU CLIENT
   servis par le contrat ; rien que la liste blanche (aucun montant) ; pas de
   « Je confirme » (ACHT1902) ; documents = seulement ceux servis. */
const SUIVI = reponseContrat('installations', 'chantier_suivi_client').data
const DOCUMENT = exempleContrat('installations', 'chantier_suivi_client', 'exemple_document')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SuiviClient — ACHT1371', () => {
  it('sept étapes en mots du client ; aucun montant hors documents servis', () => {
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    const liste = screen.getByRole('region', { name: 'Les étapes de votre installation' })
    const textes = within(liste).getAllByRole('listitem').map((li) => li.querySelector('.ch-suivi__libelle').firstChild.textContent)
    expect(textes).toEqual(SUIVI.etapes.map((e) => e.libelle))
    expect(textes).toHaveLength(7)
    // Mutant « étape en mot interne » : un libellé interne différent ne doit jamais apparaître.
    const internes = INSTALLATION_STATUSES.map(statusLabel).filter((l) => !SUIVI.etapes.some((e) => e.libelle === l))
    expect(internes.length).toBeGreaterThan(0)
    internes.forEach((l) => expect(textes).not.toContain(l))
    expect(within(liste).getByText('étape 3 sur 7')).toBeInTheDocument()
    expect(within(liste).getByText('Vous êtes ici').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(container.textContent).not.toMatch(/\bDH\b|MAD|€|prix|marge|montant/i)
  })

  it('date, équipe et personne à joindre, sans bouton de confirmation', () => {
    render(<SuiviClient suivi={SUIVI} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose est prévue mercredi 23 décembre')
    expect(screen.getByText("L'équipe de Hamza arrive entre 8 h et 9 h.")).toBeInTheDocument()
    expect(screen.getByText('Trois personnes, pendant deux jours.')).toBeInTheDocument()
    // Rejeu C12 — `client_nom` est un nom de famille sans civilité servie : « Bonjour » seul.
    expect(screen.getByText('Bonjour')).toBeInTheDocument()
    expect(screen.queryByText(/Bennani/)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByText(/Confirmer|autre date/)).toBeNull()
    expect(screen.getByText('Salma,')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/212522000000')
    expect(screen.getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212522000000')
  })

  it('rejeu N3 — équipe sur place : une ligne de plus, l\'étape et la date de pose restent', () => {
    render(<SuiviClient suivi={{ ...SUIVI, pose: { ...SUIVI.pose, equipe_sur_place: true } }} />)
    expect(screen.getByText("Votre équipe est sur place aujourd'hui.")).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose est prévue mercredi 23 décembre')
    expect(screen.getByText('étape 3 sur 7')).toBeInTheDocument()
    cleanup()
    render(<SuiviClient suivi={SUIVI} />)
    expect(screen.queryByText(/sur place/)).toBeNull()
  })

  it('rejeu N3 — pose en cours : la date de pose reste dite jusqu\'à la fin de la pose', () => {
    const etapes = SUIVI.etapes.map((e, i) => ({ ...e, etat: i < 3 ? 'fait' : i === 3 ? 'en_cours' : 'a_venir' }))
    render(<SuiviClient suivi={{ ...SUIVI, etape_courante: 4, etapes }} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose est en cours')
    expect(screen.getByText('Date de votre pose : mercredi 23 décembre.')).toBeInTheDocument()
  })

  it('rejeu C12 — salutation : « Bonjour » seul, jamais « Bonjour, Tazi » ni M./Mme inventé', () => {
    render(<SuiviClient suivi={{ ...SUIVI, client_nom: 'Tazi' }} />)
    expect(screen.getByText('Bonjour')).toBeInTheDocument()
    expect(screen.queryByText(/Bonjour,/)).toBeNull()
    expect(screen.queryByText(/Bonjour (M\.|Mme|Monsieur|Madame)/)).toBeNull()
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, client_nom: '  ' }} />)
    expect(screen.getByText('Bonjour')).toBeInTheDocument()
  })

  it('ACHT1406 — titre d’onglet : la page publique se nomme ; l’aperçu interne ne touche pas l’onglet', () => {
    document.title = 'Onglet ERP'
    const { unmount } = render(<SuiviClient suivi={SUIVI} />)
    const attendu = SUIVI.societe?.nom ? `Suivi de votre installation · ${SUIVI.societe.nom}` : 'Suivi de votre installation'
    expect(document.title).toBe(attendu)
    unmount()
    expect(document.title).toBe('Onglet ERP')
    render(<SuiviClient suivi={SUIVI} niveauTitre={3} />)
    expect(document.title).toBe('Onglet ERP')
  })

  it('ACHT1406 — aucune promesse d’envoi non tenue (« Nous vous écrivons à chaque étape » absente)', () => {
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    expect(container.textContent).not.toMatch(/Nous vous écrivons|le jour même|remises le jour de la réception/)
  })

  it('ACHT1406 écart 1 — le pied suit le contenu : aucune marge automatique qui ouvre un vide avant lui', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8')
    const regle = /\.ch-suivi__contact\s*\{([^}]*)\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ''))[1]
    expect(regle).toMatch(/position:\s*sticky/)
    expect(regle).toMatch(/margin:\s*0 -16px;/)
    expect(regle).not.toMatch(/margin[^;]*auto/)
    // le pied est le dernier bloc, juste après la dernière carte
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    const blocs = [...container.querySelector('.ch-suivi').children]
    expect(blocs.at(-1)).toHaveClass('ch-suivi__contact')
    expect(blocs.at(-2)).toHaveClass('ch-suivi__carte')
  })

  it('documents : seulement ceux servis', () => {
    render(<SuiviClient suivi={SUIVI} />)
    const docs = screen.getByRole('region', { name: 'Vos documents' })
    expect(within(docs).queryAllByRole('link')).toHaveLength(0)
    expect(within(docs).getByText(/Aucun document/)).toBeInTheDocument()
    expect(within(docs).queryByText(/Devis signé|acompte/i)).toBeNull()
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, documents: [DOCUMENT] }} />)
    const lien = within(screen.getByRole('region', { name: 'Vos documents' })).getByRole('link')
    expect(lien).toHaveAttribute('href', DOCUMENT.url)
    expect(lien).toHaveTextContent("Compte rendu d'intervention")
    // ACHT1406 — pictogramme de 16 px et action en couleur de lien, comme la maquette
    expect(lien.querySelector('.ch-suivi__doc-picto svg')).toHaveAttribute('width', '16')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8')
    expect(/\.ch-suivi__ouvrir\s*\{([^}]*)\}/.exec(css)[1]).toMatch(/color:\s*var\(--ch-lien\)/)
  })
})

describe('InterventionSuiviPublicPage — ACHT1371', () => {
  const rendre = () => render(
    <MemoryRouter initialEntries={['/intervention/JETON']}>
      <Routes><Route path="/intervention/:token" element={<InterventionSuiviPublicPage />} /></Routes>
    </MemoryRouter>,
  )

  it('monte le suivi servi et garde l’intervention du jour', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'en_route', statut_display: 'En route', technicien_nom: 'Hamza', eta_minutes: 12, distance_km: 4,
      fenetre_debut: null, fenetre_fin: null, site_ville: 'Casablanca', suivi_client: SUIVI,
    } })
    rendre()
    // fin-ecrans T2-5 — en route, la carte du haut dit l'arrivée (minutes du serveur)
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Votre équipe arrive, dans environ 12 minutes')
    // ACHT1406 écart 2 — la distance servie est dite dans la carte du haut, sans bloc ni nom de compte
    expect(screen.queryByTestId('suivi-statut')).toBeNull()
    expect(screen.getByText(/^Votre équipe est à environ 4\skm\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Votre intervention' })).toBeNull()
    expect(screen.queryByText(/Technicien|Arrivée estimée/)).toBeNull()
  })

  it('fid-tel-2 — la fenêtre servie à la racine est dite quand la pose ne la sert pas', async () => {
    const suivi = { ...SUIVI, pose: { ...SUIVI.pose, fenetre_debut: null, fenetre_fin: null } }
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'planifiee', technicien_nom: 'Hamza', eta_minutes: null, distance_km: null,
      date_prevue: '2026-12-23', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00', suivi_client: suivi,
    } })
    rendre()
    expect(await screen.findByText('Arrivée prévue mercredi 23 décembre, entre 9 h et 10 h.')).toBeInTheDocument()
  })

  it('ACHT1406 écart 5 — une arrivée prévue un jour passé n’est jamais dite ; le jour même, elle l’est', async () => {
    const suivi = { ...SUIVI, pose: { ...SUIVI.pose, fenetre_debut: null, fenetre_fin: null } }
    const reponse = { data: {
      statut: 'planifiee', eta_minutes: null, distance_km: null,
      date_prevue: '2026-12-21', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00', suivi_client: suivi,
    } }
    api.getInterventionPublique.mockResolvedValue(reponse)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(2026, 11, 22, 10, 0))
      rendre()
      await screen.findByRole('heading', { level: 1 })
      expect(screen.queryByText(/Arrivée prévue/)).toBeNull()
      cleanup()
      vi.setSystemTime(new Date(2026, 11, 21, 7, 0))
      rendre()
      expect(await screen.findByText('Arrivée prévue lundi 21 décembre, entre 9 h et 10 h.')).toBeInTheDocument()
    } finally { vi.useRealTimers() }
  })

  it('fid-tel-2 — un rôle servi comme prénom (« Responsable ») n’est pas une personne : le nom de l’installateur', () => {
    render(<SuiviClient suivi={{ ...SUIVI, conseiller: { prenom: 'Responsable' } }} />)
    const pied = screen.getByRole('contentinfo')
    expect(pied).not.toHaveTextContent('Responsable')
    expect(pied).toHaveTextContent('votre installateur')
  })

  it('en route sans minutes servies → « Votre équipe est en route », aucun chiffre inventé', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'en_route', technicien_nom: 'Hamza', eta_minutes: null, distance_km: null, suivi_client: SUIVI,
    } })
    rendre()
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Votre équipe est en route')
    expect(screen.queryByText(/minutes/)).toBeNull()
  })

  it('pas en route → le titre du suivi est inchangé', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: { statut: 'planifiee', suivi_client: SUIVI } })
    rendre()
    expect(await screen.findByText('Votre pose est prévue', { exact: false })).toBeInTheDocument()
  })

  it('panne serveur (500) → « un souci de notre côté », pas « lien plus valide »', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 500, data: { detail: 'Erreur' } } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Un souci de notre côté, réessayez dans un instant.')
    expect(screen.queryByText("Ce lien n'est plus valide")).toBeNull()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('serveur injoignable (aucune réponse) → même message de panne', async () => {
    api.getInterventionPublique.mockRejectedValue(new Error('Network Error'))
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Un souci de notre côté')
  })

  it('lien expiré : la marque est affichée seulement si le serveur la sert', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404, data: { detail: 'Lien invalide ou expiré.', societe: { nom: 'Taqinor Solar' } } } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent(/introuvable ou a expiré/)
    expect(screen.getByText('Taqinor Solar')).toBeInTheDocument()
  })

  it('jeton invalide → le message neutre existant', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404 } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent(/introuvable ou a expiré/)
  })
})
