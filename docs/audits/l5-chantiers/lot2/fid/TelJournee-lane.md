# TelJournee — lane fid-journee (Chantiers lot 2)

Référence : `maquettes/TelJournee.dc.html` + `captures/TelJournee.png`.
Écarts nommés : `lot1/verdicts/TelJournee-T2.md` et `TelJournee.md`.
Commit de code : `65276bbf81`. Aucun chiffre inventé : ce que le serveur ne sert pas
est omis ou dit « à renseigner ».

| Écart nommé | Ce qui a changé (`fichier::symbole`) | Ce qui reste ouvert, et pourquoi |
|---|---|---|
| #8 « Appeler le contact sur site » au lieu de « Appeler le client » | `MaJourneePage.jsx::ChantierEnCours` (libellé et aria-label « Appeler le client, {nom} ») | — |
| #7 « 60 Panneau 550 Wc, 4 Rail de fixation » (pluriel) | `MaJourneePage.jsx::quantiteMateriel` + `Ensuite` | Accord limité aux noms de matériel courants (`NOMS_MATERIEL`) ; une désignation inconnue reste telle que servie. |
| #5 « Fin de journée » en bouton sur téléphone (absent de la maquette) | `MaJourneePage.jsx` (bouton rendu seulement hors téléphone) ; `BarreJournee.jsx::BarreJournee` prop `actions` en tête de « Plus » | Toujours joignable sur téléphone (ACHT1341), un geste de plus. |
| D « Aucun arrêt géolocalisé » alors que le site a des coordonnées | `MaJourneePage.jsx::arretsCarte` (repli `site_lat`/`site_lng` → `gps_lat`/`gps_lng`) | — |
| Carte « Maintenant » : check-list du chantier au lieu de celle du jour | `MaJourneePage.jsx::ChantierEnCours` (`bilan_du_jour.checklist_jour`, libellé « Check-list du jour », sinon « du chantier ») | — |
| Hiérarchie des valeurs (nombre gras, unité petite ; « points restants » en or) | `MaJourneePage.jsx::ChantierEnCours` (`val`) ; `67-ma-journee.css::.ch-journee__valeur/.ch-journee__unite` | — |
| Barre d'onglets : pictos et pastille navy de la maquette | `BarreJournee.jsx::BarreJournee` (Sun, SquareKanban, pastille) ; `67-ma-journee.css::.ch-barre__pastille` | « Mes chantiers » absent pour le technicien : `/chantiers` n'est pas dans ses écrans (`useActiveApp().items`), on ne crée pas d'onglet vers une page interdite. |
| #6 Puce GPS à 11 px | `67-ma-journee.css::.ch-journee__gps` (13 px, « Pourquoi ? » cible 48 px) | Le composant `GpsTrackingToggle` garde sa classe `text-[11px]` ; corriger à la source est hors de mes fichiers. |
| B Saisie des séries : champs bas, texte 12 px, sélecteur de fichier brut | `67-ma-journee.css::.ch-journee__series` (48 px, 16 px, `::file-selector-button`) | Le texte natif « Choose File » suit la langue du navigateur ; le vrai correctif (bouton maison) est dans `InterventionCapturePanels.jsx::SerialsPanel`, hors de mes fichiers. |
| #9 Bouton or qui masque la 3e ligne | `67-ma-journee.css` (rythme de la maquette : marges 14/16 px, écarts 10/6 px, lignes 52/48 px) | À re-mesurer sur capture 390×844 (pas de navigateur dans cette lane). |
| C bande beige / E barre du haut | déjà réglés par `dd05b7b8fc` (capture réelle du lot 1) | À re-mesurer. |
| « pose, jour 2 sur 4 » / « Usine Atlas, jour 3 » | omis | **Clé manquante** : `jour_chantier: {n, total}` par arrêt (et sur `demain`). |
| « Départ du dépôt à 07:30 » | omis | **Clé manquante** : `demain.heure_depart_depot`. |
| « Voir la liste » (préparation de demain) | omis | **Clé manquante** : destination de la liste de chargement (`demain.preparation_url` ou route dédiée). |
| « 3 à envoyer » vs « Tout est envoyé » | — | Différence de données de simulation, pas un écart d'écran. |

Contrôles : `npx vitest run src/pages/interventions/MaJournee src/features/installations/terrain`
→ 5 fichiers, 65 tests verts ; `npx eslint` sur les 3 fichiers JS → propre.
