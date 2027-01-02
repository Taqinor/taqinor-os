import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cibleDuReglage } from './PretAEnvoyer.helpers'
import { render, screen, cleanup, waitFor, within, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   H3 (tour 3) — « Prêt à envoyer ? » : lent n'est pas échoué, l'ordre des listes, `?etape=`.
   Nouveau fichier car : aucun module de test n'existait pour `commun/PretAEnvoyer.jsx` (ses cas
   d'origine vivent dans les tests des écrans qui le montent, d'autres lanes).
   Les charges utiles viennent du contrat committé `calepinage_pret_a_envoyer.json` (PACT13).
   ========================================================================== */

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      pretAEnvoyer: vi.fn(),
      explications: vi.fn(() => Promise.resolve({ data: { entrees: [] } })),
      get: vi.fn(),
      parcours: vi.fn(),
      apercuDevis: vi.fn(),
    },
  },
}))

vi.mock('../documents/premierePagePdf', () => ({ default: async () => 'data:image/png;base64,CCCC' }))
import calepinageApi from '../../../api/calepinageApi'
import { phraseSansTrou } from './phraseServie'
import { cleVerrouDevis, insecable, poserIssueDevis } from '../atelier/contexteAtelier'
import PretAEnvoyer from './PretAEnvoyer'
import GroupesPretAEnvoyer, { RefusReplie } from './GroupesPretAEnvoyer'
import { libelleEtat } from '../electrique/etatVerdict'
import RailGuide from './RailGuide'
import { ContexteDevisSigne } from './devisSigne'
import ApercuMaterielDevis from './ApercuMaterielDevis'
import ColonneDocuments from '../documents/ColonneDocuments'
import { cartesGuide } from '../documents/cartesGuide'
import { LIBELLE_LECTURE_PRET, publierLecturePret, signalerPoseDifferente } from './lecturePretAEnvoyer'
import { ongletParCle } from '../atelier/onglets'
import { premierOngletEtape } from '../atelier/parcoursGuide'
import { publierResultat } from '../atelier/resultatPartage'
import {
  ETAPE_DU_CODE, MESSAGE_ECHEC, MESSAGE_LENT, etatPret, groupeDuControle, rangerControles, valeurAffichee,
} from './PretAEnvoyer.helpers'

const pret = exempleContrat('calepinage', 'calepinage_pret_a_envoyer', 'exemple')
const etapeDuCode = exempleContrat('calepinage', 'calepinage_pret_a_envoyer', 'etape_du_code')
const [modeleBloquant, modeleARegler, modeleInfo, modeleOk] = pret.controles
const ligne = (modele, code) => ({ ...modele, code, libelle: `Contrôle ${code}` })
// Électrique : ok, info, à régler, bloquant (l'ordre où le serveur les mettrait sans tri d'écran).
const ELECTRIQUES = [
  ligne(modeleOk, 'tension_froid'), ligne(modeleInfo, 'ratio_dc_ac'),
  ligne(modeleARegler, 'chutes_tension'), ligne(modeleBloquant, 'terre_protections'),
  ligne(modeleOk, 'orientation_mppt'),
]
// ACAL2013 (reprise, critique serveur-calepinage 2) — la ligne de chaîne SANS chaîne telle que le serveur la sert quand
// le matériel manque (`pret_a_envoyer._sans_chaine`) : « info », cause, renvoi à « Matériel électrique désigné ».
const SANS_CHAINE = {
  ...ligne(modeleInfo, 'tension_froid'), etat: 'info',
  libelle: 'Tension des chaînes par grand froid', valeur_texte: 'Non évaluée : chaînes non calculées',
  cause: 'onduleur non désigné', geste: 'Se règle à la ligne « Matériel électrique désigné »',
  cible: { etape: 'electrique', onglet: 'materiel-electrique', champ: '' },
}
// … et la ligne qui porte le seul point de ce problème, avec son « Régler ».
const NON_DESIGNE = {
  ...ligne(modeleARegler, 'materiel_designe'), etat: 'a_regler',
  libelle: 'Matériel électrique désigné', valeur_texte: 'Non désigné',
  cause: 'onduleur non désigné', geste: 'Choisir le module et l’onduleur',
  cible: { etape: 'electrique', onglet: 'materiel-electrique', champ: '' },
}
const servi = (controles) => ({
  data: {
    ...pret, controles, pret: false,
    nombre_bloquants: controles.filter((c) => c.etat === 'bloquant').length,
    nombre_a_regler: controles.filter((c) => c.etat === 'a_regler').length,
  },
})
const delai = () => Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
const codesAffiches = (racine) => [...racine.querySelectorAll('[data-testid^="cal-pret-ligne-"]')]
  .map((n) => n.dataset.testid.replace('cal-pret-ligne-', ''))
