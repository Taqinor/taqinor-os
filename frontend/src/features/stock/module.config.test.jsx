import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import stockApi from '../../api/stockApi'
import { estAutoriseEntree } from '../../router/moduleGating'
import config from './module.config.jsx'
import CoqueStock from './coque/CoqueStock'
import { genreArticle } from './dessin/genreArticle'
import PlusStock from './plus/PlusStock'
import { GROUPES_PLUS, ONGLETS, PLUS, VUES, groupesOuverts, ongletCourant, titreDe, vueCourante, vuesOuvertes } from './vues'

vi.mock('../../api/stockApi', () => ({ default: { getProduits: vi.fn() } }))

/* ODY17 — Passe Stock + Magasin/Logistique (Groupe ODY, checklist commune :
   « module.config COMPLET — zéro route orpheline vs router/index.jsx »).
   `router/index.jsx` n'a PLUS aucune route stock en dur (migrées ARC48) :
   la vérification porte donc sur la parité route ↔ nav DE CE FICHIER, comme
   `crm/module.config.test.jsx`/`reporting/module.config.test.jsx` le font
   pour leur propre module. Les routes paramétrées (`:id`) restent, comme
   ailleurs, ouvertes par un LIEN depuis leur écran d'origine plutôt que par
   une entrée de menu dédiée — documenté ici, pas un oubli. */
describe('stock — module.config (ODY17)', () => {
  it('déclare des métadonnées d\'app (icône/description) miroir du manifest backend', async () => {
    const { default: config } = await import('./module.config.jsx')
    expect(config.key).toBe('stock')
    expect(config.icon).toBeTruthy()
    // Miroir exact de apps/stock/apps.py::module_manifest.description.
    expect(config.description).toBe('Gestion des stocks, mouvements et fournisseurs.')
  })

  it('zéro route orpheline : chaque route non paramétrée a une entrée de nav', async () => {
    const { default: config } = await import('./module.config.jsx')
    // Seule route paramétrée du module : la fiche 360 fournisseur, atteinte
    // par un lien depuis /stock/fournisseurs (comme FournisseurFiche360
    // partout ailleurs dans l'app) — jamais une entrée de nav dédiée.
    const PARAM_ROUTES_EXEMPTES = new Set(['/stock/fournisseurs/:id/360', '/stock/produits/:id'])
    // Stock L5 : une adresse rangée sous « Plus » (vues.js) est atteignable aussi.
    const { GROUPES_PLUS } = await import('./vues.js')
    const navPaths = new Set([
      ...config.nav.items.map((i) => i.to),
      ...GROUPES_PLUS.flatMap((g) => g.lignes).map((l) => (l.to ?? l.hors).split('?')[0]),
    ])
    // Ouvertes par un geste d'un écran (onglet du téléphone, recherche, bouton) : `vues.test.js` en tient la liste.
    for (const p of ['/stock/chercher', '/stock/charger', '/stock/rendre', '/stock/numero', '/stock/mouvements/detail']) navPaths.add(p)
    const orphelines = config.routes
      .map((r) => r.path)
      .filter((p) => !PARAM_ROUTES_EXEMPTES.has(p) && !navPaths.has(p))
    expect(orphelines).toEqual([])
  })

  it('sous-groupe ACHATS (ODX20) : nav et routes portent le MÊME tag group="achats"', async () => {
    const { default: config } = await import('./module.config.jsx')
    const navAchats = config.nav.items.filter((i) => i.group === 'achats').map((i) => i.to).sort()
    const routesAchats = config.routes.filter((r) => r.group === 'achats').map((r) => r.path).sort()
    // PACT51 a ajouté le registre consolidé des paiements fournisseur au
    // sous-groupe ACHATS (nav ET routes, même tag `group: 'achats'`) —
    // liste élargie de 5 à 6 écrans en conséquence.
    const attendu = [
      '/stock/bons-commande-fournisseur',
      '/stock/factures-fournisseur',
      '/stock/modeles-bcf',
      '/stock/paiements-fournisseur',
      '/stock/receptions-fournisseur',
      '/stock/retours-fournisseur',
    ].sort()
    expect(navAchats).toEqual(attendu)
    expect(routesAchats).toEqual(attendu)
    // « Fournisseurs » (répertoire) et « Import OCR » restent hors du lot —
    // PrixFournisseur mis à part, le module-map ODX19/20 ne les déplace pas.
    expect(navAchats).not.toContain('/stock/fournisseurs')
    expect(navAchats).not.toContain('/stock/ocr-import')
  })

  it('nav ≤ 2 niveaux : les items sont une liste plate (aucun sous-menu imbriqué)', async () => {
    const { default: config } = await import('./module.config.jsx')
    for (const item of config.nav.items) {
      expect(item.items).toBeUndefined()
      expect(item.children).toBeUndefined()
    }
  })
})

