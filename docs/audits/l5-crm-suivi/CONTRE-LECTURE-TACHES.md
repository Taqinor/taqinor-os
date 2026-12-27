# Contre-lecture du cahier de tâches du suivi

Relecture du 27/12/2026 par un agent qui n'a pas écrit `TACHES.md`. Lecture seule sur le code, aucun test lancé. Les numéros de ligne sont ceux de la branche `claude/stoic-archimedes-696789`. `crm/` = `backend/django_core/apps/crm/`.

**Verdict : les sessions peuvent démarrer sur SS01 à SS05 et SE01 à SE06 après deux petites corrections, CT-01 et CT-02.** SE05 attend toujours la PR 1752, comme le cahier le dit. Le reste du cahier se corrige lot par lot, avant le lot concerné.

| Gravité | Nombre |
|---|---|
| BLOQUE le démarrage | 0 |
| À corriger avant le lot concerné | 26 (CT-01 à CT-26) |
| Mineur | 8 (CT-27 à CT-34) |

Les cinq plus graves, car suivre le texte tel quel casse quelque chose ou ne peut pas aboutir : CT-03, CT-04, CT-05, CT-06, CT-07.

## 1. Premiers lots

### CT-01. L5S-001 (SS01) : une neuvième copie du tri est oubliée
- Gravité : à corriger avant SS01.
- Preuve : `crm/views_assistant.py:182-185`, fonction `prochaines_touches`, trie par `lead_id`, `due_at` (vides en dernier), `due_date`, `ordre`. Ni `TACHES.md` ni `FRONTIERE.md` ne citent ce fichier (`grep "views_assistant"` : 0 ligne).
- Effet : le « Fini quand » dit « le test nomme les huit copies ». La neuvième peut diverger sans que rien ne le voie.
- À coller dans « À faire » : « … et `prochaines_touches` (`crm/views_assistant.py`). » Dans « Fini quand » : « le test nomme les neuf copies ». Dans L5S-024, « Attention » : « `views_assistant.py` n'est pas dans nos fichiers : ne pas le modifier, demande NEUVE pour qu'il lise `ordre_prochaine_touche()` ».

### CT-02. L5S-012 (SS04) : le seuil « au moins 90 lignes » n'est pas atteint par le déplacement
- Gravité : à corriger avant SS04.
- Preuve : le bloc à déplacer va de `crm/cadence_views.py:1445` à `1531`, soit 87 lignes, dont il faut retirer la ligne d'import gardée. Seuls des imports devenus inutiles pourraient combler l'écart.
- À coller : « `cadence_views.py` perd au moins 80 lignes ».

## 2. Tâches qui cassent quelque chose ou ne peuvent pas aboutir

### CT-03. L5S-048 (SS18) : une régression, et un « Fini quand » impossible
- Gravité : à corriger avant SS18.
- Régression : la tâche demande que les deux listes de `receivers_cadence.py` lisent `ISSUES_CLIENT_JOINT`, qui contient « visite acceptée » (`crm/cadence_plan.py:952`). Or `receivers_cadence.py:278-283` fait : si joint ou intéressé, motif « joint » ; sinon, si visite acceptée, motif « visite acceptée ». Après la tâche, la seconde branche n'est plus jamais atteinte : l'historique écrit « joint » pour une visite acceptée. Et `kpi_cadences` compte les « joint » en lisant ce texte.
- « Fini quand » impossible : `git grep "'joint', 'interesse'"` trouvera toujours la définition elle-même (`cadence_plan.py:952`), et aussi `cadence_plan.py:943`, `cadence_reperes.py:186`, `suite_touche.py:640`, `783`, `1082`, `tests_suivi_e15_deuxieme_affaire.py:37`. Aucun n'est cité.
- À coller dans « À faire » : « Ne changer que les COMPTES : `ISSUES_JOINT` de `mesure_cadence.py` et la liste de `kpi_cadences`. Les branches de `receivers_cadence.py`, `suite_touche.py` et `cadence_reperes.py` décident d'un comportement : ne pas les toucher. » Retirer `crm/receivers_cadence.py` des « Fichiers ».
- À coller dans « Fini quand » : « un seul jeu de fiches, dont une visite acceptée : cockpit, contrôle et mesure rendent le même nombre ; le motif écrit pour une visite acceptée reste “visite acceptée” ».