const monter = (props) => render(<MemoryRouter><PretAEnvoyer testIdCompte="compte" {...props} /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PretAEnvoyer — ordre des listes (H3)', () => {
  it('rangerControles : bloquant, à régler, bon, info — stable à état égal', () => {
    const ranges = rangerControles([
      { code: 'a', etat: 'info' }, { code: 'b', etat: 'ok' }, { code: 'c', etat: 'a_regler' },
      { code: 'd', etat: 'ok' }, { code: 'e', etat: 'bloquant' }, { code: 'f', etat: 'a_regler' },
    ])
    expect(ranges.map((c) => c.code)).toEqual(['e', 'c', 'f', 'b', 'd', 'a'])
  })

  it('liste courte (Électrique) : les points à régler EN TÊTE, compte inchangé, `?etape=electrique` demandé', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(ELECTRIQUES))
    monter({ calepinageId: 101, filtre: 'electrique', court: true })
    expect(await screen.findByTestId('compte')).toHaveTextContent('2 points à régler')
    expect(codesAffiches(screen.getByTestId('cal-pret-a-envoyer')))
      .toEqual(['terre_protections', 'chutes_tension', 'tension_froid', 'orientation_mppt', 'ratio_dc_ac'])
    expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalledWith(101, { etape: 'electrique' })
  })

  it('ACAL1543 : liste courte, une seule ligne « Régler » dorée (la première), les autres discrètes', async () => {
    const avecCible = (modele, code) => ({ ...ligne(modele, code), cible: { onglet: 'electrique', ...modele.cible } })
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      avecCible(modeleARegler, 'chutes_tension'), avecCible(modeleBloquant, 'terre_protections'),
      avecCible(modeleARegler, 'ratio_dc_ac'),
    ]))
    monter({ calepinageId: 105, filtre: 'electrique', court: true })
    await screen.findByTestId('compte')
    const boutons = [...screen.getByTestId('cal-pret-a-envoyer').querySelectorAll('[data-testid^="cal-pret-regler-"]')]
    expect(boutons.length).toBeGreaterThan(1)
    expect(boutons.filter((b) => b.dataset.recommande === 'oui')).toHaveLength(1)
    expect(boutons[0].dataset.recommande).toBe('oui')
  })

  // R6-N3 — « Dossier électrique — Bloquant : 2 » à côté de « 6 points à régler », « 6 à régler » (rail) et « Contrôles · 4 bons » :
  // les trois derniers comptent des CONTRÔLES (une même liste servie) ; le premier compte les POINTS DU DOSSIER — il le dit.
  it('R6-N3 — badge, rail et « Contrôles · N bons » lisent la même liste ; « Bloquant : 2 » dit qu’il compte des points du dossier', async () => {
    const dossier = { ...ligne(modeleBloquant, 'verdict_electrique'), libelle: 'Dossier électrique', valeur_texte: 'Bloquant : 2' }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      dossier,
      ligne(modeleARegler, 'chutes_tension'), ligne(modeleARegler, 'terre_protections'), ligne(modeleARegler, 'ratio_dc_ac'),
      ligne(modeleARegler, 'orientation_mppt'), ligne(modeleARegler, 'compatibilite_equipements'),
      ligne(modeleOk, 'tension_froid'), ligne(modeleOk, 'tension_chaud'), ligne(modeleOk, 'courant_entree'),
      ligne(modeleOk, 'materiel_designe'),
    ]))
    render(
      <MemoryRouter>
        <RailGuide vertical calepinageId={108} etapeActive="electrique" onChoisir={() => {}}
          etats={{}} manque={[]} />
        <PretAEnvoyer testIdCompte="compte" calepinageId={108} filtre="electrique" court />
      </MemoryRouter>,
    )
    expect(await screen.findByTestId('compte')).toHaveTextContent(/^6 points à régler, dont 1 bloquant \(électrique\)$/) // B44 : le compte dit sa portée ; lot 93 (Q2) : et sa part bloquante
    await waitFor(() => expect(screen.getByTestId('cal-etape-electrique')).toHaveTextContent('6 à régler'))
    // Décision fondateur 15/12 : UN seul compte visible (« 6 à régler ») ; le détail se déplie sans second compte.
    const resume = screen.getByTestId('cal-pret-bons').querySelector('summary')
    expect(resume.textContent).toBe('Contrôles')
    expect(screen.getByTestId('cal-pret-bons')).not.toHaveTextContent(/bons? sur/)
    // 6 + 4 : les lignes de la carte sont exactement les contrôles comptés.
    expect(codesAffiches(screen.getByTestId('cal-pret-a-envoyer'))).toHaveLength(10)
    expect(screen.getByTestId('cal-pret-ligne-verdict_electrique')).toHaveTextContent('Bloquant : 2 points du dossier')
    expect(screen.getByTestId('cal-pret-ligne-chutes_tension')).not.toHaveTextContent('du dossier')
  })

  it('R6-N3 — une seule formulation : source unique, vue liste historique et vue groupée disent « points du dossier », une seule fois par ligne', async () => {
    expect(libelleEtat('bloquant', 2).libelle).toBe('Bloquant : 2 points du dossier')
    expect(libelleEtat('bloquant', 1).libelle).toBe('Bloquant : 1 point du dossier')
    const dossier = { ...ligne(modeleBloquant, 'verdict_electrique'), libelle: 'Dossier électrique', valeur_texte: 'Bloquant : 2' }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([dossier]))
    monter({ calepinageId: 109 })
    const ligneDossier = await screen.findByTestId('cal-pret-ligne-verdict_electrique')
    expect(ligneDossier.textContent.split('Bloquant : 2 points du dossier')).toHaveLength(2)
    expect(ligneDossier).not.toHaveTextContent('Bloquant : 2 Bloquant')
  })

  it('Q2 (ACAL935) — une seule phrase pour les deux comptes : « 4 points à régler, dont 1 bloquant »', () => {
    const c = (...etats) => etats.map((etat) => ({ etat }))
    expect(etatPret(c('bloquant', 'a_regler', 'a_regler', 'a_regler', 'ok')).texte).toBe('4 points à régler, dont 1 bloquant')
    expect(etatPret(c('bloquant', 'bloquant', 'a_regler')).texte).toBe('3 points à régler, dont 2 bloquants')
    expect(etatPret(c('bloquant')).texte).toBe('1 point à régler, bloquant')
    expect(etatPret(c('a_regler', 'a_regler', 'ok')).texte).toBe('2 points à régler')
  })

  it('R6-N3 — valeurAffichee : singulier, autre état ou autre contrôle laissés tels que servis', () => {
    expect(valeurAffichee({ code: 'verdict_electrique', etat: 'bloquant', valeur_texte: 'Bloquant : 1' })).toBe('Bloquant : 1 point du dossier')
    // le champ structuré `points` prime sur le chiffre du texte servi, qui n'est que le repli
    expect(valeurAffichee({ code: 'verdict_electrique', etat: 'bloquant', valeur_texte: 'Bloquant : 9', points: [{}, {}, {}] }))
      .toBe('Bloquant : 3 points du dossier')
    expect(valeurAffichee({ code: 'verdict_electrique', etat: 'a_regler', valeur_texte: 'À compléter' })).toBe('À compléter')
    expect(valeurAffichee({ code: 'tension_froid', etat: 'bloquant', valeur_texte: 'Bloquant : 2' })).toBe('Bloquant : 2')
    expect(valeurAffichee({ code: 'verdict_electrique', etat: 'bloquant', valeur_texte: 'Autre phrase' })).toBe('Autre phrase')
  })

  it('par étape (Documents) : les groupes dans l’ordre des étapes, les points à régler d’abord dans chacun (L93, maquette v2)', async () => {
    const controles = [
      ligne(modeleOk, 'visite_validee'), ligne(modeleOk, 'pentes_confirmees'),
      ligne(modeleInfo, 'ecart_pvgis'), ligne(modeleARegler, 'simulation_fraiche'), ligne(modeleOk, 'dossier_pieces'),
    ]
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(controles))
    monter({ calepinageId: 102, groupes: true })
    await screen.findByTestId('cal-pret-groupe-resultats')
    const groupes = [...document.querySelectorAll('[data-testid^="cal-pret-groupe-"]')].map((n) => n.dataset.testid)
    expect(groupes).toEqual(['cal-pret-groupe-toit', 'cal-pret-groupe-resultats'])
    expect(codesAffiches(screen.getByTestId('cal-pret-groupe-resultats')))
      .toEqual(['simulation_fraiche', 'dossier_pieces', 'ecart_pvgis'])
    expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalledWith(102, undefined)
  })

  // T4-B4-010 — Documents : la tuile Toit du rail se disait « fait » (parcours) pendant que « Prêt à envoyer » listait
  // deux points Toit à régler. Le rail lit la MÊME lecture que la liste : « 2 à régler », plus jamais « fait ».
  it('le rail des étapes lit la même liste : Toit « 2 à régler », jamais « fait » quand la liste a des points Toit', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      ligne(modeleARegler, 'pentes_confirmees'), ligne(modeleARegler, 'obstacle_hors_pan'), ligne(modeleOk, 'pans_vides'),
      ligne(modeleOk, 'kwc_coherent'),
    ]))
    render(
      <MemoryRouter>
        <RailGuide vertical calepinageId={107} etapeActive="documents" onChoisir={() => {}}
          etats={{ toit: 'fait', panneaux: 'fait' }} manque={[]} />
        <PretAEnvoyer testIdCompte="compte" calepinageId={107} groupes />
      </MemoryRouter>,
    )
    await screen.findByTestId('cal-pret-groupe-toit')
    const toit = screen.getByTestId('cal-etape-toit')
    await waitFor(() => expect(toit).toHaveTextContent('2 à régler'))
    expect(toit.dataset.etat).not.toBe('fait')
    // Panneaux : rien à régler dans la liste, l'état servi reste.
    expect(screen.getByTestId('cal-etape-panneaux').dataset.etat).toBe('fait')
    expect(screen.getByTestId('cal-etape-panneaux')).not.toHaveTextContent('à régler')
  })

  // Lot 22 (R81) — première ouverture, la liste « Prêt à envoyer ? » pas encore lue : le rail disait « fait » (parcours)
  // puis « 2 à régler » quand la lecture arrivait, sans aucune écriture. Tant que la lecture n'est pas arrivée il ne
  // dit NI « fait » NI « à régler » ; il lit lui-même la liste complète (une carte n'est pas toujours montée).
  it('lot 22 R81 — le rail ne dit « fait » qu’une fois la liste lue : état neutre, puis le même état que la liste', async () => {
    let servir
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation(() => new Promise((r) => { servir = r }))
    render(
      <MemoryRouter>
        <RailGuide vertical calepinageId={301} etapeActive="documents" onChoisir={() => {}}
          etats={{ toit: 'fait', panneaux: 'fait' }} manque={[{ etape: 'toit' }, { etape: 'toit' }, { etape: 'toit' }]} />
      </MemoryRouter>,
    )
    const toit = screen.getByTestId('cal-etape-toit')
    const panneaux = screen.getByTestId('cal-etape-panneaux')
    // Lecture en cours : ni « fait », ni « à régler », sur aucune étape.
    expect(toit.dataset.etat).toBe('')
    expect(panneaux.dataset.etat).toBe('')
    expect(toit).not.toHaveTextContent('à régler')
    expect(screen.queryByTestId('cal-etape-toit-etat')).toBeNull()
    expect(screen.getByTestId('cal-rail-etapes')).toHaveAttribute('aria-busy', 'true')
    await waitFor(() => expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalledTimes(1))
    await act(async () => {
      servir(servi([ligne(modeleARegler, 'pentes_confirmees'), ligne(modeleARegler, 'obstacle_hors_pan'),
        ligne(modeleOk, 'kwc_coherent')]))
    })
    // La liste est lue : « 2 à régler » sur Toit (jamais « fait »), « fait » sur Panneaux, une fois, sans repasser par autre chose.
    await waitFor(() => expect(toit).toHaveTextContent('2 à régler'))
    expect(toit.dataset.etat).toBe('en_cours')
    expect(panneaux.dataset.etat).toBe('fait')
    expect(screen.getByTestId('cal-rail-etapes')).not.toHaveAttribute('aria-busy')
  })

  it('lot 22 R81 — liste illisible : le rail retombe sur le parcours servi, sans rester neutre', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockRejectedValue(new Error('réseau'))
    render(
      <MemoryRouter>
        <RailGuide vertical calepinageId={302} etapeActive="documents" onChoisir={() => {}}
          etats={{ toit: 'fait' }} manque={[]} />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('cal-etape-toit').dataset.etat).toBe('')
    await waitFor(() => expect(screen.getByTestId('cal-etape-toit').dataset.etat).toBe('fait'))
  })

  // R42 — à l'étape Électrique seule l'étape Électrique était lue (`filtre`) : le rail disait Panneaux « fait » (parcours)
  // puis « 1 à régler » à Documents (lecture complète). UNE liste : le rail relit UNE FOIS la liste complète quand
  // la lecture publiée ne couvre qu'une étape, et tout le rail parle de la même liste.
  it('R42 — le rail ne dit pas Panneaux « fait » à l’étape Électrique quand la liste complète y a un point à régler', async () => {
    const parEtape = (controles) => controles.filter((c) => c.code !== 'kwc_coherent')
    const complete = [
      ligne(modeleARegler, 'kwc_coherent'), ligne(modeleOk, 'pans_vides'),
      ligne(modeleARegler, 'chutes_tension'), ligne(modeleOk, 'tension_froid'),
    ]
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation((id, params) => Promise.resolve(
      servi(params?.etape ? parEtape(complete).filter((c) => ETAPE_DU_CODE[c.code] === params.etape) : complete)))
    render(
      <MemoryRouter>
        <RailGuide vertical calepinageId={111} etapeActive="electrique" onChoisir={() => {}}
          etats={{ toit: 'fait', panneaux: 'fait', electrique: 'en_cours' }} manque={[]} />
        <PretAEnvoyer testIdCompte="compte" calepinageId={111} filtre="electrique" court />
      </MemoryRouter>,
    )
    expect(await screen.findByTestId('compte')).toHaveTextContent('1 point à régler')
    await waitFor(() => expect(screen.getByTestId('cal-etape-panneaux')).toHaveTextContent('1 à régler'))
    expect(screen.getByTestId('cal-etape-panneaux').dataset.etat).not.toBe('fait')
    // Le compte de l'étape ouverte ne bouge pas, celui de Toit (rien à régler) reste « fait ».
    expect(screen.getByTestId('cal-etape-electrique')).toHaveTextContent('1 à régler')
    expect(screen.getByTestId('cal-etape-toit').dataset.etat).toBe('fait')
    // UNE relecture complète, pas une à chaque rendu.
    const completes = calepinageApi.calepinages.pretAEnvoyer.mock.calls.filter(([, p]) => !p)
    expect(completes).toHaveLength(1)
  })

  /* Reprise de dee5cda40 (critique R42) — la lecture complète publiée à l'étape Électrique n'était jamais périmée : un point
     corrigé dans Panneaux puis enregistré restait « 1 à régler » sur le rail (le parcours relu était ignoré). Le rail prend
     la lecture la PLUS RÉCENTE : un parcours DEMANDÉ après une publication la remplace. Vrai câblage : `useParcours`
     (relu à chaque enregistrement) → `RailEtapes` → `RailGuide`. */
  it('reprise R42 — Électrique lue, correction dans Panneaux enregistrée : le rail de Panneaux ne dit plus « 1 à régler »', async () => {
    const { useParcours } = await import('../atelier/parcoursGuide')
    const { default: RailEtapes } = await import('../atelier/coque/RailEtapes')
    let corrige = false
    const complete = () => [
      ligne(corrige ? modeleOk : modeleARegler, 'kwc_coherent'), ligne(modeleOk, 'pans_vides'),
      ligne(modeleARegler, 'chutes_tension'), ligne(modeleOk, 'tension_froid'),
    ]
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation((id, params) => Promise.resolve(
      servi(params?.etape ? complete().filter((c) => ETAPE_DU_CODE[c.code] === params.etape) : complete())))
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: {
      etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'fait' }, { cle: 'electrique', etat: 'en_cours' }],
      manque: [],
    } })
    function Atelier({ etape, enregistreLe }) {
      const parcours = useParcours(112, enregistreLe)
      return (
        <MemoryRouter>
          <RailEtapes calepinageId={112} etapeActive={etape} parcours={parcours} onChoisir={() => {}}
            avance={false} onAvance={() => {}} />
          {etape === 'electrique' && <PretAEnvoyer testIdCompte="compte" calepinageId={112} filtre="electrique" court />}
        </MemoryRouter>
      )
    }
    const { rerender } = render(<Atelier etape="electrique" enregistreLe={null} />)
    // Électrique lue : la relecture complète met Panneaux à « 1 à régler » (la liste y a un point).
    await waitFor(() => expect(screen.getByTestId('cal-etape-panneaux')).toHaveTextContent('1 à régler'))
    // Panneaux : le point est corrigé puis enregistré (nouvelle heure ⇒ parcours relu).
    corrige = true
    rerender(<Atelier etape="panneaux" enregistreLe="2026-12-06T10:00:00Z" />)
    await waitFor(() => expect(calepinageApi.calepinages.parcours).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('cal-etape-panneaux')).not.toHaveTextContent('à régler'))
    expect(screen.getByTestId('cal-etape-panneaux').dataset.etat).toBe('fait')
    // Aucune requête multipliée : une relecture complète à l'ouverture, une après l'enregistrement (lot 69).
    expect(calepinageApi.calepinages.pretAEnvoyer.mock.calls.filter(([, p]) => !p)).toHaveLength(2)
  })

  /* Lot 69 — étape Toit (aucune carte « Prêt à envoyer ? » montée) : après un enregistrement, les points bloquants
     disparaissaient (lecture périmée par le parcours, jamais relue) et « Générer le devis » redevenait cliquable. */
  it('lot 69 — après un enregistrement, les points bloquants restent dits puis sont ceux que le serveur renvoie', async () => {
    const { useParcours } = await import('../atelier/parcoursGuide')
    const { default: RailEtapes } = await import('../atelier/coque/RailEtapes')
    const { usePointsBloquants } = await import('./lecturePretAEnvoyer')
    let superposes = true
    let retenue = null
    const liste = () => servi([
      superposes ? ligne({ ...modeleARegler, etat: 'bloquant' }, 'obstacle_hors_pan') : ligne(modeleOk, 'obstacle_hors_pan'),
      ligne(modeleOk, 'pans_vides'),
    ])
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation(() => (retenue
      ? new Promise((r) => { retenue.servir = () => r(liste()) }) : Promise.resolve(liste())))
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: {
      etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'fait' }], manque: [] } })
    const vus = []
    function Atelier({ enregistreLe }) {
      const parcours = useParcours(114, enregistreLe)
      const bloquants = usePointsBloquants(114)
      vus.push(bloquants === null ? null : bloquants.length)
      return (
        <MemoryRouter>
          <output data-testid="bloquants">{bloquants === null ? 'inconnu' : bloquants.length}</output>
          <RailEtapes calepinageId={114} etapeActive="toit" parcours={parcours} onChoisir={() => {}}
            avance={false} onAvance={() => {}} />
        </MemoryRouter>
      )
    }
    const { rerender } = render(<Atelier enregistreLe={null} />)
    await waitFor(() => expect(screen.getByTestId('bloquants')).toHaveTextContent('1'))
    const lues = () => calepinageApi.calepinages.pretAEnvoyer.mock.calls.length
    expect(lues()).toBe(1)

    // 1. Enregistré, toujours superposé : l'ancien état est tenu pendant toute la relecture, le Toit jamais « fait ».
    vus.length = 0
    retenue = {}
    rerender(<Atelier enregistreLe="2026-12-24T10:00:00Z" />)
    await waitFor(() => expect(lues()).toBe(2))
    expect(screen.getByTestId('cal-etape-toit').dataset.etat).not.toBe('fait')
    await act(async () => { retenue.servir() })
    await waitFor(() => expect(screen.getByTestId('cal-etape-toit')).toHaveTextContent('1 à régler'))
    expect(new Set(vus)).toEqual(new Set([1]))

    // 2. Le contour est corrigé puis enregistré : le serveur ne sert plus de point bloquant, une seule lecture de plus.
    retenue = null
    superposes = false
    rerender(<Atelier enregistreLe="2026-12-24T10:05:00Z" />)
    await waitFor(() => expect(screen.getByTestId('bloquants')).toHaveTextContent('0'))
    expect(lues()).toBe(3)

    // 3. Un enregistrement qui CRÉE la superposition est dit bloquant sans changer d'étape.
    superposes = true
    rerender(<Atelier enregistreLe="2026-12-24T10:10:00Z" />)
    await waitFor(() => expect(screen.getByTestId('bloquants')).toHaveTextContent('1'))
    expect(lues()).toBe(4)
  })

  /* Lot 22 (compte-pose-vivante) — après un changement de pose, le rail et la carte gardaient le compte de l'ANCIENNE pose.
     Pose changée à l'écran (signal de l'étape Électrique) ⇒ « à relire » ; pose enregistrée ⇒ « lecture en cours… » jusqu'à
     ce que le parcours ET la carte soient relus, UNE fois chacun ; aucun nombre nulle part entre-temps. Vrai câblage :
     `useParcours` → `RailEtapes` → `RailGuide`, et la carte « Prêt à envoyer ? » montée à côté. */
  it('lot 22 — pose changée puis enregistrée : ni le rail ni la carte ne gardent le compte de l’ancienne pose', async () => {
    const { useParcours } = await import('../atelier/parcoursGuide')
    const { default: RailEtapes } = await import('../atelier/coque/RailEtapes')
    const { signalerPoseDifferente } = await import('./lecturePretAEnvoyer')
    let corrige = false
    const complete = () => [
      ligne(modeleOk, 'kwc_coherent'), ligne(modeleOk, 'pans_vides'),
      ligne(corrige ? modeleOk : modeleARegler, 'chutes_tension'), ligne(modeleOk, 'tension_froid'),
    ]
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation((id, params) => Promise.resolve(
      servi(params?.etape ? complete().filter((c) => ETAPE_DU_CODE[c.code] === params.etape) : complete())))
    const parcoursServi = { data: {
      etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'fait' }, { cle: 'electrique', etat: 'en_cours' }],
      manque: [],
    } }
    calepinageApi.calepinages.parcours.mockResolvedValue(parcoursServi)
    function Atelier({ enregistreLe }) {
      const parcours = useParcours(113, enregistreLe)
      return (
        <MemoryRouter>
          <RailEtapes calepinageId={113} etapeActive="electrique" parcours={parcours} onChoisir={() => {}}
            avance={false} onAvance={() => {}} />
          <PretAEnvoyer testIdCompte="compte" calepinageId={113} filtre="electrique" court />
        </MemoryRouter>
      )
    }
    const { rerender } = render(<Atelier enregistreLe={null} />)
    await waitFor(() => expect(screen.getByTestId('cal-etape-electrique')).toHaveTextContent('1 à régler'))
    expect(screen.getByTestId('compte')).toHaveTextContent('1 point à régler')
    const lecturesCarte = () => calepinageApi.calepinages.pretAEnvoyer.mock.calls.filter(([, p]) => p?.etape).length
    expect(lecturesCarte()).toBe(1)

    // 1. Un panneau déplacé à l'écran (l'étape Électrique le signale) : le compte lu est celui de l'ancienne pose.
    act(() => signalerPoseDifferente(113, true))
    expect(screen.getByTestId('cal-etape-electrique')).toHaveTextContent('à relire')
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent(/\d/)
    expect(screen.getByTestId('compte')).toHaveTextContent('à relire')
    expect(screen.getByTestId('compte')).not.toHaveTextContent(/\d/)
    // Aucun geste ne relit : pas de requête tant que la pose n'est pas enregistrée.
    expect(lecturesCarte()).toBe(1)

    // 2. La pose est enregistrée (le point est corrigé) : relecture UNE fois, « lecture en cours… » jusque-là.
    let servirParcours
    calepinageApi.calepinages.parcours.mockImplementationOnce(() => new Promise((r) => { servirParcours = r }))
    corrige = true
    rerender(<Atelier enregistreLe="2026-12-06T10:00:00Z" />)
    act(() => signalerPoseDifferente(113, false))
    await waitFor(() => expect(calepinageApi.calepinages.parcours).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(lecturesCarte()).toBe(2))
    expect(screen.getByTestId('cal-etape-electrique')).toHaveTextContent('lecture en cours…') // dit en entier aux lecteurs d'écran
    // Maquette v2 : la tuile du rail fait 60 px, le mot VISIBLE y tient entier (« lecture… », jamais « cture en cours » rogné).
    expect(screen.getByTestId('cal-etape-electrique').querySelector('[data-lecture="en_cours"]')).toHaveTextContent(/^lecture…$/)
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent(/\d/)
    expect(screen.getByTestId('compte')).toHaveTextContent('lecture en cours…')
    expect(screen.getByTestId('compte')).not.toHaveTextContent(/\d/)

    // 3. Tout est relu : le compte de la NOUVELLE pose, partout le même.
    await act(async () => { servirParcours(parcoursServi) })
    await waitFor(() => expect(screen.getByTestId('compte')).toHaveTextContent('Prêt à envoyer'))
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent('à régler')
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent('lecture en cours')
    // Pas de boucle : une relecture de la carte et une relecture complète par enregistrement (lot 69).
    expect(lecturesCarte()).toBe(2)
    expect(calepinageApi.calepinages.pretAEnvoyer.mock.calls.filter(([, p]) => !p)).toHaveLength(2)
  })

  /* ACAL2097 — pendant la relecture, CHAQUE tuile du rail qui portait un compte (Toit, Panneaux, Électrique, Résultats)
     dit le mot court « lecture… » et porte la phrase entière en infobulle (`title`) ; la tuile sans compte reste muette. */
  it('ACAL2097 — pendant la lecture, les QUATRE tuiles du rail disent « lecture… » avec la phrase entière en title', async () => {
    const { useParcours } = await import('../atelier/parcoursGuide')
    const { default: RailEtapes } = await import('../atelier/coque/RailEtapes')
    const complete = [
      ligne(modeleARegler, 'pans_vides'), ligne(modeleARegler, 'kwc_coherent'),
      ligne(modeleARegler, 'chutes_tension'), ligne(modeleARegler, 'ecart_pvgis'),
    ]
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation((id, params) => Promise.resolve(
      servi(params?.etape ? complete.filter((c) => ETAPE_DU_CODE[c.code] === params.etape) : complete)))
    const parcoursServi = { data: {
      etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'fait' }, { cle: 'electrique', etat: 'en_cours' }],
      manque: [],
    } }
    calepinageApi.calepinages.parcours.mockResolvedValue(parcoursServi)
    function Atelier({ enregistreLe }) {
      const parcours = useParcours(114, enregistreLe)
      return (
        <MemoryRouter>
          <RailEtapes calepinageId={114} etapeActive="electrique" parcours={parcours} onChoisir={() => {}}
            avance={false} onAvance={() => {}} />
          <PretAEnvoyer testIdCompte="compte" calepinageId={114} filtre="electrique" court />
        </MemoryRouter>
      )
    }
    const { rerender } = render(<Atelier enregistreLe={null} />)
    const QUATRE = ['toit', 'panneaux', 'electrique', 'resultats']
    for (const cle of QUATRE) {
      await waitFor(() => expect(screen.getByTestId(`cal-etape-${cle}`)).toHaveTextContent('1 à régler'))
    }
    // Pose enregistrée : le parcours est relu, la réponse tient (promesse en attente) ⇒ la lecture est « en cours ».
    let servirParcours
    calepinageApi.calepinages.parcours.mockImplementationOnce(() => new Promise((r) => { servirParcours = r }))
    rerender(<Atelier enregistreLe="2026-12-06T10:00:00Z" />)
    await waitFor(() => expect(calepinageApi.calepinages.parcours).toHaveBeenCalledTimes(2))
    for (const cle of QUATRE) {
      const tuile = screen.getByTestId(`cal-etape-${cle}`)
      const mot = tuile.querySelector('[data-lecture="en_cours"]')
      expect(mot, `tuile ${cle}`).not.toBeNull()
      expect(mot).toHaveTextContent(/^lecture…$/)
      expect(mot).toHaveAttribute('title', 'lecture en cours…')
      expect(tuile).not.toHaveTextContent(/\d/)
    }
    // La cinquième tuile (Documents) n'avait aucun compte et n'est pas ouverte : pas de mot de lecture.
    // La lecture se termine : l'état de lecture (partagé par module) ne déborde pas sur le test suivant.
    await act(async () => { servirParcours(parcoursServi) })
    await waitFor(() => expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent('lecture en cours'))
  })

  /* ACAL2097 (rejeu 11) — PREMIÈRE ouverture, la liste tarde (15 s) : le rail n'était que `aria-busy`, aucun mot visible. */
  it('ACAL2097 — première lecture : les CINQ tuiles (Documents comprise) disent « lecture… » jusqu’à la réponse', async () => {
    const { default: RailEtapes } = await import('../atelier/coque/RailEtapes')
    let servir
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation(() => new Promise((r) => { servir = r }))
    const parcours = { etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'fait' }], manque: [] }
    render(<MemoryRouter><RailEtapes calepinageId={2097} etapeActive="toit" parcours={parcours} onChoisir={() => {}}
      avance={false} onAvance={() => {}} /></MemoryRouter>)
    await waitFor(() => expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalled())
    for (const cle of ['toit', 'panneaux', 'electrique', 'resultats', 'documents']) {
      const mot = screen.getByTestId(`cal-etape-${cle}`).querySelector('[data-lecture="en_cours"]')
      expect(mot, `tuile ${cle}`).not.toBeNull()
      expect(mot).toHaveTextContent(/^lecture…$/)
      expect(mot).toHaveAttribute('title', 'lecture en cours…')
    }
    await act(async () => { servir(servi([])) })
    await waitFor(() => expect(screen.getByTestId('cal-rail-etapes').querySelector('[data-lecture]')).toBeNull())
  })

  /* Reprise de c29a438e8 (critique lot 22) — le parcours relu après un enregistrement échouait UNE fois : « à relire »
     restait collé au rail et à la carte jusqu'au prochain enregistrement, même après des relectures réussies. Désormais
     l'échec se dit en clair (« relecture impossible ») avec « Réessayer la lecture » ; toute relecture réussie du
     parcours (le geste, un calcul, un retour sur l'écran) efface l'état ; jamais un nombre tant qu'il dure. */
  it('lot 22 — relecture échouée puis réussie : l’état s’efface ; l’échec se dit et se réessaie d’un geste', async () => {
    const { useParcours } = await import('../atelier/parcoursGuide')
    const { default: RailEtapes } = await import('../atelier/coque/RailEtapes')
    const { etatPerime, COMPTE_NON_RELU } = await import('../electrique/etatVerdict')
    calepinageApi.calepinages.pretAEnvoyer.mockImplementation((id, params) => Promise.resolve(servi(
      [ligne(modeleARegler, 'chutes_tension'), ligne(modeleOk, 'tension_froid')]
        .filter((c) => !params?.etape || ETAPE_DU_CODE[c.code] === params.etape))))
    const parcoursServi = { data: {
      etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'fait' }, { cle: 'electrique', etat: 'en_cours' }],
      manque: [],
    } }
    calepinageApi.calepinages.parcours.mockResolvedValue(parcoursServi)
    function Atelier({ enregistreLe, monte = true }) {
      const parcours = useParcours(monte ? 114 : null, enregistreLe)
      return monte && (
        <MemoryRouter>
          <RailEtapes calepinageId={114} etapeActive="electrique" parcours={parcours} onChoisir={() => {}}
            avance={false} onAvance={() => {}} />
          <PretAEnvoyer testIdCompte="compte" calepinageId={114} filtre="electrique" court />
        </MemoryRouter>
      )
    }
    const { rerender } = render(<Atelier enregistreLe={null} />)
    await waitFor(() => expect(screen.getByTestId('compte')).toHaveTextContent('1 point à régler'))

    // 1. Enregistrement, puis le parcours relu échoue (réseau) : l'échec est dit en clair, aucun nombre.
    calepinageApi.calepinages.parcours.mockImplementationOnce(() => Promise.reject(new Error('Network Error')))
    rerender(<Atelier enregistreLe="2026-12-06T11:00:00Z" />)
    await waitFor(() => expect(screen.getByTestId('compte')).toHaveTextContent('relecture impossible'))
    expect(screen.getByTestId('compte')).not.toHaveTextContent(/\d/)
    expect(screen.getByTestId('cal-etape-electrique')).toHaveTextContent('relecture impossible')
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent(/\d/)
    expect(etatPerime({ etat: 'a_completer' }, 'non_relu')).toEqual(
      { libelle: COMPTE_NON_RELU, ton: 'warning', lecture: 'non_relu' })
    const appels = calepinageApi.calepinages.parcours.mock.calls.length

    // 2. Un geste : « Réessayer la lecture » relit le parcours (et la carte) ; servi, l'état s'efface, le compte revient.
    await userEvent.click(screen.getAllByRole('button', { name: /Réessayer la lecture/ })[0])
    await waitFor(() => expect(calepinageApi.calepinages.parcours.mock.calls.length).toBe(appels + 1))
    await waitFor(() => expect(screen.getByTestId('compte')).toHaveTextContent('1 point à régler'))
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent('relecture impossible')
    expect(screen.queryByRole('button', { name: /Réessayer la lecture/ })).toBeNull()

    // 3. Nouvel échec, puis l'écran est quitté et rouvert : la relecture réussie de l'ouverture efface l'état.
    calepinageApi.calepinages.parcours.mockImplementationOnce(() => Promise.reject(new Error('Network Error')))
    rerender(<Atelier enregistreLe="2026-12-06T12:00:00Z" />)
    await waitFor(() => expect(screen.getByTestId('compte')).toHaveTextContent('relecture impossible'))
    rerender(<Atelier enregistreLe="2026-12-06T12:00:00Z" monte={false} />)
    rerender(<Atelier enregistreLe="2026-12-06T12:00:00Z" />)
    await waitFor(() => expect(screen.getByTestId('compte')).toHaveTextContent('1 point à régler'))
    expect(screen.getByTestId('cal-etape-electrique')).not.toHaveTextContent('relecture impossible')
  })
})

