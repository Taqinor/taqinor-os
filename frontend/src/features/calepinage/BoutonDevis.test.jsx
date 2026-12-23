import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useEffect, useState } from 'react'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* CAL38 — les TROIS issues du pont vers le devis (création, 422 de
   composition, 409 « devis envoyé »), et la preuve qu'AUCUNE ne fabrique de
   texte côté client : la phrase affichée est celle du corps de réponse.

   PACT13 — l'état du calepinage vient de l'exemple COMMITTÉ
   (`apps/calepinage/contract_samples/calepinage_detail.json`), jamais d'un
   objet tapé à la main. */

vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: { genererDevis: vi.fn(), syncDevis: vi.fn(), apercuDevis: vi.fn(), apercuResync: vi.fn(), layout: vi.fn() } },
}))
vi.mock('../../api/ventesApi', () => ({
  default: { reviserDevis: vi.fn() },
}))
const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

import calepinageApi from '../../api/calepinageApi'
import ventesApi from '../../api/ventesApi'
import BoutonDevis, {
  MESSAGE_APERCU_FERME, MESSAGE_APERCU_RELU, MESSAGE_BROUILLON_MIS_A_JOUR, MESSAGE_RIEN_A_CHANGER,
  MESSAGE_FIGE_MODIFIE, MESSAGE_VERIFICATION_A_LA_CONFIRMATION, MESSAGE_DEVIS_SIGNE, MESSAGE_REFUS_SANS_PHRASE,
  DELAI_RELANCE_SIMULATION_MS, RELANCES_SIMULATION_MAX, SIMULATION_TOUJOURS_EN_COURS, PHRASE_ATTENTE_SIMULATION,
  MESSAGE_ENREGISTREMENT_ECHOUE, MESSAGE_ENVOYE_VERSION_2, marquerClicDevisHaut, libelleDevisOccupe, usePhaseDevis,
  MESSAGE_SYNC_NON_CONFIRMEE,
} from './BoutonDevis'
import {
  MESSAGE_GENERATION_NON_CONFIRMEE, genererSansDoublon, ecrireOuRelire,
  ECRITURE_LENTE, MESSAGE_ENREGISTREMENT_EXPIRE, estDelaiDepasse,
} from './delaiReseau'
import {
  cleIssueDevis, ecouterDevisGenere, lireIssueDevis, oublierIssuesDevis,
} from './atelier/contexteAtelier'
import { texteBloquant } from './refusDevis'
import {
  DELAI_CREATION_VERSION_MS, DUREE_RELECTURE_VERSION_MS, INTERVALLE_RELECTURE_VERSION_MS,
} from './useVersion2AConfirmer'
import { publierLecturePret, perimerLecturePret } from './commun/lecturePretAEnvoyer'
import { publierRefus } from './production/refusPublie'
import { nombreErreursEmises } from '../../lib/toast'
import { phraseSuccesDevis, redireSuccesDevis } from './commun/succesDevis'
import { finDeCoupure } from '../../lib/apiError'

const DETAIL = exempleContrat('calepinage', 'calepinage_detail')
const DETAIL_VIDE = exempleContrat('calepinage', 'calepinage_detail',
  'exemple_vide')
// R13 — le corps que `core/idempotency.py::IdempotencyEnCours` sert À LA RACINE (`default_detail`), mot pour mot.
const EN_COURS = { detail: 'Une requête identique est déjà en cours de traitement — réessayez dans quelques secondes.', code: 'idempotency_en_cours' }

/* L'agrégat de détail arrive en PROP : il est lu UNE fois par
   `AtelierPanneaux` et descendu ici (une seule lecture, une seule vérité). */
function rendre(props = {}) {
  return render(
    <MemoryRouter>
      <BoutonDevis calepinageId={DETAIL.id} detail={DETAIL} {...props} />
    </MemoryRouter>,
  )
}

// ACAL1402/1414 — l'exemple dit le choix du devis lié (`chiffree` vrai/faux) ; les cas ACAL915/968 partent d'un
// devis sans sélection écrite (`chiffree: null`) : tout est coché à l'ouverture.
const SURFACES_SANS_SELECTION = DETAIL.surfaces_chiffrables.map((s) => ({ ...s, chiffree: null }))
const DETAIL_SANS_SELECTION = { ...DETAIL, surfaces_chiffrables: SURFACES_SANS_SELECTION }

/* ACAL1320 (D-ACAL-73) — « Resynchroniser le devis » lit d'abord l'aperçu servi (contrat
   `calepinage_apercu_resync.json`) puis attend la confirmation ; par défaut, l'exemple committé (un devis
   envoyé qui change). */
const APERCU_RESYNC = exempleContrat('calepinage', 'calepinage_apercu_resync')

async function resynchroniserEtConfirmer() {
  await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
  await userEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))
}

beforeEach(() => {
  vi.clearAllMocks()
  oublierIssuesDevis() // ACAL1946 — l'issue retenue d'un test ne déborde pas sur le suivant
  calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU_RESYNC })
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() }) // ACAL1972 — les minuteries factices rendues ici

/* ACAL2002 — un seul bouton doré : « Générer le devis » n'est le bouton d'étape v2 que là où il EST l'action de l'étape
   (Documents en Guidé) ; ailleurs il reste à filet (ACAL1802 : l'or sur la seule action suivante). Les jetons du bouton
   doré sont lus par les tests de la coque et du Démarrage rapide. */
describe('ACAL2002 — « Générer le devis » est le bouton doré v2 quand il est l’action de l’étape', () => {
  it('action de l’étape : classes du bouton d’étape ; hors étape : bouton à filet, jamais doré', async () => {
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, actionEtape: true })
    expect(await screen.findByTestId('cal-generer-devis')).toHaveClass('cal-bouton-or', 'cal-bouton-or-grand')
    vue.unmount()
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    expect(await screen.findByTestId('cal-generer-devis')).not.toHaveClass('cal-bouton-or')
  })
})

/* R52 (ACAL866 b) — « Voir le devis » est le bouton PRINCIPAL de la carte quand le devis vient d'être créé : le bouton
   doré v2 déjà utilisé par ce module (`cal-bouton-or`), plus une pastille beige pâle. */
describe('R52 (ACAL866) — « Voir le devis » est le bouton principal de la carte', () => {
  it('le lien porte le bouton doré v2, « Revenir à la conception » reste secondaire', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: { devis: 42, reference: 'DEV-2609-0042' } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const voir = await screen.findByTestId('cal-devis-ouvrir')
    expect(voir).toHaveClass('cal-bouton-or')
    expect(voir.className).not.toMatch(/brass-500\/20/)
    expect(screen.getByTestId('cal-devis-revenir')).not.toHaveClass('cal-bouton-or')
  })
})

/* Demande croisée de la lane Documents (24/11) — à l'étape Documents (action de l'étape) les surfaces chiffrées tiennent sur
   UNE ligne qui se déplie (la liste des contrôles ne défile plus dans la carte), et la flèche du bouton doré est un
   pictogramme passé par `fleche`, plus un `::after` de feuille. Ailleurs (Expert) : la forme dépliée d'avant. */
describe('Documents — forme compacte des surfaces et flèche du bouton doré', () => {
  it('action de l’étape : surfaces repliées sur une ligne (la phrase servie), cases dans le dépli ; flèche dans le bouton', async () => {
    const vue = rendre({ detail: DETAIL_SANS_SELECTION, actionEtape: true })
    const repli = screen.getByTestId('cal-devis-surfaces')
    expect(repli.tagName).toBe('DETAILS')
    expect(repli.open).toBe(false)
    const surfaces = DETAIL.surfaces_chiffrables
    expect(within(repli).getByText(/^Le devis chiffre :/)).toHaveTextContent(
      `= ${surfaces.reduce((t, s) => t + s.modules, 0)} modules`)
    expect(within(repli).getAllByRole('checkbox', { hidden: true })).toHaveLength(surfaces.length)
    expect(screen.getByTestId('cal-resynchroniser-devis').querySelector('svg')).not.toBeNull()
    vue.unmount()
    rendre({ detail: DETAIL_SANS_SELECTION })
    expect(screen.queryByTestId('cal-devis-surfaces')).toBeNull()
    expect(screen.getByTestId('cal-resynchroniser-devis').querySelector('svg')).toBeNull()
  })

  it('ACAL1726 — « Générer le devis » porte la flèche « → » quand il est l’action de l’étape, et seulement alors', async () => {
    const vue = rendre({ detail: DETAIL_VIDE, actionEtape: true })
    expect((await screen.findByTestId('cal-generer-devis')).querySelector('svg')).not.toBeNull()
    vue.unmount()
    rendre({ detail: DETAIL_VIDE })
    expect((await screen.findByTestId('cal-generer-devis')).querySelector('svg')).toBeNull()
  })

  it('« Cochez au moins une surface » reste visible, même replié', async () => {
    rendre({ detail: DETAIL_SANS_SELECTION, actionEtape: true })
    for (const c of screen.getAllByRole('checkbox', { hidden: true })) await userEvent.click(c)
    const alerte = screen.getByText('Cochez au moins une surface')
    expect(screen.getByTestId('cal-devis-surfaces').contains(alerte)).toBe(false)
  })
})

// T4-X5-007 — l'écran dit lui-même chaque refus : le toast global est coupé sur generer-devis / sync-devis.
const SANS_TOAST = expect.objectContaining({ suppressErrorToast: true }) // ACAL1946 : + `idempotencyKey`

/* Lane E9 (T4-X5-010) — avant « Générer le devis », ce que le devis PORTERA (dry-run servi, mot pour mot ; rejeu 31 : jamais « onduleur Onduleur »). */
describe('Lane E9 — le matériel que le devis portera, dit avant le bouton', () => {
  it('par option : module et onduleur servis, puis la phrase de l’écart à la désignation électrique', async () => {
    const apercu = exempleContrat('calepinage', 'calepinage_apercu_devis')
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: apercu })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    const bloc = await screen.findByText('Le devis portera :')
    const zone = bloc.closest('[data-zone="apercu-materiel-devis"]')
    const lignes = ['Sans batterie : Module 710 Wc · Onduleur réseau 6 kW', 'Avec batterie : Module 710 Wc · Onduleur hybride 6 kW'].map((t) => within(zone).getByText(t).closest('li'))
    expect(lignes.map((li, i) => within(li).getByText(apercu.options[i].onduleur_note).getAttribute('role'))).toEqual(['alert', 'status']) // ACAL2052 — note À CÔTÉ de l’onduleur ; refusé (P2) ⇒ alerte
    expect(within(zone).getByText(apercu.ecarts[0].message)).toHaveAttribute('role', 'status')
    expect(calepinageApi.calepinages.apercuDevis).toHaveBeenCalledWith(DETAIL_VIDE.id, undefined)
    const bouton = screen.getByTestId('cal-generer-devis') // Placé AVANT le bouton « Générer le devis ».
    expect(zone.compareDocumentPosition(bouton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('lane E9b — le brouillon que le bouton ouvrirait : son matériel et une phrase qui le dit', async () => {
    const brouillon = exempleContrat('calepinage', 'calepinage_apercu_devis', 'exemple_brouillon')
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: brouillon })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    expect(await screen.findByText(`Un devis brouillon existe déjà (${brouillon.reference}) : le bouton l’ouvre.`))
      .toBeInTheDocument()
  })

  it('lane E9b — les surfaces cochées partent avec l’aperçu, comme avec « Générer »', async () => {
    const surfaces = DETAIL.surfaces_chiffrables.map((s) => ({ ...s, chiffree: null }))
    const detail = { ...DETAIL_VIDE, surfaces_chiffrables: surfaces }
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_apercu_devis') })
    rendre({ calepinageId: detail.id, detail })
    await waitFor(() => expect(calepinageApi.calepinages.apercuDevis).toHaveBeenCalledWith(detail.id, undefined))
    const toit = surfaces.find((s) => s.kind === 'toit')
    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(toit.libelle) }))
    const restantes = surfaces.filter((s) => s.cle !== toit.cle).map((s) => s.cle).join(',')
    await waitFor(() => expect(calepinageApi.calepinages.apercuDevis)
      .toHaveBeenLastCalledWith(detail.id, { params: { surfaces: restantes } }))
  })

  it('rien ne se compose (refus servi) : rien n’est affirmé', async () => {
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({
      data: exempleContrat('calepinage', 'calepinage_apercu_devis', 'exemple_refus') })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await screen.findByTestId('cal-generer-devis')
    await waitFor(() => expect(calepinageApi.calepinages.apercuDevis).toHaveBeenCalled())
    expect(screen.queryByText('Le devis portera :')).toBeNull()
  })
})

