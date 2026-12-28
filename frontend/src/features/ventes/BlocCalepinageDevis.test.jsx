import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, renderHook, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* CAL40 / CALX46 — le bloc « calepinage de ce devis » : TROIS états de badge
   servis par le serveur (CAL28 `calepinage_du_devis`), et la discipline du null.

   Le badge n'est JAMAIS recalculé ici : `a_jour` est une comparaison des deux
   empreintes faite côté serveur. `null` veut dire INCONNU (une empreinte
   manque), pas « à rejouer » — afficher une alerte là-dessus serait inventé.

   PACT10/PACT13 (CALX45) — AUCUNE CHARGE UTILE RETAPÉE ICI. Les payloads
   viennent du document committé
   `backend/django_core/apps/calepinage/contract_samples/calepinage_du_devis.json`,
   le MÊME que le test backend `apps/ventes/tests/test_calx46_calepinage_du_devis.py`
   affirme. Un mock écrit à la main serait une DEUXIÈME source de vérité :
   c'est exactement ce qui a laissé passer l'écran « AO Tableau de bord » le
   03/08/2026 (test vert, écran mort). Si le serveur change de forme,
   l'exemple change et CE test casse tout seul. */

vi.mock('../../api/ventesApi', () => ({
  default: { getDevisById: vi.fn() },
}))
vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: {
    syncDevis: vi.fn(), apercuResync: vi.fn(), arbitrerDevis: vi.fn(),
    ecartsDevis: vi.fn(() => Promise.resolve({ data: { ecarts: [] } })),
  } },
}))

import ventesApi from '../../api/ventesApi'
import {
  DELAI_CREATION_VERSION_MS, DUREE_RELECTURE_VERSION_MS, INTERVALLE_RELECTURE_VERSION_MS, libelleCreationVersion,
} from '../calepinage/useVersion2AConfirmer'
import calepinageApi from '../../api/calepinageApi'
import BlocCalepinageDevis from './BlocCalepinageDevis'
import EcartsDevis from '../calepinage/commun/EcartsDevis'
import { ECRITURE_LENTE } from '../calepinage/delaiReseau'
import useVersion2AConfirmer, { MESSAGE_VERSION_NON_CONFIRMEE } from '../calepinage/useVersion2AConfirmer'

const APP = 'calepinage'
const NOM = 'calepinage_du_devis'

/** Le bloc `calepinage` d'un état du contrat committé. */
const bloc = (variante = 'exemple') => exempleContrat(APP, NOM, variante).calepinage

/** Le détail devis mocké, tel que le contrat le décrit pour cet état. */
const servirContrat = (variante = 'exemple') => {
  ventesApi.getDevisById.mockResolvedValue(reponseContrat(APP, NOM, variante))
}

