import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* WIR264 — les deux jetons publics d'une intervention (XFSM7 « en route » et
   ZFSM2 « compte-rendu signé ») étaient exposés sans page, sans bouton, sans
   envoi. Couvre :
   (1) /intervention/:token rend le suivi hors session ;
   (2) /intervention-rapport/:token rend le compte-rendu + son PDF, sans
       AUCUN coût ni marge ;
   (3) un jeton invalide donne un message FRANÇAIS, jamais du JSON ;
   (4) le panneau « Partager » génère les deux liens depuis la fiche. */

const api = vi.hoisted(() => ({
  getInterventionPublique: vi.fn(),
  getInterventionRapportPublic: vi.fn(),
  demanderNouveauLienPublic: vi.fn(),
  getLienClientIntervention: vi.fn(),
  getLienRapportIntervention: vi.fn(),
}))
// fin-ecrans — la page de suivi lit par la variante silencieuse (même endpoint).
api.getInterventionPubliqueSilencieuse = api.getInterventionPublique
vi.mock('../../api/installationsApi', () => ({ default: api }))

import InterventionSuiviPublicPage from './InterventionSuiviPublicPage'
import InterventionRapportPublicPage from './InterventionRapportPublicPage'
import InterventionLiensPublicsPanel from '../../features/installations/InterventionLiensPublicsPanel'

const SUIVI = {
  statut: 'en_route',
  statut_display: 'En route',
  technicien_nom: 'Youssef B.',
  fenetre_debut: '2026-08-26T09:00:00Z',
  fenetre_fin: '2026-08-26T11:00:00Z',
  distance_km: 12.4,
  eta_minutes: 19,
  site_ville: 'Bouskoura',
}

const RAPPORT = {
  statut: 'validee',
  statut_display: 'Validée',
  type_intervention_display: 'Maintenance',
  chantier_reference: 'CH-014',
  site_ville: 'Bouskoura',
  date_realisee: '2026-08-20',
  photos: { avant: [{ libelle: 'Toiture', url: '/api/django/records/attachments/3/download/' }], pendant: [], apres: [] },
  serials: [],
  consommation: [{ designation: 'Câble 6mm²', quantite_prevue: '10', quantite_utilisee: '12', variance: 2 }],
  reserves: [{ description: 'Reprise étanchéité', statut: 'Ouverte' }],
  equipe: ['Youssef Technicien', 'Karim Aide'],
  signataire_nom: 'M. Client',
  signe_le: '2026-08-20T16:00:00Z',
  pdf_url: '/api/django/public/installations/intervention-rapport/JETON/pdf/',
}

