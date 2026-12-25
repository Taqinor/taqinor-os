/* ACAL2075 — à l'entrée en Expert, les trois lectures de `resultat/` de l'étape Résultats (onglet Production, bandeau de
   provenance, diagramme de pertes) passent par la lecture partagée : UNE requête pour les trois, pas trois. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, configure, render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import { useModeExpert } from '../atelier/modeExpert'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { formatDate, dateHeureMaroc, formatNumber } from '../../../lib/format'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), exportCsv: vi.fn(), simuler: vi.fn(), diagrammeEnergie: vi.fn(), explications: vi.fn(),
      entreeElectrique: vi.fn(), enregistrerEntreeElectrique: vi.fn(), designContext: vi.fn(), cibleFactures: vi.fn(), pertes: vi.fn(),
      modulesDisponibles: vi.fn(), couverture: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn(), update: vi.fn(), profilDepart: vi.fn() },
  },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import ListeManques from './ListeManques'
import PanneauProduction, { AlerteConceptionRefusee, BoutonCalculer } from './PanneauProduction'
import { publierConceptionRefusee } from './refusPublie'
import { raisonPartAbsente } from './chiffresServis'
import BandeauProvenanceProduction from './BandeauProvenanceProduction'
import ResultatHeros from './ResultatHeros'
import TuilesResultat from './TuilesResultat'
import { remplirPhrase } from '../commun/useExplications'
import DiagrammePertes from './DiagrammePertes'
import LigneSurLaDuree from './LigneSurLaDuree'
import { PHRASE_SANS_DEGRADATION } from './LigneSurLaDuree.helpers'
import PiedResultats from './PiedResultats'
import EtapeResultats from '../atelier/coque/etapes/EtapeResultats'
import { oublierLecturesServies } from '../atelier/coque/etapes/panneaux/lectures'
import { chiffrageAvecSimulation, declarerSource, kwcFrais, p50Frais, publierPoseModifiee, publierResultat } from '../atelier/simulationFraiche'
import EtapePanneaux from '../atelier/coque/etapes/EtapePanneaux'
import ResumeAtelier from '../atelier/ResumeAtelier'
import { sousTitrePose } from '../atelier/coque/projet'
import { ContexteCoque } from '../atelier/coque/contexteCoque'
import { peindreBande, peindreTotalProduction, productionSansServie, productionServie, texteProductionServie, texteTotalProduction } from '@roofpro/affichageErp'
import { chiffresDeLaPose, texteChiffresVariante } from '@roofpro/chiffresVariante'
import { suivreSimulationDuServeur, reprendreSimulationAuto, viderSimulationsAuto } from './simulationAuto'

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
  calepinageApi.calepinages.exportCsv.mockResolvedValue({ data: '' })
  calepinageApi.parametres.get.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup() })

describe('Lecture unique de resultat/ à l’entrée en Expert (ACAL2075)', () => {
  it('Production, bandeau de provenance et diagramme de pertes montés ensemble : une seule requête', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple'))
    render(
      <MemoryRouter>
        <PanneauProduction calepinageId={7} />
        <BandeauProvenanceProduction calepinageId={7} />
        <DiagrammePertes calepinageId={7} />
      </MemoryRouter>,
    )
    await screen.findByTestId('calx65-bandeau')
    await waitFor(() => expect(screen.getByTestId('cal143-panneau')).toBeInTheDocument())
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })
})

/* UN-CHIFFRE-PROD (rejeu 4, N4) — entre l’enregistrement et la relecture de `resultat/`, la réponse tenue est celle de la
   pose d’AVANT : ses chiffres ne sont plus dits, ni pendant la relecture ni après son échec. */
describe('UN-CHIFFRE-PROD — après l’enregistrement, le résultat d’avant n’est plus lu', () => {
  const ECRANS = [
    ['bandeau de provenance', (n) => <BandeauProvenanceProduction calepinageId={n} />],
    ['onglet Production', (n) => <PanneauProduction calepinageId={n} />],
    ['diagramme de pertes', (n) => <DiagrammePertes calepinageId={n} />],
  ]
  let id = 900
  it.each(ECRANS.flatMap(([nom, ecran]) => [[nom, 'vol', ecran], [nom, 'échec', ecran]]))('%s, relecture en %s', async (_nom, mode, ecran) => {
    id += 1
    const { publierPoseModifiee } = await import('../atelier/simulationFraiche')
    const servi = (p50) => {
      const d = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
      const vu = JSON.parse(JSON.stringify(d).replaceAll('16800', String(p50))) // l’énergie que le diagramme dit
      return { ...vu, production: { ...vu.production, total: { ...vu.production.total, p50_kwh: p50 } } }
    }
    const dit = (p50) => new RegExp(formatNumber(p50, { decimals: 0 }).replace(/\s/g, '\\s'))
    declarerSource(id, `${id}|t1`)
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi(23895) })
    render(<MemoryRouter>{ecran(id)}</MemoryRouter>)
    await waitFor(() => expect(document.body.textContent).toMatch(dit(23895)))
    act(() => publierPoseModifiee(id, true))
    let finir
    calepinageApi.calepinages.resultat.mockImplementation(() => (mode === 'échec'
      ? Promise.reject(Object.assign(new Error('500'), { response: { status: 500 } })) : new Promise((r) => { finir = r })))
    // L’enregistrement, comme la page le fait : la nouvelle version de la pose, puis « plus de modification ».
    await act(async () => { declarerSource(id, `${id}|t2`); publierPoseModifiee(id, false) })
    expect(document.body.textContent).not.toMatch(dit(23895))
    if (mode === 'échec') return
    await act(async () => { finir({ data: servi(20781) }) })
    await waitFor(() => expect(document.body.textContent).toMatch(dit(20781)))
  })
})

/* ACAL1651 — l'enregistrement ne lance plus de calcul : il LIT l'état servi. Un refus de cette lecture (409 servi, réseau
   coupé) est rangé, jamais levé : aucune erreur n'atteint l'appelant (la page d'enregistrement), rien n'est retenu. */
describe('Lecture de l’état servi après un enregistrement — un refus est rangé, pas levé (ACAL1651)', () => {
  it('« resultat/ » refusé en 409 ⇒ la promesse se résout, aucun job retenu, aucun POST simuler', async () => {
    viderSimulationsAuto()
    calepinageApi.calepinages.resultat.mockRejectedValueOnce({ response: { status: 409 } })
    await suivreSimulationDuServeur(7)
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
    expect(calepinageApi.calepinages.simuler).not.toHaveBeenCalled()
    expect(reprendreSimulationAuto(7)).toBeNull()
  })
})

/* Lot 41 — le job de simulation reste « terminé » quand le moteur refuse la conception (`resultat.conception_refusee`) :
   l'écran le DIT près du résultat (alerte, pas une panne), sans clé technique, avec le lien vers le matériel ; la
   simulation suivante sans refus l'efface. Le motif survit à la relecture qui démonte le bouton. */
describe('Simulation terminée, conception refusée par le moteur (lot 41)', () => {
  it('le motif servi est dit avec le lien vers le matériel, puis disparaît à la simulation suivante sans refus', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple'))
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: { job_id: 1, kind: 'calepinage', nature: 'simulation' } })
    calepinageApi.moteur.resultat.mockResolvedValueOnce(
      reponseContrat('calepinage', 'calepinage_simulation', 'exemple_termine_conception_refusee'))
    render(<MemoryRouter><PanneauProduction calepinageId={41} intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    const alerte = await screen.findByTestId('cal-conception-refusee')
    expect(alerte).toHaveTextContent('Couple Panneau 710 Wc / Onduleur réseau 5 kW incompatible.')
    expect(alerte).toHaveAttribute('role', 'status')
    expect(alerte).not.toHaveTextContent('panneau_produit_id')
    expect(within(alerte).getByTestId('acal774-lien')).toHaveTextContent('Ouvrir le matériel électrique')
    expect(screen.queryByTestId('calx48-refus')).toBeNull() // la simulation a réussi : aucun refus de panne

    calepinageApi.moteur.resultat.mockResolvedValueOnce({
      data: { job_id: 2, statut: 'done', progress_pct: 100, resultat: { nature: 'simulation', conception_refusee: null } },
    })
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    await waitFor(() => expect(calepinageApi.moteur.resultat).toHaveBeenCalledTimes(2))
    await screen.findByTestId('calx48-lancer-bouton')
    expect(screen.queryByTestId('cal-conception-refusee')).toBeNull()
  })
})

/* R42 D2 (seconde passe) — étape Résultats, « Relancer la simulation » sur un résultat périmé : le moteur refuse la
   conception et le job finit en ÉCHEC (champ du moteur). L'écran dit la MÊME alerte que l'onglet Production (ambre, lien
   vers le matériel électrique), jamais le texte rouge d'une panne. */
