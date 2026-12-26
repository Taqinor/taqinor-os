# Missions des lanes d'écran (Stock L5, front). Lire d'abord `BRIEF-LANES.md`.
Chemins : `ecrans/` = `frontend/src/features/stock/ecrans/`, CSS sous `frontend/src/styles/stock/`, banc = `docs/audits/l5-stock/banc/ecrans/`, plans = `docs/audits/l5-stock/amelioration/`.
Adresses communes : fiche `/stock/produits/<id>` ; achats `/stock/achats?commande=<id>` ou `?article=<id>&quantite=N` ; recevoir `/stock/recevoir?commande=<id>` ; bureau
`/stock/mouvements?geste=charger|sortir|rendre&article=<id>&chantier=<id>` ; téléphone `/stock/charger?chantier=<id>`, `/stock/rendre?chantier=<id>` ; `/stock/inventaire?comptage=<id>` ; `/stock/numero?n=<numéro>` ; `/stock/chercher?scan=1`.

## main (port 5201) — planche Main, écran CENTRAL : FIDÈLE exigé
`ecrans/Aujourdhui.jsx`, `76-aujourdhui-l5.css`, adresse `/stock/aujourdhui`. Plan A2-ecrans-accueil.md, section Main. UNE lecture `lectures.aujourdhui()` (aujourdhui_stock.json). Sous-titre : date et « chiffres de HH:MM » (`genere_le`).
Relancer -> achats?commande ; Voir la livraison -> recevoir?commande ; Voir le chargement -> mouvements?geste=charger&chantier ; doré « Relire les N commandes » -> `/stock/achats` ; comptage -> inventaire?comptage. « À vérifier » avec « Régler »
(`adresses.regler`). « Demande de l'équipe », délai du fournisseur, « vendu par rouleau » : seulement si servis, sinon omis et signalés. Trop de lignes : la carte défile. `comptage_initial.fini` faux : règle 10 d'A2-DECISIONS.

## accueiltel (5202) — TelAccueil, TelAccueilTech : lancée à part

## produits (5203) — planche Produits
`ecrans/Produits.jsx` (+ `ecrans/produits/`), `78-produits-l5.css`, adresse `/stock` au bureau. Plan A2-ecrans-produits.md, section Produits ; promis_et_compteurs.json. Liste servie page par page (`lectures.produits` : `etat`, `ordering`, `search`, `categorie`,
`page`, `page_size`), la suite se charge en descendant ; compteurs = `lectures.compteurs()`, jamais comptés sur la page (le total affiché = le total réel, règle figée 32) ; panneau de droite = ligne choisie + `lectures.promis(id)`. « En retard de N jours »,
« attendu aujourd'hui » : `bcf_sources_en_commande[].date_livraison_prevue`. « Commander 5 » -> achats?article&quantite. Recevoir / Charger / Sortir -> adresses communes. « Nouvel article » : `pages/stock/ProduitForm.jsx` existant, garde `useCanCreateProduit`.
« Plus d'actions » : toutes les fonctions du catalogue d'avant (`/stock/catalogue?ouvrir=…`, voir `vues.js`) ; Exporter = route existante, droit `stock_export`. Cases : barre groupée (commander la sélection, étiquettes, exporter). Anciens liens : `?produit=<id>` ->
`/stock/catalogue?produit=<id>` ; `?scan=1` -> `/stock/chercher?scan=1`. Réponse < 300 ms après la frappe.

## fiche (5204) — planche Fiche
`ecrans/FicheArticle.jsx` (+ `ecrans/fichearticle/`), `79-fiche-l5.css`, adresse `/stock/produits/:id` au bureau. Plan A2-ecrans-produits.md, section Fiche. `lectures.produit(id)`, `lectures.promis(id)`, `lectures.journal({ produit: id })` (journal_stock.json), lieux
(`stock_par_emplacement`), numéros de série par les routes existantes (cherche dans `api/installationsApi.js`, `api/stockApi.js`), prix d'achat sous droit. « Libérer » : aucune route, ne pas afficher, signaler. « Autres actions » : tout ce que faisaient `pages/stock/ProduitDetail.jsx`
et `ProduitForm.jsx` reste ouvert (réutilisés en dialogue, sans les modifier). `TitreBandeau`. Garantie : durée saisie et « départ à confirmer sur le certificat ». Id inconnu : le dire, lien vers Produits.

