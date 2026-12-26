// L'inventaire sur les échantillons du serveur (comptage_par_lieu, lieux_stock) : attendu caché avant la
// saisie, raison par écart, application réservée à l'administrateur, zone absente quand rien n'est servi.
import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Inventaire from './Inventaire'
import { ContexteStock } from '../coque/contexteCoque'
import { lectures, ecrire } from '../commun/api'
import { useIsAdmin } from '../../../hooks/useHasPermission'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../commun/api', async (importOriginal) => ({
  ...(await importOriginal()),
  lectures: { lieux: vi.fn(), comptage: vi.fn(), produits: vi.fn(), journal: vi.fn(), aujourdhui: vi.fn() },
  ecrire: vi.fn(),
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdmin: vi.fn(), useHasPermission: () => true }))
vi.mock('../../pwa/BarcodeScanner', () => ({ default: () => null }))

const FEUILLE = exempleContrat('installations', 'comptage_par_lieu')
const LIEUX = exempleContrat('stock', 'lieux_stock')
const avec = (ligne) => ({ ...FEUILLE, lignes: [{ ...FEUILLE.lignes[0], ...ligne }] })
const PAS_COMPTEE = { compte: false, quantite_comptee: null, quantite_theorique: null, ecart: null, compte_par: '', compte_le: null }

const monter = (telephone = false, url = `/stock/inventaire?comptage=${FEUILLE.id}`) => render(
  <MemoryRouter initialEntries={[url]}>
    <ContexteStock.Provider value={{ telephone, placeSousTitre: null, placeAction: null, poserTitre: () => {} }}>
      <Inventaire />
    </ContexteStock.Provider>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  useIsAdmin.mockReturnValue(true)
  lectures.lieux.mockResolvedValue(LIEUX.lieux)
  lectures.comptage.mockResolvedValue(FEUILLE)
  lectures.produits.mockResolvedValue({ results: [] })
  lectures.journal.mockResolvedValue({ results: [] })
  ecrire.mockResolvedValue({})
  lectures.aujourdhui.mockResolvedValue({})
})