### CT-04. L5S-081 (SS28) : « Reporter au retour » décale plusieurs fois le même plan
- Gravité : à corriger avant SS28.
- Preuve : `reporter_prochaine_touche` décale déjà toutes les étapes suivantes du même plan (`crm/cadence_plan.py`, boucle `for suivante in suivantes`, vers 1650). L'appeler « une par une » décale donc plusieurs fois. De plus, avec son réglage par défaut (`compter_report=True`), elle écrit `rappel_convenu_le` (vers 1620) : une étape ordinaire devient un rappel promis, et le compte des reports gonfle.
- À coller : « Un seul appel par fiche et par plan, sur la première étape touchée, avec `compter_report=False`. Aucune étape ne reçoit de `rappel_convenu_le`, aucun `nb_reports` ne monte. » Ajouter au « Fini quand » : « sur un plan de trois étapes, l'écart entre elles est inchangé ».

### CT-05. L5S-052 (SS19) : la cause écrite est fausse
- Gravité : à corriger avant SS19.
- Preuve : `restaurer_lead` (`crm/fiche_ecritures.py:332-359`) appelle `assurer_prochaine_etape_apres_succes`, pas `reprendre_cadence_apres_reouverture`. Le lot « unarchive » passe par la même fonction (`crm/fiche_bulk.py:659-668`). Modifier `cadence_touche.py` ne changerait donc rien à une restauration.
- De plus, le filet rend `None` sur une fiche au Froid (`crm/cadence_filet.py:190`). Le cas « réveil » exigé par le « Fini quand » ne peut pas passer : une fiche en réveil est au Froid.
- À coller : « Fichiers : `crm/cadence_filet.py`, `crm/tests_mry9_arrets.py`, et la table figée si le corps change. À faire : `restaurer_lead` appelle déjà `assurer_prochaine_etape_apres_succes`, qui est chez nous. Écrire d'abord le test des trois cas. S'il est vert, garder le test et ne rien changer. Fini quand : archiver puis restaurer laisse exactement une étape ouverte pour : prise de contact, suivi de devis, fiche sans plan. Une fiche au Froid, signée ou “ne plus contacter” ne reçoit rien. »

### CT-06. L5S-038 et L5S-039 (SS14) : la garde deviendra rouge
- Gravité : à corriger avant SS14.
- Preuve : la garde cherche l'appel à `peut_contacter` dans la fonction qui crée l'étape. Sept fonctions du suivi sont dans sa liste blanche (`scripts/check_garde_contact.py:57-71`). L5S-038 n'en protège que deux ; L5S-039 en retire six. Les quatre autres (`assurer_prochaine_etape_apres_succes`, `initialiser_plan_relance`, `poser_touche_signal`, `_poser_etape_passation`) feront échouer la garde.
- À coller dans L5S-038 : « … dans ces six fonctions : `_poser_etape_de_filet`, `_poser_etape_visite`, `assurer_prochaine_etape_apres_succes`, `initialiser_plan_relance`, `poser_touche_signal`, `_poser_etape_passation`. » Ajouter aux « Fichiers » : `crm/cadence_initialisation.py` (neuf), `crm/cadence_signaux.py`, `crm/cadence_reponses.py`. SS14 dépend aussi de SS08, qui déplace `initialiser_plan_relance`.