describe('BoutonDevis (CAL38)', () => {
  it('détail absent (agrégat pas encore lu) : aucun bouton deviné', async () => {
    rendre({ detail: null })
    expect(screen.queryByTestId('cal-bouton-devis')).toBeNull()
  })

  it('sans devis lié : génère, puis la carte « Devis … créé » ouvre le VRAI devis', async () => {
    // `exemple_vide` du contrat : aucun devis, aucune variante.
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { devis: 42, reference: 'DEV-2609-0042', deduplique: false },
    })

    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))

    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenCalledWith(DETAIL_VIDE.id, {}, SANS_TOAST))
    expect(navigateMock).not.toHaveBeenCalled() // ACAL866 : plus de navigation immédiate
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2609-0042 créé')
    expect(screen.getByTestId('cal-devis-ouvrir')).toHaveAttribute('href', '/ventes/devis/42')
    // Jamais l'autre geste : un calepinage sans devis ne « resynchronise » rien.
    expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
  })

  /* ACAL2140 — tous les panneaux posés sont déjà en place : le serveur sert la raison avec l'agrégat (`devis_refus_connu`,
     la seule définition de « rien de neuf à chiffrer »). L'écran la dit au montage, sans envoi ni « Génération du devis… »,
     et la redit à un remontage (= rechargement) sans nouveau clic. Mutant : attendre la réponse de generer-devis (le bouton
     redevient actif et la raison ne se lit plus d'emblée) ⇒ rouge. */
  it('ACAL2140 — tous les panneaux déjà en place : la raison sans attente, relue au montage', async () => {
    const motif = 'Les 6 panneaux posés sont déjà en place (pan existant : « Toit nord ») : il n\'y a aucun panneau neuf à chiffrer.'
    const detail = { ...DETAIL_VIDE, devis_refus_connu: motif }
    calepinageApi.calepinages.genererDevis.mockClear()
    const { unmount } = rendre({ calepinageId: detail.id, detail })
    expect(await screen.findByTestId('cal-devis-refus-connu')).toHaveTextContent(motif)
    const bouton = screen.getByTestId('cal-generer-devis')
    expect(bouton).toBeDisabled()
    expect(bouton).not.toHaveTextContent('Génération du devis…')
    expect(bouton).not.toHaveTextContent('Enregistrement…')
    await userEvent.click(bouton)
    expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
    expect(screen.getByTestId('cal-generer-devis')).not.toHaveTextContent('Génération du devis…')
    unmount()
    rendre({ calepinageId: detail.id, detail })
    expect(await screen.findByTestId('cal-devis-refus-connu')).toHaveTextContent(motif)
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
  })

  it('ACAL2140 — jumeau : une pose qui compte un panneau neuf (aucun refus servi) crée son devis comme avant', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({ data: { devis: 43, reference: 'DEV-2609-0043', deduplique: false } })
    const detail = { ...DETAIL_VIDE, devis_refus_connu: null }
    rendre({ calepinageId: detail.id, detail })
    expect(screen.queryByTestId('cal-devis-refus-connu')).toBeNull()
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledWith(detail.id, {}, SANS_TOAST))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('DEV-2609-0043')
  })

  // ACAL1705 — la carte « Devis … créé » est AMENÉE dans la vue et reçoit le focus (annoncée), une seule fois à la création.
  it('ACAL1705 — la carte « Devis … créé » est amenée dans la vue et reçoit le focus, une seule fois', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { devis: 42, reference: 'DEV-2609-0042', deduplique: false },
    })
    const amener = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = amener
    try {
      rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
      await userEvent.click(await screen.findByTestId('cal-generer-devis'))
      const carte = await screen.findByTestId('cal-devis-cree')
      await waitFor(() => expect(amener.mock.instances).toContain(carte))
      expect(carte).toHaveAttribute('role', 'status')
      expect(document.activeElement).toBe(carte)
      // une seule fois, à la création
      expect(amener.mock.instances.filter((i) => i === carte)).toHaveLength(1)
    } finally {
      Element.prototype.scrollIntoView = avant
    }
  })

  it('ACAL1946 — délai dépassé mais devis créé : la MÊME demande est renvoyée (même clé), la carte « créé », jamais « Réessayez »', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 120000ms exceeded' })
      .mockResolvedValueOnce({ data: { devis: 681, reference: 'DEV-2612-0681', deduplique: false } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2612-0681 créé')
    expect(screen.queryByText(/Réessayez/)).toBeNull()
    const [premier, renvoi] = calepinageApi.calepinages.genererDevis.mock.calls
    expect(premier[2].idempotencyKey).toEqual(expect.any(String))
    expect(renvoi[2].idempotencyKey).toBe(premier[2].idempotencyKey)
  })

  it('R13 — génération encore en vol (409 « en cours ») : le refus SERVI remonte aussitôt, la clé est gardée pour le geste suivant', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ code: 'ECONNABORTED' })
      .mockRejectedValueOnce({ response: { status: 409, data: EN_COURS } })
      .mockResolvedValueOnce({ data: { devis: 9, reference: 'DEV-2612-0009' } })
    await expect(genererSansDoublon(5, {})).rejects.toMatchObject({ response: { status: 409, data: EN_COURS } })
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2)
    // Le geste suivant reprend la MÊME demande : le serveur rejoue la réponse mémorisée, jamais un second devis.
    expect((await genererSansDoublon(5, {})).data.devis).toBe(9)
    const cles = new Set(calepinageApi.calepinages.genererDevis.mock.calls.map((c) => c[2].idempotencyKey))
    expect(cles.size).toBe(1)
  })

  it('ACAL1946 / R13 — le serveur ne confirme jamais : UN renvoi, puis une vraie erreur, sans inviter à rejouer à l’aveugle', async () => {
    calepinageApi.calepinages.genererDevis.mockRejectedValue({ message: 'Network Error' })
    await expect(genererSansDoublon(6, {})).rejects.toMatchObject({
      response: { data: { detail: MESSAGE_GENERATION_NON_CONFIRMEE } } })
    // Chaque envoi attend jusqu'au délai du client : un seul renvoi borne l'attente à deux délais, jamais treize.
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2)
    expect(MESSAGE_GENERATION_NON_CONFIRMEE).not.toMatch(/Réessayez/)
  })

  // ACAL1439 — le toast global est coupé pour les refus SERVIS (dits dans l'encadré) ; une erreur réseau (sans
  // réponse) garde son toast, une fois, après le renvoi.
  it('ACAL1439 — génération sans réponse : l’erreur réseau garde UN toast', async () => {
    finDeCoupure()
    const avant = nombreErreursEmises()
    calepinageApi.calepinages.genererDevis.mockRejectedValue({ message: 'Network Error' })
    await expect(genererSansDoublon(7, {})).rejects.toMatchObject({
      response: { data: { detail: MESSAGE_GENERATION_NON_CONFIRMEE } } })
    expect(nombreErreursEmises()).toBe(avant + 1)
  })

  it('ACAL1439 (jumeau) — resynchronisation sans réponse : l’erreur réseau garde UN toast', async () => {
    finDeCoupure()
    const avant = nombreErreursEmises()
    calepinageApi.calepinages.syncDevis.mockRejectedValue({ message: 'Network Error' })
    rendre()
    await resynchroniserEtConfirmer()
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalled())
    await waitFor(() => expect(nombreErreursEmises()).toBe(avant + 1))
  })

  it('ACAL1439 (jumeau) — resynchronisation refusée par un 409 SERVI : dit dans l’encadré, aucun toast', async () => {
    finDeCoupure() // une coupure « neuve » : sans la garde `err.response`, le refus servi recevrait le toast réseau
    const avant = nombreErreursEmises()
    calepinageApi.calepinages.syncDevis.mockRejectedValue({
      response: { status: 409, data: { detail: 'Ce devis est clos.', revision_possible: false } } })
    rendre()
    await resynchroniserEtConfirmer()
    expect(await screen.findByTestId('cal-devis-conflit')).toHaveTextContent('Ce devis est clos.')
    expect(nombreErreursEmises()).toBe(avant)
  })

  it('lot 69 — couple panneau + onduleur incompatible : le refus est dit près du bouton, marqué ou non pour le Directeur', async () => {
    const MESSAGE = 'Le panneau « P710 » et l’onduleur « O4 » ne vont pas ensemble. Choisissez un autre onduleur à l’étape Électrique (champ Onduleur).'
    const corps = { detail: MESSAGE, code: 'couple_incompatible', champ: 'onduleur_produit' }
    // Marqué `passe_outre` (le Directeur a vu le dialogue commun et l'a refermé) puis sans marque (un commercial).
    for (const data of [{ ...corps, passe_outre: 'directeur' }, corps]) {
      cleanup()
      calepinageApi.calepinages.genererDevis.mockRejectedValue({ response: { status: 409, data }, config: {} })
      rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
      await userEvent.click(await screen.findByTestId('cal-generer-devis'))
      expect(await screen.findByTestId('cal-devis-conflit')).toHaveTextContent('Choisissez un autre onduleur')
    }
  })

  it('ACAL2145 — passe-outre du couple accordé, un AUTRE bloquant reste : il est dit en clair, avec son point à régler', async () => {
    const DETAIL = 'Le passe-outre du couple panneau / onduleur est accordé, mais un autre contrôle électrique bloque : le devis n’est pas généré. Réglez le point ci-dessous.'
    const data = {
      detail: DETAIL,
      electrique: { verdict: 'bloquant', derogation_possible: true,
        bloquants: [{ code: 'TERRE_JUSTIFICATION_MANQUANTE', libelle: 'Prise de terre non justifiée.' }] },
    }
    // Le rejeu du Directeur (`_passeOutre`) : le refus restant n'est plus franchissable, il s'affiche.
    calepinageApi.calepinages.genererDevis.mockRejectedValue({ response: { status: 409, data }, config: { _passeOutre: true } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const cadre = await screen.findByTestId('cal-devis-bloquants')
    expect(cadre).toHaveTextContent('Le passe-outre du couple panneau / onduleur est accordé')
    expect(cadre).toHaveTextContent('Prise de terre non justifiée.')
    expect(cadre).not.toHaveTextContent('TERRE_JUSTIFICATION_MANQUANTE')
  })

  it('refus 409 de pré-vol : le message du SERVEUR s’affiche, sous le champ qu’il nomme', async () => {
    const MESSAGE = 'Le catalogue ne porte aucun panneau avec un prix : complétez-le avant de chiffrer.'
    calepinageApi.calepinages.genererDevis.mockRejectedValue({ response: { status: 409, data: { detail: MESSAGE, errors: [MESSAGE] } } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))

    const bloc = await screen.findByTestId('cal-devis-refus')
    expect(bloc).toHaveTextContent(MESSAGE)
    // Le champ est NOMMÉ en français ; le message n'est pas réécrit.
    expect(bloc).toHaveTextContent('Devis')
    expect(navigateMock).not.toHaveBeenCalled()
  })

  /* Lot 69 (version2-fin) — 409 `calepinage_occupe` : le corps servi par `services/devis.py` (`{detail, code}`). */
  const OCCUPE = { detail: 'Une simulation est en cours sur ce calepinage : le devis n\'a pas été créé et rien '
    + 'n\'a été écrit. Réessayez dans un instant.', code: 'calepinage_occupe' }

  it('version2-fin — générer sur un calepinage occupé : la phrase en clair et « Réessayer », qui relance la génération', async () => {
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({ response: { status: 409, data: OCCUPE }, config: {} })
      .mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication') })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))

    const bloc = await screen.findByTestId('cal-devis-refus')
    expect(bloc).toHaveTextContent('Une simulation est en cours sur ce calepinage')
    expect(screen.queryByTestId('cal-devis-conflit')).toBeNull() // jamais une révision proposée
    await userEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('P98-02 — calepinage encore occupé pendant l’attente de simulation : l’attente continue, aucun refus', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Simulation.', code: 'simulation_en_cours' } }, config: {} })
      .mockRejectedValueOnce({ response: { status: 409, data: OCCUPE }, config: {} })
      .mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication') })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await vi.advanceTimersByTimeAsync(16000)
    await vi.advanceTimersByTimeAsync(16000)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(3))
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
  })

  it('P98-06 — resynchronisation réussie : le succès dit les panneaux et le total servis, redit après rechargement', async () => {
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    const vue = rendre({ onRecharger: vi.fn() })
    await resynchroniserEtConfirmer()

    const phrase = phraseSuccesDevis(APERCU_RESYNC, null)
    expect(phrase).toContain(`${APERCU_RESYNC.panneaux} panneaux`)
    expect(phrase).toContain('TTC')
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(
      `taqinor.calepinage.succes-devis.${DETAIL.id}`))?.phrase).toBe(phrase))
    vue.unmount()
    redireSuccesDevis(DETAIL.id) // l'atelier rechargé
    expect(sessionStorage.getItem(`taqinor.calepinage.succes-devis.${DETAIL.id}`)).toBeNull()
  })

  it('version2-fin — mettre à jour sur un calepinage occupé : « Réessayer » relance la MISE À JOUR confirmée', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce({ response: { status: 409, data: OCCUPE }, config: {} })
      .mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication', 'sync_devis') })
    rendre()
    await resynchroniserEtConfirmer()

    const bloc = await screen.findByTestId('cal-devis-refus')
    expect(bloc).toHaveTextContent('Réessayez dans un instant')
    await userEvent.click(within(bloc).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(2))
    expect(calepinageApi.calepinages.syncDevis.mock.calls[1][1]).toMatchObject({ apercu_confirme: true })
    expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
  })

  it('ACAL1239 / R41-10 — 409 « simulation_en_cours » : UNE phrase d’attente, le bouton reste occupé et désactivé jusqu’au 201', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const SERVEUR = 'La simulation de la pose est en cours : le devis sera généré avec son chiffre dès qu’elle est finie.'
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: SERVEUR, code: 'simulation_en_cours', champ: 'calepinage' } } })
      .mockResolvedValueOnce({ data: { devis: 95, reference: 'DEV-2612-0095' } })
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-attente-simulation')
    // R41-10 (b) : une seule phrase — le texte du 409 ne s'ajoute plus en carte de conflit sous la phrase d'attente.
    expect(vue.container).not.toHaveTextContent(SERVEUR)
    expect(vue.container).not.toHaveTextContent(/409|simulation_en_cours/)
    expect(vue.container.textContent.split(PHRASE_ATTENTE_SIMULATION)).toHaveLength(2)
    // R41-10 (a) : du clic au 201, le bouton reste occupé — plus de retour « Générer le devis » cliquable pendant l'attente.
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
    expect(screen.getByTestId('cal-generer-devis')).toHaveAttribute('aria-busy', 'true')
    await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(vue.container).toHaveTextContent('DEV-2612-0095'))
    expect(screen.queryByTestId('cal-devis-attente-simulation')).toBeNull()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('R41-10 — clic venu du bouton du HAUT : la phrase d’attente se lit en haut, elle n’est pas répétée en bas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const reponse = {}
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Serveur.', code: 'simulation_en_cours' } } })
      .mockImplementationOnce(() => new Promise((ok) => Object.assign(reponse, { ok })))
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    const bouton = await screen.findByTestId('cal-generer-devis')
    marquerClicDevisHaut() // ce que fait le bouton du haut avant de cliquer le vrai bouton
    fireEvent.click(bouton)
    await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
    expect(screen.queryByTestId('cal-devis-attente-simulation')).toBeNull()
    expect(vue.container).not.toHaveTextContent('Serveur.')
    await act(async () => { reponse.ok({ data: { devis: 96, reference: 'DEV-2612-0096' } }) })
    await waitFor(() => expect(vue.container).toHaveTextContent('DEV-2612-0096'))
  })

  it('D-ACAL-276 / lot 51 (rejeu 20) — l’écran relance seul ; une relance sans réponse ou encore en vol reste une attente (UNE phrase, ni échec ni toast)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    finDeCoupure()
    const avant = nombreErreursEmises()
    const PHRASE = 'La simulation de la pose est en cours : le devis sera généré avec son chiffre dès qu’elle est finie.'
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: PHRASE, code: 'simulation_en_cours' } } })
      .mockRejectedValueOnce({ code: 'ECONNABORTED' }).mockRejectedValueOnce({ code: 'ECONNABORTED' })
      .mockRejectedValueOnce({ response: { status: 409, data: EN_COURS } })
      .mockResolvedValueOnce({ data: { devis: 91, reference: 'DEV-2612-0091' } })
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-attente-simulation')
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1)
    for (const envois of [3, 4, 5]) { // mutant : « non confirmé » ou conflit « en cours » ⇒ l'attente s'arrête, rouge
      await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
      await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(envois))
      if (envois < 5) await waitFor(() => expect(vue.container.textContent.split(PHRASE_ATTENTE_SIMULATION)).toHaveLength(2))
    }
    await waitFor(() => expect(vue.container).toHaveTextContent('DEV-2612-0091'))
    expect(vue.container).not.toHaveTextContent(PHRASE)
    for (const faux of [MESSAGE_GENERATION_NON_CONFIRMEE, EN_COURS.detail]) expect(vue.container).not.toHaveTextContent(faux)
    expect(nombreErreursEmises()).toBe(avant) // aucun toast « La réponse n'est pas arrivée » pendant l'attente
    // la MÊME demande à chaque relance : jamais un second devis
    expect(new Set(calepinageApi.calepinages.genererDevis.mock.calls.slice(1).map((c) => c[2].idempotencyKey)).size).toBe(1)
    expect(screen.queryByTestId('cal-devis-attente-simulation')).toBeNull()
  })

  it('ACAL2096 — 409 simulation en cours ⇒ phrase d’attente visible jusqu’au 201 (même pendant la relance), puis disparue', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const reponse = {}
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Serveur.', code: 'simulation_en_cours', champ: 'calepinage' } } })
      .mockImplementationOnce(() => new Promise((ok) => Object.assign(reponse, { ok })))
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    expect(screen.queryByTestId('cal-devis-attente-simulation')).toBeNull()
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    const phrase = await screen.findByTestId('cal-devis-attente-simulation')
    expect(phrase).toHaveTextContent('La simulation de la pose est en cours… le devis sera créé à sa fin')
    expect(phrase).not.toHaveTextContent(/\d/) // aucune durée estimée
    await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('cal-devis-attente-simulation')).toBeInTheDocument() // mutant : remise à zéro au réessai
    await act(async () => { reponse.ok({ data: { devis: 93, reference: 'DEV-2612-0093' } }) })
    await waitFor(() => expect(vue.container).toHaveTextContent('DEV-2612-0093'))
    expect(screen.queryByTestId('cal-devis-attente-simulation')).toBeNull()
  })

  it('ACAL1972 — génération longue (enregistrement puis requête lents) : l’écran dit que cela continue, puis la carte remplace « Génération du devis… »', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const reponse = {}
    calepinageApi.calepinages.genererDevis.mockImplementationOnce(() => new Promise((ok) => Object.assign(reponse, { ok })))
    const relu = { ...DETAIL_VIDE, devis: { id: 97, reference: 'DEV-2612-0097', statut: 'brouillon' } }
    function Atelier() { // l'atelier relit l'agrégat après le 201 (`onRelire`) : le bas passe au devis lié
      const [detail, setDetail] = useState(DETAIL_VIDE)
      return <MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={detail}
        enregistrerAvant={() => new Promise((ok) => setTimeout(() => ok(true), 12000))} onRelire={() => setDetail(relu)} /></MemoryRouter>
    }
    const vue = render(<Atelier />)
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect(screen.queryByTestId('cal-devis-generation-continue')).toBeNull()
    await vi.advanceTimersByTimeAsync(31000) // rejeu 17 : 30 s après le clic, la requête n'a pas encore répondu
    expect(screen.getByTestId('cal-generer-devis')).toHaveTextContent('Génération du devis…')
    const phrase = screen.getByTestId('cal-devis-generation-continue') // mutant : phrase retirée ⇒ rouge
    expect(phrase).toHaveTextContent('La génération du devis continue')
    expect(phrase).not.toHaveTextContent(/\d/) // aucune durée, aucun numéro d'erreur
    await act(async () => { reponse.ok({ data: { devis: 97, reference: 'DEV-2612-0097' } }) })
    await waitFor(() => expect(screen.getByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2612-0097 créé'))
    await waitFor(() => expect(vue.container).not.toHaveTextContent('Génération du devis…'))
    expect(screen.queryByTestId('cal-devis-generation-continue')).toBeNull()
  })

  it('R40-I4b — la relance enregistre par l’`enregistrerAvant` du DERNIER rendu (jeton If-Match à jour), jamais celui du clic', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Simulation en cours.', code: 'simulation_en_cours' } } })
      .mockResolvedValueOnce({ data: { devis: 92, reference: 'DEV-2612-0092' } })
    const duClic = vi.fn(async () => true)
    const apresEnregistrement = vi.fn(async () => true)
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, enregistrerAvant: duClic })
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-attente-simulation')
    // L'enregistrement du clic a écrit : l'atelier repasse un `enregistrerAvant` porteur du nouveau jeton.
    vue.rerender(<MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={DETAIL_VIDE} enregistrerAvant={apresEnregistrement} /></MemoryRouter>)
    await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    expect(duClic).toHaveBeenCalledTimes(1) // mutant : la relance du clic ⇒ 2 (jeton périmé, 409 sur /layout/)
    expect(apresEnregistrement).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(vue.container).toHaveTextContent('DEV-2612-0092'))
  })

  it('R41-6 — portail remonté pendant le 409 (bouton du HAUT) : la relance part de l’instance montée, avec SON enregistrement, et aboutit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Simulation en cours.', code: 'simulation_en_cours' } } })
      .mockResolvedValueOnce({ data: { devis: 94, reference: 'DEV-2612-0094' } })
    const duClic = vi.fn(async () => true)
    const apresRemontage = vi.fn(async () => true)
    const premier = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, enregistrerAvant: duClic })
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-attente-simulation')
    premier.unmount() // l'enregistrement préalable relit le contexte : le portail de l'étape Documents se remonte
    const second = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, enregistrerAvant: apresRemontage })
    expect(screen.getByTestId('cal-devis-attente-simulation')).toHaveTextContent(PHRASE_ATTENTE_SIMULATION)
    await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    expect(duClic).toHaveBeenCalledTimes(1) // mutant (avant R41-6) : l'instance démontée relance avec son jeton périmé
    expect(apresRemontage).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(second.container).toHaveTextContent('DEV-2612-0094'))
    expect(second.container).not.toHaveTextContent(MESSAGE_ENREGISTREMENT_ECHOUE)
  })

  it('D-ACAL-276 — simulation toujours pas finie après les relances : l’écran rend la main, en clair', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    calepinageApi.calepinages.genererDevis.mockRejectedValue({
      response: { status: 409, data: { detail: 'La simulation de la pose est en cours.', code: 'simulation_en_cours' } },
    })
    const vue = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    for (let i = 0; i <= RELANCES_SIMULATION_MAX; i += 1) {
      await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(i + 1))
      await vi.advanceTimersByTimeAsync(DELAI_RELANCE_SIMULATION_MS)
    }
    await waitFor(() => expect(vue.container).toHaveTextContent(SIMULATION_TOUJOURS_EN_COURS))
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(RELANCES_SIMULATION_MAX + 1)
    expect(screen.getByTestId('cal-generer-devis')).toBeEnabled()
  })

  it('devis lié : resynchronise, et le 409 offre la révision sans rien inventer', async () => {
    const DETAIL_409 = 'Ce devis est déjà parti chez le client : créez une révision pour le modifier ; '
      + 'la version envoyée reste telle quelle.' // lot 54 : plus de 90 signes ⇒ coupé, « Voir le détail »
    calepinageApi.calepinages.syncDevis.mockRejectedValue({
      response: {
        status: 409,
        data: { detail: DETAIL_409, revision_possible: true },
      },
    })
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 77 } })

    rendre()
    // L'état SERVEUR décide du geste : un devis lié ⇒ « Resynchroniser ».
    await resynchroniserEtConfirmer()

    const conflit = await screen.findByTestId('cal-devis-conflit')
    expect(conflit).toHaveTextContent(DETAIL_409)
    expect(within(conflit).getByRole('button', { name: 'Voir le détail' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()

    await userEvent.click(screen.getByTestId('cal-devis-reviser'))
    await waitFor(() => expect(ventesApi.reviserDevis)
      .toHaveBeenCalledWith(DETAIL.devis.id))
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/77/design')
  })

  it('409 sans révision possible : le motif s’affiche, aucun bouton « Réviser »', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue({
      response: {
        status: 409,
        data: { detail: 'Ce devis est clos.', revision_possible: false },
      },
    })

    rendre()
    await resynchroniserEtConfirmer()

    expect(await screen.findByTestId('cal-devis-conflit')).toHaveTextContent('Ce devis est clos.')
    expect(screen.queryByTestId('cal-devis-reviser')).toBeNull()
  })

  it('variantes présentes mais aucune retenue : bouton désactivé ET expliqué', async () => {
    rendre({
      calepinageId: DETAIL_VIDE.id,
      detail: {
        ...DETAIL_VIDE,
        variantes: { total: 3, retenue_id: null, non_simulees: 0 },
      },
    })

    const bouton = await screen.findByTestId('cal-generer-devis')
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('cal-devis-variante-manquante'))
      .toHaveTextContent('Choisissez d’abord une variante retenue.')
    await userEvent.click(bouton)
    expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
  })

  it('une variante EST retenue : le bouton est actif', async () => {
    expect(DETAIL.variantes.retenue_id).toBeTruthy()

    rendre()

    expect(await screen.findByTestId('cal-resynchroniser-devis')).toBeEnabled()
    expect(screen.queryByTestId('cal-devis-variante-manquante')).toBeNull()
  })

  it('lecture seule : aucun bouton d’écriture n’est rendu', async () => {
    rendre({ lectureSeule: true })

    expect(screen.queryByTestId('cal-bouton-devis')).toBeNull()
  })

  // ACAL93 — en lecture seule, « Réviser (v2) » reste OFFERT quand le serveur
  // le dit possible (jamais masqué) ; aucun geste d'écriture n'apparaît.
  it('lecture seule + revision_possible : seul « Réviser (v2) » est offert', async () => {
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 81, reference: 'DEV-V2' } })
    rendre({ lectureSeule: true, revisionPossible: true })

    const bouton = await screen.findByTestId('cal-devis-reviser-lecture-seule')
    expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
    expect(screen.queryByTestId('cal-generer-devis')).toBeNull()
    await userEvent.click(bouton)
    await waitFor(() => expect(ventesApi.reviserDevis).toHaveBeenCalledWith(DETAIL.devis.id))
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/81/design'))
  })

  // T4-X7-016 — le geste nomme la version SUIVANTE (jamais « (v2) » sur une V2) et un échec se dit sous le bouton.
  it('lecture seule : « Réviser (nouvelle version) », et un refus du serveur dit pourquoi sous le bouton', async () => {
    ventesApi.reviserDevis.mockRejectedValue({ response: { status: 409, data: {
      code: 'version_remplacee', detail: 'Ce devis a déjà une version plus récente.',
      successeur: { id: 90, reference: 'DEV-V3' } } } })
    rendre({ lectureSeule: true, revisionPossible: true })

    const bouton = await screen.findByTestId('cal-devis-reviser-lecture-seule')
    expect(bouton).toHaveTextContent('Réviser (nouvelle version)')
    expect(bouton).not.toHaveTextContent('(v2)')
    await userEvent.click(bouton)
    const refus = await screen.findByTestId('cal-devis-reviser-refus')
    expect(refus).toHaveTextContent('Ce devis a déjà une version plus récente.')
    expect(within(refus).getByRole('link', { name: 'Ouvrir DEV-V3' })).toHaveAttribute('href', '/ventes/devis/90')
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('lecture seule : un échec sans motif nommé dit que rien n’a été créé', async () => {
    ventesApi.reviserDevis.mockRejectedValue({ response: { status: 500, data: {} } })
    rendre({ lectureSeule: true, revisionPossible: true })

    await userEvent.click(await screen.findByTestId('cal-devis-reviser-lecture-seule'))
    expect(await screen.findByTestId('cal-devis-reviser-refus'))
      .toHaveTextContent('La nouvelle version n’a pas été créée')
  })
})

