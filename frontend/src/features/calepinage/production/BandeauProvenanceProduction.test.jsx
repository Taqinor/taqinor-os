/* CALX65 — le bandeau de provenance des deux productions dans l'atelier.

   Ce qui est prouvé ici (Done, PLAN2.md) : sans simulation, UNE SEULE
   mention (celle de l'estimation rapide, avec le mot « forfaitaires ») ;
   avec simulation, les DEUX valeurs et leurs DEUX provenances sont visibles
   côte à côte — les chiffres viennent tels quels du contrat
   `apps/calepinage/contract_samples/calepinage_resultat.json` (PACT10/13 —
   `reponseContrat`, jamais une charge utile écrite à la main). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { exempleContrat, fichierContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { formatNumber } from '../../../lib/format'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { resultat: vi.fn(), explications: vi.fn(), pertes: vi.fn(), designContext: vi.fn() }, parametres: { get: vi.fn() } },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import calepinageApi from '../../../api/calepinageApi'
import { PVGIS_LIVE_LOSS_PCT } from '@rooflib/systemLoss'
import BandeauProvenanceProduction, {
  BandeauBorneHaute, EcartPvgis, IncertitudeSigma, ReglagesUtilises, SourceMeteo, Suppose,
} from './BandeauProvenanceProduction'
import { estIncomplet, nomDeComposante } from './BandeauProvenanceProduction.helpers'
import { libelleSource } from './DiagrammePertes.helpers'
import { plansDesPans, productionHorsPose } from '../productionDeLaPose'
import { LIBELLES_REGLAGES } from '../reglages/profilDepart'
import EtapeResultats from '../atelier/coque/etapes/EtapeResultats'

const servir = (variante) => {
  calepinageApi.calepinages.resultat
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', variante))
}

const rendre = () => render(
  <MemoryRouter><BandeauProvenanceProduction calepinageId={1} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('BandeauProvenanceProduction (CALX65)', () => {
  it('sans simulation : une seule mention, sans PVGIS tant que la carte ne dit pas qu’il a répondu', async () => {
    servir('exemple_vide')
    rendre()

    const bandeau = await screen.findByTestId('calx65-bandeau')
    // R81 — jamais simulé : la mention ne parle pas de simulation (« avant la simulation » n'a de sens que si une
    // simulation suit — et la moitié « Simulation » n'existe pas ici).
    expect(within(bandeau).getByTestId('calx65-rapide').textContent).toBe("Estimation rapide de l'atelier")
    expect(bandeau.textContent).not.toMatch(/simulation/i)
    // UNE SEULE mention (Done) : la moitié « Simulation » n'existe pas.
    expect(within(bandeau).queryByTestId('calx65-simulation')).toBeNull()
  })

  // T4-X8-013 — lu AVANT la simulation, le bandeau disait « avant la simulation » pendant que l'étape Résultats montrait la
  // production simulée : il reprend le résultat que Résultats publie, sans seconde lecture.
  it('T4-X8-013 — le résultat publié par l’étape Résultats remplace une lecture faite avant la simulation', async () => {
    servir('exemple_vide')
    const { publierResultat } = await import('../atelier/simulationFraiche')
    rendre()
    await screen.findByTestId('calx65-bandeau')
    expect(screen.queryByTestId('calx65-simulation')).toBeNull()
    act(() => publierResultat(1, exempleContrat('calepinage', 'calepinage_resultat')))
    expect(await screen.findByTestId('calx65-simulation')).toHaveTextContent(/P50 13.000 kWh\/an/)
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
    // R81 — la simulation que le serveur lance seul après un enregistrement s'affiche : le bandeau ne dit plus, dans la
    // même phrase, « avant la simulation » et « Simulation : P50 ».
    expect(screen.getByTestId('calx65-bandeau')).not.toHaveTextContent(/avant la simulation/)
    expect(screen.getByTestId('calx65-rapide').textContent).toBe("Estimation rapide de l'atelier")
  })

  /* ACAL894 — la provenance de la carte (`data-source-prod` de #rp9-reco-why). */
  const carte = (source) => {
    const el = document.createElement('p')
    el.id = 'rp9-reco-why'
    el.dataset.sourceProd = source
    document.body.appendChild(el)
    return el
  }
  afterEach(() => { document.getElementById('rp9-reco-why')?.remove() })

  it('P95-11 — P50 servi à 0 : « non calculée », ni zéro ni écart de −100 % face au devis', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_resultat')
    reponse.data.production.total.p50_kwh = 0
    reponse.data.ecart_devis = { devis: 7, reference: 'DEV-1', production_devis_kwh: 6744, ecart_pct: -100, recu: true }
    calepinageApi.calepinages.resultat.mockResolvedValue(reponse)
    rendre()
    const bandeau = await screen.findByTestId('calx65-bandeau')
    expect(await within(bandeau).findByTestId('acal-ecart-devis')).toHaveTextContent('écart non calculé')
    expect(bandeau).not.toHaveTextContent(/P50 0|100/)
  })

  it('table par latitude ⇒ ni PVGIS ni 20 %', async () => {
    carte('(production estimée — table par latitude)')
    servir('exemple_vide')
    rendre()
    const rapide = await screen.findByTestId('calx65-rapide')
    expect(rapide).not.toHaveTextContent('PVGIS')
    expect(rapide).not.toHaveTextContent('20 %')
  })

  it('PVGIS répondu ⇒ PVGIS et la perte réellement passée au service', async () => {
    carte('(production affinée via PVGIS au GPS exact)')
    servir('exemple_vide')
    rendre()
    expect(await screen.findByTestId('calx65-rapide')).toHaveTextContent(
      `Estimation rapide (PVGIS PVcalc, pertes forfaitaires ${PVGIS_LIVE_LOSS_PCT} %)`,
    )
  })

  // Rejeu 24 — une pose qui a des panneaux, simulée à 0 kWh : le bandeau dit la raison, jamais « P50 0 kWh/an ».
  it('rejeu 24 — P50 servi à 0 avec des panneaux : la raison en clair, jamais « P50 0 kWh/an »', async () => {
    servir('exemple_vide')
    const { publierResultat } = await import('../atelier/simulationFraiche')
    rendre()
    await screen.findByTestId('calx65-bandeau')
    const nul = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat')))
    nul.production.total.p50_kwh = 0
    act(() => publierResultat(1, nul))
    const simulation = await screen.findByTestId('calx65-simulation')
    expect(simulation).not.toHaveTextContent(/P50 0 kWh/)
    expect(simulation).toHaveTextContent('Aucune production trouvée : le raccordement des panneaux à l’onduleur est à corriger')
  })

  it('D-ACAL-120 — la « chaîne de pertes du » est le jour du Maroc, quel que soit le fuseau du poste', async () => {
    servir('exemple_vide')
    const { publierResultat } = await import('../atelier/simulationFraiche')
    rendre()
    await screen.findByTestId('calx65-bandeau')
    const tard = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat')))
    tard.calcule_le = '2026-12-24T23:30:00Z'
    act(() => publierResultat(1, tard))
    expect(await screen.findByTestId('calx65-simulation')).toHaveTextContent('chaîne de pertes du 24/12/2026')
  })

  it('simulation périmée (CALX70, `production` publiée null) : une seule mention aussi', async () => {
    servir('exemple_perime')
    rendre()

    await screen.findByTestId('calx65-bandeau')
    expect(screen.queryByTestId('calx65-simulation')).toBeNull()
  })

  it('avec simulation : les deux valeurs et leurs deux provenances, côte à côte', async () => {
    servir('exemple')
    rendre()

    const bandeau = await screen.findByTestId('calx65-bandeau')
    // Les DEUX mentions sont visibles ENSEMBLE (le même bandeau), jamais l'une
    // à la place de l'autre.
    expect(within(bandeau).getByTestId('calx65-rapide')).toHaveTextContent('Estimation rapide')
    expect(bandeau).not.toHaveTextContent(/avant la simulation/) // R81
    const simulation = within(bandeau).getByTestId('calx65-simulation')
    expect(simulation).toHaveTextContent('P50')
    // `formatNumber` insère une espace fine insécable dans « 13 000 » :
    // `getByText` normalise cette espace en comparant, `toHaveTextContent`
    // sur la chaîne attendue ne le ferait pas (piège banqué en lane).
    expect(within(simulation).getByText(/13.000 kWh\/an/)).toBeInTheDocument()
    expect(simulation).toHaveTextContent('chaîne de pertes du')
    // `calcule_le` de l'exemple : 2026-09-19T11:30:00Z → 19/09/2026 (formatDate).
    expect(simulation).toHaveTextContent('19/09/2026')

    const lien = within(simulation).getByTestId('calx65-lien-production')
    expect(lien).toHaveAttribute('href', '/calepinage/1?onglet=production')
    // R2-06 — un total complet ne porte aucune mention de borne haute.
    expect(within(simulation).queryByTestId('calx65-borne-haute')).toBeNull()
  })

  it('R2-06 : un P50 incomplet porte « borne haute » dans la ligne Simulation', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    const incomplet = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute').production.total
    reponse.data.production.total = { ...reponse.data.production.total, ...incomplet }
    calepinageApi.calepinages.resultat.mockResolvedValue(reponse)
    rendre()

    const simulation = await screen.findByTestId('calx65-simulation')
    expect(within(simulation).getByTestId('calx65-borne-haute')).toHaveTextContent(/borne haute/i)
  })
})

