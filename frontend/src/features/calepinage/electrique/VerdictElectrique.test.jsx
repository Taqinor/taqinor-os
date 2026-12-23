/* CALX249 — le panneau « Verdict électrique » de l'atelier.

   D'OÙ VIENT LA FIXTURE, ET POURQUOI PAS UN CONTRAT COMMITTÉ. Le verdict
   publiable de CALX248 (`{publiable, motifs:[{code, statut, libelle,
   source}]}`) voyage sous la clé `publication` de la réponse de
   `POST calepinages/<pk>/evaluer-electrique/`. AUCUN échantillon de
   `backend/django_core/apps/calepinage/contract_samples/` ne porte
   aujourd'hui cette clé : `calepinage_resultat.json` décrit `GET resultat/`,
   qui ne la publie pas, et le seul `publiable` de `calepinage_simulation.json`
   est `quantiles_publiables` (sans rapport). La fixture ci-dessous est donc
   MINIMALE et DOCUMENTÉE : elle ne recopie aucun chiffre, seulement les
   QUATRE clés d'un motif telles que `services/electrique.py:1434-1450`
   (`_motif_publication`) les construit — et le premier test affirme qu'elle
   n'en porte ni plus ni moins.

   Ce qui est prouvé ici :
     1. l'appel part avec un corps VIDE (ni `layout`, ni `entree_electrique`) :
        c'est la seule forme pour laquelle le serveur renseigne `publication` ;
     2. les QUATRE statuts (`bloquant`, `alerte`, `omis`, `sans_source`)
        rendent quatre apparences DISTINCTES, et `non_verifiable` ne prend
        jamais l'apparence de `ok` ;
     3. un motif `sans_source` est signalé comme empêchant l'édition d'un
        document, et figure dans le « pourquoi » du verdict global ;
     4. AUCUN texte n'est composé côté navigateur : le libellé rendu est
        exactement celui du serveur, caractère pour caractère ;
     5. un verdict ABSENT (`publication: null`) rend la phrase du serveur ou la
        phrase fixe « Aucune évaluation enregistrée. » — jamais « Publiable »,
        jamais un chiffre ;
     6. chaque motif se range dans son domaine, et le bouton du domaine mène à
        l'onglet RESPONSABLE, nommé par le registre `atelier/onglets.js`. */
import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { exempleContrat, fichierContrat } from '../../../test/fixtures/contractSamples'
import { avecJeton } from '../../../test/fixtures/serveurEntreeElectrique'
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: {
    evaluerElectrique: vi.fn(), resultat: vi.fn(), enregistrerEntreeElectrique: vi.fn(),
    // ACAL1300 — l'étape Électrique de la coque (fin de fichier) lit aussi ces routes.
    entreeElectrique: vi.fn(), configurationsOnduleur: vi.fn(), pretAEnvoyer: vi.fn(), explications: vi.fn(),
  } },
}))
// ACAL284 — le droit `calepinage_approuver` (défaut gravé) commande « Passer outre ».
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: vi.fn(() => true) }))
// F3 — le registre des explications est lu UNE fois par page (promesse de module) : un test peut imposer
// le sien sans dépendre de l'ordre des tests ; sinon, le vrai crochet.
const registre = vi.hoisted(() => ({ force: null }))
vi.mock('../commun/useExplications', async (original) => {
  const vrai = await original()
  return { ...vrai, default: () => { const lu = vrai.default(); return registre.force ?? lu } }
})

import calepinageApi from '../../../api/calepinageApi'
import { useHasPermission } from '../../../hooks/useHasPermission'
import { ongletParCle } from '../atelier/onglets'
import VerdictElectrique, { CLE_ONGLET } from './VerdictElectrique'
import EtapeElectrique from './EtapeElectrique'
import OutilsOnduleur from './OutilsOnduleur'
import { ContexteCoque } from '../atelier/coque/contexteCoque'
import { sousTitrePose } from '../atelier/coque/projet'
import { ecouterResultat } from '../atelier/simulationFraiche'
import { creerCoucheElectrique } from '@roofpro/electrique3d'
import {
  DOMAINE_AUTRE, DOMAINES, LIBELLE_CODE_INCONNU, domaineDuMotif, grouperMotifs, libelleCode, libelleStatut, motifsRefusants,
  statutAbstention, statutRefuse, tonStatut,
} from './VerdictElectrique.helpers'
import LIBELLES_CODES from './libellesCodesVerdict.json'
import { pointsServis } from '../commun/PretAEnvoyer.helpers'

// L'exemple du contrat sert `empreinte` : chaque carte la renvoie dans `If-Match` (lot 69).
const JETON_LU = exempleContrat('calepinage', 'calepinage_entree_electrique').empreinte

const TERRE_SERVIE = 'prise de terre non fournie au marché : la justification de continuité de la terre existante reste à cocher'

/* D-ACAL-177 : tous les panneaux de l'atelier vivent dans UN module (un seul chunk en production). Sous vitest, sa
   première transformation (une soixantaine de panneaux) dépasse le délai d'un `findBy` : on la paie ici, une fois. */
await import('../atelier/panneauxAtelier')

/** Un motif, dans la forme EXACTE de `_motif_publication` — quatre clés. */
const motif = (code, statut, libelle, source = '') => ({
  code, statut, libelle, source,
})

const MOTIFS = [
  motif('FICHE_INCOMPLETE', 'bloquant',
    'onduleur : fiche technique absente du stock',
    'fiche technique du matériel retenu'),
  motif('CH_VOC_FROID_AU_DESSUS_V_MAX', 'alerte',
    'pan « Sud », chaîne CH1 : Voc à froid au-dessus de V_max',
    'fiche onduleur'),
  motif('NORME_NON_APPLICABLE', 'omis',
    "aucune norme électrique n'est applicable : sections, chutes de tension "
    + 'et check-list de terre sont OMISES',
    'services/norme.py::norme_applicable'),
  motif('elevation_tension', 'sans_source',
    "élévation de tension publiée sans la limite qui la juge"),
  motif('regime_phases', 'non_verifiable',
    'régime du branchement non saisi : aucun contrôle prononcé'),
  motif('chute_cumulee_dc', 'alerte',
    'chute cumulée DC au-dessus de la cible', 'NF C 15-100'),
  motif('TERRE_OMISE', 'omis',
    'liaison équipotentielle : aucune section saisie'),
  motif('SIGNE_DU_FUTUR', 'alerte',
    'un motif dont cet écran ne connaît pas encore le domaine', 'ailleurs'),
]

/** Réponse de `evaluer-electrique` : l'évaluation, plus la clé CALX248. */
const REPONSE = {
  verdict: 'conforme',
  publiable: false,
  bloquants: [],
  alertes: [],
  manquantes: [],
  publication: { publiable: false, motifs: MOTIFS },
}

const servir = (data) => {
  calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data })
}

const rendre = () => render(
  <MemoryRouter><VerdictElectrique calepinageId={12} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('VerdictElectrique (CALX249)', () => {
  it('la fixture porte EXACTEMENT les quatre clés d’un motif serveur', () => {
    for (const entree of MOTIFS) {
      expect(Object.keys(entree).sort())
        .toEqual(['code', 'libelle', 'source', 'statut'])
    }
  })

  it('appelle evaluer-electrique avec un corps VIDE (rien « à chaud »)', async () => {
    servir(REPONSE)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledTimes(1)
    const [idAppele, corps] = calepinageApi.calepinages
      .evaluerElectrique.mock.calls.at(-1)
    expect(idAppele).toBe(12)
    expect(corps).toEqual({})
    expect(corps).not.toHaveProperty('layout')
    expect(corps).not.toHaveProperty('entree_electrique')
  })

  it('rend QUATRE apparences distinctes pour les quatre statuts', async () => {
    servir(REPONSE)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    const apparences = [
      screen.getByTestId('calx249-statut-FICHE_INCOMPLETE').className,
      screen.getByTestId('calx249-statut-CH_VOC_FROID_AU_DESSUS_V_MAX').className,
      screen.getByTestId('calx249-statut-NORME_NON_APPLICABLE').className,
      screen.getByTestId('calx249-statut-elevation_tension').className,
    ]
    expect(new Set(apparences).size).toBe(4)
  })

  it('n’affiche JAMAIS une abstention avec l’apparence d’un « ok »', async () => {
    servir(REPONSE)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    const vert = tonStatut('ok')
    for (const statut of ['non_verifiable', 'omis', 'sans_source', 'bloquant',
      'alerte', 'statut-que-personne-ne-connait']) {
      expect(tonStatut(statut)).not.toBe(vert)
    }
    expect(screen.getByTestId('calx249-statut-regime_phases').className)
      .not.toBe(screen.getByTestId('calx249-statut-FICHE_INCOMPLETE').className)
  })

  it('signale un motif SANS SOURCE comme empêchant l’édition d’un document',
    async () => {
      servir(REPONSE)

      rendre()

      await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
      expect(screen.getByTestId('calx249-refuse-elevation_tension').textContent)
        .toContain('Empêche')
      // Il figure aussi dans le POURQUOI du verdict global…
      expect(screen.getByTestId('calx249-empeche-elevation_tension')).toBeTruthy()
      // …et une simple ALERTE, elle, n'empêche rien.
      expect(screen.queryByTestId('calx249-refuse-chute_cumulee_dc')).toBeNull()
      expect(screen.queryByTestId('calx249-empeche-chute_cumulee_dc')).toBeNull()
      expect(statutRefuse('sans_source')).toBe(true)
      expect(statutRefuse('bloquant')).toBe(true)
      expect(statutRefuse('omis')).toBe(false)
      expect(statutRefuse('non_verifiable')).toBe(false)
    })

  it('recopie le libellé du serveur MOT POUR MOT (rien n’est composé ici)',
    async () => {
      servir(REPONSE)

      rendre()

      await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
      for (const entree of MOTIFS) {
        expect(screen.getByTestId(`calx249-libelle-${entree.code}`).textContent)
          .toBe(entree.libelle)
      }
      // Une source vide ne devient jamais un texte fabriqué à sa place.
      expect(screen.queryByTestId('calx249-source-elevation_tension')).toBeNull()
      expect(screen.getByTestId('calx249-source-chute_cumulee_dc').textContent)
        .toBe('NF C 15-100')
    })

  it('affiche « Non publiable » et NOMME ce qui l’empêche', async () => {
    servir(REPONSE)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByTestId('calx249-publiable').textContent)
      .toBe('Non publiable')
    expect(screen.getByTestId('calx249-pourquoi-non')).toBeTruthy()
    expect(screen.queryByTestId('calx249-pourquoi-oui')).toBeNull()
    expect(motifsRefusants(MOTIFS).map((m) => m.code))
      .toEqual(['FICHE_INCOMPLETE', 'elevation_tension'])
    expect(screen
      .getByTestId('calx249-empeche-libelle-FICHE_INCOMPLETE').textContent)
      .toBe('onduleur : fiche technique absente du stock')
  })

  it('un dossier TOUT OMIS mais motivé se lit « Publiable »', async () => {
    servir({
      ...REPONSE,
      publication: {
        publiable: true,
        motifs: [MOTIFS[2], MOTIFS[6]],
      },
    })

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByTestId('calx249-publiable').textContent).toBe('Publiable')
    expect(screen.getByTestId('calx249-pourquoi-oui')).toBeTruthy()
    expect(screen.queryByTestId('calx249-pourquoi-non')).toBeNull()
  })

  it('ACAL613 — à compléter : titre et phrase du serveur, ton ambre, lignes gardées', async () => {
    const donnees = exempleContrat('calepinage', 'calepinage_evaluation_electrique', 'exemple_a_completer')
    servir(donnees)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    const badge = screen.getByTestId('calx249-publiable')
    expect(badge.textContent).toBe(donnees.publication.titre)
    expect(badge.className).toContain('text-warning')
    expect(badge.className).not.toContain('text-success')
    expect(screen.getByTestId('calx249-pourquoi-oui').textContent).toBe(donnees.publication.phrase)
    expect(screen.queryByText('Publiable')).toBeNull()
    expect(screen.getByTestId('calx249-statut-FICHE_INCOMPLETE')).toBeTruthy()
  })

  it('ACAL1937 — le rail dit 3 : le titre, le badge et le résumé de l’affectation disent 3, jamais le compte des motifs', async () => {
    const donnees = structuredClone(exempleContrat('calepinage', 'calepinage_evaluation_electrique', 'exemple_a_completer'))
    donnees.publication.points = 3
    donnees.publication.titre = 'À compléter : 3 points'
    donnees.publication.phrase = 'Aucun motif bloquant ; 3 points restent à compléter : x'
    servir(donnees)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByTestId('calx249-publiable').textContent).toBe('À compléter : 3 points')
    expect(screen.getByTestId('calx249-pourquoi-oui').textContent).toContain('3 points restent')
    // Le même nombre servi nourrit le résumé de l'Affectation (etatVerdict.js::etatAffiche).
    const { etatAffiche } = await import('./etatVerdict')
    expect(etatAffiche({ etat: 'pret', points: 0 }, donnees.publication).libelle).toBe('À compléter : 3 points')
  })

  it('ACAL1937 — bloquant : le badge porte l’unité « points du dossier », pas le titre nu du serveur', async () => {
    const donnees = structuredClone(exempleContrat('calepinage', 'calepinage_evaluation_electrique', 'exemple_a_completer'))
    donnees.publication.etat = 'bloquant'
    donnees.publication.publiable = false
    donnees.publication.points = 3
    donnees.publication.titre = 'Bloquant : 3'
    servir(donnees)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByTestId('calx249-publiable').textContent).toBe('Bloquant : 3 points du dossier')
  })

  it('ACAL613 — prêt garde le vert avec le titre du serveur', async () => {
    const donnees = exempleContrat('calepinage', 'calepinage_evaluation_electrique', 'exemple')
    servir(donnees)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    const badge = screen.getByTestId('calx249-publiable')
    expect(badge.textContent).toBe(donnees.publication.titre)
    expect(badge.className).toContain('text-success')
  })

  it('un verdict ABSENT ne devient jamais un « OK » supposé', async () => {
    servir({
      verdict: 'indetermine',
      publiable: false,
      bloquants: [],
      alertes: [],
      manquantes: ['onduleur : aucun produit désigné'],
      publication: null,
    })

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByTestId('calx249-sans-verdict').textContent)
      .toContain('Aucune évaluation enregistrée')
    expect(screen.getByTestId('calx249-manquantes').textContent)
      .toContain('onduleur : aucun produit désigné')
    expect(screen.queryByTestId('calx249-publiable')).toBeNull()
    expect(screen.queryByTestId('calx249-global')).toBeNull()
  })

  it('range chaque motif dans SON domaine, l’inconnu compris', () => {
    expect(domaineDuMotif('FICHE_INCOMPLETE').cle).toBe('fiches')
    expect(domaineDuMotif('CH_PARTITION_NON_EGALE').cle).toBe('chaines')
    expect(domaineDuMotif('AFFECTATION_REFUSEE').cle).toBe('chaines')
    expect(domaineDuMotif('NORME_NON_APPLICABLE').cle).toBe('norme')
    expect(domaineDuMotif('RACCORDEMENT_REFUSE').cle).toBe('raccordement')
    expect(domaineDuMotif('desequilibre_phases').cle).toBe('raccordement')
    expect(domaineDuMotif('TRONCON_NON_CALCULABLE').cle).toBe('troncons')
    expect(domaineDuMotif('TERRE_JUSTIFICATION_MANQUANTE').cle).toBe('terre')
    expect(domaineDuMotif('SIGNE_DU_FUTUR')).toBe(DOMAINE_AUTRE)
    expect(domaineDuMotif(undefined)).toBe(DOMAINE_AUTRE)

    const groupes = grouperMotifs(MOTIFS)
    expect(groupes.map((g) => g.domaine.cle))
      .toEqual(['fiches', 'chaines', 'norme', 'raccordement', 'troncons',
        'terre', 'autre'])
    expect(grouperMotifs(null)).toEqual([])
  })

  it('le bouton du domaine mène à l’onglet responsable, NOMMÉ par le registre',
    async () => {
      servir(REPONSE)

      rendre()

      await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
      const lien = screen.getByTestId('calx249-aller-raccordement')
      const onglet = ongletParCle('raccordement')
      expect(lien.textContent).toBe(onglet.libelle)
      expect(lien.getAttribute('href'))
        .toBe('/calepinage/12?onglet=raccordement')
      expect(screen.getByTestId('calx249-aller-troncons').getAttribute('href'))
        .toBe('/calepinage/12?onglet=cheminement-cables')
      // La norme est un réglage SOCIÉTÉ : aucun onglet n'en répond, donc
      // aucun bouton — plutôt que d'en proposer un qui mènerait ailleurs.
      expect(screen.getByTestId('calx249-domaine-norme')).toBeTruthy()
      expect(screen.queryByTestId('calx249-aller-norme')).toBeNull()
      expect(screen.queryByTestId('calx249-aller-autre')).toBeNull()
    })

  it('chaque onglet responsable déclaré EXISTE dans le registre', () => {
    for (const domaine of DOMAINES) {
      if (domaine.onglet === null) continue
      expect(ongletParCle(domaine.onglet)).not.toBeNull()
    }
    expect(ongletParCle(CLE_ONGLET)).not.toBeNull()
  })

  it('nomme un statut inconnu plutôt que de le taire', () => {
    expect(libelleStatut('bloquant')).toBe('Bloquant')
    expect(libelleStatut('lunaire')).toBe('statut « lunaire »')
    // ACAL879 — un contrôle non évalué se lit pareil ici et dans Raccordement : « Non calculé ».
    expect(libelleStatut('non_verifiable')).toBe(libelleStatut('omis'))
    expect(libelleStatut('non_verifiable')).toBe('Non calculé')
  })

  it('R3-09 — jamais un code brut : intitulé de métier, repli lisible pour un code inconnu', async () => {
    servir(REPONSE)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getByTestId('calx249-code-NORME_NON_APPLICABLE').textContent).toBe(libelleCode('NORME_NON_APPLICABLE'))
    expect(libelleCode('NORME_NON_APPLICABLE')).toBe('Norme électrique non applicable')
    expect(screen.getByTestId('calx249-code-SIGNE_DU_FUTUR').textContent).toBe(LIBELLE_CODE_INCONNU)
    for (const entree of MOTIFS) {
      const rendu = screen.getByTestId(`calx249-code-${entree.code}`).textContent
      expect(rendu, entree.code).not.toBe(entree.code)
      expect(rendu).not.toMatch(/^[A-Za-z_]+$/)
    }
    // chaque intitulé de la table est une vraie phrase, jamais le code recopié.
    for (const [code, intitule] of Object.entries(LIBELLES_CODES)) {
      expect(intitule, code).not.toBe(code)
      expect(intitule, code).toMatch(/\s/)
    }
  })

  it('R64 — le contrôle des phases porte UN seul nom : celui de l’écran Raccordement, où le point se règle', () => {
    const servi = exempleContrat('calepinage', 'calepinage_raccordement', 'exemple').verdicts
      .find((v) => v.code === 'desequilibre_phases')
    expect(libelleCode('desequilibre_phases')).toBe(servi.libelle)
    expect(libelleCode('desequilibre_phases')).toBe('Déséquilibre entre les phases')
    expect(Object.values(LIBELLES_CODES)).not.toContain('Équilibrage entre les phases')
  })

  it('R3-09 — « Aucune provenance » masqué pour une abstention, gardé pour un motif qui a jugé', async () => {
    servir(REPONSE)

    rendre()

    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(statutAbstention('omis')).toBe(true)
    expect(statutAbstention('non_verifiable')).toBe(true)
    expect(statutAbstention('bloquant')).toBe(false)
    expect(screen.queryByTestId('calx249-sans-source-regime_phases')).toBeNull()
    expect(screen.queryByTestId('calx249-sans-source-TERRE_OMISE')).toBeNull()
    expect(screen.getByTestId('calx249-sans-source-elevation_tension')).toHaveTextContent('Aucune provenance')
  })
})

