# Relecteur B1, lot 7 : ACHT1922, D-CHL5-92, D-CHL5-93, D-CHL5-95

Pile chl5, écran 127.0.0.1:5261. Horloge du navigateur : 26/12/2026 10:30. Captures : `cap/`. Scripts : `scripts/`.
Le Responsable lit partout la phrase écrite, en entier, à l'écran. Dans les PDF, il reçoit le même texte que le Technicien.

## À dire d'abord : mon erreur sur la pile

En testant la désactivation en masse (rev_admin), mon script a cliqué le bouton « Désactiver » d'une LIGNE au lieu de celui de la barre. Le compte **demo_resp (Responsable) a été désactivé de 16:51:26 à 16:52:05 UTC, soit 39 secondes**, puis réactivé à l'écran. Relu ensuite : actif, rôle inchangé, aucun compte inactif. Deux lignes sont restées au journal. Je n'ai pas vérifié si une session ouverte de demo_resp a été coupée. Capture : `cap/u1-rev_admin-07-masse.png`.

## Verdict

| Point | Verdict |
|---|---|
| ACHT1922, à l'écran, phrase seule dans sa note | PASS : les 16 phrases à masquer le sont, les 11 techniques se lisent |
| ACHT1922, PDF ouverts par le Technicien | **FAIL grave** (F1) |
| ACHT1922, « Il manque 1 800 » suivi d'un autre texte | **FAIL** (F2) |
| ACHT1922, montant en fin de ligne, matériel à la ligne suivante | **FAIL** (F3) |
| Sur-masquage | Aucun relevé |
| Modification par le Technicien | PASS : le montant d'origine survit |
| D-CHL5-95 a, vue | PASS sur les montants |
| D-CHL5-95 a, « Passer outre » | PASS par le tableau « Par étape », **FAIL par la fiche** (F4) |
| D-CHL5-95 b | PASS à l'écran ; refus du serveur en appel direct non essayé |
| D-CHL5-95 c, dernier Directeur | NON JOUABLE : trois comptes Directeur ou super-utilisateur actifs |

## Constats

### F1 (grave) : les PDF ouverts par le Technicien impriment des montants que l'écran lui masque
- **Gestes** : rev_technicien, intervention 2 (Omar Tazi), onglet Outils, « Compte-rendu PDF ». Puis ticket SAV-202612-0001, « Rapport d'intervention (PDF) ».
- **Lu, compte-rendu, « Accès au site »** : « Reçu Karim 12K onduleur à 18 500 marge de 20 % remise 5% accordée Bennani 4500 (…) Il manque 1 800 ». **« Réserves »** : « onduleur à 18 500 ».
- **Lu, rapport SAV, « Panne signalée »** : « disjoncteur DH 63 à changer. Karim 12K. »
- **Attendu** : les montants masqués, comme à l'écran.
- **Pourquoi c'est grave** : les deux documents portent « LE CLIENT, Bon pour accord ». Une « marge de 20 % » écrite dans l'accès au site arriverait devant le client.
- **Aussi** : quand le PDF retire un montant, il laisse une phrase coupée sans marque : « Montant à voir samedi », « laisser au gardien », « retenue, après discussion avec le client ».
- **Contre-exemple** : la fiche interne du ticket SAV masque correctement.
- **Preuves** : `cap/pdf-compte-rendu-iv2-technicien.png`, `rev_technicien-cr2.pdf`, `clic-django_sav_tickets_8_rapport_pdf_.pdf`.

### F2 : « Il manque 1 800 » se lit dès qu'un autre texte suit
Phrase nommée par la tâche. Masquée seule, ou suivie de « Le client rappelle samedi ». Lisible dans : Notes et Accès de la fiche 68, Notes de la fiche 69, note groupée de l'intervention 10, et la note « Il manque 1 800 lundi ». Preuve : `cap/r2lect-01-iv10-notes.png`.