describe('PretAEnvoyer — lent n’est pas échoué (H3)', () => {
  it('en lecture, par étape : le titre et des lignes grisées, le pied reste ; jamais un bloc gris muet', () => {
    calepinageApi.calepinages.pretAEnvoyer.mockReturnValue(new Promise(() => {}))
    monter({ calepinageId: 103, groupes: true, pied: <button type="button">Générer le devis</button> })
    const carte = screen.getByTestId('cal-pret-a-envoyer')
    expect(within(carte).getByRole('heading', { name: 'Prêt à envoyer ?' })).toBeTruthy()
    expect(within(carte).getByTestId('cel-pret-attente')).toBeTruthy()
    expect(within(carte).getByRole('button', { name: 'Générer le devis' })).toBeTruthy()
  })

  it('délai dépassé sans lecture précédente : « plus de temps que prévu » + Réessayer, jamais « n’a pas pu être lu »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockRejectedValueOnce(delai()).mockResolvedValueOnce(servi(ELECTRIQUES))
    monter({ calepinageId: 104, filtre: 'electrique', court: true })
    expect(await screen.findByText(MESSAGE_LENT)).toBeTruthy()
    expect(screen.queryByText(MESSAGE_ECHEC)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Prêt à envoyer ?' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('compte')).toHaveTextContent('2 points à régler')
    expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(MESSAGE_LENT)).toBeNull()
  })

  it('délai dépassé APRÈS une lecture servie : le dernier verdict reste, marqué « lecture de HH:MM »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValueOnce(servi(ELECTRIQUES))
    const premier = monter({ calepinageId: 105, groupes: true })
    await screen.findByTestId('cal-pret-ligne-chutes_tension')
    premier.unmount()
    calepinageApi.calepinages.pretAEnvoyer.mockRejectedValueOnce(delai())
    monter({ calepinageId: 105, groupes: true })
    expect(await screen.findByText(MESSAGE_LENT)).toBeTruthy()
    expect(screen.getByTestId('cal-pret-ligne-chutes_tension')).toBeTruthy()
    expect(screen.getByText(/^Dernier verdict affiché : lecture de \d{2}:\d{2}\.$/)).toBeTruthy()
    expect(screen.queryByText(MESSAGE_ECHEC)).toBeNull()
  })

  it('un vrai refus du serveur dit toujours « n’a pas pu être lu »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockRejectedValueOnce(Object.assign(new Error('500'), { response: { status: 500 } }))
    monter({ calepinageId: 106, groupes: true })
    await waitFor(() => expect(screen.getByTestId('cal-pret-erreur')).toHaveTextContent(MESSAGE_ECHEC))
    expect(screen.queryByText(MESSAGE_LENT)).toBeNull()
  })

  // R81 — le contrat committé (`etape_du_code`) range encore ces trois points sous « Panneaux » ; le serveur les SERT avec
  // `cible.etape = 'resultats'` (`services/pret_a_envoyer.py`). Le fichier du contrat est côté serveur (hors de cette lane) :
  // l'écart est nommé ici, il n'est pas absorbé en silence.
  const RANGES_PAR_LE_SERVEUR_EN_RESULTATS = ['ombrage_chiffre', 'kwh_declare', 'hypotheses_conso']

  it('le rangement par étape de l’écran est celui du contrat, que le serveur prend pour filtrer `?etape=`', () => {
    expect(ETAPE_DU_CODE).toEqual({
      ...etapeDuCode,
      ...Object.fromEntries(RANGES_PAR_LE_SERVEUR_EN_RESULTATS.map((code) => [code, 'resultats'])),
    })
  })

  // R81 — une seule source par code : l'étape que le serveur SERT (`cible.etape`, quand c'est l'une des quatre étapes de
  // l'atelier) est celle où l'écran range le point. Le tableau relève chaque code produit et l'étape qu'il porte dans
  // `services/pret_a_envoyer.py` (CIBLE_PRODUCTION / CIBLE_KWH : résultats ; CIBLE_MATERIEL : électrique ; CIBLE_OBSTACLES,
  // CIBLE_PENTE : toit ; CIBLE_PANNEAUX : panneaux ; CIBLE_VISITE / CIBLE_DOCUMENTS : « documents », qui n'est pas une étape
  // du rail, donc rangé par la table).
  const ETAPE_SERVIE = {
    visite_validee: 'documents', approbation_a_jour: 'documents', conception_perimee: 'documents',
    pentes_confirmees: 'toit', obstacle_hors_pan: 'toit', pans_superposes: 'toit', pans_vides: 'panneaux',
    kwc_coherent: 'panneaux', taille_sans_facture: 'toit', ombrage_chiffre: 'resultats', un_seul_chiffre: 'resultats',
    kwh_declare: 'resultats', hypotheses_conso: 'resultats',
    verdict_electrique: 'electrique', materiel_designe: 'electrique', tension_froid: 'electrique', tension_chaud: 'electrique', tension_demarrage: 'electrique',
    courant_entree: 'electrique', orientation_mppt: 'electrique', ratio_dc_ac: 'electrique', chutes_tension: 'electrique',
    terre_protections: 'electrique', compatibilite_equipements: 'electrique',
    ecart_pvgis: 'resultats', simulation_fraiche: 'resultats', dossier_pieces: 'documents',
  }
  // Écarts RESTANTS, connus et rapportés : le producteur de ces codes n'est servi que par `?etape=` de l'étape de la table
  // (`views/pret_a_envoyer.py::PRODUCTEURS_PAR_ETAPE`) ; les déplacer ici sans toucher au serveur ferait disparaître le point
  // de l'étape où il se lit. Toute NOUVELLE divergence fait échouer le test.
  const ECARTS_RESTANTS = { pans_vides: 'toit', taille_sans_facture: 'panneaux', un_seul_chiffre: 'panneaux' }

  it('R81 — chaque code servi a une étape, et c’est celle que le serveur sert (hors écarts connus)', () => {
    const codesServis = Object.keys(exempleContrat('calepinage', 'calepinage_pret_a_envoyer', 'codes_produits'))
    expect(Object.keys(ETAPE_SERVIE).sort()).toEqual([...codesServis].sort())
    expect(Object.keys(ETAPE_DU_CODE).sort()).toEqual([...codesServis].sort())
    const rangement = (code) => groupeDuControle({ code, cible: { etape: ETAPE_SERVIE[code] } })
    const divergences = Object.fromEntries(codesServis
      .filter((code) => ['toit', 'panneaux', 'electrique', 'resultats'].includes(ETAPE_SERVIE[code])
        && rangement(code) !== ETAPE_SERVIE[code])
      .map((code) => [code, rangement(code)]))
    expect(divergences).toEqual(ECARTS_RESTANTS)
  })

  it('R81 — « Ombrage proche chiffré » est rangé sous Résultats, avec le bouton « Régler dans Résultats » et le compte de l’étape Résultats', async () => {
    const ombrage = {
      ...ligne(modeleARegler, 'ombrage_chiffre'), libelle: 'Ombrage proche chiffré', valeur_texte: 'Omis',
      cible: { etape: 'resultats', onglet: 'production', champ: '' },
    }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([ombrage, ligne(modeleOk, 'kwc_coherent')]))
    render(
      <MemoryRouter>
        <RailGuide vertical calepinageId={310} etapeActive="resultats" onChoisir={() => {}} etats={{}} manque={[]} />
        <PretAEnvoyer testIdCompte="compte" calepinageId={310} groupes />
      </MemoryRouter>,
    )
    const point = await screen.findByTestId('cal-pret-ligne-ombrage_chiffre')
    expect(within(point).getByRole('button', { name: /Régler dans Résultats/ })).toBeTruthy()
    expect(within(screen.getByTestId('cal-pret-groupe-resultats')).getByTestId('cal-pret-ligne-ombrage_chiffre')).toBeTruthy()
    expect(within(screen.getByTestId('cal-pret-groupe-panneaux')).queryByTestId('cal-pret-ligne-ombrage_chiffre')).toBeNull()
    await waitFor(() => expect(screen.getByTestId('cal-etape-resultats')).toHaveTextContent('1 à régler'))
    expect(screen.getByTestId('cal-etape-panneaux')).not.toHaveTextContent('à régler')
  })
})