describe('Simulation périmée relancée, job en échec sur un refus de la conception (R42 D2)', () => {
  it('la carte de l’étape Résultats rend l’alerte cal-conception-refusee avec son lien, aucun calx48-refus', async () => {
    const motif = 'Le moteur n’a pas pu recalculer cette conception : Couple Panneau 710 Wc / Onduleur 5 kW incompatible.'
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: { job_id: 3, kind: 'calepinage', nature: 'simulation' } })
    calepinageApi.moteur.resultat.mockResolvedValueOnce({
      data: { job_id: 3, statut: 'failed', progress_pct: 100, resultat: null, message_erreur: motif,
        elements: [{ statut: 'failed', champ: 'panneau_produit_id', motif }] },
    })
    render(<MemoryRouter><BoutonCalculer calepinageId={42} variante="carte" intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    const alerte = await screen.findByTestId('cal-conception-refusee')
    expect(alerte).toHaveTextContent(motif)
    expect(within(alerte).getByTestId('acal774-lien')).toHaveTextContent('Ouvrir le matériel électrique')
    expect(within(alerte).getByTestId('acal774-lien').getAttribute('href')).toContain('onglet=materiel-electrique')
    expect(screen.queryByTestId('calx48-refus')).toBeNull()
  })

  it('lot 70 (calepinage 798) — un prix C&I à renseigner (champ « composition ») est dit UNE fois, en alerte', async () => {
    const motif = "Le moteur n'a pas pu recalculer cette conception : Prix à renseigner avant un devis automatique commerce et industrie : "
      + 'Pose des modules. À régler par un administrateur dans Paramètres › Devis › Prestations commerce et industrie.'
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: { job_id: 4, kind: 'calepinage', nature: 'simulation' } })
    calepinageApi.moteur.resultat.mockResolvedValueOnce({
      data: { job_id: 4, statut: 'failed', progress_pct: 100, resultat: null, message_erreur: motif,
        elements: [{ statut: 'failed', champ: 'composition', motif }] },
    })
    render(<MemoryRouter><BoutonCalculer calepinageId={43} variante="carte" intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    expect(await screen.findByTestId('cal-conception-refusee')).toHaveTextContent(motif)
    expect(screen.queryByTestId('calx48-refus')).toBeNull()
    expect(screen.getAllByText(/Prix à renseigner/)).toHaveLength(1)
  })
})

/* R42-1 (préparation) — le serveur servira l'état persistant du refus : `conception_refusee` (`null` ou `{champ, motif}`)
   sur les données du résultat. Présente, la clé servie gagne sur l'état publié en mémoire (y compris `null`) ; absente,
   l'écran garde l'état en mémoire (comportement d'avant). */
describe('AlerteConceptionRefusee lit la clé servie conception_refusee (R42-1, préparation)', () => {
  const enMemoire = { champ: '', motif: 'Refus publié par la dernière simulation suivie.' }
  const rendre = (donnees) => render(
    <MemoryRouter><AlerteConceptionRefusee calepinageId={77} donnees={donnees} /></MemoryRouter>)
  afterEach(() => { publierConceptionRefusee(77, null) })

  it('clé servie avec un refus : il est dit (avec le lien du matériel), même sans état en mémoire', () => {
    rendre({ conception_refusee: { champ: 'onduleur_produit_id', motif: 'Refus servi par le serveur.' } })
    const alerte = screen.getByTestId('cal-conception-refusee')
    expect(alerte).toHaveTextContent('Refus servi par le serveur.')
    expect(within(alerte).getByTestId('acal774-lien')).toHaveTextContent('Ouvrir le matériel électrique')
  })

  it('clé servie à null : plus de refus, même si la mémoire en garde un', () => {
    publierConceptionRefusee(77, enMemoire)
    rendre({ conception_refusee: null })
    expect(screen.queryByTestId('cal-conception-refusee')).toBeNull()
  })

  it('clé absente : l’état publié en mémoire est dit, comme avant', () => {
    publierConceptionRefusee(77, enMemoire)
    rendre({ production: null })
    expect(screen.getByTestId('cal-conception-refusee')).toHaveTextContent(enMemoire.motif)
  })

  /* F28-4 — calepinage SANS lead : le serveur sert `nature: 'information'` (contrat `lot64_conception_sans_lead`) ; l'écran le dit
     en information neutre (ni icône ni ton d'alerte, ni lien), sans « n'a pas pu ». Un autre refus (`lot42_…`) garde l'alerte. */
  it.each([
    ['lot64_conception_sans_lead', 'information', false],
    ['lot42_conception_refusee', 'alerte', true],
  ])('F28-4 — %s : dit en %s', (variante, nature, alerte) => {
    const { conception_refusee: refus } = exempleContrat('calepinage', 'calepinage_resultat', variante)
    rendre({ conception_refusee: refus })
    const bandeau = screen.getByTestId('cal-conception-refusee')
    expect(bandeau).toHaveTextContent(refus.motif)
    expect([bandeau.dataset.nature, bandeau.getAttribute('role'), Boolean(bandeau.querySelector('svg'))])
      .toEqual([nature, 'status', alerte])
    expect(bandeau.className.includes('warning')).toBe(alerte)
    if (!alerte) expect(bandeau.textContent).not.toMatch(/n.a pas pu/)
  })

  /* R42-18 — dans la carte sombre « Calcul à refaire », la variante « carte » pose un fond de carte (blanc en clair) : son
     texte doit suivre le MÊME jeton (texte de carte), jamais hériter du texte pâle de la carte sombre qui l'entoure. */
  it('variante carte : le fond de carte vient avec le texte de carte (R42-18)', () => {
    render(<MemoryRouter><div className="dark bg-foreground text-background">
      <AlerteConceptionRefusee calepinageId={77} variante="carte"
        donnees={{ conception_refusee: { champ: 'onduleur_produit_id', motif: 'Refus servi.' } }} />
    </div></MemoryRouter>)
    const alerte = screen.getByTestId('cal-conception-refusee')
    expect(alerte).toHaveClass('bg-card')
    expect(alerte).toHaveClass('text-card-foreground')
  })
})

/* Lot 60 (point 3) — le suivi du job de fond se dit interrompu (relecture du job échouée, ici un 404 sur `moteur/resultat/`)
   alors que la simulation peut être finie : le résultat est RELU une seule fois (`calepinages.resultat`) avant de parler.
   Formes : accusé = `calepinage_simulation.exemple_accepte` ; résultats = `calepinage_resultat.exemple` (simulé, à jour),
   `exemple_perime` (simulation périmée) et `exemple_vide` (jamais simulé), tels que le serveur les sert. */
describe('Suivi interrompu : le résultat est relu avant de dire l’interruption (lot 60, point 3)', () => {
  const PHRASE = 'Le suivi du calcul de fond a été interrompu.'
  const lancerInterrompu = async (id, onTermine) => {
    calepinageApi.calepinages.simuler.mockResolvedValue(reponseContrat('calepinage', 'calepinage_simulation', 'exemple_accepte'))
    calepinageApi.moteur.resultat.mockRejectedValue({ response: { status: 404 } })
    const { container } = render(<MemoryRouter><BoutonCalculer calepinageId={id} intervalleMs={5} onTermine={onTermine} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    return container
  }

  it('résultat servi à jour à la relecture : l’écran se rafraîchit, ni phrase ni « à refaire », une seule relecture', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple'))
    const onTermine = vi.fn()
    const container = await lancerInterrompu(601, onTermine)
    await waitFor(() => expect(onTermine).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(PHRASE)).toBeNull()
    expect(container.textContent).not.toMatch(/à refaire/)
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })

  it.each([['exemple_perime'], ['exemple_vide']])('résultat %s à la relecture : la phrase, comme avant, une seule relecture', async (variante) => {
    calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', variante))
    const onTermine = vi.fn()
    await lancerInterrompu(602, onTermine)
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    expect(onTermine).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })

  it('relecture elle-même en échec : la phrase', async () => {
    calepinageApi.calepinages.resultat.mockRejectedValue({ response: { status: 500 } })
    await lancerInterrompu(603, vi.fn())
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
  })
})

/* R27-4 — « Recalculer » sur une simulation déjà à jour : `POST simuler/` répond 200 `deja_calcule` (sans job). L'écran le
   dit TOUT DE SUITE, daté du calcul existant (même format que la date de simulation de Résultats), sans suivre de file, et
   le bouton reste actif. Formes : `calepinage_resultat.exemple` (simulé, à jour) ; réponses `calepinage_simulation`
   `exemple_deja_calcule` et `exemple_accepte` (202, inchangé : le job est suivi), telles que le serveur les sert. */
describe('Simulation déjà à jour : la phrase immédiate, aucun suivi de file (R27-4)', () => {
  afterEach(() => { vi.useRealTimers() })
  const phrase = (date) => `Simulation déjà à jour, rien n’a changé depuis le ${formatDate(date)}.`
  it.each([
    ['exemple_deja_calcule', true, 0, false],
    ['exemple_accepte', false, 1, true],
  ])('réponse %s : phrase dite = %s, relectures du job = %s, bouton désactivé = %s', async (variante, dite, suivis, bloque) => {
    vi.useFakeTimers()
    const reponse = reponseContrat('calepinage', 'calepinage_simulation', variante)
    calepinageApi.calepinages.simuler.mockResolvedValue(reponse)
    calepinageApi.moteur.resultat.mockResolvedValue({ data: { ...reponse.data, statut: 'running' } })
    const onTermine = vi.fn()
    render(<MemoryRouter><BoutonCalculer calepinageId={627} intervalleMs={5}
      data={exempleContrat('calepinage', 'calepinage_resultat', 'exemple')} onTermine={onTermine} /></MemoryRouter>)
    fireEvent.click(screen.getByTestId('calx48-lancer-bouton'))
    await act(async () => {}) // les promesses seules : l'horloge n'avance pas
    expect(calepinageApi.calepinages.simuler).toHaveBeenCalledWith(627) // « Recalculer » ne force pas : le serveur juge
    const dit = screen.queryByTestId('r27-deja-a-jour')
    expect(dit?.textContent ?? null).toBe(dite ? phrase(reponse.data.calcule_le) : null)
    if (dite) expect(dit).toHaveAttribute('role', 'status')
    expect(calepinageApi.moteur.resultat).toHaveBeenCalledTimes(suivis)
    expect(screen.getByTestId('calx48-lancer-bouton').disabled).toBe(bloque)
    expect(onTermine).not.toHaveBeenCalled()
  })
})

/* Lot 65 (images) — la liste servie par `parcours.manque` sur un calepinage sans matériel (pile locale, 20/12) disait
   « module PV non désigné » deux fois et « onduleur non désigné » trois fois sous trois formes (la ligne du contrôle
   « Matériel électrique désigné » qui joint les deux, et trois avertissements `divers`), en minuscule. Une ligne par
   geste, la cible du point le plus grave (Matériel électrique), une majuscule ; les autres lignes restent telles quelles.
   Mutant : rendre la clé de dédoublonnage au seul texte, ou ne plus couper la phrase jointe ⇒ échec. */
