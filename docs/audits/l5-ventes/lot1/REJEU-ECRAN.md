# Rejeu à l'écran, Ventes lot 1 (pile de revue locale, http://127.0.0.1:5251)

Comptes anon_*, Playwright chromium, 1440 px et 390 px. Captures dans `captures/`.

## Verdict

- Tiennent : points 2, 4, 7 (libellé équipe), 8, 9 ; point 6 avec une nuance.
- Ne tiennent pas : point 1 (couleurs des puces facture) et point 3 (relances au téléphone). Point 5 : aucune note « à facturer » vue (donc pas de doublon non plus).
- Deux défauts graves hors grille : montant faux sur l'écran « Affaire signée » (R1), compteurs du cockpit à 0 ou partiels (R2).

## Les dix points

| Point | Résultat | Capture principale |
|---|---|---|
| 1 Couleurs des statuts | faux (partiel) | 01-factures-emises-1440, 02-bc-avant-1440, 02-fac-avant-1440 |
| 2 Puce devis vers liste filtrée | vu (1440 et 390) | 02-bc-apres-1440, 02-fac-apres-1440, 02-bc-apres-390, 02-fac-carte-390, 02-fac-brouillon-carte-390 |
| 3 Téléphone, libellés | BC : vu ; relances : faux | 03-bc-390 ; 03-relances-390, 03-relances-390-haut |
| 4 Lien « Action requise » | vu (1440 et 390) | 04-action-requise-1440, 04-cockpit-lien-390, 04-action-requise-390 |
| 5 Une seule note « à facturer » | pas vu (0 note, 3 acceptations) | 05-historique2-ouverture2-1440, 05-historique-1440 |
| 6 Envoi sans e-mail | vu (nuance) | 06-sans-email-apres-clic-1440 et -390, 06-avec-email-1440 |
| 7 « Saisi par l'équipe » | vu ; « signé par le client » pas joué | 07-liste-details-1440, 07-details-accepte-rejeu-1440 |
| 8 Résidentiel, prix seul puis quantité | vu | 08-frais2-simulation-avant/apres-1440, 08-qte-simulation-apres-1440 |
| 9 Commercial, prix seul, étude recalculée | vu | 09-prix-simulation-avant/apres-1440 |
| 10 Console et 4xx/5xx | relevé ci-dessous | journaux réseau des scripts |

### Détail

**1.** Conformes : brouillon neutre, envoyé en bleu « info », accepté vert, refusé rouge, expiré ambre ; BC en attente ambre, confirmé bleu, annulé rouge ; facture payée verte, annulée rouge. Écarts : R4 et R5. Non vus : puce « Émise » non échue dans la liste des factures, BC « Livré ».

**2.** La puce BC ouvre `?q=BC-202611-0002` : 1 résultat, filtre visible. Puces facture : `?q=FAC-202611-0003` et `?q=BROUILLON-123`, 1 résultat chacune. À 390, la carte filtrée est sous la ligne de flottaison (indicateurs et onglets au-dessus).

**3.** BC au téléphone : cartes, chaque valeur a son libellé. Relances : R3.

**5.** DEV-202612-0099, -0096 et -0093 acceptés avec le compte directeur, fiche rouverte. L'historique porte « Devis accepté le 2027-01-01 par … — option : … », « Lien WhatsApp… », « Devis envoyé au client… », aucune note « à facturer ». Rien non plus dans l'historique du lead ou du chantier, les notifications, les activités, ni dans les historiques des 21 devis déjà acceptés. Un brouillon de facture d'acompte de 30 % est créé à l'acceptation. Non tranché : la note peut dépendre d'une condition que ce parcours ne remplit pas.

**6.** Le menu « Envoyer par email » reste actif sans adresse ; c'est le bouton « Envoyer » du dialogue qui est désactivé, avec la raison « Ce client n'a pas d'adresse e-mail… ». Avec adresse : champ pré-rempli et bouton actif.

**7.** La bulle « Détails » de la liste dit « Acceptation saisie par l'équipe — … » et « Option : Sans batterie ». Nuances : la fiche du devis (`/ventes/devis/<id>`) ne dit rien du mode d'acceptation (07-fiche-equipe-sans-signature-1440) ; les anciens acceptés DEV-202610-0047 et -0046 n'affichent aucune mention.

