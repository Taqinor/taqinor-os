# Vérification des preuves R16, R17 et R19, et du bouton « Envoyer le lien » (lot 19-e) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67` (dev-lot19, 21bf4ad41). Code servi par la pile : main 555d628df (en-têtes des traces).
Traces jugées :
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R16.md`
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R17.md`
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R19.md`

Sorties et captures ouvertes sous `C:/dev/taqinor-pile-revue/tmp/preuves/R16|R17|R19/`. Les textes des tâches viennent de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`.

Règle appliquée : D-ACAL-183. Chaque clause du « fini quand » doit être soit vue à l'écran ou dans la sortie servie, soit couverte par un test NOMMÉ. Le test nommé ne compte que si la clause n'est pas rejouable à l'écran. D-ACAL-182 et `missions-R16-R23.md` PERMETTENT au relecteur d'écrire les réglages société et le catalogue de la pile de revue, après instantané. La « règle du fondateur : aucun réglage société ni catalogue touché », invoquée en tête de R17 et de R19, contredit donc la mission. Toute clause sautée pour cette raison est rejouable, et la tâche est PAS COCHABLE.

**AUCUN TEST N'A ÉTÉ EXÉCUTÉ PAR MOI.** Les tests cités existent (Grep). Qu'ils passent n'est PAS vérifié.

## Fichiers cités mais absents
- R17 : `c6.out`, `c4.out`, `d2.out` et `g2.out` n'existent pas ; seuls les scripts `.mjs` sont présents. Les textes DOM que la trace attribue à ces sorties ne sont donc pas vérifiables, sauf quand une capture les montre.
- R16 et R19 : tous les fichiers cités existent.

## Synthèse

