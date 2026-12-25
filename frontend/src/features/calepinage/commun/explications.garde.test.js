/* ACAL872 — la GARDE du « ? » (`Pourquoi`) et le composant lui-même.
   Le registre est lu sur le système de fichiers (`data/explications.json`,
   comme `reponseContrat`) : (a) toute `cle="…"` d'un `<Pourquoi` du module est
   au registre ; (b) dans un écran CÂBLÉ (un onglet de `ecrans[]` dont au moins
   une grandeur est déjà montée), chaque entrée de cet écran est montée ;
   (c) la garde de rendu `chiffresSansGrandeur` nomme tout chiffre sans « ? »
   ni dérogation motivée — chaque écran câblé l'appelle dans son propre test. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { fichierContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { explications: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import Pourquoi from './Pourquoi'
import InspecteurBuilder from '../atelier/InspecteurBuilder'
import ResultatHeros from '../production/ResultatHeros'
import { chiffresSansGrandeur, remplirPhrase } from './useExplications'

const REGISTRE = JSON.parse(readFileSync(
  join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
const MODULE = join(import.meta.dirname, '..')
const SOURCES = readdirSync(MODULE, { recursive: true })
  .filter((f) => /\.jsx?$/.test(f) && !/\.test\./.test(f))
  .map((f) => readFileSync(join(MODULE, f), 'utf8'))
const montees = SOURCES.flatMap((s) => [...s.matchAll(/<Pourquoi\b[^>]*\bcle="([^"]+)"/g)].map((m) => m[1]))

afterEach(cleanup)

describe('ACAL872 — garde du registre', () => {
  it('(a) toute clé montée est au registre', () => {
    const connues = new Set(REGISTRE.map((e) => e.cle))
    expect(montees.filter((c) => !connues.has(c))).toEqual([])
  })

  it('(b) dans un écran câblé, chaque grandeur du registre est montée', () => {
    const ecranDe = (c) => REGISTRE.find((e) => e.cle === c)?.ecrans ?? []
    const cables = new Set(montees.flatMap(ecranDe))
    const oubliees = REGISTRE
      .filter((e) => (e.ecrans ?? []).some((o) => cables.has(o)) && !montees.includes(e.cle))
      .map((e) => e.cle)
    expect(oubliees).toEqual([])
  })
})

describe('ACAL872 — garde de rendu (c)', () => {
  const tuile = (label) => `<div class="card"><span>${label}</span>`
    + '<div class="stat-value-solidify">1 234 kWh</div></div>'

  it('une tuile Stat sans « ? » est nommée par son texte', () => {
    document.body.innerHTML = tuile('Production')
    expect(chiffresSansGrandeur(document.body)).toEqual(['1 234 kWh'])
  })

  it('une tuile avec son « ? » ou une dérogation motivée passe', () => {
    document.body.innerHTML = tuile('<button data-grandeur="production.p50_kwh"></button>')
      + tuile('<span data-sans-grandeur="compteur de modules, sans unité physique"></span>')
    expect(chiffresSansGrandeur(document.body)).toEqual([])
  })

  it('une dérogation vide (sans raison) ne compte pas', () => {
    document.body.innerHTML = tuile('<span data-sans-grandeur=""></span>')
    expect(chiffresSansGrandeur(document.body)).toEqual(['1 234 kWh'])
  })
})

describe('ACAL1741 — la bulle d’un quantile non publié', () => {
  /* ACAL1741 — le « ? » d'un quantile NON PUBLIÉ (détails statistiques de la production) dit la raison SERVIE
     (`total.<cle>_motif`) ; sans raison servie, la phrase du registre comme avant (« valeur non publiée », sans unité).
     Le registre est lu UNE fois par page (`useExplications`) : ce bloc sert le registre ENTIER (les quantiles ne sont
     pas dans l'échantillon de contrat) et passe donc avant « la bulle ». */
  it.each(['p75_kwh', 'p90_kwh', 'p95_kwh'])('ACAL1741 — %s non publié : la bulle dit « Cette valeur n’est pas publiée : <raison servie> »', async (cle) => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: REGISTRE } })
    const motif = reponseContrat('calepinage', 'calepinage_resultat', 'exemple_vide').data.production.total.p90_kwh_motif
    expect(motif).toBeTruthy()
    const total = { ...reponseContrat('calepinage', 'calepinage_resultat').data.production.total, [cle]: null, [`${cle}_motif`]: motif }
    const ouvrir = async () => {
      document.querySelector('[data-testid="acal443-details"]').open = true // les quantiles sont repliés
      await userEvent.click(document.querySelector(`[data-grandeur="production.${cle}"]`))
      return (await screen.findByRole('link', { name: /Voir le lexique complet/ })).parentElement
    }
    const { unmount } = render(createElement(MemoryRouter, null, createElement(ResultatHeros, { total, simule: true })))
    expect((await ouvrir()).textContent).toContain(`Cette valeur n’est pas publiée : ${motif}`)
    unmount()
    // Sans raison servie : la phrase du registre, « valeur non publiée » sans unité collée, comme avant.
    render(createElement(MemoryRouter, null, createElement(ResultatHeros, { total: { ...total, [`${cle}_motif`]: '' }, simule: true })))
    const bulle = (await ouvrir()).textContent
    expect(bulle).toContain('valeur non publiée')
    expect(bulle).not.toContain('Cette valeur n’est pas publiée')
    expect(bulle).not.toMatch(/non publiée\s*kWh/)
  })
})

