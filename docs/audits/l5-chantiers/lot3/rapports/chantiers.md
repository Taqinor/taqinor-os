# Rapport du lot `chantiers` (écran « Tous les chantiers ») — 24/12/2026

Branche `lane/l5ch3-chantiers`. Rien vu dans un navigateur : le verdict FIDÈLE reste au relecteur.

| Écart / tâche | Sort | Commit |
|---|---|---|
| ACHT1522 calendrier | lit la date de pose servie (`datePoseDe`), la carte Kanban aussi | bdd4b0cf3b |
| ACHT1522, défaut trouvé à la relecture | une pose datée par une intervention ne se déplaçait pas alors que l'écran annonçait « déplacée » : il dit maintenant qu'elle reste, et où la déplacer ; aucune date laissée écrite | 4ec79a9615 |
| Écart 1, phrase utile | servie par ACHT1512 (`srv-syntheses`, 7b16e6618a) dans `etat_carte`, affichée mot pour mot. Défaut fermé : une carte glissée perdait sa phrase (la réponse d'écriture ne la sert pas), la liste est relue après chaque geste | 4ec79a9615 |
| Écart 2, Liste | liste dans le style de la maquette ; l'ancien écran (Excel, actions groupées, Kanban, Calendrier) reste sous « Tableau », lien en pied | b10087f5db |
| Écart 2, Carte | présente seulement si au moins une position est servie (ACHT1511) | 9d29ad78d9 |
| Écart 3, « kWc » | espace insécable et `nowrap` | ee71a6beab |
| Écart 5, sous-titres | « Sur le toit cette semaine » ; Planifié, Installé, Réceptionné ont un repli, le montant servi garde la priorité | 8d12eeb3c3 |
| ACHT1500, saut du Directeur | la requête part pour un saut en avant, l'intercepteur et le dialogue communs font le reste ; recul de plus d'un pas et autres profils : refus en clair, sans requête. Relu contre le contrat 70c9b0ed00 | bc7fc5b401, 846aa9f3d6 |
| ACHT1904 | « Client sans nouvelle depuis N jours », N servi ; s'ajoute à la phrase utile de la carte, se tait devant un « à régler » | 756da42c2d, 11b1c9d148, b91de31c58 |
| Forme, retouches | espacements, polices et icônes de la maquette ; pastille conservée entre les vues ; badge « Nouveau » en Liste | d4c8f3aa5b, 7c9012f9cf, 0bd1a4b9d2, 000f396ee9 |
| Écarts 4 et 7 (Ctrl K, badge du rail) | pas à ce lot : `transverse` (ACHT1525) | — |
| Écart 6, « Nouveau chantier » | gardé (D-CHL5-12) | — |

**Contrôles** (tête 4ec79a9615) : `npx vitest run` sur la page et `views/` : 4 fichiers, 105/105 ; `npx eslint` : 0 erreur ;
`InstallationsVX79ShareLink.test.mjs` : 4/4. Chaque correction de comportement a été vue rouge avant ; 7c9012f9cf et
0bd1a4b9d2 (CSS seul) n'ont pas de test. `check_ownership.py` : OK. `check_forme_code.py` : NON CONCLUANT (« clone
superficiel : garde inopérante ») ; mes fichiers font moins de 800 lignes.

**Lecteurs de `date_pose_prevue`** : page `poseKey` et carte Kanban (lectures, corrigées) ; page `replanifier` et valeur
« avant » (écriture, gardées sur le champ saisi) ; `ListView` lisait déjà `datePoseDe` ; `FilterBar` : aucun.

**À corriger par l'orchestrateur (hors de mes fichiers, specs non lancées)** : `e2e/acceptation/adrg9.spec.js:308`,
`adrg.spec.js:644`, `adrg14.spec.js:170` posent `taqinor.chantiers.view = 'liste'` pour l'ancien écran : mettre `'tableau'`.

