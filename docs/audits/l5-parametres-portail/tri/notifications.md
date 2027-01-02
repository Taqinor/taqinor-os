# Notifications : tri des travaux

Classes (`.claude/skills/go-deep/L5.md` § 3) : A déjà prouvé par un test nommé ; B à voir à l'écran ; C test serveur à écrire ; D défaut réel ; E texte périmé ; F donnée manquante ; G tâche chapeau ; H attend une décision du fondateur ; I vraie personne, vrai téléphone ou production ; J service externe en panne. Seules B, C, D vont aux agents.

Ici, D veut dire : comportement demandé absent ou faux, vu à l'écran à l'étape 0, lu dans le code ou relevé par l'inventaire. Aucun test n'a été lancé pour ce tri. Les A sont des propositions qu'un vérificateur confirme. « N-.. » = exigence de `recherche/notifications-SYNTHESE.md` ; « NOT-.. » = constat de l'étape 0 ; « inv. » = incohérence de `inventaire-notifications.md`.

Chemins : `an/` = `backend/django_core/apps/notifications/` ; `fl/` = `frontend/src/components/layout/` ; `fp/` = `frontend/src/pages/parametres/`. Tailles et fichiers sont des estimations.

| id | Travail (phrase observable) | Source | Fait quand | Fichiers probables | Taille | Classe | Lot |
|---|---|---|---|---|---|---|---|
| NT-01 | Confier un ticket SAV à quelqu'un le prévient, avec un lien vers le ticket | NOT-01 | Test serveur : affecter un ticket crée une notification pour l'assigné, aucune pour l'auteur | an/types_evenements.py, an/services.py, émetteur dans apps/sav (à coordonner) | M | D | 1 |
| NT-02 | Confier une activité à un collègue le prévient | NOT-15 | Test serveur : une activité affectée à un autre crée sa notification | an/types_evenements.py, émetteur de l'activité (à localiser) | M | D | 1 |
| NT-03 | Être cité par son nom dans une note de prospect prévient la personne, et la saisie propose les noms | NOT-12 | Taper « @ » propose les collègues ; le collègue choisi reçoit une ligne | an/services.py, champ de note (à localiser) | M | D | 1 |
| NT-04 | Personne n'est prévenu de son propre geste | N-09 ; constat devis accepté | Test : s'assigner un prospect n'envoie rien à soi | an/services.py (notify n'a pas de paramètre auteur) | M | D | 1 |
| NT-05 | L'acceptation d'un devis prévient les personnes liées au dossier, pas seulement celle qui agit | N-08 ; constats (parcours devis accepté) | Test : la commerciale et le chargé du dossier reçoivent, l'auteur non | an/signals.py, an/services.py | M | D | 1 |
| NT-06 | Les destinataires par défaut sont les personnes liées à l'objet, jamais « tous les responsables » | N-08 | Pour les six gros types, un envoi d'essai ne vise que des personnes liées ; test vx212 du repli sur les responsables réécrit | an/services.py (resolve_recipients) | M | D | 2 |
| NT-07 | Nul ne reçoit de notification ni de ligne de résumé sur un objet qu'il n'a pas le droit de voir | N-31 ; inv. compte des approbations | Test : sans le droit factures, aucun envoi de facture ; le compte d'approbations est le sien | an/services.py, an/selectors.py, an/digests.py | M | C | 2 |
| NT-08 | Aucun lien de notification ne mène à « Page introuvable » ni à la mauvaise page | NOT-04 ; inv. liens morts | Test : chaque lien émis correspond à une route ; « /crm?client= » ouvre la fiche | an/services.py ; tâches de sav, installations, publicapi (à coordonner) | M | D | 2 |
| NT-09 | Une notification sans lien reçoit une destination ou dit quoi faire (dont l'alerte de sécurité) | NOT-13 ; inv. 33 envois sans lien | Cliquer l'alerte de sécurité ouvre la page des sessions | authentication/device.py, identity/anomaly.py, adminops/views.py, stock/services.py | M | D | 2 |
| NT-10 | La demande d'un client du portail ouvre l'onglet de la demande | NOT-11 | Le clic ouvre la demande, pas « Comptes d'accès » | émetteur portail (à coordonner avec le module Portail) | S | D | 2 |
| NT-11 | Chaque ligne dit le dossier, qui a fait quoi, la valeur et l'heure ; un nom en arabe ne casse pas la phrase | NOT-02 ; N-45, N-58, N-60 | Les six gros types passent le gabarit ; auteur et objet conservés | an/models.py (migration additive), émetteurs, fl/NotificationBell.jsx | L | D | 3 |
| NT-12 | Chaque type du catalogue porte sa classe « À faire » ou « Pour information » | N-12 | Test : aucun type sans classe | an/severity.py, an/types_evenements.py | S | D | 3 |
| NT-13 | La pastille ne compte que les « à faire » non vus, se vide à l'ouverture et change aussitôt après un geste | N-42 ; NOT-05, NOT-10 | 0 « à faire » et 40 informations : pas de pastille ; test d'écran sur la mise à jour immédiate | an/views.py (unread_count), fl/NotificationBell.jsx | M | D | 3 |
| NT-14 | « Régler » est un bouton à part, touchable sans ouvrir les réglages par erreur | N-41 ; NOT-16 | Au téléphone, toucher le milieu de la ligne ouvre la fiche ; bouton d'au moins 44 px | fl/NotificationBell.jsx | S | D | 3 |
| NT-15 | Le push d'écran verrouillé ne montre ni montant ni nom de client | N-46 | Test : le contenu du push d'un devis accepté n'a ni nom ni montant | an/services.py (_dispatch_webpush envoie titre et texte tels quels) | S | D | 3 |
| NT-16 | La ligne dit pourquoi on la reçoit | N-41 | Déjà couvert par les tests de la raison | an/tests_vx212_pourquoi_je_recois_ca.py | S | A | - |
| NT-17 | Ouvrir le panneau ne marque rien lu et « tout marquer lu » s'annule | N-43 | an/tests_vx208_severity_taxonomy.py::test_read_all_returns_exact_ids_for_undo (ouverture sans marquage : lu dans le code) | fl/NotificationBell.jsx, an/views.py | S | A | - |
| NT-18 | Un envoi d'heures calmes est retenu puis remis au retour | N-15 | an/tests_n1_report_heures_ouvrees.py::test_emise_a_23h10_creee_mais_differee_au_lendemain_08h30 | an/services.py | S | A | - |
| NT-19 | La cloche a deux vues, « À faire » d'abord, à la place des quatre onglets ; les échéances calculées y entrent | N-12 ; NOT-05 | Plus de « Rien à signaler » sous des lignes ; test NotificationBellTabs réécrit | fl/NotificationBell.jsx | L | D | 4 |
| NT-20 | Chaque ligne a « Terminé » et « Reporter » (trois choix), avec un filtre « Non lues » | N-40 | Une ligne reportée disparaît puis revient à l'heure dite | an/models.py (migration additive), an/views.py, fl/NotificationBell.jsx | L | D | 4 |
| NT-21 | Un « à faire » se traite depuis la ligne (approuver, refuser avec motif, prendre, répondre, noter la relance) | N-47 | Une approbation se décide depuis la cloche ; aucun bouton qui ne fait qu'ouvrir | fl/NotificationBell.jsx, an/views.py | M | D | 4 |
| NT-22 | Un « à faire » traité depuis sa fiche quitte la cloche et le push | N-07 | Traiter le prospect depuis sa fiche retire la ligne | an/models.py, an/services.py | M | D | 4 |
| NT-23 | Vide, premier chargement et échec avec « Réessayer », sur la cloche et sur les réglages | N-51 ; NOT-14 | Panne simulée : les deux écrans offrent « Réessayer » et la pastille ne dit pas 0 | fl/NotificationBell.jsx, fp/NotificationsPreferences.jsx | S | D | 4 |
| NT-24 | Cinq ouvertures d'un devis en une heure laissent une seule ligne, qui se met à jour, et un seul push | N-01, N-44 | Test serveur : une ligne avec compteur et dernière heure | an/models.py, an/services.py | L | D | 5 |
| NT-25 | Aucun type « pour information » n'a le push par défaut | N-13 ; NOT-08 | Test : défaut push faux pour tout type d'information | an/services.py (DEFAULT_PREFS a push actif) | S | D | 5 |
| NT-26 | Un état qui dure (stock bas, retard) alerte une fois puis reste dans « À faire » avec son âge | N-05 | Test : dix jours sous le seuil = une alerte | an/sweeps.py | M | C | 5 |
| NT-27 | Un seuil franchi puis refranchi en une minute n'envoie rien | N-06 | Test serveur sur le stock | an/sweeps.py, émetteur stock | S | C | 5 |
| NT-28 | Trois retouches en une minute donnent un envoi avec l'état final | N-11 | Test serveur | an/signals.py | M | C | 5 |
| NT-29 | La page dit l'état de chaque canal, le push de cet appareil en tête ; un abonnement perdu propose « réactiver » ; la cloche abonne vraiment | N-20, N-21, N-48 ; NOT-08 ; inv. demande de permission sans abonnement | Couper puis réactiver en un geste, vu à l'écran | fp/NotificationsPreferences.jsx, features/pwa/pushSubscribe.js, fl/NotificationBell.jsx | M | D | 6 |
| NT-30 | Les réglages se font par famille (Tout, L'important, Rien), détail replié, recherche | N-48 ; NOT-03 | Couper le stock par push prend trois gestes au plus au téléphone | fp/NotificationsPreferences.jsx, an/views.py (pas d'envoi groupé aujourd'hui) | L | D | 6 |
| NT-31 | Chaque réglage dit « Enregistré » et s'annule ; la phrase fausse sur l'application disparaît | NOT-09 | Vu à l'écran | fp/NotificationsPreferences.jsx | S | D | 6 |
| NT-32 | Au téléphone, la page des réglages n'est ni coupée ni déformée | NOT-06 ; N-50 | À 390 px, aucun défilement horizontal, cibles d'au moins 44 px | fp/NotificationsPreferences.jsx | S | D | 6 |
| NT-33 | Les types que rien n'émet ne sont plus proposés | N-24 ; inv. 30 types | Test : la liste des réglages ne contient aucun type sans émetteur | an/services.py (merged_preferences), an/types_evenements.py | S | D | 6 |
| NT-34 | Une page liste toutes les notifications : vues, filtre, recherche, plus anciennes | N-65 ; inv. aucune route | La cloche mène à la page ; on retrouve une ligne d'il y a un mois | features/notifications/, router, an/views.py | L | D | 7 |
| NT-35 | Une nouveauté ne déplace pas la ligne sous le doigt | N-54 | Une arrivée pendant la lecture affiche « n nouvelles » sans décaler | fl/NotificationBell.jsx, page liste | S | D | 7 |
| NT-36 | La liste se traite au clavier (J, K, E, H, U, Z) | N-53 | Dix lignes traitées sans souris | page liste | M | D | 7 |
| NT-37 | Annonce polie des nouveautés, couleur jamais seule, contraste 4,5:1 | N-52 | Contrôle d'accessibilité sans erreur sur cloche et réglages | fl/NotificationBell.jsx, fp/NotificationsPreferences.jsx | S | B | 7 |
| NT-38 | Une seule marque du non-lu, rouge réservé à l'alerte, trois tailles de texte | N-61, N-62, N-63 | Vu à l'écran | fl/NotificationBell.jsx | S | B | 7 |
| NT-39 | La ligne retenue dit « reçu pendant vos heures calmes » | N-15 | Vu à l'écran le lendemain d'un envoi de nuit | an/serializers.py, fl/NotificationBell.jsx | S | D | 8 |
| NT-40 | Chacun peut régler ses heures calmes, par défaut celles de la société | N-15 | Test : deux personnes, deux heures de remise | an/models.py (migration additive), an/services.py | M | D | 8 |
| NT-41 | Un « à faire » non traité est rappelé puis monte d'un niveau, et un acte sur l'objet arrête la suite | N-17 | Test : après le premier appel noté, plus rien | an/sweeps.py | M | C | 8 |
| NT-42 | Un « à faire » non vu en cloche part par push ou e-mail ; pas de double quand il est vu | N-16 | Test serveur sur les deux cas | an/services.py | M | C | 8 |
| NT-43 | Chaque envoi garde un état par canal et un motif ; « m'envoyer un essai » dit vrai | N-19 | Le journal montre pourquoi un envoi n'est pas parti | an/models.py (migration additive), an/services.py, réglages | L | D | 8 |
| NT-44 | La page d'administration montre émetteur, volume sur 30 jours, part suivie d'un geste et part coupée | N-24 | Quatre chiffres réels par type, ou rien | fp/NotificationsAdminSection.jsx, an/views.py | M | D | 9 |
| NT-45 | L'administrateur pose des défauts par rôle sans écraser les choix personnels | N-23 | Test : un choix personnel survit au changement de défaut | an/models.py (migration additive), an/services.py | L | D | 9 |
| NT-46 | Couper le résumé ne coupe pas de vraies alertes (type « digest » utilisé comme fourre-tout) | inv. digest | Les alertes d'administration et de réglages ont leur propre type | adminops/tasks.py, adminops/views.py, parametres/scheduled.py | M | D | 9 |
| NT-47 | Les réglages montrent ce qu'on a reçu cette semaine, avec la coupure sur place | N-49 | Types triés par volume réel, vu à l'écran | an/views.py, fp/NotificationsPreferences.jsx | M | D | 9 |
| NT-48 | Le résumé du matin a un objet de 50 caractères au plus, un bouton, le motif et le réglage ; il ne part que s'il y a du non-lu | N-57, N-14 | Test : un jour sans nouveauté n'envoie rien | an/digests.py | M | D | 9 |
| NT-49 | Une action en masse donne au plus une notification par destinataire | N-10 | Test : réaffecter 50 prospects | an/signals.py | M | C | 10 |
| NT-50 | Un « à faire » non traité ne disparaît pas au bout de 60 jours, et liste et nettoyage annoncent la même durée | N-32 (moitié « à faire ») ; inv. 90 et 60 jours | Test de nettoyage | an/tasks.py, an/views.py | S | D | 10 |
| NT-51 | Un même fait ne produit pas deux alertes par deux tâches planifiées | inv. doublons possibles | Test sur SLA de ticket et péremption de stock | an/sweeps.py, tâches sav et stock (à coordonner) | M | C | 10 |
| NT-52 | « J'ai lu » sur une annonce tient après rechargement, et les annonces sont dans le menu | inv. annonces | Vu à l'écran | features/notifications/AnnoncesPage.jsx | S | B | 10 |
| NT-53 | Une annonce peut viser une personne ou un rôle, et une cible « service » atteint quelqu'un | inv. écran d'administration | Test : chaque cible offerte a des destinataires | fp/NotificationsAdminSection.jsx, an/services.py | M | D | 10 |
| NT-54 | Le son est réservé à l'urgent, au choix de la personne | N-55 | Une information n'émet pas de son | fl/NotificationBell.jsx | S | D | 11 |
| NT-55 | Après 30 jours sans ouverture d'un type, on propose de le passer en résumé, sans rien couper seul | N-25 | La proposition apparaît et se refuse | an/selectors.py, réglages | M | D | 11 |
| NT-56 | Deux densités au choix, gardées après rechargement | N-64 | Vu à l'écran | page liste | S | D | 11 |
| NT-57 | « Devis ouvert » alerte à la première ouverture ; chacun choisit première fois, chaque fois ou jamais | N-02 | Le réglage existe et la ligne porte le nombre d'ouvertures | an/services.py, réglages | M | H | - |
| NT-58 | Les informations arrivent en lots à heures fixes | N-14 | Nombre et heures réglés | an/digests.py | M | H | - |
| NT-59 | Les informations expirent après une durée annoncée | N-32 | Une information plus vieille n'est plus dans la cloche | an/tasks.py | S | H | - |
| NT-60 | Un socle court ne se désactive pas, avec une ligne d'explication | N-22 ; inv. interrupteurs de sécurité sans effet | Ces types n'ont pas d'interrupteur | an/services.py, réglages | S | H | - |
| NT-61 | La colonne WhatsApp grisée disparaît des réglages | N-28 ; inv. colonne qui n'envoie rien | Plus de colonne | fp/NotificationsPreferences.jsx | S | H | - |
| NT-62 | L'heure de lecture n'est montrée à personne d'autre, hors annonces obligatoires | N-56 | Aucune vue « lu par X à 14 h » | an/views.py | S | H | - |
| NT-63 | Une absence déclarée a un remplaçant et des dates | N-18 | Une approbation demandée à un absent arrive au remplaçant | an/models.py, an/services.py | L | H | - |
| NT-64 | Une ouverture douteuse est marquée et n'alerte pas | N-03 | Part réelle lue en production, puis ouverture simulée 5 s après l'envoi : rien | an/services.py, émetteur du devis ouvert | M | I | - |
| NT-65 | Les valeurs d'environnement des notifications en production sont lues (heures calmes, clé du push) | CADM8 (docs/PLAN.md) ; taches-decisions-fondateur.md | Valeurs relevées par Reda | aucun | S | I | - |

**65 lignes.** A : 3, B : 3, C : 8, D : 42, E : 0, F : 0, G : 0, H : 7, I : 2, J : 0.

## Lots dans l'ordre

Au plus cinq tâches par voie. Les H attendent la réponse ; les A et I ne partent pas. Le lot 3 précède les lots 4 et 7, qui affichent ce qu'il prépare ; les lots qui touchent `an/models.py` (3, 4, 5, 8, 9) ne tournent pas en même temps.

| Lot | Nom | Tâches pour agents (B, C, D) |
|---|---|---|
| 1 | Les passations préviennent | NT-01, NT-02, NT-03, NT-04, NT-05 |
| 2 | Le bon destinataire, le bon lien | NT-06, NT-07, NT-08, NT-09, NT-10 |
| 3 | Une ligne qui se comprend | NT-11, NT-12, NT-13, NT-14, NT-15 |
| 4 | La cloche : deux vues et gestes | NT-19, NT-20, NT-21, NT-22, NT-23 |
| 5 | Moins d'envois | NT-24, NT-25, NT-26, NT-27, NT-28 |
| 6 | Les réglages en une minute | NT-29, NT-30, NT-31, NT-32, NT-33 |
| 7 | La liste complète | NT-34, NT-35, NT-36, NT-37, NT-38 |
| 8 | Rythme et preuve | NT-39, NT-40, NT-41, NT-42, NT-43 |
| 9 | Administration et résumé | NT-44, NT-45, NT-46, NT-47, NT-48 |
| 10 | Finitions serveur et annonces | NT-49, NT-50, NT-51, NT-52, NT-53 |
| 11 | Différenciants | NT-54, NT-55, NT-56 |
| hors agents | En attente | NT-16 (A), NT-17 (A), NT-18 (A), NT-57 (H), NT-58 (H), NT-59 (H), NT-60 (H), NT-61 (H), NT-62 (H), NT-63 (H), NT-64 (I), NT-65 (I) |

## Rejeté, et pourquoi

- N-28, WhatsApp comme canal interne : accord préalable, modèles approuvés et message payant (reste à confirmer par Reda, décision 6).
- N-29, SMS interne : expéditeur à préenregistrer au Maroc, 70 caractères dès qu'un accent manque.
- N-30, langue du destinataire : l'équipe travaille en français.
- N-33, tri ou résumé par IA : échec documenté, des règles simples suffisent à neuf personnes.
- N-34, plafond dur qui jette le surplus : peut perdre l'urgent.
- N-35, seuil « pas plus de N par jour » : aucune source ne le fonde.

## À transmettre (sans tâche ici)

- Ventes : « Devis ouvert » et « visiteur concurrent » (N-03, N-04), devis jamais ouvert (N-26, recoupe les relances), doublon possible des factures en retard (`ventes/scheduled.py`), type « digest » utilisé par `ventes/coherence/notification.py`.
- Reporting : le groupe « Financier » compte des factures non échues, sans montant ni date (NOT-07) ; type « digest » dans `reporting/kpi_alertes.py`.
- Approbations : liens `/approbations/...` en 404 (NOT-04), compte d'approbations de toute la société dans le résumé d'attention.
- Accueil / signature : montant 80 399,94 MAD à l'écran de célébration contre 80 400,00 MAD dans la liste (constats).
- Tâches et agenda : rappels de rendez-vous (N-27), deux écrans de réglage des messages ; ATCH11, ATCH18, ATCH61, ATCH63 et ATCH70 restent dans leur plan.
- Portail : les comptes du portail n'ont pas de cloche.

## Décisions à demander au fondateur

| n° | Question | Options | Conseillé, et pourquoi | Maquette |
|---|---|---|---|---|
| 1 | Quand « devis ouvert » doit-il alerter, par défaut ? | première fois ; chaque fois ; jamais | Première fois : 3 067 envois de ce seul type | Preferences |
| 2 | Que voulez-vous recevoir vous-même ? | tout ; ce qui vous attend et un résumé ; le socle seul | Ce qui vous attend et un résumé : trois personnes reçoivent de 2 500 à 4 500 envois | Resume |
| 3 | Combien de résumés par jour, à quelle heure ? | un le matin ; matin et soir ; à la demande | Un le matin à 7 h 30, l'heure du résumé actuel | Resume |
| 4 | Qu'est-ce qui ne se désactive jamais ? | sécurité, approbation, citation ; sécurité seule ; rien | Les trois : ce sont des attentes nominatives | Preferences, TelPreferences |
| 5 | Combien de temps garder une information ? | 30 ; 60 ; 90 jours | 60 : durée du nettoyage actuel | non dessiné |
| 6 | Retirer la colonne WhatsApp des réglages internes ? | retirer ; garder grisée | Retirer : elle n'envoie rien | Preferences |
| 7 | Le chef voit-il l'heure à laquelle on a lu ? | non ; oui | Non, hors annonces à lecture obligatoire | non dessiné |
| 8 | Faut-il déclarer les absences avec un remplaçant maintenant ? | maintenant ; plus tard | Plus tard : équipe de neuf | non dessiné |

Non redemandées : la retenue des envois hors heures ouvrées de la société (décision du 25/09/2026, `an/services.py`) ; le push ne se coupe que par son interrupteur, pas à la déconnexion (12/11/2026, `docs/claude-memory/apar-decisions-fondateur.md`) ; l'icône de notification sur fond bleu nuit (24/11/2026).
