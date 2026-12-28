/* ACAL1301 — le sous-écran « Schéma électrique » de la coque (maquette `Schema.dc.html`).
   Nouveau fichier car : écran neuf (`EtapeSchema.jsx`, refait par la lane L3), aucun module de test voisin.

   Ce qui est prouvé : le schéma SERVI est au centre (zoom ±), le panneau lit « Légende » (signes du
   SVG servi) et « Cartouche » (détail servi), la note bleue est là ; au pied, « Télécharger (PDF) »
   et « DXF » livrent le schéma unifilaire dessiné (`sldPdf` / `sldDxf`, ACAL1508 — jamais le plan de
   câblage de l'inventaire `documents/`) ; « ← Raccordement » rouvre l'étape Électrique. Toutes les charges utiles viennent
   des échantillons de contrat. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../../../test/fixtures/contractSamples'
import { formatNumber } from '../../../../../lib/format'

vi.mock('../../../../../api/calepinageApi', () => ({
  default: { calepinages: {
    schemaUnifilaire: vi.fn(), get: vi.fn(), resultat: vi.fn(), documents: vi.fn(),
    telechargerDocument: vi.fn(), sldDxf: vi.fn(), sldPdf: vi.fn(),
    explications: vi.fn(), pertes: vi.fn(), parcours: vi.fn(), designContext: vi.fn(),
    cibleFactures: vi.fn(), modulesDisponibles: vi.fn(), entreeElectrique: vi.fn(), couverture: vi.fn(), // ACAL1917
    evaluerElectrique: vi.fn(),
  }, parametres: { get: vi.fn() } },
}))
vi.mock('../../../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))
vi.mock('../../../../../lib/toast', async (original) => ({ ...(await original()), toastError: vi.fn() }))
const downloadBlob = vi.fn()
vi.mock('../../../../../utils/downloadBlob', () => ({
  downloadBlob: (...args) => downloadBlob(...args),
  filenameFromResponse: (_reponse, repli) => repli,
}))

import calepinageApi from '../../../../../api/calepinageApi'
import api from '../../../../../api/axios'
import { toastError } from '../../../../../lib/toast'
import { OPTIONS_TELECHARGEMENT } from '../../../documents/telechargement'
import { ContexteCoque } from '../contexteCoque'
import EtapeSchema from './EtapeSchema'
import EtapeResultats from './EtapeResultats'
import EtapePanneaux from './EtapePanneaux'
import { oublierLecturesServies } from './panneaux/lectures'
import CoqueAtelier from '../CoqueAtelier'
import RailGuide from '../../../commun/RailGuide'
import { declarerSource } from '../../simulationFraiche'
import { publierEtatReseau } from '../../../../../lib/sondeReseau'
import { premierOngletEtape } from '../../parcoursGuide'
import { coqueSurRoute } from '../../../__tests__/montageCoque'

const contrat = (nom, cle) => structuredClone(exempleContrat('calepinage', nom, cle))

function inventaire(disponible) {
  const inv = contrat('calepinage_documents')
  const piece = inv.documents.find((d) => d.code === 'plan_cablage')
  piece.disponible = disponible
  return { inv, piece }
}

// Le dessin servi + une liaison pleine et une liaison de terre en pointillé (les deux traits de
// `core/electrique/schema.py::_trait`), sans tableau de sections : la légende doit nommer les deux, pas « mm² ».
// `document: false` retire la 7e clé `schema_electrique` de l'échantillon : c'est la réponse d'un serveur qui ne
// la sert pas encore (ANCIEN chemin : le plan est composé des blocs + de `resultat/`).
function sld({ document = true } = {}) {
  const s = contrat('calepinage_sld')
  if (!document) delete s.schema_electrique
  s.svg = s.svg.replace('</svg>', '<line x1="0" y1="0" x2="9" y2="0" stroke="#1f3a5f"/>'
    + '<line x1="0" y1="9" x2="9" y2="9" stroke="#1f3a5f" stroke-dasharray="4 3"/></svg>')
  return s
}

function servir({ disponible = true, document = true } = {}) {
  const { inv, piece } = inventaire(disponible)
  calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: sld({ document }) })
  calepinageApi.calepinages.get.mockResolvedValue({ data: contrat('calepinage_detail') })
  calepinageApi.calepinages.resultat.mockResolvedValue({ data: contrat('calepinage_resultat') })
  calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: contrat('calepinage_evaluation_electrique') })
  calepinageApi.calepinages.documents.mockResolvedValue({ data: inv })
  calepinageApi.calepinages.telechargerDocument.mockResolvedValue({ data: new Blob(['%PDF']) })
  return piece
}

function TemoinUrl() {
  return <p data-testid="temoin-url">{useLocation().search}</p>
}

function rendre() {
  const panneau = document.createElement('div')
  const pied = document.createElement('div')
  document.body.append(panneau, pied)
  const coque = { noeuds: { surCarte: null, panneau, pied }, prendrePied: () => () => {} }
  render(
    <MemoryRouter initialEntries={['/calepinage/5?onglet=schema']}>
      <Routes>
        <Route path="/calepinage/:id" element={(
          <ContexteCoque.Provider value={coque}>
            <EtapeSchema calepinageId={5} />
            <TemoinUrl />
          </ContexteCoque.Provider>
        )} />
      </Routes>
    </MemoryRouter>,
  )
  return { panneau, pied }
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); document.body.innerHTML = '' })

describe('EtapeSchema — sous-écran « Schéma électrique » (ACAL1301)', () => {
  // Chemin du DOCUMENT : l'échantillon `calepinage_sld.json` porte sa 7e clé `schema_electrique` (2 chaînes de 12 panneaux de
  // 550 Wc sur les entrées 1 et 2, onduleur de 8 kW à 2 entrées, aucun coffret DC, sections nulles, terre tracée).
  it('document servi : schéma EN BLOCS lu sur le document, légende, cartouche, note bleue, deux téléchargements', async () => {
    servir()
    const { panneau, pied } = rendre()
    const blocs = await screen.findByTestId('csch-blocs')
    await waitFor(() => expect(blocs).toHaveTextContent('Chaîne 1 · 12 panneaux'))
    for (const texte of ['Côté panneaux · courant continu', 'Chaîne 2 · 12 panneaux', '12 × 550 Wc', 'Onduleur', '8 kW',
      '2 entrées : 1 et 2', 'Coffret côté réseau', 'Disjoncteur', 'Côté réseau · courant alternatif', 'Compteur ONEE']) {
      expect(blocs).toHaveTextContent(texte)
    }
    // Rien que le document ne sert pas : pas de coffret DC (`coffret_dc: null`), aucune section (« mm² »), pas de batterie.
    expect(blocs).not.toHaveTextContent('Coffret côté panneaux')
    expect(blocs.textContent).not.toMatch(/mm²/)
    expect(screen.queryByTestId('csch-bloc-batterie')).toBeNull()
    expect(screen.getByRole('button', { name: 'Zoomer' })).toBeTruthy()
    const legende = within(panneau).getByTestId('cal-schema-legende')
    expect([...legende.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Chaîne 1 · entrée 1', 'Chaîne 2 · entrée 2', 'Côté réseau (courant alternatif)', 'Liaison à la terre'])
    expect(legende.querySelector('li span').style.background).toBe('rgb(36, 130, 214)')
    expect(await within(panneau).findByTestId('cal-schema-cartouche')).toHaveTextContent('Projet')
    expect(within(pied).getByRole('button', { name: 'Télécharger (PDF)' })).toBeTruthy()
    expect(within(pied).getByRole('button', { name: 'DXF' })).toBeTruthy()
  })

  it('ANCIEN chemin (réponse sans `schema_electrique`) : schéma EN BLOCS au centre avec zoom, légende du dessin et cartouche SERVIS, note bleue, deux téléchargements', async () => {
    servir({ document: false })
    const { panneau, pied } = rendre()
    // F3 — le dessin de la maquette, composé depuis les données servies (blocs + chaînes + tronçons).
    const blocs = await screen.findByTestId('csch-blocs')
    await waitFor(() => expect(blocs).toHaveTextContent('Chaîne 1 · 2 panneaux'))
    for (const texte of ['Côté panneaux · courant continu', 'Coffret côté panneaux', 'Onduleur', '10 kW',
      'Coffret côté réseau', 'Disjoncteur', 'Côté réseau · courant alternatif', 'entrée 2 · 6 mm²']) {
      expect(blocs).toHaveTextContent(texte)
    }
    expect(screen.getByRole('button', { name: 'Zoomer' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Dézoomer' })).toBeTruthy()
    // Phrase sous le dessin : chaînes et câble DC SERVIS (2 chaînes de 2 modules, 18,4 + 12,0 m mesurés).
    await waitFor(() => expect(screen.getByText(
      'Dessiné tout seul à partir du raccordement : 2 chaînes de 2 panneaux, 30 m de câble côté panneaux au total.',
    )).toBeTruthy())
    // Légende = ce que le dessin en blocs emploie (couleurs de chaîne servies comprises), dans l'ordre de la maquette.
    const legende = within(panneau).getByTestId('cal-schema-legende')
    expect([...legende.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Chaîne 1 · entrée 1', 'Chaîne 2 · entrée 2', 'Côté réseau (courant alternatif)', 'Liaison à la terre',
      'mm²Section du câble, puis sa longueur'])
    expect(legende.querySelector('li span').style.background).toBe('rgb(30, 144, 255)')
    const cartouche = await within(panneau).findByTestId('cal-schema-cartouche')
    for (const libelle of ['Projet', 'Date', 'Version', 'Auteur']) expect(cartouche).toHaveTextContent(libelle)
    expect(cartouche).toHaveTextContent('Toiture — bâtiment principal — Casablanca')
    expect(cartouche).toHaveTextContent("Utilisateur d'essai")
    // Un clic sur un élément ouvre vraiment sa section : la 2e phrase de la maquette est rendue.
    expect(panneau).toHaveTextContent(
      'Le schéma se redessine quand le raccordement change. Cliquez sur un élément pour voir d’où vient sa valeur.')
    expect(within(pied).getByRole('button', { name: 'Télécharger (PDF)' })).toBeTruthy()
    expect(within(pied).getByRole('button', { name: 'DXF' })).toBeTruthy()
  })

  it('ACAL1831 — « Télécharger (PDF) » est le bouton d’action v2 et « DXF » a la même taille ; la carte du schéma est à ses rayons et à son quadrillage', async () => {
    servir()
    const { pied } = rendre()
    await screen.findByTestId('csch-blocs')
    const pdf = within(pied).getByRole('button', { name: 'Télécharger (PDF)' })
    const dxf = within(pied).getByRole('button', { name: 'DXF' })
    expect(pdf).toHaveClass('cal-bouton-or', 'cal-bouton-or-plein') // la classe de l'action suivante (52 px, rayon 14, 700)
    expect(dxf).toHaveClass('csch-dxf')
    // La feuille réelle est chargée dans le DOM de test : les valeurs déclarées pour le bouton secondaire et la carte.
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
    try {
      expect(getComputedStyle(dxf).height).toBe('52px')
      // ACAL1831 — marge de côté de la maquette v2 (20 px) : « Télécharger (PDF) » garde ses 262 px sur 340.
      expect(getComputedStyle(dxf).paddingLeft).toBe('20px')
      expect(getComputedStyle(dxf).fontWeight).toBe('600') // lot 40 — `Schema.dc.html` l. 254 : 600 15px
      // lot 40 (point 7) — les sections du panneau (légende, câbles, cartouche, note) à 18 px l'une de l'autre
      const sections = document.querySelector('[data-testid="csch-panneau"]')
      expect(sections).toBeTruthy()
      expect(getComputedStyle(sections).gap).toBe('18px')
      expect(getComputedStyle(sections).flexDirection).toBe('column')

      expect(getComputedStyle(dxf).borderRadius).toBe('var(--cal-rayon-pile)')
      const planche = document.querySelector('.csch-planche')
      expect(getComputedStyle(planche).borderRadius).toBe('var(--cal-rayon-carte)')
      expect(getComputedStyle(planche).boxShadow).toBe('var(--cal-ombre-posee)')
      expect(getComputedStyle(document.querySelector('.csch-titres h2')).fontSize).toBe('1.125rem')
      // Quadrillage du fond de la vue (schéma détaillé) ; en blocs, il est porté par les bandes (cas suivant).
      expect(getComputedStyle(document.querySelector('.csch-vue')).backgroundSize).toBe('22px 22px')
    } finally {
      style.remove()
    }
  })

  // Lot 48 — écarts (1) et (4) chiffrés, jetons résolus : `Schema.dc.html` l. 73 (carte rayon 22) et l. 250 (« Télécharger
  // (PDF) » 52 px, rayon 14, 700, 15 px). La largeur 262 × 52 et la carte 916 × 796 se mesurent à l'écran (1440 × 900).
  it('ACAL1831 — « Télécharger (PDF) » à 52 px, rayon 14, graisse 700, 15 px ; la carte du schéma au rayon 22', async () => {
    servir()
    const { pied } = rendre()
    await screen.findByTestId('csch-blocs')
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '53-etape-electrique.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    const racine = document.createElement('div')
    racine.className = 'cal-coque'
    document.body.appendChild(racine)
    racine.appendChild(pied) // le pied vit dans la coque, comme à l'écran
    const jeton = (valeur) => {
      const m = /^var\((--[\w-]+)\)$/.exec(valeur)
      return m ? getComputedStyle(racine).getPropertyValue(m[1]).trim() : valeur
    }
    try {
      const pdf = within(pied).getByRole('button', { name: 'Télécharger (PDF)' })
      expect(getComputedStyle(pdf).height).toBe('52px')
      expect(jeton(getComputedStyle(pdf).borderRadius)).toBe('14px')
      expect(getComputedStyle(pdf).fontWeight).toBe('700')
      expect(getComputedStyle(pdf).fontSize).toBe('0.9375rem')
      expect(jeton(getComputedStyle(document.querySelector('.csch-planche')).borderRadius)).toBe('22px')
    } finally {
      style.remove()
      racine.remove()
    }
  })

  // Lot 43 — cotes restantes de `Schema.dc.html` relevées pièce par pièce (l. 122-131, 147-165) et l'ordre des polices.
  it('ACAL1831 — polices v2 (Archivo pour titres et chiffres, Hanken pour le texte), boîtes à leurs rayons, étiquettes de câble en deux graisses', async () => {
    servir({ document: false }) // ancien chemin : les sections DC (6 mm²) et AC (10 mm²) sont servies par les tronçons
    rendre()
    await waitFor(() => expect(screen.getByTestId('csch-blocs')).toHaveTextContent('entrée 1 · 6 mm²'))
    const blocs = screen.getByTestId('csch-blocs')
    // l. 128 : « entrée A » en 600, la suite « · 6 mm² » en 500 couleur texte-2 — même texte lu, deux graisses.
    const entree = [...blocs.querySelectorAll('text.csch-etiquette')].find((t) => t.textContent === 'entrée 1 · 6 mm²')
    expect(entree.querySelector('tspan.csch-etiquette-suite').textContent).toBe(' · 6 mm²')
    // l. 122-123 : le signe du courant devant le libellé de bande (« = » continu, « ~ » alternatif).
    expect([...blocs.querySelectorAll('text.csch-bande-signe')].map((t) => t.textContent)).toEqual(['=', '~'])
    // l. 147-160 : coffrets rayon 16, organes rayon 11, onduleur rayon 18 ; titre du coffret en Archivo.
    const onduleur = screen.getByTestId('csch-bloc-onduleur')
    expect(onduleur.querySelector('rect.csch-boite')).toHaveClass('csch-boite-onduleur')
    expect(onduleur.querySelector('rect.csch-boite').getAttribute('rx')).toBe('18')
    const coffret = screen.getByTestId('csch-bloc-coffret_ac')
    expect(coffret.querySelector('rect.csch-boite').getAttribute('rx')).toBe('16')
    expect(coffret.querySelector('rect.csch-organe').getAttribute('rx')).toBe('11')
    expect(coffret.querySelector('text')).toHaveClass('csch-titre-boite')
    // l. 163-165 : la puissance en grand chiffre, son unité à part ; la pastille h 26 rayon 13.
    const puissance = onduleur.querySelector('text.csch-onduleur-puissance')
    expect(puissance.textContent).toBe('10 kW')
    expect(puissance.querySelector('tspan.csch-onduleur-unite').textContent).toBe(' kW')
    expect(onduleur.querySelector('rect.csch-pilule').getAttribute('height')).toBe('26')
    expect(onduleur.querySelector('rect.csch-pilule').getAttribute('rx')).toBe('13')
    // Les feuilles réelles : la pile de chaque police commence par la famille de la maquette.
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '53-etape-electrique.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    const racine = document.createElement('div')
    racine.className = 'cal-coque'
    document.body.appendChild(racine)
    // `var(--x, repli)` résolu sur la racine du module, jeton imbriqué compris
    // (jsdom ne résout pas `var()` lui-même).
    const resoudre = (valeur) => {
      const m = /^var\((--[\w-]+)/.exec(valeur)
      return m ? resoudre(getComputedStyle(racine).getPropertyValue(m[1]).trim()) : valeur
    }
    const pile = (el) => resoudre(getComputedStyle(el).fontFamily)
    try {
      expect(getComputedStyle(racine).getPropertyValue('--cal-police-texte').trim()).toMatch(/^["']Hanken Grotesk["']/)
      expect(pile(document.querySelector('.csch-titres h2'))).toMatch(/^["']Archivo["']/)
      expect(pile(blocs.querySelector('text.csch-t14'))).toMatch(/^["']Hanken Grotesk["']/)
      expect(pile(coffret.querySelector('text.csch-titre-boite'))).toMatch(/^["']Archivo["']/)
      expect(pile(puissance)).toMatch(/^["']Archivo["']/)
      expect(getComputedStyle(puissance).fontSize).toBe('30px')
      expect(getComputedStyle(puissance).fontWeight).toBe('700')
    } finally {
      style.remove()
      racine.remove()
    }
  })

  // Lot 47 — écart (3) de la ligne : plus de trait noir de 2 px. `Schema.dc.html` mesuré en Chromium à 1440 × 900 :
  // coffrets, compteur et réseau filet 1 px rgba(12,19,53,.14), ombre 0 8 24 .08 + 0 1 2 .06 ; onduleur 0 12 30 .10 + 0 1 2 .06.
  it('ACAL1831 — boîtes du schéma : filet de 1 px à 14 % et ombres douces de la maquette, plus de trait noir de 2 px', async () => {
    servir({ document: false })
    rendre()
    await waitFor(() => expect(screen.getByTestId('csch-blocs')).toHaveTextContent('Coffret côté réseau'))
    const coffret = screen.getByTestId('csch-bloc-coffret_ac').querySelector('rect.csch-boite')
    const onduleur = screen.getByTestId('csch-bloc-onduleur').querySelector('rect.csch-boite')
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '53-etape-electrique.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    const racine = document.createElement('div')
    racine.className = 'cal-coque'
    document.body.appendChild(racine)
    const jeton = (valeur) => {
      const m = /^var\((--[\w-]+)\)$/.exec(valeur)
      return m ? getComputedStyle(racine).getPropertyValue(m[1]).trim() : valeur
    }
    const ombre = (y, flou, part) => `drop-shadow(0 ${y}px ${flou}px color-mix(in oklch, var(--cal-texte-1) ${part}%, transparent))`
    try {
      for (const boite of [coffret, onduleur]) {
        expect(jeton(getComputedStyle(boite).stroke).replace(/\s+/g, '')).toBe('rgba(12,19,53,0.14)')
        expect(getComputedStyle(boite).strokeWidth).toBe('1')
      }
      expect(getComputedStyle(coffret).filter.replace(/\s+/g, ' ')).toBe(`${ombre(8, 24, 8)} ${ombre(1, 2, 6)}`)
      expect(getComputedStyle(onduleur).filter.replace(/\s+/g, ' ')).toBe(`${ombre(12, 30, 10)} ${ombre(1, 2, 6)}`)
    } finally {
      style.remove()
      racine.remove()
    }
  })

  // Lot 41 — cotes restantes de `Schema.dc.html` (l. 85-92 : bandes quadrillées ; l. 197-199 : coche du pied ; l. 244 : « i »).
  it('ACAL1831 — chaque bande porte le quadrillage de la maquette (motif de 16 px), sous ses blocs', async () => {
    servir()
    rendre()
    await waitFor(() => expect(screen.getByTestId('csch-blocs')).toHaveTextContent('Chaîne 1 · 12 panneaux'))
    const blocs = screen.getByTestId('csch-blocs') // relu : le dessin est remonté quand le résultat arrive
    const bandes = blocs.querySelectorAll('rect.csch-bande')
    expect(bandes.length).toBe(2)
    const quadrilles = blocs.querySelectorAll('rect.csch-bande-quadrillage')
    expect(quadrilles.length).toBe(bandes.length)
    const motif = blocs.querySelector('pattern.csch-quadrillage')
    expect(motif.getAttribute('width')).toBe('16')
    expect(motif.getAttribute('height')).toBe('16')
    expect(quadrilles[0].getAttribute('fill')).toBe(`url(#${motif.id})`)
  })

  it('ACAL1831 — la phrase sous le dessin commence par la coche de la maquette', async () => {
    servir({ document: false })
    rendre()
    const note = await waitFor(() => {
      const n = document.querySelector('.csch-note')
      expect(n).toBeTruthy()
      return n
    })
    expect(note.querySelector('svg path').getAttribute('d')).toBe('M20 6L9 17l-5-5')
  })

  it('ACAL1831 — la note bleue porte le picto « i » de la maquette (point en haut)', async () => {
    servir()
    const { panneau } = rendre()
    await screen.findByTestId('csch-blocs')
    expect(panneau.querySelector('.csch-info svg path').getAttribute('d')).toBe('M12 11v5M12 7.5v.5')
  })

  it('« Schéma détaillé » montre le SVG SERVI (celui du PDF / DXF) et sa propre légende ; rien n’est retiré', async () => {
    servir()
    const { panneau } = rendre()
    await screen.findByTestId('csch-blocs')
    fireEvent.click(screen.getByRole('button', { name: 'Schéma détaillé' }))
    expect(screen.getByTestId('csch-svg')).toHaveTextContent('Champ PV')
    expect(screen.queryByTestId('csch-blocs')).toBeNull()
    const legende = within(panneau).getByTestId('cal-schema-legende')
    expect(legende).toHaveTextContent('Liaison entre deux organes')
    expect(legende).toHaveTextContent('Liaison à la terre')
    // Aucun « mm² » dans ce SVG-là : la légende n'en invente pas.
    expect(legende).not.toHaveTextContent('Section du câble')
    expect(panneau).not.toHaveTextContent('Cliquez sur un élément')
    fireEvent.click(screen.getByRole('button', { name: 'Schéma en blocs' }))
    expect(screen.getByTestId('csch-blocs')).toBeTruthy()
  })

  it('un clic sur un bloc ouvre la section de l’étape Électrique où SA valeur se règle', async () => {
    servir()
    rendre()
    await screen.findByTestId('csch-blocs')
    fireEvent.click(await screen.findByTestId('csch-bloc-onduleur'))
    const url = () => new URLSearchParams(screen.getByTestId('temoin-url').textContent)
    expect(url().get('onglet')).toBe('materiel-electrique')
    expect(url().get('champ')).toBeNull()
  })

  it('document sans panneau ni chaîne (et table d\'affectation vide) : le schéma détaillé du serveur reste affiché', async () => {
    servir()
    const s = sld()
    s.schema_electrique.panneaux.nombre = 0
    s.schema_electrique.chaines = []
    s.schema_electrique.chaines_reparties = false
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: s })
    const vide = contrat('calepinage_resultat')
    vide.electrique.affectation = []
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: vide })
    rendre()
    await waitFor(() => expect(screen.getByTestId('csch-svg')).toHaveTextContent('Champ PV'))
    expect(screen.queryByTestId('csch-blocs')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Schéma détaillé' })).toBeNull()
  })

  it('ANCIEN chemin : sans chaîne servie, le schéma détaillé du serveur reste affiché (aucun bloc inventé)', async () => {
    servir({ document: false })
    const vide = contrat('calepinage_resultat')
    vide.electrique.affectation = []
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: vide })
    rendre()
    await waitFor(() => expect(screen.getByTestId('csch-svg')).toHaveTextContent('Champ PV'))
    expect(screen.queryByTestId('csch-blocs')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Schéma détaillé' })).toBeNull()
  })

  it('ACAL1508 — « Télécharger (PDF) » et « DXF » livrent le schéma unifilaire dessiné, jamais le plan de câblage', async () => {
    servir()
    calepinageApi.calepinages.sldPdf.mockResolvedValue({ data: new Blob(['%PDF']) })
    calepinageApi.calepinages.sldDxf.mockResolvedValue({ data: new Blob(['0']) })
    const { pied } = rendre()
    const pdf = await within(pied).findByRole('button', { name: 'Télécharger (PDF)' })
    await waitFor(() => expect(pdf).not.toBeDisabled())
    fireEvent.click(pdf)
    await waitFor(() => expect(calepinageApi.calepinages.sldPdf).toHaveBeenCalledWith(5, OPTIONS_TELECHARGEMENT))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'calepinage-1-schema-unifilaire.pdf'))
    const dxf = within(pied).getByRole('button', { name: 'DXF' })
    await waitFor(() => expect(dxf).not.toBeDisabled())
    fireEvent.click(dxf)
    await waitFor(() => expect(calepinageApi.calepinages.sldDxf).toHaveBeenCalledWith(5, OPTIONS_TELECHARGEMENT))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'calepinage-1-schema-unifilaire.dxf'))
    // La pièce « plan de câblage » de l'inventaire n'est plus lue par ce pied.
    expect(calepinageApi.calepinages.telechargerDocument).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.documents).not.toHaveBeenCalled()
  })

  it('ACAL1028 — schéma non dessinable (svg null) : ni PDF ni DXF (absents, pas grisés), le motif du serveur reste affiché', async () => {
    servir()
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: {
      ...sld(), svg: null, blocs: [], schema_electrique: null, manquantes: ['onduleur : aucune fiche onduleur n’est désignée.'] } })
    const { pied } = rendre()
    await screen.findByText(/aucune fiche onduleur/)
    expect(within(pied).queryByRole('button', { name: 'Télécharger (PDF)' })).toBeNull()
    expect(within(pied).queryByRole('button', { name: 'DXF' })).toBeNull()
  })

  it('un refus du serveur sur le PDF est dit mot pour mot, sous les boutons', async () => {
    servir()
    const refus = new Blob([JSON.stringify({ onduleur: 'Le schéma unifilaire n’est pas exportable : fiche muette.' })])
    calepinageApi.calepinages.sldPdf.mockRejectedValueOnce({ response: { status: 409, data: refus } })
    const { pied } = rendre()
    const pdf = await within(pied).findByRole('button', { name: 'Télécharger (PDF)' })
    await waitFor(() => expect(pdf).not.toBeDisabled())
    fireEvent.click(pdf)
    expect(await within(pied).findByText(/n’est pas exportable : fiche muette/)).toBeTruthy()
  })

  it('un délai dépassé dit quoi faire, avec le texte des documents', async () => {
    servir()
    calepinageApi.calepinages.sldPdf.mockRejectedValueOnce({ code: 'ECONNABORTED' })
    const { pied } = rendre()
    const pdf = await within(pied).findByRole('button', { name: 'Télécharger (PDF)' })
    await waitFor(() => expect(pdf).not.toBeDisabled())
    fireEvent.click(pdf)
    expect(await within(pied).findByText(/n'a pas fini de préparer ce document/)).toBeTruthy()
  })

  it('aucun panneau posé (lot 22, reprise 5ba094734) : « Schéma pas encore disponible », jamais « non conforme », et le lien ouvre l’étape Panneaux', async () => {
    servir()
    const motif = 'Aucun panneau n\'est posé : posez les panneaux à l\'étape Panneaux, le schéma se dessinera ensuite.'
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: {
      ...sld(), svg: null, blocs: [], schema_electrique: null, bloquants: [motif], manquantes: [] } })
    rendre()
    expect(await screen.findByText('Schéma pas encore disponible')).toBeTruthy()
    expect(screen.getByText(motif)).toBeTruthy()
    expect(screen.queryByText(/non conforme/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Aller à l’étape Panneaux' }))
    expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet'))
      .toBe(premierOngletEtape('panneaux'))
  })

  it('« Raccordement » rouvre l’étape Électrique', async () => {
    servir()
    rendre()
    fireEvent.click(screen.getByRole('button', { name: 'Raccordement' }))
    expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet')).toBe('verdict-electrique')
  })

  // LOT 6 — le serveur sert le document `schema_electrique` (7e clé) : le dessin le lit, batterie comprise.
  it('document schema_electrique servi : quatre chaînes en quatre couleurs, la batterie et sa ligne de légende', async () => {
    servir()
    const options = exempleContrat('ventes', 'schema_electrique').schema_electrique.options
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: { ...sld(), schema_electrique: structuredClone(options.avec_batterie) } })
    const { panneau } = rendre()
    const blocs = await screen.findByTestId('csch-blocs')
    for (const texte of ['Chaîne 4 · 12 panneaux', 'Batterie', 'Dyness BX51100', '3 unités', '15,36 kWh au total', '51,2 V', 'Deye SUN-20K-SG05LP3']) {
      expect(blocs).toHaveTextContent(texte)
    }
    const lignes = [...within(panneau).getByTestId('cal-schema-legende').querySelectorAll('li')].map((li) => li.textContent)
    expect(lignes.slice(0, 4)).toEqual(['Chaîne 1 · entrée 1', 'Chaîne 2 · entrée 1', 'Chaîne 3 · entrée 2', 'Chaîne 4 · entrée 2'])
    expect(lignes).toContain('Liaison batterie')
    // Clic sur la batterie : l'onglet Matériel électrique (où elle se règle) s'ouvre.
    fireEvent.click(screen.getByTestId('csch-bloc-batterie'))
    expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet')).toBe('materiel-electrique')
  })

  it('document servi : le libellé édité du schéma (edition.libelles) est celui qui s\'affiche', async () => {
    servir()
    const options = exempleContrat('ventes', 'schema_electrique').schema_electrique.options
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: {
      ...sld(), schema_electrique: structuredClone(options.avec_batterie), edition: { libelles: { parafoudre_dc: 'Foudre toit' }, reperes: {} } } })
    rendre()
    const blocs = await screen.findByTestId('csch-blocs')
    await waitFor(() => expect(blocs).toHaveTextContent('Foudre toit'))
  })

  it('document sans batterie : aucune carte batterie', async () => {
    servir()
    const options = exempleContrat('ventes', 'schema_electrique').schema_electrique.options
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: { ...sld(), schema_electrique: structuredClone(options.sans_batterie) } })
    rendre()
    const blocs = await screen.findByTestId('csch-blocs')
    await waitFor(() => expect(blocs).toHaveTextContent('Chaîne 2 · 17 panneaux'))
    expect(screen.queryByTestId('csch-bloc-batterie')).toBeNull()
  })

  // ACAL1806 (Q2) — la maquette dit à quoi sert chaque organe ; son calibre servi reste au survol et dans le schéma détaillé.
  it('ACAL1806 — coffrets : le rôle de l’organe comme la maquette, le calibre servi au survol', async () => {
    servir()
    const options = exempleContrat('ventes', 'schema_electrique').schema_electrique.options
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: { ...sld(), schema_electrique: structuredClone(options.sans_batterie) } })
    rendre()
    const blocs = await screen.findByTestId('csch-blocs')
    const ecrits = [...blocs.querySelectorAll('text')].map((n) => n.textContent)
    for (const mot of ['protège de la foudre', 'coupe les panneaux', 'calibre : note de calcul']) expect(ecrits.join(' ')).toContain(mot)
    expect(ecrits.join(' ')).not.toMatch(/kA|1000 V DC/)
    expect([...blocs.querySelectorAll('title')].map((n) => n.textContent)).toContain('Sectionneur : 1000 V DC · 32 A')
  })

  // ACAL1831 — sections et longueurs de câble (mm² · m) : `schema_electrique.liaisons` les sert par côté (null quand aucun
  // cheminement n'est tracé, `core/electrique/schema_electrique.py::_liaison`). Servies : écrites ; absentes : dit en clair.
  it('ACAL1831 — liaisons non servies : le panneau dit que sections et longueurs ne sont pas calculées et ouvre « Cheminement & câbles »', async () => {
    servir()
    const s = sld()
    s.schema_electrique.calibres_masques = false // norme choisie : seul le cheminement manque
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: s })
    const { panneau } = rendre()
    const cables = await within(panneau).findByTestId('csch-cables')
    expect(cables).toHaveTextContent('Sections et longueurs de câble : non calculées')
    expect(cables).not.toHaveTextContent('norme')
    expect(cables).toHaveTextContent('Cheminement & câbles')
    expect(cables.textContent).not.toMatch(/\d\s*mm²|\d\s*m\b/)
    fireEvent.click(within(cables).getByRole('button', { name: /Tracer les liaisons/ }))
    expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet')).toBe('cheminement-cables')
  })

  // Reprise B1 — sans norme électrique choisie, le serveur masque les calibres (`calibres_masques`) même si des liaisons sont
  // tracées : la cause est la norme, pas le cheminement ; le lien mène au champ « Norme électrique » des réglages.
  it('ACAL1831 — norme électrique non choisie (calibres masqués) : la phrase le dit et le lien mène au champ Norme des réglages', async () => {
    servir()
    const s = sld()
    s.schema_electrique.calibres_masques = true
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: s })
    const { panneau } = rendre()
    const cables = await within(panneau).findByTestId('csch-cables')
    expect(cables).toHaveTextContent('norme électrique')
    expect(cables).toHaveTextContent('non choisie')
    expect(cables).not.toHaveTextContent('Tracer les liaisons')
    expect(within(cables).queryByRole('button', { name: /Tracer les liaisons/ })).toBeNull()
    const lien = within(cables).getByRole('link', { name: /Choisir la norme électrique/ })
    expect(lien.getAttribute('href')).toBe('/calepinage/reglages#norme')
  })

  it('ACAL1831 — liaisons servies : section et longueur écrites par côté, la part absente dite « non calculée »', async () => {
    servir()
    const s = sld()
    s.schema_electrique.calibres_masques = false
    s.schema_electrique.liaisons = { dc: { section_mm2: 6, longueur_m: 18.5 }, ac: { section_mm2: 10, longueur_m: null } }
    calepinageApi.calepinages.schemaUnifilaire.mockResolvedValue({ data: s })
    const { panneau } = rendre()
    const cables = await within(panneau).findByTestId('csch-cables')
    const lignes = [...cables.querySelectorAll('li')].map((li) => li.textContent)
    expect(lignes).toEqual([
      'Côté panneaux (courant continu)6 mm² · 18,5 m',
      'Côté réseau (courant alternatif)10 mm² · longueur non calculée',
    ])
    expect(cables).not.toHaveTextContent('Sections et longueurs de câble : non calculées')
  })

  it('ACAL1831 — ANCIEN chemin (sans document) : aucune ligne de câbles inventée', async () => {
    servir({ document: false })
    const { panneau } = rendre()
    await screen.findByTestId('csch-ecran')
    await within(panneau).findByTestId('cal-schema-cartouche')
    expect(within(panneau).queryByTestId('csch-cables')).toBeNull()
  })
})

/* ACAL2086 — l'étape Résultats (module voisin : `EtapeResultats.test.jsx` dépasse 2 000 lignes) garde sa relecture
   « Simulation en cours… » AU-DELÀ de 60 s (13 relectures et plus à 5 s d'intervalle) puis rend le résultat. */
