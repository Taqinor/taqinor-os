# Captures « avant » du module Chantiers (L5)

Sans serveur réel : `capture.mjs` intercepte toutes les requêtes `/api/*` (Playwright `page.route`) et sert des
données d'exemple TAQINOR (12 chantiers de « Villa Bennani — Casablanca » 6,5 kWc à « Minoterie Doukkala » 250 kWc,
interventions, 4 techniciens, demandes d'achat, besoin matériel). Utilisateur simulé : Directeur, toutes les permissions.
Les fonctions de réponse sont écrites d'après `installationsApi.js`, les contrats `installations/contract_samples/` et les composants ;
les champs non lus par les écrans sont approximatifs.

## Relancer
```
cd frontend && npm ci && npx vite --port 5199 --host 127.0.0.1 &
node docs/audits/l5-chantiers/captures/capture.mjs          # ONLY=ma-journee,parc pour un sous-ensemble ; PREFIX=apres pour l'après
```
(Playwright global requis ; BASE=http://127.0.0.1:5199 par défaut.) Le script journalise les erreurs console et la liste des routes servies vides.

## Bureau 1440 × 900
- `avant-chantiers-liste-bureau.png` : titre + compteur, bascule Liste/Kanban/Calendrier, 5 filtres déroulants + « Art. 33 » + « Mes chantiers », 3 sous-onglets Avec/Sans/Annulés, une rangée de pastilles par statut. Puis un seul onglet « Entonnoir », « Colonnes 7/7 », « Exporter » et un tableau de 7 colonnes. Très dense avant la première ligne (~ 300 px de filtres) ; la pastille « 2pose(s)à venir » est collée (espaces manquants). Le menu latéral compte 12 entrées Chantiers.
- `avant-chantiers-kanban-bureau.png` : colonnes par statut (Signé, Matériel commandé, Planifié, En cours…), cartes avec ville, kWc, date, barre de progression ; chaque carte porte un menu déroulant de statut (lourd, répétitif). Les colonnes débordent à droite (défilement horizontal), ligne « Charge ≤ 14 j » par technicien.
- `avant-chantier-fiche-bureau.png` (+ `-pleine`, identique : la fiche est un tiroir, pas une page ; il n'existe pas de route `/chantiers/<id>`, le lien est `/chantiers?id=<id>`) : bandeau « Prochaine action », 7 onglets (Aperçu, Jalons & gates, Matériel & BC, Photos, Interventions, Documents & historique, Contrats), cartes « Prêt à poser ? » (4 pastilles), « Liens » (3 pastilles + 3 boutons), puis un formulaire de champs. Titre rogné en haut du tiroir, pied collant Annuler / Fermer / Mettre à jour ; le rouge « Annuler le chantier » est le bouton le plus visible.
- `avant-planification-bureau.png` : onglets Calendrier techniciens / Ma tournée / Plan de charge / Camionnettes / Outils chantier ; bascule Jour/Semaine, date au format US du navigateur (12/19/2026), grille une colonne par technicien avec axe des heures, bloc « sans créneau » et blocs blancs. Axe étroit, texte des blocs tronqué (« CHT-202612-0104 —… »), aucune couleur par statut.
- `avant-interventions-bureau.png` : kanban 6 colonnes (À préparer, Prête, En route, Sur site…) ; cartes avec badge de statut en clés brutes minuscules (« planifiee », « en_cours »), un Select technicien par carte qui affiche le LOGIN (hamza.idrissi) ; bascule Liste/Kanban, filtres statut/type, « Plein soleil ».
- `avant-intervention-fiche-bureau.png` : tiroir de droite, 5+ onglets (Détail, Préparation, Trajet, Sécurité, Fiche, Ph… rogné) ; champs en colonne, Historique vide, zone de note ; très peu de hiérarchie.
- `avant-approvisionnement-bureau.png` : titre + 6 onglets (Seuils BCF…) ; ici état vide « Aucun seuil configuré » (mock sans seuils) ; page aride réservée aux responsables.
- `avant-demandes-achat-bureau.png` : tableau 7 colonnes (Référence, Objet, Chantier, Statut en pastille, Priorité vide car non servie, Montant, Besoin le), bouton or « Nouvelle demande », recherche, Colonnes, Exporter. Le plus propre des écrans ; pas de vue par statut ni de cartes.
- `avant-parc-bureau.png` : « Parc installé 12 », Liste/Carte, 6 filtres + 2 lignes de pastilles de répartition, onglet « Récents », tableau 9 colonnes (Année, Garantie vides faute de données d'exemple). Les titres « Parc installé » et « 12 système(s) installé(s) » se répètent.

## Téléphone 390 × 844
- `avant-ma-journee-telephone.png` : en-tête avec hamburger, « Ma journée » + date, bannière de visite guidée (1/3), carte « À faire aujourd'hui » vide, grande carte Leaflet (~ 200 px) avant la 1re intervention qui n'apparaît qu'en bas, bouton or flottant « Photo rapide » qui masque la fin de la carte ; barre d'onglets basse (Apps, Ma journée, Chantiers, Demandes d'…, Plus).
- `avant-intervention-fiche-telephone.png` : feuille du bas plein écran, onglets défilants rognés (« Fich »), champs empilés, bouton d'ajout de note sous le pli.
- `avant-chantiers-liste-telephone.png` : titre, export, bascule, recherche, 4 filtres empilés, 3 sous-onglets, 7 pastilles sur 4 lignes : la liste elle-même n'apparaît pas dans les 844 px (les filtres prennent tout l'écran) ; zone de liste dans un cadre qui défile à part.
- `avant-chantier-fiche-telephone.png` (+ `-pleine`) : tiroir plein écran, bandeau « Prochaine action », onglets rognés (« Matérie »), cartes ; pied avec 3 boutons empilés (Mettre à jour, Fermer, Annuler le chantier) qui mangent ~ 200 px de l'écran.

## Non rendu / réserves
- Rien de « non rendu » : les 13 écrans demandés s'affichent, chacun relu à l'image ; la dernière passe n'a pas été relue ligne à ligne pour les erreurs console (la passe précédente n'en montrait plus après correction de Planification). La fiche d'intervention terrain n'a pas de route propre : c'est le tiroir de `/interventions?id=<id>` (et « Ma journée » dépile ses cartes dans la page).
- Les captures « pleine page » des fiches sont identiques aux captures normales (tiroir à défilement interne).
- Les onglets internes de la fiche (Matériel & BC, Photos, Jalons…) et le calendrier/kanban mobile ne sont pas capturés séparément ; l'onglet « Calendrier » de `/chantiers` non plus.
- Données fictives : les champs Garantie/Année du parc, la Priorité des demandes d'achat et l'historique sont vides parce que le mock ne les sert pas, pas parce que l'écran les cache. La carte de « Ma journée » utilise les vraies tuiles OpenStreetMap (réseau requis, sinon fond gris).
- Routes servies vides (liste dans la sortie du script) : paramètres, notifications, SAV, dossiers réglementaires, catalogue d'achat, relances.