/* ACAL52 — le bandeau commun de borne haute et les réglages utilisés. */
describe('BandeauBorneHaute / ReglagesUtilises (ACAL52)', () => {
  const borneHaute = exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute')

  it('lien vers les réglages', () => {
    render(<MemoryRouter><BandeauBorneHaute total={borneHaute.production.total} /></MemoryRouter>)

    expect(screen.getByTestId('acal52-lien-reglages'))
      .toHaveAttribute('href', '/calepinage/reglages#calx69-section-simulation')
    expect(screen.getByTestId('acal52-mention')).toHaveTextContent('3 pertes non renseignées')
  })

  it('ACAL1968 — la mention annonce N pertes, la liste dit QUELLES sont celles du socle (jamais « 10 » pour une ligne sans le dire)', () => {
    const servi = { ...borneHaute.production.total, mention: 'borne haute — 10 pertes non renseignées',
      socle_manquant: ['qualite_module'] }
    render(<MemoryRouter><BandeauBorneHaute total={servi} /></MemoryRouter>)

    // La phrase servie reste telle quelle ; la liste est introduite comme la part du socle qui bloque P75/P90/P95.
    expect(screen.getByTestId('acal52-mention')).toHaveTextContent('borne haute — 10 pertes non renseignées')
    expect(screen.getByTestId('acal52-socle-titre')).toHaveTextContent('Parmi elles, celles qui bloquent P75, P90 et P95 :')
    expect(within(screen.getByTestId('acal52-socle-manquant')).getAllByRole('listitem')).toHaveLength(1)
  })

  it('ACAL2037 — le N de la mention est la longueur de la liste affichée (mention servie, et repli du décompte)', () => {
    const nombreAnnonce = () => Number(/(\d+) pertes?/.exec(screen.getByTestId('acal52-mention').textContent)[1])
    const tailleListe = () => within(screen.getByTestId('acal52-socle-manquant')).getAllByRole('listitem').length
    const servie = { ...borneHaute.production.total, mention: 'borne haute — 1 perte non renseignée',
      socle_manquant: ['qualite_module'] }
    const { unmount } = render(<MemoryRouter><BandeauBorneHaute total={servie} /></MemoryRouter>)
    expect(nombreAnnonce()).toBe(tailleListe())
    unmount()

    // Sans mention servie, l'écran compte lui-même : toujours la liste qu'il montre.
    const sansMention = { ...servie, mention: '', socle_manquant: ['qualite_module', 'lid'] }
    render(<MemoryRouter><BandeauBorneHaute total={sansMention} /></MemoryRouter>)
    expect(tailleListe()).toBe(2)
    expect(nombreAnnonce()).toBe(tailleListe())
  })

  it('complet ou jamais simulé : aucun bandeau', () => {
    const complet = exempleContrat('calepinage', 'calepinage_resultat', 'exemple').production.total
    const vide = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide').production.total
    expect(estIncomplet(complet)).toBe(false)
    expect(estIncomplet(vide)).toBe(false)
    expect(estIncomplet(borneHaute.production.total)).toBe(true)
    render(<MemoryRouter><BandeauBorneHaute total={complet} /></MemoryRouter>)
    expect(screen.queryByTestId('acal52-borne-haute')).toBeNull()
  })

  it('réglages utilisés listés', () => {
    render(<ReglagesUtilises simulation={borneHaute.simulation} />)

    const lignes = screen.getAllByTestId('acal52-reglage')
    expect(lignes).toHaveLength(Object.keys(borneHaute.simulation.reglages_utilises).length)
    // ACAL1654 (R44) — le nom de l'écran des réglages et la source dite en clair, jamais la clé ni le code servi.
    expect(lignes[1]).toHaveTextContent('Tolérance d’écart admise face à PVGIS')
    expect(lignes[1]).toHaveTextContent('3')
    expect(lignes[1]).toHaveTextContent('Réglage société')
    expect(lignes[1].textContent).not.toMatch(/tolerance_validation_pct|societe/)
  })
})

/* ENF15 — les moitiés CLIENTES des contrats `calepinage_meteo.json` (CALX143)
   et `calepinage_incertitude.json` (CALX144) : chaque valeur affichée est celle
   de l'exemple committé, jamais une charge écrite à la main. */
describe('SourceMeteo — date d’obtention (D-ACAL-120)', () => {
  it('« obtenue_le » est le jour du Maroc, quel que soit le fuseau du poste', () => {
    render(<SourceMeteo meteo={{ ...exempleContrat('calepinage', 'calepinage_meteo', 'exemple').meteo, obtenue_le: '2026-12-24T23:30:00Z' }} />)
    expect(document.body).toHaveTextContent('24/12/2026')
    expect(document.body).not.toHaveTextContent('25/12/2026')
  })
})

describe('SourceMeteo — deuxième source météo (ACAL745)', () => {
  const meteoDe = (variante) => exempleContrat('calepinage', 'calepinage_meteo', variante).meteo

  it("la ligne dit l'écart annuel servi, le détail mensuel est replié (12 mois), sans verdict", () => {
    const meteo = meteoDe('exemple')
    render(<SourceMeteo meteo={meteo} />)
    const c = meteo.comparaison_base
    const ligne = screen.getByTestId('acal745-ecart')
    expect(ligne.textContent).toContain(`Deuxième source météo (${c.base_comparee})`)
    expect(ligne.textContent).toContain(`par rapport à ${c.base_principale}`)
    expect(ligne.textContent.replace(/\s/g, ' ')).toContain('9,7 %')
    expect(screen.getByTestId('acal745-mensuel')).not.toHaveAttribute('open')
    expect(screen.getAllByTestId(/^acal745-mois-/)).toHaveLength(12)
    expect(ligne.textContent).not.toMatch(/bon|mauvais/i)
  })

  it('ecart_pct null : « non comparée » et le motif servi', () => {
    // Cette variante ne porte que `comparaison_base` : posée sur la source complète.
    const meteo = { ...meteoDe('exemple'), ...meteoDe('exemple_comparaison_sans_ecart') }
    render(<SourceMeteo meteo={meteo} />)
    expect(screen.getByTestId('acal745-ecart')).toHaveTextContent('Deuxième source météo non comparée :')
    expect(screen.getByTestId('acal745-ecart')).toHaveTextContent(meteo.comparaison_base.motif)
    expect(screen.queryByTestId('acal745-mensuel')).toBeNull()
  })

  it('comparaison_base absent : rien', () => {
    const meteo = { ...meteoDe('exemple') }
    delete meteo.comparaison_base
    render(<SourceMeteo meteo={meteo} />)
    expect(screen.queryByTestId('acal745-ecart')).toBeNull()
  })
})

/* ACAL746 (D-ACAL-81) — la comparaison NASA POWER servie tient en UNE ligne à côté de PVGIS-ERA5 ; PVGIS reste la
   source du chiffre ; quand le service ne répond pas, le motif servi, mot pour mot. */
describe('SourceMeteo — comparaison NASA POWER (ACAL746)', () => {
  const meteoDe = (variante) => exempleContrat('calepinage', 'calepinage_meteo', variante).meteo

  it('NASA répond : une ligne avec les deux irradiations servies et l’écart, PVGIS nommé source du chiffre', () => {
    const meteo = meteoDe('exemple')
    const nasa = meteo.comparaison_nasa_power
    render(<SourceMeteo meteo={meteo} />)
    const ligne = screen.getByTestId('acal746-nasa')
    const texte = ligne.textContent.replace(/\s/g, ' ')
    expect(texte).toContain('NASA POWER')
    expect(texte).toContain('1 842')
    expect(texte).toContain('1 850')
    expect(texte).toMatch(/[-−]0,4 %/)
    expect(texte).toContain('PVGIS reste la source du chiffre')
    expect(nasa.ecart_pct).toBe(-0.43)
  })

  it('NASA injoignable : « non comparée » et le motif servi, aucun chiffre inventé', () => {
    const meteo = { ...meteoDe('exemple'), ...meteoDe('exemple_comparaison_sans_ecart') }
    expect(meteo.comparaison_nasa_power.ecart_pct).toBeNull()
    render(<SourceMeteo meteo={meteo} />)
    const ligne = screen.getByTestId('acal746-nasa')
    expect(ligne).toHaveTextContent('NASA POWER non comparée :')
    if (meteo.comparaison_nasa_power.motif) expect(ligne).toHaveTextContent(meteo.comparaison_nasa_power.motif)
    expect(ligne.textContent).not.toMatch(/kWh\/m²/)
  })

  it('comparaison_nasa_power absent ou null : rien', () => {
    render(<SourceMeteo meteo={{ ...meteoDe('exemple'), comparaison_nasa_power: null }} />)
    expect(screen.queryByTestId('acal746-nasa')).toBeNull()
  })
})