it('lot 65 — une ligne par geste : « désigner le module », « désigner l’onduleur » une fois chacun, avec une majuscule', async () => {
  const geste = 'désignez-le dans l\'onglet Matériel électrique'
  const elec = { etape: 'electrique', gravite: 'a_regler', nombre: 1, cible: { onglet: 'materiel-electrique', champ: '' } }
  const divers = { etape: 'resultats', gravite: 'info', nombre: 1, code: 'divers', cible: { onglet: 'production', champ: '' } }
  const manque = [
    { ...elec, code: 'norme_absente', nombre: 2, cible: { onglet: 'reglages', champ: 'norme' },
      message: 'Aucune norme électrique n\'est choisie : les câbles et les protections ne sont pas calculés.' },
    { ...elec, code: 'materiel_designe', message: `module PV non désigné — ${geste} ; onduleur non désigné — ${geste}` },
    { ...elec, code: 'chutes_tension', cible: { onglet: 'cheminement-cables', champ: '' },
      message: 'aucun cheminement n\'est tracé sur ce plan : il n\'y a pas de tronçon à mesurer.' },
    { ...divers, message: `onduleur : aucun onduleur désigné — ${geste}` },
    { ...divers, message: `module PV non désigné — ${geste}` },
    { ...divers, message: `onduleur non désigné — ${geste}` },
    { ...divers, code: 'coefficients_non_sources', cible: { onglet: 'reglages', champ: '' },
      message: 'températures habituelles supposées : celles du site ne sont pas connues' },
  ]
  render(<MemoryRouter><ListeManques calepinageId={1} manque={manque} /></MemoryRouter>)
  const lignes = await screen.findAllByTestId('calx48-manque-ligne')
  const textes = lignes.map((l) => l.textContent)
  expect(textes.filter((t) => /module PV/i.test(t))).toEqual([`Module PV non désigné — ${geste}`])
  expect(textes.filter((t) => /onduleur/i.test(t))).toEqual([`Onduleur non désigné — ${geste}`])
  for (const l of lignes.filter((n) => /désigné/.test(n.textContent))) {
    expect(l).toHaveAttribute('href', '/calepinage/1?onglet=materiel-electrique')
  }
  expect(textes).toHaveLength(5)
  for (const t of textes) expect(t.charAt(0)).toBe(t.charAt(0).toLocaleUpperCase('fr'))
  expect(textes).toContain('Aucun cheminement n\'est tracé sur ce plan : il n\'y a pas de tronçon à mesurer.')
  expect(screen.getByText('× 2')).toBeInTheDocument()
})

/* ACAL700 — après simulation aussi : le Dossier électrique et la Terre disent chacun « aucune norme » avec sa phrase, le
   serveur sert DEUX lignes `norme_absente` (il ne fond que les phrases identiques). Un geste : une ligne, deux phrases. */
it('ACAL700 — « Ce qui manque encore » : deux « norme_absente » vers le même champ font UNE ligne qui garde chaque phrase', () => {
  const norme = { code: 'norme_absente', etape: 'electrique', gravite: 'a_regler', nombre: 1, cible: { onglet: 'reglages', champ: 'norme' } }
  const cables = 'Aucune norme électrique n’est choisie : les câbles et les protections ne sont pas calculés.'
  const schema = 'Calibres et sections non calculés : aucune norme électrique n’est choisie.'
  render(<MemoryRouter><ListeManques calepinageId={1} manque={[{ ...norme, message: cables }, { ...norme, message: schema }]} /></MemoryRouter>)
  expect(screen.getAllByTestId('calx48-manque-ligne')).toHaveLength(1)
  const liste = within(screen.getByTestId('calx48-manques-liste'))
  expect(liste.getAllByRole('listitem')).toHaveLength(1)
  expect(liste.getByRole('listitem')).toHaveTextContent(cables)
  expect(liste.getByRole('listitem')).toHaveTextContent(schema)
})

/* Lot 66 / relance (calepinage 2366) — la relance finit en échec : le matériel du moteur n'est pas celui que lit le
   calepinage (champ `simulation.materiel`, `tasks.py::CHAMP_POSE_NON_SIMULEE`). Un geste EXPLICITE reprend le matériel
   que sert l'étape Électrique (celui du devis), le désigne, PUIS relance — jamais une écriture sans clic. */
describe('Matériel du moteur divergent : « Reprendre le matériel du devis et relancer » (lot 66)', () => {
  const motif = 'La simulation de la pose n’a pas pu être mise à jour : le matériel retenu par le moteur n’est pas celui '
    + 'que lit le calepinage.'
  const echec = (champ) => {
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: { job_id: 5, kind: 'calepinage', nature: 'simulation' } })
    calepinageApi.moteur.resultat.mockResolvedValueOnce({
      data: { job_id: 5, statut: 'failed', progress_pct: 100, resultat: null, message_erreur: motif,
        elements: [{ statut: 'failed', champ, motif }] },
    })
    calepinageApi.moteur.resultat.mockResolvedValue({ data: { job_id: 5, statut: 'running', progress_pct: 10 } })
  }

  it('le clic désigne module et onduleur servis, puis relance la simulation forcée', async () => {
    echec('simulation.materiel')
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { materiel: {
      module: { produit_id: 11, provenance: 'moteur' }, onduleur: { produit_id: 22, provenance: 'moteur' } } } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    render(<MemoryRouter><BoutonCalculer calepinageId={42} intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    const refus = await screen.findByTestId('calx48-refus')
    const geste = within(refus).getByTestId('cal-reprendre-materiel')
    expect(geste).toHaveTextContent('Reprendre le matériel du devis et relancer')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled() // rien sans le clic
    fireEvent.click(geste)
    await waitFor(() => expect(calepinageApi.calepinages.simuler).toHaveBeenCalledTimes(2))
    const enregistrer = calepinageApi.calepinages.enregistrerEntreeElectrique
    expect(enregistrer).toHaveBeenCalledWith(42, { module_produit: 11, onduleur_produit: 22 }, expect.anything())
    expect(enregistrer.mock.invocationCallOrder[0]).toBeLessThan(
      calepinageApi.calepinages.simuler.mock.invocationCallOrder[1])
    expect(calepinageApi.calepinages.simuler).toHaveBeenLastCalledWith(42, { forcer: true })
  })

  it('sans matériel servi, rien n’est écrit ni relancé et la raison est dite', async () => {
    echec('simulation.materiel')
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, onduleur: null } } })
    render(<MemoryRouter><BoutonCalculer calepinageId={42} intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    fireEvent.click(within(await screen.findByTestId('calx48-refus')).getByTestId('cal-reprendre-materiel'))
    expect(await screen.findByText(/Désignez-les à l’étape Électrique/)).toBeInTheDocument()
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.simuler).toHaveBeenCalledTimes(1)
  })

  it('un autre refus « simulation » (pose jamais simulée) n’a pas ce geste', async () => {
    echec('simulation')
    render(<MemoryRouter><BoutonCalculer calepinageId={42} intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    expect(within(await screen.findByTestId('calx48-refus')).queryByTestId('cal-reprendre-materiel')).toBeNull()
  })
})

/* Lot 66 — « Pertes totales » partiel : la mention servie sous la valeur, en guidé comme en expert ; rien si complet. */
describe('PanneauProduction — total des pertes partiel (lot 66)', () => {
  const servirTotal = (complete) => {
    const reponse = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    Object.assign(reponse.data.production.total, {
      complete, mention_pertes: 'partiel — 7 pertes non renseignées, non comptées dans ce total',
    })
    calepinageApi.calepinages.resultat.mockResolvedValue(reponse)
  }
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  const rendre = () => render(<MemoryRouter><PanneauProduction calepinageId={1} /></MemoryRouter>)
  afterEach(() => { try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })

  it('incomplet : la mention sous « Pertes totales », guidé et expert ; complet : rien', async () => {
    servirTotal(false)
    rendre()
    expect(await screen.findByTestId('lot66-pertes-partielles'))
      .toHaveTextContent('partiel — 7 pertes non renseignées, non comptées dans ce total')
    cleanup()
    localStorage.setItem(CLE_EXPERT, '1')
    servirTotal(false)
    rendre()
    expect(await screen.findByTestId('lot66-pertes-partielles')).toBeInTheDocument()
    cleanup()
    servirTotal(true)
    rendre()
    await screen.findByTestId('cal236-panneau')
    expect(screen.queryByTestId('lot66-pertes-partielles')).toBeNull()
  })
})

/* Lot 73 (P87-4) — un refus qui nomme un champ de la fiche du lead dit où le corriger et y mène. */
describe('Refus de la conception qui nomme un champ de la fiche (P87-4)', () => {
  it('« (à corriger : …) Ouvrir la fiche du lead » pointe la fiche sur ce champ', async () => {
    const { data } = reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple_refus_champ')
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: { calepinage: { id: 78, lead: 12 } } })
    render(<MemoryRouter><AlerteConceptionRefusee calepinageId={78}
      donnees={{ conception_refusee: { champ: '', motif: `Recalcul impossible : ${data.refus}` } }} /></MemoryRouter>)
    const correction = await screen.findByTestId('cal-correction-fiche')
    expect(correction).toHaveTextContent(`(à corriger : ${data.refus_objet})`)
    expect(within(correction).getByRole('link', { name: 'Ouvrir la fiche du lead' }))
      .toHaveAttribute('href', '/crm/leads/12?champ=jours_ouverture')
  })
})