| id | trace | verdict | clause par clause | manque / geste exact |
|---|---|---|---|---|
| ACAL561 | R16 | **COCHABLE** | **Écran :** `a561.out`, après rechargement : `["0.4","notice X"]`. L'API sert `retraits_par_arete` égout 0.4 avec la source « notice X ».<br>**Refus :** sous la ligne, l'écran affiche « « degagements.retraits_par_arete[0].source » doit être renseignée… ». Un PUT sans source renvoie HTTP 400 avec la même clé, et l'API reste inchangée après le refus.<br>**Remise en état :** `{}`. | — |
| ACAL572 | R16 | PAS COCHABLE | **Vus :** la bande de rive 1,2 m avec la notice K2 après rechargement, et le lien profond `#lestage-<cle>` (focus vrai, haut 124).<br>**Faux contrôle :** dans `a572.out`, lestage valait `{}` avant le test. Le contrôle « zones identique: true » a donc comparé une clé `zones` absente, ce qui ne prouve pas que la section reste intacte. | **Geste :**<br>1. Faire un PUT `lestage` avec une section `zones` remplie (après instantané).<br>2. Saisir la bande de rive à l'écran et enregistrer.<br>3. Faire un GET et comparer `zones` octet pour octet.<br>4. Remettre en état. |
| ACAL748 | R16 | **COCHABLE** | **Après le choix de surface** (`a748.out`) : 0.33, texte, et la référence « PVsyst Tuiles rouges » dans les trois champs. Le serveur reste inchangé avant l'enregistrement.<br>**Après l'enregistrement :** `albedo_mensuel` vaut 0.33, avec sa source et sa référence.<br>**Remise en état :** identique. | — |
| ACAL824 | R16 | **COCHABLE** | **Montage** (`s824.out`) : un gabarit avec `verifie_le` 2025-10-31, soit 400 jours au 05/12/2026.<br>**Avec N = 365** (`824_avecN365.png`) : « Vérifié le 31/10/2025 », puis l'alerte rouge « Vérifié il y a plus de 365 jours : redemandez le formulaire au distributeur ».<br>**Sans N** (`824_sansN.png`) : « Vérifié le 31/10/2025 », sans alerte. | `a824.out` est vide (`verifie=[] perime=[]`). La preuve repose sur les deux captures. |
| ACAL859 | R16 | PAS COCHABLE | **Vu dans `a859.out` :** l'écart reste « info · Non comparé » (PVcalc hors délai), avec et sans tolérance 0,1. Le passage à « à régler » n'est donc pas vu.<br>**Dossier :** l'appel `generer-dossier` a été fait avec un corps erroné et a reçu un 400. Le 409 « Pièces obligatoires non fournies : Plan de masse. » cité par la trace n'est pas dans `a859.out`. | **Geste :** prendre un calepinage dont la simulation a un écart mesuré (PVcalc a répondu), fixer une tolérance sous cet écart, puis lire « à régler » dans `pret-a-envoyer`. Rejouer `generer-dossier` avec un corps valide et lire le 409 qui nomme la pièce. |
| ACAL961 | R16 | **COCHABLE** | **Liste** (`b961.out`) : une liste de 12 champs, dont les libellés ajoutés « Allée (m) », « Inclinaison du châssis (°) » et « Pente (°) ».<br>**Champ inconnu gardé :** « panneau_w = 550 Champ non reconnu Retirer ».<br>**Remise en état :** `cmp` final, indiqué dans la trace. | Je n'ai pas comparé les 12 champs à `services/gabarits.py::REGLAGES` (OPTIONNEL). |
| ACAL714 | R17 | PAS COCHABLE | **Clause 1 :** sans seuil, aucune proposition et la carte reste. C'est vu sur `c4_obs.png`. Le texte attribué à `c6` ne peut pas être vérifié, car `c6.out` est absent.<br>**Clause 2 :** non jouée, au motif d'une interdiction contraire à D-ACAL-182. Elle est rejouable, donc les tests nommés ne suffisent pas. | **Geste :**<br>1. Régler `seuil_acces_retrait` = 0,6, avec sa source, dans Réglages › simulation.<br>2. Rouvrir l'atelier et voir « Retirer ces modules » viser seulement les modules sous 60 %.<br>3. Remettre en état. |
| ACAL562 | R17 | PAS COCHABLE | Rien n'a été joué à l'écran, au motif de la même fausse interdiction. | **Geste :**<br>1. Remplir la table `degagements` : égout 0,40, rive et faîtage, chacun avec sa source.<br>2. Tracer un pan à 4 arêtes et lire les 3 retraits marqués « société ».<br>3. Vérifier qu'une arête déjà saisie reste intacte.<br>4. Remettre en état. |
| ACAL495 | R17 | PAS COCHABLE | Seul l'état vide est vu, sans sortie : `c4.out` est absent. | **Geste :**<br>1. Créer dans Réglages une bande coupe-feu : 1,2 m, un côté, une source.<br>2. Recharger l'atelier et la poser depuis « Gabarit réglementaire ».<br>3. Supprimer la bande. |
| ACAL520 | R17 | PAS COCHABLE | **Vus :**<br>- Verrouiller, puis enregistrer : « Enregistré à 16:15 » (`e1.out`) ; l'API sert `area-2 ver=true`.<br>- Le refus du sommet : « Zone 1 verrouillée — déverrouillez-la d'abord. » (`f2_sommet.png`, statut resté « Enregistré à 16:15 »).<br>- Les deux autres gestes sont déjà prouvés en R3 (lot17-e, `a520c.out`).<br>**Non vu :** que les pans sans drapeau restent « octet pour octet identiques ». Le GET montre seulement que `area-3` et `area-4` n'ont pas de clé `verrouille`. Cette comparaison est rejouable, donc le test `prefill.roundtrip.test.ts` « ACAL520 — le cadenas d'un pan survit à l'aller-retour » ne suffit pas. | **Geste :** faire un GET `layout/` avant le verrouillage et un autre après l'enregistrement, puis un `diff` du JSON de `area-3` et de `area-4`. Le résultat attendu est vide. |
| ACAL510 | R17 | **COCHABLE** | **Persistance et année :** déjà prouvées en R3 (`a510b.out`, lot17-e).<br>**Refus du glisser de module :** sur `g2_note.png`, le texte « Zone 1 : pan existant (déjà posé) — ses modules ne se modifient pas ; décochez « Pan existant » pour le modifier » est visible sous le plan des emplacements.<br>**Source du texte :** il vient de `panExistant.ts` l.127. Il est écrit dans `#rp9-layout-note` (`toiture-3d-pro-11.astro` l.638), ce que vérifie `layoutEditor.test.ts` l.810. | `g2.out`, cité par la trace, est absent. |
| ACAL728 | R17 | **COCHABLE** | **Tri** (`d2_tri.png`) : « Zone 3 … accès solaire 99 % », puis « Zone 1 · Existant 2019 … 89 % », puis « Zone 2 — panneaux · non calculé » en dernier. L'ordre de création est Z1, Z2, Z3.<br>**Pan quitté :** après « Voir » sur Z1 puis le retour sur Z3, les valeurs sont gardées (`e1.out`, `e1_retour.png`). | `d2.out`, cité par la trace, est absent. |
| ACAL874 | R19 | PAS COCHABLE | **Vu :** seule « Puissance injectée » cite sa valeur (5,263 kVA).<br>**Non vus avec une valeur :** l'élévation, la marge, le déséquilibre, les chutes DC et AC, les sections et les longueurs. Aucune alerte non bloquante n'est vue. | **Geste :**<br>1. Tracer les tronçons AC et DC dans Cheminement, sur la copie 474.<br>2. Fixer `s_max_kva` de l'onduleur (D-ACAL-182).<br>3. Lire chaque « ? » et vérifier qu'il cite la valeur servie. |
| ACAL974 | R19 | PAS COCHABLE | La clause 1 n'est pas jouée, au motif d'une fausse interdiction d'écrire au catalogue. La clause « sans TMY » n'est pas jouée non plus. | **Geste :**<br>1. Mettre `noct_c` sur la fiche du module.<br>2. Voir « Proposée — à confirmer », et le bouton « Utiliser ces températures » qui remplit les champs sans enregistrer.<br>3. Remettre en état. |
| ACAL686 | R19 | PAS COCHABLE | Seul le cas avec norme est vu. Le cas SANS norme, qui est la clause demandée, est rejouable. | **Geste :**<br>1. Vider `norme_electrique.norme` (après instantané).<br>2. Ouvrir l'onglet Schéma unifilaire et lire le bandeau, qui doit nommer les 4 organes et « Norme électrique ».<br>3. Remettre en état. |
| ACAL675 | R19 | **COCHABLE** | **« Oui »** (`a675b.json`) : `ARRET_RAPIDE_EXIGE`, « — oui (exigé par le dossier) ». Le schéma affiche « Coupure d'urgence DC (arrêt rapide) » marquée « décision société ». La nomenclature du schéma affiche « SOC1 Coupure d'urgence DC (arrêt rapid… 1 u ».<br>**« Non » :** `NON_EXIGE`, sans organe.<br>**Vide :** `ARRET_RAPIDE_NON_RENSEIGNE`, « — non renseigné ».<br>Test : `test_elec_checklist_protections.py::ChecklistTest` l.52, avec `test_arret_rapide_*` l.133-167. | **Réserve :** dans `a675c.json`, `"organe": null`. La nomenclature vue est celle du schéma, car `export.csv` est le tableau des modules. |
| ACAL619 | R19 | **COCHABLE** | **Bulle** (`a619d.json`) : « Chaîne 3 : 8 modules — Voc à froid 407 V / 600 V, Vmp à chaud 281 V ≥ démarrage 90 V ». La phrase a la même forme que celle attendue, avec les nombres servis.<br>**Code :** `tensionsChaines.js` l.22 construit la phrase à partir de `voc_froid_v`, `voc_froid_limite_v`, `vmp_chaud_v` et `demarrage_v`.<br>**Table** (`a619b.json`) : Chaîne 1 · 8 modules 407 V / 600 V ; Chaîne 2 · 7 modules 356 V / 600 V. | **Justification fausse dans la trace :** « 12 modules impossibles : 15 panneaux » est faux, car 12 ≤ 15. Les nombres de l'exemple (1 000 V / 200 V) supposent un autre onduleur. Je garde COCHABLE, parce que la clause porte sur la forme de la phrase et sur des nombres servis. |
| ACAL1299 | R19 | PAS COCHABLE | **Non fait :** la comparaison côte à côte avec `maquettes/Electrique.dc.html` et le verdict FIDÈLE.<br>**Non prouvé :** que « Raccorder automatiquement » écrit quelque chose. L'affectation est identique dans les trois lectures. | **Geste :**<br>1. Modifier l'affectation.<br>2. Cliquer « Raccorder automatiquement ».<br>3. Lire le nouvel `electrique.affectation` dans `GET resultat`, puis recharger.<br>4. Capturer à 1440×900 à côté de `Electrique.dc.html`, avec un verdict FIDÈLE. |

## Liste finale des tâches COCHABLES
- `preuves-R16.md` : ACAL561, ACAL748, ACAL824, ACAL961
- `preuves-R17.md` : ACAL510, ACAL728
- `preuves-R19.md` : ACAL675, ACAL619

PAS COCHABLES (10) : ACAL572, ACAL859, ACAL714, ACAL562, ACAL495, ACAL520, ACAL874, ACAL974, ACAL686, ACAL1299.

## Partie A — « Envoyer le lien » (`frontend/src/features/calepinage/client/partiesClient.jsx::PiedClient`) contre D-ACAL-191 : **CONFORME**

1. **Ni statut ni envoi.** `apps/ventes/views/devis_envoi.py::DevisViewSet.whatsapp_preview` n'appelle pas `mark_devis_sent` et n'écrit rien au chatter. Il rend `devis_statut` inchangé et `preview: True`. Le front ouvre WhatsApp (`wa_url`) dans un onglet, au geste de l'utilisateur, et rien ne part sans lui.
   Un test existe, non exécuté : `apps/ventes/tests/test_qx22_whatsapp_preview.py::test_preview_does_not_mark_sent`.
2. **Gabarit sans prix.** `apps/parametres/models_messages.py::MESSAGE_TEMPLATE_DEFAULTS['devis_unique']` = « Bonjour {civilite} {nom}, voici votre devis {marque} ({reference}) : {lien} ».
   - Les variables permises (`views_messages.py::_VARIABLES_RENDU`) sont civilite, nom, reference, lien, lien_rdv et marque. Aucune ne porte un montant.
   - Le lien mène à la page `/proposition`, jamais au PDF brut (`utils/whatsapp.py::build_single_devis_whatsapp`).
3. **Durée du lien.** `apps/ventes/models.py::ShareLink.for_devis` réutilise un lien valide et non révoqué (`expires_at` futur, ou suivi prolongé). Sinon il en crée un, valable jusqu'au plus tard de deux dates : maintenant + `SHARE_LINK_TTL_DAYS` (30 jours), ou la fin de validité du devis (Africa/Casablanca).
4. **Lecture des drapeaux du lead.** `crmApi.getLead` appelle `GET /crm/leads/<id>/`, servi par `apps/crm/serializers.py::LeadSerializer`, qui exclut seulement `search_vector`. Il sert donc `ne_plus_contacter`, `perdu` et `is_archived`, que lit `refusContact`.
5. **Refus 409.**
   - « Contact refusé : la personne a demandé à ne plus être contactée » (`envoi.py::exiger_contact_permis`).
   - « Envoi refusé : le lead de ce devis est perdu ou archivé. »
   - `version_remplacee` : « Cette proposition a été remplacée par {ref}. », ou « Cette proposition n'est plus active. ».
   - Hors jeu : « Ce devis n'est plus en jeu : un devis refusé ou expiré ne s'envoie plus. ».
   - « Numéro de téléphone invalide. ».
   - `lignes_prix_zero` : « Envoi refusé : cette ligne a un prix à 0 : « … »… ».

### Remarques OPTIONNELLES (partie A)
- Le refus pour remise non approuvée (`_RemiseEnvoiRefusee`) est un **400**, pas un 409.
- Le commentaire du front (`partiesClient.jsx` l.188-192) dit que le lien public existant est « réutilisé ». Or le serveur EN CRÉE un quand aucun lien n'est valide, et peut prolonger `expires_at`. Le docstring de la vue dit lui aussi « réutilisé, idempotent ».

## Remarques OPTIONNELLES (partie B)
- R17 et R19 invoquent une « règle du fondateur » qui interdirait toute écriture société ou catalogue. Elle contredit D-ACAL-182 et la mission, et c'est elle qui a fait sauter 7 clauses rejouables.
- La trace R17 classe ACAL714, ACAL562 et ACAL495 « couverte par test nommé ». Avec D-ACAL-183, ce classement ne tient pas.
