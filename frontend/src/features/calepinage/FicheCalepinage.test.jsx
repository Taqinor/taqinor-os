import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { documentContrat, exempleContrat } from '../../test/fixtures/contractSamples'

// CALX26 — les deux portes réelles (`views/archivage.py`) sont mockées : ce
// test prouve le GESTE de l'écran, jamais le serveur (qui a ses propres tests,
// `tests/test_cal208_archiver.py`).
// Rendu hors Provider : le droit d'écrire les réglages de la société (ACAL893) est accordé.
vi.mock('./commun/useReglagesSociete', () => ({ usePeutReglerSociete: () => true }))

// ACAL2107 — le droit de lister les responsables assignables (route réservée du CRM, `IsResponsableOrAdmin` + un code
// `crm_*`) est celui que le serveur sert au front : ici il est accordé par défaut, retiré dans le cas « sans droit ».
const droits = vi.hoisted(() => ({ assignables: true, admin: true }))
vi.mock('../../hooks/useHasPermission', () => ({
  useCanListAssignableUsers: () => droits.assignables,
  useIsAdmin: () => droits.admin,
}))

vi.mock('../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      archiver: vi.fn(),
      restaurerCorbeille: vi.fn(),
      // CALX33 — la fabrique CRUD partagée (`api/resource.js`) : PATCH sur
      // `/calepinage/calepinages/<id>/`.
      update: vi.fn(),
      get: vi.fn(),
      // CALX42 — le drapeau « modèle » : sa LECTURE (CAL246) et ses deux
      // portes d'écriture (`views/bibliotheque.py`).
      modeles: vi.fn(),
      marquerModele: vi.fn(),
      demarquerModele: vi.fn(),
      // CALX35 — la porte HTTP du service de copie CAL14.
      dupliquer: vi.fn(),
      designContext: vi.fn(), // la relecture de « archivé » (`raison_lecture_seule`)
    },
  },
}))

// ACAL181 — la liste des responsables assignables et la recherche de leads
// (lectures crm de la fiche) ; le serveur de calepinage reste mocké ci-dessus.
vi.mock('../../api/crmApi', () => ({
  default: { getAssignableUsers: vi.fn(), getLeads: vi.fn(), searchClients: vi.fn() },
}))

// ACAL294 — les définitions de champs personnalisés (registre `customfields`)
// que `CustomFieldsInput` lit pour le module « calepinage ».
vi.mock('../../api/customFieldsApi', () => ({
  default: { getDefs: vi.fn() },
}))

/* ============================================================================
   CAL17 (moitié écran) — L'ÉCRAN LIT TOUT L'AGRÉGAT, ou il rougit.
   ----------------------------------------------------------------------------
   La moitié SERVEUR est déjà là (`views/calepinages.py::detail_calepinage`,
   `forme_serveur: complete`, vérifiée par `scripts/check_api_shapes.py`). Rien
   ne garantissait en face que l'écran en lise une seule clé — et un agrégat que
   personne ne lit se périme en silence, exactement comme les neuf chemins AO
   appelés sous aucune route (03/08/2026).

   CE TEST PARCOURT LE CONTRAT. Il ne cite aucune clé à la main : il lit
   `Object.keys(exemple)` du fichier COMMITTÉ et exige un rendu pour chacune. Le
   jour où le serveur publie une vingt-septième clé, ce test la réclame.

   IL VÉRIFIE AUSSI LA DISCIPLINE DU NULL, celle que le contrat impose : sur
   `exemple_vide`, une grandeur non mesurée vaut `null` — l'écran rend « — » et
   JAMAIS un `0`, qui ferait lire « aucune version » là où rien n'a encore été
   enregistré.
   ========================================================================== */

// CALX35 — `MemoryRouter` et `Link` restent RÉELS (les tests de liens du
// contrat les exigent) ; seule la navigation impérative est observée.
const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

import calepinageApi from '../../api/calepinageApi'
import crmApi from '../../api/crmApi'
import customFieldsApi from '../../api/customFieldsApi'
import FicheCalepinage from './FicheCalepinage'

const DOC = documentContrat('calepinage', 'calepinage_detail')
const DETAIL = exempleContrat('calepinage', 'calepinage_detail')
const DETAIL_VIDE = exempleContrat('calepinage', 'calepinage_detail',
  'exemple_vide')

// L'échantillon committé sert `peut_supprimer: false` (devis lié) : le
// parcours d'archivage se joue sur un calepinage que le serveur DÉCLARE
// archivable.
const ARCHIVABLE = {
  ...DETAIL,
  permissions: { ...DETAIL.permissions, peut_supprimer: true },
}

// ACAL966 — `id` et `statut` restent SERVIS par le contrat mais ne sont plus rendus (l'identifiant est dans
// l'adresse, le statut se lit en mots par `statut_libelle`) : les autres clés sont toutes rendues.
// ACAL1005 — `etat_conception` (+ motif) : lus par l'atelier (bandeau ACAL1007), pas par la fiche.
// T4-X3-016 (lot 8) — `responsable_sans_acces` n'a pas de champ à lui : il ne parle que VRAI, sous le champ
// Responsable (`cal-fiche-responsable-sans-acces`, test dédié plus bas).
// Lot 42 (R42-12) — `pans_optimisables` : lu par l'onglet « Optimiser » (`atelier/PanneauOptimiser.jsx`, choix du pan
// et motif d'un pan non optimisable), pas par la fiche.
const NON_RENDUES = ['id', 'statut', 'etat_conception', 'etat_conception_motif', 'responsable_sans_acces', 'pans_optimisables',
  'devis_refus_connu', // ACAL2112 — dit par le bouton du devis
  'dernier_balayage', // Lot 63 (R27-8) — relu par l'onglet « Optimiser » (`atelier/PanneauOptimiser.jsx`)
  'balayage_tour', // Lot 63 — la durée d'un tour de balayage, dite par l'onglet « Optimiser »
  'saisie_electrique_le'] // ACAL2177 — lue par l'en-tête de l'atelier (`atelier/coque/CoqueAtelier.jsx`)
const CLES = Object.keys(DOC.exemple).filter((cle) => !NON_RENDUES.includes(cle))

const rendre = (detail) => render(
  <MemoryRouter><FicheCalepinage detail={detail} /></MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  droits.assignables = true
  // CALX42 — par défaut, la fiche lit la liste des modèles au montage : ce
  // calepinage-ci n'en est pas un.
  calepinageApi.calepinages.modeles.mockResolvedValue({ data: [] })
  crmApi.getAssignableUsers.mockResolvedValue({ data: [
    { id: 1, username: 'essai' }, { id: 7, username: 'sami' },
  ] })
  customFieldsApi.getDefs.mockResolvedValue({ data: [] })
})
afterEach(() => { cleanup() })

describe('FERMETURE — « Vous pouvez » ne dit que le possible', () => {
  it('atelier fermé ou variante : ni « modifier » ni « retenir une variante » ; « archiver » reste (son bouton est là)', () => {
    const detail = { ...DETAIL, permissions: { peut_modifier: true, peut_retenir_variante: true, peut_supprimer: true } }
    render(<MemoryRouter><FicheCalepinage detail={detail} lectureSeule /></MemoryRouter>)
    expect(screen.getByTestId('cal-fiche-permissions').textContent).toBe('Vous pouvezarchiver')
  })
})