describe('PretAEnvoyer par étape — quinze contrôles sans défilement interne (ACAL1725)', () => {
  // Quinze contrôles : six à régler (Électrique et Résultats), neuf bons (Toit et Panneaux n'ont aucun point).
  const quinze = () => [
    ...['visite_validee', 'approbation_a_jour', 'pentes_confirmees', 'obstacle_hors_pan'].map((c) => ligne(modeleOk, c)),
    ...['kwc_coherent', 'taille_sans_facture'].map((c) => ligne(modeleOk, c)),
    ...['verdict_electrique', 'materiel_designe', 'chutes_tension', 'terre_protections'].map((c) => ligne(modeleARegler, c)),
    ...['tension_froid', 'orientation_mppt'].map((c) => ligne(modeleOk, c)),
    ligne(modeleARegler, 'simulation_fraiche'), ligne(modeleARegler, 'ecart_pvgis'), ligne(modeleOk, 'dossier_pieces'),
  ]

  it('un groupe sans point à régler se replie sur une ligne « Toit — 4 bons », ses contrôles restent lisibles', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(quinze()))
    monter({ calepinageId: 301, groupes: true })
    const toit = await screen.findByTestId('cal-pret-groupe-toit')
    expect(toit.tagName).toBe('DETAILS')
    expect(toit).not.toHaveAttribute('open')
    expect(within(toit).getByText('Toit — 4 bons')).toBeTruthy()
    expect(screen.getByTestId('cal-pret-groupe-panneaux')).toHaveTextContent('Panneaux — 2 bons')
    await userEvent.click(within(toit).getByText('Toit — 4 bons'))
    expect(toit).toHaveAttribute('open')
    expect(codesAffiches(toit)).toHaveLength(4)
  })

  it('les groupes qui portent un point à régler restent dépliés, dans l’ordre des étapes, avec leurs six points ; aucune hauteur fixe', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(quinze()))
    monter({ calepinageId: 302, groupes: true })
    await screen.findByTestId('cal-pret-groupe-electrique')
    for (const cle of ['electrique', 'resultats']) {
      expect(screen.getByTestId(`cal-pret-groupe-${cle}`).tagName).not.toBe('DETAILS')
    }
    const groupes = screen.getByTestId('cal-pret-groupes')
    expect([...groupes.children].map((n) => n.dataset.testid))
      .toEqual(['cal-pret-groupe-toit', 'cal-pret-groupe-panneaux', 'cal-pret-groupe-electrique', 'cal-pret-groupe-resultats'])
    expect(groupes.querySelectorAll('li[data-etat="a_regler"]')).toHaveLength(6)
    // plus de dix contrôles : un groupe déplié ne montre que ses points, le reste suit sur une ligne repliée
    const reste = within(screen.getByTestId('cal-pret-groupe-electrique')).getByText('Autres contrôles — 2 bons').closest('details')
    expect(reste).not.toHaveAttribute('open')
    await userEvent.click(within(reste).getByText('Autres contrôles — 2 bons'))
    expect(codesAffiches(reste)).toEqual(['tension_froid', 'orientation_mppt'])
    expect(within(screen.getByTestId('cal-pret-groupe-resultats')).getByText('Autres contrôles — 1 bon')).toBeTruthy()
    expect(groupes.style.height).toBe('')
    expect(groupes.style.maxHeight).toBe('')
  })

  it('lot 91 (P2) — place libre au-dessus du pied : les contrôles bons s’y montrent, un par étape, sans dépasser la place', async () => {
    const boite = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function boite() {
      const haut = this.classList.contains('cdoc-pied') ? 330 : 0 // liste jusqu'à y 0, pied à y 330 : 318 px libres, six rangées
      return { top: haut, bottom: this.classList.contains('cdoc-pied') ? 400 : 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: haut }
    })
    try {
      calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(quinze()))
      monter({ calepinageId: 391, groupes: true })
      const toit = await screen.findByTestId('cal-pret-groupe-toit')
      await waitFor(() => expect(toit.isConnected && screen.getByTestId('cal-pret-groupe-toit').tagName).not.toBe('DETAILS'))
      const ouvertes = [...screen.getByTestId('cal-pret-groupes').querySelectorAll('.cdoc-ligne')]
      expect(ouvertes).toHaveLength(10) // les six points et quatre bons : dix, comme la maquette
      expect(ouvertes.filter((n) => n.dataset.etat === 'ok')).toHaveLength(4)
    } finally { boite.mockRestore() }
  })

  // ACAL1193 — la mesure de l'étape Documents (spec `mesurerEtapeOuverte`, Chromium) comptait les « ? » des plis
  // FERMÉS (21 sur 45 relevés sur la pile) : un pli fermé ne monte aucune commande ; un clic sur son titre les
  // montre toutes (rien d'introuvable, un geste de plus).
  it('ACAL1193 — un pli fermé ne monte aucune commande ; un clic sur son titre montre ses contrôles et leurs « ? »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(quinze()))
    monter({ calepinageId: 304, groupes: true })
    const toit = await screen.findByTestId('cal-pret-groupe-toit')
    const reste = within(screen.getByTestId('cal-pret-groupe-electrique')).getByText('Autres contrôles — 2 bons').closest('details')
    for (const pli of [toit, reste]) {
      expect(pli).not.toHaveAttribute('open')
      expect(pli.querySelectorAll('button, a[href], input, select, textarea')).toHaveLength(0)
    }
    await userEvent.click(within(toit).getByText('Toit — 4 bons'))
    expect(toit).toHaveAttribute('open')
    expect(codesAffiches(toit)).toEqual(['visite_validee', 'approbation_a_jour', 'pentes_confirmees', 'obstacle_hors_pan'])
    await userEvent.click(within(reste).getByText('Autres contrôles — 2 bons'))
    expect(codesAffiches(reste)).toEqual(['tension_froid', 'orientation_mppt'])
  })

  it('ACAL901 — « Non vérifiable » (compatibilité du matériel) reste déplié, hors « Autres contrôles », avec la fiche nommée', async () => {
    const cause = 'fiche de la batterie « Batterie 16 kWh » : tension nominale inconnue'
    const compat = { ...ligne(modeleInfo, 'compatibilite_equipements'), valeur_texte: 'Non vérifiable', cause }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      ...quinze().filter((c) => c.code !== 'compatibilite_equipements'), compat]))
    monter({ calepinageId: 302, groupes: true })
    const groupe = await screen.findByTestId('cal-pret-groupe-electrique')
    const reste = within(groupe).getByText(/^Autres contrôles/).closest('details')
    expect(codesAffiches(reste)).not.toContain('compatibilite_equipements')
    expect(codesAffiches(groupe.querySelector('ul'))).toContain('compatibilite_equipements')
    expect(groupe.textContent).toContain('Non vérifiable')
  })

  it('Lot 69 — « Désigné, conception en recalcul » : ligne `info` visible, ni verte ni à régler, hors du compte des points', async () => {
    const recalcul = { ...ligne(modeleInfo, 'materiel_designe'), valeur_texte: 'Désigné, conception en recalcul (provisoire)' }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      ...quinze().filter((c) => c.code !== 'materiel_designe'), recalcul]))
    monter({ calepinageId: 311, groupes: true })
    const groupe = await screen.findByTestId('cal-pret-groupe-electrique')
    const reste = within(groupe).getByText(/^Autres contrôles/).closest('details')
    expect(codesAffiches(reste)).not.toContain('materiel_designe')
    const li = groupe.querySelector('[data-testid="cal-pret-ligne-materiel_designe"]')
    expect(li).not.toBeNull()
    expect(li).toHaveAttribute('data-etat', 'info')
    expect(li.textContent).toContain('Désigné, conception en recalcul (provisoire)')
    expect(groupe.querySelector('[data-testid="cal-pret-regler-materiel_designe"]')).toBeNull()
  })

  it('ACAL2013 : chaînes non calculées faute de matériel — hors du repli, sans « Régler » à elle (un seul point)', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      ...quinze().filter((c) => !['tension_froid', 'materiel_designe'].includes(c.code)), SANS_CHAINE, NON_DESIGNE]))
    monter({ calepinageId: 303, groupes: true })
    const groupe = await screen.findByTestId('cal-pret-groupe-electrique')
    const reste = within(groupe).getByText(/^Autres contrôles/).closest('details')
    expect(codesAffiches(reste)).not.toContain('tension_froid')
    const deplies = groupe.querySelector('ul')
    expect(codesAffiches(deplies)).toContain('tension_froid')
    expect(within(deplies).queryByTestId('cal-pret-regler-tension_froid')).toBeNull()
    expect(within(deplies).getByTestId('cal-pret-regler-materiel_designe')).toBeTruthy()
  })
})