describe('Inventaire', () => {
  it('aucune raison cochée d’avance ; « Appliquer » attend la raison puis part avec la ligne', async () => {
    monter()
    const attente = await screen.findByRole('button', { name: 'Il manque 1 raison' })
    expect(attente).toBeDisabled()
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0)

    await userEvent.click(screen.getByRole('radio', { name: 'Cassé' }))
    expect(ecrire.mock.calls[0].slice(0, 3)).toEqual(['patch', expect.stringContaining('comptage-lignes/51/'), { raison: 'casse' }])

    await userEvent.click(await screen.findByRole('button', { name: "Appliquer l'écart" }))
    expect(ecrire.mock.calls[1].slice(1, 3)).toEqual([expect.stringContaining(`sessions-comptage/${FEUILLE.id}/appliquer/`), { lignes: [51] }])
  })

  it('cache l’attendu avant la saisie, puis envoie le nombre tapé', async () => {
    lectures.comptage.mockResolvedValue(avec(PAS_COMPTEE))
    monter()
    expect(await screen.findByText('Attendu montré après le comptage')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Compter le dernier ici' }))
    await userEvent.type(screen.getByRole('textbox'), '8{Enter}')
    await waitFor(() => expect(ecrire).toHaveBeenCalled())
    expect(ecrire.mock.calls[0][2]).toEqual({ quantite_comptee: 8, compte: true, compte_le_lu: null })
  })

  it('409 : un collègue a compté entre-temps, les deux nombres sont montrés, rien n’est écrasé sans choix', async () => {
    lectures.comptage.mockResolvedValueOnce(avec(PAS_COMPTEE)).mockResolvedValue(FEUILLE)
    ecrire.mockRejectedValueOnce({ response: { status: 409, data: { quantite_en_base: 8, quantite_saisie: 9 } } })
    monter()
    await userEvent.click(await screen.findByRole('button', { name: 'Compter le dernier ici' }))
    await userEvent.type(screen.getByRole('textbox'), '9{Enter}')
    expect(await screen.findByText(/Omar a compté 8 .*vous avez saisi 9/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Garder 8' })).toBeInTheDocument()
    expect(ecrire).toHaveBeenCalledTimes(1)
    expect(ecrire.mock.calls[0][2]).toEqual({ quantite_comptee: 9, compte: true, compte_le_lu: null })
    await userEvent.click(screen.getByRole('button', { name: 'Prendre 9' }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    expect(ecrire.mock.calls[1][2].compte_le_lu).toBe(FEUILLE.lignes[0].compte_le)
    expect(ecrire.mock.calls[1][3]).toBe(ecrire.mock.calls[0][3])
  })

  it('sans le droit d’administrateur, pas de bouton « Appliquer »', async () => {
    useIsAdmin.mockReturnValue(false)
    monter()
    expect(await screen.findByText('Un administrateur applique les écarts.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Appliquer|raison/ })).toBeNull()
  })

  it('qui compte sans appliquer (droit servi) : ni « Appliquer » ni « Terminé », au bureau et au téléphone', async () => {
    lectures.aujourdhui.mockResolvedValue({ droits: { compter: true, appliquer_un_ecart: false } })
    lectures.comptage.mockResolvedValue(avec({}))
    const fin = 'Comptage fini : le gérant valide les écarts.'
    const bureau = monter()
    expect(await screen.findByText(fin)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Appliquer|raison|Termin/ })).toBeNull()
    bureau.unmount()
    monter(true)
    expect(await screen.findByText(fin)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Appliquer|Termin/ })).toBeNull()
  })

  const finie = (patch) => ({ ...FEUILLE, lignes: [{ ...FEUILLE.lignes[0], ...patch }] })
  const lectureAvec = (feuille) => lectures.comptage.mockResolvedValue(feuille)
  const fin = () => ecrire.mock.calls.filter((c) => c[1].endsWith('/terminer/'))

  it('B24 : tout compté, écart appliqué : « Terminer le comptage » une seule fois, puis la tuile est relue', async () => {
    lectureAvec(finie({ applique_le: '2026-12-28T09:00:00+00:00' }))
    ecrire.mockImplementation(async () => { lectureAvec({ ...finie({ applique_le: '2026-12-28T09:00:00+00:00' }), statut: 'termine' }); return {} })
    monter()
    const bouton = await screen.findByRole('button', { name: 'Terminer le comptage' })
    const lus = lectures.lieux.mock.calls.length
    fireEvent.click(bouton)
    fireEvent.click(bouton)
    expect(await screen.findByText('Comptage terminé.')).toBeInTheDocument()
    expect(fin()).toHaveLength(1)
    expect(fin()[0][1]).toContain(`sessions-comptage/${FEUILLE.id}/terminer/`)
    await waitFor(() => expect(lectures.lieux.mock.calls.length).toBeGreaterThan(lus))
  })

  it('B24 : un écart pas appliqué est nommé et confirmé avant de terminer', async () => {
    lectureAvec(finie({ raison: 'casse' }))
    monter()
    await userEvent.click(await screen.findByRole('button', { name: 'Terminer : 1 écart sera corrigé' }))
    expect(fin()).toHaveLength(0)
    const confirmation = screen.getByRole('group', { name: 'Confirmer la fin du comptage' })
    expect(confirmation).toHaveTextContent(`En terminant, 1 écart sera corrigé dans le stock : ${FEUILLE.lignes[0].nom_court}`)
    // N3 : un seul bouton doré et une seule liste pendant la confirmation, qui reste collée au bas de la colonne.
    expect(screen.queryByRole('button', { name: /Appliquer/ })).toBeNull()
    expect(document.querySelectorAll('.st-inv__ecarts .st-bouton--or')).toHaveLength(1)
    expect(screen.getByRole('complementary', { name: 'Les écarts' }).textContent.split(`${FEUILLE.lignes[0].nom_court} `)).toHaveLength(2)
    expect(readFileSync('src/styles/stock/87-inventaire-l5.css', 'utf8')).toMatch(/\.st-inv__confirme \{[^}]*position: sticky/)
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Corriger et terminer' }))
    expect(fin()).toHaveLength(1)
  })

  it('N1 : les écarts corrigés sont dits, jamais « Aucun écart »', async () => {
    lectureAvec({ ...finie({ applique_le: '2026-12-28T09:00:00+00:00' }), statut: 'termine' })
    monter()
    expect(await screen.findByRole('heading', { name: '1 écart corrigé' })).toBeInTheDocument()
    expect(screen.queryByText('Aucun écart')).toBeNull()
  })

  it('N2 : un stock négatif se dit « 0, il en manque N », et un solde non servi ne s’affiche pas', async () => {
    lectureAvec(finie({ quantite_theorique: -8, quantite_comptee: 0, ecart: 8, raison: '' }))
    const sortie = (cle, enTout, soldes) => ({ cle, genre: 'sortie', date: '2026-12-26T06:12:00Z', note: cle,
      articles: [{ produit_id: FEUILLE.lignes[0].produit, quantite: -5, en_tout: enTout, soldes }] })
    const ici = [{ emplacement_id: FEUILLE.emplacement, quantite: 0 }]
    lectures.journal.mockResolvedValue({ results: [sortie('b', -8, ici), sortie('a', -3, ici), sortie('c', -1, [])] })
    monter()
    const colonne = await screen.findByRole('complementary', { name: 'Les écarts' })
    expect(await within(colonne).findByText(/attendu 0, il en manque 8/i)).toBeInTheDocument()
    const restes = await waitFor(() => {
      const lignes = within(colonne).getAllByRole('row')
      expect(lignes).toHaveLength(3)
      return lignes.map((r) => r.lastElementChild.textContent)
    })
    expect(restes).toEqual(['0, il en manque 8', '0, il en manque 3', ''])
    expect(document.querySelector('.st-inv__attendu').textContent).toBe('0, il en manque 8')
  })

  it('B24 : une ligne pas comptée ou une raison manquante : pas de « Terminer », et l’écran dit quoi', async () => {
    lectureAvec(finie(PAS_COMPTEE))
    const { unmount } = monter()
    expect(await screen.findByText("Pour terminer le comptage, comptez l'article restant.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Terminer/ })).toBeNull()
    unmount()
    lectureAvec(finie({ raison: '' }))
    monter()
    expect(await screen.findByText('Pour terminer le comptage, choisissez la raison qui manque.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Terminer/ })).toBeNull()
  })

  it('B24 : « Compter un autre lieu » liste les lieux, « Reprendre » quand une feuille est ouverte', async () => {
    const [un] = LIEUX.lieux
    lectures.lieux.mockResolvedValue([1, 2].map((id) => ({ ...un, id, nom: `${un.nom} ${id}`, comptage_en_cours: { id: FEUILLE.id + id } })))
    const place = document.body.appendChild(document.createElement('div'))
    render(
      <MemoryRouter initialEntries={['/stock/inventaire']}>
        <ContexteStock.Provider value={{ telephone: false, placeSousTitre: null, placeAction: place, poserTitre: () => {} }}>
          <Inventaire />
        </ContexteStock.Provider>
      </MemoryRouter>,
    )
    await userEvent.click(await within(place).findByRole('button', { name: 'Compter un autre lieu' }))
    const choix = screen.getByRole('region', { name: 'Compter quel lieu ?' })
    expect(within(choix).getAllByRole('button', { name: /^Reprendre/ })).toHaveLength(2)
    place.remove()
  })

  it('B23 : un nombre refusé est dit en haut de la feuille et reste visible comme non enregistré', async () => {
    lectureAvec(finie(PAS_COMPTEE))
    ecrire.mockRejectedValue({ response: { status: 403, data: { detail: "Vous n'avez pas la permission." } } })
    monter()
    await userEvent.click(await screen.findByRole('button', { name: 'Compter le dernier ici' }))
    const case_ = screen.getByRole('textbox', { name: /Quantité comptée/ })
    await userEvent.type(case_, '31{Enter}')
    const feuille = screen.getByRole('region', { name: /^Comptage :/ })
    expect(await within(feuille).findByRole('alert')).toHaveTextContent(/Non enregistré.*31.*permission/)
    await userEvent.click(screen.getByRole('button', { name: 'Fermer la saisie' }))
    expect(screen.getByRole('textbox', { name: /Quantité comptée/ })).toHaveValue('31')
    expect(screen.getByText('Non enregistré')).toBeInTheDocument()
  })

  it('« Appliquer » à réponse coupée : la feuille est relue', async () => {
    lectureAvec(finie({ raison: 'casse' }))
    ecrire.mockImplementation(async () => {
      lectureAvec(finie({ raison: 'casse', applique_le: '2026-12-28T09:00:00+00:00' }))
      throw new Error('réseau')
    })
    monter()
    await userEvent.click(await screen.findByRole('button', { name: "Appliquer l'écart" }))
    await waitFor(() => expect(screen.queryByRole('button', { name: "Appliquer l'écart" })).toBeNull())
    expect(screen.getByRole('alert')).toHaveTextContent("La réponse n'est pas arrivée")
  })

  it('montre le refus du serveur à côté des écarts', async () => {
    ecrire.mockRejectedValue({ response: { status: 409, data: { detail: 'Cet écart est déjà appliqué.' } } })
    monter()
    await userEvent.click(await screen.findByRole('radio', { name: 'Cassé' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cet écart est déjà appliqué.')
  })

  it('omet ce que le serveur ne sert pas et dit la panne de lecture', async () => {
    lectures.lieux.mockResolvedValue([{ ...LIEUX.lieux[0], dernier_comptage: null, articles: null }])
    lectures.comptage.mockRejectedValue(new Error('panne'))
    monter()
    expect(await screen.findByText('Jamais compté')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /écart/ })).toBeNull()
  })

  it('au téléphone, l’article en cours se compte et « Garder » envoie le nombre', async () => {
    lectures.comptage.mockResolvedValue(avec(PAS_COMPTEE))
    monter(true)
    await userEvent.type(await screen.findByRole('textbox', { name: 'Quantité comptée' }), '9')
    expect(screen.queryByText(/Le système en attendait/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Garder 9 et continuer' }))
    await waitFor(() => expect(ecrire).toHaveBeenCalled())
    expect(ecrire.mock.calls[0][2]).toEqual({ quantite_comptee: 9, compte: true, compte_le_lu: null })
  })

  it('deux appuis = une saisie ; après une panne la clé reste, un autre nombre en prend une neuve', async () => {
    lectures.comptage.mockResolvedValue(avec(PAS_COMPTEE))
    const panne = { response: { status: 500, data: {} } }
    let lacher
    ecrire.mockRejectedValue(panne).mockImplementationOnce(() => new Promise((_, rejeter) => { lacher = () => rejeter(panne) }))
    monter(true)
    const caseNombre = await screen.findByRole('textbox', { name: 'Quantité comptée' })
    await userEvent.type(caseNombre, '9')
    await userEvent.dblClick(screen.getByRole('button', { name: 'Garder 9 et continuer' }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(1))
    lacher()
    await screen.findByRole('alert')
    expect(ecrire).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Garder 9 et continuer' }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    expect(ecrire.mock.calls[1][3]).toBe(ecrire.mock.calls[0][3])
    await userEvent.clear(caseNombre)
    await userEvent.type(caseNombre, '8')
    await userEvent.click(screen.getByRole('button', { name: 'Garder 8 et continuer' }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(3))
    expect(ecrire.mock.calls[2][3]).not.toBe(ecrire.mock.calls[0][3])
  })

  it('crée la feuille du lieu avec sa clé d’envoi', async () => {
    lectures.lieux.mockResolvedValue([{ ...LIEUX.lieux[0], comptage_en_cours: null }])
    ecrire.mockResolvedValue({ id: FEUILLE.id })
    monter(true, '/stock/inventaire')
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(LIEUX.lieux[0].nom) }))
    await waitFor(() => expect(ecrire).toHaveBeenCalled())
    expect(ecrire.mock.calls[0][2]).toEqual(expect.objectContaining({ emplacement: LIEUX.lieux[0].id }))
    expect(ecrire.mock.calls[0][3]).toBeTruthy()
  })
})