**8.** DEV-202612-0092, prix Transport 1 080 vers 1 580 TTC : `replace-lines` 200 en 4,4 s, `etude-params` 200 en 0,7 s, environ 10 s du clic à la fin (dont 3 s d'attente du script). Total 65 900 vers 66 400, `etude_params` identique, simulation identique hors totaux (retour 6 vers 6,1 ans). Un premier clic affiche d'abord « La facture d'hiver enregistrée (1 250,75 MAD) s'écarte de celle du lead (1 800 MAD)… cliquez à nouveau pour confirmer ». Puis panneaux 4 vers 6 : 200 en 14,0 s et 1,2 s, environ 20 s ; étude recalculée (2,20 vers 3,30 kWc, production 3 458 vers 5 188 kWh, économie 6 753 vers 7 587 MAD, retour 5,7 vers 6,2 ans) et message d'ajustement (structures 4 vers 6, socles 8 vers 12). Sur d'autres essais (DEV-202612-0098), l'enregistrement a été bien plus long : `replace-lines` 27,8 s.

**9.** DEV-202612-0048 (commercial), Transport 1 800 vers 21 800 TTC : `replace-lines` 200 en 10,6 s puis `etude-params` 1,4 s. Total 89 200 vers 109 200 ; retour 4,0 vers 4,9 ans (sans batterie) et 4,7 vers 5,2 (avec) ; TRI 24,2 vers 19,5 % et 20,6 vers 18,4 %. Le PDF client montre les mêmes 4,9 / 5,2 ans et 109 200 / 205 200 TTC. Devis agricole : pas joué.

## Défauts prouvés

**R1 (grave). « Affaire signée » annonce le montant de l'option non choisie.**
- Gestes : devis envoyé à deux options, « Accepter », nom, « Sans batterie », « Confirmer l'acceptation ».
- Vu : l'écran plein « Bravo ! » affiche 65 900 MAD (total AVEC batterie) alors que le devis est accepté SANS batterie à 37 800 MAD (API : `option_acceptee` = sans_batterie, `total_ttc` = 37800 ; liste : « Reste à payer 37 800,00 MAD »). Reproduit sur DEV-202612-0099 puis -0093 (capturé à 65 899,54 pendant le décompte).
- Attendu : 37 800 MAD.
- Captures : 05-apres-acceptation-1440, 05-fete-sans-batterie-1440, 05-ligne-sans-batterie-1440.

**R2 (grave). Le cockpit Ventes affiche 0 devis en cours et 0 accepté, ou un compte partiel.**
- Gestes : compte anon_admin, connexion, ouvrir `/ventes/cockpit`, attendre.
- Vu : « Devis en cours 0, Devis acceptés 0 » encore après 130 s, sans chargement ni erreur. `GET /api/django/ventes/devis/?page=1&page_size=200` est abandonnée par l'écran vers 21 s ; la même demande directe répond en 55 s (710 devis). En passant d'abord par la liste des devis : « 22 / 3 », alors que les cartes de la liste disent Brouillon 96, Accepté 16. « Factures impayées 0 · 0 MAD » s'affiche aussi 2 à 6 s avant « 11 · 228 110 MAD ».
- Attendu : les vrais nombres, sinon un chargement ou une erreur.
- Réserve : la lenteur peut tenir à l'instrument ; afficher des zéros à la place est un défaut du produit. Avec anon_commercial (moins de données) la demande aboutit (61 / 12), mais ses cartes de liste disent Accepté 7.
- Captures : 04-cockpit-direct-130s-1440, 04-cockpit-apres-liste-anon_admin-1440, 04-cockpit-direct-anon_commercial-1440.

**R3 (majeur). La page des relances à 390 px perd ses libellés.**
- Gestes : ouvrir les relances à 390 px, faire défiler.
- Vu : tableau de bureau de 1006 px dans une boîte de 359 px, montants coupés (« 4 650,0 MA »), en-têtes qui sortent de l'écran.
- Attendu : des cartes avec libellés, comme la liste des BC.
- Captures : 03-relances-390-haut, 03-relances-390, 03-relances-390-commercial-tete.

**R4 (moyen). Sur la liste des devis, les puces facture « Émise » et « Brouillon » sont vertes.**
- Vu : vert, la couleur de « payée / accepté » ; une facture dite « Émise » sur la puce est « En retard » dans la liste des factures.
- Attendu : brouillon neutre, émise « info » (et le retard signalé).
- Captures : 02-fac-avant-1440, 02-bc-avant-1440, 05-ligne-sans-batterie-1440.

**R5 (mineur). La facture « En retard » est rouge, comme « Refusé ».**
- Attendu (brief) : ambre.
- Captures : 01-factures-emises-1440, 02-fac-apres-1440.

## Point 10 : console et réseau

- Erreurs de console : une seule, la ressource en 409 (plus l'avertissement `HydrateFallback`).
- 4xx/5xx du produit : un `409` sur `POST /api/django/ventes/devis/3004/replace-lines/`. Aucun 5xx vu.
- Requêtes abandonnées (`ERR_ABORTED`) : navigations, aperçus remplacés, et surtout `envoyer-email` (POST), `etude-params` (PATCH, 20 s), la liste des devis du cockpit (20 s). Après ces délais l'écran poste `reporting/problemes-client/` (201).

## À vérifier (vu une fois, ou peut-être dû à l'instrument)

- `POST envoyer-email` sur DEV-202612-0097 n'a abouti à aucun des 3 essais (attente jusqu'à 360 s), le devis reste brouillon ; message « La réponse n'est pas arrivée… » après 20 s (06-envoi-apres-attente-1440).
- DEV-202612-0098 : premier enregistrement refusé en 409 « modifié par un autre utilisateur » sans autre éditeur connu (`updated_by_nom` vide), alors que `etude_params` avait changé (08-prix-apres-clic-save-1440). Son `lock_version` est aussi passé de 12 à 13 sans écriture de mon navigateur.
- Même devis : « Devis enregistré » affiché alors que le `PATCH etude-params` venait d'être abandonné à 20 s (08-prix2-apres-clic-save-1440).
- Une fois, la liste des devis a échoué vers 60 s avec « Le serveur met plus de temps que prévu à répondre » (05-liste-lente-1440).

## Pas joué

- « Signé par le client » (point 7) : aucun devis signé par le client sur la copie, et le lien public pointe vers `site-public.invalid`.
- Devis agricole (point 9) : seul un devis commercial a été joué.
- Puce « Émise » non échue en liste des factures et BC « Livré » (point 1) : non rencontrés.

## Optionnel (hors grille)

- Bandeau permanent « Totaux en cours de mise à jour : 687 devis à recalculer » et totaux « Accepté / Envoyé 0,00 MAD » (probablement pas de tâche de fond sur l'instrument).
- Liste des devis : « option choisie : 14 avec batterie · 9 sans batterie » (23) à côté de la carte « Accepté 16 ».
- Les compteurs de statut ne bougent qu'après rechargement.
- À 390 : titre de la barre tronqué (« F.. », « D.. ») ; sur les cartes facture, la liste des mentions manquantes s'écrase en colonne étroite et déborde de la carte (02-fac-brouillon-carte-390).
- La fiche d'un devis remplacé (DEV-202611-0161) dit seulement « Accepté » en tête ; « Remplacé » n'apparaît que dans le tableau du bas.
- L'écran de célébration couvre tout pendant environ 35 s.
- « Onduleur … 909 % du kWc » dans le dimensionnement des très petites tailles.

## À ne pas casser

Liens filtrés des puces ; cartes BC au téléphone ; libellé « saisie par l'équipe » ; bouton d'envoi désactivé avec sa raison ; prix seul qui conserve l'étude ; quantité qui la recalcule avec message d'ajustement ; recalcul commercial identique à l'écran et au PDF ; confirmation sur facture d'hiver divergente.

## Données modifiées sur la copie

- Client id 3029 : adresse essai.rejeu@exemple.ma ajoutée.
- Envoyés puis acceptés : DEV-202612-0099 (sans batterie, BROUILLON-128, chantier CHT-202701-0001), -0096 (avec batterie, BROUILLON-129), -0093 (sans batterie, BROUILLON-130).
- Lignes modifiées : DEV-202612-0098 (Transport 1 580 TTC), -0092 (Transport 1 580 TTC, panneaux 6, total 66 400), -0048 (Transport 21 800 TTC, total 109 200).

Aucun fichier produit modifié, rien de commité ni poussé.
