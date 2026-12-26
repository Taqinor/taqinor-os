import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import importApi from '../../../api/importApi'
import { adresses, ecrire, lectures } from '../commun/api'
import { ContexteStock } from '../coque/contexteCoque'
import echantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import guideStock from '../../../../../backend/django_core/apps/stock/contract_samples/demarrage_guide.json'
import seuilsStock from '../../../../../backend/django_core/apps/stock/contract_samples/seuils_stock.json'
import Demarrage from './Demarrage'

vi.mock('../../../api/importApi', () => ({ default: { dryRun: vi.fn() } }))
vi.mock('../commun/api', async (original) => ({
  ...(await original()),
  lectures: { aujourdhui: vi.fn(), lieux: vi.fn(), compteurs: vi.fn(), demarrage: vi.fn(), seuils: vi.fn() },
  ecrire: vi.fn(),
}))

const IMPORTER = guideStock.autres_routes.importer.exemple
// `serveur` juge le fichier écrit : `{ data: { created, skipped } }`, rendu ensuite à la forme de `demarrage/import/`.
const serveur = vi.fn()
const repondre = async (methode, url, corps) => {
  if (url !== adresses.demarrageImport) return {}
  if (corps.get('ecrire') !== 'true') return { ...IMPORTER, import: null, lignes_a_corriger: [] }
  const { data } = await serveur(corps.get('file'))
  return { ...IMPORTER, import: { ...IMPORTER.import, ecrits: data.created }, lignes_a_corriger: data.skipped }
}

const CSV = 'nom;référence;quantité\nCâble;CAB-6N;900 m\nRail;STR-R42;240\nRail court;STR-R42;80\n;FIX-VIS-8;500\n'
const APERCU = { mapping: { nom: 'nom', 'référence': 'sku', 'quantité': 'quantite_stock' }, non_mappees: [], conflits: [] }

function monter(auth = { role: 'admin', permissions: ['stock_creer'], role_nom: 'Directeur', user: { id: 1 } }) {
  const store = configureStore({ reducer: { auth: () => auth } })
  const place = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <ContexteStock.Provider value={{ placeSousTitre: place }}><Demarrage /></ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
const choisir = (contenu = CSV, nom = 'stock.csv') => fireEvent.change(screen.getByTestId('dm-fichier'), { target: { files: [new File([contenu], nom)] } })
const texteDe = (fichier) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsText(fichier) })

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  lectures.aujourdhui.mockResolvedValue(echantillon.exemple)
  lectures.lieux.mockResolvedValue([{ id: 1 }])
  lectures.compteurs.mockResolvedValue({ total: 0, seuil_a_definir: 0 })
  importApi.dryRun.mockResolvedValue({ data: APERCU })
  lectures.demarrage.mockRejectedValue(new Error('404'))
  serveur.mockReset().mockResolvedValue({ data: { created: 3, skipped: [] } })
  ecrire.mockImplementation(repondre)
})

/* Archive zip sans compression : ce qu'il faut pour un classeur de test. */
function zip(parts) {
  const octets = (t) => [...new TextEncoder().encode(t)]
  const le = (n, taille) => Array.from({ length: taille }, (_, i) => Math.floor(n / 256 ** i) % 256)
  const corps = []
  const index = []
  Object.entries(parts).forEach(([nom, texte]) => {
    const n = octets(nom)
    const d = octets(texte)
    index.push(...le(0x02014b50, 4), ...le(0, 16), ...le(d.length, 4), ...le(0, 4), ...le(n.length, 2), ...le(0, 12), ...le(corps.length, 4), ...n)
    corps.push(...le(0x04034b50, 4), ...le(0, 22), ...le(n.length, 2), 0, 0, ...n, ...d)
  })
  const nombre = Object.keys(parts).length
  return new Uint8Array([...corps, ...index, ...le(0x06054b50, 4), ...le(0, 6), ...le(nombre, 2), ...le(index.length, 4), ...le(corps.length, 4), 0, 0])
}