describe('PretAEnvoyer — « Régler » mène à un écran qui existe (ACAL1703)', () => {
  const Ou = () => {
    const lieu = useLocation()
    return <output data-testid="ou">{`${lieu.pathname}${lieu.search}`}</output>
  }
  const monterRoutes = (id) => render(
    <MemoryRouter initialEntries={[`/calepinage/${id}`]}>
      <Routes>
        <Route path="/calepinage/reglages" element={<Ou />} />
        <Route path="/calepinage/:id" element={<><PretAEnvoyer calepinageId={id} testIdCompte="compte" /><Ou /></>} />
      </Routes>
    </MemoryRouter>,
  )
  const aRegler = (code, cible) => ({ ...ligne(modeleARegler, code), cible: { ...modeleARegler.cible, ...cible } })

  it('Matériel électrique : `?onglet=materiel-electrique`, une clé du registre d’onglets', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      aRegler('materiel_designe', { etape: 'electrique', onglet: 'materiel-electrique', champ: '' })]))
    monterRoutes(201)
    await userEvent.click(await screen.findByTestId('cal-pret-regler-materiel_designe'))
    expect(screen.getByTestId('ou')).toHaveTextContent('/calepinage/201?onglet=materiel-electrique')
    expect(ongletParCle('materiel-electrique')).not.toBeNull()
  })

  it('ACAL1704 : matériel choisi, fiche incomplète — la vraie cause est SUR la ligne, pas « non désigné »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...aRegler('materiel_designe', { etape: 'electrique', onglet: 'materiel-electrique', champ: '' }),
      valeur_texte: 'Fiche incomplète : tension au point de puissance maximale (Vmp) du module',
      cause: 'module : tension au point de puissance maximale (Vmp)',
      geste: 'Compléter la fiche du module',
    }]))
    monterRoutes(203)
    const ligneMateriel = await screen.findByTestId('cal-pret-ligne-materiel_designe')
    expect(ligneMateriel).toHaveTextContent('Fiche incomplète : tension au point de puissance maximale (Vmp) du module')
    expect(ligneMateriel).toHaveTextContent('module : tension au point de puissance maximale (Vmp)')
    expect(ligneMateriel).not.toHaveTextContent(/non désigné/i)
  })

  it('ACAL2013 : chaînes non calculées faute de matériel — la cause, et le seul « Régler » vers Matériel électrique', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([NON_DESIGNE, SANS_CHAINE]))
    monterRoutes(204)
    const ligneFroid = await screen.findByTestId('cal-pret-ligne-tension_froid')
    expect(ligneFroid).toHaveTextContent('onduleur non désigné')
    expect(within(ligneFroid).queryByTestId('cal-pret-regler-tension_froid')).toBeNull()
    await userEvent.click(screen.getByTestId('cal-pret-regler-materiel_designe'))
    expect(screen.getByTestId('ou')).toHaveTextContent('/calepinage/204?onglet=materiel-electrique')
  })

  it('ACAL2154 : chaînes non calculées SANS cause nommée — la ligne invite à les affecter, et le bouton mène à l’affectation', async () => {
    const sansCause = { ...SANS_CHAINE, cause: '', geste: '', cible: undefined }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([sansCause]))
    monterRoutes(206)
    const ligneFroid = await screen.findByTestId('cal-pret-ligne-tension_froid')
    expect(ligneFroid).toHaveTextContent('Non évaluée : chaînes non calculées')
    await userEvent.click(within(ligneFroid).getByRole('button', { name: 'Affecter les chaînes' }))
    expect(screen.getByTestId('ou')).toHaveTextContent('/calepinage/206?onglet=affectation')
    expect(ongletParCle('affectation')).not.toBeNull()
  })

  it('les pertes : la page des réglages, jamais `?onglet=reglages` (qui retombait sur « Plan importé »)', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      aRegler('un_seul_chiffre', { etape: 'resultats', onglet: 'reglages', champ: '' })]))
    monterRoutes(202)
    await userEvent.click(await screen.findByTestId('cal-pret-regler-un_seul_chiffre'))
    expect(screen.getByTestId('ou')).toHaveTextContent(/^\/calepinage\/reglages$/)
  })

  it('ACAL1709 — « Un seul chiffre » d’un devis récent à règles anciennes : le bouton dit « Resynchroniser le devis » et mène aux Documents', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...aRegler('un_seul_chiffre', { etape: 'documents', onglet: 'documents', champ: '' }),
      libelle: 'Un seul chiffre de production', geste: 'Resynchroniser le devis',
    }]))
    render(
      <MemoryRouter initialEntries={['/calepinage/205']}>
        <Routes>
          <Route path="/calepinage/:id" element={<><PretAEnvoyer calepinageId={205} groupes /><Ou /></>} />
        </Routes>
      </MemoryRouter>,
    )
    const bouton = await screen.findByTestId('cal-pret-regler-un_seul_chiffre')
    expect(bouton).toHaveTextContent('Resynchroniser le devis')
    expect(bouton).not.toHaveTextContent(/Régler dans/)
    await userEvent.click(bouton)
    expect(screen.getByTestId('ou')).toHaveTextContent('/calepinage/205?onglet=documents')
    // L94 (L93F-6) — le bouton du devis est verrouillé : la ligne dit la même raison ; verrou levé, elle se tait.
    const ligne = screen.getByTestId('cal-pret-ligne-un_seul_chiffre')
    const MOTIF = 'Choisissez d’abord une variante retenue.'
    expect(ligne).not.toHaveTextContent(MOTIF)
    act(() => poserIssueDevis(cleVerrouDevis(205), { motif: MOTIF }))
    expect(ligne).toHaveTextContent(MOTIF)
    act(() => poserIssueDevis(cleVerrouDevis(205), null))
    expect(ligne).not.toHaveTextContent(MOTIF)
  })

  it('ACAL864 (20/12) — « Poser les panneaux » servi avec l’étape seule : le bouton est là et ouvre l’étape Panneaux', async () => {
    const OuEtat = () => <output data-testid="etat">{String(useLocation().state?.etapeChoisie === true)}</output>
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...aRegler('pans_vides', { etape: 'panneaux', onglet: '', champ: '' }), geste: 'Poser les panneaux',
    }]))
    for (const groupes of [false, true]) {
      const { unmount } = render(
        <MemoryRouter initialEntries={['/calepinage/206']}>
          <Routes>
            <Route path="/calepinage/:id" element={<><PretAEnvoyer calepinageId={206} groupes={groupes} /><Ou /><OuEtat /></>} />
          </Routes>
        </MemoryRouter>,
      )
      await userEvent.click(await screen.findByTestId('cal-pret-regler-pans_vides'))
      expect(screen.getByTestId('ou')).toHaveTextContent(`/calepinage/206?onglet=${premierOngletEtape('panneaux')}`)
      expect(screen.getByTestId('etat')).toHaveTextContent('true') // l'étape, jamais la feuille « Avancé »
      unmount()
    }
  })
})

/* N15-BOUTON — la facture servie sans onglet était le seul point sans bouton : il ouvre l'étape Panneaux. */
describe('PretAEnvoyer — le point de la facture a son bouton (N15-BOUTON)', () => {
  it('« Saisir la facture » : un bouton « Régler » qui ouvre l’étape Panneaux, dans les deux listes', async () => {
    const Ou = () => { const l = useLocation(); return <output data-testid="ou">{l.pathname}{l.search}</output> }
    const OuEtat = () => <output data-testid="etat">{String(useLocation().state?.etapeChoisie === true)}</output>
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...ligne(modeleARegler, 'taille_sans_facture'), geste: 'Saisir la facture',
      cible: { etape: 'toit', onglet: '', champ: 'facture' },
    }]))
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    for (const groupes of [false, true]) {
      const { unmount } = render(
        <MemoryRouter initialEntries={['/calepinage/208']}>
          <Routes>
            <Route path="/calepinage/:id" element={<><PretAEnvoyer calepinageId={208} groupes={groupes} /><Ou /><OuEtat /></>} />
          </Routes>
        </MemoryRouter>,
      )
      const bouton = await screen.findByTestId('cal-pret-regler-taille_sans_facture')
      if (groupes) expect(bouton).toHaveTextContent('Régler dans Panneaux')
      await userEvent.click(bouton)
      expect(screen.getByTestId('ou')).toHaveTextContent(`/calepinage/208?onglet=${premierOngletEtape('panneaux')}`)
      expect(screen.getByTestId('ou')).not.toHaveTextContent('champ=')
      expect(screen.getByTestId('etat')).toHaveTextContent('true')
      unmount()
    }
  })
})

/* T4-U4-014 — un calepinage SANS lead (créé depuis un client) : le « ? » de « Facture ou taille souhaitée renseignée »
   ne renvoie plus à « la facture du lead » qui n'existe pas ; le geste proposé est faisable. */
describe('PretAEnvoyer — un calepinage sans lead ne parle pas du lead (T4-U4-014)', () => {
  const taille = {
    ...ligne(modeleARegler, 'taille_sans_facture'), libelle: 'Facture ou taille souhaitée renseignée',
    valeur_texte: 'taille non vérifiée faute de facture : 9 kWc posés', cause: 'aucune facture ni taille souhaitée : le système n’est pas dimensionné sur la consommation',
    geste: 'Saisir la facture', cible: { etape: 'toit', onglet: '', champ: 'facture' },
  }
  const registreTaille = { entrees: [{ cle: 'controle.taille_sans_facture', phrase: 'Vérifie la facture du lead.', geste: 'Si ce n’est pas bon : saisissez la facture du lead.', valeurs: {} }] }

  it('sans lead : ni « facture du lead » ni « Saisir la facture » ; le geste faisable est dit', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([taille]))
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registreTaille })
    calepinageApi.calepinages.get.mockResolvedValue({ data: { id: 205, lead: null, client: 9 } })
    monter({ calepinageId: 205, groupes: true })
    const ligneTaille = await screen.findByTestId('cal-pret-ligne-taille_sans_facture')
    await userEvent.click(within(ligneTaille).getByRole('button', { name: 'Pourquoi : Facture ou taille souhaitée renseignée' }))
    const bulle = await screen.findByTestId('cal-pret-sans-lead')
    expect(bulle).toHaveTextContent('Ce calepinage n’a pas de lead : aucune facture à lire. Choisissez le nombre de panneaux à l’étape Panneaux, ou rattachez un lead pour dimensionner sur sa facture.')
    const contenu = bulle.parentElement
    expect(contenu).not.toHaveTextContent('facture du lead')
    expect(contenu).not.toHaveTextContent('Saisir la facture')
    cleanup()
  })

  it('avec un lead : le texte servi reste tel quel', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([taille]))
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registreTaille })
    calepinageApi.calepinages.get.mockResolvedValue({ data: { id: 206, lead: 4, client: null } })
    monter({ calepinageId: 206, groupes: true })
    const ligneTaille = await screen.findByTestId('cal-pret-ligne-taille_sans_facture')
    await userEvent.click(within(ligneTaille).getByRole('button', { name: 'Pourquoi : Facture ou taille souhaitée renseignée' }))
    expect(await screen.findByText('Saisir la facture')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-pret-sans-lead')).toBeNull()
    cleanup()
  })

  it('Pourquoi : la bulle reste dans l’écran — hauteur et largeur bornées à la place libre, marge de bord', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([taille]))
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registreTaille })
    calepinageApi.calepinages.get.mockResolvedValue({ data: { id: 207, lead: 4, client: null } })
    monter({ calepinageId: 207, groupes: true })
    const ligneTaille = await screen.findByTestId('cal-pret-ligne-taille_sans_facture')
    await userEvent.click(within(ligneTaille).getByRole('button', { name: 'Pourquoi : Facture ou taille souhaitée renseignée' }))
    const bulle = (await screen.findByText('Saisir la facture')).closest('[role="dialog"]')
    expect(bulle.className).toContain('max-h-[var(--radix-popover-content-available-height)]')
    expect(bulle.className).toContain('max-w-[var(--radix-popover-content-available-width)]')
    expect(bulle.className).toContain('overflow-y-auto')
    cleanup()
  })
})

/* ACAL1983 — « Fiche incomplète » : le bouton dit « Compléter la fiche du module », pas « Régler dans … ». */
describe('PretAEnvoyer — le bouton d’une fiche incomplète (ACAL1983)', () => {
  it('le geste servi nomme le bouton ; un autre contrôle garde « Régler dans … »', async () => {
    const fiche = {
      ...ligne(modeleARegler, 'materiel_designe'), libelle: 'Matériel électrique désigné',
      valeur_texte: 'Fiche incomplète : tension au point de puissance maximale (Vmp) du module',
      geste: 'Compléter la fiche du module', cible: { etape: 'electrique', onglet: 'materiel', champ: '' },
    }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([fiche, ligne(modeleARegler, 'chutes_tension')]))
    monter({ calepinageId: 208, groupes: true })
    const bouton = await screen.findByTestId('cal-pret-regler-materiel_designe')
    expect(bouton).toHaveTextContent('Compléter la fiche du module')
    expect(bouton).not.toHaveTextContent('Régler dans')
    expect(screen.getByTestId('cal-pret-regler-chutes_tension')).toHaveTextContent(/^Régler/)
    cleanup()
  })

  it('ACAL1983 — le clic sur « Compléter la fiche du module » ouvre ?onglet=materiel-electrique', async () => {
    const Ou = () => {
      const lieu = useLocation()
      return <output data-testid="ou">{`${lieu.pathname}${lieu.search}`}</output>
    }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...ligne(modeleARegler, 'materiel_designe'), libelle: 'Matériel électrique désigné',
      valeur_texte: 'Fiche incomplète : tension au point de puissance maximale (Vmp) du module',
      geste: 'Compléter la fiche du module', cible: { etape: 'electrique', onglet: 'materiel-electrique', champ: '' },
    }]))
    render(
      <MemoryRouter initialEntries={['/calepinage/209']}>
        <Routes>
          <Route path="/calepinage/:id" element={<><PretAEnvoyer calepinageId={209} groupes testIdCompte="compte" /><Ou /></>} />
        </Routes>
      </MemoryRouter>,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Compléter la fiche du module' }))
    expect(screen.getByTestId('ou')).toHaveTextContent('/calepinage/209?onglet=materiel-electrique')
  })
})

describe('PretAEnvoyer — « Saisir la facture » a son bouton vers la fiche du lead', () => {
  it('cible servie avec un lead : le bouton dit le geste et ouvre la fiche du lead', async () => {
    const Ou = () => {
      const lieu = useLocation()
      return <output data-testid="ou">{`${lieu.pathname}${lieu.search}`}</output>
    }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...ligne(modeleARegler, 'taille_sans_facture'), libelle: 'Facture ou taille souhaitée renseignée',
      valeur_texte: 'le toit est rempli : 9 kWc', geste: 'Saisir la facture',
      cible: { etape: 'toit', onglet: '', champ: 'facture', lead: 4 },
    }]))
    render(
      <MemoryRouter initialEntries={['/calepinage/210']}>
        <Routes>
          <Route path="/calepinage/:id" element={<PretAEnvoyer calepinageId={210} groupes testIdCompte="compte" />} />
          <Route path="*" element={<Ou />} />
        </Routes>
      </MemoryRouter>,
    )
    const bouton = await screen.findByTestId('cal-pret-regler-taille_sans_facture')
    expect(bouton).toHaveTextContent('Saisir la facture')
    await userEvent.click(bouton)
    expect(screen.getByTestId('ou')).toHaveTextContent('/crm/leads/4')
  })

  it('liste simple (sans groupes) : le même point a son « Régler »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{
      ...ligne(modeleARegler, 'taille_sans_facture'), cible: { etape: 'toit', onglet: '', champ: 'facture', lead: 4 },
    }]))
    monter({ calepinageId: 211 })
    expect(await screen.findByTestId('cal-pret-regler-taille_sans_facture')).toBeInTheDocument()
  })
})

describe('PretAEnvoyer — la ligne d’un obstacle fautif dit le geste (ACAL1971)', () => {
  it('« Sélectionnez l’obstacle … » est écrit sur la ligne ; sans obstacle visé, la ligne ne répète pas le geste', async () => {
    const geste = "Sélectionnez l'obstacle « Cheminée / souche » et ramenez-le dans le pan A"
    const obstacle = {
      ...ligne(modeleARegler, 'obstacle_hors_pan'), valeur_texte: 'Cheminée / souche dépasse du pan A', geste,
      cible: { etape: 'toit', onglet: 'pente', champ: 'obstacle-1' },
    }
    const autre = { ...ligne(modeleARegler, 'pentes_confirmees'), geste: 'Confirmer les pentes' }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([obstacle, autre]))
    monter({ calepinageId: 209, groupes: true })
    const lignee = await screen.findByTestId('cal-pret-ligne-obstacle_hors_pan')
    expect(within(lignee).getByTestId('cal-pret-geste-obstacle_hors_pan')).toHaveTextContent(geste)
    expect(screen.queryByTestId('cal-pret-geste-pentes_confirmees')).toBeNull()
    cleanup()
  })
})

