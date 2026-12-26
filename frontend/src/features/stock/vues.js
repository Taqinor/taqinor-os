/* Stock L5 — le menu du module, en données (maquette approuvée le 26/12/2026) : cinq vues et « Plus » au
   bureau, quatre onglets au téléphone, et le rangement de tous les autres écrans sous « Plus ».
   Une vue ou une ligne ne se montre que si son écran est ROUTÉ (module.config) et permis au lecteur :
   jamais un lien vers un écran absent. Aucun écran n'est retiré : `vues.test.js` le vérifie. */

export const CATALOGUE = '/stock/catalogue'

export const VUES = [
  { cle: 'aujourdhui', libelle: "Aujourd'hui", icone: 'soleil', chemins: ['/stock/aujourdhui'] },
  { cle: 'produits', libelle: 'Produits', icone: 'boite', chemins: ['/stock'] },
  // Le premier chemin routé gagne : l'écran de la maquette prend la place de l'écran d'avant dès qu'il existe.
  { cle: 'achats', libelle: 'Achats', icone: 'panier', chemins: ['/stock/achats', '/stock/bons-commande-fournisseur',
    '/stock/recevoir'] }, // qui reçoit sans commander (magasinier) arrive sur les livraisons,
  { cle: 'mouvements', libelle: 'Mouvements', icone: 'fleches', chemins: ['/stock/mouvements'] },
  { cle: 'inventaire', libelle: 'Inventaire', icone: 'liste', chemins: ['/stock/inventaire'] },
]
export const PLUS = { cle: 'plus', libelle: 'Plus', icone: 'points', chemins: ['/stock/plus'] }

export const ONGLETS = [
  { cle: 'accueil', libelle: 'Accueil', icone: 'maison', chemins: ['/stock/aujourdhui'] },
  { cle: 'chercher', libelle: 'Chercher', icone: 'loupe', chemins: ['/stock/chercher'] },
  { cle: 'chargements', libelle: 'Chargements', icone: 'camion', chemins: ['/stock/charger'] },
  PLUS,
]

/* Écran → vue allumée dans le rail, puis onglet allumé au téléphone. Le préfixe le plus long gagne ;
   sans correspondance, l'écran est rangé sous « Plus ». */
const VUE_DE = {
  '/stock/aujourdhui': 'aujourdhui',
  '/stock/produits': 'produits',
  [CATALOGUE]: 'produits',
  '/stock/chercher': 'produits',
  '/stock/numero': 'produits',
  '/stock/achats': 'achats',
  '/stock/bons-commande-fournisseur': 'achats',
  '/stock/receptions-fournisseur': 'achats',
  '/stock/recevoir': 'achats',
  '/stock/mouvements': 'mouvements',
  '/stock/charger': 'mouvements',
  '/stock/rendre': 'mouvements',
  '/stock/inventaire': 'inventaire',
}
const ONGLET_DE = {
  '/stock/aujourdhui': 'accueil',
  '/stock/recevoir': 'accueil',
  '/stock/inventaire': 'accueil', // au téléphone, compter s'ouvre depuis l'accueil
  '/stock/chercher': 'chercher',
  '/stock/produits': 'chercher',
  '/stock/numero': 'chercher',
  '/stock/charger': 'chargements',
  '/stock/rendre': 'accueil',
}
const couvre = (prefixe, chemin) => chemin === prefixe || chemin.startsWith(`${prefixe}/`)
function selon(table, chemin) {
  const prefixe = Object.keys(table).filter((p) => couvre(p, chemin)).sort((a, b) => b.length - a.length)[0]
  return prefixe ? table[prefixe] : 'plus'
}
export const vueCourante = (chemin) => (chemin === '/stock' ? 'produits' : selon(VUE_DE, chemin))
export const ongletCourant = (chemin) => (chemin === '/stock' ? 'chercher' : selon(ONGLET_DE, chemin))

const sansParametres = (to) => to.split('?')[0]

/* Droit d'ouvrir un chemin du module : la garde de sa route si elle en porte une, puis celle de son entrée de
   menu (le menu d'hier reste la règle de qui voit quoi). `estPermise` = estAutoriseEntree lié au lecteur. */
export function peutOuvrir(config, to, estPermise) {
  const chemin = sansParametres(to)
  const route = (config?.routes ?? []).find((r) => r.path === chemin)
  if (!route) return false
  if (route.roles && !estPermise(route)) return false
  const entree = (config?.nav?.items ?? []).find((i) => i.to === chemin)
  return !entree || estPermise(entree)
}

/* Vues (ou onglets) montrées, chacune avec son adresse. */
export function vuesOuvertes(liste, config, estPermise) {
  return liste.flatMap((vue) => {
    const to = vue.chemins.find((c) => peutOuvrir(config, c, estPermise))
    return to ? [{ ...vue, to }] : []
  })
}

const RA = ['responsable', 'admin']
const A = ['admin']