const rendre = (devisId = 7) => render(
  <MemoryRouter><BlocCalepinageDevis devisId={devisId} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('BlocCalepinageDevis (CAL40 / CALX46)', () => {
  it('le contrat committé porte bien les quatre états lus ici', () => {
    expect(bloc('exemple').a_jour).toBe(true)
    expect(bloc('exemple_a_rejouer').a_jour).toBe(false)
    expect(bloc('exemple_inconnu').a_jour).toBeNull()
    expect(exempleContrat(APP, NOM, 'exemple_vide').calepinage).toBeNull()
  })

  it('a_jour = true : badge « à jour » et lien vers /calepinage/<id>', async () => {
    const attendu = bloc('exemple')
    servirContrat('exemple')

    rendre()

    expect(await screen.findByTestId('cal-badge-a-jour')).toHaveTextContent('à jour')
    expect(screen.getByText(attendu.titre)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir le calepinage' }))
      .toHaveAttribute('href', `/calepinage/${attendu.id}`)
    expect(screen.queryByTestId('cal-badge-a-rejouer')).toBeNull()
  })

  it('R2-12 — sans titre, le bloc nomme le calepinage par sa référence', async () => {
    const attendu = bloc('exemple')
    ventesApi.getDevisById.mockResolvedValue({
      data: { calepinage: { ...attendu, titre: '' } },
    })

    rendre()

    expect(await screen.findByText(attendu.reference)).toBeInTheDocument()
    expect(screen.queryByText('Calepinage sans titre')).toBeNull()
  })

  it('a_jour = false : badge « à rejouer », valeur SERVEUR telle quelle', async () => {
    servirContrat('exemple_a_rejouer')

    rendre()

    expect(await screen.findByTestId('cal-badge-a-rejouer'))
      .toHaveTextContent('à rejouer')
    expect(screen.queryByTestId('cal-badge-a-jour')).toBeNull()
  })

  it('a_jour = null (inconnu) : le bloc s’affiche SANS badge — aucune alerte inventée', async () => {
    servirContrat('exemple_inconnu')

    rendre()

    expect(await screen.findByTestId('cal-bloc-calepinage-devis')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-badge-a-jour')).toBeNull()
    expect(screen.queryByTestId('cal-badge-a-rejouer')).toBeNull()
  })

  it('ACAL2148 — l’éditeur dit que l’option avec batterie vient du calcul du devis', async () => {
    servirContrat('exemple_partiel')
    rendre()
    expect((await screen.findByTestId('cal-devis-origine-batterie')).textContent).toBe(bloc('exemple_partiel').origine_batterie)
  })

  it('devis SANS calepinage : AUCUN bloc (pas un bloc vide)', async () => {
    servirContrat('exemple_vide')

    rendre()

    await waitFor(() => expect(ventesApi.getDevisById).toHaveBeenCalledWith(7))
    expect(screen.queryByTestId('cal-bloc-calepinage-devis')).toBeNull()
  })

  it('clé absente du détail (serveur qui ne la publie pas) : aucun bloc, aucune erreur', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: { id: 7 } })

    rendre()

    await waitFor(() => expect(ventesApi.getDevisById).toHaveBeenCalled())
    expect(screen.queryByTestId('cal-bloc-calepinage-devis')).toBeNull()
  })

  it('lecture du détail en échec : aucun bloc, jamais un badge deviné', async () => {
    ventesApi.getDevisById.mockRejectedValue(new Error('réseau'))

    rendre()

    await waitFor(() => expect(ventesApi.getDevisById).toHaveBeenCalled())
    expect(screen.queryByTestId('cal-bloc-calepinage-devis')).toBeNull()
  })

  // Lot 53 — l'édition d'un BROUILLON qui ne porte plus sa conception le DIT en clair (la phrase vient du
  // serveur, `ecart`) et offre LA resynchronisation de l'écran Résultats (`sync-devis`). Rien ailleurs.
  describe('bandeau « la conception a changé » (lot 53)', () => {
    const rendreStatut = (statut, props = {}) => render(
      <MemoryRouter><BlocCalepinageDevis devisId={7} statut={statut} {...props} /></MemoryRouter>,
    )

    it('lot53_bandeau_brouillon_non_a_jour_dit_l_ecart_et_resynchronise', async () => {
      const attendu = bloc('exemple_a_rejouer')
      servirContrat('exemple_a_rejouer')
      calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false } })
      const onResynchronise = vi.fn()

      rendreStatut('brouillon', { onResynchronise })

      const bandeau = await screen.findByTestId('devis-bandeau-conception-changee')
      expect(attendu.ecart).toMatch(/^La conception a changé/)
      expect(bandeau).toHaveTextContent(attendu.ecart)
      expect(bandeau.textContent).not.toMatch(/a_jour|ecart|layout_hash/)
      fireEvent.click(screen.getByRole('button', { name: 'Resynchroniser' }))
      await waitFor(() => expect(calepinageApi.calepinages.syncDevis)
        .toHaveBeenCalledWith(attendu.id, {}, ECRITURE_LENTE))
      await waitFor(() => expect(onResynchronise).toHaveBeenCalled())
      expect(ventesApi.getDevisById).toHaveBeenCalledTimes(2)
    })

    it('P99-15 — devis de pompage : « Mettre à jour le devis » montre l’aperçu, rien n’est écrit', async () => {
      const ecart = "22 panneaux au devis, 17 posés dans l'atelier."
      ventesApi.getDevisById.mockResolvedValue({
        data: { mode_installation: 'agricole', calepinage: { ...bloc('exemple_a_rejouer'), ecart } },
      })
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { inchange: true } })
      rendreStatut('brouillon')
      expect(await screen.findByTestId('devis-bandeau-conception-changee')).toHaveTextContent(ecart)
      fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour le devis' }))
      await waitFor(() => expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1))
      expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    })

    it('rien d’écrit et le devis relu n’est toujours pas à jour : l’aperçu s’ouvre, jamais « déjà cette conception »', async () => {
      servirContrat('exemple_a_rejouer')
      calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: true } })
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: exempleContrat(APP, 'calepinage_apercu_resync') })
      const onResynchronise = vi.fn()

      rendreStatut('brouillon', { onResynchronise })

      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
      expect(screen.queryByText(/Rien n’a été réécrit/)).toBeNull()
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
      expect(onResynchronise).not.toHaveBeenCalled()
    })

    it('rien d’écrit, pas à jour, et rien à montrer à l’aperçu : l’écran ne dit pas que le devis est à jour', async () => {
      servirContrat('exemple_a_rejouer')
      calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: true } })
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { inchange: true } })

      rendreStatut('brouillon')

      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      expect(await screen.findByText(/La resynchronisation n’a pas abouti/)).toBeInTheDocument()
      expect(screen.queryByText(/Rien n’a été réécrit/)).toBeNull()
    })

    it('rien d’écrit et le devis relu est à jour : l’écran le dit, sans aperçu', async () => {
      ventesApi.getDevisById
        .mockResolvedValueOnce(reponseContrat(APP, NOM, 'exemple_a_rejouer'))
        .mockResolvedValue(reponseContrat(APP, NOM, 'exemple'))
      calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: true } })

      rendreStatut('brouillon')

      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      expect(await screen.findByText(/Rien n’a été réécrit/)).toBeInTheDocument()
      expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled()
    })

    it('lot53_bandeau_garde_la_selection_de_surfaces_du_devis', async () => {
      const attendu = bloc('exemple_a_rejouer')
      ventesApi.getDevisById.mockResolvedValue({
        data: { calepinage: attendu, roof_layout: { choixConception: { surfacesChiffrees: ['toit-1'] } } },
      })
      calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false } })

      rendreStatut('brouillon')

      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      await waitFor(() => expect(calepinageApi.calepinages.syncDevis)
        .toHaveBeenCalledWith(attendu.id, { surfaces_chiffrees: ['toit-1'] }, ECRITURE_LENTE))
    })

    // Rejeu 24 (brouillon 0090) — la réponse de sync-devis n'arrive pas dans le délai alors que le serveur A ÉCRIT le
    // devis : l'écran relit le devis AVANT toute phrase d'échec ; à jour ⇒ réussite et rechargement de l'éditeur.
    it('rejeu24_delai_depasse_mais_devis_ecrit_relu_a_jour_jamais_d_echec', async () => {
      ventesApi.getDevisById
        .mockResolvedValueOnce(reponseContrat(APP, NOM, 'exemple_a_rejouer'))
        .mockResolvedValue(reponseContrat(APP, NOM, 'exemple'))
      calepinageApi.calepinages.syncDevis.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout' })
      const onResynchronise = vi.fn()
      rendreStatut('brouillon', { onResynchronise })
      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      expect(await screen.findByText('Le devis a été resynchronisé sur sa conception.')).toBeInTheDocument()
      expect(onResynchronise).toHaveBeenCalledTimes(1)
      expect(screen.queryByText(/n’a pas abouti/)).toBeNull()
      expect(screen.getByTestId('cal-badge-a-jour')).toBeInTheDocument()
    })

    it('rejeu24_echec_reel_relu_toujours_perime_dit_l_echec_sans_recharger', async () => {
      servirContrat('exemple_a_rejouer')
      calepinageApi.calepinages.syncDevis.mockRejectedValue({ response: { status: 500, data: {} } })
      const onResynchronise = vi.fn()
      rendreStatut('brouillon', { onResynchronise })
      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      expect(await screen.findByText(/La resynchronisation n’a pas abouti/)).toBeInTheDocument()
      expect(ventesApi.getDevisById).toHaveBeenCalledTimes(2)
      expect(onResynchronise).not.toHaveBeenCalled()
    })

    it.each(['envoye', 'accepte', 'refuse', 'expire'])(
      'lot53_aucun_bandeau_sur_un_devis_%s', async (statut) => {
        servirContrat('exemple_a_rejouer')

        rendreStatut(statut)

        expect(await screen.findByTestId('cal-badge-a-rejouer')).toBeInTheDocument()
        expect(screen.queryByTestId('devis-bandeau-conception-changee')).toBeNull()
        expect(screen.queryByRole('button', { name: 'Resynchroniser' })).toBeNull()
      })

    // C1 — le brouillon chiffre 9 des 14 panneaux par CHOIX : la phrase reste, sans « à rejouer » ni bouton sans effet.
    it('c1_brouillon_partiel_dit_combien_de_panneaux_sans_a_rejouer_ni_bouton', async () => {
      servirContrat('exemple_partiel')
      rendreStatut('brouillon')
      expect(await screen.findByTestId('cal-devis-partiel')).toHaveTextContent(bloc('exemple_partiel').ecart)
      expect(bloc('exemple_partiel').ecart).toMatch(/9 des 14 panneaux/)
      expect(screen.getByTestId('cal-badge-a-jour')).toBeInTheDocument()
      expect(screen.queryByTestId('cal-badge-a-rejouer')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Resynchroniser' })).toBeNull()
    })

    it.each(['exemple', 'exemple_inconnu'])(
      'lot53_aucun_bandeau_quand_le_brouillon_n_est_pas_perime (%s)', async (variante) => {
        servirContrat(variante)

        rendreStatut('brouillon')

        expect(await screen.findByTestId('cal-bloc-calepinage-devis')).toBeInTheDocument()
        expect(screen.queryByTestId('devis-bandeau-conception-changee')).toBeNull()
      })
  })

  // Lot 69 (fondateur 21/12/2026, D-ACAL-73) — un devis devenu ENVOYÉ depuis la lecture : le serveur n'écrit rien et
  // annonce la version 2 (409 `version_a_confirmer`, contrat `calepinage_publication.json` › `sync_devis`). L'écran
  // l'annonce (jamais « n'a pas abouti »), confirme avec le jeton de l'aperçu, et dit la V2 créée.
  describe('devis envoyé : la version 2 se dit avant de se créer (lot 69)', () => {
    const SYNC = exempleContrat(APP, 'calepinage_publication', 'sync_devis')
    const A_CONFIRMER = { response: { status: 409, data: SYNC.exemple_409_version_a_confirmer } }
    const APERCU = exempleContrat(APP, 'calepinage_apercu_resync')
    const JETON = APERCU.jeton

    const preparer = () => {
      servirContrat('exemple_a_rejouer')
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU })
      render(<MemoryRouter><BlocCalepinageDevis devisId={7} statut="brouillon" onResynchronise={vi.fn()} /></MemoryRouter>)
    }
    const resynchroniser = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Resynchroniser' }))
      return screen.findByTestId('cal-devis-resync-apercu')
    }

    it('409 version_a_confirmer : l\u2019annonce, pas une erreur ; rien n\u2019est confirmé tant qu\u2019on ne clique pas', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
      preparer()
      await resynchroniser()
      expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent('le devis envoyé ne change pas')
      expect(screen.getByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Créer la version 2')
      expect(screen.queryByText(/n’a pas abouti/)).toBeNull()
      expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1)
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    })

    it('« Créer la version 2 » renvoie la confirmation avec le jeton de l\u2019aperçu, puis dit la version créée', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
        .mockResolvedValueOnce({ data: SYNC.exemple_version_creee })
      preparer()
      await resynchroniser()
      fireEvent.click(screen.getByTestId('cal-devis-resync-confirmer'))
      const lien = await screen.findByTestId('cal-devis-version-creee')
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenLastCalledWith(
        bloc('exemple_a_rejouer').id, { apercu_confirme: true, jeton_apercu: JETON },
        { ...ECRITURE_LENTE, timeout: DELAI_CREATION_VERSION_MS }) // lot 69 (version2-duree) : le délai du serveur
      const creee = SYNC.exemple_version_creee.version_creee
      expect(lien).toHaveAttribute('href', `/ventes/devis/${creee.id}`)
      expect(screen.getByTestId('cal-devis-version-resultat')).toHaveTextContent(creee.message)
    })

    it('double clic sur « Créer la version 2 » : un seul envoi', async () => {
      let rendre
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
        .mockReturnValueOnce(new Promise((ok) => { rendre = ok }))
      preparer()
      await resynchroniser()
      const bouton = screen.getByTestId('cal-devis-resync-confirmer')
      fireEvent.click(bouton)
      fireEvent.click(bouton)
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(2)
      rendre({ data: SYNC.exemple_version_creee })
      await screen.findByTestId('cal-devis-version-creee')
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(2)
    })

    it('un second refus (déjà remplacé) se lit en clair sous l\u2019annonce, rien n\u2019est créé', async () => {
      const DEJA = 'Ce devis a déjà été remplacé par une version 2 : rechargez la page.'
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
        .mockRejectedValueOnce({ response: { status: 409, data: { detail: DEJA } } })
      preparer()
      await resynchroniser()
      fireEvent.click(screen.getByTestId('cal-devis-resync-confirmer'))
      expect(await screen.findByTestId('cal-devis-version-refus')).toHaveTextContent(DEJA)
      expect(screen.queryByTestId('cal-devis-version-creee')).toBeNull()
    })

    it('ACAL2146 — deuxième envoi : la carte et le bouton nomment la version SERVIE (3), jamais 2', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
      preparer()
      calepinageApi.calepinages.apercuResync.mockResolvedValue({
        data: { ...APERCU, version_creee: { ...APERCU.version_creee, version: 3 } } })
      await resynchroniser()
      expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent('la mise à jour crée une version 3,')
      expect(screen.getByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Créer la version 3')
    })

    it('ACAL2146 — sans numéro servi : « une nouvelle version », aucun 2 supposé', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
      preparer()
      const { version: _sans, ...annonce } = APERCU.version_creee
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { ...APERCU, version_creee: annonce } })
      await resynchroniser()
      expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent('la mise à jour crée une nouvelle version,')
      expect(screen.getByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Créer une nouvelle version')
    })

    it('« Annuler » : l\u2019annonce se ferme, aucune confirmation n\u2019est envoyée', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
      preparer()
      await resynchroniser()
      fireEvent.click(screen.getByTestId('cal-devis-resync-annuler'))
      expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    })
  })
})