/* Lot 73 (P87-2) — un échec dit QUAND, propose « Réessayer » (la même simulation), et un second échec se voit. */
describe('Échec de simulation : heure et nouvel essai (P87-2)', () => {
  it('PVGIS injoignable : heure servie, « Réessayer » relance, la nouvelle heure remplace l’ancienne', async () => {
    const motif = 'PVGIS est injoignable ou trop lent à répondre.'
    const echec = (le) => ({ data: { job_id: 5, statut: 'failed', progress_pct: 5, resultat: null, message_erreur: motif,
      termine_le: le, elements: [{ statut: 'failed', champ: 'production', motif }] } })
    const [premier, second] = ['2026-12-22T19:35:12+01:00', '2026-12-22T19:41:40+01:00']
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: { job_id: 5, kind: 'calepinage', nature: 'simulation' } })
    calepinageApi.moteur.resultat.mockResolvedValueOnce(echec(premier)).mockResolvedValueOnce(echec(second))
    render(<MemoryRouter><BoutonCalculer calepinageId={44} intervalleMs={5} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('calx48-lancer-bouton'))
    expect(await screen.findByTestId('cal-echec-heure')).toHaveTextContent(dateHeureMaroc(premier))
    fireEvent.click(screen.getByTestId('calx48-reessayer'))
    await waitFor(() => expect(screen.getByTestId('cal-echec-heure')).toHaveTextContent(dateHeureMaroc(second)))
    expect(calepinageApi.calepinages.simuler).toHaveBeenLastCalledWith(44, { forcer: true })
  })
})

/* D-ACAL-316 — devis envoyé ou accepté sans donnée de chaleur : la note interne servie est affichée, absente sinon. */
describe('PanneauProduction — note interne d’un devis déjà reçu par le client (ACAL2180)', () => {
  const rendre = (note) => {
    const { data } = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: { ...data, ...note } })
    render(<MemoryRouter><PanneauProduction calepinageId={1} /></MemoryRouter>)
    return screen.findByTestId('cal236-total')
  }

  it('sans note : rien ; avec note : elle est dite et le total reste affiché', async () => {
    await rendre({ note_interne: null })
    expect(screen.queryByTestId('cal-note-interne')).toBeNull()
    cleanup()
    await rendre({ note_interne: 'Fiche sans donnée de chaleur.' })
    expect(screen.getByTestId('cal-note-interne')).toHaveTextContent('Fiche sans donnée de chaleur.')
  })
})

/* Lot 25 (critique K, A2) — le résultat que l'étape Résultats relit n'est publié que s'il vaut pour la version COURANTE de la
   pose (même porte que `relireResultatPartage`) : une lecture partie avant un enregistrement ne devient jamais « fraîche ». */
describe('Étape Résultats — publication versionnée du résultat lu (critique K, A2)', () => {
  const COMPLET = () => exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
  const rendre = () => render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
  beforeEach(() => {
    configure({ asyncUtilTimeout: 8000 })
    oublierLecturesServies()
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  })
  afterEach(() => { configure({ asyncUtilTimeout: 1000 }) })

  it('une réponse partie avant un enregistrement n’est pas publiée ; la lecture repart sur la version courante', async () => {
    const { ecouterResultat } = await import('../atelier/simulationFraiche')
    const ancienne = COMPLET()
    ancienne.production.total.p50_kwh = 11111
    const recente = COMPLET()
    recente.production.total.p50_kwh = 22222
    let rendreAncienne
    calepinageApi.calepinages.resultat
      .mockReturnValueOnce(new Promise((ok) => { rendreAncienne = ok }))
      .mockResolvedValue({ data: recente })
    declarerSource(1, '1|v1')
    const publies = []
    const arret = ecouterResultat(1, (r) => publies.push(r.production.total.p50_kwh))
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1))
    declarerSource(1, '1|v2') // un enregistrement survient pendant la lecture
    rendreAncienne({ data: ancienne })
    await waitFor(() => expect(publies).toContain(22222))
    expect(publies).not.toContain(11111)
    arret()
  })
})

/* R104-9 — une pose NON enregistrée (24 panneaux) est à l'écran, la simulation servie est celle de la pose enregistrée
   (10 panneaux) : l'étape le DIT, avec les deux nombres, et aucun chiffre n'y est nommé comme celui de la pose affichée.
   Module voisin : EtapeResultats.test.jsx dépasse 2 000 lignes (FICHIER_MUR). */
describe('Étape Résultats — pose à l’écran différente de la pose simulée (R104-9)', () => {
  const poseDessinee = (count, kwc) => ({
    serializeLayout: () => ({ zones: [{ vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count, kwc } }] }),
  })
  const servi = (modules) => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    return { ...d, simule: true, simulation_perimee: false, pose: { ...d.pose, total_modules: modules } }
  }
  const rendre = (builderApi) => render(<MemoryRouter><EtapeResultats calepinageId={1} builderApi={builderApi} /></MemoryRouter>)
  const bandeau = () => document.querySelector('[data-zone="pose-ecran-differente"]')
  let publierPoseModifiee
  beforeEach(async () => {
    configure({ asyncUtilTimeout: 8000 })
    oublierLecturesServies()
    declarerSource(1, `r104-9-${Math.random()}`)
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } });
    ({ publierPoseModifiee } = await import('../atelier/simulationFraiche'))
  })
  afterEach(() => { publierPoseModifiee(1, false); configure({ asyncUtilTimeout: 1000 }) })

  it('10 panneaux simulés, 24 à l’écran non enregistrés : le bandeau dit les deux nombres et le geste', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi(10) })
    publierPoseModifiee(1, true)
    rendre(poseDessinee(24, 13.2))
    await screen.findByTestId('cal-resultats-tuiles')
    await waitFor(() => expect(bandeau()).not.toBeNull())
    expect(bandeau()).toHaveTextContent('10 panneaux')
    expect(bandeau()).toHaveTextContent('24')
    expect(bandeau()).toHaveTextContent(/enregistrez/i)
    expect(bandeau()).toHaveTextContent(/relancez la simulation/i)
    // Le chiffre du héros est nommé comme celui de la pose ENREGISTRÉE, jamais comme celui de la pose affichée.
    expect(document.querySelector('[data-tuile="heros"]')).toHaveTextContent('pose enregistrée')
    expect(document.body).not.toHaveTextContent('votre pose en compte 10')
  })

  it.each([
    ['enregistrement en cours', { enregistrementEnCours: true }, {}],
    ['simulation repartie d’elle-même', {}, { simulation_automatique: { en_cours: true, job_id: 9, manquants: [] } }],
  ])('N23 — %s : le bandeau reste, sans « Enregistrez la pose, puis relancez la simulation »', async (_cas, props, plus) => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: { ...servi(10), ...plus } })
    publierPoseModifiee(1, true)
    render(<MemoryRouter><EtapeResultats calepinageId={1} builderApi={poseDessinee(24, 13.2)} {...props} /></MemoryRouter>)
    await waitFor(() => expect(bandeau()).not.toBeNull())
    expect(bandeau()).toHaveTextContent('10 panneaux')
    expect(bandeau()).not.toHaveTextContent(/relancez la simulation/i)
  })

  it('même nombre de panneaux mais scène modifiée : le bandeau dit que les chiffres sont ceux de la pose enregistrée', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi(10) })
    publierPoseModifiee(1, true)
    rendre(poseDessinee(10, 5.5))
    await screen.findByTestId('cal-resultats-tuiles')
    await waitFor(() => expect(bandeau()).not.toBeNull())
    expect(bandeau()).toHaveTextContent('modifiée')
    expect(bandeau()).toHaveTextContent('10 panneaux')
  })

  it('pose enregistrée et affichée identiques (rien de modifié) : aucun bandeau, le héros garde son nom', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi(10) })
    rendre(poseDessinee(10, 5.5))
    await screen.findByTestId('cal-resultats-tuiles')
    expect(bandeau()).toBeNull()
    expect(document.querySelector('[data-tuile="heros"]')).not.toHaveTextContent('pose enregistrée')
  })
})

/* N12 — après « Enregistrer » depuis Résultats, la coque relit et PUBLIE (simulation repartie), puis un autre lecteur publie
   sa fin : l'étape montre la MÊME lecture que la mention « Simulation à jour » de l'en-tête, jamais le chiffre d'avant. */
describe('Étape Résultats — enregistrement, relance du serveur, fin de simulation (N12)', () => {
  // L'enveloppe axios passe par un helper : la garde des formes apparie par nom de fonction.
  const lecture = (data) => ({ data })
  const servi = (p50, plus = {}) => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    Object.assign(d, { simule: true, simulation_perimee: false, production_nature: 'simulation_a_jour' }, plus)
    d.production.total = { ...d.production.total, p50_kwh: p50, complete: true }
    return d
  }
  const relance = () => servi(16163, { simule: false, simulation_perimee: true, production_nature: 'simulation_perimee',
    motif: 'le plan de pose a changé', simulation_automatique: { en_cours: true, job_id: 9, manquants: [] } })
  const heros = () => document.querySelector('[data-tuile="heros"]')
  const monter = async () => {
    oublierLecturesServies()
    declarerSource(1, `n12-${Math.random()}`)
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.calepinages.resultat.mockResolvedValue(lecture(servi(16163)))
    render(<MemoryRouter><EtapeResultats calepinageId={1} intervalleMs={5} /></MemoryRouter>)
    await screen.findByTestId('cal-resultats-tuiles')
    expect(heros()).toHaveTextContent(/16\s163/)
  }

  it('la relance publiée retire l’ancien chiffre, l’étape la suit et montre la dernière lecture', async () => {
    await monter()
    let finir
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise((r) => { finir = r }))
    act(() => publierResultat(1, relance()))
    expect(document.querySelector('[data-zone="simulation-en-cours"]')).not.toBeNull()
    expect(heros()).toBeNull()
    calepinageApi.calepinages.resultat.mockResolvedValue(lecture(servi(17318)))
    await act(async () => { finir(lecture(servi(17318))) })
    await waitFor(() => expect(heros()).toHaveTextContent(/17\s318/))
  })

  it('la fin lue et publiée par un AUTRE écran change le chiffre de l’étape sans nouvelle lecture', async () => {
    await monter()
    const lues = calepinageApi.calepinages.resultat.mock.calls.length
    act(() => publierResultat(1, servi(17318)))
    expect(heros()).toHaveTextContent(/17\s318/)
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(lues)
  })
})

