# Chantiers L5, lot 3 — rapport du lot `fiche` (24/12/2026)

Branche `lane/l5ch3-fiche`. TEMPS B FAIT côté écran (fusion de `dev-l5-chantiers-lot3` : 6188dad6f2). Contrats lus : `origin/lane/l5ch3-srv-terrain` (99f54bc42f), `origin/lane/l5ch3-srv-fiche` (085909c052), `chantier_changer_statut.json` (déjà intégré).
**Routes ACHT1902 et ACHT1903 servies depuis le pli ca008295aa.** Mon écran a été comparé au code du serveur (`views/confirmation_pose.py`, `views/photos_client.py`, `photos_client.py`) : chemins, corps envoyés (`{date}`, `{decision}`), clés et refus concordent, aucun changement d'écran nécessaire. Comparaison par lecture ; toujours pas joué contre un vrai serveur.

## Temps B, par tâche
| Tâche | Commit | Ce qui est construit | Tests |
|---|---|---|---|
| ACHT1902 | 9a46aa29d4 | Cinquième ligne « Le client a confirmé » (en attente / au téléphone ou par son lien, avec le jour / propose le …). « Noter l'appel », si `peut_confirmer`, demande une confirmation puis envoie la date servie ; un 409 est dit avec sa phrase et l'état relu. Fil et fiche relus après la coche. | PretAPoser (5), FicheChantier (2) |
| ACHT1903 | 04469be8e6 | Bloc « Photos pour le client » dans le fil, seulement si des photos sont proposées : voir en grand, Accepter, Retirer. « Prévenir le client » : message relu, puis WhatsApp par `lien-whatsapp` (409 si le client est opposé). Aucun envoi automatique. | PhotosDuClient (7) |
| ACHT1500 / 1428 | 16aa3b1d1f | Champ « Statut » : le Directeur se voit offrir les étapes suivantes ; dialogue commun par l'intercepteur, rien de réécrit. « Marquer réceptionné » refusé disait un message générique : il dit la phrase du serveur. | cht22 (4) |
| ACHT1510 | 53ffe9a62a | Aucune clé renommée. Neuve : `prochaine_echeance.pourcentage`, affiché sans être doublé quand le libellé le porte. Le reste (dépensé, dates et mentions de la frise, suivi par, accès, puissance) était déjà lu. | ArgentChantier (1) |
| relevé en passant | 04469be8e6 | Erreur « entrées plus anciennes » du fil : écrite en blanc sur blanc, corrigée (`--ch-refus`). | non testé |

ACHT1428 : l'émission du PV part de `ContratsChantier.jsx` et `ReceptionChantier.jsx` (hors de mes fichiers) ; lu dans le code, le premier rend `detail` et le dialogue vient de l'intercepteur. Pas de test ajouté.

## Tour 10 (verdict sur `306cc47fd7`), dernière poussée
**Clé manquante pour T10-1 : aucune.** Le point `dossier_82_21` de `pret_a_poser` suffit.
| Point | État | Détail |
|---|---|---|
| T10-1 dossier « Non concerné » dit | FERMÉ | Le calcul local (`PretAPoser.aTrancher`, tiré de `regime_suggere`) est supprimé ; chaque point et le compteur sont lus tels que servis. Le second calcul local (matériel sans article, T7-5) est retiré aussi : le serveur sert maintenant ces phrases. |
| T7-4 Régime à côté de Statut (73) | FERMÉ | Les deux champs lisent le même verdict servi : « À renseigner » tant que personne n'a répondu, « Non concerné » quand c'est dit. Avant, choisir « Non concerné » n'était pas une modification et ne partait donc jamais ; c'est maintenant une réponse envoyée. |
| T6-3 seconde alerte du bandeau | AU PLAN, SERVEUR | Servir `sans_nouvelle_jours` et `reserves_ouvertes` au détail aussi. |
| Fil « Date de pose à fixer » | AU PLAN, SERVEUR | Phrase écrite par `activity.log_passage_a_planifie`, mise en détail par `fil_chantier._passages_a_planifie` ; l'écran la rend telle quelle. |
| T10-2 | AU PLAN, NON EXAMINÉ | Texte du verdict non reçu par cette lane. |
| T10-3 | AU PLAN, NON EXAMINÉ | Texte du verdict non reçu par cette lane. |

