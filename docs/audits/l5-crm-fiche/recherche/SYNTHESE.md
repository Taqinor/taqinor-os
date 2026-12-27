# Synthèse d'avant-maquette — fiche du lead et liste des leads

27/12/2026. Ce document prépare la maquette. Il ne contient aucune recherche nouvelle : il rassemble ce qui est écrit
dans `docs/audits/l5-crm-fiche/` et dit, pour chaque proposition, sur quoi elle repose.

**Comment lire les preuves**

- `CG-`, `CS-`, `VU-`, `ETU-`, `BEA-` + numéro : constats des cinq fichiers de recherche (CRM généraux, CRM solaires,
  voix d'utilisateurs, études et standards, beauté).
- **Mesuré** : relevé sur nos écrans ou sur les données de production (`comprendre/ecrans-reels.md`,
  `comprendre/prod-usage.md`). **Exécuté** : le code a été lancé et a donné le résultat faux. **Lu** : défaut vu dans le
  code, sans l'avoir déclenché.
- **Éditeur** : seule une entreprise qui vend un CRM le montre ou l'affirme. Cela prouve que la solution existe, pas
  qu'elle rend service.
- **Anecdote** : moins de trois auteurs distincts. Ne fonde rien seule.
- **Indice (R)** : page d'un site qui a refusé la lecture directe. Citée pour information, ne fonde aucune exigence.
- **Notre choix** : cible chiffrée que nous fixons ; aucune source ne donne ce nombre.

**L'essentiel en six points**

1. L'équipe écrit des notes, change l'étape et complète l'énergie. La fiche rend ces trois gestes plus durs qu'il ne faut.
2. Le premier problème n'est pas un manque de fonctions : c'est l'attente, le défilement et les écrans qui bougent.
3. Neuf défauts relevés chez nous passent avant toute idée venue d'ailleurs. Ils sont tous retenus.
4. Aucun produit lu ne réunit « résultat d'appel, note, étape, prochaine relance » en un seul geste. Notre journal
   d'appel en réunit déjà trois : il ne manque que l'étape.
5. Direction visuelle conseillée : « Papier clair », avec deux emprunts à un style plus franc.
6. Le web a donné ce qu'il pouvait. La suite se gagne en regardant travailler les deux commerciales.

---

## 1. Notre usage aujourd'hui

### 1.1 Ce que montrent les données de production

| Ce qu'on mesure | Résultat | Ce que cela veut dire |
|---|---|---|
| Qui travaille | 2 comptes font 94 % des gestes (5 comptes actifs) | L'écran se règle pour deux personnes qui y passent la journée |
| Gestes sur 30 jours (≈ 3 900) | note 45 %, champ modifié 34 %, appel 11 %, WhatsApp 8 %, création 2 % | La note est le premier geste, de loin |
| Champs les plus modifiés | étape, facture d'hiver, WhatsApp, type d'installation, raccordement, batterie | Le profil d'énergie se remplit après l'étape |
| Champs de la fiche | 228, dont 16 remplis à 90 % ou plus et ≈ 145 à moins de 1 % ou jamais | Près de deux champs sur trois ne servent presque pas |
| Remplissage utile | note 77 %, responsable 57 %, type 54 %, WhatsApp 52 %, facture d'hiver 49 %, raccordement 17 %, relance 14 %, batterie 13 % | Les infos de vente sont souvent vides |
| Type d'installation | résidentiel : plus de 80 % des fiches typées ; ≈ 100 professionnels ; 5 agricoles | La fiche résidentielle est le cas normal |
| Étapes | Froid ≈ 62 %, Relance ≈ 20 %, Contacté ≈ 6 %, Devis envoyé ≈ 5 %, Nouveau ≈ 5 %, Signé ≈ 1 % | La liste complète montre surtout des dossiers froids |
| Archivés | ≈ 38 % | Même remarque |
| Position GPS | 3 % | Une carte ou une vignette de toit serait presque toujours vide |

Source : `comprendre/prod-usage.md`.

### 1.2 Ce que montrent les écrans réels

Mesures sur l'ERP d'essai, ordinateur 1440 × 900 et téléphone 390 × 844. Le tunnel (0,17 à 0,39 s par requête) et un
serveur partagé allongent les temps : ils servent à comparer avant / après, pas à annoncer un délai exact en production.

**La liste**

- Première carte visible après 10,1 à 23,8 s ; 221 à 240 requêtes ; 1 530 leads chargés par paquets de 50.
- Pendant ce temps, les chiffres sont faux sans le dire : le total passe de 50 à 1 530, « Nouveau » de 3 068 900 à
  12 028 300 MAD, « En retard » de 163 à 325.
- La recherche ne regarde que ce qui est déjà chargé. Elle répond « Aucun lead actif… » quand 50 leads sur 1 530 sont
  arrivés. Sur la liste complète, elle prend 15,5 s.
- Le tableau mesure 1 906 px pour 1 128 px disponibles : 14 colonnes, dont Relance et Prochaine activité hors écran.
  Lignes de 53 px, 11 visibles.
- Le kanban mesure 1 300 px pour 1 128 : « Froid » est coupée. Nom et montant sont coupés sur la carte ; ville,
  téléphone et prochaine action n'apparaissent qu'au survol, qui pousse les autres cartes.
- Une erreur du serveur peut afficher du code brut, ou remplacer toute la page.

**La fiche**

- Ouverte depuis la liste : 1,7 à 4,2 s. Ouverte par son adresse : étape visible à 8,7 à 16,9 s, page calme à 17 à 29 s.
- À l'arrivée, 5 champs visibles sur 37, 46 ou 75 selon le lead. La colonne centrale fait 3 193 à 6 734 px pour 732 px
  visibles. Cinq zones défilent séparément.
- La carte « Conception » arrive à 10-23 s et pousse la zone de note de 1 083 px vers le bas, hors de l'écran.
- Le journal n'a que 260 px : 2 ou 3 entrées, dominées par « Conception recalculée ».
- Le même fait porte plusieurs valeurs : 5 689 et 5 694 MAD/an ; 4,3 et 4,2 ans ; 5,68 et 7,10 kWc.

**Le téléphone**

- Fiche de 11,5 à 19,2 écrans de haut ; aucun champ visible à l'arrivée.
- Liste : 1,3 lead visible. Bouton d'appel de 14 × 14 px ; ni ville ni WhatsApp.
- Le bouton Retour du téléphone fait quitter la liste.
- La barre du pouce est le meilleur geste de toute l'application : une note en un toucher.

Source : `comprendre/ecrans-reels.md`.

### 1.3 Les trois tâches principales, pas à pas

**Tâche A — écrire une note après un appel** (45 % des gestes)

1. Ouvrir la fiche depuis la liste : 1 clic, 1,7 à 4,2 s d'attente.
2. Trouver la zone de note. Sur une fiche avec conception, elle s'affiche puis part 1 083 px plus bas : il faut défiler.
3. Cliquer dans la zone, écrire, envoyer : 2 clics, ou 1 clic et Ctrl + Entrée.
4. Attendre : la note est enregistrée en 0,9 s et visible dans le journal à 2,0 s.
5. Un journal d'appel existe : résultat, note facultative et prochaine relance en une fois (`CallLogPopover.jsx`).
   L'étape reste à changer ailleurs.

Bilan mesuré : 2 clics, un défilement sur les fiches avec conception, 2 s d'attente.

**Tâche B — changer l'étape** (premier champ modifié)

1. Cliquer sur l'étape, choisir la nouvelle : 2 clics (2 touchers sur téléphone).
2. Confirmation en 0,95 s avec « → Contacté — Annuler ».

C'est la tâche la mieux réussie. Rien ne doit la ralentir. Un piège : les touches 1 à 4 changent l'étape d'un seul
appui, donc aussi par accident.

**Tâche C — compléter le profil d'énergie**

1. Ouvrir l'onglet Énergie, puis cliquer dans le champ : 2 clics. Sans l'onglet, la facture d'hiver est à environ 750 px
   sous l'écran. Trois onglets sur sept sont visibles, et l'onglet surligné n'est pas le bon.
2. Si la section porte « ✓ », ses 9 champs sont repliés : il faut la rouvrir.
3. Écrire. Rien ne bouge pendant 1,6 à 2,0 s, puis « Enregistrement… », puis « ✓ Enregistré » à environ 3,5 s.
4. Si un autre champ est faux — un e-mail mal écrit — rien n'est enregistré : ni la facture, ni la note, ni le reste.
   Le champ en faute est 2 407 px plus haut, et le bandeau annonce un nombre d'erreurs inexact.

---

## 2. Par point : les meilleurs, nous, l'écart, la proposition

### 2.1 FONCTIONNALITÉS

**Fiche**

| Sujet | Les meilleurs | TAQINOR aujourd'hui | Écart | Proposition |
|---|---|---|---|---|
| Haut de fiche | Attio réunit nom, infos clés et actions en haut à gauche (CG-3) ; Pipedrive a un résumé fixe en premier (CG-6) | WhatsApp entre 777 et 1 051 px de haut ; relance affichée 2 fois, responsable 3 fois (mesuré) | L'essentiel est dispersé et répété | Sept infos fixes, une fois chacune (EX-F-01, EX-F-02) |
| Énergie | Un bloc énergie visible : Sunbase (CS-3) ; une consommation unique relue par le devis (CS-8) | 9 champs repliés quand « ✓ » ; valeurs contradictoires (mesuré) | Ce qui sert le plus au devis est caché | Dix champs toujours visibles, une seule source (EX-F-03, EX-F-05) |
| Champs rares | Blocs selon une propriété, HubSpot (CG-11) ; bascule remplis / tous, Pipedrive (CG-9) | 37 à 75 champs affichés, ≈ 145 presque jamais remplis (mesuré) | Le rare noie l'utile | Replier par type d'installation, « Voir tout » (EX-F-04) |
| Journal | Attio replie les événements automatiques (CG-14) ; Close épingle jusqu'à 5 notes (CG-13) | 2-3 entrées visibles, dominées par l'automatique ; l'épingle existe déjà (mesuré, lu) | On ne voit pas ce que le client a dit | Humain d'abord, automatique groupé (EX-F-06, EX-F-07) |
| Après un appel | Close ouvre la note seule (CG-60) ; Pipedrive propose note et activité suivante (CG-40) | Le journal d'appel réunit résultat, note et relance, mais pas l'étape (`CallLogPopover.jsx`, lu) | Il manque l'étape, saisie à part | Ajouter l'étape et l'ouvrir dès le lancement de l'appel (EX-F-08) |
| WhatsApp | Privyr : message prêt, relu, envoyé depuis l'application de l'appareil (CS-70) | Message préparé et relu pour envoyer un devis (`DevisTab.jsx`) ; le bouton du haut ouvre une discussion vide (`IdentityRail.jsx`, lu) | Rien pour le premier contact ni la relance | Textes préparés, toujours relus (EX-F-09) |
| Conflit | Figma garde les deux modifications si les champs diffèrent (ETU-51) ; Odoo a retiré son contrôle (ETU-67) | Le conflit n'est regardé qu'à la sortie de la fiche (lu) | Risque d'écrasement non testé | Enregistrer champ par champ, prévenir (EX-F-12) |

**Liste**

| Sujet | Les meilleurs | TAQINOR aujourd'hui | Écart | Proposition |
|---|---|---|---|---|
| Recherche | Odoo cherche « contient » (CG-88) ; Pipedrive montre les dernières fiches vues (CG-89) | « Prénom Nom », « kenitra » et « 06000 » donnent 0 résultat (exécuté) ; le serveur ignore le numéro WhatsApp (lu) | On ne retrouve pas un client qu'on a au téléphone | Recherche complète côté serveur (EX-F-13) |
| Vues | Vues nommées avec compteur, OpenSolar (CS-12) ; vues privées, HubSpot (CG-23) | Deux listes de vues concurrentes ; doublons inexpliqués ; Froid affiché (mesuré) | Trop de portes pour la même liste | Une seule rangée de vues (EX-F-14, EX-F-15) |
| Filtres actifs | Solargraf : bandeau « des projets sont masqués » avec « Retirer le filtre » (CS-56) | Rien ne dit ce qui est masqué (mesuré) | « Ma fiche a disparu » (CS-18) | Bandeau avec le nombre masqué (EX-F-16) |
| Prochaine action | Pipedrive : en retard, aujourd'hui, rien de prévu, plus tard (CG-36) | Visible au survol, ou colonne hors écran (mesuré) | On ne sait pas qui appeler | Sur chaque carte et chaque ligne (EX-F-18) |
| Chiffres | Pas de « aucun résultat » pendant le chargement, NN/g (CG-69) | Totaux faux pendant 10 à 24 s ; conversion « Signé » à 50 % au lieu de 30 % (mesuré, exécuté) | Décisions prises sur des chiffres faux | Chiffre exact ou pas de chiffre (EX-F-20, EX-F-21) |
| Création | Formulaire court, HubSpot (CG-80) ; doublon signalé pendant la saisie (VU-21) | Une saisie rapide existe ; le grand formulaire a 57 champs, préremplit un canal faux et perd trois informations (mesuré, exécuté) | Donnée fausse ou perdue dès l'entrée | Une création courte et sûre (EX-F-22 à 24) |

### 2.2 FACILITÉ D'USAGE

**Fiche**

| Sujet | Les meilleurs | TAQINOR aujourd'hui | Écart | Proposition |
|---|---|---|---|---|
| Écrire une note | Pipedrive : zone déjà ouverte (CG-62) ; Attio : 1 clic (CG-61) | 2 clics, plus un défilement (mesuré) | Un clic et une recherche de trop | Zone ouverte à place fixe (EX-U-01, EX-U-02) |
| Stabilité | L'œil retient les places si l'écran ne bouge pas (ETU-56) | La note se déplace de 1 083 px (mesuré) | On vise un endroit qui part | Place réservée dès le départ (EX-U-01) |
| Erreur | Message à côté du champ, sans vider la saisie (ETU-28) ; l'échec reste affiché (CG-78) | Une erreur bloque tout ; champ fautif 2 407 px plus haut (mesuré) | Un e-mail faux fait perdre une facture | Chaque champ s'enregistre seul (EX-U-04, EX-U-05) |
| Enregistrement | Effet perçu tout de suite sous 0,1 s, fluide sous 1 s (ETU-40) | Rien pendant 1,6 à 2,0 s (mesuré) | On doute, on attend | État visible aussitôt (EX-U-06) |
| Étape | Attio : 2 à 3 clics (CG-61) | 2 clics et « Annuler » (mesuré) | Aucun : nous sommes au niveau | Garder ; ôter le changement par accident (EX-U-08, EX-U-09) |
| Lead suivant | Attio : « 1 sur 500 » avec flèches (CG-63) | ◀ ▶ marche depuis la liste, pas par l'adresse (lu) | Fil perdu après un lien partagé | Flèches partout (EX-U-10) |
| Rapidité | « Rapide » est le premier compliment (VU-16, plus de 10 auteurs) | 212 à 239 requêtes, fiche demandée 2 fois (mesuré) | Tout attend tout | Le haut et la note d'abord (EX-U-11) |

**Liste et téléphone**

| Sujet | Les meilleurs | TAQINOR aujourd'hui | Écart | Proposition |
|---|---|---|---|---|
| Ouverture | Squelette entre 2 et 10 s, rien sous 1 s (ETU-41) | 10,1 à 23,8 s avant la première carte (mesuré) | L'attente la plus coûteuse de la journée | Première page affichée seule (EX-U-12) |
| Liste après un geste | La position est rendue au retour, NN/g (CG-67) | Après une modification, la liste se réduit à 50 leads (exécuté) | On perd sa place et des leads | Seule la ligne modifiée change (EX-U-13, EX-U-15) |
| Tableau | Moins de 10 colonnes, Zoho (CG-31) ; première colonne figée, NN/g (CG-32) | 14 colonnes, 5 hors écran (mesuré) | L'action à faire est cachée | 9 colonnes au plus (EX-U-17) |
| Kanban au clavier | Le glisser a toujours une autre voie (ETU-20, ETU-65) | Entrée et Espace sont confisqués (exécuté) | Impossible sans souris | Menu « Déplacer vers » (EX-U-16) |
| Fiche au téléphone | Folk : appel et WhatsApp en haut, dernière note visible (CG-39) | 11,5 à 19,2 écrans, 0 champ à l'arrivée (mesuré) | Rien d'utile sans défiler | L'action d'abord, le reste replié (EX-U-22) |
| Retour du téléphone | Au moins 12 auteurs disent que le téléphone est moins bon que l'ordinateur (VU-7) | Retour quitte la liste (mesuré) | Geste naturel puni | Retour ferme la fiche (EX-U-21) |

### 2.3 BEAUTÉ

**Fiche et liste**

| Sujet | Écrans de référence | TAQINOR aujourd'hui | Écart | Proposition |
|---|---|---|---|---|
| Hiérarchie | Attio personne (BEA-2) : 18 / 14 / 12 px ; Folk personne (BEA-3) : deux graisses | Mêmes infos répétées à plusieurs endroits (mesuré) | Rien ne guide l'œil | Trois tailles, deux graisses (EX-B-02) |
| Étape | ServiceTitan (BEA-5) : bande grise, seule l'étape en cours est colorée, avec les jours | Une pastille avec « depuis X j » (`StageControl.jsx`, lu) | On ne voit ni les étapes passées ni la suivante | Bande d'étapes sobre (EX-B-05) |
| Journal | Attio activité (BEA-1) et Folk (BEA-3) : une ligne par événement, dates alignées à droite | 260 px, tout au même poids (mesuré) | Bruit | Ligne courte, date à droite (EX-F-06) |
| Champ vide | Vide discret, à sa place (BEA-1) | Trois façons : masqué, tiret, nom gris (`CONTRE-LECTURE.md`) | On ne sait pas si c'est vide ou caché | Une seule façon (EX-B-06) |
| Lignes de liste | Attio (BEA-9), Twenty (BEA-10), Linear (BEA-13) | 53 px, 11 lignes visibles (mesuré) | Un tiers d'écran perdu | 36 px, 16 lignes (EX-B-07) |
| Carte de kanban | Attio, pastille + étape + nombre (CG-48) | Nom et montant coupés ; le survol pousse les cartes (mesuré) | La carte ne dit pas l'essentiel | Quatre infos entières (EX-B-08) |
| Carte au téléphone | Solteo (BEA-16) : nom, lieu, étape ; Folk (BEA-15) | 1,3 lead visible, sans ville (mesuré) | Trop haute pour si peu | Carte basse, deux gestes (EX-B-12) |

**Règles choisies** d'après seize écrans (`beaute.md`, R1 à R12)

- Trois tailles de texte (quatre au plus sur une fiche) et deux graisses.
- La valeur est nettement plus foncée que son libellé, mais le libellé reste lisible : contraste d'au moins 4,5:1.
- Un seul bouton plein par écran. C'est observé chez HubSpot (CG-45) ; Pipedrive en a deux. C'est donc un choix.
- Moins de 2 % de la fiche en couleur, moins de 5 % de la liste.
- L'étape se lit par un signe et un mot, jamais par la couleur seule.
- Ligne de liste autour de 36 px à la souris ; un filet fin sépare, sans bandes alternées.
- La première ligne utile arrive dans le premier quart de l'écran.
- Dates alignées à droite, dans la même colonne.

**À ne pas copier** : les gris trop pâles. Dates d'Attio 3,3:1, de Folk 3,4:1, en-têtes de Twenty 2,8:1, aperçus de
Superhuman 3,9:1. Tous sont sous le minimum de 4,5:1 (ETU-17).

**Direction recommandée : A « Papier clair »**, d'après Attio (BEA-2, BEA-9), Folk (BEA-3) et Notion (BEA-11). Fond blanc, filets fins,
peu de couleur, texte net. Deux emprunts à la direction C : la bande d'étapes de ServiceTitan (BEA-5) et la carte de
téléphone de Solteo (BEA-16), plus basse et avec appel et WhatsApp.

**Directions écartées**

- **B « Atelier sombre »** (Linear, BEA-6 et BEA-13) : `beaute.md` cite NN/g et une étude de 2013 en faveur du fond
  clair pour lire ; le mode sombre n'est demandé que par une personne (VU-36, anecdote).
- **C « Guichet franc »** (ServiceTitan, BEA-5 et BEA-14) comme base : chaque élément se met à crier, les cartes
  hautes prennent la place et le style vieillit vite (`beaute.md`, § 4). On n'en garde que les deux emprunts.

---

## 3. Tableau des exigences

« Fini quand » se mesure sur l'ERP d'essai : ordinateur 1440 × 900, téléphone 390 × 844, avec trois leads (creux, moyen,
professionnel). Les défauts relevés chez nous (sur l'écran, en exécutant le code ou en le lisant) portent la mention **DÉFAUT 1 à 9**.

### 3.1 Fonctionnalités

| Id | Écran | Problème résolu | Preuve | Référence | Exigence observable | Fini quand | Décision |
|---|---|---|---|---|---|---|---|
| EX-F-01 | fiche | Chercher qui appeler et où en est le dossier | Mesuré ; CG-3, CG-6 ; VU-12 (au moins 8 auteurs, non contre-lu) | Attio | Nom, téléphone, WhatsApp, ville, étape, responsable et prochaine action sont en haut | Les 7 visibles sans défiler sur les 3 leads ; appeler et WhatsApp en 1 clic | RETENUE |
| EX-F-02 | fiche | Trois responsables et deux relances affichés : lequel croire ? | Mesuré | — | Chaque information n'a qu'un endroit où elle se modifie | 1 champ responsable et 1 champ relance sur l'écran ; date écrite en clair | RETENUE |
| EX-F-03 | fiche | L'énergie, base du devis, est cachée | Mesuré ; CS-3 | Sunbase | Les dix champs d'énergie forment un bloc, visibles même vides | Factures hiver et été, raccordement, batterie, surface, 4 équipements, présence : 10 sur 10 affichés, jamais repliés par « ✓ » | RETENUE |
| EX-F-04 | fiche | 145 champs presque jamais remplis noient les autres | Mesuré ; CG-9, CG-11 ; ETU-63 | Pipedrive, HubSpot | Les champs rares sont repliés par type d'installation, avec « Voir tout » | Titre du groupe et « N remplis » visibles ; 1 clic ouvre ; aucun champ de la fiche actuelle introuvable ; un seul niveau de repli | RETENUE |
| EX-F-05 | fiche | Deux économies et deux puissances pour le même client | Mesuré ; CS-8, CS-11 | Produits solaires de CS-8 | Un même chiffre a une seule valeur sur tout l'écran | Facture, kWc, économie et retour : une valeur chacun, identique au dernier devis, ou deux libellés qui disent pourquoi | RETENUE |
| EX-F-06 | fiche | Les notes disparaissent sous « Conception recalculée » | Mesuré ; CG-14 ; BEA-1, BEA-3 ; VU-33 en indice (R) | Attio, Folk | Notes, appels et messages d'abord ; événements automatiques groupés | Au moins 5 entrées humaines visibles (s'il y en a) ; les automatiques tiennent sur 1 ligne « N événements », ouvrable ; dates à droite, même colonne | RETENUE |
| EX-F-07 | fiche | Savoir en 2 secondes où on en était | Mesuré (note remplie à 77 %) ; CG-13 ; VU-12 (au moins 8 auteurs, non contre-lu) | Close | La dernière note, ou la note épinglée, est visible à l'arrivée | Visible sans défiler ni cliquer sur les 3 leads | RETENUE |
| EX-F-08 | les deux + téléphone | Après un appel, l'étape se change à part du journal | Lu : trois sur quatre existent déjà ; ETU-73 (note pendant l'appel) ; CG-40, CG-60. Aucun produit lu ne réunit les quatre | Close, Pipedrive | Journal d'appel ouvert dès le lancement de l'appel, note saisissable pendant, étape et prochaine relance à la fin. Vérifier d'abord le panneau d'appel guidé existant | S'ouvre dès le lancement d'un appel depuis l'ERP, et à la main ; rien d'obligatoire sauf le résultat ; 1 seul envoi ; 1 seule entrée au journal ; se ferme sans rien écrire | DIFFÉRENCIATEUR |
| EX-F-09 | fiche + téléphone | Réécrire le même message hors envoi de devis | Lu ; éditeur : CS-70 ; VU-15 (7 pages d'éditeurs ; ses 2 utilisateurs viennent d'un forum classé R) | Privyr | Choisir un texte, le relire, ouvrir WhatsApp | 2 clics jusqu'à WhatsApp, texte modifiable ; journal « Discussion ouverte », jamais « Envoyé » | RETENUE (éditeur) |
| EX-F-10 | fiche | Conversations WhatsApp hors du CRM | CG-64, CG-65 ; 1 seul utilisateur réel | Pipedrive | Fil WhatsApp complet dans la fiche | — | REJETÉE : exige un compte entreprise, et les messages quittent l'application du téléphone |
| EX-F-11 | les deux + téléphone | Contacter par erreur quelqu'un qui a dit non | Décision D-CHL5-61 (déjà appliquée au bouton de la fiche, lu) ; éditeur : CS-63 | Housecall Pro | « Ne plus contacter » se voit en haut | Bandeau avec ces mots, en fiche et en liste ; Appeler reste, WhatsApp disparaît | RETENUE (éditeur + décision de Reda) |
| EX-F-12 | fiche | Deux personnes modifient le même lead, l'une écrase l'autre | Lu ; VU-28 (au moins 3 auteurs, mince) ; ETU-51, 67, 69 | Figma, pour « champs différents conservés » seulement ; l'alerte sur un même champ est notre choix (demande Jira, ETU-69) | Deux champs différents : les deux restent. Même champ : on prévient | Test à deux comptes : 0 perte sur champs différents ; sinon « Modifié par … » avec les deux valeurs | DIFFÉRENCIATEUR |
| EX-F-13 | liste | **DÉFAUT 1** — un client existe mais la recherche dit non | Exécuté, mesuré ; VU-5 (plus de 10 auteurs) ; CG-88 | Odoo | La recherche couvre tous les leads, tous les numéros et toutes les écritures | « Prénom Nom », « Nom Prénom », « kenitra », « 06000 », 9 chiffres, +212 et numéro WhatsApp trouvent le lead, même pendant le chargement | RETENUE |
| EX-F-14 | liste | 62 % de Froid et 38 % d'archivés cachent le travail du jour | Mesuré ; CS-12, CS-18 | OpenSolar | La liste s'ouvre sur le travail en cours | Sans Froid ni archivés ; ordre des vues validé par Reda | À DÉCIDER PAR REDA (question 4) |
| EX-F-15 | liste | Deux systèmes de vues, des compteurs inexpliqués | Mesuré ; CG-23, CG-92 | HubSpot, GitLab | Une seule rangée de vues nommées | 1 seul endroit ; chaque nombre a un mot ; vues enregistrées conservées | RETENUE |
| EX-F-16 | liste | Croire un lead perdu alors qu'un filtre le cache | CS-18, CS-56 ; le nombre est notre ajout | Solargraf | « N fiches masquées par : Froid, Archivées — Tout montrer » | Présent dès qu'un filtre agit ; N exact ; 1 clic retire tout | DIFFÉRENCIATEUR |
| EX-F-17 | liste | Pas de filtre par ville ; 8 listes sans libellé | Mesuré ; VU-5 (plus de 10 auteurs) | Pipedrive | Étape, responsable, canal, type et ville se filtrent | 5 filtres avec leur nom écrit ; « Sans responsable » proposé | RETENUE |
| EX-F-18 | liste + téléphone | Ne pas voir qui appeler en premier | Mesuré ; CG-36, CS-66 | Pipedrive, ServiceTitan | La prochaine action se lit et se trie | Visible sans survol sur carte et ligne : en retard, aujourd'hui, rien de prévu, plus tard ; tri en 1 clic, conservé au retour | RETENUE |
| EX-F-19 | liste | **DÉFAUT 2** — la liste se réduit à la page 1 après une mise à jour | Exécuté | — | Modifier un lead ne retire aucun autre lead | Avant / après une modification : même nombre de leads, au-delà de 50 | RETENUE |
| EX-F-20 | liste | **DÉFAUT 3** — chiffres faux pendant le chargement | Mesuré ; CG-69 | Règle NN/g | Un total est exact, ou n'est pas affiché | Aucun nombre ne change après son apparition (hors geste) ; jamais « 0 » ni « Aucun lead » avant la fin | RETENUE |
| EX-F-21 | liste | **DÉFAUT 4** — taux de conversion faux | Exécuté (50 % affiché au lieu de 30 %) | — | Le graphique compte les leads réellement passés par chaque étape | Le jeu de données de l'essai donne 30 % ; un test automatique le garde | RETENUE |
| EX-F-22 | liste + téléphone | Le formulaire complet perd des informations | Exécuté | — | Tout ce qui est saisi à la création est enregistré | « Ne plus contacter », lien Maps et ville de rattachement relus à l'identique | RETENUE |
| EX-F-23 | liste + téléphone | 57 champs pendant qu'un client parle | Mesuré ; CG-80 ; ETU-72 | HubSpot | Création courte, puis la fiche s'ouvre | Nom et un moyen de contact suffisent ; canal vide au départ ou dernier choisi, jamais « Visite » d'office ; la fiche créée s'ouvre | RETENUE |
| EX-F-24 | liste + téléphone | Créer deux fois le même client | VU-21 (au moins 7 auteurs) ; CG-81 ; existe déjà, à garder (lu) | Reonic | Le doublon est signalé pendant la saisie, sans bloquer | Avertissement dès 8 chiffres avec nom et « Ouvrir » ; même règle dans les deux formulaires | RETENUE |
| EX-F-25 | fiche | Voir d'un coup d'œil ce qui bloque le devis | Existe déjà : bandeau « À compléter » (`SectionsPane.jsx`, lu) ; éditeur : CS-35 | Méthode SurgePV | Le bandeau « À compléter » reste, près de l'énergie, et dit ce que chaque manque bloque | « Il manque pour chiffrer : … » ; liste identique à celle de l'onglet Devis ; 1 clic = champ prêt à écrire ; disparaît quand tout y est | RETENUE (éditeur) |
| EX-F-26 | fiche | Mesurer le remplissage | CS-61 ; CG-95 (réserve faible) | Creatio | Pourcentage de complétude | — | REJETÉE : pousse à remplir des champs inutiles ; EX-F-25 répond au vrai besoin |
| EX-F-27 | fiche | Recopier un montant de la note vers le champ | ETU-75 ; aucune preuve de gain en vente | Aucune | Proposer « Facture 1 200 ? » depuis la note | — | REJETÉE pour ce lot : risque de chiffre faux ; à revoir après l'observation |
| EX-F-28 | liste | Voir les leads sur une carte | VU-31 (au moins 4 auteurs, pour des visites) ; mesuré (GPS 3 %) | — | Carte des leads | — | REJETÉE : 97 % des leads n'y seraient pas |