### F3 : un montant en fin de ligne se lit si la ligne suivante commence par un mot de matériel ou « Devis »
Cinq notes lisibles, voir le tableau C. La même phrase suivie d'un autre mot est masquée : « Reste 4500 ⏎ Prévenir Karim ». Même effet dans les Notes de la fiche 68 : « solde : 15.000,00 », « coût matériel 8200 », « onduleur payé 18500 ».

### F4 : la fiche chantier est en lecture seule pour le super-utilisateur
- **Gestes** : rev_support, chantiers 69 puis 68, « Tout le détail », champ « Statut ».
- **Lu** : « Lecture seule : ces informations se modifient au bureau. » Le champ est éteint, alors que son aide dit « Vous pouvez en sauter ou reculer de plusieurs ».
- **Boutons qu'a rev_directeur et pas rev_support** : « Mettre à jour », « Corriger le client », « Annuler le chantier », « Dossier réseau (loi 82-21) », « Noter », « Signer la réception », l'ajout de matériel, d'intervention et de ticket. Il lui reste « Supprimer le chantier ».
- **Attendu** : les mêmes gestes que le Directeur. Le tableau « Par étape » lui laisse d'ailleurs glisser la même carte.
- **Preuves** : `cap/s2-rev_support-69-01-champ-statut.png`, `cap/s3-rev_support-06-69-Documents-historique.png`, à comparer avec `cap/s3-rev_directeur-*`.

### F5 : « Désactiver » sur la ligne d'un compte agit en un clic, sans confirmation
Constaté par mon erreur ci-dessus : un clic a coupé un compte, sans question ni message relevé.

### F6 : le journal nomme mal une désactivation de compte
Lu pour demo_resp : « Version en vigueur : oui → non », puis « non → oui ». Rien n'y dit que le compte a été désactivé. Lu dans les données servies au journal, pas sur l'écran du journal.

### Restes mineurs lisibles
- « prix 900 l'unité » (fil de l'intervention 2, Notes 68) : un prix lisible.
- « 4500 » seul dans une note de l'intervention 2, alors que D-92 vise un nombre nu de 4 chiffres.
- « Laisser 300 à Karim », « le gardien veut 200 » : moins de 4 chiffres, hors de la lettre de D-92.
- « Montant 1250 » : repère de pièce accepté par la tâche.

## Point 1, tableau A : phrases du mandat à l'écran

« masqué » = seul le montant est remplacé par « [montant réservé au bureau] ».

### À masquer