describe('FicheCalepinage — T4-X3-016 le menu Responsable connaît le lead', () => {
  it('relit les responsables possibles AVEC le lead du calepinage', async () => {
    rendre(DETAIL)
    await waitFor(() => expect(crmApi.getAssignableUsers)
      .toHaveBeenCalledWith({ permission: 'calepinage_voir', lead: DETAIL.lead.id }))
  })
})

describe('FicheCalepinage — ACAL2107 la route réservée n\'est pas lue sans droit', () => {
  it('un compte qui ne peut pas lister les responsables assignables ne les demande pas (plus de 403 à l\'ouverture)', async () => {
    droits.assignables = false
    rendre(DETAIL)
    await screen.findByTestId('cal-fiche-responsable')
    await new Promise((r) => setTimeout(r, 30))
    expect(crmApi.getAssignableUsers).not.toHaveBeenCalled()
  })
})

describe('FicheCalepinage — T4-X3-016 un responsable qui ne peut pas ouvrir le calepinage', () => {
  it('le serveur le dit (`responsable_sans_acces`) : la fiche le nomme sous le champ Responsable', () => {
    rendre({ ...DETAIL, responsable_sans_acces: true })
    const phrase = screen.getByTestId('cal-fiche-responsable-sans-acces')
    expect(phrase).toHaveTextContent(
      `${DETAIL.responsable.nom_complet} est responsable de ce calepinage mais ne peut pas l'ouvrir`)
    expect(phrase).toHaveTextContent('Choisissez un autre responsable.')
    expect(within(screen.getByTestId('cal-fiche-responsable')).getByTestId('cal-fiche-responsable-sans-acces'))
      .toBe(phrase)
  })

  it('faux, ou sans responsable : rien n’est dit', () => {
    rendre(DETAIL)
    expect(screen.queryByTestId('cal-fiche-responsable-sans-acces')).toBeNull()
    cleanup()
    rendre({ ...DETAIL, responsable: null, responsable_sans_acces: true })
    expect(screen.queryByTestId('cal-fiche-responsable-sans-acces')).toBeNull()
  })
})

