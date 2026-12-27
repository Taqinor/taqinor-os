# L5 suivi : les questions posées à notre code

Lecture seule du code : aucun test lancé, aucun serveur contacté, aucun fichier de code modifié.
Les numéros de ligne sont ceux de ce worktree.

Abréviations :

- `B/` = `backend/django_core/apps/crm/`
- `R/` = `frontend/src/features/crm/relances/`
- `P/` = `frontend/src/pages/crm/`
- `W/` = `frontend/src/features/crm/workspace/`

## Les réponses en bref

| # | Question | Réponse |
|---|----------|---------|
| 1 | Trace à l'ouverture du panneau d'appel | NON |
| 2 | Réponses du script enregistrées | OUI, sur la fiche et dans l'historique |
| 3 | Un passage automatique peut défaire un choix manuel | OUI, dans certains cas |
| 4 | L'utilisateur voit le changement d'étape | EN PARTIE (historique oui, message après le geste non) |
| 5 | « Annuler » rend l'étape précédente dans tous les chemins | NON, et limite de 24 h |
| 6 | Échec d'enregistrement | la ligne et la saisie restent, pas de bouton « Réessayer » sur le geste |
| 7 | Toute la liste rechargée | OUI dans la file, NON dans le Suivi |
| 8 | Fin d'étape sans suite | OUI |
| 9 | Échéance hors des heures de travail | 18 h est dans les heures ; hors heures : OUI par le décalage en cascade d'un report |
| 10 | « Sans réponse » WhatsApp en un appel | OUI, ça existe |
| 11 | Pagination / virtualisation | NON / NON, toutes les lignes sont dessinées |
| 12 | Gabarit de ligne du module Tâches | OUI, réutilisable EN PARTIE |

## 1. Trace à l'ouverture du script d'appel : NON

- `GET leads/<id>/panneau-appel/` (`B/cadence_views.py:2000`) est une lecture seule, sans compteur ni activité (`B/panneau_appel.py:973-993`).
- Le seul compteur lié à l'appel est « appeler » : `appel-compose` (`B/cadence_views.py:1230-1247`) ajoute un geste d'appareil et répond 204.
- Côté écran, cet appel part de la fonction `appeler` (`R/RelanceEtapeRow.jsx:594`), déclenchée par deux boutons :
  - « Composer le numéro » dans le panneau (`R/PanneauScriptAppel.jsx:880-881`, branché à `R/RelanceEtapeRow.jsx:1162`) ;
  - « Appeler (note gardée) » (`R/RelanceEtapeRow.jsx:1676`).
- Ouvrent le script sans rien composer : « Appeler » sur la ligne (`R/RelanceEtapeRow.jsx:1186-1189`) et la bascule « Script d’appel » (`R/PanneauScriptAppel.jsx:900-903`).
- Trou de mesure : sur la fiche, quand aucune étape n'est ouverte, « Composer le numéro » fait un simple `tel:` (`W/IdentityRail.jsx:436` et `1032`). Il n'est pas compté.

## 2. Réponses cochées ou saisies dans le script : OUI, sur la fiche

- Chaque réponse part tout de suite en `updateLead` sur le champ de la fiche (`R/PanneauScriptAppel.jsx:517`). Un message confirme « enregistré sur la fiche » (`:544`) ; un échec s'affiche sous le champ (`:554`).
- L'historique du lead garde la modification (`B/views.py:597`, `activity.log_changes`). Vérifié par comparaison : les champs du script (sections du questionnaire, questions orales, facture pro) sont tous dans `TRACKED_FIELDS` (`B/activity.py`).
- Rien n'est écrit sur l'étape de relance.
- Ne sont jamais enregistrés : la liste « à noter », les garde-fous, les objections, les interdits. Un texte libre tapé mais non validé est perdu si le panneau se ferme.

## 3. Un passage automatique peut-il défaire un changement fait à la main : OUI, dans certains cas

Les règles du suivi n'avancent que vers l'avant, ou rangent au Froid. Mais aucune ne retient qu'une étape a été choisie à la main (aucune lecture de `saisies_humaines` dans `B/fiche_funnel.py`). Donc :

- un recul manuel (confirmation demandée par `B/serializers.py:1094-1119`) est ré-avancé au prochain événement ;
- un Froid posé à la main est défait par les règles ci-dessous (le Froid est classé sous toutes les étapes) ;
- la mise au Froid automatique écrase une étape posée à la main.

