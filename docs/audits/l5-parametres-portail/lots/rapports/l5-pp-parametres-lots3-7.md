# Paramètres, lots 3 à 7 : rapport (01/01/2027)

Branche `l5-pp/parametres-lot1`, avec `origin/main` f719622d et `origin/l5-pp/pr3-lots` f5192527 fusionnés. Aucune PR, aucune migration, aucune dépendance. Lots 1 et 2 : `l5-pp-parametres-lot1.md`.

## Les trois corrections demandées par la critique de la PR 3

| demande | commit | test (rouge sans le correctif) |
|---|---|---|
| Mon compte renvoie à « Mes appareils » (D-PP-18) | bfeb1c31 | `MonCompte.test.jsx` |
| TP-08 : Fiabilité, Réglages UX, règles d'attribution | f8b52444 | `fermeture.test.jsx` (3 cas) |
| TP-39 : niveau de relance refusé, saisie gardée | 064424a4 | `fermeture.test.jsx` |

## Les cinq points de la revue en direct (02/01/2027)

Rejoués dans le navigateur à 1440 et 390 px (Directeur), chacun avec son test.

| point | résultat | commit |
|---|---|---|
| C1 | « Sécurité du compte » renvoie à « Mes appareils » ; « Mon compte » le faisait déjà | f80f46c4 |
| C7 | profil illisible : « Chargement impossible » et « Réessayer » ; l'échec de lecture n'emprunte plus l'erreur d'enregistrement | de2e47bc |
| C9 | bouton « Copier la clé » | c26f4703 |
| C12 | un même message ne s'empile plus : une panne en montrait 30 à 40, elle en montre un. Corrigé dans `api/axios.js`, donc sur tous les écrans | ed431bbf et suivant |
| C13 | « Mots remplacés automatiquement à l'envoi » ; l'aperçu porte le nom du profil de la société | « C13 » |

Reste hors lot : « Placeholders » est aussi écrit dans `SavParametresPage.jsx:81` (SAV).

## Réponses du fondateur appliquées (D-PP-36 à 48, 02/01/2027)

| décision | résultat |
|---|---|
| D-PP-36 | pas construit ici : demande à Ventes dans `demande-ventes-gel-reglages-envoi.md` |
| D-PP-37, 41 | six familles et « État du système », plus d'« Avancé » (la section devient « Calculs, chantiers et champs ») ; section interdite au rôle : cachée |
| D-PP-38 | « Enregistrer » paraît au premier changement, dans une barre en bas de l'écran ; Statuts garde un bouton par liste modifiée |
| D-PP-39 | le code de signature n'a pas d'interrupteur ; exceptions ci-dessous |
| D-PP-40 | huit sections suivent leur module : stock, supervision, checklists, étapes, documentation terrain, kits, automatisations, notifications |
| D-PP-42 | aucun blocage propre au téléphone trouvé |
| D-PP-43 | RIB, banque, rôle d'une personne, permissions d'un rôle : e-mail et notification aux Directeurs, 4 derniers chiffres du RIB seulement (`apps/parametres/alertes.py`) |
| D-PP-44 | construit (TP-48, 50 à 54), accord direct du fondateur le 02/01/2027 : migration `parametres/0152_envois_client_coupes`, une colonne, vide par défaut |
| D-PP-45, 48 | phrases ajoutées aux écrans |
| D-PP-46 | équipes modifiées dans Équipe seulement ; archiver, réactiver et supprimer y ont été ajoutés |
| D-PP-47 | accolade seule refusée ; un texte à `{lien}` part avec le vrai lien client |

TP-02, champs « Jalon » : aucun ne dépasse à 390, 360 et 320 px sur cette branche (réglé par a23bc552).

