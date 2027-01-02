# Réponse à Documents : la page de signature par l'entrée légère des clients (02/01/2027)

**Prêt, essayé, pas encore allumé.** La page charge 19 fichiers de code au lieu de 122 (compte de la revue), 221 Ko au lieu de 448 avec l'entrée légère seule. Il manque trois lignes d'import dans des fichiers de Documents ; sans elles, le plafond de 250 Ko par lien client (`check_bundle_budget.mjs`) est rouge. Aucune demande écrite de Documents n'a été trouvée dans la branche : réponse faite sur le message du bureau de la campagne.

Tout est dans `documents-page-signature-legere.patch` (même dossier). À appliquer d'un bloc, depuis la racine : `git apply docs/audits/l5-parametres-portail/lots/rapports/documents-page-signature-legere.patch`.

## Adresses
- `/ged/signature/<jeton>` et `/ged/signataire/<jeton>` : `client.html`. Un lien abîmé (segment en trop) y lit « Ce lien est incomplet ».
- `/ged/partage/…`, `/ged/depot/…` et les écrans du bureau (`/ged`, `/ged/signatures`) : inchangés, `index.html`.

## Fichiers de Documents (à accepter par Documents)
| Fichier | Changement |
|---|---|
| `frontend/src/pages/ged/PublicSignaturePage.jsx` | `Button` pris dans `ui/Button` et non `ui` ; `errMessage` dans `features/ged/messageErreur.js` |
| `frontend/src/pages/ged/PagePublique.jsx` | `Button` pris dans `ui/Button` |
| `frontend/src/features/ged/messageErreur.js` (neuf), `advanced/shared.js` | `errMessage` déplacée telle quelle ; `shared.js` la réexporte, aucun autre écran ne change |

Cause du poids : `advanced/shared.js` tire `ui/module`, donc les graphiques et les tableaux du bureau.

## Fichiers du portail (dans le même patch)
- `frontend/nginx.conf` : `^/(dossier|suivi|e|payer|acte|pre-visite|rdv|ged/(signature|signataire))/[^/]|^/portail/invitation/accepter/?$`
- `features/lien/entree/` (`adresses.js`, `AppliClient.jsx`, `client.css`, test), deux icônes dans `frontend/vite.config.js`, `scripts/tests/test_nginx_cache_control.py`.

## Preuves, patch appliqué
Entrée des liens 18 tests, essai nginx, eslint : verts ; `pages/ged` et `features/ged` : verts ; plafond : vert (221 Ko). Vrai nginx 1.24 et `vite preview` : page affichée, même compte de fichiers. **Pas rejoué** : une signature complète avec un vrai jeton par l'entrée légère.