## Tour 8 (24/12, verdict sur `6fbe5d202a`)
| Point | État | Détail |
|---|---|---|
| T8-1 renvoi vers la fiche commerciale | FERMÉ | La fiche lit `client_site.motif` et `client_site.peut_appeler`, servis à tous les profils : même motif pour tous, aucun renvoi. Le second appel (`lien-whatsapp` à l'ouverture) est retiré. Clé absente : boutons fermés, « Vérification du contact impossible ». Un client joignable redevient joignable pour tous les profils (Commercial, Admin Ventes compris). |
| T6-3 seconde alerte du bandeau | ATTEND LE SERVEUR | Le bandeau utilise déjà la ligne d'état de la carte (`EtatCarte`). Ses secondes lignes viennent de `sans_nouvelle_jours` et `reserves_ouvertes`, encore dans `_CLES_LISTE_SEULEMENT` (`serializers.py`). |
| « Planifié » écrit deux fois | FERMÉ AU SERVEUR (`b0282e4c2d`) | `fil_chantier._passages_a_planifie` fond les deux lignes. Une pile antérieure à ce commit montre encore le doublon. |
| F-10 | PAS À CETTE LANE | `PlanificationPage.jsx`, lot planning. |
| `check_duplicats_litteraux` | VERT (`db556461c3`) | `ChoixTechnicien.jsx`. |

## Tour 7 : liste complète (24/12, verdict sur `ff56ad77f1`)
| Point | État | Détail |
|---|---|---|
| T6-1 (MAJEUR) Admin Ventes | FERMÉ (`e2dfc84160`) | Voir la section suivante. |
| T7-3 « Accès réservé » puis « 0 photo » | FERMÉ SUR LA FICHE (`599df6438d`) | Un profil sans code du module lit à qui demander ; `ChantierPhotos` n'est plus monté, donc ni appel ni compteur. Pour tout autre refus, le compteur est dans `ChantierPhotos.jsx`, pas à cette lane. |
| T7-2 masque du fil | RIEN À CORRIGER À L'ÉCRAN | Le fil n'affiche que `titre`, `detail`, `auteur` et `vignettes` de `/fil/`. « Historique » affiche `/historique/`, une autre route : le masque doit y être posé aussi. |
| T7-4 dossier réseau | FERMÉ À L'ÉCRAN | « Statut du dossier » lit « À renseigner » pour la valeur de départ `non_concerne`, comme « Prêt à poser » (`verdict_du_dossier`). La Réception reste au serveur (pièce `dossier_8221`, `services.py` vers 3773). |
| T7-5 « Matériel complet » sans matériel | FERMÉ | Point acquis sans nombre : « Aucun matériel à livrer » si toute la liste est au catalogue (prestations), « Liste du matériel · à renseigner » si elle est vide, non servie ou contient une ligne libre : le serveur ne compte pas ces lignes, dire « rien à livrer » serait faux. Il sert encore `ok: true` dans ces cas (`prochaine_action._assembler`), contre la règle écrite dans `comptes_materiel`. |
| T7-6 Interventions à 390 | FERMÉ | Une carte par intervention sous 768 px ; à 390 et 360, rien ne dépasse. |
| T6-3 bandeau du 82 | ATTEND LE SERVEUR | `sans_nouvelle_jours` est encore dans `_CLES_LISTE_SEULEMENT` (`serializers.py`). |
| « Planifié » écrit deux fois | AU SERVEUR | `services.changer_statut_chantier` appelle `activity.log_changes` (ligne « Statut ») puis `activity.log_passage_a_planifie` (la note). |
| F-10 « Replanifier » à 1440 | PAS À CETTE LANE | `PlanificationPage.jsx`, lot planning. |

## Tour 7 : client opposé, Admin Ventes (24/12)
**Cause, dans mon code** (pas le 403) : je lisais `peut_modifier: false` comme « numéro déjà filtré par le serveur ». Or le serveur ne filtre que pour le rôle Technicien (`telephone_servi_au_terrain`) ; l'Admin Ventes, le Commercial et tout profil sans écriture reçoivent aussi `peut_modifier: false`, avec le numéro. Mes phrases « FERMÉ » du tour 6 (T6-1, P46-01) étaient donc fausses pour eux.
**Corrigé** : seul le Technicien garde ce raccourci, à son nom de rôle, comme le serveur. Garde inconnue ou illisible : boutons fermés, « Vérification du contact impossible… ».
**Preuve** : chaque rôle du registre avec ses codes réels, aux trois paliers, client opposé : aucun lien `tel:` ni `wa.me`. Le même test sur l'ancien code donne 30 échecs.
**Clés manquantes au détail (serveur fiche)** : `client_site.peut_appeler` (booléen) et `client_site.motif` (texte ou null), servies à TOUS les profils, même forme que `journee_terrain.contact_site`. Avec elles, le second appel disparaît et un profil sans `lien-whatsapp` pourra joindre un client qui l'accepte ; aujourd'hui ses boutons sont fermés pour tous les clients.

## Rejeu des droits du tour 6 : ce qui est fait (24/12)
| Point | État | Détail |
|---|---|---|
| P46-01 client opposé (MAJEUR) | FERMÉ (`b8eb911985`) | Voir T6-1 : la pile relue (`3d3e6c5a89`) est antérieure à ce commit. |
| P46-05 onglet Photos, Admin Ventes | FERMÉ | Sans code du module Chantiers (même règle que le serveur, `module_refuse`), l'onglet dit à qui demander les photos et n'appelle plus la route. Vaut aussi pour le Commercial. |
| P45-07 « Ouvrir le planning » | FERMÉ SUR LA FICHE | Il faut aussi `installation_gerer` et `intervention_gerer`, comme pour planifier : ni bouton de la prochaine action, ni « Ouvrir la planification » sinon. Le bouton des CONFLITS est sur « Aujourd'hui » (`AujourdhuiChantiers.jsx`, vers 340 et 634), pas à cette lane. |
| P43-07 prestation sous « Le matériel livré » | PAS À CETTE LANE | Procès-verbal de livraison (PDF du serveur). |

## Tour 6 (Fiche PROCHE) : ce qui est fait (24/12)
| Point | État | Détail |
|---|---|---|
| T6-1 client opposé (MAJEUR) | FERMÉ (`b8eb911985`) | `useContactClient` : une seule réponse pour toute la fiche, celle de `lien-whatsapp`. Refus : « Appeler », « WhatsApp », ☎ de l'Aperçu, rappel de pose et « Prévenir le client » (photos) sont fermés ; le motif servi est écrit à côté, Directeur compris, sans passe-outre. Rien n'est offert avant la réponse. La ligne d'intervention n'offre aucun contact. |
| T6-2 dossier réseau | FERMÉ À L'ÉCRAN | Bouton « Ouvrir le dossier réseau » pour qui peut écrire : l'Aperçu s'ouvre, « Statut du dossier » a le focus (ou le bouton du dossier réglementaire lié). Divergence avec la Réception du 73 : AU SERVEUR, voir plus bas. |
| T6-5 menu « … » à 390 | FERMÉ | Calé sur la largeur de l'en-tête sous 768 px ; mesuré de 24 à 366 px sur 390, de 24 à 336 sur 360. |
| T6-3 « sans nouvelle depuis 9 jours » | ATTEND LE SERVEUR | L'en-tête l'affiche dès que le détail sert `sans_nouvelle_jours` (test) ; la clé n'est servie qu'à la liste. |
| T6-6 miniatures du fil | FERMÉ | Chaque miniature s'ouvre en grand. |
| F-12 « Planifié » nu | FERMÉ | À venir : « date à fixer », ou « à venir » si la pose a déjà une date. |
| F-10 mots de « Replanifier » à 1440 | PAS À CETTE LANE | `PlanificationPage.jsx` (`DialoguePlanifier`), lot planning. |
| Passage écrit deux fois au fil | AU SERVEUR | Voir plus bas. |

**À envoyer au serveur**
1. Contact : ajouter au détail, dans `client_site`, `peut_appeler` et `motif` (même forme que `journee_terrain.contact_site`). Sans elles, un profil qui voit le numéro mais n'a pas `lien-whatsapp` (Commercial, par exemple) ne peut pas être vérifié : la fiche ferme les deux gestes, même pour un client joignable, et renvoie à la fiche commerciale. Le Technicien face à un opposé n'a ni numéro ni bouton, mais pas de motif non plus.
2. Loi 82-21 : la fiche lit `verdict_du_dossier` (`carte_chantier.py`, « Non concerné » par défaut = « à renseigner »). La Réception lit la pièce `dossier_8221` (`reference`, `present`) de `services.py` vers 3773, qui écrit « Non concerné » et `present: true` quand le dossier n'est pas requis.
3. `sans_nouvelle_jours` : dans `serializers.py`, la passer de `_CLES_LISTE_SEULEMENT` à `_CLES_DETAIL_ET_LISTE`.
4. Doublon : `services.py` vers 6097, `activity.log_changes` écrit le changement de statut, puis `activity.log_passage_a_planifie` écrit la même chose en note.

**Contrôles** : lot fusionné, vitest chantiers + styles + api 1 662 verts, eslint sans erreur, `InstallationDetail.jsx` à 2 235 lignes, rendu Chromium à 360, 390 et 1440 sur données d'exemple. `npm run test:unit` : relancé sur l'état final, résultat donné dans le message de fin de tour (une première passe, coupée par la fusion du lot, ne compte pas).

## Réserves du cochage à l'aveugle (ACHT1503, ACHT1510) : ce qui est fait (24/12)
| Réserve | État | Détail |
|---|---|---|
| ACHT1503 listes de techniciens | FERMÉ SUR LA FICHE | Les deux listes de l'onglet Interventions (ajouter, éditer) affichent le `nom` servi par `crm/assignable-users/`, jamais l'identifiant ; un cas de test par liste, sur l'exemple du contrat. **`SuiviGpsPage.jsx:162` et `:328` : pas fait**, ce fichier n'est dans aucun brief du lot (à envoyer à la session transverse ; même clé `nom`, déjà servie). |
| ACHT1510 « Signé » sans date | ÉCRAN PRÊT, ATTEND LE SERVEUR | La frise dit « à renseigner » sous « Signé » quand la date servie est nulle (« date non notée » reste pour une autre étape, peut-être sautée). Mais la date de création vient du SERVEUR : `backend/django_core/apps/installations/entete_chantier.py`, fonction `_date_atteinte`, les deux lignes qui rendent `inst.date_creation`, et la docstring du module. Tant qu'elles restent, l'écran reçoit une date et l'affiche : il ne peut pas la reconnaître. |

## Rejeu des droits du tour 5 (P45-03, 05, 06, 07) : ce qui est fait (24/12)
| Point | État | Détail |
|---|---|---|
| P45-03 « Supprimer » une intervention | FERMÉ SUR LA FICHE | Onglet Interventions, une action par ligne, pour le seul Directeur (`useEstDirecteur`), à tout état. La confirmation dit type, date et état, et avertit pour une pose à venir. Signée ou validée : le dialogue commun « Passer outre » s'ouvre ensuite et demande le motif. Le serveur garde une note au fil du chantier. **Écran Interventions : pas fait**, il n'est pas dans les fichiers de cette lane. |
| P45-05 état et confirmation d'annulation | FERMÉ | Colonne « État » sur chaque ligne (« Annulée » comprise). L'annulation nomme l'intervention : « Attention, cette pose est encore à venir : Pose du samedi 26 décembre…, état « Prête » ». |
| P45-06 photo cassée | FERMÉ dans le fil et « Photos pour le client » | « Photo non accessible », ou « 4 photos non accessibles » en une phrase. Pas « réservée » : l'écran ne distingue pas un refus d'une panne de réseau. |
| P45-07 « Ouvrir le planning » | FERMÉ | Offert si la garde de la route l'autorise (`LECTURE_CHANTIERS`) ET si `peut_modifier` est servi vrai. Cette garde laisse passer le Technicien (`installation_voir`) : à elle seule elle n'aurait rien retiré. Le rail lui montre toujours « Planning », en lecture. |

**Au serveur, à signaler** : la note de suppression dit seulement « Intervention supprimée : Pose », sans date ni état (`views/intervention.py`, `perform_destroy`).
**Limites** : la suite « Passer outre » puis motif est celle de l'intercepteur commun, lue dans le code et non rejouée ici contre un serveur. `rejeu-p4-5/RAPPORT.md` n'était pas encore poussé : travail fait d'après le message.
**Contrôles** : lot fusionné, vitest 1 602 verts (chantiers, styles, api), eslint sans erreur, gardes `check_tests_source_regex`, `check_ownership`, `check_routes_appelees` et `check_api_shapes` vertes, `InstallationDetail.jsx` à 2 230 lignes, rendu Chromium à 1440 et 390 sans débordement.

## Verdict du tour 5 (Fiche = PROCHE, aucun majeur) : ce qui est fait (24/12)
| Point | État | Détail |
|---|---|---|
| F-12 case vide | FERMÉ | Une étape faite que le serveur sert sans date ni mention dit « date non notée ». |
| N-1 dossier réseau coché | FERMÉ À L'ÉCRAN | « Non concerné » avec un `regime_suggere` servi différent : rond et « à renseigner », et le compteur suit les coches visibles. LIMITE : « non concerné » est aussi la valeur de départ du régime ; un choix volontaire contraire à la suggestion reste donc « à renseigner ». Les listes, elles, comptent encore ce point comme acquis (`carte_chantier.dossiers_en_lot`). Le vrai correctif est au serveur. |
| N-2 « Photos 0 » | CONTRADICTION FERMÉE, COMPTE AU SERVEUR | Deux sources différentes, lues dans le code : `fil_chantier.py` ne compte que les pièces jointes du chantier ; la galerie « Photos pour le client » montre celles des interventions. À zéro, la pastille n'affiche plus de nombre. Un compte commun reste à servir : avec 2 photos au chantier et 3 aux interventions, elle dirait encore « 2 ». |
| Invite de la note à 390 | FERMÉ | « Écrire une note… » au téléphone. |
| « 26 déc.. » | FERMÉ À L'ÉCRAN | Vient du serveur, `confirmation_pose.py`, lignes 314 et 318 (`{_jour(date)}.`). L'écran nettoie aussi les lignes déjà enregistrées. |
| « Planifié » écrit deux fois | AU SERVEUR | `services.py`, vers la ligne 6114 : `log_changes` écrit le changement de statut, puis `log_passage_a_planifie` ajoute une note. Rien masqué à l'écran. |
| F-10 « Technicien », date actuelle | NON FAIT, LOT PLANNING | `DialoguePlanifier` est dans `PlanificationPage.jsx`, fichier du brief planning, interdit à cette lane. |
| F-9 « Émettre » | RIEN À CHANGER ICI | `contrats/ActeEtape.jsx` suit déjà `peut_emettre` : le bouton suivra dès que le serveur appliquera l'étape. |
| F-2 acompte | ATTEND LE CONTRAT | Aucune clé séparée servie dans la branche du lot à ce jour. |
| D-1 | PAS TOUCHÉ | Attend Reda. |

**Vu en passant, non corrigé** : à 390 px, dans le fil, le titre « 9 photos ajoutées » est serré contre ses quatre vignettes et passe dessous.
**Contrôles** : lot fusionné, vitest 1 419 verts (chantiers et styles), eslint sans erreur, gardes `check_tests_source_regex` et `check_ownership` vertes, rendu Chromium à 1440 et 390 avec les données des contrats : positions inchangées à 1440, aucun débordement. Pas de vrai serveur. `verdicts-5/Fiche.md` n'était pas encore poussé : travail fait d'après le message.

## Verdict du tour 4 (Fiche = PROCHE) : ce qui est fait (24/12)
**F-9 : le bouton « Émettre » du Technicien n'a jamais été retiré.** Rien à remettre : la première consigne contredisait D-CHL5-22 (réponse de Reda du 23/12).

| Point | État | Ce qui change |
|---|---|---|
| F-1 fil dit vide | FERMÉ | Trois états : « Chargement du fil… », « Le fil n'a pas pu être chargé. » avec « Réessayer », vide. Une relecture en panne garde le fil déjà lu et le dit. La fiche n'attend plus le fil pour s'afficher. |
| « À l'heure » pendant le chargement | FERMÉ | « Chargement… », neutre. Détail illisible : l'état de la ligne de liste (`etat_carte`), jamais « À l'heure » par défaut quand cet état est servi. |
| F-2 « Acompte reçu 56 700 DH » | AU SERVEUR | Libellé ET montant servis : `pret_a_poser.points[cle=acompte].libelle` et `.valeur`. `prochaine_action.py`, lignes 109-110 : la valeur est `etat['paye_ttc']`, tout l'encaissé. |
| F-3 « Replanifier » à 390 | FERMÉ, RÈGLE À CONFIRMER | Dans « … » : fenêtre à une date (`fiche/ReplanifierTelephone.jsx`), route `planifier-pose` du bureau, refus du serveur dit. L'équipe se change au bureau. Le planning, lui, écrit toujours « la replanification se fait au bureau » sur téléphone. |
| F-4 phrase de 72 | DÉJÀ AU LOT, À REJOUER | `6927f6606c`, absent de la pile relue, sert à la carte la même date qu'à la fiche. Rien changé ici. |
| F-5 « Marquer réceptionné » | FERMÉ | Dialogue de l'ERP : réserves ouvertes nommées, checklist en %. Réserves illisibles : c'est dit. |
| F-6 réserves dans Jalons | FERMÉ | Liste en tête de l'onglet : description, bloquante, responsable, échéance. |
| F-7 pied à 390 | FERMÉ | 69 px au lieu de 276 : « Mettre à jour » et « Fermer » côte à côte ; les autres gestes au-dessus, dans la page. |
| F-8 Article 33 | FERMÉ | Zone de 179 × 44 px. |
| F-10 Replanifier à date vide | FERMÉ pour la date | Part de la journée encore à faire (règle de `planification_pose._pose_ouverte`) ; vide si elle est passée. Le rappel de la date actuelle et le mot « Technicien » sont dans `PlanificationPage.jsx`, lot planning. |
| F-11 frise à 390 | FERMÉ | 296 px au lieu d'environ 450 : une ligne par étape. |
| F-12 pastille « 3 / 5 » verte | FERMÉ | Verte seulement quand tout y est. « Planifié » sans mention : `frise` ne sert ni date ni mention, au serveur. |

**F-9, ce que j'ai vérifié (lecture du code, rien exécuté côté serveur)**
- « Deux fois sur 73 » : deux actes différents (livraison, réception), un bouton chacun.
- **Défaut du serveur** : `documents/contrats/selectors.py::_drapeaux` annonce `peut_emettre` sur la réception sans regarder l'étape, alors que la vue refuse l'émission avant « Installé » (ACHT1428, `views_contrats.py`, 409). Sur 73, en cours, le bouton de la réception mène donc à un refus. Correctif : appliquer la même garde d'étape dans `_drapeaux`.
- **Absent sur 69** : l'écran suit `peut_emettre`. Cause non établie sans les données : droit d'écriture, devis accepté, paiement non enregistré ou autre version déjà émise.
- **Version sans montant** : déjà testée côté serveur, émission, PDF fr et ar, lien et signature (`test_contrats_rendu.py::test_d_chl5_18_emis_remis_et_signe_par_le_lien_sans_montant`), et à l'écran (`ContratsChantier.test.jsx`, « D-CHL5-18 »). Pas de doublon ajouté.
- Ni `documents/*` ni `contrats/*` ne sont à cette lane : rien modifié.

**`/chantiers/<id>`** : aucun lien de ce type trouvé dans `frontend/src` ni `backend/django_core`.
**Contrôles** : vitest 1 333 verts (chantiers et styles), eslint sans erreur, gardes `check_tests_source_regex` et `check_ownership` vertes, `InstallationDetail.jsx` à 2 226 lignes. Rendu dans Chromium à 1440 et 390 px avec les données des contrats : à 1440 les blocs n'ont pas bougé (haut 188, colonne à x = 994, 430 px), aucun débordement. Pas de vrai serveur.
**Sous-agents** : aucun, les corrections touchent les mêmes fichiers. Aucun nouveau fichier de test.

## Garde ATST53 : `styles/chantiers/fiche.test.mjs` supprimé (24/12)
Ce fichier lisait le texte de la feuille de style. Il est supprimé, sans exception ajoutée. Ses points passent dans un test de rendu EXISTANT, `features/installations/fiche/FicheChantier.test.jsx` (« avec la feuille de la fiche ») : la vraie feuille est posée dans la page, le style CALCULÉ des éléments est lu.

- **Couvert** : T3-F1 (adresse longue, les deux boutons), T3-F4 (rang de la fiche sous le voile), T3-F9 (case non étirée). Deux tests, rouges quand les règles sont retirées.
- **Plus couvert par un test** : ombres de la colonne (T3-F3, sous `@media`) et cible de 44 px (`::before`). jsdom n'applique ni l'un ni l'autre ; mesurés dans Chromium au tour 3, à rejuger à l'écran.
- **« Nouveau fichier car »** : rien à citer, la branche n'ajoute plus aucun fichier de test.

## ACHT1512 : la fiche dit la phrase de la carte (24/12)
Part de la fiche FAITE. L'en-tête affiche la ligne d'état de la carte elle-même (`EtatCarte`, `views/KanbanView.jsx`) à partir de `etat_fiche` : même phrase, même couleur, même forme. Avant, seul « à régler » était lu. « À l'heure » ne reste que si le serveur ne sert pas `etat_fiche`.

- **Test** : les quatre exemples de `chantiers_liste_carte.json` sont rendus par la carte, puis servis à la fiche ; phrase et niveau comparés.
- **Écart voulu avec la maquette** : pour Bennani, la maquette dit « À l'heure » ; la fiche dit maintenant la phrase de sa carte. Ceci remplace la note « à trancher » du tour 3.
- **Limites** : l'égalité tient si le serveur sert la même valeur dans `etat_carte` et `etat_fiche`. Le titre de la prochaine action (« Commander le matériel manquant ») reste une consigne servie à part. La relance « Client sans nouvelle depuis N jours » de la carte vient de la synthèse, la fiche ne la reçoit pas.
- **Contrôles** : eslint sans erreur ; vitest 1 219 verts, 1 rouge ; règles CSS 16 verts. En-tête seul rendu dans Chromium à 1440 et 390 px, pas de vrai serveur.
- **Rouge hérité, pas à cette lane** : `ecrans/AujourdhuiChantiers.test.jsx`, « conflit déjà dit par la ligne du matériel ». Même échec sans mes changements, après fusion de `origin/dev-l5-chantiers-lot3`.

## Verdict du tour 3 (Fiche = PROCHE) : ce qui est fait (24/12)
`verdicts-3/Fiche.md` et ses captures n'étaient pas encore poussés : travail fait d'après le message de l'orchestratrice. Branche du lot fusionnée d'abord (`--no-ff`).

| Écart | État | Ce qui change |
|---|---|---|
| T3-F1 fenêtre du rappel | FERMÉ | L'adresse se coupe, un message long défile dans son cadre. Mesuré avec une adresse d'environ 200 caractères : fenêtre de 512 px à 1440, de 358 px à 390, sans débordement, bouton vert entier. Corrigé pour les fenêtres ouvertes DEPUIS LA FICHE (`62-fiche.css`) ; la source commune `components/ApercuWhatsAppDialog.jsx` (Réception, Aujourd'hui, Matériel, factures…) a le même défaut et n'est pas à moi. |
| T3-F2 « Replanifier la pose » | FERMÉ | Dans la rangée d'actions de l'en-tête : le fil remonte à y = 292, comme sur un chantier planifié. Au téléphone, la règle du Planning ne propose pas ce geste (inchangé). |
| T3-F8 n° de série | FERMÉ AUTREMENT, À RELIRE | Le serveur ACCEPTE cette écriture du technicien affecté : le numéro part avec la coche de son étape (`cocher-checklist`). Ni lecture seule, ni second bouton : l'écran dit « Un numéro de série s'enregistre quand vous cochez son étape. » et avertit à la fermeture ET au changement d'onglet, pour tous les rôles. |
| T3-F6 pose commencée | ÉCRAN PRÊT, VIENT AVEC srv-fiche | Lit `equipe_pose.commencee` et `jour` (`19336ac037`) : « pose depuis le 23 déc. · jour 2 sur 4 ». Sans pose aujourd'hui, le début seul. « Replanifier » s'ouvre alors sans date : le premier jour est passé. |
| F3 ombres | FERMÉ | La colonne de droite garde 16 px pour les ombres ; les cartes ne bougent pas (x = 994, 430 px). |
| F4 fond non assombri | FERMÉ | Le voile passait derrière la fiche. |
| F5 détail hors de l'écran à 390 px | FERMÉ | « Ouvrir tout le détail » amène son titre en haut de l'écran. |
| F7 « Signé » sans date | FERMÉ | Sans date saisie, celle que la frise sert. |
| F9 cases 24 × 44 | FERMÉ | Case de 24 × 24, cible de 44 × 44. |
| Réserves sur l'onglet Jalons | FERMÉ | « 2 réserves ouvertes » ; retirées et levées non comptées ; rien si la lecture échoue. |
| Retour vers « Aujourd'hui » | FERMÉ | Échap, flèche et « Fermer » lisent `state.retour`, pour cette fiche sur `/chantiers` et un chemin interne seulement. |
| Phrases de la prochaine action et du fil | AU SERVEUR | L'écran affiche ce qui est servi. |
| Bouton « Émettre » du Technicien | RIEN CHANGÉ : DÉCISION DE REDA | D-CHL5-22 (23/12) : le Technicien émet la livraison et la réception, sans montant. L'onglet Contrats n'est pas à moi (`lane/l5ch4-contrats-onglet`). |

**En plus, demandé par le contrat** : l'en-tête lit `etat_fiche`. Un chantier « à régler » (carte rouge) ne dit plus « À l'heure » mais sa raison. « À surveiller » garde « À l'heure », comme la maquette pour Bennani ; le contrat demande l'état dans tous les cas : à trancher.
**Débordement de 4 px à droite** du détail à 1440 (barre des boutons) : corrigé.

**Contrôles** : vitest 79 fichiers, 1 202 verts ; règles CSS 4 verts (fichier supprimé depuis, voir « Garde ATST53 ») ; eslint sans erreur ; `check_ownership.py` OK ; `InstallationDetail.jsx` à 2 220 lignes. Rendu dans Chromium à 1440 et 390 px avec les données des contrats, sans le rail, pas contre un vrai serveur.
**Sous-agents** : aucun, presque toutes les corrections touchent les trois mêmes fichiers.

## Verdict du tour 2 (Fiche = PROCHE) : ce qui est fait (24/12)
`verdicts-2/Fiche.md` et `preuve-2/` n'étaient pas encore poussés : travail fait d'après le message de l'orchestratrice. Branche du lot fusionnée d'abord (`--no-ff`).

| Écart | État | Ce qui change |
|---|---|---|
| F1 bouton WhatsApp | ÉCRAN PRÊT, VIENT AVEC srv-fiche | Le serveur servait `geste: null`. `lane/l5ch3-srv-fiche` sert désormais `envoyer_rappel_whatsapp` : bouton présent. L'écran avait bien un défaut : il retirait le bouton quand `peut_modifier` était faux, même geste servi. Corrigé : un geste servi a toujours son bouton. |
| G1 « Annuler » du passe-outre | FERMÉ | Correctif APOD12 repris à l'identique (f27a01bcf0 et 57f58617d0), pour `InstallationDetail.jsx` et son test `cht22` SEULEMENT (les fichiers `contrats/` ne sont pas à moi). En plus : le champ Statut revient à sa valeur d'avant. |
| G2 réserves de la recette | FERMÉ | Sans fiche enregistrée, la route sert `{record: null}` sans réserves. Elles sont relues sur le chantier à l'ouverture. Lecture en panne : c'est dit, jamais « Aucune réserve. ». |
| F2 phrase de l'action | AU SERVEUR | Servi : « Pose du 28 déc. : le client n'a pas encore confirmé. ». Maquette : « Tout est prêt de notre côté. Il n'a pas encore répondu au message du 16. ». L'écran n'invente pas la date du message. |
| F3 | FERMÉ | « 28 déc. · Hamza » (« Équipe 2 » garde son mot). |
| F4 | FERMÉ | Surtitre : 119,8 px mesurés avec la police de la marque (127,95 avant). |
| G3 équipe | VIENT AVEC srv-fiche | `equipes_des_chantiers` : une seule règle pour l'en-tête et la carte. Rien à changer à l'écran. |
| G4 « Terminer la pose » | VIENT AVEC srv-fiche | Le serveur ne sert plus de geste ; l'écran dit « À faire sur place, par l'équipe de pose. ». |
| G5 titres collés en haut | FERMÉ pour les dialogues ouverts depuis la fiche | Marge de 20 px mesurée. Cause : `.safe-top` (`styles/deploy/02-coquille.css`) met la marge haute à 0 pour TOUS les dialogues de l'ERP ; chaque écran le corrige chez lui. À régler une fois à la source, hors de mes fichiers. |
| G6 jargon | FERMÉ dans mes fichiers | Plus de « § », « as-built », « string », « I-V », « Consultative », ni de code d'étape brut. La norme reste dans le titre du dialogue de recette (un essai e2e le lit). « Étape bloquée par un gate » est dans `ui/RaisonsBlocageGate.jsx`, pas à moi. |
| G7 ligne technique au fil | NON TRAITÉ | Je ne sais pas quelle ligne : il me faut son texte exact. |
| T1 « 4 sur 4 » | FERMÉ | Défaut de l'écran : ma correction G4 du tour 1 coupait la lecture au technicien, que le serveur lui ouvre maintenant. Rouverte, sans la coche. srv-fiche sert aussi le point dans `pret_a_poser` : pas de double compte. |
| T2 champs sans enregistrement | FERMÉ | Champs du chantier et du dossier 82-21 en lecture seule, avec la phrase qui le dit ; formulaire d'équipement retiré à qui ne peut pas en ajouter. |
| T3 ajout d'intervention | FERMÉ À L'ÉCRAN | Formulaire, chaîne standard et récurrences réservés au bureau. Le serveur accepte toujours la création par un technicien : garde à poser côté serveur. |
| T4 téléphone | FERMÉ | À 390 px la prochaine action commence à y = 160 (716 avant). |

**Au pli avec le lot 4** : `InstallationDetail.jsx` passe sans conflit. `InstallationDetail.cht22.test.jsx` en a un (vérifié par une fusion à blanc) : le lot 4 attend que le Statut reste sur la valeur refusée, ta demande dit l'inverse. Garder la version de cette branche.

**Contrôles** : vitest 73 fichiers, 1 053 verts ; `fiche/` et `coque/` rejoués avec le contrat de srv-fiche copié puis retiré, 180 verts ; eslint sans erreur ; `check_ownership.py` OK ; `InstallationDetail.jsx` à 2 205 lignes. Rendu dans Chromium à 1440 et 390 px avec les données des contrats, pas contre un vrai serveur.
**Sous-agents** : aucun ce tour-ci, les corrections étaient petites et presque toutes dans les mêmes fichiers.

## Verdict 1 du relecteur (Fiche = PROCHE) : ce qui est fait (24/12)
Le fichier `verdicts-1/Fiche.md` n'est pas sur la branche ; travail fait d'après le message de l'orchestratrice et les captures `preuve-1/Fiche-*.png`.

| Écart | État | Ce qui change |
|---|---|---|
| (1) héros | ÉCRAN PRÊT, ATTEND LE SERVEUR | Action `confirmer_pose` : titre et phrase servis, bouton « Envoyer le rappel par WhatsApp » en or. Le message est montré, puis WhatsApp s'ouvre par `lien-whatsapp` (409 du client opposé dit en clair) ; la page de suivi est jointe si une pose est planifiée ce jour-là. Bouton à y = 202 (mesuré). Bloc de 188 px, qui grandit avec un nom long. |
| (2) fil technique | FERMÉ | « Le chantier passe de « Signé » à « Matériel commandé » », « Pose prévue le 24 déc. 2026 ». |
| (3) petits | FERMÉ | « 60 % à la livraison du matériel » ; boutons d'en-tête 40 px (cible 44) ; titre à x = 97 ; « Non concerné » sans point. |
| lot 2, historique | FERMÉ | Une ligne par jour et par vente au lieu des 6 « Réservation … soldée ». |
| lot 2, écart 4 | RIEN À CHANGER À L'ÉCRAN | « suivi par », note d'accès et puissance s'affichent avec les données du contrat (rendu vérifié). Sur la pile ils manquent dans les données : commercial du lead, accès du site, `ac_kw` de la fiche technique de l'onduleur. |
| G1 | FERMÉ AUTREMENT QUE DEMANDÉ | Le serveur REFUSE au Technicien `mise-en-service` (ACHT1426 ; l'appel réceptionne le chantier). Un bouton aurait donné 403. Les cases sans enregistrement sont retirées ; « Noter mes relevés » ouvre la fiche de recette, qu'il a le droit d'enregistrer. Cette fiche n'a pas de case « Tension » : voir plus bas. |
| G2 | FERMÉ | « Éditer » suit `peut_redater`, « Annuler l'intervention » suit `peut_annuler`. Ces clés ne sont PAS servies sur les interventions imbriquées de la fiche : repli sur `peut_modifier` du chantier (même règle serveur, `peut_modifier_la_fiche`). |
| G3 | ATTEND LE SERVEUR | Le technicien n'a pas de quoi lire la confirmation (404) : l'écran ne peut pas inventer la 5e ligne. `pret_a_poser` doit servir le point « Le client a confirmé » ; l'écran le prend alors sans le doubler. |
| G4 | FERMÉ | Avec `peut_modifier` faux, `confirmation-date-pose` et `photos-client` ne sont plus appelés (0 appel mesuré). |
| G5 | FERMÉ | Échap ferme d'abord le menu « ··· ». Une note ou un relevé non enregistré demande confirmation (Échap, Fermer, retour). Une note refusée par le serveur garde son texte et le dit. |
| G6 | EXPLIQUÉ, AU SERVEUR | En-tête : `equipe_pose.equipe_nom`, tiré de `entete_chantier.equipe_du_chantier` (équipe de la pose, à défaut celle d'une AUTRE intervention). Carte : point `date_equipe`, tiré de `date_de_pose.equipe_de_pose` (équipe ou technicien de la pose retenue seulement). Cause probable au chantier 75, non vérifiée sur ses données : la pose n'a pas d'équipe, une autre intervention porte Youssef. Il faut une seule règle. |
| G7 | FERMÉ | Onglet « Jalons », « Étapes à valider », « Étape bloquante ». La barre du bas touche le bord de la fenêtre (900 sur 900, en plein défilement). |

**Pour l'orchestrateur**
1. Nom servi : `confirmer_pose` n'existe encore dans aucune branche serveur du lot. Le geste `envoyer_rappel_whatsapp` (déjà dans la liste fermée du contrat) mène au même bouton.
2. G1 : pour que le technicien note la tension, il faut une route serveur qui enregistre le relevé SANS réceptionner le chantier, ou une case dans la fiche de recette.
3. `ui/RaisonsBlocageGate.jsx` écrit encore « Étape bloquée par un gate » : hors de mes fichiers.
4. Hors demande, non touché : le technicien voit toujours le formulaire « Ajouter » une intervention, et le serveur l'accepte (la garde ne vise pas la création). À trancher.

**Contrôles** : vitest 27 fichiers, 333 verts ; eslint sans erreur ; `check_ownership.py` OK ; `InstallationDetail.jsx` 2 238 → 2 189 lignes. Rendu dans Chromium à 1440 × 900 avec les données des contrats, pas contre un vrai serveur.
**Sous-agents** : trois en parallèle, fichiers disjoints ; diffs relus, deux défauts corrigés (la recette se rouvrait en revenant sur l'onglet ; un nom long rognait le bouton).

## Contrôles
- vitest : `fiche/` 8 fichiers, 76 verts ; `coque/` + InstallationsPage 5 fichiers, 75 verts ; InstallationDetail (9 fichiers) : 74 verts sur 75, le rouge venait de mon test, corrigé puis `cht22` relancé seul, 8 verts.
- Tests de fiche et coque aussi rejoués avec les deux contrats de srv-fiche copiés puis retirés : 113 verts.
- eslint : aucune erreur. `check_ownership.py` : OK. `check_forme_code.py` : NON CONCLUANT (clone superficiel) ; `InstallationDetail.jsx` passe de 2 272 à 2 238 lignes.

## Pour l'orchestrateur
1. **Prochaine action « Confirmer la date avec le client »** (écart 5) : absente des contrats et du code serveur lus. L'écran affiche ce qui est servi ; reste au serveur.
2. **Compteur** : `pret_a_poser` ne sert pas le point du client ; la fiche l'ajoute à « N sur M » (4 sur 5, comme la maquette). S'il est servi un jour sous le libellé « Le client a confirmé », il n'est pas doublé.
3. **Lien de suivi** : il expire le lendemain de l'intervention. Après, « Prévenir le client » le dit et ne prépare aucun message. Relire les photos deux jours plus tard ne permet donc plus de prévenir : décision serveur ou Reda.
4. Exemples recopiés remplacés par les contrats servis dans les trois fichiers de test (fait). Après ce pli : `fiche/` 77 verts, `coque/` 48, InstallationDetail 75, eslint sans erreur.
   Limite lue dans `nouvelles_du_chantier` : une photo acceptée dont l'intervention n'a pas de date prévue (ou est annulée) ne paraît pas sur la page du client, alors que le bureau lit « visible par le client ».
   À rejouer avec un compte non administrateur : le bloc photos lit la même adresse `attachments/<id>/download/` que le défaut 1 du rejeu P4 (404).
5. Écart 1 (lignes « Réservation … », auteurs) : fait par srv-fiche (7b3169a1cd, 28bd1467bb), rien à l'écran.

## Rejeu P4, défaut 5 (heure du fil) : PAS UN DÉFAUT DE LA FICHE, ni du serveur
- La chaîne vient du serveur (`fil_chantier.py` : `timezone.localtime(...).isoformat()`, fuseau Africa/Casablanca) ; `FilChantier.jsx` lit l'heure écrite dedans, sans conversion.
- **00:28 est l'heure juste.** Le Maroc est à UTC+0 toute l'année depuis le 20/09/2026 (décret 2.26.530, `core/checks_tz.py`). Vérifié avec le paquet épinglé `tzdata==2026.6` : 00:28Z le 24/12/2026 donne 00:28+00:00 à Casablanca. Le retour noté 00:28Z est donc à 00:28, pas à 01:28 ; de même l'arrivée 08:12Z est à 08:12 (Aujourd'hui a raison).
- Les écrans qui avancent d'une heure sont ceux du terrain : ils prennent le fuseau du POSTE (`Intl.DateTimeFormat` / `toLocaleTimeString` sans `timeZone`). `terrain/FinDeJournee.jsx:26` et `InterventionFieldExecution.jsx:938`. Correction proposée, hors de mes fichiers : `heureMaroc` de `lib/dateLocale.js` (formateur commun, juste même si la base de fuseaux du navigateur est ancienne).
- Même écriture sans fuseau, non vue au rejeu : `AujourdhuiChantiers.jsx:319`, `MaterielChantiers.jsx:233`, `InstallationsPage.jsx:45`, `GpsTrackingToggle.jsx:414`, `SuiviGpsPage.jsx:49` et `:480`. `contrats/outils.js:30` nomme Casablanca sans passer par `fuseauMaroc` : faux seulement sur un navigateur à base ancienne.
- Le poste et le navigateur du rejeu sont sans doute à UTC+1 : non vérifiable d'ici.
- Lecteurs de l'heure dans mes fichiers : `FilChantier::dateDuFil` et `ChantierGateTimeline::heureLocale` (lisent la chaîne servie, justes) ; `InstallationDetail::timeAgo` (durée relative ; au-delà d'un jour, une date au fuseau du poste, laissée telle quelle).
- Code inchangé (confirmé par l'orchestrateur : 00:28 est juste). `FilChantier.test.jsx` compare l'heure du fil à `heureMaroc` : hiver 2026, été 2026 (UTC+1), été 2027 (UTC+0). Le fil n'appelle pas `heureMaroc` : il lit l'heure de Casablanca écrite dans la chaîne servie.

## Consigne « sous-agents en parallèle » (24/12)
Reçue après la construction du temps B : il ne restait que ce rebranchement, trop petit pour être découpé. Aucun sous-agent lancé.

## À juger à l'écran
Pas de 27 px avec « Noter l'appel » dans la ligne ; hauteur de la colonne à cinq lignes ; bloc photos dans le fil ; dialogue « Passer outre » depuis « Mettre à jour ».

## Lecteurs trouvés
`dateCourte` : `FriseEtapes`, `PretAPoser`, `PhotosDuClient` (une seule copie, `fiche/dates.js`). Refus de statut : `handleSave`, `marquerReceptionne`. « Prêt à poser » : aussi lu par `CartesChantiers.jsx` (assistant), qui n'a pas la ligne du client.

## Fichiers partagés touchés
`frontend/src/api/installationsApi.js` (ajout seul, quatre appels). Nouveaux : `fiche/useConfirmationPose.js`, `fiche/PhotosDuClient.jsx` et son test, `fiche/ChampStatut.jsx`.

---

# Temps A (rappel, 24/12/2026)
Tableau écrit avant le temps B ; les lignes « ATTEND » sont remplacées par ce qui précède.

| Écart | État | Preuve |
|---|---|---|
| 2 (a) pas de 27 px de « Prêt à poser » | FERMÉ, b8fe8d8467 | cause : la ligne héritait l'interligne 1,5 de la page (21 px + 9 = 30) ; interligne explicite de 18 px sur la liste (18 + 9 = 27). `npx vitest run …/fiche/PretAPoser.test.jsx` : rouge avant (1 failed, 5 passed), vert après (6 passed). À juger à l'écran. |
| hors tableau (a) interligne des cartes et de la frise | FERMÉ, 251fdd0132 | même cause vue en comparant la maquette : aucun interligne dans la maquette (« normal », environ 1,3), 1,5 hérité à l'écran (« Vendu », « Prochaine échéance », « Coût prévu », libellés et dates de la frise). Règle `line-height: 1.3` sur `.ch-fiche__colonne` et `.ch-fiche__haut > .ch-frise` (62-fiche.css). Test de la feuille dans `ArgentChantier.test.jsx` : rouge avant (1 failed, 6 passed), vert après. À juger à l'écran. |
| 1 (a) lignes « Réservation … soldée », auteurs en courriel | ATTEND LE SERVEUR (ACHT1505, ACHT1503, ACHT1506, lot srv-fiche) | l'écran affiche `titre`, `detail`, `auteur` tels que servis (`FilChantier.jsx`), rien à réécrire, comme le dit le brief. |
| 3 (c) dépensé, pourcentage de l'échéance, dates des étapes | ATTEND LE CONTRAT srv-fiche | l'écran lit déjà `cout.depense`, `prochaine_echeance.libelle`, `frise[].date` et `frise[].mention` ; si le contrat garde ces clés, rien à écrire ; sinon temps B. |
| 4 (c) « suivi par », note d'accès, puissance de l'onduleur | ATTEND LE CONTRAT srv-fiche | l'écran lit déjà `client_site.suivi_par`, `client_site.acces`, `entete.resume_materiel`. |
| 5 (d) ACHT1902, « Le client a confirmé » et coche du responsable | ATTEND LE CONTRAT srv-terrain | l'écran rend déjà tout point servi de `pret_a_poser` et la `prochaine_action` servie ; le geste de coche (route, droit) n'est pas construit. |
| ACHT1903, relecture des 3 photos et « Prévenir le client » | ATTEND LE CONTRAT srv-terrain | pas construit (routes et clés inconnues). |