**Interrupteurs des messages** (« Ce que vos clients reçoivent »). Huit messages se coupent : relance de facture impayée, relevé du mois, rappel de rendez-vous, confirmation de devis accepté, livraison, étape de chantier, rappels de signature, accusé WhatsApp de publicité. Chaque code d'envoi lit `selectors.envoi_client_coupe` ; chaque interrupteur a son essai qui coupe et vérifie que rien ne part ; un test échoue s'il en manque un.
- Sans interrupteur sur cette page : rappel avant la date limite (0 jour le coupe), suivi SAV (réglages du SAV), code de lecture d'un devis et code de document (choisis pour chaque lien ou demande), lien de mot de passe (demandé par le client ; son envoi est dans `authentication/`, hors de notre périmètre).
- Rendez-vous ou livraison coupés : l'équipe ne reçoit plus non plus le brouillon WhatsApp.
- Relance coupée : niveau et date gardés. Remise en marche, chaque facture en retard reçoit son prochain niveau au passage suivant. Les niveaux « appel », « courrier » et « WhatsApp » donnent toujours une tâche à l'équipe.
- Confirmation coupée : le vendeur garde sa copie, qui dit que le client n'a rien reçu.
- Vérifié en vrai (Directeur, 1440 et 390 px) : couper, recharger, remettre. Aucun vrai e-mail envoyé.

**À savoir**
- Relance automatique du matin : elle n'a pas de requête, le lien vient donc de `PUBLIC_BASE_URL`. Sans ce réglage sur le serveur, le texte standard part, alors que l'aperçu montre le texte de la société. Non vérifiable ici.
- Un responsable terrain sans `parametres_modifier` voyait les équipes grisées dans Avancé ; il peut les modifier dans Équipe, comme le serveur l'acceptait déjà.
- Une fonction de l'organigramme qui change le rôle de N personnes envoie N e-mails.

**Demande à Rôles et connexion** : `apps/roles/services.py`, `apply_role_to_user` et `remove_role_from_user` n'écrivent aucune ligne au journal des réglages quand le changement vient de SCIM, d'une revue d'accès, d'un accès d'urgence ou du rôle automatique à la création. Y écrire une ligne avec l'auteur (section `utilisateurs`, champ `user:<nom>:role`) suffit : l'alerte part toute seule.

**Vu hors lot** : un message de niveau de relance qui contient `{lien}` le perd en silence (`facturation/recouvrement.py`) ; `send_pre_echeance_email` peut envoyer un lien vide ; `ShareLink.for_facture` réutilise un lien révoqué.

**Lancé** : serveur `parametres`, `notifications` et textes d'e-mail, base neuve, 1 932 tests, 4 rouges déjà connus (3 `ntadm41`, 1 `makemigrations` notifications). Écrans Paramètres et API : 937 verts. Tous les écrans : 20 369 verts sur 20 383 ; les 14 rouges venaient de tests déjà corrigés sur `l5-pp/pr3-lots`, verts après sa reprise ici (1 580 tests des dossiers touchés). Cette reprise apporte un cinquième rouge serveur, à Notifications : `TypesTachesTests.test_quatre_types_en_fin_d_enum`, un type ayant été ajouté en fin de liste. Vraie application : menu, enregistrement et équipes, à 1440 et 390 px, en Directeur. Essais e2e adaptés mais non lancés.

**Gardes rouges hors de nos fichiers** : Notifications (`HeuresNotification` : clé `company`, suppression en cascade, `envois.py::relayer` sans filtre de société active), Documents (`LierDialog.jsx` lit la page 1, deux blocs recopiés, 11 dettes périmées dans `palier_seul_dette.txt`), Portail (`invitation_verifier.json`). À l'assemblage : carte de l'assistant, empreinte CODEMAP, fichiers de test neufs à citer.

## Deux parcours joués dans la vraie application (02/01/2027)

Un Directeur monte une société vide, puis un Directeur et un Commercial responsable vivent une semaine de petits changements, à 1440 et 390 px. 36 constats (M et S ; M-3 retiré), dont six vus par les deux. Après correction, l'application a été reconstruite et les gestes rejoués.

**Corrigés, chacun avec son test ou son rejeu**

