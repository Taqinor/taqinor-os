# Paramètres : relecture adverse, fichier de données, rejeu au téléphone (02/01/2027)

Branche `l5-pp/parametres-lot1`, à jour de `origin/l5-pp/pr5-lots` (`core/pdf.py` identique). Aucune PR, aucune migration, aucune dépendance.

## 1. Le fichier de données entré par erreur

C'est `dump.rdb`, la copie du cache Redis local. De ma session, il est entré dans quatre commits, pas deux :

| Commit | Fichier | Contenu |
|---|---|---|
| 4d0f4c91f0 (TP-28) | `dump.rdb` | heure de démarrage, compteurs de connexions, adresse 127.0.0.1 |
| 089e681fd5 (TP-58) | `dump.rdb` | le même, plus un compteur d'envois d'essai |
| ce739142c1 (recherche) | `frontend/src/dump.rdb` | heure de démarrage, adresse 127.0.0.1 |
| 143c7b94d9 (lecture seule) | `frontend/src/dump.rdb` | le même, plus deux compteurs |

Retraits : ed09f4ce5d et fa04fcc4dd. Les deux premiers commits sont dans l'historique de `main` ; les deux autres dans celui de `l5-pp/pr5-lots`. Le dépôt est public.

`git log --all` trouve trois autres entrées, d'autres sessions : 8a16b9b97c (`l5-ventes/lot7-liste-devis`), 39ff0d0113 (notifications, aussi dans `pr5-lots`), c36679048f (deux branches `lot69`).

**Méthode.** Le format est compressé, un grep direct ne suffit pas. Les sept versions ont été rechargées dans un Redis isolé, les expirations repoussées pour ne rien perdre, chaque valeur décodée, le corps des tâches compris.

**Résultat, pour les sept.** Aucun nom, e-mail, téléphone, clé, mot de passe ni jeton de connexion. Les suites de chiffres qui ressemblent à un téléphone sont des morceaux d'identifiants de tâches. Les fichiers des autres sessions contiennent des numéros internes (lead, devis, société) de bases locales et des noms de tâches. Rien n'oblige à réécrire l'historique.

**À décider par le bureau.** `.gitignore` n'ignore pas `dump.rdb` sur cette base : la ligne existe seulement sur une branche `lot69` (822045c5dc). Cinq sessions sont tombées dans le même piège en dix jours ; l'ajouter à `main` le ferme.

## 2. Rejeu au téléphone (390 px), sans être administrateur

Captures : `captures-telephone-non-admin/`.

| Compte | Ce qui s'ouvre |
|---|---|
| Commercial responsable | « Équipe » en lecture : aucun bouton pour modifier, aucun compte client |
| Technicien responsable | « Équipe » en lecture, plus « + Équipe » pour les équipes de terrain |
| Commercial, Technicien | page « Cette page n'est pas ouverte à votre rôle », avec le nom du Directeur |

**Corrigé : un responsable technique ne pouvait choisir personne.** Il a le droit de créer une équipe de terrain, mais la liste venait du CRM, qui lui est fermé : chef et membres étaient vides. Elle vient maintenant des comptes de la société, sans les comptes du portail. Rejoué : équipe créée avec un membre (201), puis supprimée.

**Lecture seule, dix recherches** (RIB, logo, TVA, validité, commission, relance, remise maximum, ICE, jours fériés, horaires) : chacune ouvre la bonne section, le champ en vue, aucune saisie ouverte. Deux corrections :

- « commission », réservée à l'administrateur, ouvrait le haut de la page ; elle mène au bloc qui le dit.
- La phrase « Le bouton Enregistrer apparaît… » ne s'affiche plus à qui ne peut rien changer.

## 3. Relecture adverse

Un relecteur neuf (lecture seule) a joué les 208 routes des réglages, des automatisations et des notifications avec les cinq rôles, un compte portail, un anonyme et un compte sans société. Chaque constat ci-dessous vient d'une requête jouée. Les douze sont corrigés, chacun avec son test (`tests_relecture_adverse.py`, `tests_acces_par_role.py`).

| Gravité | La requête qui passait | Maintenant |
|---|---|---|
| Haute | `POST config-import/?mode=overwrite` avec le rôle du seul Directeur réduit à `crm_voir` : plus personne n'administrait la société | 400, rien d'écrit |
| Haute | `GET parametres/` par un compte sans société : RIB et banque de la société n° 1 ; `PATCH` par un administrateur sans société : son nom et son RIB réécrits | 409 sur toutes ces routes, tarifs et jours ouvrés compris |
| Haute | `POST rules/<id>/simuler/` sur une demande d'inscription : e-mail et téléphone d'une autre société | 409 : une fiche qui ne dit pas sa société n'est jamais lue |
| Haute | `PATCH approval-requests/<id>/` par celui qui décide : montant de 100 à 999 999, puis accord, sans trace | 403 ; seul le demandeur modifie, et le journal le dit |
| Haute | `PATCH approval-delegations/<id>/` par le remplaçant : délégation prolongée à 2036 | 403 ; seule la personne remplacée ou le Directeur |
| Moyenne | import d'une ligne que l'écran refuse : permissions inventées, règle mise en marche par `"false"`, une douzaine de corps en 500 | 400, mêmes contrôles que l'écran ; une règle réécrite garde une version à restaurer |
| Moyenne | `{client_nom:>300000000}` dans une règle : e-mail de 300 Mo, 3 Go de mémoire | message non envoyé, raison au journal |
| Moyenne | même chose dans un modèle d'e-mail : 500 | 400 sous le champ |
| Moyenne | sujet d'e-mail avec un retour à la ligne : enregistré, puis jamais parti, sans prévenir | part sur une seule ligne |
| Moyenne | logo PNG suivi de HTML, annoncé `text/html` : servi comme une page | type lu dans les octets |
| Moyenne | `GET parametres/` par un Commercial ou un Technicien : RIB, banque, CNSS, lien de la signature, règles de mot de passe | champs absents pour eux |
| Moyenne | 131 routes absentes du tableau des rôles, sans qu'aucun test le voie | toutes listées (`routes_hors_sections.json`) ; une route neuve non listée fait échouer le test |
| Basse | webhook public avec un caractère nul ou 100 000 crochets : 500 | 400 |

