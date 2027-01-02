# Critique de sécurité finale, PR 5 (`l5-pp/pr5-lots`)

- Code jugé : `C:\dev\taqinor-os\.claude\worktrees\l5pp-pr5`, tête `969b76c9d0`, arbre propre.
- Étendue : `git diff origin/l5-pp/pr4-lots...HEAD` (697 fichiers, +19539/-3720).
- Méthode : lecture du code réel. Aucun test de base de données n'a tourné (impossible sur ce PC) : « ok » veut dire « code et test lus », sauf mention « exécuté ».
- Verdict : **fusion possible**. Aucun défaut BLOQUANT établi.

## 1. Corrections des relevés précédents

| Relevé | Verdict | Preuve |
|---|---|---|
| C1 | non-fait | `apps/roles/serializers.py::validate_permissions`. Le code passe-outre est gardé (`passe_outre.octroi_refuse`) et le dernier Directeur aussi (`_garder_un_directeur`, 409 `dernier_directeur`). Un Administrateur peut toujours retirer, par PATCH, toutes les AUTRES permissions du rôle « Directeur ». Dans l'étendue, `apps/roles` ne change que `selectors.py` (+5/-3). Question au fondateur. |
| C2 | ok | `authentication/admin.py::CompteChangeForm`. `tests_asec2_rang_cible.py::test_l_administration_django_garde_le_dernier_directeur` passe par le vrai formulaire d'administration, 5 façons de sortir. Non exécuté. |
| D1 | ok | `_livrer_differee` relit `peut_se_connecter`. Tests : `apps/notifications/tests_signals.py`, `authentication/tests_matrice_acces.py::PeutSeConnecterTests`. Non exécutés. |
| D2 | ok | `gabarit.au_format` **exécuté** sur le tableau de `securite-3.md` : numéros de série, « N° », lots, adresses web et montants intacts. |
| F3 | ok | `role_change_pour_externe` ; tests `tests_portail_connexion.py` (vers 233-245) et `tests_role_tier.py::test_aucun_geste_ne_laisse_un_compte_sans_role`. Non exécutés. |

Total : 4 ok, 1 non-fait.

## 2. BLOQUANT

Aucun.

## 3. À CORRIGER APRÈS

### A. Huit commits de correction écrits sur les branches sources ne sont pas dans la PR

`git rev-list HEAD..origin/<branche>` : `claude/epic-allen-p6ql1d` 5, `l5-pp/taches-lot1` 3 (et 2 sur `claude/exciting-rubin-yvd6un`, 2 sur `l5-pp/parametres-lot1`, habillage seulement).

Les défauts ci-dessous sont donc encore dans le code jugé. Pour la GED, les fonctions citées ont été comparées à `origin/l5-pp/pr4-lots` : texte identique, donc **antérieures à cette PR, pas des régressions**. Seule exception : `public_signataire`, modifiée dans l'étendue, mais sans contrôle de la corbeille ni avant ni après.