/* ACAL95 — ce que la génération et la resynchro n'ont pas pu faire se LIT
   avant de naviguer ou de recharger. Charges : l'échantillon COMMITTÉ
   `calepinage_publication.json` (PACT13). */
describe('BoutonDevis — retour du serveur (ACAL95)', () => {
  const PUBLICATION = exempleContrat('calepinage', 'calepinage_publication')
  const SYNC = exempleContrat('calepinage', 'calepinage_publication', 'sync_devis')

  it('resynchro : avertissements et lignes ajoutées affichés', async () => {
    const onRecharger = vi.fn()
    const onRelire = vi.fn()
    calepinageApi.calepinages.syncDevis.mockResolvedValue({
      data: { ...SYNC.exemple, lignes_ajoutees: 1 },
    })

    rendre({ onRecharger, onRelire })
    await resynchroniserEtConfirmer()

    const bloc = await screen.findByTestId('cal-devis-avertissements')
    expect(bloc).toHaveTextContent(SYNC.exemple.avertissements[0])
    expect(bloc).toHaveTextContent('1 ligne ajoutée au devis')
    // Le rechargement complet attend « J'ai lu ».
    expect(onRecharger).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTestId('cal-devis-j-ai-lu'))
    await waitFor(() => expect(onRecharger).toHaveBeenCalledTimes(1))
    expect(onRelire).toHaveBeenCalledTimes(1)
  })

  it('génération avec avertissements : pas de navigation immédiate', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({ data: PUBLICATION })

    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))

    const bloc = await screen.findByTestId('cal-devis-avertissements')
    expect(bloc).toHaveTextContent(PUBLICATION.marques_manquantes[0])
    // T4-X7-008 — l'avertissement de composition se lit SUR la carte, hors du repli technicien.
    const alertes = screen.getByTestId('cal-devis-alertes')
    expect(alertes).toHaveTextContent(PUBLICATION.avertissements[0])
    expect(alertes.closest('details')).toBeNull()
    expect(bloc).not.toHaveTextContent(PUBLICATION.avertissements[0])
    expect(navigateMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('cal-devis-ouvrir'))
      .toHaveAttribute('href', `/ventes/devis/${PUBLICATION.devis}`)
    // ACAL866 — la référence servie, et les lignes techniques REPLIÉES.
    expect(screen.getByTestId('cal-devis-cree')).toHaveTextContent(`Devis ${PUBLICATION.reference} créé`)
    const details = screen.getByTestId('cal-devis-details-technicien')
    expect(details.tagName).toBe('DETAILS')
    expect(details).not.toHaveAttribute('open')
    expect(details).toHaveTextContent('Détails pour le technicien')
  })

  it('inchangé : Aucun changement', async () => {
    const onRecharger = vi.fn()
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: SYNC.exemple_inchange })

    rendre({ onRecharger })
    await resynchroniserEtConfirmer()

    expect(await screen.findByTestId('cal-devis-avertissements'))
      .toHaveTextContent('Aucun changement')
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('ACAL866 — génération propre : même carte, aucune navigation vers /design, référence absente ⇒ « Devis créé »', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { ...PUBLICATION, avertissements: [], marques_manquantes: [] },
    })

    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))

    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent(`Devis ${PUBLICATION.reference} créé`)
    expect(navigateMock).not.toHaveBeenCalled()
    expect(screen.queryByTestId('cal-devis-details-technicien')).toBeNull()
    expect(screen.getByTestId('cal-devis-ouvrir'))
      .toHaveAttribute('href', `/ventes/devis/${PUBLICATION.devis}`)
  })

  it('ACAL866 — « Revenir à la conception » ferme la carte, garde l’atelier et ne navigue pas', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { ...PUBLICATION, avertissements: [], marques_manquantes: [] },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect(await screen.findByTestId('cal-devis-cree')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('cal-devis-revenir'))

    expect(screen.queryByTestId('cal-devis-cree')).toBeNull()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('ACAL866 — référence absente : « Devis créé » sans référence inventée', async () => {
    const { reference: _r, ...sansReference } = PUBLICATION
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { ...sansReference, avertissements: [], marques_manquantes: [] },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect((await screen.findByTestId('cal-devis-cree')).textContent).toMatch(/^Devis créé/)
  })
})

/* ACAL923 — le 409 `confirmation_taille` d'ACAL922 (rien ne dimensionne le
   devis) pose la QUESTION au lieu du cadre « devis figé » ; « Confirmer et
   générer » relance le même geste avec `confirmer_taille: true`. */
describe('BoutonDevis — confirmation de taille (ACAL923)', () => {
  const QUESTION = exempleContrat('calepinage', 'calepinage_publication',
    'exemple_409_confirmation_taille')
  const CORPS = exempleContrat('calepinage', 'calepinage_publication', 'corps_confirmer_taille')

  it('409 confirmation_taille ⇒ question, second POST avec confirmer_taille: true', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: QUESTION } })
      .mockResolvedValueOnce({ data: { devis: 43, reference: 'DEV-2611-0043', deduplique: false } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))

    const encadre = await screen.findByTestId('cal-devis-confirmation-taille')
    expect(encadre).toHaveTextContent(QUESTION.detail)
    expect(screen.queryByTestId('cal-devis-conflit')).toBeNull()
    expect(within(encadre).getByRole('link', { name: 'Renseigner la facture du lead' }))
      .toHaveAttribute('href', `/crm/leads/${DETAIL_VIDE.lead.id}`)

    await userEvent.click(within(encadre).getByRole('button', { name: 'Confirmer et générer' }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenLastCalledWith(DETAIL_VIDE.id, CORPS, SANS_TOAST))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2611-0043 créé')
    expect(screen.queryByTestId('cal-devis-confirmation-taille')).toBeNull()
  })

  // ACAL1738 — lead sans facture : la consigne est dite UNE fois, dans le cadre « Confirmer et générer » (la phrase
  // du serveur et le lien « Renseigner la facture du lead ») ; la sous-ligne du refus ne la répète plus.
  it('ACAL1738 — la consigne n’apparaît qu’une fois', async () => {
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({ response: { status: 409, data: QUESTION } })
    const { container } = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const encadre = await screen.findByTestId('cal-devis-confirmation-taille')
    expect(encadre).toHaveTextContent(QUESTION.detail)
    expect(container.textContent.match(/renseignez la facture/gi)).toHaveLength(1)
    expect(screen.queryByText(QUESTION.refus)).toBeNull()
  })
})

/* ACAL94 — Générer / Resynchroniser enregistrent d'abord l'ÉCRAN (une seule
   fonction d'enregistrement, prop `enregistrerAvant`) ; un échec n'envoie rien
   et ne recharge rien ; Réviser avertit des retouches non enregistrées sans
   jamais refuser. */
