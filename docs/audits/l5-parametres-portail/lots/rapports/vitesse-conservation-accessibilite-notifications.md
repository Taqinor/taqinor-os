# Vitesse, conservation, accessibilité des notifications (02/01/2027)

Mesures sur une base d'essai PostgreSQL 16 : 100 000 lignes, puis 140 000 ; une personne a 5 000 lignes dont 300 non lues, puis
40 000 lignes archivées en plus. Une seule machine, rien en production : ce sont des ordres de grandeur.

## Vitesse de la cloche et de la liste

| Écran ou compteur | 100 000 lignes | Avec 40 000 archivées, avant | Après `0095_notif_cloche_idx` | Requêtes |
|---|---|---|---|---|
| Compteur de la pastille | 12 ms | 34 ms, 40 000 lignes lues pour rien | 12 ms, 300 lignes lues, aucune pour rien | 4 |
| Liste « À faire » (20 lignes) | 24 ms | — | lit les 2 650 lignes ouvertes, plus les 45 000 | 4 |
| « Pour information », « Terminées » | 23 à 29 ms | — | — | 4 |
| Recherche | 73 ms | — | — | 4 |

Test : `tests.VolumeEtDeuxSocietesTests.test_cinq_mille_lignes_et_un_long_historique` (plafond de 4 requêtes par écran, compteur
servi par l'index, zéro ligne écartée). Le plan du compteur, même personne, même base :

```
sans l'index : Bitmap Heap Scan … Rows Removed by Filter: 45000          Execution Time: 8.680 ms
avec l'index : Index Only Scan using notif_cloche_idx … (aucun filtre)   Execution Time: 0.148 ms
```

L'index est partiel (lignes ouvertes, non archivées) : 1,3 Mo pour 140 000 lignes. Posé sans bloquer les écritures, en 0,6 s.

## Tâches de fond sur 100 000 lignes

| Tâche | Durée | Requêtes |
|---|---|---|
| Relais des envois ratés (toutes les 5 min) | 0,62 à 0,73 s | 452 pour 40 personnes |
| Remise des notifications différées (toutes les 5 min, relais compris) | 0,67 s | 442 |
| Contrôle du matin | 0,14 s | 42 |
| Résumé du jour ; de la semaine | 0,04 s ; 0,07 s | 24 ; 42 |
| Ménage de nuit, 71 000 lignes touchées | 0,15 à 0,20 s | 3 |
| Prospects chauds, reports échus, suivi, chiffres | 0,03 s au plus chacune | 6 au plus |

Le relais relit les heures de chaque personne (environ 11 requêtes par personne) : son coût suit l'effectif, pas la table.

## Ce qui est gardé, combien de temps

| Quoi | Durée | Ensuite |
|---|---|---|
| Information lue | 60 jours après sa création | Supprimée |
| Information jamais lue | 60 jours | Archivée : hors de la liste, puis supprimée au bout de 24 mois |
| « À faire » sans suite | Jusqu'au geste | Reste visible, quel que soit son âge |
| Ligne terminée | 60 jours après le jour où elle est **terminée** | Supprimée |
| Ligne classée d'office le 02/01/2027 | 60 jours après sa création | Archivée, puis 24 mois |
| État d'un envoi (push, e-mail) | La vie de la ligne | Part avec elle |
| Message WhatsApp | La durée déclarée au registre (prospects, 3 ans) | Numéro et texte effacés, date et statut gardés |
| Abonnement d'un téléphone | Jusqu'à ce que le navigateur le dise mort | Supprimé |

Corrigé ici : la commande `classer_anciennes_notifications` marquait lues des lignes déjà archivées, et le ménage de la nuit
suivante les aurait supprimées (`test_classer_ne_fait_rien_supprimer`).

**Décidé par le fondateur le 02/01/2027, construit** (`conservation.py`, tests `PurgeNotificationsAnciennesTests`)
- **K1.** Les 60 jours d'une ligne terminée partent du jour où elle est terminée ; « Terminées » la montre aussi longtemps.
- **K2.** Une archive est supprimée au bout de 24 mois, par le ménage de 2 h 45, société par société, par paquets de 1 000. Aucune
  colonne ne date l'archivage : il faut 24 mois et 60 jours depuis l'arrivée, et 24 mois depuis la dernière lecture. Une archive
  peut donc partir un peu plus tard, jamais plus tôt.
- **Les lignes classées le 02/01/2027.** Les plus jeunes n'étaient pas archivées mais « terminées » : l'ancien ménage les aurait
  supprimées à 60 jours. Elles sont maintenant archivées, et aucune ne part avant le 02/01/2029.

**Compter avant la première nuit, sans rien écrire** (la commande n'a pas d'option pour écrire) :

`python manage.py compter_nettoyage_notifications`, puis avec `--le 2029-01-02`

Mesuré sur 100 000 lignes : le compte 0,05 s, le ménage de 40 000 archives 1,5 s.

Une ligne par société : à supprimer, à archiver, archives de plus de 24 mois. Aujourd'hui, le dernier nombre doit être 0. Avec
`--le`, il montre les archives ordinaires de 2026 qui arriveront au bout de leurs 24 mois, jamais les lignes classées ce jour-là.

## La commande unique, sur 140 000 lignes

| Passage | Résultat | Durée |
|---|---|---|
| À blanc | 32 507 lignes à classer, dont 13 871 non lues ; 24 950 ont plus de 60 jours | 0,08 s |
| Avec `--appliquer` | 32 507, par paquets de 1 000 | 2,06 s |
| Pendant ce temps, une personne écrit et compte en boucle | 230 passages, la pire attente 124 ms | — |
| Second passage | 0 ligne | 0,09 s |
| Ménage de la nuit suivante | les 32 507 lignes classées sont toujours là | 0,09 s |

Elle ne verrouille que le paquet en cours. Les lignes de plus de 60 jours sont gardées en base et sortent de la liste ; elle le dit.

## Accessibilité : la cloche, la liste, « Mes notifications »

Contrôlé à 1440 et 390 px, clair et sombre, au clavier seul, avec axe, et à 200 % de taille de texte. Pas contrôlé : un vrai lecteur
d'écran (NVDA, VoiceOver), ni un vrai téléphone.

| Règle | Avant | Maintenant | Preuve |
|---|---|---|---|
| Ouvrir | Le focus restait sur le bouton | Il entre dans la cloche, qui se nomme « Notifications » | `NotificationBell.test.jsx`, « La cloche sans souris ni écran » |
| Agir | Après « Terminé » ou une heure de « Reporter », le focus retombait en haut de la page | Il va à la ligne qui prend la place | Même bloc |
| « Marquer comme lu » | Pareil | Il reste sur la ligne | Même bloc |
| Fermer | Échap rendait le focus, le bouton « Fermer » non | Les deux le rendent à la cloche | Même bloc |
| « Mes notifications », « Couper » | Focus perdu | Ligne suivante | `NotificationsPreferences.whatsapp.test.jsx` |
| Onglets | Flèches seules | Début et Fin aussi ; l'onglet et sa liste se désignent | `NotificationBell.test.jsx` |
| Noms | « Terminé » répété sans dire de quoi | Chaque ligne est un groupe qui porte le nom du dossier | Même bloc |
| Arrivée | « Nouvelle notification », rien de plus | Le dossier et la phrase ; à plusieurs, leur nombre. Annoncé sans couper la lecture | Même bloc, et vu à l'écran |
| Cibles au toucher | « Régler » faisait 43 px | 44 px partout à 390 px | Mesuré à l'écran |
| Texte à 200 % | « Fermer » sortait de l'écran ; titres coupés ; cartes et niveaux débordaient | Tout tient, à 390 et à 1440 | Mesuré à l'écran |
| Contraste | — | Aucun défaut, clair et sombre | axe |

Les trois règles mesurées à l'écran (44 px, 200 %, contraste) n'ont pas de test automatique : les tests de ce module n'affichent pas de
vraie page. Un contrôle e2e de la cloche, comme `frontend/e2e/taches-a11y.spec.js`, les garderait ; il touche la CI, à vous de dire.

Gardé : à la souris, les boutons font 28 à 40 px comme sur la maquette (24 px est le minimum de la règle AA). axe signale deux boutons à
demi cachés sous « Voir toute la liste » : ils se dégagent en faisant défiler, et le clavier les amène en vue. Le résumé d'une
famille se coupe par « … » ; son contenu entier est à un appui.
« Terminées » vide disait « ces trois derniers mois » ; la liste en couvre deux : corrigé.