describe('FicheCalepinage — l’agrégat CAL17 est lu EN ENTIER', () => {
  it('rend une clé du contrat, et le contrat en publie bien trente-quatre (vingt-quatre rendues)', () => {
    // Garde de dérive : si le contrat grossit, la liste ci-dessous grossit avec
    // lui et le test suivant exigera le rendu de la nouvelle clé.
    // CIQ136 — `contraintes_site` ; ACAL6 — `custom_data` : 25 clés ; ACAL915 — `surfaces_chiffrables` : 26 ;
    // ACAL966 : 2 ne sont plus rendues (`id`, `statut`) ; lot 42 (R42-12) — `pans_optimisables` : 30 publiées,
    // 6 lues ailleurs (NON_RENDUES) ; ACAL2112 — `devis_refus_connu` : 31 publiées, 7 lues ailleurs ;
    // lot 63 (R27-8) — `dernier_balayage` : 32 publiées, 8 lues ailleurs ; lot 63 — `balayage_tour` : 33, 9 ;
    // ACAL2177 — `saisie_electrique_le` : 34 publiées, 10 lues ailleurs.
    expect(Object.keys(DOC.exemple)).toHaveLength(34)
    expect(NON_RENDUES).toHaveLength(10)
    expect(CLES.length).toBe(24)
  })

  it('ACAL966 — ni « Identifiant technique » ni « Code de statut » ; « Statut » est gardé', () => {
    rendre(DETAIL)

    expect(screen.queryByText('Identifiant technique')).toBeNull()
    expect(screen.queryByText('Code de statut')).toBeNull()
    expect(screen.queryByTestId('cal-fiche-id')).toBeNull()
    expect(screen.queryByTestId('cal-fiche-statut')).toBeNull()
    expect(screen.getByText('Statut')).toBeInTheDocument()
    expect(screen.getByTestId('cal-fiche-statut_libelle')).toHaveTextContent(DETAIL.statut_libelle)
  })

  it.each(CLES)('affiche la clé publiée « %s »', (cle) => {
    rendre(DETAIL)
    expect(screen.getByTestId(`cal-fiche-${cle}`)).toBeInTheDocument()
  })

  it('affiche les valeurs SERVIES, telles quelles', () => {
    rendre(DETAIL)

    expect(screen.getByTestId('cal-fiche-reference'))
      .toHaveTextContent(DETAIL.reference)
    expect(screen.getByTestId('cal-fiche-nom')).toHaveTextContent(DETAIL.nom)
    expect(screen.getByTestId('cal-fiche-statut_libelle'))
      .toHaveTextContent(DETAIL.statut_libelle)
    expect(screen.getByTestId('cal-fiche-cree_par'))
      .toHaveTextContent(DETAIL.cree_par.nom_complet)
    expect(screen.getByTestId('cal-fiche-versions'))
      .toHaveTextContent(String(DETAIL.versions.total))
    expect(screen.getByTestId('cal-fiche-variantes'))
      .toHaveTextContent(`retenue #${DETAIL.variantes.retenue_id}`)
    expect(screen.getByTestId('cal-fiche-layout_present'))
      .toHaveTextContent('Oui')
    expect(screen.getByTestId('cal-fiche-contexte_geographique'))
      .toHaveTextContent(DETAIL.contexte_geographique.ville)
    // CIQ136 — l'assureur déclaré et la règle citée avec sa source.
    expect(screen.getByTestId('cal-fiche-contraintes_site'))
      .toHaveTextContent('FM Global')
    expect(screen.getByTestId('cal-fiche-contraintes_site'))
      .toHaveTextContent(DETAIL.contraintes_site.regles.lanterneau)
  })

  // R81 — l'écran dit la provenance en mots : jamais le code du serveur (`lead_roof_point`, `lead_gps`), jamais un
  // assureur ou un libellé de champ en jargon. Une provenance que l'écran ne sait pas nommer : une phrase en clair.
  describe('R81 — aucun nom technique à l’écran', () => {
    const avecSource = (source) => ({
      ...DETAIL, contexte_geographique: { ...DETAIL.contexte_geographique, source },
    })

    it.each([
      ['lead_roof_point', 'épingle posée par le client'],
      ['lead_gps', 'coordonnées GPS du lead'],
    ])('la provenance « %s » se lit « %s »', (code, mots) => {
      rendre(avecSource(code))
      const champ = screen.getByTestId('cal-fiche-contexte_geographique')
      expect(champ).toHaveTextContent(mots)
      expect(champ).not.toHaveTextContent(code)
      expect(champ).not.toHaveTextContent(/source\s*:/)
    })

    it('une provenance inconnue de l’écran : phrase générique, jamais le code', () => {
      rendre(avecSource('origine_future_x'))
      const champ = screen.getByTestId('cal-fiche-contexte_geographique')
      expect(champ).toHaveTextContent('provenance non précisée')
      expect(champ).not.toHaveTextContent('origine_future_x')
    })

    it('un assureur inconnu de l’écran : « Autre assureur », jamais le code', () => {
      rendre({ ...DETAIL, contraintes_site: { ...DETAIL.contraintes_site, assureur: 'assureur_futur_x' } })
      const champ = screen.getByTestId('cal-fiche-contraintes_site')
      expect(champ).toHaveTextContent('Autre assureur')
      expect(champ).not.toHaveTextContent('assureur_futur_x')
    })

    it('la conception se nomme sans jargon : ni « schéma » ni « moteur »', () => {
      rendre(DETAIL)
      expect(screen.getByTestId('cal-fiche-layout_schema_version')).not.toHaveTextContent(/schéma/i)
      expect(screen.getByTestId('cal-fiche-version_moteur')).not.toHaveTextContent(/moteur/i)
    })
  })

  it('les rattachements sont des LIENS vers les écrans qui les portent', () => {
    rendre(DETAIL)

    expect(screen.getByRole('link', { name: DETAIL.lead.nom }))
      .toHaveAttribute('href', `/crm/leads/${DETAIL.lead.id}`)
    expect(screen.getByRole('link', { name: DETAIL.devis.reference }))
      .toHaveAttribute('href', `/ventes/devis/${DETAIL.devis.id}/design`)
    expect(screen.getByRole('link', { name: 'Voir l’aperçu' }))
      .toHaveAttribute('href', DETAIL.image.url)
  })

  it('R92-03 — sans administration, aucun champ interne ; la divergence reste dite', () => {
    droits.admin = false
    try {
      rendre({ ...DETAIL, layout_stale: false })
      for (const cle of ['layout_hash', 'layout_schema_version', 'version_moteur', 'layout_stale']) {
        expect(screen.queryByTestId(`cal-fiche-${cle}`)).toBeNull()
      }
      expect(screen.getByTestId('cal-fiche-layout_present')).toBeInTheDocument()
      cleanup()
      rendre({ ...DETAIL, layout_stale: true })
      expect(screen.getByTestId('cal-fiche-layout_stale')).toHaveTextContent('Resynchroniser')
    } finally {
      droits.admin = true
    }
  })

  // ACAL47 — la péremption compare la conception du calepinage au devis : la
  // cause dite est la DIVERGENCE et le geste qui la résout est nommé.
  it('divergence : libellé Resynchroniser', () => {
    rendre({ ...DETAIL, layout_stale: true, layout_nb_panneaux: 16 })

    const champ = screen.getByTestId('cal-fiche-layout_stale')
    expect(champ).toHaveTextContent('Non — la conception et le devis divergent : Resynchroniser')
    expect(champ).not.toHaveTextContent('le devis a changé')
    expect(screen.getByTestId('cal-fiche-layout_nb_panneaux')).toHaveTextContent('16')
  })

  it('deux horloges, deux libellés : la fiche modifiée et la dernière pose enregistrée ne se confondent plus', () => {
    // L'en-tête de l'atelier dit « Enregistré à HH:MM » (dernière VERSION) ; la fiche, elle, porte `modifie_le`
    // (tout changement de la fiche) : même formateur, deux mesures — le libellé doit le dire.
    rendre({ ...DETAIL, modifie_le: '2026-05-03T01:30:00Z', versions: { ...DETAIL.versions, total: 2, derniere_le: '2026-05-03T00:35:00Z' } })

    expect(screen.getByTestId('cal-fiche-modifie_le')).toHaveTextContent('Fiche modifiée le')
    expect(screen.getByTestId('cal-fiche-modifie_le')).not.toHaveTextContent(/^Modifié le/)
    expect(screen.getByTestId('cal-fiche-versions')).toHaveTextContent('pose enregistrée le')
  })

  it('calepinage NEUF : toutes les clés restent rendues, et « — » jamais « 0 »', () => {
    rendre(DETAIL_VIDE)

    for (const cle of CLES) {
      expect(screen.getByTestId(`cal-fiche-${cle}`)).toBeInTheDocument()
    }
    // Le contrat sert `null` (non mesuré) : l'écran ne publie PAS un zéro.
    expect(DETAIL_VIDE.versions.total).toBeNull()
    expect(screen.getByTestId('cal-fiche-versions')).toHaveTextContent('—')
    expect(screen.getByTestId('cal-fiche-versions')).not.toHaveTextContent('0')
    expect(screen.getByTestId('cal-fiche-variantes')).toHaveTextContent('—')
    expect(screen.getByTestId('cal-fiche-layout_present')).toHaveTextContent('Non')
    // Ni devis, ni client, ni aperçu : aucun lien mort n'est fabriqué.
    expect(screen.getByTestId('cal-fiche-devis')).toHaveTextContent('—')
    expect(screen.getByTestId('cal-fiche-client')).toHaveTextContent('—')
    // CIQ136 — aucune contrainte de site par défaut : « — », jamais FM.
    expect(screen.getByTestId('cal-fiche-contraintes_site')).toHaveTextContent('—')
    // ACAL915 — aucune surface chiffrable : « — », jamais « 0 ».
    expect(screen.getByTestId('cal-fiche-surfaces_chiffrables')).toHaveTextContent('—')
    expect(screen.getByTestId('cal-fiche-surfaces_chiffrables')).not.toHaveTextContent('0')
    expect(screen.queryByRole('link', { name: 'Voir l’aperçu' })).toBeNull()
    // Les permissions de l'exemple vide : modifier + archiver (ACAL120 : le
    // geste « supprimer » est l'archivage), PAS retenir.
    expect(screen.getByTestId('cal-fiche-permissions'))
      .toHaveTextContent('modifier, archiver')
  })

  it('agrégat pas encore lu : rien — jamais une fiche de tirets', () => {
    rendre(null)
    expect(screen.queryByTestId('cal-fiche-calepinage')).toBeNull()
  })
})

/* ============================================================================
   CALX26 — ARCHIVER (confirmation en deux temps) / RESTAURER.
   ----------------------------------------------------------------------------
   Les deux portes existent depuis CAL208 et n'avaient AUCUN consommateur.
   Ce qui est prouvé ici : le premier clic ne fait que demander confirmation,
   le second appelle la porte ; une fois archivé, le seul bouton d'écriture
   restant est « Restaurer » ; un refus du serveur s'affiche SOUS le geste
   fautif, en le nommant.
   ========================================================================== */

const SANS_DROIT = {
  ...DETAIL,
  permissions: { ...DETAIL.permissions, peut_modifier: false },
}