describe('ACAL872 — la bulle', () => {
  const servir = () => calepinageApi.calepinages.explications
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_explications'))
  const resultat = reponseContrat('calepinage', 'calepinage_resultat').data
  // Fichier `.js` (nom imposé) : pas de JSX, `createElement`.
  const rendre = (props) => render(createElement(MemoryRouter, null, createElement(Pourquoi, props)))

  it('dit la phrase avec les valeurs servies, le geste et le lexique', async () => {
    servir()
    rendre({ cle: 'production.p50_kwh', valeurs: resultat })
    const bouton = screen.getByRole('button', { name: 'Pourquoi ce chiffre ?' })
    expect(bouton).toHaveAttribute('data-grandeur', 'production.p50_kwh')
    expect(bouton.className).toContain('size-11')
    await userEvent.click(bouton)
    const entree = REGISTRE.find((e) => e.cle === 'production.p50_kwh')
    // Le séparateur de milliers est une espace fine : la comparaison normalise les blancs.
    const attendue = remplirPhrase(entree, resultat).replace(/\s+/g, ' ')
    expect(await screen.findByText(attendue)).toBeInTheDocument()
    expect(attendue).toContain('8,64 kWc')
    expect(screen.getByText(entree.geste)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Voir le lexique complet/ })).toHaveAttribute('href', '/aide/lexique')
  })

  it('UN-CHIFFRE-FORMAT — les pertes s’écrivent comme sur la tuile : une décimale', () => {
    const entree = REGISTRE.find((e) => e.cle === 'production.pertes_totales')
    expect(remplirPhrase(entree, { production: { total: { total_loss_pct: 26 } } })).toContain('Au total, 26,0 % de')
  })

  it('une valeur absente s’écrit « valeur non publiée », jamais 0', () => {
    const entree = REGISTRE.find((e) => e.cle === 'production.p50_kwh')
    const phrase = remplirPhrase(entree, { production: { total: { kwc: null } } })
    expect(phrase).toContain('valeur non publiée')
    expect(phrase).not.toMatch(/\b0 kWh/)
  })

  it('une valeur absente se dit sans l’unité collée (« non publiée kWh »)', () => {
    const entree = REGISTRE.find((e) => e.cle === 'production.p90_kwh')
    const phrase = remplirPhrase(entree, { production: { total: {} } })
    expect(phrase).toContain('ici valeur non publiée.')
    expect(phrase).not.toMatch(/non publiée\s*kWh/)
    const avec = remplirPhrase(entree, { production: { total: { p90_kwh: 9000 } } })
    expect(avec).toMatch(/9\s?000 kWh\./)
  })

  it('Lot 18 — aucune phrase du registre ne colle une unité à « valeur non publiée » (kVA, mm², °C, m, heures, jours…)', () => {
    // Les unités qui suivent un trou dans le registre (relevées par script le 05/12/2026).
    const collee = /valeur non publiée (?:kWh|kWc|kW|kVA|m³\/h|mm²|m|°C|ans|heures|jours|%)(?![\p{L}\d])/u
    expect(REGISTRE.map((e) => remplirPhrase(e, {})).filter((p) => collee.test(p))).toEqual([])
    const kva = { phrase: 'Le compteur est de {p} kVA.', valeurs: { p: 'compteur.kva' } }
    expect(remplirPhrase(kva, { compteur: { kva: 12 } })).toBe('Le compteur est de 12 kVA.')
    expect(remplirPhrase({ phrase: 'Il y a {n} mois.', valeurs: { n: 'n' } }, { n: 3 })).toBe('Il y a 3 mois.')
  })

  it('la phrase de l’horizon dit l’horizon du devis (ACAL1742)', () => {
    const entree = REGISTRE.find((e) => e.cle === 'economie.horizon')
    expect(remplirPhrase(entree, { horizon_ans: 25 })).toContain('sur le devis, 25 ans :')
    expect(remplirPhrase(entree, { horizon_ans: null })).toContain('sur le devis, valeur non publiée :')
  })

  it('une clé absente du registre ne rend rien', async () => {
    servir()
    const { container } = rendre({ cle: 'inconnue.nulle_part' })
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('la carte « Total — toutes les zones » porte un « ? » sur ses quatre lignes', async () => {
    servir()
    const { container } = render(createElement(MemoryRouter, null, createElement(InspecteurBuilder)))
    const cles = ['panels', 'kwc', 'prod', 'savings']
    const ids = cles.map((c) => `rp9-areas-total-${c}`)
    const attendues = ['toit.total_panneaux', 'toit.total_puissance', 'toit.total_production', 'toit.total_economies']
    await vi.waitFor(() => expect(container.querySelectorAll('#rp9-areas-window [data-grandeur]')).toHaveLength(4))
    ids.forEach((id, i) => {
      const ligne = container.querySelector(`[id="${id}"]`).parentElement
      expect(ligne.querySelector('[data-grandeur]')).toHaveAttribute('data-grandeur', attendues[i])
      expect(REGISTRE.some((e) => e.cle === attendues[i])).toBe(true)
    })
  })
})