describe('BoutonDevis — enregistrer avant le geste (ACAL94)', () => {
  it('Resynchroniser enregistre l’écran avant sync-devis', async () => {
    const ordre = []
    const enregistrerAvant = vi.fn(async () => { ordre.push('enregistrer'); return true })
    calepinageApi.calepinages.syncDevis.mockImplementation(async () => {
      ordre.push('sync-devis')
      return { data: { inchange: false, lignes_ajoutees: 0, avertissements: [] } }
    })
    const onRecharger = vi.fn(async () => { ordre.push('recharger') })

    rendre({ enregistrerAvant, onRecharger })
    await resynchroniserEtConfirmer()

    await waitFor(() => expect(onRecharger).toHaveBeenCalledTimes(1))
    expect(ordre).toEqual(['enregistrer', 'sync-devis', 'recharger'])
  })

  // ACAL311 (rejeu P5.5) — avant l'hydratation de la scène, l'enregistrement refuserait :
  // le geste attend (bouton inactif) au lieu d'échouer sur « n'a pas pu être enregistrée ».
  it('atelier pas encore hydraté : bouton inactif, rien n’est enregistré', async () => {
    const enregistrerAvant = vi.fn(async () => true)
    const { rerender } = rendre({ enregistrerAvant, atelierPret: false })
    const bouton = await screen.findByTestId('cal-resynchroniser-devis')
    expect(bouton).toBeDisabled()
    await userEvent.click(bouton)
    expect(enregistrerAvant).not.toHaveBeenCalled()
    rerender(
      <MemoryRouter>
        <BoutonDevis calepinageId={DETAIL.id} detail={DETAIL} enregistrerAvant={enregistrerAvant} atelierPret />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('cal-resynchroniser-devis')).toBeEnabled()
  })

  it('échec d’enregistrement : ni sync-devis ni rechargement', async () => {
    const enregistrerAvant = vi.fn(async () => false)
    const onRecharger = vi.fn()

    rendre({ enregistrerAvant, onRecharger })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))

    expect(await screen.findByTestId('cal-devis-refus'))
      .toHaveTextContent('n’a pas pu être enregistrée')
    expect(enregistrerAvant).toHaveBeenCalledTimes(1)
    expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('Générer enregistre aussi d’abord, et n’appelle rien sur échec', async () => {
    const enregistrerAvant = vi.fn(async () => false)
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, enregistrerAvant })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-refus')
    expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('deux clics rapides : un enregistrement, un POST', async () => {
    // ACON46 — la garde est posée AVANT l'enregistrement préalable (asynchrone).
    let liberer
    const enregistrerAvant = vi.fn(() => new Promise((ok) => { liberer = () => ok(true) }))
    calepinageApi.calepinages.genererDevis.mockResolvedValue({ data: { devis: 77 } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, enregistrerAvant })
    const bouton = await screen.findByTestId('cal-generer-devis')
    fireEvent.click(bouton)
    fireEvent.click(bouton)
    liberer()
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1))
    expect(enregistrerAvant).toHaveBeenCalledTimes(1)
  })

  it('Réviser sur accepté : avertit sans refuser', async () => {
    // ACAL1320 — un devis accepté : le 409 révisable arrive dès l'aperçu (aucune carte à confirmer).
    calepinageApi.calepinages.apercuResync.mockRejectedValue({
      response: {
        status: 409,
        data: { detail: 'Le devis lié est accepté : utilisez « Réviser ».', revision_possible: true },
      },
    })
    let resoudre
    ventesApi.reviserDevis.mockImplementation(() => new Promise((r) => { resoudre = r }))
    const aDesRetouches = vi.fn(() => true)

    rendre({ enregistrerAvant: vi.fn(async () => true), aDesRetouches })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await userEvent.click(await screen.findByTestId('cal-devis-reviser'))

    expect(await screen.findByTestId('cal-devis-retouches'))
      .toHaveTextContent('Retouches non enregistrées')
    // Jamais un refus : la révision part quand même.
    await waitFor(() => expect(ventesApi.reviserDevis).toHaveBeenCalledWith(DETAIL.devis.id))
    resoudre({ data: { id: 78 } })
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/78/design'))
  })

  // Passe-outre du directeur (vague 2) — « Annuler » au dialogue commun : rien
  // ne part, rien ne s'affiche (ni « non enregistrée », ni le motif du refus).
  it('passe-outre décliné à l’enregistrement : ni sync-devis, ni message', async () => {
    const enregistrerAvant = vi.fn(async () => ({ enregistre: false, passeOutreDecline: true }))
    const onRecharger = vi.fn()
    rendre({ enregistrerAvant, onRecharger })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await waitFor(() => expect(enregistrerAvant).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('passe-outre décliné à la resynchro : aucun refus affiché', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue({
      response: { status: 409, data: {
        detail: 'Devis accepté : révisez-le.', revision_possible: true,
        passe_outre: 'directeur', passe_outre_effet: 'Il reste accepté.' } },
    })
    rendre({ enregistrerAvant: vi.fn(async () => true) })
    await resynchroniserEtConfirmer() // ACAL1320 — sync-devis ne part qu'à la confirmation de la carte
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    expect(screen.queryByText(/révisez-le/)).toBeNull()
  })

  // Vague 2 + ACAL1320 — l'aperçu d'un devis figé répond le même refus marqué que `sync-devis` : le dialogue commun
  // (intercepteur) pose la question ; un « non » ne montre ni carte ni refus, et rien ne part ensuite.
  it('passe-outre décliné à l’aperçu : ni carte, ni refus, ni sync-devis', async () => {
    calepinageApi.calepinages.apercuResync.mockRejectedValue({
      response: { status: 409, data: {
        detail: 'Devis « Accepté » : son calepinage est figé, ce document est clos.', revision_possible: true,
        passe_outre: 'directeur', passe_outre_effet: 'Il reste accepté.' } },
    })
    rendre({ enregistrerAvant: vi.fn(async () => true) })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    expect(screen.queryByText(/ce document est clos/)).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  const SYNC_OK = { data: { inchange: false, lignes_ajoutees: 0, avertissements: [] } }
  const enTete = (config) => config?.headers?.['X-Taqinor-Passe-Outre']

  it('aperçu passé outre : la carte dit ce que devient le devis accepté, la confirmation porte l’en-tête', async () => {
    // L'intercepteur a rejoué l'aperçu après « Passer outre » : la réponse le dit (`config._passeOutre`).
    calepinageApi.calepinages.apercuResync.mockResolvedValue({
      data: { ...APERCU_RESYNC, statut: 'accepte', corrige_apres_envoi: false }, config: { _passeOutre: true } })
    calepinageApi.calepinages.syncDevis.mockResolvedValue(SYNC_OK)
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger: vi.fn() })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toHaveTextContent(`Ce devis est accepté : ${MESSAGE_FIGE_MODIFIE}`)
    expect(screen.getByTestId('cal-devis-resync-apercu')).not.toHaveTextContent(MESSAGE_BROUILLON_MIS_A_JOUR)
    // L'écran, lui, a envoyé l'aperçu SANS l'en-tête : la question appartient au dialogue commun.
    expect(enTete(calepinageApi.calepinages.apercuResync.mock.calls[0][1])).toBeUndefined()
    await userEvent.click(screen.getByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    const [, corps, config] = calepinageApi.calepinages.syncDevis.mock.calls[0]
    expect(corps).toMatchObject({ apercu_confirme: true, jeton_apercu: APERCU_RESYNC.jeton })
    expect(enTete(config)).toBe('directeur') // une seule question par geste
  })

  it('lot 69 — devis envoyé : la carte dit la version 2 avant le geste, puis nomme la version 2 et l’ouvre', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { ...APERCU_RESYNC, statut: 'envoye' } })
    const message = 'Ce devis avait déjà été envoyé : la version 2 (DEV-202612-0102) a été créée et porte la mise à '
      + 'jour ; le devis envoyé DEV-202612-0101 ne change pas.'
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, lignes_ajoutees: 0, avertissements: [],
      version_creee: { id: 102, reference: 'DEV-202612-0102', version: 2,
        remplace: { id: 101, reference: 'DEV-202612-0101' }, message } } })
    const onRecharger = vi.fn()
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-resync-statut')).toHaveTextContent(MESSAGE_ENVOYE_VERSION_2)
    expect(MESSAGE_ENVOYE_VERSION_2).toBe(
      'Ce devis a déjà été envoyé : la mise à jour crée une version 2, le devis envoyé ne change pas.')
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    const confirmer = screen.getByTestId('cal-devis-resync-confirmer')
    expect(confirmer).toHaveTextContent('Créer la version 2')
    await userEvent.click(confirmer)
    const carte = await screen.findByTestId('cal-devis-avertissements')
    expect(carte).toHaveTextContent(message)
    expect(within(carte).getByTestId('cal-devis-version-creee')).toHaveTextContent('Ouvrir la version 2 (DEV-202612-0102)')
    expect(within(carte).getByTestId('cal-devis-version-creee')).toHaveAttribute('href', '/ventes/devis/102')
    // Rien ne se recharge avant « J’ai lu » : la version 2 reste lisible.
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('lot 69 — version 2 créée sans le droit de lire les devis : la phrase seule, aucun lien deviné', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { ...APERCU_RESYNC, statut: 'envoye' } })
    const message = 'Ce devis avait déjà été envoyé : la version 2 a été créée et porte la mise à jour ; le devis '
      + 'envoyé ne change pas.'
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [],
      version_creee: { version: 2, message } } })
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger: vi.fn() })
    await resynchroniserEtConfirmer()
    const carte = await screen.findByTestId('cal-devis-avertissements')
    expect(carte).toHaveTextContent(message)
    expect(within(carte).queryByTestId('cal-devis-version-creee')).toBeNull()
  })

  it('lot 69 (version2-fin) — « Créer la version 2 » sans réponse : l’aperçu est relu, la version créée est montrée avec son lien', async () => {
    // Contrat : `exemple` annonce la version 2 d'un envoyé ; relu après la création, `exemple_inchange` (brouillon) porte
    // la référence et l'id (`devis_id`) de la version créée.
    const inchange = exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_inchange')
    const relu = { ...inchange, reference: 'DEV-202611-0002', devis_id: 2 }
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: APERCU_RESYNC })
      .mockResolvedValueOnce({ data: relu })
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(
      Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' }))
    const onRecharger = vi.fn()
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger })
    await resynchroniserEtConfirmer()
    const lien = await screen.findByTestId('cal-devis-version-creee')
    expect(lien).toHaveTextContent('Ouvrir la version 2 (DEV-202611-0002)')
    expect(lien).toHaveAttribute('href', '/ventes/devis/2')
    expect(screen.getByTestId('cal-devis-avertissements')).toHaveTextContent(
      `La version 2 du devis (DEV-202611-0002) a été créée ; le devis envoyé ${APERCU_RESYNC.reference} ne change pas.`)
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1) // jamais renvoyée à l'aveugle
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('lot 69 (version2-fin) — sans réponse et relu sans trace de la version : patienter, jamais « Réessayez » à l’aveugle', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(
      Object.assign(new Error('timeout of 120000ms exceeded'), { code: 'ECONNABORTED' }))
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger: vi.fn() })
    await resynchroniserEtConfirmer()
    // Lot 69 (version2-duree) — 3 minutes de relecture avant tout message d'échec.
    await vi.advanceTimersByTimeAsync(DUREE_RELECTURE_VERSION_MS - INTERVALLE_RELECTURE_VERSION_MS)
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    await vi.advanceTimersByTimeAsync(INTERVALLE_RELECTURE_VERSION_MS)
    const refus = await screen.findByTestId('cal-devis-refus')
    expect(refus).toHaveTextContent(MESSAGE_SYNC_NON_CONFIRMEE)
    expect(within(refus).queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    // l'aperçu, puis une relecture tout de suite et une toutes les 10 s pendant 3 minutes
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(
      2 + DUREE_RELECTURE_VERSION_MS / INTERVALLE_RELECTURE_VERSION_MS)
  })

  it('lot 69 (version2-duree) — « Créer la version 2 » attend le délai du serveur, dit « Création de la version 2… », relit et nomme la version', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    // Contrat : `exemple` annonce la version 2 d'un envoyé ; `exemple_inchange` (brouillon) relu porte la version créée.
    const relu = { ...exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_inchange'),
      reference: 'DEV-202611-0002', devis_id: 2 }
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: APERCU_RESYNC })
      .mockResolvedValueOnce({ data: APERCU_RESYNC }).mockResolvedValueOnce({ data: APERCU_RESYNC })
      .mockResolvedValueOnce({ data: relu })
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(
      Object.assign(new Error('timeout of 120000ms exceeded'), { code: 'ECONNABORTED' }))
    const toasts = nombreErreursEmises()
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger: vi.fn() })
    await resynchroniserEtConfirmer()
    const [, , config] = calepinageApi.calepinages.syncDevis.mock.calls[0]
    expect(config.timeout).toBe(DELAI_CREATION_VERSION_MS) // une création de 60 s n'est pas un échec
    expect(DELAI_CREATION_VERSION_MS).toBeGreaterThan(60000)
    // Pendant la relecture : la phrase d'attente, le bouton occupé, aucun message d'échec, aucun toast.
    expect(await screen.findByTestId('cal-devis-creation-version')).toHaveTextContent('Création de la version 2…')
    expect(screen.getByTestId('cal-resynchroniser-devis')).toBeDisabled()
    expect(screen.getByTestId('cal-resynchroniser-devis')).toHaveTextContent('Création de la version 2…')
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    await vi.advanceTimersByTimeAsync(2 * INTERVALLE_RELECTURE_VERSION_MS)
    const lien = await screen.findByTestId('cal-devis-version-creee')
    expect(lien).toHaveTextContent('Ouvrir la version 2 (DEV-202611-0002)')
    expect(lien).toHaveAttribute('href', '/ventes/devis/2')
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
    expect(screen.queryByTestId('cal-devis-creation-version')).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    expect(nombreErreursEmises()).toBe(toasts)
  })

  it('enregistrement passé outre : l’aperçu puis sa confirmation portent l’en-tête', async () => {
    const enregistrerAvant = vi.fn(async () => ({ enregistre: true, passeOutre: true }))
    calepinageApi.calepinages.syncDevis.mockResolvedValue(SYNC_OK)
    rendre({ enregistrerAvant, onRecharger: vi.fn() })
    await resynchroniserEtConfirmer()
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    expect(enregistrerAvant).toHaveBeenCalledWith({ silencieux: true, sansDevis: true })
    expect(enTete(calepinageApi.calepinages.apercuResync.mock.calls[0][1])).toBe('directeur')
    expect(enTete(calepinageApi.calepinages.syncDevis.mock.calls[0][2])).toBe('directeur')
  })

  it('sans passe-outre : ni l’aperçu ni la confirmation ne portent l’en-tête', async () => {
    calepinageApi.calepinages.syncDevis.mockResolvedValue(SYNC_OK)
    rendre({ enregistrerAvant: vi.fn(async () => true), onRecharger: vi.fn() })
    await resynchroniserEtConfirmer()
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    expect(enTete(calepinageApi.calepinages.apercuResync.mock.calls[0][1])).toBeUndefined()
    expect(enTete(calepinageApi.calepinages.syncDevis.mock.calls[0][2])).toBeUndefined()
  })
})

/* ACAL171 (D-ACAL-9) — le refus 422 ÉLECTRIQUE et la dérogation. Les corps
   viennent du contrat COMMITTÉ `calepinage_publication_electrique.json`. */