### 3.2 Facilité d'usage

| Id | Écran | Problème résolu | Preuve | Référence | Exigence observable | Fini quand | Décision |
|---|---|---|---|---|---|---|---|
| EX-U-01 | fiche | **DÉFAUT 5** — la note part hors de l'écran | Mesuré (1 083 px) | — | La zone de note ne bouge jamais après son apparition | Déplacement de 0 px entre l'apparition et la fin du chargement, sur les 3 leads | RETENUE |
| EX-U-02 | fiche | Deux clics et un défilement avant d'écrire | Mesuré ; CG-62 | Pipedrive | La zone de note est ouverte dès l'arrivée, hors onglet | 0 défilement, 1 clic puis écrire ; Ctrl + Entrée envoie ; aucun champ obligatoire | RETENUE |
| EX-U-03 | fiche | Noter et remplir l'énergie pendant le même appel | Mesuré ; CS-34 ; ETU-73 | Reonic | Note et profil d'énergie se voient ensemble | À 1440 × 900, la note reste visible pendant la saisie des 10 champs | RETENUE |
| EX-U-04 | fiche | **DÉFAUT 6** — une erreur bloque tout l'enregistrement | Mesuré | Aucune | Un champ faux n'empêche pas les autres d'être enregistrés | E-mail faux + facture + note : facture et note relues après rechargement, seul l'e-mail reste en erreur | RETENUE |
| EX-U-05 | fiche | L'erreur est loin et mal dite | Mesuré ; CG-78 ; ETU-28 | Règle NN/g | Message sous le champ, et bandeau qui nomme les champs | « Nom requis » (jamais « Ce champ ne peut être nul ») ; nombre exact ; 1 clic mène au champ | RETENUE |
| EX-U-06 | fiche | Ne pas savoir si c'est enregistré | Mesuré ; ETU-40 | — | L'état change dès la frappe | « Modifié » en 0,1 s au plus, puis « Enregistrement… », puis « ✓ Enregistré » ; champ quitté = envoi immédiat | RETENUE |
| EX-U-07 | fiche + téléphone | Perdre ce qu'on a écrit | ETU-44 pour la question avant de quitter ; VU-6 (plus de 8 auteurs) et le code pour le reste ; boucle après panne déduite du code | — | Une panne ou un départ ne perd rien | Réseau coupé puis rendu : texte présent, 1 seul message (pas de rafale), nouvel essai seul ; question avant de quitter conservée | RETENUE |
| EX-U-08 | fiche + téléphone | Garder le meilleur geste actuel | Mesuré ; CG-79, CG-83 ; ETU-43 | Pipedrive | L'étape change en 2 clics avec « Annuler » | 2 clics ; « Annuler » rétablit l'étape ; motif de perte et confirmation vers « Signé » conservés | RETENUE |
| EX-U-09 | fiche | **DÉFAUT 7** — les touches 1 à 4 changent l'étape par accident | Lu ; ETU-19, ETU-66 | Norme WCAG 2.1.4 | Aucune touche seule ne modifie un lead ; les autres raccourcis d'une lettre peuvent se couper | Touches 1 à 4 hors d'un champ : 0 changement, l'étape reste à 2 clics ; un réglage « Raccourcis clavier » éteint les autres | RETENUE — revient sur D-AERR-2, à confirmer (question 3) |
| EX-U-10 | fiche | Pas de lead suivant quand la fiche vient d'un lien | Lu ; CG-19, CG-63 ; VU-3 en indice (R) | Attio | ◀ ▶ marche partout et dit où l'on est | Adresse directe : « 12 sur 163 » et flèches actives, ou flèches absentes s'il n'y a pas de liste | RETENUE (éditeur) |
| EX-U-11 | fiche | Attendre toute la page pour lire un nom | Mesuré ; VU-2 (plus de 15 auteurs), VU-16 (plus de 10) ; ETU-59 | — | Haut de fiche et note arrivent en premier | Par l'adresse, même instrument : utilisables en 3 s au plus (notre choix) ; fiche demandée 1 fois ; depuis la liste, pas plus lent qu'aujourd'hui | RETENUE |
| EX-U-12 | liste + téléphone | 10 à 24 s avant le premier lead | Mesuré ; VU-2, VU-16 ; ETU-41 | — | Les premiers leads s'affichent sans attendre les autres | Même instrument : 3 s au plus (notre choix) ; 20 requêtes au plus avant la première ligne (notre choix) | RETENUE |
| EX-U-13 | liste | Une modification recharge toute la liste | Lu ; règle maison | — | Un geste ne met à jour que la ligne touchée | 0 relecture de la liste après un changement d'étape ; position et sélection conservées | RETENUE |
| EX-U-14 | les deux + téléphone | Une panne vide l'écran ou se fait passer pour un vide | Mesuré ; ETU-25 | — | Une panne garde l'écran et se dit en clair | Erreur simulée : aucune balise de code, lignes conservées, « Réessayer » ; jamais « Aucun … » à la place d'un échec | RETENUE |
| EX-U-15 | liste | Perdre sa place au retour | CG-67 ; VU-37 (≈ 13 auteurs, dont 3 pour la position) | Règle NN/g | Retour à la même ligne, au même filtre | Ligne de départ visible et repérée ; recherche, vue et tri identiques | RETENUE |
| EX-U-16 | liste | **DÉFAUT 8** — kanban impossible au clavier | Exécuté en banc ; ETU-20, ETU-65 | WCAG 2.1.1 (A) pour le clavier, 2.5.7 (AA) pour le menu au doigt et à la souris | Tout ce qui se glisse se fait aussi par menu | Entrée ouvre la fiche ; menu « Déplacer vers » au clavier et au doigt ; l'espace s'écrit dans le motif de perte | RETENUE |
| EX-U-17 | liste | L'action à faire est hors de l'écran | Mesuré ; CG-31, CG-32 | Zoho, NN/g | Le tableau tient dans l'écran | 9 colonnes au plus, 0 défilement latéral à 1440 px ; en-tête et nom figés ; les autres colonnes au choix | RETENUE |
| EX-U-18 | liste | Taper et attendre 15 s | Mesuré ; ETU-25 ; VU-5 (plus de 10 auteurs) | — | La recherche répond vite, avec un signe d'attente | 1 s au plus après la dernière frappe sur 1 530 leads (notre choix) ; au-delà de 1 s, « Recherche… » ; jamais « Aucun » avant la réponse du serveur | RETENUE |
| EX-U-19 | liste | Six boutons de vue sans mots, 34 × 22 px | Mesuré ; ETU-18 pour la taille ; « un mot par commande » est notre choix | — | Chaque commande quotidienne porte un mot | Vues nommées ; recherche de 320 px au moins, texte d'aide non coupé (notre choix) | RETENUE |
| EX-U-20 | les deux + téléphone | Viser un bouton de 14 px | Mesuré (102 cibles sur 114 sous 44 px) ; ETU-18 | Norme WCAG, Apple | Des cibles assez grandes | 24 × 24 px au moins à la souris (WCAG AA) ; 44 × 44 px sur tout écran tactile, quelle que soit sa largeur (Apple ; WCAG AAA) | RETENUE |
| EX-U-21 | téléphone | **DÉFAUT 9** — le bouton Retour quitte la liste | Mesuré ; VU-7 (plus de 12 auteurs) | — | Retour ferme d'abord ce qui est ouvert | Fiche ouverte : Retour rend la liste à la même place ; menu ou fenêtre : Retour les ferme | RETENUE |
| EX-U-22 | téléphone | 11 à 19 écrans à faire défiler | Mesuré ; CG-39, CS-42 | Folk, Reonic | L'action et la dernière note d'abord, le reste replié | Nom, étape, prochaine action et dernière note à l'arrivée ; 4 écrans au plus, groupes fermés (notre choix) | RETENUE |
| EX-U-23 | téléphone | Garder la barre du pouce | Mesuré ; CG-39, CS-59 | Folk, LeadSquared | Note, Appeler, WhatsApp sous le pouce | Toujours visibles, 44 px au moins, 1 toucher ; ne cachent aucun champ en saisie | RETENUE |
| EX-U-24 | liste | Agir sur des leads qu'on ne voit pas | Lu, mesuré ; ETU-22 | Shopify | La barre de sélection remplace celle des filtres | Ne recouvre aucune ligne ; « 312 sélectionnés, dont 262 non affichés » ou rien de caché n'est coché | RETENUE |
| EX-U-25 | liste | Ouvrir plusieurs leads à la fois | VU-37 (≈ 10 auteurs contre-lus) ; à vérifier chez nous | — | Le nom est un vrai lien | Ctrl + clic et clic du milieu ouvrent un onglet ; le clic simple garde l'ouverture rapide | RETENUE |
| EX-U-26 | liste | Modifier sans ouvrir la fiche | CG-29 pour ; CG-91 contre | Attio | Toutes les cellules modifiables au clic | — | REJETÉE : modifications par accident ; étape et relance ont déjà leur geste |
| EX-U-27 | liste | Voir la fiche sans quitter la liste | CG-19, CG-21 pour ; CG-70 contre, en indice (R) | Attio | Panneau étroit à côté de la liste | — | REJETÉE : la fenêtre actuelle s'ouvre déjà vite sur la liste ; un panneau étroit coupe note et énergie |