describe('FicheCalepinage — B3 : l’archivage servi par l’atelier (contexte.archive)', () => {
  const monter = (props) => (
    <MemoryRouter><FicheCalepinage detail={ARCHIVABLE} {...props} /></MemoryRouter>
  )

  it('un dossier ouvert archivé le dit, propose « Restaurer » et aucune écriture', () => {
    render(monter({ archiveServie: true }))
    expect(screen.getByTestId('cal-fiche-bandeau-archive')).toBeInTheDocument()
    expect(screen.getByTestId('cal-fiche-restaurer')).toBeEnabled()
    expect(screen.queryByTestId('cal-fiche-archiver')).toBeNull()
  })

  it('archiver puis restaurer font relire la lecture seule à l’atelier', async () => {
    calepinageApi.calepinages.archiver.mockResolvedValue({ data: { archive: true } })
    calepinageApi.calepinages.restaurerCorbeille.mockResolvedValue({ data: { archive: false } })
    const relire = vi.fn()
    render(monter({ onArchivage: relire }))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    expect(relire).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await waitFor(() => expect(relire).toHaveBeenCalledTimes(1))
    await userEvent.click(await screen.findByTestId('cal-fiche-restaurer'))
    await waitFor(() => expect(relire).toHaveBeenCalledTimes(2))
  })

  it('un refus du serveur ne fait rien relire', async () => {
    calepinageApi.calepinages.restaurerCorbeille.mockRejectedValue({ response: { status: 400, data: {} } })
    const relire = vi.fn()
    render(monter({ archiveServie: true, onArchivage: relire }))
    await userEvent.click(screen.getByTestId('cal-fiche-restaurer'))
    await screen.findByTestId('cal-fiche-archivage-erreur')
    expect(relire).not.toHaveBeenCalled()
  })

  it('restauré ailleurs (bandeau de la coque) : la fiche suit le contexte relu', () => {
    const vue = render(monter({ archiveServie: true }))
    vue.rerender(monter({ archiveServie: false }))
    expect(screen.queryByTestId('cal-fiche-bandeau-archive')).toBeNull()
    expect(screen.getByTestId('cal-fiche-archiver')).toBeInTheDocument()
  })
})

describe('CALX26 — archivage et restauration depuis la fiche', () => {
  it('ACON31 — peut_supprimer faux : « Archiver » grisé, la raison dite AVANT le clic', async () => {
    expect(DETAIL.permissions.peut_supprimer).toBe(false)
    rendre(DETAIL)

    const bouton = screen.getByTestId('cal-fiche-archiver')
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('cal-fiche-archiver-indisponible'))
      .toHaveTextContent(DETAIL.devis.reference)
    await userEvent.click(bouton)
    expect(screen.queryByTestId('cal-fiche-archiver-confirmation')).toBeNull()
    expect(calepinageApi.calepinages.archiver).not.toHaveBeenCalled()
  })

  it('ACON31 — peut_supprimer vrai : aucune raison affichée, le bouton est actif', () => {
    rendre(ARCHIVABLE)
    expect(screen.getByTestId('cal-fiche-archiver')).toBeEnabled()
    expect(screen.queryByTestId('cal-fiche-archiver-indisponible')).toBeNull()
  })

  it('premier clic : demande confirmation, n’archive RIEN', async () => {
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))

    expect(screen.getByTestId('cal-fiche-archiver-confirmation'))
      .toBeInTheDocument()
    expect(screen.getByTestId('cal-fiche-archiver')).toHaveTextContent(
      'Confirmer l’archivage')
    expect(calepinageApi.calepinages.archiver).not.toHaveBeenCalled()
  })

  it('second clic : archive, et le bandeau coupe les gestes d’écriture', async () => {
    calepinageApi.calepinages.archiver.mockResolvedValue({
      data: { calepinage: DETAIL.id, archive: true },
    })
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))

    await waitFor(() => expect(calepinageApi.calepinages.archiver)
      .toHaveBeenCalledWith(DETAIL.id))
    expect(await screen.findByTestId('cal-fiche-bandeau-archive'))
      .toBeInTheDocument()
    // Le SEUL bouton d'écriture qui reste.
    expect(screen.queryByTestId('cal-fiche-archiver')).toBeNull()
    expect(screen.getByTestId('cal-fiche-restaurer')).toBeInTheDocument()
  })

  it('« Annuler » remet le bouton dans son état initial', async () => {
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver-annuler'))

    expect(screen.getByTestId('cal-fiche-archiver')).toHaveTextContent('Archiver')
    expect(screen.queryByTestId('cal-fiche-archiver-confirmation')).toBeNull()
    expect(calepinageApi.calepinages.archiver).not.toHaveBeenCalled()
  })

  it('archiver puis restaurer revient à l’état initial', async () => {
    calepinageApi.calepinages.archiver.mockResolvedValue({
      data: { calepinage: DETAIL.id, archive: true },
    })
    calepinageApi.calepinages.restaurerCorbeille.mockResolvedValue({
      data: { calepinage: DETAIL.id, archive: false },
    })
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(await screen.findByTestId('cal-fiche-restaurer'))

    await waitFor(() => expect(calepinageApi.calepinages.restaurerCorbeille)
      .toHaveBeenCalledWith(DETAIL.id))
    expect(await screen.findByTestId('cal-fiche-archiver'))
      .toHaveTextContent('Archiver')
    expect(screen.queryByTestId('cal-fiche-bandeau-archive')).toBeNull()
  })

  it('refus serveur : le motif s’affiche SOUS le geste, qui est nommé', async () => {
    const MOTIF = "Impossible d'archiver un calepinage non enregistré."
    calepinageApi.calepinages.archiver.mockRejectedValue({
      response: { status: 400, data: { calepinage: MOTIF } },
    })
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))

    const bloc = await screen.findByTestId('cal-fiche-archivage-erreur')
    // Le motif du SERVEUR, mot pour mot — jamais un « non enregistré »
    // générique fabriqué par l'écran.
    expect(bloc).toHaveTextContent(MOTIF)
    expect(bloc).toHaveTextContent('Archiver')
    expect(screen.queryByTestId('cal-fiche-bandeau-archive')).toBeNull()
  })

  it('sans le droit de gérer : AUCUN bouton d’écriture n’est proposé', () => {
    rendre(SANS_DROIT)
    expect(screen.queryByTestId('cal-fiche-actions')).toBeNull()
    expect(screen.queryByTestId('cal-fiche-archiver')).toBeNull()
    // La fiche reste entièrement lisible : « lecture seule » n'est pas « rien ».
    expect(screen.getByTestId('cal-fiche-calepinage')).toBeInTheDocument()
  })
})

/* ============================================================================
   CALX33 — RENOMMER UN CALEPINAGE APRÈS SA CRÉATION.
   ----------------------------------------------------------------------------
   `calepinages.update` existait sans appelant : le nom posé à la création
   était définitif. Ce qui est prouvé : sans le droit de gérer, aucun bouton
   d'édition ; un titre vide est refusé AVANT envoi ; un refus serveur pointe
   le champ (sous lui, et dans un bandeau qui le nomme).
   ========================================================================== */