/* ACAL284 — dérogations : réponse = exemple du contrat calepinage_resultat
   (jamais retapée), augmentée d'une alerte non bloquante et de son fil. */
describe('ACAL284 — dérogations posées et geste « Passer outre »', () => {
  const ALERTE = {
    code: 'ratio_dc_ac', libelle: 'Ratio DC/AC au-dessus du seuil société', conforme: false,
    bloquant: false, source: 'fiche', detail: '', temperature_c: null, temperature_source: null,
    temperature_mention: '',
  }
  const resultatAvec = ({ derogations = [], ecarts = [] } = {}) => {
    const r = exempleContrat('calepinage', 'calepinage_resultat')
    r.electrique = { ...r.electrique, verdicts: [...(r.electrique?.verdicts || []), ALERTE] }
    r.derogations = derogations
    r.ecarts_longueur = ecarts
    return { data: r }
  }
  const DEROGATION = {
    code: 'ratio_dc_ac', libelle: ALERTE.libelle, auteur: 'Utilisateur d’essai',
    horodatage: '2026-10-12T09:30:00+01:00', motif: 'Surdimensionnement voulu (est-ouest).', texte: '',
  }
  const monter = (props = {}) => {
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication: null, manquantes: [] } })
    return render(<MemoryRouter><VerdictElectrique calepinageId={7} {...props} /></MemoryRouter>)
  }

  it('lecture seule (lot 69) : l’alerte se lit, « Passer outre » est fermé', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(resultatAvec())
    monter({ lectureSeule: true })
    expect(await screen.findByTestId('acal284-passer-outre-ratio_dc_ac')).toBeDisabled()
  })

  it('affiche la dérogation posée à côté de son alerte, et une orpheline dans « Dérogations enregistrées »', async () => {
    const orpheline = { ...DEROGATION, code: 'code_disparu', libelle: 'Contrôle retiré' }
    calepinageApi.calepinages.resultat.mockResolvedValue(resultatAvec({ derogations: [DEROGATION, orpheline] }))
    monter()
    expect(await screen.findByTestId('acal284-derogation-ratio_dc_ac'))
      .toHaveTextContent('Passée outre par Utilisateur d’essai')
    expect(screen.getByTestId('acal284-derogation-ratio_dc_ac')).toHaveTextContent('Surdimensionnement voulu')
    expect(screen.getByTestId('acal284-derogations-enregistrees')).toHaveTextContent('Contrôle retiré')
  })

  it('le geste Passer outre envoie {code, motif} et refuse un motif vide', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(resultatAvec())
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    monter()
    fireEvent.click(await screen.findByTestId('acal284-passer-outre-ratio_dc_ac'))
    const confirmer = screen.getByTestId('acal284-confirmer-ratio_dc_ac')
    expect(confirmer).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Motif de la dérogation/), { target: { value: 'Voulu.' } })
    expect(confirmer).not.toBeDisabled()
    fireEvent.click(confirmer)
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
      .toHaveBeenCalledWith(7, { derogations: [{ code: 'ratio_dc_ac', motif: 'Voulu.' }] }))
  })

  it('un 400 / 403 serveur est affiché tel quel', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(resultatAvec())
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({ response: { status: 400, data: {
      'derogations.0.motif': ['Le motif d’une dérogation est obligatoire.'],
      error: { code: 'validation_error', message: 'x', fields: {}, request_id: 'r' } } } })
    monter()
    fireEvent.click(await screen.findByTestId('acal284-passer-outre-ratio_dc_ac'))
    fireEvent.change(screen.getByLabelText(/Motif de la dérogation/), { target: { value: ' ok ' } })
    fireEvent.click(screen.getByTestId('acal284-confirmer-ratio_dc_ac'))
    expect(await screen.findByTestId('acal284-refus-ratio_dc_ac'))
      .toHaveTextContent('Le motif d’une dérogation est obligatoire.')
  })

  it('sans calepinage_approuver aucun bouton Passer outre', async () => {
    useHasPermission.mockReturnValue(false)
    calepinageApi.calepinages.resultat.mockResolvedValue(resultatAvec())
    monter()
    expect(await screen.findByText('Dérogation réservée aux approbateurs')).toBeInTheDocument()
    expect(screen.queryByTestId('acal284-passer-outre-ratio_dc_ac')).toBeNull()
    useHasPermission.mockReturnValue(true)
  })

  it('20/12 — écart de longueur entre pans différents : la plus longue chaîne, en modules, jamais « null » ni « m »', async () => {
    const ecart = { longueur: null, longueur_dossier: 13, ecart: -3, par_pan: { A: 8, B: 10 } }
    calepinageApi.calepinages.resultat.mockResolvedValue(resultatAvec({ ecarts: [ecart] }))
    monter()
    const ligne = await screen.findByTestId('acal284-ecarts-longueur')
    expect(ligne).toHaveTextContent('Longueur de chaîne 10 modules — dossier 13 modules (écart -3 modules)')
    expect(ligne.textContent).not.toMatch(/null| m\b/)
  })

  it('ACAL874 — chaque alerte non bloquante porte un « ? » qui cite son motif servi ; sans alerte, aucun « ? » d’alerte', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const entrees = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    registre.force = entrees
    onTestFinished(() => { registre.force = null })

    // Sans alerte ajoutée : l'exemple servi n'a aucune alerte non bloquante, rien n'est ajouté.
    const sans = resultatAvec()
    sans.data.electrique.verdicts = sans.data.electrique.verdicts.filter((v) => v.code !== ALERTE.code)
    calepinageApi.calepinages.resultat.mockResolvedValue(sans)
    const { unmount } = monter()
    await screen.findByTestId('calx249-panneau')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await act(async () => {})
    expect(document.querySelector('[data-grandeur="electrique.alerte_non_bloquante"]')).toBeNull()
    unmount()

    // Avec une alerte servie : son « ? » dit le motif servi (`detail`), pas une phrase écrite en dur.
    const detail = 'ratio de 1,45 pour un seuil de 1,30 fixé dans la fiche société'
    const avec = resultatAvec()
    avec.data.electrique.verdicts = avec.data.electrique.verdicts.map(
      (v) => (v.code === ALERTE.code ? { ...v, detail } : v))
    calepinageApi.calepinages.resultat.mockResolvedValue(avec)
    monter()
    const ligne = await screen.findByTestId('acal284-alerte-ratio_dc_ac')
    const bouton = ligne.querySelector('[data-grandeur="electrique.alerte_non_bloquante"]')
    expect(bouton).not.toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByText(new RegExp(detail))).toBeInTheDocument()
  })
})

