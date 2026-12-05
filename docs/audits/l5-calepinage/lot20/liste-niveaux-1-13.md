# Liste à montrer au fondateur : devis aux niveaux de règles 1 à 13 avant leur passage au niveau 15

Décision visée : D-ACAL-185 (« oui, après une liste montrée et confirmée ; signés électroniquement intouchés »), avec D-ACAL-181 (plus de protection des devis envoyés) et D-ACAL-186 (migration 0165 gardée telle quelle).

Source des chiffres : la copie ANONYMISÉE de la pile de revue (conteneur `l5t-django`, une seule société, 626 devis), requêtes ORM en lecture seule. Jamais la production. Aucun nom, montant ni référence dans ce document : seulement des comptes. Date de la lecture : 05/12/2026.

## 1. Comment le niveau est rangé

- Une colonne entière sur le devis : `Devis.regles_calcul` (`apps/ventes/models.py::Devis.regles_calcul`, défaut 14 dans ce dépôt). Pas un statut.
- La table des niveaux et leur description : `apps/ventes/domain/regles_calcul.py` (constantes `REGLES_ORIGINE=1` … `REGLES_SENSIBILITES_1911=14`, `REGLES_POSE_REELLE_2111=15` « déclaré, pas courant », `REGLES_COURANTES=14`).
- Le niveau se lit par `regles_au_moins(devis, N)` et `calcul_corrige(devis)` (vrai dès le niveau 2).
- Migrations qui ont posé les niveaux : 0138 (niveau 1 sur tout devis déjà envoyé le 08/10), puis 0142 à 0159 (un niveau chacune ; elles ne montaient que les brouillons jamais envoyés).
- La migration 0165 (niveau 15) n'est pas dans ce dépôt : elle est sur la branche de la PR #1606 (`dev-niveau15`, PR ouverte). Lue sur cette branche : elle monte à 15 SEULEMENT les devis qui sont au niveau 14 (`regles_calcul=14`), tous statuts, sauf ceux qui ont une ligne `DevisSignature`. Les niveaux 1 à 13 ne sont PAS touchés par 0165 (son en-tête le dit : « leur retrait est un chantier à part »). C'est donc ce chantier à part que la liste ci-dessous prépare.
- Définition de « signé électroniquement » utilisée ici : même critère que 0165, une ligne `DevisSignature` (`related_name='signature'`). La table des preuves remplacées (`DevisSignatureArchivee`) a été comptée aussi : zéro devis.
- Remarque de lecture : le conteneur de la pile tourne sur un code un peu plus ancien que cette branche (migrations jusqu'à 0164, niveau 14 courant). Les niveaux rangés en base sont les mêmes ; seule l'application des règles diffère.

## 2. Compte de devis par niveau et par statut (toute la copie)

Niveaux présents : 1, 2, 3, 7, 9, 10, 11, 12, 14. Aucun devis aux niveaux 4, 5, 6, 8, 13, ni au 15.
Signés électroniquement : 7 devis en tout, tous acceptés, tous au niveau 14 (donc aucun signé aux niveaux 1 à 13).

| Niveau | Brouillon | Envoyé | Accepté | Refusé | Expiré | Total | dont signés |
|---|---|---|---|---|---|---|---|
| 1 | 0 | 14 | 3 | 5 | 70 | 92 | 0 |
| 2 | 0 | 0 | 3 | 0 | 21 | 24 | 0 |
| 3 | 0 | 0 | 0 | 0 | 7 | 7 | 0 |
| 7 | 0 | 0 | 1 | 0 | 0 | 1 | 0 |
| 9 | 0 | 1 | 0 | 0 | 7 | 8 | 0 |
| 10 | 0 | 4 | 0 | 0 | 0 | 4 | 0 |
| 11 | 0 | 5 | 0 | 0 | 0 | 5 | 0 |
| 12 | 0 | 32 | 0 | 0 | 0 | 32 | 0 |
| Sous-total 1 à 13 | 0 | 56 | 7 | 5 | 105 | 173 | 0 |
| 14 (pour mémoire, couvert par 0165) | 427 | 18 | 8 | 0 | 0 | 453 | 7 |

Tous les devis des niveaux 1 à 13 sont non signés. Les 105 expirés et 5 refusés ne sont pas dans le périmètre « envoyés ou acceptés » demandé ; ils sont comptés pour que la liste soit complète.

## 3. Le périmètre qui compte : 63 devis envoyés ou acceptés, non signés, niveaux 1 à 13

56 envoyés + 7 acceptés. Par niveau, marché et mois d'envoi (le mois est celui de `date_envoi` ; pour 13 devis du niveau 1 sans `date_envoi` (dont les 7 « marché non renseigné » et 6 résidentiels), c'est le mois de création).

