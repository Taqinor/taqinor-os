// Nouveau fichier car : vue neuve
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import config from '../module.config.jsx'
import { documentContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import savApi from '../../../api/savApi'
import reportingApi from '../../../api/reportingApi'
import { toast } from '../../../ui'
import AujourdhuiChantiers, { VueAujourdhui } from './AujourdhuiChantiers'

/* ACHT1311 — la vue « Aujourd'hui » rend l'exemple du contrat
   chantiers_aujourdhui tel quel : « À encaisser » absent quand non servi (jamais
   « 0 DH »), un seul bouton or, chaque bouton vers un écran routé existant. */

vi.mock('../../../api/installationsApi', () => ({ default: { getChantiersAujourdhui: vi.fn(), getChantiersMateriel: vi.fn(), commanderBesoin: vi.fn(), getLienWhatsappChantier: vi.fn(), getInstallations: vi.fn(), getInstallation: vi.fn(), noterNouvelleDonnee: vi.fn(), getChantierArgent: vi.fn(), getChecklist: vi.fn(async () => ({ data: { items: [] } })), getPlanningSemaine: vi.fn(async () => ({ data: { equipes: [], conflits: [] } })) } }))
vi.mock('../../../api/reportingApi', () => ({ default: { search: vi.fn() } }))
vi.mock('../../../api/savApi', () => ({ default: { getEquipements: vi.fn() } }))

const exemple = () => reponseContrat('installations', 'chantiers_aujourdhui').data
// AUJ-3 — `/chantiers/reception` est déclarée dans le routeur, hors module.config.
const ROUTEUR = readFileSync(`${globalThis.process.cwd()}/src/router/index.jsx`, 'utf8')
const routesExistantes = new Set([...config.routes.map((r) => r.path), ...[...ROUTEUR.matchAll(/path: '(\/chantiers\/reception)'/g)].map((m) => m[1])])

function Ou() { const l = useLocation(); return <output data-testid="ou" data-retour={l.state?.retour}>{l.pathname}{l.search}</output> }

function rendre(donnees, { role = 'admin', roleNom = undefined, permissions = [], chargeA = null, user = {} } = {}) {
  const store = configureStore({ reducer: { auth: (s = { role, role_nom: roleNom, permissions, user }) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/chantiers/aujourdhui']}>
        <VueAujourdhui donnees={donnees} routes={config.routes} chargeA={chargeA} />
        <Ou />
      </MemoryRouter>
    </Provider>,
  )
}

// Le contact que la fiche du chantier sert ; `null` : lecture en échec, rien n'est su avant l'appui.
const contactServi = (site) => (site ? installationsApi.getInstallation.mockReset().mockResolvedValue({ data: { client_site: { telephone: '+212600000000', peut_appeler: true, motif: null, ...site } } })
  : installationsApi.getInstallation.mockReset().mockRejectedValue(new Error('réseau')))

const boutonsOr = (c) => c.querySelectorAll('.ch-auj__bouton--or')

describe('ACHT1311 — vue Aujourd\'hui', () => {
  beforeEach(() => { installationsApi.getChantiersAujourdhui.mockReset() })

  it('à encaisser absent quand non servi ; un seul bouton or', () => {
    const d = exemple()
    delete d.synthese.a_encaisser
    const { container } = rendre(d)
    expect(screen.queryByRole('region', { name: 'À encaisser' })).toBeNull()
    expect(container.textContent).not.toMatch(/0\s*DH/)
    expect(boutonsOr(container)).toHaveLength(1)
  })

  it('à encaisser servi : le montant du contrat, jamais un zéro inventé', () => {
    const { container } = rendre(exemple())
    const carte = screen.getByRole('region', { name: 'À encaisser' })
    expect(carte.textContent.replace(/\s/g, '')).toContain('86400DH')
    expect(carte.textContent).toContain('3 étapes atteintes, pas encore payées')
    expect(carte.textContent).not.toContain('facturée') // le serveur les compte facturées ou non
    expect(boutonsOr(container)).toHaveLength(1)
  })

  it('montant non servi (sans droit prix) : « à renseigner », pas de chiffre', () => {
    const d = exemple()
    d.synthese.a_encaisser.montant_ttc = null
    rendre(d)
    const carte = screen.getByRole('region', { name: 'À encaisser' })
    expect(carte.textContent).toContain('à renseigner')
    expect(carte.textContent).not.toMatch(/\d\s*DH/)
  })

  it('le bouton or est sur la première ligne ; chaque bouton mène à une route existante', () => {
    const { container } = rendre(exemple())
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    const lignes = within(regler).getAllByRole('listitem')
    expect(lignes[0].querySelector('.ch-auj__bouton--or')).not.toBeNull()
    const cibles = [...container.querySelectorAll('a.ch-auj__bouton, a.ch-auj__lien-action, a.ch-auj__lien')]
      .map((a) => a.getAttribute('href'))
    expect(cibles.length).toBeGreaterThan(0)
    for (const href of cibles) expect(routesExistantes.has(href.split('?')[0])).toBe(true)
  })

  it('geste inconnu : aucun bouton (pas de geste mort)', () => {
    const d = exemple()
    d.a_regler = [{ ...d.a_regler[0], geste: 'geste_inexistant' }]
    const { container } = rendre(d)
    expect([...container.querySelectorAll('.ch-auj__regler .ch-auj__bouton')].map((b) => b.textContent)).toEqual(['Voir le détail'])
  })

  it('valeurs non servies : zone omise ou « à renseigner », jamais inventée', () => {
    const d = exemple()
    d.equipes_sorties.detail = d.equipes_sorties.detail.map((e) => ({ ...e, motif: null, jusquau: null }))
    d.sur_le_terrain = d.sur_le_terrain.map((t) => ({ ...t, checklist: null, photos: null, series: null, client_prevenu_a: null }))
    d.meteo_a_risque = []
    const { container } = rendre(d)
    // lot 2 — équipe arrivée : barre et ligne restent (maquette), vides et « à renseigner » : aucun chiffre.
    // lot 3 (écart 7) — l'équipe encore en route n'a ni barre ni compteurs (maquette, carte Youssef).
    const barres = screen.getAllByRole('img', { name: 'Check-list du jour : à renseigner' })
    expect(barres).toHaveLength(d.sur_le_terrain.filter((t) => t.statut === 'sur_site').length)
    expect(barres.length).toBeGreaterThan(0)
    barres.forEach((b) => expect(b.children).toHaveLength(0))
    const ligne = container.querySelector('.ch-auj__faits')
    expect(ligne.children[0].textContent).toBe('Check-list, photos et numéros de série à renseigner')
    expect(container.querySelector('.ch-auj__meteo')).toBeNull()
    expect(screen.getByRole('region', { name: 'Équipes sorties' }).textContent).toContain('motif à renseigner')
  })

  it('rejeu 4 F1 — intervention du jour pas encore démarrée : « Pas encore parti », jamais « Pas de chantier aujourd\'hui »', () => {
    const d = exemple()
    d.sur_le_terrain = [{ ...d.sur_le_terrain[0], etat_libelle: null, statut: 'pas_parti', depuis: null, arrivee_prevue: null }]
    const { container } = rendre(d)
    const etat = container.querySelector('.ch-auj__etat[data-statut="pas_parti"]')
    expect(etat.textContent).toBe('Pas encore partie')
    expect(etat.closest('.ch-auj__equipe').textContent).not.toContain('En route')
  })

  it('lot 5, D1 — l\'équipe d\'un autre, lue en partie : « non visible avec votre compte », jamais « sans chantier »', async () => {
    const d = exemple()
    d.sur_le_terrain = []
    d.jours = []
    d.equipes_sorties = { sorties: 0, total: 2, detail: d.equipes_sorties.detail.slice(0, 2)
      .map((e, i) => ({ ...e, statut: 'dispo', depuis: null, etat_libelle: null, lecture_partielle: i === 0 })) }
    const { container } = rendre(d)
    const lignes = [...container.querySelectorAll('.ch-auj__equipe--libre')].map((l) => l.querySelector('.ch-auj__detail').textContent)
    expect(lignes).toEqual(['Non visible avec votre compte', 'Pas de chantier aujourd\'hui'])
    const tuile = screen.getByRole('region', { name: 'Équipes sorties' }).textContent.replaceAll('\u00a0', ' ')
    expect(tuile).toContain('Youssef : sans chantier · Hamza : non visible avec votre compte')
    await userEvent.setup().type(screen.getByRole('searchbox'), 'hamza')
    expect(await screen.findByRole('link', { name: /Équipe Hamza.*Non visible avec votre compte/ })).toBeInTheDocument()
  })

  it('aucune équipe montrée à ce compte : « non visible avec votre compte », jamais « aucune équipe » ; sans équipe cachée, « aucune »', () => {
    const d = exemple()
    d.sur_le_terrain = []
    d.jours = []
    d.equipes_sorties = { sorties: 0, total: 0, detail: [], lecture_partielle: true }
    const textes = () => ['Sur le terrain aujourd\'hui', 'Équipes sorties'].map((name) => screen.getByRole('region', { name }).textContent)
    const vue = rendre(d)
    for (const t of textes()) {
      expect(t).toContain('Non visible avec votre compte')
      expect(t).not.toContain('Aucune équipe')
    }
    vue.unmount()
    d.equipes_sorties.lecture_partielle = false
    rendre(d)
    expect(textes()[0]).toContain('Aucune équipe sur le terrain aujourd\'hui.')
    expect(textes()[1]).toContain('Aucune équipe active')
  })

  it('une équipe montrée et sortie, d\'autres cachées : jamais « Toutes les équipes sont sorties »', () => {
    const d = exemple()
    d.equipes_sorties = { sorties: 1, total: 1, detail: d.equipes_sorties.detail.slice(0, 1), lecture_partielle: true }
    const vue = rendre(d)
    const tuile = () => screen.getByRole('region', { name: 'Équipes sorties' }).textContent
    expect(tuile()).not.toContain('Toutes les équipes')
    vue.unmount()
    d.equipes_sorties.lecture_partielle = false
    rendre(d)
    expect(tuile()).toContain('Toutes les équipes sont sorties')
  })

  it('lot 5, D1 — l\'équipe d\'un autre, absente : son absence est dite, jamais « Pas de chantier »', () => {
    const d = exemple()
    d.sur_le_terrain = []
    d.equipes_sorties.detail = d.equipes_sorties.detail.slice(2).map((e) => ({ ...e, lecture_partielle: true }))
    const { container } = rendre(d)
    const ligne = container.querySelector('.ch-auj__equipe--libre .ch-auj__detail').textContent
    expect(ligne).toMatch(/^Véhicule au garage jusqu'à .* inclus$/)
  })

  it('ACHT1444 — arrivée puis retour au dépôt : « Rentrée au dépôt », jamais « Pas de chantier aujourd\'hui »', () => {
    const d = exemple()
    d.sur_le_terrain = [{ ...d.sur_le_terrain[0], statut: 'rentre', depuis: null, etat_libelle: null, arrivee_prevue: null }]
    const { container } = rendre(d)
    const etat = container.querySelector('.ch-auj__etat[data-statut="rentre"]')
    expect(etat.textContent).toBe('Rentrée au dépôt')
    expect(etat.closest('.ch-auj__equipe').textContent).not.toContain('Pas de chantier')
  })

  it('technicien sans droit ventes : pas de carte à encaisser servie, pas de bouton de facturation', () => {
    const d = exemple()
    delete d.synthese.a_encaisser
    d.a_regler = [{ ...d.a_regler[0], geste: 'facturer_etape', bouton: 'Facturer' }]
    const { container } = rendre(d, { role: 'normal', permissions: ['installation_voir'] })
    expect(screen.queryByText('Facturer')).toBeNull()
    expect(container.textContent).not.toMatch(/DH/)
  })

  it("dans la coque, l'entrée « Aujourd'hui » du rail est active", async () => {
    installationsApi.getChantiersAujourdhui.mockResolvedValue(reponseContrat('installations', 'chantiers_aujourdhui'))
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/chantiers/aujourdhui']}>
          <AujourdhuiChantiers config={config} />
        </MemoryRouter>
      </Provider>,
    )
    expect(await screen.findByRole('heading', { name: 'À régler maintenant' })).toBeInTheDocument()
    const rail = screen.getByRole('navigation', { name: 'Vues du module' })
    expect(within(rail).getByRole('link', { name: /Aujourd'hui/ })).toHaveAttribute('aria-current', 'page')
    // ACHT1402 (T1-8) — onglet nommé comme la maquette, plus le titre générique de l'ERP.
    expect(document.title).toBe('Chantiers — Aujourd\'hui')
  })

  it('lot 2 · la carte de l\'équipe sur site affiche check-list, photos et séries servis ; « à renseigner » seulement pour un null', () => {
    const d = exemple()
    d.sur_le_terrain = [
      { ...d.sur_le_terrain[0], checklist: { faits: 6, total: 11 }, photos: 14, series: { releves: 96, attendues: 216 } },
      { ...d.sur_le_terrain[0], installation_id: 999, checklist: { faits: 3, total: 5 }, photos: 0, series: null },
    ]
    const { container } = rendre(d)
    const lignes = [...container.querySelectorAll('.ch-auj__faits')].map((l) => [...l.children].slice(0, 3).map((s) => s.textContent))
    expect(lignes[0]).toEqual(['Check-list 6 / 11', 'Photos 14', 'Numéros de série 96 / 216'])
    expect(lignes[1]).toEqual(['Check-list 3 / 5', 'Photos 0', 'Numéros de série à renseigner'])
    expect(screen.getAllByRole('img', { name: 'Check-list du jour : 6 points sur 11' })).toHaveLength(1)
  })

  it('lot 2 · ligne de manque servie sans bouton (sans achats_commander) : la ligne est là, aucun bouton « Commander les manques »', () => {
    const d = exemple()
    const manque = d.a_regler.find((l) => l.genre === 'manque')
    manque.bouton = null
    manque.geste = null
    rendre(d)
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    expect(within(regler).getByText(manque.titre)).toBeTruthy()
    expect(within(regler).queryByRole('button', { name: 'Commander les manques' })).toBeNull()
    expect(within(regler).queryByRole('link', { name: 'Commander les manques' })).toBeNull()
  })

  it('« Replanifier et prévenir » ouvre le geste du planning, pas un simple lien ; « Commander les manques » ouvre « Préparer la commande »', async () => {
    installationsApi.getChantiersMateriel.mockResolvedValue(reponseContrat('installations', 'chantiers_materiel'))
    rendre(exemple())
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    const replan = within(regler).getByRole('button', { name: 'Replanifier et prévenir' })
    expect(replan.className).toContain('ch-auj__bouton--or')
    expect(within(regler).queryByRole('link', { name: 'Replanifier et prévenir' })).toBeNull()
    await userEvent.setup().click(within(regler).getByRole('button', { name: 'Commander les manques' }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByText('Préparer la commande')).toBeTruthy()
    expect(within(dialogue).getByText(/Coffret AC/)).toBeTruthy()
    expect(installationsApi.commanderBesoin).not.toHaveBeenCalled()
  })

  it('sans le droit de planifier, le bouton dit ce qu’il fait : « Ouvrir le planning »', () => {
    rendre(exemple(), { role: 'normal', permissions: ['installation_voir'] })
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    expect(within(regler).queryByText('Replanifier et prévenir')).toBeNull()
    expect(within(regler).getByRole('link', { name: 'Ouvrir le planning' }).getAttribute('href')).toBe('/planification')
  })
})

// fin-ecrans (Main-N1) — bandeau de la maquette : recherche Ctrl K et « Tout est à jour » à l'heure réelle.
describe('fin-ecrans — bandeau d\'Aujourd\'hui', () => {
  it('« Tout est à jour » porte l\'heure du chargement ; aucun « Nouveau chantier »', () => {
    rendre(exemple(), { chargeA: new Date(Date.UTC(2026, 11, 19, 8, 41)) })
    expect(screen.getByText('Tout est à jour · 08:41')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nouveau chantier/ })).toBeNull()
  })

  it('heure inconnue : aucun « à jour » affiché', () => {
    rendre(exemple())
    expect(screen.queryByText(/Tout est à jour/)).toBeNull()
  })
})

/* ACHT1402 (lot 3) — écarts de forme mesurés sur la pile réelle (lot2/verdicts-2/Main.md).
   jsdom ne calcule aucune géométrie : ces tests lisent la RÈGLE de la feuille ; le rendu
   en pixels reste « à juger à l'écran ». */
const FEUILLE = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/64-aujourdhui.css`, 'utf8')
const sansCommentaires = FEUILLE.replace(/\/\*[\s\S]*?\*\//g, '')
const regle = (selecteur) => {
  const i = sansCommentaires.indexOf(`${selecteur} {`)
  return i < 0 ? null : sansCommentaires.slice(i, sansCommentaires.indexOf('}', i))
}

describe('ACHT1402 lot 3 — forme de la vue Aujourd\'hui', () => {
  it('écart 1 — en plein cadre l\'écran prend la hauteur de la fenêtre : la rangée basse (flex 1) descend jusqu\'en bas', () => {
    expect(regle(".ch-coque[data-cadre='plein'] .ch-auj")).toMatch(/height:\s*max\(calc\(100vh - 104px\), 512px\)/)
    expect(regle('.chantiers-v2 .ch-auj__rangee--bas')).toMatch(/flex:\s*1 1 auto/)
    expect(regle(".ch-coque[data-cadre='plein'] .ch-auj__rangee--bas")).toMatch(/flex:\s*1 1 0; min-height:\s*0/)
    expect(regle('.chantiers-v2 .ch-auj')).toMatch(/flex-direction:\s*column/)
    const { container } = rendre(exemple())
    const bas = container.querySelector('.ch-auj > .ch-auj__rangee--bas')
    expect(bas.querySelectorAll(':scope > .ch-auj__panneau')).toHaveLength(3)
  })

  it('écart 2 — « Voir le planning » porte le bleu de lien de la maquette, par son jeton', () => {
    rendre(exemple())
    const lien = screen.getByRole('link', { name: 'Voir le planning' })
    expect(lien).toHaveClass('ch-auj__lien-action')
    expect(lien).toHaveAttribute('href', '/planification')
    const r = regle('.chantiers-v2 .ch-auj__lien-action')
    expect(r).toMatch(/color:\s*var\(--ch-lien\)/)
    expect(r).not.toMatch(/color:\s*var\(--ch-texte-1\)/)
    expect(r).toMatch(/text-decoration:\s*none/)
  })

  it('écart 5 — les boutons de « À régler » sont en 600 14 px (maquette), aucun raccourci `font` invalide', () => {
    const { container } = rendre(exemple())
    expect(container.querySelectorAll('.ch-auj__regler .ch-auj__bouton')).toHaveLength(5)
    const r = regle('.chantiers-v2 .ch-auj__bouton')
    expect(r).toMatch(/font-weight:\s*600/)
    expect(r).toMatch(/font-size:\s*14px/)
    expect(r).toMatch(/font-family:\s*inherit/)
    // « inherit » dans le raccourci `font` annule toute la déclaration.
    expect(sansCommentaires).not.toMatch(/font:(?!\s*inherit\s*;)[^;]*\binherit\b/)
    expect(regle('.chantiers-v2 .ch-auj__bouton--or')).toMatch(/font-weight:\s*700/)
  })

  it('écart 6 — largeurs de la maquette à 1440 : 500 + 3 × 256 en haut, 500 / 484 / 300 en bas (parts hors marges intérieures)', () => {
    // Part flex = largeur de la maquette moins les marges intérieures du bloc (52 px navy, 44 px ailleurs).
    const part = (sel) => Number(/flex:\s*(\d+) 1 0/.exec(regle(sel))?.[1])
    expect(part('.chantiers-v2 .ch-auj__encours') + 52).toBe(500)
    expect(part('.chantiers-v2 .ch-auj__chiffre') + 44).toBe(256)
    expect(part('.chantiers-v2 .ch-auj__regler') + 44).toBe(500)
    expect(part('.chantiers-v2 .ch-auj__terrain') + 44).toBe(484)
    expect(part('.chantiers-v2 .ch-auj__semaine') + 44).toBe(300)
    // 1440 − 32 (marges) − 76 (rail) − 16 = 1316 px pour l'écran, écarts de 16 px.
    expect(500 + 3 * 256 + 3 * 16).toBe(1316)
    expect(500 + 484 + 300 + 2 * 16).toBe(1316)
  })

  it('écart 7 — équipe en route sans rien de mesuré : ni barre ni compteurs (maquette, carte Youssef) ; les faits servis restent', () => {
    const { container } = rendre(exemple())
    const [hamza, youssef] = container.querySelectorAll('.ch-auj__terrain .ch-auj__equipe:not(.ch-auj__equipe--libre)')
    expect(within(hamza).getByRole('img', { name: 'Check-list du jour : 6 points sur 11' })).toBeInTheDocument()
    expect(youssef.textContent).toContain('En route · arrivée vers 09:20')
    expect(youssef.querySelector('.ch-auj__progression')).toBeNull()
    expect([...youssef.querySelector('.ch-auj__faits').children].map((e) => e.textContent))
      .toEqual(['Client prévenu à 08:30', 'Essai de débit à faire'])
    expect(youssef.textContent).not.toContain('à renseigner')
    // Verdict 3 (12) — des mesures servies pour une équipe pas encore arrivée ne changent pas sa carte.
    const d = exemple()
    d.sur_le_terrain[1] = { ...d.sur_le_terrain[1], photos: 2, checklist: { faits: 1, total: 3 }, client_prevenu_a: null, a_faire: '2 points à faire' }
    const autre = rendre(d).container.querySelectorAll('.ch-auj__terrain .ch-auj__equipe:not(.ch-auj__equipe--libre)')[1]
    expect(autre.querySelector('.ch-auj__progression')).toBeNull()
    expect(autre.querySelector('.ch-auj__faits').textContent).toBe('2 points à faire')
    // Équipe en route sans aucun fait servi : pas de ligne vide.
    const e = exemple()
    e.sur_le_terrain[1] = { ...e.sur_le_terrain[1], client_prevenu_a: null, a_faire: null }
    expect(rendre(e).container.querySelectorAll('.ch-auj__faits')).toHaveLength(1)
    expect(regle('.chantiers-v2 .ch-auj__faits')).toMatch(/margin-top:\s*8px/)
  })
})

/* ACHT1900 / ACHT1901 / ACHT1904 (affichage) — verrou sur le contrat ACTUEL
   (chantiers_aujourdhui.json) : ces trois décisions du 23/12 s'affichent déjà dès que
   leurs clés sont servies. Le contrat du lot serveur (srv-syntheses, plié le 24/12) est
   ADDITIF : mêmes clés d'affichage, plus `nature` et `causes` sur la météo
   (seule clé nouvelle lue ici), `positions` et `clients_sans_nouvelle` dans la synthèse. */
describe('lot 3 temps B — affichage sur le contrat actuel', () => {
  it('ACHT1900 — indisponibilité d\'équipe : carte « Équipes sorties » et carte en pointillés, là où la maquette les montre', () => {
    const { container } = rendre(exemple())
    expect(screen.getByRole('region', { name: 'Équipes sorties' }).textContent)
      .toContain('Équipe Karim : véhicule au garage jusqu\'à lundi 21')
    const libre = container.querySelector('.ch-auj__equipe--libre')
    expect(libre.textContent).toContain('Équipe Karim')
    expect(libre.textContent).toContain('Pas de chantier : véhicule au garage jusqu\'à lundi 21 inclus')
  })
  it('ACHT1901 — météo à risque : la phrase servie, telle quelle, en bas de « Sur le terrain » ; rien si la liste est vide ou absente', () => {
    const { container } = rendre(exemple())
    const zone = container.querySelector('.ch-auj__terrain .ch-auj__meteo-zone')
    // Le texte attendu est CELUI du contrat (le serveur écrit la phrase) : jamais recopié ici.
    const servis = exemple().meteo_a_risque.map((m) => m.texte)
    expect(servis.length).toBeGreaterThan(0)
    expect([...zone.querySelectorAll('.ch-auj__meteo')].map((l) => l.textContent)).toEqual(servis)
    const d = exemple()
    delete d.meteo_a_risque
    expect(rendre(d).container.querySelector('.ch-auj__meteo')).toBeNull()
  })
  it('ACHT1901 — contrat du lot serveur (`nature`, `causes`) : la phrase servie reste telle quelle ; un risque de vent seul ne porte pas le nuage de pluie', () => {
    const d = exemple()
    // Forme lue sur origin/lane/l5ch3-srv-syntheses (commit 5a4f14dc61, chantiers_aujourdhui.json).
    d.meteo_a_risque = [
      { jour: '2026-12-22', ville: 'Fès', installation_id: 103, texte: 'Pluie annoncée mardi 22 à Fès : l\'électricité du Riad Fassi est à revoir.', nature: 'electricite', causes: ['pluie'] },
      { jour: '2026-12-23', ville: 'Rabat', installation_id: 106, texte: 'Vent fort annoncé mercredi 23 à Rabat : la pose de la Villa Bennani est à revoir.', nature: 'pose', causes: ['vent'] },
      { jour: '2026-12-24', ville: 'Fès', installation_id: 103, texte: 'Pluie et vent annoncés jeudi 24 à Fès.', nature: 'pose', causes: ['pluie', 'vent'] },
    ]
    const lignes = [...rendre(d).container.querySelectorAll('.ch-auj__meteo')]
    expect(lignes.map((l) => l.textContent)).toEqual(d.meteo_a_risque.map((m) => m.texte))
    expect(lignes.map((l) => l.getAttribute('data-cause'))).toEqual(['pluie', 'vent', 'pluie'])
    lignes.forEach((l) => expect(l.querySelector('svg')).toHaveAttribute('aria-hidden', 'true'))
  })
  it('ACHT1904 — « Client sans nouvelle depuis N jours » dans « À régler », avec « Donner des nouvelles » ; sans le droit d\'écrire au client, « Ouvrir la fiche », jamais un geste que la fiche n\'offre pas', () => {
    rendre(exemple(), { role: 'normal', permissions: ['installation_voir'] })
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    const servie = exemple().a_regler.find((l) => l.genre === 'client_sans_nouvelle')
    expect(servie.detail).toMatch(/^Client sans nouvelle depuis \d+ jours/)
    const ligne = within(regler).getByText(servie.detail).closest('li')
    expect(ligne.querySelector('.ch-auj__point')).toHaveAttribute('data-genre', 'client_sans_nouvelle')
    expect(within(ligne).getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', '/chantiers?id=107')
    expect(within(ligne).queryByText('Donner des nouvelles')).toBeNull()
  })

  it('« (attente de livraison) » quand la page Matériel le dit de ce chantier ; sinon, ou refusée, la phrase servie seule', async () => {
    const servie = exemple().a_regler.find((l) => l.genre === 'client_sans_nouvelle').detail
    const detail = () => document.querySelector("[data-genre='client_sans_nouvelle']").closest('li').querySelector('.ch-auj__detail').textContent
    const materiel = reponseContrat('installations', 'chantiers_materiel')
    installationsApi.getChantiersMateriel.mockReset().mockResolvedValue(materiel)
    rendre(exemple())
    await waitFor(() => expect(detail()).toBe(`${servie.replace(/\.$/, '')} (attente de livraison).`))
    expect(installationsApi.getChantiersMateriel).toHaveBeenCalledWith({ suppressErrorToast: true })
    const autre = { data: { ...materiel.data, en_attente_livraison: { nombre: 1, chantiers: [{ installation_id: 999 }] } } }
    for (const poser of [(f) => f.mockResolvedValue(autre), (f) => f.mockRejectedValue({ response: { status: 403 } })]) {
      cleanup()
      poser(installationsApi.getChantiersMateriel.mockReset())
      rendre(exemple())
      await waitFor(() => expect(installationsApi.getChantiersMateriel).toHaveBeenCalled())
      expect(detail()).toBe(servie)
    }
    // Aucune ligne de ce genre : la page Matériel n'est pas lue.
    cleanup()
    installationsApi.getChantiersMateriel.mockClear()
    rendre({ ...exemple(), a_regler: exemple().a_regler.filter((l) => l.genre !== 'client_sans_nouvelle') })
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalled())
    expect(installationsApi.getChantiersMateriel).not.toHaveBeenCalled()
  })

  const donnerDesNouvelles = async () => {
    rendre(exemple())
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    const utilisateur = userEvent.setup()
    await utilisateur.click(await within(regler).findByRole('button', { name: 'Donner des nouvelles' }))
    return utilisateur
  }
  it('ACHT1904 — « Donner des nouvelles » propose le message WhatsApp bâti par le serveur ; rien ne s\'ouvre avant le geste', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    try {
      installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
      const utilisateur = await donnerDesNouvelles()
      const dialogue = await screen.findByRole('dialog')
      expect(within(dialogue).getByText('Donner des nouvelles à Ferme Aït Lahcen')).toBeInTheDocument()
      const [id, message] = installationsApi.getLienWhatsappChantier.mock.calls.at(-1)
      expect(id).toBe(107)
      expect(within(dialogue).getByText(message)).toBeInTheDocument()
      expect(message).not.toMatch(/\d/) // ni date ni chiffre : l'écran n'affirme rien
      expect(ouvrir).not.toHaveBeenCalled()
      await utilisateur.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
      expect(ouvrir).toHaveBeenCalledWith('https://wa.me/212600000000?text=x', '_blank', 'noopener')
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally { ouvrir.mockRestore() }
  })
  describe('ACHT1904 — le geste est enregistré', () => {
    const LIGNE = 'Ferme Aït Lahcen — Berrechid'
    let ouvrir, dire
    beforeEach(() => {
      ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
      dire = vi.spyOn(toast, 'error').mockImplementation(() => {})
      const apres = reponseContrat('installations', 'chantiers_aujourdhui')
      apres.data.a_regler = apres.data.a_regler.filter((l) => l.genre !== 'client_sans_nouvelle')
      installationsApi.getChantiersAujourdhui.mockReset().mockResolvedValueOnce(reponseContrat('installations', 'chantiers_aujourdhui')).mockResolvedValue(apres)
      installationsApi.getChantiersMateriel.mockResolvedValue({ data: {} })
      installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
      installationsApi.noterNouvelleDonnee.mockReset()
    })
    afterEach(() => { ouvrir.mockRestore(); dire.mockRestore() })
    const jusquAuDialogue = async () => {
      const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
      render(<Provider store={store}><MemoryRouter initialEntries={['/chantiers/aujourdhui']}><AujourdhuiChantiers config={config} /></MemoryRouter></Provider>)
      const utilisateur = userEvent.setup()
      await utilisateur.click(await screen.findByRole('button', { name: 'Donner des nouvelles' }))
      return { utilisateur, dialogue: await screen.findByRole('dialog') }
    }

    it('ouvrir WhatsApp note le geste sur CE chantier, puis la ligne disparaît', async () => {
      installationsApi.noterNouvelleDonnee.mockResolvedValue({ data: { installation_id: 107, derniere_nouvelle: '2026-12-24' } })
      const { utilisateur, dialogue } = await jusquAuDialogue()
      expect(screen.getByText(LIGNE)).toBeInTheDocument()
      expect(installationsApi.noterNouvelleDonnee).not.toHaveBeenCalled()
      await utilisateur.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
      expect(ouvrir).toHaveBeenCalledTimes(1)
      expect(installationsApi.noterNouvelleDonnee.mock.calls).toEqual([[107]])
      await waitFor(() => expect(screen.queryByText(LIGNE)).toBeNull())
      expect(screen.getByText('À régler maintenant')).toBeInTheDocument()
      expect(dire).not.toHaveBeenCalled()
    })

    it('fermer l\'aperçu sans ouvrir WhatsApp ne note rien', async () => {
      const { utilisateur, dialogue } = await jusquAuDialogue()
      await utilisateur.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
      expect(installationsApi.noterNouvelleDonnee).not.toHaveBeenCalled()
      expect(screen.getByText(LIGNE)).toBeInTheDocument()
    })

    it('enregistrement refusé : le motif est dit et la ligne reste', async () => {
      installationsApi.noterNouvelleDonnee.mockRejectedValue({ response: { status: 403, data: { detail: 'Seul le bureau modifie la fiche du chantier.' } } })
      const { utilisateur, dialogue } = await jusquAuDialogue()
      await utilisateur.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
      await waitFor(() => expect(dire).toHaveBeenCalledWith(expect.stringMatching(/pas été noté.*Seul le bureau/)))
      expect(screen.getByText(LIGNE)).toBeInTheDocument()
      expect(installationsApi.getChantiersAujourdhui).toHaveBeenCalledTimes(1)
    })
  })
  it('ACHT1904, verdict 5 — sans numéro au contact du chantier : le bouton est inactif, le motif dessous, aucun dialogue', async () => {
    installationsApi.getLienWhatsappChantier.mockReset()
    contactServi({ telephone: null, peut_appeler: false })
    await donnerDesNouvelles()
    expect(await screen.findByText(/pas de contact de site sur ce chantier/)).toBeInTheDocument()
    expect(installationsApi.getLienWhatsappChantier).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Donner des nouvelles' })).toBeDisabled()
  })
  it('ACHT1904 — client opposé depuis l\'affichage (409 à l\'appui) : le motif du serveur est dit, aucun lien WhatsApp proposé', async () => {
    const motif = 'Contact refusé : la personne a demandé à ne plus être contactée'
    contactServi({})
    installationsApi.getLienWhatsappChantier.mockReset().mockRejectedValue({ response: { status: 409, data: { detail: motif } } })
    await donnerDesNouvelles()
    expect(await screen.findByText(motif)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

/* ACHT1402 — verdict 1 du relecteur neuf (24/12/2026). */
describe('ACHT1402 verdict 1 — forme', () => {
  it('forme 1 — barres d\'étape, corail et ambre : les teintes exactes de la maquette ; « 0 en retard » reste neutre', () => {
    const racine = regle('.chantiers-v2 .ch-auj')
    const teintes = { signe: '122 134 192', planifie: '169 177 214', installe: '143 211 180', receptionne: '61 190 139', cloture: '74 86 148', retard: '242 107 91', ambre: '201 154 43' }
    for (const [nom, rgb] of Object.entries(teintes)) expect(racine).toContain(`--auj-${nom}: rgb(${rgb})`)
    for (const e of ['planifie', 'installe', 'receptionne', 'cloture']) expect(regle(`.chantiers-v2 .ch-auj__etape[data-etape='${e}'] .ch-auj__barre`)).toContain(`background: var(--auj-${e})`)
    expect(regle('.chantiers-v2 .ch-auj__barre')).toContain('background: var(--auj-signe)')
    expect(regle('.chantiers-v2 .ch-auj__point')).toContain('background: var(--auj-ambre)')
    expect(regle('.chantiers-v2 .ch-auj__encours-total .ch-auj__retard')).toContain('color: var(--auj-retard)')
    expect(rendre(exemple()).container.querySelector('.ch-auj__retard').textContent).toBe('1 en retard')
    const d = exemple()
    d.synthese.en_retard = 0
    const { container } = rendre(d)
    expect(container.querySelector('.ch-auj__encours').textContent).toContain('0 en retard')
    expect(container.querySelector('.ch-auj__retard')).toBeNull()
  })

  it('forme 2 — interligne de la maquette (13 px → 17 px), pas celui hérité de l\'ERP', () => {
    expect(regle('.chantiers-v2 .ch-auj')).toMatch(/line-height:\s*1\.3;/)
  })

  it('forme 3 — champ de 40 px, « Tout est à jour » à la place que lui donne la coque, texte de la maquette', () => {
    expect(FEUILLE).not.toMatch(/ch-entete__ajour/) // AU4-14 : même place que sur Chantiers
    expect(regle('.chantiers-v2 .ch-auj__cherche .ch-entete__champ')).toMatch(/height:\s*40px/)
    rendre(exemple())
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Client, ville, référence ou numéro de série')
  })

  it('forme 4 — un contenu plus long que la fenêtre agrandit la coque (fond et marge du bas) au lieu d\'en sortir', () => {
    expect(regle(".chantiers-v2.ch-coque[data-cadre='plein']:has(.ch-auj)")).toMatch(/align-self:\s*flex-start/)
  })
})

describe('ACHT1402 verdict 1 — AUJ-1, la recherche tient ce qu\'elle promet', () => {
  const CLOTURE = { id: 90, reference: 'CHT-202610-0090', client_nom: 'Café Médina', site_ville: 'Salé', statut: 'cloture' }
  beforeEach(() => {
    installationsApi.getInstallations.mockReset().mockResolvedValue({ data: { count: 1, results: [CLOTURE] } })
    savApi.getEquipements.mockReset().mockResolvedValue({ data: { count: 0, results: [] } })
  })
  const chercher = async (texte, options) => {
    const utilisateur = userEvent.setup()
    rendre(exemple(), options)
    await utilisateur.type(screen.getByRole('searchbox'), texte)
    const zone = await screen.findByRole('region', { name: 'Résultats de la recherche' })
    await waitFor(() => expect(within(zone).queryByText(/Recherche en cours/)).toBeNull())
    return { zone, utilisateur, liens: () => within(zone).queryAllByRole('link').map((a) => a.getAttribute('href')) }
  }

  it.each([
    ['la référence, sans casse', 'cht-202612-0103', ['/chantiers?id=103']],
    ['la ville sans accent', 'fes', ['/chantiers?id=103']],
    ['le client sans accent ni casse', 'AIT LAHCEN', ['/chantiers?id=107']],
    ['un chantier clôturé, absent de la journée', 'cafe sale', ['/chantiers?id=90']],
    ['la ville d\'un chantier du jour', 'Mohammedia', ['/chantiers?id=105']],
  ])('trouve par %s', async (_nom, texte, attendus) => {
    const { liens } = await chercher(texte)
    expect(liens()).toEqual(attendus)
  })

  it('une équipe rend ses chantiers ; une équipe sans chantier est dite, avec le planning', async () => {
    const { liens } = await chercher('equipe hamza')
    expect(liens().sort()).toEqual(['/chantiers?id=101', '/chantiers?id=103', '/chantiers?id=105'])
  })

  it('équipe sans aucun chantier prévu : elle est trouvée quand même', async () => {
    const d = exemple()
    d.jours = []
    const utilisateur = userEvent.setup()
    rendre(d)
    await utilisateur.type(screen.getByRole('searchbox'), 'karim')
    const lien = await screen.findByRole('link', { name: /Équipe Karim.*Aucun chantier/ })
    expect(lien).toHaveAttribute('href', '/planification')
  })

  it('recherche : un numéro de série rendu en page 2 du parc est trouvé (toutes les pages sont lues)', async () => {
    const autre = { id: 1, numero_serie: 'HW-7788B', installation: 90, installation_reference: 'CHT-202610-0090', client_nom: 'Café Médina' }
    const cherche = { id: 2, numero_serie: 'HW-7788A', installation: 103, installation_reference: 'CHT-202612-0103', client_nom: 'Riad Fassi' }
    savApi.getEquipements.mockImplementation(({ page }) => Promise.resolve({ data: { count: 2, results: [page === 2 ? cherche : autre] } }))
    const { zone } = await chercher('hw-7788')
    await waitFor(() => expect(zone.textContent).toContain('HW-7788A'))
    expect(savApi.getEquipements).toHaveBeenCalledWith(expect.objectContaining({ search: 'hw-7788', page: 2 }))
  })

  it('un numéro de série du parc mène à son chantier ; une ligne qui n\'a que le nom du produit est écartée', async () => {
    savApi.getEquipements.mockResolvedValue({ data: { results: [
      { id: 1, numero_serie: 'HW-7788A', installation: 90, installation_reference: 'CHT-202610-0090', client_nom: 'Café Médina' },
      { id: 2, numero_serie: 'ZZ-1', installation: 103, installation_reference: 'CHT-202612-0103', client_nom: 'Riad Fassi' },
    ] } })
    const { zone, liens } = await chercher('hw-7788')
    expect(liens()).toEqual(['/chantiers?id=90'])
    expect(zone.textContent).toContain('n° de série HW-7788A')
  })

  it('numéro de série rangé au-delà de la première page du parc : toutes les pages sont lues', async () => {
    const autres = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, numero_serie: `ZZ-${i}`, installation: 103, client_nom: 'Riad Fassi' }))
    const cherche = { id: 201, numero_serie: 'HW-7788A', installation: 90, installation_reference: 'CHT-202610-0090', client_nom: 'Café Médina' }
    savApi.getEquipements.mockImplementation(async ({ page }) => ({ data: { count: 201, results: page === 2 ? [cherche] : autres } }))
    const { liens } = await chercher('hw-7788')
    expect(savApi.getEquipements).toHaveBeenCalledWith(expect.objectContaining({ search: 'hw-7788', page: 2 }))
    expect(liens()).toEqual(['/chantiers?id=90'])
  })

  it('sans le droit de lire le parc : le champ ne promet pas le numéro de série et rien n\'est demandé', async () => {
    const { zone } = await chercher('hw-7788', { role: 'normal', permissions: ['installation_voir'] })
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Client, ville, référence ou équipe')
    expect(savApi.getEquipements).not.toHaveBeenCalled()
    expect(zone.textContent).toContain('Rien ne correspond à « hw-7788 »')
    expect(zone.textContent).not.toContain('numéro de série')
  })

  it('liste complète illisible : les chantiers servis répondent et la recherche se dit incomplète', async () => {
    installationsApi.getInstallations.mockRejectedValue(new Error('réseau'))
    const { zone, liens } = await chercher('riad')
    expect(liens()).toEqual(['/chantiers?id=103'])
    expect(zone.textContent).toContain('La recherche est incomplète')
  })

  it('Entrée ouvre le premier résultat ; Échap ferme ; la recherche de tout l\'ERP reste à un clic', async () => {
    const { utilisateur, zone } = await chercher('riad')
    expect(within(zone).getByRole('button', { name: 'Chercher dans tout l\'ERP' })).toBeInTheDocument()
    const champ = screen.getByRole('searchbox')
    await utilisateur.type(champ, 'riad{Escape}')
    expect(screen.queryByRole('region', { name: 'Résultats de la recherche' })).toBeNull()
    await utilisateur.type(champ, 'riad{Enter}')
    expect(screen.getByTestId('ou').textContent).toBe('/chantiers?id=103')
  })
})

describe('ACHT1402 verdict 1 — gestes et rechargement', () => {
  it('AUJ-3, verdict 4 (AU4-12) — « Fixer la réception », le mot du serveur, ouvre l\'écran de réception du chantier', () => {
    rendre(exemple())
    expect(screen.getByRole('link', { name: 'Fixer la réception' })).toHaveAttribute('href', '/chantiers/reception?id=106')
  })

  it('AUJ-4 — un manque servi sans bouton mène à la liste des manques, sans promettre de commander', () => {
    const d = exemple()
    d.a_regler = [{ ...d.a_regler.find((l) => l.genre === 'manque'), bouton: null, geste: null }]
    rendre(d, { role: 'responsable', permissions: ['installation_voir', 'installation_gerer'] })
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    expect(within(regler).getByRole('link', { name: 'Voir les manques' })).toHaveAttribute('href', '/chantiers/materiel')
    expect(within(regler).queryByText('Commander les manques')).toBeNull()
  })

  it('une actualisation en cours ou ratée garde la journée affichée ; l\'échec est dit', async () => {
    const dire = vi.spyOn(toast, 'error').mockImplementation(() => {})
    try {
      let refuser
      installationsApi.getChantiersAujourdhui.mockReset()
        .mockResolvedValueOnce(reponseContrat('installations', 'chantiers_aujourdhui'))
        .mockImplementationOnce(() => new Promise((_, non) => { refuser = non }))
      installationsApi.getChantiersMateriel.mockResolvedValue(reponseContrat('installations', 'chantiers_materiel'))
      installationsApi.commanderBesoin.mockReset().mockResolvedValue({ data: {} })
      const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
      render(<Provider store={store}><MemoryRouter initialEntries={['/chantiers/aujourdhui']}><AujourdhuiChantiers config={config} /></MemoryRouter></Provider>)
      const utilisateur = userEvent.setup()
      await utilisateur.click(await screen.findByRole('button', { name: 'Commander les manques' }))
      const dialogue = await screen.findByRole('dialog')
      await utilisateur.click(within(dialogue).getByRole('button', { name: /^(Créer|Commander|Préparer)/ }))
      await waitFor(() => expect(installationsApi.getChantiersAujourdhui).toHaveBeenCalledTimes(2))
      expect(screen.queryByText('Chargement de la journée…')).toBeNull()
      expect(screen.getByText('À régler maintenant')).toBeInTheDocument()
      refuser(new Error('réseau'))
      await waitFor(() => expect(dire).toHaveBeenCalledWith(expect.stringContaining('n’a pas pu être actualisée')))
      expect(screen.getByText('À régler maintenant')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
    } finally { dire.mockRestore() }
  })
})

/* ACHT1402 — verdict 2 du relecteur neuf (24/12/2026). */
const SEMAINE = () => reponseContrat('installations', 'chantiers_planning_semaine').data
const SEMAINE_CALME = { equipes: [], conflits: [] }
describe('ACHT1402 verdict 2 — « À régler maintenant »', () => {
  const regler = () => screen.getByRole('region', { name: 'À régler maintenant' })
  const titres = () => [...regler().querySelectorAll('.ch-auj__liste > li')].map((l) => l.querySelector('.ch-auj__lien, .ch-auj__fort').textContent)
  const semaines = (premiere, suivante = SEMAINE_CALME) => installationsApi.getPlanningSemaine.mockReset()
    .mockResolvedValueOnce({ data: premiere }).mockResolvedValue({ data: suivante })
  beforeEach(() => { semaines(SEMAINE_CALME) })

  // Le cas du relecteur : 12 chantiers avec de l'argent dû.
  const beaucoupDArgent = () => {
    const d = exemple()
    const ids = Array.from({ length: 12 }, (_, i) => 300 + i)
    d.synthese.a_encaisser = { montant_ttc: '120000.00', nb_etapes: 12, tranches: ids.map((id, i) => ({ installation_id: id, cle: i ? 'solde' : 'acompte', libelle: i ? 'Solde' : 'Acompte', montant_ttc: '10000.00' })) }
    d.a_regler.splice(3, 0, ...ids.map((id) => ({ genre: 'a_encaisser', installation_id: id, reference: `CHT-${id}`, titre: `Client ${id} — Fès`, detail: 'À encaisser : Solde (10 000 DH).', bouton: "Voir l'argent", geste: 'facturer_etape' })))
    return d
  }

  it('12 chantiers à encaisser tiennent en UNE ligne ; ses 12 tranches sont à un clic, une par ligne', async () => {
    rendre(beaucoupDArgent())
    expect(titres()).toHaveLength(5)
    expect(titres()[3].replace(/\s/g, ' ')).toBe('À encaisser : 12 tranches dues, 120 000 DH')
    expect(within(regler()).queryByText('Client 305 — Fès')).toBeNull()
    const utilisateur = userEvent.setup()
    const bouton = within(regler()).getByRole('button', { name: 'Voir le détail' })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    await utilisateur.click(bouton)
    const tranches = within(screen.getByRole('list', { name: 'Tranches à encaisser' })).getAllByRole('listitem')
    expect(tranches).toHaveLength(12)
    expect(tranches[5].textContent.replace(/\s/g, ' ')).toContain('Client 305 — FèsSolde · 10 000 DH')
    await utilisateur.click(within(regler()).getByRole('button', { name: 'Masquer le détail' }))
    expect(screen.queryByRole('list', { name: 'Tranches à encaisser' })).toBeNull()
  })

  it('facture pas encore émise : la tranche est « à facturer », jamais « à encaisser », dans la ligne et dans son détail', async () => {
    const utilisateur = userEvent.setup()
    const d = beaucoupDArgent()
    const lignes = d.a_regler.filter((l) => l.genre === 'a_encaisser' && l.reference.startsWith('CHT-3'))
    lignes[5].cles_a_facturer = ['solde']
    const vue = rendre(d)
    expect(titres()[3].replace(/\s/g, ' ')).toBe('À encaisser : 12 tranches dues, 120 000 DH, dont 1 à facturer')
    await utilisateur.click(within(regler()).getByRole('button', { name: 'Voir le détail' }))
    const textes = within(screen.getByRole('list', { name: 'Tranches à encaisser' })).getAllByRole('listitem').map((l) => l.textContent.replace(/\s/g, ' '))
    expect(textes.filter((t) => t.includes('à facturer'))).toHaveLength(1)
    expect(textes[5]).toContain('Solde à facturer · 10 000 DH')
    vue.unmount()
    lignes.forEach((l, i) => { l.cles_a_facturer = [i ? 'solde' : 'acompte'] })
    rendre(d)
    expect(titres()[3].replace(/\s/g, ' ')).toBe('À facturer : 12 tranches dues, 120 000 DH')
  })

  it('hauteur — la page garde celle de la fenêtre, chaque panneau défile dans son cadre, « Ouvrir le planning » reste hors du défilement', () => {
    const { container } = rendre(beaucoupDArgent())
    expect(regle(".ch-coque[data-cadre='plein'] .ch-auj")).toMatch(/[^-]height:\s*max\(calc\(100vh - 104px\)/)
    const zones = regle(".ch-coque[data-cadre='plein'] :is(.ch-auj__liste, .ch-auj__cartes, .ch-auj__jours)")
    expect(zones).toMatch(/min-height:\s*0/)
    expect(zones).toMatch(/overflow-y:\s*auto/)
    expect(regle('.chantiers-v2 :is(.ch-auj__ligne, .ch-auj__equipe, .ch-auj__jours > li)')).toMatch(/flex:\s*none/)
    for (const zone of ['.ch-auj__regler > .ch-auj__liste', '.ch-auj__terrain > .ch-auj__cartes', '.ch-auj__semaine > .ch-auj__jours']) expect(container.querySelector(zone)).not.toBeNull()
    expect(container.querySelector('.ch-auj__semaine > .ch-auj__bouton--plein').textContent).toBe('Ouvrir le planning')
    expect(container.querySelector('.ch-auj__regler > .ch-auj__note')).not.toBeNull()
  })

  // Neuf lignes de 57 px : la zone est mesurée comme dans le navigateur (place offerte, puis `max-height` posée).
  it.each([
    ['500 px : la 9e serait coupée', 500, '500px', '5.5px', '↓ 1 ligne plus bas'],
    ['380 px : la 7e serait coupée', 380, '379.8px', '6.3px', '↓ 3 lignes plus bas'],
    ['600 px : tout se voit', 600, '', '', null],
  ])('hauteur — %s : la dernière ligne finit au bas de la place offerte, sans bande vide, et le pied dit combien suivent', async (_cas, place, hauteur, aere, suite) => {
    // Une ligne : 57 px, plus l'air que l'écran lui ajoute (`--auj-aere`).
    const haut = (liste) => Math.round((57 + (Number.parseFloat(liste.style.getPropertyValue('--auj-aere')) || 0)) * 10) / 10
    const estListe = (e) => e.classList.contains('ch-auj__liste')
    const vue = (e) => (estListe(e) ? Math.min(place, 9 * haut(e), Number.parseFloat(e.style.maxHeight) || Infinity) : 0)
    const espions = [
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function lire() { return vue(this) }),
      vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function lire() { return estListe(this) ? 9 * haut(this) : 0 }),
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function lire() {
        const rang = this.parentElement && estListe(this.parentElement) ? [...this.parentElement.children].indexOf(this) : -1
        const H = rang < 0 ? 0 : haut(this.parentElement)
        const top = rang < 0 ? 0 : rang * H - this.parentElement.scrollTop
        return { top, bottom: top + H, left: 0, right: 0, width: 0, height: H, x: 0, y: top }
      }),
    ]
    try {
      const d = exemple()
      delete d.synthese.a_encaisser
      const modele = d.a_regler.find((l) => l.genre === 'manque')
      d.a_regler = Array.from({ length: 9 }, (_, i) => ({ ...modele, installation_id: 400 + i, reference: `CHT-${400 + i}`, titre: `Client ${i} — Fès` }))
      rendre(d)
      const liste = regler().querySelector('.ch-auj__liste')
      expect(liste.children).toHaveLength(9)
      expect(liste.style.maxHeight).toBe(hauteur)
      expect(liste.style.getPropertyValue('--auj-aere')).toBe(aere)
      const bouton = regler().querySelector('.ch-auj__suite')
      expect(bouton?.textContent ?? null).toBe(suite)
      if (!suite) return
      liste.scrollTo = vi.fn(({ top }) => { liste.scrollTop = top; fireEvent.scroll(liste) })
      await userEvent.setup().click(bouton)
      expect(liste.scrollTo).toHaveBeenCalledWith({ top: Number.parseFloat(hauteur), behavior: 'smooth' })
      expect(regler().querySelector('.ch-auj__suite').textContent).toBe('↑ Revenir en haut')
    } finally { espions.forEach((e) => e.mockRestore()) }
    expect(regle(".ch-coque[data-cadre='plein'] .ch-auj__regler > .ch-auj__liste")).toMatch(/margin-bottom:\s*12px/)
    // Le pied écrit ce qui reste plus bas : aucune bande grise en pleine carte au bord de la liste.
    expect(regle(".ch-coque[data-cadre='plein'] .ch-auj__regler > .ch-auj__liste")).toMatch(/background:\s*none/)
  })

  it('montants non servis : aucune ligne d\'argent, et l\'écran ne dit pas « rien d\'autre »', async () => {
    const d = beaucoupDArgent()
    d.synthese.a_encaisser.montant_ttc = null
    rendre(d)
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalledTimes(2))
    expect(titres()).toHaveLength(4)
    expect(regler().textContent).not.toMatch(/À encaisser|Client 30\d/)
    expect(regler().textContent).not.toContain('Rien d\'autre')
  })

  // Verdict 3 (4) — le bloc argent dit si l'acompte est encore « à facturer ».
  const argentServi = (prochaine) => installationsApi.getChantierArgent.mockReset().mockResolvedValue({ data: { prochaine_echeance: prochaine } })
  const NON_FACTURE = { libelle: 'Acompte', montant_ttc: '24800.00', a_facturer: true }
  const deplier = async (compte) => {
    rendre(exemple(), compte)
    const utilisateur = userEvent.setup()
    await utilisateur.click(screen.getByRole('button', { name: 'Voir le détail' }))
    return { utilisateur, lignes: within(screen.getByRole('list', { name: 'Tranches à encaisser' })).getAllByRole('listitem') }
  }

  it('acompte pas encore facturé : « Demander l\'acompte », comme la fiche ; le message porte son montant ; une autre tranche mène à la fiche, et le dit', async () => {
    argentServi(NON_FACTURE)
    installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
    installationsApi.noterNouvelleDonnee.mockReset()
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    try {
      const { utilisateur, lignes } = await deplier()
      expect(installationsApi.getChantierArgent.mock.calls).toEqual([[103], [106], [108]])
      expect(lignes[0].textContent).toContain('Riad Fassi — Fès')
      expect(within(lignes[1]).getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', '/chantiers?id=106')
      await utilisateur.click(within(lignes[0]).getByRole('button', { name: 'Demander l’acompte' }))
      const dialogue = await screen.findByRole('dialog')
      expect(within(dialogue).getByText('Demander l’acompte : Riad Fassi')).toBeInTheDocument()
      const [id, message] = installationsApi.getLienWhatsappChantier.mock.calls.findLast(([n]) => n === 103)
      expect(id).toBe(103)
      expect(message.replace(/\s/g, ' ')).toContain('(24 800 DH TTC)')
      expect(message).not.toContain('reste à régler')
      await utilisateur.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
      expect(ouvrir).toHaveBeenCalledTimes(1)
      expect(installationsApi.noterNouvelleDonnee).not.toHaveBeenCalled()
    } finally { ouvrir.mockRestore() }
  })

  it('acompte facturé (la prochaine échéance à facturer est une autre) : « Relancer l\'acompte »', async () => {
    argentServi({ libelle: '40 % à la livraison du matériel', montant_ttc: '36800.00', a_facturer: true })
    const { lignes } = await deplier()
    expect(await within(lignes[0]).findByRole('button', { name: 'Relancer l’acompte' })).toBeInTheDocument()
  })

  it('AU6-3, AU7-2 — contact ou facturation pas encore connus : « Vérification… » inactif, puis le bon libellé d\'emblée', async () => {
    let dire, facturer
    installationsApi.getLienWhatsappChantier.mockReset()
    installationsApi.getInstallation.mockReset().mockImplementation(() => new Promise((ok) => { dire = ok }))
    installationsApi.getChantierArgent.mockReset().mockImplementation((id) => new Promise((ok) => { if (id === 103) facturer = ok }))
    const { lignes } = await deplier()
    const acompte = within(lignes[0])
    expect(acompte.getByRole('button', { name: 'Vérification…' })).toBeDisabled()
    expect(within(lignes[1]).getByRole('button', { name: 'Vérification…' })).toBeDisabled()
    await waitFor(() => expect(installationsApi.getInstallation).toHaveBeenCalledWith(103, { suppressErrorToast: true }))
    dire({ data: { client_site: { telephone: '+212600000000', peut_appeler: true, motif: null } } })
    await Promise.resolve()
    expect(acompte.queryByText(/l’acompte/)).toBeNull() // facturation encore inconnue
    facturer({ data: { prochaine_echeance: { libelle: 'Solde', montant_ttc: '1.00', a_facturer: true } } })
    expect(await acompte.findByRole('button', { name: 'Relancer l’acompte' })).toBeEnabled()
    expect(installationsApi.getLienWhatsappChantier).not.toHaveBeenCalled() // le lien, à l'appui seulement
  })

  it('état de facturation illisible : « Demander », le mot du serveur, jamais « Relancer »', async () => {
    contactServi({})
    installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000' } })
    installationsApi.getChantierArgent.mockReset().mockRejectedValue(new Error('403'))
    const { lignes } = await deplier()
    expect(await within(lignes[0]).findByRole('button', { name: 'Demander l’acompte' })).toBeInTheDocument()
  })

  it('AU4 (tour 3, n° 8) — la tranche qui reste à facturer nomme le geste ; les autres ouvrent la fiche', async () => {
    argentServi({ libelle: 'Livraison du matériel', montant_ttc: '36800.00', a_facturer: true })
    const { lignes } = await deplier()
    expect(await within(lignes[1]).findByRole('link', { name: 'Facturer sur la fiche' })).toHaveAttribute('href', '/chantiers?id=106')
    expect(within(lignes[2]).getByRole('link', { name: 'Ouvrir la fiche' })).toBeInTheDocument()
  })

  // AU4-2 — la garde de contact est au serveur : l'écran n'ouvre que le lien servi.
  const demander = async () => {
    argentServi(NON_FACTURE)
    const { utilisateur, lignes } = await deplier()
    await utilisateur.click(within(lignes[0]).getByRole('button', { name: 'Demander l’acompte' }))
    return utilisateur
  }

  it('numéro non servi à ce compte : le serveur dit s\'il y a un destinataire ; sinon rien ne s\'ouvre, bouton inactif et motif', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    contactServi({ telephone: null, peut_appeler: false })
    try {
      for (const [data, texte] of [[{ wa_url: 'https://wa.me/?text=x' }, 'WhatsApp indisponible : pas de contact de site sur ce chantier.'], [{ wa_url: null, motif: 'Aucun téléphone au dossier.' }, 'Aucun téléphone au dossier.']]) {
        installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data })
        argentServi(NON_FACTURE)
        const { lignes } = await deplier({ permissions: ['installation_gerer', 'installation_voir', 'ventes_voir'] })
        const acompte = within(lignes[0])
        expect(await acompte.findByText(texte)).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(acompte.getByRole('button', { name: 'Demander l’acompte' })).toBeDisabled()
        cleanup()
      }
      expect(ouvrir).not.toHaveBeenCalled()
    } finally { ouvrir.mockRestore() }
  })

  it('AU6-3 — client opposé : bouton inactif et motif servi sans aucun appui ni demande de lien ; une panne, elle, laisse le bouton', async () => {
    const motif = 'Ce client a demandé à ne plus être contacté.'
    installationsApi.getLienWhatsappChantier.mockReset()
    contactServi({ peut_appeler: false, motif })
    const erreur = vi.spyOn(toast, 'error').mockReturnValue(undefined)
    try {
      argentServi(NON_FACTURE)
      const { lignes } = await deplier() // aucun appui sur « Demander l'acompte »
      expect(await within(lignes[0]).findByText(motif)).toBeInTheDocument()
      expect(within(lignes[0]).getByRole('button', { name: 'Demander l’acompte' })).toBeDisabled()
      expect(within(lignes[0]).getByRole('button')).toHaveAccessibleDescription(motif)
      expect(erreur).not.toHaveBeenCalled()
      expect(installationsApi.getLienWhatsappChantier).not.toHaveBeenCalled()
      cleanup()
      contactServi(null)
      installationsApi.getLienWhatsappChantier.mockReset().mockRejectedValue(new Error('réseau'))
      await demander()
      await waitFor(() => expect(erreur).toHaveBeenCalledTimes(1))
      expect(screen.getByRole('button', { name: 'Demander l’acompte' })).toBeEnabled()
    } finally { erreur.mockRestore() }
  })

  // AU4-5, AU4-9 — ce que sert le serveur : l'état de la carte sur la ligne d'argent du chantier.
  const LIGNE = (cle) => structuredClone(documentContrat('installations', 'chantiers_aujourdhui')[`exemple_ligne_${cle}`])
  const sansAcompte = (id, titre, libelle) => ({ ...LIGNE('a_encaisser'), installation_id: id, reference: `CHT-${id}`, titre, etat: { niveau: 'a_regler', libelle } })
  const genres = () => [...regler().querySelectorAll('.ch-auj__liste > li > .ch-auj__point')].map((p) => p.dataset.genre)

  it('pose datée sans acompte : sa ligne rouge, avec les mots de sa carte ; celle d\'aujourd\'hui passe devant ; l\'argent garde sa ligne et son total', () => {
    argentServi(null)
    const d = exemple()
    const [aujourdhui] = d.sur_le_terrain
    d.a_regler.splice(3, 0, sansAcompte(301, 'Ferme Aït Lahcen — Berrechid', 'Pose prévue le 28 déc., acompte non reçu'),
      sansAcompte(aujourdhui.installation_id, 'Omar Tazi — Casablanca', 'Pose prévue le 18 déc.'),
      { ...sansAcompte(302, 'École — Kénitra', 'Solde à encaisser'), etat: { niveau: 'a_surveiller', libelle: 'Solde à encaisser' } })
    d.a_regler.unshift({ ...LIGNE('conflit'), installation_id: 999 }) // un autre chantier : rien à joindre
    rendre(d)
    expect(genres()).toEqual(['conflit', 'acompte', 'retard', 'manque', 'acompte', 'reception', 'a_encaisser', 'client_sans_nouvelle'])
    expect(titres()[1]).toBe('Omar Tazi — Casablanca')
    expect(regler().textContent).toContain('Pose prévue le 18 déc.') // un seul point final
    expect(regler().textContent).not.toContain('déc..')
    expect(regler().textContent).toContain('Pose prévue le 28 déc., acompte non reçu.')
    expect(titres()[6].replace(/\s/g, ' ')).toBe('À encaisser : 3 tranches dues, 86 400 DH')
    expect(regler().textContent).not.toContain('École — Kénitra')
  })

  it('montants non servis : la ligne sans acompte reste, sans montant, et dit « Demander » tant qu\'il n\'est pas facturé', async () => {
    argentServi(NON_FACTURE)
    const d = exemple()
    d.synthese.a_encaisser.montant_ttc = null
    for (const t of d.synthese.a_encaisser.tranches) t.montant_ttc = null
    d.a_regler.push(sansAcompte(103, 'Riad Fassi — Fès', 'Pose prévue le 21 déc., acompte non reçu'))
    rendre(d)
    await waitFor(() => expect(installationsApi.getChantierArgent).toHaveBeenCalledWith(103))
    await Promise.resolve()
    expect(within(regler()).getByRole('button', { name: 'Demander l’acompte' })).toBeInTheDocument()
    expect(regler().textContent).not.toMatch(/\d\s*DH/)
  })

  it('tour 12 (7) — conflit, acompte et matériel d\'un même chantier : une ligne, le geste du conflit, les autres à un clic', async () => {
    argentServi(null)
    const d = exemple()
    const conflit = LIGNE('conflit')
    const manque = { ...LIGNE('manque_a_regler'), installation_id: conflit.installation_id, titre: conflit.titre }
    d.a_regler = [conflit, sansAcompte(conflit.installation_id, conflit.titre, 'Pose prévue le 21 déc., acompte non reçu'), manque]
    rendre(d)
    expect(titres().filter((x) => x === conflit.titre)).toHaveLength(1)
    const ligne = within(regler()).getByText(conflit.titre).closest('li')
    expect(ligne.querySelector('.ch-auj__detail').textContent).toContain(conflit.detail)
    expect(ligne.querySelector('.ch-auj__detail').textContent).toMatch(/acompte non reçu.*articles manquent/)
    expect(within(ligne).queryByRole('button', { name: 'Commander les manques' })).toBeNull()
    await userEvent.setup().click(within(ligne).getByRole('button', { name: 'Acompte et matériel' }))
    expect(await within(ligne).findByRole('button', { name: 'Demander l’acompte' })).toBeInTheDocument()
    expect(within(ligne).getByRole('button', { name: 'Commander les manques' })).toBeInTheDocument()
  })

  it('AU5-3 — acompte et matériel d\'un même chantier : une ligne, deux gestes, « 2 articles manquent » une fois', () => {
    argentServi(null)
    const d = exemple()
    d.a_regler.push(sansAcompte(103, 'Riad Fassi — Fès', 'Pose prévue le 21 déc., acompte non reçu, 2 articles manquent'))
    rendre(d)
    expect(titres().filter((x) => x === 'Riad Fassi — Fès')).toHaveLength(1)
    const ligne = within(regler()).getByText('Riad Fassi — Fès').closest('li')
    expect(ligne.textContent.split('articles manquent')).toHaveLength(2) // dit une seule fois
    expect(within(ligne).getAllByRole('button')).toHaveLength(2)
    expect(within(ligne).getByRole('button', { name: 'Commander les manques' })).toBeInTheDocument()
  })

  it('AU6-1 — acompte attendu servi : sa ligne rouge et « Demander l\'acompte », le compte est couvert', async () => {
    argentServi(null)
    installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000' } })
    const d = exemple()
    d.a_regler = [LIGNE('manque_a_regler'), LIGNE('acompte_attendu')]
    d.synthese.nb_a_regler = 2
    rendre(d)
    expect(genres()).toEqual(expect.arrayContaining(['manque', 'acompte']))
    expect(await within(regler()).findByRole('button', { name: 'Demander l’acompte' })).toBeEnabled()
    expect(within(regler()).getByText('Pose prévue le 23 déc., acompte non reçu.')).toBeInTheDocument()
    expect(regler().querySelector('.ch-auj__autres')).toBeNull()
  })

  it('AU6-1 — acompte attendu, sans le droit aux montants : une ligne rouge, avant les ambre, qui mène à la fiche', () => {
    const d = exemple()
    d.a_regler.push({ ...LIGNE('acompte_attendu'), bouton: null, geste: null })
    rendre(d)
    const ligne = within(regler()).getByText('Villa Bennani — Casablanca').closest('li')
    expect(ligne.querySelector('.ch-auj__point').dataset.niveau).toBe('a_regler')
    expect(within(ligne).getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', '/chantiers?id=101')
    expect(genres().indexOf('acompte_attendu')).toBeLessThan(genres().indexOf('reception'))
  })

  it('AU6-2 — le technicien ne lit aucune consigne de re-datation ; le bureau, si', () => {
    const d = exemple()
    d.a_regler = [{ ...LIGNE('pose_a_deplacer'), bouton: null, geste: null }, LIGNE('conflit')]
    d.jours = [{ date: '2026-12-21', lignes: [{ libelle: 'Usine Atlas Plast, Pose', installation_id: 105, equipe: 'Équipe Hamza', a_deplacer: true, jour_rang: null, jour_total: null }] }]
    const bureau = rendre(d, { roleNom: 'Directeur' })
    expect(bureau.container.textContent).toMatch(/à déplacer/)
    bureau.unmount()
    // D-CHL5-95 — le super-administrateur compte pour un Directeur, même au rôle Technicien.
    const su = rendre(d, { roleNom: 'Technicien', user: { is_superuser: true } })
    expect(su.container.textContent).toMatch(/à déplacer/)
    su.unmount()
    const { container } = rendre(d, { role: 'normal', roleNom: 'Technicien' })
    expect(container.textContent).not.toMatch(/à déplacer/)
    expect(container.querySelector('.ch-auj__semaine').textContent).toContain('Usine Atlas Plast, pose')
    expect(genres()).toContain('conflit')
  })

  it('AU4-10 — chantier complet sans date : prêt à poser, compté et nommé comme au Planning', () => {
    const d = exemple()
    const aDater = d.synthese.prets_a_dater
    d.synthese.prets_a_poser = { nombre: 0, chantiers: [] } // servi à part
    rendre(d).unmount()
    d.synthese.prets_a_poser = aDater // ou déjà réuni : compté une seule fois
    rendre(d)
    const tuile = screen.getByRole('region', { name: 'Prêts à poser' })
    expect(tuile.querySelector('.ch-auj__valeur').textContent).toBe('1 chantier')
    expect(tuile.querySelector('.ch-auj__pied').textContent).toBe('Villa Idrissi : date à fixer, dossier réseau non approuvé')
  })

  it('T12-AU-1 — un chantier déjà daté et un sans date : la tuile nomme celui qui attend sa date', () => {
    const d = exemple()
    const [sansDate] = d.synthese.prets_a_dater.chantiers
    d.synthese.prets_a_poser = { nombre: 1, chantiers: [{ ...sansDate, installation_id: 990, client: 'Youssef Bennani', avertissement_dossier: null, resume: 'Matériel complet, acompte reçu, date et équipe fixées' }] }
    rendre(d)
    const tuile = screen.getByRole('region', { name: 'Prêts à poser' })
    expect(tuile.querySelector('.ch-auj__valeur').textContent).toBe('2 chantiers')
    expect(tuile.querySelector('.ch-auj__pied').textContent).toMatch(/^Villa Idrissi : date à fixer/)
  })

  it('tour 9 (2) — client opposé : le motif sur une ligne, entier en infobulle, dans la hauteur d\'un bouton', async () => {
    const motif = 'Ce client a demandé à ne plus être contacté.'
    argentServi(null)
    installationsApi.getLienWhatsappChantier.mockReset()
    contactServi({ peut_appeler: false, motif })
    const d = exemple()
    d.a_regler = [LIGNE('acompte_attendu')]
    rendre(d)
    expect(await within(regler()).findByText(motif)).toHaveAttribute('title', motif)
    expect(installationsApi.getLienWhatsappChantier).not.toHaveBeenCalled()
    expect(regle('.chantiers-v2 .ch-auj__motif')).toContain('text-overflow: ellipsis')
    expect(regle('.chantiers-v2 .ch-auj__refus')).toContain('height: var(--ch-cible)')
  })

  it('tour 9 (3) — une personne seule : des mots neutres ; une équipe garde son accord', () => {
    const dit = (statut, nb, chargeA) => { const d = exemple(); d.sur_le_terrain = [{ ...d.sur_le_terrain[1], statut, nb_poseurs: nb, etat_libelle: null, ...(chargeA ? {} : { arrivee_prevue: null }) }]; const v = rendre(d, { chargeA }); const e = v.container.querySelector('.ch-auj__etat').textContent; v.unmount(); return e }
    expect(dit('pas_parti', null)).toBe('Pas encore en route')
    expect(dit('pas_parti', null, new Date(Date.UTC(2026, 11, 18, 12, 48)))).toBe('Arrivée prévue à 09:20, pas encore en route')
    expect(dit('rentre', null)).toBe('De retour au dépôt')
    expect(dit('pas_parti', 2)).toBe('Pas encore partie')
  })

  it('tour 12 (8) — carte pointillée d\'une équipe sans chantier : le trait de la maquette, 20 % du texte', () => {
    expect(regle('.chantiers-v2 .ch-auj__equipe--libre')).toContain('border: 1px dashed color-mix(in srgb, var(--ch-texte-1) 20%, transparent)')
  })

  it('tour 12 (4) — « Voir le détail » : le motif de refus se lit en entier', () => {
    expect(regle('.chantiers-v2 .ch-auj__tranche .ch-auj__refus')).toContain('height: auto')
    expect(regle('.chantiers-v2 .ch-auj__tranche .ch-auj__motif')).toContain('white-space: normal')
  })

  it('tour 12 (6) — au-delà de cinq lignes, « À régler maintenant » se resserre', () => {
    const d = exemple()
    const serre = (n) => {
      d.a_regler = Array.from({ length: n }, (_, i) => ({ ...LIGNE('retard'), installation_id: 800 + i }))
      d.synthese.a_encaisser = null
      const v = rendre(d)
      const lu = regler().querySelector('.ch-auj__liste').dataset.serre
      v.unmount()
      return lu
    }
    expect(serre(5)).toBeUndefined()
    expect(serre(6)).toBe('oui')
    expect(regle(".chantiers-v2 .ch-auj__liste[data-serre='oui'] .ch-auj__ligne")).toContain('padding: 6px 0')
  })

  it('tour 12 (1) — une pose d\'un seul jour se dit « pose », sans « jour 1 sur 1 »', () => {
    const d = exemple()
    Object.assign(d.sur_le_terrain[0], { jour: 1, jours_total: 1, libelle: 'Pose' })
    const { container } = rendre(d)
    expect(container.querySelector('.ch-auj__equipe .ch-auj__lien-discret').textContent).toBe(`${d.sur_le_terrain[0].chantier} · pose`)
  })

  it('tour 9 (4, 5) — « jour N sur M » ne se coupe pas ; un état long prend sa propre ligne', () => {
    const d = exemple()
    Object.assign(d.sur_le_terrain[0], { jour: 1, jours_total: 2 })
    Object.assign(d.sur_le_terrain[1], { arrivee_prevue: null, etat_libelle: 'en route depuis 08:35, attendue à 09:00, pas d\'arrivée notée' })
    const { container } = rendre(d)
    expect(screen.getByText('jour 1 sur 2')).toHaveClass('ch-auj__insecable')
    expect(regle('.chantiers-v2 .ch-auj__insecable')).toContain('white-space: nowrap')
    expect(container.querySelector('.ch-auj__etat[data-statut="en_route"]').dataset.long).toBe('oui')
    expect(regle(".chantiers-v2 .ch-auj__etat[data-long='oui']")).toContain('flex: 1 0 100%')
  })

  it('tour 9 (6) — « Replanifier » attend ses lectures, puis s\'ouvre une fois, complet', async () => {
    let repondre
    installationsApi.getInterventions = vi.fn(() => new Promise((ok) => { repondre = ok }))
    try {
      const d = exemple()
      d.jours = []
      rendre(d)
      await userEvent.setup().click(within(regler()).getByRole('button', { name: 'Replanifier et prévenir' }))
      expect(await within(regler()).findByRole('button', { name: 'Préparation…' })).toHaveAttribute('aria-busy', 'true')
      await waitFor(() => expect(repondre).toBeTypeOf('function'))
      expect(screen.queryByRole('dialog')).toBeNull()
      repondre({ data: { results: [1, 2].map((id) => ({ id, type_intervention: 'pose', date_prevue: `2099-12-0${id}`, statut: 'a_preparer', installation: 104 })), next: null } })
      const dialogue = await screen.findByRole('dialog')
      expect(within(dialogue).getByText(/Premier jour de la pose/)).toBeInTheDocument() // les jours lus, dès l'ouverture
      expect(screen.queryByText('Préparation…')).toBeNull()
    } finally { delete installationsApi.getInterventions }
  })

  it('AU7-3, FID2 — en route : « arrivée vers », la phrase de la maquette ; heure dépassée sans départ : « pas encore partie »', () => {
    const etat = (chargeA, statut = 'en_route') => { const d = exemple(); d.sur_le_terrain[1].statut = statut; const v = rendre(d, { chargeA }); const e = v.container.querySelector(`.ch-auj__etat[data-statut="${statut}"]`).textContent; v.unmount(); return e }
    expect(etat(new Date(Date.UTC(2026, 11, 18, 8, 50)))).toBe('En route · arrivée vers 09:20')
    expect(etat(new Date(Date.UTC(2026, 11, 18, 11, 5)))).toBe('En route · arrivée vers 09:20')
    expect(etat(new Date(Date.UTC(2026, 11, 18, 12, 48)), 'pas_parti')).toBe('Prévue à 09:20, pas encore partie')
    expect(etat(new Date(Date.UTC(2026, 11, 18, 8, 50)), 'pas_parti')).toBe('Pas encore partie')
  })

  it('AU7-1, AU7-3 — le dernier fait réel servi : arrivée non notée, rentrée, travail terminé', () => {
    const d = exemple()
    Object.assign(d.sur_le_terrain[1], { statut: 'en_route', arrivee_prevue: null, etat_libelle: 'en route depuis 08:35, attendue à 09:00, pas d\'arrivée notée' })
    d.equipes_sorties = { sorties: 1, total: 3, detail: [
      { equipe_id: 2, nom: 'Équipe Youssef', statut: 'en_route' },
      { equipe_id: 1, nom: 'Équipe Hamza', statut: 'rentre', etat_libelle: 'rentrée à 12:44' },
      { equipe_id: 3, nom: 'Équipe Karim', statut: 'terminee', etat_libelle: 'travail terminé' }] }
    const { container } = rendre(d)
    expect(container.querySelector('.ch-auj__etat[data-statut="en_route"]').textContent).toBe('En route depuis 08:35, attendue à 09:00, pas d\'arrivée notée')
    expect(screen.getByRole('region', { name: 'Équipes sorties' }).querySelector('.ch-auj__pied').textContent).toBe('Karim\u00a0:\u00a0travail\u00a0terminé · Hamza\u00a0:\u00a0rentrée')
    const libre = [...container.querySelectorAll('.ch-auj__equipe--libre')].map((x) => x.textContent)
    expect(libre).toHaveLength(1) // Hamza a déjà sa carte du jour
    expect(libre[0]).toContain('Travail terminé')
  })

  it('« Replanifier » s\'ouvre sur la journée à déplacer que la semaine affiche ; sans journée à venir, la date reste à choisir', async () => {
    const d = exemple()
    const ouvrir = async () => {
      const v = rendre(d)
      await userEvent.setup().click(within(regler()).getByRole('button', { name: 'Replanifier et prévenir' }))
      const date = within(await screen.findByRole('dialog')).getByLabelText('Date de pose').value
      v.unmount()
      return date
    }
    d.jours = [{ date: '2026-12-21', lignes: [{ libelle: 'Hôtel Al Kasbah, Visite', installation_id: 104, a_deplacer: false }] },
      { date: '2026-12-22', lignes: [{ libelle: 'Hôtel Al Kasbah, Pose', installation_id: 104, a_deplacer: true }] }]
    expect(await ouvrir()).toBe('2026-12-22')
    d.jours = []
    expect(await ouvrir()).toBe('')
  })

  it('AU6-1 — chantiers comptés « à régler » sans ligne servie : « + 2 autres » et leur accès ; compte couvert : rien', () => {
    const d = exemple()
    d.synthese.nb_a_regler = 3 // le manque de Riad Fassi (103) a sa ligne, deux chantiers n'en ont pas
    const autres = () => regler().querySelector('.ch-auj__autres')
    const v = rendre(d)
    expect(autres().firstChild.textContent).toBe('+ 2 autres chantiers à régler')
    expect(within(autres()).getByRole('link', { name: 'Voir les chantiers' })).toHaveAttribute('href', '/chantiers')
    v.unmount()
    d.a_regler = []
    d.synthese.a_encaisser = null
    const vide = rendre(d)
    expect(regler().textContent).not.toContain('Rien à régler')
    vide.unmount()
    const complet = exemple()
    complet.synthese.nb_a_regler = 1
    rendre(complet)
    expect(autres()).toBeNull()
  })

  it('RF-3 — la ligne de conflit dit ses deux chantiers comptés « à régler » : pas de « + 2 autres »', () => {
    const d = exemple()
    d.a_regler = [LIGNE('conflit')]
    d.synthese.nb_a_regler = 2
    const autres = () => regler().querySelector('.ch-auj__autres')
    const v = rendre(d)
    expect(autres()).toBeNull()
    v.unmount()
    d.synthese.nb_a_regler = 3
    rendre(d)
    expect(autres().firstChild.textContent).toBe('+ 1 autre chantier à régler')
  })

  it('AU5-2 — lignes servies sans bouton : le planning ou la fiche, jamais une impasse', () => {
    const d = exemple()
    const muette = (cle) => ({ ...LIGNE(cle), bouton: null, geste: null })
    d.a_regler = [muette('pose_sans_equipe'), muette('pose_a_deplacer'), muette('pose_a_confirmer')]
    rendre(d)
    const liens = [...regler().querySelectorAll('a.ch-auj__bouton')].map((a) => [a.textContent, a.getAttribute('href')])
    expect(liens).toEqual([['Ouvrir le planning', '/planification'], ['Ouvrir le planning', '/planification'], ['Ouvrir la fiche', '/chantiers?id=108']])
  })

  it('D-CHL5-76 — journée finie sans signature : le bureau lit la phrase servie et ouvre la fiche', () => {
    const d = exemple()
    const ligne = LIGNE('securite_non_signee')
    d.a_regler = [ligne]
    rendre(d)
    expect(regler()).toHaveTextContent(ligne.titre)
    expect(regler()).toHaveTextContent(ligne.detail)
    expect(within(regler()).getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', `/chantiers?id=${ligne.installation_id}`)
  })

  describe('geste que la route refuserait à ce compte sur ce chantier', () => {
    const GESTES_DU_CHANTIER = /Replanifier|Donner des nouvelles|Commander les manques|l’acompte|Vérification/
    const boutons = () => within(regler()).queryAllByRole('button').map((b) => b.textContent).filter((t) => GESTES_DU_CHANTIER.test(t))
    beforeEach(() => {
      argentServi(NON_FACTURE)
      installationsApi.getLienWhatsappChantier.mockReset().mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000' } })
    })

    it('gestes servis null : les lignes restent, aucun bouton d\'écriture, le retard mène à la fiche ; servis : les boutons y sont', async () => {
      const d = exemple()
      const servi = rendre(d)
      await waitFor(() => expect(boutons()).toEqual(expect.arrayContaining(['Replanifier et prévenir', 'Commander les manques', 'Donner des nouvelles'])))
      const lignes = genres()
      servi.unmount()
      for (const l of d.a_regler) if (l.genre !== 'reception') Object.assign(l, { bouton: null, geste: null })
      rendre(d)
      expect(genres()).toEqual(lignes)
      expect(boutons()).toEqual([])
      const retard = d.a_regler.find((l) => l.genre === 'retard')
      const ligne = within(regler()).getByText(retard.titre).closest('li')
      expect(ligne.textContent).toContain(retard.detail)
      expect(within(ligne).getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', `/chantiers?id=${retard.installation_id}`)
    })

    it.each([[false, 0], [true, 2], [undefined, 2]])('« Demander l\'acompte », peut_demander_acompte %s : %i bouton(s), sur la ligne et sur la tranche', async (droit, attendu) => {
      const d = exemple()
      const ligne = { ...sansAcompte(103, 'Riad Fassi — Fès', 'Pose prévue le 21 déc., acompte non reçu'), peut_demander_acompte: droit }
      if (droit === undefined) delete ligne.peut_demander_acompte
      d.a_regler = [ligne]
      rendre(d)
      await userEvent.setup().click(within(regler()).getByRole('button', { name: 'Voir le détail' }))
      await waitFor(() => expect(within(regler()).queryAllByText('Vérification…')).toHaveLength(0))
      expect(within(regler()).queryAllByRole('button', { name: 'Demander l’acompte' })).toHaveLength(attendu)
      expect(genres()).toEqual(['acompte', 'a_encaisser'])
      const tranche = within(screen.getByRole('list', { name: 'Tranches à encaisser' })).getAllByRole('listitem')[0]
      expect(tranche.textContent).toContain('Riad Fassi — Fès')
      expect(within(tranche).queryAllByRole('link', { name: 'Ouvrir la fiche' })).toHaveLength(attendu ? 0 : 1)
    })
  })

  it('AU4-8, FID2 — « à régler » : le même nombre dans la tuile et en tête de liste, et les parts font le total', () => {
    const d = exemple()
    Object.assign(d.synthese, { en_cours: 13, a_l_heure: 9, nb_a_regler: 3, en_retard: 1 })
    const vue = rendre(d)
    const texte = () => screen.getByRole('region', { name: 'Chantiers en cours' }).querySelector('.ch-auj__encours-total').textContent.replace(/\s+/g, ' ')
    const [, aLHeure, nb] = /^13dont (\d+) à l'heure et (\d+) à régler, dont 1 en retard$/.exec(texte())
    expect(Number(aLHeure) + Number(nb)).toBe(13)
    const regler = screen.getByRole('region', { name: 'À régler maintenant' })
    expect(regler.querySelector('.ch-auj__sous').textContent).toMatch(new RegExp(`^${nb}( chantiers)?, du plus urgent au moins urgent$`))
    const autres = Number(/\+ (\d+) autres?/.exec(regler.textContent)?.[1] ?? 0)
    const nommes = new Set(d.a_regler.filter((l) => l.genre !== 'a_encaisser').map((l) => l.installation_id))
    expect(nommes.size + autres).toBe(Number(nb))
    vue.unmount()
    rendre(exemple())
    expect(texte()).toBe('12dont 11 à l\'heure et 1 en retard')
  })

  it('FID2 — le point à faire est nommé par la check-list ; illisible, la phrase servie reste', async () => {
    const d = exemple()
    d.sur_le_terrain[1] = { ...d.sur_le_terrain[1], statut: 'en_route', a_faire: '1 point à faire' }
    const lire = (items) => installationsApi.getChecklist.mockResolvedValueOnce({ data: { items } })
    lire([{ libelle: 'Pose des rails', fait: true }, { libelle: 'Essai de débit', fait: false }])
    let vue = rendre(d)
    expect(await screen.findByText('Essai de débit à faire')).toBeTruthy()
    expect(installationsApi.getChecklist).toHaveBeenLastCalledWith(d.sur_le_terrain[1].installation_id)
    vue.unmount()
    lire([{ libelle: 'Coffret DC', fait: false }, { libelle: 'Essai de débit', fait: false }])
    vue = rendre(d)
    expect(await screen.findByText('Coffret DC et 1 autre point à faire')).toBeTruthy()
    vue.unmount()
    installationsApi.getChecklist.mockRejectedValueOnce(new Error('réseau'))
    rendre(d)
    expect(await screen.findByText('1 point à faire')).toBeTruthy()
  })

  it('FID2 — une équipe absente est nommée une fois, et le premier du mois s\'écrit « 1er »', () => {
    const d = exemple()
    d.date = '2026-12-31'
    d.equipes_sorties = { sorties: 0, total: 1, detail: [{ equipe_id: 1, nom: 'Équipe Hamza', statut: 'indisponible', motif: 'Équipe Hamza en formation', jusquau: '2027-01-01' }] }
    d.sur_le_terrain = []
    d.jours = [{ date: '2027-01-01', lignes: [{ libelle: 'Équipe Hamza indisponible : Équipe Hamza en formation', equipe: 'Équipe Hamza', installation_id: null }] }]
    d.a_regler = [{ genre: 'pose_a_deplacer', installation_id: 5, reference: 'CHT-5', titre: 'Villa Tazi', detail: 'Pose jeudi à déplacer, Équipe Hamza indisponible : Équipe Hamza en formation.', bouton: null, geste: null }]
    const { container } = rendre(d)
    expect(container.querySelector('.ch-auj__semaine li').textContent).toBe('Ven. 1erÉquipe Hamza en formation')
    expect(container.querySelector('.ch-auj__regler .ch-auj__detail').textContent).toBe('Pose jeudi à déplacer, Équipe Hamza en formation.')
    expect(container.querySelector('.ch-auj__equipe--libre .ch-auj__detail').textContent).toBe('Pas de chantier : en formation jusqu\'à vendredi 1er inclus')
    expect(screen.getByRole('region', { name: 'Équipes sorties' }).textContent).toContain('Équipe Hamza : en formation jusqu\'à vendredi 1er')
  })

  it('AU5-4 — au-delà de trois cartes, « Sur le terrain » se resserre', () => {
    const d = exemple()
    const { container, unmount } = rendre(d)
    expect(container.querySelector('.ch-auj__cartes').dataset.serre).toBeUndefined()
    unmount()
    d.sur_le_terrain.push({ ...d.sur_le_terrain[1], equipe: 'Équipe Omar', installation_id: 109 })
    expect(rendre(d).container.querySelector('.ch-auj__cartes').dataset.serre).toBe('oui')
  })

  it('rouge avant ambre : le client à confirmer passe après le manque de matériel ; chaque genre rouge l\'est aussi dans la feuille', () => {
    const d = exemple()
    d.a_regler.unshift(LIGNE('pose_a_deplacer'), LIGNE('pose_a_confirmer'))
    rendre(d)
    expect(genres()).toEqual(['pose_a_deplacer', 'retard', 'manque', 'pose_a_confirmer', 'reception', 'a_encaisser', 'client_sans_nouvelle'])
    const [, rouges] = /((?:\.chantiers-v2 \.ch-auj__point\[data-genre='\w+'\],?\s*)+)\{ background: var\(--ch-refus\)/.exec(FEUILLE)
    for (const g of ['pose_sans_equipe', 'conflit', 'pose_a_deplacer', 'acompte', 'retard', 'manque']) expect(rouges).toContain(`'${g}'`)
    expect(within(regler()).getByRole('link', { name: 'Confirmer la pose' })).toHaveAttribute('href', '/chantiers?id=108')
  })

  it('« Rien d\'autre » : dit quand la pose à déplacer et le client à confirmer ont leur ligne ; tu si une carte « à régler » n\'en a pas', async () => {
    const calme = () => { const s = SEMAINE(); s.conflits = []; return s }
    const servi = () => {
      const d = exemple()
      d.a_regler.unshift({ ...LIGNE('pose_a_deplacer'), installation_id: 103 }, { ...LIGNE('pose_a_confirmer'), installation_id: 101 })
      d.synthese.nb_a_regler = 1 // Riad Fassi, dit par sa ligne de manque
      return d
    }
    semaines(SEMAINE_CALME, calme())
    const vue = rendre(servi())
    await waitFor(() => expect(regler().textContent).toContain('Rien d\'autre ne demande votre attention.'))
    vue.unmount()
    semaines(SEMAINE_CALME, calme())
    const d = servi()
    d.synthese.nb_a_regler = 2
    rendre(d)
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalledTimes(2))
    await Promise.resolve()
    expect(regler().textContent).not.toContain('Rien d\'autre')
  })

  it('AU4-6, AU4-7 — « Voir le détail » amène la ligne dépliée en vue ; la zone montre qu\'elle continue', async () => {
    const vue = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = vue
    try {
      const { lignes } = await deplier()
      expect(vue).toHaveBeenCalledTimes(1)
      expect(vue.mock.instances[0]).toBe(lignes[0].closest('.ch-auj__ligne--argent'))
    } finally { Element.prototype.scrollIntoView = avant }
    const zone = regle(".ch-coque[data-cadre='plein'] :is(.ch-auj__liste, .ch-auj__cartes)")
    expect(zone).toMatch(/scrollbar-width:\s*thin/)
    expect(zone).toMatch(/no-repeat local/)
  })

  // Lignes additives du contrat (24/12) : pose du jour sans équipe, puis conflit.
  const CONTRAT = () => structuredClone(documentContrat('installations', 'chantiers_aujourdhui').exemple_ligne_pose_sans_equipe)
  const CONFLIT = () => structuredClone(documentContrat('installations', 'chantiers_aujourdhui').exemple_ligne_conflit)

  it('ordre du serveur : la pose du jour sans équipe est la première ligne, point rouge, bouton doré ; il ouvre la date du jour', async () => {
    const d = exemple()
    d.a_regler.unshift(CONTRAT(), CONFLIT())
    rendre(d)
    expect([...regler().querySelectorAll('.ch-auj__point')].map((p) => p.dataset.genre))
      .toEqual(['pose_sans_equipe', 'conflit', 'retard', 'manque', 'reception', 'a_encaisser', 'client_sans_nouvelle'])
    expect(FEUILLE).toMatch(/\[data-genre='pose_sans_equipe'\],[^{]*\{ background: var\(--ch-refus\)/)
    const [bouton] = boutonsOr(regler())
    expect(bouton.textContent).toBe('Choisir le technicien')
    await userEvent.setup().click(bouton)
    expect(within(await screen.findByRole('dialog')).getByLabelText('Date de pose')).toHaveValue('2026-12-18')
  })

  it('le conflit servi ouvre le planning à SA semaine, sur son jour et son chantier', () => {
    const d = exemple()
    d.a_regler.unshift(CONFLIT())
    rendre(d)
    const liens = [...regler().querySelector("[data-genre='conflit']").closest('li').querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(liens).toContain('/planification?jour=2026-12-18&chantier=105')
    expect(liens).not.toContain('/planification')
  })

  it('un conflit servi par la journée ET par le planning ne fait qu\'une ligne ; une autre identité garde la sienne', async () => {
    const s = SEMAINE()
    const servi = { ...CONFLIT(), conflit: { ...s.conflits[0], cartes: [303, 301] } }
    const d = exemple()
    d.a_regler.unshift(servi, { ...servi })
    semaines(SEMAINE_CALME, { ...s, conflits: [{ ...s.conflits[0], cartes: [301, 303] }, { ...s.conflits[0], equipe_nom: 'Équipe Karim', date: '2026-12-23', cartes: [303, 304] }] })
    rendre(d)
    await waitFor(() => expect(titres()).toContain('Équipe Karim'))
    expect(regler().querySelectorAll("[data-genre='conflit']")).toHaveLength(2)
    expect(titres().slice(0, 3)).toEqual(['Villa Idrissi — Fès', 'Hôtel Al Kasbah — Marrakech', 'Équipe Karim'])
  })

  it('D2 · conflit du planning dont une seule carte est servie : « et un autre chantier », sans le nommer', async () => {
    const s = SEMAINE()
    semaines(SEMAINE_CALME, { ...s, conflits: [{ ...s.conflits[0], equipe_nom: 'Équipe Karim', cartes: [303], remede: null }] })
    rendre(exemple())
    await waitFor(() => expect(titres()).toContain('Équipe Karim'))
    expect(regler().textContent).toMatch(/En double [^.]+ : [^.]+ et un autre chantier\./)
  })

  const sansPoseADeplacer = () => { const d = exemple(); for (const j of d.jours) for (const l of j.lignes) l.a_deplacer = false; return d }
  it('planning lu et tout dit : « Rien d\'autre ne demande votre attention » ; les deux semaines des 7 jours sont lues', async () => {
    rendre(sansPoseADeplacer())
    expect(regler().textContent).not.toContain('Rien d\'autre') // tant que ce n'est pas su
    await waitFor(() => expect(regler().textContent).toContain('Rien d\'autre ne demande votre attention'))
    expect(installationsApi.getPlanningSemaine.mock.calls).toEqual([['2026-12-14'], ['2026-12-21']])
  })

  it('une personne prise sur deux chantiers : le conflit est une ligne, juste après les retards, vers le planning', async () => {
    const s = SEMAINE()
    s.conflits = [{ ...s.conflits[0], equipe_id: null, equipe_nom: 'Hamza Chef', genre: 'personne', personnes: ['Hamza Chef'], cartes: [301, 303] }]
    semaines(SEMAINE_CALME, s)
    rendre(exemple())
    await waitFor(() => expect(titres()[1]).toBe('Hamza Chef'))
    const ligne = within(regler()).getByText('Hamza Chef').closest('li')
    expect(ligne.textContent).toContain('En double lundi 21 : Usine Atlas Plast et Villa Bennani.')
    expect(within(ligne).getByRole('link', { name: 'Ouvrir le planning' })).toHaveAttribute('href', '/planification?jour=2026-12-21&chantier=105')
    expect(regler().textContent).not.toContain('Rien d\'autre')
    expect(boutonsOr(regler())).toHaveLength(1)
  })

  it('conflit déjà dit par la ligne du matériel : pas répété, et jamais « rien d\'autre »', async () => {
    semaines(SEMAINE_CALME, SEMAINE())
    // L'exemple du contrat ne dit plus le conflit dans la ligne du matériel : le cas est posé ici.
    const d = exemple()
    d.a_regler.find((l) => l.genre === 'manque').detail = '2 articles manquent, et l\'Équipe Hamza est déjà prise lundi.'
    rendre(d)
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalledTimes(2))
    await Promise.resolve()
    expect(titres()).toEqual(['Hôtel Al Kasbah — Marrakech', 'Riad Fassi — Fès', 'Villa Chraibi — Rabat', expect.stringContaining('À encaisser'), 'Ferme Aït Lahcen — Berrechid'])
    expect(regler().textContent).not.toContain('Rien d\'autre')
  })

  it('la ligne du matériel ne dit plus le conflit (contrat du tour 3) : il a sa ligne, une seule, servi ou non par la journée', async () => {
    const conflits = () => regler().querySelectorAll("[data-genre='conflit']")
    semaines(SEMAINE_CALME, SEMAINE())
    const vue = rendre(exemple())
    await waitFor(() => expect(conflits()).toHaveLength(1))
    expect(regler().textContent).toContain('Équipe Hamza')
    vue.unmount()
    installationsApi.getPlanningSemaine.mockClear()
    const d = exemple()
    d.a_regler.unshift({ ...CONFLIT(), conflit: SEMAINE().conflits[0] })
    semaines(SEMAINE_CALME, SEMAINE())
    rendre(d)
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalledTimes(2))
    await Promise.resolve()
    expect(conflits()).toHaveLength(1)
  })

  it('conflit affiché et rien d\'autre en attente : la phrase revient ; un client à confirmer ou une pose à déplacer sans ligne la retire', async () => {
    const s = SEMAINE()
    for (const e of s.equipes) for (const j of e.jours) for (const c of j.cartes) c.confirmation_client = null
    semaines(SEMAINE_CALME, s)
    const vue = rendre(exemple())
    await waitFor(() => expect(regler().textContent).toContain('Rien d\'autre'))
    vue.unmount()
    semaines(SEMAINE_CALME, { ...s, conflits: [] }) // la pose de lundi reste « à déplacer », sans ligne ici
    rendre(exemple())
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalledTimes(2))
    await Promise.resolve()
    expect(regler().textContent).not.toContain('Rien d\'autre')
  })

  it('planning illisible : l\'écran n\'affirme rien', async () => {
    installationsApi.getPlanningSemaine.mockReset().mockRejectedValue(new Error('réseau'))
    rendre(exemple())
    await waitFor(() => expect(installationsApi.getPlanningSemaine).toHaveBeenCalledTimes(2))
    expect(regler().textContent).not.toContain('Rien d\'autre')
  })
})

describe('ACHT1402 verdict 2 — semaine, cartes et recherche', () => {
  const semaine = (jours, { date = '2026-12-24', detail } = {}) => {
    const d = exemple()
    d.date = date
    d.jours = jours
    if (detail) d.equipes_sorties.detail = detail
    rendre(d)
    return [...screen.getByRole('region', { name: 'Les 7 prochains jours' }).querySelectorAll('li')].map((l) => l.textContent.replace(/\s+/g, ' '))
  }
  const absence = (equipe, libelle) => ({ libelle, installation_id: null, equipe, a_deplacer: false, jour_rang: null, jour_total: null })
  const pose = (libelle, id, plus = {}) => ({ libelle, installation_id: id, equipe: 'Équipe Hamza', a_deplacer: false, jour_rang: null, jour_total: null, ...plus })

  it('une absence de cinq jours est une plage, pas cinq lignes', () => {
    const l = absence('Équipe Youssef', 'Équipe Youssef en congé')
    expect(semaine(['25', '26', '27', '28', '29'].map((n) => ({ date: `2026-12-${n}`, lignes: n === '27' ? [pose('Villa A, pose', 1), l] : [l] }))))
      .toEqual(["Ven. 25Équipe Youssef en congé jusqu'à mardi 29", 'Dim. 27Villa A, pose'])
  })

  it('absence qui touche le bord de la fenêtre : « au moins », ou la vraie fin quand elle est servie', () => {
    const jours = ['30', '31'].map((n) => ({ date: `2026-12-${n}`, lignes: [absence('Équipe Karim', 'Équipe Karim indisponible')] }))
    expect(semaine(jours)).toEqual(["Mer. 30Équipe Karim indisponible jusqu'à jeudi 31 au moins"])
    screen.getByRole('region', { name: 'Les 7 prochains jours' }).remove()
    expect(semaine(jours, { detail: [{ equipe_id: 3, nom: 'Équipe Karim', initiale: 'K', statut: 'indisponible', motif: null, jusquau: '2027-01-04' }] }))
      .toEqual(["Mer. 30Équipe Karim indisponible jusqu'à lundi 4"])
  })

  it('la semaine commence demain ; aucune ligne « Auj. »', () => {
    expect(semaine([{ date: '2026-12-24', lignes: [absence('Équipe Karim', 'Équipe Karim indisponible')] }, { date: '2026-12-25', lignes: [pose('Villa A, pose', 1)] }]))
      .toEqual(['Ven. 25Villa A, pose'])
    screen.getByRole('region', { name: 'Les 7 prochains jours' }).remove()
    expect(semaine([{ date: '2026-12-24', lignes: [pose('Villa Idrissi, Pose', 2, { equipe: null })] }])).toEqual([])
    expect(screen.getByText('Rien de prévu sur les 7 prochains jours.')).toBeInTheDocument()
  })

  it('« (à déplacer) » ne vise pas la pose déjà commencée, mais l\'autre chantier du jour', () => {
    expect(semaine([{ date: '2026-12-28', lignes: [pose('Usine Atlas Plast, jour 4', 105, { a_deplacer: true, jour_rang: 4, jour_total: 4 }), pose('Riad Fassi, Pose', 103, { a_deplacer: true })] }]))
      .toEqual(['Lun. 28Usine Atlas Plast, jour 4 · Riad Fassi, pose (à déplacer)'])
  })

  it('« Pas encore parti » est neutre', () => {
    expect(regle(".chantiers-v2 .ch-auj__etat[data-statut='pas_parti']")).toMatch(/color:\s*var\(--ch-texte-2\)/)
  })

  it('la recherche de tout l\'ERP reçoit le texte tapé ; une fiche ouverte d\'ici sait où revenir', async () => {
    installationsApi.getInstallations.mockReset().mockResolvedValue({ data: { count: 0, results: [] } })
    rendre(exemple())
    const utilisateur = userEvent.setup()
    await utilisateur.type(screen.getByRole('searchbox'), 'riad')
    reportingApi.search.mockReset().mockResolvedValue({ data: { groups: [{ type: 'devis', label: 'Devis', results: [{ id: 9, label: 'DEV-009', sublabel: 'Riad Fassi' }] }] } })
    await utilisateur.click(await screen.findByRole('button', { name: 'Chercher dans tout l\'ERP' }))
    const lien = await screen.findByRole('link', { name: /DEV-009/ })
    expect(reportingApi.search).toHaveBeenCalledWith('riad')
    expect(lien).toHaveAttribute('href', '/ventes/devis?devis=9')
    expect(screen.getByRole('searchbox')).toHaveValue('riad')
    await utilisateur.clear(screen.getByRole('searchbox'))
    await utilisateur.type(screen.getByRole('searchbox'), 'riad{Enter}')
    expect(screen.getByTestId('ou')).toHaveAttribute('data-retour', '/chantiers/aujourdhui')
  })

  it('carte sur site : « 5 points à faire » ne redit pas la check-list ; le type s\'écrit en minuscule, un sigle reste', () => {
    const d = exemple()
    d.sur_le_terrain[0] = { ...d.sur_le_terrain[0], libelle: 'Pose', a_faire: '5 points à faire' }
    d.sur_le_terrain[1] = { ...d.sur_le_terrain[1], libelle: 'SAV' }
    const { container } = rendre(d)
    const cartes = container.querySelectorAll('.ch-auj__terrain .ch-auj__equipe')
    expect(cartes[0].textContent).toContain('pose, jour 2 sur 4')
    expect(cartes[0].textContent).not.toContain('points à faire')
    expect(cartes[1].textContent).toContain('SAV')
  })

  it('le bas des tuiles dit toujours quelque chose', () => {
    const pied = (nom, d) => { const v = rendre(d); const t = screen.getByRole('region', { name: nom }).querySelector('.ch-auj__pied')?.textContent; v.unmount(); return t }
    const d = exemple()
    d.equipes_sorties = { sorties: 1, total: 3, detail: [{ equipe_id: 1, nom: 'Équipe Hamza', statut: 'sur_site' }, { equipe_id: 2, nom: 'Équipe Youssef', statut: 'dispo' }, { equipe_id: 3, nom: 'Équipe Karim', statut: 'dispo' }] }
    d.sur_le_terrain[1].statut = 'pas_parti'
    expect(pied('Équipes sorties', d)).toBe('Karim\u00a0:\u00a0sans\u00a0chantier · Youssef\u00a0:\u00a0pas\u00a0encore\u00a0partie')
    d.sur_le_terrain[1].statut = 'rentre'
    expect(pied('Équipes sorties', d)).toBe('Karim\u00a0:\u00a0sans\u00a0chantier · Youssef\u00a0:\u00a0rentrée')
    d.equipes_sorties = { sorties: 1, total: 1, detail: [{ equipe_id: 1, nom: 'Équipe Hamza', statut: 'sur_site' }] }
    expect(pied('Équipes sorties', d)).toBe('Toutes les équipes sont sorties')
    d.synthese.prets_a_poser = { nombre: 0, chantiers: [] }
    d.synthese.prets_a_dater = { nombre: 0, chantiers: [] }
    expect(pied('Prêts à poser', d)).toBe('6 à compléter : acompte, matériel, équipe ou accord du client')
    d.synthese.par_etape = []
    expect(pied('Prêts à poser', d)).toBe('Aucun chantier à poser')
  })

  it('le titre d\'un dialogue ouvert d\'ici garde sa marge haute', () => {
    expect(regle("body:has(.ch-auj) [role='dialog'].safe-top")).toMatch(/padding-top:\s*max\(20px/)
  })
})
