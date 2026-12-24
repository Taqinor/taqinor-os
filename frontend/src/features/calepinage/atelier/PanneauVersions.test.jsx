import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   CALX36 — HISTORIQUE DES VERSIONS ET RESTAURATION.
   ----------------------------------------------------------------------------
   Trois invariants du « Done » : la ligne courante (première de la liste,
   `selectors.versions` trie `-created_at`) est marquée et NON restaurable ;
   après restauration la liste s'allonge d'une entrée ; aucune version n'est
   jamais supprimée depuis l'interface (aucun bouton de suppression n'existe).
   ========================================================================== */

const versionsMock = vi.fn()
const restaurerVersion = vi.fn()
const resultatMock = vi.fn(() => Promise.resolve({ data: {} }))
/* ACAL23 — doublure à la FRONTIÈRE RÉSEAU : `versions` et `restaurerVersion`
   sont pilotés par le test ; tout autre appel (l'atelier monté autour, dans le
   test d'intégration) rend une promesse résolue — même proxy permissif que
   `Rail.test.jsx`. */
vi.mock('../../../api/calepinageApi', () => {
  const reponse = () => Promise.resolve({ data: {} })
  const surcharges = {
    versions: (...a) => versionsMock(...a),
    restaurerVersion: (...a) => restaurerVersion(...a),
    resultat: (...a) => resultatMock(...a),
  }
  const doublure = () => new Proxy(function appel() { return reponse() }, {
    get: (_cible, prop) => {
      if (typeof prop === 'symbol' || prop === 'then') return undefined
      return surcharges[prop] ?? doublure()
    },
    apply: () => reponse(),
  })
  return { default: doublure() }
})
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

const { default: PanneauVersions } = await import('./PanneauVersions')
const { default: AtelierPanneaux } = await import('../AtelierPanneaux')
const { default: EtapeResultats } = await import('./coque/etapes/EtapeResultats')
// D-ACAL-177 : le module unique des panneaux se transforme ici, pas sous le délai d'un `findBy`.
await import('./panneauxAtelier')

const V_COURANTE = {
  id: 3, libelle: 'Version 3', layout_hash: 'abc', cree_le: '2026-09-21T09:00:00Z',
  cree_par: { id: 1, nom_complet: 'Reda' }, a_un_resultat: true,
}
const V_ANCIENNE = {
  id: 2, libelle: 'Version 2', layout_hash: 'def', cree_le: '2026-09-20T09:00:00Z',
  cree_par: { id: 1, nom_complet: 'Reda' }, a_un_resultat: false,
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

const rendre = (props = {}) => render(
  <MemoryRouter><PanneauVersions calepinageId={5} {...props} /></MemoryRouter>,
)


/* Lot 67 (point C) — un mot n'est jamais écrit en capitales pour insister ; seuls les sigles le sont. */
const motsEnCapitales = (texte) => texte.match(/(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu) ?? []
describe('CALX36 — la version courante', () => {
  it('lot 67 — le rappel des versions n’écrit aucun mot en capitales', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    rendre()
    const rappel = await screen.findByTestId('cal-versions-rappel')
    expect(rappel).toHaveTextContent('Restaurer une version crée une version neuve')
    expect(motsEnCapitales(rappel.textContent)).toEqual([])
  })

  it('est la PREMIÈRE de la liste, marquée, et SANS bouton restaurer', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    rendre()

    expect(await screen.findByTestId('cal-versions-courante-3')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-versions-restaurer-3')).not.toBeInTheDocument()
    // L'ancienne, elle, propose bien de restaurer.
    expect(screen.getByTestId('cal-versions-restaurer-2')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-versions-courante-2')).not.toBeInTheDocument()
  })

  it('aucun bouton de suppression n’existe nulle part', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    rendre()
    await screen.findByTestId('cal-versions-ligne-3')
    expect(screen.queryByText(/[Ss]upprimer/)).not.toBeInTheDocument()
  })
})

describe('CALX36 — restaurer une version', () => {
  it('exige une confirmation en DEUX temps avant l’appel réseau', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))

    expect(await screen.findByTestId('cal-versions-confirmer-2')).toBeInTheDocument()
    expect(restaurerVersion).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('cal-versions-annuler-2'))
    expect(screen.queryByTestId('cal-versions-confirmer-2')).not.toBeInTheDocument()
    expect(restaurerVersion).not.toHaveBeenCalled()
  })

  it('après restauration, la liste s’allonge d’une entrée (rechargée depuis le serveur)', async () => {
    const V_NEUVE = {
      id: 4, libelle: 'Version 4', layout_hash: 'def', cree_le: '2026-09-21T10:00:00Z',
      cree_par: { id: 1, nom_complet: 'Reda' }, a_un_resultat: false,
    }
    // Les DEUX réponses sont posées AVANT toute interaction : la seconde
    // (après restauration) ne dépend d'aucun minutage de microtâches.
    restaurerVersion.mockResolvedValue({ data: { restauree: 2, version: 4 } })
    versionsMock
      .mockResolvedValueOnce({ data: [V_COURANTE, V_ANCIENNE] })
      .mockResolvedValueOnce({ data: [V_NEUVE, V_COURANTE, V_ANCIENNE] })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))
    fireEvent.click(await screen.findByTestId('cal-versions-confirmer-2'))

    await waitFor(() => expect(restaurerVersion).toHaveBeenCalledWith(5, 2))
    await waitFor(() => expect(versionsMock).toHaveBeenCalledTimes(2))
    expect(await screen.findByTestId('cal-versions-courante-4')).toBeInTheDocument()
    expect(screen.getByTestId('cal-versions-ligne-3')).toBeInTheDocument()
    expect(screen.getByTestId('cal-versions-ligne-2')).toBeInTheDocument()
  })
})