## chercher (5206) — planche TelProduit
`ecrans/Chercher.jsx` (+ `ecrans/chercher/`), `80-chercher-l5.css`, adresses `/stock/chercher` et, au téléphone, `/stock/produits/:id`. Plan A2-ecrans-produits.md, section TelProduit. Sans article : champ, « Scanner » (`features/pwa/BarcodeScanner`, `stockApi.resolveCode`), réponses de `lectures.produits({ search })`.
Avec un article : la planche. Rôles omar et youssef : le doré « Charger pour <chantier> » suit `promis().lignes[].votre_chantier` ou, pour le magasin, la pose la plus proche -> `/stock/charger?chantier=<id>`. « Demander au bureau » : seulement si une route existante l'accepte pour ce compte ; sinon omis, signalé. Aucun prix.

## charger (5205) — planches TelCharger (écran CENTRAL : FIDÈLE exigé) et TelRendre
`ecrans/ChargerTelephone.jsx`, `ecrans/RendreTelephone.jsx` (+ `ecrans/gestestelephone/`), `85-…`, `86-…-l5.css`, adresses `/stock/charger`, `/stock/rendre`. Plan A2-ecrans-mouvements.md ; gestes_stock.json. Sans `?chantier` : liste des chantiers à charger (`aujourdhui().a_charger`) ou à rendre
(`lectures.aRendre()`), plus « Réserve d'une équipe » (camionnette choisie dans `lectures.lieux()`) pour qui gère le magasin. Lignes attendues d'un chantier : la route existante que lit `features/installations/ecrans/MaterielChantiers.jsx` et la nomenclature ; camionnette = `lieux[].equipe`. « Prêt » se garde sur le
téléphone si on ferme (brouillon par compte et chantier). Le doré n'envoie que les lignes prêtes. Scanner : `features/pwa/BarcodeScanner`, `stockApi.resolveCode`. 409 `depassement` : la phrase, puis « Charger quand même ». `{ etat: 'garde' }` : « Gardé sur le téléphone ». Rendre : bon ou abîmé par ligne ; retour d'un
technicien « à vérifier », dit après l'envoi.

## mouvements (5207) — planche Mouvements
`ecrans/Mouvements.jsx` (+ `ecrans/mouvements/`), `84-mouvements-l5.css`, adresse `/stock/mouvements` au bureau. Plan A2-ecrans-mouvements.md ; journal_stock.json, gestes_stock.json, sortie_pour_un_chantier.json. Journal `lectures.journal` (filtres servis : genre, date, chantier, personne, article), groupé par jour, suite en
descendant ; paires annulées reliées ; « Annuler » = `adresses.annulerGeste` / `annulerMouvement` selon `cle`. Panneau de droite Charger / Sortir / Rendre / Recevoir (Recevoir -> `/stock/recevoir`) et « Déclarer une casse » (route existante `stockApi.rebuterProduit`), ouvert par `?geste=`. Lignes attendues d'un chantier : même source
que `MaterielChantiers.jsx`. « Voir par article ou par mois » -> `/stock/mouvements/detail`. Exporter = route existante, droit `stock_export`. 409 `depassement` : phrases, puis « Charger quand même ». Ancien paramètre `?produit=<id>` : filtre l'article ; `?nouveau=1` : ouvre Sortir.

