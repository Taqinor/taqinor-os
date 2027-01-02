# Documents : seconde relecture, pages en arabe, tests d'outillage (02/01/2027)

Une relecture du module par un agent neuf, sans le contexte de la construction, puis la correction de ce qui était réel.
Ce fichier dit ce qui a été resserré, sans détailler les cas : le dépôt est public.

## Ce qui a été resserré

| Repère | Règle tenue maintenant partout |
|---|---|
| DR-7 | Le PDF d'un modèle écrit par un utilisateur ne charge que les images incluses dans le document. Remplace DR-1, qui posait la règle dans `core/pdf.py` pour tous les PDF de l'ERP et a été retiré : voir `demande-core-pdf-ressources.md`. |
| DR-2 | Un document, une version ou un dossier que la personne ne lit pas reçoit, dans tout corps de requête de la GED, la même réponse qu'un numéro inventé. |
| DR-2 | Un dossier en lecture seule ne se renomme, ne se déplace, ne se supprime pas et ne reçoit rien, par aucun des dépôts. |
| DR-2 | Les listes de suivi (échéances de conservation, tableau des signatures, journal d'accès, demandes de document, règles de dossier, lots d'envoi, corbeille) ne nomment que ce que la personne lit. |
| DR-2 | Un envoi en masse ne vise que les clients que la personne ouvre, avec le droit de voir leurs coordonnées. |
| DR-3 | Un document à la corbeille ne s'ouvre plus et ne se signe plus par un lien ; ses relances s'arrêtent. Restauré, son lien revit. |
| DR-4 | Une copie (segments, fusion, caviardage) garde le coffre, les fiches reliées et les limites de lecture de l'original. |
| DR-5 | Un ZIP importé est lu fichier par fichier (10 Mo chacun, 500 Mo en tout) ; une photo trop grande est refusée par un message ; les noms rangés dans un ZIP téléchargé sont nettoyés. |
| DR-6 | Étiquettes et suivis d'une fiche fermée ne se lisent ni ne se retirent ; chacun garde ses propres suivis. |

Tests : `apps/ged/tests/test_limites_de_lecture.py`, `apps/ged/tests/test_html_sans_ressource.py`.

## Relu sans rien trouver

Autre société (36 listes) ; compte portail (refusé sur toutes les routes du module) ; gestes de gouvernance ; coffres ;
liens de partage d'un document à la corbeille ; affichage dans le navigateur ; type d'un fichier jugé sur ses octets ;
suppression définitive ; noms très longs, vides ou avec signes invisibles. La photo HEIC est convertie dans le
navigateur ; le serveur la refuse, aucun programme extérieur n'est lancé.

## Laissé en note

- Un lien de partage continue d'ouvrir un document rangé ensuite dans un coffre.
- Effacer un client (loi 09-08) ne coupe pas les liens de documents qui lui avaient été envoyés ; ils finissent à leur
  date (30 jours par défaut). À couper tout de suite ? Question pour le fondateur.
- Deux dépôts simultanés sur un même lien peuvent dépasser le quota d'un fichier.

## Pages publiques en arabe, téléphone de 390 px

Onze états relus : signature (seul, à plusieurs, en attente de son tour, déjà signée, refusée, expirée, annulée),
partage, partage avec mot de passe, dépôt, lien inconnu. Aucun débordement ; dates en arabe, chiffres occidentaux, noms de
fichiers et de personnes isolés du sens de lecture. Corrigé (AR-1) : « 53-05 » s'affichait à l'envers, les refus du serveur
restaient en français, un fichier vide partait, le bouton de langue était trop petit. Les nouvelles phrases arabes restent à
relire par une personne qui le parle.

## Les trois tests serveur rouges « sans nos changements »

Aucun n'est un défaut du produit : rien à router.

| Test | Première ligne en échec | Cause |
|---|---|---|
| `core.tests.test_parquer_app.ParquerAppTests.test_coquille_complete` | `test_parquer_app.py:227` `FileNotFoundError … 0003_solmvp_coquille.py` | réglage de test local sans migrations ; vert avec les réglages du projet |
| `core.tests.test_parquer_app.ParquerAppTests.test_relance_est_un_noop` | `test_parquer_app.py:276`, même erreur | même cause |
| `core.tests.test_startapp_erp.StartAppErpTest.test_generation_dans_tmp_produit_fichiers_valides` | `test_startapp_erp.py:119` `"name = 'apps.demo'" not found` | Django passe les fichiers créés à l'outil `black` s'il est installé sur la machine, qui change les guillemets ; vert sans lui |

## Recherche

Trouvés maintenant : une référence tapée sans tirets, un numéro de téléphone sous toutes ses écritures (par la fiche du
client, droit de voir les coordonnées exigé). Le reste du tableau n'a pas changé.

**Question, faute de frappe d'une lettre.** Possible sans nouvelle dépendance (l'extension `pg_trgm` est déjà dans la base),
20 ms de plus sur 4 700 noms. « maintenence » et « benani » trouvent leurs documents ; un mot court (« lidec ») non.
Recommandation : ne chercher les mots voisins que si la recherche exacte ne trouve rien, et le dire à l'écran.