/* R104-11 — résultat INCOMPLET (aucune tuile) : la batterie du devis lié que la simulation ne compte pas reste dite. */
describe('Étape Résultats — batterie du devis non simulée, résultat incomplet (R104-11)', () => {
  beforeEach(() => {
    configure({ asyncUtilTimeout: 8000 })
    oublierLecturesServies()
    declarerSource(1, `r104-11-${Math.random()}`)
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  })
  afterEach(() => { configure({ asyncUtilTimeout: 1000 }) })

  // Serveur d'avant (`batterie_du_devis_non_simulee` seule), puis les DEUX clés : une seule phrase, la nouvelle (R104-11).
  it.each([[['batterie_du_devis_non_simulee']], [['batterie_du_devis_non_simulee', 'batterie_du_devis']]])('la phrase et le geste servis sont à l’écran sans les tuiles (%s)', async (cles) => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    const servie = exempleContrat('calepinage', 'calepinage_resultat', cles.at(-1))
    d.production.total = { ...d.production.total, complete: false }
    // GET calepinages/<id>/resultat/ (contrat calepinage_resultat.json) : l'enveloppe axios passe par un helper, la garde des
    // formes apparie par nom de fonction et confondrait ce `resultat` avec `moteur.resultat` (job).
    const lecture = (data) => ({ data })
    Object.assign(d, { simule: true, simulation_perimee: false },
      Object.fromEntries(cles.map((cle) => [cle, exempleContrat('calepinage', 'calepinage_resultat', cle)])))
    calepinageApi.calepinages.resultat.mockResolvedValue(lecture(d))
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    await waitFor(() => expect(document.querySelector('[data-zone="batterie-du-devis"]')).not.toBeNull())
    expect(document.querySelector('[data-zone="batterie-du-devis"]').textContent).toBe(`${servie.phrase} ${servie.geste}`)
    expect(screen.queryByTestId('cal-resultats-tuiles')).toBeNull()
  })
})

/* R104-3 — simulation À JOUR : aucun lecteur Expert ne redemande de la relancer (motif serveur `MOTIF_SANS_COURBE`). */
describe('Expert, simulation à jour : la part absente sans « relancez la simulation » (R104-3)', () => {
  const MOTIF = 'L\'autoconsommation n\'est pas calculée : saisissez la consommation, ou relancez la simulation si elle l\'est déjà.'
  function ModeExpert({ actif }) {
    const [, basculer] = useModeExpert()
    useEffect(() => { basculer(actif) }, [actif, basculer])
    return null
  }

  it('tuile « De la consommation », graphique mensuel et journée type suivent le verdict', async () => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    Object.assign(d, { simule: true, simulation_perimee: false, production_nature: 'simulation_a_jour' })
    d.pose = { ...d.pose, total_modules: 10 }
    d.autoconsommation = { taux_couverture: null, par_mois: null, motif_absence: MOTIF }
    d.production.mensuel = [{ mois: 6, p50_kwh: 1200 }]
    const lecture = (data) => ({ data })
    calepinageApi.calepinages.resultat.mockResolvedValue(lecture(d))
    calepinageApi.calepinages.exportCsv.mockResolvedValue({ data: ['annee;mois;jour;heure;production_kw;irradiance_plan_w_m2',
      ...[11, 12].map((h) => `2021;6;15;${h};5,0;800,00`)].join('\r\n') })
    render(<MemoryRouter><ModeExpert actif /><PanneauProduction calepinageId={7} /></MemoryRouter>)
    const lecteurs = [await screen.findByTestId('acal709-couverture'), await screen.findByTestId('acal453-motif'),
      await screen.findByTestId('acal446-sans-charge')]
    for (const lecteur of lecteurs) {
      expect(lecteur).toHaveTextContent('saisissez la consommation')
      expect(lecteur).not.toHaveTextContent('relancez la simulation')
    }
    cleanup()
    render(<ModeExpert actif={false} />)
  })
})

describe('Part non servie : la raison dit la vraie cause (relecture R104-6)', () => {
  it('jamais simulé ou périmé : jamais « non servis par cette simulation »', () => {
    expect(raisonPartAbsente(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'))).toBe('La simulation n’a pas encore été lancée.')
    expect(raisonPartAbsente(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime')))
      .toBe('La simulation n’est plus à jour pour cette pose : relancez-la.')
    expect(raisonPartAbsente({ simule: true })).toBe('Part couverte, autoconsommation et surplus non servis par cette simulation.')
  })
})

/* N12-EXPERT — onglet Production et diagramme de pertes (Expert) : une lecture publiée par un autre écran (enregistrement,
   fin de simulation) remplace la leur, sans nouvelle requête ; jamais l'ancien chiffre dit « à jour ». */
describe('Expert — Production et diagramme de pertes suivent la lecture publiée (N12)', () => {
  const lecture = (data) => ({ data })
  const servi = (kwh, plus = {}) => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    Object.assign(d, { simule: true, simulation_perimee: false, production_nature: 'simulation_a_jour' }, plus)
    d.production.total = { ...d.production.total, p50_kwh: kwh, complete: true }
    Object.assign(d.cascade.etapes[0], { kwh_avant: kwh, kwh_apres: kwh })
    return d
  }
  const perime = () => servi(16163, { simule: false, simulation_perimee: true, production_nature: 'simulation_perimee',
    motif: 'le plan de pose a changé' })
  const monter = async (ecran, repere) => {
    declarerSource(1, `n12x-${Math.random()}`)
    calepinageApi.calepinages.resultat.mockResolvedValue(lecture(servi(16163)))
    render(<MemoryRouter>{ecran}</MemoryRouter>)
    const panneau = await screen.findByTestId(repere)
    expect(panneau).toHaveTextContent(/16\s163/)
    return panneau
  }

  it.each([
    ['onglet Production', <PanneauProduction key="p" calepinageId={1} />, 'cal236-panneau'],
    ['diagramme de pertes', <DiagrammePertes key="d" calepinageId={1} />, 'cal143-panneau'],
  ])('%s : la lecture publiée remplace l’ancienne, sans requête de plus', async (_nom, ecran, repere) => {
    const panneau = await monter(ecran, repere)
    const lues = calepinageApi.calepinages.resultat.mock.calls.length
    act(() => publierResultat(1, perime()))
    expect(screen.getByTestId('calx48-perime')).toHaveTextContent('le plan de pose a changé')
    act(() => publierResultat(1, servi(17318)))
    expect(screen.queryByTestId('calx48-perime')).toBeNull()
    expect(panneau).toHaveTextContent(/17\s318/)
    expect(panneau).not.toHaveTextContent(/16\s163/)
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(lues)
  })

  it('« Simulation déjà à jour » s’efface quand la lecture publiée dit la simulation périmée', async () => {
    calepinageApi.calepinages.simuler.mockResolvedValue({ data: { deja_calcule: true } })
    await monter(<PanneauProduction calepinageId={1} />, 'cal236-panneau')
    fireEvent.click(screen.getByTestId('calx48-lancer-bouton'))
    await screen.findByTestId('r27-deja-a-jour')
    act(() => publierResultat(1, perime()))
    expect(screen.queryByTestId('r27-deja-a-jour')).toBeNull()
  })
})

/* ACAL2015 (D-ACAL-275) — devis envoyé ET brouillon plus récent : « annonce » est réservé au devis envoyé.
   Module voisin : EtapeResultats.test.jsx dépasse 2 000 lignes (FICHIER_MUR). */
describe('Étape Résultats — devis envoyé et brouillon plus récent (ACAL2015)', () => {
  beforeEach(() => {
    configure({ asyncUtilTimeout: 8000 })
    oublierLecturesServies()
    declarerSource(1, `acal2015-${Math.random()}`)
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  })
  afterEach(() => { configure({ asyncUtilTimeout: 1000 }) })

  it('« annonce » nomme le devis envoyé avec son chiffre, le brouillon est dit à part', async () => {
    const bloc = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    bloc.devis_envoye.production_annuelle_kwh = 9609
    bloc.devis_lie = { devis: 999, reference: 'DEV-202612-0055', statut: 'brouillon', a_jour: true }
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    d.conception = bloc
    d.ecart_devis = { devis: 999, reference: 'DEV-202612-0055', production_devis_kwh: 10570, p50_calepinage_kwh: 10570, ecart_pct: 0, mention: '' }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    const nombre = (n) => formatNumber(n, { decimals: 0 }).replace(/\s+/g, ' ')
    const ligne = await screen.findByTestId('acal1638-devis-annonce')
    expect(ligne).toHaveTextContent(`Le devis ${bloc.devis_envoye.reference} annonce : ${nombre(9609)} kWh/an`)
    expect(ligne).not.toHaveTextContent(nombre(10570))
    expect(screen.getByTestId('acal2015-brouillon-a-part')).toHaveTextContent(`Brouillon DEV-202612-0055 : ${nombre(10570)} kWh/an`)
    expect(document.body).not.toHaveTextContent('Le devis annonce')
  })

  it.each(['refuse', 'expire'])('devis envoyé puis « %s », un autre envoyé ensuite : « annonce » nomme le dernier envoyé', async (statut) => {
    const bloc = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    Object.assign(bloc.devis_envoye, { statut, production_annuelle_kwh: 9609, version_plus_recente: null })
    bloc.devis_lie = { devis: 999, reference: 'DEV-202612-0055', statut: 'envoye', a_jour: true }
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    d.conception = bloc
    d.ecart_devis = { devis: 999, reference: 'DEV-202612-0055', production_devis_kwh: 10570, p50_calepinage_kwh: 10570, ecart_pct: 0, mention: '' }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: d })
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    const ligne = await screen.findByTestId('acal1638-devis-annonce')
    expect(ligne).toHaveTextContent(`Le devis DEV-202612-0055 annonce : ${formatNumber(10570, { decimals: 0 }).replace(/\s+/g, ' ')} kWh/an`)
    expect(screen.queryByTestId('acal2015-brouillon-a-part')).toBeNull()
    expect(document.body).not.toHaveTextContent('Devis non envoyé')
  })
})

/* UN-CHIFFRE-PROD (rejeu N21) — 22 panneaux posés, 18 raccordés : le P50 servi compte DÉJÀ les seuls raccordés. Chaque écran
   dit ce P50 tel quel, jamais un second prorata 18/22 (17 003 à côté de 20 781). Le script du toit ne tourne pas sous
   vitest : les textes `rp9-*` de l'Expert sont écrits ici par SES fonctions, appelées comme `optimizer.ts` les appelle. */
describe('Un seul chiffre de production avec des panneaux non raccordés (N21)', () => {
  const N = 20781
  const PART = 18 / 22
  const KWC = 15.62
  const CARTE = { count: 22, kwc: KWC, annualKwh: 25000, savingsLow: 1, savingsHigh: 2 }
  const CHIFFRAGE = { kwc: { valeur: KWC, etat: 'servi' }, production_annuelle_kwh: { valeur: 25400, etat: 'servi' } }
  const servi = () => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    Object.assign(d, { simule: true, simulation_perimee: false, production_nature: 'simulation_a_jour' })
    d.pose = { ...d.pose, total_modules: 22, kwc: KWC }
    d.production.total = { ...d.production.total, kwc: 12.78, p50_kwh: N, complete: true }
    d.production.hors_chaine = { modules: 4, p50_kwh: null }
    Object.assign(d.cascade.etapes[0], { kwh_avant: N, kwh_apres: N })
    return d
  }
  const nombres = (texte) => [...texte.matchAll(/(\d[\d\s]*?)\s*kWh\s*\/\s*an/g)].map((m) => Number(m[1].replace(/\s/g, '')))
  // Les textes du constructeur : la carte « Production », la bande « Année 1 », le Total, la carte de la variante posée.
  const textesExpert = (chiffrage) => {
    const prodServie = (kwc) => productionServie(chiffrage, kwc)
    const posee = chiffresDeLaPose(CARTE, null, prodServie, PART)
    const pServie = prodServie(posee.kwc) != null ? posee.annualKwh : null
    const carte = document.createElement('p')
    peindreTotalProduction(carte, pServie != null ? texteProductionServie(pServie, chiffrage) : productionSansServie(chiffrage, posee.kwc))
    const bande = document.createElement('p')
    peindreBande(bande, CARTE, 0, true, chiffrage, false, posee.kwc, PART)
    return { carte: carte.textContent, bande: bande.textContent,
      total: texteTotalProduction(CARTE.annualKwh, KWC, true, chiffrage, PART),
      variante: texteChiffresVariante(CARTE, posee, null, String, String, true) }
  }
  const aJour = () => chiffrageAvecSimulation(CHIFFRAGE, p50Frais(servi()), null, kwcFrais(servi()), null,
    { repondu: true, productionDuRapport: true })

  beforeEach(() => {
    oublierLecturesServies()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi() })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.couverture.mockResolvedValue({ data: {} })
  })

  it('Panneaux en Expert (carte, bande, Total) : le P50 servi, jamais ramené une seconde fois aux raccordés', () => {
    const t = textesExpert(aJour())
    expect(nombres(t.carte)).toEqual([N])
    expect(t.carte).toMatch(/simulation/)
    expect(nombres(t.bande)[0]).toBe(N)
    expect(nombres(t.total)).toEqual([N])
    for (const texte of Object.values(t)) expect(nombres(texte).filter((n) => n !== N)).toEqual([])
  })

  it('sans simulation à jour : « estimation », jamais « simulation »', () => {
    const t = textesExpert(chiffrageAvecSimulation(CHIFFRAGE, null, null, null, null, { repondu: true }))
    expect(t.carte).toMatch(/estimation/)
    expect(t.total).toMatch(/estimation/)
    for (const texte of Object.values(t)) expect(texte).not.toMatch(/simulation\s*(:|\)|$)/)
  })

  it('Panneaux en Guidé, résumé « Avancé », Résultats et onglet Production : le même nombre', async () => {
    const carte = document.createElement('div')
    document.body.appendChild(carte)
    const t = textesExpert(aJour())
    const outil = document.createElement('div')
    outil.innerHTML = `<p id="rp9-reco-panels">22 × 710 W</p><p id="rp9-reco-kwc">15,62 kWc</p><p id="rp9-reco-prod">${t.carte}</p>`
    document.body.appendChild(outil)
    const ecrans = [
      ['Panneaux', <ContexteCoque.Provider key="p" value={{ noeuds: { surCarte: carte }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} /></ContexteCoque.Provider>, () => carte],
      ['Résumé', <ResumeAtelier key="r" calepinageId={7} lireLayout={() => null} />, (c) => c],
      ['Résultats', <EtapeResultats key="e" calepinageId={7} />, (c) => c],
      ['Production', <PanneauProduction key="o" calepinageId={7} />, (c) => c],
    ]
    for (const [nom, ecran, ou] of ecrans) {
      const { container } = render(<MemoryRouter>{ecran}</MemoryRouter>)
      await waitFor(() => expect(ou(container).textContent, nom).toMatch(/20\s781/), { timeout: 8000 })
      expect(ou(container).textContent, nom).not.toMatch(/17\s003/)
      cleanup()
    }
    outil.remove()
    carte.remove()
  })
})