describe('PretAEnvoyer — un détail long se coupe et se déplie (ACAL1725)', () => {
  it('« Tout voir » n’existe que pour un détail long et le déplie ; un détail court n’a pas de bouton', async () => {
    const long = { ...ligne(modeleARegler, 'chutes_tension'), valeur_texte: 'Câble trop long sur la chaîne servie. '.repeat(5).trim() }
    const court = { ...ligne(modeleARegler, 'ecart_pvgis'), valeur_texte: 'Écart faible' }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([long, court]))
    monter({ calepinageId: 210, groupes: true })
    const plus = await screen.findByTestId('cal-pret-plus-chutes_tension')
    const detail = within(screen.getByTestId('cal-pret-ligne-chutes_tension')).getByText(/Câble trop long/)
    expect(detail.dataset.ouvert).toBe('non')
    await userEvent.click(plus)
    expect(detail.dataset.ouvert).toBe('oui')
    expect(plus).toHaveTextContent('Réduire')
    expect(screen.queryByTestId('cal-pret-plus-ecart_pvgis')).toBeNull()
    cleanup()
  })

  // Lot 69 — le refus du devis (409 « onduleur », pied de la carte) se lit ENTIER sans clic tant qu'il tient en trois lignes ;
  // au-delà il est replié, coupé à la phrase, avec « Voir le détail » ; le texte complet reste lu par les lecteurs d'écran.
  it('lot 69 : un refus court se lit entier sans bouton ; un refus long se replie à la phrase et « Voir le détail » le déplie', async () => {
    const phrase1 = 'Le panneau « Canadian Solar 710W » et l’onduleur « Deye 5kW » ne vont pas ensemble.'
    const phrase2 = 'Rapport de puissance 1,70 pour 1,35 kW au plus : choisissez un onduleur de 10 kW ou retirez des panneaux.'
    const long = `${phrase1} ${phrase2}`
    const court = 'L’onduleur choisi n’accepte pas la tension des chaînes.'
    render(<><RefusReplie texte={long} testId="refus-long" role="alert" /><RefusReplie texte={court} testId="refus-court" role="alert" /></>)
    const [detail, entier] = screen.getAllByRole('alert')
    const plus = screen.getByTestId('refus-long')
    // replié : coupé à la fin de la première phrase, jamais au milieu d'un chiffre ; le texte complet reste pour les lecteurs d'écran
    expect([detail.dataset.ouvert, plus.textContent, plus.getAttribute('aria-expanded')]).toEqual(['non', 'Voir le détail', 'false'])
    expect(detail.querySelector('[aria-hidden="true"]').textContent).toBe(phrase1)
    expect(detail.querySelector('.sr-only').textContent).toBe(long)
    expect(detail).toHaveClass('cdoc-refus-detail')
    await userEvent.click(plus)
    expect([detail.dataset.ouvert, plus.textContent, plus.getAttribute('aria-expanded'), detail.textContent])
      .toEqual(['oui', 'Réduire', 'true', long])
    await userEvent.click(plus)
    expect(detail.dataset.ouvert).toBe('non')
    // court : entier, pas de bouton
    expect([entier.textContent, entier.dataset.long, screen.queryByTestId('refus-court')]).toEqual([court, 'non', null])
    cleanup()
  })

  it('B58 — un refus qui nomme le réglage (étape, onglet, mode) se lit ENTIER sans clic, raison et suite comprises', () => {
    const texte = 'Champ au sol « Champ au sol » : renseignez « Module — puissance (Wc) » dans l’étape Toit, onglet Terrain (mode Expert) — sans elle, ses 24 modules ne peuvent pas être chiffrés. Puis relancez « Générer le devis ».'
    render(<RefusReplie texte={texte} testId="refus-chemin" role="alert" />)
    const detail = screen.getByRole('alert')
    expect([detail.textContent, detail.dataset.long, detail.querySelector('[aria-hidden="true"]')]).toEqual([texte, 'non', null])
    expect(screen.queryByTestId('refus-chemin')).toBeNull() // aucun « Voir le détail »
    cleanup()
  })

  it('lot 69 : sans fin de phrase dans la limite, la coupe ne sépare pas un nombre de son unité', () => {
    const texte = 'Le courant de court-circuit des panneaux est de 111,5 A alors que cet onduleur accepte au plus 22,0 A par entrée sans autre réglage possible'
    render(<RefusReplie texte={texte} testId="refus-chiffre" role="alert" />)
    const coupe = screen.getByRole('alert').querySelector('[aria-hidden="true"]').textContent
    expect(coupe.endsWith('…')).toBe(true)
    expect(coupe).not.toMatch(/\d…$/)
    expect(coupe).not.toMatch(/\d,?\s…$/)
    expect(texte.startsWith(coupe.slice(0, -1))).toBe(true)
    expect(texte.slice(coupe.length - 1).trimStart()).not.toMatch(/^(kW|V|A)\b/)
    cleanup()
  })
})

/* ACAL1729 — le « ? » (Pourquoi) s'ouvre à la touche Entrée comme à la touche Espace ; Échap le ferme. */
describe('PretAEnvoyer — le « ? » au clavier (ACAL1729)', () => {
  const taille = { ...ligne(modeleARegler, 'taille_clavier'), libelle: 'Pentes et faces confirmées', valeur_texte: '4 pans' }
  const registre = { entrees: [{ cle: 'controle.taille_clavier', phrase: 'Phrase servie.', geste: '', valeurs: {} }] }
  const monterClavier = async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([taille]))
    calepinageApi.calepinages.explications.mockResolvedValue({ data: registre })
    calepinageApi.calepinages.get.mockResolvedValue({ data: { id: 207, lead: 4, client: null } })
    monter({ calepinageId: 207, groupes: true })
    const ligneTaille = await screen.findByTestId('cal-pret-ligne-taille_clavier')
    const bouton = await within(ligneTaille).findByRole('button', { name: /Pourquoi/ })
    bouton.focus()
    return bouton
  }

  it('Entrée ouvre (aria-expanded vrai), Échap ferme et rend le focus au « ? »', async () => {
    const bouton = await monterClavier()
    await userEvent.keyboard('{Enter}')
    expect(bouton).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    cleanup()
  })

  it('Espace ouvre aussi', async () => {
    const bouton = await monterClavier()
    await userEvent.keyboard(' ')
    expect(bouton).toHaveAttribute('aria-expanded', 'true')
    cleanup()
  })

  /* Lot 65 (images) — feuille Expert étroite (aside de 384 px à 1280 × 2400, ligne mesurée 240 px dans Chromium) : le texte
     réclamait 140 px avant de rétrécir, pastille + texte + « ? » ne tenaient plus sur une rangée et le « ? » tombait seul sur
     la sienne, au-dessus de « Régler dans … ». jsdom ignore les requêtes de conteneur : le bloc `@container (max-width: 460px)`
     est posé à plat et la première rangée se calcule sur les valeurs CALCULÉES ; la position à l'écran reste à mesurer.
     Mutant : rendre `flex: 1 1 140px` au texte ⇒ 248 px > 240, échec. */
  it('lot 65 — feuille étroite : le « ? » reste sur la rangée du titre, « Régler dans … » passe seul dessous', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/55-etape-documents.css`, 'utf8')
      .replace(/@container \(max-width: 460px\) \{([\s\S]*?)\n\}/, '$1')
    document.head.appendChild(style)
    try {
      const bouton = await monterClavier()
      const rangee = screen.getByTestId('cal-pret-ligne-taille_clavier')
      expect([...rangee.children].map((n) => n.getAttribute('class')))
        .toEqual(['cdoc-ico', 'cdoc-ligne-texte', 'cdoc-aide', 'cdoc-regler'])
      expect(rangee.children[2]).toBe(bouton)
      const px = (v) => Number.parseFloat(v) || 0
      const r = getComputedStyle(rangee)
      const texte = getComputedStyle(rangee.querySelector('.cdoc-ligne-texte'))
      expect(r.flexWrap).toBe('wrap')
      expect(px(texte.minWidth)).toBe(0)
      const premiere = px(r.paddingLeft) + px(r.paddingRight) + px(rangee.children[0].getAttribute('width'))
        + 2 * px(r.gap) + px(texte.flexBasis) + px(getComputedStyle(bouton).width)
      expect(premiere).toBeLessThanOrEqual(240)
      expect(getComputedStyle(rangee.querySelector('.cdoc-regler')).flexBasis).toBe('100%')
    } finally {
      style.remove()
      cleanup()
    }
  })
})

// Critique O (K1) — un contrôle servi « Non calculé » / « Non évalué » (état `info`) n'a pas été joué : aucune carte ne dit
// « Prêt à envoyer » en vert. La formule est UNE (`etatPret`) : carte courte, carte par étape et carte simple disent la même.
describe('PretAEnvoyer — jamais « Prêt à envoyer » sur un contrôle non joué (critique O, K1)', () => {
  const NON_CALCULE = {
    ...ligne(modeleInfo, 'ratio_dc_ac'), etat: 'info', valeur_texte: 'Non calculé : conception non calculée',
  }
  const NON_JOUES = [ligne(modeleOk, 'orientation_mppt'), NON_CALCULE, SANS_CHAINE]

  it('carte courte : la pastille dit « 2 contrôles non calculés », jamais le ton `ok`', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(NON_JOUES))
    monter({ calepinageId: 701, filtre: 'electrique', court: true })
    const badge = await screen.findByTestId('compte')
    expect(badge).toHaveTextContent('2 contrôles non calculés')
    expect(badge.dataset.ton).toBe('non_calcule')
    expect(screen.getByTestId('cal-pret-a-envoyer').querySelector('.cel-pret-carte').dataset.ton).toBe('non_calcule')
    expect(screen.queryByText('Prêt à envoyer')).toBeNull()
  })

  it('carte par étape : la pastille et l’en-tête comptent les non joués (« 1 contrôle sur 3 est bon »)', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(NON_JOUES))
    monter({ calepinageId: 702, groupes: true })
    expect(await screen.findByTestId('compte')).toHaveTextContent('1 contrôle sur 3 est bon.')
    const badge = screen.getByTestId('cal-pret-a-envoyer').querySelector('.cdoc-badge')
    expect(badge).toHaveTextContent('2 contrôles non calculés')
    expect(badge.dataset.ton).toBe('non_calcule')
  })

  it('B28 — aucune chaîne : « Une seule orientation par entrée » n’a rien lu, elle n’est pas « bonne »', async () => {
    const sansChaine = ['tension_froid', 'tension_chaud', 'courant_entree'].map((code) => ({ ...SANS_CHAINE, code }))
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([ligne(modeleOk, 'orientation_mppt'), ...sansChaine]))
    monter({ calepinageId: 704, groupes: true })
    expect(await screen.findByTestId('compte')).toHaveTextContent('0 contrôle sur 4 est bon.')
  })

  it.each([
    ['Panneaux posés au calepinage — → 30', 'Panneaux posés au calepinage : 30 (rien d’enregistré avant)'],
    ['Recalculé : Facture 900 → — ; HMT (m) — → 40', 'Recalculé : Facture 900, retiré depuis ; HMT (m) : 40 (rien d’enregistré avant)'],
    ['Facture hiver 900 → 1 200 MAD — sans délai', 'Facture hiver 900 → 1 200 MAD — sans délai'],
  ])('B28 — une phrase servie à trou se lit : « %s »', (servie, lue) => {
    expect(phraseSansTrou(servie)).toBe(lue)
  })

  it('carte simple : « 2 contrôles non calculés » sous le titre', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi(NON_JOUES))
    monter({ calepinageId: 703 })
    expect(await screen.findByTestId('compte')).toHaveTextContent('2 contrôles non calculés')
    expect(screen.getByRole('heading', { name: 'Prêt à envoyer ?' })).toBeTruthy()
  })

  it('un `info` qui n’est pas « non joué » (Non vérifiable, micro-onduleurs) laisse « Prêt à envoyer »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      ligne(modeleOk, 'orientation_mppt'), { ...NON_CALCULE, valeur_texte: 'Non vérifiable' },
    ]))
    monter({ calepinageId: 704, filtre: 'electrique', court: true })
    const badge = await screen.findByTestId('compte')
    expect(badge).toHaveTextContent('Prêt à envoyer')
    expect(badge.dataset.ton).toBe('ok')
  })
})

describe('PretAEnvoyer — détail tronqué à deux lignes (ACAL1306)', () => {
  it('ACAL1306 : le détail d’une ligne rendue porte la classe dont la feuille réelle le coupe à deux lignes', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/55-etape-documents.css`, 'utf8')
    document.head.appendChild(style)
    try {
      const longue = 'Une phrase de détail volontairement très longue pour dépasser largement deux lignes de la colonne. '.repeat(3)
      calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([{ ...ligne(modeleARegler, 'ratio_dc_ac'), valeur_texte: longue }]))
      monter({ calepinageId: 1306, groupes: true })
      await screen.findByTestId('compte')
      const detail = screen.getByTestId('cal-pret-ligne-ratio_dc_ac').querySelector('[data-ouvert]')
      expect(detail).toHaveTextContent('volontairement très longue')
      expect(detail.getAttribute('data-ouvert')).toBe('non')
      const regle = [...style.sheet.cssRules].find((r) => r.selectorText && r.selectorText === '.cdoc-ligne-detail' && detail.matches(r.selectorText))
      expect(regle).toBeTruthy()
      expect(regle.style.getPropertyValue('-webkit-line-clamp')).toBe('2')
      expect(regle.style.getPropertyValue('overflow')).toBe('hidden')
    } finally { style.remove() }
  })
})

/* ACAL1709 — la ligne « Un seul chiffre de production » : orange (à régler) tant que le devis n'imprime pas la pose,
   verte ensuite. Dans la présentation par étape la pastille est une icône SVG `data-etat` (aria-hidden), pas un
   texte « À régler » : le sélecteur est `li[data-testid="cal-pret-ligne-un_seul_chiffre"] svg.cdoc-ico`. */
// Lot 40 (fidélité Électrique, point 5) — la liste des points à régler de la carte ne coupe plus sa troisième ligne.
describe('PretAEnvoyer — carte de l’étape Électrique sans liste à défilement (lot 40)', () => {
  it('les points à régler de la carte n’ont ni hauteur maximale ni défilement', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
    const ul = document.createElement('ul')
    ul.className = 'cel-pret-lignes cel-pret-lignes-regler'
    document.body.appendChild(ul)
    try {
      expect(getComputedStyle(ul).maxHeight).toBe('none')
      expect(getComputedStyle(ul).overflowY).toBe('visible')
    } finally {
      ul.remove()
      style.remove()
    }
  })
})

/* Lot 50 (rejeu 18) — la relecture d'après l'enregistrement part au CLIC de « Générer le devis », avant que le devis
   existe : seule la fin réelle de la génération (le 201, `annoncerDevisGenere`) relit la liste sur le devis créé. */