**À savoir** : les clés serveur (`positions`, `clients_sans_nouvelle`, saut du Directeur) vivent sur d'autres branches ; les
tests d'écran utilisent des données écrites d'après les contrats, jamais le vrai serveur (voir « Après le pli »).
« 7,5 CV » (pompage) : aucune puissance en CV servie, la carte dit ce qui est servi. Aucun fichier partagé touché.

**À juger à l'écran** : la Liste (largeurs, téléphone), la Carte (hauteur, thème sombre), la coupure « kWc », les deux
lignes d'état quand deux faits sont « à surveiller », le pied avec le lien « Tableau complet », le dialogue du Directeur.

## Après le pli (intégration d865e110ac, fusionnée sans rebase)

- **Test en échec, corrigé (b91de31c58)** : le contrat plié sert une position, donc « Carte » s'affiche, comme la maquette
  (Par étape / Liste / Carte). L'écran était juste, le test périmé : il vérifie maintenant les deux cas, avec et sans position.
- **`clients_sans_nouvelle`** : calcul serveur lu (`synthese_chantiers.py`, seuil 7 jours) ; mêmes clés que l'écran. Un test
  lit l'exemple du contrat plié.
- **`etape_utile` / `phrase_reception` (ACHT1512)** : servies dans `etat_carte`, affichées mot pour mot. Leurs phrases « tout
  va bien » disent maintenant un fait (« Pose prévue le 23 déc. », « Pose jour 2 sur 4 ») : la ligne « sans nouvelle » les
  effaçait depuis 11b1c9d148, elle s'y ajoute désormais (rouge puis vert).
- **`chantier_changer_statut` plié** : mêmes règles, rien à changer à l'écran.
- **Contrôles** : les trois modules de test du lot sont verts, eslint 0 erreur. Le dossier entier n'est PAS vert, hors de mes
  fichiers : `PlanificationPage.test.jsx` (8), `AujourdhuiChantiers.test.jsx` (2, ACHT1901 et ACHT1904),
  `FinDeJournee.test.jsx` (1, ACHT1408 écart 5). Le lot `planning` a poussé 4ad28898e0, « tests du Planning alignés sur le
  contrat plié », pas encore plié (non essayé ici).

## Verdict 1 du relecteur (tête eea8a886a9), corrigé

Verdict écrit lu depuis. E14 à E17 sont les clés serveur listées plus bas. **E6 gardé** : la recherche reste à 44 px
(maquette 40), la cible tactile du module, et sa taille vient de la coque, hors de ce lot. Le badge « Nouveau » étiré de la
Liste (E12) est réduit à son texte. Pas changé : le mot « entonnoir » du refus (G6).