### CT-07. L5S-050 (SS19) : la règle ne poserait jamais rien
- Gravité : à corriger avant SS19.
- Preuve : le motif d'arrêt est toujours obligatoire (`crm/cadence_views.py:1798-1802`). Or le « Fini quand » accepte « arrêt avec motif » comme décision. Tout arrêt est donc déjà une décision, et l'étape « Décider la suite » n'est jamais posée.
- À coller : « Tout arrêt à la main sur une fiche encore ouverte (ni signée, ni perdue, ni au Froid) pose “Décider la suite”. Fini quand : après l'arrêt, la fiche a une étape ouverte, ou elle est signée, perdue avec motif, ou au Froid avec raison. » Si l'on veut des motifs qui dispensent de cette étape, c'est un choix de fond : le marquer « Reda ».
- Ajouter la dépendance SS05 : `cadence_lead_views.py` y naît.

### CT-08. L5S-162 (SE20) : « route existante de reprise » introuvable
- Gravité : à corriger avant SE20.
- Preuve : la liste des `url_path` de `cadence_views.py`, `leads_views.py` et `views.py` ne contient aucune route de reprise. Les plus proches sont `relance/initialiser` (une fiche) et `liste-froide` (prend un nombre de fiches, pas une fiche choisie). `reprendre_cadence_apres_reouverture` ne fait rien sur une fiche au Froid (`crm/cadence_touche.py:88`).
- À coller : « “Reprendre” appelle `POST leads/<id>/relance/initialiser/` ; vérifier d'abord, par un test serveur dans SS20, que la fiche quitte le Froid et garde une étape ouverte. Sinon, tâche serveur NEUVE dans SS20. »

### CT-09. L5S-024 (SS09) : le contrôle par `grep` donne une fausse réponse
- Gravité : à corriger avant SS09.
- Preuve : la recherche sur une ligne trouve encore `crm/parcours_suivi_outils.py:563`. Elle ne voit pas les copies coupées sur deux lignes : `cadence_placement.py:528`, `cadence_selectors.py:413` et `1145`, `views_assistant.py:183`. Le contrôle peut donc être vert alors que des copies restent.
- À coller : « Fini quand : le test de SS01 est vert sans modification ; `git grep -n "asc(nulls_last=True)" -- backend/django_core/apps/crm` est collé dans la PR et chaque ligne restante est nommée avec sa raison (`views.py`, `views_assistant.py`, `parcours_suivi_outils.py`, et les tris qui ne sont pas “prochaine étape” : `cadence_selectors.py:469`, `840`, `1586`). »

### CT-10. L5S-033 (SS12) : 27 fichiers de test lisent ces noms, un seul est cité
- Gravité : à corriger avant SS12.
- Preuve : `git grep -lE` sur les dix noms, dans les tests : 27 fichiers. Le « Fini quand » accepte aussi « gardé avec sa raison » pour chaque nom : il est vrai sans rien faire.
- À coller : « Fichiers : ajouter “les tests qui lisent ces noms (27 le 27/12/2026, liste par `git grep` collée dans la PR)”. Fini quand : les dix noms sont absents de `git grep`, sauf ceux de cette liste fermée : … ; aucune attente de test changée. » Vu la taille, en faire une PR à part.

### CT-11. L5S-034 (SS12) : la tâche promet plus que ses fichiers
- Gravité : à corriger avant SS12.
- Preuve : le « Fini quand » dit « aucun prénom dans nos fichiers serveur », mais quatre fichiers sont cités. Il en reste dans `cadence_messages.py:207`, `cadence_placement.py:74`, `cadence_plan.py` (150, 1005, 1240, 1445, 1482, 1488, 1713), `cadence_reperes.py` (194, 536), `cadence_reponses.py:1510`, `cadence_selectors.py` (203, 635, 741, 1161), `cadence_signaux.py:219`, `serializers_cadence.py` (71, 348), `delegation.py:2`.
- Piège : la table figée calcule l'empreinte avec la description de la fonction. Changer celle d'un nom figé la rend rouge. C'est le cas d'au moins `_nom_affiche_conseiller`, `_refus_cadence`, `_materialiser_touche_suivante`, `cloturer_cadence`, `demarrer_cadence_contact` et `arreter_cadence`.
- À coller : ajouter ces fichiers et `crm/golden/services_split_ast.json`, avec « Attention : une description fait partie de l'empreinte ; seules les lignes de ces noms changent. »

