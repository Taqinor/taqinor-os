import process from 'node:process'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import ChatterTimeline, { parseMarketingTouch } from './ChatterTimeline'

/* VX23 — ChatterTimeline : regroupement par jour, avatars, distinction note
   manuelle / log auto de champ, pièces jointes injectées dans le fil. */

afterEach(() => { cleanup() })

const NOW = new Date()
const isoAt = (hoursAgo) => new Date(NOW.getTime() - hoursAgo * 3600000).toISOString()
// Ancré sur le jour calendaire LOCAL à midi (12 h de marge de part et d'autre
// de minuit) : le regroupement Aujourd'hui/Hier de dayLabel() compare des jours
// locaux, donc « il y a 1 h » basculait sur la veille quand la suite tournait
// juste après minuit (run CI 00:3x UTC → « Aujourd'hui » absent, faux échec).
const localNoon = (daysAgo) =>
  new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - daysAgo, 12, 0, 0).toISOString()

describe('ChatterTimeline (VX23)', () => {
  it("affiche le message vide quand il n'y a ni activité ni pièce jointe", () => {
    render(<ChatterTimeline entries={[]} />)
    expect(screen.getByText('Aucune activité pour le moment.')).toBeInTheDocument()
  })

  it('regroupe les entrées par jour avec les labels Aujourd\'hui / Hier', () => {
    render(
      <ChatterTimeline
        entries={[
          { id: 1, kind: 'note', body: 'Note du jour', user_nom: 'Sami', created_at: localNoon(0) },
          { id: 2, kind: 'note', body: 'Note d’hier', user_nom: 'Sami', created_at: localNoon(1) },
        ]}
      />,
    )
    expect(screen.getByText("Aujourd'hui")).toBeInTheDocument()
    expect(screen.getByText('Hier')).toBeInTheDocument()
  })

  it('distingue visuellement une note manuelle (fond plein) d\'un log auto de champ (discret)', () => {
    render(
      <ChatterTimeline
        entries={[
          { id: 1, kind: 'note', body: 'Appel effectué', user_nom: 'Sami', created_at: isoAt(1) },
          {
            id: 2, kind: 'modification', field_label: 'Étape', old_value: 'Nouveau',
            new_value: 'Contacté', user_nom: 'Sami', created_at: isoAt(2),
          },
        ]}
      />,
    )
    const note = document.querySelector('.chatter-item-note')
    const autolog = document.querySelector('.chatter-item-autolog')
    expect(note).toBeTruthy()
    expect(autolog).toBeTruthy()
  })

  it('injecte les pièces jointes récentes dans le fil (pas un onglet séparé)', () => {
    render(
      <ChatterTimeline
        entries={[{ id: 1, kind: 'note', body: 'Note', user_nom: 'Sami', created_at: isoAt(1) }]}
        attachments={[
          { id: 99, filename: 'facture.pdf', url: '/x', uploaded_by_nom: 'Sami', created_at: isoAt(0.5) },
        ]}
      />,
    )
    expect(screen.getByText('facture.pdf')).toBeInTheDocument()
  })

  it('rend un Avatar par entrée', () => {
    render(
      <ChatterTimeline
        entries={[{ id: 1, kind: 'note', body: 'Note', user_nom: 'Sami Test', created_at: isoAt(1) }]}
      />,
    )
    // Avatar sans photo → initiales du nom.
    expect(screen.getByTitle('Sami Test')).toBeInTheDocument()
  })
})

// ── NTMKT11 — touches marketing distinguées dans le chatter ──
describe('parseMarketingTouch (NTMKT11, logique pure)', () => {
  it('reconnaît une touche de campagne (envoyée/ouverte/cliquée)', () => {
    expect(parseMarketingTouch('Campagne « Réveil été » envoyée'))
      .toEqual({ type: 'campagne', nom: 'Réveil été' })
    expect(parseMarketingTouch('Campagne « Promo Ramadan » ouverte'))
      .toEqual({ type: 'campagne', nom: 'Promo Ramadan' })
  })

  it('reconnaît une touche de séquence', () => {
    expect(parseMarketingTouch('Séquence « Onboarding partenaire » — relance commerciale créée'))
      .toEqual({ type: 'sequence', nom: 'Onboarding partenaire' })
  })

  it("une note manuelle ordinaire n'est pas reconnue comme touche marketing", () => {
    expect(parseMarketingTouch('Appel client — intéressé')).toBeNull()
    expect(parseMarketingTouch('')).toBeNull()
    expect(parseMarketingTouch(null)).toBeNull()
    expect(parseMarketingTouch(undefined)).toBeNull()
  })
})

