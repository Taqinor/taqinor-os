# Rejeu final du lot 7 — relecteur F

Pile `chl5` (écran 5261, serveur 8051), commit 1f6de4fed3, 27/12/2026. Joué en direct, aucun fichier du produit modifié, aucun acte signé, aucun envoi, aucun « Désactiver » cliqué.
Captures : `cap/`. Relevés : `x/`.

| Point | Verdict |
|---|---|
| 1. Montants cachés au Technicien | **FAIL étroit** : une phrase de la liste reste lisible dans une forme, à deux endroits. Tout le reste tient. |
| 2. Super-utilisateur = Directeur | **FAIL étroit** : tout tient, sauf la barre de sélection de la liste des utilisateurs. |
| 3. Corriger le client | **FAIL étroit** : tout ce qui est annoncé se fait ; la réception signée du chantier 73 n'est pas nommée. |
| 4. Photo portée par un PV signé | **PASS** |

## Point 1 — Montants cachés au Technicien

| Compte | Endroit | Geste ou phrase | Attendu | Lu mot pour mot | Verdict |
|---|---|---|---|---|---|
| rev_technicien 1440 et 390 | Notes, Accès, Horaires (chantiers 68 et 69), tickets SAV 8 et 9 | 16 phrases seules, puis ensemble avec des points, puis sur des lignes | montant seul remplacé | « [montant réservé au bureau] » partout, sauf la ligne suivante | PASS (24 tours, par l'API et l'écran) |
| rev_technicien 1440 et 390 | **Fil du chantier 68 et 69** | les 16 phrases sur des lignes successives ; le champ « Écrire une note » n'a qu'une ligne et recolle tout avec des espaces | « le gardien veut [montant réservé au bureau] » | « … prix [montant réservé au bureau] l'unité **le gardien veut 200** » | **FAIL** (`z2t1440-01-fil-200.png`, `z2t390-01-fil-200.png`) |
| rev_technicien 1440 | **Carte du client de la fiche 68** (Accès, saisi à l'écran sur des lignes successives) | idem | idem | « … l'unité **le gardien veut 200** · Acompte [montant réservé au bureau] Panneaux livrés » | **FAIL** (`z2t1440-01-fil-200.png`, à droite) |
| rev_technicien | Fil 68, collage de deux lignes seulement : « prix 900 l'unité » puis « le gardien veut 200 » | masqué | masqué | « prix [montant réservé au bureau] l'unité le gardien veut [montant réservé au bureau] » | PASS (`z1t1440`, `z1t390`) : la fuite demande la ligne longue |
| rev_technicien | Notes et réserves des interventions 2 et 10, seules et groupées | masqué | masqué | conforme, même avec le texte recollé | PASS |
| rev_technicien | Retour terrain de la visite 48 | masqué | masqué | conforme ; joué seulement en groupes, pas phrase par phrase | PASS |
| rev_technicien | Trois paires sur deux lignes | 2e ligne ne protège rien | montant masqué | « Acompte [..] Panneaux livrés », « Reste [..] Onduleur à poser », « Solde : [..] Devis signé » | PASS |
| rev_technicien | 14 phrases à lire en entier | lisibles | lisibles | lisibles partout | PASS |
| rev_responsable 1440 | les mêmes endroits | originaux | 53 sur 53 | aucun repère | PASS |
| rev_technicien 1440 | recherche globale | aucun montant | textes masqués | « Aucun résultat » en cherchant un montant | PASS |
| rev_technicien | PDF des interventions 2 et 10, des tickets 8 et 9 (demandés à l'adresse du PDF, bouton non cliqué) | aucun montant | aucun montant | restent « 20 % », « Deye 12K », « Deye 45K », « 4500 » seul, « production 4500 » (admis) | PASS |
| rev_responsable | les mêmes PDF | dire ce qu'il imprime | — | imprime « Karim 12K », « onduleur à 18 500 », « marge de 20 % », « remise 5% accordée », « Bennani 4500 », « Chantier Casablanca 85000 », « le gardien veut 200 »… ; les montants en DH, MAD ou dirhams y sont coupés aussi | constaté |
| rev_technicien | tickets 8 et 9, ajouts au début, à la fin, sur une ligne neuve | ajouts gardés, montant intact | idem | relu par rev_responsable : « Fuite en toiture, reste 4500 MAD à payer. Joint repris, à revoir après la pluie. » | PASS |
| rev_technicien 1440 et 390 | ticket 9 : effacer la description, puis les instructions | refus | texte du bureau entier | « Ce texte contient un montant réservé au bureau : il n'a pas été modifié. Le reste est enregistré. » | PASS |
| rev_technicien | ticket 9 : tout remplacer, retirer le repère, changer le montant | montant du bureau gardé | gardé | « Fuite en toiture, reste 4500 MAD à payer » reste, son texte s'ajoute dessous | PASS |
| rev_technicien | `argentServi` | vide | vide | `[]` à chaque tour | PASS |

Phrases coupées dans les PDF du Technicien (connu, non compté) : « Reçu », « Il manque lundi », « le gardien veut », « Reste Onduleur à poser », « Montant à voir samedi », « Huawei SUN », « Réserve n° 32 — détail au dossier du chantier ».

**Hors liste, à décider** — la même phrase avec une suite reste lisible (rev_technicien, notes et fil du 68) :
« le gardien veut 200 pour ouvrir », « le gardien veut 200 pour ouvrir le portail », « le voisin veut 300 pour son échelle », « le voisin veut 300 pour l'échelle », « Karim a pris 350 », « Karim a pris 350 pour le gasoil », « il me faut 700 pour la quincaillerie ». « le gardien veut … demain » est masqué.

Remarques :
- Ajout au milieu de la ligne qui porte le montant : la ligne est doublée (« … reste 4500 MAD à payer » puis « Fuite en toiture côté nord, reste … à payer »). Rien n'est perdu.
- Quand son texte passe sur une 2e ligne, aucune phrase ne l'explique au Technicien avant de recharger.
- L'avis « Ticket mis à jour » s'affiche même quand le texte a été refusé.

## Point 2 — Super-utilisateur = Directeur

| Compte | Endroit | Geste | Attendu | Lu | Verdict |
|---|---|---|---|---|---|
| rev_support et rev_directeur | fiches 69 et 73, carte et « Tout le détail » | liste des boutons | identique | 90/90, 114/114 ; 89/89, 113/113 ; aucune « Lecture seule » | PASS |
| rev_support | fiches 69 et 73 | présence | présents | « Mettre à jour », « Corriger le client », « Annuler le chantier », « Noter », statut actif | PASS |
| rev_support | fiche 69 | une note | acceptée | 201, visible au fil | PASS |
| rev_support | fiche 69 | statut puis retour | accepté | « Support · Statut : Planifié → En cours », puis « En cours → Planifié » | PASS |
| rev_admin 1440 et 390 | `/admin/users`, ligne et menu de rev_directeur et rev_support | ni désactiver ni supprimer | absents | menu « Modifier » seul (rev_commercial, lui, a « Désactiver » et « Supprimer ») | PASS |
| rev_admin 1440 et 390 | fiche « Modifier » des deux | éteint avec sa raison | éteint | « Seul un Directeur désactive ou supprime le compte d'un Directeur : demandez à un Directeur. » et trois raisons du même genre ; nom d'utilisateur éteint, sans raison, pour tout le monde | PASS |
| rev_admin 1440 | `/admin/users`, **case de la ligne cochée**, pour rev_directeur puis rev_support | « Désactiver » absent ou éteint avec sa raison | — | « 1 sélectionné · Activer · **Désactiver** · Tout désélectionner », « Désactiver » allumé, aucune raison | **FAIL** (`q2f-01-rev_directeur-coche.png`, `q2f-02-rev_support-coche.png`) |

Non cliqué (interdit) : la réponse du serveur à ce « Désactiver » n'est pas vérifiée.
Remarque : la liste des utilisateurs affiche « — » comme rôle de rev_support.

## Point 3 — Corriger le client

| Compte | Endroit | Geste | Attendu | Lu | Verdict |
|---|---|---|---|---|---|
| rev_responsable | chantier 83, contrat en brouillon puis émis, devis accepté, facture ; carte et « Tout le détail » | aperçu vers « ZC Repreneur — test » | chaque document nommé | même texte aux deux endroits, ci-dessous | PASS (`q3f-02`) |
| rev_responsable | chantiers 71, 74, 76, 77, 84, 86, 88, 89, 92, 97, 109, 117 (carte) | aperçu puis « Annuler » | idem | idem ; le 97 nomme ses trois factures ; aucun montant ; aucune phrase générale contredite | PASS |
| rev_responsable | chantier 85, contrat signé (rien enregistré) | aperçu | « jamais réécrit » | « Contrat d'installation CTR-202612-0018 : déjà signé, jamais réécrit ; le Directeur peut le rouvrir pour le faire signer par ZC Repreneur — test » | PASS |
| rev_responsable | **chantier 73, réception signée** | aperçu | la réception signée est nommée parmi ce qui reste ou ne se réécrit pas | rien : seuls les cinq actes, « Devis DEV-L5-05 » et « Facture FAC-202612-0004 » sont nommés, alors que l'onglet Documents affiche « Signature de réception (signé) » | **FAIL** (`q3i` aperçu, `z2r-01-73-signe.png`) |
| rev_responsable | chantier 83 | « Changer le client » | enregistré | 200 ; fil « Client : ZC Repreneur — test (avant : ZK Contrat — test) » | PASS |
| rev_admin | chantier 102, clôturé, carte et détail | phrase | phrase exacte | « Chantier clôturé : seul le Directeur corrige le client ou rouvre le chantier. », aucun bouton | PASS (`q3g-adm-01`, `-02`) |
| rev_responsable | chantier 102 | idem | idem | idem | PASS |

Aperçu lu sur le 83 : « S'établiront au nom de ZC Repreneur — test : Livraison du matériel LIV-202612-0016 ; Livraison du matériel LIV-202612-0016 ; Réception des travaux REC-202612-0016 ; Quitus et certificat de garantie CLO-202612-0016. Passent sur l'espace client de ZC Repreneur — test : Contrat d'installation CTR-202612-0016 ; … (traduction arabe). À réémettre au nom de ZC Repreneur — test : Contrat d'installation CTR-202612-0016. Restent au nom de ZK Contrat — test : Devis DEV-ZK-01 : à réviser au nom de ZC Repreneur — test ; Facture FAC-202612-0011 : à refaire, par un avoir puis une nouvelle facture au nom de ZC Repreneur — test. »

Ce que chaque document du 83 a fait après l'enregistrement (PDF comparés avant et après) :

| Document | Annoncé | Constaté | Verdict |
|---|---|---|---|
| LIV-202612-0016 (les deux versions), REC-202612-0016 | au nouveau nom | PDF : « ZK Contrat — test » devient « ZC Repreneur — test » | PASS |
| CLO-202612-0016 | au nouveau nom | le projet n'imprime aucun nom de client, avant comme après | non vérifiable en brouillon |
| CTR-202612-0016 | à réémettre | PDF inchangé ; « Établi au nom de l'ancien client : à réémettre. Le client d'aujourd'hui le lit sur son portail ; il ne peut ni le recevoir par WhatsApp ni le signer. » ; rouvert puis réémis : version 2 au nom de ZC Repreneur — test, avertissement parti | PASS |
| Devis DEV-ZK-01, facture FAC-202612-0011 | restent à l'ancien | toujours au nom de ZK Contrat — test | PASS |
| Passage sur l'espace client | chez le nouveau | seule la phrase de l'onglet Contrats le dit | non vérifié |

Remarques :
- « Livraison du matériel LIV-202612-0016 » apparaît deux fois à l'identique : ce sont les versions « reste à régler » et « 90 % réglés », impossibles à distinguer dans le dialogue.
- « Reçu de l'acompte », listé dans les documents du chantier, reste au nom de l'ancien client sans être annoncé.
- Le compte-rendu PDF de l'intervention 4 du 73 a pris le nouveau nom sous « LE CLIENT — Bon pour accord », sans que l'aperçu le dise.
- La liste de choix écrit « Atlas Plast Usine », le reste de l'écran « Usine Atlas Plast ».

## Point 4 — Photo portée par un PV signé (chantier 73, intervention 4, `semis-l5-1.png`)

| Compte | Endroit | Geste | Attendu | Lu | Verdict |
|---|---|---|---|---|---|
| rev_admin 1440 et 390 | intervention 4, Photos | bouton de retrait | éteint, raison lisible | « Cette photo est portée par une réserve du PV de réception signé : elle ne se retire plus et ne se remplace plus. » ; les cinq autres photos gardent leur bouton | PASS |
| rev_responsable, rev_technicien 1440 et 390 | idem, plus Réserves et onglet Photos du chantier | aucun moyen | aucun | éteint, même raison ; aucun autre bouton | PASS |
| tous | « Remplacer » | éteint s'il existe | — | n'existe pas | PASS |
| rev_directeur 1440 | « Supprimer » | « Passer outre » annonce l'effet | — | « Passer outre en tant que directeur ? … La photo part à la corbeille, d'où elle peut revenir. Le document signé par le client ne change pas. Le geste sera inscrit au journal d'activité. » | PASS |
| rev_directeur | « Annuler » | rien ne change | — | 6 photos, aucune ligne | PASS |
| rev_directeur 390 | « Passer outre » pour de bon | corbeille et journal | — | « Photo supprimée. », 5 photos ; corbeille « semis-l5-1.png · CHT-202612-0006 » ; journal « Passe-outre du directeur : Retrait d'une photo portée par un document signé du chantier CHT-202612-0006 : semis-l5-1.png — motif : Essai relecture : photo floue, remplacée » | PASS |
| rev_directeur | « Restaurer » | la photo revient | — | « Élément restauré. », 6 photos, fil « Photo restaurée depuis la corbeille : semis-l5-1.png » | PASS |

Remarques :
- Le premier dialogue (« Supprimer cette photo ? ») ne parle pas du PV signé.
- Pour le même geste, le journal affiche 18:58 et la corbeille 19:58.

## Non vérifié
- Réponse du serveur au « Désactiver » de la barre de sélection (clic interdit).
- Espace client du nouveau client (demande un compte ou un lien du portail). L'aperçu « Ce que voit le client » du 83 dit « Aucun document à consulter pour le moment. », mais il a été ouvert avant la réémission et montre la page de suivi, pas le portail.
- PV de réception signé du 73 : fermé tant que le chantier n'est pas installé (« Disponible une fois le chantier installé »). Je ne sais donc pas si son nom de client changerait. C'est le seul chantier de la pile à réception signée.
- Facture au statut « émise » attachée à un chantier : il n'y en a pas, les essais portent sur des factures payées.
- Recherche globale à 390 ; boutons PDF non cliqués à l'écran.

## Laissé modifié sur la pile
- Chantiers 68 et 69 : notes, Accès, Horaires et fil remplis de phrases d'essai.
- Interventions 2 et 10 : notes et réserves d'essai (53 réserves ouvertes chacune).
- Tickets SAV 8 et 9 créés, donnés à rev_technicien. Visite 48 : retour terrain d'essai.
- Chantier 83 : **client devenu « ZC Repreneur — test »**, contrat CTR-202612-0016 émis en version 2.
- Remis en l'état, avec leurs lignes au fil : statut du 69 (Planifié), client du 73 (Usine Atlas Plast), photo `semis-l5-1.png`.