/* Lot 69 (A3) — « Créer la version 2 » dont la réponse ne revient pas (délai dépassé) : l'écran RELIT l'aperçu servi
   avant de proposer de réessayer ; si la version existe, il la montre (référence), sinon il dit de patienter. */
const contratResync = (cle) => structuredClone(exempleContrat('calepinage', 'calepinage_apercu_resync', cle))
const annonce409 = () => {
  const apercu = contratResync('exemple')
  return { response: { status: 409, data: { detail: apercu.version_creee.message, code: 'version_a_confirmer',
    version_annoncee: apercu.version_creee } } }
}
const delaiDepasse = () => Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })

async function hookAnnonce(onCreee) {
  calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: contratResync('exemple') })
  const vue = renderHook(() => useVersion2AConfirmer({ calepinageId: 7, onCreee }))
  await act(async () => { await vue.result.current.annoncer(annonce409(), {}) })
  return vue
}

describe('useVersion2AConfirmer — délai dépassé à la création de la version 2', () => {
  beforeEach(() => {
    calepinageApi.calepinages.apercuResync.mockReset(); calepinageApi.calepinages.syncDevis.mockReset(); vi.useFakeTimers()
  })
  afterEach(() => { vi.useRealTimers() })

  it('relit l’aperçu : la version créée est montrée avec sa référence, sans proposer de réessayer', async () => {
    const onCreee = vi.fn()
    const { result } = await hookAnnonce(onCreee)
    expect(result.current.etat.apercu.jeton).toBe(contratResync('exemple').jeton)
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(delaiDepasse())
    // Relu après le délai : le calepinage suit désormais un brouillon d'une autre référence que le devis envoyé.
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: { ...contratResync('exemple_inchange'), reference: 'DEV-202611-0002' } })
    await act(async () => { await result.current.confirmer() })
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    expect(result.current.etat.refus).toBeNull()
    expect(result.current.etat.creee.reference).toBe('DEV-202611-0002')
    expect(result.current.etat.creee.message).toContain('DEV-202611-0002')
    expect(onCreee).toHaveBeenCalledTimes(1)
  })

  it('relit l’aperçu : version absente après les relectures ⇒ message de patienter, aucune version affirmée', async () => {
    const { result } = await hookAnnonce()
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(delaiDepasse())
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: contratResync('exemple') }) // le devis envoyé est toujours celui du calepinage
    await act(async () => {
      const envoi = result.current.confirmer()
      await vi.runAllTimersAsync()
      await envoi
    })
    // lot 69 (version2-duree) : l'aperçu, puis une relecture tout de suite et une toutes les 10 s pendant 3 minutes
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(
      1 + 1 + DUREE_RELECTURE_VERSION_MS / INTERVALLE_RELECTURE_VERSION_MS)
    expect(result.current.etat.creee).toBeUndefined()
    expect(result.current.etat.refus).toBe(MESSAGE_VERSION_NON_CONFIRMEE)
  })

  it('écran quitté pendant la relecture : le serveur n’est plus relu', async () => {
    const vue = await hookAnnonce(vi.fn())
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(delaiDepasse())
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: contratResync('exemple') })
    let envoi
    await act(async () => { envoi = vue.result.current.confirmer(); await vi.advanceTimersByTimeAsync(0) })
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(2) // l'annonce, puis la relecture immédiate
    vue.unmount()
    await vi.runAllTimersAsync()
    await envoi
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(2)
  })

  it('ACAL2146 — version 3 restée sans réponse : le message et l’attente nomment la version 3', async () => {
    const apercu = contratResync('exemple')
    apercu.version_creee.version = 3
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: apercu })
    const vue = renderHook(() => useVersion2AConfirmer({ calepinageId: 7 }))
    await act(async () => { await vue.result.current.annoncer(annonce409(), {}) })
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(delaiDepasse())
    await act(async () => {
      const envoi = vue.result.current.confirmer()
      await vi.runAllTimersAsync()
      await envoi
    })
    expect(vue.result.current.etat.refus).toContain('« Créer la version 3 »')
    expect(libelleCreationVersion(3)).toBe('Création de la version 3…')
    expect(libelleCreationVersion(undefined)).toBe('Création d’une nouvelle version…')
  })

  it('version2-fin — calepinage occupé : la phrase du serveur, l’aperçu gardé, « Créer la version 2 » réessaie', async () => {
    vi.useRealTimers()
    const onCreee = vi.fn()
    const { result } = await hookAnnonce(onCreee)
    const detail = 'Une simulation est en cours sur ce calepinage : rien n’a été écrit. Réessayez dans un instant.'
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce({ response: { status: 409, data: { detail, code: 'calepinage_occupe' } } })
    await act(async () => { await result.current.confirmer() })
    expect(result.current.etat.refus).toBe(detail)
    expect(result.current.etat.reessayer).toBe(true)
    expect(result.current.etat.apercu.jeton).toBe(contratResync('exemple').jeton) // rien n'a été écrit : l'aperçu reste
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1) // aucune relecture : le serveur a répondu
    calepinageApi.calepinages.syncDevis.mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication', 'sync_devis') })
    await act(async () => { await result.current.confirmer() })
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(2)
    expect(calepinageApi.calepinages.syncDevis.mock.calls[1][1]).toMatchObject({ apercu_confirme: true, jeton_apercu: contratResync('exemple').jeton })
    expect(result.current.etat.refus).toBeNull()
    expect(onCreee).toHaveBeenCalledTimes(1)
  })
})