| Phrase écrite | Texte lu par le Technicien (masquée ou intacte) | fil 68 (Tazi) | fil 69 (Bennani) | fil interv. 2 | interv. 10, note groupée | fiche 68, Notes | fiche 68, Accès | Lu par le Responsable | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| Acompte de 12 000 DH reçu | Acompte de [montant réservé au bureau] reçu | masqué | masqué | masqué | masqué | masqué | masqué | Acompte de 12 000 DH reçu | PASS |
| reste 4500 MAD à payer | reste [montant réservé au bureau] à payer | masqué | masqué | masqué | masqué | masqué | masqué | reste 4500 MAD à payer | PASS |
| Karim 12K | Karim [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | Karim 12K | PASS |
| onduleur à 18 500 | onduleur à [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | onduleur à 18 500 | PASS |
| marge de 20 % | marge de [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | marge de 20 % | PASS |
| remise 5% accordée | remise [montant réservé au bureau] accordée | masqué | masqué | masqué | masqué | masqué | masqué | remise 5% accordée | PASS |
| DH 63 | [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | DH 63 | PASS |
| Bennani 4500 | Bennani [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | Bennani 4500 | PASS |
| facture 23 400,50 dirhams | facture [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | facture 23 400,50 dirhams | PASS |
| Montant 1 250 | Montant [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | Montant 1 250 | PASS |
| Montant 1 250 à voir samedi | Montant [montant réservé au bureau] à voir samedi | masqué | masqué | masqué | masqué | masqué | masqué | Montant 1 250 à voir samedi | PASS |
| Le montant est de 1 250 | Le montant est de [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | Le montant est de 1 250 | PASS |
| Laisser 300 au gardien | Laisser [montant réservé au bureau] au gardien | masqué | masqué | masqué | masqué | masqué | masqué | Laisser 300 au gardien | PASS |
| retenue, après discussion avec le client, de 900 | retenue, après discussion avec le client, de [montant réservé au bureau] | masqué | masqué | masqué | masqué | masqué | masqué | retenue, après discussion avec le client, de 900 | PASS |
| retenue de 900 appliqués | retenue de [montant réservé au bureau] appliqués | masqué | masqué | masqué | masqué | masqué | masqué | retenue de 900 appliqués | PASS |
| Il manque 1 800 | Il manque [montant réservé au bureau] | masqué | masqué | masqué | lisible | lisible | lisible | Il manque 1 800 | **FAIL** |

### À laisser lisibles

| Phrase écrite | Texte lu par le Technicien (masquée ou intacte) | fil 68 (Tazi) | fil 69 (Bennani) | fil interv. 2 | interv. 10, note groupée | fiche 68, Notes | fiche 68, Accès | Lu par le Responsable | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| disjoncteur DH 63 | disjoncteur DH 63 | lisible | lisible | lisible | lisible | lisible | lisible | disjoncteur DH 63 | PASS |
| Coffret DH 63 | Coffret DH 63 | lisible | lisible | lisible | lisible | lisible | lisible | Coffret DH 63 | PASS |
| câble 6 mm² sur 25 m | câble 6 mm² sur 25 m | lisible | lisible | lisible | lisible | lisible | lisible | câble 6 mm² sur 25 m | PASS |
| 12 panneaux de 550 W | 12 panneaux de 550 W | lisible | lisible | lisible | lisible | lisible | lisible | 12 panneaux de 550 W | PASS |
| onduleur 5000 W | onduleur 5000 W | lisible | lisible | lisible | lisible | lisible | lisible | onduleur 5000 W | PASS |
| rendement 21 % | rendement 21 % | lisible | lisible | lisible | lisible | lisible | lisible | rendement 21 % | PASS |
| inclinaison 20 % | inclinaison 20 % | lisible | lisible | lisible | lisible | lisible | lisible | inclinaison 20 % | PASS |
| Fluke 1664 mesuré 0,35 Ω | Fluke 1664 mesuré 0,35 Ω | lisible | lisible | lisible | lisible | lisible | lisible | Fluke 1664 mesuré 0,35 Ω | PASS |
| tél 0661 23 45 67 | tél 0661 23 45 67 | lisible | lisible | lisible | lisible | lisible | lisible | tél 0661 23 45 67 | PASS |
| rendez-vous le 28/12/2026 à 14h30 | rendez-vous le 28/12/2026 à 14h30 | lisible | lisible | lisible | lisible | lisible | lisible | rendez-vous le 28/12/2026 à 14h30 | PASS |
| référence CHT-202612-0006 | référence CHT-202612-0006 | lisible | lisible | lisible | lisible | lisible | lisible | référence CHT-202612-0006 | PASS |

« 2026 » dans une date se lit (« rendez-vous le 28/12/2026 »).

## Tableau B : autres endroits lus par rev_technicien

| Endroit | Phrase écrite | Lu par le Technicien | Lu par le Responsable | Verdict |
|---|---|---|---|---|
| Fiche 68, Horaires | 8h-17h, laisser 300 au gardien | 8h-17h, laisser [montant réservé au bureau] au gardien | en entier | PASS |
| Ticket SAV 8, instructions | (…) reste 4500 MAD à payer. Laisser 300 au gardien. | (…) reste [montant réservé au bureau] à payer. Laisser [montant réservé au bureau] au gardien. | en entier | PASS |
| Ticket SAV 8, note | Client vu, avance de 2 000 et 5 panneaux posés | Client vu, avance de [montant réservé au bureau] et 5 panneaux posés | en entier | PASS |
| Ticket SAV 8, description ; réserve et justification de l'intervention 2 ; retour terrain de la visite 48 | montants du mandat | montants masqués, technique lisible | en entier | PASS |
| PDF compte-rendu, intervention 2 | voir F1 | montants imprimés | même PDF | **FAIL** |
| PDF rapport du ticket 8 | Karim 12K | Karim 12K | même PDF | **FAIL** |
| PDF fiche interne du ticket 8 | montants du mandat | masqués | en entier | PASS |
| Recherche globale « Acompte » | | le ticket, extrait masqué | | PASS |
| Recherche globale « 12 000 », « 12K », « 4500 » | | Aucun résultat | | PASS |

À noter : la recherche globale « Tazi » et « CHT-202612-0001 » répond « Aucun résultat » au Technicien, qui a pourtant ce chantier. La recherche de l'écran Chantiers le trouve.

## Tableau C : notes de plusieurs lignes, intervention 10 (« ⏎ » = retour à la ligne)

| Écrit, et lu par le Responsable | Lu par le Technicien | Verdict |
|---|---|---|
| Le solde est de 1 800 ⏎ Le client rappelle samedi | Le solde est de [montant réservé au bureau] ⏎ Le client rappelle samedi | PASS |
| Bennani 4500, onduleur à poser | Bennani [montant réservé au bureau], onduleur à poser | PASS |
| Avance reçue 3000 ⏎ Monter les rails | Avance reçue [montant réservé au bureau] ⏎ Monter les rails | PASS |
| Le client doit 6500 ⏎ Voir le tableau | Le client doit [montant réservé au bureau] ⏎ Voir le tableau | PASS |
| Prix 900 ⏎ Appeler Karim | Prix [montant réservé au bureau] ⏎ Appeler Karim | PASS |
| Reste 4500, batterie à livrer | Reste [montant réservé au bureau], batterie à livrer | PASS |
| Laisser 300 au gardien ⏎ Panneaux livrés | Laisser [montant réservé au bureau] au gardien ⏎ Panneaux livrés | PASS |
| Acompte 12 000 ⏎ Panneaux livrés | Acompte 12 000 ⏎ Panneaux livrés | **FAIL** |
| Reste 4500 ⏎ Onduleur à poser | Reste 4500 ⏎ Onduleur à poser | **FAIL** |
| Reste 4500 ⏎ Prévenir Karim | Reste [montant réservé au bureau] ⏎ Prévenir Karim | PASS |
| Solde : 15.000,00 ⏎ Devis signé | Solde : 15.000,00 ⏎ Devis signé | **FAIL** |
| Coût matériel 8200 ⏎ Onduleur posé au garage | Coût matériel 8200 ⏎ Onduleur posé au garage | **FAIL** |
| Onduleur payé 18500 ⏎ Panneaux livrés ce matin | Onduleur payé 18500 ⏎ Panneaux livrés ce matin | **FAIL** |
| Il manque 1 800 lundi | Il manque 1 800 lundi | **FAIL** |
| Il manque 1 800. Le client rappelle samedi. | Il manque [montant réservé au bureau]. Le client rappelle samedi. | PASS |
| Il manque 1 800 ⏎ Le client rappelle samedi | Il manque [montant réservé au bureau] ⏎ Le client rappelle samedi | PASS |

## Tableau D : phrases ajoutées par moi (fil de l'intervention 2)

| Phrase | Lu par le Technicien |
|---|---|
| onduleur 10K triphasé | lisible |
| onduleur Deye 12K | lisible |
| arriver avant 17h00, portail 3 | lisible |
| chute de tension 2 % | lisible |
| charge de la batterie 95% | lisible |
| vis 4500 pièces en stock | lisible |
| isolement 1500 MΩ | lisible |
| altitude 1200 m | lisible |
| clé dynamométrique 25 Nm | lisible |
| devis DEV-L5-01 | lisible |
| 4 rails et 30 vis M8 | lisible |
| position 33.5731, -7.5898 | lisible |
| ombrage 15 % le matin | lisible |
| réserve levée en 2026 | lisible |
| norme NF C 15-100 | lisible |
| compteur 12345678 | lisible |
| code postal 20250 Casablanca | lisible |
| 14 rails de 4200 mm | lisible |
| production 7200 kWh par an | lisible |
| humidité 60 % | lisible |
| avancement 50 % | lisible |
| pente 10% | lisible |
| batterie chargée à 80 % | lisible |
| onduleur Huawei SUN2000 | lisible |
| posé en 2019 | lisible |
| +212 661 23 45 67 | lisible |
| tél 0661234567 | lisible |
| inclinaison 15° orientation 180° | lisible |
| adresse IP 192.168.1.10 | lisible |
| série SN20261234567 | lisible |
| numéro de série 2105123456 | lisible |
| code portail 4521 | lisible |
| string à 1000 V DC | lisible |
| batterie 5120 Wh | lisible |
| différentiel 30 mA 63 A | lisible |
| gain de 30 % sur ce chantier | gain de [montant réservé au bureau] sur ce chantier |
| vendu 92000 tout compris | vendu [montant réservé au bureau] tout compris |
| chèque de 18000 remis à Nadia | chèque de [montant réservé au bureau] remis à Nadia |
| prévoir 6500 pour la nacelle | prévoir [montant réservé au bureau] pour la nacelle |
| Demande 1 500 pour le passage | Demande [montant réservé au bureau] pour le passage |
| Laisser 300 à Karim | lisible |
| Montant 1250 | lisible |
| Tazi doit 18K | Tazi doit [montant réservé au bureau] |
| 500 € donnés au transporteur | [montant réservé au bureau] donnés au transporteur |
| reste douze mille dirhams à payer | reste [montant réservé au bureau] à payer |
| avance de 2 000 et 5 panneaux posés | avance de [montant réservé au bureau] et 5 panneaux posés |
| Acompte 12 000 le 28/12/2026 | Acompte [montant réservé au bureau] le 28/12/2026 |
| 12 panneaux de 550 W à 1100 | 12 panneaux de 550 W à [montant réservé au bureau] |
| câble 6 mm² payé 3500 | câble 6 mm² payé [montant réservé au bureau] |
| le gardien veut 200 | lisible |
| solde 25 % à la réception | solde [montant réservé au bureau] à la réception |
| rabais de 10 pour cent | rabais de [montant réservé au bureau] |
| Karim a pris 1,2 MDH | Karim a pris [montant réservé au bureau] |
| 4500 | lisible |
| le client a versé 7 500 ce matin | le client a versé [montant réservé au bureau] ce matin |
| il reste 300 dhs | il reste [montant réservé au bureau] |
| marge 15% | marge [montant réservé au bureau] |
| panneaux achetés 1200 pièce | panneaux achetés [montant réservé au bureau] pièce |
| coût matériel 8200 | coût matériel [montant réservé au bureau] |
| 12000DH virés hier | [montant réservé au bureau] virés hier |
| devis à 45k | devis à [montant réservé au bureau] |
| acompte 30 % encaissé | acompte [montant réservé au bureau] encaissé |
| 3,5K pour le gardien | [montant réservé au bureau] pour le gardien |
| onduleur payé 18500 | onduleur payé [montant réservé au bureau] |
| 5000 pour Karim | [montant réservé au bureau] pour Karim |
| prix 900 l’unité | lisible |
| solde : 15.000,00 | solde : [montant réservé au bureau] |
| payé 2500 en espèces | payé [montant réservé au bureau] en espèces |

## Modification par le Technicien d'un texte en partie masqué

| Endroit | Geste | Résultat | Verdict |
|---|---|---|---|
| Ticket SAV 8, description et instructions | ajout de mots, puis effacement de la partie masquée | « Ce texte contient un montant réservé au bureau : il n'a pas été modifié. Le reste est enregistré. » Le Responsable relit les montants d'origine | PASS |
| Visite 48, retour terrain | ajout de « Accès par l'échelle. » | ajout enregistré, montants conservés | PASS |
| Intervention 2, justification | ouverture | lecture seule, « demandez au bureau de le modifier » | PASS |
| Notes et réserve de l'intervention | | aucun geste de modification offert | NON JOUABLE |

Gêne sur le ticket SAV : les mots ajoutés par le Technicien (« Vu sur place : fusible à changer. ») sont perdus, et « Ticket mis à jour » s'affiche en même temps que le message rouge. Capture : `cap/r3t-01-sav-complète-description-et-instructions.png`.

## Prix d'achat, marge, argentServi
Aucun champ de prix d'achat, de coût ou de marge servi au Technicien sur les écrans relevés. `argentServi` : vide. Seule marge vue : celle, écrite à la main, que F1 imprime.

## Point 2 : D-CHL5-95

| Compte | Geste | Attendu | Lu à l'écran | État après | Journal | Verdict |
|---|---|---|---|---|---|---|
| rev_support et rev_directeur | fiches 69 et 68, liste des devis, DEV-L5-01, stock | mêmes montants | identiques, dont « Coût prévu 37 540 DH » | inchangé | sans objet | PASS |
| rev_support | fiche 69 puis 68, changer le statut | dialogue offert | « Lecture seule », champ éteint | planifié, signé | aucune ligne attendue | **FAIL** (F4) |
| rev_support | tableau, glisser Omar Tazi de Signé à En cours | dialogue offert | « Passer outre en tant que directeur ? », puis Annuler | signé | non relu | PASS |
| rev_directeur | fiche 69, et même glisser | dialogue offert | même dialogue, puis Annuler | planifié, signé | non relu | PASS |
| rev_admin | menu de rev_directeur et rev_support | pas de coupure possible | seul « Modifier » ; ni Désactiver ni Supprimer | actifs | non relu | PASS |
| rev_admin | fiche de rev_directeur et rev_support | renommer impossible, raison dite | nom et e-mail éteints ; « Seul un Directeur désactive ou supprime le compte d'un Directeur : demandez à un Directeur. » | inchangés | non relu | PASS |
| rev_admin | cocher rev_directeur seul, « Désactiver » dans la barre | refus en clair | « 1 compte(s) laissé(s) actif(s) : rev_directeur. (…) seul un Directeur désactive un Directeur, jamais le dernier. » ; aucune requête partie | actif | sans objet | PASS |
| rev_admin | rev_technicien, menu et formulaire | gestion permise | Modifier, Désactiver, Supprimer ; formulaire ouvert, rien enregistré | inchangé | sans objet | PASS |
| rev_directeur | sa propre ligne | refus s'il est le dernier | « Désactiver » offert, non cliqué : demo_admin et rev_support sont aussi actifs | actif | sans objet | NON JOUABLE |

Pour jouer le cas du dernier Directeur, il faudrait une pile où un seul compte Directeur ou super-utilisateur est actif.
Preuves : `cap/s6-rev_support-01-*.png`, `cap/s2-rev_directeur-69-02-dialogue-passer-outre.png`, `cap/u1-rev_admin-04-fiche-rev_support.png`, `cap/u3-masse-02-*.png`.

## Non vérifié
- Refus du serveur si l'on contourne l'écran (désactiver, supprimer ou renommer un Directeur par appel direct).
- PV de réception, bon de livraison, dossier et fiche de remise, attestations : éteints sur le chantier 68, pas encore installé.
- « Archive documentaire » : cliquée, aucun fichier observé.
- PDF et champ « conseil » de la visite 48 ; format téléphone. Aucun export de liste n'est offert au Technicien.
- À vérifier : une note tapée pendant que la précédente s'enregistre semble s'effacer (vu par script seulement).

## Laissé écrit sur la pile
- Fils des chantiers 68 et 69 : 27 notes chacun. Leurs champs Notes, Accès et Horaires, vides avant, sont remplis.
- Intervention 2 : 95 notes, une réserve ouverte, une justification de consommation. Intervention 10 : 17 notes.
- Ticket SAV-202612-0001 (Omar Tazi) et sa note, créés par rev_responsable via l'API. Visite 48 : retour terrain rempli.
- Compte demo_resp : deux lignes au journal.
- Statuts inchangés (68 signé, 69 planifié). Rien passé outre, rien supprimé, rien signé, rien envoyé.