| Défaut présent | Où (tête jugée) | Scénario | Correctif écrit |
|---|---|---|---|
| A1. La copie caviardée d'un document du coffre sort du coffre | `apps/ged/services.py:6306::caviarder_document` : `create_document(...)` sans `coffre=` | Une personne du coffre caviarde une pièce : la copie se lit par quiconque ouvre le dossier. Même perte des fiches liées et des limites de lecture pour `scinder_pdf` (5372) et `fusionner_pdf` (5433) | `5a7b1b4c18` |
| A2. Un document à la corbeille s'ouvre et se signe encore par son lien public | `services.py:3256::resolve_signature_publique`, `views.py:5113::public_signataire`, `views.py:5258::_demande_lisible_par_jeton` ; `signature_terminee.py` ne connaît pas la corbeille | On jette un contrat erroné, le client garde le lien et le signe. Les relances continuent (`relancer_signataires_dus`, 4081) | `675817e896` |
| A3. Des listes et des corps de requête GED ignorent les limites de lecture, dans la même société | `selectors.py:1517::tableau_bord_signatures`, `1586::destinataires_depuis_clients`, `429::documents_corbeille` ; `services.py:5682::operation_lot` (« deplacer » filtre le dossier cible par société, sans contrôler le droit d'y écrire) | Un employé voit le nom d'un document fermé et ses signataires, ou dépose dans un dossier en lecture seule | `33cd486636` |
| A4. Un ZIP importé est décompressé en entier en mémoire | `services.py:1448::_zip_entries` (`zf.read` sans limite) | Un compte interne envoie un petit ZIP très compressé et épuise la mémoire du serveur | `da1c66932c` |
| A5. Étiquettes et suivis d'une fiche fermée lisibles et retirables | `apps/records/views.py` | Lu dans le commit de correction seulement | `6b69a84c9b` |
| A6. Tâches : une autre personne reconnectée sur le même écran voit les tâches de la première | `CoquilleTaches.jsx`, `captureQueue.js` : `brancherChangementDeCompte` absent de la tête | Téléphone partagé, séance expirée, reconnexion sur place | `241ee07890` |
| A7. Tâches : « demain » écrit sans réseau est lu au jour du renvoi | file hors ligne, `apps/taches/serializers/saisie.py` | Écrit lundi, renvoyé mercredi : la tâche tombe jeudi au lieu de mardi | `27b3b66d0c` |
| A8. Tâches : un rappel peut partir par e-mail si le réglage du rôle le permet ; restaurer une tâche dont l'activité en a une autre échoue | `apps/taches/balayage.py:236` et `:473`, aucun `skip_email` dans l'application | Lu dans les commits de correction | `241ee07890`, `5cabeab90e` |

Geste : plier ces huit commits, dans cette PR ou juste après. A1 et A2 d'abord. Ces commits eux-mêmes ont été lus, pas critiqués comme une PR.

### B. Logo absent des PDF de calepinage quand il vient d'une adresse web (régression, cas rare)

- `core/pdf.py:60-62::_page` ne charge plus que les ressources `data:`.
- `apps/calepinage/services/documents/gabarit_document.py:94` accepte encore `https://` et `http://`, et imprime `<img src="https://…">` (lignes 291 et 537) quand le devis n'a pas de logo.
- Une société dont le seul logo est `TenantTheme.logo_url` en `https` reçoit un document sans logo. Aucun chiffre touché.
- Correctif : convertir le logo en `data:` en amont, ou ne plus accepter une adresse web à cet endroit.
- Établi par lecture : WeasyPrint n'est pas installé ici.

### C. C1 (voir section 1)

Décision du fondateur : un Administrateur peut-il amoindrir le rôle « Directeur » ?

## 4. NOTES

- `apps/portail/demande_dossier.py:50` : la demande est confiée à l'auteur si `is_active`, et non selon `peut_se_connecter` : elle peut aller à une personne dont l'accès est terminé.
- `apps/portail/views.py:193-195::ouvrir_acces` : `isdigit()` accepte « ² », que `int()` refuse : erreur 500 pour un administrateur, sans fuite.
- `authentication/views_journal_compte.py` : aucun contrôle de rang pour lire l'historique d'un compte ; la société est bien filtrée et le droit `journal_activite_voir` exigé.
- `apps/roles/admin.py::RoleAdmin` : un superutilisateur modifie les permissions d'un rôle sans garde (antérieur).

## 5. Assemblage des six branches

- Fusions rejouées (`remerge-diff`) : un seul conflit de produit, `frontend/src/pages/parametres/NotificationsAdminSection.jsx`, bien résolu. Les autres portent sur la documentation.
- Une seule migration : `apps/notifications/migrations/0095_notif_cloche_idx.py` (index partiel, `CONCURRENTLY`, `atomic = False`).
- `pyflakes` **exécuté** sur les fichiers Python changés : rien. Aucun test serveur supprimé, aucun `skip` ajouté.
- `.github/workflows/ci.yml` : ajoute seulement `lien-client.spec.js` et `taches-telephone.spec.js`.

## 6. Lu sans défaut trouvé

- Portail : `client.html`, `AppliClient`, `HorsDuClient` (pas de boucle), nginx, Vite, `visite_du_devis`, aucune injection HTML dans les lignes ajoutées.
- Comptes : `session-bridge.js`, `Login`, `MotDePasseOublie`, `NouveauMotDePasse`, `DonnerRole`, `EditeurRole`, `HistoriqueCompte` ; export CSV neutralisé (`EcrivainCsvNeutralise`) ; `authentication/views_acces.py::QuiOuvreView` passe par `admins_actifs_qs` de la société.
- Notifications : ouverture suivie, suivi des envois (les états du serveur sont tous connus de l'écran).
- GED : recherche, `liste_documents` (part toujours de `documents_visible_to_user`, `search_documents` ou `documents_corbeille`), verrou de signature, pièces attendues.
- Tâches : file hors ligne, fiche, agenda (en partie). Paramètres : bornes de tarif, journal.

## 7. Non couvert

- Aucun test de base de données, aucun parcours navigateur, aucun rendu PDF.
- La plus grande partie de `frontend/src/pages/parametres` (diff de 551 Ko), `PublicSignaturePage`, `pages/taches/Agenda.jsx` en entier, `clocheVues.js`, le CSS, la plupart des tests d'écran.

## 8. OPTIONNEL (hors verdict)

- Signature : e-mail et PDF produits pendant le verrou de la ligne.
- `_certificat_html` : `geoloc` non échappé ; origine de la valeur non vérifiée.
- `apps/taches/serializers/formes.py::get_recurrente` : requête par ligne possible.
- `SuiviEnvois.jsx` : changer de filtre pendant « Voir les précédentes » peut mêler deux listes à l'écran.
- Jetons `/dossier/` dans le journal d'erreurs nginx (antérieur).

**Verdict : fusion possible.**