### Requête et réponse, avant et après

« Après » a été rejoué le 02/01/2027, requête par requête.

1. **Dernier Directeur.** Avant : `POST config-import/?mode=overwrite {"roles":[{"nom":"Patron","permissions":["crm_voir"]}]}` → 200, rôle réécrit. Après : même requête → 400 `roles[0].detail` « Ce rôle est celui des derniers Directeurs… », rien d'écrit.
2. **Compte sans société.** Avant : `GET parametres/` → 200 avec le RIB de la société n° 1 ; `PATCH parametres/update/ {"nom":"PIRATE","rib":"999"}` → 200. Après : les deux, et `document-templates/update/`, `tarification/update/`, `delete-logo/`, `delete-signature/`, `working-hours/1/` → 409 « Votre compte n'est rattaché à aucune société. »
3. **Simulation.** Avant : `POST automation/rules/<id>/simuler/ {"target_model":"adminops.demandeinscription","target_id":1}` → 200 avec l'e-mail d'une autre société. Après : même requête → 409 « Aucun enregistrement… dans cette société. »
4. **Approbations.** Avant : `PATCH approval-requests/<id>/ {"payload":{"montant":999999}}` par l'approbateur → 200, `DELETE` → 204 ; `PATCH approval-delegations/<id>/ {"date_fin":"2036-01-01"}` par le remplaçant → 200. Après : les trois → 403, et `DELETE` de la délégation par un autre responsable → 403.
5. **Import.** Avant : `POST config-import/` avec des permissions inventées → 200, règle `"enabled":"false"` → en marche, `"corps_fr":5` ou un nom de 999 signes → 500. Après : 400 sous le champ de la ligne ; une ligne sans nom lisible → 200, zéro créée.
6. **Règle démesurée.** Avant : `POST automation/rules/` avec `{client_nom:>300000000}` → 201, puis un e-mail de 300 Mo. Après : même requête → 409 « Mise en forme interdite… Écrivez {client_nom}. » ; une règle déjà enregistrée n'envoie pas et écrit la raison au journal.
7. **Modèle d'e-mail.** Avant : `PUT email-templates/bulk/` avec `{reference:>99999999999999}` → 500. Après : même requête, et l'aperçu → 400 sous le champ.
8. **Sujet sur deux lignes.** Avant : `PUT email-templates/bulk/` avec `"sujet":"Objet\nsuite"` → 200, e-mail jamais parti. Après : 200, sujet envoyé « Objet suite ».
9. **Logo déguisé.** Avant : `POST upload-logo/` d'un PNG suivi de HTML, annoncé `text/html` → 200, rangé en `text/html`. Après : 200, rangé en `image/png`, nom en `.png`.
10. **Profil.** Avant : `GET parametres/` par un Commercial ou un Technicien → 200 avec RIB, banque, CNSS, `signature_url`, règles de mot de passe. Après : 200 sans ces champs ; les responsables et le Directeur les lisent toujours.
11. **Tableau des rôles.** Avant : 131 des 208 routes absentes, test vert. Après : toutes listées ; une route neuve non listée → test rouge (`tests_acces_par_role.py`).
12. **Webhook public.** Avant : `{"event_id":"a\u0000b"}` ou 100 000 `[` → 500. Après : les deux → 400 « JSON invalide. »

Les 79 écritures qui manquaient au tableau avaient déjà les bons droits : réglages de la société au Directeur seul, gestes personnels à chacun.

**Ce qui a tenu :** réglages d'une autre société par leur numéro, secrets et jetons (ni en clair, ni au journal, ni dans une erreur), HTML et SVG, formules dans le glossaire Excel, adresses internes pour les notifications, auto-accord.

**La recherche de réglages** ne montre rien d'une famille cachée au rôle. Rejouée avec le Commercial responsable sur onze mots, dont « doublons », « objets personnalisés », « fiabilité », « plans de commission » et « journal des réglages » : soit aucun résultat, soit un réglage d'une famille qu'il lit. Le Commercial et le Technicien n'ont pas la page.

## Demandes aux autres propriétaires

| Propriétaire | Demande |
|---|---|
| Sécurité (`authentication/`) | `GET /users/` rend l'e-mail et les permissions de toute l'équipe aux deux responsables |
| Sécurité (`core/`) | un corps JSON de 100 000 crochets donne 500 sur les routes ordinaires : `RecursionError` à traiter dans l'analyseur commun |
| CRM | `crm/assignable-users/` propose encore le compte du portail client |