const pour = (role, permissions = []) => (e) => estAutoriseEntree(e, role, permissions)
const chemin = (to) => to.split('?')[0]

describe('Stock L5 — cinq vues et « Plus »', () => {
  it('nomme les cinq vues et les quatre onglets de la maquette', () => {
    expect([...VUES, PLUS].map((v) => v.libelle)).toEqual(["Aujourd'hui", 'Produits', 'Achats', 'Mouvements', 'Inventaire', 'Plus'])
    expect(ONGLETS.map((o) => o.libelle)).toEqual(['Accueil', 'Chercher', 'Chargements', 'Plus'])
  })

  it('rien de supprimé : chaque écran routé est une vue, un onglet, une ligne de « Plus » ou s’ouvre depuis Achats', () => {
    const ranges = new Set([
      ...[...VUES, ...ONGLETS].flatMap((v) => v.chemins),
      ...GROUPES_PLUS.flatMap((g) => g.lignes).filter((l) => l.to).map((l) => chemin(l.to)),
    ])
    // Ouverts depuis un écran, pas depuis le menu : la liste ne peut grandir qu'ici, à la main.
    const depuisUnEcran = new Set(['/stock/receptions-fournisseur', '/stock/recevoir', '/stock/rendre', '/stock/numero', '/stock/mouvements/detail'])
    const perdus = config.routes.map((r) => r.path)
      .filter((p) => !p.includes(':') && !ranges.has(p) && !depuisUnEcran.has(p))
    expect(perdus).toEqual([])
  })

  it('l’ancien menu garde toutes ses entrées, avec leurs rôles', () => {
    expect(config.nav.items.length).toBeGreaterThanOrEqual(27)
    expect(config.nav.items.every((i) => i.roles?.length > 0)).toBe(true)
  })

  it('n’affiche jamais une vue dont l’écran n’est pas routé', () => {
    const vues = vuesOuvertes([...VUES, PLUS], { routes: [{ path: '/stock' }], nav: { items: [] } }, pour('admin'))
    expect(vues.map((v) => v.cle)).toEqual(['produits'])
  })

  it('le compte normal ne voit ni les achats, ni les factures, ni la valeur du stock', () => {
    const vues = vuesOuvertes([...VUES, PLUS], config, pour('normal')).map((v) => v.cle)
    expect(vues).not.toContain('achats')
    const titres = groupesOuverts(config, pour('normal')).map((g) => g.titre)
    expect(titres).not.toContain('Fournisseurs et factures')
    expect(titres).not.toContain('Valeur du stock')
    expect(titres).not.toContain('Réglages')
  })

  it('un magasinier arrive sur les livraisons par « Achats », et compte par « Inventaire »', () => {
    const vues = vuesOuvertes([...VUES, PLUS], config, pour('normal', ['stock_voir', 'stock_magasin', 'achats_receptionner']))
    expect(vues.find((v) => v.cle === 'achats')?.to).toBe('/stock/recevoir')
    expect(vues.find((v) => v.cle === 'inventaire')?.to).toBe('/stock/inventaire')
  })

  it('l’administrateur a tous les groupes de la maquette', () => {
    expect(groupesOuverts(config, pour('admin', ['stock_export'])).map((g) => g.titre)).toEqual(GROUPES_PLUS.map((g) => g.titre))
  })

  it.each([
    ['Codes-barres', 'responsable', ['stock_voir'], '/parametres?onglet=stock'],
    ['Prévisions et articles qui dorment', 'responsable', ['stock_voir', 'stock_modifier'], null],
    ['Étiquettes', 'responsable', ['stock_voir', 'stock_modifier'], null],
    ['Fiches à compléter', 'normal', ['stock_voir'], null],
    ['Fiches à compléter', 'normal', ['prix_vente_voir'], '/stock/catalogue?ouvrir=fiches'],
    ['Fiches à compléter', 'normal', [], '/stock/catalogue?ouvrir=fiches'],
    ['Étiquettes', 'admin', ['stock_voir'], '/stock/catalogue?ouvrir=etiquettes'],
    ['Importer un tableur', 'responsable', ['stock_voir', 'stock_creer'], null],
    ['Importer un tableur', 'responsable', ['stock_modifier'], '/stock/catalogue?ouvrir=import'],
    ['Importer un tableur', 'responsable', [], '/stock/catalogue?ouvrir=import'],
    ['Paiements', 'responsable', ['stock_voir'], null],
    ['Paiements', 'responsable', ['prix_achat_voir'], '/stock/paiements-fournisseur'],
    ['Paiements', 'responsable', ['achats_payer'], '/stock/paiements-fournisseur'],
    ['Casiers', 'responsable', ['stock_voir'], null],
    ['Casiers', 'responsable', ['intervention_gerer'], '/stock/entrepot/casiers'],
    ['Casiers', 'responsable', [], '/stock/entrepot/casiers'],
    ['Poste de scan', 'responsable', ['stock_voir'], null],
    ['Poste de scan', 'responsable', ['stock_mouvement'], '/stock/entrepot/scanner'],
    ['Poste de scan', 'responsable', [], '/stock/entrepot/scanner'],
    ['Réglages des achats', 'responsable', ['ventes_voir'], null],
    ['Réglages des achats', 'responsable', ['achats_payer'], '/parametres/achats'],
    ['Réglages des achats', 'normal', ['stock_voir'], null],
    ['Fiches techniques', 'responsable', ['stock_voir'], null],
    ['Remplacer un article', 'responsable', [], null],
    ['Remplacer un article', 'admin', ['stock_voir'], '/parametres?onglet=donnees'],
  ])('« Plus » suit la garde du serveur : %s pour %s %j', (nom, role, droits, vers) => {
    const ligne = groupesOuverts(config, pour(role, droits)).flatMap((g) => g.lignes).find((l) => l.nom === nom)
    expect(ligne?.vers ?? null).toBe(vers)
  })

  it('le démarrage guidé suit le droit d’ajouter un article', () => {
    const avec = { ...config, routes: [...config.routes, { path: '/stock/demarrage' }] }
    const noms = (droits) => groupesOuverts(avec, pour('normal', droits)).flatMap((g) => g.lignes).map((l) => l.nom)
    expect(noms(['stock_voir'])).not.toContain('Démarrage guidé')
    expect(noms(['stock_creer'])).toContain('Démarrage guidé')
  })

  it('allume la bonne vue et dit le nom simple de l’écran', () => {
    expect(vueCourante('/stock')).toBe('produits')
    expect(vueCourante('/stock/receptions-fournisseur')).toBe('achats')
    expect(vueCourante('/stock/entrepot/casiers')).toBe('plus')
    expect(ongletCourant('/stock/inventaire')).toBe('accueil')
    expect(ongletCourant('/stock/rendre')).toBe('accueil')
    expect(titreDe('/stock/lots-entrepot')).toBe('Lots et dates')
    expect(titreDe('/stock/fournisseurs/12/360')).toBe('Fournisseur')
  })

  it('aucun sigle dans « Plus »', () => {
    const mots = GROUPES_PLUS.flatMap((g) => [g.titre, ...g.lignes.flatMap((l) => [l.nom, l.mot])]).join(' ')
    expect(mots).not.toMatch(/\b(FEFO|ATP|RFA|3PL|ASN|BCF|OCR|SKU|DSU|ROP)\b/)
  })
})