| Changement automatique | Condition | Où |
|---|---|---|
| Nouveau → Contacté | issue « joint », « intéressé » ou « visite acceptée », lead non perdu | `B/fiche_funnel.py:227-258` |
| Devis envoyé → Relance | le client répond après le devis | `B/fiche_funnel.py:261-299` |
| Toute étape avant « Devis envoyé » (Froid compris) → Devis envoyé | touche « envoyer le devis » marquée « Fait » sans issue | `B/fiche_funnel.py:302-334` |
| → Devis envoyé ou Signé (jamais en arrière) | devis envoyé, ou accepté (l'acceptation lève aussi « perdu » et l'archivage) | `B/fiche_funnel.py:337-383`, `B/receivers.py:134` et `270` |
| Froid → Contacté | « joint », « intéressé » ou « visite acceptée » sur un dossier au Froid | `B/receivers_cadence.py:299-302` |
| Froid → Contacté | rappel convenu qui sort du Froid ; « le client a recontacté » (gestes humains) | `B/cadence_reponses.py:1486` et `1647` |
| Parqué → Relance (Froid compris) | proposition rouverte, lead en veille ou nurture, 30 jours au moins depuis l'ouverture précédente | `B/devis_chatter.py:54-78` |
| → Froid | « plus tard » sans date, ou au-delà du seuil de veille | `B/cadence_reponses.py:899-901`, `B/fiche_funnel.py:736` |
| → Froid | dernière touche d'un plan, si le lead n'a pas dépassé l'étape plafond | `B/cadence_plan.py:1236-1292` |
| → Froid | fin des réveils ; deux appels sans réponse (liste froide) ; placement d'un dormant | `B/cadence_filet.py:424`, `B/liste_froide.py:373`, `B/cadence_placement.py:616` |
| Devis envoyé → Relance | devis expiré (tâche planifiée) | `backend/django_core/apps/ventes/domain/recouvrement.py:1093` |
| Relance → Froid | devis expiré et aucune activité depuis 30 jours, ni attente ni veille | `.../recouvrement.py:1127` |

Hors du suivi : une nouvelle demande du site réactive un lead perdu ou froid (`B/leads_intake.py:46-90`). La synchronisation Odoo est la seule qui respecte un changement humain plus récent (`B/odoo_sync.py`, autour de `:460-565`).

L'annulation d'une touche, elle, refuse d'agir si l'étape a changé depuis (voir 5).

## 4. Ce que voit l'utilisateur : EN PARTIE

- **Avant le clic** : la ligne annonce parfois l'effet (`R/suite_phrases.json`, affiché par `R/RelanceEtapeRow.jsx:1301` et `:1457`). Les phrases citent le Froid, « Devis envoyé » et « Perdu ». Je n'en ai trouvé aucune qui cite « Contacté » ou « Relance ».
- **Après le clic** : la réponse du serveur ne porte aucune étape du pipeline (`B/serializers_cadence.py:134-168`, `B/cadence_views.py:871-894`). Le seul message parle de la prochaine touche (`R/RelanceEtapeRow.jsx:140-162`).
- **File et Suivi** : les lignes n'affichent pas l'étape du lead.
- **Fiche** : le lead est relu après le geste (`W/LeadWorkspace.jsx:295-300`), donc l'étape affichée change sans message.
- **Historique** : oui, une ligne « Étape » est écrite (par exemple « auto — premier contact », « auto — touche « envoyer le devis » faite »).

## 5. « Annuler » une touche close : NON, pas dans tous les chemins

Code : `B/cadence_touche.py:517` et suivantes.