## 3. Règles du dépôt et des standards

### CT-12. La table figée manque dans une douzaine de tâches
- Gravité : à corriger avant chaque lot.
- Preuve : `crm/tests_services_split_golden.py:114` calcule l'empreinte de la fonction entière. Les tâches suivantes changent le corps d'un nom figé sans citer `services_split_ast.json` : L5S-035, 036, 040, 046, 052, 055, 057, 058, 067, 071, 087, 088.
- À coller une seule fois dans « Comment s'en servir » : « Toute tâche qui change le corps ou la description d'un nom de cette table met à jour sa ligne dans le même commit, même si “Fichiers” ne le dit pas. Un nom retiré change aussi le total. »

### CT-13. Les règles nouvelles oublient l'oracle du cockpit
- Gravité : à corriger avant SS16, SS18, SS20, SS26 et SS27.
- Preuve : `docs/claude-memory/cockpit-controle-suivi.md` demande : toute règle nouvelle se pose d'abord dans le contrat, puis dans le serveur ET dans l'oracle (`crm/cockpit_oracle_outils.py`). L5S-043, 048, 056, 073, 074, 077 et 079 changent des nombres du contrôle sans le lister. L5S-074 l'exige même dans son « Fini quand ».
- À coller dans ces tâches, « Fichiers » : `crm/cockpit_oracle_outils.py`. Règle : l'oracle recalcule sans importer la fonction testée.

### CT-14. Réponses et gestes nouveaux hors de la table du parcours
- Gravité : à corriger avant SS25, SE13 et SE14. Contredit une décision du fondateur.
- Preuve : `docs/claude-memory/suivi-commercial-table-parcours.md` : une seule table, `relances/parcours_suivi.json`, « jamais par une liste écrite à part dans un écran ou un test ». L5S-071 élargit les réponses acceptées en déconseillant de toucher la table ; L5S-135 écrit une table « canal × ancienneté » dans `gestesLigne.js` ; L5S-140 écrit quatre réponses dans l'écran. `scripts/generer_guide_suivi.py`, qui refait le guide de la commerciale, n'est cité nulle part.
- À coller dans L5S-071 : « Écrire les réponses nouvelles dans `parcours_suivi.json` et son outil, dans le même commit, puis refaire le guide par `scripts/generer_guide_suivi.py`. » Dans L5S-135 et 140 : « les codes et libellés viennent de `parcours.js` ; l'écran choisit seulement lesquels montrer ».
- Dans L5S-140, ajouter : « l'avertissement qui accompagne “ne plus contacter” aujourd'hui reste affiché ».

### CT-15. Trois lots mal typés (S-46)
- Gravité : à corriger avant ces lots.
- SS13, L5S-037 (`NETTOYAGE`) change le résultat de `lot_reactivation` : c'est un DÉFAUT, dans une PR à part.
- SE08, L5S-117 (`NETTOYAGE`) retire le champ visible « Type de visite » : c'est un ÉCRAN, dans une PR à part.
- SS10, L5S-026 (`RANGEMENT`) crée une fonction neuve ; S-46 l'interdit dans un rangement. Écrire le type « NETTOYAGE » (nouveau service, comme L5S-025).

### CT-16. L5S-019 (SS07) : « tels quels » et une signature différente
- Gravité : à corriger avant SS07.
- Preuve : la tâche dit de déplacer les corps « tels quels », mais vers des fonctions qui prennent la liste des étapes et rendent un dictionnaire. Ce sont deux gestes. Ni SS06 ni SS07 n'écrivent les deux temps (S-16).
- À coller dans l'en-tête de SS06 et SS07 : « Deux commits au moins : d'abord le déplacement, corps identiques ; ensuite le passage à la lecture par lot. »