/* `LectureDuModule` : un rôle fin lit avec n'importe quel code du module
   (`PERMISSION_MODULE`, apps/roles/permissions_registre.py) ; voici les autres codes que `perm`. */
const AUTRES_CHANTIERS = ['installation_gerer', 'installation_export', 'intervention_gerer', 'technicien_assign', 'approuver_demande_achat']
const AUTRES_STOCK = ['stock_creer', 'stock_modifier', 'stock_supprimer', 'stock_export', 'stock_mouvement',
  'valider_dossier_fournisseur', 'emettre_carte_achat', 'achats_commander', 'achats_receptionner', 'achats_payer', 'catalogue_prix_modifier']

/* Les groupes de « Plus », par colonne de la maquette. `hors` = écran d'un autre module, avec ses rôles. */
export const GROUPES_PLUS = [
  { colonne: 1, titre: 'Démarrer et importer', icone: 'telecharger', lignes: [
    { nom: 'Démarrage guidé', mot: 'Reprendre une étape, quand vous voulez', to: '/stock/demarrage', perm: 'stock_creer', permRepliPalier: true },
    { nom: 'Importer un tableur', mot: "Articles et quantités d'un coup", to: `${CATALOGUE}?ouvrir=import`, perm: 'stock_modifier', permRepliPalier: true },
    { nom: 'Lire un document fournisseur', mot: "À partir d'une photo ou d'un fichier", to: '/stock/ocr-import' },
    { nom: 'Exporter la liste', mot: 'Vos articles dans un tableur', to: `${CATALOGUE}?ouvrir=export`, perm: 'stock_export' },
  ] },
  { colonne: 1, titre: 'Articles', icone: 'boite', lignes: [
    { nom: 'Catégories et marques', mot: 'Ranger les articles par famille', to: '/stock/categories' },
    { nom: 'Kits', mot: 'Plusieurs articles vendus ensemble', to: '/stock/kits' },
    { nom: "Unités d'achat", mot: 'Rouleau, carton, palette', to: '/stock/conditionnements' },
    { nom: 'Étiquettes', mot: 'À imprimer et à coller', to: `${CATALOGUE}?ouvrir=etiquettes`, roles: A },
    { nom: 'Fiches à compléter', mot: 'Ce qui manque avant un devis', to: `${CATALOGUE}?ouvrir=fiches`, perm: 'prix_vente_voir', permRepliPalier: 'roles' },
    { nom: 'Fiches techniques', mot: 'Les documents des fabricants', hors: '/parametres?onglet=donnees', roles: A },
    { nom: 'Remplacer un article', mot: "Quand un modèle n'existe plus", hors: '/parametres?onglet=donnees', roles: A },
    { nom: 'Articles archivés', mot: 'Les revoir ou les remettre', to: `${CATALOGUE}?ouvrir=archives`, roles: A },
  ] },
  { colonne: 2, titre: 'Fournisseurs et factures', icone: 'facture', lignes: [
    { nom: 'Fournisseurs', mot: 'Coordonnées, délais, historique', to: '/stock/fournisseurs' },
    { nom: 'Papiers des fournisseurs', mot: 'Ce qui est à jour ou expiré', to: '/stock/fournisseurs/conformite' },
    { nom: 'Modèles de commande', mot: 'Pour ce que vous rachetez souvent', to: '/stock/modeles-bcf' },
    { nom: 'Factures', mot: 'Reçues, à payer, payées', to: '/stock/factures-fournisseur' },
    { nom: 'Paiements', mot: 'Ce qui a été réglé, et quand', to: '/stock/paiements-fournisseur', perm: 'achats_payer', permRepliPalier: { octroi: ['prix_achat_voir'] } },
    { nom: 'Retours et avoirs', mot: 'Matériel rendu au fournisseur', to: '/stock/retours-fournisseur' },
    { nom: "Remises de fin d'année", mot: 'Ce que le fournisseur vous doit', to: '/stock/negoce/rfa' },
  ] },
  { colonne: 2, titre: 'Dépôt organisé', icone: 'depot', lignes: [
    { nom: 'Vue du dépôt', mot: "Ce qui attend, d'un coup d'œil", to: '/stock/entrepot' },
    { nom: 'Casiers', mot: 'Où chaque article est rangé', to: '/stock/entrepot/casiers', perm: 'installation_voir', permRepliPalier: { octroi: AUTRES_CHANTIERS, repli: 'roles' } },
    { nom: 'Poste de scan', mot: 'Enchaîner les gestes au lecteur', to: '/stock/entrepot/scanner', perm: 'stock_magasin', permRepliPalier: true },
    { nom: 'Préparation groupée', mot: 'Plusieurs chantiers en un passage', to: '/stock/entrepot/picking' },
    { nom: 'Quais et rendez-vous', mot: 'Les camions attendus', to: '/stock/entrepot/quais' },
    { nom: 'Colis et expéditions', mot: 'Ce qui part par transporteur', to: '/stock/entrepot/expeditions' },
  ] },
  { colonne: 3, titre: 'Qualité et pertes', icone: 'alerte', lignes: [
    { nom: 'Lots et dates', mot: 'Ce qui périme en premier', to: '/stock/lots-entrepot' },
    { nom: 'Rappels et mises de côté', mot: 'Un lot à retirer ou à bloquer', to: '/stock/entrepot/qualite' },
    { nom: 'Pertes de la période', mot: 'Casse, vol, erreurs', to: `${CATALOGUE}?ouvrir=pertes`, roles: A },
  ] },
  { colonne: 3, titre: 'Prévoir', icone: 'horloge', lignes: [
    { nom: 'Prévisions et articles qui dorment', mot: 'Ce qui part vite, ce qui ne part pas', to: `${CATALOGUE}?ouvrir=pilotage`, roles: A },
    { nom: 'Saisons', mot: 'Un seuil différent selon le mois', to: `${CATALOGUE}?ouvrir=saisons` },
  ] },
  { colonne: 3, titre: 'Stock chez les autres', icone: 'maison', lignes: [
    { nom: 'Déposé chez un client', mot: 'À vous, mais chez lui', to: '/stock/negoce/consignations' },
    { nom: 'Accès pour un dépôt extérieur', mot: 'Il voit seulement ses quantités, par un lien', to: '/stock/negoce/portails-tiers', gerant: true },
  ] },
  { colonne: 4, titre: 'Valeur du stock', sous: 'Visible par vous seulement', icone: 'bouclier', lignes: [
    { nom: "Valeur aujourd'hui ou à une date", mot: 'Par lieu, au coût moyen', to: `${CATALOGUE}?ouvrir=valeur`, roles: A },
    { nom: "Valeur de fin d'année", mot: 'Figée pour vos comptes', to: '/stock/inventaires-annuels' },
    { nom: 'Corriger un coût moyen', mot: 'Avec une trace de la correction', to: '/stock/revalorisations' },
  ] },
  { colonne: 4, titre: 'Réglages', icone: 'reglages', lignes: [
    { nom: 'Réglages des achats', mot: 'Validation et habitudes de commande', hors: '/parametres/achats', roles: RA, perm: 'stock_voir', permRepliPalier: { octroi: AUTRES_STOCK, repli: 'roles' } },
    { nom: 'Codes-barres', mot: 'Comment lire ceux de vos fournisseurs', hors: '/parametres?onglet=stock', roles: RA },
    { nom: 'Qui a le droit de quoi', mot: 'Gérant, magasinier, technicien', hors: '/admin/roles', roles: RA },
  ] },
]

