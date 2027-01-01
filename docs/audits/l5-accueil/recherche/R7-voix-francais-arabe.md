# R7 — Voix d'utilisateurs en français et en arabe (accueil, approbations)

Lecture du 01/01/2027.

## A lire avant tout : cette lane n'a ouvert AUCUNE page

- 7 appels `WebFetch` : 6 sur `www.dolibarr.fr` et 1 sur `www.odoo.com`, tous en échec (`getaddrinfo ENOTFOUND` : hôte hors des domaines réseau autorisés de la session, ou inexistant). L'outil demande, après un second hôte en échec, de ne plus essayer d'autres sites : aucun autre hôte n'a été tenté.
- Tous les points ci-dessous sont donc en **« extrait seul »** et, selon le brief, **ne fondent rien**. Ils servent de liste de fils à ouvrir.
- Les « citations » sont des fragments rendus par `WebSearch` (texte passé par un modèle de résumé), **non vérifiés sur la page** : ne pas les reprendre comme mot pour mot. Les titres de fils et les adresses viennent de la liste de résultats.
- Aucun pseudonyme ni aucune date n'a pu être relevé. **Comptes d'auteurs distincts : non établis** pour tous les thèmes, dans les deux langues. Aucun thème n'atteint le seuil de 3 auteurs vérifiés.
- **Arabe : aucune voix d'utilisateur trouvée** (9 recherches en écriture arabe : pages d'éditeurs, aide générique sur les notifications de téléphone, fils Odoo en anglais).

