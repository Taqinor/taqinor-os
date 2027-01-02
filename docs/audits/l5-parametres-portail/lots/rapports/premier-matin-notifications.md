# Notifications : le premier matin après la mise en ligne (02/01/2027)

La production vient de classer 12 132 lignes (21 retenues laissées). Chaque tâche qui tourne seule a été relue contre une ligne classée (`lue`, `vue`, terminée à sa date de création, archivée au-delà de 60 jours), puis rejouée : classement, résumés, livraisons, balayage, rappels douze jours plus tard.

**Pour celui qui déploie : la correction doit être en ligne avant le lundi 4 janvier, 8 h 00 (Casablanca),** premier balayage d'un jour ouvré. Sans elle, les alertes du premier tableau repartent une fois. Ce n'est qu'un doublon : rien n'est perdu, et il ne se répète pas.

## Ce qui serait reparti, corrigé

| Alerte | Pourquoi | Maintenant |
|---|---|---|
| Facture en retard ; demande d'achat sans décision | Avant, une alerte par jour. Maintenant, une par échéance, retenue par un marqueur neuf : au premier passage, aucun marqueur n'existe, donc tout repart | Une ligne classée il y a moins de 7 jours vaut annonce : le marqueur est posé, rien n'est envoyé |
| Stock bas, surcapacité, lots qui périment ; commande fournisseur en retard ; document fournisseur qui expire | Le même marqueur neuf (`etats.py`) | De même. Un article, un lot ou une commande de plus alerte toujours |
| Prospect chaud sans contact | Une alerte d'avant le marqueur n'est retenue que par sa ligne ; classée donc lue, la purge la supprime à 60 jours, et le même prospect aurait sonné de nouveau | Le marqueur est posé au premier passage |
| « Votre supérieur a vu la demande » (devis) | La ligne classée est lue : le vendeur lisait « vu » sans que personne n'ait rien ouvert | Une lecture faite par le classement ne compte pas |
| État de stock qui rechute après 60 jours | La ligne rouverte restait archivée, donc invisible | Elle revient dans la liste |

Sept jours couvrent les jours chômés sans cacher une vraie nouvelle échéance. Les tests échouent sur le code d'avant : `PremierMatinTests` (4 sur 5) et `test_facture_classee_a_la_mise_en_ligne_ne_repart_pas`. L'état rouvert n'a pas de test à lui.

## Ce qui tenait déjà, testé

- **Compteurs** : non lues, pastille, « À faire » et « À lire » à zéro.
- **Résumé du matin** : il ne part pas s'il n'y a rien de neuf ; aucune ligne classée n'y est comptée.
- **Résumé de la semaine** : il part, avec les totaux de la société (chantiers, devis, factures, SAV), aucune ligne classée.
- **Appareil et e-mail** : ni la file, ni la reprise d'un envoi raté, ni le rappel d'un « à faire » ne touchent une ligne classée.

## Ce qui sonnera lundi, et c'est voulu

- Les 21 lignes retenues : jamais livrées, elles arrivent à l'ouverture ou dans le résumé du Directeur.
- Le rappel du jour des relances (CRM) et les tâches du jour : ils annoncent la journée, pas d'anciennes lignes.
- Une facture en retard déjà annoncée n'est plus dans « À faire » et n'y reviendra qu'à une nouvelle échéance. C'est la conséquence de D-PP-33 ; elle reste dans Factures.

## Autres modules, par lecture

Rien à demander. CRM, Chantiers et Stock se protègent par la date de création, que le classement ne change pas ; SAV et les approbations par leur propre marqueur, antérieur à la mise en ligne.