### CT-17. SE04 réunit des doublons dans un RANGEMENT (S-38)
- Gravité : à corriger avant SE04.
- Preuve : S-38 : réunir des doublons est un lot à part, avec ses tests. SS13 fait la même chose et porte le type NETTOYAGE.
- À coller : type « NETTOYAGE » pour SE04, et dans L5S-109 : « figer d'abord les valeurs de `heureCasa` et `jourTitre` à 23 h 30 et 0 h 30 ».

## 4. Ordre et dépendances

### CT-18. Dépendances manquantes
- Gravité : à corriger avant chaque lot. Le tableau n'a aucun cycle et aucun lot placé avant ce dont il dépend, mais ces fichiers ou champs naissent dans un lot non cité :

| Lot | Ajouter | Pourquoi |
|---|---|---|
| SS14 | SS08 | `cadence_initialisation.py` (CT-06) |
| SS19 | SS05 | `cadence_lead_views.py` (L5S-050) |
| SS31, SS33 | SS06 | `geste_touche.py` (L5S-086, 091) |
| SS34 | SS20 | `controle_listes.py` (L5S-095) |
| SE12 | SS26 | `faites_aujourdhui`, `restantes` (L5S-076, lus par L5S-130) |
| SE16, SE29 | SE14 | `PanneauReponse.jsx` (L5S-147, 185) |
| SE19 | SE13 | `gestesLigne.js` (L5S-159) |
| SE22 | SS26 | `suite_demain` (L5S-169) |
| SE26 | SE03 | `lexique.js` (L5S-179) |

- Conséquence : SE19, SE20 et SE21 restent libres de la PR 1752 ; SE12 attend maintenant SS26, donc SS19 et SS20.

### CT-19. `fenetre_du_jour` n'arrive pas jusqu'à la file (L5S-146, SE16)
- Gravité : à corriger avant SE16.
- Preuve : seul le panneau d'appel la sert (`crm/panneau_appel.py:990`). Aucune tâche serveur ne l'ajoute à la file. Le repli `feriesMaroc.js` ne connaît ni les heures réglées ni les congés de la société.
- À coller dans L5S-061 : « le bloc `file` porte les prochains jours ouvrés et leur fenêtre, lus par `horaires.fenetre_du_jour` ». Fichier `crm/file_suivi.py`.

### CT-20. Lots voisins : le module des routes a changé de nom
- Gravité : à corriger avant SS05.
- Preuve : le cahier de la session fiche fait écrire L5F-031 dans `crm/cadence_views.py`, alors que notre SS05 prévoit `crm/cadence_lead_views.py`. L5F-032 écrit dans `cadence_plan.py`, que SS08 découpe au même moment.
- À coller dans L5S-015 : « Prévenir aussi que L5F-031 vise `crm/cadence_lead_views.py` et non `cadence_views.py`, et que L5F-032 passe avant ou après SS08, jamais pendant. »

## 5. « Fini quand » à réécrire

### CT-21. L5S-058, 087, 040, 118 : une condition vague ou toujours vraie
- Gravité : à corriger avant ces lots.
- L5S-058, « Corriger ce qui refuse à tort » : écrire « Fini quand : cinq annulations acceptées sur cinq ; les refus attendus sont ceux des onze cas de SS03, listés ».
- L5S-087, « annulable ou prévenu » : écrire « Fini quand : mise au Froid, suivi arrêté et étape avancée s'annulent (trois tests) ; les huit autres cas rendent `possible: false` avec un motif non vide ».
- L5S-040, « refusé, ou la fonction n'existe plus » : choisir avant de coder. Proposition : la brancher ; si elle est retirée, c'est un NETTOYAGE à part.
- L5S-118, « retiré ou justifié » : écrire la liste attendue des noms retirés et des noms gardés.

### CT-22. L'ERP d'essai et la file de 393 lignes ne sont expliqués nulle part
- Gravité : à corriger avant SE12 (premier contrôle E).
- Preuve : le contrôle E demande trois files, vide, 20 et 393 lignes. `TACHES.md` ne dit ni comment ouvrir l'ERP d'essai ni qui crée le jeu. Les sessions « ne connaissent rien d'autre ».
- À coller dans le contrôle E : la commande qui ouvre l'ERP d'essai, et une tâche neuve dans SE02 ou SS01 : « commande de jeu d'essai : 0, 20 et 393 étapes, noms inventés, numéros en 06 00 00 00 NN, aucun envoi possible ».