describe('Étape Résultats — simulation longue (ACAL2086)', () => {
  it('toujours « en cours » après plus de 12 relectures : la relecture continue, puis le résultat paraît', async () => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    const vide = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'))
    const enCours = { ...vide, simulation_automatique: { ...vide.simulation_automatique, en_cours: true, job_id: 7 } }
    const complet = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    const lecture = calepinageApi.calepinages.resultat
    for (let i = 0; i < 15; i += 1) lecture.mockResolvedValueOnce({ data: enCours })
    lecture.mockResolvedValue({ data: complet })
    render(<MemoryRouter><EtapeResultats calepinageId={1} intervalleMs={5} /></MemoryRouter>)
    expect(await screen.findByText('Simulation en cours…')).toBeInTheDocument()
    expect(await screen.findByTestId('cal-resultats-tuiles', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText('Simulation en cours…')).toBeNull()
    expect(lecture.mock.calls.length).toBeGreaterThanOrEqual(16)
  })
})

/* ACAL1956 — au chemin livré `conception`, le devis envoyé est nommé par un lien dont l'adresse est celle du devis
   (module voisin : `EtapeResultats.test.jsx` dépasse 2 000 lignes). */
describe('Étape Résultats — lien vers le devis envoyé (ACAL1956)', () => {
  it('devis envoyé différent : le lien nomme le devis et mène à sa page', async () => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    const servi = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'))
    const bloc = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception'))
    const ligne = exempleContrat('ventes', 'conception_lead', 'exemple').ecart_devis[0]
    bloc.devis_envoye.ecart_devis = [ligne, { ...ligne, valeur: 'production_annuelle', devis: 6047, conception: 8198 }]
    servi.conception = bloc
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi })
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    const lien = await screen.findByRole('link', { name: bloc.devis_envoye.reference })
    expect(lien).toHaveAttribute('href', `/ventes/devis/${bloc.devis_envoye.devis}`)
  })
})

