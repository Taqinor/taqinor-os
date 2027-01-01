# Notifications : notes des maquettes (L5)

Direction (`recherche/notifications-SYNTHESE.md` et lecture à l'écran) : beaucoup moins de notifications, chacune dit qui, quoi et quand et mène à la bonne fiche, séparées entre « À faire » et « Pour information » ; des réglages qu'on fait en une minute ; une passation à un collègue le prévient toujours. Point de départ mesuré en production (`usage-prod.md`) : 12 105 envoyées, 27 lues.

Contrôle `capturer.cjs` sur les six écrans (dernier passage) : `dehors []`, `coupe []`, `petits []`, `dores 1`, `cibles []`, polices chargées. Les noms, montants et comptes affichés sont des données d'exemple inventées ; les chiffres « reçu ces 7 derniers jours » ne viennent pas de la production. Les réglages des messages automatiques aux clients (Paramètres) ne sont pas dessinés.

## 1. Notifications-Cloche : la cloche sur ordinateur
- Exigences : N-12, N-15, N-41, N-42, N-43, N-44 (titres « Nouveau » / « Précédent »), N-45, N-47, N-58 non dessiné, N-60, N-61, N-62.
- Constats résolus : NOT-02 (client, ville, qui a fait quoi, heure), NOT-05 (la pastille se vide à l'ouverture, plus de « Rien à signaler » sous des lignes), NOT-15 (activité confiée), NOT-12 (nom cité), NOT-16 (« Régler » est un bouton à part, hors de la ligne).
- Écran actuel à côté : `etape0/notifications/captures/bur-dir-cloche-1.png`.
- Ce qui change : deux vues à la place des quatre onglets par module ; panneau de 480 px au lieu de 320 ; chaque ligne porte ses gestes. Aucun bouton ne fait qu'ouvrir : toucher la ligne ouvre la fiche.
- Nos choix, à confirmer : « Terminé » en doré sur la première ligne seulement ; les échéances calculées d'aujourd'hui (onglets Échéances et Financier) rejoignent les deux vues.

## 2. Notifications-TelCloche : la cloche au téléphone
- Exigences : N-12, N-15, N-40, N-41, N-47, N-50.
- Constats résolus : NOT-01 (demande d'intervention confiée à Hamza), NOT-02, NOT-16.
- Écran actuel à côté : `etape0/notifications/captures/tel-com-p25-cloche.png`.
- Ce qui change : la feuille basse est gardée ; « Je la prends », « Terminé », « Reporter » visibles sans balayage ; les trois choix de report s'ouvrent dans la carte.
- Nos choix, à confirmer : heures proposées (14 h 00, le lendemain 8 h 30, lundi suivant).

## 3. Notifications-Preferences : mes réglages (ordinateur)
- Exigences : N-02, N-20, N-21, N-22, N-48, N-49, N-52 (état écrit, pas seulement coloré).
- Constats résolus : NOT-03 (familles avec un niveau, détail replié, recherche), NOT-08 (état du push de cet appareil en tête), NOT-09 (« Enregistré » avec « Annuler » ; la phrase fausse disparaît).
- Écran actuel à côté : `etape0/notifications/captures/bur-tech-prefs-1.png`.
- Ce qui change : plus de tableau ; la colonne WhatsApp n'est plus là (N-28, à confirmer).
- Nos choix, à confirmer : noms des familles ; « L'important » = seulement ce qui attend un geste ; heures calmes affichées en exemple (la société les règle déjà).

## 4. Notifications-TelPreferences : mes réglages (téléphone)
- Exigences : N-20, N-22, N-48, N-50.
- Constats résolus : NOT-06 (ni ovales ni colonne coupée à 390 px), NOT-08, NOT-03.
- Écran actuel à côté : `etape0/notifications/captures/tel-tech-prefs-1.png`.
- Ce qui change : « Activer sur ce téléphone » en haut (aujourd'hui sous 124 lignes) ; couper une famille = un toucher sur « Rien ».
- Non dessiné : le détail d'une famille au téléphone, l'état « push perdu, réactiver » (N-20).

## 5. Notifications-Liste : la liste complète, vide, en échec
- Exigences : N-01, N-02, N-40, N-43, N-44, N-51, N-53, N-54, N-65.
- Constats résolus : NOT-14 (« Réessayer » et phrase claire), NOT-02.
- Écran actuel à côté : aucun (il n'existe pas de liste complète, `inventaire-notifications.md`) ; panne actuelle : `etape0/notifications/captures/bur-com-etat-panne500-cloche.png`.
- Ce qui change : trois vues (À faire, Pour information, Terminées), « Non lues seulement », recherche, « Voir les plus anciennes » ; une ligne par dossier, mise à jour.
- Les cartes « Quand rien n'attend », « Quand le chargement échoue » et l'aperçu « Pour information » montrent des états, elles ne sont pas affichées ensemble avec la liste.

## 6. Notifications-Resume : le résumé du matin (e-mail au téléphone)
- Exigences : N-14, N-57.
- Ce qui change : objet « Salma, 3 choses à faire aujourd'hui », un seul bouton, le motif et le réglage en pied ; aucun envoi s'il n'y a rien.
- Nos choix, à confirmer : 7 h 30 les jours de travail (heure du résumé actuel, `inventaire-notifications.md`).

## Non dessiné
Invite à activer le push (N-20), journal d'envoi et essai (N-19), page d'administration des types (N-23, N-24), écran verrouillé (N-46), deux densités (N-64), absence (N-18). N-63 (trois tailles de texte au plus) n'est tenu que dans la cloche sur ordinateur ; les autres écrans en utilisent davantage.

## Coûts visés (référence : `etape0/notifications/cout.md`)
| Tâche | Aujourd'hui | Visé |
|---|---|---|
| Voir ce qui est nouveau | 1 clic, titres sans nom ni date | 1 clic, client et heure sur chaque ligne |
| Ouvrir la fiche depuis une notification | 2 clics | 2 clics (cloche, ligne) |
| Marquer une ligne traitée | 2 clics, pastille à jour après 12 s | 2 clics, pastille déjà vidée à l'ouverture |
| Tout marquer lu | 2 clics (3 avec annuler) | inchangé |
| Ouvrir mes réglages | 2 clics | 2 clics |
| Couper un type | 3 clics, jusqu'à 6,3 écrans (ordinateur) et 11,4 (téléphone) à parcourir | 3 clics depuis une ligne (cloche, Régler, choix), sans défiler |
| Couper une famille | 2 puis 4 par canal (14 au total) | 3 clics (cloche, réglages, « Rien ») |
| Activer le push de l'appareil | 2 + 1, en bas de page | 2 + 1, en haut |
| Ticket, activité ou citation confiés à un collègue | aucune notification | une notification, avec le nom de qui confie |

Les cibles sont comptées sur les maquettes, pas mesurées sur un écran construit.
