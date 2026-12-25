# Page du client (lien sans compte) — tour 6

Version servie : `3d3e6c5a8` (lue dans `code-courant/.chl5-commit`). Écran 5261, jour du semis : jeudi 24/12/2026, 11 h 15 à 11 h 40.
Tailles : 390×844, 1440×900, 360×640. Captures : `preuve-6/PageClient-*.png`.

## Verdict : PROCHE
La page tient à la maquette (écart maximal 2 px) et tous ses gestes marchent. Le lien ne meurt plus en plein chantier.
Trois défauts moyens restent : une date de signature que personne n'a saisie (corrigée sur la branche, pas servie ici), le
prochain passage de l'équipe tu sur deux liens de Kasbah sur trois, et les documents de la vente absents (décision de Reda).

## Ce qui sépare de FIDÈLE

### Moyens
| Id | Ce que le client lit | Preuve | Fermable |
|---|---|---|---|
| PC6-01 (nouveau) | **« Votre devis est signé. » porte une date inventée.** Bennani : « Devis signé · 24 déc. » et « 24 déc. Votre devis est signé. » Ni le chantier (`date_signature`) ni le devis (`date_acceptation`) n'ont de date : l'écran donne le jour où la fiche du chantier a été créée. Vu sur 68, 69, 70, 80, 81 ; sur 82 « 4 déc. », jour de création de la fiche. Seul 78 a une vraie date. | `-cote-a-cote-390.png`, `-omar-390.png`, `-fiche-81-apercu.png`, `-fiche-82-apercu.png` | par le code : correction présente sur la branche (`b3bcbbe8a5`), **non servie ici**, donc non vérifiée à l'écran |
| PC5-02 (reste) | **Le prochain passage n'est dit que sur un lien sur trois.** Kasbah, l'équipe revient le 27. Lien du 27 : « Passage prévu dimanche 27 décembre. » Liens du 20 et du 28 : rien, seulement « Fin de la pose prévue lundi 28 décembre. » Atlas : aucun des liens ne dit que l'équipe revient le 25. La date contradictoire du tour 5 est partie. Cause lue : le serveur donne `pose.prochain_jour` (27 et 25, justes), l'écran attend `prochain_passage`, que le serveur ne donne nulle part, même en tête de branche. | `-planche-kasbah-trois-liens.png`, `-atlas4-390.png` | par le code (un seul nom des deux côtés) |
| PC4-05 | « Devis signé » et « Reçu de l'acompte » à télécharger n'existent pas : « Aucun document à consulter pour le moment. » | `-cote-a-cote-390.png` | **décision de Reda** (un lien sans compte peut-il donner des montants ?), puis code |

### Petits
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| PC5-04 | L'aperçu « telle que le client la lit » omet encore la ligne de visite : 75 sans « Passage prévu samedi 26 décembre. », 77 sans « Passage prévu aujourd'hui. », 72 sans le 27. Même cause que PC5-02. | `-fiche-75-apercu.png` contre `-chraibi-390.png` ; `-fiche-77-apercu.png` contre `-almanar-390.png` | par le code |
| PC5-05 | Avant chargement : page blanche, onglet « TAQINOR — ERP Agentique », description « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. » (scripts retardés exprès de 4 s). | `-avant-js-390.png`, titre lu par script | par le code |
| PC3-04 (reste) | La page du compte rendu n'a ni marque ni contact : le serveur n'envoie pas la société. | `-rapport-390.png`, `-rapport-1440.png` | par le code |
| PC4-08 | Ligne « Garanties et notices : remises le jour de la réception » absente. | `-cote-a-cote-390.png` | **décision de Reda** (l'écrire ou non), puis code |
| PC6-02 (nouveau) | « Bonjour Maison » pour le client « Maison Sans Nouvelle » : un mot de lieu pris pour un prénom. « Villa », « Hôtel », « Usine », « École », « Ferme » donnent bien « Bonjour, ». Vu dans l'aperçu (82 n'a pas de lien). | `-fiche-82-apercu.png` | par le code |

Fermables par le code : 6 (PC6-01, PC5-02, PC5-04, PC5-05, PC3-04, PC6-02). Décision de Reda : 2 (PC4-05, PC4-08).

## Tâche de fidélité ACHT1406 : TENUE À L'ÉCRAN
À 390×844, Bennani avec civilité « M. » et commercial Karim Tahiri : « Bonjour M. Bennani », « Karim, suit votre dossier »
(`-civilite-m-390.png`, `-1440`, `-360`). « Mme » : « Bonjour Mme Bennani ». Document publié sur Atlas : « Compte rendu
d'intervention · 23 déc. », ligne de 48 px, « Ouvrir » ouvre la page du compte rendu dans un nouvel onglet.
Réserve : devis signé et reçu, voir PC4-05.

## Contre-vérifications du tour 6
- **Lien valable pendant une pose de plusieurs jours : TENU.** Kasbah, visite du 20 déc. terminée : son lien, mort au tour 5,
  s'ouvre le 24. Atlas, lien du 23 : s'ouvre le 24.
- **Chantier 81, page publique lisible : TENU par équivalence.** Le 81 n'a aucune intervention, donc aucun lien n'existe ; je n'en
  ai pas créé. Deux preuves : l'aperçu du 81 est complet ; et le lien de Bennani, chantier rattaché quelques secondes au lead
  2401 (« ne plus contacter »), reste ouvert et entier (`-opposition-390.png`, `-opposition-1440.png`).