describe('ChatterTimeline — touches marketing (NTMKT11)', () => {
  it('une touche marketing porte la classe dédiée + icône Megaphone', () => {
    render(
      <ChatterTimeline
        entries={[{ id: 1, kind: 'note', body: 'Campagne « Réveil » envoyée', user_nom: null, created_at: isoAt(1) }]}
      />,
    )
    expect(document.querySelector('.chatter-item-marketing')).toBeTruthy()
    expect(document.querySelector('.chatter-marketing-icon')).toBeTruthy()
  })

  it('affiche un lien cliquable quand resolveMarketingLink résout une URL', () => {
    render(
      <ChatterTimeline
        entries={[{ id: 1, kind: 'note', body: 'Campagne « Réveil » envoyée', user_nom: null, created_at: isoAt(1) }]}
        resolveMarketingLink={(type, nom) => (type === 'campagne' && nom === 'Réveil' ? '/marketing/campagnes/7' : null)}
      />,
    )
    const lien = screen.getByText('Voir la campagne')
    expect(lien.closest('a')).toHaveAttribute('href', '/marketing/campagnes/7')
  })

  it('aucun lien affiché sans resolveMarketingLink (comportement par défaut inchangé)', () => {
    render(
      <ChatterTimeline
        entries={[{ id: 1, kind: 'note', body: 'Campagne « Réveil » envoyée', user_nom: null, created_at: isoAt(1) }]}
      />,
    )
    expect(screen.queryByText('Voir la campagne')).toBeNull()
    // La note reste malgré tout visible et taguée.
    expect(document.querySelector('.chatter-item-marketing')).toBeTruthy()
  })

  it('une note manuelle ordinaire ne porte pas la classe marketing', () => {
    render(
      <ChatterTimeline
        entries={[{ id: 1, kind: 'note', body: 'Appel effectué', user_nom: 'Sami', created_at: isoAt(1) }]}
      />,
    )
    expect(document.querySelector('.chatter-item-marketing')).toBeFalsy()
  })
})

describe('ChatterTimeline — note automatique sans auteur', () => {
  it('« — automatique » et jamais « par ? » quand la note n\'a pas d\'auteur', () => {
    render(
      <ChatterTimeline
        entries={[
          { id: 1, kind: 'note', body: 'Conception recalculée : facture hiver 900 → 1 200 MAD', user_nom: null, created_at: isoAt(1) },
          { id: 2, kind: 'note', body: 'Appel effectué', user_nom: 'Sami', created_at: isoAt(2) },
        ]}
      />,
    )
    const metas = [...document.querySelectorAll('.chatter-meta')].map((n) => n.textContent)
    expect(metas.some((t) => t.includes('— automatique'))).toBe(true)
    expect(metas.some((t) => t.includes('— par Sami'))).toBe(true)
    expect(metas.some((t) => t.includes('par ?'))).toBe(false)
  })

  it('ACAL1235 — aucun avatar « ? » sur une entrée sans auteur (jalon automatique) ; l\'avatar d\'un auteur reste', () => {
    render(
      <ChatterTimeline
        entries={[
          { id: 1, kind: 'devis_envoye', body: 'Devis envoyé', user_nom: null, created_at: isoAt(1) },
          { id: 2, kind: 'note', body: 'Appel effectué', user_nom: 'Sami Test', created_at: isoAt(2) },
        ]}
      />,
    )
    const items = [...document.querySelectorAll('.chatter-item')]
    expect(items).toHaveLength(2)
    expect(items.some((n) => n.textContent.trim().startsWith('?'))).toBe(false)
    expect(screen.queryByText('?')).toBeNull()
    expect(screen.getByTitle('Sami Test')).toBeInTheDocument()
  })
})