Pour lever le blocage : autoriser `www.dolibarr.fr`, `www.odoo.com`, `www.developpez.net` (et les sites d'avis voulus) dans les réglages réseau de la session, puis ouvrir les adresses ci-dessous.

## Points

Toutes les lignes : « extrait seul », « non datée », auteur non relevé.

### Écran d'accueil / tableau de bord

| id | type | affirmation | fragment (non vérifié) | adresse | langue |
|---|---|---|---|---|---|
| R7-01 | U | Un fil porte sur la personnalisation du tableau de bord de l'accueil Dolibarr. | titre : « personnaliserle tableau de bord del'espace accueil » | https://www.dolibarr.fr/forum/15-retours-dexperiences-utilisateursintegrateurs/58223-personnaliserle-tableau-de-bord-del-espace-accueil | fr |
| R7-02 | U | La disposition des widgets est par utilisateur, et limiter certains widgets à certains profils resterait sans solution simple. | « c'est à l'utilisateur de le faire » | https://www.dolibarr.fr/forum/t/accueil-tableau-de-bord/40122 (attribution à ce fil probable, non certaine) | fr |
| R7-03 | U | Des widgets ou leurs graphiques disparaissent de l'accueil après une montée de version (Dolibarr ou PHP). | titres : « widget ne s'affichent plus », « Les graphiques des widgets ne s'affichent plus » | https://www.dolibarr.fr/forum/t/php-8-1-16-page-dacceuil-widget-ne-saffichent-plus-dolibarr-16-0-4/42355 ; https://www.dolibarr.fr/forum/t/les-graphiques-des-widgets-ne-saffichent-plus/27606 | fr |
| R7-04 | U | En V22, des widgets produits/stocks manquent. | titre : « V22 - Widgets Produits / Stocks » | https://www.dolibarr.fr/forum/t/v22-widgets-produits-stocks/50972 | fr |
| R7-05 | U | Un fil demande à recevoir des notifications sur le tableau de bord. | titre : « Recevoir des notifications sur le tableau de bord » | https://www.dolibarr.fr/forum/t/recevoir-des-notifications-sur-le-tableau-de-bord/27232 | fr |
| R7-06 | U | Un utilisateur veut remplacer le tableau de bord affiché juste après la connexion (OpenERP, ancien). | « changer la page d'accueil (tableau de bord) qui apparaît juste après l'authentification » | https://www.developpez.net/forums/d1018852/logiciels/solutions-d-entreprise/erp/odoo-ex-openerp/openerp-web-page-d-accueil/ | fr |
| R7-07 | U | Un utilisateur Sage X3 veut personnaliser des pages d'accueil qui couvrent plusieurs domaines. | « ses pages d'accueil touchent plusieurs domaines différents » | https://www.developpez.net/forums/d1877144/logiciels/solutions-d-entreprise/erp/sage/page-d-accueil-sage/ (attribution probable) | fr |
| R7-08 | U | Page d'accueil blanche dans Sage X3. | titre : « Menu d'accueil = page blanche dans ERP Sage X3 » | https://www.developpez.net/forums/d1037287/logiciels/solutions-d-entreprise/erp/sage/menu-d-accueil-page-blanche-erp-sage-x3/ | fr |
| R7-09 | P | Le tableau de bord d'accueil d'Axonaut est loué pour sa personnalisation. | « votre tableau de bord d'accueil est personnalisable facilement » | https://tool-advisor.fr/logiciel-erp/axonaut/ | fr |
| R7-10 | P | Un avis Dolibarr juge que le tableau de bord mériterait d'être développé (mise en page, graphiques). | « mériterait d'être développé un peu » | https://www.softwareadvice.fr/reviews/131476/dolibarr (page exacte de l'avis incertaine) | fr |

### Approbations / validation

| id | type | affirmation | fragment (non vérifié) | adresse | langue |
|---|---|---|---|---|---|
| R7-11 | U | L'approbateur n'est pas averti à la soumission sans réglage de notification, et la notification ne distingue pas les droits : le second approbateur est prévenu trop tôt. | « ajouter la notification sur l'événement de validation de la commande fournisseur » | https://www.dolibarr.fr/forum/t/validation-en-3-etapes-dolibarr-9-0-3/30732 | fr |
| R7-12 | U | Le bouton d'approbation d'une commande fournisseur mène à une page blanche (v18.0.1), liée à la notification par e-mail. | « installer l'extension fileinfo » | https://www.dolibarr.fr/forum/t/v18-0-1-page-blanche-sur-bouton-approbation-commande-fournisseur/44382 | fr |
| R7-13 | U | Valider une commande fournisseur échoue. | titre : « Impossible de valider une commande fournisseur » | https://www.dolibarr.fr/forum/t/impossible-de-valider-une-commande-fournisseur/38128 | fr |
| R7-14 | U | Plusieurs responsables sont voulus pour approuver une note de frais ; le champ approbateur sert surtout à désigner qui est informé. | titre : « Plusieurs responsables pour approuver une note de frais » | https://www.dolibarr.fr/forum/t/plusieurs-responsables-pour-approuver-une-note-de-frais/46837 | fr |
| R7-15 | U | Un fil porte sur le processus de demandes d'achats (contenu non lu). | titre : « Processus de Demandes d'Achats » | https://www.dolibarr.fr/forum/t/processus-de-demandes-dachats/21840 | fr |
| R7-16 | P | Un utilisateur de l'application Sellsy regrette l'absence de notification quand un devis est validé, et l'absence d'agenda. | paraphrase seulement | https://apps.apple.com/fr/app/sellsy-crm/id1532040961 (attribution à cette page probable) | fr |

### Hors langues de la lane (anglais), à transmettre à la lane concernée

| id | type | affirmation | adresse |
|---|---|---|---|
| R7-17 | U | Des bons de commande « To Approve » n'apparaissent pas dans le module Approvals. | https://www.odoo.com/forum/help-1/po-pending-approval-not-showing-up-in-the-approvals-module-183555 |
| R7-18 | U | Le responsable n'a pas le bouton d'approbation (achats ; congés). | https://www.odoo.com/forum/help-1/purchase-approval-button-not-appearing-185709 ; https://www.odoo.com/forum/help-1/odoo-12-members-of-leaves-manager-don-t-get-button-approve-when-employees-requested-leave-162610 |
| R7-19 | U | Comment prévenir par e-mail le responsable qu'un bon de commande attend. | https://www.odoo.com/forum/help-1/how-to-notify-by-email-the-manager-when-porder-approval-is-pending-129179 |

Le résultat `https://www.odoo.com/ar/forum/...-183555` est la même question sous l'interface arabe du forum ; ce n'est pas une voix arabe (contenu non lu).

## Ce que disent les sources (indices à confirmer, aucun n'est établi)

1. Dans les fils Dolibarr trouvés sur la validation, la gêne visible est que l'approbateur n'est pas averti, ou pas au bon moment (R7-11, R7-14).
2. La notification et l'action d'approbation sont couplées : une panne d'envoi casse l'approbation elle-même (R7-12).
3. Le bouton d'approbation absent ou le circuit qui n'aboutit pas revient dans plusieurs titres de fils, dont des fils anglais hors périmètre (R7-13, R7-17, R7-18).
4. La demande en attente peut exister sans apparaître dans l'écran d'approbation unique (R7-17, anglais).
5. Sur l'accueil, les titres de fils français portent sur la personnalisation (R7-01, R7-02, R7-06, R7-07) et sur des éléments qui disparaissent ou ne s'affichent pas (R7-03, R7-04, R7-08).
6. Un fil demande des notifications directement sur le tableau de bord (R7-05).
7. Sur le téléphone, un seul indice, en site d'avis : pas de notification de validation (R7-16).
8. Aucune plainte trouvée disant que l'accueil est « surchargé », « lent » ou « inutile ». Cela reflète la faiblesse de la recherche, pas une absence de plainte.

Raisons de départ : aucune trouvée liée à l'accueil ou aux approbations. Contournements vus (extraits seuls) : réglage de notification e-mail sur l'événement de validation (R7-11) ; désactiver l'envoi de notification pour pouvoir valider (extrait de la recherche Dolibarr, fil v14 non identifié).

## A garder / à éviter

Aucun produit n'a été étudié en profondeur (aucune page lue) : pas de verdict.

## Contre-argument

Les sites d'avis louent le tableau de bord d'accueil (R7-09 ; même tonalité dans les résultats sur independant.io et finance-heros.fr pour Axonaut). Ce sont des pages à incitation probable (P). Requêtes essayées pour une plainte contraire : « Axonaut avis tableau de bord accueil inconvénients utilisateurs », « Sellsy application mobile avis ... lent reproche quitté », « Appvizer avis Dolibarr OR Odoo tableau de bord validation ... surchargée ».

## Zones minces

- Tout : contenu réel, auteurs, dates des fils R7-01 à R7-16. Source : ouvrir ces adresses une fois les hôtes autorisés.
- Voix arabes et maghrébines : rien. A essayer une fois le réseau ouvert : io.hsoub.com, forum Odoo arabe, avis App Store / Google Play de Daftra et Qoyod.
- Usage au Maroc, validation par WhatsApp hors outil : rien (requêtes Maroc : comparatifs et pages d'éditeurs seulement).
- EBP, commentcamarche : rien de pertinent remonté. Appvizer : aucune page remontée.

## Sources qui ont refusé

Aucun site n'a opposé de refus. Deux hôtes n'ont pas pu être résolus (réglage réseau de la session) : `www.dolibarr.fr`, `www.odoo.com` (`getaddrinfo ENOTFOUND`). Aucun contournement tenté.

## Compte

- Recherches : 25 / 25, dont 9 en écriture arabe.
- Pages lues : 0 (7 tentatives en échec).
- Points : U 16 (dont 3 en anglais hors périmètre), P 3, E 0, T 0. Total 19.
- Langues des points : français 16, anglais 3, arabe 0.