/* UN-CHIFFRE-EXPERT — des panneaux non raccordés : la puissance POSÉE (`pose.kwc`) est celle de tous les écrans ;
   `production.total.kwc` ne compte que les raccordés et ne se dit pas « Puissance installée ». */
const avecNonRaccordes = () => {
  const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
  d.production.total.kwc = 5.76
  d.production.hors_chaine = { modules: 4, p50_kwh: null }
  return d
}

describe('UN-CHIFFRE-EXPERT — la « Puissance installée » est la puissance posée', () => {
  it('le registre des « ? » (production.kwc), rempli par le résultat servi entier, dit la puissance posée', async () => {
    const { default: registre } = await import('../../../../../backend/django_core/apps/calepinage/data/explications.json')
    const phrase = remplirPhrase(registre.entrees.find((e) => e.cle === 'production.kwc'), avecNonRaccordes())
    expect(phrase).toContain('puissance installée de 8,64 kWc')
    expect(phrase).not.toContain('5,76')
  })

  it('pose 8,64 kWc, raccordés 5,76 : la tuile Expert dit 8,64 kWc, jamais 5,76', () => {
    const d = avecNonRaccordes()
    const { container } = render(
      <MemoryRouter><ResultatHeros total={d.production.total} simule resultat={d} /></MemoryRouter>)
    expect(container).toHaveTextContent('8,64 kWc')
    expect(container).not.toHaveTextContent('5,76')
  })
})

describe('UN-CHIFFRE-EXPERT — parité : en-tête, Résultats et Expert, mêmes chaînes', () => {
  it('panneaux non raccordés : même kWc (en-tête et Expert), mêmes pertes totales (Résultats et Expert)', () => {
    const d = avecNonRaccordes()
    const texte = (element) => {
      const { container } = render(<MemoryRouter>{element}</MemoryRouter>)
      const lu = container.textContent.replace(/\s+/g, ' ')
      cleanup()
      return lu
    }
    const enTete = sousTitrePose(d).replace(/\s+/g, ' ')
    const tuiles = texte(<TuilesResultat data={d} />)
    const expert = texte(<ResultatHeros total={d.production.total} simule resultat={d} />)
    const kwc = /(\d[\d ]*,\d+) kWc/
    const pertes = (bloc, libelle) => bloc.match(new RegExp(`${libelle}\\s*(\\d+,\\d+) ?%`))?.[1]

    expect(enTete.match(kwc)?.[1]).toBe('8,64')
    expect(expert.match(new RegExp(`Puissance installée${kwc.source}`))?.[1]).toBe(enTete.match(kwc)[1])
    expect(pertes(tuiles, 'Pertes au total')).toBe('20,1')
    expect(pertes(expert, 'Pertes totales')).toBe(pertes(tuiles, 'Pertes au total'))
    // Le productible : mêmes décimales (aucune, comme Résultats et la maquette v2).
    expect(expert.match(/([\d\s]+(?:,\d+)?) kWh\/kWc/)?.[1].trim()).toBe(tuiles.match(/([\d\s]+(?:,\d+)?) kWh par kWc/)?.[1].trim())
  })
})

describe('UN-CHIFFRE-EXPERT — le tableau par pan : productible sans décimale', () => {
  it('chaque pan dit son productible comme Résultats et l’Expert, sans décimale', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
    calepinageApi.calepinages.resultat.mockResolvedValue(reponse)
    render(<MemoryRouter><PanneauProduction calepinageId={7} /></MemoryRouter>)
    const tableau = await screen.findByTestId('cal236-par-pan')
    const pans = reponse.data.production.par_pan
    expect(pans.some((p) => !Number.isInteger(p.specific_yield_kwh_kwc))).toBe(true)
    const dits = within(tableau).getAllByRole('row').slice(1).map((r) => r.lastElementChild.textContent.replace(/\s/g, ' '))
    expect(dits).toEqual(pans.map((p) => `${formatNumber(p.specific_yield_kwh_kwc, { decimals: 0 })} kWh/kWc`.replace(/\s/g, ' ')))
  })
})

/* UN-CHIFFRE-PANNEAUX — l'étape Panneaux lit la puissance SERVIE ; un chiffre que seul l'écran connaît se dit. Le script du
   toit ne tourne pas sous vitest : ses contrôles `rp9-*` sont écrits ici. */
