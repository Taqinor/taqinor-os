# Tous les chantiers (`/chantiers`) — verdict du tour 7

Relecteur neuf, 24/12/2026, 12 h 30 à 13 h 00 (heure de la pile), pile locale, 1440×900. L'écran servi est celui de
`code-ff56ad77f` : les fichiers chargés par la page sont ceux de sa construction de 12 h 18. La version du serveur n'est lisible
nulle part dans la page, donc non vérifiée.
Profils : demo_admin, rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `lot3/preuve-7/Chantiers-*.png` (abrégées `-nom.png`).

## Verdict : PROCHE

La forme est celle de la maquette (`-cote-a-cote.png`). Cinq points du tour 6 sont réglés. Il reste un point majeur, à un clic
du tableau (la fiche 81 vue par l'Administratrice des ventes), et trois points moyens.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Constat | Preuve | Fermable |
|---|---|---|---|---|
| C6-1 (reste) | **majeur** (écran Fiche, ouvert depuis la carte) | **Villa Opposée (81), Administratrice des ventes** : « Appeler » et « WhatsApp » sont actifs, sans un mot sur le refus du client. Vu à deux passages (12 h 36 et 12 h 46), le second avec 10 s d'attente. Dans le même intervalle, le Directeur et le Responsable voient les deux boutons grisés et « Contact refusé : la personne a demandé à ne plus être contactée ». Un refus 403 sur `confirmation-date-pose` accompagne l'ouverture de la fiche pour ce seul profil | `-fiche-81-rev_adminventes.png`, à comparer à `-fiche-81-rev_directeur.png` | fermable par le code |
| C5-1 | moyen | **La recherche promet le numéro de série et ne le trouve pas.** `SN-ATLAS-0001` et `SN-ATLAS-0096` donnent « 0 affiché sur 15 » au Directeur et au Responsable, « 0 affiché sur 1 » au technicien de ce chantier, réponse du serveur attendue | `-recherche-SNATLAS0001-rev_directeur.png`, `-recherche-SNATLAS0001-rev_technicien.png` | fermable par le code (serveur) |
| C6-2 | moyen | **« Dossier réseau à renseigner » cache toujours l'action du jour.** Bennani : « Pose lun. 28 déc., dossier réseau à renseigner », alors que sa fiche dit la confirmation du client en attente ; la maquette dit « client à confirmer ». Idrissi : « Dossier réseau à renseigner » seul, alors que sa fiche dit « Date et équipe : en attente » ; la maquette dit « Prêt à poser, date à fixer ». La Liste montre « Pose à fixer » pour Idrissi, mais rien pour Bennani. Et le Planning dit Idrissi « Prête : matériel et acompte en règle » pendant que la pastille « Prêts à poser » dit 0 | `-reel-rev_directeur.png`, `-fiche-69-rev_directeur.png`, `-fiche-71-rev_directeur.png`, `-planning-rev_directeur.png` | fermable par le code en seconde ligne, comme les réserves ; lequel passe devant demande une décision de Reda |
| C7-1 | moyen (nouveau) | **Le technicien ne voit qu'un de ses trois chantiers.** Le tableau de Hamza dit « 1 chantier en cours », « Mes chantiers » dit « 1 affiché sur 1 » (Usine Atlas Plast). La même semaine, son Planning lui montre aussi Omar Tazi (jeudi 24, sous son nom) et Riad Fassi (son équipe), et « Aujourd'hui » lui annonce les deux. Le lien direct vers la fiche d'Omar Tazi s'ouvre bien : il y a droit, le tableau l'oublie | `-mes-rev_technicien.png`, `-planning-rev_technicien.png`, `-majournee-rev_technicien.png`, `-fiche-68-rev_technicien.png` | fermable par le code |
| C5-4 | mineur | **Kasbah** : « En retard de 2 jours », sans jour de reprise. Son fil dit « reprise prévue mardi », le Planning le place dimanche 27 | `-reel-rev_directeur.png`, `-fiche-72-rev_directeur.png` | fermable par le code |
| C5-11 | mineur, hors maquette | « kasbah marrakech » ne trouve rien, « marrakech » trouve l'hôtel | `-recherche-kasbahmarrakech-rev_directeur.png` | fermable par le code |
| C7-2 | forme (nouveau, suite de C5-8) | « Industriel / Commercial · 16 kWc » passe sur deux lignes et laisse un « · » seul en bout de ligne, sur 4 cartes | `-reel-rev_directeur.png` | fermable par le code |
| C5-9 | forme | « Industriel / Commercial » au lieu de « Commerce » ou « Industrie » ; pompage en kWc au lieu de CV | `-cote-a-cote.png` | demande une décision de Reda |
| C5-10 | forme | Lien « Tableau complet » au pied, absent de la maquette | `-cote-a-cote.png` | demande une décision de Reda |

## Points du tour 6

| Point | Sort | Vu à l'écran |
|---|---|---|
| C6-1 contact refusé (majeur) | PARTIEL | réglé pour le Directeur et le Responsable, pas pour l'Administratrice des ventes |
| C5-1 numéro de série | NON FAIT | ci-dessus |
| C5-3 réserve sur la carte | RÉGLÉ | Chraibi « 2 réserves ouvertes », École Al Manar « 1 réserve ouverte », Atlas « 2 réserves ouvertes », en seconde ligne. Mêmes nombres dans « Tout le détail » |
| C6-2 dossier réseau | NON FAIT | ci-dessus |
| C5-2 dialogue du pas refusé | RÉGLÉ | une phrase de 3 lignes, sans le conseil à l'équipe (`-un-pas-dialogue.png`) |
| C6-3 rien ne bouge après « Passer outre » | RÉGLÉ | la carte dit aussitôt « Passage à « Planifié » en cours… » ; le serveur a mis 6,3 s, puis 2,1 s (`-saut-avant-en-cours.png`) |
| C5-4 reprise de Kasbah | NON FAIT | ci-dessus |
| C5-6 cadre effacé | RÉGLÉ | « Chargement… », pastilles et cartes grises restent en place (`-mes-puis-tous.png`) |
| C5-8 mots du type | RÉGLÉ | la carte et la fiche disent les mêmes mots (`-fiche-77-rev_directeur.png`, `-fiche-74-rev_directeur.png`) |
| C5-9 Commerce, Industrie, CV | NON FAIT | attend Reda |
| C5-10 « Tableau complet » | NON FAIT | attend Reda |
| « kasbah marrakech » (ici C5-11) | NON FAIT | ci-dessus |

Total : 5 RÉGLÉ, 1 PARTIEL, 6 NON FAIT, 0 RÉGRESSION. Le rapport de la lane (`lot3/rapports/chantiers.md`) annonçait lui-même
C5-1, C5-4 et C6-2 non faits.

## Contre-vérifications demandées

| Demande | Résultat |
|---|---|
| Recherche `SN-ATLAS-0001` | non tenu (C5-1) |
| Réserve ouverte lisible sur la carte (École Al Manar, Chraibi) | tenu |
| Bennani et Idrissi : aucun manque caché derrière « Dossier réseau à renseigner » | non tenu (C6-2) |
| Technicien : « Mes chantiers » suit son Planning | non tenu pour Hamza (C7-1). Second technicien : 0 chantier, et un Planning qui dit « rattaché à aucune équipe » : cohérent |

## Tâche de fidélité ACHT1400 : NON TENUE À L'ÉCRAN

La forme est tenue : positions, colonnes, recherche au texte entier, aucun texte de carte coupé. Mais le verdict reste PROCHE, avec
un point majeur et trois moyens.

## Autres gestes vérifiés

- Directeur : recul de deux étapes avec motif obligatoire, inscrit au fil (`-fiche-78-fil.png`). Annuler laisse la carte à « Signé ».
- Responsable : un pas refusé, la cause et la marche à suivre dans un seul bandeau (`-refus-pas-rev_responsable.png`) ; deux pas
  en arrière refusés en une phrase, sans requête.
- Administratrice des ventes : le glisser n'envoie rien, et la phrase « Glisser une carte » n'est pas affichée.
- « En retard » : Kasbah. « Matériel manquant » : 1, comme le badge du menu (Riad Fassi). Techniciens : aucun montant.
- Chantier 82 : « Acompte attendu », puis « Client sans nouvelle depuis 9 jours ». Carte du 81 : aucun contact.
- Commercial : « 0 chantier », « Aucun chantier issu de vos devis pour l'instant. »

## À ne pas casser

La forme des colonnes et des cartes, la seconde ligne (réserves, « Client sans nouvelle »), « Passage à … en cours », le dialogue
court avec motif obligatoire, le bandeau unique du Responsable, le cadre qui reste pendant le chargement, « N affichés sur 15 ».

## À vérifier

- Numéros `SN-ATLAS-…` : je ne les ai lus sur aucun écran. « Aujourd'hui » de Hamza dit « Numéros de série 96 sur 222 » pour
  Atlas, sans les montrer. Que `SN-ATLAS-0001` soit bien en base vient de la demande, pas de ma vue.
- Vue Carte : fond gris, un seul repère, 14 chantiers sans position (`-vue-Carte.png`). Sans doute l'absence d'internet sur la pile.

## Pas essayé

Dépôt au clavier, mode sombre, téléphone, autres largeurs, tableau du Commercial avec des chantiers (le sien est vide), saut vers
Installé ou plus loin, liens « Appeler » et « WhatsApp » (non cliqués, exprès).

## Données changées

- Villa El Amrani (78) : Signé, Planifié, puis Signé, par rev_directeur, motif « Essai de relecture, tour 7 ». Étape, nombres et
  totaux identiques avant et après, relus après rechargement. Restent 7 lignes dans son fil.
- Une ligne de signalement automatique (« problème client », réseau lent), écrite par l'écran lui-même à 12 h 56 sous rev_responsable.
- Les autres essais ont été refusés ou annulés. Les réserves d'Atlas (2, puis 4, puis 2) et la date posée sur Idrissi (30 déc.) ne
  viennent pas de moi.