| Écart | Ce qui a changé |
|---|---|
| G1 | Cause : le rail est « collant », il forme son propre plan, et les colonnes qui le suivent passaient devant son menu. Le rail a maintenant un rang au-dessus d'elles. |
| E1, E2, E3 | Fond crème sur les trois vues ; ambre (91,74,18) et cercle (201,154,43) ; cartes de 177 px, ombre entière. |
| E4 | « Ind. / Commerce · 16 kWc » sur une ligne, libellé entier au survol. Le serveur n'a qu'un type pour les deux : « Commerce » seul (maquette) n'est pas servi. |
| E5, E10 | Coche rendue ; « Tableau complet » rangé après la phrase du pied, légende à droite comme la maquette. |
| E7 | Signé avec un manque : « Matériel à commander ». Signé avec 5 / 5 : « Matériel en stock », sans vert. **Écart voulu** : 5 / 5 veut dire que tout est disponible en stock, « à commander » serait faux. |
| E11 | « Équipe non renseignée » dès « Installé » ; « à choisir » avant. |
| E12 | En-têtes, qui restent en haut quand les lignes défilent ; la date est dans sa colonne avec le jour (« jeu. 24 déc. ») et n'est plus répétée par la phrase ; le pied reste visible. |
| E13 | Épingle à la couleur de l'état ; l'état est aussi écrit dans la liste des points. |
| G2 | Entrée ouvre la fiche ; Espace saisit la carte, annoncé au lecteur d'écran. Vaut aussi pour l'ancien Kanban. |
| G3 | Titre filtré « 3 affichés sur 13 », à la largeur du titre plein ; les messages se posent par-dessus le tableau. |
| G4 | « Chargement… » et vue estompée jusqu'à la réponse ; plus de « aucun chantier » pendant l'attente. |
| G5 | L'ancien écran s'ouvre pour la visite, il n'est plus mémorisé. Un choix « Tableau » déjà mémorisé reste lu jusqu'au prochain choix de vue. |
| G6 | Le refus reste jusqu'à « Fermer » ou au glisser suivant. |
| G7 | Bulle masquée (feuille de l'écran) : `MapView.jsx`, partagé, n'est pas à ce lot. |

**Côté serveur, non corrigé ici**
- E8 : les phrases de `etat_carte` (`carte_chantier.py`) ne portent ni jour de semaine ni nom d'équipe ; elles vont encore
  jusqu'à 3 lignes sur une carte.
- E9 : une réserve ouverte n'est dite que si aucun solde n'est à encaisser (`etape_utile`) ; « Mise en service
  aujourd'hui » n'est servie par aucune clé.
- Confirmation du client absente de la liste ; recherche par numéro de série ; puissance de pompe en CV ; montant à
  encaisser pour Planifié et Installé (en construction chez `srv-syntheses` ; l'écran affiche déjà tout montant servi).
- G8 : carte d'Omar Tazi « acompte non reçu » (`etat_et_action`) alors que sa fiche dit « À l'heure ». L'écran
  affiche la phrase servie.

**Contrôles**
- Vrai navigateur (Chromium, 1440 × 900), vrai écran, **réponses serveur simulées** d'après les captures du relecteur :
  menu « Plus » 11 entrées sur 11 au premier plan ; pastilles et tableau immobiles (0 px) avec filtre, résultat vide,
  attente et refus ; Entrée ouvre, Espace saisit, Échap rend la carte ; refus encore lisible après 5,5 s, aucune requête.
  À 390 px : aucun débordement. Fond de carte non chargé (réseau fermé). Captures : `preuves/chantiers-verdict1/`.
- Tests : `src/pages/installations`, `src/features/installations`, `useStatutConfig` : 930 verts, 0 échec ; ShareLink 4 / 4 ;
  eslint 0 ; `check_ownership.py` OK. Un test par écart corrigé dans « Tous les chantiers · verdict 1 », sauf E1, E2, E3,
  E5, E10, G6 et G7, vus au navigateur ou à la capture seulement. Le mode sombre n'a pas été regardé.
- À rejouer sur la pile réelle par un relecteur.

## Garde `check_tests_source_regex.py`

Le test du menu « Plus » lisait la feuille de style. Il est remplacé par `VueParEtape.menuPlus.test.jsx`, qui monte la coque,
le rail et l'écran avec les vraies feuilles, ouvre le menu et compare son rang de peinture à celui de tout l'écran ; ses 11
liens prennent le focus. Rouge si on retire la correction, vert avec. Le menu n'est pas passé dans un portail : `RailChantiers.jsx`
n'est pas à ce lot, et le rang suffit (11 entrées sur 11 vues au premier plan au navigateur).

## CI, garde des couches (`mobile-foundation.test.mjs`)

Le rang du rail était écrit en dur (`2`). Il est ancré au barème : `calc(var(--z-base) + 2)`, même valeur, donc même
empilement. `--z-dropdown` (1000) a été écarté : une carte qu'on glisse (999) serait passée sous le rail. Le test du menu
« Plus » lit maintenant les jetons ; il est toujours rouge sans la règle.

## Verdict 2 (relecteur neuf, pile réelle, tête f731ea1dc)

Travail fait d'après la liste reçue par message : `verdicts-2/Chantiers.md` et `preuve-2/` n'étaient pas poussés à mon dernier
fetch. Mesures au navigateur, réponses serveur simulées, 1440×900, à côté de `Chantiers.dc.html` ouvert dans le même navigateur.
Captures : `lot3/preuves/chantiers-verdict2/`. Pas rejoué sur la pile réelle ; mode sombre non regardé.

| Point | Ce qui a changé | Mesure (écran / maquette) |
|---|---|---|
| 1. Têtes et hauteur | interligne du compteur, pied de page à 20 px, marge basse du tableau retirée | titre y163 / 163 ; sous-titre et montant y183,8 / 183,8 ; colonnes 704 / 704 |
| 2. Ombres | pastilles et bouton Clôturé à l'ombre fine de la maquette ; pastille active sans ombre ; vue active avec la sienne | valeurs de la maquette |
| 3. Milliers | l'espace fine ne mesure que 1,2 px en Archivo 12 px, d'où « 82320 ». Espace insécable ordinaire, sur cet écran seulement (`lib/format.js` est commun, non touché) | 2,4 px |
| 4. Type | « Professionnel » au lieu de « Ind. / Commerce », entier au survol. « Commerce » ou « Industrie » : le serveur ne sert qu'un type pour les deux | une ligne partout |
| 4. Phrases | deux lignes au plus. Les tournures longues prennent les mots de la maquette (« Réception à faire, posé il y a 8 jours », « client à confirmer ») ; le texte servi reste entier au survol ; une phrase inconnue passe telle quelle, coupée à deux lignes | 13 cartes sur 13 sans coupure |
| 4. Dates | jamais coupées ; jour de semaine quand `date_pose` ou `livraison_prevue` confirme la date (« Pose jeu. 24 déc. »), sinon la date seule | |
| 4. Équipe | « Pose jour 2 sur 4 · Équipe Hamza » ; plus de rond vide une fois la pose faite, l'absence d'équipe reste dite au lecteur d'écran | |
| 4. « Tableau complet » | GARDÉ, plus discret. Brief du lot, « Ta mission » : « l'ancien écran et ses gestes (Exporter Excel, Calendrier, Entonnoir) restent joignables (rien n'est supprimé) ». C'est leur seul accès | |
| D2 | survol : « au-dessus de la colonne … » (et « dépôt impossible ») ; dépôt : « en cours d'enregistrement » ; puis l'issue réelle : passé, refusé ou annulé | |
| D3 | une carte non modifiable est un bouton simple, sans `aria-disabled` | |
| D4 | le montant reste sous un filtre ou une recherche. Il porte sur toute l'étape, donc il le dit : « 82 320 DH dus sur l'étape » | hauteur inchangée |
| G6 (tour 1) | le mot « entonnoir » retiré du bandeau de refus | |

**D1, non corrigé : hors de ce lot.** Le dialogue « Passer outre » est celui de tout l'ERP (`src/lib/passeOutre.js`). Il colle
`detail` et `passe_outre_effet`, servis par `regles_etape.py`, puis sa règle fixe. La trace est dite deux fois : « le saut sera
inscrit à l'historique du chantier » (serveur) et « Le geste sera inscrit au journal d'activité » (dialogue).
Proposition : côté serveur, « Le chantier passera par : Matériel commandé, Planifié, En cours, Installé, avec les effets de chaque
étape. » ; côté dialogue, ne garder que « Ce blocage est la règle de l'équipe. Votre passage outre sera inscrit au journal. »

**Côté serveur, dit sans corriger** : « Mise en service aujourd'hui » (Agdal) ; réserve ouverte, numéro de série et CV non servis ;
Omar Tazi rouge sur la carte et « À l'heure » sur sa fiche ; École Al Manar « Solde à encaisser » alors que l'échéance due est celle
de la livraison ; un type distinct pour commerce et industrie.

Contrôles : `src/pages/installations` + `src/features/installations` + `useStatutConfig` 1 062 verts, 0 échec ; après la dernière
retouche (mot « entonnoir »), `src/pages/installations` rejoué seul, 0 échec ; `mobile-foundation` 15/15 ; eslint 0 ;
`check_tests_source_regex` et `check_ownership` OK. Gestes rejoués au navigateur : menu « Plus » 11/11, pastilles immobiles, clavier, refus.