/* ACAL2015 (D-ACAL-86 « un seul chiffre par valeur, le plus réaliste ») — module voisin : `EtapeResultats.test.jsx` dépasse
   2 000 lignes. Brouillon lié (et sans devis) à la taille de la pose, simulation à jour : la production de la conception n'est
   pas redite à côté de la simulation ; seul un devis ENVOYÉ garde, nommée, sa ligne « Le devis annonce » (D-ACAL-275, ACAL1638 :
   elle dit ce que le document imprime). Les phrases sans chiffre (désignations, devis lié
   qui ne porte pas la pose) restent. */
describe('Étape Résultats — une seule production annuelle, brouillon lié ou sans devis (ACAL2015)', () => {
  const resultat = ({ devisLie = true } = {}) => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    const conception = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception'))
    d.conception = { ...conception, devis_envoye: null, ...(devisLie ? {} : { devis_lie: null }) }
    d.electrique.onduleurs[0].reference = 'Onduleur hybride Deye 5kW Monophasé' // lot 90 (B68) — celui que la phrase cite
    if (devisLie) {
      d.ecart_devis = { devis: 412, reference: 'DEV-202610-0042', production_devis_kwh: 12600, p50_calepinage_kwh: 13000, ecart_pct: 3.2, mention: '' }
    }
    return d
  }
  // Les productions annuelles SERVIES dont le chiffre est rendu dans le corps de l'écran.
  const productionsRendues = (d) => {
    const texte = document.body.textContent
    const servies = [d.production.total.p50_kwh, d.conception.production_annuelle_kwh, d.ecart_devis?.production_devis_kwh]
    return servies.filter((n) => typeof n === 'number'
      && new RegExp(`(?<![\\d\\s])\\s?${formatNumber(n, { decimals: 0 }).replace(/\s/g, '\\s')}\\s?kWh`).test(texte))
  }
  const ouvrir = async (d) => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    await screen.findByTestId('cal-resultats-tuiles')
  }

  it.each([['brouillon lié', true], ['sans devis', false]])('%s, même taille : la production de la conception n’est pas redite ; un devis lié garde sa ligne « Le devis annonce »', async (_nom, devisLie) => {
    const d = resultat({ devisLie })
    expect(d.conception.puissance_kwc).toBe(d.pose.kwc)
    await ouvrir(d)
    // D-ACAL-275 — brouillon lié (devis non envoyé) ou sans devis : UN seul chiffre, la simulation ; « Le devis annonce »
    // ne revient qu'une fois le devis ENVOYÉ (ACAL1638, couvert par `EtapeResultats.test.jsx`).
    expect(productionsRendues(d)).toEqual([d.production.total.p50_kwh])
    expect(document.body).not.toHaveTextContent(/Le devis (\S+ )?annonce/)
    expect(document.querySelector('[data-tuile="heros"]')).toHaveTextContent('Production la première année')
    // Les phrases de la conception sans chiffre restent dites.
    expect(document.body).toHaveTextContent(d.conception.designations[0])
    if (devisLie) expect(document.querySelector('[data-zone="devis-lie-pose"]')).toHaveTextContent('ne porte pas votre pose')
  })

  it('R104-7 — l’écart servi du devis lié est dit tel quel ; le geste n’est proposé que sur un brouillon à revoir', async () => {
    const lie = exempleContrat('calepinage', 'calepinage_resultat', 'r104_7_devis_lie')
    const ligne = async (devisLie) => {
      const d = resultat()
      d.conception.devis_lie = devisLie
      await ouvrir(d)
      const texte = document.querySelector('[data-zone="devis-lie-pose"]')?.textContent ?? ''
      cleanup()
      return texte.replace(/\s/g, ' ')
    }
    const brouillon = await ligne(lie)
    expect(brouillon).toContain(`Le devis lié ${lie.reference} : ${lie.ecart}`.replace(/\s/g, ' '))
    expect(brouillon).toContain('« Resynchroniser le devis »')
    expect(brouillon).not.toContain('ne porte pas votre pose')
    const envoye = await ligne({ ...lie, statut: 'envoye', a_jour: true })
    expect(envoye).toContain('9 229 MAD par an au devis')
    expect(envoye).not.toContain('Resynchroniser')
  })

  // D-ACAL-275 — « jamais pour un brouillon lié » ne dépend ni de la taille ni de la complétude : la conception d'une AUTRE
  // taille, ou un résultat incomplet (plafond « au plus »), ne font pas revenir « Le devis annonce » d'un brouillon.
  it.each([['autre taille', false], ['résultat incomplet', true]])('D-ACAL-275 — brouillon lié, %s : toujours aucun « Le devis annonce »', async (_nom, incomplet) => {
    const d = resultat({ devisLie: true })
    expect(d.conception.devis_lie.statut).toBe('brouillon')
    if (incomplet) {
      const borne = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute')
      Object.assign(d, structuredClone({ production: borne.production, simulation: borne.simulation, cascade: borne.cascade }))
    } else d.pose = { ...d.pose, kwc: d.pose.kwc + 2 }
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    await screen.findByTestId(incomplet ? 'acal700-incomplet' : 'cal-resultats-tuiles')
    expect(document.body).not.toHaveTextContent(/Le devis (\S+ )?annonce/)
    expect(screen.queryByTestId('acal1638-devis-annonce')).toBeNull()
  })
})

