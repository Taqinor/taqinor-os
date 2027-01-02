// Nouveau fichier car : composant partagé neuf (page publique à jeton + aperçu interne).
import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { INSTALLATION_STATUSES, statusLabel } from '../statuses'

const api = vi.hoisted(() => ({ getInterventionPublique: vi.fn(), repondreDatePosePublique: vi.fn() }))
// fin-ecrans — la page de suivi lit par la variante silencieuse (même endpoint).
api.getInterventionPubliqueSilencieuse = api.getInterventionPublique
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import SuiviClient from './SuiviClient'
import { LangueContexte } from '../../lien/langueLien'
import InterventionSuiviPublicPage from '../../../pages/installations/InterventionSuiviPublicPage'

/* ACHT1371 — « Suivi du client » : les sept étapes avec les MOTS DU CLIENT
   servis par le contrat ; rien que la liste blanche (aucun montant) ; pas de
   « Je confirme » (ACHT1902) ; documents = seulement ceux servis. */
/* EXEMPLE = le contrat committé, lu tel quel. SUIVI = le même suivi quand le serveur n'a
   rien à confirmer, ni nouvelle, ni garantie, ni salutation, ni téléphone de conseiller ;
   chaque test ajoute la clé qu'il lit, prise dans EXEMPLE ou dans ses variantes. */
const EXEMPLE = reponseContrat('installations', 'chantier_suivi_client').data
const SUIVI = { ...EXEMPLE, pose: { ...EXEMPLE.pose, confirmation_client: null }, nouvelles: [], garanties: [],
  salutation_client: null, conseiller: { ...EXEMPLE.conseiller, telephone: null } }
