# Verdict tour 2 : « Tous les chantiers » (Par étape, Liste, Carte)

**Verdict : PROCHE.** En-tête, rail, titre, pastilles et cartes sont à la place exacte de la maquette (écart de 0,5 px au plus), sur le bon fond crème. Aucun geste demandé n'échoue. Ce qui empêche FIDÈLE : trois mesures de colonne juste au-dessus de 4 px, et des textes de cartes différents de la maquette.

Conditions : pile servant f731ea1dc, 1440×900, horloge figée au jeudi 24/12/2026 10:30, comptes `demo_admin`, `rev_directeur`, `rev_technicien`. Référence : `../preuve-2/Chantiers-reel.png`.

Écart de méthode à connaître : j'ai affiché `verdicts-1/Chantiers.md` au début de ma relecture, alors que le brief demandait de ne l'ouvrir qu'après mon propre jugement. Mes mesures sont refaites, mais mon regard n'était pas vierge.

## Écarts restants

| N° | Type | Mesure (réel / maquette) | Où |
|---|---|---|---|
| F1 | a | Têtes de colonne trop basses : titre y166 / 163 (+3), sous-titre y188 / 183,8 (+4,2), montant y189 / 184,8 (+4,2) | Par étape |
| F2 | a | Colonnes hautes de 698,5 / 704 (−5,5) ; ligne du bas y863,5 / 865,5 (−2) | Par étape |
| F3 | a | Ombres : pastilles 0 8px 24px / 0 1px 2px ; pastille active 0 6px 14px / aucune ; bouton « déplier Clôturé » plus ombré ; bouton de vue actif sans ombre / avec | barre de filtres, Clôturé |
| F4 | a | Séparateur de milliers trop fin : « 82320 », « 117000 », « 774000 » se lisent collés / « 24 800 » | têtes de colonne |
| F5 | a | « Ind. / Commerce · 120 kWc » / « Industrie · 120 kWc » ou « Commerce · 16 kWc » ; « Agricole (pompage) » / « Pompage agricole » | cartes, Liste |
| F6 | a | Phrases plus longues : Riad Fassi 4 lignes « Pose prévue le 26 déc., acompte non reçu, 2 articles manquent » / 2 lignes ; « Installé depuis 8 jours, réception pas encore faite » 3 lignes / « Réception à faire, posé il y a 8 jours » 2 lignes | cartes |
| F7 | a | Dates sans jour de semaine, coupées en fin de ligne : « 24 / déc. », « 26 / déc. », « 28 / déc. » / « mer. 23 », « lundi 21 » | cartes |
| F8 | a | « Pose jour 2 sur 4 » / « Pose jour 2 sur 4 · Équipe Hamza » | Usine Atlas Plast |
| F9 | a | Coopérative Agdal : « Installé depuis 3 jours, réception pas encore faite » alors que sa mise en service est aujourd'hui et en route (lu dans le détail du chantier) / « Mise en service aujourd'hui » | Installé |
| F10 | a | Rond vide « équipe à choisir » sur deux chantiers déjà réceptionnés / initiale de l'équipe | École Al Manar, Villa Tazi |
| F11 | a | Lien ajouté « Tableau complet » (x779, 97 px). La légende est revenue à sa place | bas d'écran |
| F12 | a | Détails de graisse : valeur verte du pied 600 / 700 ; initiale d'équipe en Hanken / Archivo ; filet de carte à 0,1 / 0,08 | cartes |
| F13 | c | École Al Manar : « Solde à encaisser » malgré la réserve du semis / « 1 réserve ouverte ». Aucune clé de réserve au niveau du chantier | Réceptionné |
| F14 | c | Recherche par numéro de série : non servie, le champ dit « Client, ville ou référence » | en-tête |
| F15 | c | Puissance de pompe : « 7 kWc » / « 7,5 CV » | pompage |
| F16 | d | « Nouveau chantier » absent (D-CHL5-12), confirmé | en-tête |
| F17 | d | « N DH à encaisser » sur toutes les colonnes (ACHT1530), à la place de « Acompte, puis commande », « En attente de livraison », « Sur le toit cette semaine » | têtes de colonne |

Différences de données (b), non comptées : 13 chantiers contre 12, 0 clôturé contre 23, noms, équipes, Omar Tazi sans type ni puissance, « Matériel en stock » contre « Matériel à commander » (le stock du semis est complet).

## Gestes

| Geste | Résultat | Capture (`../preuve-2/Chantiers-…`) |
|---|---|---|
| Glisser « Signé » vers « Matériel commandé », une seule fois, Directeur, Villa El Amrani sans bon de commande | Refus 409 en clair, dialogue « Passer outre en tant que directeur ? ». **Annuler** cliqué. Carte restée dans Signé, bandeau rouge avec la raison et « Fermer » | `geste-glisser-survol`, `-passe-outre`, `-annule` |
| Menu « Plus » | Entier au-dessus des colonnes, 11 entrées lisibles ; Échap le ferme | `geste-plus`, `geste-plus-liste` |
| Filtres | Retard 0, manquant 1, prêts 1, Mes chantiers 9 sur 13. Les pastilles ne bougent plus | `geste-filtre-*` |
| Recherche | Fès, idrissi, CHT-202612-0006 : bonne carte ; « zzzz » : message clair | `geste-recherche-*` |
| Ouvrir une carte | Les 13 fiches s'ouvrent, retour correct ; Entrée au clavier aussi | `fiche-*`, `geste-clavier-Enter` |
| Tableau complet, puis retour | Ancien écran ouvert ; retour sur Par étape, non mémorisé | `geste-tableau`, `geste-retour` |

### Défauts de geste (aucun bloquant)