- **« Votre devis est signé. » porte une vraie date : NON TENU sur la version servie** (PC6-01).

## Contre-vérifications permanentes
- Date de pose = celle de la pose, pas du clic : TENU. Chraibi 16 déc., Agdal 21 déc., Al Manar 29 nov., Kasbah 20 déc., Atlas 23 déc.
- « Bonjour M. X » et conseiller nommé : TENU.
- Prénom tiré d'un identifiant : TENU pour le chef (« Notre équipe s'occupe de votre pose. ») et pour le compte « Commercial »
  (« TAQINOR Démo, votre installateur »).
- Titre : « Suivi de votre installation · TAQINOR Démo » une fois chargée ; avant, PC5-05.

## Sort des points du tour 5
| Point | Sort | Preuve au tour 6 |
|---|---|---|
| PC4-05 devis signé et reçu | NON FAIT | décision de Reda |
| PC5-01 lien mort en plein chantier | RÉGLÉ | `-kasbah12-390.png`, `-kasbah12-1440.png` |
| PC5-02 deux retours différents | PARTIEL | plus de contradiction ; date tue sur deux liens sur trois |
| PC5-03 prénom du chef | RÉGLÉ | `-chef-identifiant-390.png` |
| PC5-04 aperçu sans la visite | NON FAIT | `-fiche-72/75/77-apercu.png` |
| PC5-05 titre avant chargement | NON FAIT | `-avant-js-390.png` |
| PC3-04 (reste) compte rendu sans marque | NON FAIT | `-rapport-390.png` |
| PC3-15 « déc.. » | RÉGLÉ | fil de 70 : « Le client a confirmé la pose du 26 déc. », « Le client propose le 30 déc. au lieu du 26 déc. » |
| PC4-08 garanties et notices | NON FAIT | décision de Reda |

Compte : 3 RÉGLÉ, 1 PARTIEL, 5 NON FAIT, 0 RÉGRESSION.
Réglés avant, toujours tenus : PC4-01, PC4-02 (« Aujourd'hui, jour 2 sur 4. »), PC4-04 sur la page publique, PC4-06, PC4-07.
PC4-03 : voir PC5-02. PC3-09, PC3-11, PC3-12, PC3-13, PC3-14 : non remesurés un par un.

## Mesures à 390×844 (Bennani, intervention 10, avec civilité)
| Bloc | Maquette | Écran | Écart |
|---|---|---|---|
| En-tête | h 44 | h 44 | 0 |
| Carte du haut | 16, 44, 358×217 | 16, 44, 358×217 | 0 |
| Bouton Confirmer | h 52, l 230 | h 52, l 230 | 0 |
| Titre « Les étapes » (capture) | y 292 | y 292 | 0 |
| Titre « Dernières nouvelles » (capture) | y 490 | y 492 | +2 |
| Pied, boutons | h 68, h 48 | h 68, h 48 | 0 |

Aucun défilement horizontal à 360, 390, 1440. Aucune erreur de console sur les pages valides. Aucun montant à l'écran.

## À ne pas casser
- Réponse à la date sur Fassi : vide, même jour, hors ligne (date gardée), double clic (un seul envoi), réponse tenue après
  rechargement, « Garder la date prévue » (`-planche-gestes.png`, `-fassi-g*.png`).
- Date de pose déplacée au bureau : la question est reposée.
- Sans réseau : « La page n'a pas pu se charger », « Votre lien de suivi reste valable. », « Réessayer ».
- Lien inconnu : page neutre, sans marque (décidé).
- Une date d'étape qui contredirait la pose est tue (Kasbah, Atlas, Chraibi, Al Manar).

## À vérifier, non essayé
- Le correctif de PC6-01, à voir quand il sera servi : la ligne « Votre devis est signé. » doit garder une date sur 78 seulement.
- 82 : la page dit « 24 déc. Votre matériel est commandé. », le fil de la fiche dit mercredi 9. Le champ daté du chantier vaut
  24 déc. et le journal du 9 est antidaté par le semis : probablement le semis, à trancher.
- Fin de vie du lien après réception (un jour de grâce) : non vue, il faudrait changer de jour.
- Photos choisies, relues puis ouvertes en grand : non rejoué, car les remettre demande de les « retirer ».
- « Matériel reçu le … », garanties saisies : aucune donnée. Aperçu fabriqué par WhatsApp, WhatsApp et Appeler : non ouverts. Pas de vrai téléphone.

## Données changées
- Remis et relu : lead 2400 (civilité, commercial : vides), chantier 69 (lead : vide), compte `rev_solo` (Solo Poseur),
  intervention 8 de Fassi (26 déc., « à confirmer »). Lead 2401 non modifié.
- Reste sur 70 : dans le fil, une proposition (30 déc.), une confirmation et deux déplacements aller-retour ; tâche 792, close.
- Reste sur 73 : le lien du compte rendu de l'intervention 3 existe désormais, donc la page d'Atlas montre « Compte rendu
  d'intervention · 23 déc. » (avant : aucun document). Non coupé : la mission interdit de retirer.
- Liens de suivi demandés pour les interventions 2, 3, 4, 5, 7, 8, 10, 12, 13, 14, 15, 16, 17 (créés s'ils n'existaient pas).
