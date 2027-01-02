# Demande à Portail : les liens de documents par l'entrée légère (C2)

> **Fait par Portail, 02/01/2027 (`d505cbe228`) : partage et dépôt sont branchés aussi.** Voir `reponse-documents-partage-depot-darija.md`.
>
> **Suite, même jour : signature et signataire sont branchées** (votre patch, appliqué ici avec votre branche). Restent à faire chez
> vous **partage et dépôt** : les lignes `partage`, `depot`, `SuiviEnvois.jsx` et l'icône `paperclip` ci-dessous.

Posée par Documents le 02/01/2027. Les quatre adresses `/ged/signature`, `/ged/signataire`, `/ged/partage` et `/ged/depot`
ouvrent encore toute l'application sur le téléphone du client (122 fichiers à la relecture en direct).

**Fait de mon côté.** Les trois pages n'importent plus que leurs propres pièces. Essayées avec les lignes ci-dessous, construites puis
ouvertes à 390 et 1440, avant de remettre vos fichiers comme ils étaient :

| Page | Avant mes allègements | Après | Plafond |
|---|---|---|---|
| signature, signataire | 448 Ko | 221 Ko | 250 Ko |
| partage | 448 Ko | 222 Ko | 250 Ko |
| dépôt | 450 Ko | 226 Ko | 250 Ko |

21 à 25 fichiers au lieu de 122, aucun du CRM, des ventes ni du stock. Mon test `frontend/src/pages/ged/poidsPagesPubliques.test.mjs`
construit chaque page et refuse qu'elle regrossisse ; votre `check_bundle_budget.mjs` les prendra dès qu'elles seront dans la liste.

**À faire chez vous** (rien n'est branché sans ces lignes) :

```diff
--- a/frontend/src/features/lien/entree/AppliClient.jsx
+++ b/frontend/src/features/lien/entree/AppliClient.jsx
+const Signature = lazy(() => import('../../../pages/ged/PublicSignaturePage'))
+const Signataire = () => <Signature mode="signataire" />
+
+  '/ged/signature/:token': Signature,
+  '/ged/signataire/:token': Signataire,
+  '/ged/partage/:token': lazy(() => import('../../../pages/ged/PublicPartagePage')),
+  '/ged/depot/:token': lazy(() => import('../../../pages/ged/PublicDepotPage')),
--- a/frontend/src/features/lien/entree/adresses.js
+++ b/frontend/src/features/lien/entree/adresses.js
+  '/ged/signature/:token': 'pages/ged/PublicSignaturePage.jsx',
+  '/ged/signataire/:token': 'pages/ged/PublicSignaturePage.jsx',
+  '/ged/partage/:token': 'pages/ged/PublicPartagePage.jsx',
+  '/ged/depot/:token': 'pages/ged/PublicDepotPage.jsx',
--- a/frontend/src/features/lien/entree/client.css
+++ b/frontend/src/features/lien/entree/client.css
+@source "../../../pages/ged/*.jsx";
+@source "../../ged/public/*.js";
+@source "../../../components/SuiviEnvois.jsx";
--- a/frontend/vite.config.js
+++ b/frontend/vite.config.js
+  ICONES_CLIENT : ajouter languages|message-square|paperclip à la liste des icônes
--- a/frontend/nginx.conf
-    location ~ "^/((dossier|suivi|e|payer|acte|pre-visite|rdv)/[^/]+|portail/invitation/accepter)/?$" {
+    location ~ "^/((dossier|suivi|e|payer|acte|pre-visite|rdv|ged/(signature|signataire|partage|depot))/[^/]+|portail/invitation/accepter)/?$" {
```

Votre `AppliClient.test.jsx` cite `/ged/partage/abc` parmi les écrans de l'équipe : ce n'en est pas un, prendre `/ged/liens` à la place.
La langue de ces pages se lit dans `?lang=ar` (les vôtres : `?langue=ar`) ; les deux restent éteintes jusqu'à leur relecture.