## 6. Fichiers oubliés et cas non dits

### CT-23. Champs « Fichiers » incomplets
- Gravité : à corriger avant ces tâches.

| Tâche | Ajouter |
|---|---|
| L5S-025 | `crm/tests_cockpit_file.py` |
| L5S-026 | `crm/tests_mry10_journal_rappel.py` |
| L5S-055 | `crm/cadence_reperes.py` (la fonction d'écriture y est demandée) |
| L5S-063 | le fichier du « report en lot » dont parle son « Fini quand » |
| L5S-100 | `relances/PanneauScriptAppel.test.jsx` (exigé par son « Attention ») |
| L5S-112 | `relances/envoiFait.js` (neuf), `scripts/check_choices_declares.py` |
| L5S-182 | les quatre autres suites : le texte dit « ses cinq suites », une seule est citée |

### CT-24. L5S-135 (SE13) : où vont « Pas joint » et « Il a répondu » sur un vieux retard ?
- Gravité : à corriger avant SE13.
- Preuve : à 5 jours ouvrés, la ligne montre Appeler ou WhatsApp, Confier, Classer, Reporter. Le texte ne dit pas où passent les deux issues. La maquette a justement ce défaut (`maquette/VERDICT.md`, D4 : une fausse annonce du geste).
- À coller : « Les gestes remplacés passent en tête du menu “Plus”. Après Appeler ou WhatsApp, l'annonce dit “sous Plus”. »

### CT-25. L5S-030 (SS11) attend une autre session dans un lot « à lancer ensuite »
- Gravité : à corriger avant SS11.
- Preuve : la tâche attend la demande D4, alors que SS11 doit partir tôt pour débloquer L5F-072. Les deux s'attendent l'un l'autre.
- À coller : sortir L5S-030 de SS11 et la mettre à la fin, dans SS34, avec « après L5F-072 ».

### CT-26. La « première relance » que la session fiche nous renvoie
- Gravité : à corriger avant SS19.
- Preuve : le cahier voisin (`TACHES-fiche.md:881`) renvoie au suivi la question des huit relances posées dès la création. `TACHES.md` n'a aucune tâche dessus (0 ligne pour « huit relances » ou « première relance »).
- À coller : une tâche, ou une ligne « refusé, parce que … » dans la partie « Hors tableau ».

## 7. Mineur

- **CT-27. Adresse des standards.** Les règles S-xx sont sur la branche `claude/loving-mclaren-fe7288` ; `STANDARDS-SUIVI.md:9` le dit, `TACHES.md` non. Et `TACHES.md` n'est pas sur `main` (`git cat-file -e` : absent). À coller en tête : « Ce dossier vit sur `origin/claude/l5-crm-suivi-notes`. Règles S-xx : `git show origin/claude/loving-mclaren-fe7288:docs/audits/l5-crm-fiche/STANDARDS-CODE.md`. »
- **CT-28. Liste de la PR 1752 incomplète.** Elle change aussi `cadence_filet`, `cadence_messages`, `cadence_plan`, `cadence_reperes`, `cadence_reponses`, `cadence_touche`, `cadence_visite`, `cockpit_equipe`, `mesure_cadence`, `panneau_appel`, `portee_selectors`, `scripts/check_garde_contact.py`, et côté écran `PlanifierVisiteModal.jsx`, `ToucheMessageDialog.jsx`, `fusionSuivi.js`, `ControleSuiviPanel.jsx`, `RelancesDuJourWidget.jsx` (`git diff --numstat`). SE03, SE04, SE09 et SE10 touchent plusieurs de ces fichiers sans attendre : changements courts, et relire sa version avant de pousser.
- **CT-29. Propriétaire de D15 et D18.** `TACHES.md:1336` et `1339` disent « session fiche » ; `FRONTIERE.md` les adresse au propriétaire de l'entrée des leads et de « Ma file ».
- **CT-30. SS28 demande une ligne de `urls.py`** (demande neuve) mais est rangé sous « Après la PR 1752 ». L'ajouter à « À la fin, sur demande acceptée ».
- **CT-31. Code lu par des tests seulement, sans tâche.** `_FILET_JOINT_LIBELLE_ANCIEN` (`cadence_reperes.py:267`) et `_LIBELLES_FILET` (`:372`) : aucun lecteur hors tests. À joindre à L5S-033. `releve_reactivation` (`mesure_cadence.py:1011`) est à vérifier avec L5S-037.
- **CT-32. Deux surprises de `comprendre/01` (section 11) sans tâche ni refus écrit.** L'issue n'est pas vidée après une annulation (point 5). `retirer_chaine_apres_acceptation` annule sans date (point 6). À mettre dans SS21, ou dans « Hors tableau » avec la raison.
- **CT-33. Doublons d'écran sans tâche** : `CANAL_LABELS`, `PERIODES`, `BasculeReplie`, `ArreterCadenceControl` (0 ligne dans `TACHES.md`).
- **CT-34. `nombre_reveils_permis`** n'est nommée par aucun test (`comprendre/01`, 10.3) et L5S-021 la déplace. Ajouter un cas dans L5S-008.

## 8. Ce qui est juste

- **Frontière** : par script sur les 196 tâches, aucun fichier interdit dans « Fichiers », et rien de contraire dans le texte. Les lignes de `urls.py` nécessaires sont marquées « demande ».
- **Chemins** : aucun fichier cité absent sans la mention « neuf », aucun « neuf » déjà présent. Les noms cités existent dans un des fichiers cités, sauf ceux annoncés comme neufs.
- **Ordre** : 63 lots, aucun cycle, aucun lot de plus de 5 tâches, aucun fichier partagé entre les deux files. Les lots de GEL précèdent les rangements qu'ils protègent.
- **Rangement** : aucun décorateur Celery ni `@receiver` déplacé ; aucun rangement non bloqué ne change un des treize noms gelés.
- **Couverture** : 79 exigences sur 79 ont leur tâche dans le tableau, sans écart avec les étiquettes.
- **Règles du dépôt** : étapes lues dans `STAGES.py`, aucun envoi réel dans un essai, aucun raccourci qui ferme ou archive. Vrai téléphone et production seulement dans les tâches « à part ».

## 9. Ce qui a été contrôlé, et ce qui ne l'a pas été

- **196 tâches** : passées au script (frontière, chemins, noms, dépendances, couverture) et lues en entier.
- **Environ 60 tâches** : confrontées au code à la main, surtout côté serveur.
- **Plus de 25 exigences** : texte de la synthèse comparé au texte des tâches, dont celles de la section 1.
- **Pas contrôlé** : aucun test lancé, donc aucun « rouge » ou « vert » annoncé ici n'est observé, sauf `check_garde_contact.py`, vert sur le code actuel. La plupart des tâches d'écran SE12 à SE29 portent sur des fichiers neufs : seuls leurs appuis existants ont été vérifiés. `BRIEF-MAQUETTE.md` n'a pas été lu. Le cahier voisin n'a été lu que par sa table des lots et ses lignes sur le suivi. Je n'ai pas vérifié si la restauration laisse déjà une étape dans les trois cas de CT-05.

## 10. Facultatif

- L5S-163 : dire que la liste montrée et la prise peuvent changer entre deux clics ; L5S-083 le couvre côté serveur.
- L5S-092 : un compteur « sans nom de personne » et un repère « par appareil » (L5S-150) sont deux choses ; une phrase éviterait la confusion.
- Donner à chaque lot d'écran la réponse d'exemple (`contract_samples/`) qu'il lit : les deux sessions pourraient avancer sans s'attendre.