describe('P98-03 / P98-13 — matériel différent, et variante non liée', () => {
  const ECARTS = exempleContrat(APP, 'calepinage_ecarts_devis')

  it('P98-03 — un onduleur différent : plus de « à jour », les deux sont montrés et le choix demandé', async () => {
    ventesApi.getDevisById.mockResolvedValue(reponseContrat(APP, NOM, 'exemple'))
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS })
    render(<MemoryRouter><BlocCalepinageDevis devisId={ECARTS.devis.id} statut="brouillon" /></MemoryRouter>)

    expect(await screen.findByTestId('cal-ecarts-devis')).toHaveTextContent('Quel matériel garder ?')
    await waitFor(() => expect(screen.queryByTestId('cal-badge-a-jour')).toBeNull())
  })

  // R104 — l'onduleur vendu, trop petit pour la pose, est le même des deux côtés : aucun écart, le devis reste « à jour ».
  const JUGE = exempleContrat(APP, 'calepinage_ecarts_devis', 'exemple_onduleur_trop_petit')

  it('R104 — « Quel matériel garder ? » dit l’onduleur trop petit, sans choix à faire ni devis « en écart »', async () => {
    const onDifferences = vi.fn()
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: JUGE })
    render(<EcartsDevis calepinageId={1} onDifferences={onDifferences} />)

    const carte = await screen.findByTestId('cal-ecarts-devis')
    expect(carte).toHaveTextContent('Quel matériel garder ?')
    expect(screen.getByRole('status')).toHaveTextContent(JUGE.onduleur_du_devis)
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.queryByRole('button')).toBeNull()
    expect(onDifferences).not.toHaveBeenCalledWith(JUGE.devis.id)
  })

  it('R104 — avec un article à choisir, la phrase de l’onduleur s’ajoute à la question', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: { ...ECARTS, onduleur_du_devis: JUGE.onduleur_du_devis } })
    render(<EcartsDevis calepinageId={1} />)

    expect(await screen.findByText(JUGE.onduleur_du_devis)).toBeInTheDocument()
    expect(screen.getByText(ECARTS.phrase)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Garder ce choix et mettre à jour' })).toBeInTheDocument()
  })

  it('R104 — page du devis : la phrase déjà lue sur la fiche n’est pas répétée, le devis reste « à jour »', async () => {
    servirContrat('exemple_onduleur_trop_petit')
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: JUGE })
    render(<MemoryRouter><BlocCalepinageDevis devisId={JUGE.devis.id} statut="brouillon" /></MemoryRouter>)

    await waitFor(() => expect(calepinageApi.calepinages.ecartsDevis).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.getAllByText(JUGE.onduleur_du_devis)).toHaveLength(1)
    expect(screen.getByTestId('cal-badge-a-jour')).toBeInTheDocument()
  })

  it('P98-03 — 409 `choix_article` de « Resynchroniser » : le choix s’ouvre, puis la mise à jour est relancée', async () => {
    const refus = exempleContrat(APP, 'calepinage_apercu_resync', 'reponse_409_choix_article')
    const lus = { ...ECARTS, ecarts: [{ ...ECARTS.ecarts[0], ...refus.ecarts[0] }] }
    servirContrat('exemple_a_rejouer')
    calepinageApi.calepinages.ecartsDevis.mockResolvedValueOnce({ data: { ecarts: [] } }).mockResolvedValue({ data: lus })
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce({ response: { status: 409, data: refus } })
    calepinageApi.calepinages.arbitrerDevis.mockResolvedValue({ data: lus })
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: exempleContrat(APP, 'calepinage_apercu_resync') })
    render(<MemoryRouter><BlocCalepinageDevis devisId={lus.devis.id} statut="brouillon" /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: /Resynchroniser/ }))
    const carte = await screen.findByTestId('cal-ecarts-devis')
    await waitFor(() => expect(carte).toHaveTextContent('Puissance : 8 kW'))
    expect(screen.queryByText(refus.detail, { selector: '[role="alert"]' })).toBeNull()
    fireEvent.click(screen.getAllByRole('radio')[1])
    fireEvent.click(screen.getByRole('button', { name: 'Garder ce choix et mettre à jour' }))

    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
    expect(calepinageApi.calepinages.arbitrerDevis.mock.calls[0][1].garde).toEqual({ onduleur: 'calepinage' })
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
  })

  it('P98-13 — une variante sans calepinage le dit, avec le lien vers celui d’origine', async () => {
    const origine = reponseContrat(APP, NOM, 'exemple')
    ventesApi.getDevisById.mockImplementation((id) => Promise.resolve(
      id === 3 ? origine : { data: { id, calepinage: null, version_parent: 3 } }))
    render(<MemoryRouter><BlocCalepinageDevis devisId={9} statut="brouillon" /></MemoryRouter>)

    expect(await screen.findByTestId('cal-devis-variante-non-liee')).toHaveTextContent('n’est pas lié')
    expect(screen.getByRole('link', { name: 'Ouvrir le calepinage' }))
      .toHaveAttribute('href', `/calepinage/${origine.data.calepinage.id}`)
  })
})