describe('genreArticle', () => {
  it.each([
    [{ nom: 'Coffret AC 63 A' }, 'coffret'],
    [{ nom: 'Câble solaire 6 mm² noir' }, 'cable'],
    [{ nom: 'Connecteur MC4, la paire' }, 'connecteur'],
    [{ nom: 'Rail aluminium 4,20 m' }, 'rail'],
    [{ nom: 'Crochet de toit pour tuile' }, 'crochet'],
    [{ nom: 'Jinko Tiger Neo', categorie: { nom: 'Divers', type_equipement: 'panneau' } }, 'panneau'],
    [{ nom: 'SUN2000-6KTL', categorie: { nom: 'Onduleurs réseau' } }, 'onduleur'],
    [{ nom: 'Onduleur hybride Deye 12 kW' }, 'onduleur'],
    [{ nom: 'Bride de fixation' }, 'crochet'],
    [{ nom: 'Transport' }, null],
    [null, null],
  ])('%j → %s', (produit, genre) => expect(genreArticle(produit)).toBe(genre))
})

const monter = (chemin, { role = 'admin', permissions = [], cfg = config, enfant = <p>écran</p> } = {}) => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role, permissions }) } })}>
    <MemoryRouter initialEntries={[chemin]}><CoqueStock config={cfg}>{enfant}</CoqueStock></MemoryRouter>
  </Provider>)