const A_CONFIRMER = EXEMPLE.pose.confirmation_client
const CONFIRMEE = exempleContrat('installations', 'chantier_suivi_client', 'exemple_confirmation_confirmee')
const AUTRE_DATE = exempleContrat('installations', 'chantier_suivi_client', 'exemple_confirmation_autre_date')
const avecConfirmation = (c) => ({ ...SUIVI, pose: { ...SUIVI.pose, a_venir: true, confirmation_client: c } })
const DOCUMENT = exempleContrat('installations', 'chantier_suivi_client', 'exemple_document')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SuiviClient — PT-12', () => {
  it('VC-11 — le lieu du chantier est dit quand le serveur le sert, sinon rien', () => {
    const { rerender } = render(<SuiviClient suivi={{ ...SUIVI, lieu: 'Tanger' }} />)
    expect(screen.getByText('Votre installation solaire · Tanger')).toBeInTheDocument()
    rerender(<SuiviClient suivi={SUIVI} />)
    expect(screen.getByText('Votre installation solaire')).toBeInTheDocument()
  })

  it('« Prochaine nouvelle le … » : la date servie, à venir ; sans date ou passée, aucune ligne', () => {
    const { rerender } = render(<SuiviClient suivi={{ ...SUIVI, prochaine_nouvelle: '2099-12-16' }} />)
    expect(screen.getByText(/^Prochaine nouvelle le mercredi 16.décembre\.$/)).toBeInTheDocument()
    for (const date of [null, '2020-12-16']) {
      rerender(<SuiviClient suivi={{ ...SUIVI, prochaine_nouvelle: date }} />)
      expect(screen.queryByText(/Prochaine nouvelle/)).toBeNull()
    }
  })
})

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
    // Rejeu C12 — `client_nom` est un nom de famille sans civilité servie : « Bonjour, » seul.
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
    expect(screen.queryByText(/Bonjour,? ?\S*Tazi/)).toBeNull()
    expect(screen.queryByText(/Bonjour (M\.|Mme|Monsieur|Madame)/)).toBeNull()
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, client_nom: '  ' }} />)
    expect(screen.getByText('Bonjour')).toBeInTheDocument()
  })

  it('ACHT1406 — le suivi affiché ne touche jamais l’onglet : seule la page publique le nomme', () => {
    document.title = 'Onglet ERP'
    render(<SuiviClient suivi={SUIVI} />)
    expect(document.title).toBe('Onglet ERP')
    render(<SuiviClient suivi={SUIVI} niveauTitre={3} />)
    expect(document.title).toBe('Onglet ERP')
  })

  it('passe 3 — à 360 px, le pied fait 56 px : la dernière ligne des documents reste visible', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8')
    const etroit = css.slice(css.indexOf('@media (max-width: 379px)'), css.indexOf('@media (max-width: 349px)'))
    expect(etroit).toMatch(/\.ch-suivi__contact \{ min-height: 56px; padding: 4px 16px; \}/)
  })

  it('ACHT1406 — aucune promesse d’envoi non tenue (« Nous vous écrivons à chaque étape » absente)', () => {
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    expect(container.textContent).not.toMatch(/Nous vous écrivons|le jour même|remises le jour de la réception/)
  })

  it('relecture 1 — pied en bas de l’écran, date jamais coupée, lien réduit à « Proposer une »', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    const regle = (classe) => new RegExp(`\\.${classe}\\s*\\{([^}]*)\\}`).exec(css)[1]
    expect(regle('ch-suivi__contact')).toMatch(/position:\s*sticky/)
    expect(regle('ch-suivi__contact')).toMatch(/margin:\s*auto -16px 0;/)
    expect(regle('ch-suivi__date')).toMatch(/display:\s*inline-block/)
    expect(regle('ch-suivi__autre')).toMatch(/width:\s*min-content/)
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    expect(container.querySelector('.ch-suivi').lastElementChild).toHaveClass('ch-suivi__contact')
    expect(container.querySelector('.ch-suivi__date')).toHaveTextContent(/^mercredi 23\sdécembre$/)
  })

  it('relecture 2, T2-1 — la page défile : hauteur de son contenu, aucun bloc ne rétrécit (mesuré à 9 tailles en e2e)', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(/\.chantiers-v2\.ch-suivi\s*\{([^}]*)\}/.exec(css)[1]).toMatch(/align-self:\s*flex-start/)
    expect(css).toMatch(/\.chantiers-v2\.ch-suivi > \*\s*\{\s*flex-shrink:\s*0;\s*\}/)
  })

  it('PC12-01 — libellé sur deux lignes : « Vous êtes ici » ne rétrécit ni ne se coupe, c’est le libellé qui cède', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const pastille = /\.chantiers-v2 \.ch-suivi__ici\s*\{([^}]*)\}/.exec(css)[1]
    expect(pastille).toMatch(/flex:\s*none/)
    expect(pastille).toMatch(/white-space:\s*nowrap/)
    expect(/\.chantiers-v2 \.ch-suivi__libelle\s*\{([^}]*)\}/.exec(css)[1]).toMatch(/min-width:\s*0/)
    // Le trait suit la hauteur de la ligne, d'une puce à la suivante : aucun trou sous un libellé de deux ou trois lignes.
    expect(/\.chantiers-v2 \.ch-suivi__etape\s*\{([^}]*)\}/.exec(css)[1]).toMatch(/align-items:\s*flex-start/)
    const trait = /\.chantiers-v2 \.ch-suivi__etape:not\(:last-child\)::before\s*\{([^}]*)\}/.exec(css)[1]
    expect(trait).toMatch(/top:\s*10px;\s*bottom:\s*-10px/)
    expect(trait).not.toMatch(/height:/)
  })

  it('PC12-01 — date dans un libellé : le jour et le mois restent sur la même ligne', () => {
    const etapes = EXEMPLE.etapes.map((e, i) => (i === 5 ? { ...e, libelle: 'Mise en service, prévue le 28 septembre' } : e))
    render(<SuiviClient suivi={{ ...EXEMPLE, etapes }} />)
    const liste = screen.getByRole('region', { name: 'Les étapes de votre installation' })
    expect(liste.textContent).toContain('Mise en service, prévue le 28\u00a0septembre')
  })

  it('relecture 2, T2-4 — la plage horaire est insécable', () => {
    const { container } = render(<SuiviClient suivi={SUIVI} />)
    expect(container.querySelector('.ch-suivi__detail').textContent).toContain('entre\u00a08\u00a0h\u00a0et\u00a09\u00a0h')
  })

  it('relecture 1 — durée non servie : comptée du premier au dernier jour servis ; douteuse, elle est tue', () => {
    const detail = (pose) => {
      const { container } = render(<SuiviClient suivi={{ ...SUIVI, pose: { ...SUIVI.pose, duree_jours: null, ...pose } }} />)
      const texte = container.querySelector('.ch-suivi__detail').textContent
      cleanup()
      return texte
    }
    expect(detail({ date_debut: '2026-12-28', date_fin: '2026-12-29' })).toContain('Trois personnes, pendant deux jours.')
    expect(detail({ date_debut: '2026-12-28', date_fin: '2026-12-28' })).toContain('Trois personnes, pendant une journée.')
    // samedi → lundi : un dimanche au milieu
    expect(detail({ date_debut: '2026-12-26', date_fin: '2026-12-28' })).not.toContain('pendant')
    expect(detail({ date_debut: '2026-12-28', date_fin: null })).not.toContain('pendant')
    expect(detail({ date_debut: '2026-12-28', date_fin: '2026-12-27' })).not.toContain('pendant')
    // la durée servie l'emporte
    expect(detail({ duree_jours: 3 })).toContain('pendant trois jours')
  })

  it('documents : seulement ceux servis', () => {
    render(<SuiviClient suivi={SUIVI} />)
    const docs = screen.getByRole('region', { name: 'Vos documents' })
    expect(within(docs).queryAllByRole('link')).toHaveLength(0)
    expect(within(docs).getByText(/Aucun document/)).toBeInTheDocument()
    expect(within(docs).queryByText(/Devis accepté|acompte/i)).toBeNull()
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

  // D-CHL5-47 — un lien sans compte ne donne aucun document à montants : ni ligne, ni emplacement vide.
  it('devis accepté et reçu de l’acompte : aucune ligne, aucun emplacement, aucun montant sur la page', () => {
    const { container } = render(<SuiviClient suivi={{ ...SUIVI, documents: [DOCUMENT] }} />)
    const docs = screen.getByRole('region', { name: 'Vos documents' })
    const lignes = within(docs).getAllByRole('listitem')
    expect(lignes).toHaveLength(1)
    expect(within(docs).getAllByRole('link')).toHaveLength(1)
    expect(lignes[0]).toHaveTextContent(/Compte rendu d'intervention.*24.*déc.*Ouvrir$/)
    expect(within(docs).getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer')
    expect(docs.textContent).not.toMatch(/Devis accepté|Reçu|acompte|Télécharger|Sur la page du client/)
    expect(container.innerHTML).not.toMatch(/devis-signe|recu-acompte|documents-vente/)
    expect(container.textContent).not.toMatch(/\bDH\b|MAD|€|prix|marge|montant/i)
    // le contrat de la page n'en porte plus aucun exemple
    expect(JSON.stringify(reponseContrat('installations', 'chantier_suivi_client').data)).not.toMatch(/devis-signe|recu-acompte/)
  })

  it('téléphone étroit : l’air entre les blocs se resserre, jamais les cibles du doigt', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const etroit = css.split('@media (max-width: 379px) {')[1].split('@media')[0]
    const px = (motif) => Number(motif.exec(etroit)?.[1])
    expect(px(/\.chantiers-v2\.ch-suivi \{ gap: (\d+)px/)).toBe(8)
    // l'en-tête reprend sur sa marge l'espace entre les blocs
    expect(px(/\.ch-suivi__entete \{[^}]*margin-bottom: -(\d+)px/)).toBe(8)
    expect(etroit).not.toMatch(/\.ch-suivi__(document|appel|autre|confirmer) \{[^}]*height/)
  })

  it('les lignes de documents ont la hauteur de la maquette, 44 px, qui reste une cible du doigt', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8')
    expect(css.slice(css.indexOf('.chantiers-v2 .ch-suivi__document {')).split('}')[0]).toMatch(/min-height: 44px/)
  })

  it('la date d’un document qui passe à la ligne n’a pas de point médian en tête de ligne', () => {
    render(<SuiviClient suivi={{ ...SUIVI, documents: [DOCUMENT] }} />)
    const quand = screen.getByRole('link', { name: /Compte rendu/ }).querySelector('.ch-suivi__quand')
    expect(quand.closest('.ch-suivi__doc-nom').textContent).toBe("Compte rendu d'intervention ·\u00a024\u00a0déc.")
    expect(quand.querySelector('.ch-suivi__point').textContent).toBe('·\u00a0')
    expect(quand.previousSibling).toHaveClass('ch-suivi__blanc')
    // le point est posé dans l'espace AVANT la date : en tête de ligne il sort du nom, qui le coupe
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/70-suivi-client.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const regle = (nom) => new RegExp(`\\.${nom} \\{([^}]*)\\}`).exec(css)[1]
    expect(regle('ch-suivi__doc-nom')).toMatch(/overflow: hidden/)
    expect(regle('ch-suivi__doc-nom \\.ch-suivi__quand')).toMatch(/position: relative; display: inline-block/)
    expect(regle('ch-suivi__point')).toMatch(/position: absolute; right: 100%/)
  })
})

describe('SuiviClient — ACHT1519, une date passée n’est jamais annoncée au futur', () => {
  const PASSEE = { ...EXEMPLE.pose, a_venir: false, fenetre_debut: null, fenetre_fin: null, confirmation_client: null }
  const carte = () => screen.getByRole('region', { name: 'Votre prochaine étape' })
  const le = (jour, suite) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try { vi.setSystemTime(Date.UTC(2026, 11, jour, 10, 30)); suite() } finally { vi.useRealTimers() }
  }

  it('à venir : « est prévue », avec l’équipe et l’heure', () => {
    render(<SuiviClient suivi={EXEMPLE} onRepondre={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose est prévue mercredi 23 décembre')
    expect(carte()).toHaveTextContent("L'équipe de Hamza arrive entre 8 h et 9 h.")
    expect(carte()).not.toHaveTextContent(/était|à fixer/)
  })

  it('passée et pas faite : « était prévue », date à fixer, ni heure, ni équipe, ni confirmation', () => le(24, () => {
    // une confirmation servie par erreur ne ferait pas confirmer une date passée
    const pose = { ...PASSEE, date_fin: '2026-12-23', confirmation_client: A_CONFIRMER,
      raison_depassee: "La pose n'a pas pu commencer à cette date." }
    render(<SuiviClient onRepondre={vi.fn()}
      suivi={{ ...EXEMPLE, pose, prochain_passage: { date_prevue: null, fenetre_debut: '08:00:00', fenetre_fin: '09:00:00' } }} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose était prévue mercredi 23 décembre')
    // PT-13 — la raison du serveur, puis la suite
    expect(carte()).toHaveTextContent("La pose n'a pas pu commencer à cette date.La nouvelle date est à fixer avec vous.")
    expect(carte()).not.toHaveTextContent(/est prévue|arrive|Arrivée|\d\s?h\b|personnes|s'occupe/)
    expect(within(carte()).queryByRole('button')).toBeNull()
  }))

  it('C3 (D-PP-57) — mise en service dont le jour prévu est passé : la phrase neutre, jamais l’ancienne date', () => {
    const etapes = EXEMPLE.etapes.map((e, i) => ({ ...e, date: null, etat: i < 4 ? 'fait' : i === 4 ? 'en_cours' : 'a_venir', date_depassee: i === 4 }))
    render(<SuiviClient suivi={{ ...EXEMPLE, etapes, etape_courante: 5 }} />)
    expect(carte()).toHaveTextContent('La nouvelle date est à fixer avec vous.')
    expect(document.body).not.toHaveTextContent(/prévue le/)
  })

  it('pose de deux jours, deuxième jour ou équipe sur place : « était prévue », sans annoncer une nouvelle date', () => {
    le(24, () => {
      render(<SuiviClient suivi={{ ...EXEMPLE, pose: { ...PASSEE, date_fin: '2026-12-24' } }} />)
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre pose était prévue mercredi 23 décembre')
      expect(carte()).not.toHaveTextContent('nouvelle date')
      cleanup()
      render(<SuiviClient suivi={{ ...EXEMPLE, pose: { ...PASSEE, date_fin: null, equipe_sur_place: true } }} />)
      expect(carte()).toHaveTextContent("Votre équipe est sur place aujourd'hui.")
      expect(carte()).not.toHaveTextContent('nouvelle date')
    })
  })

  it('faite : la phrase de l’étape', () => {
    const etapes = EXEMPLE.etapes.map((e, i) => ({ ...e, etat: i < 4 ? 'fait' : i === 4 ? 'en_cours' : 'a_venir' }))
    render(<SuiviClient suivi={{ ...EXEMPLE, etape_courante: 5, etapes, pose: PASSEE }} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre installation : Mise en service')
    expect(carte()).not.toHaveTextContent(/prévue|à fixer/)
  })

  it('prénom du chef absent, vide ou un rôle : « Notre équipe », jamais « L’équipe de » dans le vide', () => {
    const sansFenetre = { ...EXEMPLE.pose, fenetre_debut: null, fenetre_fin: null }
    for (const chef of [null, undefined, '  ', 'Technicien']) {
      const equipe = { ...EXEMPLE.equipe, chef_prenom: chef }
      render(<SuiviClient suivi={{ ...EXEMPLE, equipe, pose: sansFenetre }} />)
      expect(carte()).toHaveTextContent("Notre équipe s'occupe de votre pose.")
      expect(carte()).not.toHaveTextContent("L'équipe")
      cleanup()
      render(<SuiviClient suivi={{ ...EXEMPLE, equipe }} />)
      expect(carte()).toHaveTextContent('Notre équipe arrive entre 8 h et 9 h.')
      cleanup()
    }
  })
})

describe('SuiviClient — relecture 4 (jeudi 24 décembre 2026)', () => {
  const carte = () => screen.getByRole('region', { name: 'Votre prochaine étape' })
  const etapes = () => screen.getByRole('region', { name: 'Les étapes de votre installation' })
  const documents = () => screen.getByRole('region', { name: /documents/ })
  const le24 = (suite) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try { vi.setSystemTime(Date.UTC(2026, 11, 24, 10, 30)); suite() } finally { vi.useRealTimers() }
  }
  // statut changé le 24 : c'est la date que portent alors l'étape et la nouvelle
  const nouvelle = (texte, date) => ({ type: 'etape', date, texte, photo_url: null })
  const chantier = (n, pose, dates = {}, prochain_passage = null) => ({ ...EXEMPLE, etape_courante: n, prochain_passage,
    etapes: EXEMPLE.etapes.map((e, i) => ({ ...e, etat: i < n - 1 ? 'fait' : i === n - 1 ? 'en_cours' : 'a_venir',
      date: dates[i + 1] ?? null })),
    pose: { ...EXEMPLE.pose, a_venir: false, fenetre_debut: null, fenetre_fin: null, confirmation_client: null, ...pose } })

  it('PC4-01 — statut changé un autre jour que la pose : l’étape et la nouvelle disent le jour de la pose', () => le24(() => {
    for (const [jour, court] of [['2026-12-16', '16 déc.'], ['2026-11-29', '29 nov.']]) {
      const suivi = { ...chantier(6, { date_debut: jour, date_fin: jour }, { 1: '2026-11-20', 2: '2026-12-24', 4: '2026-12-24', 5: '2026-12-24' }),
        nouvelles: [nouvelle('Votre installation est mise en service.', '2026-12-24'), nouvelle('La pose a commencé.', '2026-12-24'),
          nouvelle('Votre matériel est commandé.', '2026-12-24'), nouvelle('Votre devis est signé.', '2026-11-20'),
          { type: 'visite', date: '2026-11-10', texte: 'La visite technique est faite.', photo_url: null }] }
      render(<SuiviClient suivi={suivi} />)
      const lignes = (zone) => within(zone).getAllByRole('listitem').map((li) => li.textContent.replace(/\s/g, ' '))
      expect(lignes(etapes())).toContain(`Pose · ${court}`)
      // commandé « après la pose » : même horodatage de statut, la date est tue
      expect(lignes(etapes())).toContain('Matériel commandé')
      expect(lignes(etapes())).toContain('Mise en service · 24 déc.')
      expect(lignes(documents()).slice(0, 4)).toEqual(['24 déc.Votre installation est mise en service.',
        `${court}La pose a commencé.`, '20 nov.Votre devis est signé.', '10 nov.La visite technique est faite.'])
      cleanup()
    }
  }))

  it('PC8-01 — étape « Pose » servie sans date (aucun début réel) : la date prévue passée n’est jamais dite comme un début', () => le24(() => {
    const prevue = { date_debut: '2026-12-19', date_fin: '2026-12-28', commencee: false }
    for (const n of [4, 5]) {
      render(<SuiviClient suivi={{ ...chantier(n, prevue, { 2: '2026-12-10' }), nouvelles: [] }} />)
      expect(etapes().textContent).not.toMatch(/19\sdéc/)
      expect(etapes().textContent).toMatch(/10\sdéc/)
      expect(document.body.textContent).not.toMatch(/commencé/)
      cleanup()
    }
    // début réel servi : par la pose commencée, ou tu dans la liste parce qu'une étape d'avant est datée après lui
    for (const [n, commencee] of [[4, true], [5, false]]) {
      render(<SuiviClient suivi={{ ...chantier(n, { ...prevue, commencee }, { 2: '2026-12-24' }), nouvelles: [] }} />)
      if (n === 5) expect(etapes().textContent).toMatch(/19\sdéc/) // l'étape en cours dit « Vous êtes ici », pas sa date
      expect(etapes().textContent).not.toMatch(/24\sdéc/)
      cleanup()
    }
  }))

  it('PC4-01 — sans date de pose passée servie, aucun jour n’est donné à la pose', () => le24(() => {
    for (const date_debut of [null, '2026-12-28']) {
      render(<SuiviClient suivi={{ ...chantier(5, { date_debut, date_fin: null }, { 4: '2026-12-24' }),
        nouvelles: [nouvelle('La pose a commencé.', '2026-12-24')] }} />)
      expect(document.body.textContent).not.toMatch(/24\sdéc|a commencé/)
      cleanup()
    }
  }))

  it('PC6-01 — signature sans date : la phrase sans date ; aucune nouvelle datée : pas de bloc « Dernières nouvelles »', () => le24(() => {
    const suivi = (nouvelles) => ({ ...chantier(1, { date_debut: null, date_fin: null, a_venir: null }), nouvelles })
    for (const vide of [[], [nouvelle('Votre devis est signé.', null)], [nouvelle('Votre devis est signé.', undefined)]]) {
      render(<SuiviClient suivi={suivi(vide)} />)
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Votre devis est signé$/)
      expect(within(etapes()).getAllByRole('listitem')[0]).toHaveTextContent(/^Devis signéVous êtes ici$/)
      expect(screen.queryByText('Dernières nouvelles')).toBeNull()
      expect(document.body.textContent).not.toMatch(/null|undefined|NaN|Invalid/)
      cleanup()
    }
    render(<SuiviClient suivi={suivi([{ type: 'visite', date: '2026-11-10', texte: 'La visite technique est faite.', photo_url: null },
      nouvelle('Votre devis est signé.', null)])} />)
    expect(within(documents()).getAllByRole('listitem').map((li) => li.textContent.replace(/\s/g, ' ')))
      .toEqual(['10 nov.La visite technique est faite.', 'Votre devis est signé.'])
  }))

  it('un devis accepté sans signature du client ne se dit jamais « signé »', () => le24(() => {
    const suivi = { ...chantier(1, { date_debut: null, date_fin: null, a_venir: null }), nouvelles: [nouvelle('Votre devis est accepté.', '2026-11-20')] }
    suivi.etapes = suivi.etapes.map((e) => (e.cle === 'signe' ? { ...e, libelle: 'Devis accepté' } : e))
    render(<SuiviClient suivi={suivi} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Votre devis est accepté$/)
    expect(document.body.textContent).not.toMatch(/signé/)
  }))

  it('PC4-02 — pose de plusieurs jours : le jour en cours et le premier jour ; un seul jour : rien à compter', () => le24(() => {
    render(<SuiviClient suivi={chantier(4, { date_debut: '2026-12-23', date_fin: '2026-12-26', commencee: true, jour: { n: 2, total: 4 } }, {}, { date_prevue: '2026-12-24' })} />)
    expect(carte()).toHaveTextContent(/Aujourd'hui, jour 2 sur 4\..*Pose commencée mercredi 23\sdécembre\..*Fin de la pose prévue samedi 26\sdécembre\./)
    expect(carte()).not.toHaveTextContent(/Passage|revient/)
    cleanup()
    render(<SuiviClient suivi={chantier(4, { date_debut: '2026-12-24', date_fin: '2026-12-24', a_venir: true, commencee: true, jour: { n: 1, total: 1 } })} />)
    expect(carte()).not.toHaveTextContent(/jour 1|Fin de la pose/)
  }))

  it('PC5-02, PC5-04 — retour de l’équipe = `pose.prochain_jour` : la même carte sur tous les liens et dans l’aperçu', () => le24(() => {
    const rendu = (pose, lien) => {
      render(<SuiviClient suivi={chantier(4, { commencee: true, jour: null, ...pose }, {}, lien)} />)
      const t = carte().textContent.replace(/\s/g, ' ')
      cleanup()
      return t
    }
    // Kasbah : pose du 19 au 28, personne aujourd'hui, retour le 27
    const kasbah = { date_debut: '2026-12-19', date_fin: '2026-12-28', duree_jours: 10, prochain_jour: '2026-12-27' }
    const cartes = ['2026-12-20', '2026-12-27', '2026-12-28', null].map((d) => rendu(kasbah, d && { date_prevue: d }))
    expect(cartes[0]).toMatch(/Pose commencée samedi 19 décembre\.Votre équipe revient dimanche 27 décembre\.Fin de la pose prévue lundi 28 décembre\./) // PC7-02
    expect(cartes[0]).toMatch(/Trois personnes\.$/) // jamais « pendant dix jours » : l'interruption n'est pas du travail
    expect(new Set(cartes).size).toBe(1)
    // Atlas : sur place aujourd'hui, suite demain
    const atlas = { date_debut: '2026-12-23', date_fin: '2026-12-26', jour: { n: 2, total: 4 }, prochain_jour: '2026-12-25' }
    expect(rendu(atlas, { date_prevue: '2026-12-24' })).toMatch(/jour 2 sur 4\..*Votre équipe revient vendredi 25 décembre\./)
    // retour le jour même de la fin : une seule phrase, pas deux fois la même date
    expect(rendu({ ...kasbah, prochain_jour: '2026-12-28' }, null)).toMatch(/revient lundi 28 décembre, dernier jour prévu de la pose\./)
    expect(rendu({ ...kasbah, prochain_jour: '2026-12-28' }, null)).not.toMatch(/Fin de la pose/)
    // rien de planifié après aujourd'hui : la fin prévue ; après la fin de pose, le passage du lien est autre chose
    expect(rendu({ ...kasbah, prochain_jour: null }, null)).toMatch(/Fin de la pose prévue lundi 28 décembre\./)
    expect(rendu({ ...kasbah, prochain_jour: null }, { date_prevue: '2026-12-27' })).not.toMatch(/revient|Passage/)
    expect(rendu(kasbah, { date_prevue: '2026-12-30' })).toMatch(/revient dimanche 27.*Passage prévu mercredi 30 décembre\./)
    expect(rendu(kasbah, { date_prevue: '2026-12-27', fenetre_debut: '08:00:00', fenetre_fin: '09:00:00' }))
      .toMatch(/Arrivée prévue dimanche 27 décembre, entre 8 h et 9 h\./)
  }))

  it('PC5-02 — toute clé lue par la page existe dans le contrat servi (une clé inventée rougit)', () => le24(() => {
    const absentes = new Set()
    const garde = (objet, chemin) => new Proxy(objet, { get(cible, cle, recepteur) {
      const v = Reflect.get(cible, cle, recepteur)
      if (typeof cle === 'string' && !Array.isArray(cible) && !(cle in cible)) absentes.add(`${chemin}.${cle}`)
      return v && typeof v === 'object' ? garde(v, `${chemin}.${cle}`) : v
    } })
    const PLEIN = { ...EXEMPLE, documents: [DOCUMENT] }
    for (let n = 1; n <= 7; n += 1) {
      const pose = n === 4 ? { ...PLEIN.pose, commencee: true, a_venir: false, jour: { n: 2, total: 2 } } : PLEIN.pose
      const etapes = PLEIN.etapes.map((e, i) => ({ ...e, etat: i < n - 1 ? 'fait' : i === n - 1 ? 'en_cours' : 'a_venir' }))
      render(<SuiviClient suivi={garde({ ...PLEIN, etape_courante: n, etapes, pose }, 'suivi_client')} onRepondre={vi.fn()} />)
      cleanup()
    }
    expect([...absentes]).toEqual([])
  }))

  it('PC4-04 — passage prévu sans heure : le jour seul ; jamais passé, jamais en double de la pose', () => le24(() => {
    const passage = (n, pose, date_prevue) => {
      render(<SuiviClient suivi={chantier(n, pose, {}, { date_prevue, fenetre_debut: null, fenetre_fin: null })} />)
      const m = /Passage prévu [^.]*\./.exec(carte().textContent.replace(/\s/g, ' '))
      cleanup()
      return m && m[0]
    }
    const posee = { date_debut: '2026-12-16', date_fin: '2026-12-16' }
    expect(passage(5, posee, '2026-12-26')).toBe('Passage prévu samedi 26 décembre.')
    expect(passage(5, posee, '2026-12-24')).toBe("Passage prévu aujourd'hui.")
    expect(passage(5, posee, '2026-12-23')).toBeNull()
    expect(passage(5, posee, null)).toBeNull()
    expect(passage(3, { date_debut: '2026-12-28', date_fin: null, a_venir: true }, '2026-12-28')).toBeNull()
  }))

  it('une pose dont l’heure est promise ne cache pas le raccordement qui la suit', () => le24(() => {
    const base = avecConfirmation(A_CONFIRMER)
    const passage = { libelle: 'Raccordement', annonce: 'Raccordement prévu', date_prevue: '2026-12-29' }
    const pose = { ...base.pose, date_fin: '2026-12-28', fenetre_debut: '08:00:00', fenetre_fin: '09:00:00' }
    render(<SuiviClient suivi={{ ...base, pose, prochain_passage: passage }} onRepondre={vi.fn()} />)
    expect(document.body.textContent).toMatch(/Raccordement prévu mardi 29\sdécembre\./)
  }))

  it('chaque date porte son objet : le passage par son type, le bouton par la pose qu’il confirme', () => le24(() => {
    const passage = { libelle: 'Raccordement', annonce: 'Raccordement prévu', date_prevue: '2026-12-29' }
    const base = avecConfirmation(A_CONFIRMER)
    const suivi = { ...base, pose: { ...base.pose, fenetre_debut: null, fenetre_fin: null }, prochain_passage: passage }
    const onRepondre = vi.fn().mockResolvedValue(null)
    render(<SuiviClient suivi={suivi} onRepondre={onRepondre} />)
    expect(document.body.textContent).toMatch(/Raccordement prévu mardi 29\sdécembre\./)
    expect(document.body.textContent).not.toMatch(/Confirmer cette date/)
    fireEvent.click(screen.getByRole('button', { name: /^Confirmer la pose du 23\sdéc\.$/ }))
    expect(onRepondre).toHaveBeenCalledWith({ reponse: 'confirmer', date: '2026-12-23' })
    cleanup()
    render(<SuiviClient suivi={{ ...suivi, prochain_passage: { ...passage, fenetre_debut: '08:00:00', fenetre_fin: '09:00:00' } }} />)
    expect(document.body.textContent).toMatch(/Raccordement\s: arrivée prévue mardi 29\sdécembre/)
  }))

  it('PC3-12, PC3-13 — « Matériel commandé · reçu le 15 déc. » ; le point médian reste avec la date du document', () => le24(() => {
    const base = chantier(3, { date_debut: '2026-12-28', a_venir: true }, { 2: '2026-12-15' })
    const suivi = { ...base, etapes: base.etapes.map((e, i) => (i === 1 ? { ...e, libelle: 'Matériel reçu' } : e)), documents: [DOCUMENT] }
    render(<SuiviClient suivi={suivi} />)
    expect(etapes()).toHaveTextContent(/Matériel commandé · reçu le 15\sdéc\./)
    expect(screen.getByRole('link', { name: /Compte rendu/ }).textContent).toMatch(/ ·\u00a024\u00a0déc\./)
  }))
})

describe('SuiviClient — relecture 3', () => {
  const carte = () => screen.getByRole('region', { name: 'Votre prochaine étape' })
  const titre = () => screen.getByRole('heading', { level: 1 })
  const ici = () => screen.getByText('Vous êtes ici').closest('li')
  // chantier à l'étape `n` (1 à 7), dates d'étape au choix
  const aLEtape = (n, plus = {}, dates = {}) => ({ ...EXEMPLE, etape_courante: n,
    etapes: EXEMPLE.etapes.map((e, i) => ({ ...e, etat: i < n - 1 ? 'fait' : i === n - 1 ? 'en_cours' : 'a_venir',
      date: dates[i + 1] ?? null })), ...plus })
  const SANS_DATE = { ...EXEMPLE.pose, date_debut: null, date_fin: null, a_venir: null, fenetre_debut: null, fenetre_fin: null,
    confirmation_client: null }
  const a = (h, m, suite) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try { vi.setSystemTime(Date.UTC(2026, 11, 23, h, m)); suite() } finally { vi.useRealTimers() }
  }

  it('PC3-05 — le titre dit la même étape que « Vous êtes ici » ; la pose à venir passe en ligne', () => {
    for (const [n, attendu] of [[1, 'Votre devis est signé'], [2, 'Votre matériel est commandé']]) {
      render(<SuiviClient suivi={aLEtape(n)} onRepondre={vi.fn()} />)
      expect(titre()).toHaveTextContent(new RegExp(`^${attendu}$`))
      expect(ici()).toHaveTextContent(EXEMPLE.etapes[n - 1].libelle)
      expect(carte()).toHaveTextContent('Votre pose est prévue mercredi 23 décembre.')
      expect(screen.getByRole('button', { name: /^Confirmer la pose du / })).toBeEnabled()
      cleanup()
    }
    // rang servi et étape marquée en désaccord : l'étape marquée gagne, partout
    render(<SuiviClient suivi={{ ...aLEtape(2), etape_courante: 3 }} />)
    expect(titre()).toHaveTextContent('Votre matériel est commandé')
    expect(screen.getByText('étape 2 sur 7')).toBeInTheDocument()
  })

  it('PC3-05 — étape 2, date de pose passée : jamais « est prévue »', () => {
    render(<SuiviClient suivi={aLEtape(2, { pose: { ...EXEMPLE.pose, a_venir: false } })} />)
    expect(carte()).toHaveTextContent('Votre pose était prévue mercredi 23 décembre.')
    expect(carte()).not.toHaveTextContent('est prévue')
  })

  it('PC3-06 — chaque étape dit la suivante, et ce qui manque', () => {
    render(<SuiviClient suivi={aLEtape(1, { pose: SANS_DATE, equipe: null })} />)
    expect(carte()).toHaveTextContent(/Étape suivante\s: Matériel commandé\..*Date de votre pose\s: à fixer avec vous\./)
    expect(carte()).not.toHaveTextContent(/pendant/i)
    cleanup()
    render(<SuiviClient suivi={aLEtape(3, { pose: SANS_DATE, equipe: null })} />)
    expect(titre()).toHaveTextContent('Votre pose est planifiée')
    expect(carte()).toHaveTextContent(/Date de votre pose\s: à fixer avec vous\./)
    cleanup()
    render(<SuiviClient suivi={aLEtape(5, {}, { 5: '2026-12-16' })} />)
    expect(carte()).toHaveTextContent(/Mise en service\s: mercredi 16\sdécembre\..*Étape suivante\s: Réception avec vous\./)
    cleanup()
    render(<SuiviClient suivi={aLEtape(6)} />)
    expect(carte()).toHaveTextContent(/Étape suivante\s: Dossier complet et garanties\./)
    cleanup()
    const finis = EXEMPLE.etapes.map((e) => ({ ...e, etat: 'fait' }))
    render(<SuiviClient suivi={{ ...EXEMPLE, etape_courante: 7, etapes: finis }} />)
    expect(carte()).toHaveTextContent('Toutes les étapes sont faites.')
  })

  it('PC3-07 — l’appel servi est dit tel quel, « Riad » compris ; une entreprise par son contact', () => {
    const salue = (salutation) => {
      render(<SuiviClient suivi={{ ...EXEMPLE, salutation_client: { civilite: null, prenom: null, ...salutation } }} />)
      const t = screen.getByText(/^Bonjour/).textContent
      cleanup()
      return t
    }
    expect(salue({ prenom: 'Riad', nom: 'Fassi', appel: 'Riad' })).toBe('Bonjour Riad')
    expect(salue({ nom: 'Atlas SARL', appel: 'Nadia El Fassi' })).toBe('Bonjour Nadia El Fassi')
    expect(salue({ nom: 'Atlas SARL', appel: 'Atlas SARL' })).toBe('Bonjour Atlas SARL')
    expect(salue({ nom: 'Atlas SARL', appel: null })).toBe('Bonjour')
  })

  it('PC3-09 — une photo ou une étape faite ne porte jamais un jour futur', () => a(9, 0, () => {
    const nouvelles = [{ ...EXEMPLE.nouvelles[0], date: '2026-12-28' }, { ...EXEMPLE.nouvelles[0], date: '2026-12-23', photo_url: '/b/' }]
    render(<SuiviClient suivi={{ ...aLEtape(3, {}, { 1: '2026-12-30' }), nouvelles, prochain_passage: null }} />)
    expect(screen.getByRole('button', { name: 'Voir la photo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Voir la photo du mercredi 23\sdécembre/ })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/(28|30)\sdéc/)
  }))

  it('PC3-10 — créneau du jour passé : « attendue ce matin », plus l’heure ; avant, l’heure', () => {
    const rendu = (h, m, pose = {}) => {
      let texte
      a(h, m, () => {
        render(<SuiviClient suivi={{ ...EXEMPLE, pose: { ...EXEMPLE.pose, ...pose } }} />)
        texte = carte().textContent
        cleanup()
      })
      return texte
    }
    expect(rendu(8, 30)).toMatch(/arrive entre\s8\sh\set\s9\sh\./)
    expect(rendu(10, 30)).toContain("L'équipe de Hamza est attendue ce matin.")
    expect(rendu(10, 30)).not.toMatch(/\d\sh\b/)
    expect(rendu(13, 0)).toContain("est attendue aujourd'hui.")
    expect(rendu(16, 0, { fenetre_debut: '14:00:00', fenetre_fin: '15:00:00' })).toContain('est attendue cet après-midi.')
    a(10, 30, () => {
      render(<SuiviClient suivi={{ ...EXEMPLE, pose: SANS_DATE,
        prochain_passage: { date_prevue: '2026-12-23', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00' } }} />)
      expect(carte()).toHaveTextContent("L'équipe est attendue ce matin.")
    })
  })
})

describe('SuiviClient — ACHT1902, le client confirme sa date de pose', () => {
  it('à confirmer : le bouton de confirmation enregistre et le dit ; aucun prix', async () => {
    const onRepondre = vi.fn().mockResolvedValue(CONFIRMEE)
    const { container } = render(<SuiviClient suivi={avecConfirmation(A_CONFIRMER)} onRepondre={onRepondre} />)
    const une = screen.getByRole('region', { name: 'Votre prochaine étape' })
    expect(within(une).getByRole('button', { name: 'Proposer une autre date' })).toBeEnabled()
    await userEvent.click(within(une).getByRole('button', { name: /^Confirmer la pose du / }))
    expect(onRepondre).toHaveBeenCalledWith({ reponse: 'confirmer', date: '2026-12-23' })
    expect(await within(une).findByRole('status')).toHaveTextContent(/Vous avez confirmé la pose du .+\. Merci\./)
    expect(within(une).queryByRole('button', { name: /^Confirmer la pose du / })).toBeNull()
    expect(within(une).getByRole('button', { name: 'Proposer une autre date' })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/\bDH\b|MAD|€|prix|marge|montant/i)
  })

  it('« Proposer une autre date » : le jour choisi part au serveur, la suite est dite en mots simples', async () => {
    const onRepondre = vi.fn().mockResolvedValue(AUTRE_DATE)
    render(<SuiviClient suivi={avecConfirmation(A_CONFIRMER)} onRepondre={onRepondre} />)
    await userEvent.click(screen.getByRole('button', { name: 'Proposer une autre date' }))
    const champ = screen.getByLabelText('Quel jour vous conviendrait pour la pose ?')
    // sans jour choisi : dit en clair, rien n'est envoyé
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer cette date' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choisissez le jour qui vous conviendrait.')
    expect(onRepondre).not.toHaveBeenCalled()
    fireEvent.change(champ, { target: { value: '2026-12-28' } })
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer cette date' }))
    expect(onRepondre).toHaveBeenCalledWith({ reponse: 'autre_date', date: '2026-12-23', date_proposee: '2026-12-28' })
    const etat = await screen.findByRole('status')
    expect(etat).toHaveTextContent('Vous avez proposé lundi 28 décembre.')
    expect(etat).toHaveTextContent('Votre demande est transmise à la personne qui suit votre dossier.')
    expect(etat).toHaveTextContent('la pose reste prévue mercredi 23 décembre.')
    expect(screen.getByRole('button', { name: /^Garder la pose du / })).toBeInTheDocument()
  })

  it('états servis au chargement : confirmée (lien ou téléphone), autre date proposée', () => {
    render(<SuiviClient suivi={avecConfirmation(CONFIRMEE)} onRepondre={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent(/Vous avez confirmé la pose du .+\. Merci\./)
    cleanup()
    render(<SuiviClient suivi={avecConfirmation({ ...CONFIRMEE, canal: 'telephone' })} onRepondre={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent(/La pose du .+ : confirmée avec vous par téléphone\./)
    expect(screen.queryByRole('button', { name: /^Confirmer la pose du / })).toBeNull()
    cleanup()
    render(<SuiviClient suivi={avecConfirmation(AUTRE_DATE)} onRepondre={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Vous avez proposé lundi 28 décembre.')
  })

  it('refus du serveur (409) : ses mots sont dits, l’état ne change pas', async () => {
    const detail = 'La date de pose a changé : elle est maintenant le 24/12/2026. Rechargez la page.'
    const onRepondre = vi.fn().mockRejectedValue({ response: { status: 409, data: { detail } } })
    render(<SuiviClient suivi={avecConfirmation(A_CONFIRMER)} onRepondre={onRepondre} />)
    await userEvent.click(screen.getByRole('button', { name: /^Confirmer la pose du / }))
    expect(await screen.findByRole('alert')).toHaveTextContent(detail)
    expect(screen.getByRole('button', { name: /^Confirmer la pose du / })).toBeEnabled()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('panne : « un souci de notre côté » ; lien coupé (404) : dit sans numéro inventé', async () => {
    const onRepondre = vi.fn().mockRejectedValueOnce({ response: { status: 503 } })
      .mockRejectedValueOnce(new Error('Network Error')) // PC4-06 — la connexion, pas « notre côté »
      .mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Lien invalide ou expiré.' } } })
    render(<SuiviClient suivi={avecConfirmation(A_CONFIRMER)} onRepondre={onRepondre} />)
    await userEvent.click(screen.getByRole('button', { name: /^Confirmer la pose du / }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Un souci de notre côté, réessayez dans un instant.')
    await userEvent.click(screen.getByRole('button', { name: /^Confirmer la pose du / }))
    expect(await screen.findByText(/Vérifiez votre connexion internet/)).not.toHaveTextContent('notre côté')
    await userEvent.click(screen.getByRole('button', { name: /^Confirmer la pose du / }))
    expect(await screen.findByText(/Ce lien n'est plus valide/)).toBeInTheDocument()
  })

  it('rien à confirmer (clé nulle), pose commencée, équipe en route ou sur place : aucun geste', () => {
    const sansGeste = () => expect(screen.queryByRole('button')).toBeNull()
    render(<SuiviClient suivi={SUIVI} onRepondre={vi.fn()} />)
    sansGeste()
    cleanup()
    const etapes = SUIVI.etapes.map((e, i) => ({ ...e, etat: i < 3 ? 'fait' : i === 3 ? 'en_cours' : 'a_venir' }))
    render(<SuiviClient suivi={{ ...avecConfirmation(A_CONFIRMER), etape_courante: 4, etapes }} onRepondre={vi.fn()} />)
    sansGeste()
    cleanup()
    render(<SuiviClient suivi={avecConfirmation(A_CONFIRMER)} arrivee={{ eta_minutes: 12 }} onRepondre={vi.fn()} />)
    sansGeste()
    cleanup()
    const surPlace = avecConfirmation(A_CONFIRMER)
    render(<SuiviClient suivi={{ ...surPlace, pose: { ...surPlace.pose, equipe_sur_place: true } }} onRepondre={vi.fn()} />)
    sansGeste()
  })

  it('aperçu interne (sans `onRepondre`) : les gestes sont montrés mais inertes', () => {
    render(<SuiviClient suivi={avecConfirmation(A_CONFIRMER)} niveauTitre={3} />)
    expect(screen.getByRole('button', { name: /^Confirmer la pose du / })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Proposer une autre date' })).toBeDisabled()
  })
})

describe('SuiviClient — ACHT1406 / ACHT1903, nouvelles, photos relues et garanties', () => {
  const NOUVELLES = EXEMPLE.nouvelles
  const GARANTIES = EXEMPLE.garanties
  const PHOTO = NOUVELLES.find((n) => n.type === 'photo').photo_url

  it('« Dernières nouvelles » : les lignes servies, dans l’ordre servi, dans la carte des documents', () => {
    const { container } = render(<SuiviClient suivi={{ ...SUIVI, nouvelles: NOUVELLES }} />)
    const carte = screen.getByRole('region', { name: 'Nouvelles et documents' })
    expect(within(carte).getByRole('heading', { name: 'Dernières nouvelles' })).toBeInTheDocument()
    const lignes = [...carte.querySelectorAll('.ch-suivi__nouvelle')]
    expect(lignes.map((li) => li.querySelector('.ch-suivi__nouvelle-texte').textContent))
      .toEqual(['Photo de votre chantier', 'Votre matériel est commandé.', 'Votre devis est signé.'])
    expect(lignes.map((li) => li.querySelector('.ch-suivi__nouvelle-date').textContent.replace(/\s/g, ' ')))
      .toEqual(['5 déc.', '4 déc.', '1er déc.'])
    expect(within(carte).getByRole('heading', { name: 'Vos documents' })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/\bDH\b|MAD|€|prix|marge|montant/i)
  })

  it('PT-14 — dossier réseau après la pose : déposé le, réponse de qui, accepté le ; rien sans dossier', () => {
    const DOSSIER = exempleContrat('installations', 'chantier_suivi_client', 'exemple_dossier_reseau')
    const ligne = (d) => {
      cleanup()
      const { container } = render(<SuiviClient suivi={{ ...SUIVI, dossier_reseau: d }} />)
      return container.querySelector('.ch-suivi__dossier')
    }
    expect(ligne(DOSSIER)).toHaveTextContent(
      "Dossier réseau (loi 82-21) : déposé le lundi 28 décembre. En attente de la réponse de l'organisme (ONEE).")
    expect(ligne({ ...DOSSIER, depose_le: null, organisme: null })).toHaveTextContent(
      "déposé. En attente de la réponse de l'organisme.")
    expect(ligne({ ...DOSSIER, etat: 'complement' })).toHaveTextContent('Un complément est demandé (ONEE).')
    expect(ligne({ ...DOSSIER, etat: 'accepte', accepte_le: '2026-12-30' })).toHaveTextContent(
      'accepté le mercredi 30 décembre (ONEE), déposé le lundi 28 décembre.')
    expect(ligne(null)).toBeNull()
  })

  it('ACHT1903 — une photo relue par le bureau paraît en vignette, par son lien à jeton', () => {
    render(<SuiviClient suivi={{ ...SUIVI, nouvelles: NOUVELLES }} />)
    const vignette = screen.getByRole('button', { name: /^Voir la photo du samedi 5\sdécembre$/ })
    expect(vignette.querySelector('img')).toHaveAttribute('src', PHOTO)
    // les lignes d'étape n'ont pas de vignette
    expect(document.querySelectorAll('.ch-suivi__vignette')).toHaveLength(1)
  })

  it('PT-17 — la photo s’ouvre en grand sur la page ; un appui, Échap ou le retour la ferme', async () => {
    render(<SuiviClient suivi={{ ...SUIVI, nouvelles: NOUVELLES }} />)
    const vignette = screen.getByRole('button', { name: /^Voir la photo du/ })
    const ouvrir = async () => {
      vignette.focus()
      fireEvent.click(vignette)
      const d = screen.getByRole('dialog', { name: /Photo de votre chantier, samedi 5\sdécembre/ })
      expect(d.querySelector('img')).toHaveAttribute('src', PHOTO)
      await waitFor(() => expect(window.history.state?.lwCouche).toBeTruthy())
      return within(d).getByRole('button', { name: /Fermer/ })
    }
    fireEvent.click(await ouvrir())
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(vignette).toHaveFocus())
    await waitFor(() => expect(window.history.state?.lwCouche).toBeFalsy())
    fireEvent.keyDown(await ouvrir(), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(window.history.state?.lwCouche).toBeFalsy())
    await ouvrir()
    window.history.back()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('ACHT1903 — les trois photos d’un même jour tiennent sur une seule ligne', () => {
    const trois = ['A', 'B', 'C'].map((j) => ({
      type: 'photo', date: '2026-12-05', texte: 'Photo de votre chantier',
      photo_url: `/api/django/public/installations/photo-client/${j}/`,
    }))
    render(<SuiviClient suivi={{ ...SUIVI, nouvelles: [...trois, NOUVELLES[1]] }} />)
    const lignes = [...document.querySelectorAll('.ch-suivi__nouvelle')]
    expect(lignes).toHaveLength(2)
    expect(lignes[0].querySelectorAll('.ch-suivi__vignette')).toHaveLength(3)
    expect(lignes[0]).toHaveTextContent('Photos de votre chantier')
    expect(screen.getByRole('button', { name: /^Voir la photo 3 du samedi 5\sdécembre$/ })).toBeInTheDocument()
  })

  it('une photo sans lien servi, ou vers un autre site en clair, n’est jamais affichée', () => {
    const douteuses = [
      { type: 'photo', date: '2026-12-05', texte: 'Photo de votre chantier', photo_url: null },
      { type: 'photo', date: '2026-12-05', texte: 'Photo de votre chantier', photo_url: 'http://exemple.invalid/x.jpg' },
      { type: 'photo', date: '2026-12-05', texte: 'Photo de votre chantier', photo_url: '//exemple.invalid/x.jpg' },
    ]
    render(<SuiviClient suivi={{ ...SUIVI, nouvelles: douteuses }} />)
    expect(document.querySelector('.ch-suivi__vignette')).toBeNull()
    expect(screen.queryByText('Dernières nouvelles')).toBeNull()
  })

  it('sans nouvelle servie : aucun bloc « Dernières nouvelles », la carte reste « Vos documents »', () => {
    render(<SuiviClient suivi={SUIVI} />)
    expect(screen.queryByText('Dernières nouvelles')).toBeNull()
    expect(screen.getByRole('region', { name: 'Vos documents' })).toBeInTheDocument()
    expect(document.querySelector('.ch-suivi__filet')).toBeNull()
  })

  it('garanties : seulement celles servies, durée en années ou en mois ; liste vide = ligne omise', () => {
    render(<SuiviClient suivi={{ ...SUIVI, garanties: GARANTIES }} />)
    const ligne = document.querySelector('.ch-suivi__garanties')
    expect(ligne.textContent.replace(/\s/g, ' ')).toBe("Garantie de pose : 2 ans · Garantie d'étanchéité : 10 ans")
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, garanties: [{ cle: 'installation', libelle: 'Garantie de pose', duree_mois: 18 },
      { cle: 'etancheite', libelle: "Garantie d'étanchéité", duree_mois: null }] }} />)
    expect(document.querySelector('.ch-suivi__garanties').textContent.replace(/\s/g, ' ')).toBe('Garantie de pose : 18 mois')
    cleanup()
    render(<SuiviClient suivi={SUIVI} />)
    expect(document.querySelector('.ch-suivi__garanties')).toBeNull()
  })
})

describe('SuiviClient — ACHT1406 écart 3, la salutation', () => {
  const bonjour = (salutation) => {
    const { container } = render(<SuiviClient suivi={{ ...SUIVI, salutation_client: salutation }} />)
    const texte = container.querySelector('.ch-suivi__bonjour').textContent
    cleanup()
    return texte
  }

  it('civilité et nom servis → « Bonjour M. Bennani » ; sans civilité, le prénom', () => {
    expect(bonjour(EXEMPLE.salutation_client)).toBe('Bonjour M. Bennani')
    expect(bonjour({ ...EXEMPLE.salutation_client, civilite: null, appel: 'Youssef' })).toBe('Bonjour Youssef')
  })

  it('clé absente ou nulle, ou nom de famille seul → « Bonjour » seul, sans virgule', () => {
    expect(bonjour(undefined)).toBe('Bonjour')
    expect(bonjour(null)).toBe('Bonjour')
    expect(bonjour({ civilite: null, prenom: null, nom: null, appel: null })).toBe('Bonjour')
    expect(bonjour({ civilite: null, prenom: null, nom: 'Tazi', appel: null })).toBe('Bonjour')
  })
})

describe('SuiviClient — ACHT1406 écart 4, le pied joint le conseiller', () => {
  it('numéro du conseiller servi : WhatsApp et Appeler vont à lui ; sinon à la société', () => {
    render(<SuiviClient suivi={{ ...SUIVI, conseiller: EXEMPLE.conseiller }} />)
    const pied = screen.getByRole('contentinfo')
    expect(pied).toHaveTextContent('Salma,votre conseillère')
    expect(within(pied).getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/212600000000')
    expect(within(pied).getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212600000000')
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, conseiller: { prenom: 'Salma', telephone: null } }} />)
    expect(screen.getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212522000000')
  })

  it('conseiller absent, ou prénom servi sans la clé `telephone` : numéro de la société', () => {
    render(<SuiviClient suivi={{ ...SUIVI, conseiller: null }} />)
    expect(screen.getByRole('contentinfo')).toHaveTextContent('votre installateur')
    expect(screen.getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212522000000')
    cleanup()
    render(<SuiviClient suivi={{ ...SUIVI, conseiller: { prenom: 'Salma' } }} />)
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Salma,votre contact')
    expect(screen.getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212522000000')
  })

  it('un rôle servi comme prénom : le pied reste à la société, avec le numéro de la société', () => {
    render(<SuiviClient suivi={{ ...SUIVI, conseiller: { prenom: 'Responsable', telephone: '+212661000000' } }} />)
    expect(screen.getByRole('contentinfo')).toHaveTextContent('votre installateur')
    expect(screen.getByRole('link', { name: /Appeler/ })).toHaveAttribute('href', 'tel:+212522000000')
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

  it('fid-tel-2 — la fenêtre du prochain passage servi est dite quand la pose ne la sert pas', async () => {
    const suivi = { ...SUIVI, pose: { ...SUIVI.pose, fenetre_debut: null, fenetre_fin: null },
      prochain_passage: { date_prevue: '2026-12-23', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00' } }
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'planifiee', technicien_nom: 'Hamza', eta_minutes: null, distance_km: null, suivi_client: suivi,
    } })
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.UTC(2026, 11, 22, 10, 0))
      rendre()
      expect(await screen.findByText('Arrivée prévue mercredi 23 décembre, entre 9 h et 10 h.')).toBeInTheDocument()
    } finally { vi.useRealTimers() }
  })

  it('à 23 h 30 au Maroc, un téléphone réglé ailleurs dit encore la visite du jour', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: {
      statut: 'planifiee', eta_minutes: null, distance_km: null,
      suivi_client: { ...SUIVI, pose: { ...SUIVI.pose, fenetre_debut: null, fenetre_fin: null },
        prochain_passage: { date_prevue: '2026-12-21', fenetre_debut: '22:00:00', fenetre_fin: '23:45:00' } },
    } })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.stubEnv('TZ', 'Etc/GMT-1')
    try {
      vi.setSystemTime(Date.UTC(2026, 11, 21, 23, 30))
      expect(new Date().getDate()).toBe(22) // ce poste se croit demain
      rendre()
      expect(await screen.findByText(/Arrivée prévue/)).toBeInTheDocument()
    } finally { vi.unstubAllEnvs(); vi.useRealTimers() }
  })

  it('ACHT1406 écart 5 — une arrivée prévue un jour passé n’est jamais dite ; le jour même, elle l’est', async () => {
    const suivi = { ...SUIVI, pose: { ...SUIVI.pose, fenetre_debut: null, fenetre_fin: null },
      prochain_passage: { date_prevue: '2026-12-21', fenetre_debut: '09:00:00', fenetre_fin: '10:00:00' } }
    const reponse = { data: {
      statut: 'planifiee', eta_minutes: null, distance_km: null, suivi_client: suivi,
    } }
    api.getInterventionPublique.mockResolvedValue(reponse)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.UTC(2026, 11, 22, 10, 0))
      rendre()
      await screen.findByRole('heading', { level: 1 })
      expect(screen.queryByText(/Arrivée prévue/)).toBeNull()
      cleanup()
      vi.setSystemTime(Date.UTC(2026, 11, 21, 7, 0))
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

  it('ACHT1902 — la page publique envoie la réponse avec le jeton du lien et affiche l’état servi', async () => {
    api.getInterventionPublique.mockResolvedValue({ data: { statut: 'planifiee', suivi_client: avecConfirmation(A_CONFIRMER) } })
    api.repondreDatePosePublique.mockResolvedValue({ data: { confirmation_client: CONFIRMEE } })
    rendre()
    await userEvent.click(await screen.findByRole('button', { name: /^Confirmer la pose du / }))
    expect(api.repondreDatePosePublique).toHaveBeenCalledWith('JETON', { reponse: 'confirmer', date: '2026-12-23' })
    expect(await screen.findByRole('status')).toHaveTextContent(/Vous avez confirmé la pose du .+\. Merci\./)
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

  it('PC4-06 — aucune réponse : la connexion du client, jamais « notre côté » ni « lien plus valide »', async () => {
    api.getInterventionPublique.mockRejectedValue(new Error('Network Error'))
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez votre connexion internet, puis réessayez.')
    expect(document.body.textContent).not.toMatch(/notre côté|plus valide/)
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('PC4-04 — le passage dit est celui du chantier, jamais la visite du lien', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.UTC(2026, 11, 23, 10, 0))
      const etapes = EXEMPLE.etapes.map((e, i) => ({ ...e, etat: i < 4 ? 'fait' : i === 4 ? 'en_cours' : 'a_venir' }))
      const suivi_client = { ...EXEMPLE, etape_courante: 5, etapes, pose: { ...EXEMPLE.pose, date_debut: '2026-12-10', a_venir: false } }
      const passage = { date_prevue: '2026-12-23', fenetre_debut: null, fenetre_fin: null, en_route: false }
      for (const [prochain_passage, dit] of [[passage, true], [null, false]]) {
        api.getInterventionPublique.mockResolvedValue({ data: { statut: 'prete', date_prevue: '2026-12-23', suivi_client: { ...suivi_client, prochain_passage } } })
        rendre()
        const carte = await screen.findByRole('region', { name: 'Votre prochaine étape' })
        expect(carte.textContent.includes("Passage prévu aujourd'hui.")).toBe(dit)
        cleanup()
      }
    } finally { vi.useRealTimers() }
  })

  it('lien expiré : la marque est affichée seulement si le serveur la sert', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404, data: { detail: 'Lien invalide ou expiré.', societe: { nom: 'Taqinor Solar' } } } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent(/trop ancien ou incomplet/)
    expect(screen.getByText('Taqinor Solar')).toBeInTheDocument()
  })

  it('D-CHL5-16 — onglet : neutre sur un lien refusé, une panne ou au chargement ; le suivi se nomme', async () => {
    const avant = document.title
    document.title = 'TAQINOR — ERP Agentique'
    try {
      api.getInterventionPublique.mockRejectedValue({ response: { status: 404 } })
      rendre()
      expect(document.title).toBe('Suivi de votre intervention') // pendant le chargement
      await screen.findByRole('alert')
      expect(document.title).toBe('Suivi de votre intervention')
      cleanup()
      api.getInterventionPublique.mockRejectedValue({ response: { status: 500 } })
      rendre()
      await screen.findByRole('alert')
      expect(document.title).toBe('Suivi de votre intervention')
      cleanup()
      api.getInterventionPublique.mockResolvedValue({ data: { statut: 'planifiee', suivi_client: SUIVI } })
      rendre()
      await screen.findByRole('heading', { level: 1 })
      // Le titre se pose dans un effet, juste après l'affichage du suivi.
      await waitFor(() => expect(document.title).toBe(`Suivi de votre installation · ${SUIVI.societe.nom}`))
    } finally { cleanup(); document.title = avant }
  })

  it('jeton invalide → le message neutre existant', async () => {
    api.getInterventionPublique.mockRejectedValue({ response: { status: 404 } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent(/trop ancien ou incomplet/)
  })
})

describe('MAQ-5 et MAQ-6 : le parcours rejoué à côté des maquettes', () => {
  const PHOTOS = { type: 'photo', date: '2026-12-20', texte: 'Photos de votre chantier' }
  it('une photo que le stockage ne rend pas disparaît, et sa ligne avec la dernière', () => {
    const { container } = render(<SuiviClient suivi={{ ...SUIVI, nouvelles: [
      { ...PHOTOS, photo_url: '/p1' }, { ...PHOTOS, photo_url: '/p2' }] }} />)
    const images = () => [...container.querySelectorAll('.ch-suivi__vignette img')]
    expect(images()).toHaveLength(2)
    fireEvent.error(images()[0])
    expect(images().map((i) => i.getAttribute('src'))).toEqual(['/p2'])
    fireEvent.error(images()[0])
    expect(screen.queryByText('Photos de votre chantier')).toBeNull()
  })
  it('en arabe aussi, la date du titre garde sa couleur', async () => {
    const { traduire } = await import('../../lien/arabe')
    const { container } = render(
      <LangueContexte.Provider value={traduire}><SuiviClient suivi={{ ...SUIVI, etapes: EXEMPLE.etapes }} /></LangueContexte.Provider>)
    const date = container.querySelector('h1 .ch-suivi__date')
    expect(date?.textContent).toMatch(/[\u0600-\u06ff]/)
    expect(container.querySelector('h1').textContent).toContain(date.textContent)
  })
})