## achats (5208) — planche Achats
`ecrans/Achats.jsx` (+ `ecrans/achats/`), `81-achats-l5.css`, adresse `/stock/achats`. Plan A2-ecrans-achats.md, section Achats ; aujourdhui_stock.json (`a_commander`), envoi_fournisseur.json, routes existantes des bons (`stockApi`). Montants : seulement avec `prix_achat_voir`, « visible par vous seulement ». Relire et envoyer : crée le bon
(brouillon), puis courriel (route existante) ou WhatsApp (`marquer: false`, puis « L'avez-vous envoyé ? » et `adresses.confirmerEnvoi`) ; jamais « envoyée » si rien n'est parti. Relancer, Recevoir -> recevoir?commande. `?commande=<id>` choisit la commande ; `?article&quantite` ajoute la ligne. La gestion complète d'un bon
(réviser, annuler, PDF, modèles) reste ouverte vers `/stock/bons-commande-fournisseur?ref=<référence>`. Une réclamation, « Pas cette fois », date de relance : seulement si servis, sinon omis et signalés.

## reception (5209) — planches Reception et TelReception
`ecrans/Reception.jsx`, `ecrans/RecevoirTelephone.jsx` (+ `ecrans/reception/` : logique commune), `82-…`, `83-…-l5.css`, adresse `/stock/recevoir`. Plan A2-ecrans-achats.md ; envoi_fournisseur.json (`reception_confirmer`), routes existantes des réceptions (`stockApi`, `pages/stock/ReceptionsFournisseur.jsx`, `features/stock/procurement.js`).
Sans `?commande` : liste des livraisons attendues. RIEN de prérempli, « Tout est arrivé comme commandé » remplit ; « Abîmé + 1 » baisse « En bon état » ; trop reçu dit, jamais réduit en silence. Abîmés, photos, « que fait-on » ne sont pas encore servis (ASTK291, lot 2) : l'abîmé n'entre PAS en stock, le nombre va dans la note de la réception et l'écran dit
que le reste attend ; signale-le. Brouillon : le serveur le garde (réception `brouillon`), reprise possible. Numéros de série comme l'écran d'avant. Aucun prix. TelReception par `useEnvois`.

## inventaire (5210) — planches Inventaire et TelComptage
`ecrans/Inventaire.jsx`, `ecrans/CompterTelephone.jsx` (+ `ecrans/comptage/`), `87-…`, `88-…-l5.css`, adresse `/stock/inventaire`. Plan A2-ecrans-inventaire.md ; lieux_stock.json, comptage_par_lieu.json. L'attendu est caché avant la saisie, montré après ; raison obligatoire par écart, aucune cochée d'avance ; « Appliquer les N écarts » éteint tant qu'il en
manque une, montré seulement à qui a le droit ; ce qui n'est pas compté ne change pas ; un comptage n'écrase pas celui d'un autre en silence. Commencer un comptage : lieu, puis tout ou une allée si servi. `?comptage=<id>`. TelComptage par `useEnvois`, « Garder 8 et continuer ».

## numero (5211) — planches Numero et TelNumero
`ecrans/Numero.jsx`, `ecrans/NumeroTelephone.jsx` (+ `ecrans/numero/`), `89-…`, `90-…-l5.css`, adresse `/stock/numero?n=`. Plan A2-ecrans-produits.md, sections Numero et TelNumero. La frise du serveur (ASTK294) n'est pas écrite : lis les routes EXISTANTES (`api/installationsApi.js`, `api/stockApi.js`, `pages/stock/TracabiliteLotSerie.jsx` : tracer, série, appareil installé) et ne montre que
les étapes réellement servies ; structure de la planche gardée, chaque étape absente est omise. « Signaler une panne au fabricant », « Prendre celui-ci » : seulement si une route existante le fait pour ce compte ; sinon le doré devient le geste vrai le plus utile, et tu le dis. Numéro inconnu, plusieurs réponses, numéro partiel : dits en clair.

## demarrage (5212) — planche Demarrage
`ecrans/Demarrage.jsx` (+ `ecrans/demarrage/`), `91-demarrage-l5.css`, adresse `/stock/demarrage`. Plan A2-ecrans-inventaire.md (section Démarrage). L'avancement et l'annulation d'import (ASTK297) ne sont pas écrits : branche l'import EXISTANT (`components/ExcelImport.jsx`, cible `products`, et ses routes d'aperçu puis d'écriture) dans la forme de la planche ; avancement =
`aujourdhui().comptage_initial` ; ce qui n'est pas servi est omis et signalé. Rien ne s'écrit avant le doré « Écrire les N articles prêts ».

## envois — la file du téléphone (K13), pas de planche
Rendre réel `commun/useEnvois.js` SANS changer son interface (`envoyer({titre, methode, url, corps, cle})` -> `{etat:'envoye',donnees}` ou `{etat:'garde'}` ; un refus 4xx est levé tel quel ; `{ aEnvoyer, sansReseau, refuses }`), plus `rejouer()` et `abandonner(cle)`. File persistante sur le moteur existant `lib/offlineOutbox.js` (classe `Outbox`,
magasins de `lib/offlineStore.js`), expéditeur propre au stock : gestes rejoués UN PAR UN dans l'ordre, chacun par sa route avec sa clé d'origine (`commun/api.js::ecrire`). Étudie `getModuleOutbox('stock')` et `setModuleSender` : magasin séparé si le point de synchro commun ne sait pas envoyer ces routes ; aucun appelant existant cassé ; purge à la
déconnexion selon la règle existante ; séparé par compte. Un état partagé (useSyncExternalStore). Reprise : `online`, retour au premier plan, ouverture, délai croissant. Réseau ou 5xx : gardé ; 401 : gardé ; 4xx au rejeu : dans `refuses` avec sa phrase, jamais effacé en silence. Jamais deux envois simultanés du même geste (deux onglets).
`commun/Pieces.jsx::EtatEnvoi` : liste des refusés (titre, raison, « Réessayer », « Abandonner » avec confirmation), CSS dans 75. Tests : sans réseau, reprise, ordre, refus au rejeu, clé inchangée, second montage après fermeture. Pas de vite.