| n° | gravité | ce qui n'allait pas | commit | avant |
|---|---|---|---|---|
| M-0 | bloquant | Modifier une puce des conditions imprimait « 30 jours » à côté de la vraie date de validité | 1c2d2bd3b9 | [vue](captures-semaine/M-00.jpg) |
| S-8 | bloquant | Messages & relances à deux : la seconde personne effaçait la première sans le dire | c8bdb3c5cb | [vue](captures-semaine/S-08.jpg) |
| M-8, S-13 | gênant | Six onglets se quittaient sans avertir, saisie perdue | c8bdb3c5cb | [vue](captures-semaine/M-08.jpg) |
| M-1 | gênant | Un RIB de 7 chiffres était accepté | 1c8e1f80a5 | [vue](captures-semaine/M-01.jpg) |
| S-1 | gênant | L’alerte « RIB changé » ouvrait la page du mot de passe | be9935a5b1 | [vue](captures-semaine/S-01.jpg) |
| S-2 | gênant | La recherche menait à un champ resté replié | 5354109739 | [vue](captures-semaine/S-02.jpg) |
| S-3 | gênant | Commercial responsable : ajouts proposés dans Stock puis refusés | 5a587f47d8 | [vue](captures-semaine/S-03.jpg) |
| S-4 | gênant | Quatre onglets laissaient taper sans pouvoir enregistrer | 5a587f47d8 | [vue](captures-semaine/S-04.jpg) |
| S-5 | gênant | Onglets montrés puis refusés, comme une panne | 5a587f47d8 | [vue](captures-semaine/S-05.jpg) |
| M-4 | gênant | Refus écrits avec des noms techniques | d4c95ee853 | [vue](captures-semaine/M-04.jpg) |
| S-9, M-10 | gênant | Journal : ni quelle personne, ni quel rôle ; listes et codes bruts | d4c95ee853, 06f24d1fad | [vue](captures-semaine/M-10.jpg) |
| M-9 | gênant | Textes saisis absents du devis résidentiel. Mesuré sur 28 PDF : chaque carte dit où son texte s’imprime ; « Libellé performance », imprimé nulle part, est retiré de l’écran | a74a0b5e2b | [vue](captures-semaine/M-09.jpg) |
| M-12, S-18 | gênant | Carte de la société illisible à 390 px | a74a0b5e2b | [vue](captures-semaine/M-12.jpg) |
| M-13, S-17 | gênant | Noms de statuts coupés à 390 px | a74a0b5e2b | [vue](captures-semaine/M-13.jpg) |
| M-17 | gênant | Une automatisation demandait d’écrire du JSON : étape, statut, personne et texte se choisissent | d4fd036e43 | [vue](captures-semaine/M-17.jpg) |
| M-2 | mineur | Faux bouton « Aperçu PDF » | 5354109739 | [vue](captures-semaine/M-02.jpg) |
| M-7 | mineur | « Aucun membre » alors que le chef est coché | 06f24d1fad | [vue](captures-semaine/M-07.jpg) |
| M-15 | mineur | Noms de variables du serveur dans Email et Devis | a74a0b5e2b | [vue](captures-semaine/M-15.jpg) |
| M-18 | mineur | Notifications : « Admin / Responsable / Normal » pris pour des rôles ; carrés vides | d4fd036e43 | [vue](captures-semaine/M-18.jpg) |
| S-10 | mineur | Renommer un statut écrivait sept lignes au journal | d4c95ee853 | [vue](captures-semaine/S-09.jpg) |
| S-11 | mineur | Un fichier étranger passait pour une configuration identique | d4c95ee853 | [vue](captures-semaine/S-11.jpg) |
| S-12 | mineur | Codes dans l’aperçu d’import | d4c95ee853 | [vue](captures-semaine/S-12.jpg) |
| S-15 | mineur | « Network Error » en anglais | d4fd036e43 | [vue](captures-semaine/S-15.jpg) |
| S-16 | mineur | La même erreur affichée deux fois | d4fd036e43 | [vue](captures-semaine/S-16.jpg) |
| sans n° | mineur | Une accolade orpheline s’imprimait telle quelle sur le devis : refusée, avec les mots possibles | a74a0b5e2b | [vue](captures-semaine/apres-1440.jpg) |