describe('Démarrage guidé', () => {
  it('montre les lignes qui bloquent, n\'écrit rien, puis envoie les seules lignes prêtes', async () => {
    monter()
    choisir()
    expect(await screen.findByText('3 à corriger')).toBeTruthy()
    expect(screen.getByText(/il faut un nombre seul/)).toBeTruthy()
    expect(screen.getByText(/même référence que la ligne 2, STR-R42/)).toBeTruthy()
    expect(serveur).not.toHaveBeenCalled()

    fireEvent.click(within(screen.getByTestId('dm-ligne-1')).getByRole('button', { name: 'Accepter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Même article' }))
    fireEvent.click(screen.getByRole('button', { name: 'Écrire les 2 articles prêts' }))

    await screen.findByText('3 articles écrits')
    const [fichier] = serveur.mock.calls[0]
    expect(await texteDe(fichier)).toBe('nom;référence;quantité\nCâble;CAB-6N;900\nRail;STR-R42;240')
    expect(screen.getByText(/1 ligne gardée pour plus tard/)).toBeTruthy()
    expect(screen.getByText(/1 ligne écartée comme même article/)).toBeTruthy()
  })

  it('dit la panne et garde le brouillon', async () => {
    serveur.mockRejectedValue(new Error('réseau'))
    monter()
    choisir()
    fireEvent.click(await screen.findByRole('button', { name: 'Écrire 1 article prêt' }))
    expect((await screen.findByRole('alert')).textContent).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('stock:demarrage:1')).lignes).toHaveLength(4)
  })

  it('sans le droit d\'ajouter : ni fichier ni bouton d\'écriture', () => {
    monter({ role: 'normal', permissions: ['stock_voir'], role_nom: 'Technicien', user: { id: 3 } })
    expect(screen.getByText('Ajout d\'articles réservé')).toBeTruthy()
    expect(screen.queryByTestId('dm-fichier')).toBeNull()
  })

  it('section non servie : aucun état inventé', async () => {
    lectures.aujourdhui.mockResolvedValue({ comptage_initial: null })
    lectures.lieux.mockRejectedValue(new Error('404'))
    lectures.compteurs.mockRejectedValue(new Error('404'))
    monter()
    await waitFor(() => expect(lectures.compteurs).toHaveBeenCalled())
    expect(screen.queryByText('Pas commencé')).toBeNull()
  })

  const bouton = (name) => screen.findByRole('button', { name })
  const envoye = () => texteDe(serveur.mock.calls[0][0])
  const apercuDe = (mapping, reste = {}) => importApi.dryRun.mockResolvedValue({ data: { mapping, non_mappees: [], conflits: [], ...reste } })

  it('ne garde jamais un prix d\'achat, colonne non reconnue et correction comprises', async () => {
    apercuDe({ nom: 'nom', prix_achat: 'prix_achat' })
    monter()
    choisir('nom;prix_achat;prix d\'achat\nCâble;abc;777\n')
    const saisie = await screen.findByLabelText("Récrire le prix d'achat")
    fireEvent.change(saisie, { target: { value: '555' } })
    fireEvent.blur(saisie)
    await bouton('Écrire 1 article prêt')
    const garde = localStorage.getItem('stock:demarrage:1')
    expect(garde).not.toMatch(/abc|777|555/)
  })

  it('numérote les lignes comme le serveur quand une ligne est vide', async () => {
    apercuDe({ nom: 'nom' }, { conflits: [{ ligne: 3, action: 'ignoree', raison: 'doublon (nom existe)' }] })
    monter()
    choisir('nom;quantité\nCâble;1\n;\nRail;2\n')
    expect(within(await screen.findByTestId('dm-ligne-3')).getByText('Rail')).toBeTruthy()
    expect(screen.getByText(/même nom\). La quantité du tableur ne sera pas ajoutée/)).toBeTruthy()
  })

  it('envoie la nouvelle référence même sans colonne référence', async () => {
    apercuDe({ nom: 'nom' }, { conflits: [{ ligne: 1, action: 'ignoree', raison: 'doublon (nom existe)' }] })
    monter()
    choisir('nom\nRail\n')
    const saisie = await screen.findByLabelText('Nouvelle référence')
    fireEvent.change(saisie, { target: { value: 'R-2' } })
    fireEvent.blur(saisie)
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('status')
    expect(await envoye()).toBe('nom;sku\nRail;R-2')
  })

  it('garde les lignes « pour plus tard » après l\'écriture', async () => {
    monter()
    choisir()
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('status')
    expect(screen.getByText('3 à corriger')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('stock:demarrage:1')).faites).toEqual([2])
  })

  it('après une coupure : écriture peut-être faite, puis « déjà au catalogue »', async () => {
    apercuDe({ nom: 'nom' })
    serveur.mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValue({ data: { created: 0, skipped: [{ ligne: 1, raison: 'doublon (nom existe)' }] } })
    monter()
    choisir('nom\nRail\n')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    expect((await screen.findByRole('alert')).textContent).toMatch(/La réponse n'est pas arrivée/)
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    expect(within(await screen.findByRole('status')).getByRole('heading').textContent).toBe('1 article déjà au catalogue')
    expect(screen.queryByText(/0 article écrit/)).toBeNull()
    expect(screen.getByText(/Ces articles sont au catalogue/)).toBeTruthy()
    expect(screen.queryByText(/n'a pas été ajoutée/)).toBeNull()
  })

  it('B26 : réponse coupée, relit et dit ce qui est écrit ; jamais « rien n’est encore écrit »', async () => {
    apercuDe({ nom: 'nom' })
    serveur.mockRejectedValue(new Error('réseau'))
    monter()
    choisir('nom\nRail\nCrochet\n')
    const ecrireBouton = await bouton('Écrire les 2 articles prêts')
    importApi.dryRun.mockResolvedValue({ data: { ...APERCU, conflits: [{ ligne: 1, action: 'ignoree', raison: 'doublon (nom existe)' }] } })
    fireEvent.click(ecrireBouton)
    expect((await screen.findByRole('alert')).textContent).toMatch(/1 sur 2 articles envoyés y sont/)
    expect(screen.queryByText(/rien n'est encore écrit/)).toBeNull()
    expect(screen.getByText(/1 sur 2 au catalogue/)).toBeTruthy()
  })

  it('B26 : réponse coupée sans relecture possible : on ne sait pas', async () => {
    apercuDe({ nom: 'nom' })
    serveur.mockRejectedValue(new Error('réseau'))
    monter()
    choisir('nom\nRail\n')
    const ecrireBouton = await bouton('Écrire 1 article prêt')
    importApi.dryRun.mockRejectedValue(new Error('réseau'))
    fireEvent.click(ecrireBouton)
    expect((await screen.findByRole('alert')).textContent).toMatch(/On ne sait pas ce qui est écrit/)
    expect(screen.getByText(/on ne sait pas ce qui est écrit\.$/)).toBeTruthy()
    expect(screen.queryByText(/rien n'est encore écrit/)).toBeNull()
  })

  it('B26 : rien à corriger ne porte pas de triangle', async () => {
    apercuDe({ nom: 'nom' })
    monter()
    choisir('nom\nRail\n')
    const titre = await screen.findByRole('heading', { name: 'Rien à corriger' })
    expect(titre.querySelector('svg')).toBeNull()
    const zero = screen.getByText('à corriger', { selector: 'span' })
    expect(zero.querySelector('svg')).toBeNull()
  })

  const partout = () => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join()
  const auCatalogue = (ligne) => ({ ligne, action: 'ignoree', raison: 'doublon (SKU existe)', cible_libelle: 'Rail',
    ecrasements: [{ champ: 'prix_achat', ancienne: '987.65', nouvelle: '1391,55' }] })

  it('aucun prix du catalogue ni du fichier ne reste sur l\'appareil', async () => {
    apercuDe({ nom: 'nom', sku: 'sku', prix_achat: 'prix_achat' }, { conflits: [auCatalogue(1)] })
    serveur.mockResolvedValue({ data: { created: 0, skipped: [{ ligne: 1, raison: 'prix_achat hors bornes : « 1391,55 »' }] } })
    monter()
    choisir('nom;sku;prix_achat\nRail;A;1391,55\nVis;B;1391,55\n;C;1391,55\n')
    await bouton('Écrire 1 article prêt')
    expect(partout()).not.toMatch(/1391|987/)
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('status')
    expect(partout()).toMatch(/Vis/)
    expect(partout()).not.toMatch(/1391|987/)
  })

  it('nettoie au montage un ancien brouillon qui porte les prix du serveur', () => {
    localStorage.setItem('stock:demarrage:1', JSON.stringify({
      nom: 's', lu: '2026-11-02T15:12:00Z', entetes: ['nom'], lignes: [['Rail']], colonnes: { nom: 0 }, laissees: [], vides: [],
      conflits: [auCatalogue(1)], corrections: {}, ecartees: [], faites: [], refus: {}, ecrits: 0, deja: 0,
    }))
    monter()
    expect(partout()).not.toMatch(/1391|987/)
  })

  it('après une coupure puis une ligne corrigée, ne dit jamais la quantité non ajoutée', async () => {
    apercuDe({ nom: 'nom', sku: 'sku' })
    serveur.mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValueOnce({ data: { created: 0, skipped: [{ ligne: 1, raison: 'doublon (SKU existe)' }] } })
      .mockResolvedValue({ data: { created: 1, skipped: [] } })
    monter()
    choisir('nom;sku\nRail;A\n;B\n')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('alert')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    const saisie = await screen.findByLabelText('Écrire le nom')
    fireEvent.change(saisie, { target: { value: 'Vis' } })
    fireEvent.blur(saisie)
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByText('1 article écrit')
    expect(screen.getByRole('status').textContent).toMatch(/a pu les écrire/)
    expect(screen.getByRole('status').textContent).not.toMatch(/pas été ajoutée/)
  })

  it('après une coupure, rechoisir le fichier ne dit pas que la quantité ne sera pas ajoutée', async () => {
    apercuDe({ nom: 'nom', sku: 'sku' })
    serveur.mockRejectedValue(new Error('réseau'))
    monter()
    choisir('nom;sku\nRail;A\n')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('alert')
    apercuDe({ nom: 'nom', sku: 'sku' }, { conflits: [auCatalogue(1)] })
    choisir('nom;sku\nRail;A\n')
    expect(await screen.findByText(/a pu l'écrire/)).toBeTruthy()
    expect(screen.queryByText(/ne sera pas ajoutée/)).toBeNull()
  })

  it('additionne les articles écrits en plusieurs fois', async () => {
    apercuDe({ nom: 'nom' })
    serveur.mockResolvedValueOnce({ data: { created: 1, skipped: [] } }).mockResolvedValue({ data: { created: 2, skipped: [] } })
    monter()
    choisir('nom;sku\nRail;A\n;B\n')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    const saisie = await screen.findByLabelText('Écrire le nom')
    fireEvent.change(saisie, { target: { value: 'Vis' } })
    fireEvent.blur(saisie)
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    expect(await screen.findByText('3 articles écrits.')).toBeTruthy()
  })

  it('envoie les nombres sans espace fine', async () => {
    apercuDe({ nom: 'nom', 'quantité': 'quantite_stock' })
    monter()
    choisir('nom;quantité\nRail;1\u202f200\n')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('status')
    expect(await envoye()).toBe('nom;quantité\nRail;1200')
  })

  it('juge les doublons au-delà des 200 lignes détaillées par l\'aperçu', async () => {
    const doublon = (ligne) => ({ ligne, action: 'ignoree', raison: 'doublon (nom existe)' })
    importApi.dryRun
      .mockResolvedValueOnce({ data: { mapping: { nom: 'nom' }, conflits: [doublon(1)], conflits_tronques: true } })
      .mockResolvedValueOnce({ data: { mapping: { nom: 'nom' }, conflits: [doublon(2)], conflits_tronques: false } })
    monter()
    choisir('nom\nA\nB\nC\n')
    expect(await screen.findByText('2 à corriger')).toBeTruthy()
    expect(screen.getByTestId('dm-ligne-3')).toBeTruthy()
    expect(await texteDe(importApi.dryRun.mock.calls[1][0])).toBe('nom\nB\nC')
  })

  it('lit la feuille active du classeur et arrondit les nombres d\'Excel', async () => {
    apercuDe({ nom: 'nom', prix_vente: 'prix_vente' })
    monter()
    const ligne = (n, a, b) => `<row r="${n}"><c r="A${n}" t="inlineStr"><is><t>${a}</t></is></c>${b}</row>`
    const feuille = (nom, prix) => `<sheetData>${ligne(1, 'nom', '<c r="B1" t="inlineStr"><is><t>prix_vente</t></is></c>')}${ligne(2, nom, `<c r="B2"><v>${prix}</v></c>`)}</sheetData>`
    choisir(zip({
      'xl/workbook.xml': '<workbookView activeTab="1"/><sheet name="a" r:id="r1"/><sheet name="b" r:id="r2"/>',
      'xl/_rels/workbook.xml.rels': '<Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/>',
      'xl/worksheets/sheet1.xml': feuille('Ancien', '1'),
      'xl/worksheets/sheet2.xml': feuille('Rail', '2.2999999999999998'),
    }), 'stock.xlsx')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('status')
    expect(await envoye()).toBe('nom;prix_vente\nRail;2.3')
  })

  const GUIDE = guideStock.exemple
  const avecGuide = (plus = {}) => lectures.demarrage.mockResolvedValue({ ...GUIDE, ...plus })

  it('lit l\'avancement gardé par société, et écrit par demarrage/import/ avec une clé', async () => {
    avecGuide()
    monter()
    expect(await screen.findByText('En cours')).toBeTruthy()
    apercuDe({ nom: 'nom' })
    choisir('nom\nRail\n')
    fireEvent.click(await bouton('Écrire 1 article prêt'))
    await screen.findByRole('status')
    const [methode, url, corps, cle] = ecrire.mock.calls.at(-1)
    expect([methode, url, corps.get('ecrire')]).toEqual(['post', adresses.demarrageImport, 'true'])
    expect(cle).toBeTruthy()
  })

  it('« Annuler cet import » ; au 409, la phrase et les articles en clair', async () => {
    avecGuide({ imports: [{ ...GUIDE.imports[0], annulable: true, servis: [] }] })
    const refus = guideStock.autres_routes.annuler.refus_409
    ecrire.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: refus } }))
    monter()
    fireEvent.click(await bouton('Annuler cet import'))
    fireEvent.click(await bouton("Confirmer l'annulation"))
    expect((await screen.findByRole('alert')).textContent).toContain(refus.detail)
    expect(screen.getByRole('alert').textContent).toContain('Câble solaire 6 mm² noir')
    expect(ecrire.mock.calls[0][1]).toBe(adresses.annulerImport(7))
  })

  it('un import dont des articles ont servi n\'offre pas l\'annulation', async () => {
    avecGuide()
    monter()
    expect(await screen.findByText(/Ne peut plus être annulé/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Annuler cet import' })).toBeNull()
  })

  it('seuils : la proposition avec sa raison, corrigée, écrite seulement à l\'appui', async () => {
    avecGuide()
    lectures.seuils.mockResolvedValue(seuilsStock.exemple.results)
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /Seuils/ }))
    const champ = await screen.findByLabelText('Seuil de Câble 6 mm² noir')
    expect(champ.value).toBe('480')
    expect(screen.getByText(seuilsStock.exemple.results[0].proposition.origine)).toBeTruthy()
    expect(screen.getByText('1 seuil à définir')).toBeTruthy()
    expect(ecrire).not.toHaveBeenCalled()
    fireEvent.change(champ, { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Accepter' }))
    await waitFor(() => expect(ecrire).toHaveBeenCalled())
    expect(ecrire.mock.calls[0].slice(0, 3)).toEqual(['patch', adresses.produit(4), { seuil_alerte: '500' }])
  })

  it('« C\'est fait » : le 409 du comptage est dit en clair', async () => {
    avecGuide()
    ecrire.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { detail: 'Restent à compter : Camionnette Hamza.' } } }))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /Premier comptage/ }))
    fireEvent.click(await bouton("C'est fait"))
    expect((await screen.findByRole('alert')).textContent).toBe('Restent à compter : Camionnette Hamza.')
    expect(ecrire.mock.calls[0].slice(1, 3)).toEqual([adresses.etapeDemarrage('comptage'), { etat: 'fait' }])
  })
})
