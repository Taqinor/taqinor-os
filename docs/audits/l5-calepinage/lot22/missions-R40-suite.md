# Missions de rejeu en direct : R40 à R71 (tâches « code livré, preuve en direct due »)

RAPPELS (valent pour toute la campagne ; ce sont ceux de `missions-R16-R23.md`, complétés)
- Pile de revue seulement (`http://127.0.0.1:5251`, API `:8041`, compte `anon_admin`, voir `brief-relecteur-v2.md`), jamais la production. La pile sert encore le lot 18 : la RECONSTRUIRE sur main (corrections des lots 19 à 21) avant de rejouer, sinon les défauts déjà corrigés ressortent.
- Écritures au catalogue et aux réglages société PERMISES sur la pile (D-ACAL-182). Règle : avant d'écrire, LIRE la valeur d'avant (écran, ou `GET parametres/` pour une section de réglages) et la copier dans ta trace ; après la preuve, la REMETTRE À L'IDENTIQUE (même valeur, même source, ou clé absente si elle l'était) et le redire dans la trace avec une capture ou une lecture de la remise. Une section de réglages s'écrit par `PUT parametres/` avec `source` obligatoire : sauvegarde la section entière, restaure la section entière.
- D-ACAL-183 : une clause impossible à rejouer à l'écran est couverte par un test automatique ; cite-le (fichier::nom) à la clause concernée.
- JAMAIS d'envoi de devis. « Générer le devis » écrit un devis dans la pile : permis, pas d'envoi.
- Travaille sur TES objets (lead d'essai « Preuve-<mission> », copie du calepinage via `POST calepinages/<id>/dupliquer/`). Les numéros d'objets cités (calepinage 1742, 1898, 1983…) viennent du plan et de l'ancienne pile : si l'objet n'existe plus après la reconstruction, prends-en un équivalent et dis-le. Aucun montant, aucun nom de client, aucune adresse dans les écrits. Une simulation dure environ 2 min : une seule à la fois, préfère un calepinage déjà simulé.
- Sortie : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-<R>.md`, verdicts PROUVEE / DEFAUT / PERIMEE / NON-JOUEE, clause par clause.
- Format des lignes : `FAIRE` = les gestes (tirés de la « Preuve en direct » du plan), `VOIR` = le « fini quand ». Les textes sont tronqués : la ligne entière du plan fait foi (grep de l'identifiant dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, jamais lue en entier).
- Ordre des missions : d'abord celles qui contiennent une tâche dont dépend (`@after`) une tâche encore à construire (marque « ouvre : ACAL… »), puis celles à gravité S1-S2, puis le reste. `Trace :` indique une trace déjà jouée (et son verdict) : rejouer parce qu'elle était non jouée, ou jugée non cochable, ou qu'un correctif l'a suivie.

Sources : `PLAN_AUDIT_CALEPINAGE.md` (lignes `[BLOCKED: code livré … preuve en direct due …]`, plus ACAL366, 367, 373, 375, 376, 1805, 1825, 1828, 1831, 2035), `reste-a-prouver.md`, `preuves-dues-lots-precedents.md`, `perimees-tranchees.md`, `verification-preuves-lot20-*.md`, traces `2026-12-05/`. Inventaire complet : `inventaire-preuves-dues.md`. La section finale « Hors missions » liste ce qui ne se rejoue pas sur la pile.

---

### R40 : Conception comme cible de l'atelier (ERP et lead)

Montages : Lead d'essai avec et sans devis, atelier ERP ; comparer à la fiche conception. Un calepinage de la pile liée à un lead (ex. 1742). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1951 — Faire suivre à la cible de l'atelier l'option retenue du devis et faire dire au dessin de quelle option il est. Ouvre : ACAL1914, ACAL1957. Trace : P24 NON-JOUEE.
  FAIRE : lead 1742 de la pile de revue (devis 564 recommandé sans, 35) : ouvrir l'atelier, remplir le toit, lire l'écart ; capture 1440 × 900.
  VOIR : un devis recommandé avec, la cible vaut la quantité de l'option avec ; recommandé sans et un toit rempli à 48, l'écart est dit (« 48 posés, 35 au devis ») ; sans devis, la cible des factures est inchangée
- ACAL2012 — Faire de la conception courante la cible de l'atelier, avec ou sans devis. Ouvre : ACAL2028. Trace : L9 NON-JOUEE, P24 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : étape Panneaux, la cible affiche 48 (et non 35 ni 16), « le devis envoyé dit 35 » ; capture 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` ; verdict d'un relecteur neuf.
  VOIR : la taille proposée à l'atelier est celle de la conception du lead (ou du calepinage sans lead), jamais celle d'un devis envoyé, et qu'une conception absente rend un refus nommé du moteur
- ACAL2013 — Faire de la conception le matériel par défaut du calepinage. Ouvre : ACAL2028. Trace : P24 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : étape Électrique, onduleur et nombre = ceux de la fiche du lead, aucune alerte 1,50 ; choisir un autre onduleur : la fiche du lead se met à jour (phrase « pourquoi ») ; capture 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` …
  VOIR : sans saisie, module, onduleur, nombre et longueur de chaîne viennent de la conception avec la provenance « moteur » et qu'une désignation à la main devient une entrée imposée qui relance le moteur
- ACAL2014 — Comparer la longueur de chaîne à celle de la conception et cantonner les constantes d'appel d'offres à leurs dossiers. Ouvre : ACAL2028. Trace : P24 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : étape Électrique, aucune phrase « contre 16 » ; un dossier d'appel d'offres de la pile garde « 16 par chaîne » ; captures 1440 × 900.
  VOIR : `_longueur_chaine_retenue` lit la conception, que `MODULES_PAR_CHAINE` et le plafond de 60 kWc ne sont lus que sur le chemin `appel_offre_id` et qu'aucune alerte « contre 16 » ne sort pour un lead
- ACAL2017 — PARITÉ — Rejouer le lead 1742 en fabrique. Ouvre : ACAL2028. Trace : P24 NON-JOUEE.
  FAIRE : le vrai calepinage 1742 de la pile de revue rejoué à l'écran (Panneaux, Électrique, Résultats), captures 1440 × 900 ; le cas fabriqué est la même chose en test.
  VOIR : la fabrique du cas 1742 donne une cible de 35, l'onduleur de l'option « sans », aucun écart « contre 16 » et aucune alerte 1,50 pour l'hybride dans sa capacité
- ACAL2020 — Faire lire par le calepinage la consommation et la forme horaire de la conception. Ouvre : ACAL2029. Trace : P24 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : étape Consommation, kWh et courbe identiques à ceux de la fiche du lead ; coller un relevé, voir la mention « selon votre relevé » ; captures 1440 × 900.
  VOIR : pour un calepinage de lead, les kWh et la forme viennent de la conception (plus de forme uniforme) et qu'une saisie CSV ou d'appareils reste une entrée imposée de son porteur
- ACAL2022 — Faire afficher à l'atelier ERP les valeurs servies par la conception. Ouvre : ACAL2029.
  FAIRE : calepinage 1742 de la pile de revue, étape Panneaux : déplacer un panneau, voir « production au prochain enregistrement », enregistrer, voir la production servie ; capture 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html` ; langage `LANGAGE.md` ; verdict d'un relecteur neuf.
  VOIR : en mode ERP production et économies sont celles du moteur, que pendant le dessin seuls panneaux et kWc posés sont montrés et que le site public garde ses estimations
- ACAL1967 — Faire prendre au calepinage la forme horaire de consommation que le devis prend pour ce lead. Trace : P9 NON-JOUEE.
  FAIRE : API seulement — 0 écran : lead 1742 puis un résidentiel, `GET consommation-proposee/`.
  VOIR : le calepinage d'un lead résidentiel dit la même forme que son devis (présence en journée par défaut) au lieu d'une forme uniforme, avec la valeur du champ `occupation_jour`

### R41 : Toit — carte, annuler/rétablir, obstacles, photo

Montages : Étape Toit, 1440 × 900 clair puis sombre (`colorScheme: 'dark'`). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1292 [S2] — Poser sur la carte de l'étape Toit la pastille de chiffres, la pile de zoom et la barre d'outils flottante (sélection/tracé …. Ouvre : ACAL1293. Trace : P38 DEFAUT.
  FAIRE : la pastille lit les trois valeurs présentes dans le DOM du script (une figure absente n'est pas affichée), le zoom +/−/plein écran est en haut à droite, la barre flottante en bas porte quatre outils, annuler/rétablir et Plan/3D, et les rangées d'aimantation/grille/nord …
  VOIR : ces trois surcouches existent sur la carte et que les boutons d'angle, d'aimantation et de grille quittent le dessous de la carte pour « Avancé »
- ACAL1403 — Activer « Annuler » et « Rétablir » de la barre du plan dès qu'un geste est à défaire. Ouvre : ACAL1449. Trace : P38 NON-JOUEE.
  FAIRE : calepinage 1931, Guidé : glisser un coin puis cliquer Annuler à la souris (0 Ctrl + Z), relever l'état des deux boutons avant/après ; capture 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html` (barre : annuler · rétablir) ; verdict d'un relecteur neuf.
  VOIR : après avoir glissé un coin ou posé un obstacle, le bouton Annuler est actif et un clic défait le geste
- ACAL1445 — Reprendre l'étape Toit face à la maquette Main et ToitSombre : bulle de consigne, boussole, bloc Soleil, pastille « À …. Ouvre : ACAL1449. Trace : P20 NON-JOUEE.
  FAIRE : capture à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html` et de `ToitSombre.dc.html` ; verdict d'un relecteur neuf rend le verdict par paire.
  VOIR : une comparaison côte à côte d'un relecteur neuf rend FIDÈLE ou liste chaque écart restant
- ACAL1901 — Faire défaire le bouton Annuler de la barre du plan comme Ctrl+Z. Ouvre : ACAL1945. Trace : P19 DEFAUT.
  FAIRE : calepinage 2045 (plat 10 × 7) : glisser, cliquer Annuler puis Rétablir, relever la surface ; captures 1440 × 900.
  VOIR : un coin de toit glissé (70 → 91 m²), un clic sur Annuler ramène 70 m² et Rétablir 91 m², de même après un obstacle posé
- ACAL500 [S3] — Ajouter le genre « poteau » aux objets d'environnement (pose au clic, hauteur et diamètre saisis). Trace : R2 DEFAUT.
  FAIRE : poteau posé, hauteur et diamètre tapés, atelier rouvert, perte d'ombrage visible.
  VOIR : un poteau de 8 m de haut et 0,3 m de diamètre, posé au clic, survit à l'enregistrement et fait de l'ombre dans le calcul d'ombrage
- ACAL1429 — Marquer « à confirmer » la pente d'un tracé libre jamais renseignée, avec « Confirmer » et « Je ne la connais pas ». Trace : P19 DEFAUT.
  FAIRE : tracé libre : « Toit plat — À confirmer », Confirmer, Enregistrer, recharger ; capture à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html` ; verdict d'un relecteur neuf.
  VOIR : un toit tracé sans choisir de forme affiche « Toit plat — à confirmer » avec les deux actions
- ACAL1443 — Rendre visibles les champs de saisie de la date de la photo et du plan importé. Trace : P18 PROUVEE, RJd PARTIELLE.
  FAIRE : Expert puis onglet Plan importé, clair et sombre ; verdict d'un relecteur neuf.
  VOIR : les champs ont bordure et fond comme le champ Adresse, et que le sélecteur de fichier est en français
- ACAL1820 — Reprise d'ACAL434 : un obstacle à hauteur saisie projette son ombre sur le toit et au sol selon l'heure du soleil. Trace : P18 NON-JOUEE.
  FAIRE : calepinage B2, captures 3D à 12 h et 16 h côte à côte ; maquette `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : l'obstacle de 3 m du calepinage B2 dessine une ombre portée différente à 12 h et à 16 h

### R42 : Prêt à envoyer ? — état à trois valeurs, résumé d'affectation, verdicts servis

Montages : Calepinage d'essai simulé, étapes Électrique et Documents, 1440 × 900. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL934 [S2] — Servir un état à trois valeurs du dossier électrique (« prêt », « à compléter : N points », « bloquant : N »), calculé UNE …. Ouvre : ACAL982. Trace : P40 DEFAUT.
  FAIRE : API — `POST evaluer-electrique/` du calepinage 1 de REV-F1 (8 modules, sans matériel) : `etat` 'a_completer'.
  VOIR : un calepinage de 8 modules sans module ni onduleur désignés rend « à compléter », avec le même nombre de points, dans `verdict_publiable`, `verdict_de_conception`, `evaluation_electrique` et le bloc de l'assistant
- ACAL935 [S2] — Faire lire au cadre de génération du devis et au résumé de l'affectation le même état et les mêmes mots (« Prêt », « À …. Ouvre : ACAL982. Trace : R7 NON-JOUEE.
  FAIRE : calepinage 1 de REV-F1 (8 modules, sans matériel) : le cadre après « Générer le devis » et le résumé de l'affectation disent la même phrase.
  VOIR : le calepinage de T1-S1-020 affiche « À compléter : N points » au cadre et au résumé, et jamais « indéterminé » ni « conforme »
- ACAL2016 — Faire lire par « Prêt à envoyer ? » les verdicts servis par la conception. Ouvre : ACAL2028. Trace : P12 DEFAUT.
  FAIRE : calepinage 1742 de la pile de revue : « Prêt à envoyer ? » sans alerte 1,50 ; capture 1440 × 900.
  VOIR : le ratio panneaux / onduleur, la capacité de l'hybride et la longueur de chaîne sont lus de la conception, jamais rejugés
- ACAL942 [S2] — Dire « Conception enregistrée — il manque le calcul » après un enregistrement, pas « Aucune conception enregistrée ». Trace : R13 DEFAUT.
  FAIRE : rejouer T1-S2-011 : Enregistrer, ouvrir Documents, lire le motif, puis la fiche « Oui » sans F5.
  VOIR : Documents sert ce motif et que la fiche dit « Oui » sans recharger
- ACAL1323 [S2] — Servir à l'écran l'intitulé de métier du champ manquant (« matrice d'ombrage 12 mois × 24 heures ») à la place du chemin …. Trace : P34 NON-JOUEE.
  FAIRE : rejeu V2 § 5 et § 7 : « Prêt à envoyer ? » et l'onglet Pertes du calepinage 9 sans « ombrage.shading12x24 ».
  VOIR : « Prêt à envoyer ? » et l'onglet Pertes n'affichent plus de chemin de donnée, tout en gardant `champ` pour pointer le champ à saisir
- ACAL1535 — Reprise d'ACAL935 : le résumé d'affectation lit l'état du serveur et non le mot du verdict. Trace : P36 DEFAUT.
  FAIRE : calepinage 1977 : capture 1440 × 900 du résumé après import ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : un plan valide importé avec un dossier « À compléter : 10 points » ne dit plus « Verdict du serveur : Prêt »
- ACAL1543 — Reprise d'ACAL1300 : « Prêt à envoyer ? » ne s'écrase plus après « Générer le devis » et ne montre qu'une ligne dorée « …. Trace : P34 NON-JOUEE.
  FAIRE : calepinages 1975 et 1977 : capture 1440 × 900 avant/après « Générer le devis », à côté de `Electrique.dc.html` ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : les lignes restent lisibles dans une boîte de hauteur suffisante après la génération d'un devis

### R43 : Toit — imagerie, adresse, champ au sol

Montages : Étape Toit d'une société à fournisseur d'imagerie réglé (écriture réglages permise, noter et remettre) ; pas de jeton réel. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1408 — Reproduire puis corriger la carte d'accès solaire : chaque panneau doit se colorer en vue Plan. Ouvre : ACAL1426. Trace : P18 NON-JOUEE.
  FAIRE : calepinage 1931, Plan puis 3D : capture 1440 × 900 carte allumée à côté de la légende ; un panneau ombré visiblement plus sombre ; verdict d'un relecteur neuf.
  VOIR : le bouton « Ensoleillement de chaque panneau » teinte les panneaux selon la rampe de la légende et que le panneau ombré par la cheminée est plus sombre
- ACAL1412 — Ne plus chiffrer deux fois le contour d'un champ au sol : « Enregistrer le contour tracé » remplace le pan de tracé. Ouvre : ACAL1449. Trace : P20 NON-JOUEE.
  FAIRE : lead sans devis : tracer un contour, l'enregistrer en champ au sol, Documents : la liste a 2 surfaces, la phrase dit 56, Générer chiffre 56 ; capture ; verdict d'un relecteur neuf.
  VOIR : le contour enregistré en champ au sol laisse UNE surface, et que le devis généré par défaut chiffre 50 modules et pas 106
- ACAL1904 — Faire que la carte d'adresse ne cache plus le zoom ni la boussole et n'avale plus les clics de tracé. Ouvre : ACAL1907. Trace : P3 DEFAUT.
  FAIRE : calepinage neuf d'un lead sans toit, 1440 × 900 : cliquer « + », poser trois points ; captures à côté de la maquette `Main.dc.html`.
  VOIR : sur un calepinage sans toit à 1440 × 900, le « + » du zoom et la boussole restent cliquables, un clic de tracé hors des champs arrive à la carte et la carte d'adresse tient la hauteur d'un champ une fois l'adresse posée
- ACAL466 [S3] — Lire la pente et l'orientation du relief d'un champ au sol sur Copernicus GLO-30 (gratuit, sans compte) et les proposer dans ….
  FAIRE : champ au sol à Casablanca, « Lire la pente du relief » : pente et source affichées, « Utiliser » remplit le champ ; hors ligne : motif.
  VOIR : `GET calepinages/<pk>/pente-terrain/?surface=<id>` rend pente, azimut de pente, source et attribution, et que « Utiliser cette pente » remplit le champ saisi
- ACAL508 [S3] — Afficher sous la carte d'où vient l'image : fournisseur, puis la résolution PUBLIÉE avec sa source ou « date et résolution ….
  FAIRE : atelier ERP : la ligne sous la carte nomme le fournisseur actif, avec le jeton d'une société en France puis au Maroc ; capture jointe.
  VOIR : chaque fournisseur du registre rend sa ligne et qu'aucune résolution estimée n'existe
- ACAL1421 — Passer le pays et le fournisseur d'imagerie de la société à l'atelier ERP et afficher la ligne « Image : fournisseur …. Hors pile : clause « jeton Mapbox réel » : due à l'orchestrateur (clé absente de la pile) ; le filtrage par pays et la ligne « Image : » se rejouent sur la pile.
  FAIRE : Expert, sous la barre d'adresse : la ligne d'image ; taper une adresse d'un autre pays : filtrée ; la preuve avec un jeton Mapbox réel reste due à l'orchestrateur ; verdict d'un relecteur neuf.
  VOIR : la ligne d'origine de l'image apparaît sous la barre d'adresse et que le filtre d'adresse suit le pays réglé
- ACAL1754 — Ne plus supposer en silence le fournisseur d'imagerie réglé par la société.
  FAIRE : société à fournisseur choisi : ligne « Image : » en Expert ; capture à 1440 × 900.
  VOIR : l'atelier passe `fournisseur_imagerie`, `fournisseurs_autorises` et `attribution` des réglages à la carte et affiche « Image : <fournisseur choisi> »
- ACAL1955 — Faire suivre au calepinage ouvert d'un lead le devis qui vient d'être envoyé, et lister les calepinages déjà décalés. Trace : P13 NON-JOUEE.
  FAIRE : API seulement — 0 écran : lead 1742 de la pile de revue, `relier_calepinages_devis_envoye` en liste (identifiants seulement).
  VOIR : deux devis automatiques v1 du même lead, calepinage sur le premier (brouillon), l'envoi du second re-lie le calepinage au second (journal « d'où il vient et où il va »), et que la commande `relier_calepinages_devis_envoye` LISTE sans option et re-lie avec `--appliquer`

### R44 : Résultats Expert — onglets Production, Pertes, Économie, Batterie

Montages : Mode Expert, calepinage simulé, onglets de résultats en pleine largeur. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1617 — Ouvrir les onglets de résultats du mode Expert en pleine largeur, comme l'étape Résultats guidée. Ouvre : ACAL1630, ACAL1644.
  FAIRE : calepinage 1898 : captures 1440 × 900 des onglets Production, Pertes, Économie, Batterie en Expert, à côté de `Resultats.dc.html` ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : en Expert à 1440 × 900, les tuiles de l'onglet Production, le tableau « Par pan », le graphe d'écrêtage et les tuiles VAN / TRI / LCOE de l'onglet Économie se lisent sans coupure ni chevauchement
- ACAL1654 — Servir les motifs sans code de tâche, sans source « texte » et sans doublon. Ouvre : ACAL1655. Trace : P5 DEFAUT.
  FAIRE : capture de l'onglet Pertes.
  VOIR : l'onglet Pertes et « Où va l'énergie » ne montrent plus « (CALX170) », « core.calepinage.soleil (CALX146) », la source « texte », ni la même phrase cinq fois
- ACAL447 [S2] — L'onglet Batterie trace l'état de charge d'une semaine réelle de la série simulée (un mois au choix, jours 8 à 14), lu dans …. Trace : P41 NON-JOUEE.
  FAIRE : calepinage avec batterie Deye ou Dyness du stock : onglet Batterie, semaine de mars.
  VOIR : la courbe se trace depuis `batterie_soc_pct` servi
- ACAL693 [S2] — Servir `production.duree_de_vie` (horizon, motif d'omission du tableau pluriannuel et garantie de production du fabricant à …. Trace : R9 PARTIELLE, R22 NON-JOUEE, R25 PROUVEE, R26 PROUVEE.
  FAIRE : revue de données sans écran : `GET resultat/` d'un calepinage simulé avec fiche garantie : `production.duree_de_vie.garantie.pct_a_25_ans` égale la fiche.
  VOIR : le test et les deux échantillons le portent et que `projection` figure enfin dans l'échantillon du résultat
- ACAL703 [S3] — Afficher la pastille « inhabituel » sur chaque ligne de perte hors bande et « Dans la plage habituelle » sous « Pertes au ….
  FAIRE : calepinage de démo : une perte hors bande porte la pastille et le lien ouvre la page citée.
  VOIR : l'exemple du contrat rend les deux et qu'une étape sans bande n'affiche rien
- ACAL710 [S3] — Ajouter à l'onglet Production la ligne « Année basse (9 fois sur 10 au-dessus) : x kWh · Dans N ans : y kWh (garantie …. Trace : R11 PROUVEE, R30 PARTIELLE, R36 PROUVEE.
  FAIRE : calepinage simulé avec dégradation et garantie en fiche : la ligne dit « Dans 25 ans » ; retirer la dégradation de la fiche : le repli donne la raison.
  VOIR : l'exemple du contrat rend la ligne et le tableau, et qu'un tableau omis rend son motif
- ACAL1625 — Sourcer au moins les bandes usuelles lisibles des pertes (ACAL701 et ACAL702, reste). Trace : P9 DEFAUT.
  FAIRE : API seulement — 0 écran : `GET resultat/`, `cascade.plages`.
  VOIR : `cascade.plages.etapes` porte au moins une bande citée mot pour mot d'une page lisible le jour de la tâche, ou que le motif d'absence nomme chaque page essayée et pourquoi elle ne sert pas
- ACAL1742 — Nommer l'horizon retenu dans la phrase « horizon » de l'onglet Économie (ACAL875, reste). Trace : P5 NON-JOUEE.
  FAIRE : calepinage 1977, onglet Économie : « ? » de l'horizon ; capture.
  VOIR : la phrase dit « jusqu'à l'horizon retenu sur le devis, 25 ans »

### R45 : Relance du moteur, complétude, écart au devis

Montages : Calepinage d'essai simulé ; enregistrer une pose puis lire Résultats, rapport et bandeau. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1910 — Nommer dans la simulation et au rapport le module POSÉ du pan, pas le module par défaut de l'entrée. Ouvre : ACAL1959. Trace : L9 NON-JOUEE, P27 NON-JOUEE.
  FAIRE : calepinage 2039 simulé : motifs d'étapes de l'onglet Pertes et page 21 du rapport d'étude.
  VOIR : 13 modules Canadian posés pour un module par défaut Jinko, les étapes « niveau d'éclairement » et « qualité module » citent la fiche du Canadian et que la planche unifilaire du rapport d'étude imprime « Modules Canadian… »
- ACAL2019 — Faire du bouton « Simuler » un « Relancer le moteur » et de l'enregistrement de la pose une relance du moteur. Ouvre : ACAL2029. Trace : P24 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : enregistrer une pose changée puis cliquer « Relancer » ; Résultats et la fiche du lead montrent la même production ; capture 1440 × 900.
  VOIR : aucun appel direct de la simulation ne subsiste hors du moteur
- ACAL994 [S2] — Faire afficher par l'atelier ERP la production et l'économie SERVIES par le bloc `chiffrage` (à l'ouverture et après « ….
  FAIRE : pile de revue, maquette `docs/audits/l5-calepinage/maquettes/Resultats.dc.html` (chiffre héros) — atelier ouvert, carte = Total = valeur servie.
  VOIR : chiffrage servi, la carte et le Total montrent la valeur du serveur et que, non servi ou hors ligne, la carte dit « estimation — recalculée à l'enregistrement »
- ACAL1953 — Ne plus publier d'écart de longueur de chaîne contre le 16 des appels d'offres pour un calepinage de devis. Trace : P24 NON-JOUEE.
  FAIRE : lead 1742 : journal de longueur de chaîne.
  VOIR : calcul 12 et devis 12 ⇒ aucun écart, calcul 12 et devis 14 ⇒ « 12 contre 14 au devis », et sans devis aucun « contre 16 »
- ACAL2011 — Émettre `pose_enregistree` quand l'enregistrement d'une pose change l'empreinte. Trace : P13 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : déplacer un panneau, enregistrer, puis réenregistrer ; un événement relu au journal de la tâche de ADEV139, un seul.
  VOIR : un enregistrement qui change la pose émet UN événement et qu'un ré-enregistrement sans geste n'en émet aucun
- ACAL2024 — Retirer le second bilan d'autoconsommation du calepinage sur le chemin lead. Trace : P12 NON-JOUEE.
  FAIRE : calepinage 1742 de la pile de revue : autoconsommation et couverture de Résultats égales à celles de la fiche du lead ; capture 1440 × 900.
  VOIR : aucun appel de `bilan_autoconsommation` n'a lieu pour un calepinage de lead et que `plus_petit_nombre_pour_couverture` lit le bilan rangé
- ACAL2037 — Faire dire par le serveur une phrase de complétude juste. Trace : P27 NON-JOUEE.
  FAIRE : calepinage simulé avec tolérance de puissance posée (complet), puis sans (incomplet) : bandeau, étape Résultats et rapport d'étude lus ; capture 1440 × 900.
  VOIR : un résultat complet ne porte plus « borne haute » dans `mention`, et qu'un résultat incomplet annonce un nombre de pertes égal à la longueur de la liste `socle_manquant` servie avec lui
- ACAL2045 — Faire dire sa pose au toit supposé du plan par défaut. Trace : P13 NON-JOUEE.
  FAIRE : liste `--ecarts-sans-toit` rejouée sur la pile de revue : le rendement « après » d'une ligne à fiche complète descend d'environ 1 900 à la valeur de la pose dite.
  VOIR : la simulation d'un lead sans toit tracé compte l'échauffement des modules comme celle d'une pose réelle et dit la pose supposée

### R46 : Simulation — refus, échecs, simulation périmée

Montages : Provoquer chaque cas sur TON calepinage d'essai ; un échec de simulation hors cas visé n'est pas un verdict. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1622 — Dire l'échec d'une simulation que le serveur ne peut pas finir, et borner ses reprises. Ouvre : ACAL1629. Trace : SANS-ECRAN-1 PARTIELLE.
  FAIRE : API seulement — 0 écran : job simulé relivré trois fois sur la pile, statut relu ; l'écran est rejoué par l'acceptation ACAL1673.
  VOIR : une simulation dont le processus est tué deux fois passe « en échec » avec le motif « le calcul a été interrompu par le serveur (mémoire) : réessayez ou réduisez la fenêtre météo », au lieu de rester à 5 % et d'être relancée 159 fois
- ACAL1651 — Ne plus lancer en silence une simulation que le serveur refusera à l'enregistrement. Ouvre : ACAL1652.
  FAIRE : console relue après enregistrement.
  VOIR : « Enregistrer le calepinage » avec des Réglages simulation vides n'émet ni 409 ni erreur de console, et que l'écran dit « la simulation attend les réglages météo »
- ACAL767 [S4] — Ne jamais lever de toast pour la lecture AUTOMATIQUE de la série horaire : un refus (409 d'état ou 400) reste local et …. Trace : R11 NON-JOUEE.
  FAIRE : ouvrir Production, modifier le toit dans un autre onglet puis revenir : la carte dit « simulation périmée » sans toast rouge.
  VOIR : un export refusé à l'ouverture de l'onglet ne déclenche aucun toast global
- ACAL774 [S4] — Faire lier, dans la liste des refus d'une simulation, les lignes SANS champ de réglage (`plans`, épingle `site.pin`) à ….
  FAIRE : calepinage aux réglages remplis mais sans module : « Lancer la simulation », cliquer la ligne « module » : l'onglet Matériel électrique s'ouvre.
  VOIR : un clic sur la ligne « aucun module » ouvre l'onglet Matériel électrique
- ACAL1639 — Mener le refus « sans module » vers l'étape qui pose des modules (ACAL774, reste). Trace : P4 DEFAUT.
  FAIRE : capture du refus.
  VOIR : le refus du calepinage 1930 (sans toit ni module) offre « Tracer le toit » ou « Poser les panneaux », et non « Ouvrir le matériel électrique »
- ACAL1647 — Dire la vraie cause d'une simulation périmée par un réglage de la société.
  FAIRE : capture 1440 × 900.
  VOIR : après un enregistrement des Réglages simulation, l'étape Résultats dit « Un réglage de la société a changé depuis le calcul » et non « Le calepinage a changé depuis le dernier calcul »
- ACAL1649 — Écrire le refus de simulation des réglages météo en mots.
  FAIRE : capture du refus.
  VOIR : le refus d'une société sans réglages dit « Choisissez le mode météo : année type ou plusieurs années » sans `parametres.simulation.mode_meteo` ni `tmy`
- ACAL1905 — Ne plus accuser la connexion d'une réponse lente, et relire le serveur après un « n'a pas répondu ». Trace : P29 DEFAUT.
  FAIRE : pile chargée, calepinage 2040 : Résultats Guidé trois fois, puis « Enregistrer » ; captures 1440 × 900.
  VOIR : (a) Résultats attend une réponse de 17 s et dit « Calcul en cours… » avec « Réessayer » au-delà du délai, jamais « La connexion a expiré », et (b) après un enregistrement dont la réponse expire, l'écran relit l'empreinte du serveur et dit « Enregistré » si elle a changé

### R47 : Électrique — verdict du ratio, fiche incomplète, refus de devis

Montages : Calepinage à fiche incomplète puis complète ; « Générer le devis » pour 1439 (pas d'envoi). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1704 — Dire la vraie cause quand le matériel est désigné mais sa fiche est incomplète. Ouvre : ACAL1709. Trace : P23 NON-JOUEE.
  FAIRE : calepinage 1899 : choisir panneau et onduleur, étape Documents ; capture de la ligne à 1440 × 900 avant/après ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html`.
  VOIR : panneau et onduleur choisis, la ligne « Matériel électrique désigné » lit « Fiche incomplète : tension au point de puissance maximale (Vmp) du module » avec le geste « Compléter la fiche du module », et plus « Matériel non désigné »
- ACAL1954 — Faire juger le rapport panneaux / onduleur d'un seul verdict, par la règle du moteur de devis, à l'étape Électrique comme …. Ouvre : ACAL1937.
  FAIRE : lead 1742 : étape Électrique puis « Prêt à envoyer ? », même verdict aux deux ; capture 1440 × 900.
  VOIR : un hybride 20 kW publiant 40 kWc avec 34,32 kWc de panneaux n'a ni alerte « 1,50 » ni « à régler » et dit « dans la capacité publiée de l'onduleur (40 kWc) », 41 kWc alerte, un onduleur réseau ou une fiche sans `dc_max_kwc` est inchangé, et 4,26 pour 1,35 n'est jamais « Bon »
- ACAL1318 [S3] — Afficher « En stock » (et les dimensions) sur chaque ligne du menu du panneau et de l'onduleur, lu dans le catalogue par le …. Trace : P1 NON-JOUEE.
  FAIRE : rejeu à l'écran par l'orchestrateur à la sortie de GATED.
  VOIR : [D-ACAL-71 = (si_servi), tranchée le 2026-11-26] Afficher « En stock » (et les dimensions) sur chaque ligne du menu du panneau et de l'onduleur, lu dans le catalogue par le sélecteur de stock
- ACAL737 — Tracer l'histogramme de puissance de l'écrêtage dans l'étape Électrique (carte « Panneaux pour l'onduleur », niveau expert) ….
  FAIRE : calepinage à ratio élevé, mode expert, étape Électrique : histogramme et phrase.
  VOIR : l'exemple du contrat rend les barres, la ligne de la borne et la phrase
- ACAL1439 — Dire le refus de génération du devis une seule fois, dans l'encadré. Trace : P12 NON-JOUEE.
  FAIRE : générer un devis refusé (409) : un seul message ; verdict d'un relecteur neuf.
  VOIR : un 409 « module_substitue » ou « confirmation_taille » n'ouvre plus de toast qui recouvre la carte
- ACAL1538 — Rendre UN seul verdict pour le ratio panneaux / onduleur. Trace : P36 DEFAUT.
  FAIRE : calepinage 1969 à 1,42 puis 0,71 : captures 1440 × 900 de la ligne, de la comparaison et du Verdict.
  VOIR : 1,42 ne se lit plus « info sans verdict », « au-dessus de la borne 1,35 », « À surveiller » et « dans la fourchette … Passer outre » sur la même étape
- ACAL1600 — Servir dans l'API des fiches techniques les champs que la simulation réclame (dégradation, garanties, rendement et entrées ….
  FAIRE : API seulement — 0 écran : PATCH puis GET sur une fiche de la pile, puis simulation d'un calepinage dont le module porte la dégradation (table pluriannuelle du rapport d'étude imprimée).
  VOIR : `PATCH stock/fiches-techniques/<id>/ {degradation_annuelle_pct: 0.45}` se relit 0.45 au `GET`, et de même `opt_rendement_pct`
- ACAL1740 — Nommer en français les champs des fiches incomplètes. Trace : P15 NON-JOUEE.
  FAIRE : calepinage 1899, Fiches équipements : capture à 1440 × 900 ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : « Fiches incomplètes » affiche « Température nominale de la cellule », « Bifacialité », « Dégradation annuelle »… et plus `noct_c`, `bifacialite_pct`, `degradation_annuelle_pct`

### R48 : Planches v1 | v2 | réel (1/2) — écrans de l'atelier

Montages : Lancer la spec `calepinage-maquettes.spec.js` ou capturer à la taille native ; juger la planche écran par écran. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1825 — Mettre l'écran « Liste des calepinages » à sa maquette v2. Ouvre : ACAL1819. Trace : T5 DEFAUT.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1830 — Mettre l'écran « Atelier — Électrique » à sa maquette v2. Ouvre : ACAL1831. Trace : P28 NON-JOUEE.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1828 — Mettre l'écran « Atelier — Toit (sombre) » à sa maquette v2. Trace : T5 NON-JOUEE.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1829 — Mettre l'écran « Atelier — Panneaux » à sa maquette v2. Trace : P28 NON-JOUEE.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1831 — Mettre l'écran « Atelier — Schéma » à sa maquette v2.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1832 — Mettre l'écran « Atelier — Résultats (complet) » à sa maquette v2.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1833 — Mettre l'écran « Atelier — Résultat incomplet » à sa maquette v2. Trace : P28 NON-JOUEE.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée
- ACAL1836 — Mettre l'écran « Téléphone — relevé de visite » à sa maquette v2. Trace : P10 NON-JOUEE.
  FAIRE : chaque écart listé est mesuré tenu des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; une donnée que la maquette montre et que le serveur ne sert pas est absente ou dite « à renseigner », jamais fabriquée. Persistance : n/a — rendu : …
  VOIR : la planche v1 | v2 | réel à la taille native est jugée FIDÈLE par un relecteur neuf, ou que chaque écart restant est listé avec sa correction chiffrée

### R49 : Résultats — vrais maximums, couvertures et écarts

Montages : Atelier d'un calepinage simulé lié à un devis (écart atelier / Économie). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1618 — Annoncer le vrai maximum du toit pour une « Production visée » (ACAL470, reste). Ouvre : ACAL1665. Trace : P21 NON-JOUEE.
  FAIRE : toit plat 12 × 8 m : capture 1440 × 900 de la phrase et de la pose ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : 12 000 kWh/an sur le toit plat 12 × 8 m n'annonce plus « au plus 7 536 kWh/an avec 7 panneaux » alors que « + » en pose 10
- ACAL2015 — Faire montrer à Résultats la conception, et l'écart avec le devis envoyé. Ouvre : ACAL2028. Trace : P12 DEFAUT.
  FAIRE : calepinage 1742 de la pile de revue (devis envoyé) : Résultats montre la conception + « devis DEV-… envoyé : 6 047 kWh » + « Réviser le devis » ; capture 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html` ; verdict d'un relecteur neuf ; langage : `LANGAGE.md`.
  VOIR : un chiffre par valeur est affiché, qu'un devis envoyé différent fait nommer les deux chiffres avec « Réviser le devis », et que les trois états (sans devis, brouillon, envoyé) sont testés
- ACAL1602 — Ne compter dans la production que les panneaux raccordés à un onduleur. Trace : P26 NON-JOUEE.
  FAIRE : calepinage 1983 de la pile : P50 de tête, tuile écrêtage, ratio DC/AC et `hors_chaine` lus avant/après ; capture 1440 × 900 de l'étape Résultats ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : le calepinage 1983 (13 modules, 1 chaîne de 9, 4 « en réserve ») affiche un P50 de tête proche de 10 419 kWh et non 13 053, et que l'écrêtage et le ratio DC/AC lisent les mêmes 9 modules
- ACAL1611 — Nommer l'écart entre la production de la carte de l'atelier et celle de l'onglet Économie. Trace : P26 NON-JOUEE.
  FAIRE : calepinage 1988 et son devis : capture 1440 × 900 de l'onglet Économie et de la carte ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : devis lié, l'onglet Économie qui dit « Production année 1 : 14 620 kWh » dit aussi « l'atelier estime 11 611 kWh/an (écart + 26 %, méthode du devis) »
- ACAL1613 — Dire ce que « Couvrir la facture » couvre vraiment et la part que le devis annonce. Trace : P1 NON-JOUEE.
  FAIRE : calepinages 1988 et 1898 : capture 1440 × 900 des cartes ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : la carte « 4 panneaux · 2,84 kWc » porte son pourcentage de consommation (≈ 54 %) comme sa voisine, et que, devis lié, elle nomme la couverture du devis (48 %) quand elle diffère
- ACAL1663 — Une seule puissance par carte et un seul modèle quand un seul est posé. Trace : P1 NON-JOUEE.
  FAIRE : capture 1440 × 900.
  VOIR : la carte « Couvrir la facture » dit 4,90 kWc (7 × 700 W) comme la barre, et que « Plusieurs modèles posés » ne s'affiche plus quand la zone 3 est vide
- ACAL1903 — Faire annoncer par « Au plus N panneaux » le vrai maximum du toit, avec la production de ce maximum. Trace : P21 NON-JOUEE.
  FAIRE : calepinage 2052 (plat 12 × 8, 710 W) : saisir 40 000, relever la phrase, cliquer « + » jusqu'au bout ; capture 1440 × 900.
  VOIR : sur un plat 12 × 8 m, la phrase annoncée est celle que « + » atteint (20 panneaux, portrait ou paysage, le meilleur) et non 16

### R50 : Pertes, bandes usuelles, rendement, PVGIS

Montages : Calepinage simulé ; lectures `GET resultat/` autorisées pour les clauses d'API. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1623 — Reproduire puis corriger : l'avertissement de rendement invraisemblable atteint le résultat servi (ACAL704, non fait). Ouvre : ACAL1670.
  FAIRE : calepinage 1978 : borne saisie puis effacée (état société remis), capture 1440 × 900.
  VOIR : une borne haute saisie à 1 500 kWh/kWc et un rendement de 1 833 kWh/kWc font apparaître « hors de la plage vraisemblable » dans `GET resultat/` et à l'écran
- ACAL692 [S2] — Nommer, dans `validation`, le plus gros poste de pertes de la cascade quand la chaîne perd plus que PVGIS et produit moins …. Trace : R9 PARTIELLE.
  FAIRE : revue de données sans écran : simuler un calepinage de démo à pertes déclarées inégales et lire `validation.poste_principal` dans `GET resultat/`.
  VOIR : la règle est un test indépendant et que l'échantillon porte `chaine_locale_kwh`
- ACAL699 [S2] — Servir `cascade.a_renseigner` : pour chaque étape omise faute de réglage société ou de champ de fiche, la clé ou le champ à ….
  FAIRE : revue de données sans écran : un calepinage de société neuve : `cascade.a_renseigner.lignes` nomme salissure, vieillissement/LID et mismatch, chacun avec sa page à lire.
  VOIR : l'exemple « borne haute » rend les trois lignes de sa `mention` et qu'un champ de site n'est jamais présenté comme un réglage
- ACAL704 [S2] — Remplacer la borne codée en dur du rendement spécifique (600 ; 2 400 kWh/kWc) par deux réglages société sourcés (sans ….
  FAIRE : revue de données : société sans borne saisie, rendement 2 650 : aucun avertissement ; avec la borne saisie dans Réglages simulation : l'avertissement apparaît.
  VOIR : un rendement hors d'une borne saisie avertit et que, sans borne saisie, aucun avertissement ni nombre ne sort
- ACAL760 [S2] — Faire dire à la section « Site et source météo » du rapport les modèles employés (incidence, température de cellule …. Trace : P27 NON-JOUEE.
  FAIRE : aperçu HTML du rapport d'un calepinage simulé : la section site nomme les trois modèles.
  VOIR : le rapport nomme chaque modèle servi et dit « non nommé » pour celui qui ne l'est pas
- ACAL1606 — Comparer à PVGIS à pertes comparables (ACAL692, reste). Trace : P39 NON-JOUEE.
  FAIRE : calepinage 1898 de la pile : tuile « Écart avec PVGIS » et note du rapport ; capture 1440 × 900.
  VOIR : la perte envoyée à PVcalc exclut les étapes que PVGIS modélise déjà (réflexion, température, niveau d'éclairement, spectre) et que la tuile « Écart avec PVGIS » du calepinage 1898 n'affiche plus + 17,3 % fabriqué par double compte
- ACAL1607 — Reproduire puis corriger : la perte thermique se calcule quand la fiche du module posé porte coefficient, NOCT et Uc. Trace : P26 NON-JOUEE.
  FAIRE : calepinage 1978 de la pile, Résultats : la ligne « Chaleur des panneaux » disparaît de « Pour un résultat complet » ; capture 1440 × 900.
  VOIR : le calepinage 1978 (module « F2-RESU-b Module 700W », fiche 2793 : −0,290 %/°C, NOCT 44, Uc 29) publie une étape « thermique » appliquée, et que le motif « poste forfaitaire conservé » disparaît quand aucun forfait n'est appliqué
- ACAL1929 — Publier dans l'en-tête de l'export CSV de la série horaire la perte envoyée à PVGIS et les postes publiés. Trace : P16 NON-JOUEE.
  FAIRE : API seulement — 0 écran : calepinage 2040, `export-csv/?quoi=horaire`.
  VOIR : la simulation du calepinage 2040 faite (cascade 7,4 %, perte envoyée 4,2 %), le CSV dit « Pertes passées à PVGIS (%) ; 4,200 » et la liste des postes, ou dit pourquoi ils manquent

### R51 : Panneaux — lisibilité, pan existant, cibles

Montages : Étape Panneaux, guidé puis Expert. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1431 — Écrire « Existant 2019 » dans la liste des pans et le tableau de stats. Ouvre : ACAL1737. Trace : P19 DEFAUT.
  FAIRE : cocher « Pan existant », 2019 : l'étiquette dans la liste et le tableau ; verdict d'un relecteur neuf.
  VOIR : un pan existant porte son étiquette dans les deux
- ACAL925 [S2] — Garder la cible hydratée quand on clique « Effacer » : après `reset`, le nombre de panneaux voulu redevient celui du devis …. Trace : P42 NON-JOUEE.
  FAIRE : REV-COUTURE, rejeu T1-S1-024 — Effacer, retracer : 4 panneaux voulus ; générer : 4.
  VOIR : le lead à 4 panneaux de cible garde 4 après Effacer et un nouveau tracé
- ACAL1331 [S2] — Faire dimensionner le toit par l'atelier d'après la facture du lead quand la décision le veut. Trace : T3 DEFAUT.
  FAIRE : rejeu sur le calepinage 5 vierge : la taille tirée de la facture est posée et dite ; lead sans facture : pose inchangée.
  VOIR : le calepinage 5 (lead 40, facture un montant) pose la taille tirée de la facture sans geste et la dit, et qu'un lead sans facture garde la pose actuelle
- ACAL1345 [S2] — Prouver que choisir un pan dans la liste des pans n'écrit aucun brouillon, sur un calepinage à plusieurs pans. Trace : P20 PROUVEE, RJd DEFAUT.
  FAIRE : sur un calepinage à trois pans (à créer sur la pile par la fixture des exemples) : choisir chaque pan dans la liste ⇒ 0 PUT/POST/PATCH du calepinage au réseau relevé.
  VOIR : un test à trois pans change le pan actif sans un seul PUT de brouillon, ou exclut `activeAreaId` et `outline` de l'empreinte si le test montre qu'ils la modifient
- ACAL869 [S3] — Réduire en mode guidé le panneau « Personnaliser la disposition » à ses gestes de base (Remplir, Sélectionner, Effacer la …. Trace : P47 DEFAUT.
  FAIRE : atelier guidé : « Personnaliser la disposition » montre cinq boutons ; « Réglages avancés » déplie le reste.
  VOIR : la spec compte 5 boutons visibles dans `#rp9-layout-panel` hors du volet
- ACAL1249 [S3] — Relire la sélection d'un devis partiel créé avant la correction X4 en ignorant le pan existant coché, pour qu'il ne reste …. Trace : P37 NON-JOUEE.
  FAIRE : rejeu : un devis listé par `acal_dryrun_compte_layout --pans-existants` ⇒ badge éteint.
  VOIR : un tel devis redevient à jour sans resynchronisation
- ACAL1448 — Rattacher aux deux décisions de pose le constat du tour 2 : « Créer le toit » pose le maximum et marque l'étape Panneaux « …. Trace : T3 NON-JOUEE.
  FAIRE : après la décision, rejouer le geste de F2-TOIT-a sur le lead un montant ; verdict d'un relecteur neuf.
  VOIR : les constats sont cités dans ACAL1330 et ACAL1331 et que la décision dit si l'étape Panneaux se marque « faite » avant tout choix
- ACAL1728 — Rétablir l'accès « Personnaliser la disposition » et les « ? » des chiffres de l'étape Panneaux (ACAL869 et ACAL876, non …. Trace : P1 DEFAUT.
  FAIRE : calepinage 1899 étape Panneaux : capture à 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html`.
  VOIR : l'étape Panneaux guidée porte un panneau « Personnaliser la disposition » (Annuler/Rétablir, rangées) et un « ? » à côté de Panneaux, Puissance, Production, De la consommation

### R52 : Documents guidé — carte devis, barre fixe, fin de parcours

Montages : Parcours guidé jusqu'à Documents ; « Générer le devis » écrit un devis dans la pile (permis), JAMAIS d'envoi. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL867 [S2] — Faire de l'étape Documents guidée un écran de FIN de parcours (maquette `Documents.dc.html`) : « Prêt à envoyer ? » en tête …. Ouvre : ACAL1193. Trace : R13 PARTIELLE.
  FAIRE : de la dernière étape, générer le devis et l'ouvrir sans quitter l'écran.
  VOIR : de cette étape, on génère le devis sans chercher un autre bloc de la page
- ACAL866 [S2] — Remplacer le cadre jaune de 14 lignes techniques de « Générer le devis » par une carte de succès « Devis DEV-… créé — Voir …. Trace : R13 NON-JOUEE.
  FAIRE : « Générer le devis » : la carte, puis « Voir le devis » ouvre les lignes, le total et le PDF.
  VOIR : le lien mène à `/ventes/devis?devis=<id>` et que les lignes techniques sont repliées « pour le technicien »
- ACAL868 [S2] — Faire porter par la barre fixe le bouton de l'étape suivante du parcours guidé (« Poser les panneaux », « Raccorder les …. Trace : R13 DEFAUT.
  FAIRE : dérouler les 5 étapes : le bouton d'étape est toujours dans la barre, sans défiler.
  VOIR : de chaque étape, ce bouton se voit sans défiler et ouvre l'étape suivante
- ACAL726 [S3] — Faire que « Joindre la carte de chaleur » de Documents rende réellement la carte d'accès solaire du pan actif (allumée pour …. Trace : R12 NON-JOUEE.
  FAIRE : atelier ERP, carte éteinte : Documents, « Joindre la carte de chaleur », puis le rapport d'ombrage : l'image porte les couleurs, la carte de l'atelier est restée éteinte.
  VOIR : l'image déposée porte les couleurs d'accès même carte éteinte, que la carte reste éteinte après, et qu'une scène sans ombre refuse avec son motif
- ACAL1275 [S3] — Ne plus afficher le toast « Aucun changement » quand l'enregistrement préalable de « Générer le devis » n'a rien eu à ranger. Trace : P11 NON-JOUEE.
  FAIRE : rejeu R6 sur une pile stable : lead 174 sans facture, cal 82, Documents ⇒ « Confirmer et générer » à 390 px.
  VOIR : un clic sur « Générer le devis » d'une conception inchangée ne montre que le résultat du devis (créé, question de taille ou refus)
- ACAL1705 — Reproduire puis corriger : la carte « Devis DEV-… créé — Voir le devis » apparaît dans l'étape Documents après « Générer le …. Trace : P34 NON-JOUEE.
  FAIRE : calepinage 1899 : « Générer le devis », capture de la carte à 1440 × 900 puis après rechargement ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html` (bouton or, « Devis … créé ») ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : après un 201, la carte est visible dans la coque avec son lien, et qu'après rechargement une ligne « Devis lié : DEV-… » est un lien
- ACAL1723 — Faire livrer le schéma unifilaire par la carte « Schéma électrique » de l'étape Documents. Trace : P7 DEFAUT.
  FAIRE : calepinage 1936 : carte Schéma, Aperçu puis Télécharger ; capture du PDF à 1440 × 900 ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html` et `docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html`.
  VOIR : « Aperçu » et « Télécharger » de la carte donnent le schéma dessiné (appareils, câbles, sections) et plus le plan de câblage
- ACAL1726 — Rapprocher l'étape Documents de sa maquette (ACAL1307, PROCHE → FIDÈLE) : aperçu de la première page dans l'écran, pastille …. Trace : P8 DEFAUT.
  FAIRE : capture de l'étape Documents à 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/rendu/Documents.png`, verdict d'un relecteur neuf FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT.
  VOIR : la comparaison à 1440 × 900 à côté de `Documents.png` rend FIDÈLE

### R53 : Résultats guidé — cadre, bouton de pied, tuiles

Montages : Étape Résultats d'un calepinage simulé complet puis incomplet, 1440 × 900. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1958 — Donner à l'étape Résultats son bouton de pied dans ses trois états. Ouvre : ACAL1939. Trace : P5 DEFAUT.
  FAIRE : 2043, 2042 et un complet : captures 1440 × 900 à côté de `Resultats.dc.html` et `ResultatsIncomplet.dc.html`.
  VOIR : « Préparer les documents » (340 × 52) est visible à l'état incomplet, avant simulation et à l'état complet
- ACAL1302 [S2] — Présenter le résultat en une rangée de quatre tuiles (grande tuile foncée « Production la première année », « De la …. Trace : P45 DEFAUT.
  FAIRE : quatre tuiles sur une ligne : la grande lit « Production la première année » dans le cas simple, « Production simulée de la pose » quand la pose diffère de la conception du lead (décision D-ACAL-201, 05/12/2026), avec la valeur servie en 40 px, les trois autres leurs …
  VOIR : chaque tuile lit sa valeur servie, la tuile de tête porte « Année basse … · Dans 25 ans … » seulement si `plages` est servi, et qu'aucune valeur absente n'est remplacée par un chiffre
- ACAL1305 [S2] — Présenter le résultat incomplet en deux cartes (carte sombre « au plus » à gauche, « Pour un résultat complet » à droite …. Trace : P26 NON-JOUEE.
  FAIRE : à gauche une carte sombre « Production la première année · au plus » avec le chiffre et « C'est un plafond : 17 pertes non renseignées… » dans la même carte, à droite « Pour un résultat complet » (lignes numérotées, « Renseigner » plein bleu nuit), l'encart « Démarrage …
  VOIR : le chiffre « au plus » et sa phrase sont dans la même carte, que « 19 étapes sur 22 » ne s'affiche que si `a_renseigner` sert ses deux comptes et que « Ce qui est déjà sûr » ne s'affiche que si le serveur en liste le contenu
- ACAL1296 [S3] — Présenter le conseil d'ombrage en alerte (« N panneaux à l'ombre de … », « Retirer ces N panneaux », « Garder »).
  FAIRE : l'alerte lit « 2 panneaux à l'ombre de la cheminée », « Retirer ces 2 panneaux » retire ces 2 panneaux comme le bouton actuel, « Garder » ferme l'alerte pour la session sans toucher au document ; sans conseil, aucune alerte. Persistance : « Retirer » écrit le document …
  VOIR : l'alerte n'apparaît que si le script rapporte des panneaux sous le seuil, nomme l'obstacle servi et que « Retirer » et « Garder » font ce que font les boutons actuels
- ACAL1514 — Reprise d'ACAL1295 : les deux cartes « Combien de panneaux ? » gardent leurs chiffres qu'elles soient choisies ou non. Trace : P21 DEFAUT.
  FAIRE : calepinage 1959 : capture 1440 × 900 des deux cartes avant clic, après clic et après rechargement, à côté de `Panneaux.dc.html` ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : « Le plus de panneaux » lit « 20 panneaux · 14,20 kWc » dès l'ouverture et que « Couvrir la facture » garde sa part de consommation après le clic
- ACAL1519 — Ranger les retraits, le bandeau des quatre chiffres et le bloc « Total — toutes les zones » pour une colonne étroite. Trace : P22 NON-JOUEE.
  FAIRE : calepinage 1970, Expert → Panneaux : captures 1440 × 900 des retraits, du bandeau et du Total à côté des captures `s30-G-ctrlz.png` et `t7-cartes-visee.png` du relecteur ; écran expert sans maquette propre : langage v2 seul (`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`).
  VOIR : « Retrait d'extrémité (m) » passe au-dessus de son champ, que « kWh/an » et « MAD/an » ne se chevauchent plus et que les quatre chiffres de « Déplacer les panneaux » restent lisibles
- ACAL1708 — Mener « Voir les valeurs » de l'étape Résultats à la page Démarrage rapide.
  FAIRE : société au premier jour : Résultats, « Voir les valeurs » ; capture de la carte et de la page à 1440 × 900 ; maquette : `docs/audits/l5-calepinage/maquettes-v2/ResultatsIncomplet.dc.html` et `docs/audits/l5-calepinage/maquettes-v2/DemarrageRapide.dc.html`.
  VOIR : le bouton ouvre `/calepinage/reglages/demarrage-rapide` et non la page des réglages de 13 943 px
- ACAL1727 — Donner à l'étape Résultats son bouton « Préparer les documents » et son cadre « Étape 4 sur 5 », comme Toit, Panneaux et …. Trace : P5 DEFAUT.
  FAIRE : calepinage 1899, étapes Résultats et Documents : captures à 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html` et `Documents.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : les cinq étapes portent « Étape N sur 5 », leur titre et leur bouton de pied

### R54 : Comparatif des variantes, optimiser, couverture visée

Montages : Onglets Optimiser / variantes d'un calepinage simulé. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1902 — Faire retirer des panneaux par un retrait saisi, dans la pose ET dans le balayage « Comparer les poses ». Ouvre : ACAL1966.
  FAIRE : calepinages 2048 (3 × 1,5) et 2045 (10 × 7) : saisir les retraits, relever la pose et la table « Comparer les poses » ; captures 1440 × 900.
  VOIR : un plat 3 × 1,5 m à 0,8 m de retrait pose 0 panneau et qu'un plat 10 × 7 m à 2 m en pose moins que sans retrait, les deux avec les mêmes comptes dans la pose et le balayage
- ACAL847 [S2] — Ajouter à l'étape Résultats (niveau expert) un onglet « Consommation mesurée » réservé aux porteurs de …. Trace : P33 NON-JOUEE.
  FAIRE : en Directeur ouvrir Résultats › « Consommation mesurée », saisir 12 mois ; en commercial constater la mention seule ; capture à 375 px.
  VOIR : avec le droit, 12 saisies donnent 12 écarts et, sans le droit, l'onglet dit seulement que le droit manque et n'envoie aucune requête
- ACAL547 [S3] — Ajouter aux cartes de variantes de l'atelier la carte « Couvre le besoin » (le plus petit nombre de panneaux qui atteint le …. Trace : R4 DEFAUT.
  FAIRE : toit plat de démo : la première carte dit « N panneaux suffisent » et un clic pose N.
  VOIR : un toit plat dont une pose couvre le besoin affiche quatre cartes dont la première porte ce nombre et le mot « estimation », et qu'un toit qui n'atteint jamais le besoin dit le maximum mesuré
- ACAL595 [S3] — Servir le module de chaque variante dans le comparatif (`lignes[].module`). Trace : R14 PROUVEE, R30 NON-JOUEE.
  FAIRE : `GET /api/django/calepinage/calepinages/<pk>/comparer/` sur le projet de démonstration après ACAL594 : chaque ligne porte son module ; l'écran est celui d'ACAL600.
  VOIR : `GET comparer/` donne, pour chaque variante, le module désigné par ses pans (libellé, puissance, cotes) ou « mixte »
- ACAL813 [S3] — Ajouter à l'onglet « Optimiser » le choix « Optimiser pour le mois de » (12 mois ou « toute l'année »).
  FAIRE : atelier d'un champ au sol — choisir juillet, lancer, lire les deux inclinaisons.
  VOIR : choisir juillet affiche « X° pour juillet, Y° pour l'année » et l'écart d'énergie du mois en kWh
- ACAL835 [S3] — Chercher le plus petit nombre de panneaux qui atteint une couverture visée (% de la consommation) sur le bilan horaire. Trace : SANS-ECRAN-1 PARTIELLE.
  FAIRE : API : `POST balayage/ {objectif…}` sur un calepinage simulé, N lu au résultat du job.
  VOIR : un objectif `couverture` de 70 % rend le plus petit N dont la couverture COUV-AUTO atteint 70 %, ou dit le maximum atteint avec les panneaux posés
- ACAL883 [S3] — Faire dire au comparatif des variantes « mêmes hypothèses de pertes et de météo » ou NOMMER ce qui diffère. Trace : R9 NON-JOUEE.
  FAIRE : deux variantes dont une avec une autre poussière : la réponse nomme la différence.
  VOIR : deux variantes à réglages différents rendent la liste des différences servie
- ACAL884 [S3] — Afficher sous le tableau des variantes la ligne « mêmes hypothèses de pertes et de météo » ou la liste de ce qui diffère.
  FAIRE : comparatif de deux variantes aux réglages différents : la différence est nommée sous le tableau.
  VOIR : deux variantes à réglages différents le disent

### R55 : Téléphone — tactile, hors ligne, relevé

Montages : WebKit iPhone 13 (390 × 844 / 390 × 664) ; `context.setOffline` pour 1810 et 1974. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1807 — Au téléphone, montrer le toit d'abord : la carte occupe au moins 45 % de la hauteur, le tiroir s'ouvre réduit (poignée …. Ouvre : ACAL1808, ACAL1824. Trace : P11 DEFAUT.
  FAIRE : la carte visible mesure ≥ 299 px et le toit y est entier ; le tiroir montre la poignée, « Étape n sur 5 · titre » et le bouton or ; la bande de chiffres tient sur une ligne ; la poignée bascule réduit ↔ pleine hauteur ; le menu déroulant du tiroir mesure 44 px de haut …
  VOIR : à 390 × 664 étape Panneaux, la carte visible mesure ≥ 299 px sans pièce qui la couvre
- ACAL1272 [S2] — Donner à « Terminer le tracé » et « Annuler le dernier point » une largeur de bouton sur téléphone et tablette, sans colonne …. Trace : P11 DEFAUT.
  FAIRE : rejeu R6 sur un build reconstruit : iPhone 13 390 × 664 et iPad 820 × 1180, tracé de 4 coins, rien sous les doigts.
  VOIR : à 390 px, « Terminer le tracé » tient sur une ligne, entier dans l'écran, au moins 44 × 44 px
- ACAL423 [S3] — Rendre la page atelier utilisable au téléphone (390 × 844) : barre d'outils sans débordement et cibles tactiles d'au moins …. Trace : R6 DEFAUT.
  FAIRE : ouvrir l'atelier sur un téléphone ou en émulation 390 × 844, toucher chaque puce sans erreur.
  VOIR : une spec à 390 px ne mesure ni défilement horizontal ni cible plus petite
- ACAL1809 — Ouvrir « Relevé de visite » (au doigt) ou « Montrer au client » (au bureau) d'un seul toucher depuis le bandeau de l'atelier.
  FAIRE : WebKit iPhone 13, tablette 1180 × 820 et bureau 1440 × 900 : un toucher depuis l'étape Panneaux ouvre l'écran, captures ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : le bouton est visible dans le premier écran à 390 × 844, 1180 × 820 et 1440 × 900 et que le compte de contrôles du premier écran ne dépasse pas la base
- ACAL1810 — Garder le relevé de visite tapé hors ligne sur le téléphone et l'envoyer seul au retour du réseau, comme les photos.
  FAIRE : WebKit iPhone 13 : `context.setOffline(true)`, Terminer, `setOffline(false)`, 6 s, `GET releve/` ; captures s06-b et s06-c rejouées.
  VOIR : un relevé terminé hors ligne apparaît dans `GET releve/` quelques secondes après le retour du réseau, sans geste
- ACAL1906 — Faire du curseur « Heure du soleil » une zone tactile de 44 px sans grossir son trait. Trace : P29 DEFAUT.
  FAIRE : WebKit 390 × 844, étape Panneaux et vue client : `elementFromPoint`, capture.
  VOIR : à 390 × 844 sous WebKit, la zone qui reçoit le doigt mesure au moins 44 px dans l'atelier (`.cal-pan-heure`) et dans la vue client (`.cal-client-soleil`), la piste dessinée gardant ses 6 px
- ACAL1974 — Ne plus rejouer comme « refusée » une photo hors ligne sur une réponse passagère du serveur. Trace : P10 DEFAUT.
  FAIRE : téléphone : photo hors ligne, serveur en cours de redémarrage.
  VOIR : le serveur répondant 502 ou 401 au rejeu, la photo reste en file et repart au retour d'une réponse normale

### R56 : Lectures en liste, fiche module, photo de facture, palette

Montages : Pile rebâtie sur main ; photo de facture simulée (pas d'OCR réel). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL913 [S2] — Poser comme module de départ de chaque pan le premier module CHOISISSABLE du catalogue (« module de départ — à confirmer ») …. Ouvre : ACAL982. Trace : P25 NON-JOUEE, RJc NON-JOUEE.
  FAIRE : REV-COUTURE, rejeu T1-S1-018 — pan neuf, simuler (plus de 409), générer : même module.
  VOIR : le document d'une séance sans choix porte `zones[].geometry.moduleId` et `modules[]`, et que simulation et devis lisent ce module
- ACAL1194 [S1] — Lister en lecture seule les calepinages dont l'orientation lue des surfaces de pose changera avec ACAL921.
  FAIRE : sur une copie anonymisée de la base de prod (`qa_import_anonymise`), lancer la commande et coller sa sortie dans la PR d'ACAL921, à lire par Reda.
  VOIR : `manage.py acal_dryrun_azimut_surfaces --dry-run` imprime, surface par surface, la valeur saisie, la face lue aujourd'hui, la face lue après ACAL921 et le devis lié, sans rien écrire
- ACAL373 [S3] — Une seule porte « conception modifiable » : un calepinage lié à un devis agricole ou multi-villa est en lecture seule à ….
  FAIRE : d'ACAL42 exige `design-context.modifiable == not est_verrouille` ; avec sa parité par statut (`est_verrouille == not devis_modifiabilite(...)`), les deux égalités ne peuvent tenir ensemble sur ces deux devis. Sonde REPRO `docs/audits/sondes/ACAL/C-ACAL-VER2-51.py` : « …
  VOIR : Une seule porte « conception modifiable » : un calepinage lié à un devis agricole ou multi-villa est en lecture seule à l'écran ET refusé en 409 à l'écriture, avec la même raison ; le dry-run fondateur d'ACAL42 est enfin consigné
- ACAL840 [S3] — Afficher « Lire une photo de facture » seulement quand le serveur la dit disponible, puis proposer les kWh lus (le mois est …. Hors pile : clause « OCR réel » : sans clé la pile n'offre aucun bouton (premier geste), l'OCR est simulé (« avec OCR simulé ») ; pas de lecture réelle de facture.
  FAIRE : sans clé (prod aujourd'hui) aucun bouton ; avec OCR simulé, une photo remplit un mois ; capture à 375 px.
  VOIR : lecture disponible, une photo remplit un mois de la grille en kWh, et quand elle est indisponible, aucun bouton n'est montré
- ACAL1340 [S3] — Poser la palette d'ensoleillement bleu → or dès le démarrage de l'atelier, et non au chargement de l'étape Panneaux. Hors pile : clause « capture du site public : rouge → vert » : site public, hors pile (à faire par l'orchestrateur) ; le reste (rampe bleu → or de l'onglet Horizon en Expert) est rejoué dans la mission.
  FAIRE : capture de l'onglet Horizon en mode Expert sur le calepinage 1, carte d'accès solaire allumée : rampe bleu → or ; capture du site public : rouge → vert.
  VOIR : la carte d'accès solaire ouverte en mode Expert sans passer par l'étape Panneaux est bleu → or comme sa légende, et que le site public et le rapport d'ombrage restent rouge → vert
- ACAL1511 — Reprise d'ACAL610 : les cinq chiffres du champ au sol se lisent côte à côte dans la colonne de droite. Trace : P2 DEFAUT.
  FAIRE : calepinage 1960 : « Calculer le champ au sol » ; capture à 1440 × 900 des cinq chiffres à côté de la capture `s08-B-terrain-calcule.png` du relecteur ; écran expert sans maquette propre : langage v2 seul (`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`).
  VOIR : « 93,72 kWc » et « 56,3 % » ne se chevauchent plus à 1440 × 900 et que chaque libellé de champ tient sur une ligne

### R57 : Vue client « Montrer au client » et chiffres affichés

Montages : Vue client à 390 × 844 et 1440 × 900 ; décisions D-ACAL-86 / -88 répondues pour 1755 / 1840. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL878 [S3] — Brancher le « ? » sur la famille COMPARATIF et DOCUMENTS : modules, kWc, P50 et écarts du comparatif des variantes, pages …. Ouvre : ACAL1193. Trace : R13 NON-JOUEE.
  FAIRE : comparatif de deux variantes : le « ? » de l'écart.
  VOIR : les 4 + 5 grandeurs sans explication de ces écrans en ont une
- ACAL1314 [S1] — Créer l'écran « Montrer au client » du téléphone (maison en 3D plein écran, curseur jour/heure, Hiver/Été, trois tuiles, « …. Trace : P33 DEFAUT.
  FAIRE : la maison 3D occupe l'écran et tourne au doigt, le curseur et Hiver/Été pilotent le soleil, les trois tuiles lisent les valeurs ENREGISTRÉES (une valeur absente est omise), « Retour au relevé » ramène à l'écran précédent et « Envoyer le lien » ouvre le partage du lien …
  VOIR : l'écran réutilise le MÊME constructeur 3D, que les trois tuiles ne lisent que le calepinage enregistré et que « Envoyer le lien » partage le lien de proposition existant, sans nouveau lien
- ACAL1672 — Composer le P90 comme une étude d'ingénierie.
  FAIRE : ligne « Année basse » relue.
  VOIR : la décision prise, `incertitude.composantes` porte chaque composante retenue avec sa source et que le P90 les compose
- ACAL1755 — Écrire la règle du chiffre de production que lit le client quand le rapport d'étude et le devis en annoncent deux. Trace : P12 NON-JOUEE.
  FAIRE : dossier du calepinage 1945 : proposition + rapport, lecture côte à côte ; capture.
  VOIR : la décision est tranchée et que le dossier client (devis, rapport d'étude) nomme chacun l'autre chiffre et la raison de l'écart, ou n'en imprime qu'un
- ACAL1839 — Rendre présentable la scène 3D de « Montrer au client » : maison à murs clairs et toit coloré, panneaux bleu nuit à cellules …. Trace : P11 NON-JOUEE.
  FAIRE : vue client à 390 × 844 et 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes-v2/TelephoneClient.dc.html` et `docs/audits/l5-calepinage/maquettes-v2/Presentation.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : la vue client ne montre plus une boîte grise à dalle noire
- ACAL1840 — Montrer une tuile de production dans la vue client quand la simulation n'a publié qu'une borne haute ou rien. Trace : P28 NON-JOUEE.
  FAIRE : vue client du calepinage 2004 après simulation incomplète, capture ; maquette `docs/audits/l5-calepinage/maquettes-v2/TelephoneClient.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : la décision est appliquée et que la tuile dit sa nature

### R58 : Démarrage rapide, motifs et réglages

Montages : /calepinage/reglages/demarrage-rapide et atelier ; écriture permise (D-ACAL-182). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1619 — Lister dans « Pour un résultat complet » chaque perte non comptée avec son vrai remède, et des comptes qui se recoupent …. Ouvre : ACAL1650, ACAL1674. Trace : P26 NON-JOUEE.
  FAIRE : calepinage 1983 : capture 1440 × 900 de « Pour un résultat complet » ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/ResultatsIncomplet.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : l'écran qui annonce « 13 pertes ne sont pas encore comptées » en liste 13 (ou dit « 10 autres dans Voir les étapes »), chaleur comprise avec son remède « Réglages simulation › coefficients par type de pose »
- ACAL1311 [S2] — Mettre le démarrage rapide sur sa propre page (`/calepinage/reglages/demarrage-rapide`, fil d'Ariane) en tableau « Remplir · ….
  FAIRE : fil d'Ariane, tableau à cinq colonnes (cases cochées pour les 6 vides, décochées et grisées pour les 2 saisis), noms en clair, source courte cliquable, « Saisir » sur la ligne sans valeur, « Remplir les 6 réglages vides » applique les 6 sans toucher aux 2 saisis …
  VOIR : chaque réglage a son nom français, sa source courte (« PVsyst · ouvrir »), une case à cocher, et que « Tout saisir à la main » et « Remplir les N réglages vides » remplacent les boutons actuels
- ACAL1637 — Corriger la consigne du jumeau « Ombrage module par module » (ACAL732, reste). Trace : P16 DEFAUT.
  FAIRE : capture du refus.
  VOIR : l'export refusé dit « saisissez un obstacle avec sa hauteur dans l'atelier puis enregistrez », sans la clé `acces_modules` en tête
- ACAL1741 — Dire « non publié » sans unité dans le « ? » d'une valeur absente, et nommer en français le champ de fiche dans la phrase de …. Trace : P5 NON-JOUEE.
  FAIRE : calepinage 2018, onglet Production : « ? » du P90 ; capture à 1440 × 900.
  VOIR : le « ? » du P90 lit « non publiée » et que la phrase sous « Pourquoi ce chiffre ? » ne montre plus « FicheTechnique.degradation_annuelle_pct »
- ACAL1970 — Émettre le motif `orientation_nord` pour un toit en pente tourné au nord sans module. Trace : P2 NON-JOUEE.
  FAIRE : calepinage à un pan nord : planche.
  VOIR : un pan en pente orienté au nord (azimut 0°) sans module enregistre `motifsPansVides.<pan> = {code: 'orientation_nord', message, mesures}` et que la planche l'imprime

### R59 : Prêt à envoyer ? — contrôles, « Régler », rapidité

Montages : Étape Électrique puis Documents d'un calepinage d'essai, 1440 × 900 clair ; chronométrer l'ouverture. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1342 [S1] — Ne plus balayer la taille quand le lead n'a pas de facture et prouver à l'écran que « Prêt à envoyer ? » se lit en moins de …. Trace : P34 NON-JOUEE.
  FAIRE : rejeu sur la pile après redémarrage de Django : calepinage 5, étape Électrique puis étape Documents ouvertes, chronométrées : la liste apparaît en moins de 10 s, sans toast d'expiration.
  VOIR : `controle_taille_sans_facture` ne lance aucun balayage pour un calepinage sans facture ni taille souhaitée et que l'étape Électrique du calepinage 5, serveur redémarré, affiche sa liste sans « Le contrôle prend plus de temps que prévu »
- ACAL1171 [S2] — Calculer le contrôle `un_seul_chiffre` du « prêt à envoyer ? » : dire, pour un calepinage lié à un devis de niveau ≥ 15, si …. Trace : R38 PARTIELLE.
  FAIRE : pile de revue — calepinage lié modifié sans re-simulation : le panneau « Prêt à envoyer ? » montre la ligne orange et son geste.
  VOIR : un calepinage à simulation périmée rend « à régler » avec « Relancer la simulation » et qu'un calepinage frais et complet rend « ok »
- ACAL906 [S3] — Ajouter au « prêt à envoyer ? » le contrôle de compatibilité panneau ↔ onduleur et batterie ↔ onduleur lu du sélecteur ventes. Trace : P34 NON-JOUEE.
  FAIRE : désigner un onduleur incompatible : la ligne est orange avec sa raison.
  VOIR : une incompatibilité déclarée sort en orange avec ses raisons
- ACAL1506 — Faire mener chaque « Régler » de « Prêt à envoyer ? » à l'écran qui règle le point. Trace : P34 NON-JOUEE.
  FAIRE : calepinage 1969 : les trois « Régler » cliqués, capture 1440 × 900 de l'écran d'arrivée de chacun ; « Proposer le tracé » n'est pas traité ici.
  VOIR : « Régler » sur Dossier électrique, sur Chutes de tension des câbles et sur Terre et protections ouvre respectivement le Verdict, Cheminement & câbles et Décisions électriques, et plus l'écran Schéma
- ACAL1703 — Faire mener chaque « Régler » de « Prêt à envoyer ? » vers un onglet qui existe. Trace : P34 NON-JOUEE.
  FAIRE : calepinage 1945 : étape Documents, trois clics « Régler » ; capture de l'écran d'arrivée à 1440 × 900 pour chacun ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html` (« Régler dans … ») ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : « Régler » sur « Matériel électrique désigné », « Obstacles dans leur pan » et « Pertes » ouvre respectivement Matériel électrique, la liste des obstacles du Toit et la page des réglages, et plus le bloc « Plan importé »
- ACAL1725 — Montrer les quinze contrôles de « Prêt à envoyer ? » sans défilement interne à 1440 × 900 (ACAL1306, reste). Trace : P8 DEFAUT.
  FAIRE : calepinage 1945, étape Documents : capture à 1440 × 900, mesure du défilement interne ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : les groupes Électrique et Résultats sont visibles ou repliés avec leur compte, sans liste à défilement de 561 px sur 1 249
- ACAL1971 — Sélectionner l'obstacle fautif à l'arrivée sur l'étape Toit et montrer le geste sur la ligne de « Prêt à envoyer ? ». Trace : P8 DEFAUT.
  FAIRE : calepinage à obstacle fautif : Documents puis « Régler ».
  VOIR : « Régler » sur un contrôle d'obstacle amène l'étape Toit avec l'obstacle fautif sélectionné et que la ligne dit le geste
- ACAL1983 — Faire dire « Compléter la fiche du module » au bouton du contrôle « Fiche incomplète ». Trace : P8 NON-JOUEE.
  FAIRE : un calepinage à fiche incomplète : Documents.
  VOIR : le contrôle « Fiche incomplète : … (Vmp) du module » de « Prêt à envoyer ? » porte un bouton « Compléter la fiche du module » qui ouvre la fiche, et non « Régler dans Électrique »

### R60 : Électrique — carte, chaînes colorées, infobulles, pastilles

Montages : Étape Électrique d'un calepinage affecté, 1440 × 900. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL729 [S2] — Faire dire à l'info-bulle d'un module son accès solaire annuel et sa chaîne, en plus des heures masquées.
  FAIRE : atelier ERP, mode disposition : survoler un module ombré puis un module dégagé.
  VOIR : le survol d'un module du pan actif affiche « accès solaire 82 % · chaîne 2 » quand l'affectation est servie, et rien d'inventé sinon
- ACAL1299 [S2] — Colorer les chaînes sur la carte de l'étape Électrique et y poser la pastille (Chaînes, Onduleur, Câble côté panneaux), la …. Trace : R7 PROUVEE, R23 PARTIELLE.
  FAIRE : la pastille lit « Chaînes 2 × 6 », l'onduleur du devis et la longueur de câble SERVIE (sinon ces deux champs sont omis), la barre propose « Raccorder automatiquement » (affecte les chaînes comme `AffectationChaines`) et « Modifier une chaîne », la légende nomme les …
  VOIR : ces trois éléments lisent l'affectation servie et qu'aucune longueur de câble ni position d'onduleur n'est inventée
- ACAL1536 — Dire pourquoi « Raccorder automatiquement » ne raccorde rien. Trace : P23 NON-JOUEE.
  FAIRE : calepinage 1969 neuf : capture 1440 × 900 de la phrase à côté de `Electrique.dc.html` ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : le clic sans module désigné affiche « Choisissez d'abord le module de ce toit » au lieu du silence
- ACAL1912 — Dire en tête des avertissements que des panneaux ne sont raccordés à aucun onduleur, à l'écran et au rapport. Trace : P6 NON-JOUEE.
  FAIRE : calepinage 2039 : Résultats (« Ce qui est déjà sûr ») et page 3 du rapport ; capture 1440 × 900.
  VOIR : 13 panneaux posés dont 4 sans onduleur servent « 4 panneaux ne sont raccordés à aucun onduleur : ils ne sont pas comptés… » en tête de `resultat.avertissements`, lue par l'écran Résultats et par la synthèse du rapport
- ACAL1944 — Poser les étiquettes « Chaîne n » et la pastille « Onduleur » sur la carte de l'étape Électrique.
  FAIRE : calepinage 1969 sur machine à GPU : capture 1440 × 900 à côté de `Electrique.dc.html`.
  VOIR : 4 panneaux en une chaîne, la carte réelle porte « Chaîne 1 » et la pastille « Onduleur » comme la maquette
- ACAL1947 — Faire lire à l'info-bulle d'un module la même clé de pan que la coloration par chaîne. Trace : P1 NON-JOUEE.
  FAIRE : API seulement — 0 écran : test de rendu de l'info-bulle (le survol réel est rejoué à la recette).
  VOIR : l'info-bulle d'un module d'un pan dont le libellé diffère de l'identifiant porte sa chaîne
- ACAL1981 — Cacher la légende « Ensoleillement de chaque panneau » tant que rien n'est teinté. Trace : P22 NON-JOUEE.
  FAIRE : 2030 : étape Panneaux ; capture.
  VOIR : les panneaux non teintés, la légende bleu → jaune n'est pas affichée
- ACAL1984 — Établir pourquoi les panneaux posés sont noirs sur la carte, et les teinter.
  FAIRE : capture de l'étape Panneaux du calepinage 2030 sur une machine avec carte graphique, à côté de `Panneaux.dc.html`.
  VOIR : sur un calepinage de 11 panneaux, chaque panneau porte la teinte de son ensoleillement (étape Panneaux) puis la couleur de sa chaîne (étape Électrique), comme les maquettes `Panneaux` et `Electrique`

### R61 : Gabarits de zone et réglages société

Montages : Écran /calepinage/reglages (écriture permise D-ACAL-182 : noter la valeur d'avant, remettre). Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL499 [S2] — Faire lire le dégagement d'un NOUVEAU type d'obstacle dans les réglages de la société, et dire « recul de base, aucun ….
  FAIRE : société avec 1,8 m saisi par l'API : lanterneau posé, ligne « réglage de votre société » et modules reculés de 1,8 m.
  VOIR : un lanterneau d'une société qui a saisi 1,8 m porte 1,8 m et le dit, et qu'une citerne sans réglage porte le recul de base nommé comme tel
- ACAL1349 [S2] — Fournir un calepinage d'exemple dont toutes les pertes sont renseignées et la simulation faite, pour voir l'état complet de ….
  FAIRE : sur la pile reconstruite, l'étape Résultats du calepinage d'exemple capturée à 1440 × 900 à côté de `docs/audits/l5-calepinage/maquettes/Resultats.dc.html` ; verdict d'un relecteur neuf ; clôt le « NON COMPARÉ » de ACAL1302-1304.
  VOIR : `manage.py semer_exemples_calepinage` crée un calepinage dont l'étape Résultats montre quatre tuiles, « Mois par mois » et « Du soleil au réseau » sans « Pour un résultat complet »
- ACAL716 [S3] — Ajouter au registre des réglages société, SANS valeur, trois clés d'ombrage — le seuil de retrait d'un module et les deux ….
  FAIRE : pile locale — ouvrir `/calepinage/reglages`, section simulation : les trois lignes apparaissent vides, la référence de Reonic est lisible sous chacune ; saisir 12 puis recharger.
  VOIR : `GET parametres/` les publie typées et que les Réglages simulation les affichent vides avec la référence de Reonic citée et jamais préremplie
- ACAL895 [S3] — Semer, de façon IDEMPOTENTE, trois MODÈLES de bibliothèque marqués « Exemple » (villa à toit incliné, toit plat C&I ….
  FAIRE : pile locale : dry-run puis `--apply`, ouvrir la bibliothèque (badge « Exemple »), créer un projet depuis un exemple pour un lead d'essai ; la production ne reçoit ces lignes que sur un geste de Reda (commande `--apply`, jamais au déploiement).
  VOIR : `semer_exemples_calepinage --apply` crée trois modèles la 1re fois et aucun la 2e, et qu'aucune liste ni KPI ne les compte
- ACAL1432 — Poser une zone depuis un gabarit réglementaire à sa place et à sa largeur.
  FAIRE : réglages : gabarit de bande nord ; atelier : poser, relever les sommets ; verdict d'un relecteur neuf.
  VOIR : « Poser une zone depuis ce gabarit » pose la bande de 1,2 m du côté nord du pan actif
- ACAL1433 — Ne plus juger un gabarit de zone comme un gabarit d'obstacle.
  FAIRE : réglages avec souche et bande, Expert : « Gabarit de votre société » ne cite plus la bande ; verdict d'un relecteur neuf.
  VOIR : « Gabarit de votre société » ne dit plus qu'une bande « n'est pas proposée : longueur_m et largeur_m »
- ACAL1548 — Reprise d'ACAL824 : la ligne « Vérifié le <date> » s'affiche sous chaque gabarit daté.
  FAIRE : calepinage 1998 : capture 1440 × 900 du gabarit ; à confirmer avec un gabarit AVEC fichier déposé ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : un gabarit sans fichier déposé mais daté du 19/10/2025 affiche sa date à côté du bandeau « Vérifié il y a plus de 365 jours »
- ACAL1968 — Donner au « Démarrage rapide » un résultat complet dès le premier jour.
  FAIRE : société neuve, Démarrage rapide, calepinage 1983 : « Pour un résultat complet » vide.
  VOIR : la décision prise, un calepinage d'une société neuve publie un résultat complet, chaque valeur étiquetée « supposé » à l'écran et au rapport

### R62 : Rapport d'étude PDF (1/2)

Montages : PDF d'un calepinage simulé, lu par `pdftotext` ; jamais `format=` ; aucun montant dans la trace. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL376 [S2] — Le rapport d'étude remis au client nomme la vraie base d'irradiance : « fichier météo déposé » et son fournisseur (ex. ….
  FAIRE : sur la pile locale, déposer un fichier Meteonorm, simuler, produire le rapport d'étude ⇒ la section météo dit « fichier météo déposé — Meteonorm (site.csv) ».
  VOIR : Le rapport d'étude remis au client nomme la vraie base d'irradiance : « fichier météo déposé » et son fournisseur (ex. Meteonorm) quand la simulation tourne sur un fichier, jamais « PVGIS »
- ACAL694 [S2] — Imprimer le tableau pluriannuel (année, production, facteur, garantie du fabricant) dans la section « Production » du …. Trace : R12 PROUVEE, R30 PARTIELLE, R32 NON-JOUEE, R36 PROUVEE.
  FAIRE : génération du rapport d'étude d'un calepinage simulé : la table apparaît sous les quantiles ; avec la dégradation retirée de la fiche, le motif la remplace.
  VOIR : `rapport-etude.pdf` porte le tableau d'après l'exemple du contrat et le motif quand il est omis
- ACAL832 [S3] — Ajouter au rapport d'étude interne la section « Consommation et hypothèses », omise quand aucune consommation n'est servie. Trace : P27 NON-JOUEE.
  FAIRE : onglet Documents : rapport d'étude PDF d'un calepinage simulé avec consommation, puis d'un autre sans.
  VOIR : `rapport-etude.pdf` imprime l'origine de la courbe, le total, les charges ajoutées avec leur méthode et le profil mensuel, et n'imprime rien sans consommation
- ACAL751 — Imprimer les limites connues et les étapes non comptées à l'annexe « Hypothèses » du rapport d'étude interne. Trace : P27 NON-JOUEE.
  FAIRE : rapport d'étude PDF d'un calepinage simulé : l'annexe contient la liste.
  VOIR : l'annexe d'un résultat servi contient la liste, dans la langue du rapport, et qu'un résultat sans `limites_connues` n'imprime que les étapes non comptées
- ACAL1626 — Remplir le tableau « Non calculé » du rapport d'étude avec les étapes omises (ACAL751, reste). Trace : P6 NON-JOUEE.
  FAIRE : rapport du calepinage 1983 relu (PyMuPDF).
  VOIR : le rapport du calepinage 1983 liste les 13 étapes non comptées avec leur motif lisible
- ACAL1635 — Remettre dans la page le diagramme et le schéma des pages 10-11 du rapport d'étude, avec le bon motif sous « Ombres proches …. Trace : P6 DEFAUT.
  FAIRE : pages 10-11 rendues en image et regardées.
  VOIR : aucune étiquette n'est coupée (« 6 380 kWh » entier), aucun texte ne sort de la page, et la ligne « Ombres proches — non calculé » porte le motif de l'ombrage proche
- ACAL1744 — Nommer les mois et l'origine de la courbe dans le rapport d'étude : « janvier … décembre » et « Origine de la courbe : …. Trace : P6 NON-JOUEE.
  FAIRE : calepinages 1976 et 2025 : rapport page 15 et section Consommation ; capture.
  VOIR : le tableau mensuel « Hors réseau » et la section Consommation ne portent plus 1…12 ni « layout »
- ACAL1928 — Nommer en mots, au rapport d'étude et dans l'onglet Pertes, les pertes et réglages non renseignés. Trace : P6 NON-JOUEE.
  FAIRE : calepinage 2039 : pages 3 et 12 du rapport, onglets Pertes et Production.
  VOIR : le rapport (p. 3 et 12) dit « Pertes non renseignées (poussière, première exposition, câbles côté continu…) » et que l'onglet Production nomme « Rapport panneaux / onduleur trop bas » au lieu de `electrique_societe.seuil_bas_dc_ac`

### R63 : Météo : fichier déposé, année type, horizon

Montages : Onglet Horizon / météo d'un calepinage d'essai ; fichier météo d'essai à toi. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL366 [S2] — Une pente ou un azimut écrits par l'onglet Pente ou par le panneau Relevé (`layout/section/`, `cle: 'zones'`) sont appliqués ….
  FAIRE : atelier `/calepinage/:id`, onglet Pente : enregistrer 35° sur un pan, « Enregistrer le calepinage », rouvrir ⇒ 35° affiché et relu (carte requise : `PUBLIC_MAPTILER_KEY` sur la pile locale).
  VOIR : Une pente ou un azimut écrits par l'onglet Pente ou par le panneau Relevé (`layout/section/`, `cle: 'zones'`) sont appliqués aux pans VIVANTS de l'atelier : l'« Enregistrer le calepinage » suivant garde 35°, jamais l'ancienne pente sans 409
- ACAL375 [S2] — Un fichier météo retiré reste retiré pour toujours : après « Retirer » puis la purge de la corbeille (30 j), la simulation ….
  FAIRE : `lire_piece_meteo` reste `None`, `GET meteo-fichier/` sert `null`, la simulation suivante repart sur PVGIS ; « Restaurer » depuis la corbeille AVANT la purge rend la pièce de nouveau retenue (ACAL148 inchangé) ; un remplacement (nouveau dépôt) retire l'ancien de la …
  VOIR : Un fichier météo retiré reste retiré pour toujours : après « Retirer » puis la purge de la corbeille (30 j), la simulation repart sur PVGIS et `GET meteo-fichier/` sert `null` — jamais le retour silencieux de l'ancien fichier
- ACAL367 [S3] — Un calepinage rouvert AVEC sa production enregistrée puis ombré (horizon, ombre tracée, matrice) enregistre la production ….
  FAIRE : rouvrir un calepinage enregistré, saisir un horizon dans l'onglet Horizon, « Enregistrer le calepinage », rouvrir ⇒ production enregistrée dératée (carte requise : `PUBLIC_MAPTILER_KEY`).
  VOIR : Un calepinage rouvert AVEC sa production enregistrée puis ombré (horizon, ombre tracée, matrice) enregistre la production DÉRATÉE : `reconcilierAvecDocumentRelu` ne réémet plus `result` ni `zones[i].result` relus quand l'horizon ou l'ombrage émis diffèrent du document relu
- ACAL764 [S3] — Afficher à l'import d'un fichier météo ses quatre lignes de qualité en mots simples, sans verdict. Trace : P27 NON-JOUEE.
  FAIRE : onglet Séries : déposer un fichier de démo, lire les quatre lignes sous le message.
  VOIR : l'écran rend les lignes de l'exemple du contrat et que « non calculé » dit son motif
- ACAL1715 — Brancher la transposition horizontal → plan sur la météo « année type ».
  FAIRE : société de démonstration, réglage « année type » : simulation du calepinage 2026 puis lecture de l'onglet Production ; remettre « pluriannuel » ensuite ; capture à 1440 × 900.
  VOIR : choisir « Année type (TMY) » dans les réglages de simulation donne un résultat et non un 409 sur toute simulation de la société
- ACAL1816 — Reproduire puis corriger : enregistrer un profil d'horizon ne remet pas l'en-tête à « Modifications non enregistrées ». Trace : P10 NON-JOUEE.
  FAIRE : WebKit iPhone 13, capture de l'en-tête après enregistrement.
  VOIR : juste après « Profil d'horizon enregistré », l'en-tête dit « Enregistré à hh:mm »
- ACAL1960 — Compter les heures écrêtées par an, pas sur toute la fenêtre météo. Trace : P13 DEFAUT.
  FAIRE : API seulement — 0 écran : calepinage 2041 en pluriannuel : `heures_ecretees` et `heures` hors réseau.
  VOIR : en météo pluriannuelle 2014-2023, `heures_ecretees` vaut le compte annuel moyen et non celui de 10 ans

### R64 : Schéma, raccordement et document unifilaire

Montages : Onglet Schéma et écran Raccordement d'un calepinage d'essai. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL1188 [S2] — Prouver dans l'écran « Raccordement » le sixième contrôle et le champ « Dispositif qui limite l'injection ». Trace : P36 NON-JOUEE.
  FAIRE : étape Électrique, section Raccordement d'un champ à micro-onduleurs : « Limitation de l'injection — À surveiller », puis « Conforme » après saisie du dispositif.
  VOIR : sur l'exemple micro-onduleurs + plafond 0 kW, l'écran montre « Limitation de l'injection — À surveiller », qu'une erreur du serveur s'affiche sous le champ dispositif, et que taper un dispositif puis enregistrer le passe à « Conforme »
- ACAL874 [S3] — Brancher le « ? » sur les grandeurs ÉLECTRIQUES affichées : élévation de tension, marge à la limite, puissance injectée …. Trace : R19 PROUVEE, R23 PARTIELLE, R24 PARTIELLE, R26 PROUVEE.
  FAIRE : étape Électrique, section Raccordement : le « ? » de l'élévation de tension donne la valeur servie.
  VOIR : chacune porte un « ? » dont la phrase cite la valeur servie
- ACAL879 [S3] — Dire en mots du métier les motifs serveur qui montrent un chemin de code, et un seul vocabulaire pour le statut « omis ». Trace : P36 DEFAUT.
  FAIRE : onglet Verdict électrique et Raccordement : aucun chemin de code, même mot pour « omis ».
  VOIR : une garde ne trouve plus `::`, `[]` ni `.py` dans les textes affichés de `electrique.py` et que les deux écrans disent la même chose
- ACAL962 [S3] — Dire sans clé technique pourquoi l'allée de circulation est refusée et transmettre le pays réglé de la société.
  FAIRE : société au pays « ma », allée sans largeur : aucune clé ni « ? » ; société sans pays : la phrase demande de le régler (rejoué par l'orchestrateur).
  VOIR : le refus d'un site sans pays dit « le pays du site n'est pas réglé » et qu'un site au pays réglé n'est plus refusé pour pays manquant
- ACAL1427 — Rendre lisible le croquis de principe de l'onglet Schéma.
  FAIRE : calepinage à fiche incomplète, onglet Schéma dans Avancé, clair et sombre ; capture à côté de `docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html` ; verdict d'un relecteur neuf.
  VOIR : les cinq libellés du croquis sont rendus à 12 px au moins, à la largeur du panneau latéral d'Avancé
- ACAL1509 — Reprise d'ACAL647 : « Les équiper » marque les modules sans défaire les chaînes. Trace : P4 NON-JOUEE.
  FAIRE : calepinage 2008 (document écrit par script : à confirmer sur un calepinage dessiné à la main) : `evaluer-electrique` avant/après le clic, `bloquants` identiques ; capture 1440 × 900 de la carte et du verdict ; écran expert sans maquette propre : langage v2 seul …
  VOIR : le clic laisse `bloquants = []` et que l'affectation écrite garde les 20 modules et leurs chaînes
- ACAL1551 — Reprise d'ACAL675 (schéma) : dessiner l'organe « Coupure d'urgence DC (arrêt rapide) » ajouté par la société.
  FAIRE : calepinage 1992 : capture 1440 × 900 du schéma avec le bloc ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : une réponse « oui » ajoute SOC1 au schéma servi et à sa planche
- ACAL1713 — Faire tenir le bandeau et la nomenclature du schéma unifilaire dans la planche, et remplir le cartouche. Trace : P7 NON-JOUEE.
  FAIRE : calepinage 1936 : onglet Schéma et PDF de la planche, capture à 1440 × 900 ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : la phrase « Côté alternatif non dessiné… » se lit entière sur trois lignes, que la nomenclature liste les équipements même sans norme, et que « Client » porte le nom du lead

### R65 : Rapport d'étude PDF (2/2), exports, plans

Montages : PDF / DXF / CSV / tableur d'un calepinage simulé ; lire le fichier téléchargé. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL754 [S2] — Ajouter l'export « Ombrage module par module » : une ligne par module (module, accès solaire annuel) avec l'en-tête de …. Trace : P27 NON-JOUEE.
  FAIRE : revue de données sans écran : calepinage de démo dont l'ombrage est calculé dans l'atelier, télécharger la 4e carte de l'onglet Séries et comparer trois lignes à la carte d'accès solaire.
  VOIR : `GET export-csv/?quoi=ombrage_modules` rend les valeurs du document et qu'un document sans accès par module est refusé en nommant `acces_modules`
- ACAL885 [S3] — Ajouter à l'export tableur une feuille « Vérification » qui écrit EN TEXTE les formules de la Voc à froid et du ratio DC/AC …. Trace : P39 DEFAUT.
  FAIRE : exporter le tableur d'un calepinage chaîné, refaire le calcul à la main et retrouver la Voc à froid de l'écran.
  VOIR : un ingénieur retrouve la Voc à froid de l'écran à 0,1 V
- ACAL1656 — Imprimer au rapport d'étude la provenance juste des postes. Trace : P6 DEFAUT.
  FAIRE : pages relues.
  VOIR : les postes saisis sur le calepinage s'impriment « saisie du calepinage », IAM et dispersion portent leur source lisible, et « core.calepinage.soleil (CALX146) » comme « Donnée manquante : electrique.chainage » disparaissent
- ACAL1702 — Reproduire puis corriger : la carte « Rapport d'étude » n'est offerte comme prête que si le PDF porte la production que …. Trace : P27 NON-JOUEE.
  FAIRE : rejeu sur la pile : calepinage 1952 (ou un calepinage frais) : « Relancer » puis Documents, télécharger le rapport, lire la page 3 ; capture à 1440 × 900 de la carte et de la page ; maquette : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html`.
  VOIR : une simulation relancée et affichée (22 290 kWh) ne laisse plus un rapport « Production non simulée » en téléchargement actif
- ACAL1721 — Mettre dans le plan DXF ce que sa carte promet : un numéro, un pan et une chaîne par panneau. Trace : P7 NON-JOUEE.
  FAIRE : calepinage 1946 : DXF relu (lecteur ezdxf ou script) : attributs d'un module ; capture de la carte à 1440 × 900.
  VOIR : le DXF du calepinage 1946 porte, pour chaque module, son numéro, son pan et sa chaîne
- ACAL1935 — Ne plus faire se chevaucher ni couper les cotes aux rives du plan de pose PDF. Trace : P7 DEFAUT.
  FAIRE : plan de pose des calepinages 1946 et 1948 relu en image.
  VOIR : sur la page d'un pan, « 0,00 m » et les lettres N / O ne se chevauchent pas, la cote est « 0,82 m » ne touche pas la lettre E et aucun texte ne sort de la page (x ≥ 0)
- ACAL2035 — @acceptation — rejouer en direct le rapport d'étude PDF à deux productions et « Réviser le devis » (ACAL1956, ACAL1755).
  FAIRE : PA2.8 et PA3 — dossier du lead 1742 : proposition + rapport d'étude côte à côte, puis « Réviser le devis » ; captures 1440 × 900 des écrans et pages du PDF lues.
  VOIR : l'enregistrement `docs/audits/acceptation/ACAL/<date>-<sha9>.md` couvre ACAL1956 et ACAL1755 avec le PDF généré et LU, le cas « productions égales ⇒ un seul chiffre » joué et le clic « Réviser le devis » fait

### R66 : Chaînes — affectation, optimiseurs, écrêtage, avertissements

Montages : Étape Électrique, Expert ; ombre saisie pour 711. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL636 [S3] — Appliquer un facteur de regroupement saisi par la société (valeur + source) au courant admissible d'un tronçon. Trace : R18 NON-JOUEE.
  FAIRE : pile locale — saisir le facteur, relire la section proposée d'un tronçon DC.
  VOIR : un facteur de 0,8 saisi avec source fait choisir une section plus grande que sans facteur
- ACAL642 [S3] — Ordonner l'affectation des modules aux chaînes selon un motif par pan (« le long de la rangée » ou « aller-retour en U ») au …. Trace : R7 NON-JOUEE.
  FAIRE : pile locale — pan de deux rangées, motif « aller-retour en U », ouvrir « Affectation des chaînes » : les modules d'une chaîne se suivent le long du U.
  VOIR : sur un pan 2 × 10, le motif en U met les modules 1 à 10 puis 20 à 11 dans la même chaîne et que le défaut reproduit l'ordre d'aujourd'hui
- ACAL711 [S3] — Servir, pour chaque chaîne touchée par l'ombre, ses deux bornes de perte, leur écart et ses modules ombrés, et garder les …. Trace : R14 NON-JOUEE, R30 NON-JOUEE, R31 PARTIELLE, R36 PROUVEE.
  FAIRE : pile locale — calepinage à deux pans avec accès solaire par module et `seuil_derivation_acces` saisi : simuler puis lire `GET …/resultat/` ; `cascade.etapes` (étape `mismatch_ombrage`) `.entree.chaines` porte les chaînes des deux pans (PA2.5).
  VOIR : `entree.chaines[]` de l'étape `mismatch_ombrage` porte `bornes`, `ecart_bornes_pct` et `modules_ombres`, et que la cascade de deux pans publie les chaînes des deux
- ACAL723 [S3] — Ajouter l'étape « optimiseur » qui applique le rendement publié sur la fiche de l'optimiseur aux SEULS modules équipés. Trace : R18 NON-JOUEE.
  FAIRE : pile locale — produit optimiseur désigné, deux modules marqués (ACAL725), simuler : l'étape `optimiseur` porte 0,x % et son entrée ; sans optimiseur : omise sans bruit dans « borne haute ».
  VOIR : 2 modules équipés sur 10 d'accès égaux avec un rendement de fiche de 99,0 % retirent 0,20 % de l'énergie du pan, et que sans optimiseur déclaré l'étape est omise sans compter parmi les pertes manquantes
- ACAL724 [S3] — Exempter de la contrainte de chaîne les SEULS modules équipés d'un optimiseur (ou micro-onduleur) au lieu de toute la chaîne. Trace : R18 NON-JOUEE, R25 NON-JOUEE, R26 PROUVEE.
  FAIRE : pile locale — deux modules marqués « optimiseur » dans l'affectation (ACAL725), simuler : la carte d'ACAL712 n'apparaît plus pour une chaîne dont le module ombré est équipé.
  VOIR : une chaîne de trois modules (1,0 ; 1,0 ; 0,5) dont le module à 0,5 est équipé ne perd plus rien, et qu'une chaîne partiellement équipée garde une perte entre les deux
- ACAL1251 [S3] — Avertir sous le champ, sans bloquer, quand une saisie électrique ou mesurée dépasse 10 fois l'attendu (puissance souscrite …. Trace : P4 NON-JOUEE.
  FAIRE : rejeu R3-13 : saisir 99 999 999 kVA ⇒ avertissement.
  VOIR : 99 999 999 kVA est signalé sous le champ
- ACAL1540 — Dire en phrases de métier, une fois chacune, les avertissements de « Modifier une chaîne », « Cheminement & câbles » et « …. Trace : P36 DEFAUT.
  FAIRE : calepinage 1969 : capture 1440 × 900 des trois écrans.
  VOIR : l'avertissement de norme n'apparaît qu'une fois et qu'aucune clé du code n'est lue
- ACAL1662 — Dire une seule fois l'avertissement « aucune norme électrique » du panneau Affectation. Trace : P4 DEFAUT.
  FAIRE : capture 1440 × 900.
  VOIR : le haut du panneau porte une phrase courte avec son lien, et que la grille des modules est visible sans défiler à 1440 × 900

### R67 : Panneaux — gestes de sélection, collage, annulation

Montages : Étape Panneaux, calepinage d'essai à plusieurs pans, Expert. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL515 [S3] — Monter « Pivoter le site » (angle saisi + bouton) dans le panneau de géométrie des pans. Trace : R3 DEFAUT.
  FAIRE : atelier ERP, tracé de deux pans : taper 90, cliquer « Pivoter le site », un Annuler rend l'état ; capture jointe.
  VOIR : l'atelier ERP pivote pans, obstacles et objets d'un seul geste qu'un seul Annuler défait
- ACAL553 [S3] — Copier la sélection libre (Ctrl+C) et la coller au curseur (Ctrl+V) dans le pan actif, y compris un autre pan, tout ou rien ….
  FAIRE : deux pans, placement libre : copier une rangée du pan A, activer B, Ctrl+V ; coller près d'une rive : refus nommé.
  VOIR : une rangée copiée du pan A se colle dans le pan B et qu'un collage qui sortirait du pan ne change rien
- ACAL554 [S3] — Ajouter « Appliquer ces réglages à… » sur la ligne d'un pan : le module, le type de toit, la pente et la face du pan source …. Trace : R3 NON-JOUEE.
  FAIRE : trois pans, A en 550 Wc : appliquer à B et C, vérifier le module et le compte, annuler.
  VOIR : appliquer le pan A (module 550 Wc) aux pans B et C les repave avec ce module et que l'annulation rend l'état d'avant
- ACAL551 [S4] — Peindre à la position visée la silhouette du panneau (ou du lot) glissé, rouge quand une contrainte dure l'interdit, ambre …. Trace : R3 NON-JOUEE.
  FAIRE : placement libre, glisser un panneau sur la cheminée : silhouette rouge puis rien au relâchement ; glisser près de la rive : ambre.
  VOIR : glisser un panneau libre sur un obstacle montre une silhouette rouge et la note, et qu'au relâchement la silhouette disparaît sans rien déplacer
- ACAL574 — Rendre un pan « existant » intouchable dans l'atelier : pivoter, redimensionner, changer de module, re-paver et « Déplacer …. Trace : R3 DEFAUT.
  FAIRE : poser des panneaux, marquer le pan « existant » (case « Pan existant » d'ACAL510), appuyer sur « Déplacer les panneaux » : bouton grisé, raison lisible, modules inchangés après un changement d'inclinaison.
  VOIR : un pan `existant: true` garde ses modules à l'identique après chacun de ces gestes
- ACAL1527 — Reprise d'ACAL554 : annuler « Appliquer ces réglages à… » rend l'état d'avant pour tous les pans.
  FAIRE : calepinage à 3 pans de la revue : report puis ↶ ; capture 1440 × 900 avant/après ; écran expert sans maquette propre : langage v2 (`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`).
  VOIR : ↶ ou Ctrl+Z après un report sur 2 pans rend les modules et le compte d'origine des zones 2 et 3
- ACAL1528 — Reprise d'ACAL553 : le collage réussi ne laisse qu'une seule note vraie.
  FAIRE : calepinage I de la revue : Ctrl+V ; capture 1440 × 900 de la note ; collage dans un AUTRE pan à rejouer (non prouvé par le relecteur) ; écran expert sans maquette propre : langage v2 (`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`).
  VOIR : Ctrl+V qui colle 2 panneaux dit « Collé — 2 panneaux » et plus « Collage refusé : il chevaucherait un autre panneau »
- ACAL1805 — Retirer la bande « Cible estimée… (non vendue) » de 52 px sous le bandeau : la cible se lit dans la pilule « Besoin d'après ….
  FAIRE : cas 1 : aucune bande sous le bandeau, la pilule lit « Besoin d'après la facture ≈ 2,84 kWc » ; cas 2 : la phrase du refus et « Ouvrir la fiche du lead » restent, une fois. Persistance : n/a — affichage. Emplacement : `frontend/src/pages/ventes/ToitureDesign.jsx` (bloc …
  VOIR : une cible estimée n'ouvre plus aucune bande et que la carte gagne 52 px

### R68 : Panneaux — pavage, retraits, cible, placement libre

Montages : Calepinage d'essai à plusieurs pans ; retraits société : écriture permise (D-ACAL-182), noter et remettre. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL577 — Faire lire `zones[].coupuresPavage` par le traducteur serveur : les bandes de coupure deviennent des zones INTERDITE du …. Trace : R4 NON-JOUEE.
  FAIRE : calculer le compte serveur d'un pan à coupure (`POST moteur/pose/` via le calepinage) : la phrase de règle cite la coupure et sa source.
  VOIR : les bandes du serveur et celles de l'atelier ont le même début et la même largeur, au centimètre, pour un pas imposé
- ACAL584 — Aligner les rangées d'un pan à gauche, au centre, à droite ou justifiées, par post-traitement du pavage (sans toucher ….
  FAIRE : pan à rangées plus courtes que le tronçon : choisir « Centre », voir le jeu égal aux deux bouts, Ctrl+Z.
  VOIR : « Centre » sur une rangée de 9 modules de 1,13 m dans un tronçon libre de 10,30 m laisse 0,065 m de chaque côté, à 1 cm près
- ACAL1503 — Reproduire puis corriger : un calepinage enregistré dont le pan est étroit et reçoit les retraits de la société se rouvre ….
  FAIRE : pile de revue : calepinages D (3 × 1,5) et G (2 × 1) rechargés ; capture 1440 × 900 du toit fermé et de la console sans erreur ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : le plat 3 × 1,5 m créé avec la table « rive 0,80 / égout 0,40 / faîtage 0,20 » se rouvre en toit fermé, sans erreur de console, avec le message « aucun panneau ne tient »
- ACAL1504 — Reproduire puis corriger : le pavage tient compte du retrait de chaque arête (ACAL562, reste).
  FAIRE : pile de revue : plat 3 × 1,5 avec la table société ; capture 1440 × 900 du pan vide et de sa phrase.
  VOIR : un plat 3 × 1,5 m aux quatre rives à 0,80 m ne pose plus de panneau de 2,38 × 1,30 m
- ACAL1529 — Reprise d'ACAL551 : la note du glissé et son résultat disent la même chose.
  FAIRE : calepinage 4 pans d'essai : glissé près de la rive ; captures du ghost et de la note ; écran expert sans maquette propre : langage v2 (`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`).
  VOIR : « sortirait du toit » n'est plus suivi de « Déplacé — 1 panneau » pour le même geste, et que la silhouette ambre apparaît quand seule une marge réglable est franchie
- ACAL1531 — Reprise d'ACAL568 : le contrôle de zone de serrage lit le module posé sur le pan, pas seulement celui du devis.
  FAIRE : calepinage sans devis, système à 300 mm : capture 1440 × 900 de l'alerte dans l'onglet Fixation ; le cas AVEC devis lié reste à rejouer.
  VOIR : un calepinage sans devis dont le pan porte le module Jinko 345-415 affiche l'alerte « Rail à 300 mm du bord, hors de la zone de serrage (345 à 415 mm) »
- ACAL1749 — Reproduire puis corriger : l'étape Panneaux ne dit plus « Puissance 0,00 kWc » pour une pose de 148 panneaux sans module …. Trace : P1 DEFAUT.
  FAIRE : document d'exemple : étape Panneaux et liste, capture à 1440 × 900.
  VOIR : la puissance affichée est celle du module par défaut ou « module à choisir »
- ACAL2032 — Établir si une pose en placement libre tient après un changement de toit, de module ou d'obstacle, et corriger le défaut lu. Trace : P2 NON-JOUEE.
  FAIRE : calepinage vierge de 12 × 8 m, 6 panneaux libres, changer le module puis déplacer un obstacle ; capture 1440 × 900 avant / après.
  VOIR : après chacun des trois changements, les panneaux libres restent à leur place ou sont dits déplacés, jamais laissés hors du toit en silence

### R69 : Fixation, ombrière, plan de pose

Montages : Onglet Fixation et plan de pose d'une ombrière / toit plat ; décision D-ACAL-84 répondue pour 1671. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL579 — Dessiner les triangles de pied du châssis de toit plat à la portée saisie (`zones[].porteeEntrePieds`) au lieu d'un triangle …. Trace : R4 NON-JOUEE.
  FAIRE : vue 3D d'un toit plat de 12 modules contigus : 13 triangles ; saisir 2,4 m et une source : 7 ; rouvrir le dossier : 7 ; vider le champ : 13 ; la vue publique du devis (visionneuse client) montre toujours 13.
  VOIR : 12 modules contigus au pas de 1,15 m avec une portée de 2,4 m dessinent 7 triangles au lieu de 13
- ACAL1518 — Contenir l'onglet Fixation dans sa colonne et écrire les quantités à la française. Trace : P1 NON-JOUEE.
  FAIRE : calepinage 1959 : capture 1440 × 900 de l'onglet Fixation à côté de la capture `s16-A-fixation-recharge.png` ; écran expert sans maquette propre : langage v2 seul (`docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`).
  VOIR : la liste du système et « Télécharger le classeur » ne sortent plus de la colonne et que la quantité s'écrit « 13,24 m »
- ACAL1534 — Reprise d'ACAL565 : la carte « Plan de lestage / PDF » de l'Expert propose « Aperçu » comme la maquette. Trace : P16 NON-JOUEE.
  FAIRE : calepinage 1970 : capture 1440 × 900 de la carte ; la zone Coin reste à rejouer (définition par réglage société) ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : la carte porte « Aperçu » et « Télécharger » et que la mention de source se lit en une phrase
- ACAL1671 — Faire correspondre la pose du document à une ligne de `thermique_par_pose`.
  FAIRE : calepinage 1983 : « Pour un résultat complet » sans la chaleur.
  VOIR : la décision prise, un toit affleurant avec le profil de départ appliqué publie une perte thermique calculée avec la ligne retenue, annoncée « par défaut — à confirmer »
- ACAL1717 — Replier le titre, la consigne de la société et la source des pieds du plan de pose dans leur bandeau. Trace : P7 NON-JOUEE.
  FAIRE : plans de pose 1948 et 1979 : mesure PyMuPDF des x1 de chaque ligne ; capture de la feuille.
  VOIR : « Plan de pose — F2-DOCS-a Villa Essaouira 2 pans » se lit entier et que « …sous tension dès c » devient la consigne complète sur plusieurs lignes
- ACAL1718 — Lisibles et posés sur leur symbole : les repères de poteaux P1…P12 du plan de pose d'une ombrière. Trace : P7 DEFAUT.
  FAIRE : calepinage 1979, plan de pose page du pan d'ombrière : capture à 1440 × 900 du PDF rendu.
  VOIR : chaque repère est imprimé à 9 pt au moins, à côté d'un symbole de poteau, sans que le trait du contour le traverse
- ACAL2048 — Compter dans le résumé de la feuille « Avancé » tout le calepinage, comme la barre. Trace : P2 NON-JOUEE.
  FAIRE : sur la pile de revue, calepinage toit + sol + ombrière, feuille « Avancé » : le résumé et la barre disent le même compte.
  VOIR : le résumé et la barre d'enregistrement affichent le même nombre de panneaux et la même puissance sur un calepinage toit + sol + ombrière

### R70 : Pompage

Montages : Onglet Pompage d'un calepinage d'essai ; PDF via rapport pour 831. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL807 [S3] — Afficher dans l'onglet Pompage la carte « Réservoir jour par jour », les saisies du niveau d'eau et les alertes sous le …. Trace : R38 PARTIELLE.
  FAIRE : onglet Pompage d'un calepinage agricole — réservoir 30 m³, besoin, niveaux d'été et d'hiver : relever les trois lignes.
  VOIR : la carte se lit sur l'exemple du contrat, que chaque alerte apparaît sous son champ en mots simples et que sans réservoir la carte dit pourquoi elle est absente
- ACAL815 [S3] — Afficher dans l'onglet Pompage deux cartes côte à côte « Pompage direct » et « Avec le réservoir » : débit de conception …. Trace : P14 NON-JOUEE.
  FAIRE : onglet Pompage — réservoir 30 m³, besoin, 2 h de demande : deux cartes aux débits différents.
  VOIR : l'exemple du contrat affiche 6,0 m³/h contre 2,4 m³/h et que, sans heures de demande saisies, la carte « direct » dit quel champ remplir
- ACAL820 [S3] — Contrôler l'appoint réseau ou groupe sur l'écran Pompage : choix « Appoint » et ligne de verdict. Trace : P14 NON-JOUEE.
  FAIRE : onglet Pompage — appoint réseau, 11 modules : ligne rouge.
  VOIR : 11 modules en série avec 400 V publiés rendent « le champ ne passe pas au-dessus du bus » et que sans valeur de fiche la ligne nomme la fiche à compléter
- ACAL821 [S3] — Contrôler plusieurs pompes sur un même variateur dans l'écran Pompage : liste de pompes (nom, kW de plaque), choix « ….
  FAIRE : onglet Pompage — ajouter quatre pompes de 1,1 kW, lire la ligne dans les deux modes.
  VOIR : 4 pompes de 1,1 kW sur le variateur de 5,5 kW retenu sont conformes à tour de rôle et à 4,4 kW ensemble, et 6 pompes ensemble « dépassent »
- ACAL831 [S3] — Enregistrer le dernier dimensionnement de pompage rendu, pour que le rapport d'étude puisse l'imprimer. Trace : R14 PROUVEE, R30 PROUVEE.
  FAIRE : API : POST du dimensionnement d'essai, puis lecture du résultat stocké.
  VOIR : un POST `pompage/` complet laisse `pompage_dernier` dans le résultat stocké et répond `enregistre: true`, sans rien écrire sur un calepinage verrouillé
- ACAL1268 [S3] — Ne plus montrer d'économies ni de kWh de réseau dans l'atelier d'un lead de pompage, et borner sa pose au champ du devis …. Trace : P14 NON-JOUEE.
  FAIRE : rejeu R5 : calepinage 80 du lead 156.
  VOIR : l'atelier du lead 156 ne dit plus « Économies… plafonnée à la facture » ni « 130 445 kWh/an »

### R71 : Maquettes — spec permanente, base visuelle, retouches d'étape

Montages : Capture à côté de la maquette v2, 1440 × 900. Écritures permises seulement si la ligne le dit (D-ACAL-182 : noter, remettre, redire).

- ACAL384 [S3] — Poser la base visuelle du module Calepinage (liste, atelier — rail et étape toit, onglets Production et Documents), clair et ….
  FAIRE : `npx playwright test calepinage-visuel.spec.js --update-snapshots` sur la pile locale, images relues par l'orchestrateur à ACAL490.
  VOIR : chaque écran a sa capture de référence et que la spec saute avec une raison nommée là où la carte n'est pas servie
- ACAL385 [S3] — Mesurer l'atelier par une spec rejouable : contrôles visibles au premier écran, tailles de texte distinctes, cibles tactiles ….
  FAIRE : `CAL_MESURES_ECRIRE=1 npx playwright test calepinage-mesures-ecran.spec.js` sur la pile locale, base relue par l'orchestrateur (avant ACAL392, après ACAL490).
  VOIR : la spec écrit un JSON de base committé et échoue dès qu'une mesure dépasse cette base
- ACAL1407 — Reproduire puis corriger la perte d'ombrage annuelle affichée (−72 % figés). Trace : P18 NON-JOUEE.
  FAIRE : calepinage 1931 : tracer une ombre de 30 m, l'effacer, poser le poteau : relever la note, la ligne « Année 1 » et l'estimation d'Avancé ; les trois concordent ; verdict d'un relecteur neuf.
  VOIR : une fois l'ombre de 30 m effacée, la note et l'estimation d'Avancé suivent les objets présents (quelques pour cent)
- ACAL1549 — Reprise d'ACAL974 : la proposition de températures du site s'affiche quand le serveur la publie avec un NOCT de fiche. Trace : P23 NON-JOUEE.
  FAIRE : calepinage 1992 : capture 1440 × 900 de la ligne ; maquette v2 : `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` ; langage : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`.
  VOIR : « Proposée — à confirmer » et « Utiliser ces températures » apparaissent pour la source « TMY + NOCT fiche »
- ACAL1806 — Faire comparer la spec permanente des maquettes à la v2 (quatorze écrans, Présentation comprise) et produire pour chacun la ….
  FAIRE : rejeu de la spec sur la pile locale : les 14 planches `test-results/maquettes/*-trio.png` regardées par l'orchestrateur.
  VOIR : `calepinage-maquettes.spec.js` rend 14 planches à la taille native et que ses libellés attendus sont ceux de la v2
- ACAL1985 — N'avoir qu'un bouton doré, le v2, sur Documents, Démarrage rapide et le relevé de visite. Trace : P8 NON-JOUEE.
  FAIRE : Documents, Démarrage rapide et relevé à côté de leurs maquettes.
  VOIR : « Générer le devis » (là où il est l'action de l'étape), « Remplir… » et « Terminer le relevé » lisent les jetons du bouton d'étape (fond d'action, rayon 14, 52 px, 700, ombre dorée) et qu'en Expert « Générer le devis » reste un bouton à filet

---

## Hors missions (ne se rejouent pas sur la pile de revue)

Chaque ligne dit la raison. Rien de ce qui suit n'est confié à un relecteur de la pile, sauf indication « corriger d'abord ».

### Appareil réel ou WebKit (2)

- ACAL521 — Jouer le relevé de l'horizon au téléphone sous WebKit avec des capteurs simulés dans …. Raison : la spec WebKit est la preuve ; l'essai sur un vrai iPhone (boussole réelle) reste à faire avec le fondateur (preuve due, plan ACAL521). Preuve due au plan.
- ACAL1313 — Créer l'écran « Relevé de visite » du téléphone (photos « N sur 6 », mesures, pente mesurée, boussole, note hors ligne, « …. Raison : « Relevé de visite » : photos, boussole et pente mesurée demandent un vrai téléphone (liste « hors pile » de preuves-dues-lots-precedents.md, vrai iPhone). Preuve due au plan.

### Production (2)

- ACAL1252 — Lister en lecture seule les rapports d'étude et diagrammes déjà remis en mode pluriannuel, avec leurs énergies × N, et …. Raison : lecture seule en production par l'orchestrateur (« geste de lecture en prod ») ; pas de rejeu sur la pile. Preuve due au plan.
- ACAL1751 — Refuser `semer_exemples_calepinage --apply` en production sans confirmation explicite. Raison : commande serveur `semer_exemples_calepinage --apply` : jamais lancée sur la production ; le refus sans confirmation se prouve par un test nommé (D-ACAL-183). Preuve due au plan.

### Sans écran : revue de données, garde, mesure, commande serveur (preuve par test nommé, D-ACAL-183, ou par l'orchestrateur) (8)

- ACAL404 — Compiler le profil de départ (données) : chaque valeur de `data/profil_depart.json` vient d'une page PUBLIÉE relue par la …. Raison : seconde lane indépendante relit 100 % des URL du profil de départ ; aucun geste d'écran. Preuve due au plan.
- ACAL701 — Compiler `plages_usuelles` (données) : pour chaque étape de la cascade, la bande de perte imprimée par une page PUBLIÉE …. Raison : seconde lane relit 100 % des URL des plages usuelles ; aucun geste d'écran. Preuve due au plan.
- ACAL890 — Mesurer UNE fois la fluidité de l'atelier à trois tailles (2 000, 5 000, 10 000 modules) et committer la limite mesurée. Raison : mesure de fluidité à 2 000 / 5 000 / 10 000 modules, fichier committé avec sa date : une mesure, pas un parcours de revue. Preuve due au plan.
- ACAL1280 — Poser d'abord, seules, les pièces d'interface partagées de la coque (tuile de choix, pastille, carte d'étape, bascule à …. Raison : pièces d'interface sans écran propre, jugées à travers les écrans qui les emploient (la preuve est celle des missions d'étape). Preuve due au plan.
- ACAL1315 — Faire de la comparaison aux maquettes un contrôle permanent : une spec qui rend chacune des 13 maquettes en `file://` et …. Raison : spec de comparaison aux maquettes rejouée par l'orchestrateur, verdict par paire : c'est la mission des planches (R48 et R71) qui la sert ; la tâche elle-même est une garde. Preuve due au plan.
- ACAL2018 — Offrir au moteur une façade de la pose du calepinage. Raison : `pose_pour_moteur.simuler_pose` en `manage.py shell` : pas de geste d'écran ; test nommé D-ACAL-183 (à citer par le constructeur). Preuve due au plan ; trace : P13 NON-JOUEE.
- ACAL2026 — Faire simuler à `apps/calepinage` un plan par défaut sans calepinage. Raison : `simuler_plan_par_defaut` en `manage.py shell`, comparaison à une pose à plat : test nommé D-ACAL-183. Preuve due au plan ; trace : P13 NON-JOUEE.
- ACAL2044 — Établir pourquoi un processus qui simule plusieurs poses à la suite grossit en mémoire, et le borner. Raison : liste `--ecarts-sans-toit --limite 60` en un processus, conteneur à 1 500 Mo : mesure serveur, pas d'écran. Preuve due au plan ; trace : SANS-ECRAN-1 PARTIELLE.

### Clauses hors pile dans une tâche rejouée par ailleurs (3)

- ACAL1340 (mission R56) — clause « capture du site public : rouge → vert » : site public, hors pile (à faire par l'orchestrateur) ; le reste (rampe bleu → or de l'onglet Horizon en Expert) est rejoué dans la mission.
- ACAL1421 (mission R43) — clause « jeton Mapbox réel » : due à l'orchestrateur (clé absente de la pile) ; le filtrage par pays et la ligne « Image : » se rejouent sur la pile.
- ACAL840 (mission R56) — clause « OCR réel » : sans clé la pile n'offre aucun bouton (premier geste), l'OCR est simulé (« avec OCR simulé ») ; pas de lecture réelle de facture.

### Niveau 15

ACAL927, 999, 1195, 1000, 1201, 1203, 1033, 973 figurent dans la liste « hors pile » de `preuves-dues-lots-precedents.md` (niveau 15). Vérifié par grep : aucune ne porte de ligne `- […] ACAL<n> —` dans `PLAN_AUDIT_CALEPINAGE.md` (seulement des mentions dans des notes) : elles ne sont pas des tâches du plan et ne sont pas inventoriées.

### Gestes connus des rapports lot20-d/e/f (7)

- ACAL578 — Ajouter à la nomenclature de fixation les bases `tables` (champ au sol, ombrière), `poteaux` (ombrière à entraxe et section …. Statut GESTE. Geste : verification-preuves-lot20-d : surface au sol de N tables à 4 pieds par table ; portée retirée sur un pan qui porte des modules ⇒ refus qui nomme la portée ; ombrière avec entraxe et section ⇒ poteaux comptés ; portée ≥ 2 × le pas, ou test nommé pour le cas littéral. À rejouer une fois le correctif servi (pile rebâtie sur main).
- ACAL495 — Ajouter à la même section les « gabarits de ZONE » de la société (bande coupe-feu, servitude). Statut GESTE. Geste : lot20 : PUT `zones_types` sur Réglages avec sauvegarde puis restauration ; reste jamais vu : une entrée de genre `polygone` affichée en lecture seule (« contour tracé dans l'atelier »), supprimable ; capture à joindre.
- ACAL834 — Ajouter au rapport d'étude interne la section « Pompage » lue sur le dernier dimensionnement enregistré (HMT et composantes …. Statut GESTE. Geste : lot20-e : rendre `rapport-etude.pdf` APRÈS `POST pompage/` (avec `kwc`) ; la section Pompage doit imprimer entrées, HMT, pompe, variateur et 12 volumes tels que servis.
- ACAL569 — Ajouter aux règles de quantité de fixation les bases « rangées en portrait », « rangées en paysage », « modules en portrait …. Statut GESTE. Geste : lot20 : défaut produit confirmé à corriger d'abord ; puis rejouer 569_4 (deux pans comptés ensemble d'orientations différentes, bases `modules_*`, ancien document ⇒ refus qui nomme le pan).
- ACAL562 — Poser d'office, à la fermeture d'un pan, le retrait de la table société sur chaque arête typée sans retrait saisi, marqué « …. Statut GESTE. Geste : lot20 : défaut produit confirmé (`apps/web/src/scripts/roofPro11/edgesUi.ts::setEdgeType` avec `edges.ts::deduceEdgeDetails`) ; sur un pan en pente le « fini quand » ne s'atteint pas à l'écran : corriger d'abord, puis rejouer R17.
- ACAL811 — Afficher dans l'onglet Pompage une ligne de verdict « N modules en série : Voc à froid X V, le variateur accepte A à B …. Statut absent du jeu extrait. Geste : déjà [x] au plan (vérifié) ; reste du lot 20-f : onglet Pompage avec le besoin saisi ET un variateur retenu pour voir la ligne rouge (API 15 modules max contre 21 à l'écran) ; sans variateur le motif est « aucun variateur retenu ».
- ACAL712 — Afficher, dans l'étape Électrique, une carte « chaîne touchée par l'ombre » par chaîne dont les deux bornes diffèrent, avec …. Statut GESTE. Geste : lot20-f : même prérequis que 711 (une chaîne touchée par l'ombre) ; puis lire la carte, les parades sans chiffre et « Modifier une chaîne » ; défaut vu : en SC la carte propose un optimiseur alors que `modules_ombres` est vide ; section « Verdict » du mode guidé absente (défaut ou clause à spécifier).

### Défaut tracé, aucun commit ultérieur ne nomme la tâche : corriger d'abord (33)

Détection par date de trace contre sujets de commit : approximative. Un rejeu n'a de sens qu'après le correctif ; à confirmer par le constructeur.

- ACAL441 — Une légende graphique de la carte d'accès solaire (rampe rouge → jaune → vert aux extrémités nommées) s'affiche sous la …. défaut R2, correctif aucun commit nommé ; trace : R2 DEFAUT.
- ACAL496 — Remplacer le soleil de prise de vue SUPPOSÉ (jour 80, 10 h 30) par une date et une heure solaire SAISIES. défaut R1, correctif aucun commit nommé ; trace : R1 DEFAUT.
- ACAL501 — Ajouter le genre « ligne » (haie, mur) tracée en polyligne avec hauteur et épaisseur saisies. défaut R2, correctif aucun commit nommé ; trace : R2 DEFAUT.
- ACAL506 — Reconnaître des coordonnées ou un lien de carte collés dans le champ d'adresse et centrer la carte dessus sans appeler le …. défaut R1, correctif aucun commit nommé ; trace : R1 DEFAUT.
- ACAL552 — Afficher, sous les puces Portrait / Paysage d'un toit plat ombré, les deux poses chiffrées (panneaux posés, accès solaire …. défaut R4, correctif aucun commit nommé ; trace : R4 DEFAUT.
- ACAL588 — Servir par un sélecteur le plan de pose (SVG) du calepinage retenu d'un devis, avec son empreinte et sans montant. défaut R15, correctif aucun commit nommé ; trace : R15 DEFAUT.
- ACAL590 — Ajouter au plan de pose une feuille A4 par pan : modules teintés par chaîne, numéro de chaque module et flèche du sens de …. défaut R12, correctif aucun commit nommé ; trace : R12 DEFAUT.
- ACAL719 — Afficher l'heure LÉGALE à côté de l'heure solaire sur le curseur d'heure de la barre du soleil et sur le repère « soleil de …. défaut P48, correctif aucun commit nommé ; trace : P48 DEFAUT.
- ACAL756 — Ajouter au rapport d'étude interne la section « Synthèse », une page de chiffres clés lus dans le résultat servi, placée …. défaut P27, correctif aucun commit nommé ; trace : P27 DEFAUT.
- ACAL790 — Refuser à l'enregistrement un seuil de protection hors réseau mal formé en nommant `hors_reseau.seuils.<seuil>`. défaut P44, correctif aucun commit nommé ; trace : P44 DEFAUT.
- ACAL800 — Admettre à l'enregistrement un groupe électrogène d'appoint pour un site hors réseau (`hors_reseau.groupe` : puissance, SOC …. défaut P44, correctif aucun commit nommé ; trace : P44 DEFAUT.
- ACAL828 — Admettre jusqu'à trois plages horaires de plafond d'injection et les appliquer heure par heure. défaut P13, correctif aucun commit nommé ; trace : P13 DEFAUT.
- ACAL864 — Dire avant le devis quel pan reste vide. défaut P47, correctif aucun commit nommé ; trace : P47 DEFAUT.
- ACAL995 — Montrer dans l'onglet Production du calepinage, sous le résultat de la simulation, la ligne « Le devis annonce : N kWh/an — …. défaut P45, correctif aucun commit nommé ; trace : P45 DEFAUT.
- ACAL1285 — Poser le cadre du panneau d'étape (« Étape N sur 5 », titre, corps, bouton or en pied) et déclarer l'écran de chacune des …. défaut P38, correctif aucun commit nommé ; trace : P38 DEFAUT.
- ACAL1298 — Assembler l'écran de l'étape « Panneaux » (menu du panneau, deux cartes, sens de pose, alerte d'ombre) et remplacer « Fiches …. défaut R20, correctif aucun commit nommé ; trace : R7 NON-JOUEE, R20 DEFAUT.
- ACAL1300 — Assembler l'écran de l'étape « Électrique » (carte de l'onduleur, « Comparer avec N autres onduleurs », « Prêt à envoyer ? » …. défaut R20, correctif aucun commit nommé ; trace : R7 NON-JOUEE, R20 DEFAUT.
- ACAL1304 — Assembler l'écran « Résultats » plein largeur (sans carte ni panneau droit) avec la note sur les valeurs publiées, la ligne …. défaut P45, correctif aucun commit nommé ; trace : P45 DEFAUT.
- ACAL1322 — Faire composer « le dossier technique » dans le budget des 120 s du serveur en réutilisant le rapport d'étude à jour déjà …. défaut P39, correctif aucun commit nommé ; trace : P39 DEFAUT.
- ACAL1336 — Dessiner l'aperçu du toit sur la carte de la liste à partir de `apercu_toit`, avec « Aucun aperçu » quand il est absent. défaut P35, correctif aucun commit nommé ; trace : P35 DEFAUT.
- ACAL1423 — Remettre l'épingle du lead sur la carte après « Effacer ». défaut P19, correctif aucun commit nommé ; trace : P19 DEFAUT.
- ACAL1648 — Écrire la longueur de dossier par défaut en langage de métier. défaut P4, correctif aucun commit nommé ; trace : P4 DEFAUT.
- ACAL1729 — Ouvrir le « ? » de la touche Entrée comme de la touche Espace (ACAL872, reste). défaut P8, correctif aucun commit nommé ; trace : P8 DEFAUT.
- ACAL1802 — Mettre le bleu nuit sur tout état actif et l'or sur la SEULE action suivante, avec un seul style « choisi » et un seul rayon …. défaut P17, correctif aucun commit nommé ; trace : P17 DEFAUT.
- ACAL1803 — Donner au panneau d'étape la tête et le pied v2 : cinq traits de progression, « Étape n sur 5 » 12 px, titre Archivo 24 px …. défaut P17, correctif aucun commit nommé ; trace : P17 DEFAUT.
- ACAL1804 — Dessiner les pièces posées sur la carte au langage v2 : barre d'outils 56 px rayon 18 à boutons 44, pile zoom + boussole …. défaut P17, correctif aucun commit nommé ; trace : P17 DEFAUT.
- ACAL1827 — Mettre l'écran « Atelier — Toit (clair) » à sa maquette v2. défaut P3, correctif aucun commit nommé ; trace : P3 DEFAUT.
- ACAL1834 — Mettre l'écran « Atelier — Documents » à sa maquette v2. défaut P8, correctif aucun commit nommé ; trace : P8 DEFAUT.
- ACAL1900 — Rejouer la pose enregistrée à l'ouverture, quelle que soit la cible. défaut P21, correctif aucun commit nommé ; trace : P21 DEFAUT.
- ACAL1941 — Mettre Archivo en tête de la pile de polices du titre et des boutons de la coque. défaut P17, correctif aucun commit nommé ; trace : P17 DEFAUT.
- ACAL1956 — Ne jamais laisser vide l'étape Résultats d'un calepinage lié à un devis envoyé. défaut P24, correctif aucun commit nommé ; trace : P24 DEFAUT.
- ACAL1986 — Faire dire à la barre de progression du panneau d'étape l'étape COURANTE. défaut P17, correctif aucun commit nommé ; trace : P17 DEFAUT.
- ACAL2030 — Habiller l'éditeur du mode Expert comme le Guidé. défaut P3, correctif aucun commit nommé ; trace : P3 DEFAUT.

### Trace PERIMEE (4) : tâche à réécrire ou clôturer, pas à rejouer

- ACAL1312 — Adapter la coque à la tablette (1180 × 820) : rail réduit aux icônes et panneau d'étape en tiroir bas avec poignée, titre + …. Trace : P33 PERIMEE.
- ACAL1952 — Faire venir du devis, sans saisie, l'onduleur, leur nombre et la longueur de chaîne de l'entrée électrique, avec la …. Trace : P24 PERIMEE.
- ACAL1733 — Faire dire quelque chose à « En savoir plus » du bandeau de cible et expliquer « (non vendue) ». Trace : P15 PERIMEE.
- ACAL1908 — Retirer le défilement résiduel de 11 px de la page « Démarrage rapide ». Trace : P28 PERIMEE.

### Déjà une trace PROUVEE, en attente d'un vérificateur pour cocher (132)

Pas de mission : le vérificateur juge la trace existante (sauf si un rapport de lot 19 ou plus l'a jugée non cochable : ces tâches sont alors dans une mission). Liste id (trace) :

ACAL432 (R6 PROUVEE, R20 PROUVEE); ACAL434 (R2 PROUVEE); ACAL437 (R6 PROUVEE); ACAL470 (R4 PROUVEE); ACAL497 (R1 PROUVEE); ACAL498 (R1 PROUVEE); ACAL533 (R1 PROUVEE); ACAL546 (R4 PROUVEE); ACAL549 (R5 PROUVEE); ACAL591 (R12 PROUVEE); ACAL664 (R18 PROUVEE); ACAL678 (R18 PROUVEE); ACAL696 (R11 PROUVEE); ACAL698 (R38 PROUVEE); ACAL700 (R11 PROUVEE); ACAL709 (R11 PROUVEE); ACAL717 (R2 PROUVEE); ACAL731 (SANS-ECRAN-1 PROUVEE); ACAL744 (SANS-ECRAN-1 PROUVEE); ACAL780 (P46 PROUVEE); ACAL781 (P46 PROUVEE); ACAL788 (P41 PROUVEE); ACAL792 (P41 PROUVEE); ACAL851 (P46 PROUVEE); ACAL853 (P46 PROUVEE); ACAL858 (R10 PROUVEE); ACAL863 (P37 PROUVEE); ACAL873 (P45 PROUVEE); ACAL875 (P41 PROUVEE); ACAL876 (P45 PROUVEE); ACAL877 (R38 PROUVEE); ACAL891 (P47 PROUVEE); ACAL893 (P48 PROUVEE); ACAL922 (P42 PROUVEE); ACAL938 (P47 PROUVEE); ACAL967 (P35 PROUVEE); ACAL968 (P42 PROUVEE); ACAL970 (P41 PROUVEE); ACAL979 (R38 PROUVEE); ACAL980 (P45 PROUVEE); ACAL981 (P37 PROUVEE); ACAL987 (P29 PROUVEE, RJd PROUVEE); ACAL993 (P45 PROUVEE); ACAL1006 (P42 PROUVEE); ACAL1008 (P42 PROUVEE); ACAL1028 (P39 PROUVEE); ACAL1032 (P37 PROUVEE); ACAL1247 (P35 PROUVEE); ACAL1253 (L9 PROUVEE); ACAL1281 (P38 PROUVEE); ACAL1282 (P38 PROUVEE); ACAL1283 (P38 PROUVEE); ACAL1284 (P38 PROUVEE); ACAL1290 (P37 PROUVEE); ACAL1291 (P37 PROUVEE); ACAL1295 (R7 PROUVEE, R20 PROUVEE); ACAL1297 (R7 PROUVEE); ACAL1301 (P39 PROUVEE); ACAL1303 (P45 PROUVEE); ACAL1306 (P34 PROUVEE); ACAL1307 (P34 PROUVEE); ACAL1309 (P40 PROUVEE); ACAL1310 (P35 PROUVEE); ACAL1319 (P10 PROUVEE); ACAL1328 (P37 PROUVEE); ACAL1332 (P5 PROUVEE); ACAL1337 (P39 PROUVEE); ACAL1343 (P35 PROUVEE); ACAL1348 (P33 PROUVEE); ACAL1404 (P43 PROUVEE); ACAL1405 (P43 PROUVEE); ACAL1406 (P43 PROUVEE); ACAL1409 (P38 PROUVEE); ACAL1410 (P19 PROUVEE); ACAL1411 (P20 PROUVEE); ACAL1415 (P2 PROUVEE); ACAL1417 (P25 NON-JOUEE, RJc PROUVEE); ACAL1420 (P19 PROUVEE); ACAL1422 (P19 PROUVEE); ACAL1424 (P35 PROUVEE); ACAL1425 (P2 PROUVEE); ACAL1430 (P43 PROUVEE); ACAL1434 (P15 PROUVEE); ACAL1438 (P18 PROUVEE); ACAL1441 (P18 PROUVEE, RJd PROUVEE); ACAL1442 (P20 PROUVEE); ACAL1444 (P18 PROUVEE, RJd PROUVEE); ACAL1446 (P3 PROUVEE); ACAL1447 (P16 PROUVEE); ACAL1501 (P22 PROUVEE); ACAL1505 (P21 PROUVEE); ACAL1512 (P23 PROUVEE); ACAL1515 (P22 PROUVEE); ACAL1516 (P36 PROUVEE); ACAL1520 (P21 PROUVEE); ACAL1523 (P2 PROUVEE); ACAL1525 (P21 PROUVEE); ACAL1526 (P22 PROUVEE); ACAL1530 (P22 PROUVEE); ACAL1533 (P22 PROUVEE); ACAL1547 (P36 PROUVEE); ACAL1550 (P23 PROUVEE); ACAL1612 (P3 PROUVEE); ACAL1621 (P16 DEFAUT, R12 PROUVEE); ACAL1636 (P6 PROUVEE); ACAL1642 (P1 PROUVEE); ACAL1660 (P16 PROUVEE); ACAL1736 (P15 PROUVEE); ACAL1801 (P17 PROUVEE); ACAL1812 (P10 PROUVEE); ACAL1821 (P16 PROUVEE); ACAL1826 (P28 PROUVEE); ACAL1835 (P28 PROUVEE); ACAL1837 (P11 PROUVEE); ACAL1838 (P28 PROUVEE); ACAL1920 (P19 PROUVEE); ACAL1924 (P3 PROUVEE); ACAL1930 (P12 PROUVEE); ACAL1931 (P8 PROUVEE); ACAL1948 (P5 PROUVEE); ACAL1949 (P10 PROUVEE); ACAL1962 (P9 PROUVEE); ACAL1963 (SANS-ECRAN-1 PROUVEE); ACAL1965 (P2 PROUVEE); ACAL1977 (P17 PROUVEE); ACAL1979 (P11 PROUVEE); ACAL1987 (P29 PROUVEE, RJd PROUVEE); ACAL2023 (P12 PROUVEE); ACAL2033 (P29 PROUVEE, RJd PROUVEE); ACAL2042 (P17 PROUVEE); ACAL2043 (SANS-ECRAN-1 PROUVEE); ACAL2047 (P15 PROUVEE).