function renderRoute(path, pattern, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path={pattern} element={element} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  api.getInterventionPublique.mockResolvedValue({ data: SUIVI })
  api.getInterventionRapportPublic.mockResolvedValue({ data: RAPPORT })
  api.getLienClientIntervention.mockResolvedValue({
    data: { token: 'T1', path: '/intervention/T1', url: 'https://erp.example.ma/intervention/T1' },
  })
  api.getLienRapportIntervention.mockResolvedValue({
    data: { token: 'T2', path: '/intervention-rapport/T2', url: 'https://erp.example.ma/intervention-rapport/T2' },
  })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('InterventionSuiviPublicPage — WIR264/XFSM7', () => {
  it('rend le suivi hors session depuis le jeton', async () => {
    renderRoute('/intervention/JETON', '/intervention/:token', <InterventionSuiviPublicPage />)
    await waitFor(() => expect(api.getInterventionPublique).toHaveBeenCalledWith('JETON'))
    expect(await screen.findByTestId('suivi-statut')).toHaveTextContent('En route')
    expect(screen.getByText(/Youssef B\./)).toBeInTheDocument()
    expect(screen.getByTestId('suivi-eta')).toHaveTextContent('19 minutes')
  })

  it('jeton invalide → message FRANÇAIS, jamais du JSON', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404 } })
    renderRoute('/intervention/NOPE', '/intervention/:token', <InterventionSuiviPublicPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/trop ancien ou incomplet/)
    // un moyen de joindre l'installateur, sans numéro inventé
    expect(screen.getByText(/répondre au message qui vous a apporté ce lien/)).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('PT-18 — lien mort : un appui demande un nouveau lien, sans rien saisir ni nommer', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404, data: { detail: 'Lien invalide ou expiré.' } } })
    api.demanderNouveauLienPublic.mockResolvedValue({ data: { detail: '' } })
    const user = userEvent.setup()
    const { container } = renderRoute('/intervention/MORT', '/intervention/:token', <InterventionSuiviPublicPage />)
    const bouton = await screen.findByRole('button', { name: 'Demander un nouveau lien' })
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(container.querySelector('input, select, textarea')).toBeNull()
    expect(container.textContent).not.toMatch(/taqinor/i)
    expect(api.demanderNouveauLienPublic).not.toHaveBeenCalled()
    await user.click(bouton)
    expect(await screen.findByRole('heading', { name: 'Merci' })).toBeInTheDocument()
    expect(api.demanderNouveauLienPublic).toHaveBeenCalledExactlyOnceWith('MORT')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(/Si ce lien est reconnu/)
    expect(screen.getByRole('status')).toHaveTextContent(/lien plus récent/)
    expect(container.textContent).not.toMatch(/Demande envoyée/)
  })

  it('PT-18 — la demande échoue : la page le dit et le bouton reste', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404 } })
    // Le serveur a répondu par un refus (sans réponse du tout, l'écran partagé dit « pas de réseau »).
    api.demanderNouveauLienPublic.mockRejectedValue({ response: { status: 500 } })
    const user = userEvent.setup()
    renderRoute('/intervention/MORT', '/intervention/:token', <InterventionSuiviPublicPage />)
    await user.click(await screen.findByRole('button', { name: 'Demander un nouveau lien' }))
    expect(await screen.findByText(/Votre demande n'est pas partie/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Demander un nouveau lien' })).toBeEnabled()
    expect(screen.queryByText('Merci')).toBeNull()
  })

  it('distance à la française : « 12,4 km », jamais « 12.4 km »', async () => {
    renderRoute('/intervention/JETON', '/intervention/:token', <InterventionSuiviPublicPage />)
    expect(await screen.findByTestId('suivi-eta')).toHaveTextContent('(12,4 km)')
    expect(screen.getByTestId('suivi-eta')).not.toHaveTextContent('12.4')
  })

  it('ACHT1406 écart 2 — suivi_client : aucun bloc « Votre intervention », jamais le nom d\'un compte', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: {
      ...SUIVI, eta_minutes: null, distance_km: 12.4, suivi_client: { etapes: [] },
    } })
    const { container } = renderRoute('/intervention/JETON', '/intervention/:token', <InterventionSuiviPublicPage />)
    // « en route » et la distance servie sont dits par la carte du haut
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Votre équipe est en route')
    expect(screen.getByText(/^Votre équipe est à environ 12,4\skm\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Votre intervention' })).toBeNull()
    expect(container.textContent).not.toMatch(/Technicien|Youssef|Statut/)
  })

  it('ACHT1406 écart 2 — suivi_client sans rien à apprendre : le titre du suivi, aucun bloc ajouté', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'planifiee', statut_display: 'Planifiée', technicien_nom: 'Youssef B.',
      eta_minutes: null, distance_km: null, suivi_client: { etapes: [] },
    } })
    const { container } = renderRoute('/intervention/JETON', '/intervention/:token', <InterventionSuiviPublicPage />)
    expect(await screen.findByText('Votre installation solaire', { selector: 'h1' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Votre intervention' })).toBeNull()
    expect(container.textContent).not.toMatch(/Technicien|Youssef/)
  })
})

