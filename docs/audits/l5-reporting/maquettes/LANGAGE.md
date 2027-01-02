# Langage visuel des maquettes Reporting

Posé par `01-regard-du-matin.html`. Les maquettes 02 à 05 recopient le bloc CSS **entre `SOCLE COMMUN` et
`FIN DU SOCLE COMMUN`** sans le modifier, et n'ajoutent que ce qui leur est propre en dessous.
Ambiance : calme, net, compact, fiable, sobre. Ni jauge, ni dégradé, ni illustration, ni ombre sur les cartes.

## Base
- Couleurs : uniquement les jetons du `:root` (valeurs de `frontend/src/design/tokens.css`), jamais un hex dans une règle.
- Thème : `data-theme` sur `<html>`, réglé par `prefers-color-scheme` puis par le bouton du bandeau `.rg-banner`.
- **Trois tailles** : `--t1` 24 px (titre de page, valeur d'un chiffre), `--t2` 14 px (texte, titres de bloc, tableaux),
  `--t3` 12 px (unité, écart, en-têtes de colonne, axes). Graisses 400, 500, 600.
- Le titre de bloc se distingue par la graisse (`.rg-h2`, 600), pas par la taille. Aucune majuscule d'étiquette.
- Espaces : 12 px entre cartes, 16 px dans une carte, 24 px de marge de page (16 au téléphone). Rayon 10 px, bordure 1 px.
- **Or laiton (`--accent-text`) à trois endroits seulement** : entrée active du menu, « la période choisie » dans un
  graphique, lien survolé. Les liens sont à l'encre, soulignés (`.rg-link`). Pas de bouton doré. En sombre, l'avertissement
  (`--warning-text`) a la même teinte que l'or : c'est le jeton de la maison.

## Cadre et en-tête de page
- `.rg-app` = menu `.rg-nav` (208 px) + `.rg-page` (1280 px au plus).
- Sous 1100 px, le menu devient une **barre compacte** au-dessus de la page (dans le socle commun, identique sur les 5) : les 5 liens,
  qui passent à la ligne au besoin (aucun défilement de côté), cibles de 32 px, écran courant en gras avec un filet or dessous.
- `.rg-head` : `h1`, puis la période **unique** de la page : `.rg-seg` au bureau, `.rg-period-sel` au téléphone ; choix libre
  dans `.rg-free` ; comparaison dans un `select.rg-field`. Effet immédiat, pas de bouton « valider », réglage gardé dans l'adresse.
- `.rg-dates` : les dates écrites (« **Du 1er au 10 janvier 2027**, comparé du 1er au 10 décembre 2026 ») ; à droite `.rg-meta` :
  « À jour au JJ/MM à HH:MM » et le lien « Ancien écran ».
- Un bloc qui ne suit pas la période le dit dans son en-tête (`.rg-sub`).

## Carte de chiffre : `.rg-card.rg-stat`, dans la grille `.rg-stats`
Toujours dans cet ordre, 3 colonnes sur 12 (4 avec `.rg-w4`), pleine largeur au téléphone :
1. `.rg-stat-top` : libellé `.rg-stat-label` + bouton `.rg-info` (définition d'une phrase, et la valeur d'avant) ;
2. `.rg-stat-value.rg-num` : « 269 040 MAD » ;
3. `.rg-stat-unit` : « TTC, du 1er au 10 janvier », ou « au 10 janvier » pour un solde. Jamais d'argent sans HT ou TTC ;
4. `.rg-stat-delta` : flèche, écart en valeur, pourcentage, puis le mot ;
5. `.rg-stat-links` : « Voir les N … », qui ouvre exactement ces N dossiers, même total.

## Familles et total du mois
- Les chiffres de l'accueil sont rangés sous trois titres, toujours dans cet ordre, à toutes les largeurs : **Ventes** (devis signés,
  CA facturé, devis envoyés, pipeline), **Argent** (encaissé, à encaisser dont en retard), **Chantiers** (en cours).
  Seul le passage à une colonne au téléphone est permis.
- 01 et 02 : sous les dates, une ligne `.rg-resume` donne le total de la période avec son mot (« encaissé », « signé ») et la taxe.
- « Qui relancer ? » (client, plus ancien retard, téléphone, montant en retard, trié par montant) est la seule liste des impayés de 01 ;
  « À traiter » ne les répète pas.
- Exports : deux sorties, « À lire » (titre et totaux) et « Données » (une ligne par pièce, sans titre ni sous-total).
  Le journal des ventes a une ligne par pièce, avec les bases HT à 10 % et à 20 % en colonnes.

