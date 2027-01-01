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

## Décisions encore à poser
Chaque tri (`tri/<module>.md`, section des décisions) liste les siennes avec l'option conseillée. Elles se posent au DÉBUT
du lot du module concerné (L5.md § 3, étape 2), pas avant : une tâche de classe H ne part pas à un agent tant que sa
décision n'est pas prise.