function Ici() { const l = useLocation(); return <p data-testid="ici">{l.pathname + l.search}</p> }

const enTelephone = () => vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('CoqueStock — bureau', () => {
  it('montre le rail, la vue courante et le nom simple de l’écran', () => {
    monter('/stock/entrepot/casiers')
    const rail = screen.getByRole('navigation', { name: 'Vues du module' })
    expect(within(rail).getByRole('link', { name: 'Plus' })).toHaveAttribute('aria-current', 'page')
    expect(within(rail).getByRole('link', { name: 'Produits' })).toHaveAttribute('href', '/stock')
    expect(screen.getByTestId('st-bandeau')).toHaveTextContent('Casiers')
    // L'écran d'avant garde SON titre de page : pas de second titre au bandeau.
    expect(screen.queryByRole('heading', { name: 'Casiers' })).toBeNull()
    expect(screen.getByRole('main')).toHaveTextContent('écran')
  })

  it('un compte normal ne voit pas Achats', () => {
    monter('/stock', { role: 'normal' })
    expect(screen.queryByRole('link', { name: 'Achats' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Mouvements' })).toBeInTheDocument()
  })

  it('« Plus » range les écrans par usage, avec la sortie vers les autres applications', () => {
    monter('/stock/plus', { enfant: <PlusStock /> })
    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Qualité et pertes' })).getByRole('link', { name: /Lots et dates/ }))
      .toHaveAttribute('href', '/stock/lots-entrepot')
    expect(screen.getByRole('link', { name: 'Toutes les applications' })).toHaveAttribute('href', '/apps')
    expect(screen.getByText('Gérant seulement')).toBeInTheDocument()
  })

  it('« Vous cherchez » ne renvoie que vers une vue du rail', () => {
    monter('/stock/plus', { role: 'normal', enfant: <PlusStock /> })
    const aide = screen.getByRole('region', { name: 'Vous cherchez' })
    expect(aide).toHaveTextContent('dans Mouvements')
    expect(aide).not.toHaveTextContent('dans Achats')
  })
})

describe('CoqueStock — recherche', () => {
  beforeEach(() => { vi.useFakeTimers(); stockApi.getProduits.mockReset() })
  const taper = async (texte) => {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher dans le stock' }), { target: { value: texte } })
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  }

  it('propose les articles trouvés par le serveur', async () => {
    stockApi.getProduits.mockResolvedValue({ data: { results: [{ id: 7, nom: 'Onduleur Huawei 6 kW', sku: 'OND-HW-6K' }] } })
    monter('/stock')
    await taper('huawei')
    expect(stockApi.getProduits).toHaveBeenCalledWith({ search: 'huawei', page_size: 6 }, { suppressErrorToast: true })
    expect(screen.getByRole('link', { name: /Onduleur Huawei 6 kW/ })).toBeInTheDocument()
  })

  it('dit qu’il en reste d’autres quand la réponse a une page suivante', async () => {
    stockApi.getProduits.mockResolvedValue({ data: { count: 40, next: '/x?page=2', results: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, nom: `Panneau ${i}` })) } })
    monter('/stock')
    await taper('panneau')
    expect(screen.getByText('34 autres articles correspondent : précisez la recherche.')).toBeInTheDocument()
  })

  it('dit qu’aucun article ne correspond, et dit une panne', async () => {
    stockApi.getProduits.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(new Error('panne'))
    monter('/stock')
    await taper('zz')
    expect(screen.getByText('Aucun article ne porte « zz ».')).toBeInTheDocument()
    await taper('zzz')
    expect(screen.getByText(/n.a pas répondu/)).toBeInTheDocument()
  })

  const entree = () => fireEvent.submit(screen.getByRole('search'))
  const TROUVE = { data: { results: [{ id: 7, nom: 'Onduleur Huawei 6 kW' }] } }

  it('Entrée après une panne relance la recherche, puis ouvre l’article', async () => {
    stockApi.getProduits.mockRejectedValueOnce(new Error('panne')).mockResolvedValueOnce(TROUVE)
    monter('/stock', { enfant: <Ici /> })
    await taper('huawei')
    entree()
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
    expect(stockApi.getProduits).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('ici').textContent).toMatch(/7$/)
  })

  it('Entrée avant la réponse (douchette) ouvre l’article dès qu’elle arrive', async () => {
    stockApi.getProduits.mockResolvedValue(TROUVE)
    monter('/stock', { enfant: <Ici /> })
    fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher dans le stock' }), { target: { value: 'huawei' } })
    entree()
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
    expect(screen.getByTestId('ici').textContent).toMatch(/7$/)
  })
})

describe('CoqueStock — téléphone', () => {
  const routee = { ...config, routes: [...config.routes, { path: '/stock/aujourdhui', plein: true }, { path: '/stock/chercher', plein: true }, { path: '/stock/charger', plein: true }] }

  it('remplace le rail par les quatre onglets', () => {
    enTelephone()
    monter('/stock/aujourdhui', { cfg: routee })
    expect(screen.queryByTestId('st-bandeau')).toBeNull()
    const onglets = screen.getByRole('navigation', { name: 'Onglets du stock' })
    expect(within(onglets).getAllByRole('link').map((l) => l.textContent)).toEqual(['Accueil', 'Chercher', 'Chargements', 'Plus'])
    expect(within(onglets).getByRole('link', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page')
  })

  it('sans écran d’accueil routé, laisse la barre de l’ERP', () => {
    enTelephone()
    monter('/stock', { cfg: { ...config, routes: config.routes.filter((r) => r.path !== '/stock/aujourdhui') } })
    expect(screen.queryByRole('navigation', { name: 'Onglets du stock' })).toBeNull()
  })
})