describe('BoutonDevis — verdict électrique (ACAL171)', () => {
  const REFUS = exempleContrat('calepinage', 'calepinage_publication_electrique',
    'exemple_refus_409')
  const DEROGUE = exempleContrat('calepinage', 'calepinage_publication_electrique',
    'exemple_derogue')
  const MANQUANTES = exempleContrat('calepinage', 'calepinage_publication_electrique',
    'exemple_avec_manquantes')
  const CORPS = exempleContrat('calepinage', 'calepinage_publication_electrique',
    'corps_derogation')

  // Le droit `calepinage_approuver` est SERVI par l'agrégat de détail
  // (`permissions.peut_deroger`, contrat calepinage_detail.json).
  const avecDroit = (peutDeroger) => ({
    ...DETAIL_VIDE,
    permissions: { ...DETAIL_VIDE.permissions, peut_deroger: peutDeroger },
  })

  async function refuser(peutDeroger = true) {
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({
      response: { status: 409, data: REFUS },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: avecDroit(peutDeroger) })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    return screen.findByTestId('cal-devis-bloquants')
  }

  it('422 électrique liste les bloquants et propose la dérogation', async () => {
    const bloc = await refuser()
    const lignes = screen.getAllByTestId('cal-devis-bloquant')
    expect(lignes).toHaveLength(REFUS.electrique.bloquants.length)
    REFUS.electrique.bloquants.forEach((b, i) => {
      expect(lignes[i]).toHaveTextContent(b.libelle)
      expect(lignes[i]).toHaveTextContent(b.detail)
    })
    expect(bloc).toHaveTextContent(REFUS.detail)
    // Lot 69 (devis-bloque, point 2) — le texte servi passe par le refus replié du pied (même composant que les autres refus).
    expect(bloc.querySelector('p.cdoc-refus-detail')?.textContent).toContain(REFUS.detail)
    expect(screen.getByTestId('cal-devis-motif')).toBeInTheDocument()
    expect(screen.getByTestId('cal-devis-passer-outre'))
      .toHaveTextContent('Passer outre et générer')
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('T4-X5-007 — refus électrique : aucun nom de champ technique, dit UNE fois (le toast global est coupé)', async () => {
    const terre = {
      code: 'TERRE_JUSTIFICATION_MANQUANTE',
      // Lot 15 — le libellé tel que `_motifs_de_la_terre` le sert aujourd'hui (ACAL1540 : plus de clé finale).
      libelle: 'prise de terre non fournie au marché : la justification de continuité de la terre existante reste '
        + 'à cocher',
      detail: '', cible: { etape: 'electrique', onglet: 'decisions-electriques', champ: 'acal154-champ-justification_continuite' },
    }
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({
      response: { status: 409, data: { ...REFUS, electrique: { ...REFUS.electrique, bloquants: [terre] } } },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: avecDroit(false) })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const bloc = await screen.findByTestId('cal-devis-bloquants')
    expect([bloc.textContent.includes('reste à cocher'), bloc.textContent.includes('terre.justification_continuite')]).toEqual([true, false])
    // R45-8 / ACAL2132 — « Régler » mène à la case de justification servie (`terre.py::CIBLES_DES_MOTIFS`), focalisée.
    expect([screen.getByTestId('cal-devis-regler').textContent, screen.getByTestId('cal-devis-regler').getAttribute('href')]).toEqual(['Régler dans Électrique', `/calepinage/${DETAIL_VIDE.id}?onglet=decisions-electriques&champ=acal154-champ-justification_continuite`])
    expect(calepinageApi.calepinages.genererDevis.mock.calls[0][2]).toMatchObject({ suppressErrorToast: true })
  })

  // ACAL1439 (C3) — « module substitué » (exemple committé) : dit UNE fois, dans l'encadré ; ni toast, ni clé technique.
  it('ACAL1439 — 409 module_substitue : refus dit une fois dans l’encadré, annoncé et amené dans la vue, sans toast', async () => {
    const SUBSTITUE = exempleContrat('calepinage', 'calepinage_publication', 'exemple_409_module_substitue')
    const avant = nombreErreursEmises()
    const amener = (Element.prototype.scrollIntoView = vi.fn()) // lot 69 — jamais muet sous le pli (pose_incomplete : `detail` nu)
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({ response: { status: 409, data: SUBSTITUE } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const bloc = await screen.findByTestId('cal-devis-conflit')
    expect(bloc).toHaveAttribute('role', 'alert')
    expect(amener.mock.instances).toContain(bloc)
    expect(bloc).toHaveTextContent(SUBSTITUE.detail)
    expect(document.body.textContent.split(SUBSTITUE.detail).length - 1).toBe(1)
    expect(document.body).not.toHaveTextContent(SUBSTITUE.champ)
    expect(document.body).not.toHaveTextContent(SUBSTITUE.code)
    expect(calepinageApi.calepinages.genererDevis.mock.calls[0][2]).toMatchObject({ suppressErrorToast: true })
    expect(nombreErreursEmises()).toBe(avant)
  })

  it('R52 (ACAL867) — le refus est AMENÉ dans la vue (scrollIntoView), annoncé, et nomme le contrôle rouge avec « Régler »', async () => {
    const amener = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = amener
    try {
      const bloc = await refuser()
      // le cadre lui-même est l'annonce (role="alert"), amené à l'écran dès qu'il paraît
      expect(bloc).toHaveAttribute('role', 'alert')
      await waitFor(() => expect(amener).toHaveBeenCalled())
      expect(amener.mock.instances).toContain(bloc)
      // le contrôle rouge est nommé, avec son lien « Régler » vers l'étape Électrique
      const regler = screen.getAllByTestId('cal-devis-regler')
      expect(regler).toHaveLength(REFUS.electrique.bloquants.length)
      expect(regler[0]).toHaveTextContent('Régler')
      expect(regler[0].getAttribute('href')).toBe(`/calepinage/${DETAIL_VIDE.id}?onglet=verdict-electrique`)
      expect(screen.getAllByTestId('cal-devis-bloquant')[0]).toContainElement(regler[0])
    } finally {
      Element.prototype.scrollIntoView = avant
    }
  })

  it('R52 reprise — « Régler » d’un contrôle de chaînes ouvre l’onglet Affectation, où l’affectation se règle', async () => {
    // Les codes tels que les sert l'agrégateur (`electrique.py::CODE_AFFECTATION`, `core/electrique/chaines.py` CH_*) ;
    // un code sans onglet de réglage connu garde l'étape Électrique, dont le verdict le range et mène à son onglet.
    const bloquants = [
      { code: 'AFFECTATION_REFUSEE', libelle: 'la chaîne 2 mélange deux orientations', detail: 'affectation manuelle' },
      { code: 'CH_PARTITION_NON_EGALE', libelle: 'chaînes de longueurs différentes sur une entrée', detail: '' },
      { code: 'voc_cold_under_vmax', libelle: 'Voc à froid sous la tension maximale', detail: '' },
    ]
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({
      response: { status: 409, data: { ...REFUS, electrique: { ...REFUS.electrique, bloquants } } },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: avecDroit(true) })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-bloquants')
    const regler = screen.getAllByTestId('cal-devis-regler').map((lien) => lien.getAttribute('href'))
    expect(regler).toEqual([
      `/calepinage/${DETAIL_VIDE.id}?onglet=affectation`,
      `/calepinage/${DETAIL_VIDE.id}?onglet=affectation`,
      `/calepinage/${DETAIL_VIDE.id}?onglet=verdict-electrique`,
    ])
  })

  it('Lot 15 — garde : une clé interne finale encore servie est retirée du bloquant, le reste intact', () => {
    expect(texteBloquant({ code: 'X', libelle: 'justification de terre reste à cocher (terre.justification_continuite)' }))
      .toBe('justification de terre reste à cocher')
  })

  it('R13 — dérogation saisie, génération encore en vol (409 « en cours ») : le bouton se libère et dit la raison du serveur', async () => {
    await refuser()
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 120000ms exceeded' })
      .mockRejectedValueOnce({ response: { status: 409, data: EN_COURS } })
    await userEvent.type(screen.getByTestId('cal-devis-motif'), CORPS.derogation_electrique.motif)
    await userEvent.click(screen.getByTestId('cal-devis-passer-outre'))
    expect(await screen.findByTestId('cal-devis-conflit')).toHaveTextContent(EN_COURS.detail)
    const bouton = screen.getByTestId('cal-generer-devis')
    expect(bouton).toBeEnabled()
    expect(bouton).toHaveTextContent('Générer le devis')
    expect(screen.getByTestId('cal-devis-passer-outre')).toBeEnabled()
  })

  it('dérogation sans motif refusée sous le champ', async () => {
    await refuser()
    await userEvent.click(screen.getByTestId('cal-devis-passer-outre'))
    expect(await screen.findByTestId('cal-devis-motif-erreur'))
      .toHaveTextContent('Saisissez le motif de la dérogation.')
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1)
  })

  it('renvoi avec derogation_electrique', async () => {
    await refuser()
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: DEROGUE })
    const motif = CORPS.derogation_electrique.motif
    await userEvent.type(screen.getByTestId('cal-devis-motif'), motif)
    await userEvent.click(screen.getByTestId('cal-devis-passer-outre'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenLastCalledWith(DETAIL_VIDE.id, CORPS, SANS_TOAST))
    expect(await screen.findByTestId('cal-devis-ouvrir'))
      .toHaveAttribute('href', `/ventes/devis/${DEROGUE.devis}`)
    expect(screen.queryByTestId('cal-devis-bloquants')).toBeNull()
  })

  it('ACAL2145 (B3) — Directeur : « Passer outre » puis le motif de dérogation ; le renvoi porte les DEUX passes-outre, le devis est créé sans boucle', async () => {
    // Le rejeu du dialogue commun (en-tête posé, `_passeOutre`) rend le refus électrique : le panneau du motif s'ouvre.
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: REFUS }, config: { _passeOutre: true } })
      .mockResolvedValueOnce({ data: DEROGUE })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: avecDroit(true) })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-bloquants')
    await userEvent.type(screen.getByTestId('cal-devis-motif'), CORPS.derogation_electrique.motif)
    await userEvent.click(screen.getByTestId('cal-devis-passer-outre'))
    expect(await screen.findByTestId('cal-devis-ouvrir')).toHaveAttribute('href', `/ventes/devis/${DEROGUE.devis}`)
    const [, corps, config] = calepinageApi.calepinages.genererDevis.mock.calls[1]
    expect(corps).toEqual(expect.objectContaining(CORPS))
    expect(config.headers).toEqual({ 'X-Taqinor-Passe-Outre': 'directeur' })
    expect(config._passeOutre).toBe(true)
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2)
  })

  it('indéterminé affiché sans blocage', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: MANQUANTES })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const bloc = await screen.findByTestId('cal-devis-indetermine')
    for (const m of MANQUANTES.electrique.manquantes) expect(bloc).toHaveTextContent(m)
    // Le devis EST créé : on peut l'ouvrir, rien n'est bloqué.
    expect(screen.getByTestId('cal-devis-ouvrir'))
      .toHaveAttribute('href', `/ventes/devis/${MANQUANTES.devis}`)
    expect(screen.queryByTestId('cal-devis-bloquants')).toBeNull()
  })

  it('ACAL935 : « À compléter : N points » au cadre, jamais « indéterminé »', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique',
      'exemple_evaluation')
    const data = { ...MANQUANTES, electrique: { ...evaluation.electrique, points: 16, derogation: null } }
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const bloc = await screen.findByTestId('cal-devis-indetermine')
    expect(bloc).toHaveTextContent('À compléter : 16 points')
    expect(bloc).not.toHaveTextContent(/indéterminé/i)
    expect(bloc).not.toHaveTextContent(/conforme/i)
  })

  it('ACAL935 : sur l’échantillon de contrat (seules les manquantes vidées), le cadre lit `etat` et `points` servis', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique',
      'exemple_evaluation')
    const { etat, points } = evaluation.electrique
    expect(etat).toBe('a_completer')
    // Sans liste de manquantes, seul `etat` / `points` peut dire l'état (pas le repli sur la liste).
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({
      data: { devis: 711, reference: 'DEV-2612-0711', electrique: { ...evaluation.electrique, manquantes: [] } },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent(`À compléter : ${points} point`)
    expect(carte).not.toHaveTextContent(/indéterminé|indetermine/i)
  })

  it('ACAL935 / R42 : « Devis … créé » dit « À compléter : N points » EN CLAIR, même sans liste de manquantes', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique',
      'exemple_evaluation')
    // La réponse réelle d'un devis créé sur un dossier à compléter : `etat` a_completer, `points` 2, `manquantes` vide.
    const data = { devis: 711, reference: 'DEV-2612-0711',
      electrique: { ...evaluation.electrique, etat: 'a_completer', points: 2, manquantes: [], derogation: null } }
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    const etat = within(carte).getByTestId('cal-devis-etat')
    expect(etat).toHaveTextContent('À compléter : 2 points')
    // Visible d'emblée : pas dans le repli « Détails pour le technicien ».
    expect(etat.closest('details')).toBeNull()
    expect(carte).not.toHaveTextContent(/indéterminé|conforme/i)
  })

  it('D4 : pendant la création du devis, l’état « en cours » est publié pour le bouton du haut, puis retiré', async () => {
    let finir
    calepinageApi.calepinages.genererDevis.mockImplementationOnce(() => new Promise((r) => { finir = r }))
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    const cle = cleIssueDevis(DETAIL_VIDE.id, 'creation-en-cours')
    expect(lireIssueDevis(cle)).not.toBe(true)
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(lireIssueDevis(cle)).toBe(true))
    expect(screen.getByTestId('cal-generer-devis')).toHaveTextContent('Génération du devis…')
    finir({ data: { devis: 714, reference: 'DEV-2612-0714', electrique: { etat: 'pret', points: 0, manquantes: [] } } })
    await waitFor(() => expect(lireIssueDevis(cle)).toBe(false))
  })

  it('R41-11 / R41-20 / R41-13 : occupé DÈS le clic, un seul geste même remonté, le haut dit le même libellé, relu après le 201', async () => {
    let enregistre
    const enregistrerAvant = vi.fn(() => new Promise((r) => { enregistre = r }))
    let finir
    calepinageApi.calepinages.genererDevis.mockImplementationOnce(() => new Promise((r) => { finir = r }))
    const onRelire = vi.fn()
    const Haut = () => <span data-testid="haut">{libelleDevisOccupe(usePhaseDevis())}</span>
    const monter = (detail = DETAIL_VIDE) => render(<MemoryRouter><Haut /><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={detail}
      enregistrerAvant={enregistrerAvant} onRelire={onRelire} /></MemoryRouter>)
    const premier = monter()
    const bas = await screen.findByTestId('cal-generer-devis')
    fireEvent.click(bas)
    fireEvent.click(bas)
    expect(bas).toBeDisabled()
    expect(bas).toHaveAttribute('aria-busy', 'true')
    expect(bas).toHaveTextContent('Enregistrement…')
    expect(screen.getByTestId('haut')).toHaveTextContent('Enregistrement…')
    expect(lireIssueDevis(cleIssueDevis(DETAIL_VIDE.id, 'creation-en-cours'))).toBe(true)
    // Le portail « Documents » se remonte : la nouvelle instance est occupée aussi et ne relance rien.
    premier.unmount()
    monter()
    const remonte = await screen.findByTestId('cal-generer-devis')
    expect(remonte).toBeDisabled()
    fireEvent.click(remonte)
    await act(async () => { enregistre({ enregistre: true }) })
    await waitFor(() => expect(remonte).toHaveTextContent('Génération du devis…'))
    expect(screen.getByTestId('haut')).toHaveTextContent('Génération du devis…')
    await act(async () => {
      finir({ data: { devis: 715, reference: 'DEV-2612-0715', electrique: { etat: 'pret', points: 0, manquantes: [] } } })
    })
    await waitFor(() => expect(onRelire).toHaveBeenCalledTimes(1))
    expect(enregistrerAvant).toHaveBeenCalledTimes(1)
    expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(MESSAGE_ENREGISTREMENT_ECHOUE)).toBeNull()
    cleanup(); monter({ ...DETAIL_VIDE, devis: { id: 715 } }); await waitFor(() => expect(lireIssueDevis(cleIssueDevis(DETAIL_VIDE.id, 'creation-en-cours'))).toBe(false))
  })

  it('ACAL935 (D3) : la carte dit le MÊME total que le rail (Électrique 4 + Résultats 1 = 5), pas les seuls points électriques', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique',
      'exemple_evaluation')
    const data = { devis: 713, reference: 'DEV-2612-0713',
      electrique: { ...evaluation.electrique, etat: 'a_completer', points: 4, manquantes: [], derogation: null } }
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data })
    // La lecture que le rail lit : quatre points à l'étape Électrique, un à l'étape Résultats.
    const point = (code, etape) => ({ code, etat: 'a_regler', cible: { etape } })
    publierLecturePret(DETAIL_VIDE.id, null, [
      point('E1', 'electrique'), point('E2', 'electrique'), point('E3', 'electrique'), point('E4', 'electrique'),
      point('R1', 'resultats'),
    ])
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent('À compléter : 5 points')
    perimerLecturePret(DETAIL_VIDE.id, Number.MAX_SAFE_INTEGER)
  })

  it('Revue lot 69 : le total de la carte dit qu\'il couvre toutes les étapes (≠ les seuls points de l\'étape Électrique)', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique', 'exemple_evaluation')
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: { devis: 714, reference: 'DEV-2612-0714',
      electrique: { ...evaluation.electrique, etat: 'a_completer', points: 3, manquantes: [], derogation: null } } })
    const point = (code, etape) => ({ code, etat: 'a_regler', cible: { etape } })
    publierLecturePret(DETAIL_VIDE.id, null, [
      point('E1', 'electrique'), point('E2', 'electrique'), point('E3', 'electrique'), point('T1', 'toit'), point('P1', 'panneaux'), point('R1', 'resultats'),
    ])
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent('À compléter : 6 points (toutes les étapes)')
    perimerLecturePret(DETAIL_VIDE.id, Number.MAX_SAFE_INTEGER)
  })

  it('Revue lot 69 (ACAL935) : après le 201 le verdict est dit tout de suite, même si la relecture de l\'agrégat ne rapporte rien', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique', 'exemple_evaluation')
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: { devis: 756, reference: 'DEV-2612-0756',
      electrique: { ...evaluation.electrique, etat: 'a_completer', points: 3, manquantes: [], derogation: null } } })
    const onRelire = vi.fn() // l'agrégat relu ne porte pas encore le devis : le bouton garde sa phase tenue
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, onRelire })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    expect(onRelire).toHaveBeenCalledTimes(1)
    expect(carte).toHaveTextContent('DEV-2612-0756')
    expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent('À compléter : 3 points')
    // Libère la phase tenue (module) : un agrégat qui porte le devis la lève, comme au test R41-11.
    cleanup(); rendre({ calepinageId: DETAIL_VIDE.id, detail: { ...DETAIL_VIDE, devis: { id: 756 } } })
    await waitFor(() => expect(lireIssueDevis(cleIssueDevis(DETAIL_VIDE.id, 'creation-en-cours'))).toBe(false))
  })

  describe('ACAL935 (D3) : la carte emploie le CALCUL du rail (aReglerDuRail), pas seulement son magasin', () => {
    const point = (code, etape, etat = 'a_regler') => ({ code, etat, cible: etape ? { etape } : undefined })
    const carteApresCreation = async (props = {}) => {
      const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique', 'exemple_evaluation')
      calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: { devis: 715, reference: 'DEV-2612-0715',
        electrique: { ...evaluation.electrique, etat: 'a_completer', points: 3, manquantes: [], derogation: null } } })
      rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, ...props })
      await userEvent.click(await screen.findByTestId('cal-generer-devis'))
      return screen.findByTestId('cal-devis-cree')
    }
    afterEach(() => {
      perimerLecturePret(DETAIL_VIDE.id, Number.MAX_SAFE_INTEGER)
      publierRefus(DETAIL_VIDE.id, [], 'test-d3')
    })

    it('un refus de simulation publié sur Résultats compte pour ce qu’il est (comme au rail)', async () => {
      publierLecturePret(DETAIL_VIDE.id, null, [point('E1', 'electrique'), point('R1', 'resultats')])
      publierRefus(DETAIL_VIDE.id, [{ code: 'a' }, { code: 'b' }], 'test-d3')
      const carte = await carteApresCreation()
      // Électrique 1 + refus Résultats 2 (et non le 1 de la lecture).
      expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent('À compléter : 3 points')
    })

    it('une étape absente d’une lecture partielle retombe sur le parcours servi (comme au rail)', async () => {
      // Lecture complète (donc plus « en chargement ») où seule l'étape Électrique a un contrôle : Résultats est absente.
      publierLecturePret(DETAIL_VIDE.id, null, [point('E1', 'electrique')])
      const parcours = { etats: {}, manque: [{ etape: 'resultats', gravite: 'a_regler', nombre: 2 }] }
      const carte = await carteApresCreation({ parcours })
      expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent('À compléter : 3 points')
    })

    it('la clé « autres » n’est pas comptée (le rail ne l’affiche pas)', async () => {
      publierLecturePret(DETAIL_VIDE.id, null, [point('E1', 'electrique'), point('X1', null), point('X2', null)])
      const carte = await carteApresCreation()
      expect(within(carte).getByTestId('cal-devis-etat')).toHaveTextContent('À compléter : 1 point')
    })

    it('un total de 0 ne laisse plus « À compléter : N » (le rail ne dit rien non plus)', async () => {
      publierLecturePret(DETAIL_VIDE.id, null, [point('E1', 'electrique', 'ok'), point('R1', 'resultats', 'ok')])
      const carte = await carteApresCreation()
      expect(within(carte).queryByTestId('cal-devis-etat')).toBeNull()
      expect(carte).not.toHaveTextContent(/À compléter/)
    })
  })

  it('ACAL935 / R42 : un dossier prêt n’affiche aucun état « À compléter »', async () => {
    const evaluation = exempleContrat('calepinage', 'calepinage_publication_electrique',
      'exemple_evaluation')
    const data = { devis: 712, reference: 'DEV-2612-0712',
      electrique: { ...evaluation.electrique, etat: 'pret', points: 0, manquantes: [], derogation: null } }
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    expect(within(carte).queryByTestId('cal-devis-etat')).toBeNull()
  })

  it('sans calepinage_approuver, pas de bouton Passer outre', async () => {
    await refuser(false)
    expect(screen.queryByTestId('cal-devis-passer-outre')).toBeNull()
    expect(screen.queryByTestId('cal-devis-motif')).toBeNull()
    expect(screen.getByTestId('cal-devis-derogation-reservee'))
      .toHaveTextContent('Dérogation réservée aux approbateurs')
  })

  it('Lot 69 (devis-bloque) — un point bloquant servi par « Prêt à envoyer ? » désactive le bouton avant l’envoi, sauf pour un approbateur', async () => {
    const controle = exempleContrat('calepinage', 'calepinage_pret_a_envoyer', 'exemple_points').controle
    publierLecturePret(DETAIL_VIDE.id, null, [controle])
    try {
      rendre({ calepinageId: DETAIL_VIDE.id, detail: avecDroit(false) })
      const bouton = await screen.findByTestId('cal-generer-devis')
      expect(bouton.disabled).toBe(true)
      expect(screen.getByTestId('cal-devis-bloque-avant').querySelector('p').textContent).toBe(`Devis bloqué : ${controle.libelle}.`)
      const regler = screen.getByTestId('cal-devis-bloque-regler')
      expect([regler.textContent, regler.getAttribute('href')])
        .toEqual(['Régler dans Électrique', `/calepinage/${DETAIL_VIDE.id}?onglet=decisions-electriques&champ=${controle.points[0].cible.champ}`])
      expect(screen.getByTestId('cal-devis-bloque-derogation').textContent).toBe('Un approbateur peut déroger.')
      await userEvent.click(bouton)
      expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
      cleanup()
      rendre({ calepinageId: DETAIL_VIDE.id, detail: avecDroit(true) })
      expect((await screen.findByTestId('cal-generer-devis')).disabled).toBe(false)
      expect(screen.queryByTestId('cal-devis-bloque-avant')).toBeNull()
    } finally {
      perimerLecturePret(DETAIL_VIDE.id, Number.MAX_SAFE_INTEGER)
    }
  })

  it('403 serveur sur la dérogation : le message du serveur, mot pour mot', async () => {
    await refuser()
    // La phrase servie par views/calepinages.py::_refus_derogation_sans_droit, lue de l'exemple du contrat :
    // jamais retapée (l'ancienne copie portait encore « (calepinage_approuver) », retiré au lot 22).
    const refus = exempleContrat('calepinage', 'calepinage_publication_electrique', 'exemple_refus_403')
    const MESSAGE = refus.derogation_electrique
    expect(MESSAGE).not.toMatch(/calepinage_approuver/)
    calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({
      response: { status: 403, data: refus },
    })
    await userEvent.type(screen.getByTestId('cal-devis-motif'), 'client informé')
    await userEvent.click(screen.getByTestId('cal-devis-passer-outre'))
    expect(await screen.findByTestId('cal-devis-refus')).toHaveTextContent(MESSAGE)
  })
})

