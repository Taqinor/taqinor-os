import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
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
  default: { calepinages: { syncDevis: vi.fn() } },
}))

import ventesApi from '../../api/ventesApi'
import calepinageApi from '../../api/calepinageApi'
import BlocCalepinageDevis from './BlocCalepinageDevis'
import { ECRITURE_LENTE } from '../calepinage/delaiReseau'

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

    it.each(['exemple', 'exemple_inconnu'])(
      'lot53_aucun_bandeau_quand_le_brouillon_n_est_pas_perime (%s)', async (variante) => {
        servirContrat(variante)

        rendreStatut('brouillon')

        expect(await screen.findByTestId('cal-bloc-calepinage-devis')).toBeInTheDocument()
        expect(screen.queryByTestId('devis-bandeau-conception-changee')).toBeNull()
      })
  })
})