describe('CALX36 — historique vide', () => {
  it('affiche un état vide explicite', async () => {
    versionsMock.mockResolvedValue({ data: [] })
    rendre()
    expect(await screen.findByText('Aucune version pour l’instant')).toBeInTheDocument()
  })
})

/* ACAL23 — APRÈS une restauration, la scène 3D relit le document restauré :
   le Rail relaie `onRecharger` (l'unique rechargement de l'atelier, qui relit
   design-context et `GET layout/`) jusqu'au panneau. Sans ce relais, « Enregistrer
   le calepinage » republiait la copie d'avant et annulait la restauration. */
describe('ACAL23 — restauration et rechargement de la scène', () => {
  const rendreAtelier = (onRecharger) => render(
    <MemoryRouter initialEntries={['/calepinage/5?onglet=versions']}>
      <Routes>
        <Route
          path="/calepinage/:id"
          element={(
            <AtelierPanneaux
              calepinageId={5}
              contexte={{ cible: null, calepinage: null }}
              onRecharger={onRecharger}
            />
          )}
        />
      </Routes>
    </MemoryRouter>,
  )

  it('restauration confirmée → GET layout/ relu et scène ré-hydratée (onRecharger relayé par le Rail)', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    restaurerVersion.mockResolvedValue({ data: { restauree: 2, version: 4 } })
    const onRecharger = vi.fn()
    rendreAtelier(onRecharger)

    // Premier montage à froid de tout l'atelier (arbre lazy + Suspense) : ~2,2 s mesurées sous charge,
    // au-delà de la seconde par défaut d'un `findBy`.
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2', {}, { timeout: 10000 }))
    expect(onRecharger).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByTestId('cal-versions-confirmer-2'))

    await waitFor(() => expect(restaurerVersion).toHaveBeenCalledWith(5, 2))
    await waitFor(() => expect(onRecharger).toHaveBeenCalledTimes(1))
  })

  it('409 verrou → message du serveur affiché, et aucun rechargement', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    restaurerVersion.mockRejectedValue({
      response: {
        status: 409,
        data: { roof_layout: ['Ce calepinage est verrouillé : son devis lié a été envoyé.'] },
      },
    })
    const onRecharger = vi.fn()
    rendreAtelier(onRecharger)

    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))
    fireEvent.click(await screen.findByTestId('cal-versions-confirmer-2'))

    expect(await screen.findByTestId('cal-versions-erreur'))
      .toHaveTextContent('Ce calepinage est verrouillé : son devis lié a été envoyé.')
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('confirmation : liste ce qui est remplacé et conservé', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    rendre()
    expect(screen.queryByTestId('cal-versions-confirmation-2')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))
    const confirmation = await screen.findByTestId('cal-versions-confirmation-2')
    expect(confirmation).toHaveTextContent('Remplace le dessin et vide le rendu 3D')
    // N2 — une version restaurée sur laquelle la simulation a été calculée reste « à jour » ; sinon le serveur la relance.
    expect(confirmation).toHaveTextContent(
      'saisies électriques et pertes conservées ; la simulation n’est « à jour » que si elle a été calculée sur ce dessin')
    expect(confirmation).toHaveTextContent('(sinon, pose complète, elle repart d’elle-même)')
    expect(confirmation).not.toHaveTextContent('devient périmée')
    expect(confirmation).toHaveTextContent('« Avant restauration »')
    expect(restaurerVersion).not.toHaveBeenCalled()
  })

  it('refus 409 : motif serveur affiché', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    restaurerVersion.mockRejectedValue({
      response: { status: 409, data: { roof_layout: ['Devis accepté : révisez-le'] } },
    })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))
    fireEvent.click(await screen.findByTestId('cal-versions-confirmer-2'))
    const erreur = await screen.findByTestId('cal-versions-erreur')
    expect(erreur).toHaveTextContent('Devis accepté : révisez-le')
    expect(erreur).not.toHaveTextContent('La restauration n’a pas pu être effectuée.')
    // Un 400 {version: [...]} : le motif nommé du serveur, pas le générique.
    restaurerVersion.mockRejectedValue({
      response: { status: 400, data: { version: ['Cette version n’existe pas : impossible de la restaurer.'] } },
    })
    fireEvent.click(await screen.findByTestId('cal-versions-confirmer-2'))
    await waitFor(() => expect(screen.getByTestId('cal-versions-erreur'))
      .toHaveTextContent('Cette version n’existe pas : impossible de la restaurer.'))
  })

  it('refus {detail} → le détail du serveur, jamais le texte générique', async () => {
    versionsMock.mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    restaurerVersion.mockRejectedValue({
      response: { status: 409, data: { detail: 'Version détachée de ce calepinage.' } },
    })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))
    fireEvent.click(await screen.findByTestId('cal-versions-confirmer-2'))
    expect(await screen.findByTestId('cal-versions-erreur'))
      .toHaveTextContent('Version détachée de ce calepinage.')
  })
})