| Niveau | Marché | Mois | Envoyés | Acceptés |
|---|---|---|---|---|
| 1 | résidentiel | 2026-06 | 1 | 0 |
| 1 | résidentiel | 2026-07 | 3 | 0 |
| 1 | résidentiel | 2026-08 | 3 | 0 |
| 1 | résidentiel | 2026-09 | 0 | 1 |
| 1 | résidentiel | 2026-10 | 0 | 2 |
| 1 | marché non renseigné | 2026-06 (création) | 5 | 0 |
| 1 | marché non renseigné | 2026-07 (création) | 2 | 0 |
| 2 | résidentiel | 2026-10 | 0 | 3 |
| 7 | résidentiel | 2026-11 | 0 | 1 |
| 9 | résidentiel | 2026-11 | 1 | 0 |
| 10 | résidentiel | 2026-11 | 4 | 0 |
| 11 | résidentiel | 2026-11 | 5 | 0 |
| 12 | résidentiel | 2026-11 | 31 | 0 |
| 12 | agricole | 2026-11 | 1 | 0 |

Par marché : résidentiel 55, agricole 1, marché non renseigné 7 (devis très anciens, niveau 1, sans bloc d'étude). Commercial : 0. Industriel : 0 (les devis commerciaux et industriels envoyés sont tous au niveau 14 : 3 devis, déjà couverts par 0165).

Marqueurs utiles (comptés sur les 63) :
- Avec une option « batterie » : 44 ; sans batterie : 19.
- Avec un bloc d'étude horaire rangé : 51 ; sans : 12 (tous au niveau 1, dont les 7 « marché non renseigné »).
- Avec un calepinage enregistré rattaché : 0. Aucun de ces 63 devis n'a de calepinage ; 51 ont un tracé de toit (`roof_layout`).
- Déjà « resynchronisés après envoi » (marqueur `resync_apres_envoi`) : 12.
- Dates d'envoi : tous envoyés entre le 13/06 et le 19/11/2026, donc TOUS avant les dix dates de coupure encore dans le code (la première est le 25/11). Voir le point C ci-dessous.

## 4. Ce qui bougerait pour le client, par niveau de départ

Règle de lecture : un devis du niveau N qui passe à 15 reçoit les changements de TOUS les niveaux N+1 à 15, plus les « coupures datées » du point C. Les effets ci-dessous sont lus dans les descriptions des niveaux (`regles_calcul.py`) et dans les endroits du code qui lisent le niveau ; je n'ai pas rendu les devis, donc rien ici n'est un montant calculé.

### A. Changements par niveau (ce que chacun a changé)

| Niveau | Ce qu'il a changé | Visible par le client pour un devis résidentiel / agricole |
|---|---|---|
| 2 (08/10, AMOT8 à AMOT60, ADEV28) | Corrections de chiffres du moteur : un taux de TVA à 0 % est pris pour un vrai taux (avant : retombait à 20 %) ; une ligne optionnelle n'est plus comptée dans le dimensionnement ; prix et durée de retour des paliers de batterie ancrés sur le TTC du devis ; échéancier de paiement ; facteur CO2 de la société ; production du calepinage recalculée par le moteur du devis | Total TTC (si TVA à 0 %), retour sur investissement et prix des paliers de batterie (curseur de stockage), pourcentages de l'échéancier, chiffre CO2 |
| 3 (27/10, résidentiel) | Ombrage du calepinage pris en compte dans le moteur horaire ; voiture électrique déjà possédée | Production annuelle, économie annuelle, retour sur investissement |
| 4 (30/10, C&I) | Tableau des sensibilités C&I | Rien en résidentiel ni agricole |
| 5 (30/10, C&I) | Retour de l'option « avec batterie » d'un devis C&I ; option batterie « non rentable » montrée au lieu d'être cachée ; curseur de stockage ancré sur le TTC | Rien en résidentiel pour la partie C&I (le curseur ancré sur le TTC est déjà au niveau 2) |
| 6 (30/10) | Argent affiché arrondi « moitié vers le haut » au lieu de l'arrondi bancaire | Écart d'une unité (1 MAD) sur les seules valeurs exactement à moitié : économies, prix au kWc, totaux, cumul 25 ans |
| 7 (31/10) | Durée de retour du curseur de stockage, de l'échelle batterie et de la carte « avec » de repli alignée sur la définition du retour de l'option | Retour sur investissement des paliers batterie (devis avec batterie) |
| 8 (01/11) | La consommation de toutes les pages publiques (estimation mois par mois, journée type, couverture batterie, simulateur) vient de la même série que l'étude ; pourcentages d'échéancier imprimés dérivés des montants | Courbes et couverture batterie de la page client, % d'échéancier imprimés |
| 9 (01/11) | Phrase C&I sur les données manquantes ; économie TTC imprimée à côté de la HT sur chaque carte d'option | Cartes d'option (économie TTC en plus), phrase de consommation |
| 10 (02/11) | Une seule règle range chaque ligne dans ses options (sans / avec batterie, accessoires de batterie dans « avec » seulement) | Contenu et totaux des deux options, PDF et page |
| 11 (03/11) | Un TTC à moins d'1 MAD sous une centaine y remonte (au lieu de perdre 100 MAD) ; facture annuelle de l'étude horaire = somme exacte arrondie une fois (exemple du code : 17 010 et non 17 016) ; réserve « prix révisable au-delà » sur les couvertures | Total TTC (cas rare), facture annuelle « avant », mention de validité |
| 12 (04/11) | Provision d'onduleur hors réseau, port batterie hors réseau, branche d'échéancier, économie TTC C&I, une-page C&I | Surtout hors réseau et C&I ; en résidentiel réseau : au plus la branche d'échéancier |
| 13 (19/11, C&I) | Année de remplacement de la batterie sur le flux 25 ans C&I (cycles publiés) | Rien en résidentiel ni agricole |
| 14 (19/11, C&I) | Retour de chaque scénario de sensibilité au dixième ; sensibilités propres à l'option « avec batterie » | Rien en résidentiel ni agricole |
| 15 (21/11 et suivants) | Production issue de la pose réelle du calepinage ; toit en pente à panneaux affleurants : kit de fixation seul ; une seule économie résidentielle, un seul arrondi (facture « avec solaire » = « avant » − économie, page 1 et exemple de la page 4) ; phrase « profil type — estimation » C&I ; lead sans toit tracé : plan par défaut | Voir ci-dessous : pour un devis déjà envoyé, la production rangée n'est pas recalculée par ce chemin |

Nuance importante sur la production (niveau 15) : dans le code lu (`horaire/productible_pose.py::diagnostic_base_de_production`, `base_etude_ci`), pour un devis qui n'est plus brouillon, la base de production est celle RANGÉE avec le devis (« un devis émis garde son bloc figé »). Et aucun des 63 devis n'a de calepinage rattaché. Donc la production annuelle imprimée ne changerait pas par le seul niveau 15 pour ces devis ; elle peut quand même changer par les niveaux 3 et 8 si l'étude rangée est relue, et par l'inclinaison supposée (point C). Seul un dry-run tranche (point 5).

### B. Compte de devis concernés par type de changement (sur les 63)

Un devis peut figurer dans plusieurs lignes. « Marché » : résidentiel / agricole / non renseigné ; il n'y a ni commercial ni industriel dans ces 63.

| Type de changement visible par le client | Niveaux de départ concernés | Devis concernés | Marchés |
|---|---|---|---|
| Corrections de chiffres du niveau 2 (TVA 0 %, paliers de batterie, échéancier, CO2) | 1 seulement | 17 (14 envoyés + 3 acceptés ; 12 sans bloc d'étude rangé, donc moins d'éléments à relire) | résidentiel 10, non renseigné 7 |
| Production et économie : ombrage (niveau 3), voiture électrique | 1 et 2 | 20 (17 + 3) | résidentiel 13, non renseigné 7 |
| Arrondi à la moitié vers le haut (niveau 6) | 1 à 5 | 20 | idem |
| Retour sur investissement des paliers batterie (niveau 7) | 1 à 6 | 20 au plus ; 4 d'entre eux ont une option avec batterie (2 au niveau 1, 2 au niveau 2) | résidentiel 13, non renseigné 7 |
| Pages publiques : consommation, couverture batterie, % d'échéancier (niveau 8) | 1 à 7 | 21 (20 + le niveau 7) | résidentiel 14, non renseigné 7 |
| Cartes d'option : économie TTC à côté de la HT (niveau 9) | 1 à 8 | 21 | résidentiel 14, non renseigné 7 |
| Répartition des lignes entre options, totaux des deux options (niveau 10) | 1 à 9 | 22 | résidentiel 15, non renseigné 7 |
| Total TTC « centaine », facture annuelle « avant », réserve de validité (niveau 11) | 1 à 10 | 26 | résidentiel 19, non renseigné 7 |
| Échéancier, onduleur hors réseau (niveau 12) | 1 à 11 | 31 | résidentiel 24, non renseigné 7 |
| C&I (niveaux 4, 5, 9 partie C&I, 12 partie C&I, 13, 14) | tous | 0 devis C&I parmi les 63 : rien ne bouge | aucun |
| Niveau 15 : une économie, un arrondi (facture « avec solaire ») | tous les 63, résidentiel seulement | 55 résidentiels (les 7 « non renseigné » et l'agricole exclus) | résidentiel |

Les nombres de cette table 3.B sont obtenus en additionnant les niveaux de départ de la table 3 (par exemple « niveaux 1 et 2 » = 17 + 3). Je n'ai pas sondé devis par devis si le texte du niveau s'applique réellement à sa composition (par exemple quel devis a un TVA à 0 %) : ce sont des plafonds, pas des comptes exacts.

### C. Ce qui arrive en plus à TOUS les 63 devis (coupures datées liées au niveau 15)

Dans `regles_calcul.py`, dix « coupures datées » se règlent par `_ouvert_aux_nouveaux_rendus(devis, REGLES_POSE_REELLE_2111, coupure)` : un devis envoyé avant la date garde l'ancien rendu, SAUF s'il est au niveau 15 ou plus, alors le nouveau rendu s'applique. Les 63 devis ont tous été envoyés avant le 20/11 : toutes les coupures (25/11 au 05/12) sont aujourd'hui FERMÉES pour eux. Passer au niveau 15 les ouvre toutes d'un coup :

| Coupure | Ce que le client verrait de différent | Marchés touchés |
|---|---|---|
| Phrases profil C&I (26/11) | « profil type — estimation » à la place de « horaires déclarés » | C&I |
| PDF du 25/11 (26/11) | Ligne sous la facture actuelle recalculée ; titre sans numéro pour un devis à une option ; devis final de pompage sans « à vérifier à la visite » | résidentiel, agricole |
| PDF du 26/11 (28/11) | Une seule économie « avec batterie » par PDF résidentiel (facture « avec solaire » = « avant » − économie) ; puce CGV « barème national de référence » au lieu d'« ONEE/SRM » ; ligne « Bases du calcul » industrielle | résidentiel, industriel |
| Schéma électrique de l'annexe (27/11) et ATS + « Compteur SRM » (02/12) | Dessin de l'annexe technique remplacé par le schéma en blocs ; inverseur ATS dessiné pour les options avec batterie ; compteur renommé | tous marchés avec annexe |
| Visite avant signature (02/12) | « Prochaines étapes » : visite technique annoncée avant la signature | résidentiel, commercial, industriel (pas agricole) |
| Chaînes inégales (27/11) | Étude électrique : câblage de chaînes inégales d'une entrée à l'autre | études électriques |
| Protection marche à sec (28/11) | Description d'un variateur de pompage sans « protection marche à sec » si la fiche ne la publie pas | agricole |
| Toit plat (28/11) | Pente d'un toit plat lue 0 au lieu de la valeur du curseur | résidentiel avec tracé |
| Inclinaison supposée 20° au lieu de 30° (04/12) | Production supposée plus faible ou plus forte pour les devis qui n'ont PAS de production rangée : 12 des 63 (tous niveau 1, sans bloc d'étude horaire) ; les 51 autres gardent l'angle rangé | résidentiel, C&I, pompage |
| Classement des lignes par rôle (05/12) | Lignes reclassées par rôle et fiche avant les mots-clés | tous |
| Liaison DC tracée (05/12) | Concerne les calculs faits à partir de ce jour, pas un devis déjà envoyé | n/a |

Remarque : la décision D-ACAL (13 anciennes dates de coupure à retirer toutes directement) fera de toute façon appliquer ces points à tous les devis ; le niveau 15 est simplement le moyen qui les rend visibles pour les 63.

Chiffres visibles les plus exposés pour ces 63 devis (résumé honnête) :
- Total TTC : peut bouger de quelques MAD (niveaux 6, 11, et TVA 0 % du niveau 2).
- Économie annuelle et retour sur investissement : niveaux 3, 7, 8 et 15 (une économie, un arrondi).
- Production annuelle : peu probable par le niveau 15 lui-même pour un devis envoyé (bloc figé), possible via l'inclinaison supposée pour 12 devis niveau 1.
- Durée de vie ou remplacement de batterie : rien (niveau 13 = C&I seulement, 0 devis C&I).
- Composition de l'offre : niveau 10 (répartition des lignes entre « sans » et « avec »).

## 5. La commande de dry-run qui existe déjà

- Nom : `python manage.py regles_calcul_ecarts_dryrun` (`apps/ventes/management/commands/regles_calcul_ecarts_dryrun.py`). Options : `--company <id>`, `--detail`, `--niveau N`.
- Sans `--niveau` : prend les devis au niveau 1, les rend deux fois en mémoire (niveau 1, puis niveau 2) et liste ceux dont une figure change (référence, statut, clés qui bougent). Figures comparées : total affiché, kWc, production annuelle, retours (`roi_s`, `roi_a`), économies annuelles et mensuelles, gains nets, méthode d'économie, puces, échéancier, option recommandée, flux de trésorerie, nombre de panneaux.
- Avec `--niveau 15` (ACAL1000) : prend tous les devis de niveau inférieur, les rend avant/après, écrit une ligne CSV par devis et par figure (`reference, statut, changera, figure, avant, après, écart`) pour production, économies, kWc, nombre de panneaux, TTC (et pompage : m3/jour, heures, couverture, source d'irradiation), puis les totaux. « changera = oui » seulement pour un brouillon jamais envoyé.
- Elle ne persiste rien (transaction annulée d'office), mais `--niveau` EXÉCUTE des écritures à l'intérieur de cette transaction (recalcul de l'étude horaire avec `force=True`, étude de pompage pour l'agricole), annulées ensuite. Je ne l'ai pas lancée, comme demandé.
- Deux limites à connaître avant de s'en servir pour cette liste : (1) elle sort des références de devis, donc à ne pas coller dans un document partagé ; (2) en mode `--niveau`, elle force le statut en « brouillon » le temps du calcul : elle chiffre donc ce qui se passerait si le devis était recalculé comme un brouillon, ce qui peut dépasser ce qu'un devis envoyé rendrait (il garde son bloc figé). C'est une borne haute des écarts, pas le rendu exact.
- Le conteneur de la pile de revue contient le fichier de la commande (autres commandes `acal_dryrun_*` et `dryrun_acal102` aussi présentes).

## 6. Ce que je n'ai PAS fait ou vérifié

- Aucun devis rendu ; aucun montant calculé ; aucun dry-run lancé.
- Les effets du point 4 sont lus dans le code et ses commentaires (fichiers cités), pas observés sur un rendu.
- Je n'ai pas vérifié la classification fine par devis (TVA à 0 %, présence réelle d'un curseur de stockage, etc.) : les comptes de la table 3.B sont des plafonds.
- Les comptes viennent d'une copie anonymisée ; ils peuvent différer de la production.
- La preuve que 0165 ne touche que le niveau 14 est lue dans le fichier de la branche `origin/dev-niveau15`, pas exécutée.