## Couleurs de sens
- `.rg-bon`, `.rg-mauvais`, `.rg-neutre`, `.rg-attention` : sur la flèche ou le point **et** sur le mot, jamais sur le nombre.
- Le sens appartient au chiffre : « À encaisser » en hausse est défavorable ; « Chantiers en cours » n'a pas de sens (ni vert ni rouge, pas de mot).
- Base de moins de 5 dossiers : pas de pourcentage, on écrit « contre 2 ».
- Statut : `.rg-pill` (point + mots), sans fond coloré.

## Nombres
- `.rg-num` partout (chiffres de même largeur, pas de coupure). « MAD » après le montant, jamais « DH ».
- Montant à l'écran arrondi au dirham, séparateur de milliers insécable, signe « − » et non un tiret.
- Axes en « 100 k », « 2 M ». Dates : « 1er janvier » dans une phrase, « 04/12/2026 » dans un tableau.

## Tableau : `.rg-table`
- Filets horizontaux seuls, pas de zébrure ; montants dans `.rg-r` (à droite) ; référence en `.rg-ref` sous le nom.
- Groupe : ligne `.rg-group` (nom, nombre, total), 3 lignes au plus, puis « Voir les N … ». Total dans `tfoot`.
- Au téléphone, `.rg-todo` passe chaque ligne sur deux étages (nom et montant, puis le motif) : jamais de défilement de côté.
- Détail d'un chiffre : volet `dialog.rg-sheet` (560 px à droite, plein écran au téléphone), total en pied.

## Graphique : `figure.rg-card.rg-block`
- Deux au plus par écran. Le titre est une question ; dessous, `.rg-sub` dit la mesure, la taxe et la date.
- Évolution = courbe de 2 px (`.rg-plot`) ; comparaison = barres de 12 px qui partent de zéro (`.rg-bars`).
- Or = période choisie, gris `--muted-foreground` = comparaison. Une seule échelle. Légende dès deux séries, valeur écrite au bout.
- Valeur au survol (`.rg-tip`) et au clavier, et toujours « Voir en tableau ».

## États d'un bloc
Chargement : `.rg-skel` aux dimensions du contenu. Vide : une phrase qui dit pourquoi et un lien utile. Erreur : ce qui a
échoué, ce qui reste juste, `.rg-btn` « Réessayer », jamais 0. Textes dans `.rg-state-msg`.
1er du mois ou de l'année : « Mois commencé, rien encore », bouton « Voir décembre » (le mois clos) ; jamais « 0 % » sans base.

## Jeu d'exemple commun
Aujourd'hui = **dimanche 10/01/2027**, à jour à 08:12. Les chiffres sont inventés. La maquette 01 fait foi pour la société, la 04 pour les créances.
- **Factures et paiements** : le bloc `JEU D'EXEMPLE COMMUN` (9 clients), recopié à l'identique en 01, 03 et 04. Les particuliers (Maison, Villa) n'ont pas d'ICE.
- **Devis** : ceux de Salma (générateur identique en 01 et 02) ; la société (01) = Salma + le reste de l'équipe. TTC = HT + 20 %.

| Référence | au 31/12/2026 (décembre) | au 10/01/2027 (1er au 10 janvier) |
|---|---|---|
| À encaisser, TTC | 704 084 MAD | 689 836 MAD |
| dont en retard, TTC | 503 684 MAD | 513 844 MAD |
| Pas encore échu / 1 à 30 / 31 à 60 / 61 à 90 / plus de 90 jours | 200 400 / 196 704 / 135 560 / 60 000 / 111 420 | 175 992 / 144 064 / 178 360 / 20 000 / 171 420 |
| Encaissé, TTC | 236 400 MAD | 87 088 MAD |
| CA facturé net des avoirs, HT | 351 400 MAD | 60 700 MAD |
| Devis envoyés, société (dont Salma), HT | 16 : 1 474 000 (10 : 803 000) | 11 : 948 000 (6 : 503 000) |
| Devis signés, société (dont Salma), HT | 5 : 471 000 (4 : 282 000) | 2 : 89 000 (2 : 89 000) |

## Vocabulaire (celui de 01)
À encaisser · Encaissé · CA facturé, net des avoirs · Devis envoyés · Devis signés · en retard · Pas encore échu, 1 à 30 jours, 31 à 60 jours,
61 à 90 jours, Plus de 90 jours · Balance âgée · Chantiers · « au JJ/MM/AAAA » · « chiffres d'exemple » · MAD, toujours avec HT ou TTC.
Fichiers d'export : `<pièce>_<AAAA-MM>.xlsx` pour un mois, `balance-agee_au-AAAA-MM-JJ.xlsx` (puis `_<tranche>` si filtrée) pour un arrêté.

## Envois
Un destinataire ne reçoit que ce que son rôle peut voir. Un commercial ne reçoit que ses propres chiffres.
