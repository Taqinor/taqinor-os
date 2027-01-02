# Décisions à poser au fondateur : module SAV (L5, 01/01/2027)

Ce lot n'est PAS posé par la session cloud : la session du poste le regroupe avec les autres modules.
La recommandation est toujours l'option (1). Les décisions déjà prises ne sont pas reposées : ASAV90 (la garantie
repart après un remplacement), ASAV91 (garantie de pose « à confirmer », jamais facturée d'office), ASAV92 (pas de
facturation récurrente des contrats), ASAV93, ASAV94 (le délai repart à la réouverture), ASAV95 (couverture jugée à
la date d'ouverture du ticket).

**Une image par question : `maquettes/Choix.html`** (les options dessinées côte à côte). D17 à D20 viennent de la recherche
contre-vérifiée (`recherche/SYNTHESE-RECHERCHE.md`).

**Les 22 questions ont une réponse : voir « Réponses » plus bas.**

| N° | Question | (1) Recommandé | (2) | (3) | Coût si on se trompe | Exigence |
|---|---|---|---|---|---|---|
| D1 | Écrire au client quand son ticket est créé ? | Oui : un brouillon WhatsApp « demande reçue, numéro … », envoyé d'un clic par le bureau, texte validé par vous | En plus, un e-mail automatique | Rien, comme aujourd'hui | Un message mal réglé part à tous les clients ; rien = le client rappelle | XS-F1 |
| D2 | Que montre la page de suivi ouverte par le lien ? | Les étapes, la date, la raison d'une attente, notre téléphone ; le lien s'éteint 90 jours après la clôture ; sur la page du QR, seulement le type d'appareil | En plus, le prénom du technicien | Le statut seul | Le lien se transfère (sous-question : redemander les 4 derniers chiffres du téléphone quand le lien est ancien ; dire ou non au client ce que la garantie couvre : la maquette ne promet rien) : trop montrer expose le client. « 90 jours » est notre proposition, sans source | XS-F2, F18 |
| D3 | Couverture en trois lignes (matériel, main-d'œuvre, déplacement) : qui la fixe ? | Calculée ; « à confirmer » levé par un responsable, avec un motif | Le technicien la fixe | Garder le oui/non d'aujourd'hui | Facturer à tort, ou offrir la main-d'œuvre. Règle aussi la couverture cochée à la main : sans équipement daté, le ticket reste « à confirmer » | XS-F9 |
| D4 | Délais de garantie par marque (déclarer la panne, renvoyer l'ancienne pièce) | Réglage vide, rempli avec les papiers de votre distributeur | Prérempli avec les documents trouvés sur le web | Pas d'échéance | Les documents trouvés ne sont pas marocains et se contredisent : un délai faux fait perdre une garantie | XS-F10 |
| D5 | Ticket en attente d'une pièce ou du fabricant | Un motif et une date de retour ; le délai promis au client continue de courir, sauf quand c'est le client qu'on attend | Toute attente met le délai en pause | Pas de motif | Option 2 : nos retards deviennent invisibles | XS-F3 |
| D6 | Fiche d'entretien annuel | Courte, une par type (réseau, pompage), points écrits avec votre technicien | Longue liste d'éditeur | Texte libre | Une longue liste se coche sans regarder | XS-F19 |
| D7 | Qui saisit les relevés de compteur et les arrêts d'un appareil ? | Tout compte qui gère équipements ou tickets, technicien compris | Responsable et administrateur | Administrateur seul | Données jamais saisies, ou saisies par trop de monde | XS-F20 |
| D8 | Le technicien lit-il les contrats et les retours au fabricant ? | Oui, sans les prix, avec le menu | Non, tout fermé | Contrats oui, retours non | Il part sans savoir ce qui est couvert | XS-F21 |
| D9 | Alarme réglée | Se marque « résolue » à la main, et c'est proposé à la clôture du ticket lié | Résolue toute seule avec le ticket | À la main seulement | Option 2 : une alarme encore vraie disparaît | XS-F8 |
| D10 | Main-d'œuvre dans le devis de réparation | Une ligne « à chiffrer » avec le temps relevé ; le bureau met le prix | Un tarif horaire réglé une fois | Pas de ligne | Un devis trop bas part chez le client | XS-F12 |
| D11 | Technicien sans réseau | Le brouillon est gardé sur le téléphone, chaque envoi dit son état | Hors ligne complet | Rien | Option 2 : plusieurs lots de travail et des écrasements possibles | XS-S7 |
| D12 | Paliers d'escalade qui n'ont aucun écran de réglage | Les parquer | Un petit écran de réglage | Les supprimer | Une fonction morte fait croire à une surveillance | V1 n° 5 |
| D13 | AGRM38 : lier une commission à l'absence de ticket 90 jours après la pose | Non tant que tous les tickets ne sont pas saisis | Oui, tickets correctifs seulement | Oui, tous | Le vendeur aurait intérêt à ne pas ouvrir de ticket | tri H |
| D14 | AGRM41 : afficher un engagement SAV (délais, zones) | Mesurer trois mois, puis décider | Afficher tout de suite | Ne rien afficher | Promettre trop court se paie ensuite | tri H |
| D15 | ACSV50 : une panne après la POSE compte-t-elle comme « récidive de réparation » (gratuite) ? | Non : une réserve de pose se traite à part | Oui, comme aujourd'hui | — | Un vrai payant devient gratuit, ou l'inverse | tri H |
| D16 | Affectation automatique d'un technicien : pour quels tickets ? | Seulement les demandes d'un client (saisie au bureau, QR, e-mail, WhatsApp) | Tous les tickets, y compris ceux nés d'une alarme ou d'une visite de contrat | Garder : saisie au bureau seulement | Option 2 : des visites planifiées reçoivent un technicien au hasard. Un correctif de l'option 2 existe sur la branche `l5-sav/a-prouver`, non fusionné | XS-F17, V1 n° 9 |
| D17 | Une seule date de fin de garantie par appareil, ou deux ? | Deux : « envers le client » et « par le fabricant ». Inconnue = « à confirmer » ; avertissement si celle du fabricant finit avant la nôtre | Une seule, comme aujourd'hui | — | Une garantie fabricant peut partir avant la pose (Huawei : 180e jour après l'expédition) : on promet au client un échange que nous payons | XS-F23 |
| D18 | Prévenir le client quand son rendez-vous SAV est posé, déplacé ou annulé ? | Un brouillon WhatsApp proposé, un texte par cas, décochable, jamais la nuit | Envoi automatique | Rien, comme aujourd'hui | Rendez-vous manqué sans prévenir : reproche d'au moins 7 auteurs d'avis. Un envoi automatique part aussi quand on se trompe de date | XS-F25 |
| D19 | Quand nous emportons l'appareil du client, lui donner un reçu ? | Oui : reçu daté à la prise et au retour, nombre de jours compté sur la fiche | Une note libre, comme aujourd'hui | — | Sans reçu, pas de preuve de qui détient l'appareil. Une loi marocaine en parle (loi 31-08, art. 73) : à confirmer par un professionnel, l'ERP n'en dira rien | XS-F22 |
| D20 | Ajouter des champs à la base du module SAV pour D1, D3, D4, D5, D17 et D19 selon vos réponses ? | Oui, en une seule fois, champs facultatifs, rien de modifié ni supprimé | Lot par lot | Non : on garde les écrans d'aujourd'hui | Sans accord, ces lots ne se construisent pas (règle maison : un changement de base se demande) | XS-F3, F9, F10, F22, F23 |
| D21 | Un ticket « Nouveau » réglé au téléphone : le résoudre d'un seul geste ? | Oui : « Réglé à distance » est proposé dès « Nouveau » ; l'historique garde le passage « En cours » puis « Résolu » | Aussi pour une réparation sur site | Non, comme aujourd'hui : il faut d'abord le passer « En cours » | Vu sur le vrai écran le 01/01/2027 : le bouton n'apparaît pas sur un ticket neuf. Trop permis = des tickets fermés sans travail | XS-F24 |
| D22 | Un technicien qui a le ticket, mais pas le chantier, voit-il les appareils de ce chantier ? | Oui, pour les chantiers des tickets qui lui sont affectés, en lecture | Non : seulement l'appareil déjà lié au ticket (ce que fait la branche) | — | Vu sur le vrai écran le 01/01/2027 : sa liste d'appareils est vide, il ne peut pas lier le bon onduleur. C'est un droit d'accès, donc votre décision | XS-F4, suite de D-ACSV-2 |

## Réponses (01/01/2027)
**Répondu par Reda via le poste, 01/01/2027.** La session du poste lui a montré les maquettes (Tickets, SuiviClient,
ClotureTel, Equipement, D2, D17) et a transmis ses réponses ; elles n'ont pas été tapées dans la session cloud.

| N° | Réponse |
|---|---|
| D1 | (1) Brouillon WhatsApp envoyé d'un clic. Texte choisi par Reda le 02/01/2027 dans la fenêtre du poste (« Short, with the number »), valeur par défaut du réglage : « Bonjour, nous avons bien reçu votre demande. Votre numéro de suivi : {numéro}. Vous pouvez suivre son avancement ici : {lien}. TAQINOR ». Aucun délai promis. Le nom de la société vient de son profil |
| D2 | (1) Étapes, date, raison d'une attente, notre téléphone ; lien éteint 90 jours après la clôture ; page du QR : type d'appareil seulement ; rien de promis sur la garantie |
| D3 | (1) Calculée ; un responsable lève « à confirmer », avec un motif |
| D4 | (1) Réglage vide, rempli avec les papiers du distributeur ; rien de prérempli depuis le web |
| D5 | (1) Motif et date de retour ; le délai court toujours, sauf quand on attend le client |
| D16 | (1) Seulement les demandes d'un client (bureau, QR, e-mail, WhatsApp) |
| D17 | (1) Deux dates ; inconnue = « à confirmer » ; avertissement si celle du fabricant finit avant la nôtre |
| D18 | (1) Brouillon WhatsApp proposé, un texte par cas, décochable, jamais la nuit |
| D20 | (1) Une seule migration, champs facultatifs, rien de modifié ni supprimé |
| D22 | (1) Oui, en lecture, pour les chantiers des tickets qui lui sont affectés |
| D6, D7, D8, D9, D10, D11, D12, D13, D14, D15, D19, D21 | (1) pour les douze, « Yes, all twelve ». La question lui disait que D19 touche la loi 31-08, art. 73, à confirmer par un professionnel ; l'ERP ne dit rien de la loi |

### Précisions répondues par Reda le 02/01/2027, dans la fenêtre du poste
| Sujet | Réponse | Ce qui en découle |
|---|---|---|
| D3, portée du « à confirmer » | « Yes, refuse until decided (Recommended) » | Ni facture automatique ni devis de réparation tant qu'une ligne est « à confirmer », pour personne |
| D7, D8, D22, portée du technicien | « Readings yes, contracts of his team only (Recommended) » | Il saisit relevés et arrêts sur l'appareil de son ticket ; il ne lit que les contrats et retours fabricant des chantiers de son équipe, toujours sans prix |
| Clôturer un ticket résolu automatiquement (question posée par le poste : « SAV: should closing a ticket that was resolved automatically also require a cause and a remedy? ») | « Yes, require them » | Aucun ticket ne se clôture sans cause ni remède (ou leur motif écrit), qu'il ait été résolu à la main ou par une visite terminée, et par aucune porte : clôture simple, sans facture, en lot, réponse type, assistant, balayage automatique. Les tickets déjà clôturés ne sont pas réécrits |
| Les quatre autres messages (D18) et les fiches réseau et pompage (D6) | « Claude drafts, I validate », puis, les six textes lus en entier : « yes to all six » (02/01/2027) | Allumés mot pour mot (`textes-a-valider.md`) ; la fiche pompage de 8 points remplace les 10 pour les nouvelles visites ; « site professionnel » inchangé |

## Ce que le fondateur seul peut fournir
- Les papiers de garantie et la procédure de retour de son distributeur marocain (Huawei, Deye, autres marques posées). Rien ne les remplace (D4).
- La lecture des deux fiches d'entretien par son technicien (D6).