describe('CALX33 — le nom de la fiche est éditable sur place', () => {
  it('sans le droit de gérer : aucun bouton d’édition', () => {
    rendre(SANS_DROIT)
    expect(screen.queryByTestId('cal-fiche-nom-editer')).toBeNull()
    // La valeur reste LUE — lecture seule n'est pas « rien à voir ».
    expect(screen.getByTestId('cal-fiche-nom')).toHaveTextContent(DETAIL.nom)
  })

  it('crayon → champ → enregistrer : PATCH sur `titre`, nom mis à jour', async () => {
    calepinageApi.calepinages.update.mockResolvedValue({ data: {} })
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-nom-editer'))
    const champ = screen.getByTestId('cal-fiche-nom-champ')
    await userEvent.clear(champ)
    await userEvent.type(champ, 'Toiture atelier nord')
    await userEvent.click(screen.getByTestId('cal-fiche-nom-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.update)
      .toHaveBeenCalledWith(DETAIL.id, { titre: 'Toiture atelier nord' }, { silencieuxExpiration: true }))
    expect(await screen.findByTestId('cal-fiche-nom'))
      .toHaveTextContent('Toiture atelier nord')
    expect(screen.queryByTestId('cal-fiche-nom-champ')).toBeNull()
  })

  it('un titre VIDE est refusé AVANT tout envoi', async () => {
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-nom-editer'))
    await userEvent.clear(screen.getByTestId('cal-fiche-nom-champ'))
    await userEvent.click(screen.getByTestId('cal-fiche-nom-enregistrer'))

    expect(calepinageApi.calepinages.update).not.toHaveBeenCalled()
    expect(screen.getByTestId('cal-fiche-nom-erreur'))
      .toHaveTextContent('ne peut pas être vide')
    // Le champ reste ouvert : on corrige, on ne recommence pas.
    expect(screen.getByTestId('cal-fiche-nom-champ')).toBeInTheDocument()
  })

  it('refus serveur : le motif est SOUS le champ et le bandeau le NOMME', async () => {
    const MOTIF = 'Ce nom est déjà porté par un autre calepinage.'
    calepinageApi.calepinages.update.mockRejectedValue({
      response: { status: 400, data: { titre: [MOTIF] } },
    })
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-nom-editer'))
    await userEvent.clear(screen.getByTestId('cal-fiche-nom-champ'))
    await userEvent.type(screen.getByTestId('cal-fiche-nom-champ'), 'Doublon')
    await userEvent.click(screen.getByTestId('cal-fiche-nom-enregistrer'))

    expect(await screen.findByTestId('cal-fiche-nom-erreur'))
      .toHaveTextContent(MOTIF)
    const bandeau = screen.getByTestId('cal-fiche-bandeau-nom')
    expect(bandeau).toHaveTextContent('Nom')
    expect(bandeau).toHaveTextContent(MOTIF)
  })

  it('« Annuler » ferme le champ sans rien envoyer', async () => {
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-nom-editer'))
    await userEvent.click(screen.getByTestId('cal-fiche-nom-annuler'))

    expect(screen.queryByTestId('cal-fiche-nom-champ')).toBeNull()
    expect(calepinageApi.calepinages.update).not.toHaveBeenCalled()
    expect(screen.getByTestId('cal-fiche-nom')).toHaveTextContent(DETAIL.nom)
  })

  it('archivé : le renommage n’est plus proposé (le bandeau coupe l’écriture)', async () => {
    calepinageApi.calepinages.archiver.mockResolvedValue({
      data: { calepinage: DETAIL.id, archive: true },
    })
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))

    expect(await screen.findByTestId('cal-fiche-bandeau-archive'))
      .toBeInTheDocument()
    expect(screen.queryByTestId('cal-fiche-nom-editer')).toBeNull()
  })
})

/* ============================================================================
   CALX42 — LE DRAPEAU « MODÈLE », BASCULÉ DEPUIS LA FICHE.
   ----------------------------------------------------------------------------
   `services/modeles.py` portait `marquer_modele`/`demarquer_modele` depuis
   CAL199 sans aucune route. Ce qui est prouvé ici : la bascule LIT l'état à
   la seule source qui existe (`GET calepinages/modeles/`), n'en suppose
   jamais un, et disparaît sans le droit de gérer.
   ========================================================================== */
describe('CALX42 — marquer / démarquer un calepinage comme modèle', () => {
  it('lit le drapeau à la liste des modèles, puis propose la bascule', async () => {
    calepinageApi.calepinages.modeles.mockResolvedValue({
      data: [{ id: DETAIL.id, titre: DETAIL.nom }],
    })
    rendre(DETAIL)

    expect(await screen.findByTestId('cal-fiche-modele'))
      .toHaveTextContent('Retirer des modèles')
  })

  it('marque le calepinage et bascule le libellé', async () => {
    calepinageApi.calepinages.marquerModele.mockResolvedValue({
      data: { calepinage: DETAIL.id, modele: true },
    })
    rendre(DETAIL)

    const bouton = await screen.findByTestId('cal-fiche-modele')
    expect(bouton).toHaveTextContent('Marquer comme modèle')
    await userEvent.click(bouton)

    await waitFor(() => expect(calepinageApi.calepinages.marquerModele)
      .toHaveBeenCalledWith(DETAIL.id))
    expect(await screen.findByTestId('cal-fiche-modele'))
      .toHaveTextContent('Retirer des modèles')
  })

  it('démarque par l’AUTRE porte, jamais par la même', async () => {
    calepinageApi.calepinages.modeles.mockResolvedValue({
      data: [{ id: DETAIL.id }],
    })
    calepinageApi.calepinages.demarquerModele.mockResolvedValue({
      data: { calepinage: DETAIL.id, modele: false },
    })
    rendre(DETAIL)

    await userEvent.click(await screen.findByTestId('cal-fiche-modele'))

    await waitFor(() => expect(calepinageApi.calepinages.demarquerModele)
      .toHaveBeenCalledWith(DETAIL.id))
    expect(calepinageApi.calepinages.marquerModele).not.toHaveBeenCalled()
  })

  it('drapeau NON LU : aucune bascule n’est proposée sur un état supposé', async () => {
    calepinageApi.calepinages.modeles.mockRejectedValue(new Error('réseau'))
    rendre(DETAIL)

    await waitFor(() => expect(calepinageApi.calepinages.modeles)
      .toHaveBeenCalled())
    expect(screen.queryByTestId('cal-fiche-modele')).toBeNull()
  })

  it('refus serveur : le motif s’affiche, sous le geste NOMMÉ', async () => {
    const MOTIF = 'Impossible de marquer un calepinage non enregistré comme modèle.'
    calepinageApi.calepinages.marquerModele.mockRejectedValue({
      response: { status: 400, data: { calepinage: MOTIF } },
    })
    rendre(DETAIL)

    await userEvent.click(await screen.findByTestId('cal-fiche-modele'))

    const bloc = await screen.findByTestId('cal-fiche-modele-erreur')
    expect(bloc).toHaveTextContent(MOTIF)
    expect(bloc).toHaveTextContent('Modèle')
  })

  it('sans le droit de gérer : aucune bascule', async () => {
    rendre(SANS_DROIT)
    await waitFor(() => expect(calepinageApi.calepinages.modeles)
      .toHaveBeenCalled())
    expect(screen.queryByTestId('cal-fiche-modele')).toBeNull()
  })
})

/* ============================================================================
   CALX35 — DUPLIQUER : LA CONFIRMATION ÉNUMÈRE AVANT DE COPIER.
   ----------------------------------------------------------------------------
   `services/variantes.py::dupliquer` existe depuis CAL14 sans aucune route.
   Ce qui est prouvé : la boîte de confirmation ÉNUMÈRE ce que la copie laisse
   derrière elle (versions, variantes, lien devis, fil d'activité, pièces
   produites) AVANT de dupliquer ; le drapeau `avec_variantes` part explicite,
   à `true` par défaut (comportement d'aujourd'hui) ; le bouton ouvre le
   NOUVEAU calepinage.
   ========================================================================== */
// ACAL188 — DETAIL est le calepinage OUVERT d'un lead : la copie vise un
// AUTRE lead, choisi par le sélecteur partagé (recherche serveur mockée).
const LEAD_CIBLE = { id: 41, nom: 'Alami', prenom: 'Sara', ville: 'Rabat' }
const choisirLeadCopie = async () => {
  crmApi.getLeads.mockResolvedValue({ data: { results: [LEAD_CIBLE] } })
  const zone = screen.getByTestId('cal-fiche-dupliquer-lead')
  await userEvent.click(within(zone).getByRole('combobox'))
  await userEvent.click(await screen.findByText('Alami Sara'))
}