**Rejoué en direct aux deux tailles** ([1440](captures-semaine/apres-1440.jpg), [390](captures-semaine/apres-390.jpg)) : M-1, S-1, S-2, M-8 et S-13 (six onglets et le bouton Retour), M-9, accolade, M-12, M-13, M-15, M-17, M-18, S-15, S-16, menu et champs figés du Commercial responsable, journal sans code. À 1440 seulement : S-8. À 390 seulement : M-7. **Tenus par leurs tests seulement** : M-0, M-4, S-10, S-11, S-12. Sans test propre : M-12, M-13, M-15 (vus à l'écran).

**À faire par la session Rôles**

- M-5 : prénom et nom saisis à la création n'apparaissent ni dans la liste ni dans la fiche ([vue](captures-semaine/M-05.jpg)). `UsersManagement.jsx`.
- M-6, S-6 : une centaine de droits en codes sous « Autres », et aucun message après « Mettre à jour » ([vue](captures-semaine/M-06.jpg)). `RolesManagement.jsx`, `features/admin/permissionModules`.
- M-14 : colonne « Permissions » coupée à 390 px ([vue](captures-semaine/M-14.jpg)).
- M-11 : équipes, départements et fonctions s'enregistrent sans ligne au journal. Les trois types d'équipe passent par `authentication/equipes_structure.py` : une seule écriture là suffit.

**Fichiers communs à toute l'application, non touchés**

- M-16, S-7 : cases de 18 × 44 px au téléphone ([vue](captures-semaine/M-16.jpg)). Cause probable : `styles/deploy/01-base.css` impose 44 px de haut à tout `button`, donc aux cases ; exclure `[role=checkbox]` et `[role=switch]`.
- S-14 : le bandeau « les changements seront synchronisés au retour de la connexion » est faux hors des écrans de terrain ([vue](captures-semaine/S-14.jpg)). `ui/OfflineState.jsx`. Texte proposé : « Hors ligne. Gardez la page ouverte et enregistrez de nouveau au retour de la connexion. »

**À la session Ventes** : badge de validité, garanties et « Bon pour accord » ne s'impriment pas sur le devis résidentiel de trois pages. « Libellé performance » n'est lu par aucun rendu.

**Laissé tel quel** : le journal montre le RIB entier (le Directeur doit pouvoir le vérifier) ; une règle d'automatisation écrit deux lignes au journal, c'est voulu (NTEXT36).

**À vérifier en production** : M-0 a pu laisser « 30 jours » ou un délai fixe dans les conditions enregistrées. Paramètres → Modèles de documents le signale désormais.

## Rôles et effets des réglages (02/01/2027, demande du bureau)

Tableaux complets, tirés des tests : `l5-pp-parametres-roles-et-effets.md`.

- **Rôle × section** : 59 sections, 256 routes, cinq rôles livrés. Jouées par le serveur (`tests_acces_par_role.py`) et par l'écran (`accesParRole.test.jsx`) depuis le même fichier, puis rejouées dans la vraie application au téléphone et à l'ordinateur.
- **Rejeu réel** (62 adresses par compte, 390 et 1440 px) : conforme au tableau pour les cinq rôles, aucun débordement, aucune erreur. Trois lectures refusées restent, avec une phrase calme à l'écran : règles d'approbation (Achats, Commercial responsable), équipes et modèles de message (Leads, Technicien responsable). « Démonstration » ne paraît que dans une société de démonstration : non rejouée ici.
- **Fermé au serveur, déjà caché à l'écran** : règles, exécutions, approbations et modèles d'automatisation, routage des notifications, alertes KPI, modèles de documents et d'e-mails, e-mail des ventes. Le forfait API demande aussi « gérer les intégrations » ; les réglages d'affichage, `parametres_modifier` ; les playbooks, un responsable.
- **Écran** : Checklists, Étapes, Kits et Documentation terrain se lisent sans boutons pour un responsable, avec la raison. La page « Accès refusé » est celle de Rôles ; la nôtre (TP-30) est retirée.
- **Effets** : chaque réglage est prouvé ou déclaré sans effet ; `tests_effets_couverture.py` refuse l'oubli.
- **Ventes, Chantiers (TP-29)** : une adresse de Paramètres vise maintenant le champ (vérifié en vrai, téléphone et ordinateur). À brancher sur vos écrans : validité du devis `/parametres?onglet=devis#pe-validity` ; délai de visite `/parametres?onglet=devis#pe-delai-visite` ; délai d'installation `/parametres?onglet=devis#pe-delai-installation` ; horaires d'appel `/parametres?onglet=leads#pe-appel-heure-debut` ; cadence `/parametres?onglet=referentiels` ; niveaux de relance de facture `/parametres?onglet=messages` ; checklists `/parametres?onglet=checklists`. Le lien ne paraît qu'à qui voit la section (tableau ci-dessus).

**Défauts vus, non corrigés (hors de nos fichiers)**

- Stock : `jours_alerte_peremption` (`stock/tasks.py:341`) et `atp_horizon_jours` (`stock/selectors_negoce.py:31`) mis à 0 redeviennent 30. Lu dans le code ; aucun écran ne les règle.
- Ventes : « Tolérance » (kWh) ne change aucune facture ; `validite_onepage` est sans effet avec les conditions générales livrées.
- Chantiers et SAV : ignorent la visibilité réglée dans Statuts.
- Messages `j9_validite`, `j14_pause`, `offre_reda` : ne partent que s'ils sont affectés à une étape de la cadence.
- Bandeau de maintenance : description seulement pendant, impact seulement avant.
- Rôles et connexion : les gestes de démonstration demandent `is_staff`, que `/auth/me` ne dit pas ; un Directeur qui ne l'est pas voit des boutons que le serveur refuse.

**Import, export et journal (02/01/2027, partie c)**

- **Un test par réglage** (`tests_journal_sensible.py`, 47) : changé à l'écran, puis lu par un autre Directeur au journal avec le nom de l'auteur, l'heure, l'avant et l'après. Couverts : RIB, banque, instructions de paiement, raison sociale, adresse, ICE, RC, IF, patente, CNSS, conditions générales, remise, commission, TVA, validité, rappel, séance, durée du journal, rôle d'une personne, droits d'un rôle, chacun des messages au client à interrupteur, messages, e-mails, textes de documents, niveaux de relance, automatisations, routage, jours fériés, gabarits WhatsApp. RIB, banque, rôle et droits préviennent aussi les Directeurs ; les autres non (D-PP-43). Les réglages que le fichier peut porter sont rejoués par import.
- **Corrigé** : réécrire le texte ou le destinataire d'une automatisation laissait un avant et un après identiques ; jours fériés et gabarits WhatsApp ne laissaient rien ; « Taux de TVA : modification » ne disait pas lequel. Vu en rejouant l'écran (1440 et 390 px) : « Body », « Subject » en anglais, et une seconde ligne par automatisation à l'avant et l'après identiques ; corrigés, rejoués.
- **Export** : il oubliait une cinquantaine de réglages simples et les messages coupés, sans le dire. Il les emporte et l'import les rend, comparés un par un. Les 43 champs laissés de côté ont chacun leur raison (`PROFIL_NON_EXPORTE`) ; un champ neuf non classé échoue. Un RIB mis dans le fichier est ignoré, et l'aperçu le dit. L'écran dit ce que le fichier ne contient pas.
- **Registre des effets** : 15 réglages manquaient, dont le taux d'intérêt et les frais fixes des relances, imprimés sur la lettre au client. Prouvés. Un modèle cité l'est maintenant en entier. Ces deux-là n'ont aucun écran : seule l'API les change.

**Demandes aux autres modules (jouées en test le 02/01/2027)**

1. **Sécurité, lecture trop ouverte.** Quatre lectures répondent 200 à un Commercial et à un Technicien, dont l'écran est caché :

| fichier | requête |
|---|---|
| `core/backup.py:1091` `mes_sauvegardes_view` | `GET /api/django/core/mes-sauvegardes/` |
| `core/usage_limits.py:183` `usage_view` | `GET /api/django/core/usage-limites/` |
| `core/views.py:1099` `ScheduledExportViewSet.get_permissions` | `GET /api/django/core/scheduled-exports/` |
| `core/views.py:1452` `BrandedTemplateViewSet.get_permissions` | `GET /api/django/core/branded-templates/` |

   Correction proposée : `[IsAuthenticatedInterne, IsAdminOrResponsableTier]` sur la lecture, dans cet ordre (un compte portail garde sa phrase, `tests.test_asec51_portail_defaut`). Les tests de `core` qui lisent en simple utilisateur passent à un responsable. Ensuite, retirer les quatre raisons « demandée à Sécurité » de `contract_samples/tables/acces_par_role.json`.

2. **Écritures sans aucune trace** (ni journal des réglages, ni journal d'audit). Création 201 puis modification 200, zéro ligne :

| propriétaire | route | pourquoi c'est sensible |
|---|---|---|
| Ventes | `ventes/plans-commission/` | ce que gagne une personne |
| Chantiers (Achats) | `installations/regles-approbation-achat/` | qui approuve, à partir de quel montant |
| Sécurité (`core`) | `core/scheduled-exports/` | des données partent vers l'extérieur |
| Sécurité (`core`) | `core/branded-templates/` | modèles de la marque |
| Leads (CRM) | `crm/message-templates/`, `crm/equipes/`, `crm/playbooks/` | textes envoyés aux clients, équipes |
| Analyse | `reporting/kpi-alertes/` | qui est prévenu |
| Sécurité (`customfields`) | `custom-fields/definitions/` en modification (la création est tracée) | champs de toutes les fiches |

   Correction proposée : `SettingsAuditedMixin` (`apps/parametres/views_common.py`) devant la vue, avec `audit_section` et `audit_libelle`. Pour `core`, qui ne peut pas importer une application : ajouter le modèle à `apps/audit/modeles_suivis.py`.

**Gardes rouges reçues de la branche assemblée** (pas à nous) : `features/lien/useBrouillon.js` avale une erreur et `api/portailApi.js:102, 114`, `TicketSuiviPage.jsx:69` illisibles par la garde des paramètres (Portail) ; `taches/services/planification.py:117` `etat_minimal` sans appelant et une entrée gelée de trop (Tâches) ; `sav/services.py` grossit de 5 lignes (SAV). `/mon-compte` absent de `acces_ecrans.json` : déjà corrigé sur `l5-pp/notifications-lot1`.

**Lancé pour cette partie** : `parametres` 1 446 tests ; `automation`, `notifications`, `audit`, `sav`, `monitoring` avec lui, 4 129 ; `core`, `tests`, `uxviews`, `publicapi`, `reporting`, `facturation`, 5 926 (une base locale abîmée en route : les 140 fichiers touchés rejoués sur base neuve, 1 478 tests) ; écrans 1 651. Rouges restants, tous tenant à cette machine ou à une autre session : `tests_ntadm41_webhook_plan` (3), `test_avec_plan_assigne`, `test_parquer_app` (2), `test_startapp_erp`, trois contrôles de migrations, `/mon-compte` ci-dessus. Non lancé : base avec toutes les migrations, CI.

**À décider** : le registre CNDP refuse deux lignes au même code ; une ligne ne peut donc être ni corrigée ni désactivée.

## Tâches faites

| tâche | commit |
|---|---|
| TP-18 recherche, mots de l'équipe | 8167e369 |
| TP-19 l'adresse suit la section, retour | acf0e333 |
| TP-20, TP-21 | 08d82cf6, 66915e44 |
| TP-22 sous-titre PDF, sur Société seulement | 4a65d6fd, ad100dda |
| TP-23, TP-24 | e6b71df7, d3264031 |
| TP-25 famille « État du système » | 7dd3b779 |
| TP-26 recherche avec chemin et valeur | e6702930 (reste : valeurs des listes ; longs libellés tenus par des tests existants) |
| TP-27 ce qui va ensemble | bbefea08, 50c2c316 |
| TP-28 « Il reste à régler » (trois, puis le reste) | 927f5be9, 56c8ee98, ad100dda, 4d0f4c91 |
| TP-31, TP-35, TP-36 | 092e9630, c72c97f5, 71efe08e |
| TP-39 « Enregistré » près du bouton | c00979ed, 9e7ef367, 01af0104, 064424a4 |
| TP-40, TP-41 ce que le réglage change, prouvé | 82974f91, 33fe0314, 3bef87fe, c805173f, 48a2978d, fusion b0371bf8 |
| TP-42 lecture seule | 2b32880a, a8adb82e, 494be126 |
| TP-43, TP-44 | e6cf4237, 4bde89ff |
| TP-45 journal, TP-46 dernière modification | 76a12381, e6edb44e, ad100dda |
| TP-47 avec TP-55 « Ce que vos clients reçoivent » | ca698a92, 40bbbd98 |
| TP-48, moitié « liste complète » | bb623eaa, 326e51b0 |
| TP-49, TP-56, TP-57 | b6eaa7cb, 3412e508, 49d4ba1d |
| TP-58 texte d'origine, marque « Modifié » | 34beda12, 5a1d5cbe, ed898325, 089e681f |
| TP-61 à TP-65 téléphone, arabe, grands écrans | a23bc552, 5758ea6e, 6af1ba97, 67c44667 (TP-64), 0bd2398e (TP-65) |

**Rien à changer, vérifié dans le code** : TP-32 (deux données différentes : valeur imposée au devis, valeur de secours si PVGIS ne répond pas), TP-37 (gestes différents, liens déjà là), TP-33 (chaque texte enregistré ne s'écrit que dans un écran ; une question reste, Q10).

**Pas fait** : TP-17, TP-34, TP-38 attendent une réponse (Q1, Q10 bis, Q2 et Q3) ; TP-29 (écrans Ventes et Chantiers, autres sessions) ; TP-50, TP-52, TP-53, TP-54 et la moitié « couper l'envoi l'arrête » de TP-48 demandent une colonne en base (Q9). Hors classes demandées ou retirées : TP-30, 51, 59, 60, 66 à 70.

TP-40, sections sans phrase (portée non établie) : Stock, Leads, Référentiels (champs propres), Automatisations, Modèles brandés, Supervision, Notifications, Traductions, Confidentialité, Données, Équipe, Réalisations, et dans Devis, Avancé et Tarification les champs que la phrase ne nomme pas.

## Lancé

- Écrans (Paramètres, routeur, en-tête, appareils) : 1 110 tests, 1 109 verts au dernier passage complet ; le seul rouge était un test neuf mal réglé, corrigé, son fichier relancé 11/11. eslint 0 erreur, build vert.
- Serveur, base neuve : `parametres` et `notifications`, 1 886 tests, 5 rouges. Trois dans `tests_ntadm41_webhook_plan`, rouges aussi sur `main` ici. Un vient d'un nom de module mal tapé. Un, `test_makemigrations_notifications_sans_changement`, touche les notifications : ce montage crée la base sans migrations, cause non prouvée, à regarder en CI.
- Serveur, tests `ventes` et `crm` modifiés : 151, 3 rouges (`test_aud129_relance_consigner`), les mêmes 3 sur `main` ici.
- Vraie application (Django, PostgreSQL, Chromium) : gestes joués sur l'assemblage final (réglage manquant rempli, recherche, retour, dernière modification, rappel coupé, aperçu d'e-mail, journal, aperçu d'import). 13 sections et le journal ouverts en Directeur (1440 et 390 px) et en Commercial responsable (1440) ; `/mon-compte` en Technicien (390) : aucune erreur de page, aucun débordement ; une lecture refusée (403, inventaires, onglet Données, Commercial responsable).
- `backend-lint-fast`, `lint-imports` (23 tenus), forme du code, doublons, flake8 : verts.

**Non lancé** : base avec toutes les migrations, MinIO, CI, envoi réel, vrais PDF. L'essai d'e-mail a été refusé ici (409), faute de texte utilisable.

## Gardes `stage-names` encore rouges

Déjà rouges sur `pr3-lots` seul, pas à nous :
- 5 fichiers d'essai versés par erreur dans `backend/django_core/compta/portail_docs/` (commit 161bb84f, Portail) : à retirer.
- 10 routes sans entrée de menu ni lien, dont 6 au moins dans `features/ged/module.config.jsx`.
- `contract_samples/invitation_verifier.json` (Portail) ; `tachesApi.js:268` illisible par la garde ; `features/pwa/retirerTraitees.js` avale une erreur ; `Toaster.test.jsx` lit un source ; migration `notifications/0085` pose un index bloquant.
- Schéma d'API : collision du nom « choix » (report d'une notification), à nommer dans `ENUM_NAME_OVERRIDES`.

À faire à l'assemblage : carte de l'assistant, CODEMAP, `docs/api-contracts.md`, fichiers de test neufs à citer. `docs/openapi-schema.yml` est régénéré ici. `test_nightly_qa_scripts` et `test_ci_guards` tiennent à cette machine.

## Vu hors lot

- **Un devis déjà envoyé change encore** quand on change : charges du pompage, règle de l'aide FDA, délai de suivi, délais de visite et d'installation, logo, mention du crédit-bail. Essai pompage : de 600 à 1 500 MAD par an de charges, l'économie annuelle passe de 32 271 à 31 371 MAD. Prouvé par test, dit à l'écran (Q0). Lus seulement dans le code : sensibilités C&I, entretien minimum, facteur CO2, langue de repli. Après une signature en ligne, le client voit le RIB actuel.
- Liens qui tombent au mauvais endroit : `relances/ToucheMessageDialog.jsx:36`, `ChantierChecklist.jsx:241`, `crm/workspace/DevisTab.jsx:151`, `publicapi/webhook_health.py:140` (`/parametres/api` n'existe pas).
- `PORTAIL_DEVIS_PRET`, `PORTAIL_FACTURE_ECHUE`, le modèle e-mail « Notification » et les gabarits Meta approuvés : aucun envoi trouvé qui les lise.
- Statuts « Bon de commande » renommés : aucun écran ne les lit. Note « Aperçu PDF » de Société : la signature n'est pas sur les devis `/proposal`.
- Le gel de page en lecture seule bloque des gestes que le serveur accepte (équipes terrain, responsable d'équipe, approbations d'automatisation, remise à zéro de démonstration) : une décision par onglet.
- Formulaire « Ajouter la règle » (Automatisations) visible mais figé sans le droit ; exigé par des tests existants.
- À 320 px : liste « Aucun (rotation équilibrée) » coupée. Zones de texte arabes : numéro inversé pendant la frappe seulement.
- Le test de TP-48 ne voit pas un e-mail écrit en dur dans une vue existante.

## Questions au fondateur

Toutes ont reçu leur réponse (D-PP-36 à 48, plus haut), sauf Q0, transmise à la session Ventes (`demande-ventes-gel-reglages-envoi.md`). Les deux parcours n'en ouvrent aucune nouvelle.

| n° | question | choix | conseil |
|---|---|---|---|
| Q0 | Figer aussi ces réglages quand un devis part ? | A tous · B pompage et aide FDA · C non | A |
| Q0 bis | Devis envoyés avant novembre 2026, non figés | A laisser · B figer aux réglages d'aujourd'hui | A : B écrirait des valeurs qui n'étaient pas celles de l'envoi |
| Q1 | Menu des Paramètres (TP-17) | A liste toujours à gauche · B cartes d'accueil | A |
| Q2 | Bouton Enregistrer (TP-38) | A toujours là · B au premier changement | B |
| Q3 | Erreur de saisie (TP-38) | A en quittant le champ · B à l'enregistrement | B |
| Q4 | Messages impossibles à couper | A code de signature seul · B aussi la confirmation d'acceptation | A |
| Q5 | Parties jamais remplies | A retirer · B montrer si l'application est active · C garder | B |
| Q6 | Famille interdite à un rôle | A cachée · B visible avec une phrase | A |
| Q7 | Réglages au téléphone | A deux gestes urgents · B petits réglages aussi | B |
| Q8 | RIB ou droits changés | A e-mail au Directeur · B journal seul | A pour le RIB |
| Q9 | Autoriser UNE migration : un interrupteur par envoi (TP-48, 50, 52, 53, 54) | A oui · B non | A |
| Q10 | E-mail de relance réglé à deux endroits : le message du niveau passe avant le modèle | A garder et le dire · B le modèle part toujours | A |
| Q10 bis | Équipes à trois endroits (TP-34) | A garder · B Leads et Avancé écrivent, Équipe montre · C tout dans Équipe | B |
| Q11 | Refuser un message avec une accolade seule | A oui · B non | A |
| Q12 | Devis, facture, relance : un texte de société avec `{lien}` est ignoré, un texte fixe part | A utiliser le texte de la société · B montrer le texte fixe | A |
| Q13 | Accusé WhatsApp des publicités Meta : part seul une fois réglé, la maquette dit « jamais » | A corriger la phrase · B l'arrêter | A |