/* ACAL1630 (D-ACAL-260 : en Guidé, UN seul bloc « Ce que ce résultat suppose », l'Expert garde le détail) — module voisin :
   `EtapeResultats.test.jsx` dépasse 2 000 lignes. Le cas du calepinage 2029 : les DEUX replis servis par le contrat
   (`exemple_vide.suppose` : longueur de chaîne de dossier 16 modules, allée 0,60 m) posés sur un résultat complet. */
describe('Étape Résultats guidée — les deux suppositions dans le bloc unique (ACAL1630)', () => {
  const ouvrir = async (d, id) => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    render(<MemoryRouter><EtapeResultats calepinageId={id} /></MemoryRouter>)
    return screen.findByTestId('cal-resultats-tuiles')
  }

  it('deux replis servis ⇒ chacun UNE fois à l’écran, dans le bloc unique sous la production, avec le lien vers son champ', async () => {
    const d = contrat('calepinage_resultat', 'exemple')
    d.suppose = contrat('calepinage_resultat', 'exemple_vide').suppose
    expect(d.suppose.map((s) => s.valeur)).toEqual([16, 0.6])
    const tuiles = await ouvrir(d, 21)
    const blocs = screen.getAllByTestId('cal-res-suppose')
    expect(blocs).toHaveLength(1)
    expect(within(blocs[0]).getAllByText('Ce que ce résultat suppose')).toHaveLength(1)
    expect(screen.queryByText('Ce qui est supposé')).toBeNull()
    expect(tuiles.compareDocumentPosition(blocs[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const repli of d.suppose) {
      // Jumeau « Ce qui manque encore » : une seule mention par supposition sur tout l'écran.
      const lignes = screen.getAllByTestId(`acal980-${repli.code}`)
      expect(lignes).toHaveLength(1)
      expect(blocs[0].contains(lignes[0])).toBe(true)
      expect(lignes[0]).toHaveTextContent(repli.libelle)
      expect(within(lignes[0]).getByRole('link', { name: repli.champ })).toBeInTheDocument()
    }
    expect(within(screen.getByTestId('acal980-longueur_chaine_dossier')).getByRole('link'))
      .toHaveAttribute('href', '/calepinage/21?onglet=fiches')
    expect(within(screen.getByTestId('acal980-allee_par_defaut')).getByRole('link'))
      .toHaveAttribute('href', '/calepinage/reglages/allees')
  })

  it('aucun repli servi ⇒ aucune ligne de supposition', async () => {
    const d = contrat('calepinage_resultat', 'exemple')
    d.suppose = []
    await ouvrir(d, 22)
    expect(screen.queryByTestId('acal980-suppose')).toBeNull()
  })

  it('ni supposition ni perte chiffrée ⇒ aucun bloc ni titre « Ce que ce résultat suppose » ; le détail reste ouvert au clic', async () => {
    const d = contrat('calepinage_resultat', 'exemple')
    d.suppose = []
    await ouvrir(d, 23)
    expect(screen.queryByTestId('cal-res-suppose')).toBeNull()
    expect(screen.queryByText('Ce que ce résultat suppose')).toBeNull()
    expect(screen.getByText('Détail des pertes et réglages')).toBeInTheDocument()
  })
})

/* ACAL1638 (D-ACAL-203 : dès qu'un devis est lié, la ligne dit ce que le document imprime) — module voisin :
   `EtapeResultats.test.jsx` dépasse 2 000 lignes. L'écart avec l'étude technique n'est dit que sur un résultat complet :
   un plafond « au plus » n'est pas un chiffre à comparer ; la ligne, elle, reste. Écart servi : `exemple_ecart_devis`. */
describe('Étape Résultats guidée — « Le devis annonce » dès qu’un devis est lié (ACAL1638)', () => {
  const ouvrir = async (d, id) => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    render(<MemoryRouter><EtapeResultats calepinageId={id} /></MemoryRouter>)
    return screen.findByTestId('acal1638-devis-annonce')
  }
  const ecart = () => contrat('calepinage_resultat', 'exemple_ecart_devis').ecart_devis

  it('résultat complet ⇒ le chiffre imprimé par le devis et l’écart servi avec l’étude technique', async () => {
    const d = contrat('calepinage_resultat', 'exemple')
    d.ecart_devis = ecart()
    const ligne = await ouvrir(d, 23)
    expect(ligne).toHaveTextContent(/^Le devis annonce : 12\s600 kWh\/an \(étude technique : \+3,2 %\)$/)
  })

  it('résultat incomplet ⇒ la ligne reste, avec le chiffre du devis et sans écart', async () => {
    const borne = contrat('calepinage_simulation', 'exemple_borne_haute')
    const d = contrat('calepinage_resultat', 'exemple')
    d.production = borne.production
    d.simulation = borne.simulation
    d.cascade = borne.cascade
    d.ecart_devis = ecart()
    const ligne = await ouvrir(d, 24)
    await screen.findByTestId('acal700-incomplet')
    expect(ligne).toHaveTextContent(/^Le devis annonce : 12\s600 kWh\/an$/)
  })
})