const ouverte = (config, l, estPermise) => (l.hors || peutOuvrir(config, l.to, estPermise))
  // Le palier de l'entrée (`roles`) puis le droit (`perm`) : les deux doivent passer.
  && (!l.roles || estPermise({ roles: l.roles }))
  && (!l.perm || estPermise({ ...l, roles: l.roles ?? ['normal', 'responsable', 'admin'] }))

/* Chaque ligne porte la garde du serveur de son outil : jamais un lien qui finirait en refus.
   Les groupes que CE lecteur peut ouvrir ; un groupe vide disparaît. */
export function groupesOuverts(config, estPermise) {
  return GROUPES_PLUS
    .map((g) => ({ ...g, lignes: g.lignes.filter((l) => ouverte(config, l, estPermise)).map((l) => ({ ...l, vers: l.hors ?? l.to })) }))
    .filter((g) => g.lignes.length > 0)
}

/* Un ancien lien vers une rubrique de « Plus » que ce compte n'a pas. « Démarrage » reste ouvert : des boutons
   d'Aujourd'hui et d'Achats y mènent. */
export function rubriqueReservee(config, pathname, search, estPermise) {
  const outil = new URLSearchParams(search).get('ouvrir')
  const to = outil ? `${pathname}?ouvrir=${outil}` : pathname
  if (to === '/stock/demarrage') return false
  const ligne = GROUPES_PLUS.flatMap((g) => g.lignes).find((l) => l.to === to)
  return Boolean(ligne) && !ouverte(config, ligne, estPermise)
}

/* Titre du bandeau : le nom de la vue ou de la ligne de « Plus », jamais l'ancien nom de menu. */
export function titreDe(chemin) {
  const lignes = GROUPES_PLUS.flatMap((g) => g.lignes)
  const exact = lignes.find((l) => l.to === chemin)
  if (exact) return exact.nom
  if (chemin === '/stock/bons-commande-fournisseur') return 'Commandes'
  if (chemin === '/stock/receptions-fournisseur') return 'Livraisons reçues'
  if (chemin === CATALOGUE) return 'Catalogue complet'
  if (/^\/stock\/fournisseurs\/[^/]+\/360$/.test(chemin)) return 'Fournisseur'
  const cle = vueCourante(chemin)
  return [...VUES, PLUS].find((v) => v.cle === cle)?.libelle ?? 'Stock'
}