/* CYC-VERSIONS — en Guidé, les versions d'un dossier se trouvent depuis Résultats (entrée nommée, avec leur nombre), et
   après une restauration l'écran dit sur quelle version on est : la page se recharge, la ligne vient des données servies. */
const versionsDuContrat = () => structuredClone(exempleContrat('calepinage', 'calepinage_versions_liste', 'exemple_liste'))

describe('CYC-VERSIONS — trouver les versions depuis le mode Guidé', () => {
  const Adresse = () => <output data-testid="adresse">{useLocation().search}</output>
  const rendreResultats = () => render(
    <MemoryRouter initialEntries={['/calepinage/5?onglet=production']}>
      <Routes>
        <Route path="/calepinage/:id" element={<><EtapeResultats calepinageId={5} /><Adresse /></>} />
      </Routes>
    </MemoryRouter>,
  )

  it('Résultats propose « Versions de la pose », avec leur nombre servi, et ouvre le panneau des versions', async () => {
    resultatMock.mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_resultat')) })
    const [modele] = versionsDuContrat()
    versionsMock.mockResolvedValue({ data: [modele, { ...modele, id: modele.id - 1 }] })
    // Les lectures simulées répondent aussitôt : `act` les achève avec leurs rendus, on lit l’état sans course à l’horloge.
    await act(async () => { rendreResultats() })

    const entree = screen.getByRole('button', { name: 'Versions de la pose (2)' })
    fireEvent.click(entree)
    expect(screen.getByTestId('adresse')).toHaveTextContent('onglet=versions')
  })

  it('nombre non servi (lecture refusée) : l’entrée reste, sans chiffre', async () => {
    resultatMock.mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_resultat')) })
    versionsMock.mockRejectedValue({ response: { status: 403, data: {} } })
    rendreResultats()
    expect(await screen.findByRole('button', { name: 'Versions de la pose' })).toBeInTheDocument()
  })
})

describe('CYC-VERSIONS — après une restauration, l’écran dit où l’on est', () => {
  const zone = () => document.querySelector('[data-zone="version-restauree"]')

  it('la version courante issue d’une restauration nomme la version restaurée et sa date', async () => {
    const [modele] = versionsDuContrat()
    versionsMock.mockResolvedValue({ data: [
      { ...modele, id: modele.id + 2, libelle: `Restauration de la version #${modele.id}` },
      { ...modele, id: modele.id + 1, libelle: `Avant restauration de #${modele.id}` },
      modele,
    ] })
    rendre()
    await screen.findByTestId(`cal-versions-courante-${modele.id + 2}`)
    expect(zone()).toHaveTextContent(`Vous êtes sur la version restaurée : « ${modele.libelle} » du 19/09/2026`)
    expect(zone()).toHaveTextContent('« Avant restauration »')
  })

  it('sans restauration en tête, aucune ligne', async () => {
    versionsMock.mockResolvedValue({ data: versionsDuContrat() })
    rendre()
    await screen.findByTestId('cal-versions-rappel')
    await screen.findByText('Version courante')
    expect(zone()).toBeNull()
  })
})

describe('lot 69 — l’historique non relu garde sa liste et se relit', () => {
  it('première lecture en échec : message et « Réessayer », pas de chargement sans fin', async () => {
    versionsMock.mockRejectedValueOnce(new Error('boom')).mockResolvedValue({ data: [V_COURANTE] })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être chargé')
    expect(screen.queryByText('Chargement des versions…')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-versions-ligne-3')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('relecture en échec après restauration : la liste reste, « pas à jour » et « Réessayer »', async () => {
    versionsMock.mockResolvedValueOnce({ data: [V_COURANTE, V_ANCIENNE] })
      .mockRejectedValueOnce(new Error('boom')).mockResolvedValue({ data: [V_COURANTE, V_ANCIENNE] })
    restaurerVersion.mockResolvedValue({ data: {} })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2'))
    fireEvent.click(screen.getByTestId('cal-versions-confirmer-2'))
    expect(await screen.findByRole('alert')).toHaveTextContent('pas à jour')
    expect(screen.getByTestId('cal-versions-ligne-2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(versionsMock).toHaveBeenCalledTimes(3)
  })
})