describe('UN-CHIFFRE-PANNEAUX — l’étape Panneaux dit un seul kWc', () => {
  const noeuds = []
  const noeud = (html = '') => {
    const n = document.body.appendChild(document.createElement('div'))
    n.innerHTML = html
    noeuds.push(n)
    return n
  }
  afterEach(async () => {
    const { publierPoseModifiee } = await import('../atelier/simulationFraiche')
    publierPoseModifiee(7, false)
    cleanup()
    noeuds.splice(0).forEach((n) => n.remove())
  })
  const sansPose = () => enregistre({ total_modules: 0, kwc: null, pans: [] }, 'exemple_vide') // rien d’enregistré
  const enregistre = (plus = {}, exemple = 'exemple') => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', exemple))
    d.pose = { ...d.pose, ...plus }
    return d
  }
  const monter = ({ resultat = sansPose(), cible = {}, catalogue = { modules: [] }, panneaux = '12 × 717 W', kwc = '8,61 kWc', tiennent = 14, lePlus = false, besoin = '12', builderApi = null, enregistreLe = null } = {}) => {
    oublierLecturesServies()
    const c = structuredClone(exempleContrat('calepinage', 'calepinage_cible_factures', 'exemple'))
    Object.assign(c.cible_factures, cible)
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultat })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: c })
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: catalogue })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.couverture.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_cible_factures', 'exemple_couverture') })
    noeud(`<input id="rp9-need-input" value="${besoin}" ${lePlus ? 'data-le-plus="1"' : ''}>
      <p id="rp9-need-note" data-tiennent="${tiennent}"></p><p id="rp9-reco-panels">${panneaux}</p><p id="rp9-reco-kwc">${kwc}</p>
      <select id="rp9-pan-module-select"><option value="">—</option>${catalogue.modules.map((e) => `<option value="${e.module.id}" selected>${e.module.libelle}</option>`).join('')}</select>`)
    const carte = noeud()
    const arbre = (props) => (
      <MemoryRouter><ContexteCoque.Provider value={{ noeuds: { surCarte: carte }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} builderApi={builderApi} enregistreLe={enregistreLe} {...props} /></ContexteCoque.Provider></MemoryRouter>)
    const vue = render(arbre({}))
    relancer = (props) => vue.rerender(arbre(props))
    return carte
  }
  let relancer = null
  /** Le geste d'atelier puis son enregistrement : l'écran porte la nouvelle pose, `resultat/` est relu (vol ou échec). */
  const enregistrerEnAtelier = async (mode, { panneaux, kwc }) => {
    await bouger(true)
    document.getElementById('rp9-reco-panels').textContent = panneaux
    document.getElementById('rp9-reco-kwc').textContent = kwc
    calepinageApi.calepinages.resultat.mockImplementation(mode === 'échec'
      ? () => Promise.reject(Object.assign(new Error('500'), { response: { status: 500 } })) : () => new Promise(() => {}))
    await bouger(false)
    relancer({ enregistreLe: 't2' })
  }
  const bande = () => screen.getByTestId('cal-sur-carte-resume').textContent.replace(/\s+/g, ' ')
  const max = () => screen.getByTestId('cal-panneaux-option-max')
  const facture = () => screen.getByTestId('cal-panneaux-option-facture')

  it('« Couvrir la facture » : deux décimales, comme partout (module converti et conception du lead)', async () => {
    const module = { id: 'produit-1', libelle: 'Panneau 710 Wc', pmaxWc: 710, longueurMm: 2384, largeurMm: 1303 }
    monter({ cible: { kwc: 6.9, panneaux: 12, module_wc: 580 },
      catalogue: { modules: [{ module, selectionnable: true, motif: null }], panneaux_selon_watt: { 710: 10 }, kwc_selon_watt: { 710: 7.1 } } })
    await waitFor(() => expect(facture()).toHaveTextContent('10 panneaux de 710 W · 7,10 kWc'))
    expect(facture()).toHaveTextContent('12 panneaux de 580 W, 6,90 kWc.')
  })

  const demandee = (kwc) => expect(calepinageApi.calepinages.couverture).toHaveBeenCalledWith(7, kwc)

  it('« Le plus de panneaux » sans valeur servie : le kWc est dit « estimation »', async () => {
    monter({ panneaux: '12 × 615 W' })
    await waitFor(() => expect(max()).toHaveTextContent('14 panneaux · 8,61 kWc (estimation)'))
    await waitFor(() => demandee(8.61))
  })

  it('« Le plus de panneaux » posé : la part est demandée au kWc affiché, et le chiffre se dit', async () => {
    monter({ kwc: '8,58 kWc', lePlus: true, tiennent: 12 })
    await waitFor(() => expect(max()).toHaveTextContent('12 panneaux · 8,58 kWc (estimation)'))
    await waitFor(() => demandee(8.58))
    const { publierPoseModifiee } = await import('../atelier/simulationFraiche')
    act(() => publierPoseModifiee(7, true))
    await waitFor(() => expect(max()).toHaveTextContent('12 panneaux · 8,58 kWc (non enregistré)'))
  })

  it('« Le plus de panneaux » à la taille de la pose enregistrée : le kWc servi, sans mention', async () => {
    monter({ resultat: enregistre({ total_modules: 12, kwc: 8.58 }, 'exemple_perime'), lePlus: true, tiennent: 12 })
    await waitFor(() => expect(max()).toHaveTextContent('12 panneaux · 8,58 kWc'))
    expect(max().textContent).not.toMatch(/8,61|estimation|non enregistré/)
    await waitFor(() => demandee(8.58))
  })

  it('« Couvrir la facture », moins de panneaux tiennent : le kWc est dit « estimation », puis « non enregistré »', async () => {
    monter({ panneaux: '8 × 580 W', kwc: '4,64 kWc', tiennent: 8 })
    await waitFor(() => expect(facture()).toHaveTextContent('8 panneaux · 4,64 kWc (estimation) · 12 cible'))
    const { publierPoseModifiee } = await import('../atelier/simulationFraiche')
    act(() => publierPoseModifiee(7, true))
    await waitFor(() => expect(facture()).toHaveTextContent('8 panneaux · 4,64 kWc (non enregistré)'))
  })

  it('« Couvrir la facture », la pose enregistrée compte ce qui tient : son kWc servi', async () => {
    monter({ resultat: enregistre({ total_modules: 8, kwc: 4.58, puissance_module_wc: 580 }, 'exemple_perime'), panneaux: '8 × 580 W', kwc: '4,64 kWc', tiennent: 8 })
    await waitFor(() => expect(facture()).toHaveTextContent('8 panneaux · 4,58 kWc · 12 cible'))
  })

  const bouger = async (oui) => {
    const { publierPoseModifiee } = await import('../atelier/simulationFraiche')
    act(() => publierPoseModifiee(7, oui))
  }

  it('bande « Puissance » : scène modifiée, le kWc du document se dit « non enregistré »', async () => {
    const carte = monter({ resultat: enregistre({ total_modules: 12, kwc: 8.58 }, 'exemple_perime') })
    await waitFor(() => expect(carte.textContent).toContain('8,58 kWc'))
    expect(carte.textContent).not.toMatch(/non enregistré/)
    await bouger(true)
    await waitFor(() => expect(carte.textContent.replace(/\s+/g, ' ')).toContain('8,61 kWc (non enregistré)'))
    await bouger(false)
    cleanup()
    noeuds.splice(0).forEach((n) => n.remove())
    const autre = monter({ resultat: enregistre({ total_modules: 8, kwc: 5.72 }, 'exemple_perime') }) // 12 à l’écran, 8 servis
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await waitFor(() => expect(autre.textContent.replace(/\s+/g, ' ')).toContain('8,61 kWc'))
    expect(autre.textContent).not.toMatch(/non enregistré|5,72/) // le résultat servi d’une autre pose ne fait pas un brouillon
  })

  it.each(['vol', 'échec'])('pose 12 → 15 ENREGISTRÉE, relecture en %s : la bande ne dit pas « non enregistré »', async (mode) => {
    monter({ resultat: enregistre(), enregistreLe: 't1', panneaux: '12 × 720 W', kwc: '8,64 kWc' })
    await waitFor(() => expect(bande()).toContain('13 000 kWh'))
    await enregistrerEnAtelier(mode, { panneaux: '15 × 720 W', kwc: '10,80 kWc' })
    await waitFor(() => expect(bande()).toContain('Panneaux15Puissance10,80 kWc'))
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2))
    expect(bande()).not.toMatch(/non enregistré|8,64|13 000/)
  })

  it.each(['vol', 'échec'])('module 720 → 580 W ENREGISTRÉ, relecture en %s : aucun chiffre de l’ancienne pose', async (mode) => {
    monter({ resultat: enregistre(), enregistreLe: 't1', panneaux: '12 × 720 W', kwc: '8,64 kWc', lePlus: true, tiennent: 12 })
    await waitFor(() => expect(bande()).toContain('13 000 kWh'))
    await enregistrerEnAtelier(mode, { panneaux: '12 × 580 W', kwc: '6,96 kWc' })
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(bande()).toContain('6,96 kWc'))
    await waitFor(() => expect(bande()).toContain(mode === 'échec' ? 'n’a pas pu être lue' : 'Calcul en cours'))
    expect(bande() + max().textContent).not.toMatch(/8,64|13 000|71|non enregistré/)
  })

  it.each(['chargement', 'échec'])('resultat/ en %s : la bande dit « estimation », comme la carte', async (mode) => {
    const carte = monter({ lePlus: true, tiennent: 12, resultat: null })
    calepinageApi.calepinages.resultat.mockImplementation(mode === 'échec'
      ? () => Promise.reject(Object.assign(new Error('500'), { response: { status: 500 } })) : () => new Promise(() => {}))
    relancer({ enregistreLe: 't2' })
    await waitFor(() => expect(max()).toHaveTextContent('12 panneaux · 8,61 kWc (estimation)'))
    await waitFor(() => expect(carte.textContent.replace(/\s+/g, ' ')).toContain('Puissance8,61 kWc (estimation)'))
  })

  it('« Total du site » : le kWc servi quand la scène est enregistrée, sinon le chiffre de l’écran est dit', async () => {
    // toit 12 × (8,61 kWc) + champ au sol de 18 modules : 30 panneaux, 21,39 kWc calculés à l’écran ; servi : 21,30 kWc
    const builderApi = { serializeLayout: () => ({ zones: [{ geometry: { count: 12, kwc: 8.61 } }],
      poseSurfaces: [{ kind: 'sol', id: 'sol-1', engine: { modules: 18 }, moduleWc: 710 }] }) }
    const lu = (carte) => carte.textContent.replace(/\s+/g, ' ')
    const carte = monter({ resultat: enregistre({ total_modules: 30, kwc: 21.3 }, 'exemple_perime'), builderApi })
    await waitFor(() => expect(lu(carte)).toContain('30 panneaux · 21,30 kWc'))
    expect(lu(carte)).not.toMatch(/21,39|non enregistré/) // « ce pan » (8,61, écran seul) reste dit « estimation »
    await bouger(true)
    await waitFor(() => expect(lu(carte)).toContain('30 panneaux · 21,39 kWc (non enregistré)'))
    await bouger(false)
    cleanup()
    noeuds.splice(0).forEach((n) => n.remove())
    const sans = monter({ builderApi }) // aucune pose servie : le total de l’écran est une estimation
    await waitFor(() => expect(lu(sans)).toContain('30 panneaux · 21,39 kWc (estimation)'))
  })

  it.each(['exemple', 'exemple_perime'])('parité (%s) : l’en-tête et l’étape Panneaux disent le même kWc et le même compte', async (exemple) => {
    const resultat = enregistre({}, exemple)
    const entete = sousTitrePose(resultat, null)
    const [kwc] = entete.match(/\d+,\d{2}\s*kWc/)
    const carte = monter({ resultat, lePlus: true, tiennent: 12 })
    await waitFor(() => expect(max()).toHaveTextContent(`12 panneaux · ${kwc}`))
    expect(entete).toContain('12 panneaux')
    expect(carte.textContent).toContain(kwc) // la bande : « Puissance »
    expect(document.body.textContent).not.toMatch(/estimation|non enregistré/)
    expect(carte.textContent + screen.getByTestId('cal-panneaux-option-max').textContent).not.toContain('8,61')
  })

  it('bande publiée : le « ? » de la puissance dit le kWc posé, jamais celui des seuls panneaux raccordés', async () => {
    const { default: registre } = await import('../../../../../backend/django_core/apps/calepinage/data/explications.json')
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registre })
    vi.resetModules() // le registre est lu une fois par page : page neuve
    const Etape = (await import('../atelier/coque/etapes/EtapePanneaux')).default
    const Coque = (await import('../atelier/coque/contexteCoque')).ContexteCoque
    const resultat = enregistre()
    resultat.production.total.kwc = 5.76
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultat })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: { calepinage: {} } })
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: {} })
    const carte = noeud()
    render(<MemoryRouter><Coque.Provider value={{ noeuds: { surCarte: carte }, prendrePied: () => () => {} }}><Etape calepinageId={7} /></Coque.Provider></MemoryRouter>)
    const aide = () => carte.querySelector('[data-grandeur="production.kwc"]')
    await waitFor(() => expect(aide()).not.toBeNull())
    fireEvent.click(aide())
    expect(await screen.findByText(/puissance installée de 8,64 kWc/)).toBeInTheDocument()
  })
})