/* Lot 67 (point C) — un mot n'est jamais écrit en capitales pour insister ; seuls les sigles le sont. */
const motsEnCapitales = (texte) => texte.match(/(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu) ?? []
describe('CALX35 — dupliquer un calepinage depuis sa fiche', () => {
  it('lot 67 — la confirmation dit ce qui reste derrière sans mot en capitales', async () => {
    rendre(DETAIL)
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    expect(screen.getByTestId('cal-fiche-dupliquer-variantes')).toBeChecked()
    const boite = screen.getByTestId('cal-fiche-dupliquer-confirmation')
    expect(boite).toHaveTextContent('les variantes suivent la copie')
    expect(motsEnCapitales(boite.textContent)).toEqual([])
  })

  it('la confirmation ÉNUMÈRE ce que la copie laisse derrière elle', async () => {
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))

    const boite = screen.getByTestId('cal-fiche-dupliquer-confirmation')
    for (const terme of ['versions', 'variantes', 'devis', 'activité',
      'pièces produites']) {
      expect(boite).toHaveTextContent(terme)
    }
    // Rien n'a été dupliqué par le seul fait d'ouvrir la boîte.
    expect(calepinageApi.calepinages.dupliquer).not.toHaveBeenCalled()
  })

  it('confirme : `avec_variantes` part EXPLICITE, à true par défaut', async () => {
    calepinageApi.calepinages.dupliquer.mockResolvedValue({
      data: { calepinage: 77, reference: 'CAL-2609-0077' },
    })
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    expect(screen.getByTestId('cal-fiche-dupliquer-variantes')).toBeChecked()
    await choisirLeadCopie()
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-confirmer'))

    await waitFor(() => expect(calepinageApi.calepinages.dupliquer)
      .toHaveBeenCalledWith(DETAIL.id, { avec_variantes: true, lead: LEAD_CIBLE.id }, { suppressErrorToast: true }))
    // Le bouton OUVRE la copie.
    expect(navigateMock).toHaveBeenCalledWith('/calepinage/77')
  })

  it('case décochée : les variantes figurent dans ce qui reste derrière', async () => {
    calepinageApi.calepinages.dupliquer.mockResolvedValue({
      data: { calepinage: 78 },
    })
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-variantes'))

    const boite = screen.getByTestId('cal-fiche-dupliquer-confirmation')
    expect(boite).toHaveTextContent('les variantes ;')
    await choisirLeadCopie()
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-confirmer'))

    await waitFor(() => expect(calepinageApi.calepinages.dupliquer)
      .toHaveBeenCalledWith(DETAIL.id, { avec_variantes: false, lead: LEAD_CIBLE.id }, { suppressErrorToast: true }))
  })

  it('« Annuler » referme sans rien dupliquer', async () => {
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-annuler'))

    expect(screen.queryByTestId('cal-fiche-dupliquer-confirmation')).toBeNull()
    expect(calepinageApi.calepinages.dupliquer).not.toHaveBeenCalled()
  })

  it('refus serveur : le motif s’affiche, le geste est NOMMÉ, rien n’est ouvert', async () => {
    const MOTIF = "Le calepinage à dupliquer n'est pas enregistré."
    calepinageApi.calepinages.dupliquer.mockRejectedValue({
      response: { status: 400, data: { calepinage: MOTIF } },
    })
    rendre(DETAIL)

    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    await choisirLeadCopie()
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-confirmer'))

    const bloc = await screen.findByTestId('cal-fiche-dupliquer-erreur')
    expect(bloc).toHaveTextContent(MOTIF)
    expect(bloc).toHaveTextContent('Dupliquer')
    expect(navigateMock).not.toHaveBeenCalled()
  })

  // ACAL188 (D-ACAL-12) — la cible et le refus « créez une variante ».
  it('exige une cible pour dupliquer un calepinage ouvert', async () => {
    rendre(DETAIL)
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-confirmer'))

    expect(await screen.findByTestId('cal-fiche-dupliquer-erreur-lead'))
      .toHaveTextContent('Choisissez le lead ou le client de la copie.')
    expect(calepinageApi.calepinages.dupliquer).not.toHaveBeenCalled()
  })

  it('affiche le refus créez une variante sur 409', async () => {
    const CONFLIT = exempleContrat('calepinage', 'calepinage_dupliquer',
      'exemple_conflit_409')
    calepinageApi.calepinages.dupliquer.mockRejectedValue({
      response: { status: 409, data: CONFLIT },
    })
    rendre(DETAIL)
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    await choisirLeadCopie()
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-confirmer'))

    expect(await screen.findByTestId('cal-fiche-dupliquer-erreur-lead'))
      .toHaveTextContent(CONFLIT.lead)
    expect(navigateMock).not.toHaveBeenCalled()
    // Lot 21 — l'écran dit lui-même le refus (sous le champ) : aucun toast global ne doit doubler ni brouiller le motif.
    expect(calepinageApi.calepinages.dupliquer).toHaveBeenCalledWith(
      DETAIL.id, expect.any(Object), { suppressErrorToast: true })
  })

  it('archivé : la duplication n’est plus proposée', async () => {
    calepinageApi.calepinages.archiver.mockResolvedValue({
      data: { calepinage: DETAIL.id, archive: true },
    })
    rendre(ARCHIVABLE)

    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))

    expect(await screen.findByTestId('cal-fiche-bandeau-archive'))
      .toBeInTheDocument()
    expect(screen.queryByTestId('cal-fiche-dupliquer')).toBeNull()
  })
})

/* L'écran RÉEL la monte : sans montage, la fiche serait un composant de plus
   écrit pour personne (l'oubli du 03/08/2026). */
describe('AtelierPanneaux monte la fiche sur UNE seule lecture de l’agrégat', () => {
  it('lit l’agrégat une fois et le partage avec la fiche et le bouton devis', async () => {
    vi.resetModules()
    const get = vi.fn().mockResolvedValue({ data: DETAIL })
    vi.doMock('../../api/calepinageApi', () => ({
      default: {
        calepinages: {
          get, genererDevis: vi.fn(), syncDevis: vi.fn(),
          // CALX26/CALX42 — la fiche les appelle au CLIC (et lit `modeles`
          // au montage) ; déclarées ici pour que le module monté par ce test
          // ait la même surface que le vrai client.
          archiver: vi.fn(), restaurerCorbeille: vi.fn(),
          modeles: vi.fn().mockResolvedValue({ data: [] }),
          marquerModele: vi.fn(), demarquerModele: vi.fn(),
          dupliquer: vi.fn(),
        },
        // CAL70 — PanneauAllees (monté par AtelierPanneaux) lit les réglages
        // société au montage.
        parametres: { get: vi.fn().mockResolvedValue({ data: { degagements: {} } }) },
        moteur: { calculer: vi.fn() },
      },
    }))
    vi.doMock('../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))
    const { default: AtelierPanneaux } = await import('./AtelierPanneaux')
    const CTX = exempleContrat('calepinage', 'calepinage_design_context')

    render(
      <MemoryRouter>
        <AtelierPanneaux calepinageId={DETAIL.id} contexte={CTX} />
      </MemoryRouter>,
    )

    expect(await screen.findByTestId('cal-fiche-calepinage')).toBeInTheDocument()
    // UNE lecture, pas deux : la fiche et le bouton devis partagent la vérité.
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('cal-bouton-devis')).toBeInTheDocument()
    vi.doUnmock('../../api/calepinageApi')
  })
})