describe('SourceMeteo / IncertitudeSigma (ENF15)', () => {
  it('la source météo affiche les clés servies, « non publié » pour un null', () => {
    const { meteo } = exempleContrat('calepinage', 'calepinage_meteo')
    render(<SourceMeteo meteo={meteo} />)
    const bloc = screen.getByTestId('enf15-source-meteo')
    expect(bloc).toHaveTextContent(meteo.service)
    expect(bloc).toHaveTextContent(meteo.base_rayonnement)
    expect(bloc).toHaveTextContent(meteo.base_meteo)
    expect(bloc).toHaveTextContent(meteo.fenetre_annees)
    expect(bloc).toHaveTextContent(meteo.heure.fuseau_site)
    expect(bloc).toHaveTextContent(`${meteo.horizon.origine} (${meteo.horizon.base_horizon})`)
  })

  it('le mode se dit en mots : « Année type (TMY) », jamais « tmy »', () => {
    const { meteo } = exempleContrat('calepinage', 'calepinage_meteo')
    render(<SourceMeteo meteo={{ ...meteo, mode: 'tmy' }} />)
    const bloc = screen.getByTestId('enf15-source-meteo')
    expect(bloc).toHaveTextContent('Année type (TMY)')
    expect(bloc.textContent).not.toMatch(/(^|[^(A-Za-z])tmy/)
  })

  it('sans simulation (exemple_vide) : aucun bloc météo', () => {
    const { meteo } = exempleContrat('calepinage', 'calepinage_meteo', 'exemple_vide')
    render(<SourceMeteo meteo={meteo} />)
    expect(screen.queryByTestId('enf15-source-meteo')).toBeNull()
  })

  it('σ composé : une ligne par composante sourcée, méthode et portée nommées', () => {
    const { incertitude } = exempleContrat('calepinage', 'calepinage_incertitude')
    render(<IncertitudeSigma incertitude={incertitude} />)
    // ACAL1672 — les composantes citées avec leur source sont À L'ÉCRAN (bloc ouvert), pas seulement le σ total.
    expect(screen.getByTestId('enf15-incertitude')).toHaveAttribute('open')
    const lignes = screen.getAllByTestId('enf15-composante')
    expect(lignes).toHaveLength(incertitude.composantes.length)
    incertitude.composantes.forEach((c, i) => {
      // ACAL1654 (R44) — le nom de la composante et sa source en mots, jamais les codes servis.
      expect(lignes[i]).toHaveTextContent(nomDeComposante(c.nom))
      expect(lignes[i]).toHaveTextContent(libelleSource(c.source))
      expect(lignes[i].textContent).not.toContain(c.nom)
    })
    const bloc = screen.getByTestId('enf15-incertitude')
    expect(bloc).toHaveTextContent(incertitude.methode)
    expect(bloc).toHaveTextContent(`portée ${incertitude.portee}`)
    expect(screen.queryByTestId('enf15-incertitude-refus')).toBeNull()
  })

  it('σ : colonnes espacées (px-3 sur chaque cellule) et Référence bornée, texte entier au survol (R87 D5)', () => {
    const { incertitude } = exempleContrat('calepinage', 'calepinage_incertitude')
    const longue = 'Reference anglaise tres longue : Photovoltaic Performance Modeling Collaborative, performance uncertainty, section 4.2'
    const composantes = incertitude.composantes.map((c, i) => (i === 0 ? { ...c, reference: longue } : c))
    render(<IncertitudeSigma incertitude={{ ...incertitude, composantes }} />)
    const table = within(screen.getByTestId('enf15-incertitude')).getByRole('table')
    // jamais « σSource » / « 1,6 %PVGIS » : chaque en-tête et chaque cellule porte 12 px de marge de chaque côté.
    table.querySelectorAll('th, td').forEach((cellule) => expect(cellule.className).toMatch(/\bpx-3\b/))
    // défilement horizontal propre plutôt qu'un débordement de la carte
    expect(table.parentElement.className).toMatch(/overflow-x-auto/)
    const reference = within(screen.getAllByTestId('enf15-composante')[0]).getByTestId('enf15-reference')
    expect(reference.className).toMatch(/\btruncate\b/)
    expect(reference).toHaveAttribute('title', longue)
    expect(reference).toHaveTextContent(longue)
  })

  it('σ refusé : le motif du serveur mot pour mot, aucun σ inventé', () => {
    const { incertitude } = exempleContrat('calepinage', 'calepinage_incertitude', 'exemple_sigma_refuse')
    render(<IncertitudeSigma incertitude={incertitude} />)
    expect(screen.getByTestId('enf15-incertitude-refus')).toHaveTextContent(incertitude.motif_refus)
    expect(screen.getByTestId('enf15-incertitude')).toHaveTextContent('non composée')
    expect(screen.queryByTestId('enf15-composante')).toBeNull()
  })
})

/* ACAL1654 (R44) — « Réglages utilisés » avec la FORME RÉELLE servie (réponse `resultat/` d'un calepinage simulé, réduite :
   références raccourcies, aucune donnée de client) : le nom de l'écran des réglages, la valeur avec son unité, la source en
   clair. Jamais la clé technique, « texte », ni un objet JSON. Le registre servi (`GET parametres/`) apporte l'unité. */
describe('ReglagesUtilises — en mots de l’écran (ACAL1654)', () => {
  const ref = 'Profil de départ — PVsyst, extrait cité'
  const reglages = {
    b0_iam: { source: 'texte', valeur: 0.05, reference: ref },
    mode_meteo: { source: 'societe', valeur: 'pluriannuel', reference: 'Choix de la société' },
    albedo_mensuel: { source: 'texte', valeur: 0.2, reference: ref },
    fenetre_annees: { source: 'societe', valeur: [2005, 2023], reference: 'Toute la base disponible' },
    lid_par_techno: {
      source: 'texte',
      valeur: {
        hjt: { pct: 1, source: 'texte', reference: ref },
        perc: { pct: 1.5, source: 'texte', reference: ref },
      },
      reference: ref,
    },
    resolution_minutes: { source: 'texte', valeur: 60, reference: ref },
    thermique_par_pose: {
      source: 'texte',
      valeur: {
        dos_isole: { source: 'texte', uc_w_m2k: 15, uv_w_m3sk: 0, reference: ref },
        pose_libre: { source: 'texte', uc_w_m2k: 29, uv_w_m3sk: 0, reference: ref },
      },
      reference: ref,
    },
    regle_qualite_module: { source: 'texte', valeur: 'quart_pvsyst', reference: ref },
    mismatch_fabricant_pct: { source: 'texte', valeur: 2, reference: ref },
    'electrique_societe.seuil_bas_dc_ac': { source: 'texte', valeur: 1, reference: ref },
  }
  const registre = {
    simulation: [
      { cle: 'mode_meteo', libelle: 'Mode météo', unite: '', libelles: { pluriannuel: 'Plusieurs années réelles' } },
      { cle: 'fenetre_annees', libelle: 'Fenêtre d’années météo', unite: 'années' },
      { cle: 'resolution_minutes', libelle: 'Pas de temps de la simulation', unite: 'minutes' },
      { cle: 'mismatch_fabricant_pct', libelle: 'Mismatch', unite: '%' },
    ],
    electrique_societe: [],
  }
  const ligneDe = (nom) => screen.getAllByTestId('acal52-reglage').find((l) => l.textContent.includes(nom))

  beforeEach(() => { calepinageApi.parametres.get.mockResolvedValue({ data: { registre } }) })

  it('chaque ligne : nom de l’écran, valeur avec unité, source en clair — aucun code ni JSON', async () => {
    render(<ReglagesUtilises simulation={{ reglages_utilises: reglages }} />)
    // L'état chargé : l'unité n'arrive qu'avec le registre servi.
    await waitFor(() => expect(ligneDe('Écarts entre panneaux')).toHaveTextContent('2 %'))
    expect(ligneDe('Pas de temps du calcul')).toHaveTextContent('60 minutes')
    expect(ligneDe('Reflets du verre')).toHaveTextContent('Page publiée')
    expect(ligneDe('Reflets du verre')).toHaveTextContent('0,05')
    expect(ligneDe('Mode météo')).toHaveTextContent('Plusieurs années réelles')
    expect(ligneDe('Mode météo')).toHaveTextContent('Réglage société')
    expect(ligneDe('Fenêtre d’années météo')).toHaveTextContent('de 2005 à 2023')
    expect(ligneDe('Vieillissement de la première année')).toHaveTextContent('Cellules HJT : 1 % · Cellules PERC : 1,5 %')
    expect(ligneDe('Échauffement selon la pose'))
      .toHaveTextContent('Dos isolé : Uc 15 W/m²K, Uv 0 W·s/m³K · Pose libre : Uc 29 W/m²K, Uv 0 W·s/m³K')
    expect(ligneDe('Qualité des panneaux à la sortie d’usine')).toHaveTextContent('Un quart de l’écart, comme PVsyst')
    expect(ligneDe('Taille minimale des panneaux face à l’onduleur')).toBeTruthy()
    const lignes = screen.getAllByTestId('acal52-reglage')
    expect(lignes).toHaveLength(Object.keys(reglages).length)
    lignes.forEach((l) => {
      expect(l.textContent).not.toMatch(/texte|societe|[a-z]+_[a-z_]+|[{}"]/)
    })
  })

  /* ACAL1806 (D-ACAL-233, la v2 fait foi) — les rangées ajoutées après la v2 se lisent comme la maquette les écrit.
     « Taille minimale… » reste : l'un des onze mots validés tels qu'écrits (D-ACAL-79). */
  it('ACAL1806 — Démarrage rapide : salissure, première année et câbles côté panneaux dans les mots de la v2', () => {
    const v2 = readFileSync(join(process.cwd(), '../docs/audits/l5-calepinage/maquettes-v2/DemarrageRapide.dc.html'), 'utf8')
      .replace(/'/g, '’')
    for (const cle of ['salissure_mensuelle_pct', 'lid_par_techno', 'ohmique_dc_conception_pct']) {
      for (const mot of LIBELLES_REGLAGES[cle]) expect(v2).toContain(`>${mot}</span>`)
    }
  })

  it('ACAL2170 — l’infobulle d’une valeur de départ ne dit ni « fondateur » ni numéro de décision', async () => {
    const brute = 'Profil de départ — valeur de départ supposée, acceptée par le fondateur (D-ACAL-82)'
    render(<ReglagesUtilises simulation={{ reglages_utilises: { mismatch_fabricant_pct: { source: 'texte', valeur: 2, reference: brute } } }} />)
    await waitFor(() => expect(ligneDe('Écarts entre panneaux')).toHaveTextContent('2 %'))
    const titre = ligneDe('Écarts entre panneaux').querySelector('[title]').getAttribute('title')
    expect(titre).not.toMatch(/fondateur|D-ACAL/i)
    expect(titre).toContain('retenue')
  })

  it('registre illisible : les noms et les sources restent en clair, la valeur sans unité (jamais fausse)', async () => {
    calepinageApi.parametres.get.mockRejectedValue(new Error('indisponible'))
    render(<ReglagesUtilises simulation={{ reglages_utilises: { mismatch_fabricant_pct: reglages.mismatch_fabricant_pct } }} />)
    await waitFor(() => expect(calepinageApi.parametres.get).toHaveBeenCalled())
    const ligne = screen.getByTestId('acal52-reglage')
    expect(ligne).toHaveTextContent('Écarts entre panneaux')
    expect(ligne).toHaveTextContent('Page publiée')
    expect(ligne.textContent).not.toMatch(/%/)
  })
})

/* ACAL405 — une référence du profil de départ ⇒ « valeur publiée, non mesurée ». */
describe('ReglagesUtilises — valeur publiée (ACAL405)', () => {
  const simulation = (reference) => ({
    reglages_utilises: { b0_iam: { valeur: 0.05, source: 'texte', reference } },
  })

  it('une référence du profil de départ ajoute la mention', () => {
    render(<ReglagesUtilises simulation={simulation('Profil de départ — PVsyst : bo = 0.05')} />)
    expect(screen.getByTestId('acal405-publiee')).toHaveTextContent('valeur publiée, non mesurée')
  })

  it('une saisie ordinaire n’en porte pas', () => {
    render(<ReglagesUtilises simulation={simulation('mesuré sur site')} />)
    expect(screen.queryByTestId('acal405-publiee')).toBeNull()
  })
})

/* ACAL854 — l'écart à PVGIS servi (`validation`), signé, une décimale. */
describe('EcartPvgis (ACAL854)', () => {
  // `pertes_totales` (ACAL1606) est servi par le bloc `validation` de la simulation (contrat `calepinage_simulation.json`).
  const validation = exempleContrat('calepinage', 'calepinage_simulation', 'exemple').validation
  const rendreEcart = (v) => render(<MemoryRouter><EcartPvgis validation={v} /></MemoryRouter>)

  it('écart servi ⇒ la ligne, signe compris', () => {
    rendreEcart(validation)
    expect(screen.getByTestId('acal854-ecart-pvgis').textContent.replace(/\s/g, ' '))
      .toContain('Comparé à PVGIS au même endroit, à pertes système égales : −2,0 %') // `validation.pertes_totales.egales` servi
    expect(screen.queryByTestId('acal854-sans-verdict')).toBeNull()
    expect(screen.getByTestId('acal854-ecart-pvgis')).not.toHaveTextContent('PVcalc')
  })

  it('Demande croisée — « à pertes système égales » seulement quand le serveur le dit (`pertes_totales.egales`)', () => {
    const { unmount } = rendreEcart({ ...validation, pertes_totales: { ...validation.pertes_totales, egales: false } })
    expect(screen.getByTestId('acal854-ecart-pvgis').textContent.replace(/\s/g, ' '))
      .toContain('Comparé à PVGIS au même endroit : −2,0 %')
    expect(screen.getByTestId('acal854-ecart-pvgis')).not.toHaveTextContent('pertes système égales')
    unmount()
    const { pertes_totales: _omis, ...sansBloc } = validation // clé absente : rien n'est affirmé
    rendreEcart(sansBloc)
    expect(screen.getByTestId('acal854-ecart-pvgis')).not.toHaveTextContent('pertes système égales')
  })

  it('ACAL1933 — les étapes que PVGIS compte et que nous omettons sont nommées (`omises_vs_pvgis`), sans « pertes égales »', () => {
    rendreEcart({
      ...validation,
      pertes_totales: {
        ...validation.pertes_totales,
        egales: false,
        omises_vs_pvgis: [{ etape: 'chaleur', libelle: 'Chaleur', designation: 'la chaleur des panneaux' }],
      },
    })
    expect(screen.getByTestId('acal854-ecart-pvgis').textContent.replace(/\s/g, ' '))
      .toContain('Comparé à PVGIS au même endroit, sans la chaleur des panneaux, que PVGIS compte : −2,0 %')
    expect(screen.getByTestId('acal854-ecart-pvgis')).not.toHaveTextContent('pertes système égales')
  })

  it('sans tolérance ⇒ « écart publié sans verdict » et le lien vers le réglage', () => {
    rendreEcart({ ...validation, tolerance_pct: null, verdict: null })
    expect(screen.getByTestId('acal854-sans-verdict')).toHaveTextContent('écart publié sans verdict')
    expect(screen.getByTestId('acal854-lien-tolerance'))
      .toHaveAttribute('href', '/calepinage/reglages#calx69-tolerance_validation_pct')
  })

  it('écart nul (aucune simulation) ⇒ rien', () => {
    rendreEcart(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime').validation)
    expect(screen.queryByTestId('acal854-ecart-pvgis')).toBeNull()
    rendreEcart({ ...validation, ecart_pct: null })
    expect(screen.queryByTestId('acal854-ecart-pvgis')).toBeNull()
  })
})

/* ACAL855 — le voyant suit le verdict SERVI, tolérance nommée. */
describe('EcartPvgis — voyant (ACAL855)', () => {
  const validation = exempleContrat('calepinage', 'calepinage_resultat', 'exemple').validation
  const voyant = (v) => {
    render(<MemoryRouter><EcartPvgis validation={v} /></MemoryRouter>)
    return screen.queryByTestId('acal855-voyant')
  }

  it('dans la tolérance ⇒ vert, tolérance servie', () => {
    const v = voyant(validation)
    expect(v).toHaveAttribute('data-verdict', 'vert')
    expect(v.textContent.replace(/\s/g, ' ')).toContain('Dans la tolérance de ±5 % réglée par votre société')
    expect(screen.queryByTestId('acal855-lien-pertes')).toBeNull()
  })

  it('hors tolérance ⇒ orange, lien vers les Pertes, avertissement servi une fois', () => {
    const v = voyant({ ...validation, verdict: 'hors_tolerance', avertissement: 'écart hors tolérance servi' })
    expect(v).toHaveAttribute('data-verdict', 'orange')
    expect(v.textContent.replace(/\s/g, ' ')).toContain('Hors de la tolérance de ±5 %')
    expect(screen.getByTestId('acal855-lien-pertes')).toHaveAttribute('href', '/?onglet=pertes')
    expect(screen.getAllByText('écart hors tolérance servi')).toHaveLength(1)
  })

  it('sans verdict ⇒ aucun voyant', () => {
    expect(voyant({ ...validation, verdict: null, tolerance_pct: null })).toBeNull()
  })
})

/* ACAL698 — la prop facultative `ouvert` pilote le <details>. */
describe('Suppose — « Ce qui est supposé » (ACAL980)', () => {
  const contrat = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide').suppose

  it('liste chaque repli avec son libellé servi et le champ à renseigner', () => {
    render(<Suppose suppose={contrat} />)
    const bloc = screen.getByTestId('acal980-suppose')
    expect(bloc).toHaveTextContent('Ce qui est supposé')
    // ACAL1648 — la phrase que le serveur sert (`services/suppositions.py::_libelle_longueur`, onduleur à choisir).
    expect(within(bloc).getByTestId('acal980-longueur_chaine_dossier')).toHaveTextContent(
      "Choisissez l'onduleur pour vérifier la longueur des chaînes (16 modules par défaut, à confirmer)",
    )
    expect(within(bloc).getByTestId('acal980-allee_par_defaut')).toHaveTextContent(
      // Critique O (A3) — l'allée servie (0,60 m du moteur) est une valeur présente : à vérifier, pas « à renseigner ».
      "À vérifier : panneau Allées de l'atelier (largeur de l'allée technique)",
    )
  })

  // Lot 22 (ACAL1648) — la ligne de longueur de chaîne a un TITRE et son « ? » (clé du registre servi) ; aucune
  // phrase de développeur ne reste à l'écran.
  it('la ligne de longueur de chaîne porte un titre et son « ? »', () => {
    render(<Suppose suppose={contrat} />)
    const ligne = screen.getByTestId('acal980-longueur_chaine_dossier')
    expect(within(ligne).getByTestId('acal980-titre')).toHaveTextContent('Longueur des chaînes')
    expect(ligne.querySelector('[data-grandeur="production.longueur_chaine"]')).not.toBeNull()
    expect(ligne).not.toHaveTextContent(/repli assumé|jamais présenté|dossier \(/)
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    expect(registre.map((e) => e.cle)).toContain('production.longueur_chaine')
  })

  // Lot 22 (réponse n° 7) — sans longueur servie (contact sans onduleur choisi) : « à confirmer », SANS chiffre ;
  // une longueur servie reste affichée.
  it('sans longueur servie : « Longueur des chaînes à confirmer », aucun chiffre', () => {
    const sans = [{
      code: 'longueur_chaine_dossier', libelle: "Choisissez l'onduleur pour vérifier la longueur des chaînes",
      valeur: null, champ: 'fiche technique du module et de l\'onduleur', cible: { onglet: 'fiches' },
    }]
    render(<Suppose suppose={sans} />)
    const ligne = screen.getByTestId('acal980-longueur_chaine_dossier')
    expect(within(ligne).getByTestId('acal980-titre')).toHaveTextContent('Longueur des chaînes à confirmer')
    expect(ligne.querySelector('[data-grandeur="production.longueur_chaine"]')).not.toBeNull()
    expect(ligne.textContent).not.toMatch(/\d|par défaut/)
  })

  it('avec une longueur servie : le titre reste « Longueur des chaînes » et le chiffre servi est affiché', () => {
    render(<Suppose suppose={contrat} />)
    const ligne = screen.getByTestId('acal980-longueur_chaine_dossier')
    expect(within(ligne).getByTestId('acal980-titre').textContent).not.toMatch(/à confirmer/)
    expect(ligne).toHaveTextContent('16 modules par défaut')
  })

  // Critique O (A3) — « À renseigner » seulement sur une valeur vraiment absente ; les deux constats neufs
  // (`suppositions.py::supposition_onduleur_de_l_atelier`, `::supposition_conso_du_lead`) mènent à leur cible servie.
  it('« À renseigner » sur une valeur absente, « À vérifier » sinon ; onduleur et facture du lead en liens', () => {
    const suppose = [
      { code: 'longueur_chaine_dossier', libelle: 'longueur non calculée', valeur: null,
        champ: 'fiche technique du module et de l\'onduleur', cible: { onglet: 'fiches' } },
      { code: 'onduleur_de_l_atelier', libelle: "production calculée avec l'onduleur choisi dans l'atelier",
        valeur: 'Onduleur réseau 5 kW', champ: "étape Électrique de l'atelier (onduleur)",
        cible: { etape: 'electrique', onglet: 'materiel-electrique', champ: '' } },
      { code: 'consommation_facture_lead', libelle: 'consommation tirée de la facture du lead', valeur: 4380,
        champ: "fiche du lead : facture d'hiver et facture d'été", cible: { lead: 42, champ: 'facture' } },
    ]
    render(<MemoryRouter><Suppose suppose={suppose} calepinageId={7} /></MemoryRouter>)
    const etiquette = (code) => within(screen.getByTestId(`acal980-${code}`)).getByTestId('acal980-etiquette')
    expect(etiquette('longueur_chaine_dossier')).toHaveTextContent(/^À renseigner : /)
    const onduleur = etiquette('onduleur_de_l_atelier')
    expect(onduleur).toHaveTextContent(/^À vérifier : /)
    expect(within(onduleur).getByRole('link', { name: /étape Électrique/ }))
      .toHaveAttribute('href', '/calepinage/7?onglet=materiel-electrique')
    const lead = etiquette('consommation_facture_lead')
    expect(lead).toHaveTextContent(/^À vérifier : /)
    expect(within(lead).getByRole('link', { name: /fiche du lead/ })).toHaveAttribute('href', '/crm/leads/42?champ=facture_hiver')
    expect(screen.queryAllByText(/À renseigner/)).toHaveLength(1)
  })

  it('liste vide ou absente : rien', () => {
    const { container, rerender } = render(<Suppose suppose={[]} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<Suppose />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('ReglagesUtilises — prop ouvert (ACAL698)', () => {
  const simulation = { reglages_utilises: { b0_iam: { valeur: 0.05, source: 'texte', reference: 'x' } } }

  it('sans la prop : comportement d’origine, replié', () => {
    render(<ReglagesUtilises simulation={simulation} />)
    expect(screen.getByTestId('acal52-reglages-utilises')).not.toHaveAttribute('open')
  })

  it('ACAL1617 : replié, le tableau est retiré de la mise en page ; aucune largeur fixe, un libellé par cellule', () => {
    render(<ReglagesUtilises simulation={simulation} />)
    const table = screen.getByTestId('acal52-reglages-utilises').querySelector('table')
    expect(table.className).toContain('[details:not([open])>&]:hidden')
    expect(table.className).toContain('w-full')
    expect(table.outerHTML).not.toMatch(/width|\bw-\[\d+px\]/)
    const entetes = [...table.querySelectorAll('th')].map((c) => c.textContent)
    expect(entetes).toEqual(['Réglage', 'Valeur', 'Source'])
    const cellules = [...table.querySelectorAll('tbody tr:first-child td')]
    expect(cellules).toHaveLength(3)
    cellules.forEach((c) => expect(c.querySelector('td')).toBeNull())
  })

  it('ouvert=true déplie, ouvert=false replie', () => {
    const { rerender } = render(<ReglagesUtilises simulation={simulation} ouvert />)
    expect(screen.getByTestId('acal52-reglages-utilises')).toHaveAttribute('open')
    rerender(<ReglagesUtilises simulation={simulation} ouvert={false} />)
    expect(screen.getByTestId('acal52-reglages-utilises')).not.toHaveAttribute('open')
  })
})

/* ACAL995 — ce que le devis annoncera, lu dans `chiffrage` (design-context, ACAL993 ;
   forme `ventes/chiffrage_conception.json`, ACAL991). La simulation vaut la production
   de l'exemple « pose réelle » du même contrat (98 576 kWh) : écart −11,5 %. */
/* P08-1 — la pose servie posée dans le plan de la conception « ville » : le cas où son chiffre est bien celui de la pose. */
const alaConception = (data) => {
  data.pose.pans = data.pose.pans.map((p) => ({ ...p, azimut_deg: 180, inclinaison_deg: 20 }))
}

describe('ACAL995 — « Le devis annonce » seulement hors pose réelle', () => {
  const ville = exempleContrat('ventes', 'chiffrage_conception', 'exemple_ville')
  const pose = exempleContrat('ventes', 'chiffrage_conception', 'exemple')
  const simule = (conception = undefined, surcharge = null) => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    r.data.production.total.p50_kwh = pose.production_annuelle_kwh.valeur
    r.data.pose.kwc = kwcPose // la pose a la taille de la conception (71 kWc), sauf quand le test la change
    alaConception(r.data) // P08-1 — et son plan (plein sud 20°), sauf quand le test le change
    if (conception !== undefined) r.data.conception = conception
    if (surcharge) surcharge(r.data)
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
  }
  let kwcPose = 71
  beforeEach(() => { kwcPose = 71 })

  const surLePan = (azimut, inclinaison) => (data) => {
    data.pose.pans = [{ ...data.pose.pans?.[0], azimut_deg: azimut, inclinaison_deg: inclinaison }]
    data.production = null
    data.ecart_devis = null
  }

  it('P08-1 — pose à l’est, conception estimée plein sud : la ligne dit la phrase, aucun kWh', async () => {
    simule(null, surLePan(90, 10))
    rendreAvec(ville, false)
    const ligne = await screen.findByTestId('acal995-devis-annonce')
    expect(ligne).toHaveTextContent('votre pose orientée est 10° n’est pas encore simulée')
    expect(ligne).not.toHaveTextContent('kWh/an')
  })

  // T4-X9-004 — « Moteur du devis sur cette pose (aucun devis lié) : 7 037 kWh/an … (étude technique : +31,2 %) » : 7 037 kWh
  // était la production de la conception (4,40 kWc), pas de la pose (5,68 kWc), et le pourcentage comparait deux tailles.
  it('T4-X9-004 — pose d’une autre taille : la ligne nomme la conception et sa taille, sans pourcentage contre la simulation', async () => {
    kwcPose = 5.68
    simule()
    for (const devisLie of [false, true]) {
      const { unmount } = rendreAvec(ville, devisLie)
      const espaces = (t) => t.replace(/\s/g, ' ')
      const ligne = await screen.findByTestId('acal995-devis-annonce')
      expect(espaces(ligne.textContent)).toBe(espaces(
        `Conception du lead (71,00 kWc) : ${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — production standard de la ville`))
      expect(ligne).not.toHaveTextContent('%')
      expect(ligne).not.toHaveTextContent('sur cette pose')
      unmount()
    }
  })

  // La ligne « Conception du lead (… kWc) : … kWh/an » redisait le cadre du haut (« Production de la conception … ») :
  // quand la production de la conception est servie et la pose connue, elle n'est écrite qu'une fois.
  it('production de la conception servie ⇒ la ligne « Conception du lead » ne répète pas le cadre du haut', async () => {
    kwcPose = 5.68
    simule(undefined, (data) => { data.conception = { ...data.conception, production_annuelle_kwh: 7037 } })
    rendreAvec(ville, true)
    await screen.findByTestId('calx65-simulation')
    expect(screen.queryByTestId('acal995-devis-annonce')).toBeNull()
    expect(document.body).not.toHaveTextContent('Conception du lead (')
  })

  // Rejeu R5B (26/11) — pose 8 × 710 W non servie en kWc (`pose.kwc` nul) : la ligne disait « Moteur du devis sur cette
  // pose : 7 948 kWh/an », le chiffre de la conception (4,97 kWc). Taille de la pose inconnue ⇒ la conception est nommée.
  it('T4-X9-004 (rejeu) — taille de la pose non servie : la ligne nomme la conception et sa taille, jamais « sur cette pose »', async () => {
    kwcPose = null
    simule()
    rendreAvec(ville, false)
    const ligne = await screen.findByTestId('acal995-devis-annonce')
    expect(ligne.textContent.replace(/\s/g, ' ')).toBe(
      `Conception du lead (71,00 kWc) : ${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — production standard de la ville`
        .replace(/\s/g, ' '))
    expect(ligne).not.toHaveTextContent('sur cette pose')
  })

  // R77 (O1) — 7 581 contre 7 580 kWh/an : « (étude technique : −0,0 %) » faisait hésiter ; un écart arrondi à zéro se dit
  // « identique à l'étude technique », jamais un signe devant un zéro.
  it('R77 (O1) — écart arrondi à zéro : « identique à l’étude technique », jamais « −0,0 % »', async () => {
    simule(undefined, (d) => { d.production.total.p50_kwh = ville.production_annuelle_kwh.valeur - 1 })
    rendreAvec(ville)
    // (avant l'arrivée du résultat la ligne porte un autre texte : on attend le texte voulu, pas la première ligne rendue)
    const ligne = await screen.findByText(/identique à l’étude technique/)
    expect(ligne.textContent.replace(/\s/g, ' ')).toBe(
      `Le devis annonce : ${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — `.replace(/\s/g, ' ')
      + 'production standard de la ville (identique à l’étude technique)')
    expect(ligne.textContent).not.toMatch(/[−+-]0[,.]0/)
  })

  // R77 (rejeu 05/12) — devis lié à resynchroniser, taille différente : la ligne ne disait ni écart ni pourquoi, alors que le
  // serveur sert `ecart_devis_motif`. Le motif est dit mot pour mot, avec le devis nommé ; sans écart chiffré, aucun %.
  it('R77 (ACAL995) — devis lié à resynchroniser à une autre taille : le motif servi est dit, avec le devis nommé', async () => {
    const MOTIF = 'Écart au devis non calculé : devis à resynchroniser, il décrit une autre conception que cette pose.'
    kwcPose = 5.68
    simule(undefined, (d) => {
      d.ecart_devis = null
      d.ecart_devis_motif = MOTIF
      d.devis_lie_reference = 'DEV-202611-0161'
    })
    rendreAvec(ville, true)
    const motif = await screen.findByTestId('acal995-ecart-motif')
    expect(motif.textContent).toBe(`Le devis lié DEV-202611-0161 : ${MOTIF}`)
    expect(motif.textContent).not.toMatch(/\d\s*%/)
    // La ligne de la conception reste telle quelle (aucun pourcentage contre la simulation d'une autre taille).
    expect(screen.getByTestId('acal995-devis-annonce')).not.toHaveTextContent('%')
  })

  it('R77 (ACAL995) — sans motif servi (aucun devis lié, ou écart servi) : aucune ligne de motif', async () => {
    kwcPose = 5.68
    simule(undefined, (d) => { d.ecart_devis_motif = '' })
    rendreAvec(ville, false)
    await screen.findByTestId('acal995-devis-annonce')
    expect(screen.queryByTestId('acal995-ecart-motif')).toBeNull()
  })

  // Rejeu R5B (26/11) — la lecture de l'ouverture portait la pose d'avant (même taille que la conception) ; la pose
  // enregistrée ensuite (5,68 kWc), relue par la coque et PUBLIÉE (`CoqueAtelier.jsx::useResultatServi`), change la ligne.
  it('T4-X9-004 (rejeu) — un résultat relu après l’enregistrement et publié remplace la lecture de l’ouverture', async () => {
    simule() // ouverture : pose 71 kWc = la conception
    rendreAvec(ville, false)
    expect(await screen.findByTestId('acal995-devis-annonce')).toHaveTextContent('Le futur devis annoncerait')
    const { publierResultat } = await import('../atelier/simulationFraiche')
    const apres = reponseContrat('calepinage', 'calepinage_resultat', 'exemple').data
    apres.pose.kwc = 5.68
    alaConception(apres)
    act(() => publierResultat(1, apres))
    const ligne = screen.getByTestId('acal995-devis-annonce')
    expect(ligne).toHaveTextContent('Conception du lead (71,00 kWc)')
    expect(ligne).not.toHaveTextContent('sur cette pose')
  })

  // ADEV155 (niveau 15) — la conception d'un lead sans pose tourne sur le plan par défaut : la ligne le DIT
  // (jamais « production standard de la ville »), au lieu de se taire sur une source inconnue.
  it('ADEV155 — conception du plan par défaut : la ligne dit « toit supposé », jamais la ville', async () => {
    kwcPose = 5.68
    simule()
    const plan = { ...ville, production_annuelle_kwh: { ...ville.production_annuelle_kwh, source: 'plan_par_defaut' } }
    rendreAvec(plan, false)
    const ligne = await screen.findByTestId('acal995-devis-annonce')
    expect(ligne).toHaveTextContent('production du toit supposé (plan par défaut)')
    expect(ligne).not.toHaveTextContent('production standard de la ville')
  })

  // T4-U4-006 — « Le devis annonce » ne parle que d'un devis LIÉ (`calepinage.devis_lie` du contexte).
  const rendreAvec = (chiffrage, devisLie = true) => render(
    <MemoryRouter><BandeauProvenanceProduction calepinageId={1} chiffrage={chiffrage} devisLie={devisLie} /></MemoryRouter>,
  )

  it('T4-U4-006 / T4-U4-017 — aucun devis lié ⇒ jamais « Le devis annonce » : le chiffre porte son vrai nom', async () => {
    simule()
    rendreAvec(ville, false)
    const espaces = (t) => t.replace(/\s/g, ' ')
    const ligne = await screen.findByTestId('acal995-devis-annonce')
    expect(espaces(ligne.textContent)).toBe(espaces(
      `Le futur devis annoncerait : ${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — `
      + `production standard de la ville (étude technique : −${formatNumber(11.5, { decimals: 1 })} %). `
      + 'Pose enregistrée : 71,00 kWc ; aucun devis lié à ce calepinage.'))
    expect(ligne).not.toHaveTextContent('Moteur du devis')
    expect(screen.getByTestId('calx65-bandeau')).not.toHaveTextContent('Le devis annonce')
  })

  /* T4-X7-013 — « (aucun devis lié) » alors que le lead a un devis : la ligne ne dit que ce que `conception.devis_lie` sert. */
  const bloc = (devisLie) => ({ ...exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception'), devis_lie: devisLie })
  const texte = async () => (await screen.findByTestId('acal995-devis-annonce')).textContent.replace(/\s/g, ' ')
  const chiffreVille = () => `${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — production standard de la ville`.replace(/\s/g, ' ')

  it('T4-X7-013 — devis lié servi qui porte la pose : il est NOMMÉ (« Le devis DEV-… annonce »)', async () => {
    simule(bloc({ devis: 162, reference: 'DEV-202611-0162', statut: 'envoye', a_jour: true }))
    rendreAvec(ville, false) // l'ancien drapeau du contexte ne l'emporte plus sur le bloc servi
    expect(await texte()).toContain(`Le devis DEV-202611-0162 annonce : ${chiffreVille()}`)
    expect(await texte()).not.toContain('aucun devis lié')
  })

  it('T4-X7-013 — devis lié qui ne porte pas la pose : le chiffre est celui de la conception, le devis nommé à resynchroniser', async () => {
    simule(bloc({ devis: 162, reference: 'DEV-202611-0162', statut: 'brouillon', a_jour: false }))
    rendreAvec(ville, true)
    const t = await texte()
    expect(t).toContain(`Conception du lead sur cette pose (71,00 kWc enregistrés) : ${chiffreVille()}`.replace(/\s/g, ' '))
    expect(t).toContain('Le devis DEV-202611-0162 ne porte pas la pose enregistrée (à resynchroniser).')
    expect(t).not.toContain('annonce')
  })

  it('R104-7 — l’écart servi du devis lié est dit tel quel, jamais « ne porte pas la pose »', async () => {
    simule(bloc({ devis: 162, reference: 'DEV-202611-0162', statut: 'brouillon', a_jour: false, ecart: 'L’économie annuelle n’est pas la même.' }))
    rendreAvec(ville, true)
    const t = await texte()
    expect(t).toContain('Le devis DEV-202611-0162 : L’économie annuelle n’est pas la même.')
    expect(t).not.toContain('ne porte pas la pose')
  })

  it('D-ACAL-275 — devis lié encore en BROUILLON, même à jour : la colonne Expert ne dit pas « Le devis annonce » (un seul chiffre)', async () => {
    simule(bloc({ devis: 162, reference: 'DEV-202611-0162', statut: 'brouillon', a_jour: true }))
    rendreAvec(ville, true)
    await screen.findByTestId('calx65-bandeau')
    await waitFor(() => expect(screen.getByTestId('calx65-simulation')).toBeInTheDocument())
    expect(screen.queryByTestId('acal995-devis-annonce')).toBeNull()
    expect(screen.getByTestId('calx65-bandeau')).not.toHaveTextContent('annonce')
  })

  it('T4-X7-013 — aucun devis lié servi : le devis envoyé du lead est dit « pas lié à ce calepinage », jamais « Le devis annonce » (même si le contexte disait lié)', async () => {
    simule(bloc(null))
    rendreAvec(ville, true)
    const t = await texte()
    expect(t).toContain(`Le futur devis annoncerait : ${chiffreVille()}`)
    // R104-13 — le bloc servi cite un devis ENVOYÉ du lead (`devis_envoye`) : il est nommé, jamais « aucun devis lié ».
    expect(t).toContain('Pose enregistrée : 71,00 kWc ; le devis DEV-202611-0001 envoyé du lead n’est pas lié à ce calepinage.'.replace(/\s/g, ' '))
    expect(t).not.toContain('aucun devis lié')
    expect(t).not.toContain('Moteur du devis')
    expect(t).not.toContain('Le devis annonce')
  })

  /* Revue de 0c4ba1f6d — variante du devis B (`?devis=B`) : `chiffrage` est celui de B, `conception.devis_lie` celui du
     calepinage de BASE (devis A). Jamais la référence de A à côté du chiffre de B ; la ligne d'avant, sans référence. */
  it('T4-X7-013 — variante : la référence du devis de base n’est jamais posée à côté du chiffre du devis de la variante', async () => {
    for (const aJour of [true, false]) {
      simule(bloc({ devis: 101, reference: 'DEV-202611-0101', statut: 'envoye', a_jour: aJour }))
      const { unmount } = render(
        <MemoryRouter><BandeauProvenanceProduction calepinageId={1} chiffrage={ville} devisLie variante /></MemoryRouter>,
      )
      const t = await texte()
      expect(t).not.toContain('DEV-202611-0101')
      expect(t).not.toContain('resynchroniser')
      expect(t).not.toContain('aucun devis lié')
      expect(t).toContain(`Le devis annonce : ${chiffreVille()}`)
      unmount()
    }
    simule(bloc(null)) // la base n'a aucun devis lié, la variante porte B : jamais « aucun devis lié »
    render(<MemoryRouter><BandeauProvenanceProduction calepinageId={1} chiffrage={ville} devisLie variante /></MemoryRouter>)
    expect(await texte()).toContain(`Le devis annonce : ${chiffreVille()}`)
  })

  it('standard ville ⇒ la ligne et l’écart −11,5 %', async () => {
    simule()
    rendreAvec(ville)
    // Espaces fines de `formatNumber` : comparées après normalisation des deux côtés.
    const espaces = (t) => t.replace(/\s/g, ' ')
    // Instabilité (R77) : on attend la ligne CHARGÉE, jamais celle d'avant la lecture du résultat.
    await waitFor(() => expect(espaces(screen.getByTestId('acal995-devis-annonce').textContent)).toBe(espaces(
      `Le devis annonce : ${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — `
      + `production standard de la ville (étude technique : −${formatNumber(11.5, { decimals: 1 })} %)`)))
  })

  // R77 — avant que `GET resultat/` ait répondu, la taille de la pose est inconnue : la ligne disait « Conception du lead … »
  // puis changeait de phrase. État de lecture neutre : rien de chiffré tant que le résultat n'est pas lu.
  it('R77 — résultat pas encore lu : aucune ligne chiffrée ; une fois lu : la vraie ligne', async () => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    r.data.production.total.p50_kwh = pose.production_annuelle_kwh.valeur
    r.data.pose.kwc = kwcPose
    alaConception(r.data)
    let rendre
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise((resolu) => { rendre = resolu }))
    rendreAvec(ville)
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByTestId('acal995-devis-annonce')).toBeNull()
    await act(async () => { rendre(r) })
    expect(await screen.findByTestId('acal995-devis-annonce')).toHaveTextContent('Le devis annonce')
  })

  // T4-X2-002 (rejeu X9) — la ligne passait de « P50 6 926 kWh/an (simulation) » à l'estimation de l'atelier au seul
  // enregistrement, sans rien dire : une simulation périmée est DITE, avec le lien pour la relancer.
  it('T4-X2-002 — simulation périmée : « Simulation à refaire : le toit a changé depuis le dernier calcul » et le lien', async () => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    r.data.simule = true
    r.data.simulation_perimee = true
    r.data.production = null // CALX70 : production publiée `null` tant que le document a changé
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
    rendreAvec(null, false)
    const ligne = await screen.findByTestId('cal-simulation-a-refaire')
    expect(ligne).toHaveTextContent('Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul.')
    expect(within(ligne).getByRole('link', { name: 'relancer la simulation' })).toBeInTheDocument()
    expect(screen.getByTestId('calx65-bandeau')).not.toHaveTextContent('avant la simulation')
  })

  // R74-O5 — le serveur sert un résultat périmé `simule: false, simulation_perimee: true` (contrat `exemple_perime` :
  // `simule` n'est vrai que si un P50 est publié) : la ligne se taisait. Elle dit « Simulation à refaire » et le lien.
  it('R74-O5 — résultat périmé tel que servi (simule: false) : « Simulation à refaire » et le lien', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple_perime'))
    rendreAvec(null, false)
    const ligne = await screen.findByTestId('cal-simulation-a-refaire')
    expect(ligne).toHaveTextContent('Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul.')
    expect(within(ligne).getByRole('link', { name: 'relancer la simulation' })).toBeInTheDocument()
  })

  // Reprise lot 22 — un résultat rangé comme une année sur un fichier météo court est périmé alors que ni le toit ni un
  // réglage n'a changé : la ligne dit la VRAIE cause servie (`periode_meteo.message`), mot pour mot, et garde le lien.
  it('reprise lot 22 — périmé pour un fichier météo court : la phrase servie, jamais « le toit ou un réglage »', async () => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple_perime')
    const message = 'simulation périmée : ce résultat comptait comme une année les 7 mois (janvier à juillet) du fichier '
      + 'météo déposé ; il manque août à décembre. Relancez la simulation.'
    r.data.periode_meteo = { mois: [1, 2, 3, 4, 5, 6, 7], manquants: [8, 9, 10, 11, 12], perimee: true, message }
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
    rendreAvec(null, false)
    const ligne = await screen.findByTestId('cal-simulation-a-refaire')
    expect(ligne).toHaveTextContent(message)
    expect(ligne).not.toHaveTextContent('le toit ou un réglage')
    expect(within(ligne).getByRole('link', { name: 'relancer la simulation' })).toBeInTheDocument()
  })

  // Reprise lot 22 (iii) — recalculé et toujours partiel : la ligne dit les mois manquants et le geste, SANS lien de
  // relance (relancer sur le même fichier ne changerait rien).
  it('reprise lot 22 — frais sur un fichier météo court : la phrase servie, aucun lien de relance', async () => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    r.data.production.total.p50_kwh = null
    const message = 'Le fichier météo déposé ne couvre que 7 mois (janvier à juillet) : il manque août à décembre.'
    r.data.periode_meteo = { mois: [1, 2, 3, 4, 5, 6, 7], manquants: [8, 9, 10, 11, 12], perimee: false, message }
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
    rendreAvec(null, false)
    const ligne = await screen.findByTestId('cal-periode-meteo')
    expect(ligne).toHaveTextContent(message)
    expect(within(ligne).queryByRole('link')).toBeNull()
    expect(screen.queryByTestId('cal-simulation-a-refaire')).toBeNull()
  })

  it('calepinage enregistré ⇒ rien', async () => {
    simule()
    rendreAvec(pose)
    await screen.findByTestId('calx65-simulation')
    expect(screen.queryByTestId('acal995-devis-annonce')).toBeNull()
  })

  it('ACAL1274 — pose réelle imprimée ≠ simulation ⇒ la ligne nomme les deux nombres', async () => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    r.data.production.total.p50_kwh = pose.production_annuelle_kwh.valeur * 0.988
    r.data.pose.kwc = 71 // T4-X9-004 — même taille que la conception : la ligne d'aujourd'hui
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
    rendreAvec(pose)
    const espaces = (t) => t.replace(/\s/g, ' ')
    expect(espaces((await screen.findByTestId('acal995-devis-annonce')).textContent)).toBe(espaces(
      `Le devis annonce : ${formatNumber(pose.production_annuelle_kwh.valeur, { decimals: 0 })} kWh/an — `
      + `pose réelle recalculée par le moteur du devis (étude technique : −${formatNumber(1.2, { decimals: 1 })} %)`))
  })

  it('non servi ⇒ « Le devis n’est pas encore chiffré : <motif servi> »', async () => {
    const vide = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_vide').chiffrage
    simule()
    rendreAvec(vide)
    const motif = vide.omissions.find((o) => o.grandeur === 'production_annuelle_kwh').motif
    expect(await screen.findByTestId('acal995-devis-annonce'))
      .toHaveTextContent(`Le devis n’est pas encore chiffré : ${motif}`)
  })

  it('ACAL995 — indisponible ⇒ « Le devis n’est pas encore chiffré : <motif servi> » comme non servi', async () => {
    const vide = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_vide').chiffrage
    const motif = 'le moteur du devis n’a pas pu chiffrer cette pose'
    const indisponible = {
      ...vide,
      production_annuelle_kwh: { ...vide.production_annuelle_kwh, etat: 'indisponible' },
      omissions: [{ grandeur: 'production_annuelle_kwh', motif }],
    }
    simule()
    rendreAvec(indisponible)
    expect(await screen.findByTestId('acal995-devis-annonce'))
      .toHaveTextContent(`Le devis n’est pas encore chiffré : ${motif}`)
  })
})

/* ACAL995 — la ligne « Le futur devis annoncerait … » (calepinage sans devis lié, production « standard de la ville ») est
   LISIBLE à l'étape Résultats, au niveau essentiel (Guidé), et non plus seulement dans le panneau « Avancé » caché. UNE seule
   ligne, la même que celle du bandeau : montée à côté du bandeau, elle ne paraît qu'une fois. */
describe('ACAL995 — la ligne du devis annoncé est à l’étape Résultats, en Guidé', () => {
  const ville = exempleContrat('ventes', 'chiffrage_conception', 'exemple_ville')
  const servirSansDevis = () => {
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    r.data.production.total.p50_kwh = exempleContrat('ventes', 'chiffrage_conception', 'exemple').production_annuelle_kwh.valeur
    r.data.pose.kwc = 71
    alaConception(r.data)
    r.data.conception = null
    r.data.ecart_devis = null
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
  }
  const contexte = { chiffrage: ville, calepinage: {} }

  it('P08-1 — pose à l’est : « Production de la conception » et la ligne du devis n’attribuent aucun kWh à la pose, la phrase une seule fois', async () => {
    servirSansDevis()
    const r = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    Object.assign(r.data, { production: null, ecart_devis: null })
    r.data.pose.pans = [{ ...r.data.pose.pans?.[0], azimut_deg: 90, inclinaison_deg: 10 }]
    r.data.conception = { production_annuelle_kwh: ville.production_annuelle_kwh.valeur }
    calepinageApi.calepinages.resultat.mockResolvedValue(r)
    render(<MemoryRouter><EtapeResultats calepinageId={1} contexte={contexte} /></MemoryRouter>)
    const phrase = await screen.findByText(/votre pose orientée est 10° n’est pas encore simulée/, {}, { timeout: 4000 })
    expect(phrase.closest('[data-zone="production-conception"]')).not.toBeNull()
    expect(screen.getAllByText(/n’est pas encore simulée/)).toHaveLength(1)
    expect(document.body.textContent.replace(/\s/g, ' ')).not.toContain(
      formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 }).replace(/\s/g, ' '))
  })

  it('sans devis lié, « standard ville » : la ligne est dans l’étape, une seule fois, hors du panneau « Avancé »', async () => {
    servirSansDevis()
    render(<MemoryRouter><EtapeResultats calepinageId={1} contexte={contexte} /></MemoryRouter>)
    const ligne = await screen.findByTestId('acal995-devis-annonce', {}, { timeout: 4000 })
    expect(ligne.textContent.replace(/\s/g, ' ')).toContain(
      `Le futur devis annoncerait : ${formatNumber(ville.production_annuelle_kwh.valeur, { decimals: 0 })}`.replace(/\s/g, ' '))
    expect(ligne).toHaveTextContent('production standard de la ville')
    expect(screen.getAllByTestId('acal995-devis-annonce')).toHaveLength(1)
    expect(ligne.closest('[data-zone="avance"]')).toBeNull()
    expect(ligne.closest('[data-zone="etape-resultats"]')).not.toBeNull()
  })

  // R104-13 — un devis ENVOYÉ du lead est cité par l'étape (`conception.devis_envoye`) sans être lié à ce calepinage
  // (`conception.devis_lie: null`) : la ligne ne dit plus « aucun devis lié », elle nomme CE devis et dit qu'il n'est pas lié.
  it('R104-13 — devis envoyé du lead cité, non lié au calepinage : jamais « aucun devis lié », le devis est nommé', async () => {
    servirSansDevis()
    const r = await calepinageApi.calepinages.resultat()
    const envoye = { devis: 412, reference: 'DEV-202610-0042', statut: 'envoye', envoye_le: null, option: 'sans', production_annuelle_kwh: 12600, ecart_devis: [], version_plus_recente: null, raison_ecart: null }
    r.data.conception = { production_annuelle_kwh: 13200, puissance_kwc: 71, designations: [], devis_envoye: envoye, devis_lie: null }
    r.data.production_devis = { devis: 412, reference: 'DEV-202610-0042', statut: 'envoye', production_annuelle_kwh: 12600 }
    const { container } = render(<MemoryRouter><EtapeResultats calepinageId={1} contexte={contexte} /></MemoryRouter>)
    const ligne = await screen.findByTestId('acal995-devis-annonce', {}, { timeout: 4000 })
    expect(container.querySelector('[data-zone="production-conception"]')).toHaveTextContent('DEV-202610-0042')
    expect(ligne.textContent).not.toMatch(/aucun devis lié/i)
    expect(ligne).toHaveTextContent('le devis DEV-202610-0042 envoyé du lead n’est pas lié à ce calepinage')
  })

  it('avec le bandeau de la colonne « Avancé » monté en même temps : toujours UNE seule ligne', async () => {
    servirSansDevis()
    render(
      <MemoryRouter>
        <EtapeResultats calepinageId={1} contexte={contexte} />
        <BandeauProvenanceProduction calepinageId={1} chiffrage={ville} devisLie={false} />
      </MemoryRouter>,
    )
    await screen.findByTestId('acal995-devis-annonce', {}, { timeout: 4000 })
    await screen.findByTestId('calx65-simulation')
    expect(screen.getAllByTestId('acal995-devis-annonce')).toHaveLength(1)
    expect(screen.getByTestId('acal995-devis-annonce').closest('[data-zone="etape-resultats"]')).not.toBeNull()
  })

  it('l’étape démontée, le bandeau reprend sa ligne', async () => {
    servirSansDevis()
    const { rerender } = render(
      <MemoryRouter>
        <EtapeResultats calepinageId={1} contexte={contexte} />
        <BandeauProvenanceProduction calepinageId={1} chiffrage={ville} devisLie={false} />
      </MemoryRouter>,
    )
    await screen.findByTestId('acal995-devis-annonce', {}, { timeout: 4000 })
    expect(screen.getByTestId('acal995-devis-annonce').closest('[data-zone="etape-resultats"]')).not.toBeNull()
    rerender(<MemoryRouter><BandeauProvenanceProduction calepinageId={1} chiffrage={ville} devisLie={false} /></MemoryRouter>)
    await waitFor(() => expect(screen.getAllByTestId('acal995-devis-annonce')).toHaveLength(1))
    expect(screen.getByTestId('acal995-devis-annonce').closest('[data-zone="etape-resultats"]')).toBeNull()
  })

  // Relecture p2 (B3) — devis lié d'une autre taille que la pose (ou taille de pose inconnue), écart nul et motif servi :
  // l'étape disait deux fois « Le devis lié … : <motif> » (la ligne de l'annonce ET `DevisSansEcart`). Une seule ligne.
  it.each([['autre taille', 5.68], ['taille de la pose inconnue', null]])('R77 — %s, motif servi : la phrase du motif une seule fois dans l’étape', async (_cas, kwc) => {
    const MOTIF = 'Écart au devis non calculé : resynchronisez le devis.'
    servirSansDevis()
    const r = await calepinageApi.calepinages.resultat()
    Object.assign(r.data, { ecart_devis_motif: MOTIF, devis_lie_reference: 'DEV-1' })
    r.data.pose.kwc = kwc
    render(<MemoryRouter><EtapeResultats calepinageId={1} contexte={{ chiffrage: ville, calepinage: { devis_lie: { reference: 'DEV-1' } } }} /></MemoryRouter>)
    expect(await screen.findByTestId('acal995-devis-annonce', {}, { timeout: 4000 })).toHaveTextContent('Conception du lead (71,00 kWc)')
    const lignes = screen.getAllByText(`Le devis lié DEV-1 : ${MOTIF}`)
    expect(lignes).toHaveLength(1)
    expect(lignes[0].closest('[data-zone="etape-resultats"]')).not.toBeNull()
  })

  it('ACAL2110 — le motif SERVI par le contrat (option « avec batterie » non proposée, réseau désigné) est dit dans le pavé de la conception', async () => {
    servirSansDevis()
    const r = await calepinageApi.calepinages.resultat()
    const servi = exempleContrat('calepinage', 'calepinage_resultat', 'acal2110_conception')
    const motif = servi.designations[0]
    expect(motif).toMatch(/^Option avec batterie non proposée : /)
    r.data.conception = servi
    const { container } = render(<MemoryRouter><EtapeResultats calepinageId={1} contexte={contexte} /></MemoryRouter>)
    await screen.findByTestId('cal-resultats-tuiles', {}, { timeout: 4000 })
    const pave = container.querySelector('[data-zone="production-conception"]')
    expect(pave.textContent.replace(/\s+/g, ' ')).toContain(motif)
  })

  it('ACAL1822 — résultat complet avec pavé de la conception et phrase d’écart : la carte bleu nuit est le premier bloc, ils viennent dessous', async () => {
    servirSansDevis()
    const r = await calepinageApi.calepinages.resultat()
    r.data.conception = { production_annuelle_kwh: 13200, designations: ['Option sans batterie non proposée : texte servi.'] }
    r.data.ecart_devis = { devis: 7, reference: 'DEV-1', production_devis_kwh: 12000, ecart_pct: 8, recu: true }
    const { container } = render(<MemoryRouter><EtapeResultats calepinageId={1} contexte={contexte} /></MemoryRouter>)
    const tuiles = await screen.findByTestId('cal-resultats-tuiles', {}, { timeout: 4000 })
    // Comme le squelette (héros en tête, rien au-dessus) : rien ne précède la carte bleu nuit.
    expect(container.querySelector('[data-zone="etape-resultats"]').firstElementChild).toBe(tuiles)
    const pave = container.querySelector('[data-zone="production-conception"]')
    expect(pave).toHaveTextContent('Option sans batterie non proposée')
    expect(tuiles.compareDocumentPosition(pave) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(tuiles.compareDocumentPosition(screen.getByTestId('acal1638-devis-annonce')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

const chiffrageServi = (source = 'standard_ville', plan = { inclinaison_deg: 30, azimut_deg: 180 }) => ({
  production_annuelle_kwh: { valeur: 8919, unite: 'kWh/an', source, etat: 'servi' },
  plan_conception: plan,
})
const planSud = (inclinaisonDeg) => ({ inclinaisonDeg, azimutDeg: 180 })

describe('P08-1 — la production affichée est-elle celle de cette pose ?', () => {
  it('oui : simulation, calepinage enregistré, ou conception à la même orientation et inclinaison', () => {
    const eo = [{ inclinaisonDeg: 10, azimutDeg: 90, estOuest: true }]
    expect(productionHorsPose({ chiffrage: chiffrageServi('simulation'), plans: eo })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrageServi('calepinage_enregistre'), plans: eo })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrageServi(), plans: [planSud(30)] })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrageServi(), plans: [planSud(30.6)] })).toBeNull() // tolérance 1°
    expect(productionHorsPose({ chiffrage: chiffrageServi(), plans: [] })).toBeNull() // rien de posé
    expect(productionHorsPose({ chiffrage: { production_annuelle_kwh: { valeur: null, etat: 'indisponible' } }, plans: eo })).toBeNull()
  })

  it('non : inclinaison seule différente — la phrase dit les deux poses, sans kWh ni MAD', () => {
    const r = productionHorsPose({ chiffrage: chiffrageServi(), plans: [planSud(10)] })
    expect(r.phrase).toBe('estimation pour une pose plein sud (inclinaison 30°) ; votre pose plein sud 10° n’est pas encore simulée, lancez la simulation (étape Résultats)')
    expect(r.phraseEconomie).toBe('économie non calculée pour votre pose plein sud 10°')
  })

  it('non : pan de toit orienté est, ou une zone Est-Ouest parmi des zones plein sud', () => {
    expect(productionHorsPose({ chiffrage: chiffrageServi(), plans: [{ inclinaisonDeg: 25, azimutDeg: 90 }] }).pose).toBe('orientée est 25°')
    const zones = [planSud(30), { inclinaisonDeg: 10, azimutDeg: 90, estOuest: true }, { inclinaisonDeg: 10, azimutDeg: 270, estOuest: true }]
    expect(productionHorsPose({ chiffrage: chiffrageServi(), plans: zones }).pose).toBe('Est-Ouest 10°')
  })

  it('plan de la conception non servi : « non », quelle que soit la pose — l’écran ne suppose rien', () => {
    for (const source of ['standard_ville', 'plan_par_defaut']) {
      for (const plan of [null, [], { inclinaison_deg: null, azimut_deg: 180 }]) {
        expect(productionHorsPose({ chiffrage: chiffrageServi(source, plan), plans: [planSud(20)] })?.pose, source).toBe('plein sud 20°')
      }
    }
    expect(productionHorsPose({ chiffrage: chiffrageServi('standard_ville', null), plans: [planSud(20)] }).phrase)
      .toBe('estimation sans plan de pose connu ; votre pose plein sud 20° n’est pas encore simulée, lancez la simulation (étape Résultats)')
    expect(productionHorsPose({ chiffrage: chiffrageServi('plan_par_defaut', null), plans: [{ inclinaisonDeg: 20, azimutDeg: 90 }] }).phrase)
      .toBe('estimation sur un toit supposé (plan par défaut) ; votre pose orientée est 20° n’est pas encore simulée, lancez la simulation (étape Résultats)')
    expect(productionHorsPose({ chiffrage: chiffrageServi('standard_ville', null), plans: [] })).toBeNull() // rien de posé
  })

  it('plusieurs plans servis : « oui » seulement quand chaque pan a son plan et chaque plan son pan', () => {
    const servis = [{ inclinaison_deg: 10, azimut_deg: 90 }, { inclinaison_deg: 10, azimut_deg: 270 }]
    const eo = [90, 270].map((azimutDeg) => ({ inclinaisonDeg: 10, azimutDeg, estOuest: true }))
    expect(productionHorsPose({ chiffrage: chiffrageServi('standard_ville', servis), plans: eo })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrageServi('standard_ville', servis), plans: [eo[0]] })).not.toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrageServi('standard_ville', servis), plans: [planSud(20)] }).phrase)
      .toBe('estimation pour une pose orientée est 10° et orientée ouest 10° ; votre pose plein sud 20° n’est pas encore simulée, lancez la simulation (étape Résultats)')
  })

  it('lit les pans servis par le résultat', () => {
    expect(plansDesPans([{ azimut_deg: 90, inclinaison_deg: 15 }, { azimut_deg: null, inclinaison_deg: 15 }]))
      .toEqual([{ azimutDeg: 90, inclinaisonDeg: 15 }])
    expect(plansDesPans(undefined)).toEqual([])
  })
})