describe('PretAEnvoyer — relue à la fin de la génération du devis (lot 50)', () => {
  it('le 201 relit la liste : « Vérifié à la création du devis » devient « À jour », sans rechargement', async () => {
    const { annoncerDevisGenere } = await import('../atelier/contexteAtelier')
    const conception = (etat, valeur_texte) => ({
      ...ligne(modeleInfo, 'conception_perimee'), etat, valeur_texte, libelle: 'Devis à jour de la conception',
    })
    calepinageApi.calepinages.pretAEnvoyer
      .mockResolvedValueOnce(servi([conception('info', 'Vérifié à la création du devis')]))
      .mockResolvedValueOnce(servi([conception('ok', 'À jour')]))
    monter({ calepinageId: 250 })
    expect(await screen.findByTestId('cal-pret-ligne-conception_perimee')).toHaveTextContent('Vérifié à la création du devis')
    act(() => { annoncerDevisGenere(251) }) // un autre calepinage : rien n'est relu
    expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalledTimes(1)
    act(() => { annoncerDevisGenere(250) })
    await waitFor(() => expect(screen.getByTestId('cal-pret-ligne-conception_perimee')).toHaveTextContent('À jour'))
    expect(calepinageApi.calepinages.pretAEnvoyer).toHaveBeenCalledTimes(2)
  })
})

describe('PretAEnvoyer — pastille de « Un seul chiffre de production » (ACAL1709)', () => {
  const unSeul = (etat) => ({
    ...ligne(modeleARegler, 'un_seul_chiffre'), etat, libelle: 'Un seul chiffre de production',
    valeur_texte: 'Le devis retombera sur le standard de la ville', geste: 'Resynchroniser le devis',
    cible: { etape: 'resultats', onglet: 'reglages', champ: '' },
  })

  it('état a_regler : la pastille orange (triangle) est rendue, avec le geste « Resynchroniser le devis »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([unSeul('a_regler')]))
    render(<MemoryRouter><PretAEnvoyer calepinageId={202} groupes /></MemoryRouter>)
    const li = await screen.findByTestId('cal-pret-ligne-un_seul_chiffre')
    expect(li).toHaveAttribute('data-etat', 'a_regler')
    const pastille = li.querySelector('svg.cdoc-ico[data-etat="a_regler"]')
    expect(pastille).not.toBeNull()
    expect(pastille.querySelector('path').getAttribute('fill')).toContain('--cal-production')
    // le bouton dit le geste servi (la tâche : « Resynchroniser le devis »), pas « Régler dans … »
    expect(within(li).getByTestId('cal-pret-regler-un_seul_chiffre')).toHaveTextContent('Resynchroniser le devis')
  })

  it('P95-09 — devis accepté : la ligne dit pourquoi et renvoie à « Réviser », sans bouton « Resynchroniser »', async () => {
    const fige = { ...unSeul('info'), geste: 'Réviser le devis (nouvelle version)',
      valeur_texte: 'Devis accepté : il garde la production standard de la ville. Pour le changer, révisez-le (nouvelle version)' }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([fige]))
    render(<MemoryRouter><PretAEnvoyer calepinageId={203} groupes /></MemoryRouter>)
    await screen.findByTestId('cal-pret-groupes')
    document.querySelectorAll('details:not([open])').forEach((pli) => fireEvent.click(pli.querySelector('summary')))
    expect(await screen.findByText(/révisez-le \(nouvelle version\)/)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-pret-regler-un_seul_chiffre')).toBeNull()
  })

  it('état ok : la pastille verte (coche)', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([unSeul('ok'), NON_DESIGNE]))
    render(<MemoryRouter><PretAEnvoyer calepinageId={202} groupes /></MemoryRouter>)
    await screen.findByTestId('cal-pret-groupes')
    // un pli fermé ne monte pas ses lignes : on l'ouvre comme la commerciale
    const pli = document.querySelector('details[data-testid^="cal-pret-groupe-"]:not([open])')
    await userEvent.click(pli.querySelector('summary'))
    const li = await screen.findByTestId('cal-pret-ligne-un_seul_chiffre')
    expect(li).toHaveAttribute('data-etat', 'ok')
    expect(li.querySelector('svg.cdoc-ico[data-etat="ok"]')).not.toBeNull()
  })
})

describe('Rejeu 29 (d) — la raison du calibre de l’onduleur, servie par l’aperçu du devis', () => {
  it('dit la phrase servie à côté de l’onduleur de son option, rien sur une option sans raison', async () => {
    const apercu = exempleContrat('calepinage', 'calepinage_apercu_devis')
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: apercu })
    render(<ApercuMaterielDevis calepinageId={7} />)
    const raison = await screen.findByText(apercu.options[0].onduleur_raison)
    expect(raison).toHaveAttribute('data-zone', 'apercu-onduleur-raison')
    expect(raison).toHaveAttribute('role', 'status')
    const lignes = screen.getAllByRole('listitem')
    expect(within(lignes[0]).getByText(apercu.options[0].onduleur_raison)).toBeTruthy()
    expect(lignes.slice(1).every((li) => !li.querySelector('[data-zone="apercu-onduleur-raison"]'))).toBe(true)
  })

  it('aucune raison servie : aucune phrase', async () => {
    const apercu = exempleContrat('calepinage', 'calepinage_apercu_devis', 'exemple_brouillon')
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: apercu })
    const { container } = render(<ApercuMaterielDevis calepinageId={7} />)
    await screen.findByText('Le devis portera :')
    expect(container.querySelector('[data-zone="apercu-onduleur-raison"]')).toBeNull()
  })
})

describe('Rejeu 31 (2) — « Le devis portera » ne double pas le mot du rôle', () => {
  it('nom qui commence par le rôle : dit tel quel ; sinon le rôle le précède', async () => {
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: { options: [
      { option: 'a', libelle: 'Sans batterie', module: 'Module 710 Wc', onduleur: 'Onduleur réseau 6 kW' },
      { option: 'b', libelle: 'Avec batterie', module: 'Jinko 710 Wc', onduleur: 'Huawei SUN2000-10KTL' },
    ] } })
    render(<ApercuMaterielDevis calepinageId={7} />)
    expect(await screen.findByText('Sans batterie : Module 710 Wc · Onduleur réseau 6 kW')).toBeTruthy()
    expect(screen.getByText('Avec batterie : module Jinko 710 Wc · onduleur Huawei SUN2000-10KTL')).toBeTruthy()
    expect(screen.queryByText(/onduleur onduleur|module module/i)).toBeNull()
  })

  it('lot 74 — le nombre d’onduleurs saisi à l’étape Électrique est dit à côté de l’onduleur', async () => {
    const apercu = exempleContrat('calepinage', 'calepinage_apercu_devis')
    const options = apercu.options.map((o, i) => (i === 0 ? { ...o, onduleur_nombre: 3 } : o))
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: { ...apercu, options } })
    render(<ApercuMaterielDevis calepinageId={7} />)
    expect(await screen.findByText('Sans batterie : Module 710 Wc · 3 × Onduleur réseau 6 kW')).toBeTruthy()
    expect(screen.getByText('Avec batterie : Module 710 Wc · Onduleur hybride 6 kW')).toBeTruthy()
  })
})

/* Rejeu 31 (4) — « Le devis portera » n'est plus serré dans la colonne droite du pied (à côté de la légende) : il prend
   toute la largeur de la carte, sous les contrôles, au-dessus du pied qui garde le bouton. */
describe('Rejeu 31 (4) — « Le devis portera » en pleine largeur, sous les contrôles', () => {
  it('la zone est un enfant direct de la carte, après la liste des contrôles et avant le pied du bouton', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue({ data: { ...pret, controles: ELECTRIQUES } })
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: { options: [
      { option: 'a', libelle: 'Sans batterie', module: 'Module 710 Wc', onduleur: 'Onduleur réseau 6 kW' },
    ] } })
    const pied = (
      <div className="cdoc-devis" data-testid="pied-devis">
        <ApercuMaterielDevis calepinageId={202} /><button type="button">Générer le devis</button>
      </div>
    )
    render(<MemoryRouter><PretAEnvoyer calepinageId={202} groupes pied={pied} /></MemoryRouter>)
    const zone = (await screen.findByText('Le devis portera :')).closest('[data-zone="apercu-materiel-devis"]')
    const carte = screen.getByTestId('cal-pret-a-envoyer')
    expect(screen.getByTestId('pied-devis').contains(zone)).toBe(false)
    expect(zone.closest('.cdoc-pied')).toBeNull()
    const enfant = zone.closest('.cdoc-apercu-devis')
    expect(enfant.parentElement).toBe(carte)
    const enfants = [...carte.children]
    const ordre = (el) => enfants.indexOf(el)
    expect(ordre(enfant)).toBeGreaterThan(ordre(screen.getByTestId('cal-pret-groupes')))
    expect(ordre(enfant)).toBeLessThan(ordre(carte.querySelector(':scope > .cdoc-pied')))
    expect(within(carte.querySelector(':scope > .cdoc-pied')).getByRole('button', { name: 'Générer le devis' })).toBeTruthy()
  })

  it('hors de la carte (aucun emplacement) : l’aperçu reste où il est monté', async () => {
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: { options: [
      { option: 'a', libelle: 'Sans batterie', module: 'Module 710 Wc', onduleur: 'Onduleur réseau 6 kW' },
    ] } })
    render(<div data-testid="ici"><ApercuMaterielDevis calepinageId={7} /></div>)
    expect(screen.getByTestId('ici').contains(await screen.findByText('Le devis portera :'))).toBe(true)
  })
})

describe('Prêt à envoyer ? sur un devis signé (P95-03)', () => {
  it('les points sont relevés à la signature : ni « à régler », ni « Régler », ni « bloque le devis »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue({ data: { ...pret, controles: ELECTRIQUES, pret: false, nombre_bloquants: 1, nombre_a_regler: 1 } })
    render(
      <MemoryRouter>
        <ContexteDevisSigne.Provider value><PretAEnvoyer calepinageId={958} groupes testIdCompte="compte" /></ContexteDevisSigne.Provider>
      </MemoryRouter>,
    )
    const compte = await screen.findByTestId('compte')
    expect(compte).toHaveTextContent('2 points relevés à la signature, pour information.')
    const carte = screen.getByTestId('cal-pret-a-envoyer')
    expect(carte).not.toHaveTextContent(/à régler|bloque/i)
    expect(within(carte).queryByRole('button', { name: /Régler/ })).toBeNull()
  })
})

describe('Lot 90 (B61) — un point qui ne ferme que l’envoi ne dit pas « bloque le devis »', () => {
  it.each([['ombrage_chiffre', false], ['kwh_declare', false], ['pans_superposes', true], ['verdict_electrique', true]])('%s', async (code, refuseLeDevis) => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([ligne(modeleBloquant, code)]))
    monter({ calepinageId: 9061, groupes: true })
    await waitFor(() => expect(screen.getByTestId('cal-pret-a-envoyer')).toHaveTextContent(refuseLeDevis
      ? 'Ce point bloque le devis : à régler avant de le générer.'
      : 'Ce point bloque l’envoi au client : le devis peut être mis à jour, pas envoyé.'))
  })
})

describe('M3 (lot 69) — « Terre et protections » : le motif à côté de « Régler »', () => {
  it('la ligne dit ce qui manque et qui le fait ; « Régler » vise la case', async () => {
    const terre = { ...ligne(modeleBloquant, 'terre_protections'),
      cible: { etape: 'electrique', onglet: 'decisions-electriques', champ: 'acal154-champ-justification_continuite' } }
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([terre]))
    monter({ calepinageId: 101, filtre: 'electrique', court: true, unSeulPoint: true })
    const li = await screen.findByTestId('cal-pret-ligne-terre_protections')
    expect(li).toHaveTextContent('Aucune prise de terre n’est au devis')
    expect(li).toHaveTextContent('Un approbateur peut déroger.')
  })
})

describe('Lot 69 — une carte de document ne dit pas « Prêt » quand un contrôle bloque', () => {
  const CARTE = {
    cle: 'pose', code: 'plan_pose_pdf', titre: 'Plan de pose', description: 'Pour l’équipe.', vignette: 'pose',
    disponible: true, entree: { format: 'PDF', disponible: true },
  }
  const BLOQUE = {
    ...ligne(modeleBloquant, 'terre_protections'), etat: 'bloquant', libelle: 'Terre et protections',
    cible: { etape: 'electrique', onglet: 'materiel-electrique', champ: '' },
  }
  const Onglet = () => <output data-testid="onglet">{new URLSearchParams(useLocation().search).get('onglet')}</output>
  const monter = (id) => render(
    <MemoryRouter>
      <ColonneDocuments calepinageId={id} cartes={[CARTE]} enCoursDe={() => false} erreursDe={() => []}
        onTelecharger={() => {}} onApercu={() => {}} />
      <Onglet />
    </MemoryRouter>,
  )
  const pastille = () => screen.getByTestId('cal-docs-pastille-pose')

  it('dit le contrôle qui bloque et le geste qui le lève', async () => {
    publierLecturePret(9101, null, [BLOQUE])
    monter(9101)
    expect(pastille().textContent).toBe('À régler avant l’envoi : Terre et protections')
    await userEvent.click(screen.getByTestId('cal-docs-lever'))
    expect(screen.getByTestId('onglet').textContent).toBe('materiel-electrique')
  })

  it('contrôles tous passés : « Prêt », sans geste', () => {
    publierLecturePret(9102, null, [ligne(modeleOk, 'tension_froid')])
    monter(9102)
    expect(pastille().textContent).toBe('Prêt · PDF')
    expect(screen.queryByTestId('cal-docs-lever')).toBeNull()
  })

  it('pose changée : ni « Prêt » ni « Bloqué », les mots du reste de l’écran', () => {
    publierLecturePret(9103, null, [BLOQUE])
    signalerPoseDifferente(9103, true)
    monter(9103)
    expect(pastille().textContent).toBe(`Contrôles : ${LIBELLE_LECTURE_PRET.a_relire}`)
    expect(screen.queryByTestId('cal-docs-lever')).toBeNull()
    signalerPoseDifferente(9103, false)
  })

  // La colonne « Prêt à envoyer ? » et les cartes montées ensemble, comme à l'écran Documents.
  const monterEcran = (id, signe = false) => render(
    <MemoryRouter>
      <ContexteDevisSigne.Provider value={signe}>
        <PretAEnvoyer calepinageId={id} testIdCompte="compte" groupes />
        <ColonneDocuments calepinageId={id} cartes={[CARTE]} enCoursDe={() => false} erreursDe={() => []}
          onTelecharger={() => {}} onApercu={() => {}} />
      </ContexteDevisSigne.Provider>
    </MemoryRouter>,
  )

  it('devis signé : la carte ne dit pas « Bloqué » quand la colonne dit « pour information »', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([BLOQUE]))
    monterEcran(9104, true)
    expect(await screen.findByTestId('compte')).toHaveTextContent('à la signature, pour information')
    expect(pastille().textContent).toBe('Prêt · PDF')
    expect(screen.queryByTestId('cal-docs-lever')).toBeNull()
  })

  it('lecture pas encore arrivée : la carte le dit, ni « Prêt » ni « Bloqué »', () => {
    calepinageApi.calepinages.pretAEnvoyer.mockReturnValue(new Promise(() => {}))
    monterEcran(9105)
    expect(pastille().textContent).toBe(`Contrôles : ${LIBELLE_LECTURE_PRET.en_cours}`)
    expect(screen.queryByTestId('cal-docs-lever')).toBeNull()
  })

  it('lecture en échec : la carte le dit et « Réessayer » relit le contrôle', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockRejectedValueOnce(Object.assign(new Error('500'), { response: { status: 500 } }))
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([BLOQUE]))
    monterEcran(9106)
    const carte = screen.getByTestId('cal-docs-carte')
    expect(await within(carte).findByText(MESSAGE_ECHEC)).toBeTruthy()
    expect(pastille().textContent).toBe('Contrôle non lu')
    await userEvent.click(within(carte).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(pastille().textContent).toBe('À régler avant l’envoi : Terre et protections'))
  })
})