- **D1, mineur. Le dialogue « Passer outre » est un seul bloc de 9 lignes.** Le refus, la marche à suivre et la conséquence s'enchaînent sans séparation : « … le chantier passera alors de lui-même à « Matériel commandé ». Le chantier passera à « Matériel commandé » sans bon de commande… ». L'inscription au journal y est dite deux fois.
- **D2, mineur. Le lecteur d'écran annonce un déplacement qui n'a pas eu lieu.** Espace sur une carte : « Carte CHT-202612-0011 déplacée sur la colonne Signé ». Après le glisser refusé : « déposée dans la colonne Matériel commandé », puis le refus.
- **D3, mineur. Technicien : la carte est déclarée désactivée** (`aria-disabled="true"`) alors qu'elle s'ouvre au clic et à Entrée, et l'aide vocale lui explique un déplacement auquel il n'a pas droit.
- **D4, mineur. Les montants des têtes de colonne disparaissent dès qu'un filtre ou une recherche est actif**, remplacés par « Acompte, puis commande », etc. Captures `geste-filtre-mes-chantiers`, `geste-recherche-fes`.

## Carte et fiche

La prochaine action concorde sur les 13 chantiers. Deux nuances :

- École Al Manar et Villa Tazi : la carte dit « Solde à encaisser » ; la fiche titre « Facturer : Livraison du matériel » (École) ou « Facturer : Solde » (Villa), avec « Solde à encaisser. » en dessous. Pour l'École, la phrase est trompeuse : la prochaine échéance est 60 % à la livraison, pas le solde.
- Omar Tazi : carte rouge « Pose prévue le 24 déc., acompte non reçu », fiche « À l'heure » en vert.

Vu sur les fiches, hors de cet écran : Coopérative Agdal affiche « Équipe Youssef » en haut et « équipe à choisir » dans « Prêt à poser ? ». Capture `fiche-Cooperative-Agdal`.

## Technicien

Un chantier (Usine Atlas Plast), pas de vue Carte. **Aucun montant ni prix d'achat** à l'écran en Par étape, Liste, Tableau complet et fiche. Aucune clé de prix ou de montant renseignée dans les réponses reçues (Par étape et fiche). Captures `technicien`, `technicien-liste`, `technicien-tableau`, `technicien-fiche`.

## Sort des écarts du tour 1

| Tour 1 | Sort | Preuve |
|---|---|---|
| E1 fond bleuté | RÉGLÉ, rgb(245,244,240) | `reel` |
| E2 couleur « à surveiller » | RÉGLÉ | `reel` |
| E3 géométrie | PARTIEL : cartes exactes, restent F1 et F2 | `reel` |
| E4 secteur sur 2 lignes | PARTIEL : une ligne, mais texte F5 | `reel` |
| E5 coche | RÉGLÉ | `reel` |
| E6 champ de recherche | RÉGLÉ, 40 px | `reel` |
| E7 pied des cartes | RÉGLÉ (reste la graisse, F12) | `reel` |
| E8 phrases | NON FAIT : F6, F7, F8 | `reel` |
| E9 École, Agdal | NON FAIT : F9, F13 | `reel` |
| E10 lien du bas | PARTIEL : raccourci, légende en place, lien toujours là | `reel` |
| E11 pastille vide | PARTIEL : Liste dit « Équipe non renseignée », Par étape inchangé | `reel`, `geste-liste` |
| E12 Liste | RÉGLÉ : en-têtes, pose dite une fois, badge à sa taille | `geste-liste`, `technicien-liste` |
| E13 épingle grise | RÉGLÉ, rouge | `geste-carte` |
| E14 confirmation client | RÉGLÉ : « à confirmer avec le client » en ambre | `reel` |
| E15 numéro de série | NON FAIT (c) | `reel` |
| E16 CV | NON FAIT (c) | `reel` |
| E17 montants nuls | RÉGLÉ | `reel` |
| E18 « Nouveau chantier » | décision, non compté | `reel` |
| G1 menu « Plus » | RÉGLÉ | `geste-plus` |
| G2 clavier | RÉGLÉ pour l'ouverture ; annonce trompeuse restante (D2) | `geste-clavier-Enter`, `-Space` |
| G3 pastilles mobiles | RÉGLÉ | `geste-filtre-*` |
| G4 attente | RÉGLÉ, « Chargement… » | vu avant que la capture soit refaite |
| G5 Tableau mémorisé | RÉGLÉ | `geste-retour` |
| G6 refus | RÉGLÉ sur le texte, bandeau avec « Fermer » ; durée d'affichage non mesurée | `geste-glisser-annule` |
| G7 épingle | RÉGLÉ à l'écran : la fiche seule est visible, aucune bulle au retour (elle reste dans la page, invisible) | `geste-carte-epingle`, `-retour` |
| G8 carte contre fiche | PARTIEL : même action, mais « À l'heure » vert reste sur Omar Tazi | `fiche-Omar-Tazi` |

Aucune régression constatée.

## Données changées

Aucune. Une seule écriture tentée, le glisser (`PATCH chantiers/78/`), refusée en 409 : statut `signe` et date de modification identiques avant et après. Deux connexions `demo_admin` ratées au début, par une erreur de mon script.

## Non vérifié

- « En retard » : aucun chantier en retard dans ce semis, alors que `DONNEES.md` en annonce un (Kasbah, replanifié au 27/12). « Client sans nouvelle » : liste vide.
- Confirmer « Passer outre » (interdit), glisser accepté, refus pour un profil sans passe-outre (un seul essai permis).
- Réserve de l'École : ajoutée d'après le fil de sa fiche ; son état « ouverte » vient du semis, non relu par l'API.
- Fond de carte réel (pas d'internet sur la pile), largeur téléphone, colonne Clôturé remplie.