describe('UN-CHIFFRE-PANNEAUX — le « ? » du P50 dit les raccordés SUR les posés', () => {
  it('pose 8,64 kWc, raccordés 5,76 : les deux puissances, nommées (Expert et résultat servi entier)', async () => {
    const { default: registre } = await import('../../../../../backend/django_core/apps/calepinage/data/explications.json')
    const attendu = /panneaux raccordés \(5,76 kWc sur 8,64 kWc posés\)/
    expect(remplirPhrase(registre.entrees.find((e) => e.cle === 'production.p50_kwh'), avecNonRaccordes())).toMatch(attendu)
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registre })
    vi.resetModules() // le registre est lu une fois par page : page neuve
    const Heros = (await import('./ResultatHeros')).default
    const d = avecNonRaccordes()
    const { container } = render(<MemoryRouter><Heros total={d.production.total} simule resultat={d} /></MemoryRouter>)
    await waitFor(() => expect(container.querySelector('[data-grandeur="production.p50_kwh"]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-grandeur="production.p50_kwh"]'))
    expect(await screen.findByText(attendu)).toBeInTheDocument()
  })
})

/* UN-CHIFFRE-RESULTATS (rejeu 5, R5-3) — la pose à l’écran n’est pas l’enregistrée (le signal de l’en-tête) : chaque bloc
   de nombres servis du dossier `production/` le dit, une fois ; la pose à jour : rien. */
describe('UN-CHIFFRE-RESULTATS — les blocs de l’Expert disent « pose enregistrée » quand la pose à l’écran diffère', () => {
  const MENTION = '[data-zone="pose-enregistree"]'
  afterEach(() => { localStorage.removeItem('calepinage.mode_expert.anonyme') })

  it('tuiles, sur la durée, graphique, tableaux, postes, diagramme de pertes', async () => {
    localStorage.setItem('calepinage.mode_expert.anonyme', '1')
    oublierLecturesServies()
    const servi = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    Object.assign(servi, { simule: true, simulation_perimee: false, production_nature: 'simulation_a_jour' })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi })
    render(<MemoryRouter><PanneauProduction calepinageId={61} /><DiagrammePertes calepinageId={61} /></MemoryRouter>)
    await screen.findByTestId('cal236-total')
    await screen.findByTestId('cal143-panneau')
    expect(document.querySelectorAll(MENTION)).toHaveLength(0)
    act(() => publierPoseModifiee(61, true))
    for (const bloc of ['cal236-total', 'acal710-ligne', 'acal453-graphique', 'acal1617-grille-production', 'acal696-carte', 'cal143-panneau']) {
      const mentions = screen.getByTestId(bloc).querySelectorAll(MENTION)
      expect(mentions, bloc).toHaveLength(1)
      expect(mentions[0].textContent, bloc).toMatch(/pose enregistrée/)
    }
    act(() => publierPoseModifiee(61, false))
    expect(document.querySelectorAll(MENTION)).toHaveLength(0)
  })
})

/* UN-CHIFFRE-RESULTATS (rejeu 5, R5-8) — « Productible » calculé sur les seuls panneaux raccordés le dit. */
describe('UN-CHIFFRE-RESULTATS — la tuile « Productible » dit sa base quand raccordé ≠ posé', () => {
  const tuile = (total, resultat) => render(<MemoryRouter><ResultatHeros total={total} simule resultat={resultat} /></MemoryRouter>)

  it('raccordé ≠ posé : la légende le dit', () => {
    const d = avecNonRaccordes()
    tuile(d.production.total, d)
    expect(screen.getByText('Sur les seuls panneaux raccordés')).toBeInTheDocument()
  })

  it('tout raccordé : rien de plus', () => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    tuile(d.production.total, d)
    expect(screen.queryByText(/panneaux raccordés/i)).toBeNull()
  })
})

/* UN-CHIFFRE-RESULTATS (rejeu 5, point C) — atelier ouvert depuis un devis (`/ventes/devis/:id/design`) : l’`id` de la
   route est celui du DEVIS, aucun lien ne le prend pour un calepinage. */
describe('UN-CHIFFRE-RESULTATS — les liens de la durée omise visent le calepinage, jamais le numéro du devis', () => {
  afterEach(() => { localStorage.removeItem('calepinage.mode_expert.anonyme') })
  const omise = () => {
    const p = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')).production
    p.duree_de_vie = { ...p.duree_de_vie, motif_omission: PHRASE_SANS_DEGRADATION }
    return p
  }
  const surLeDevis = (element) => render(<MemoryRouter initialEntries={['/ventes/devis/4/design']}><Routes>
    <Route path="/ventes/devis/:id/design" element={element} />
  </Routes></MemoryRouter>)
  const cibles = (c) => [...c.querySelectorAll('a')].map((a) => a.getAttribute('href'))

  it('onglet Production : la prop `calepinageId` prime', () => {
    localStorage.setItem('calepinage.mode_expert.anonyme', '1')
    const { container } = surLeDevis(<LigneSurLaDuree production={omise()} calepinageId={19} />)
    expect(cibles(container)).toHaveLength(1)
    expect(cibles(container)[0]).toMatch(/19/)
    expect(cibles(container)[0]).not.toMatch(/calepinage\/4\b/)
  })

  it('pied de Résultats : la prop prime ; sans elle, aucun lien vers le numéro du devis', () => {
    const avec = surLeDevis(<PiedResultats production={omise()} calepinageId={19} />)
    expect(cibles(avec.container)[0]).toMatch(/19/)
    cleanup()
    const sans = surLeDevis(<PiedResultats production={omise()} />)
    expect(screen.getByTestId('cal-resultats-pied-motif')).toBeInTheDocument()
    expect(cibles(sans.container)).toEqual([])
  })

  it('UN-CHIFFRE-RESULTATS — ouvert depuis un devis, le lien du pied vise le calepinage reçu, jamais le numéro du devis', async () => {
    const servi = structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))
    servi.production = omise()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: servi })
    surLeDevis(<EtapeResultats calepinageId={19} />)
    const liens = cibles(await screen.findByTestId('cal-resultats-pied'))
    expect(liens.length).toBeGreaterThan(0)
    liens.forEach((c) => expect(c).toMatch(/19/))
  })
})