/* ACAL2077 (R87 D9) — la règle qui borne la hauteur de l'étape Résultats en Guidé (`flex: 1 0 auto`) visait
   `.cal-coque-plein > .cal-res` ; le vrai parent de `.cal-res` est `.cal-coque-ecran-hote` (`display: contents`) : elle ne
   s'appliquait jamais. Module voisin : `EtapeResultats.test.jsx` dépasse 2 000 lignes. La coque est rendue pour de vrai (Guidé,
   étape Résultats), la feuille réelle est chargée sous jsdom, et le sélecteur LU dans la feuille doit correspondre à l'élément rendu.
   Que l'axe des mois tienne dans 1440 × 900 reste à voir à l'écran. */
describe('Étape Résultats en Guidé — la règle de hauteur atteint l\u2019élément rendu (ACAL2077)', () => {
  // Le gros chunk paresseux de la coque se transforme ici, pas sous le délai du test (20 s dépassées sous charge).
  beforeAll(async () => { await import('../../panneauxAtelier') }, 240_000)

  it('le sélecteur de la feuille 54 qui donne `flex-grow: 1` à `.cal-res` correspond au `.cal-res` rendu par la coque', async () => {
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    calepinageApi.calepinages.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: contrat('calepinage_resultat') })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    render(coqueSurRoute(CoqueAtelier, 'production'))
    await screen.findByTestId('cal-resultats-tuiles', {}, { timeout: 20000 })
    const coque = screen.getByTestId('cal-coque')
    expect(coque).toHaveAttribute('data-expert', '0')
    const res = coque.querySelector('.cal-res')
    expect(res).not.toBeNull()
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/54-etape-resultats.css`, 'utf8')
    document.head.appendChild(style)
    try {
      const regles = Array.from(style.sheet.cssRules).filter((r) => r.selectorText && r.style?.flexGrow === '1'
        && r.selectorText.split(',').some((sel) => /\.cal-res$/.test(sel.trim())))
      expect(regles.length).toBe(1)
      expect(res.matches(regles[0].selectorText)).toBe(true)
    } finally { style.remove() }
  }, 30000)
})

/* ACAL1301 — atteignable : « Voir » de la carte Électrique écrit `?onglet=schema` ; la VRAIE coque monte alors l'écran
   Schéma (schéma en blocs au centre, légende et cartouche à droite), pas l'étape Électrique ni un autre panneau. */
describe('Coque guidée — l\u2019adresse ?onglet=schema monte l\u2019écran Schéma (ACAL1301)', () => {
  it('schéma en blocs servi, légende et cartouche dans le panneau de la coque', async () => {
    servir()
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    render(
      <MemoryRouter initialEntries={['/calepinage/1?onglet=schema']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: null }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    const blocs = await screen.findByTestId('csch-blocs', {}, { timeout: 20000 })
    expect(blocs).toHaveTextContent('Onduleur')
    expect(await screen.findByTestId('cal-schema-legende')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoomer' })).toBeTruthy()
  }, 30000)
})

/* ACAL1917 / ACAL1514 — « Combien de panneaux ? » de l'étape Panneaux : les DEUX cartes disent panneaux, kWc ET part de
   la consommation dès l'ouverture et après un rechargement, sans dépendre de la pose. La part de « Couvrir la facture »
   est `cible_factures.couverture_pct` (`cible-factures/`), celle de « Le plus de panneaux » `couverture/?kwc=<son kWc>` :
   la même fonction serveur, aucun prorata à l'écran ; omise, la carte dit le motif servi, sans chiffre. Rangé ici :
   `EtapePanneaux.test.jsx` dépasse 2 000 lignes. Réponses : les échantillons du contrat `calepinage_cible_factures`. */
describe('Étape Panneaux — la part de la consommation servie des deux cartes (ACAL1917)', () => {
  const cibleServie = (cle) => contrat('calepinage_cible_factures', cle)
  const couvertureServie = (cle, kwc = 11.6) => ({ ...contrat('calepinage_cible_factures', cle), kwc })
  function constructeur({ besoin = '5', lePlus = false, panneaux = '5 × 580 W', kwc = '2,90 kWc', cover = '—', tiennent = 20 } = {}) {
    const racine = document.createElement('div')
    racine.innerHTML = `<input id="rp9-need-input" value="${besoin}" ${lePlus ? 'data-le-plus="1"' : ''}>
      <p id="rp9-need-note" data-tiennent="${tiennent}">${besoin} posés — il reste de la place sur le toit, laissée libre.</p>
      <p id="rp9-reco-panels">${panneaux}</p><p id="rp9-reco-kwc">${kwc}</p><p id="rp9-reco-cover">${cover}</p>`
    document.body.appendChild(racine)
  }
  function ouvrir(reponseCible, reponseCouverture, resultat = null, modules = null) {
    const api = calepinageApi.calepinages
    api.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900 } } })
    api.cibleFactures.mockResolvedValue({ data: reponseCible })
    api.couverture.mockReturnValue(reponseCouverture)
    api.modulesDisponibles.mockResolvedValue({ data: modules })
    api.entreeElectrique.mockResolvedValue({ data: null })
    api.resultat.mockResolvedValue({ data: resultat })
    api.explications.mockResolvedValue({ data: { entrees: [] } })
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    render(<MemoryRouter><ContexteCoque.Provider value={{ noeuds: { surCarte }, prendrePied: () => () => {} }}>
      <EtapePanneaux calepinageId={7} /></ContexteCoque.Provider></MemoryRouter>)
    return { facture: screen.getByTestId('cal-panneaux-option-facture'), max: screen.getByTestId('cal-panneaux-option-max') }
  }
  afterEach(() => oublierLecturesServies())

  it('TEL-ANNULER : Annuler et Rétablir sont sur la carte, au téléphone, avec les gestes du constructeur', () => {
    constructeur()
    const annuler = document.createElement('button')
    annuler.id = 'rp9-layout-undo'
    const geste = vi.fn()
    annuler.addEventListener('click', geste)
    document.body.appendChild(annuler)
    ouvrir(cibleServie('exemple'), new Promise(() => {}))
    const barre = screen.getByRole('toolbar', { name: 'Historique de la pose' })
    fireEvent.click(within(barre).getByRole('button', { name: 'Annuler' }))
    expect(geste).toHaveBeenCalledOnce()
    expect(within(barre).getByRole('button', { name: 'Rétablir' })).toBeDisabled()
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    expect(css).toContain('.cal-coque .cal-coque-sur-carte .cal-barre-historique.cal-barre-historique { display: none; }')
    expect(css).toMatch(/@media \(max-width: 639px\), \(orientation: landscape\)[^{]+\{\s*\.cal-coque [^{]+\.cal-barre-historique\.cal-barre-historique \{ display: flex;/)
    annuler.remove()
  })

  it('à l’ouverture puis au rechargement, chaque carte dit panneaux · kWc · part servie ; en vol, aucun pourcentage', async () => {
    let repondre
    constructeur()
    const { facture, max } = ouvrir(cibleServie('exemple'), new Promise((r) => { repondre = r }))
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 6,96 kWc · Factures du lead · ≈ 62 % de la consommation'))
    expect(max).toHaveTextContent('20 panneaux · 11,60 kWc')
    expect(max).not.toHaveTextContent('%') // la réponse n'est pas arrivée : rien de faux, pas de « 0 % »
    expect(calepinageApi.calepinages.couverture).toHaveBeenCalledWith(7, 11.6)
    repondre({ data: couvertureServie('exemple_couverture') })
    await waitFor(() => expect(max).toHaveTextContent('≈ 68 % de la consommation20 panneaux · 11,60 kWc'))
    // Rechargement sur la pose « Le plus de panneaux » enregistrée : la carte recommandée garde SA part, et la part que le
    // constructeur lit pour la pose posée (105 %) n'est pas celle de la carte (une seule source : le serveur).
    cleanup(); document.body.innerHTML = ''; oublierLecturesServies()
    constructeur({ besoin: '12', lePlus: true, panneaux: '20 × 580 W', kwc: '11,60 kWc', cover: '105 %' })
    const rouverte = ouvrir(cibleServie('exemple'), Promise.resolve({ data: couvertureServie('exemple_couverture') }))
    await waitFor(() => expect(rouverte.facture).toHaveTextContent('12 panneaux · 6,96 kWc · Factures du lead · ≈ 62 % de la consommation'))
    await waitFor(() => expect(rouverte.max).toHaveTextContent('≈ 68 % de la consommation20 panneaux · 11,60 kWc'))
    expect(rouverte.max).not.toHaveTextContent('105')
  })

  it('TEL-FACTURE : la raison de la production prend sa ligne, les chiffres gardent la leur', async () => {
    constructeur()
    document.body.insertAdjacentHTML('beforeend', '<p id="rp9-reco-prod">production non calculée : renseignez la facture</p>')
    ouvrir(cibleServie('exemple'), Promise.resolve({ data: couvertureServie('exemple_couverture') }))
    const puce = await screen.findByTestId('cal-sur-carte-resume')
    const phrase = await waitFor(() => { const n = puce.querySelector('.cal-pan-puce-ligne'); expect(n).toHaveTextContent('renseignez la facture'); return n })
    expect(phrase).toHaveClass('cal-pan-puce-garde')
    expect([...puce.querySelectorAll('.cal-pan-puce-garde:not(.cal-pan-puce-ligne)')].map((n) => n.textContent).join(' ')).toContain('2,90')
  })

  // ACAL1917 — module d'une autre puissance que la conception : « Couvrir la facture » dit la part SERVIE à la taille
  // CONVERTIE (`couverture/?kwc=`), jamais celle de la cible à la taille des factures.
  it('module converti (710 W) : la carte « Couvrir la facture » lit et dit la part à SA taille', async () => {
    constructeur()
    document.body.insertAdjacentHTML('beforeend', '<select id="rp9-pan-module-select"><option value="produit-1" selected>Module 710 Wc</option></select>')
    const module = { id: 'produit-1', libelle: 'Module 710 Wc', pmaxWc: 710, longueurMm: 2384, largeurMm: 1303 }
    const { facture } = ouvrir(cibleServie('exemple'), Promise.resolve({ data: couvertureServie('exemple_couverture') }), null,
      { modules: [{ module, selectionnable: true, motif: null }], panneaux_selon_watt: { 710: 10 }, kwc_selon_watt: { 710: 7.1 } })
    calepinageApi.calepinages.couverture.mockImplementation((_id, kwc) => Promise.resolve({
      data: { ...couvertureServie('exemple_couverture', kwc), couverture_pct: { valeur: kwc === 7.1 ? 57 : 68, unite: '%', etat: 'servi' } } }))
    await waitFor(() => expect(facture).toHaveTextContent('10 panneaux de 710 W · 7,1 kWc'))
    await waitFor(() => expect(facture).toHaveTextContent('≈ 57 % de la consommation'))
    expect(facture).not.toHaveTextContent('62 %')
    expect(calepinageApi.calepinages.couverture).toHaveBeenCalledWith(7, 7.1)
  })

  // Lot 69 (parcours, point 14) — la part de « Le plus de panneaux » pas encore lue : sous la carte, une phrase le dit (en vol
  // « lecture en cours… », en échec la lecture ratée et « réessayer ») ; jamais une carte sans part et sans raison.
  it('Lot 69 — part de « Le plus de panneaux » en vol puis en échec : la carte dit pourquoi, réessayer la sert', async () => {
    let refuser
    constructeur()
    const { max } = ouvrir(cibleServie('exemple'), new Promise((_r, rej) => { refuser = rej }))
    const enVol = await screen.findByTestId('cal-panneaux-part-non-lue-max')
    expect(enVol.textContent).toBe('Part de la consommation : lecture en cours…')
    expect(max).not.toHaveTextContent('%')
    refuser(new Error('délai dépassé'))
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-part-non-lue-max'))
      .toHaveTextContent('Part de la consommation non lue à cette taille : la lecture a échoué. réessayer'))
    expect(max).not.toHaveTextContent('%')
    calepinageApi.calepinages.couverture.mockReturnValue(Promise.resolve({ data: couvertureServie('exemple_couverture') }))
    fireEvent.click(screen.getByRole('button', { name: 'réessayer' }))
    await waitFor(() => expect(max).toHaveTextContent('≈ 68 % de la consommation20 panneaux · 11,60 kWc'))
    expect(screen.queryByTestId('cal-panneaux-part-non-lue-max')).toBeNull()
  })

  // Lot 59 (44 % / 48 %) — la carte EST la pose : le constructeur compte le pan ACTIF au watt du DOCUMENT (`chiffresDeLaPose`),
  // le serveur tous les pans au watt de la fiche du stock (`chaines.bloc_pose`, que `mesures` reprend). Sa part et ses chiffres
  // sont donc ceux de la pose SIMULÉE (`resultat.pose`, la taille de Résultats), jamais le produit du DOM.
  // Lot 60 (41 % / 45 %) — une carte à la taille de la pose simulée À JOUR dit LA part de Résultats (`taux_couverture`, même
  // arrondi) et ne demande pas `couverture/?kwc=` (série ramenée : un autre calcul) ; la bande, hors production
  // publiée, garde l'estimation du constructeur, DITE. Réponse : le contrat `calepinage_resultat.json › exemple` (8,64 kWc).
  // ACAL1917 (rejeu) — la carte porte « ≈ » comme l'autre carte : deux cartes côte à côte disent leur part de la même façon.
  it.each([
    ['« Le plus de panneaux »', { besoin: '14', lePlus: true, panneaux: '20 × 720 W', kwc: '14,40 kWc', cover: '40 %' }, {}, 'max',
      '≈ 71 % de la consommation12 panneaux · 8,64 kWc', '≈ 40 % · estimation'],
    ['« Couvrir la facture »', { besoin: '12', panneaux: '12 × 580 W', kwc: '6,96 kWc', cover: '40 %' }, { kwc: 6.96 }, 'facture',
      '12 panneaux · 6,96 kWc · Factures du lead · ≈ 71 % de la consommation', 'De la consommation71 %'],
  ])('Lot 60 — carte %s posée, simulation à jour à sa taille : la part de Résultats, une seule', async (_c, dom, pose, carte, attendu, bande) => {
    constructeur(dom)
    const resultat = contrat('calepinage_resultat', 'exemple')
    Object.assign(resultat.pose, pose)
    resultat.autoconsommation.energie.consommation_kwh = resultat.autoconsommation.energie.production_kwh // ACAL1835 : au-delà, la carte dit « dépasse la consommation »
    const cartes = ouvrir(cibleServie('exemple'), Promise.resolve({ data: couvertureServie('exemple_couverture', 8.64) }), resultat)
    await waitFor(() => expect(cartes[carte]).toHaveTextContent(attendu))
    expect(cartes[carte].textContent.split('≈')).toHaveLength(2) // une seule part, à la forme de l'autre carte
    expect(calepinageApi.calepinages.couverture).not.toHaveBeenCalledWith(7, resultat.pose.kwc)
    expect(screen.getByTestId('cal-sur-carte-resume')).toHaveTextContent(bande)
  })

  // F28-3 (même pose, comparaison ratée) — « Le plus de panneaux » non choisie compte ce qui tient (12) au watt du DOCUMENT
  // (710 W : 8,52 kWc) quand la pose simulée À JOUR (`calepinage_resultat.json › exemple`) a CES 12 panneaux à la fiche du
  // stock (720 W : 8,64 kWc). La carte est cette pose : sa part est celle de Résultats (71 %), jamais « non calculée ».
  it('F28-3 — carte au nombre de panneaux posés, kWc du document différent : la part de Résultats', async () => {
    constructeur({ besoin: '12', panneaux: '12 × 710 W', kwc: '8,52 kWc', cover: '40 %', tiennent: 12 })
    const resultat = contrat('calepinage_resultat', 'exemple')
    resultat.autoconsommation.energie.consommation_kwh = resultat.autoconsommation.energie.production_kwh // ACAL1835 : au-delà, la carte dit « dépasse la consommation »
    const { max } = ouvrir(cibleServie('exemple'), Promise.resolve({ data: couvertureServie('exemple_couverture_omise', 8.52) }), resultat)
    await waitFor(() => expect(max).toHaveTextContent(`≈ 71 % de la consommation${resultat.pose.total_modules} panneaux · 8,52 kWc`))
    expect(screen.queryByTestId('cal-panneaux-part-omise-max')).toBeNull()
  })

  // F28-3 — omise (série à batterie : le serveur omet la part à TOUTE taille ; aucune simulation à jour), la carte garde ses
  // chiffres SANS tiret vide (« — de la consommation ») et, sous elle, UNE phrase claire : la part non calculée et le motif servi.
  it('omise, chaque carte garde ses chiffres sans tiret et dit en une phrase pourquoi la part n’est pas calculée', async () => {
    constructeur()
    const cible = cibleServie('exemple_cible_couverture_omise')
    const omise = couvertureServie('exemple_couverture_omise')
    const { facture, max } = ouvrir(cible, Promise.resolve({ data: omise }))
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-part-omise-max')).toBeInTheDocument())
    for (const [carte, motif, cote, ligne] of [[facture, cible.cible_factures.couverture_pct.motif, 'facture', '12 panneaux · 6,96 kWc · Factures du lead'],
      [max, omise.motif, 'max', '20 panneaux · 11,60 kWc']]) {
      expect(carte).toHaveTextContent(ligne)
      for (const absent of ['—', '%', 'Part non calculée', motif]) expect(carte).not.toHaveTextContent(absent)
      const phrase = screen.getByTestId(`cal-panneaux-part-omise-${cote}`)
      expect([phrase.tagName, phrase.children.length]).toEqual(['P', 0])
      expect(phrase.textContent).toBe(`Part de la consommation non calculée à cette taille : ${motif[0].toLowerCase()}${motif.slice(1)}`)
    }
  })

  // Lot 64 (ACAL1296 / ACAL1829) — les deux cartes omises pour la MÊME raison : une seule ligne, après les deux cartes, qui
  // dit qu'elle vaut pour les deux ; deux raisons différentes gardent deux lignes.
  it('omises pour la même raison, les deux cartes partagent une seule ligne « Les deux cartes : … »', async () => {
    constructeur()
    const cible = cibleServie('exemple_cible_couverture_omise')
    const motif = cible.cible_factures.couverture_pct.motif
    const { facture, max } = ouvrir(cible, Promise.resolve({ data: { ...couvertureServie('exemple_couverture_omise'), motif } }))
    const commune = await screen.findByTestId('cal-panneaux-part-omise-commune')
    expect(commune).toHaveTextContent(/^Les deux cartes : part de la consommation non calculée à cette taille : /)
    expect(commune.textContent.toLowerCase()).toContain(motif.toLowerCase())
    for (const carte of [facture, max]) expect(carte).not.toHaveTextContent('—')
    expect(max.nextElementSibling).toBe(commune)
    expect(screen.queryByTestId('cal-panneaux-part-omise-facture')).toBeNull()
    expect(screen.queryByTestId('cal-panneaux-part-omise-max')).toBeNull()
  })

  it('L93J (ACAL1835) — tablette : une seule ligne sous les cartes, la phrase entière au toucher', async () => {
    vi.stubGlobal('matchMedia', (q) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
    try {
      constructeur()
      const cible = cibleServie('exemple_cible_couverture_omise')
      const motif = cible.cible_factures.couverture_pct.motif
      ouvrir(cible, Promise.resolve({ data: { ...couvertureServie('exemple_couverture_omise'), motif } }))
      const commune = await screen.findByTestId('cal-panneaux-part-omise-commune')
      expect(commune.tagName).toBe('DETAILS')
      expect(commune).not.toHaveAttribute('open')
      expect(commune.querySelector('summary')).toHaveTextContent(/^Part de la consommation non calculée : pourquoi \?$/)
      expect(commune.querySelector('p').textContent.toLowerCase()).toContain(motif.toLowerCase())
    } finally { vi.unstubAllGlobals() }
  })

  // ACAL1917 (rejeu) — rechargée pendant la simulation, ou simulation en attente d'un matériel : le serveur omet la part
  // (« aucune simulation à jour : lancez la simulation »). Les cartes disent l'état réel : la simulation tourne, ou ce
  // qu'elle attend (phrase servie `simulation_automatique.manquants[].motif`) ; jamais « lancez » pendant qu'elle tourne.
  it.each([
    ['simulation en cours', { en_cours: true, manquants: [] },
      'Les deux cartes : part de la consommation en attente de la simulation en cours : elle s’affiche à sa fin.'],
    ['simulation en attente d’un matériel', { en_cours: false, manquants: [{ motif: 'Aucun onduleur désigné : désignez-le à l’étape Électrique.' }] },
      'Les deux cartes : part de la consommation non calculée : la simulation attend ceci — Aucun onduleur désigné : désignez-le à l’étape Électrique.'],
  ])('ACAL1917 — sans simulation à jour (%s), les deux cartes disent pourquoi la part manque', async (_cas, auto, phrase) => {
    constructeur()
    const cible = cibleServie('exemple_cible_couverture_omise')
    const motif = 'Aucune simulation à jour : lancez la simulation.'
    cible.cible_factures.couverture_pct = { ...cible.cible_factures.couverture_pct, motif }
    const resultat = contrat('calepinage_resultat', 'exemple_perime') // le résultat servi, périmé
    resultat.simulation_automatique = auto
    const { facture, max } = ouvrir(cible, Promise.resolve({ data: { ...couvertureServie('exemple_couverture_omise'), motif } }), resultat)
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-part-omise-commune')).toHaveTextContent(phrase))
    expect(screen.getByTestId('cal-panneaux-part-omise-commune')).not.toHaveTextContent('lancez')
    for (const carte of [facture, max]) expect(carte).not.toHaveTextContent('%')
  })

  // ACAL1613 — la carte recommandée (≈ 62 %) dit le pourcentage du devis (`couverture_devis`, servi au premier niveau) quand
  // l'écart dépasse 1 point ; à 1 point ou sans devis : rien. Le nombre vient du serveur, jamais recalculé ici.
  it.each([
    ['écart de 6 points', 68, 'le devis annonce 68 % (méthode du devis)'],
    ['écart de 1 point', 63, null],
    ['aucun devis', null, null],
  ])('ACAL1613 — « Couvrir la facture » et le pourcentage du devis : %s', async (_cas, valeur, attendu) => {
    constructeur()
    const servie = cibleServie('exemple')
    servie.couverture_devis = valeur == null ? null : { ...servie.couverture_devis, valeur }
    const { facture } = ouvrir(servie, Promise.resolve({ data: couvertureServie('exemple_couverture') }))
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 6,96 kWc · Factures du lead · ≈ 62 % de la consommation'))
    if (attendu) expect(facture).toHaveTextContent(`≈ 62 % de la consommation · ${attendu}`)
    else expect(facture).not.toHaveTextContent('devis')
  })
})

/* ACAL1905 (a) — une réponse LENTE de `GET resultat/` (17 s, sous le délai de lecture) : l'étape Résultats attend en disant
   « Calcul en cours… », sans « Réessayer » ni « La connexion a expiré », puis affiche le résultat. Module voisin :
   `EtapeResultats.test.jsx` dépasse 2 000 lignes. Minuteurs simulés : aucune attente réelle. */
describe('Étape Résultats — réponse lente de 17 s (ACAL1905)', () => {
  afterEach(() => { vi.useRealTimers() })

  it('ACAL1905 — pendant 17 s : « Calcul en cours… », ni « Réessayer » ni connexion accusée ; à la réponse, le résultat', async () => {
    vi.useFakeTimers()
    oublierLecturesServies()
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    const servi = contrat('calepinage_resultat')
    calepinageApi.calepinages.resultat.mockImplementation(
      () => new Promise((resolve) => { setTimeout(() => resolve({ data: servi }), 17000) }))
    render(<MemoryRouter><EtapeResultats calepinageId={1905} /></MemoryRouter>)
    for (const ecoule of [1000, 15900]) {
      await act(async () => { await vi.advanceTimersByTimeAsync(ecoule) })
      expect(screen.getByRole('status')).toHaveTextContent('Calcul en cours…')
      expect(screen.queryByTestId('cal-reessayer-lecture')).toBeNull()
      expect(screen.queryByTestId('cal-resultats-tuiles')).toBeNull()
      expect(document.body.textContent).not.toMatch(/connexion a expiré|Résultats indisponibles|n.a pas répondu/)
    }
    await act(async () => { await vi.advanceTimersByTimeAsync(200) })
    vi.useRealTimers()
    expect(await screen.findByTestId('cal-resultats-tuiles')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/connexion a expiré|Calcul en cours…/)
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })
})

// ACAL2171 — la phrase « N points électriques restent à régler » sous le chiffre de l'étape Résultats.
let versionDeTest = 0
const isolerLesLectures = () => { versionDeTest += 1; for (let i = 1; i <= 12; i += 1) declarerSource(i, `pe-${versionDeTest}`) }
const Lieu = () => { const l = useLocation(); return <p data-testid="lieu">{l.search}</p> }
const rendrePoints = (props = {}) => render(
  <MemoryRouter><EtapeResultats calepinageId={1} {...props} /><Lieu /></MemoryRouter>,
)
const preparerResultats = () => {
  isolerLesLectures(); oublierLecturesServies()
  calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
  calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  calepinageApi.parametres.get.mockResolvedValue({ data: {} })
}
describe('Étape Résultats — points électriques à régler (ACAL2171)', () => {
  beforeEach(preparerResultats)
  it('ACAL2171 — la phrase, le bouton, le chiffre gardé ; 1 au singulier, 0 rien', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))) })
    const manque = (nombre) => ({ parcours: { manque: [{ code: 'materiel_designe', etape: 'electrique', gravite: 'a_regler', nombre, message: 'm' }] } })
    rendrePoints(manque(3))
    expect(await screen.findByTestId('cal-res-points-electriques')).toHaveTextContent('3 points électriques restent à régler : le résultat peut changer')
    expect(screen.getAllByText(/kWh/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByTestId('cal-res-points-electriques-aller'))
    // Le bouton ouvre bien l'étape Électrique : son premier onglet, pas n'importe lequel.
    expect(screen.getByTestId('lieu').textContent).toBe(`?onglet=${premierOngletEtape('electrique')}`)
    cleanup(); rendrePoints(manque(1))
    expect(await screen.findByTestId('cal-res-points-electriques')).toHaveTextContent('1 point électrique reste à régler : le résultat peut changer')
    cleanup(); rendrePoints({ parcours: { manque: [] } }); await screen.findAllByText(/kWh/)
    expect(screen.queryByTestId('cal-res-points-electriques')).toBeNull()
  })

  // Dossiers d'essai 763 (rail 4, phrase 3) et 567 (rail 1, aucune phrase) : le point BLOQUANT compte, comme au rail.
  it.each([[1, 3, '4 points électriques restent à régler'], [1, 0, '1 point électrique reste à régler']])(
    'ACAL2171 — %i bloquant + %i à régler : le compte du rail (« %s »)', async (bloquants, aRegler, phrase) => {
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: contrat('calepinage_resultat', 'exemple') })
      const ligne = (gravite, nombre) => ({ code: gravite, etape: 'electrique', gravite, nombre, message: gravite })
      const manque = [ligne('bloquant', bloquants), ligne('a_regler', aRegler), ligne('info', 1)].filter((l) => l.nombre)
      rendrePoints({ parcours: { manque } })
      expect(await screen.findByTestId('cal-res-points-electriques')).toHaveTextContent(`${phrase} : le résultat peut changer`)
      cleanup()
      render(<MemoryRouter><RailGuide vertical calepinageId={1} etapeActive="resultats" etats={{}} manque={manque} onChoisir={() => {}} /></MemoryRouter>)
      expect(within(screen.getByTestId('cal-etape-electrique')).getByText(`${bloquants + aRegler} à régler`)).toBeInTheDocument()
    })
})

// Ici car `EtapeResultats.test.jsx` dépasse 2 000 lignes.
describe('Étape Résultats — chutes de tension (P102-03)', () => {
  beforeEach(preparerResultats)
  const complet = () => contrat('calepinage_resultat', 'exemple')
  it('la chute avec la longueur utilisée, et la longueur saisie pas encore comptée ; rien sans câble servi', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: { ...complet(), ...contrat('calepinage_resultat', 'longueurs_saisies_non_comptees') } })
    rendrePoints()
    const bloc = await screen.findByTestId('p102-chutes-tension', {}, { timeout: 8000 })
    expect(bloc).toHaveTextContent('Courant continu (panneaux → onduleur) : 1,62 % sur 28 m, câble 6 mm²')
    expect(within(bloc).getByTestId('p102-longueur-non-comptee')).toHaveTextContent('Liaison AC (onduleur → tableau) — longueur saisie : 80,0 m ; longueur utilisée : aucune')
    cleanup(); isolerLesLectures(); calepinageApi.calepinages.resultat.mockResolvedValue({ data: complet() }); rendrePoints()
    await screen.findByText('Ce que ce résultat suppose', {}, { timeout: 8000 })
    expect(screen.queryByTestId('p102-chutes-tension')).toBeNull()
  })
})

describe('Lot 69 (Y7) — bandeau « La pose a changé » : jamais un mot par ligne', () => {
  it('le bouton passe à la ligne sous la phrase (bandeaux d’avis seuls, pas la carte « Schéma électrique »)', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
    const boite = document.createElement('div')
    boite.innerHTML = `<section class="cel-schema" role="status"><span class="cel-schema-texte"></span>
      <button class="cel-bouton-contour"></button></section><section class="cel-schema"></section>`
    document.body.appendChild(boite)
    try {
      const [avis, carte] = boite.querySelectorAll('section')
      expect(getComputedStyle(avis).flexWrap).toBe('wrap')
      expect(getComputedStyle(avis.querySelector('.cel-schema-texte')).flexBasis).toBe('16rem')
      expect(getComputedStyle(avis.querySelector('.cel-bouton-contour')).maxWidth).toBe('100%')
      expect(getComputedStyle(carte).flexWrap).not.toBe('wrap')
    } finally {
      style.remove()
      boite.remove()
    }
  })
})

/* ACAL2029 (clause « hors ligne ») à l'étape Résultats — les valeurs du dernier calcul lu restent, hors ligne comme au retour
   du réseau : jamais « Résultats indisponibles » tant qu'un résultat a été lu. */
describe('Étape Résultats — hors ligne, les valeurs du dernier calcul restent (ACAL2029)', () => {
  const coupure = () => Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
  const reseau = async (present) => {
    vi.stubGlobal('fetch', vi.fn(present ? () => Promise.resolve({}) : coupure))
    await act(async () => { window.dispatchEvent(new Event(present ? 'online' : 'offline')) })
  }
  const ouvrir = (id) => render(<MemoryRouter><EtapeResultats calepinageId={id} /></MemoryRouter>)
  beforeEach(() => {
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: contrat('calepinage_resultat', 'exemple') })
  })
  afterEach(async () => { await reseau(true); vi.unstubAllGlobals() })

  it('coupure ⇒ la mention ; réseau revenu et relecture en échec ⇒ les valeurs restent ; relecture réussie ⇒ plus de mention', async () => {
    ouvrir(7701)
    await screen.findByTestId('cal-resultats-tuiles')
    expect(document.body).not.toHaveTextContent('valeurs du dernier calcul')
    await reseau(false)
    expect(await screen.findByText('valeurs du dernier calcul, hors ligne')).toBeInTheDocument()
    expect(screen.getByTestId('cal-resultats-tuiles')).toBeInTheDocument()
    calepinageApi.calepinages.resultat.mockImplementation(coupure)
    await reseau(true)
    expect(await screen.findByText('valeurs du dernier calcul, relecture impossible')).toBeInTheDocument()
    expect(screen.getByTestId('cal-resultats-tuiles')).toBeInTheDocument()
    expect(screen.queryByTestId('cal236-erreur')).toBeNull()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: contrat('calepinage_resultat', 'exemple') })
    fireEvent.click(screen.getByTestId('cal-reessayer-lecture'))
    await waitFor(() => expect(document.body).not.toHaveTextContent('valeurs du dernier calcul'))
  })

  it('étape rouverte hors ligne ⇒ le dernier résultat lu est redit ; un refus du serveur ne le redit pas', async () => {
    const { unmount } = ouvrir(7702)
    await screen.findByTestId('cal-resultats-tuiles')
    unmount()
    act(() => publierEtatReseau(false)) // le bandeau général l'a constaté avant la réouverture
    calepinageApi.calepinages.resultat.mockImplementation(coupure)
    const rouverte = ouvrir(7702)
    expect(await screen.findByTestId('cal-resultats-tuiles')).toBeInTheDocument()
    expect(screen.getByText('valeurs du dernier calcul, hors ligne')).toBeInTheDocument()
    rouverte.unmount()
    calepinageApi.calepinages.resultat.mockRejectedValue({ response: { status: 404 } })
    ouvrir(7702)
    expect(await screen.findByTestId('cal236-erreur')).toBeInTheDocument()
  })

  const heros = () => document.querySelector('[data-tuile="heros"] .cal-res-tuile-valeur')?.textContent.replace(/\s/g, '')
  const p50 = (kwh) => { const d = contrat('calepinage_resultat', 'exemple'); d.production.total.p50_kwh = kwh; return { data: d } }
  const mention = () => document.querySelector('[data-zone="valeurs-gardees"]')

  it('réseau revenu, relecture en attente ⇒ les valeurs restent et se disent « relecture en cours » jusqu’à la réponse', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(p50(13000))
    ouvrir(7703)
    await screen.findByTestId('cal-resultats-tuiles')
    await reseau(false)
    let repondre
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise((r) => { repondre = r }))
    const avant = calepinageApi.calepinages.resultat.mock.calls.length
    await reseau(true)
    await waitFor(() => expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(avant))
    expect(heros()).toContain('13000')
    expect(mention()).toHaveTextContent('valeurs du dernier calcul, relecture en cours')
    expect(screen.queryByTestId('cal-reessayer-lecture')).toBeNull()
    await act(async () => { repondre(p50(9999)) })
    expect(heros()).toContain('9999')
    expect(mention()).toBeNull()
  })

  it('la mémoire ne sert jamais le résultat d’un AUTRE calepinage', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(p50(13000))
    const { rerender } = ouvrir(7704)
    await screen.findByTestId('cal-resultats-tuiles')
    // Calepinage changé, lecture en attente : la lecture de l'autre n'est pas montrée sous ce nom.
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise(() => {}))
    rerender(<MemoryRouter><EtapeResultats calepinageId={7705} /></MemoryRouter>)
    expect(screen.queryByTestId('cal-resultats-tuiles')).toBeNull()
    // Jamais lu, sans réponse du serveur : l'erreur, aucun chiffre.
    calepinageApi.calepinages.resultat.mockImplementation(coupure)
    rerender(<MemoryRouter><EtapeResultats calepinageId={7706} /></MemoryRouter>)
    expect(await screen.findByTestId('cal236-erreur')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-resultats-tuiles')).toBeNull()
  })

  it('une nouvelle simulation lue remplace la mémoire', async () => {
    for (const kwh of [13000, 9999]) {
      calepinageApi.calepinages.resultat.mockResolvedValue(p50(kwh))
      const { unmount } = ouvrir(7707)
      await waitFor(() => expect(heros()).toContain(String(kwh)))
      unmount()
    }
    calepinageApi.calepinages.resultat.mockImplementation(coupure)
    ouvrir(7707)
    await screen.findByText('valeurs du dernier calcul, relecture impossible')
    expect(heros()).toContain('9999')
  })
})

/* ACAL1831 — `Schema.dc.html` l. 137/143 : chaque bloc de chaîne porte « N × Wc · NNN V par temps froid ». La tension
   est celle de `evaluer-electrique` (`chaines[].voc_froid_v`, corps vide) : `resultat/` ne la sert pas. */
describe('ACAL1831 — la tension par temps froid de chaque chaîne', () => {
  const tensions = (...lignes) => {
    const reponse = contrat('calepinage_evaluation_electrique')
    reponse.chaines = lignes.map((l) => ({ ...reponse.chaines[0], chaine_affichee: l.chaine, ...l }))
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: reponse })
  }
  const bloc = (n) => screen.getByTestId(`csch-chaine-${n}`)
  const attendue = (v) => `${formatNumber(v, { decimals: 0 })} V par temps froid`

  it('écrit la tension servie après « N × Wc » ; sans valeur servie, ni tension, ni 0, ni NaN', async () => {
    servir()
    tensions({ chaine: 1, nombre_modules: 12, voc_froid_v: 1070.4 }, { chaine: 2, nombre_modules: 12, voc_froid_v: null })
    rendre()
    await waitFor(() => expect(bloc(1).textContent).toContain(`12 × 550 Wc · ${attendue(1070.4)}`))
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledWith(expect.anything(), {}, { suppressErrorToast: true })
    expect(bloc(2).textContent).toContain('12 × 550 Wc')
    expect(bloc(2).textContent).not.toMatch(/temps froid|NaN|· 0 V/)
  })

  it('serveur sans document de schéma : même ligne, et rien sur une chaîne dont le compte de panneaux diffère', async () => {
    servir({ document: false })
    rendre()
    await screen.findByTestId('csch-chaine-1')
    const n = Number(/(\d+) panneaux/.exec(bloc(1).textContent)[1])
    cleanup()
    servir({ document: false })
    tensions({ chaine: 1, nombre_modules: n, voc_froid_v: 108 }, { chaine: 2, nombre_modules: n + 1, voc_froid_v: 162 })
    rendre()
    await waitFor(() => expect(bloc(1).textContent).toContain(attendue(108)))
    expect(bloc(2).textContent).not.toContain('temps froid')
  })

  it('numéros à trous, comptes égaux (document servi) : chaque bloc porte la tension de SA chaîne', async () => {
    servir()
    tensions({ chaine: 2, chaine_affichee: 1, nombre_modules: 12, voc_froid_v: 111 },
      { chaine: 7, chaine_affichee: 2, nombre_modules: 12, voc_froid_v: 777 })
    rendre()
    await waitFor(() => expect(bloc(1).textContent).toContain(attendue(111)))
    expect(bloc(2).textContent).toContain(attendue(777))
  })

  it('numéros à trous, comptes égaux (serveur sans document) : chaque bloc porte la tension de SA chaîne', async () => {
    servir({ document: false })
    const resultat = contrat('calepinage_resultat')
    const trous = { 1: [3, 1], 2: [7, 2] }
    resultat.electrique.affectation = resultat.electrique.affectation.map((l) => (trous[l.chaine]
      ? { ...l, chaine: trous[l.chaine][0], chaine_affichee: trous[l.chaine][1] }
      : l))
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultat })
    const n = resultat.electrique.affectation.filter((l) => l.chaine === 3).length
    tensions({ chaine: 3, chaine_affichee: 1, nombre_modules: n, voc_froid_v: 333 },
      { chaine: 7, chaine_affichee: 2, nombre_modules: n, voc_froid_v: 777 })
    rendre()
    await waitFor(() => expect(bloc(3).textContent).toContain(attendue(333)))
    expect(bloc(7).textContent).toContain(attendue(777))
  })

  it('un seul appel par ouverture, même après des bascules et un zoom', async () => {
    servir()
    tensions({ chaine: 1, nombre_modules: 12, voc_froid_v: 500 })
    rendre()
    await waitFor(() => expect(bloc(1).textContent).toContain(attendue(500)))
    fireEvent.click(screen.getByTestId('csch-detaille'))
    fireEvent.click(screen.getByRole('button', { name: 'Zoomer' }))
    fireEvent.click(screen.getByTestId('csch-detaille'))
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledTimes(1)
  })

  it('liste de chaînes d’une forme inattendue : le schéma reste dessiné, sans tension', async () => {
    servir()
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { chaines: {} } })
    rendre()
    await screen.findByTestId('csch-chaine-1')
    await act(async () => { await Promise.resolve() })
    expect(bloc(1).textContent).toContain('12 × 550 Wc')
    expect(bloc(1).textContent).not.toContain('temps froid')
  })

  it('évaluation refusée : le schéma reste dessiné, sans tension', async () => {
    servir()
    calepinageApi.calepinages.evaluerElectrique.mockRejectedValue(new Error('403'))
    rendre()
    await screen.findByTestId('csch-chaine-1')
    await waitFor(() => expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalled())
    expect(screen.getByTestId('csch-ecran').textContent).not.toContain('temps froid')
    expect(bloc(1).textContent).toContain('12 × 550 Wc')
  })

  /* Lecture faite en POST : sans `suppressErrorToast`, le client HTTP l'annonce comme une écriture (« l'action a
     peut-être abouti »). Ici le VRAI client axios et la vraie porte d'API, seul le transport est simulé. */
  describe('évaluation qui n’aboutit pas : aucun message global, rien n’était écrit', () => {
    const adaptateurReel = api.defaults.adapter
    afterEach(() => { api.defaults.adapter = adaptateurReel })

    it.each([
      ['délai dépassé', (config) => Object.assign(new Error('timeout'), { config, code: 'ECONNABORTED' })],
      ['erreur serveur', (config) => Object.assign(new Error('500'), { config, response: { status: 500, data: {}, headers: {}, config } })],
    ])('%s', async (_cas, echec) => {
      servir()
      const { default: reel } = await vi.importActual('../../../../../api/calepinageApi')
      const transport = vi.fn((config) => Promise.reject(echec(config)))
      api.defaults.adapter = transport
      calepinageApi.calepinages.evaluerElectrique.mockImplementation(reel.calepinages.evaluerElectrique)
      rendre()
      await screen.findByTestId('csch-chaine-1')
      await waitFor(() => expect(transport).toHaveBeenCalled())
      await act(async () => { await calepinageApi.calepinages.evaluerElectrique.mock.results[0].value.catch(() => {}) })
      expect(toastError).not.toHaveBeenCalled()
      expect(bloc(1).textContent).toContain('12 × 550 Wc')
      expect(bloc(1).textContent).not.toContain('temps froid')
    })
  })
})