/* ============================================================================
   ACAL181 — changer lead / responsable depuis la fiche, puis RELIRE le détail.
   Les réponses viennent des échantillons de contrat committés ; l'assertion
   porte sur le DOM relu (un détail servi, jamais un état local).
   ========================================================================== */
describe('FicheCalepinage — rattachement éditable (ACAL181)', () => {
  const CONFLIT = exempleContrat(
    'calepinage', 'calepinage_creation_conflit', 'exemple_changement_lead_409')

  // Le parent réel (AtelierPanneaux) relit l'agrégat après un geste.
  function Parent() {
    const [detail, setDetail] = useState(DETAIL)
    return (
      <MemoryRouter>
        <FicheCalepinage detail={detail} onRelire={async () => {
          const res = await calepinageApi.calepinages.get(DETAIL.id)
          setDetail(res.data)
        }} />
      </MemoryRouter>
    )
  }

  it('change le responsable puis relit le détail', async () => {
    calepinageApi.calepinages.update.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.get = vi.fn().mockResolvedValue({
      data: { ...DETAIL, responsable: { id: 7, nom_complet: 'Sami Relu' } },
    })
    render(<Parent />)
    const champ = screen.getByTestId('cal-fiche-responsable')
    await userEvent.click(within(champ).getAllByRole('button')[0])
    await userEvent.click(await screen.findByText('sami'))

    await waitFor(() => expect(calepinageApi.calepinages.update)
      .toHaveBeenCalledWith(DETAIL.id, { responsable: 7 }))
    await waitFor(() => expect(screen.getByTestId('cal-fiche-responsable'))
      .toHaveTextContent('Sami Relu'))
  })

  it('refuse le changement de lead sur un devis envoyé et affiche le message serveur', async () => {
    crmApi.getLeads.mockResolvedValue({ data: { results: [
      { id: 42, nom: 'Autre', prenom: 'Lead', ville: 'Fès' },
    ] } })
    calepinageApi.calepinages.update.mockRejectedValue({
      response: { status: 409, data: CONFLIT },
    })
    rendre(DETAIL)
    const champ = screen.getByTestId('cal-fiche-lead')
    await userEvent.click(within(champ).getByRole('combobox'))
    await userEvent.click(await screen.findByText('Autre Lead'))

    const erreur = await screen.findByTestId('cal-fiche-lead-erreur')
    expect(erreur).toHaveTextContent(CONFLIT.lead)
    expect(calepinageApi.calepinages.update)
      .toHaveBeenCalledWith(DETAIL.id, { lead: '42' })
  })

  it('un lead à la corbeille se dit, sans lien mort vers /crm/leads', () => {
    rendre({ ...DETAIL, lead: { ...DETAIL.lead, supprime: true } })
    const champ = screen.getByTestId('cal-fiche-lead')
    expect(within(champ).getByTestId('cal-fiche-lead-corbeille'))
      .toHaveTextContent('Lead à la corbeille - restaurez-le')
    expect(champ.querySelector('a[href^="/crm/leads"]')).toBeNull()
  })
})