// ACAL1943 — le bouton or de la carte Documents : 52 px de haut (coque) et 24 px de marge de chaque côté (la coque en donne
// 22 ; la feuille Documents, chargée après, l'emporte). Feuilles réelles, dans l'ordre de `index.css`.
describe('ACAL1943 — la marge du bouton de la carte Documents', () => {
  it('dans « .cdoc-devis », le bouton or a 24 px de marge et garde 52 px de haut', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['50-coque-atelier.css', '55-etape-documents.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      const { container } = render(
        <div className="cal-coque"><div className="cdoc-devis"><button type="button" className="cal-bouton-or cal-bouton-or-grand">Générer le devis</button></div></div>,
      )
      const bouton = getComputedStyle(container.querySelector('button'))
      expect([bouton.paddingLeft, bouton.paddingRight, bouton.height]).toEqual(['24px', '24px', '52px'])
    } finally { style.remove() }
  })
})

// Le schéma ne règle rien : « Régler » du ratio panneaux / onduleur mène au choix de l'onduleur.
describe('« Régler » du ratio panneaux / onduleur', () => {
  it('B36 — « Dossier électrique · À compléter » sans champ servi : « Régler » mène à la case du raccordement que le motif cite', () => {
    const verdict = { etape: 'electrique', onglet: 'verdict-electrique', champ: '' }
    const dossier = (code, phrase) => ({ code: 'verdict_electrique', etat: 'a_regler', cible: verdict, points: [{ code, phrase, cible: verdict }] })
    expect(cibleDuReglage(dossier('puissance_souscrite', 'Puissance souscrite non saisie')))
      .toEqual({ etape: 'electrique', onglet: 'raccordement', champ: 'calx244-champ-puissance_souscrite_kva' })
    expect(cibleDuReglage(dossier('regime_phases', 'Phases non saisies')).champ).toBe('calx244-champ-phases')
    // Un motif de chaîne n'a pas de case : la cible servie est gardée.
    expect(cibleDuReglage(dossier('voc_cold_under_vmax', 'Tension trop haute'))).toEqual(verdict)
  })

  it('mène au champ de l’onduleur, pas au schéma', () => {
    expect(cibleDuReglage({ code: 'ratio_dc_ac', etat: 'a_regler', cible: { etape: 'electrique', onglet: 'schema', champ: '' } }))
      .toEqual({ etape: 'electrique', onglet: 'materiel-electrique', champ: 'acal149-champ-onduleur_produit' })
  })
})

describe('Lot 90 — ce que la liste affirme', () => {
  it('B71 — pendant la relecture, la valeur d’avant n’est plus montrée : « en cours de vérification », sans coche', async () => {
    const mesure = (valeur) => servi([{ ...ligne(modeleOk, 'tension_froid'), valeur_texte: valeur }])
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(mesure('612 V, ancien onduleur'))
    const { unmount } = monter({ calepinageId: 9071, filtre: 'electrique', court: true })
    expect(await screen.findByText('612 V, ancien onduleur')).toBeInTheDocument()
    unmount()
    let repondre
    calepinageApi.calepinages.pretAEnvoyer.mockReturnValue(new Promise((ok) => { repondre = ok }))
    monter({ calepinageId: 9071, filtre: 'electrique', court: true })
    const vue = await screen.findByTestId('cal-pret-ligne-tension_froid')
    expect(vue).toHaveTextContent('en cours de vérification')
    expect(vue).not.toHaveTextContent('612 V')
    expect(vue).toHaveAttribute('data-etat', 'info')
    await act(async () => { repondre(mesure('540 V, nouvel onduleur')) })
    expect(await screen.findByText('540 V, nouvel onduleur')).toBeInTheDocument()
  })

  it.each([
    ['ombrage_chiffre', 'Bloque l’envoi'], ['terre_protections', 'Bloque le devis'],
  ])('B72 — la croix rouge de « %s » dit « %s »', async (code, attendu) => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([ligne(modeleBloquant, code)]))
    monter({ calepinageId: `90${code}`, groupes: true })
    expect((await screen.findByRole('group', { name: 'Légende' })).lastChild).toHaveTextContent(attendu)
  })

  it('B73 — surface sans puissance de module : le pied annonce le refus et mène au champ, jamais « n’empêche pas le devis »', async () => {
    const champ = 'Module — puissance (Wc), étape Toit, onglet Champ au sol'
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([ligne(modeleARegler, 'pentes_confirmees')]))
    monter({ calepinageId: 9073, groupes: true })
    expect(await screen.findByText(/n’empêche pas le devis/)).toBeInTheDocument()
    act(() => publierResultat(9073, { suppose: [{ code: 'puissance_module_surface', champ, cible: { onglet: 'champ-sol' } }] }))
    expect(screen.getByText(new RegExp(`À renseigner : ${champ.replace(/[()]/g, '\\$&')}`))).toBeInTheDocument()
    expect(screen.queryByText(/n’empêche pas le devis/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Régler' })).toBeInTheDocument()
  })
})

// La liste « Contrôles » est souvent déjà dépliée sous le pli : « et N autres » doit l'amener à l'écran, pas seulement la « déplier ».
describe('« et N autres »', () => {
  it('ACAL1830 — carte à un seul point : « et 2 autres » sur sa ligne de détail, « Régler » 72 px, légende en bas à gauche', async () => {
    const point = (code) => ({ ...ligne(modeleARegler, code), valeur_texte: 'à confirmer', cible: { etape: 'electrique', onglet: 'cheminement-cables', champ: '' } })
    const { readFileSync } = await import('node:fs')
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
    const style = document.createElement('style')
    style.textContent = lire('53-etape-electrique.css')
    document.head.appendChild(style)
    try {
      calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([point('chutes_tension'), point('ratio_dc_ac'), point('tension_froid')]))
      monter({ calepinageId: 1830, filtre: 'electrique', court: true, unSeulPoint: true })
      const lien = await screen.findByTestId('cal-pret-autres')
      expect(lien).toHaveTextContent('et 2 autres')
      expect(lien.closest('.cel-pret-detail')).toBeTruthy()
      const carte = lien.closest('.cel-pret-carte')
      expect(getComputedStyle(carte).paddingTop).toBe('12px')
      expect(getComputedStyle(within(carte).getByRole('button', { name: 'Régler' })).minWidth).toBe('72px')
      expect(lire('56-coque-responsive.css')).toMatch(/@media \(min-width: 1440px\) \{\s*\.cal-coque \.cel-legende \{ bottom: 28px;/)
    } finally {
      style.remove()
    }
  })

  it('amène la liste à l’écran', async () => {
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue(servi([
      ligne(modeleBloquant, 'terre_protections'), ligne(modeleARegler, 'chutes_tension'), ligne(modeleARegler, 'ratio_dc_ac'),
    ]))
    monter({ calepinageId: 731, filtre: 'electrique', court: true, unSeulPoint: true })
    const lien = await screen.findByTestId('cal-pret-autres')
    const amener = vi.fn()
    screen.getByTestId('cal-pret-bons').scrollIntoView = amener
    fireEvent.click(lien)
    expect(amener).toHaveBeenCalled()
  })
})

// L93 (ACAL1834) — dossier 773 : un PDF préparé en plus de 15 s était abandonné, et « Modèle de page » passait pour l'aperçu.
describe('L93 (ACAL1834) — la première page arrive tard ; la ligne à régler et la pastille de la maquette', () => {
  const CARTE = { cle: 'pose', vignette: 'plan_pose', titre: 'Plan de pose', description: '', source: 'sortie', apercu: 'pdf', disponible: true, entree: { format: 'PDF', disponible: true } }
  it('l’attente se dit, puis la vraie page remplace le modèle, même après une minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let servirPdf
      render(<MemoryRouter><ColonneDocuments calepinageId={9201} cartes={[CARTE]} enCoursDe={() => false} erreursDe={() => []}
        onTelecharger={() => {}} onApercu={() => {}} chargerPdf={() => new Promise((r) => { servirPdf = r })} /></MemoryRouter>)
      expect(screen.getByText('La première page se prépare : elle remplacera ce modèle.')).toBeInTheDocument()
      await act(async () => { await vi.advanceTimersByTimeAsync(60000) })
      expect(screen.getByText('La première page se prépare : elle remplacera ce modèle.')).toBeInTheDocument()
      await act(async () => { servirPdf(new Blob(['%PDF'])) })
      expect(await screen.findByText('Aperçu de la première page')).toBeInTheDocument()
      expect(screen.queryByText(/se prépare/)).toBeNull()
    } finally { vi.useRealTimers() }
  })
  it('pastille d’un point à régler : une ligne de 22 px, le nom entier en info-bulle', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/55-etape-documents.css`, 'utf8')
    document.head.appendChild(style)
    try {
      publierLecturePret(9202, null, [{ code: 'terre_protections', etat: 'bloquant', libelle: 'Terre et protections', cible: { etape: 'electrique', onglet: 'materiel-electrique', champ: '' } }])
      render(<MemoryRouter><ColonneDocuments calepinageId={9202} cartes={[CARTE]} enCoursDe={() => false} erreursDe={() => []} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
      expect(getComputedStyle(screen.getByTestId('cal-docs-pastille-pose')).height).toBe('22px')
      const geste = screen.getByTestId('cal-docs-lever')
      expect([getComputedStyle(geste).whiteSpace, geste.title]).toEqual(['nowrap', 'Régler : Terre et protections'])
    } finally { style.remove() }
  })
  // Rejeux 19 et 20 (e2e) — six points à 69 px faisaient passer la dernière ligne 149 px sous le pied : l'air de la maquette vaut pour trois points au plus.
  it.each([[3, 'oui'], [4, undefined]])('%i points à régler : lignes aérées = %s', (n, attendu) => {
    const controles = Array.from({ length: n }, (_, i) => ({ code: `c${i}`, libelle: `Contrôle ${i}`, etat: 'a_regler', valeur_texte: '', cible: { etape: 'toit', onglet: 'pente', champ: '' } }))
    render(<MemoryRouter><GroupesPretAEnvoyer groupes={[{ cle: 'toit', libelle: 'Toit', controles }]} testIdCompte="compte" onRegler={() => {}} /></MemoryRouter>)
    expect(screen.getByTestId('cal-pret-a-envoyer').dataset.aere).toBe(attendu)
  })
  it('un détail de plus de quatre lignes passe sous le titre ; un court reste à côté du bouton', () => {
    const c = (code, valeur_texte) => ({ code, libelle: code, etat: 'a_regler', valeur_texte, cible: { etape: 'electrique', onglet: 'schema', champ: '' } })
    render(<MemoryRouter><GroupesPretAEnvoyer groupes={[{ cle: 'electrique', libelle: 'Électrique', controles: [c('long', 'mot '.repeat(40)), c('court', 'À recalculer')] }]} testIdCompte="compte" onRegler={() => {}} /></MemoryRouter>)
    expect([screen.getByTestId('cal-pret-ligne-long').dataset.detail, screen.getByTestId('cal-pret-ligne-court').dataset.detail]).toEqual(['dessous', undefined])
  })
  it('vignettes « Plan de pose » et « Schéma » : la seconde chaîne a sa couleur, plus le gris', () => {
    for (const vignette of ['plan_pose', 'schema']) {
      const { container, unmount } = render(<MemoryRouter><ColonneDocuments calepinageId={9203} cartes={[{ ...CARTE, vignette }]} enCoursDe={() => false} erreursDe={() => []} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
      expect(container.querySelector('.cdoc-carte svg [fill="var(--cal-vignette-chaine-2)"]'), vignette).not.toBeNull()
      unmount()
    }
  })
  const monterCartes = (cartes) => render(<MemoryRouter><ColonneDocuments calepinageId={9204} cartes={cartes} enCoursDe={() => false} erreursDe={() => []} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
  it('plan de pose dont les panneaux ne sont que des points : jamais « Prêt », la raison dans l’aperçu', () => {
    const { plan_pose_en_points: enPoints, sorties } = exempleContrat('calepinage', 'calepinage_sorties', 'exemple')
    expect(enPoints).toBe(false)
    monterCartes(cartesGuide([], sorties, { planEnPoints: true }))
    const pastille = screen.getByTestId('cal-docs-pastille-plan_pose')
    expect([pastille.textContent, pastille.dataset.ton]).toEqual(['Panneaux non dessinés · PDF', 'manque'])
    expect(screen.getByTestId('cal-docs-telecharger-plan_pose')).toBeEnabled()
    expect(screen.getByTestId('cal-docs-colonne-apercu')).toHaveTextContent('leurs dimensions ne sont pas enregistrées')
  })
  it('ACAL1726 : l’inventaire du plan de pose pas encore lu, l’aperçu attend le plan de pose, jamais le schéma à sa place', () => {
    const schema = { code: 'plan_cablage', format: 'pdf', disponible: true }
    monterCartes(cartesGuide([schema], undefined, { sortiesEnLecture: true }))
    expect(screen.getByTestId('cal-docs-colonne-apercu').dataset.document).toBe('plan_pose')
    expect(screen.getByTestId('cal-docs-pastille-plan_pose')).toHaveTextContent('Lecture en cours')
    expect(screen.getByTestId('cal-docs-telecharger-plan_pose')).toBeDisabled()
    expect(screen.getByTestId('cal-docs-telecharger-schema')).toBeEnabled()
  })
  it('ACAL1726 : les vignettes ont les deux couleurs de chaîne du plan imprimé (bleu, orange)', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/49-jetons-v2.css`, 'utf8')
    const jetons = [...css.matchAll(/--cal-vignette-chaine-\d: rgb\(([^)]*)\)/g)].map((m) => m[1].split(/[ ,]+/).join(' '))
    expect(jetons.slice(0, 2)).toEqual(['36 130 214', '232 125 33']) // les deux premières du schéma imprimé
  })
  it('N5 : le guillemet fermant ne passe jamais seul à la ligne', () => {
    expect(insecable('Le devis passe en « avec batterie » : à relire')).toBe('Le devis passe en «\u00a0avec batterie\u00a0»\u00a0: à relire')
  })
})