describe('Lot 2 critique #32 — champs des portes ACAL116 nommés', () => {
  it('refus 400 {approbation} : le bandeau dit « Approbation »', async () => {
    const MESSAGE = 'Approbation à jour exigée avant de générer ou resynchroniser le devis'
    calepinageApi.calepinages.genererDevis.mockRejectedValue({
      response: { status: 400, data: { approbation: [MESSAGE] } },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const bloc = await screen.findByTestId('cal-devis-refus')
    expect(within(bloc).getByText('Approbation')).toBeInTheDocument()
    expect(bloc).toHaveTextContent(MESSAGE)
  })
})

describe('ACAL915 — ce que le devis chiffre, dit avant « Générer le devis »', () => {
  it('dès deux surfaces posées, la phrase est lue de l’exemple du contrat', () => {
    rendre({ detail: DETAIL_SANS_SELECTION })
    const surfaces = DETAIL.surfaces_chiffrables
    expect(surfaces.length).toBeGreaterThanOrEqual(2)
    const total = surfaces.reduce((t, s) => t + s.modules, 0)
    const phrase = `Le devis chiffre : ${surfaces.map((s) => `${s.libelle} (${s.modules})`).join(' + ')}`
      + ` = ${total} modules`
    expect(screen.getByTestId('cal-bouton-devis')).toHaveTextContent(phrase)
    expect(total).toBe(DETAIL.layout_nb_panneaux)
  })

  it('une seule surface (ou aucune) : aucune ligne', () => {
    rendre({ detail: { ...DETAIL, surfaces_chiffrables: DETAIL.surfaces_chiffrables.slice(0, 1) } })
    expect(screen.getByTestId('cal-bouton-devis')).not.toHaveTextContent('Le devis chiffre :')
    cleanup()
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    expect(screen.getByTestId('cal-bouton-devis')).not.toHaveTextContent('Le devis chiffre :')
  })
})

describe('ACAL968 — une case par surface (toit ET champ au sol), toutes cochées à l’ouverture', () => {
  const SANS_DEVIS = { ...DETAIL_VIDE, surfaces_chiffrables: SURFACES_SANS_SELECTION }
  const CORPS = exempleContrat('calepinage', 'calepinage_publication', 'corps_surfaces_chiffrees')

  it('tout coché : aucun corps ; la décochée est absente du corps', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { devis: 42, reference: 'DEV-2609-0042', deduplique: false },
    })
    rendre({ calepinageId: SANS_DEVIS.id, detail: SANS_DEVIS })
    const cases = screen.getAllByRole('checkbox')
    expect(cases).toHaveLength(DETAIL.surfaces_chiffrables.length)
    cases.forEach((c) => expect(c).toBeChecked())
    const toit = DETAIL.surfaces_chiffrables.find((s) => s.kind === 'toit')
    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(toit.libelle) }))
    await userEvent.click(screen.getByTestId('cal-generer-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalled())
    const corps = calepinageApi.calepinages.genererDevis.mock.calls[0][1]
    expect(corps.surfaces_chiffrees).toEqual(CORPS.surfaces_chiffrees)
    expect(corps.surfaces_chiffrees).not.toContain(toit.cle)
  })

  it('plus rien de coché : « Générer le devis » désactivé, et dit pourquoi', async () => {
    rendre({ calepinageId: SANS_DEVIS.id, detail: SANS_DEVIS })
    for (const c of screen.getAllByRole('checkbox')) await userEvent.click(c)
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
    expect(screen.getByTestId('cal-bouton-devis')).toHaveTextContent('Cochez au moins une surface')
  })

  // ACAL968 — la zone de toucher de chaque case : l'étiquette qui l'enveloppe est haute d'au moins 44 px et lit 12 px.
  // jsdom n'applique pas Tailwind : on prouve les classes posées sur CHAQUE étiquette, pas la taille mesurée (à voir à l'écran).
  it('chaque case est dans une étiquette min-h-[44px] au texte text-xs', () => {
    rendre({ calepinageId: SANS_DEVIS.id, detail: SANS_DEVIS })
    const cases = screen.getAllByRole('checkbox')
    expect(cases).toHaveLength(DETAIL.surfaces_chiffrables.length)
    cases.forEach((c) => {
      const etiquette = c.closest('label')
      expect(etiquette).not.toBeNull()
      expect(etiquette).toHaveClass('min-h-[44px]', 'text-xs')
    })
  })
})

/* Recette R2-17 / R2-22 / R2-23 (nuit du 22/11/2026) — les questions de « Générer » et le
   message d'une resynchronisation refusée. Corps du contrat COMMITTÉ
   `calepinage_publication.json`, jamais tapés à la main. */
describe('BoutonDevis — recette R2 (pose au-delà de la cible, devis existant, resynchro refusée)', () => {
  const POSE = exempleContrat('calepinage', 'calepinage_publication', 'exemple_409_confirmation_taille_pose')
  const EXISTANT = exempleContrat('calepinage', 'calepinage_publication', 'exemple_409_devis_existant')
  const RATTACHER = exempleContrat('calepinage', 'calepinage_publication', 'corps_rattacher_devis')
  const AUTRE = exempleContrat('calepinage', 'calepinage_publication', 'corps_creer_autre_devis')
  const CONFIRMER = exempleContrat('calepinage', 'calepinage_publication', 'corps_confirmer_taille')

  it('R2-17 : la pose au-delà de 2 × la cible pose la MÊME question, « Confirmer » passe', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: POSE } })
      .mockResolvedValueOnce({ data: { devis: 75, reference: 'DEV-2611-0075', deduplique: false } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const encadre = await screen.findByTestId('cal-devis-confirmation-taille')
    expect(encadre).toHaveTextContent(POSE.detail)
    expect(encadre).toHaveTextContent(POSE.refus)
    await userEvent.click(within(encadre).getByRole('button', { name: 'Confirmer et générer' }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenLastCalledWith(DETAIL_VIDE.id, CONFIRMER, SANS_TOAST))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2611-0075 créé')
  })

  it('R2-22 : devis existant ⇒ « Rattacher » envoie son id, le rattachement est DIT (jamais « créé »)', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: EXISTANT } })
      .mockResolvedValueOnce({ data: { devis: EXISTANT.devis, reference: EXISTANT.reference, deduplique: true } })
    const onRecharger = vi.fn()
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE, onRecharger })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const question = await screen.findByTestId('cal-devis-existant')
    expect(question).toHaveTextContent(EXISTANT.detail)
    expect(screen.queryByTestId('cal-devis-conflit')).toBeNull()
    expect(within(question).getByRole('link', { name: 'Ouvrir le devis existant' }))
      .toHaveAttribute('href', `/ventes/devis/${EXISTANT.devis}`)
    await userEvent.click(within(question).getByRole('button',
      { name: `Rattacher ce calepinage au devis ${EXISTANT.reference}` }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenLastCalledWith(DETAIL_VIDE.id, RATTACHER, SANS_TOAST))
    const lu = await screen.findByTestId('cal-devis-avertissements')
    expect(lu).toHaveTextContent(`Calepinage rattaché au devis ${EXISTANT.reference}`)
    expect(screen.queryByTestId('cal-devis-cree')).toBeNull()
    expect(screen.queryByTestId('cal-devis-existant')).toBeNull()
    await userEvent.click(screen.getByTestId('cal-devis-j-ai-lu'))
    expect(onRecharger).toHaveBeenCalledTimes(1)
  })

  it('R2-22 : « Créer un autre devis » envoie creer_autre_devis, puis une question de taille garde ce choix', async () => {
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce({ response: { status: 409, data: EXISTANT } })
      .mockRejectedValueOnce({ response: { status: 409, data: POSE } })
      .mockResolvedValueOnce({ data: { devis: 78, reference: 'DEV-2611-0078', deduplique: false } })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await userEvent.click(within(await screen.findByTestId('cal-devis-existant'))
      .getByRole('button', { name: 'Créer un autre devis' }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenLastCalledWith(DETAIL_VIDE.id, AUTRE, SANS_TOAST))
    await userEvent.click(within(await screen.findByTestId('cal-devis-confirmation-taille'))
      .getByRole('button', { name: 'Confirmer et générer' }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis)
      .toHaveBeenLastCalledWith(DETAIL_VIDE.id, { ...AUTRE, ...CONFIRMER }, SANS_TOAST))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2611-0078 créé')
  })

  it('R2-23 / V1-01 : conception enregistrée, devis refusé ⇒ le motif du serveur, sans « envoyé » en dur', async () => {
    const MOTIF = 'Devis accepté : révisez-le'
    const ENVOYE = { ...DETAIL, devis: { ...DETAIL.devis, statut: 'accepte' } }
    // La valeur que l'atelier rend quand la conception est rangée mais la resynchro refusée.
    const enregistrerAvant = vi.fn(async () => ({ enregistre: true, devisModifie: false, motif: MOTIF }))
    rendre({ detail: ENVOYE, enregistrerAvant })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    const refus = await screen.findByTestId('cal-devis-refus')
    expect(refus).toHaveTextContent(
      `La conception est enregistrée, mais le devis lié ${DETAIL.devis.reference} n’a pas été modifié : ${MOTIF}`)
    expect(refus).not.toHaveTextContent('n’a pas pu être enregistrée')
    expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })
})