- **Limite de temps** : 24 heures (`:407`). Les effets sont rattachés à la clôture s'ils datent de moins de 2 minutes après elle (`:415`).
- **Refus** (rien n'est défait) : touche non close, plus de 24 h, lead archivé, perdu, « ne plus contacter » ou Signé, clôture qui a arrêté le plan ou envoyé au Froid, étape suivante déjà traitée, passage à « Devis envoyé », étape changée depuis.
- **Étape du pipeline** : l'étape précédente est rendue (`:471`), sauf si une autre activité du lead prouve aussi que le client a répondu. Dans ce cas l'avance est gardée.
- **Étape suivante déjà créée** : supprimée si elle n'est pas traitée ; les touches annulées redeviennent « à faire » ; la note de la touche est effacée.
- **Écran** : le bouton vit dans le Suivi et la frise ; la file ne l'offre que pour les touches traitées pendant la session.

## 6. Quand l'enregistrement échoue

Logique commune : `R/refusGeste.js`. Messages : `R/RelanceEtapeRow.jsx:123-133` et `:764`.

| Composant | Ligne | Issue choisie, note, date | Liste | « Réessayer » |
|---|---|---|---|---|
| Ligne (`RelanceEtapeRow`) | reste, panneau ouvert, message sous le champ | gardées tant que la ligne reste affichée | sans objet | non : on reclique « Confirmer » |
| File (`P/RelancesDuJourWidget.jsx`) | reste | idem | ni rechargée ni vidée | seulement si la **lecture** échoue avec des lignes à l'écran (`:439`) ; au premier chargement : « Indisponible pour le moment. » sans bouton (`:448`) |
| Suivi (`P/RelancesSuiviPage.jsx`) | reste | idem | ni rechargée ni vidée | seulement sur échec de lecture (`:825-845`) |
| Frise (`W/sections/CadenceFrise.jsx`) | reste | idem | frise gardée | sur échec de lecture |
| Carte du copilote (`features/ia/cartes/CarteTouche.jsx`) | la carte ne change pas | idem | sans objet | non relevé |

Messages : 403 rôle ; 400 ou 409 : le détail du serveur ; 500 et plus : « Le serveur n’a pas pu enregistrer la réponse — réessayez dans un instant. » ; sans réponse : « Pas de connexion au serveur — vérifiez le réseau et réessayez. ». Hors refus expliqué, un message « Action impossible pour le moment. » s'ajoute.

**Point à corriger** : au bout de 20 s sans réponse, l'action a peut-être abouti. L'application a un message pour le dire, mais les trois gestes le coupent (`suppressErrorToast`, `frontend/src/api/crmApi.js:129-133` et `170-171` ; `frontend/src/api/axios.js:204`). L'utilisateur lit « Pas de connexion », recommence et reçoit « Cette étape est déjà traitée » (`B/cadence_views.py:208`).

## 7. Après un geste réussi

- **File** : la ligne est retirée, puis **toute** la liste est redemandée 1 s plus tard (`GET relance-etapes/?scope=…`, `P/RelancesDuJourWidget.jsx:286-328`). Le panneau de contrôle se recharge aussi (`P/CrmCockpit.jsx:214-230`). Mesure existante pour `scope=all` : 393 lignes, 598 Ko, 3,7 s (`04-ecrans-reels.md`).
- **Suivi** : seule la ligne rendue est fusionnée (`P/RelancesSuiviPage.jsx:646`), puis les étapes de ce seul lead sont relues (`:665`).
- **Frise** : les étapes du lead sont relues.

## 8. Une étape close sans suivante, lead ni perdu, ni froid, ni « ne plus contacter » : OUI

La règle normale pose une étape de secours quand plus rien n'est ouvert (`B/cadence_touche.py:226-381`, `B/cadence_filet.py:130-300`). Chemins qui y échappent :

1. **« Arrêter la cadence » à la main** (`B/cadence_views.py:1786-1814`) : les étapes ouvertes sont annulées et aucune n'est reposée. Le lead reste actif, sans rien. C'est le chemin le plus net.
2. **Devis envoyé** (`B/receivers_cadence.py:122-212`) : les plans de contact sont arrêtés avant de lancer le suivi du devis. Cette partie est « au mieux » : une erreur n'est qu'un avertissement au journal, le lead peut rester vide.
3. **Lead archivé puis restauré** : « Restaurer ne ressuscite rien » (`B/receivers_cadence.py:375-395`).
4. **Lead Signé** : aucune étape de secours, par règle.

Une commande de rattrapage existe (`B/management/commands/assurer_prochaines_etapes.py`, simulation par défaut, limitée aux leads déjà « joints »). Elle n'est pas dans les tâches planifiées (`backend/django_core/erp_agentique/celery.py`).

Les 18 fiches de production ne sont pas attribuées à un chemin (voir la fin).

## 9. Échéance hors des heures de travail

- **18 h est voulu** : `CRENEAU_APPEL = 18:00` (`backend/django_core/apps/parametres/models_relance.py:92`) est l'heure visée par défaut des appels de suivi. La fenêtre d'appel va jusqu'à 20 h (`backend/django_core/apps/parametres/models_company.py:493-499`). Cela explique les 342 étapes à 18 h.
- **Week-end** : la pose normale saute les jours non ouvrés (`B/horaires.py:390-475`). Exceptions voulues : les touches marquées « dimanche » ou « samedi ».
- **« Reporter »** : la date saisie est ramenée dans la fenêtre (`B/cadence_plan.py:1612`), donc pas de week-end ni de soir pour l'étape reportée.
- **Trou trouvé** : les étapes **suivantes** du plan sont décalées du même écart, sans recalage (`B/cadence_plan.py:1655`, `suivante.due_at + delta`). Elles peuvent tomber un samedi, un dimanche ou la nuit. Exemple par le calcul : un appel de 18 h reporté au lendemain 9 h donne un écart de 15 h ; une suivante prévue à 9 h 30 passe à 0 h 30 le lendemain. Ni `deplacer_echeance_etape` (`:1509`) ni `_recaler_file` (`:1814`) ne ramènent l'heure dans la fenêtre.

## 10. Le « sans réponse » d'un WhatsApp : un seul appel suffit

- Serveur : `POST /crm/relance-etapes/{id}/fait/` avec `{"outcome": "non_joint"}` (`B/cadence_views.py:1031-1092`). L'issue n'est obligatoire que pour un appel ; pour un WhatsApp aucun champ n'est exigé. Aucune ouverture préalable du message n'est exigée.
- Aucun geste en masse trouvé.
- Écran : « Fait », choisir « Pas de réponse », cocher la case « sans ouverture » si le message n'a pas été ouvert depuis l'ERP (contrôle fait par l'écran seulement), puis « Confirmer ». Un POST, suivi de la relecture du point 7.
- Si le message a été ouvert depuis l'ERP : lecture de l'aperçu, puis `POST whatsapp/` (qui ne clôt pas l'étape, `B/cadence_views.py:1175`), puis `POST fait/`, puis la relecture.

## 11. Pagination et virtualisation

- **Pagination serveur : NON** (`B/cadence_views.py:272`, `pagination_class = None` ; le Suivi aussi, borné à 62 jours, `B/cadence_selectors.py:755`).
- **Toutes les lignes dessinées : OUI** (`P/RelancesDuJourWidget.jsx:476`, `P/RelancesSuiviPage.jsx:850-854`).
- **Virtualisation : NON** (aucune bibliothèque dans `frontend/package.json`, aucun `content-visibility` sur ces composants).

## 12. Variables de style et gabarit de ligne

- La ligne du suivi est une boîte `rounded-md border border-border p-2` (`R/RelanceEtapeRow.jsx:1006`). Elle passe par les classes Tailwind, donc par `--border`, `--muted`, `--muted-foreground`, `--warning`, `--primary` de `frontend/src/design/tokens.css`.
- Ses boutons `size="sm"` valent `--control-h-sm` : 2 rem, ou 1,75 rem en densité compacte (`tokens.css:655-675`). Sur écran tactile, une règle globale impose 44 px minimum (`frontend/src/styles/deploy/01-base.css:273-283`).
- **Gabarit Tâches : OUI.** `--tch-ligne-h: 52px` et `--tch-cible: 44px` (`tokens.css:427-428`) ; bureau : ligne à 44 px (`frontend/src/styles/taches/base.css:81`) ; règle `.tch .ligne` (`base.css:279-283`) ; composant `frontend/src/features/taches/ui/LigneTache.jsx`.
- **Réutilisable : EN PARTIE.** Les variables sont globales. La mise en page demande la classe racine `.tch` et les feuilles du module. `LigneTache` est faite pour une tâche (case ronde, étoile, balayage) : on peut reprendre son gabarit, pas le composant tel quel.

## Ce que je n'ai pas pu établir par lecture seule

- Rien n'a été exécuté ni vu à l'écran : les comportements sont déduits du code.
- Les 18 fiches sans suite : aucun moyen de dire quel chemin les a produites (arrêt manuel, erreur avalée, ancienne version du code, autre). Il faudrait leur historique en production.
- Le décalage en cascade (point 9) : je ne sais pas combien d'étapes en production tombent hors fenêtre à cause de lui.
- Les heures réellement réglées en production (Paramètres, gabarits en base) peuvent différer des valeurs par défaut.
- Point 6 : le cas des 20 s sans réponse n'a pas été reproduit.
- Point 8 : non vérifié si la planification d'une visite pose toujours une étape après avoir arrêté le plan de contact (`B/cadence_visite.py:423`), ni si annuler un « perdu » repose une étape.
- Point 10 : l'appel de lecture de l'aperçu WhatsApp vient de la carte `02-ecrans.md`, je n'ai pas relu le composant.
