# L5 suivi commercial : décisions du fondateur (27/12/2026)

Réponses données avec l'outil de question, après la maquette redessinée (« much better »).
À recopier dans `docs/claude-memory/` par la première PR de la campagne qui touche `main`.

| N° | Question | Réponse |
|---|---|---|
| D-SUIVI-1 | Les heures du 01/11 (10 h à 14 h, 16 h à 18 h) valent-elles pour les appels d'après devis ? | Oui. Les nouvelles étapes d'après devis tombent dans ces heures ; le réglage de 18 h du 21/09 est remplacé. Une heure promise au client est toujours gardée. |
| D-SUIVI-2 | Qui suit les fiches des comptes B, C et D ? | Les confier une fois, toutes, au compte A (le compte le plus actif). |
| D-SUIVI-3 | Que veut dire « joint » ? | Une visite acceptée compte. Signaux, cockpit et contrôle rendent le même nombre. (Réponse donnée à la session fiche.) |
| D-SUIVI-4 | Message sans réponse en un geste ? | Oui : un bouton « Sans réponse », actif seulement après ouverture du message depuis l'ERP, avec « Annuler » pendant 24 h. La règle « on ne coche pas un geste non fait » reste. |
| D-SUIVI-5 | Cockpit d'équipe | Une seule vue d'équipe ; la file y conduit. |
| D-SUIVI-6 | Script d'appel | Deux formes : pour l'habituée, la raison de l'appel et trois questions sous la ligne ; pour une recrue, le script entier ouvert. Mesure sur quatre semaines. Cinq questions au plus. |
| D-SUIVI-7 | Gestes écrits par ligne | Quatre, le reste sous « … ». |
| D-SUIVI-8 | Vieux retard | 5 jours ouvrés, congés du responsable déduits (même seuil pour la pastille de la liste des leads). |
| D-SUIVI-9 | Permanence du week-end | Le compte A. |
| D-SUIVI-10 | Dessin | Le style maison (chantiers, calepinage), jetons communs aux deux sessions CRM ; la maquette `maquette/maquette-suivi.html` fait foi. |
| D-SUIVI-12 | (28/12) La session fiche est arrêtée : qui met à jour ses fichiers de référence pour la PR serveur 2 ? | Exception pour cette PR seulement : la session suivi les régénère elle-même (8 comparaisons de `tests_scission_golden`), la session fiche relit le diff à son réveil. La frontière reste la règle pour tout le reste. |
| D-SUIVI-13 | (28/12) Accès aux autres rôles sur l'ERP d'essai | La session suivi peut lire `C:/dev/taqinor-pile-revue/comptes.txt` et se connecter avec les comptes anon_* sur l'ERP d'essai seulement ; rien n'est recopié ailleurs. |
| D-SUIVI-14 | (28/12) Fiches des comptes B, C, D vers le compte A | Liste à blanc maintenant, en lecture seule sur la production ; rien n'est modifié avant qu'il l'ait vue. |
| D-SUIVI-15 | (28/12) Qui compte comme recrue (script d'appel entier) ? | Tout compte commercial créé depuis moins de quatre semaines ; il passe ensuite tout seul à la forme courte. Les raisons de « Froid » et les motifs de « Perdue » restent ceux de la maquette, sans objection de sa part. |
| D-SUIVI-16 | (28/12) Cadre des trois écrans du suivi (file, cockpit, cockpit d'équipe), alors que la fiche et la liste gardent le menu et le bandeau de l'ERP (décision du même jour, 12:45 UTC, à la session fiche) | Plein écran comme la maquette : les trois écrans du suivi prennent leur propre rail et leur propre bandeau au bureau, comme le calepinage. La fiche et la liste gardent le cadre de l'ERP. Le fondateur a choisi en connaissant l'écart de comportement entre les deux. |
| D-SUIVI-17 | (28/12, soir) Les 9 fiches vivantes du compte D (le fondateur) font-elles partie des fiches confiées au compte A, avec les 60 des comptes B et C ? | « Oui, les 9 aussi ». La liste à confier compte donc 69 fiches (chiffres de la liste à blanc du 28/12, à relire juste avant le geste). Rien n'est modifié en production par cette réponse : le geste reste la tâche L5S-214. |
| D-SUIVI-18 | (31/12) Qui régénère les fichiers de gel de la session fiche qui photographient les routes du suivi ? | La session suivi, elle-même, dans un commit séparé, seulement pour SES routes ; la session fiche relit le diff. Règle permanente (D-SUIVI-12 ne valait que pour une PR). Le reste de la frontière ne change pas. |
| D-SUIVI-19 | (31/12) Un collègue de la même équipe peut-il annuler le geste d'une autre commerciale ? | Non : seuls l'auteur du geste et son responsable peuvent l'annuler. L5S-268 figeait l'état contraire : à corriger. |
| D-SUIVI-20 | (31/12) Thème sombre des trois écrans du suivi | Aligner : la file, le cockpit et le cockpit d'équipe suivent le thème de l'ERP, comme la liste des leads. Les couleurs en dur passent en jetons ; jugé en clair et en sombre. |
| D-SUIVI-21 | (31/12) Un rappel manuel en retard compte-t-il dans le retard par fiche ? | Oui, comme toute étape en retard. |
| D-SUIVI-22 | (31/12) La consigne du 28/12 au soir (une PR par session, plus de nouvelle tâche) tient-elle ? | Levée : rythme normal. Reste la règle d'une seule PR en contrôle à la fois pour les trois campagnes. |

Les choix de `maquette/CHOIX-PRIS.md` sur les raisons de « Froid », les motifs de « Perdue » et la recrue sont tranchés par D-SUIVI-15 (28/12).

D-SUIVI-2 et D-SUIVI-9 sont des gestes sur les données réelles : la campagne construit l'outil ; le transfert en
production se fait par le fondateur, ou sur sa demande expresse, après une liste à blanc.

## D-SUIVI-11 (27/12/2026, soir) : la maquette retouchée fait foi

Reda, mot pour mot : « oui la maqutte fais foi ». La maquette `docs/audits/l5-crm-suivi/maquette/maquette-suivi.html` (version retouchée après le verdict de beauté, commit `eb294f5a6c`) est la référence de construction des écrans du suivi, avec `CHOIX-PRIS.md` et `EXIGENCES-MONTREES.md`. Preuve d'un lot d'écran : capture de l'écran réel à la taille de la maquette, à côté d'elle, jugée par un relecteur neuf (FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT). Restent non montrés ou « en partie » : voir EXIGENCES-MONTREES (3 non montrées, 21 en partie) ; sous 1280 px, trois dispositions n'ont pas été regardées par l'orchestrateur.

## Décisions prises par défaut le 01/01/2027 (Reda : « never ask me again », « go ahead by yourself »)

Recommandation de l'orchestrateur appliquée sans question ; chacune est réversible et a son test.

- **D-SUIVI-23 (L5S-289)** — Un rôle sans marqueur ne supervise que sa portée, même avec `crm_reassign`.
- **D-SUIVI-24 (L5S-290)** — Une fiche dont le seul retard est un rappel manuel apparaît dans la file « maintenant » et dans le contrôle « en retard ».
- **D-SUIVI-25 (L5S-214)** — « Confier » ne prend aucune fiche signée.
- **D-SUIVI-26** — « Le client nous attend », cas « Joint » : la deuxième étape sort du groupe.
- **D-SUIVI-27** — Après un geste, `prochaine_touche` sert la prochaine étape à venir, jamais une vieille étape en retard déjà traitée.
- **L5S-276** — Aucune heure de rappel n'est annoncée nulle part : la phrase sort du cahier.

## Décisions prises par défaut le 01/01/2027 après les lectures de production (réversibles ; Reda a demandé de ne plus être interrogé)

Source : `LECTURES-PROD-192-195-2027-01-01.md` (lecture seule, nombres seulement).

- **D-SUIVI-28 (L5S-192)** — Les deux signaux « appeler » (« Proposition rouverte, appeler », devis modifié) exigent une issue à la fermeture, comme les appels du suivi : 37 des 94 appels fermés sans issue en 90 jours viennent de là. À construire (tâche à ouvrir côté serveur).
- **D-SUIVI-29 (L5S-193)** — Les 258 fiches passées au Froid avant le journal des raisons (28/12) sont montrées à part au contrôle (« rangées avant la règle »), sans raison inventée. Hors Froid il reste 5 fiches réellement sans suite.
- **D-SUIVI-30 (L5S-194)** — La reconstruction est acceptée et la tâche close : 0 étape ouverte hors des heures après un report (sur 203), 1 seul cas en 90 jours, antérieur à la correction.
- **D-SUIVI-31 (L5S-195)** — Séparer « numéro faux » de « pas sur WhatsApp » dans le bouton des messages : 12 fiches sûres, 24 au plus large, environ 3 % des fiches appelées (plancher).

### D-SUIVI-28, précision du 02/01 (réversible)
Le texte citait « devis modifié ». Les 37 appels fermés sans issue mesurés en production sont 35 « Proposition rouverte — appeler » et 2 « Questionnaire complété — appeler ». L'issue est donc exigée sur ces deux signaux ; « devis modifié » reste libre (c'est une tâche d'envoi, son seul bouton est « envoyé », décision E13 du 30/09). À relire par le fondateur.

### D-SUIVI-32 (02/01, prise sans question, réversible) — lignes d'historique déjà écrites
Vingt-trois débuts de lignes d'historique disent encore « Touche « … » » ou « (cadence contact) ». Le journal les relit pour reconnaître les lignes déjà stockées. On ne les change pas : réécrire l'historique des fiches pour un mot n'en vaut pas le risque. Le test du lexique serveur les nomme une à une et refuse toute phrase neuve.

### D-SUIVI-33 (02/01, prise sans question, réversible) — « décisions attendues »
Source sans nouveau modèle : les questions de prix en attente depuis deux jours ouvrés ou plus. Affichées comme un « dont » des tâches en attente, jamais additionnées aux retards (une même fiche peut être dans les deux). Le vrai circuit « remarque / décision sur une ligne » (L5S-091, 092) reste ouvert : il demande un modèle, donc la session fiche.

### L5S-262, budget de requêtes (02/01)
Le « Fini quand » demande deux requêtes ; il en faut quatre (échéances, horaires, jours fériés, congés), constantes de 2 à 50 fiches. Deux lectures vivent dans `apps/notifications/calendar_utils.py`, hors du suivi. Le budget du texte est corrigé à « nombre constant, quatre au plus ».

### D-SUIVI-34 (02/01, prise sans question, réversible) — « Reporter » n'est pas une promesse au client
Vu sur l'ERP d'essai : un simple « Reporter » écrivait « promis au client, 11:00 » et rangeait la fiche dans « Le client nous attend », devant les vrais retards. Règle retenue : seuls « À rappeler le… », le rappel demandé par le client et la date saisie sur la fiche sont des promesses. Le bouton « Reporter » n'écrit plus de date convenue et efface celle d'avant ; sa note se lit « Note du report : … ». Cela renverse la règle CADV11 (test `tests_cad26` retourné, commits 414bcb488 et b8f8f37f9). Les étapes reportées AVANT le correctif gardent leur date convenue : aucune donnée n'est réécrite. À relire par le fondateur.

### L5S-227, charge utile (02/01)
Une ligne de la file porte 54 clés dont 53 lues par l'écran : rien à retirer. Atteindre 150 ko demande de paginer la file (50 lignes, total servi à part). Ce sera un lot serveur + écran après la PR du groupe 10.

### D-SUIVI-34, précisions du 02/01 (réversibles)
- La règle vaut aussi pour un report à plus de sept jours (mise en veille par le bouton « Reporter ») : pas de date convenue (commit 04ad0f6fd0). La réponse « Plus tard » donnée par le client reste une promesse.
- Effet accepté : une étape seulement reportée peut passer derrière un signal (la règle ACVI42 ne protège qu'un rappel convenu avec le client). Figé par un test.

### D-SUIVI-35 (02/01, prise sans question, réversible) — « À rappeler le… » au milieu du plan
Le défaut existait déjà sur main : la date choisie n'était pas écrite comme promesse. Corrigé (584fb148ee) : la promesse est écrite sur l'étape qui porte le rappel et la ligne passe dans « Le client nous attend » à l'heure dite. Règle gardée telle quelle : au milieu du plan, la date va sur l'étape SUIVANTE du suivi quel que soit son canal (elle peut être un message WhatsApp, pas un appel) ; un appel « Rappeler le client — rappel convenu » n'est posé que si l'étape était la dernière du plan. Poser un appel partout changerait la table du parcours, ses phrases et le guide imprimé : à décider par le fondateur, lot à part.

### D-SUIVI-36 (02/01, prise sans question, réversible) — deux tables neuves du suivi, avec l'accord écrit de la session fiche
La session fiche ne construira pas D9, D10, D11 ; elle a proposé par écrit (02/01 ~13:00 UTC) que le suivi crée deux tables neuves dans apps/crm, dans des fichiers neufs, sans toucher au modèle Lead : `crm.SignalSuivi` (remarque, décision, numéro à corriger → L5S-091, 092, 093, 188, 189) et `crm.OuvertureScript` (compteur du script → L5S-094, 190). Écart à la frontière, limité et tracé : une ligne d'import par modèle dans `apps/crm/models.py`, une ligne d'inclusion d'URL, une migration neuve numérotée après celles de la fiche — chacune dans un commit « accord fiche : … ». La frontière reste entière pour tout le reste. À relire par le fondateur.

### D-SUIVI-37 (02/01, prise sans question, réversible) — la note d'une étape : dans le doute, elle est d'une personne
Le serveur sert sur chaque ligne `note_personne` (la note entière, et si l'étape a été reportée). Une note n'est tenue pour « écrite par le moteur » que si elle a la forme COMPLÈTE d'une phrase que le code écrit ; dans le doute elle est affichée. Une note du moteur montrée par erreur est un défaut mineur ; une note de personne cachée est un bloquant. L'écran ne devine plus rien sur le texte.

### D-SUIVI-38 (02/01, prise sans question, réversible) — qui voit le montant du devis sur une ligne du suivi
Le montant TTC du devis (jamais un prix d'achat ni une marge) n'est servi qu'à qui a le droit de LIRE les ventes : un rôle qui n'a que « encaisser » ne le voit pas. Plus strict que la liste des devis elle-même.