describe('ACAL1705 — le devis lié se rouvre d’un clic, lu sur le calepinage', () => {
  it('après rechargement, « Devis lié : DEV-… » est un lien vers le vrai devis (jamais du texte seul)', () => {
    rendre()
    const lien = screen.getByRole('link', { name: DETAIL.devis.reference })
    expect(lien).toHaveAttribute('href', `/ventes/devis/${DETAIL.devis.id}`)
    expect(lien).toHaveAttribute('data-testid', 'cal-devis-lie-lien')
  })

  it('après un 201, la carte « Devis … créé » est montée avec ses deux gestes', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({
      data: { devis: 42, reference: 'DEV-2609-0042', deduplique: false },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await screen.findByTestId('cal-devis-cree')
    expect(within(carte).getByRole('link', { name: 'Voir le devis' })).toHaveAttribute('href', '/ventes/devis/42')
    expect(within(carte).getByRole('button', { name: 'Revenir à la conception' })).toBeTruthy()
  })

  it('ACAL1957 — un 201 est annoncé à l’atelier de CE calepinage (qui relit son contexte) ; un refus ne l’est pas', async () => {
    const { ecouterDevisGenere } = await import('./atelier/contexteAtelier')
    const relu = vi.fn()
    const arreter = ecouterDevisGenere(DETAIL_VIDE.id, relu)
    try {
      calepinageApi.calepinages.genererDevis.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'Refusé.' } } })
      rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
      await userEvent.click(await screen.findByTestId('cal-generer-devis'))
      await screen.findByText('Refusé.')
      expect(relu).not.toHaveBeenCalled()
      calepinageApi.calepinages.genererDevis.mockResolvedValue({ data: { devis: 42, reference: 'DEV-2609-0042' } })
      await userEvent.click(screen.getByTestId('cal-generer-devis'))
      await screen.findByTestId('cal-devis-cree')
      expect(relu).toHaveBeenCalledTimes(1)
    } finally { arreter() }
  })
})

/* ACAL1946 — le résultat de « Générer le devis » est dit dès la réponse, même quand l'écran s'est remonté pendant la
   requête (l'enregistrement préalable relit le contexte : le portail de l'étape Documents se remonte). */
describe('ACAL1946 — le résultat de « Générer le devis » est dit dès la réponse', () => {
  const QUESTION = exempleContrat('calepinage', 'calepinage_publication', 'exemple_409_confirmation_taille')
  it.each([
    ['réponse 201 ⇒ « Devis … créé » dit', (r) => r.ok({ data: { devis: 44, reference: 'DEV-2611-0044' } }),
      'cal-devis-cree', 'Devis DEV-2611-0044 créé'],
    ['409 confirmation_taille ⇒ la question dite', (r) => r.ko({ response: { status: 409, data: QUESTION } }),
      'cal-devis-confirmation-taille', QUESTION.detail],
    ['refus ⇒ le refus nommé', (r) => r.ko({ response: { status: 400, data: { detail: 'Calepinage verrouillé.' } } }),
      'cal-devis-refus', 'Calepinage verrouillé.'],
  ])('%s', async (_cas, repondre, testId, texte) => {
    const attente = {}
    calepinageApi.calepinages.genererDevis.mockImplementation(() => new Promise((ok, ko) => Object.assign(attente, { ok, ko })))
    const premier = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1))
    premier.unmount() // le portail se remonte pendant la requête
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    repondre(attente)
    expect(await screen.findByTestId(testId)).toHaveTextContent(texte)
  })
})

/* ACAL1972 — la carte « Devis … créé » à boîte nulle : le 201 relit le contexte de l'atelier (ACAL1957), la coque
   remonte le nœud de son portail ; la carte est rendue DANS le nœud monté, pas dans l'ancien, détaché. */
describe('ACAL1972 — 201 ⇒ la carte est rendue avec sa boîte après le rechargement du contexte', () => {
  function CoqueQuiSeRemonte() {
    const [tour, setTour] = useState(0)
    useEffect(() => ecouterDevisGenere(DETAIL_VIDE.id, () => setTour((t) => t + 1)), [])
    return (
      <MemoryRouter>
        <div key={tour} data-testid={`portail-${tour}`}>
          <BoutonDevis calepinageId={DETAIL_VIDE.id} detail={tour ? DETAIL : DETAIL_VIDE} />
        </div>
      </MemoryRouter>
    )
  }

  it('la carte et « Voir le devis » sont dans le portail remonté', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValue({ data: { devis: 44, reference: 'DEV-2611-0044' } })
    render(<CoqueQuiSeRemonte />)
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    const carte = await within(await screen.findByTestId('portail-1')).findByTestId('cal-devis-cree')
    expect(carte.isConnected).toBe(true)
    expect(carte).toHaveTextContent('Devis DEV-2611-0044 créé')
    expect(within(carte).getByTestId('cal-devis-ouvrir')).toHaveAttribute('href', '/ventes/devis/44')
  })
})

describe('ACAL1414 — la réouverture relit les surfaces que le devis lié chiffre', () => {
  const toit = DETAIL.surfaces_chiffrables.find((s) => s.kind === 'toit')
  const sol = DETAIL.surfaces_chiffrables.find((s) => s.kind !== 'toit')

  it('chiffree faux ⇒ case décochée, phrase = la seule surface chiffrée', () => {
    expect(toit.chiffree).toBe(false)
    expect(sol.chiffree).toBe(true)
    rendre()
    expect(screen.getByRole('checkbox', { name: new RegExp(toit.libelle) })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: new RegExp(sol.libelle) })).toBeChecked()
    expect(screen.getByTestId('cal-bouton-devis')).toHaveTextContent(
      `Le devis chiffre : ${sol.libelle} (${sol.modules}) = ${sol.modules} modules`)
  })

  it('« Resynchroniser le devis » envoie la même sélection', async () => {
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: true, devis: DETAIL.devis.id } })
    rendre()
    await resynchroniserEtConfirmer()
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalled())
    expect(calepinageApi.calepinages.syncDevis.mock.calls[0][1].surfaces_chiffrees).toEqual([sol.cle])
    // ACAL1320 — l'aperçu lu avant porte la MÊME sélection.
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledWith(DETAIL.id,
      { params: { surfaces: sol.cle }, suppressErrorToast: true })
  })

  it('le serveur change la sélection : l’écran la relit', () => {
    const { rerender } = rendre({ detail: DETAIL_SANS_SELECTION })
    screen.getAllByRole('checkbox').forEach((c) => expect(c).toBeChecked())
    rerender(
      <MemoryRouter>
        <BoutonDevis calepinageId={DETAIL.id} detail={DETAIL} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('checkbox', { name: new RegExp(toit.libelle) })).not.toBeChecked()
  })
})

/* ACAL1320 (D-ACAL-73 = corriger_dire) — « Resynchroniser le devis » DIT ce qu'il va changer AVANT d'agir ;
   pour un devis envoyé, que le devis reçu par le client sera corrigé ; rien n'est écrit avant la confirmation. */
describe('ACAL1320 — l’aperçu avant « Resynchroniser le devis »', () => {
  const INCHANGE = exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_inchange')
  const CAVIARDE = exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_sans_lecture_devis')

  // Lot 69 (fondateur 21/12/2026) — un devis envoyé n'est plus corrigé sur place : la version 2 est annoncée.
  it('devis envoyé : la version 2 est dite, les lignes et totaux servis ; sync-devis seulement après « Créer la version 2 »', async () => {
    const onRecharger = vi.fn()
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    rendre({ onRecharger })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))

    const carte = await screen.findByTestId('cal-devis-resync-apercu')
    expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent(
      `Devis ${APERCU_RESYNC.reference} — ${MESSAGE_ENVOYE_VERSION_2}`)
    const onduleur = APERCU_RESYNC.changements[1]
    expect(carte).toHaveTextContent(`${onduleur.designation_avant} → ${onduleur.designation_apres}`)
    expect(carte).toHaveTextContent('Total TTC :')
    expect(carte).toHaveTextContent(APERCU_RESYNC.avertissements[0])
    expect(carte).toHaveTextContent(MESSAGE_VERIFICATION_A_LA_CONFIRMATION)
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()

    await userEvent.click(within(carte).getByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    // Revue du 26/11 — SEULE la carte confirmée envoie `apercu_confirme` (contrat `corps_confirmation`).
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledWith(DETAIL.id,
      { surfaces_chiffrees: [DETAIL.surfaces_chiffrables.find((s) => s.chiffree).cle],
        ...exempleContrat('calepinage', 'calepinage_apercu_resync', 'corps_confirmation') }, SANS_TOAST)
    expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
  })

  it('revue — 409 apercu_perime à la confirmation : rien d’écrit, l’aperçu est relu et le dit', async () => {
    const PERIME = exempleContrat('calepinage', 'calepinage_apercu_resync', 'reponse_409_apercu_perime')
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce({ response: { status: 409, data: PERIME } })
    rendre()
    await resynchroniserEtConfirmer()
    expect(await screen.findByTestId('cal-devis-resync-avis')).toHaveTextContent(MESSAGE_APERCU_RELU)
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(2)
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-devis-conflit')).toBeNull()
  })

  it('lot 69 — 409 version_a_confirmer à la confirmation : pas une erreur, l’aperçu est relu avec l’annonce du serveur', async () => {
    const ANNONCE = exempleContrat('calepinage', 'calepinage_publication', 'sync_devis').exemple_409_version_a_confirmer
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce({ response: { status: 409, data: ANNONCE } })
    rendre()
    await resynchroniserEtConfirmer()
    expect(await screen.findByTestId('cal-devis-resync-avis')).toHaveTextContent(ANNONCE.version_annoncee.message)
    expect(screen.getByTestId('cal-devis-resync-confirmer')).toBeInTheDocument()
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(2)
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('cal-devis-conflit')).toBeNull()
  })

  it('revue — une retouche de la scène ferme la carte : rien n’est envoyé, l’écran dit de relancer', async () => {
    let retouchee = false
    rendre({ enregistrerAvant: vi.fn(async () => true), aDesRetouches: () => retouchee })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await screen.findByTestId('cal-devis-resync-apercu')
    retouchee = true
    expect(await screen.findByTestId('cal-devis-resync-ferme')).toHaveTextContent(MESSAGE_APERCU_FERME)
    expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('lot 69 — verdict bloquant annoncé par l’aperçu : phrase et « Régler » à la place du bouton ; « Annuler » ferme, rien envoyé', async () => {
    const BLOQUE = exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_verdict_bloquant')
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: BLOQUE })
    rendre({ detail: { ...DETAIL, permissions: { ...DETAIL.permissions, peut_deroger: false } } })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    const carte = await screen.findByTestId('cal-devis-resync-apercu')
    expect(within(carte).getByTestId('cal-devis-resync-refus')).toHaveTextContent(BLOQUE.refus_confirmation.detail)
    expect(within(carte).getByTestId('cal-devis-resync-regler')).toBeInTheDocument()
    expect(within(carte).queryByTestId('cal-devis-resync-confirmer')).toBeNull()
    await userEvent.click(within(carte).getByTestId('cal-devis-resync-annuler'))
    expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('rien à changer : la phrase est dite, aucune confirmation demandée, rien n’est envoyé', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: INCHANGE })
    rendre()
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-avertissements')).toHaveTextContent(MESSAGE_RIEN_A_CHANGER)
    expect(screen.queryByTestId('cal-devis-resync-confirmer')).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('ACAL1709 (critique M, B1) — brouillon à relever sans ligne changée : l’aperçu le dit, la confirmation appelle sync-devis, l’écran recharge', async () => {
    const A_RELEVER = 'Aucune ligne ne change, mais ce brouillon passera aux règles de calcul courantes et ses études seront refaites.'
    const RELEVEES = 'Aucune ligne n’a changé : le brouillon est passé aux règles de calcul courantes et ses études ont été refaites.'
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { ...INCHANGE, inchange: false, avertissements: [A_RELEVER] } })
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [RELEVEES] } })
    const onRecharger = vi.fn()
    rendre({ onRecharger })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    const carte = await screen.findByTestId('cal-devis-resync-apercu')
    expect(carte).toHaveTextContent(A_RELEVER)
    expect(screen.queryByText(MESSAGE_RIEN_A_CHANGER)).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()

    await userEvent.click(within(carte).getByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    expect(await screen.findByTestId('cal-devis-avertissements')).toHaveTextContent(RELEVEES)
    await userEvent.click(screen.getByTestId('cal-devis-j-ai-lu'))
    await waitFor(() => expect(onRecharger).toHaveBeenCalledTimes(1))
  })

  it('devis accepté : le 409 du serveur (révisable) dès l’aperçu, aucune confirmation, aucun sync-devis', async () => {
    calepinageApi.calepinages.apercuResync.mockRejectedValue({
      response: { status: 409, data: { detail: 'Devis accepté : révisez-le.', revision_possible: true } },
    })
    rendre()
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-conflit')).toHaveTextContent('Devis accepté : révisez-le.')
    expect(screen.getByTestId('cal-devis-reviser')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('brouillon : « mis à jour » ; sans lecture des devis (montants null) : aucun montant affiché', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { ...CAVIARDE, statut: 'brouillon',
      corrige_apres_envoi: false } })
    rendre()
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    const carte = await screen.findByTestId('cal-devis-resync-apercu')
    expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent(MESSAGE_BROUILLON_MIS_A_JOUR)
    expect(screen.getByTestId('cal-devis-resync-statut')).not.toHaveTextContent('Devis DEV')
    expect(carte).toHaveTextContent(`${CAVIARDE.changements[0].designation_apres} : quantité 3 → 2`)
    expect(carte).not.toHaveTextContent('MAD')
    expect(carte).not.toHaveTextContent('Total TTC')
    expect(within(carte).getByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Confirmer et resynchroniser')
  })
})

describe('D-ACAL-106 — « Générer le devis » selon le droit de la route generer-devis (calepinage_gerer)', () => {
  it('Technicien (calepinage_voir + calepinage_releve) : aucun bouton ; avec calepinage_gerer : le bouton', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const boutique = (permissions) => configureStore({ reducer: { auth: (s = { role: 'technicien', permissions }) => s } })
    const monter = (permissions) => render(
      <Provider store={boutique(permissions)}>
        <MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={DETAIL_VIDE} actionEtape /></MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(['calepinage_voir', 'calepinage_releve'])
    expect(screen.queryByTestId('cal-generer-devis')).toBeNull()
    unmount()
    monter(['calepinage_voir', 'calepinage_gerer'])
    expect(await screen.findByTestId('cal-generer-devis')).toBeInTheDocument()
  })
})