/* ACAL712 — la carte « chaîne touchée par l'ombre » (niveau expert). */
describe('ACAL712 — carte chaîne touchée par l’ombre', () => {
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  afterEach(() => { try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })
  const servirCascade = (cascade) => {
    const r = exempleContrat('calepinage', 'calepinage_resultat')
    r.cascade = cascade
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: r })
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication: null, manquantes: [] } })
    return render(<MemoryRouter><VerdictElectrique calepinageId={7} /></MemoryRouter>)
  }
  const ombrage = () => structuredClone(
    exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple_ombrage_chaines').cascade)

  it('une carte pour la chaîne 1 du pan P1, aucune pour P2 ; parades sans chiffre ; lien Affectation', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    servirCascade(ombrage())
    const carte = await screen.findByTestId('acal712-carte-P1-1')
    expect(screen.getAllByTestId(/^acal712-carte-/)).toHaveLength(1)
    expect(screen.queryByTestId('acal712-carte-P2-1')).toBeNull()
    expect(carte).toHaveTextContent('Chaîne 1 touchée par l\'ombre')
    expect(carte).toHaveTextContent('1 module sous le seuil de votre société ; le module le plus ombré reçoit 50 % du soleil ; perte de la chaîne entre 33,3 % et 50 %')
    expect(carte).toHaveTextContent('Hypothèse de lecture, non mesurée')
    const parades = screen.getByTestId('acal712-parades')
    expect(parades).toHaveTextContent('mettre ces modules sur une chaîne à part')
    expect(parades).toHaveTextContent('poser un optimiseur sur ces modules')
    expect(parades).toHaveTextContent('déplacer ou retirer ces modules')
    expect(parades.textContent).not.toMatch(/%|\d/)
    expect(screen.getByTestId('acal712-modifier')).toHaveAttribute('href', '/calepinage/7?onglet=affectation')
  })

  // Lot 69 (ACAL1296 b) — le seuil vient du dossier : la carte le dit avec les mots de l'étape Panneaux, lus de la même
  // source publiée par le script (`data-ombre-origine`, `lireOrigineSeuil`), jamais « de votre société » en dur.
  it('seuil réglé pour ce dossier : « sous le seuil de ce dossier »', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    const zone = document.createElement('div')
    zone.id = 'rp9-solar-access'
    zone.dataset.ombreOrigine = 'dossier'
    document.body.appendChild(zone)
    onTestFinished(() => zone.remove())
    servirCascade(ombrage())
    const carte = await screen.findByTestId('acal712-carte-P1-1')
    expect(carte).toHaveTextContent('1 module sous le seuil de ce dossier ; le module le plus ombré reçoit 50 % du soleil')
    expect(carte).not.toHaveTextContent('votre société')
  })

  it('ACAL619 — « Tension par temps froid » : une ligne par chaîne, les nombres servis, mots pour l’état', async () => {
    const chaines = exempleContrat('calepinage', 'calepinage_evaluation_electrique').chaines
    servir({ ...REPONSE, chaines })

    rendre()

    const ligne = await screen.findByTestId('acal619-ligne-1')
    expect(ligne).toHaveTextContent('642 V / 1 000 V — dans la limite')
    expect(ligne).toHaveTextContent('432 V / 200 V — dans la limite')
    expect(ligne).toHaveTextContent('-5 °C')
    expect(screen.getByTestId('acal619-ligne-2')).toHaveTextContent('535 V')
  })

  it('ACAL1544 — 4.18 s’écrit « 4,18 °C » et 18.59 « 18,59 A », une fiche par chaîne', async () => {
    const [une] = exempleContrat('calepinage', 'calepinage_evaluation_electrique').chaines
    servir({ ...REPONSE, chaines: [{ ...une, temperature_froide_c: 4.18, isc_a: 18.59 }] })

    rendre()

    const ligne = await screen.findByTestId('acal619-ligne-1')
    expect(ligne).toHaveTextContent('4,18 °C')
    expect(ligne).toHaveTextContent('18,59 A')
    expect(ligne.textContent).not.toMatch(/4\.18|18\.59/)
    expect(ligne.closest('table')).toBeNull()
  })

  it('ACAL619 — une chaîne indéterminée : « tension non calculable », jamais un nombre', async () => {
    const chaines = [{ ...exempleContrat('calepinage', 'calepinage_evaluation_electrique').chaines[0], voc_froid_v: null, vmp_chaud_v: null, indetermine: ['fiche module : Voc absent'] }]
    servir({ ...REPONSE, chaines })

    rendre()

    const ligne = await screen.findByTestId('acal619-ligne-1')
    expect(ligne).toHaveTextContent('tension non calculable : fiche module : Voc absent')
  })

  it('ACAL685 — « Boucles de câblage » : la ligne de l’échantillon, puis limite null, puis surface null', async () => {
    const boucle = exempleContrat('calepinage', 'calepinage_evaluation_electrique').boucles_dc[0]
    servir({ ...REPONSE, boucles_dc: [boucle] })
    rendre()
    const ligne = await screen.findByTestId('acal685-ligne-1')
    expect(ligne).toHaveTextContent('Chaîne 1 : boucle de 4,5 m², limite de 3 m² fixée par la société — au-dessus')
    expect(ligne).not.toHaveTextContent('limite de 4,5')
    cleanup()

    servir({ ...REPONSE, boucles_dc: [{ ...boucle, limite_m2: null, limite_source: null, depasse: null, indetermine: ['limite non saisie : réglage boucle_dc_max_m2'] }] })
    rendre()
    const sansLimite = await screen.findByTestId('acal685-ligne-1')
    expect(sansLimite).toHaveTextContent('boucle de 4,5 m², limite non saisie')
    expect(sansLimite).toHaveTextContent('réglage boucle_dc_max_m2')
    expect(sansLimite).not.toHaveTextContent('au-dessus')
    cleanup()

    servir({ ...REPONSE, boucles_dc: [{ ...boucle, surface_m2: null, depasse: null, indetermine: ['point de collecte non saisi'] }] })
    rendre()
    expect(await screen.findByTestId('acal685-ligne-1')).toHaveTextContent('Chaîne 1 : surface non calculable : point de collecte non saisi')
    cleanup()

    servir({ ...REPONSE, boucles_dc: [] })
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalled())
    expect(screen.queryByTestId('acal685-boucles')).toBeNull()
  })

  it('lot 21 — modules ombrés déjà équipés, ou aucun module ombré servi : aucune carte', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    const equipee = ombrage()
    const chaine = equipee.etapes[0].entree.chaines[0]
    chaine.modules_equipes = chaine.modules_ombres.map((m) => m.module)
    servirCascade(equipee)
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    expect(screen.queryByTestId('acal712-cartes')).toBeNull()
    cleanup()
    const sansOmbre = ombrage()
    sansOmbre.etapes[0].entree.chaines[0].modules_ombres = []
    servirCascade(sansOmbre)
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    expect(screen.queryByTestId('acal712-cartes')).toBeNull()
  })

  it('rien sans chaîne touchée, sans cascade, ou en guidé', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    const sansEcart = ombrage()
    sansEcart.etapes[0].entree.chaines[0].ecart_bornes_pct = 0
    servirCascade(sansEcart)
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    expect(screen.queryByTestId('acal712-cartes')).toBeNull()
    cleanup()
    servirCascade(null)
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    expect(screen.queryByTestId('acal712-cartes')).toBeNull()
    cleanup()
    localStorage.removeItem(CLE_EXPERT)
    servirCascade(ombrage())
    await waitFor(() => expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalled())
    expect(screen.queryByTestId('acal712-cartes')).toBeNull()
  })
})

