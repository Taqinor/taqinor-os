# Décisions du fondateur — campagne L5 six modules

## Salve du 01/01/2027 (outil de questions, maquettes `maquettes/PLANCHE.html` sous les yeux)

| id | Module | Question | Réponse de Reda |
|---|---|---|---|
| D-PP-1 | Portail client | Portail à onglets avec compte, ou pages par lien au téléphone ? | **Pages par lien.** Un message ouvre une page pour un acte, sans mot de passe ; la page d'état existante est étendue ; le portail à onglets reste en l'état, sans développement. |
| D-PP-2 | Portail client | Comment le client paie depuis la page ? | **Virement seulement** : RIB à copier, bouton « J'ai effectué le virement », le bureau confirme la réception. Pas de paiement par carte. |
| D-PP-3 | Documents | Une pièce attendue avant la pose manque : que fait la fiche ? | **Elle prévient seulement** (ce qui manque, bouton pour demander au client). Rien n'est bloqué. |
| D-PP-4 | Tâches et agenda | Qui a le module ? | **Tout le monde, après les correctifs graves** (pas d'essai de deux semaines avec une seule personne). |
| D-PP-5 | Rôles et connexion | Désactiver son propre compte ? | **Interdit.** Une autre personne habilitée le fait ; désactiver quelqu'un demande confirmation et ferme ses séances. |
| D-PP-6 | Rôles et connexion | Connexion en deux étapes obligatoire pour qui ? | **Pour personne** : proposée à tous depuis « Mon compte », facultative. (L'option conseillée, obligatoire pour le Directeur et les administrateurs, n'a PAS été retenue.) |
| D-PP-7 | Notifications | Que reçoit le Directeur ? | **Ce qui l'attend** (approbations, mentions, passations) sonne ; le reste arrive dans un résumé par jour à 7 h 30. |
| D-PP-8 | Campagne | Quel module d'abord ? | **Rôles et connexion, les points de sécurité réels d'abord** (auto-désactivation, séances non fermées, mot de passe oublié), puis le Portail client, puis le reste. |
| D-PP-9 | Portail client | Combien de temps le lien de suivi reste-t-il ouvert après la réception (un jour aujourd'hui) ? | **Jusqu'au dossier complet** : ouvert tant que le dossier administratif n'est pas marqué complet, puis fermé (PT-15). |
| D-PP-10 | Portail client | « Portail à onglets laissé en l'état » interdit-il aussi les petites réparations ? | **Non : réparer le téléphone et les confirmations** (PT-01 à 04, PT-20 côté client, PT-22), sans rien ajouter de neuf. |
| D-PP-11 | Toutes sessions | Qui déploie ? | **Claude déploie lui-même après chaque merge** (« deploy yourself and keep this in memory and supress the old i deploy ») ; la minuterie du serveur reste éteinte. |
| D-PP-12 | Documents | Durée par défaut d'un lien de partage et d'un lien de dépôt ? | **30 jours**, date visible et modifiable sur chaque lien (débloque DT-03 et DT-13). |
| D-PP-13 | Documents | Que faire des 35 écrans et modèles vides sur 46 ? | **Les cacher** du menu ; données et code gardés. |
| D-PP-14 | Documents | Pièces comptables (factures, justificatifs de dépense, notes de frais) : effacement définitif refusé, le Directeur passe outre avec trace ? | **Oui, comme construit.** |
| D-PP-15 | Documents | Fermer aussi « Chantiers » et « Portail client » aux remaniements des rôles ordinaires ? | **Oui**, comme « Documents clients » et « Importé ». |
| D-PP-16 | Notifications | Qui d'autre que le Directeur reçoit « stock bas » ? | **Ceux qui tiennent le stock** (rôle stock), dans leur cloche ; le Directeur le garde dans le résumé de 7 h 30. |
| D-PP-17 | Notifications | « Concurrent suspect » et « appareil partagé » : résumé ou tout de suite ? | **Tout de suite** au Directeur. |
| D-PP-18 | Notifications / Rôles | Une page pour voir et fermer ses propres séances ? | **Oui, « Mes appareils »** dans le menu du compte ; l'alerte « nouvel appareil » y mène. |
| D-PP-19 | Documents | Un système de fichiers ou deux ? | **Une vue commune** : chaque fiche montre ses fichiers des deux endroits dans une seule liste ; rien n'est déplacé. |
| D-PP-20 | Documents | Qui ajoute et qui partage depuis le terrain ? | **Tout rôle qui voit la fiche ajoute ; les responsables et le Directeur partagent** avec le client. |
| D-PP-21 | Portail client | Un client qui ne peut plus entrer ? | **Le bureau renvoie l'accès** (PT-06) ; ni lien par e-mail ni code par téléphone. |
| D-PP-22 | Portail client | « Mes chantiers » ou la page de suivi : laquelle fait foi ? | **« Mes chantiers » montre la page de suivi** ; l'ancien écran disparaît. |
| D-PP-23 | Portail client | Afficher « Prochaine nouvelle le … » ? | **Oui, seulement si une personne a saisi la date**, et elle est rappelée ce jour-là. |
| D-PP-24 | Portail client | Les cinq ajouts prévus dans les onglets (PDF de facture, « À faire », documents rangés, refuser ou faire modifier un devis, panne avec photo) ? | **Les construire en pages par lien**, la panne avec photo d'abord. |
| D-PP-25 | Portail client | Réduire les 11 onglets à 3 à 5 au téléphone ? | **Non**, la barre défile. |
| D-PP-26 | Portail client | « J'ai effectué le virement » : que remplit le client ? | **Date, montant, photo du reçu facultative** ; la facture reste due jusqu'à la confirmation du bureau. |
| D-PP-27 | Portail client | Quel délai de réponse afficher ? | **Aucun**, tant que personne ne s'engage à le tenir. |
| D-PP-28 | Portail client | Jusqu'où va l'arabe ? | **Les pages par lien seulement**, relues par une personne arabophone avant la mise en ligne. |
| D-PP-29 | Tâches | Tâche née de l'ERP quand sa fiche avance seule ? | **Close par l'ERP** (un champ, migration additive). |
| D-PP-30 | Tâches | « Reporter » au téléphone ? | **Dans la fiche de la tâche seulement.** |
| D-PP-31 | Tâches | Compte de A qui travaille dans B : suggestions de B ? | **Oui.** |
| D-PP-32 | Tâches | « tu » ou « vous » ? | **Garder « tu »** dans Tâches (réponse non recommandée choisie par le fondateur). |
| D-PP-33 | Notifications | Classer toutes les vieilles lignes non lues avant la mise en ligne de la cloche ? | **Oui, toutes**, elles restent lisibles dans l'historique. |
| D-PP-34 | Documents | Nom du document caché sur un lien à mot de passe ? | **Oui, caché.** |
| D-PP-35 | Documents | « Numériser » au menu ? | **Le remettre au menu** (réponse non recommandée choisie). |
| D-PP-36 | Paramètres / Ventes | Figer aussi les réglages encore lus en direct par un devis envoyé ? | **Tous** ; les devis d'avant novembre 2026 restent comme ils sont. À construire par Ventes (règle 4). |
| D-PP-37 | Paramètres | Menu des paramètres ? | **Liste toujours à gauche.** |
| D-PP-38 | Paramètres | « Enregistrer » et erreurs ? | **Bouton au premier changement, erreurs à l'enregistrement.** |
| D-PP-39 | Paramètres | Messages impossibles à couper ? | **Le code de signature seul.** |
| D-PP-40 | Paramètres | Parties jamais remplies ? | **Montrées seulement si le module est actif** ; rien n'est supprimé. |
| D-PP-41 | Paramètres | Famille interdite à un rôle ? | **Cachée.** |
| D-PP-42 | Paramètres | Réglages au téléphone ? | **Les petits réglages aussi.** |
| D-PP-43 | Paramètres | RIB ou droits changés : qui est prévenu ? | **E-mail au Directeur pour les deux** (réponse non recommandée choisie), plus le journal. |
| D-PP-44 | Paramètres | Un interrupteur par message automatique (une migration) ? | **Oui** : TP-48, 50, 52, 53, 54. |
| D-PP-45 | Paramètres | E-mail de relance réglé à deux endroits ? | **Garder** (le texte du niveau passe avant) **et le dire à l'écran.** |
| D-PP-46 | Paramètres | Équipes à trois endroits ? | **Tout dans Équipe** (réponse non recommandée choisie) ; Leads et Avancé montrent avec un lien. |
| D-PP-47 | Paramètres | Texte de société avec `{lien}` ignoré ? | **Utiliser le texte de la société** ; une accolade seule est refusée à l'enregistrement. |
| D-PP-48 | Paramètres | Accusé WhatsApp des publicités Meta ? | **Corriger la phrase** : il part seul une fois réglé. |

## Réponses du fondateur du 02/01/2027 après-midi (outil de questions), D-PP-49 à D-PP-80

| N° | Module | Décision |
|---|---|---|
| D-PP-49 | Rôles | Seul un Directeur modifie ou supprime le rôle « Directeur » et tout rôle portant le passe-outre (copies comprises). |
| D-PP-50 | Rôles | Accès d'urgence : bouton « Terminer maintenant » pour ceux qui peuvent l'accorder, écrit à l'historique. |
| D-PP-51 | Rôles | « Mot de passe oublié » accepte l'e-mail s'il appartient à un seul compte ; l'écran ne dit jamais si un compte existe. |
| D-PP-52 | Rôles / Portail | Anonymiser un client ferme son compte portail et en efface nom et e-mail. |
| D-PP-53 | Rôles | Mot de passe du personnel : 12 caractères au moins. |
| D-PP-54 | Rôles | Un Directeur peut utiliser « Mot de passe oublié ». |
| D-PP-55 | Rôles | Un administrateur ne pose plus le mot de passe d'un autre : il envoie un lien (TR-27). |
| D-PP-56 | Rôles | Sur le compte d'un Directeur, un Administrateur peut seulement débloquer ; rôle, mot de passe et fermeture restent au Directeur. |
| D-PP-57 | Portail (I) | Date dépassée : la phrase neutre suffit. |
| D-PP-58 | Portail (J) | Le portail à onglets montre les pannes signalées par lien (compteur et onglet SAV). |
| D-PP-59 | Portail (K) | Contact qui ne doit pas voir les montants : le lien de suivi seul. |
| D-PP-60 | Portail (L) | Chantier annulé, facture impayée : elle reste due jusqu'à l'avoir, le bureau est prévenu. |
| D-PP-61 | Portail (M) | « Liens envoyés » : aussi la commerciale pour ses clients, sans les liens « Votre dossier ». |
| D-PP-62 | Portail (N) | Client en arabe : messages en arabe, allumés avec les pages après relecture. |
| D-PP-63 | Portail (O) | Une seule page de suivi, celle de l'ERP, ouverte aussi par le devis signé. |
| D-PP-64 | Paramètres | Première mise en route : liste de huit étapes, pour le Directeur seul, qui disparaît quand les étapes 1 à 6 sont remplies ou confirmées ; à l'envoi d'un devis, avertir sans bloquer. |
| D-PP-65 | Paramètres | Un modèle de message avec une accolade seule est refusé à l'enregistrement. |
| D-PP-66 | Documents | Mots dans les PDF cherchables : oui, PDF nés d'un ordinateur, nouveaux dépôts d'abord. |
| D-PP-67 | Documents | Noms plus clairs proposés aussi au dépôt de plusieurs fichiers. |
| D-PP-68 | Documents | Signatures ouvertes par un bouton dans Documents. |
| D-PP-69 | Documents | Dépôt d'un client par lien : le créateur du lien est prévenu dans la cloche. |
| D-PP-70 | Documents | Effacer un client coupe tout de suite ses liens de documents. |
| D-PP-71 | Documents | Geste « Ne concerne aucune fiche » ; arabe proposé d'office une fois relu ; `regles-acl` et `planifications` restent cachés. |
| D-PP-72 | Notifications | Le lundi, seul le résumé de la semaine (F1). |
| D-PP-73 | Notifications | Écran d'administration : D1, D2, D3, D4, fin d'annonce (D5), D7, D9, D10 construits ; épingle, D6, D8, D11 non. |
| D-PP-74 | Notifications | Coupes de bruit F2 (revient sur une décision antérieure), F3, F4, F5, F6, F7 acceptées. |
| D-PP-75 | Notifications | F8 acceptée CONTRE l'avis de la session et contre la décision du 04/10/2026 : un prospect du soir ou du week-end attend l'ouverture (la ligne est créée tout de suite, sonnerie et e-mail attendent). |
| D-PP-76 | Tâches | Points 1 à 10 de la liste : avis de la session accepté (10 : la cloche nomme la tâche, jamais l'écran verrouillé ni l'e-mail). |
| D-PP-77 | Tâches | Agendas privés ; heures hors fenêtre grisées au Ramadan ; geste au doigt inchangé ; notes lisibles sans réseau ; une coche hors réseau compte pour son jour (la veille au plus). |
| D-PP-78 | Tâches | Répétitions : « après N fois » (migration), choix dans la fiche, phrases lues en plus, « celle-ci ou toutes les suivantes ». |
| D-PP-79 | Tâches | La page « Vie privée » dit qu'un Administrateur peut réinitialiser un mot de passe et se connecter à la place de la personne. |
| D-PP-80 | Tâches | Une activité confiée se lie à la tâche de la personne qui la reçoit ; l'ancienne tâche reste, sans le lien. |
| D-PP-81 | Portail | Virement annoncé : le client corrige son annonce (date, montant, reçu) tant que le bureau ne l'a pas vérifiée. |
| D-PP-82 | Portail | Une invitation reste valable quand le compte de celui qui invite est désactivé. |
| D-PP-83 | Portail | La commerciale envoie ou copie le lien de suivi de SES clients ; elle ne coupe jamais un lien. |
| D-PP-84 | Documents | Fichier déposé sur le lien d'un créateur parti : le commercial du client est prévenu ; à défaut, les responsables. |
| D-PP-85 | Documents, Portail | Un lead « Darija » ne reçoit PAS l'arabe par défaut : le bouton de langue seulement. |
| D-PP-86 | Documents | Un lien protégé par code reste en français tant que la personne n'a pas choisi : rien à changer. |
| D-PP-87 | Documents | Les PDF déjà dans la bibliothèque deviennent cherchables, en tâche de fond (commande à blanc d'abord, lancée par le bureau après le déploiement). |
| D-PP-88 | Documents, Portail | Le fondateur relit l'arabe lui-même : un fichier par module (français, arabe, où, correction). L'arabe reste éteint d'ici là. |
| D-PP-89 | Documents | Suivi des garanties (DT-60) : une proposition écrite d'abord (quoi, coût, module propriétaire) ; rien de construit. |
| D-PP-90 | Notifications | Une notification terminée reste 60 jours à compter du jour où elle est TERMINÉE. |
| D-PP-91 | Notifications | Les notifications archivées sont supprimées après 24 mois. |
| D-PP-92 | Rôles | Une clé d'accès n'a jamais plus que le rôle ACTUEL de son propriétaire. |
| D-PP-93 | Rôles | Le bouton « Lecture seule » laisse décochés les droits sensibles (prix d'achat, marges, bulletins, exports). |
| D-PP-94 | Rôles | Un compte sans rôle ne voit rien (0 compte concerné en production le 02/01/2027, compté en lecture seule). |
| D-PP-95 | Rôles | E-mail changé par un Administrateur : l'ancienne adresse est prévenue et le lien de mot de passe vers la nouvelle n'agit que 24 h après ; un Directeur passe outre. |

Relevé en production le 02/01/2027 (lecture seule) : « Début des appels » 9 h, « Fin des appels » 20 h, messages dès
8 h 30, pause du vendredi 11 h 30-15 h — la décision D-PP-75 s'applique donc après 20 h et le week-end.

## Décisions encore à poser
Chaque tri (`tri/<module>.md`, section des décisions) liste les siennes avec l'option conseillée. Elles se posent au DÉBUT
du lot du module concerné (L5.md § 3, étape 2), pas avant : une tâche de classe H ne part pas à un agent tant que sa
décision n'est pas prise.
