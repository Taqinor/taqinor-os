# Critique du lot 93 avant sa PR

**PEUT FUSIONNER SAUF 2 corrections**, toutes deux sur la branche A : un mauvais lead appliqué au devis (constat 1) et
une garde de CI rouge (constat 2).

Objet lu : `origin/dev-lot92` `c756173c8f` contre A `origin/lot93/cloud-a-serveur` `c198ae544c` et
B `origin/lot93/cloud-b-ecran` `82ed627df2`. Les deux branches ont avancé pendant la revue ; ces ajouts sont lus aussi (A
contient B jusqu'à `564be2c6d8`, il lui manque les 5 derniers commits de B). Les deux constats sont présents à
l'identique dans `origin/dev-lot93` `b99f676cdc`. Un commit poussé après ces têtes n'est pas couvert.

## Constats à corriger avant la fusion

### 1. Le sélecteur de lead applique un lead que l'écran ne montre pas (branche A, régression d'usage)

- **Où** : `frontend/src/ui/Combobox.jsx:114-116` (Entrée) et `:119-125` (Tab), sur la liste `filtered` (`:74-80`) ;
  rendu exposé par `frontend/src/pages/ventes/generator/CarteLeadClient.jsx:54-65` (`gen-lead`) et
  `CarteEcheancier.jsx:74-77` (organisme financeur).
- **Scénario** : ouvrir le champ « Lead (point de départ) » ; les 20 premiers leads arrivent. Taper « Karim » puis
  Entrée (ou Tab) avant la réponse. L'attente vaut 200 ms de temporisation (`:69`) plus l'aller-retour au serveur.
- **Mauvais résultat** : pendant l'attente, `asyncOpts` contient encore la liste PRÉCÉDENTE et `cursor` vaut 0. L'écran
  affiche « Chargement… » et cache les lignes (`:182`, `:201`), mais Entrée appelle `pick(filtered[0])` : le premier lead
  de l'ancienne liste est appliqué par `applyLead`, avec son client, sa facture et sa taille. Le devis part sur un autre
  client que celui tapé. Même effet en rouvrant le champ puis Tab.
- **Pourquoi c'est une régression du lot** : ces lignes de `Combobox.jsx` existaient déjà, et `gen-client` les utilisait.
  Mais `gen-lead` était dans la base un `<Select>` sur des leads déjà chargés, sans état d'attente
  (`dev-lot92:CarteLeadClient.jsx`). Le lot l'expose à ce défaut au point de départ de chaque devis.
- **Correction** : dans `onKeyDown`, ne rien choisir tant que `loading` est vrai (Entrée ignorée, Tab laissé à la
  tabulation), avec un test « taper puis Entrée avant la réponse n'appelle pas `onChange` ».
- **Preuve** : lecture du code. Non rejoué dans un navigateur ni sous vitest (dépendances absentes du poste).

### 2. La garde « services appelés » est rouge (branche A)

- **Où** : `backend/django_core/apps/calepinage/services/jugement_simulation.py:140` (`tour_depuis`), fonction publique
  nouvelle du lot, appelée seulement dans son propre module (`:154`, `:172`).
- **Résultat** : `python scripts/check_services_appeles.py` rend le code 1, « 1 fonction(s) de service livree(s) SANS
  aucun appelant ». La garde est dans `scripts/ci_guards.py:347-348`, que la CI exécute : la PR serait rouge.
- **Correction** : la renommer `_tour_depuis` (définition, deux appels, tests éventuels). Ce n'est pas une erreur de
  produit ; aucun chiffre n'est en cause.
- **Preuve** : garde exécutée sur l'arbre de `af9f8a2c1d` ; le fichier est identique à la tête `c198ae544c` (même objet git).

## À trancher, antérieur au lot : deux pans de même nom, production fausse

Le rapport de A le signale lui-même (107,5 kWh avec deux noms distincts, 61,4 kWh avec le même nom ; chiffres de A, non
rejoués ici). Le code confirme la cause : `simulation.py:215-220::_plans_du_contexte` range chaque pan sous son nom.
`simulation.py` n'est pas modifié par le lot, donc ce n'est pas un motif de retenir cette PR. Mais c'est un chiffre faux
qu'un client peut lire : il faut une tâche, en commençant par compter en production les dossiers concernés.

## Verdict par point demandé

| # | Point | Verdict |
|---|---|---|
| 1 | G1, générateur de devis | 1 constat (ci-dessus) ; le reste ok |
| 2 | Règle n°4, chiffres du client | ok par lecture |
| 3 | W2, `libelle_champ_lead` | ok ; la prémisse « goldens CRM recapturés » est fausse |
| 4 | R2, `RecursionError` relevée | ok par lecture ; appelants de rendu non tracés |
| 5 | W0, mémoire gunicorn | ok par lecture ; gain non mesuré |
| 6 | N1 et P1, jugement des simulations | comportement ok ; constat 2 sur la garde |
| 7 | Écran (B) et tests | ok par lecture |
| 8 | Migrations | ok, aucune |

1. **G1**. Plus aucun lecteur d'une liste complète trouvé. Recherche au serveur, 20 résultats
   (`generator/hooks/useFichesLeadClient.js:11,30-33,82-83`). Portée société et rôle : `crm/views.py:124-162,302`,
   `crm/clients_views.py:666`. Réponses dans le désordre écartées par `reqIdRef` (`Combobox.jsx:57,63-67`). Fiche choisie
   lue par son id (`useFichesLeadClient.js:93-113`), une panne est dite et se relance.
2. **Règle n°4**. P2 (`ventes/domain/revision_lignes.py`) ne retire une ligne que sur le brouillon d'une révision,
   seulement si elle ne dit que son genre, et le motif est montré. R1 (`publication_unique.py`) ne mémorise que pendant un
   calcul et se vide en `finally` : pas de fuite vers un autre dossier, une autre société ou une autre requête. Aucun
   chemin trouvé qui modifie un devis envoyé ou signé.
3. **W2**. Commit `2946a8a068` : 16 fichiers, +66/−50. Goldens touchés : cinq `golden/conception/journal_*.json` et
   `contract_samples/conception_lead.json`. Aucun golden CRM n'est touché, ni dans A ni dans B.
4. **R2**. La `RecursionError` est relevée avant les `except Exception` existants, qui restent inchangés. L'effet sur
   chaque page appelante (500 possible) n'a pas été tracé.
5. **W0**. `erp_agentique/wsgi.py` : connexions fermées avant le fork, moteurs PDF importés, `gc.freeze()`. Aucune tâche
   planifiée ni fil lancé dans le processus maître.
6. **N1, P1**. N'écrit que `jugement_simulation` ; à blanc par défaut ; ne met rien en file. Le verdict « à jour » ne
   fait que lever un ancien « périmée ».
7. **B**. `MutationObserver` débranché à la trouvaille, au premier geste et au démontage. « Générer le devis » nomme le
   point bloquant. « 2 pans » (vue client) est le compte des pans tracés, le même que celui du plan
   (`vueClient.helpers.js::orientationToit`, `partiesClient.jsx:50`). Production par pan : chiffre servi, montré
   seulement si la simulation est fraîche ; sinon la carte du pan dit « simulation à refaire » (`4a396b8c64`, sans calcul local).
8. **Migrations**. Aucune dans A ni dans B ; B ne touche aucun fichier de `backend/`.

### Tests retirés ou affaiblis

Aucun `skip`, `fixme` ni `waitForTimeout` ajouté. Aucun nouveau test sur le texte d'un source trouvé à la lecture.
Chaque titre de test disparu a un remplaçant ; à connaître :

- **A** : `DevisGenerator.selecteurAncien.test.jsx` (le groupe et ses 3 cas), réécrit pour la recherche au serveur.
- **B, règle inversée** : `EtapeToit.test.jsx` (2 cas) et `themeAtelier.test.mjs` (ACAL1986), l'or va jusqu'à l'étape courante.
- **B, lien perdu** : `legendeAccesSolaire.atelier.test.js` ne relie plus la palette de l'écran au contrat serveur (OPTIONNEL 1).
- **B, textes ou ordre nouveaux** : `solarAccessWJ21`, `propositionViewerFull`, `shadingUi`, `EtapeResultats` (P94-02, O-1),
  `VueClient` (4 cas), `PretAEnvoyer` (2), `DiagrammePertes` (B26), `ReleveVisite`, `PanneauDocuments`.
- **B, renforcé** : `StockList.test.jsx` (sans temporisation).

## Exécuté

- `git ls-remote`, `fetch`, `diff`, `show`, `grep` sur les branches ; `git merge-tree --write-tree` de A `af9f8a2c1d` et
  B `82ed627df2` : sans conflit.
- Huit gardes de la racine sur l'arbre exporté de **A** (`af9f8a2c1d`). Code 0 : `check_liste_page1`, `check_moteur_unique`,
  `check_page_size_front`, `check_resultat_ecrivain_unique`, `check_routes_appelees`, `check_tenant_isolation`,
  `check_tests_source_regex`. **Code 1 : `check_services_appeles`** (constat 2).
- Banc Python pur sur les motifs de P2 (dix désignations) : « Rails de montage » part ; « Support de borne », « Rails de
  sécurité », « Support technique », « Support mural onduleur » restent ; « Fixation et pose des panneaux » part (OPTIONNEL 2).

## Pas couvert

- Aucun test Django, vitest, e2e, `tsc` ni build. Aucun écran vu : les écarts à la maquette sont jugés sur le code seul.
- Les autres gardes de `ci_guards.py` sur A ; aucune garde sur l'arbre de B ni sur A + B assemblés. Comportement combiné
  non vérifié au-delà de la fusion textuelle.
- R2 : les pages qui appellent les fonctions modifiées. W0 : la mémoire réellement gagnée.
- W2 : les anciens libellés « Facture hiver/été » de `creation_auto_residentiel.py` et `suppositions_ci.py` peuvent-ils
  atteindre un PDF client ?
- `PretAEnvoyer.jsx:197` : cohérence entre le nombre affiché et le nombre de points bloquants.
- Selon le rapport de A : 22 550 tests `ventes` et `calepinage` sur `10591a2fdb`, 6 rouges attribués à son installation ;
  ce qui a suivi (N1, E1, E2) n'est couvert que par ses modules. Non vérifié ici : à lire sur la CI de la PR.

## OPTIONNEL (hors verdict)

1. `contract_samples/legende_acces_solaire.json` (`stops_atelier`) et `rapport_ombrage.py:451` (`STOPS_LEGENDE`) gardent
   l'ancienne palette ; plus rien ne les lit en production. À mettre à jour ou à supprimer.
2. P2 : « Fixation et pose des panneaux », qui peut désigner de la main d'œuvre, est retirée comme double de la structure
   à la révision. Le vendeur en est prévenu.
3. `useFichesLeadClient.js:24-28` : une fiche déjà connue n'est jamais rafraîchie ; une facture corrigée ailleurs
   pendant la session reste l'ancienne une fois le lead choisi.
4. Après une recherche en erreur, les anciens résultats restent proposés sous le message d'erreur.
5. `repriseContexteGl.ts` : le délai de 10 s n'est pas annulé ; une seconde perte rapprochée peut être dite « échec » trop tôt.
6. Historique du lead (`crm/activity.py:40-41`, `crm/devis_auto.py:335-336`) : toujours « Facture hiver » et « Facture été ».
7. La passe de nuit retient l'empreinte du catalogue même si des dossiers ont été sautés.
8. `flushSync` appelé dans un `ResizeObserver` (B).
9. `affichageErp.ts::texteProductionDuPan` : quand le pan n'est pas retrouvé dans une simulation pourtant à jour (deux pans de
   même nom, écartés comme doublons), la carte dit « simulation à refaire » alors que la refaire n'y changera rien.