/* Revue ACAL1946 — l'issue retenue a une DURÉE DE VIE : le refus électrique survit lui aussi au remontage du portail ;
   un autre utilisateur du même onglet (même calepinage) ne la lit pas. (Quitter l'atelier l'oublie :
   `atelier/useAtelierBoot.test.js`.) */
describe('Revue ACAL1946 — l’issue retenue : remontage oui, autre utilisateur non', () => {
  const REFUS = exempleContrat('calepinage', 'calepinage_publication_electrique', 'exemple_refus_409')
  const monter = async (id) => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [], user: { id } }) => s } })
    return render(
      <Provider store={store}>
        <MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={DETAIL_VIDE} /></MemoryRouter>
      </Provider>,
    )
  }

  it('le refus électrique (bloquage) survit au remontage pendant la requête', async () => {
    const attente = {}
    calepinageApi.calepinages.genererDevis.mockImplementation(() => new Promise((ok, ko) => Object.assign(attente, { ok, ko })))
    const premier = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1))
    premier.unmount()
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    attente.ko({ response: { status: 409, data: REFUS } })
    expect(await screen.findByTestId('cal-devis-bloquants')).toBeTruthy()
  })

  it('un autre utilisateur (même onglet, même calepinage) ne voit pas « Devis … créé »', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: { devis: 44, reference: 'DEV-2611-0044' } })
    const a = await monter(7)
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2611-0044 créé')
    a.unmount()
    const b = await monter(8)
    await screen.findByTestId('cal-generer-devis')
    expect(screen.queryByTestId('cal-devis-cree')).toBeNull()
    b.unmount()
    await monter(7) // le même utilisateur, sans quitter l'atelier (remontage) : l'issue est toujours là
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2611-0044 créé')
  })
})

describe('ACAL935 — le refus d’une surface sans module : aucun nom de code à l’écran', () => {
  const PHRASE = 'Champ au sol « Parking » : renseignez « Module — puissance (Wc) » dans l’étape Toit, onglet Terrain (mode Expert) — '
    + 'sans elle, ses 8 modules ne peuvent pas être chiffrés. Puis relancez « Générer le devis ».'

  async function refuserAvec(champ) {
    calepinageApi.calepinages.genererDevis.mockRejectedValue({
      // Le corps réel : la clé est le contrat, `error` est l'enveloppe ajoutée par le gestionnaire du serveur.
      response: { status: 422, data: { [champ]: PHRASE, error: PHRASE } },
    })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    return screen.findByTestId('cal-devis-refus')
  }

  it('poseSurfaces.0.moduleWc : le titre nomme la surface et le champ de l’écran, la phrase dit où agir', async () => {
    const bloc = await refuserAvec('poseSurfaces.0.moduleWc')
    expect(bloc).toHaveTextContent('Surface de pose 1 · Module — puissance (Wc)')
    expect(bloc).toHaveTextContent(PHRASE)
    expect(bloc.textContent).not.toMatch(/moduleWc|poseSurfaces/i)
  })

  it('zones.2.geometry.moduleId : le pan 3, jamais la clé', async () => {
    const bloc = await refuserAvec('zones.2.geometry.moduleId')
    expect(bloc).toHaveTextContent('Pan 3 · Module')
    expect(bloc.textContent).not.toMatch(/moduleId|geometry|zones\./)
  })

  it('une clé inconnue : un titre français neutre, jamais la clé brute', async () => {
    const bloc = await refuserAvec('un_champ_interne.0.truc')
    expect(bloc).toHaveTextContent('Point à corriger')
    expect(bloc.textContent).not.toMatch(/un_champ_interne/)
  })
})

describe('ACAL2056 (D-ACAL-223) — un devis signé n’offre plus « Resynchroniser le devis »', () => {
  const servir = (valeur_texte, etat = 'info') => publierLecturePret(DETAIL.id, null, [
    { code: 'un_seul_chiffre', etat, valeur_texte, cible: { etape: 'panneaux' } }])
  afterEach(() => perimerLecturePret(DETAIL.id, Number.MAX_SAFE_INTEGER))

  it('signé aux anciennes règles : aucun bouton, la phrase TELLE QUE SERVIE ; non signé : le bouton, sans phrase', async () => {
    servir(MESSAGE_DEVIS_SIGNE)
    const signe = { ...DETAIL, devis: { ...DETAIL.devis, signe: true } }
    const { unmount } = rendre({ detail: signe })
    expect(await screen.findByTestId('cal-devis-signe')).toHaveTextContent(MESSAGE_DEVIS_SIGNE)
    expect(MESSAGE_DEVIS_SIGNE).toBe('Ce devis est signé : il garde la production standard de la ville, il ne sera pas modifié.')
    expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
    unmount()
    rendre({ detail: { ...DETAIL, devis: { ...DETAIL.devis, signe: false } } })
    expect(await screen.findByTestId('cal-resynchroniser-devis')).toBeTruthy()
    expect(screen.queryByTestId('cal-devis-signe')).toBeNull()
  })

  it('signé À JOUR (le serveur dit que le devis imprimera la pose) : ni bouton ni phrase', async () => {
    servir('Le devis imprimera la production de cette pose', 'ok')
    rendre({ detail: { ...DETAIL, devis: { ...DETAIL.devis, signe: true } } })
    expect(screen.queryByTestId('cal-devis-signe')).toBeNull()
    expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
    expect(document.body.textContent).not.toMatch(/production standard de la ville/)
  })

  it('signé sans lecture « Prêt à envoyer ? » en mémoire : aucune phrase, aucun bouton', async () => {
    rendre({ detail: { ...DETAIL, devis: { ...DETAIL.devis, signe: true } } })
    expect(screen.queryByTestId('cal-devis-signe')).toBeNull()
    expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
  })
})

describe('D-ACAL-228 — le refus de resynchronisation ne montre jamais un code brut', () => {
  async function resynchroniserRefuse(erreur) {
    calepinageApi.calepinages.syncDevis.mockRejectedValue(erreur)
    rendre()
    await resynchroniserEtConfirmer()
  }
  it('409 dont le seul « message » est un code : la phrase en clair, pas le code', async () => {
    await resynchroniserRefuse({ response: { status: 409, data: { detail: 'revision_possible' } } })
    const bloc = await screen.findByTestId('cal-devis-conflit')
    expect(bloc).toHaveTextContent(MESSAGE_REFUS_SANS_PHRASE)
    expect(bloc.textContent).not.toMatch(/revision_possible/)
  })
  it('refus dont le corps n’est qu’un code : titre français, phrase en clair', async () => {
    await resynchroniserRefuse({ response: { status: 403, data: { code: 'devis_signe' } } })
    const bloc = await screen.findByTestId('cal-devis-refus')
    expect(bloc).toHaveTextContent(MESSAGE_REFUS_SANS_PHRASE)
    expect(bloc.textContent).not.toMatch(/devis_signe/)
  })
})

describe('ACAL2056 — le Directeur garde son chemin « Passer outre » sur un devis signé', () => {
  async function rendreAvecRole(auth) {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = auth) => s } })
    const signe = { ...DETAIL, devis: { ...DETAIL.devis, signe: true } }
    return render(
      <Provider store={store}>
        <MemoryRouter><BoutonDevis calepinageId={DETAIL.id} detail={signe} /></MemoryRouter>
      </Provider>,
    )
  }
  it('Directeur : le bouton reste, la phrase « il ne sera pas modifié » est absente', async () => {
    await rendreAvecRole({ role: 'normal', role_nom: 'Directeur', permissions: ['journal_activite_voir', 'calepinage_gerer'] })
    expect(await screen.findByTestId('cal-resynchroniser-devis')).toBeTruthy()
    expect(screen.queryByTestId('cal-devis-signe')).toBeNull()
  })
  it('autre rôle (droit de générer, pas Directeur) : la phrase, sans bouton', async () => {
    publierLecturePret(DETAIL.id, null, [{ code: 'un_seul_chiffre', etat: 'info', valeur_texte: MESSAGE_DEVIS_SIGNE }])
    await rendreAvecRole({ role: 'responsable', role_nom: 'Commercial', permissions: ['calepinage_gerer'] })
    expect(await screen.findByTestId('cal-devis-signe')).toHaveTextContent(MESSAGE_DEVIS_SIGNE)
    expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
  })
})

const EMPREINTE_ANCIENNE = 'a'.repeat(64)
const EMPREINTE_NOUVELLE = 'c'.repeat(64)
const DOCUMENT_MIEN = { version: 'mien' }
const sansAttente = () => Promise.resolve()

describe('ACAL1905 — écriture sans réponse : la relecture rend la nouvelle empreinte, sans ré-écrire', () => {
  beforeEach(() => vi.clearAllMocks())

  it('ACAL1905 — délai dépassé, le serveur porte mon document : la réponse rendue porte la NOUVELLE empreinte, une seule écriture', async () => {
    const ecrire = vi.fn().mockRejectedValue({ code: 'ECONNABORTED' })
    calepinageApi.calepinages.layout.mockResolvedValue({ data: { empreinte_document: EMPREINTE_NOUVELLE, roof_layout: DOCUMENT_MIEN } })
    const rep = await ecrireOuRelire(ecrire, 7, EMPREINTE_ANCIENNE, (r) => r === DOCUMENT_MIEN, sansAttente)
    expect(rep).toEqual({ data: { empreinte_document: EMPREINTE_NOUVELLE }, headers: {} })
    expect(ecrire).toHaveBeenCalledTimes(1)
  })

  it('ACAL1905 — délai dépassé, le document relu est celui d’un autre : l’erreur d’origine est relancée, aucune empreinte adoptée', async () => {
    const erreur = { code: 'ECONNABORTED' }
    const ecrire = vi.fn().mockRejectedValue(erreur)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: { empreinte_document: EMPREINTE_NOUVELLE, roof_layout: { version: 'autre' } } })
    await expect(ecrireOuRelire(ecrire, 7, EMPREINTE_ANCIENNE, (r) => r === DOCUMENT_MIEN, sansAttente)).rejects.toBe(erreur)
    expect(ecrire).toHaveBeenCalledTimes(1)
  })
})

describe('ACAL1905 (S7-2) — « Enregistrer » dont la réponse arrive à 22 s', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.useFakeTimers() })
  afterEach(() => vi.useRealTimers())
  // Le client simulé : la réponse arrive à 22 s, sauf si le délai de la requête (20 s sans option, celui
  // d'`api/axios.js`) expire avant — l'écriture retenue par le script ne part alors jamais au serveur.
  const ecrireA22s = (config) => new Promise((resolve, reject) => {
    const delai = config?.timeout ?? 20000
    if (delai < 22000) setTimeout(() => reject({ code: 'ECONNABORTED', config: { method: 'post' } }), delai)
    else setTimeout(() => resolve({ data: { empreinte_document: EMPREINTE_NOUVELLE } }), 22000)
  })

  it('ACAL1905 — avec ECRITURE_LENTE la réponse à 22 s aboutit : nouvelle empreinte, aucune relecture', async () => {
    expect(ECRITURE_LENTE).toMatchObject({ suppressErrorToast: true, timeout: 60000 })
    const promesse = ecrireOuRelire(() => ecrireA22s(ECRITURE_LENTE), 7, EMPREINTE_ANCIENNE, (r) => r === DOCUMENT_MIEN)
    await vi.advanceTimersByTimeAsync(22000)
    await expect(promesse).resolves.toEqual({ data: { empreinte_document: EMPREINTE_NOUVELLE } })
    expect(calepinageApi.calepinages.layout).not.toHaveBeenCalled()
  })

  it('ACAL1905 — au délai global de 20 s (l’ancien appel) : expiré, relu inchangé, erreur de délai dite en clair', async () => {
    calepinageApi.calepinages.layout.mockResolvedValue({ data: { empreinte_document: EMPREINTE_ANCIENNE } })
    const verdict = ecrireOuRelire(() => ecrireA22s({ suppressErrorToast: true }), 7, EMPREINTE_ANCIENNE,
      (r) => r === DOCUMENT_MIEN).catch((e) => e)
    await vi.advanceTimersByTimeAsync(20000 + 2 * 1500)
    const err = await verdict
    expect(estDelaiDepasse(err)).toBe(true)
    expect(calepinageApi.calepinages.layout).toHaveBeenCalledTimes(3)
    expect(MESSAGE_ENREGISTREMENT_EXPIRE).toMatch(/« Enregistrer » pour réessayer/)
    expect(MESSAGE_ENREGISTREMENT_EXPIRE).not.toMatch(/connexion/)
  })
})

/* R41-8 — juste après « Générer le devis », le devis lié (brouillon) porte la pose enregistrée : le serveur le dit à jour
   (design-context `devis_lie.a_jour`, descendu en `devisAJourId`). Le bouton dit l'état au lieu d'inviter à resynchroniser ;
   la resynchronisation reste un lien discret. Faux/absent, ou devis envoyé : le bouton d'avant. */
describe('R41-8 — devis lié à jour : l’état se dit, la resynchronisation reste discrète', () => {
  const BROUILLON = { ...DETAIL, devis: { ...DETAIL.devis, statut: 'brouillon', signe: false } }

  it('à jour : « Devis à jour · DEV-… », « Ouvrir le devis » vers le vrai devis, « Resynchroniser » en lien', async () => {
    rendre({ calepinageId: 4108, detail: BROUILLON, devisAJourId: BROUILLON.devis.id }) // lot 50 : liste jamais lue ⇒ l'aperçu
    const bloc = screen.getByTestId('cal-devis-a-jour')
    expect(within(bloc).getByRole('status')).toHaveTextContent(`Devis à jour · ${BROUILLON.devis.reference}`)
    expect(within(bloc).getByRole('link', { name: 'Ouvrir le devis' })).toHaveAttribute('href', `/ventes/devis/${BROUILLON.devis.id}`)
    const resync = within(bloc).getByTestId('cal-resynchroniser-devis')
    expect(resync).toHaveTextContent('Resynchroniser le devis')
    expect(resync.className).toMatch(/underline/)
    expect(resync.className).not.toMatch(/cal-btn-or|bg-/)
    await userEvent.click(resync)
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1)
  })

  it('pas à jour (absent), ou devis envoyé : le bouton « Resynchroniser le devis » d’avant, sans état « à jour »', () => {
    rendre({ detail: BROUILLON })
    expect(screen.queryByTestId('cal-devis-a-jour')).toBeNull()
    expect(screen.getByTestId('cal-resynchroniser-devis')).toHaveTextContent('Resynchroniser le devis')
    cleanup()
    rendre({ detail: { ...BROUILLON, devis: { ...BROUILLON.devis, statut: 'envoye' } }, devisAJourId: BROUILLON.devis.id })
    expect(screen.queryByTestId('cal-devis-a-jour')).toBeNull()
    expect(screen.getByTestId('cal-resynchroniser-devis')).toBeTruthy()
  })

  it('R41-23 — après « Générer le devis », le bas dit comme le haut : coche, « Ouvrir le devis », resynchroniser', async () => {
    calepinageApi.calepinages.genererDevis.mockResolvedValueOnce({ data: { devis: 42, reference: 'DEV-2609-0042' } })
    const { rerender } = rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(screen.getByTestId('cal-generer-devis'))
    await screen.findByTestId('cal-devis-ouvrir')
    const lie = { ...DETAIL_VIDE, devis: { ...BROUILLON.devis, id: 42, reference: 'DEV-2609-0042' } }
    rerender(<MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={lie} devisAJourId={42} /></MemoryRouter>)
    const bloc = await screen.findByTestId('cal-devis-a-jour')
    expect(within(bloc).getByRole('status').querySelector('svg')).not.toBeNull()
    expect(within(bloc).getByRole('link', { name: 'Ouvrir le devis' })).toHaveAttribute('href', '/ventes/devis/42')
  })
})