/* ── ACAL1299 / ACAL1300 — l'étape Électrique de la coque (maquette `Electrique.dc.html`) ──────────── */
describe('EtapeElectrique — étape guidée de la coque (maquette Électrique)', () => {
  const resultat = () => structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
  const entree = () => structuredClone(exempleContrat('calepinage', 'calepinage_entree_electrique'))
  const configs = () => structuredClone(exempleContrat('calepinage', 'calepinage_configurations_onduleur'))
  const pret = (controles) => {
    const p = structuredClone(exempleContrat('calepinage', 'calepinage_pret_a_envoyer'))
    if (controles) p.controles = controles
    return p
  }
  const servirEtape = ({ r = resultat(), e = entree(), c = configs(), p = pret() } = {}) => {
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: r })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: e })
    calepinageApi.calepinages.configurationsOnduleur.mockResolvedValue({ data: c })
    calepinageApi.calepinages.pretAEnvoyer.mockResolvedValue({ data: p })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
  }
  function TemoinUrl() {
    return <p data-testid="temoin-url">{useLocation().search}</p>
  }
  const rendreEtape = ({ builderApi = null, id = 7, contexte = undefined, ...atelier } = {}) => {
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    const coque = { noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }
    const arbre = (api) => (
      <MemoryRouter initialEntries={[`/calepinage/${id}?onglet=verdict-electrique`]}>
        <Routes>
          <Route path="/calepinage/:id" element={(
            <ContexteCoque.Provider value={coque}>
              <EtapeElectrique calepinageId={id} builderApi={api} contexte={contexte} ouvert="verdict-electrique" {...atelier}
                action={{ libelle: 'Voir les résultats', onClick: () => {} }} />
              <TemoinUrl />
            </ContexteCoque.Provider>
          )} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(arbre(builderApi))
    // Le constructeur de toit peut être prêt APRÈS l'arrivée des lignes : le test le fournit plus tard.
    surCarte.fournirConstructeur = (api) => rerender(arbre(api))
    return surCarte
  }
  afterEach(() => { document.body.innerHTML = '' })

  it.each([
    ['devis accepté', { raison_lecture_seule: 'Le devis lié est accepté.', permissions: { peut_modifier: true } },
      ['Le devis lié est accepté.', 'utilisez « Réviser (nouvelle version) »'], null],
    ['compte sans droit', { raison_lecture_seule: '', permissions: { peut_modifier: false } },
      ['seul un compte qui gère les calepinages', 'Demandez la modification'], 'Réviser'],
    ['variante ouverte', { raison_lecture_seule: '', permissions: { peut_modifier: true }, variante: { id: 3 } },
      ['Vous êtes sur une variante', 'depuis le calepinage principal'], 'Réviser'],
  ])('lecture seule (lot 69), %s : l’étape dit une fois pourquoi et quoi faire', async (_cas, contexte, phrases, absente) => {
    servirEtape()
    rendreEtape({ contexte, lectureSeule: true })
    const avis = screen.getByTestId('cal-elec-lecture-seule')
    phrases.forEach((phrase) => expect(avis).toHaveTextContent(phrase))
    if (absente) expect(avis).not.toHaveTextContent(absente)
    await screen.findByTestId('cal-pret-a-envoyer')
  })

  it('étape modifiable : aucun avis de lecture seule', async () => {
    servirEtape()
    rendreEtape()
    await screen.findByTestId('cal-pret-a-envoyer')
    expect(screen.queryByTestId('cal-elec-lecture-seule')).toBeNull()
  })

  it('panneau dans l’ordre : onduleur, « Comparer avec N », « Prêt à envoyer ? » court, Schéma — Voir ; aucune clé technique', async () => {
    servirEtape()
    rendreEtape()
    const ecran = screen.getByTestId('cal-etape-electrique-ecran')
    // Le nom désigné et la ligne SERVIE de la configuration retenue (6 kW, 2 entrées) + panneaux du chaînage servi.
    await waitFor(() => expect(screen.getByTestId('cal-elec-onduleur')).toHaveTextContent('Onduleur hybride 10 kW (exemple)'))
    await waitFor(() => expect(screen.getByTestId('cal-elec-onduleur')).toHaveTextContent('6 kW · 2 entrées · proposé pour 12 panneaux'))
    // N = configurations servies autres que la retenue (2 dans l'échantillon).
    expect(screen.getByRole('button', { name: 'Comparer avec 2 autres onduleurs' })).toBeTruthy()
    const liste = await screen.findByTestId('cal-pret-a-envoyer')
    // Filtre « electrique » : les contrôles des autres étapes n'y sont pas.
    expect(await within(liste).findByTestId('cal-pret-ligne-tension_froid')).toHaveTextContent('Tension des chaînes par grand froid')
    expect(within(liste).queryByTestId('cal-pret-ligne-visite_validee')).toBeNull()
    expect(within(liste).queryByTestId('cal-pret-ligne-simulation_fraiche')).toBeNull()
    expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('Prêt à envoyer')
    const blocs = [...ecran.children].map((n) => n.getAttribute('data-testid'))
    // ACAL1830 : la carte « Prêt à envoyer ? » est EN TÊTE du panneau (maquette v2), puis l'onduleur, puis le Schéma.
    expect(blocs.indexOf('cal-pret-a-envoyer')).toBeLessThan(blocs.indexOf('cal-elec-onduleur'))
    expect(blocs.indexOf('cal-elec-onduleur')).toBeLessThan(blocs.indexOf('cal-elec-schema-voir'))
    expect(screen.getByTestId('cal-elec-schema-voir')).toHaveTextContent('Schéma électriqueDessiné tout seul à partir du raccordementVoir')
    // Rien de normatif ni de clé brute à l'écran guidé (mutant : réafficher `ombrage.shading12x24`).
    expect(ecran.textContent).not.toMatch(/shading12x24|NF C 15-100|UTE C 15-712|ombrage\./)
    // Les huit sections d'avant restent, repliées sous « Réglages avancés » — UN lien discret en bas (F3).
    expect(screen.getByTestId('cal-electrique-avances')).toHaveAttribute('data-state', 'closed')
    expect(screen.getByRole('button', { name: 'Réglages avancés' })).toHaveClass('cel-avances-lien')
    expect(ecran.lastElementChild).toHaveClass('cel-avances') // en dernier, après la carte Schéma
  })

  it('lot 59 (rejeu 25) — l’onduleur désigné à la main : le résultat relu est PUBLIÉ, l’en-tête dit « 1 onduleur 5 kW »', async () => {
    const e = entree()
    e.candidats.onduleurs.push({ ...e.candidats.onduleurs[0], id: 905, libelle: 'Onduleur triphasé 5 kW', fiche_complete: true })
    servirEtape({ e })
    const publies = []
    onTestFinished(ecouterResultat(7, (r) => publies.push(r)))
    rendreEtape()
    await waitFor(() => expect(screen.getByRole('option', { name: /Onduleur triphasé 5 kW/ })).toBeTruthy())
    const r5 = resultat()
    r5.electrique.onduleurs = [{ ...r5.electrique.onduleurs[0], taille_kw: 5 }]
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: r5 })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    fireEvent.change(document.getElementById('cel-onduleur-choix'), { target: { value: '905' } })
    await waitFor(() => expect(sousTitrePose(publies.at(-1))).toMatch(/1 onduleur 5 kW/))
  })

  it('ACAL1830 — tous bons ⇒ section « Contrôles » DÉPLIÉE (maquette : toutes les lignes), sans second compte (D-ACAL-268) ; carte verte, aucun « Régler »', async () => {
    const p = pret()
    servirEtape({ p })
    rendreEtape()
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('Prêt à envoyer'))
    const nbOk = p.controles.filter((c) => c.etat === 'ok').length
    expect(nbOk).toBeGreaterThan(0)
    const bons = screen.getByTestId('cal-pret-bons')
    expect(bons.open).toBe(true)
    expect(bons.querySelector('summary').textContent).toBe('Contrôles')
    expect(bons.querySelector('summary').textContent).not.toMatch(/\d/)
    expect(screen.getByTestId('cal-pret-a-envoyer').querySelector('.cel-pret-carte')).toHaveAttribute('data-ton', 'ok')
    expect(screen.queryByRole('button', { name: 'Régler' })).toBeNull()
    // Les contrôles bons restent à l'écran (dans la section), coche verte et « ? » compris.
    expect(within(bons).getByTestId('cal-pret-ligne-tension_froid').querySelector('.cel-pret-coche')).toBeTruthy()
  })

  it('ACAL1830 — le point à régler est DANS la carte en tête avec « Régler » appuyé (bleu nuit, 44 px) ; les bons sont dans la section', async () => {
    const base = pret()
    const ok = base.controles.find((c) => c.code === 'tension_froid')
    const aRegler = { ...ok, code: 'pente_toit', libelle: 'Pente du toit à confirmer', etat: 'a_regler',
      valeur_texte: '22° est une valeur de départ', cible: { etape: 'electrique', onglet: 'cheminement-cables', champ: '' } }
    servirEtape({ p: pret([ok, aRegler]) })
    rendreEtape()
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('1 point à régler'))
    const carte = screen.getByTestId('cal-pret-a-envoyer').querySelector('.cel-pret-carte')
    expect(carte).toHaveAttribute('data-ton', 'a_regler')
    const ligne = within(carte).getByTestId('cal-pret-ligne-pente_toit')
    const regler = within(ligne).getByRole('button', { name: 'Régler' })
    expect(regler).toHaveAttribute('data-recommande', 'oui')
    expect(within(carte).queryByTestId('cal-pret-ligne-tension_froid')).toBeNull()
    expect(within(screen.getByTestId('cal-pret-bons')).getByTestId('cal-pret-ligne-tension_froid')).toBeTruthy()
    expect(screen.getByTestId('cal-pret-bons').querySelector('summary').textContent).toBe('Contrôles')
    // La règle de la feuille : cible tactile de 44 px (la feuille réelle est chargée dans le DOM de test).
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
    try {
      expect(getComputedStyle(regler).minHeight).toBe('44px')
    } finally {
      style.remove()
    }
  })

  it('ACAL1830 — 3 points à régler : un seul dans la carte avec « Régler » et « et 2 autres » ; les 3 sont dans « Contrôles »', async () => {
    const base = pret()
    const ok = base.controles.find((c) => c.code === 'tension_froid')
    const point = (code, etat) => ({ ...ok, code, libelle: `Point ${code}`, etat, valeur_texte: 'à confirmer',
      cible: { etape: 'electrique', onglet: 'cheminement-cables', champ: '' } })
    servirEtape({ p: pret([point('premier', 'bloquant'), point('deuxieme', 'a_regler'), point('troisieme', 'a_regler'), ok]) })
    rendreEtape()
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('3 points à régler'))
    const carte = screen.getByTestId('cal-pret-a-envoyer').querySelector('.cel-pret-carte')
    expect(within(carte).getByTestId('cal-pret-ligne-premier')).toBeTruthy()
    expect(within(carte).queryByTestId('cal-pret-ligne-deuxieme')).toBeNull()
    expect(within(carte).queryByTestId('cal-pret-ligne-troisieme')).toBeNull()
    expect(within(carte).getAllByRole('button', { name: 'Régler' })).toHaveLength(1)
    expect(within(carte).getByTestId('cal-pret-autres')).toHaveTextContent('et 2 autres')
    const section = screen.getByTestId('cal-pret-bons')
    ;['deuxieme', 'troisieme', 'tension_froid'].forEach((code) => expect(within(section).getByTestId(`cal-pret-ligne-${code}`)).toBeTruthy())
    act(() => { section.open = false; section.dispatchEvent(new Event('toggle')) }) // la section se replie : le lien la redéplie
    fireEvent.click(within(carte).getByTestId('cal-pret-autres'))
    await waitFor(() => expect(section.open).toBe(true))
  })

  it('ACAL1830 — sous-titre de l’onduleur : « 2 entrées · proposé pour 12 panneaux » servi, jamais « En stock »', async () => {
    servirEtape()
    rendreEtape()
    const carte = screen.getByTestId('cal-elec-onduleur')
    await waitFor(() => expect(carte).toHaveTextContent('2 entrées · proposé pour 12 panneaux'))
    expect(carte).not.toHaveTextContent('En stock')
  })

  it('D-ACAL-71 — le menu de l’onduleur (étape guidée) dit « En stock » sur la ligne servie, rien sur l’autre', async () => {
    const e = entree()
    const servi = { ...e.candidats.onduleurs[0], id: 9101, libelle: 'Onduleur A', fiche_complete: true, champs_manquants: [], en_stock: true }
    e.candidats.onduleurs = [servi, { ...servi, id: 9102, libelle: 'Onduleur B', en_stock: null }]
    servirEtape({ e })
    rendreEtape()
    const menu = await screen.findByLabelText('Onduleur')
    await waitFor(() => expect(within(menu).getByRole('option', { name: /Onduleur A/ })).toHaveTextContent('· En stock'))
    expect(within(menu).getByRole('option', { name: /Onduleur B/ })).not.toHaveTextContent(/stock|rupture/i)
  })

  // T4-X2-004 — « proposé pour 5 panneaux » à côté d'un verdict « Bloquant : 2 » (courant de chaîne au-dessus du maxi).
  it('T4-X2-004 — un contrôle bloquant échoue : la ligne ne dit plus « proposé », elle dit pourquoi l’onduleur ne convient pas', async () => {
    const r = resultat()
    const courant = r.electrique.verdicts.find((v) => v.code === 'courant_par_entree_mppt')
    Object.assign(courant, { conforme: false, bloquant: true, detail: '18,6 A > 18,0 A maxi' })
    servirEtape({ r })
    rendreEtape()
    const carte = screen.getByTestId('cal-elec-onduleur')
    await waitFor(() => expect(carte).toHaveTextContent(`ne convient pas pour 12 panneaux : ${courant.libelle} (18,6 A > 18,0 A maxi)`))
    expect(carte).not.toHaveTextContent('proposé pour')
  })

  // T4-X9-002 — le libellé du contrôle collé à son détail disait « sous … (… au-dessus …) » : la raison COURTE servie
  // (`raison`, une phrase qui dit le fait et son sens) passe devant ; sans elle, le repli d'avant.
  it('T4-X9-002 — la raison courte servie remplace « libellé (détail) » dans la ligne de l’onduleur', async () => {
    const r = resultat()
    const courant = r.electrique.verdicts.find((v) => v.code === 'courant_par_entree_mppt')
    const raison = 'le courant des panneaux (18,6 A) dépasse ce qu’une entrée de cet onduleur accepte (18,0 A)'
    Object.assign(courant, { conforme: false, bloquant: true, detail: '18,6 A au-dessus de la borne de fiche 18,0 A', raison })
    servirEtape({ r })
    rendreEtape()
    const carte = screen.getByTestId('cal-elec-onduleur')
    await waitFor(() => expect(carte).toHaveTextContent(`ne convient pas pour 12 panneaux : ${raison} — comparez`))
    expect(carte).not.toHaveTextContent('borne de fiche')
  })

  it('F3 — lecture en cours : le titre est posé tout de suite, seules les lignes sont grisées, aucun compte inventé', async () => {
    servirEtape()
    calepinageApi.calepinages.pretAEnvoyer.mockReturnValue(new Promise(() => {}))
    rendreEtape({ id: 701 })
    const liste = screen.getByTestId('cal-pret-a-envoyer')
    expect(liste).toHaveAttribute('aria-busy', 'true')
    expect(within(liste).getByRole('heading', { name: 'Prêt à envoyer ?' })).toBeTruthy()
    expect(within(liste).getByTestId('cel-pret-attente')).toBeTruthy()
    expect(screen.queryByTestId('cal-electrique-synthese')).toBeNull()
    // La carte « Schéma électrique — Voir » est déjà à sa place.
    expect(screen.getByTestId('cal-elec-schema-voir')).toBeTruthy()
  })

  it('F3 — en revenant sur l’étape, la dernière liste SERVIE reste affichée pendant la relecture (plus de squelette)', async () => {
    servirEtape()
    rendreEtape({ id: 702 })
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('Prêt à envoyer'))
    cleanup()
    document.body.innerHTML = ''
    calepinageApi.calepinages.pretAEnvoyer.mockReturnValue(new Promise(() => {}))
    rendreEtape({ id: 702 })
    const liste = screen.getByTestId('cal-pret-a-envoyer')
    expect(within(liste).getByTestId('cal-pret-ligne-tension_froid')).toBeTruthy()
    expect(liste).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByTestId('cel-pret-attente')).toBeNull()
  })

  it('F3 — le « ? » est sur chaque ligne qui a un texte (entrée `controle.*` du registre comprise, ok compris), jamais vide', async () => {
    const base = pret()
    const ok = { ...base.controles.find((c) => c.code === 'tension_froid'), seuil_source: null }
    const muet = { ...ok, code: 'orientation_mppt', libelle: 'Orientations par entrée MPPT', valeur_texte: 'Aucun point relevé' }
    servirEtape({ p: pret([ok, muet]) })
    registre.force = [{
      cle: 'controle.tension_froid', famille: 'controle', valeurs: {}, lexique: null, ecrans: [],
      phrase: 'Vérifie que la tension des chaînes par grand froid reste sous la tension maximale admise par l’onduleur.',
      geste: 'Si ce n’est pas bon : revoyez les chaînes.' }]
    onTestFinished(() => { registre.force = null })
    rendreEtape({ id: 703 })
    const ligne = await screen.findByTestId('cal-pret-ligne-tension_froid')
    const aide = await within(ligne).findByRole('button', { name: 'Pourquoi : Tension des chaînes par grand froid' })
    fireEvent.click(aide)
    expect(await screen.findByText(/reste sous la tension maximale admise/)).toBeTruthy()
    expect(screen.getByText('Si ce n’est pas bon : revoyez les chaînes.')).toBeTruthy()
    // Refermer la bulle (portail) avant le nettoyage du document.
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByText(/reste sous la tension maximale admise/)).toBeNull())
    // Aucun texte (ni registre, ni cause, ni source, ni geste) : aucun « ? » qui n'ouvrirait rien.
    expect(within(screen.getByTestId('cal-pret-ligne-orientation_mppt')).queryByRole('button', { name: /Pourquoi/ })).toBeNull()
  })

  it('F3 — légende de carte rangée par numéro de chaîne, quel que soit l’ordre de la table servie', async () => {
    const r = resultat()
    r.electrique.affectation.reverse()
    servirEtape({ r })
    const carte = rendreEtape({ builderApi: { setAffectationChaines: vi.fn() } })
    const legende = await within(carte).findByRole('group', { name: 'Couleurs des chaînes' })
    expect(legende.textContent).toBe('Chaîne 1 · entrée 1Chaîne 2 · entrée 2')
  })

  it('un point électrique à régler : pastille « 1 point à régler », ligne or pâle et « Régler » qui ouvre sa cible', async () => {
    const base = pret()
    const ok = base.controles.find((c) => c.code === 'tension_froid')
    const aRegler = { ...ok, code: 'chutes_tension', libelle: 'Chutes de tension', etat: 'a_regler',
      valeur_texte: 'Aucun tronçon mesuré', cible: { etape: 'electrique', onglet: 'cheminement-cables', champ: '' } }
    servirEtape({ p: pret([ok, aRegler]) })
    rendreEtape()
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('1 point à régler'))
    const ligne = screen.getByTestId('cal-pret-ligne-chutes_tension')
    expect(ligne).toHaveAttribute('data-etat', 'a_regler')
    fireEvent.click(within(ligne).getByRole('button', { name: 'Régler' }))
    expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet')).toBe('cheminement-cables')
  })

  /* T4-U4-007 — « Régler » sur « Dossier électrique » ne faisait rien : sa cible est l'onglet d'OUVERTURE de l'étape
     (`verdict-electrique`), l'URL ne change pas et la section « Verdict » restait repliée sous « Réglages avancés ». */
  const dossierBloquant = () => {
    const ok = pret().controles.find((c) => c.code === 'tension_froid')
    return [ok, { ...ok, code: 'verdict_electrique', libelle: 'Dossier électrique', etat: 'bloquant',
      valeur_texte: 'Bloquant : 1', cause: '', geste: 'Corriger le dossier électrique',
      cible: { etape: 'electrique', onglet: 'verdict-electrique', champ: '' } }]
  }

  it('T4-U4-007 — « Régler » sur « Dossier électrique » ouvre « Verdict » sous « Réglages avancés » et y met le focus', async () => {
    servirEtape({ p: pret(dossierBloquant()) })
    servir(REPONSE)
    rendreEtape()
    const ligne = await screen.findByTestId('cal-pret-ligne-verdict_electrique')
    fireEvent.click(within(ligne).getByRole('button', { name: 'Régler' }))
    await waitFor(() => expect(screen.getByTestId('cal-electrique-avances')).toHaveAttribute('data-state', 'open'))
    const section = screen.getByTestId('cal-electrique-section-verdict-electrique')
    expect(section).toHaveAttribute('data-state', 'open')
    await waitFor(() => expect(document.activeElement).toBe(within(section).getByRole('button', { name: 'Verdict' })))
    expect(await within(section).findByTestId('calx249-panneau')).toBeTruthy()
  })

  /* ACAL1936 — les TROIS « Régler » de « Prêt à envoyer ? » amènent la section d'arrivée dans la partie visible : après
     son montage (les volets animent leur hauteur), jamais avant. La coque remonte l'écran à chaque changement d'onglet
     (clé `étape:onglet` de CoqueAtelier) : le harnais fait de même, avec la VRAIE étape et le VRAI « Prêt à envoyer ? ». */
  describe('ACAL1936 — « Régler » défile jusqu’à la section ouverte', () => {
    function Coque() {
      const [parametres] = useSearchParams()
      const onglet = parametres.get('onglet') ?? 'verdict-electrique'
      return (
        <EtapeElectrique key={onglet} calepinageId={7} ouvert={onglet}
          action={{ libelle: 'Voir les résultats', onClick: () => {} }} />
      )
    }
    const rendreCoque = () => {
      const surCarte = document.createElement('div')
      document.body.appendChild(surCarte)
      const coque = { noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }
      render(
        <MemoryRouter initialEntries={['/calepinage/7?onglet=verdict-electrique']}>
          <Routes>
            <Route path="/calepinage/:id" element={<ContexteCoque.Provider value={coque}><Coque /><TemoinUrl /></ContexteCoque.Provider>} />
          </Routes>
        </MemoryRouter>,
      )
    }
    const controles = () => {
      const ok = pret().controles.find((c) => c.code === 'tension_froid')
      const ligne = (code, libelle, onglet) => ({ ...ok, code, libelle, etat: 'a_regler', valeur_texte: 'À régler',
        cible: { etape: 'electrique', onglet, champ: '' } })
      return [ok,
        ligne('verdict_electrique', 'Dossier électrique', 'verdict-electrique'),
        ligne('chutes_tension', 'Chutes de tension', 'cheminement-cables'),
        ligne('terre_protections', 'Terre et protections', 'decisions-electriques')]
    }
    let defiles
    beforeEach(() => {
      defiles = []
      HTMLElement.prototype.scrollIntoView = function suivre() {
        const section = this.closest('[data-testid^="cal-electrique-section-"]')
        defiles.push({ testid: section?.getAttribute('data-testid'), etat: section?.getAttribute('data-state') })
      }
    })
    afterEach(() => { delete HTMLElement.prototype.scrollIntoView })

    it.each([
      ['verdict_electrique', 'verdict-electrique'],
      ['chutes_tension', 'cheminement-cables'],
      ['terre_protections', 'decisions-electriques'],
    ])('« Régler » sur %s : la section %s est dépliée PUIS amenée à l’écran', async (code, section) => {
      servirEtape({ p: pret(controles()) })
      servir(REPONSE)
      rendreCoque()
      const ligne = await screen.findByTestId(`cal-pret-ligne-${code}`)
      expect(defiles).toEqual([]) // rien ne défile avant le geste
      fireEvent.click(within(ligne).getByRole('button', { name: 'Régler' }))
      await waitFor(() => expect(defiles.length).toBeGreaterThan(0))
      expect(defiles.at(-1)).toEqual({ testid: `cal-electrique-section-${section}`, etat: 'open' })
    })
  })

  it('T4-U4-007 — le « ? » de « Dossier électrique » nomme le point qui bloque (motif servi par evaluer-electrique)', async () => {
    servirEtape({ p: pret(dossierBloquant()) })
    servir(REPONSE)
    rendreEtape()
    const ligne = await screen.findByTestId('cal-pret-ligne-verdict_electrique')
    fireEvent.click(within(ligne).getByRole('button', { name: 'Pourquoi : Dossier électrique' }))
    const bulle = await screen.findByTestId('cal-pret-points-dossier')
    await waitFor(() => expect(within(bulle).getByRole('listitem')).toHaveTextContent('onduleur : fiche technique absente du stock'))
    expect(bulle).toHaveTextContent('Ce qui bloque :')
    expect(bulle).not.toHaveTextContent('pan « Sud »') // une alerte ne bloque pas : jamais citée comme bloquante
    cleanup() // la bulle vit dans un portail : démontée avant que l'afterEach du bloc ne vide le body
  })

  /* T4-U4-007 (moitié serveur) — « Prêt à envoyer » SERT les points du dossier (`controles[].points[]`, contrat
     `calepinage_pret_a_envoyer.json::exemple_points`) : le « ? » les lit tels quels (clé interne finale retirée) sans
     relire `evaluer-electrique`, et « Régler » suit la `cible` du point servi. */
  const dossierAvecPoints = () => {
    const [ok, dossier] = dossierBloquant()
    const servi = structuredClone(exempleContrat('calepinage', 'calepinage_pret_a_envoyer', 'exemple_points').controle)
    // Lot 15 — la phrase que `electrique.py::_motifs_de_la_terre` sert aujourd'hui (ACAL1540 : plus de clé finale).
    servi.points[0].phrase = TERRE_SERVIE
    servi.cause = servi.points[0].phrase
    return [ok, { ...dossier, ...servi }]
  }

  it('Lot 15 — garde : une clé interne finale encore servie est retirée du point, le reste de la phrase intact', () => {
    const [point] = pointsServis({ points: [{ code: 'X', phrase: `${TERRE_SERVIE} (terre.justification_continuite)` }] })
    expect(point.phrase).toBe(TERRE_SERVIE)
  })

  it('T4-U4-007 — le « ? » de « Dossier électrique » lit les points SERVIS, sans la clé interne finale', async () => {
    servirEtape({ p: pret(dossierAvecPoints()) })
    servir(REPONSE)
    rendreEtape()
    const ligne = await screen.findByTestId('cal-pret-ligne-verdict_electrique')
    const appelsAvant = calepinageApi.calepinages.evaluerElectrique.mock.calls.length
    fireEvent.click(within(ligne).getByRole('button', { name: 'Pourquoi : Dossier électrique' }))
    const bulle = await screen.findByTestId('cal-pret-points-dossier')
    expect(bulle).toHaveAttribute('data-source', 'servi')
    expect(bulle).toHaveTextContent('Ce qui bloque :')
    expect(within(bulle).getByRole('listitem')).toHaveTextContent(`${TERRE_SERVIE} — Compléter la check-list de terre`)
    expect(document.body).not.toHaveTextContent('terre.justification_continuite')
    // la cause (= phrase du premier point) n'est pas dite une seconde fois
    expect(document.body.textContent.split(TERRE_SERVIE).length - 1).toBe(1)
    expect(calepinageApi.calepinages.evaluerElectrique.mock.calls.length).toBe(appelsAvant)
    cleanup()
  })

  it('T4-U4-007 — « Régler » de « Dossier électrique » suit la cible du point SERVI', async () => {
    servirEtape({ p: pret(dossierAvecPoints()) })
    servir(REPONSE)
    rendreEtape()
    const ligne = await screen.findByTestId('cal-pret-ligne-verdict_electrique')
    fireEvent.click(within(ligne).getByRole('button', { name: 'Régler' }))
    await waitFor(() => expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet'))
      .toBe('decisions-electriques'))
  })

  it('ACAL1268 — lead de pompage : ni onduleur, ni batterie, ni schéma réseau ; un renvoi au devis agricole. Autre marché : inchangé', async () => {
    servirEtape()
    const contexte = (marche, devis = null) => ({ calepinage: { lead: 5 }, chiffrage: { marche }, cible: { devis_agricole: devis } })
    rendreEtape({ contexte: contexte('agricole', { id: 42, reference: 'DEV-AGR-42' }) })
    const ecran = screen.getByTestId('cal-etape-electrique-ecran')
    expect(within(ecran).getByRole('link', { name: 'Ouvrir le devis agricole DEV-AGR-42' })).toHaveAttribute('href', '/ventes/devis/42')
    expect(ecran).toHaveTextContent('ni onduleur ni batterie')
    for (const absent of ['cal-elec-onduleur', 'cal-elec-schema-voir', 'cal-electrique-avances']) {
      expect(screen.queryByTestId(absent)).toBeNull()
    }
    cleanup()
    rendreEtape({ contexte: contexte('residentiel') })
    await waitFor(() => expect(screen.getByTestId('cal-elec-onduleur')).toBeTruthy())
    expect(document.querySelector('[data-zone="pompage-outil-pose"]')).toBeNull()
  })

  it('T4-U4-007 — une étape ouverte sur une section (« Régler » d’un autre point) la déplie et y met le focus', async () => {
    servirEtape()
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    render(
      <MemoryRouter initialEntries={['/calepinage/7?onglet=cheminement-cables']}>
        <ContexteCoque.Provider value={{ noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }}>
          <EtapeElectrique calepinageId={7} ouvert="cheminement-cables" action={{ libelle: 'Voir les résultats', onClick: () => {} }} />
        </ContexteCoque.Provider>
      </MemoryRouter>,
    )
    const section = screen.getByTestId('cal-electrique-section-cheminement-cables')
    expect(section).toHaveAttribute('data-state', 'open')
    await waitFor(() => expect(document.activeElement).toBe(within(section).getByRole('button', { name: 'Cheminement & câbles' })))
  })

  /* T4-U4-018 — le serveur câble pans, champs au sol et ombrières (`chaines.py::_pans_poses`, test serveur
     `SurfacesDePoseSeules`) : l'étape n'annonce plus rien de faux sur les surfaces. Quand le raccordement ne forme
     aucune chaîne (matériel non désigné), l'écran dit la cause SERVIE (`manquantes` de l'évaluation). */
  const SURFACES = {
    zones: [],
    poseSurfaces: [
      { kind: 'sol', id: 'sol-1', label: 'Champ au sol', moduleWc: 710, engine: { modules: 28 } },
      { kind: 'ombriere', id: 'omb-1', label: 'Ombrière parking', moduleWc: 710, engine: { modules: 16 } },
    ],
  }

  it('T4-U4-018 — champ au sol + ombrière : aucun avis « pas encore raccordés » (le serveur les câble)', async () => {
    servirEtape()
    const carte = rendreEtape({ builderApi: { serializeLayout: () => SURFACES } })
    expect(within(carte).getByRole('button', { name: 'Raccorder automatiquement' })).toBeInTheDocument()
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    expect(document.body).not.toHaveTextContent('pas encore raccordé')
    expect(document.body).not.toHaveTextContent('ne câble aujourd’hui que')
  })

  it('T4-U4-018 — « Raccorder automatiquement » sans chaîne : la cause SERVIE (manquantes), jamais une phrase devinée', async () => {
    servirEtape()
    const manque = 'Onduleur : aucun onduleur désigné.'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: { electrique: { affectation: [] } } })
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: {
      ...exempleContrat('calepinage', 'calepinage_evaluation_electrique', 'exemple_a_completer'), manquantes: [manque] } })
    const carte = rendreEtape({ builderApi: { serializeLayout: () => SURFACES } })
    fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))
    const alerte = await within(carte).findByRole('alert')
    await waitFor(() => expect(alerte).toHaveTextContent(manque))
    expect(alerte).not.toHaveTextContent('Aucune chaîne formée')
    expect(calepinageApi.calepinages.evaluerElectrique).toHaveBeenCalledWith(7, {})
    expect(alerte).not.toHaveTextContent('module de ce toit')
    expect(alerte).not.toHaveTextContent('pas encore')
  })

  /* R73-elec — après un obstacle (15 → 9 panneaux) l'étape gardait le câblage d'AVANT (« 8 + 7 », « proposé pour 15
     panneaux », points à régler calculés sur 15) jusqu'au rechargement. Elle compare la pose VIVANTE (document du
     constructeur) au chaînage servi : tant qu'ils diffèrent, elle le dit et ne montre aucun verdict de l'ancienne pose. */
  describe('R73-elec — la pose a changé depuis le câblage servi', () => {
    const poseDe = (n) => ({ serializeLayout: () => ({ zones: [{ geometry: { count: n, kwc: n * 0.7 } }], poseSurfaces: [] }),
      setAffectationChaines: vi.fn() })
    const resultatDePose = (modules) => {
      const r = resultat()
      r.electrique.chainage.modules = modules
      return r
    }

    it('pose de 15 → obstacle → 9 panneaux : l’étape dit que la pose a changé et ne montre rien de la pose de 15', async () => {
      servirEtape({ r: resultatDePose(15) })
      const builderApi = poseDe(9)
      const carte = rendreEtape({ builderApi })
      const ecran = screen.getByTestId('cal-etape-electrique-ecran')
      await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
      const avis = await screen.findByTestId('cal-elec-pose-changee')
      expect(avis).toHaveTextContent('La pose a changé (9 panneaux) : le câblage ci-dessous date d’avant')
      expect(within(avis).getByRole('button', { name: 'Enregistrer la pose et recalculer' })).toBeInTheDocument()
      // Rien de ce qui est calculé sur la pose de 15 : ni la ligne de l'onduleur, ni la pastille, ni la légende, ni le verdict.
      expect(screen.getByTestId('cal-elec-onduleur')).not.toHaveTextContent(/proposé pour|ne convient pas|15 panneaux/)
      expect(ecran.textContent).not.toMatch(/15 panneaux|8 \+ 7|points? à régler/)
      expect(screen.queryByTestId('cal-pret-a-envoyer')).toBeNull()
      expect(within(carte).queryByTestId('cal-sur-carte-resume')).toBeNull()
      expect(within(carte).queryByRole('group', { name: 'Couleurs des chaînes' })).toBeNull()
      // Le constructeur ne reçoit pas la table de l'ancienne pose.
      expect(builderApi.setAffectationChaines).not.toHaveBeenCalled()
    })

    it('pose vivante = chaînage servi ⇒ aucun avis, la ligne de l’onduleur et le verdict sont là', async () => {
      servirEtape({ r: resultatDePose(9) })
      rendreEtape({ builderApi: poseDe(9) })
      await waitFor(() => expect(screen.getByTestId('cal-elec-onduleur')).toHaveTextContent('proposé pour 9 panneaux'))
      expect(screen.queryByTestId('cal-elec-pose-changee')).toBeNull()
      expect(await screen.findByTestId('cal-pret-a-envoyer')).toBeTruthy()
    })

    it('« Recalculer » enregistre la pose (UNIQUE enregistrement de l’atelier) puis relit le résultat', async () => {
      servirEtape({ r: resultatDePose(15) })
      const enregistrerAvant = vi.fn().mockResolvedValue(true)
      rendreEtape({ builderApi: poseDe(9), enregistrerAvant })
      const avis = await screen.findByTestId('cal-elec-pose-changee')
      const lectures = calepinageApi.calepinages.resultat.mock.calls.length
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultatDePose(9) })
      fireEvent.click(within(avis).getByRole('button', { name: 'Enregistrer la pose et recalculer' }))
      await waitFor(() => expect(enregistrerAvant).toHaveBeenCalledWith({ silencieux: true, sansDevis: true }))
      await waitFor(() => expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(lectures))
      await waitFor(() => expect(screen.queryByTestId('cal-elec-pose-changee')).toBeNull())
      expect(screen.getByTestId('cal-elec-onduleur')).toHaveTextContent('proposé pour 9 panneaux')
    })

    it('enregistrement refusé ⇒ l’avis reste et le dit, rien n’est relu', async () => {
      servirEtape({ r: resultatDePose(15) })
      const enregistrerAvant = vi.fn().mockResolvedValue(false)
      rendreEtape({ builderApi: poseDe(9), enregistrerAvant })
      const avis = await screen.findByTestId('cal-elec-pose-changee')
      const lectures = calepinageApi.calepinages.resultat.mock.calls.length
      fireEvent.click(within(avis).getByRole('button', { name: 'Enregistrer la pose et recalculer' }))
      expect(await within(avis).findByRole('alert')).toHaveTextContent('Pose non enregistrée : le câblage n’a pas été recalculé.')
      expect(calepinageApi.calepinages.resultat.mock.calls.length).toBe(lectures)
    })

    /* Lot 22 (critique 13282cc30) — `onApiReady` arrive AVANT l'hydratation : le document encore vide se lit « 0 panneau ».
       Ce n'est pas une pose : aucun « La pose a changé (0 panneau) », aucun verdict masqué, pendant le chargement. */
    it('chargement (document encore vide, scène non hydratée) ⇒ aucun avis « la pose a changé », le verdict reste', async () => {
      servirEtape({ r: resultatDePose(15) })
      const vide = { serializeLayout: () => ({ zones: [], poseSurfaces: [] }), setAffectationChaines: vi.fn() }
      rendreEtape({ builderApi: vide, aDesRetouches: () => false })
      expect(screen.queryByTestId('cal-elec-pose-changee')).toBeNull()
      await waitFor(() => expect(screen.getByTestId('cal-elec-onduleur')).toHaveTextContent('proposé pour 15 panneaux'))
      expect(screen.queryByTestId('cal-elec-pose-changee')).toBeNull()
      expect(await screen.findByTestId('cal-pret-a-envoyer')).toBeTruthy()
      expect(screen.getByTestId('cal-etape-electrique-ecran').textContent).not.toMatch(/La pose a changé|0 panneau/)
    })

    it('scène hydratée dont on a retiré TOUS les panneaux ⇒ l’avis dit « 0 panneau »', async () => {
      servirEtape({ r: resultatDePose(15) })
      const vide = { serializeLayout: () => ({ zones: [], poseSurfaces: [] }), setAffectationChaines: vi.fn() }
      rendreEtape({ builderApi: vide, aDesRetouches: () => true })
      expect(await screen.findByTestId('cal-elec-pose-changee'))
        .toHaveTextContent('La pose a changé (0 panneau) : le câblage ci-dessous date d’avant')
    })
  })

  /* D-ACAL-169 (rejeu 3) — le serveur raccorde le calepinage ENREGISTRÉ : une pose à l'écran non enregistrée est
     d'abord rangée par l'UNIQUE enregistrement de l'atelier (`enregistrerAvant`, comme « Générer le devis »). */
  describe('D-ACAL-169 (rejeu 3) — « Raccorder automatiquement » sur une pose non enregistrée', () => {
    const RIEN = 'Aucun panneau posé sur ce calepinage : il n’y a rien à raccorder.'
    const SANS_CHAINE = { data: { electrique: { affectation: [], alertes: [RIEN] } } }
    const VIDE = { manquantes: [], bloquants: [], alertes: [] }
    const cliquer = (carte) => fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))

    it('pose dessinée non enregistrée ⇒ enregistrée AVANT le raccordement, jamais « Aucun panneau posé »', async () => {
      servirEtape()
      const enregistrerAvant = vi.fn().mockResolvedValue(true)
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: resultat() })
      const carte = rendreEtape({ enregistrerAvant, aDesRetouches: () => true })
      cliquer(carte)
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
      expect(enregistrerAvant).toHaveBeenCalledWith({ silencieux: true, sansDevis: true })
      expect(enregistrerAvant.mock.invocationCallOrder[0])
        .toBeLessThan(calepinageApi.calepinages.enregistrerEntreeElectrique.mock.invocationCallOrder[0])
      expect(carte).not.toHaveTextContent('Aucun panneau posé')
    })

    it('enregistrement refusé ⇒ « Enregistrez la pose … » et un bouton, rien n’est raccordé', async () => {
      servirEtape()
      const enregistrerAvant = vi.fn().mockResolvedValue(false)
      const carte = rendreEtape({ enregistrerAvant, aDesRetouches: () => true })
      cliquer(carte)
      const alerte = await within(carte).findByRole('alert')
      expect(alerte).toHaveTextContent('Enregistrez la pose : le raccordement automatique lit le calepinage enregistré.')
      expect(alerte).not.toHaveTextContent('Aucun panneau posé')
      expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
      fireEvent.click(within(carte).getByRole('button', { name: 'Enregistrer et raccorder' }))
      await waitFor(() => expect(enregistrerAvant).toHaveBeenCalledTimes(2))
    })

    it('calepinage enregistré sans panneau ⇒ « Aucun panneau posé », sans enregistrement', async () => {
      servirEtape()
      const enregistrerAvant = vi.fn().mockResolvedValue(true)
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue(SANS_CHAINE)
      calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: VIDE })
      const carte = rendreEtape({ enregistrerAvant, aDesRetouches: () => false })
      cliquer(carte)
      const alerte = await within(carte).findByRole('alert')
      await waitFor(() => expect(alerte).toHaveTextContent(RIEN))
      expect(enregistrerAvant).not.toHaveBeenCalled()
      expect(alerte).not.toHaveTextContent('tension à vide')
    })

    it('fiche du module incomplète ⇒ la fiche est nommée et ouverte, jamais la liste brute des champs', async () => {
      servirEtape()
      // Fiche incomplète : le serveur s'arrête aux manquantes, sans l'alerte « rien à raccorder » (`sans_chaine.py`).
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: { electrique: { affectation: [] } } })
      calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: {
        ...VIDE, manquantes: ['module : tension à vide (Voc)', 'module : courant de court-circuit (Isc)'] } })
      const nom = entree().materiel.module.designation
      const carte = rendreEtape({ enregistrerAvant: vi.fn().mockResolvedValue(true), aDesRetouches: () => false })
      cliquer(carte)
      const alerte = await within(carte).findByRole('alert')
      await waitFor(() => expect(alerte).toHaveTextContent(`La fiche du module « ${nom} » est incomplète`))
      expect(alerte).not.toHaveTextContent('tension à vide')
      expect(alerte).not.toHaveTextContent('court-circuit')
      expect(alerte).not.toHaveTextContent('Aucun panneau posé')
      fireEvent.click(within(carte).getByRole('button', { name: 'Ouvrir les fiches équipements' }))
      expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet')).toBe('fiches')
    })

    // D-ACAL-169 (rejeu 4) — les phrases EXACTES du serveur (`resoudre_materiel`, `chaines.py::_manquantes`).
    const SANS_ONDULEUR = ['onduleur : puissance AC nominale (kW)', 'onduleur : tension maximale absolue (V)',
      'onduleur non désigné — désignez-le dans l\'onglet Matériel électrique']
    const lancer = async (manquantes) => {
      servirEtape()
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: { electrique: { affectation: [] } } })
      calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { ...VIDE, manquantes } })
      const carte = rendreEtape({ enregistrerAvant: vi.fn().mockResolvedValue(true), aDesRetouches: () => false })
      cliquer(carte)
      const alerte = await within(carte).findByRole('alert')
      await waitFor(() => expect(alerte.textContent.length).toBeGreaterThan(0))
      return { carte, alerte }
    }

    it('rejeu 4 — aucun onduleur désigné ⇒ « Aucun onduleur n’est choisi », jamais « fiche incomplète » ni les fiches', async () => {
      const { carte, alerte } = await lancer(SANS_ONDULEUR)
      await waitFor(() => expect(alerte).toHaveTextContent(
        'Aucun onduleur n’est choisi : choisissez-le dans le menu « Onduleur » ci-dessous, puis relancez « Raccorder automatiquement ».'))
      expect(alerte).not.toHaveTextContent('incomplète')
      expect(alerte).not.toHaveTextContent('Matériel électrique')
      expect(alerte).not.toHaveTextContent('Aucune chaîne formée')
      expect(within(carte).queryByRole('button', { name: 'Ouvrir les fiches équipements' })).toBeNull()
    })

    it('rejeu 4 — fiche de l’onduleur réellement incomplète ⇒ elle nomme l’onduleur, sans bouton vers les fiches du module', async () => {
      const nom = entree().materiel.onduleur.designation
      const { carte, alerte } = await lancer(['onduleur : puissance AC nominale (kW)'])
      await waitFor(() => expect(alerte).toHaveTextContent(`La fiche de l’onduleur « ${nom} » est incomplète`))
      expect(alerte).not.toHaveTextContent('Fiches équipements')
      expect(alerte).not.toHaveTextContent('puissance AC')
      expect(within(carte).queryByRole('button', { name: 'Ouvrir les fiches équipements' })).toBeNull()
    })

    it('rejeu 4 — une raison inconnue est montrée telle que servie, sans cause devinée', async () => {
      const { carte, alerte } = await lancer(['Courant d’entrée supérieur à la limite de l’onduleur.'])
      await waitFor(() => expect(alerte).toHaveTextContent('Courant d’entrée supérieur à la limite de l’onduleur.'))
      expect(alerte.textContent).toBe('Courant d’entrée supérieur à la limite de l’onduleur.')
      expect(within(carte).queryByRole('button', { name: 'Ouvrir les fiches équipements' })).toBeNull()
    })
  })

  /* Item 12 (T4-U4-012, côté écran) — « Raccorder automatiquement » forme des chaînes, mais le serveur les juge hors plage
     (chaîne trop courte : MPPT hors plage par forte chaleur) : l'écran le DIT avec la phrase servie, jamais un succès muet. */
  it('« Raccorder automatiquement » : chaînes formées mais verdict servi non conforme ⇒ la phrase servie est dite', async () => {
    servirEtape()
    const detail = 'Vmp à chaud 180 V < bas de plage MPPT 200 V — chaîne trop courte, MPPT hors plage en été'
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: { electrique: {
      affectation: [{ module: 'm1', chaine: 1 }],
      verdicts: [
        { code: 'voc_cold_under_vmax', libelle: 'Voc à froid', conforme: true, bloquant: true, detail: '' },
        { code: 'vmp_hot_over_mppt_min', libelle: 'Vmp à chaud au-dessus du bas de la plage MPPT', conforme: false, bloquant: false, detail },
      ],
    } } })
    const carte = rendreEtape()
    fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))
    const alerte = await within(carte).findByRole('alert')
    expect(alerte).toHaveTextContent('Chaînes formées, mais à revoir :')
    expect(alerte).toHaveTextContent(detail)
    expect(alerte).not.toHaveTextContent('Voc à froid')
  })

  it('« Voir » ouvre le sous-écran Schéma (`?onglet=schema`)', async () => {
    servirEtape()
    rendreEtape()
    fireEvent.click(within(screen.getByTestId('cal-elec-schema-voir')).getByRole('button', { name: 'Voir' }))
    expect(new URLSearchParams(screen.getByTestId('temoin-url').textContent).get('onglet')).toBe('schema')
  })

  it('choisir un onduleur fait le geste de l’onglet Matériel : les trois désignations, `onduleur_produit` remplacé', async () => {
    const e = entree()
    e.candidats.onduleurs = [
      { id: 901, libelle: 'Onduleur A', marque: '', favori: false, fiche_complete: true, champs_manquants: [] },
      { id: 902, libelle: 'Onduleur B', marque: 'M', favori: false, fiche_complete: true, champs_manquants: [] },
    ]
    servirEtape({ e })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })
    rendreEtape()
    const choix = await screen.findByLabelText('Onduleur')
    await waitFor(() => expect(choix).not.toBeDisabled())
    fireEvent.change(choix, { target: { value: '902' } })
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledWith(7, {
      module_produit: 4112, onduleur_produit: 902, optimiseur_produit: null,
    }, expect.objectContaining(avecJeton(JETON_LU))))
    // L'écran relit ensuite ce que le serveur a stocké.
    await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique).toHaveBeenCalledTimes(2))
  })

  it('R5C-N2 — un onduleur à fiche incomplète nomme le champ en mots, jamais sa clé (v_max_abs)', async () => {
    const e = entree()
    e.candidats.onduleurs = [
      { id: 903, libelle: 'Onduleur injection 30kW', marque: '', favori: false, fiche_complete: false, champs_manquants: ['v_max_abs'] },
    ]
    servirEtape({ e })
    rendreEtape()
    const choix = await screen.findByLabelText('Onduleur')
    const option = within(choix).getByRole('option', { name: /Onduleur injection 30kW/ })
    expect(option).toHaveTextContent('fiche incomplète : Tension maximale absolue (V)')
    expect(option).not.toHaveTextContent('v_max_abs')
  })

  it('« Comparer avec N autres onduleurs » ouvre la comparaison existante, sans seconde lecture', async () => {
    servirEtape()
    rendreEtape()
    const lien = await screen.findByRole('button', { name: 'Comparer avec 2 autres onduleurs' })
    // ACAL1280 — cible tactile de 44 px pour TOUT pointeur (la règle de base de la feuille réelle, hors `@media`).
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
    try {
      const cs = getComputedStyle(lien)
      expect([cs.minHeight, cs.display, cs.alignItems]).toEqual(['44px', 'inline-flex', 'center'])
    } finally {
      style.remove()
    }
    fireEvent.click(lien)
    expect(screen.getByTestId('acal617-carte-43')).toBeTruthy()
    expect(screen.queryByTestId('acal617-lien')).toBeNull()
    expect(calepinageApi.calepinages.configurationsOnduleur).toHaveBeenCalledTimes(1)
  })

  it('S3 — le constructeur du toit prêt APRÈS l’arrivée des lignes : la teinte est quand même poussée, une seule fois', async () => {
    servirEtape()
    const carte = rendreEtape({ builderApi: null })
    await within(carte).findByTestId('cal-sur-carte-resume') // les lignes sont arrivées, aucun constructeur
    const builderApi = { setAffectationChaines: vi.fn() }
    carte.fournirConstructeur(builderApi)
    await waitFor(() => expect(builderApi.setAffectationChaines).toHaveBeenCalledTimes(1))
    expect(builderApi.setAffectationChaines).toHaveBeenCalledWith(resultat().electrique.affectation, 'chaine')
    // Un constructeur sans la méthode (ancien build) : rien n'est appelé, aucune erreur.
    carte.fournirConstructeur({})
  })

  it('carte : pastille « Chaînes | Onduleur | Câble côté panneaux » servie, légende des couleurs dessinées, barre d’actions', async () => {
    servirEtape()
    const builderApi = { setAffectationChaines: vi.fn() }
    const carte = rendreEtape({ builderApi })
    const pastille = await within(carte).findByTestId('cal-sur-carte-resume')
    // 2 chaînes de 2 modules, onduleur dimensionné 10 kW, câble DC = 18,4 + 12,0 m mesurés.
    await waitFor(() => expect(pastille).toHaveTextContent('Chaînes2 × 2 panneaux'))
    expect(pastille).toHaveTextContent('Onduleur10 kW')
    expect(pastille).toHaveTextContent('Câble côté panneaux30 m')
    // Les couleurs servies sont poussées au constructeur, et la légende les nomme.
    await waitFor(() => expect(builderApi.setAffectationChaines).toHaveBeenCalledWith(resultat().electrique.affectation, 'chaine'))
    const legende = within(carte).getByRole('group', { name: 'Couleurs des chaînes' })
    expect(legende).toHaveTextContent('Chaîne 1 · entrée 1')
    expect(legende).toHaveTextContent('Chaîne 2 · entrée 2')
    const barre = within(carte).getByTestId('cal-elec-actions-carte')
    expect(within(barre).getByRole('button', { name: 'Raccorder automatiquement' })).toBeTruthy()
    expect(within(barre).getByRole('button', { name: 'Modifier une chaîne' })).toBeTruthy()
    // ACAL1804 (lot 65, maquette v2 Electrique.dc.html) — « Modifier une chaîne » porte son crayon, un filet suit le bouton principal.
    expect(within(barre).getByRole('button', { name: 'Modifier une chaîne' }).querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(barre.querySelector('.cel-barre-principal + .cel-barre-filet[aria-hidden="true"]')).not.toBeNull()
    // ACAL1317 : sans couche électrique du constructeur, aucun geste d'onduleur (« Déplacer l'onduleur ») n'est proposé.
    expect(within(barre).queryByText(/Déplacer l/)).toBeNull()
  })

  it('ACAL1804 — « Déplacer l’onduleur » porte ses quatre flèches (maquette v2 Electrique.dc.html)', () => {
    const o = { id: 'o1', label: 'Onduleur 1' }
    render(<OutilsOnduleur onduleur={{ disponible: true, onduleurs: [o], choisi: o, peutPlacer: false, enDeplacement: false, peutAnnuler: false }} />)
    expect(screen.getByRole('button', { name: 'Déplacer l’onduleur' }).querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  })

  it('R60 O2 — la légende des chaînes est posée AU-DESSUS de la barre d’actions : la barre (5 boutons avec un onduleur) ne la recouvre jamais', async () => {
    servirEtape()
    const carte = rendreEtape({ builderApi: { setAffectationChaines: vi.fn() } })
    const legende = await within(carte).findByRole('group', { name: 'Couleurs des chaînes' })
    const outils = carte.querySelector('.cel-barre-outils')
    expect(outils).not.toBeNull()
    const { readFileSync } = await import('node:fs')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(feuille)
    try {
      const px = (v) => parseFloat(v)
      const barre = getComputedStyle(outils.closest('.cel-barre'))
      // Le bas de la légende est au moins le bas de la barre + la hauteur de ses outils : verticalement, aucun recouvrement.
      expect(px(getComputedStyle(legende).bottom)).toBeGreaterThanOrEqual(px(barre.bottom) + px(getComputedStyle(outils).height))
    } finally {
      feuille.remove()
    }
  })

  it('R60 O2 (lot 25, D5) — au bureau (1 280 et 1 440 px) la barre passe sur DEUX rangées : la légende reste au-dessus de ses 104 px réels, et sa bande ne prend plus les clics de la carte', async () => {
    servirEtape()
    const carte = rendreEtape({ builderApi: { setAffectationChaines: vi.fn() } })
    const legende = await within(carte).findByRole('group', { name: 'Couleurs des chaînes' })
    const outils = carte.querySelector('.cel-barre-outils')
    const bouton = carte.querySelector('.cel-barre-texte')
    expect(outils).not.toBeNull()
    expect(bouton).not.toBeNull()
    const { readFileSync } = await import('node:fs')
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
    // Le corps du bloc `@media (min-width: …)` du bureau, lu dans la feuille responsive (jsdom n'évalue pas les requêtes de média :
    // les règles du bloc sont posées sans leur enveloppe, ce qui revient à un écran assez large).
    const responsive = lire('56-coque-responsive.css')
    const corps = (debut) => {
      let profondeur = 1
      let fin = debut
      while (profondeur > 0 && fin < responsive.length) {
        if (responsive[fin] === '{') profondeur += 1
        else if (responsive[fin] === '}') profondeur -= 1
        fin += 1
      }
      return responsive.slice(debut, fin - 1)
    }
    // Le bloc du bureau est celui qui règle la barre : `@media (min-width: N px)` SANS borne haute, qui parle de `.cel-barre-outils`.
    const blocs = [...responsive.matchAll(/@media \(min-width: (\d+)px\) \{/g)]
      .map((m) => ({ largeur: Number(m[1]), texte: corps(m.index + m[0].length) }))
      .filter((m) => m.texte.includes('.cel-barre-outils'))
    expect(blocs).toHaveLength(1)
    expect(blocs[0].largeur).toBeLessThanOrEqual(1280) // couvre 1 280 ET 1 440
    const bureau = blocs[0].texte
    const feuille = document.createElement('style')
    feuille.textContent = `${lire('53-etape-electrique.css')}\n${bureau}`
    document.head.appendChild(feuille)
    document.body.classList.add('cal-coque')
    try {
      // `bottom: calc(28px + 104px + 8px)` : jsdom garde le calc tel quel, la somme des termes en px est faite ici.
      const px = (v) => (String(v).startsWith('calc(')
        ? String(v).slice(5, -1).split('+').reduce((somme, terme) => somme + parseFloat(terme), 0)
        : parseFloat(v))
      const barre = getComputedStyle(outils.closest('.cel-barre'))
      const o = getComputedStyle(outils)
      // Deux rangées de boutons + le padding haut et bas + l'écart entre rangées + la bordure (1 px de chaque côté).
      expect(o.flexWrap).toBe('wrap')
      // ACAL1804 (lot 65) — maquette v2 (Electrique.dc.html) : la barre sur UNE rangée fait 56 px (vu en direct : 58).
      expect(px(getComputedStyle(bouton).height) + px(o.paddingTop) + px(o.paddingBottom) + 2).toBe(56)
      const deuxRangees = 2 * px(getComputedStyle(bouton).height) + px(o.rowGap) + px(o.paddingTop) + px(o.paddingBottom) + 2
      expect(deuxRangees).toBe(102) // 2 × 44 + 2 + 5 + 5 + 2 (104 avant ACAL1804 : 6 px de marge haute et basse)
      expect(px(getComputedStyle(legende).bottom)).toBeGreaterThanOrEqual(px(barre.bottom) + deuxRangees)
      // Le bas de la légende n'est pas non plus poussé hors de sa borne : elle reste bornée sous la pastille de synthèse.
      expect(getComputedStyle(legende).maxHeight).toBe('calc(100% - 234px)') // 140 + 16 + 62 (pastille) + 16
      // Clics : la bande transparente de la barre laisse passer vers la carte ; ses enfants les gardent.
      expect(barre.pointerEvents).toBe('none')
      expect(getComputedStyle(outils).pointerEvents).toBe('auto')
    } finally {
      document.body.classList.remove('cal-coque')
      feuille.remove()
    }
  })

  it('carte : un câble non mesuré garde sa ligne et DIT pourquoi (jamais une longueur inventée) ; sans constructeur, aucune légende', async () => {
    const r = resultat()
    r.troncons = null
    servirEtape({ r })
    const carte = rendreEtape()
    const pastille = await within(carte).findByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(pastille).toHaveTextContent('Chaînes'))
    // Maquette : la case « Câble côté panneaux » est toujours là ; sans cheminement tracé, un tiret et une raison courte (Rejeu 24,
    // ACAL2028 : le moteur du calepinage ne suppose aucune longueur côté panneaux), le motif replié ; jamais un chiffre.
    r.longueurs = { dc: null, ac: null, source_dc: 'defaut' }
    servirEtape({ r }); cleanup()
    const p2 = await within(rendreEtape()).findByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(p2).toHaveTextContent('Câble côté panneaux—non tracé'))
    const repli = p2.querySelector('details:not([open])')
    expect(repli.querySelector('summary')).toHaveTextContent(/^non tracé$/)
    expect(repli).toHaveTextContent('Aucun cheminement tracé sur ce plan. Longueur inconnue de la simulation : la perte de ce câble y est supposée, ou non comptée')
    expect([...p2.children].map((n) => n.textContent.replace(repli.textContent, ''))).not.toContainEqual(expect.stringContaining('Longueur inconnue'))
    expect(pastille.textContent).not.toMatch(/\d+\s*m(?![a-zé])/)
    expect(within(carte).queryByRole('group', { name: 'Couleurs des chaînes' })).toBeNull()
  })

  it('« Raccorder automatiquement » envoie l’affectation automatique ; un refus du serveur est affiché tel quel', async () => {
    servirEtape()
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValueOnce({
      response: { data: { affectation_manuelle: 'Aucun onduleur désigné : chaînage impossible.' } } })
    const carte = rendreEtape()
    fireEvent.click(await within(carte).findByRole('button', { name: 'Raccorder automatiquement' }))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
      .toHaveBeenCalledWith(7, { affectation_manuelle: [] }, expect.objectContaining(avecJeton(JETON_LU))))
    expect(await within(carte).findByText('Aucun onduleur désigné : chaînage impossible.')).toBeTruthy()
  })

  it('S3 — « Raccorder automatiquement » lancé depuis l’éditeur d’affectation relit le résultat (plus d’ancien état jusqu’au rechargement)', async () => {
    const avant = resultat()
    const apres = resultat()
    apres.electrique.affectation.forEach((l) => { if (l.chaine != null) l.chaine = 3 })
    let reclame = false
    servirEtape({ r: avant })
    calepinageApi.calepinages.resultat.mockImplementation(() => Promise.resolve({ data: reclame ? apres : avant }))
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { modules_sous_seuil: [] } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockImplementation(() => {
      reclame = true
      return Promise.resolve({ data: apres })
    })
    const carte = rendreEtape()
    fireEvent.click(await within(carte).findByRole('button', { name: 'Modifier une chaîne' }))
    const legende = await screen.findByTestId('cal234-legende')
    await waitFor(() => expect(legende).toHaveTextContent('Chaîne 1'))
    fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))
    // Lot 20 — le raccordement réussi ramène au verdict (l'éditeur se ferme) : le résultat est RELU, plus d'ancien état.
    expect(await screen.findByTestId('cal-elec-onduleur')).toBeTruthy()
    expect(screen.queryByTestId('cal234-legende')).toBeNull()
    expect(reclame).toBe(true)
    await waitFor(() => expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(1))
  })

  describe('D-ACAL-157 — désigner une batterie (sélecteur à côté de celui de l’onduleur)', () => {
    beforeEach(() => { calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} }) })
    const entreeAvec = ({ hybride, batterie = null }) => {
      const e = entree()
      e.materiel.onduleur.hybride = hybride
      e.entree.batterie = batterie
      return e
    }

    it('onduleur réseau, aucune batterie désignée : aucun sélecteur de batterie', async () => {
      servirEtape({ e: entreeAvec({ hybride: false }) })
      rendreEtape()
      await screen.findByTestId('cal-elec-onduleur')
      expect(screen.queryByTestId('cal-elec-batterie')).toBeNull()
      expect(screen.queryByTestId('cal-elec-batterie-inapplicable')).toBeNull()
    })

    it('onduleur hybride : la carte Batterie (absente de la maquette) est rangée APRÈS le Schéma, jamais entre l’onduleur et les contrôles', async () => {
      servirEtape({ e: entreeAvec({ hybride: true, batterie: { packs: 2, strategie: 'autoconsommation' } }) })
      rendreEtape()
      await screen.findByTestId('cal-elec-batterie')
      const ecran = screen.getByTestId('cal-etape-electrique-ecran')
      const blocs = [...ecran.children].map((n) => n.getAttribute('data-testid'))
      expect(blocs.indexOf('cal-elec-schema-voir')).toBeGreaterThan(-1)
      expect(blocs.indexOf('cal-elec-batterie')).toBeGreaterThan(blocs.indexOf('cal-elec-schema-voir'))
      // L'ordre visuel dans la feuille de style (`order`) est tenu par themeAtelier.test.mjs.
    })

    it('onduleur hybride : sélecteur « Aucune » par défaut, candidats sans prix ; le choix envoie l’objet batterie COMPLET', async () => {
      servirEtape({ e: entreeAvec({ hybride: true, batterie: { packs: 2, strategie: 'autoconsommation' } }) })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie')
      const choix = within(carte).getByRole('combobox')
      expect(choix).toHaveValue('')
      expect(within(carte).getByRole('option', { name: 'Aucune' })).toBeTruthy()
      expect(carte.textContent).not.toMatch(/MAD|DH|prix/i)
      const lectures = calepinageApi.calepinages.entreeElectrique.mock.calls.length
      fireEvent.change(choix, { target: { value: '905' } })
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledWith(
        7, { batterie: { packs: 2, strategie: 'autoconsommation', produit: 905 } }, expect.objectContaining(avecJeton(JETON_LU))))
      await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique.mock.calls.length).toBeGreaterThan(lectures))
    })

    it('un refus du serveur (onduleur non hybride) est dit tel quel sous le sélecteur', async () => {
      servirEtape({ e: entreeAvec({ hybride: true }) })
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValueOnce({
        response: { data: { 'batterie.produit': 'L’onduleur désigné n’est pas un onduleur hybride.' } } })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie')
      fireEvent.change(within(carte).getByRole('combobox'), { target: { value: '905' } })
      expect(await within(carte).findByRole('alert')).toHaveTextContent('n’est pas un onduleur hybride')
    })

    it('batterie désignée puis onduleur devenu non hybride : l’écran le dit, propose de la retirer, ne l’efface pas', async () => {
      servirEtape({ e: entreeAvec({ hybride: false, batterie: { produit: 905, packs: 3 } }) })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie-inapplicable')
      expect(carte).toHaveTextContent('la batterie « Batterie 5,1 kWh (exemple) » ne s’applique plus')
      expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
      fireEvent.click(within(carte).getByRole('button', { name: 'Retirer la batterie' }))
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
        .toHaveBeenCalledWith(7, { batterie: null }, expect.objectContaining(avecJeton(JETON_LU))))  // plus rien d'autre de saisi : retour à « jamais désignée »
    })

    it('retirer une batterie dont la déclaration porte d’autres saisies garde ces saisies, sans produit ni packs', async () => {
      servirEtape({ e: entreeAvec({ hybride: true, batterie: { produit: 905, packs: 2, strategie: 'autoconsommation' } }) })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie')
      fireEvent.change(within(carte).getByRole('combobox'), { target: { value: '' } })
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
        .toHaveBeenCalledWith(7, { batterie: { strategie: 'autoconsommation', produit: null } }, expect.objectContaining(avecJeton(JETON_LU))))
    })

    it('première désignation : `packs` part explicitement (1) pour que stocké, écran et dessin comptent pareil', async () => {
      servirEtape({ e: entreeAvec({ hybride: true }) })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie')
      fireEvent.change(within(carte).getByRole('combobox'), { target: { value: '905' } })
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
        .toHaveBeenCalledWith(7, { batterie: { produit: 905, packs: 1 } }, expect.objectContaining(avecJeton(JETON_LU))))
    })

    it('sans batterie désignée mais avec une ligne batterie au devis : la carte le dit, jamais un « Aucune » muet', async () => {
      const e = entreeAvec({ hybride: true })
      e.candidats.batterie_du_devis = { produit_id: 905, designation: 'Batterie du devis', packs: 3 }
      servirEtape({ e })
      rendreEtape()
      const note = await screen.findByTestId('cal-elec-batterie-du-devis')
      expect(note).toHaveTextContent('le schéma montre la batterie du devis (« Batterie du devis », 3 unités)')
    })

    it('ancienne entrée sans packs : la carte affiche ce que le dessin compte (la quantité du devis), pas 1', async () => {
      const e = entreeAvec({ hybride: true, batterie: { produit: 905 } })
      e.candidats.batterie_du_devis = { produit_id: 905, designation: 'Batterie du devis', packs: 3 }
      servirEtape({ e })
      rendreEtape()
      expect(await screen.findByTestId('cal-elec-batterie-packs')).toHaveTextContent('3 batteries')
    })

    it('une batterie que le juge dit incompatible est grisée avec SES raisons ; « inconnu » reste proposée', async () => {
      const e = entreeAvec({ hybride: true })
      e.candidats.batteries = [
        { id: 905, libelle: 'Batterie 48 V', marque: 'M', favori: false, fiche_complete: true, champs_manquants: [],
          compatibilite: { statut: 'incompatible', raisons: ['tension nominale 48 V hors de la plage 150-500 V'] } },
        { id: 906, libelle: 'Batterie sans tension', marque: 'M', favori: false, fiche_complete: true, champs_manquants: [],
          compatibilite: { statut: 'inconnu', raisons: ['tension nominale inconnue'] } },
      ]
      servirEtape({ e })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie')
      const incompatible = within(carte).getByRole('option', { name: /Batterie 48 V — incompatible : tension nominale 48 V hors de la plage 150-500 V/ })
      expect(incompatible).toBeDisabled()
      expect(within(carte).getByRole('option', { name: 'Batterie sans tension (M)' })).not.toBeDisabled()
    })

    it('batterie désignée : le nombre de batteries se règle par pas, avec l’objet complet', async () => {
      servirEtape({ e: entreeAvec({ hybride: true, batterie: { produit: 905, packs: 2, couplage: 'dc' } }) })
      rendreEtape()
      const carte = await screen.findByTestId('cal-elec-batterie')
      expect(within(carte).getByTestId('cal-elec-batterie-packs')).toHaveTextContent('2 batteries')
      // R41-7 — les deux pas portent la classe à cible de 44 px (largeur gardée par themeAtelier.test.mjs).
      for (const nom of ['Une batterie de moins', 'Une batterie de plus']) {
        expect(within(carte).getByRole('button', { name: nom })).toHaveClass('cel-pas')
      }
      fireEvent.click(within(carte).getByRole('button', { name: 'Une batterie de plus' }))
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
        .toHaveBeenCalledWith(7, { batterie: { produit: 905, packs: 3, couplage: 'dc' } }, expect.objectContaining(avecJeton(JETON_LU))))
    })
  })

  describe('S3 — « Raccorder automatiquement » depuis l’éditeur : brouillon non enregistré', () => {
    const ouvrirEditeur = async () => {
      servirEtape()
      calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { modules_sous_seuil: [] } })
      calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: resultat() })
      const carte = rendreEtape()
      fireEvent.click(await within(carte).findByRole('button', { name: 'Modifier une chaîne' }))
      await screen.findByTestId('cal234-ecran')
      return carte
    }
    const salirLEditeur = () => {
      fireEvent.pointerDown(screen.getByTestId('cal234-module-z2#3'))
      fireEvent.pointerUp(screen.getByTestId('cal234-module-z2#3'))
      fireEvent.change(screen.getByTestId('cal234-champ-chaine'), { target: { value: '2' } })
      fireEvent.change(screen.getByTestId('cal234-champ-mppt'), { target: { value: '2' } })
      fireEvent.change(screen.getByTestId('cal234-champ-onduleur'), { target: { value: '1' } })
      fireEvent.click(screen.getByTestId('cal234-affecter'))
    }

    it('éditeur propre, aucune ligne manuelle enregistrée : aucune confirmation, l’envoi part (comme avant)', async () => {
      const carte = await ouvrirEditeur()
      fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalled())
      expect(within(carte).queryByText(/Confirmez pour continuer/)).toBeNull()
    })

    it('ACAL1516 — enregistrer l’affectation à la main relit le résultat de la carte sans quitter l’éditeur', async () => {
      await ouvrirEditeur()
      salirLEditeur()
      const lectures = calepinageApi.calepinages.resultat.mock.calls.length
      fireEvent.click(await screen.findByTestId('cal234-enregistrer'))
      await screen.findByTestId('cal234-enregistre')
      await waitFor(() => expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(lectures))
    })

    it('éditeur avec brouillon : la barre demande confirmation, rien n’est envoyé ; confirmer envoie puis relit', async () => {
      const carte = await ouvrirEditeur()
      salirLEditeur()
      expect(await screen.findByTestId('cal234-enregistrer')).not.toBeDisabled()
      const lectures = calepinageApi.calepinages.resultat.mock.calls.length
      fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))
      expect(await within(carte).findByText(/modifications non enregistrées seront perdues/)).toBeTruthy()
      expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
      fireEvent.click(within(carte).getByRole('button', { name: 'Confirmer : perdre mes modifications' }))
      await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(lectures))
    })
  })

  it('« Modifier une chaîne » ouvre l’écran d’affectation existant dans le panneau, avec un retour', async () => {
    servirEtape()
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { modules_sous_seuil: [] } })
    const carte = rendreEtape()
    fireEvent.click(await within(carte).findByRole('button', { name: 'Modifier une chaîne' }))
    expect(await screen.findByTestId('cal234-ecran')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Raccordement' }))
    expect(await screen.findByTestId('cal-elec-onduleur')).toBeTruthy()
  })

  it('lot 20 — après « Raccorder automatiquement » depuis l’éditeur de chaîne, le panneau revient au verdict', async () => {
    servirEtape()
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { modules_sous_seuil: [] } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: { electrique: {
      affectation: [{ module: 'm1', chaine: 1 }], verdicts: [],
    } } })
    const carte = rendreEtape()
    fireEvent.click(await within(carte).findByRole('button', { name: 'Modifier une chaîne' }))
    expect(await screen.findByTestId('cal234-ecran')).toBeTruthy()
    fireEvent.click(within(carte).getByRole('button', { name: 'Raccorder automatiquement' }))
    expect(await screen.findByTestId('cal-elec-onduleur')).toBeTruthy()
    expect(screen.queryByTestId('cal234-ecran')).toBeNull()
  })

  it('ACAL1317 — après un geste sur l’onduleur, l’ANCIENNE longueur n’est pas montrée tant que l’atelier n’est pas enregistré et relu', async () => {
    servirEtape()
    const origine = [-7.6, 33.5]
    const m = (Math.PI / 180) * 6378137
    const versLngLat = (e, n) => [origine[0] + e / (m * Math.cos((origine[1] * Math.PI) / 180)), origine[1] + n / m]
    const couche = creerCoucheElectrique({
      electrical: null, sceneOrigin: origine, activeAreaId: 'z1',
      areas: [{ id: 'z1', renderPlan: { pack: { origin: origine, azimuthDeg: 180, ringENU: [[0, 0], [20, 0], [20, 12], [0, 12]] },
        grid: { rowWidthM: 2, panels: [3, 5, 7, 9].map((cx) => ({ cx, cy: 6 })) } } }],
    })
    const builderApi = { setAffectationChaines: vi.fn(), electrique: couche }
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    const coque = { noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }
    const arbre = (enregistreLe) => (
      <MemoryRouter initialEntries={['/calepinage/7']}>
        <Routes>
          <Route path="/calepinage/:id" element={(
            <ContexteCoque.Provider value={coque}>
              <EtapeElectrique calepinageId={7} builderApi={builderApi} enregistreLe={enregistreLe}
                action={{ libelle: 'Voir les résultats', onClick: () => {} }} />
            </ContexteCoque.Provider>
          )} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(arbre('T0'))
    const pastille = await within(surCarte).findByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(pastille).toHaveTextContent('Câble côté panneaux30 m'))
    fireEvent.click(within(surCarte).getByRole('button', { name: 'Placer l’onduleur' }))
    act(() => { couche.clicCarte(versLngLat(19, 2)) })
    expect(pastille).toHaveTextContent('Câble côté panneauxà mesurer à l’enregistrement')
    expect(pastille).not.toHaveTextContent('30 m')
    expect(within(surCarte).getByTestId('cal-elec-cable-provenance')).toHaveTextContent('tracé proposé le long des rangées (position de l’onduleur)')
    // L'atelier est enregistré : tant que le résultat n'est pas RELU, l'ancien chiffre reste retenu.
    let servir
    calepinageApi.calepinages.resultat.mockReturnValueOnce(new Promise((r) => { servir = r }))
    rerender(arbre('T1'))
    expect(pastille).toHaveTextContent('à mesurer à l’enregistrement')
    const relu = resultat()
    relu.troncons.troncons = relu.troncons.troncons.map((t) => (t.cote === 'dc' ? { ...t, longueur_m: 21 } : t))
    await act(async () => { servir({ data: relu }) })
    await waitFor(() => expect(pastille).toHaveTextContent('Câble côté panneaux42 m'))
  })

  it('liaison DC tracée — la longueur que la simulation compte sous « Câble côté panneaux », retenue après un geste, relue après l’enregistrement', async () => {
    // Le fragment COMMITTÉ du contrat : 28 m = 3 m dans le pan + 19 m de tracé + 6 m de descente saisie.
    const liaison = exempleContrat('calepinage', 'calepinage_resultat', 'liaison_dc_tracee')
    servirEtape({ r: { ...resultat(), simule: true, simulation_perimee: false, longueurs: structuredClone(liaison.longueurs) } })
    const origine = [-7.6, 33.5]
    const m = (Math.PI / 180) * 6378137
    const versLngLat = (e, n) => [origine[0] + e / (m * Math.cos((origine[1] * Math.PI) / 180)), origine[1] + n / m]
    const couche = creerCoucheElectrique({
      electrical: null, sceneOrigin: origine, activeAreaId: 'z1',
      areas: [{ id: 'z1', renderPlan: { pack: { origin: origine, azimuthDeg: 180, ringENU: [[0, 0], [20, 0], [20, 12], [0, 12]] },
        grid: { rowWidthM: 2, panels: [3, 5, 7, 9].map((cx) => ({ cx, cy: 6 })) } } }],
    })
    const builderApi = { setAffectationChaines: vi.fn(), electrique: couche }
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    const coque = { noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }
    const arbre = (enregistreLe) => (
      <MemoryRouter initialEntries={['/calepinage/7']}>
        <Routes>
          <Route path="/calepinage/:id" element={(
            <ContexteCoque.Provider value={coque}>
              <EtapeElectrique calepinageId={7} builderApi={builderApi} enregistreLe={enregistreLe}
                action={{ libelle: 'Voir les résultats', onClick: () => {} }} />
            </ContexteCoque.Provider>
          )} />
        </Routes>
      </MemoryRouter>
    )
    const { rerender } = render(arbre('T0'))
    const ligne = await within(surCarte).findByTestId('cal-elec-cable-simulation')
    expect(ligne).toHaveTextContent('La simulation compte 28 m (tracé du plan et longueurs saisies — une longueur saisie l’emporte sur le plan)')
    expect(ligne).toHaveTextContent('+ 6 m descente verticale (saisie)')
    // ACAL1830 (R48) — la pastille reste compacte : elle ne dépasse pas la scène moins la pile de zoom (44 + 16 + 12 px),
    // et la phrase de provenance passe à la ligne sous les trois cases au lieu de les élargir (feuille réelle chargée).
    const { readFileSync } = await import('node:fs')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(feuille)
    try {
      const pastilleCss = getComputedStyle(within(surCarte).getByTestId('cal-sur-carte-resume'))
      expect(pastilleCss.maxWidth).toBe('calc(100% - 88px)')
      expect(pastilleCss.flexWrap).toBe('wrap')
      expect(pastilleCss.whiteSpace).toBe('normal')
      const provenanceCss = getComputedStyle(ligne)
      expect(provenanceCss.flexBasis).toBe('100%')
      expect(provenanceCss.width).toBe('0px')
      expect(provenanceCss.minWidth).toBe('100%')
      expect(getComputedStyle(ligne.parentElement).display).toBe('contents')
    } finally {
      feuille.remove()
    }
    // Un geste sur l'onduleur : la longueur comptée décrit l'ANCIEN tracé, elle n'est plus montrée.
    fireEvent.click(within(surCarte).getByRole('button', { name: 'Placer l’onduleur' }))
    act(() => { couche.clicCarte(versLngLat(19, 2)) })
    expect(within(surCarte).getByTestId('cal-sur-carte-resume')).toHaveTextContent('à mesurer à l’enregistrement')
    expect(within(surCarte).queryByTestId('cal-elec-cable-simulation')).toBeNull()
    // Enregistré, pas encore relu : toujours retenue.
    let servir
    calepinageApi.calepinages.resultat.mockReturnValueOnce(new Promise((r) => { servir = r }))
    rerender(arbre('T1'))
    expect(within(surCarte).queryByTestId('cal-elec-cable-simulation')).toBeNull()
    // Relu : le document a changé, la simulation rangée est périmée — la longueur est celle que la PROCHAINE comptera.
    const relu = { ...resultat(), simule: false, simulation_perimee: true, longueurs: structuredClone(liaison.longueurs) }
    relu.longueurs.dc.valeur_m = 33
    await act(async () => { servir({ data: relu }) })
    const relue = await within(surCarte).findByTestId('cal-elec-cable-simulation')
    expect(relue).toHaveTextContent('La simulation comptera 33 m')
  })

  it('L66R-G1-02 — conception en recalcul : ni chaînes ni onduleur de l’ancienne version, « en cours de calcul », puis le résultat relu seul', async () => {
    // Juste après « Enregistrer » : la conception est périmée et sa relance tourne — l'affectation servie (2 chaînes) et
    // l'onduleur « moteur » sont ceux de l'ANCIENNE version ; ils basculeraient seuls ~20 s plus tard.
    const enRecalcul = resultat()
    enRecalcul.conception = { ...(enRecalcul.conception ?? {}), en_recalcul: true }
    const e = entree()
    expect(e.materiel.onduleur.provenance).toBe('moteur')
    servirEtape({ r: enRecalcul, e })
    const builderApi = { setAffectationChaines: vi.fn() }
    const carte = rendreEtape({ builderApi })
    const statut = await screen.findByTestId('cal-elec-en-recalcul')
    expect(statut).toHaveTextContent('Raccordement en cours de calcul : les chaînes et l’onduleur s’afficheront dès que le calcul sera fini.')
    // Le NOM affiché (la liste des candidats du sélecteur et le devis lié, eux, ne viennent pas de la conception).
    const nom = () => screen.getByTestId('cal-elec-onduleur').querySelector('.cel-choix-nom')
    await waitFor(() => expect(nom()).toHaveTextContent('Onduleur en cours de calcul'))
    expect(screen.getByTestId('cal-elec-onduleur').querySelector('.cel-choix-ligne')).toBeNull()
    expect(within(carte).queryByTestId('cal-sur-carte-resume')).toBeNull()
    expect(within(carte).queryByRole('group', { name: 'Couleurs des chaînes' })).toBeNull()
    expect(builderApi.setAffectationChaines).toHaveBeenCalledWith(null, 'chaine')
    expect(builderApi.setAffectationChaines.mock.calls.some(([lignes]) => Array.isArray(lignes))).toBe(false)
    // La relance a rangé sa version : l'écran la relit SANS geste et montre enfin le raccordement servi.
    const fini = resultat()
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: fini })
    await waitFor(() => expect(screen.queryByTestId('cal-elec-en-recalcul')).toBeNull(), { timeout: 4000 })
    expect(await within(carte).findByTestId('cal-sur-carte-resume')).toBeTruthy()
    await waitFor(() => expect(nom()).toHaveTextContent('Onduleur hybride 10 kW (exemple)'))
    expect(builderApi.setAffectationChaines).toHaveBeenLastCalledWith(fini.electrique.affectation, 'chaine')
  })
})

/* ACAL737 — l'histogramme d'écrêtage est monté dans le verdict électrique (expert, simulé). */
describe('ACAL737 — histogramme d’écrêtage monté dans VerdictElectrique', () => {
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  afterEach(() => { try { localStorage.removeItem(CLE_EXPERT) } catch { /* sans stockage */ } })

  it('ACAL737 — expert, résultat simulé avec l’exemple du contrat : la carte « acal737-carte » est atteignable', async () => {
    localStorage.setItem(CLE_EXPERT, '1')
    const r = exempleContrat('calepinage', 'calepinage_resultat')
    r.simule = true
    r.simulation_perimee = false
    r.cascade = {
      etapes: [{
        etape: 'ecretage', motif_omission: '',
        entree: exempleContrat('calepinage', 'calepinage_pertes_cascade', 'exemple_entrees_onduleur').ecretage,
      }],
    }
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: r })
    calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: { publication: null, manquantes: [] } })
    render(<MemoryRouter><VerdictElectrique calepinageId={7} /></MemoryRouter>)
    expect(await screen.findByTestId('acal737-carte')).toHaveTextContent('9,5 %')
  })
})