describe('FicheCalepinage — champs personnalisés (ACAL294)', () => {
  it('ACAL406 : libellé de la définition, objet sans JSON, définition absente ⇒ code', async () => {
    customFieldsApi.getDefs.mockResolvedValue({ data: [
      { id: 1, code: 'toit_amiante', libelle: 'Toit en amiante', type: 'bool', actif: true },
      { id: 2, code: 'ancien', libelle: 'Champ inactif', type: 'text', actif: false },
    ] })
    rendre({ ...DETAIL, custom_data: { toit_amiante: true, acces: { grue: 1 }, ancien: 'x' } })
    const bloc = screen.getByTestId('cal-fiche-custom_data')
    await waitFor(() => expect(bloc).toHaveTextContent('Toit en amiante : Oui'))
    expect(bloc).toHaveTextContent('acces :')
    expect(bloc).toHaveTextContent('grue : 1')
    expect(bloc.textContent).not.toMatch(/[{}"]/)
    expect(bloc).toHaveTextContent('ancien : x')
    expect(bloc).not.toHaveTextContent('Champ inactif')
  })

  it('la fiche affiche et enregistre les champs personnalisés', async () => {
    customFieldsApi.getDefs.mockResolvedValue({ data: [
      { id: 3, code: 'parcelle', libelle: 'N° de parcelle cadastrale',
        type: 'text', actif: true, obligatoire: false },
    ] })
    calepinageApi.calepinages.update.mockResolvedValue({ data: {} })
    rendre(DETAIL)

    // La valeur SERVIE reste affichée telle quelle.
    expect(screen.getByTestId('cal-fiche-custom_data')).toHaveTextContent('toiture_accessible')
    const saisie = await screen.findByTestId('cal-fiche-custom-data-saisie')
    expect(customFieldsApi.getDefs).toHaveBeenCalledWith('calepinage', expect.objectContaining({ page: 1 }))
    const champ = within(saisie).getByRole('textbox')
    await userEvent.type(champ, 'T-1234')
    await userEvent.click(screen.getByTestId('cal-fiche-custom-data-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.update).toHaveBeenCalledWith(
      DETAIL.id, { custom_data: { ...DETAIL.custom_data, parcelle: 'T-1234' } },
    ))
  })

  it('un refus par code est rendu sous le bloc, en NOMMANT le champ', async () => {
    customFieldsApi.getDefs.mockResolvedValue({ data: [
      { id: 3, code: 'parcelle', libelle: 'N° de parcelle cadastrale',
        type: 'text', actif: true, obligatoire: false },
    ] })
    calepinageApi.calepinages.update.mockRejectedValue({ response: { status: 400,
      data: { custom_data: { parcelle: ['Format invalide.'] } } } })
    rendre(DETAIL)

    const saisie = await screen.findByTestId('cal-fiche-custom-data-saisie')
    await userEvent.type(within(saisie).getByRole('textbox'), 'x')
    await userEvent.click(screen.getByTestId('cal-fiche-custom-data-enregistrer'))

    // lot22 — le NOM que l'utilisateur a donné au champ, jamais son code technique.
    const erreur = await screen.findByTestId('cal-fiche-custom_data-erreur')
    expect(erreur.textContent).toBe('N° de parcelle cadastrale : Format invalide.')
  })

  it('lot22 — un refus par code SANS définition connue montre le motif seul, sans le code', async () => {
    customFieldsApi.getDefs.mockResolvedValue({ data: [
      { id: 3, code: 'parcelle', libelle: 'N° de parcelle cadastrale',
        type: 'text', actif: true, obligatoire: false },
    ] })
    calepinageApi.calepinages.update.mockRejectedValue({ response: { status: 400,
      data: { custom_data: { champ_inconnu: ['Ce champ n’existe pas.'] } } } })
    rendre(DETAIL)

    const saisie = await screen.findByTestId('cal-fiche-custom-data-saisie')
    await userEvent.type(within(saisie).getByRole('textbox'), 'x')
    await userEvent.click(screen.getByTestId('cal-fiche-custom-data-enregistrer'))

    const erreur = await screen.findByTestId('cal-fiche-custom_data-erreur')
    expect(erreur.textContent).toBe('Ce champ n’existe pas.')
  })
})

describe('FicheCalepinage — C108-4 « Versions N » ouvre l’historique', () => {
  const Adresse = () => <p data-testid="adresse">{useLocation().search}</p>

  it.each([
    ['en guidé', '', '?onglet=versions'],
    ['en Expert', '?mode=expert&onglet=pente', '?mode=expert&onglet=versions'],
  ])('%s, le clic sur le compte ouvre l’onglet des versions', async (_nom, depart, attendu) => {
    render(
      <MemoryRouter initialEntries={[`/calepinage/${DETAIL.id}${depart}`]}>
        <FicheCalepinage detail={DETAIL} />
        <Adresse />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('link', { name: `Versions ${DETAIL.versions.total} : voir l'historique` }))
    expect(screen.getByTestId('adresse').textContent).toBe(attendu)
  })
})

describe('FicheCalepinage — renommage resté sans réponse', () => {
  const EXPIRE = { code: 'ECONNABORTED' }
  const renommer = async () => {
    rendre(DETAIL)
    await userEvent.click(screen.getByTestId('cal-fiche-nom-editer'))
    await userEvent.clear(screen.getByTestId('cal-fiche-nom-champ'))
    await userEvent.type(screen.getByTestId('cal-fiche-nom-champ'), 'Toiture sud')
    await userEvent.click(screen.getByTestId('cal-fiche-nom-enregistrer'))
  }

  it('la relecture porte le nouveau nom : il est affiché, aucun échec', async () => {
    calepinageApi.calepinages.update.mockRejectedValue(EXPIRE)
    calepinageApi.calepinages.get.mockResolvedValue({ data: { ...DETAIL, titre: 'Toiture sud' } })
    await renommer()
    expect(await screen.findByTestId('cal-fiche-nom')).toHaveTextContent('Toiture sud')
    expect(screen.queryByTestId('cal-fiche-nom-erreur')).toBeNull()
    // L'écran parle seul : le toast global d'expiration ne contredit pas le succès retrouvé.
    expect(calepinageApi.calepinages.update).toHaveBeenLastCalledWith(DETAIL.id, expect.anything(), { silencieuxExpiration: true })
  })

  it('la relecture montre l’ancien nom : l’échec est dit en clair', async () => {
    calepinageApi.calepinages.update.mockRejectedValue(EXPIRE)
    calepinageApi.calepinages.get.mockResolvedValue({ data: DETAIL })
    await renommer()
    expect(await screen.findByTestId('cal-fiche-nom-erreur', {}, { timeout: 4500 }))
      .toHaveTextContent('n’est pas confirmé')
    expect(screen.getByTestId('cal-fiche-nom-champ')).toBeInTheDocument()
  })
})

describe('FicheCalepinage — archivage, modèle et copie restés sans réponse', () => {
  const EXPIRE = { code: 'ECONNABORTED' }
  const ARCHIVE = { data: { raison_lecture_seule: 'Calepinage archivé : restaurez-le avant toute modification.' } }
  const ACTIF = { data: { raison_lecture_seule: '' } }
  const archiver = async () => {
    rendre(ARCHIVABLE)
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
  }

  it('archivage : la relecture dit archivé ⇒ réussi', async () => {
    calepinageApi.calepinages.archiver.mockRejectedValue(EXPIRE)
    calepinageApi.calepinages.designContext.mockResolvedValue(ARCHIVE)
    await archiver()
    expect(await screen.findByTestId('cal-fiche-bandeau-archive')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-fiche-archivage-erreur')).toBeNull()
  })

  it('archivage : la relecture dit toujours actif ⇒ non confirmé, dit en clair', async () => {
    calepinageApi.calepinages.archiver.mockRejectedValue(EXPIRE)
    calepinageApi.calepinages.designContext.mockResolvedValue(ACTIF)
    await archiver()
    expect(await screen.findByTestId('cal-fiche-archivage-erreur', {}, { timeout: 4500 }))
      .toHaveTextContent('n’est pas confirmé')
    expect(screen.queryByTestId('cal-fiche-bandeau-archive')).toBeNull()
  }, 15000)

  const restaurer = async (relue) => {
    calepinageApi.calepinages.archiver.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.restaurerCorbeille.mockRejectedValue(EXPIRE)
    calepinageApi.calepinages.designContext.mockResolvedValue(relue)
    await archiver()
    await userEvent.click(await screen.findByTestId('cal-fiche-restaurer'))
  }

  it('restauration : la relecture dit actif ⇒ réussi', async () => {
    await restaurer(ACTIF)
    await waitFor(() => expect(screen.queryByTestId('cal-fiche-bandeau-archive')).toBeNull())
    expect(screen.queryByTestId('cal-fiche-archivage-erreur')).toBeNull()
  })

  it('restauration : la relecture dit toujours archivé ⇒ non confirmé', async () => {
    await restaurer(ARCHIVE)
    expect(await screen.findByTestId('cal-fiche-archivage-erreur', {}, { timeout: 4500 }))
      .toHaveTextContent('n’est pas confirmé')
    expect(screen.getByTestId('cal-fiche-bandeau-archive')).toBeInTheDocument()
  }, 15000)

  const marquer = async (relue) => {
    calepinageApi.calepinages.modeles.mockResolvedValueOnce({ data: [] }).mockResolvedValue({ data: relue })
    calepinageApi.calepinages.marquerModele.mockRejectedValue(EXPIRE)
    rendre(DETAIL)
    await userEvent.click(await screen.findByTestId('cal-fiche-modele'))
  }

  it('modèle : la relecture porte le drapeau ⇒ réussi', async () => {
    await marquer([{ id: DETAIL.id }])
    await waitFor(() => expect(screen.getByTestId('cal-fiche-modele')).toHaveTextContent(/retirer/i))
    expect(screen.queryByTestId('cal-fiche-modele-erreur')).toBeNull()
  })

  it('modèle : la relecture ne porte pas le drapeau ⇒ non confirmé', async () => {
    await marquer([])
    expect(await screen.findByTestId('cal-fiche-modele-erreur', {}, { timeout: 4500 }))
      .toHaveTextContent('n’est pas confirmé')
  }, 15000)

  it('copie : aucune relance, l’écran dit qu’elle a peut-être été créée et invite à vérifier la liste', async () => {
    calepinageApi.calepinages.dupliquer.mockRejectedValue(EXPIRE)
    rendre({ ...DETAIL, lead: null })
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer'))
    await userEvent.click(screen.getByTestId('cal-fiche-dupliquer-confirmer'))
    const erreur = await screen.findByTestId('cal-fiche-dupliquer-erreur')
    expect(erreur).toHaveTextContent('a peut-être été créée')
    expect(erreur).toHaveTextContent('Vérifiez la liste des calepinages')
    expect(calepinageApi.calepinages.dupliquer).toHaveBeenCalledTimes(1)
    expect(navigateMock).not.toHaveBeenCalled()
  })
})