describe('InterventionRapportPublicPage — WIR264/ZFSM2', () => {
  it('rend le compte-rendu et son PDF, sans aucun coût ni marge', async () => {
    const { container } = renderRoute(
      '/intervention-rapport/JETON', '/intervention-rapport/:token',
      <InterventionRapportPublicPage />)
    await waitFor(() => expect(api.getInterventionRapportPublic)
      .toHaveBeenCalledWith('JETON'))

    expect(await screen.findByText(/Maintenance/)).toBeInTheDocument()
    expect(screen.getByTestId('rapport-photos-avant')).toHaveTextContent('Toiture')
    expect(screen.getByTestId('rapport-consommation')).toHaveTextContent('Câble 6mm²')
    expect(screen.getByTestId('rapport-reserves')).toHaveTextContent('Reprise étanchéité')
    expect(screen.getByTestId('rapport-signature')).toHaveTextContent('M. Client')
    expect(screen.getByRole('link', { name: /Télécharger le compte rendu/ }))
      .toHaveAttribute('href', RAPPORT.pdf_url)
    // ERR-CHT-RAPPORT-PUBLIC-EQUIPE — les techniciens nommés, comme le PDF.
    expect(screen.getByTestId('rapport-equipe'))
      .toHaveTextContent('Youssef Technicien, Karim Aide')
    // Aucun coût d'achat ni marge n'apparaît sur une page CLIENT.
    expect(container.textContent).not.toMatch(/prix d.achat|marge|coût d.achat/i)
  })

  it('jeton révoqué → message FRANÇAIS', async () => {
    api.getInterventionRapportPublic.mockRejectedValue({ response: { status: 404 } })
    renderRoute('/intervention-rapport/NOPE', '/intervention-rapport/:token',
      <InterventionRapportPublicPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/introuvable ou a été révoqué/)
  })

  it('onglet : dès le HTML brut, sans attendre le serveur web ni React, un lien du client a un titre neutre', () => {
    const html = readFileSync(`${globalThis.process.cwd()}/index.html`, 'utf8')
    // le script suit le titre : rien ne se charge entre les deux
    const script = /<title>[^<]*<\/title>\s*(?:<!--[\s\S]*?-->\s*)?<script>([\s\S]*?)<\/script>/.exec(html)?.[1]
    expect(script).toBeTruthy()
    const titrePour = (pathname) => {
      const page = { title: 'ERP' }
      new Function('location', 'document', script)({ pathname }, page)
      return page.title
    }
    for (const lien of ['/intervention/abc', '/intervention-rapport/abc']) expect(titrePour(lien)).toBe('Suivi de votre installation')
    for (const lien of ['/acte/abc', '/pre-visite/abc', '/suivi/abc', '/e/abc', '/rdv/abc', '/payer/abc', '/depot-tiers/abc', '/ged/partage/abc', '/portail/client/devis']) expect(titrePour(lien)).toBe('Votre espace en ligne')
    for (const interne of ['/', '/login', '/interventions', '/interventions/12', '/chantiers', '/ged', '/ged/documents/4', '/equipements', '/portail']) expect(titrePour(interne)).toBe('ERP')
  })

  it('PC3-04 — mise en forme de la page du client (compte rendu, refus, panne), plus de page nue', async () => {
    const ouvre = () => renderRoute('/intervention-rapport/JETON', '/intervention-rapport/:token', <InterventionRapportPublicPage />)
    const { container, unmount } = ouvre()
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Maintenance')
    expect(container.querySelector('.chantiers-v2.ch-suivi')).not.toBeNull()
    expect(container.querySelector('.ui-root')).toBeNull()
    expect(screen.getByRole('link', { name: /Télécharger/ })).toHaveClass('ch-suivi__confirmer')
    expect(container.querySelector('[data-testid="rapport-photos-avant"] img')).toHaveAttribute('src', RAPPORT.photos.avant[0].url)
    expect(document.title).toBe('Compte rendu d’intervention')
    unmount()
    api.getInterventionRapportPublic.mockRejectedValue({ response: { status: 503 } })
    const panne = ouvre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Un souci de notre côté')
    expect(screen.queryByText(/révoqué/)).toBeNull()
    expect(panne.container.querySelector('.chantiers-v2.ch-suivi')).not.toBeNull()
    panne.unmount()
    // PC4-06 — aucune réponse : la connexion du lecteur, pas « notre côté »
    api.getInterventionRapportPublic.mockRejectedValue(new Error('Network Error'))
    ouvre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez votre connexion internet, puis réessayez.')
    expect(document.body.textContent).not.toMatch(/notre côté|révoqué/)
  })

  it('PC3-04 — marque et contact de la société si le serveur les sert ; sinon ni l’un ni l’autre', async () => {
    const ouvre = () => renderRoute('/intervention-rapport/JETON', '/intervention-rapport/:token', <InterventionRapportPublicPage />)
    api.getInterventionRapportPublic.mockResolvedValue({ data: RAPPORT })
    const sans = ouvre()
    await screen.findByRole('heading', { level: 1 })
    expect(sans.container.querySelector('footer')).toBeNull()
    sans.unmount()
    const societe = { nom: 'Atlas Solaire', telephone: '0522000000' }
    api.getInterventionRapportPublic.mockResolvedValue({ data: { ...RAPPORT, societe } })
    ouvre()
    expect(await screen.findAllByText('Atlas Solaire')).toHaveLength(2) // en-tête et pied
    expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:+212522000000')
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/212522000000')
  })

  it('équipe absente → « Non renseignée. », comme le PDF', async () => {
    api.getInterventionRapportPublic.mockResolvedValue({ data: { ...RAPPORT, equipe: [] } })
    renderRoute('/intervention-rapport/JETON', '/intervention-rapport/:token',
      <InterventionRapportPublicPage />)
    expect(await screen.findByTestId('rapport-equipe')).toHaveTextContent('Non renseignée.')
  })
})