describe('ChatterTimeline — date sans heure (ACAL1233)', () => {
  it('une date nue du jalon se lit comme date locale : même jour dans un fuseau à l’ouest', () => {
    const avant = process.env.TZ
    process.env.TZ = 'America/Los_Angeles'
    try {
      render(
        <ChatterTimeline
          entries={[{ id: 1, kind: 'devis_accepte', body: 'Devis accepté', user_nom: null, created_at: '2026-10-30' }]}
        />,
      )
      expect(screen.getByText('30 octobre 2026')).toBeInTheDocument()
      const meta = document.querySelector('.chatter-meta').textContent
      expect(meta).toContain('30/10/2026')
    } finally {
      if (avant === undefined) delete process.env.TZ
      else process.env.TZ = avant
    }
  })

  it('ACAL1233 — une date nue du jour reste une date : jamais « il y a … h », sans heure inventée', () => {
    const avant = process.env.TZ
    process.env.TZ = 'Europe/Paris'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 22, 7, 0))
    try {
      render(
        <ChatterTimeline
          entries={[{ id: 1, kind: 'devis_accepte', body: 'Devis accepté', user_nom: null, created_at: '2026-11-22' }]}
        />,
      )
      const meta = document.querySelector('.chatter-meta').textContent
      expect(meta).toContain('22/11/2026')
      expect(meta).not.toContain('il y a')
    } finally {
      vi.useRealTimers()
      if (avant === undefined) delete process.env.TZ
      else process.env.TZ = avant
    }
  })

  it('ACAL1233 — une acceptation horodatée 15 h 20 se lit « il y a 20 min » à 15 h 40, puis « il y a 2 h »', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const entree = { id: 'devis-7-signed', kind: 'devis_signed', body: 'DEV-7', user_nom: null, created_at: '2026-11-22T15:20:00+00:00' }
    try {
      vi.setSystemTime(new Date('2026-11-22T15:40:00+00:00'))
      render(<ChatterTimeline entries={[entree]} />)
      expect(document.querySelector('.chatter-meta').textContent).toContain('il y a 20 min')
      cleanup()
      vi.setSystemTime(new Date('2026-11-22T17:20:00+00:00'))
      render(<ChatterTimeline entries={[entree]} />)
      expect(document.querySelector('.chatter-meta').textContent).toContain('il y a 2 h')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('ChatterTimeline — jalon « Devis signé » dans le fuseau de la société (R42-7 / R42-5)', () => {
  const rendreJalon = (tz) => {
    const avant = process.env.TZ
    process.env.TZ = tz
    try {
      const { container } = render(
        <ChatterTimeline entries={[{
          id: 9, kind: 'devis_signed', body: 'DEV-202611-0161', user_nom: 'Sami', created_at: '2026-11-25T16:48:10Z',
        }]} />,
      )
      const texte = container.querySelector('.chatter-item-body').textContent
      const jour = container.querySelector('.chatter-day-label').textContent
      cleanup()
      return { texte, jour }
    } finally {
      if (avant === undefined) delete process.env.TZ
      else process.env.TZ = avant
    }
  }

  it('date ET heure de Casablanca, même texte vu de Tokyo ou de New York, espace avant le tiret', () => {
    const casa = rendreJalon('Africa/Casablanca')
    // L'heure exacte de Casablanca dépend des données de fuseau du moteur (UTC+1, ou UTC+0 selon leur version) :
    // la preuve est la FORME (date, heure, espace avant le tiret) et l'égalité entre les fuseaux du poste.
    expect(casa.texte).toMatch(/DEV-202611-0161 — par Sami · 25\/11\/2026 à 1[67]:48/)
    expect(casa.jour).toBe('25 novembre 2026')
    expect(rendreJalon('Asia/Tokyo')).toEqual(casa)
    expect(rendreJalon('America/New_York')).toEqual(casa)
  })
})