### 3.3 Beauté

| Id | Écran | Problème résolu | Preuve | Référence | Exigence observable | Fini quand | Décision |
|---|---|---|---|---|---|---|---|
| EX-B-01 | les deux + téléphone | Choisir un style unique | BEA-1, 2, 3, 5, 16 | Attio, Folk | Direction « Papier clair » et deux emprunts ; carte de téléphone : nom, ville, étape, prochaine action | Reda a vu la maquette, avec la teinte TAQINOR (jamais examinée) | À DÉCIDER PAR REDA (question 2) |
| EX-B-02 | les deux | Rien ne guide l'œil | BEA-2, BEA-3 ; ETU-34 | Attio, Folk | Trois tailles, deux graisses | Mesuré : 20, 14 et 12-13 px (une 4e au plus sur la fiche) ; 2 graisses ; les compteurs comptent dans les tailles | RETENUE : notre choix, inspiré d'Attio et Folk ; NN/g : 3 tailles au plus |
| EX-B-03 | les deux + téléphone | Texte gris illisible | ETU-17 ; BEA-1, BEA-10 en contre-exemples | Norme WCAG 1.4.3 | Tout texte se lit | 4,5:1 pour tout texte, sur son fond réel (ligne survolée, en-tête gris), dates et champs vides compris ; 3:1 pour le contour d'un champ, le focus et les icônes utiles ; un filet décoratif est libre | RETENUE |
| EX-B-04 | les deux | Tous les boutons crient | Éditeur : CG-45 (HubSpot seulement) | HubSpot | Un seul bouton plein par écran | 1 bouton plein par écran, hors fenêtre ouverte | RETENUE (éditeur) |
| EX-B-05 | fiche | Voir où en est le dossier dans le parcours | Lu (« depuis X j » existe) ; éditeur : BEA-5, CS-54, CG-49 | ServiceTitan, Pipedrive | Étapes du parcours en gris avec leur nom, étape en cours en couleur, avec ses jours. Froid à part, jamais comme une suite de Signé. Un clic ouvre le menu, il ne change pas l'étape | « Contacté · 3 jours » lisible sans survol ; toujours 2 clics pour changer | RETENUE (éditeur) |
| EX-B-06 | fiche | Vide, caché ou en panne ? | `CONTRE-LECTURE.md` (3 façons) ; BEA-1 | Attio | Un champ vide a un seul aspect | « Ajouter » à sa place, partout, au moins 4,5:1 (le mot est notre choix) ; un échec dit « Non chargé » | RETENUE |
| EX-B-07 | liste | 11 lignes visibles seulement | Mesuré ; ETU-36 ; BEA-9, BEA-10 | Attio, Twenty | Lignes plus basses, sans bandes alternées (choix visuel) | 36 px à la souris (32 à 40), 44 px au tactile ; 16 lignes visibles au moins | RETENUE |
| EX-B-08 | liste | Cartes et colonne « Froid » coupées ; cartes qui bougent au survol | Mesuré (kanban de 1 300 px pour 1 128) | Attio, pour l'en-tête de colonne seulement (CG-48) | La carte dit nom, ville, montant et prochaine action ; aucune colonne n'est coupée | 0 texte coupé jusqu'à 28 caractères (notre choix) ; survol = 0 px de déplacement ; à 1440 px toutes les colonnes tiennent, Froid repliée en bande avec son nombre | RETENUE |
| EX-B-09 | liste | Les commandes prennent la place des leads | Mesuré (tableau à 251 px) | Notion (22 %) ; Attio est à la limite | Une seule barre au-dessus des leads | Première ligne ou carte avant 225 px (un quart de l'écran ; 225 px est notre choix) | RETENUE |
| EX-B-10 | les deux + téléphone | La couleur ne veut plus rien dire | ETU-17 ; CG-36, CS-27 ; VU-39 anecdote | Pipedrive | Une couleur d'action, trois couleurs de sens | Retard, aujourd'hui, gagné : toujours avec un mot ou un signe ; moins de 2 % de la fiche, 5 % de la liste (repères à nous) ; l'étape reste neutre dans la liste ; « rien de prévu » se lit par un mot et un signe ; vert réservé à « gagné », logo WhatsApp excepté ; texte des couleurs de sens à 4,5:1 | RETENUE |
| EX-B-11 | fiche | Cinq zones défilent, onglet surligné faux | Mesuré ; CS-31 en contre-exemple | — | La fiche défile de façon prévisible | 2 zones de défilement au plus ; repères tous visibles ; repère surligné = section affichée | RETENUE |
| EX-B-12 | téléphone | 1,3 lead visible, sans ville | Mesuré ; BEA-15, BEA-16 ; ETU-26 | Solteo ; Folk pour la densité et le canal seulement | Carte basse : nom, ville, étape, prochaine action (« ville » et « prochaine action » : notre ajout) | 3 leads entiers visibles au moins (notre choix) ; Appeler et WhatsApp à 44 px ; curseur visible en saisie | RETENUE |
| EX-B-13 | les deux + téléphone | Attente qui clignote | ETU-39, ETU-41 ; CG-75, CG-76 | Carbon, NN/g | Le squelette a la forme finale ; mouvements brefs | Rien sous 1 s ; mouvement de 100 à 300 ms ; aucun si l'appareil demande moins de mouvement | RETENUE |
| EX-B-14 | les deux + téléphone | Numéros bruts, noms longs, notes en arabe | Mesuré (numéro brut) ; `beaute.md` ; VU-26 (4 auteurs, mince) | — | Les vraies données restent propres | « +212 6 12 34 56 78 » ; nom de 40 caractères sans casse ; note en arabe : sens droite-gauche toujours, alignée à droite à partir de trois lignes, sinon alignée comme l'écran ; numéros jamais inversés | RETENUE |
| EX-B-15 | les deux | Mode sombre | VU-36 (1 auteur, anecdote) | Linear | Version sombre | — | REJETÉE : une seule demande, double travail |

---

### 3.4 Gestes protégés

Aucune exigence ne peut les abîmer (`ecrans-reels.md`, « À ne pas casser ») : étape en 2 clics avec « Annuler » ;
enregistrement automatique avec « ✓ Enregistré » et nouvel essai seul ; question avant de quitter avec une erreur ; barre
du pouce ; ◀ ▶ et recherche conservée au retour ; ouverture rapide depuis la liste ; bandeau des doublons ; bascule de vue
en 0,3 à 0,75 s ; recherche des archivés proposée quand rien n'est trouvé. La maquette doit montrer chacun d'eux.

---

## 4. Contre-arguments retenus

| Proposition | L'objection la plus solide | Ce qu'on en fait |
|---|---|---|
| Replier les champs rares (EX-F-04) | Ce qui est caché est moins trouvé et paraît moins important (ETU-63 et NN/g, `CONTRE-LECTURE.md`) | Les dix champs d'énergie restent ouverts même vides. Un seul niveau de repli, le nombre de champs remplis affiché |
| Déplacer les zones de la fiche | Une refonte qui change les repères ralentit d'abord les habitués (VU-24, fragile ; ETU-56) | On garde les gestes de « À ne pas casser » aux mêmes endroits quand c'est possible, et on livre en une fois |
| Journal d'appel élargi à l'étape (EX-F-08) | Moins de frappes ne raccourcit pas forcément l'appel (ETU-59) ; sur iPhone, Pipedrive ne le propose que pour un appel lancé depuis son application (CG-40) | Il se ferme sans rien écrire et s'ouvre aussi à la main. On chronomètre avant et après ; sans gain, on le retire |
| Messages WhatsApp préparés (EX-F-09) | Ouvrir la discussion ne prouve pas que le message est parti (CS-70) | Le journal dit « Discussion ouverte ». La commerciale relit toujours |
| Enregistrement automatique conservé | Atlassian recommande Entrée pour enregistrer et Échap pour annuler (CG-90) ; ETU-55 donne des arguments contre l'automatique | On garde l'automatique, qui marche chez nous. On ajoute l'état immédiat et l'enregistrement par champ |
| Enregistrer champ par champ (EX-U-04) | Certains champs dépendent les uns des autres | On groupe seulement ceux-là, par exemple étape et motif de perte. À lister avant de coder |
| Retirer les touches 1 à 4 (EX-U-09) | Reda a déjà accepté ces touches avec « Annuler » (D-AERR-2) ; elles vont vite | L'étape prend déjà 2 clics. Peu de gens adoptent seuls un raccourci (ETU-57). Reda tranche (question 3) |
| Cacher Froid par défaut (EX-F-14) | « Ma fiche a disparu » est un piège connu (CS-18) | Jamais sans le bandeau « N fiches masquées ». La recherche couvre toujours tout |
| Neuf colonnes au plus (EX-U-17) | La règle « moins de dix » vient d'un seul éditeur (CG-31) | Notre propre mesure suffit : 1 906 px pour 1 128. Les autres colonnes restent au choix |
| Lignes de 36 px (EX-B-07) | La bonne densité est un jugement (`CONTRE-LECTURE.md`) | Fourchette de 32 à 40 px, à juger par les commerciales sur la maquette |
| Garder « À compléter » (EX-F-25) | Une seule source extérieure, un éditeur ; peut devenir un reproche permanent | Une ligne, sans pourcentage ni rouge, qui disparaît quand c'est complet |
| Direction « Papier clair » (EX-B-01) | Un bel écran n'est pas toujours plus rapide (ETU-31, ETU-32) | On juge la maquette sur les trois tâches chronométrées, pas sur l'impression |
| Peu de mots, peu de couleur | Une icône seule se comprend mal ; un écran trop calme peut cacher une urgence | Les gestes quotidiens gardent leur mot. Le retard garde sa couleur |
| Tout refaire d'un coup | Sous un certain volume, un carnet suffit (VU-30, au moins 7 auteurs) | La fiche doit coûter moins de gestes que le carnet. Sinon, on retire |

---

## 5. Les rounds de recherche

**La règle d'arrêt n'a été atteinte par aucune lane.** Elle demandait deux rounds de suite avec au plus 5 % de thèmes
neufs. Les parts de neuf ci-dessous sont comptées à la main par chaque auteur : elles donnent une tendance, pas une mesure.

| Lane | Round | Ce qui a été cherché | Recherches / pages lues | Part de neuf |
|---|---|---|---|---|
| CRM généraux | 1 | Fiches, listes, journaux et téléphone des grands CRM | 25 / 48 (+ 11 captures) | 100 % |
| | 2 | Captures d'écran, coût des gestes, WhatsApp, contre-arguments | 25 / ≈ 40 (+ 11 captures) | ≈ 30 % |
| | 3 | Mouvements, messages, création, doublons, étapes, vues | 32 (commun) / ≈ 50 | ≈ 60 % |
| | 4 | Enregistrement, recherche, édition en ligne, journal | 30 (commun) / 26 | ≈ 11 % |
| CRM solaires | 1 | Fiches et listes des logiciels solaires | 21 / 43 (+ 11 captures) | 100 % |
| | 2 | Qualification, téléphone, origine des valeurs | 25 / ≈ 40 (+ 4 écrans) | 57 % |
| | 3 | Métiers voisins, marchés WhatsApp, complétude | 32 (commun) / ≈ 50 (commun) | ≈ 57 % |
| | 4 | Fiche solaire de bureau, tableaux des métiers voisins, geste WhatsApp | 30 (commun) / 23 | ≈ 12 % |
| Voix d'utilisateurs | 1 | Forums, avis et blogs en français, anglais, arabe | 25 / 47 | 100 % |
| | 2 | Arabe, solaire, doublons, colonnes, beauté | 23 / ≈ 45 | 57 % |
| | 3 | Tableur, WhatsApp, petites équipes, anecdotes à confirmer | 26 / ≈ 55 ouvertes, ≈ 44 lisibles | 24 % |
| | 4 | Vidéos (illisibles), GitHub, forums | 24 / ≈ 58 | 18 % |
| | 5 | Communautés d'éditeurs, journal, densité, onglets | 25 / 43 | 23 % |
| Études et standards | 1 | Études sur la saisie et le rappel, normes | 22 / 44 | 100 % |
| | 2 | Beauté, chiffres vérifiés, états d'écran | 18 / ≈ 60 | 43 % |
| | 3 | Conflits, experts, appels, repli, accessibilité | 22 / ≈ 45 | 36 % |
| | 4 | Conflits d'édition, écran d'appel | 20 / 28 | 22 % |
| Beauté | 1 (seul) | Seize écrans mesurés et cinq vus en complément | 8 / 4 pages de texte | non calculée |

**À quel seuil chaque lane s'est arrêtée**

- CRM généraux : 11 % au round 4. CRM solaires : 12 % au round 4.
- Voix d'utilisateurs : 23 % au round 5, au plafond de rounds. Son auteur écrit qu'elle n'est pas épuisée.
- Études et standards : 22 % au round 4.
- Beauté : un seul round, donc aucune courbe.
- Les voix (round 4) et les études (round 4) ont atteint un seuil plus souple : moins de 3 constats neufs par point.

**Budgets dépassés** : 2 recherches au round 3 des CRM, 1 au round 3 des voix.

**Pourquoi continuer par le web rapporterait peu**

- Les derniers rounds ont surtout précisé des sujets connus. Pour les CRM, les auteurs notent « sujet épuisé » sur les
  mouvements, la création, l'étape, les vues, l'édition en ligne, la recherche et le journal.
- Ce qui manque n'est pas publié, ou se trouve sur des sites qui refusent la lecture (section 6).
- La contre-lecture recommande la même chose : observer, chronométrer, comparer deux maquettes.
- Réserve : la part de neuf remonte au round 5 des voix (18 % puis 23 %). Il reste sans doute des témoignages, mais les
  priorités de ce document viennent d'abord de nos propres mesures.

---

## 6. Ce qui n'a pas pu être su

### 6.1 Sites qui ont refusé ou n'ont rien donné

La contre-lecture a repris 351 adresses : 303 lues, 40 refus, 7 noms introuvables, 1 page absente. Un refus vaut pour
toutes les voies : rien de ce qui en vient ne fonde une exigence.

- **Forums et avis** : community.hubspot.com, community.getjobber.com, Reddit, G2, Capterra, Trustpilot, Product Hunt,
  Indie Hackers, ContractorTalk, communauté Pipedrive, community.copper.com, discuss.vtiger.com, forum.dolibarr.org,
  jobnimbus.uservoice.com, Hsoub, mostaql.
- **Aides d'éditeurs** : admin, developer et help.salesforce.com, aide Superhuman, support.salesmate.io, sap.com,
  support.opensolar.com, help.aurorasolar.com, help.salesrabbit.com, help.getjobber.com, aide WhatsApp, monday, NetSuite,
  breakcold, sunbasedata, nuwattenergy, blog JobNimbus, Reonic (en partie).
- **Études et design** : hbr.org, PMC, PeerJ, DOAJ, nature.com, scispace.com, core.ac.uk, dspace.library.uvic.ca,
  csse.canterbury.ac.nz, apps.dtic.mil, atlassian.design, m3.material.io, uxplanet, Medium, lafabriquedunet.fr.
- **Illisibles pour nos outils** : vidéos YouTube, avis Google Play.

### 6.2 Les trous, et ce qui les comblerait

| Ce qu'on ne sait pas | Ce qui le donnerait |
|---|---|
| Ce que disent les commerciaux en arabe et en darija (VU-26 ne parle que de la langue de l'écran) | Écouter nos deux commerciales |
| Le témoignage direct d'un installateur | Une conversation avec un ou deux confrères |
| À quoi ressemble une vraie fiche solaire de bureau | Un compte d'essai chez un éditeur, avec l'accord de Reda |
| Ce qu'une commerciale regarde pendant un appel sortant | 20 minutes d'observation, sans intervenir |
| Le temps réel des trois gestes, en production | Chronométrer note, étape et énergie, avant puis après |
| Ce qui se passe quand deux personnes modifient le même lead | Deux comptes sur l'ERP d'essai |
| La part du téléphone et de l'ordinateur | La même observation, ou un comptage des accès |
| Le bon ordre des dix champs d'énergie | Noter l'ordre des questions pendant cinq appels |

### 6.3 Solidité de ce document

- La contre-lecture a contrôlé 71 lignes : 38 confirmées, 31 corrigées, 2 sans fondement (CG-52 et CS-62, retirées ici).
- `beaute.md`, les études et les standards d'écran (`etudes-standards.md`) ont été contre-lus le 27/12/2026 : voir
  `CONTRE-LECTURE-2.md`. Ses corrections sont reportées ci-dessus.
- **Non vérifié** (recopié de `CONTRE-LECTURE-2.md`, § 8) : contraste de 1,8 chez Superhuman ; pas de 32 px chez Folk ;
  onze des seize écrans pour R9 ; preuves `CG-`, `CS-` et `VU-` des exigences F et U (hors du périmètre, premier
  passage) ; aucun écran d'un vrai client, aucun survol ni mouvement vu.
- Les nombres d'auteurs sont ceux de `voix-utilisateurs.md`. Certains comptes (VU-2, VU-12, VU-15, VU-28) incluent des
  pages du forum HubSpot, classées R : le compte sans elles serait plus bas. Aucune exigence ne repose sur eux seuls.
- Existence de fonctions vérifiée dans le code en écrivant : journal d'appel, bandeau « À compléter », « depuis X j »,
  message WhatsApp des devis, WhatsApp retiré pour un client opposé.
- À vérifier avant de dessiner EX-F-08 : la fiche ouvre déjà un panneau d'appel guidé avant de composer (commentaire de
  `IdentityRail.jsx`) ; son lien exact avec le journal d'appel n'a pas été contrôlé.
- Aucun test n'a été relancé pour écrire cette synthèse : les mentions « mesuré » et « exécuté » viennent des fichiers cités.
- Chiffres à ne jamais afficher ni citer : « 100 fois plus de chances en 5 minutes », « 7 fois plus dans l'heure »,
  « 80 % des ventes demandent 5 relances » (ETU-10 à ETU-12).

---

## 7. Questions de fond pour Reda

**1. Dans quel ordre livrer ?**
Recommandation : fusionner d'abord la PR #1752, puis corriger les neuf défauts en lots séparés, puis changer le dessin.
La PR touche 99 fichiers, dont quatre en collision certaine : deux sur la fiche, deux côté serveur. Elle ne touche aucun
écran de la liste, qui peut avancer tout de suite. La recherche côté serveur, elle, doit attendre la fusion.
*L'autre choix* — tout faire en même temps — oblige à refaire une partie de la fiche deux fois.

**2. La direction « Papier clair » vous convient-elle ?**
Recommandation : oui, avec la bande d'étapes et la carte de téléphone empruntées à un style plus franc, à juger sur la
maquette avec la teinte TAQINOR.
*L'autre choix* — « Guichet franc » partout — montre mieux les urgences, mais fatigue plus sur une journée entière. C'est
un jugement, pas une mesure.

**3. Retire-t-on le changement d'étape par les touches 1 à 4 ?**
Recommandation : oui. Le 13/11/2026, vous avez accepté ces touches avec « Annuler » (D-AERR-2). La norme d'accessibilité
demande qu'une touche seule puisse au moins se couper, et l'étape ne prend que 2 clics.
*L'autre choix* — les garder, éteintes par défaut — respecte aussi la norme, mais laisse le risque à qui les allume.

**4. Que montre la liste à l'ouverture ?**
Recommandation : « À faire aujourd'hui et en retard », puis « Mes leads », puis « Tous sauf Froid et archivés », avec le
bandeau « N fiches masquées ».
*L'autre choix* — tout montrer comme aujourd'hui — garde 62 % de dossiers froids devant les dossiers du jour.

**5. Que faire des ≈ 145 champs presque jamais remplis ?**
Recommandation : les replier maintenant et n'en supprimer aucun, puis décider champ par champ avec trois mois d'usage. Cas à
part : les territoires commerciaux, à retirer si personne ne s'en sert.
*L'autre choix* — supprimer tout de suite — allège plus, mais perd des données sans retour possible.

**6. Peut-on observer les deux commerciales 20 minutes chacune et chronométrer trois gestes ?**
Recommandation : oui, avant de figer la maquette. C'est la seule façon de savoir ce qui se passe pendant un appel.
*L'autre choix* — dessiner sans les voir — laisse sans preuve le journal d'appel élargi et l'ordre des champs.

**7. Autorisez-vous un compte d'essai chez un éditeur solaire ?**
Recommandation : oui pour un seul, sans aucune donnée client. Aucune vraie fiche solaire de bureau n'a pu être vue.
*L'autre choix* — s'en passer — coûte peu : nos mesures suffisent pour les défauts, pas pour comparer le bloc énergie.

**8. Quels messages WhatsApp préparer ?**
Le message d'envoi de devis existe déjà. Recommandation : y ajouter trois textes courts, écrits avec les commerciales — premier contact, demande de facture, relance après
devis — toujours relus avant l'envoi.
*L'autre choix* — aucun texte préparé — évite les messages tout faits, mais laisse réécrire les mêmes phrases.

---

## Contradictions à trancher sur la maquette (seconde contre-lecture)

1. **Ligne de 36 px contre doigt de 44 px.** La hauteur suit le pointeur, pas la largeur : 36 px à la souris, 44 px sur tout écran tactile ; case, nom et bouton gardent 24 × 24 px.
2. **Masquer contre ne rien déplacer** (EX-F-04, ETU-56). Même ordre pour tous, dix champs d'énergie et note à place fixe ; ce qui dépend du type vient dessous, et changer le type ne pousse rien au-dessus.
3. **« Tout voir » contre un seul niveau de repli.** Le bouton ouvre tous les groupes ; il n'ajoute pas un second étage.
4. **Couleur rare contre étape lisible** (R6, EX-B-10). Étape neutre avec son mot, colorée seulement quand elle est en cours sur la fiche.
5. **Vert disputé** (WhatsApp, « gagné », « aujourd'hui »). Vert réservé à « gagné » ; le logo WhatsApp est une exception nommée.
6. **Un seul bouton plein** (« Appeler », étape ou note). La note est le premier geste et son bouton d'envoi reste toujours visible ; l'accent se tranche sur la maquette.
7. **Couleurs de sens contre 4,5:1.** Jamais de mot orange pâle : texte foncé et point coloré.
8. **Gris #767676.** Il ne passe que sur blanc pur : garder #6b6b6b au plus clair et vérifier sur chaque fond.
9. **« Ajouter » discret contre 4,5:1.** Discret veut dire sans couleur ni gras, jamais plus pâle.
10. **Signe d'attente** (EX-B-13, EX-U-18). Sous 1 s, garder les lignes en place, sans signe et sans « Aucun » ; « Modifié » en 0,1 s n'est pas une attente.
11. **Bande de six étapes.** Froid à part, ne pas remplir comme faites les étapes qui précèdent sans le savoir, et un clic ouvre le menu sans changer l'étape (protège EX-U-08 et EX-U-09).
12. **Libellé à gauche ou au-dessus.** À gauche sur ordinateur, au-dessus sur téléphone (proposition 23 d'`etudes-standards.md`).
13. **Densité, deux fichiers** (40 et 32 px, ou 36 px). La fourchette de 32 à 40 px les réconcilie.