describe('InterventionLiensPublicsPanel — WIR264 boutons « Partager »', () => {
  it('génère les DEUX liens de page (jetons distincts)', async () => {
    const user = userEvent.setup()
    render(<InterventionLiensPublicsPanel intervention={{ id: 42, peut_partager_rapport: true, statut: 'terminee' }} />)
    expect(screen.getByRole('button', { name: 'Couper le lien' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Générer le lien de suivi/ }))
    await waitFor(() => expect(api.getLienClientIntervention).toHaveBeenCalledWith(42))
    expect(await screen.findByLabelText('Partager le suivi « en route »'))
      .toHaveValue('https://erp.example.ma/intervention/T1')

    await user.click(screen.getByRole('button', { name: /Générer le lien du compte-rendu/ }))
    await waitFor(() => expect(api.getLienRapportIntervention).toHaveBeenCalledWith(42))
    expect(await screen.findByLabelText('Partager le compte-rendu signé'))
      .toHaveValue('https://erp.example.ma/intervention-rapport/T2')
  })

  it.each([
    ['en cours', { statut: 'en_cours', rapport_partageable: false }, /Disponible quand l’intervention est terminée/],
    ['planifiée', { statut: 'planifiee', annulee: false, rapport_partageable: false }, /Disponible quand l’intervention est terminée/],
    ['annulée', { statut: 'validee', annulee: true, rapport_partageable: false }, /intervention ou chantier annulé/],
    ['annulée avant d’être faite', { statut: 'planifiee', annulee: true, rapport_partageable: false }, /intervention ou chantier annulé/],
    ['terminée depuis plus de 90 jours', { statut: 'terminee', annulee: false, rapport_partageable: false }, /terminé depuis plus de 90 jours/],
  ])('P48-02 — %s : pas de lien mort à envoyer, la raison est dite, « Couper » reste', async (_nom, etat, raison) => {
    render(<InterventionLiensPublicsPanel intervention={{ id: 42, peut_partager_rapport: true, ...etat }} />)
    expect(screen.getByRole('button', { name: /Générer le lien du compte-rendu/ })).toBeDisabled()
    expect(screen.getByText(raison)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Couper le lien' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Générer le lien de suivi/ })).toBeEnabled()
  })

  // P47-07 — le Technicien voyait ces deux gestes puis recevait un refus (403).
  it.each([['droit refusé', { peut_partager_rapport: false }], ['droit non servi', {}]])(
    'compte-rendu, %s : ni « Générer » ni « Couper », le suivi reste offert', (_nom, droits) => {
      render(<InterventionLiensPublicsPanel intervention={{ id: 42, ...droits }} />)
      expect(screen.queryByText('Partager le compte-rendu signé')).toBeNull()
      expect(screen.queryByRole('button', { name: /Générer le lien du compte-rendu/ })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Couper le lien' })).toBeNull()
      expect(screen.getByRole('button', { name: /Générer le lien de suivi/ })).toBeInTheDocument()
    })

  const SUIVI_LIEN = 'Générer le lien de suivi'
  const RAPPORT_LIEN = 'Générer le lien du compte-rendu'
  const COUPER = 'Couper le lien'
  it.each([
    ['tout accepté', { lien_client: true, lien_rapport: true, couper_lien_rapport: true }, [SUIVI_LIEN, RAPPORT_LIEN, COUPER]],
    ['clés non servies', {}, [SUIVI_LIEN, RAPPORT_LIEN, COUPER]],
    ['lien de suivi refusé', { lien_client: false }, [RAPPORT_LIEN, COUPER]],
    ['lien du compte rendu refusé', { lien_rapport: false }, [SUIVI_LIEN, COUPER]],
    ['coupure refusée', { couper_lien_rapport: false }, [SUIVI_LIEN, RAPPORT_LIEN]],
    ['compte rendu et coupure refusés', { lien_rapport: false, couper_lien_rapport: false }, [SUIVI_LIEN]],
    ['tout refusé', { lien_client: false, lien_rapport: false, couper_lien_rapport: false }, []],
  ])('écritures servies, %s : seuls les gestes acceptés paraissent', (_nom, ecritures, attendus) => {
    render(<InterventionLiensPublicsPanel intervention={{ id: 42, peut_partager_rapport: true, ecritures }} />)
    expect(screen.queryAllByRole('button').map((b) => b.textContent.trim())).toEqual(attendus)
    expect(screen.queryAllByTestId('intervention-liens-publics')).toHaveLength(attendus.length ? 1 : 0)
    expect(screen.queryAllByText('Partager le compte-rendu signé'))
      .toHaveLength(attendus.includes(RAPPORT_LIEN) || attendus.includes(COUPER) ? 1 : 0)
  })
})
