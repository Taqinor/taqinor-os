# Preuves en direct R86 — Électrique, schéma et « Prêt à envoyer ? » (2026-12-06)

Relecteur neuf, pile de revue seulement : front `http://127.0.0.1:5251`, API `http://127.0.0.1:8041/api/django/`,
compte `anon_admin`, code servi `c1ac88ed8`. Navigateur Playwright (Chromium), 1440 × 900 sauf mention.
Scripts, captures et JSON : `C:/dev/taqinor-pile-revue/tmp/preuves/R86/` (chemins de capture ci-dessous relatifs à ce dossier).
Aucun montant, nom de client ni adresse. Aucun devis envoyé, aucune écriture au catalogue ni aux réglages société.

Constat de montage : les calepinages cités par le plan (1969, 1899, 1997, 2039) n'existent pas sur la pile
(`GET calepinage/calepinages/<id>/` ⇒ 404, `j0.json`) : ce sont des identifiants de production. Les missions renvoient aux
objets de la pile (534, 564, 562, 628, 627, 551, 5) ; à défaut, un objet équivalent est dit tâche par tâche.

| id | verdict | clauses vues, texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|

## Détail par tâche

### ACAL1937 — un seul nombre de points à régler — PROUVEE

- Montage : 1969 n'existe pas sur la pile (404). Lecture seule (aucune écriture ; l'ouverture de l'étape Électrique émet
  d'elle-même `POST evaluer-electrique/`, une évaluation) de deux calepinages existants : 5 (cas du plan : 4 au rail) et
  551 (cas discriminant). Recherche du cas discriminant (`q1937.mjs`, `q1937.json`) : sur les 200 calepinages listés,
  `GET pret-a-envoyer/?etape=electrique` sert pour 551 `nombre_a_regler` = 4 et, sur la ligne `verdict_electrique`,
  13 `points` : l'ancien défaut aurait donc affiché « À compléter : 13 points » contre 4 au rail.
- Gestes (`j1937.mjs`) : ouvrir le calepinage, Guidé, étape Électrique ; lire le rail, la pastille de « Prêt à envoyer ? »,
  la ligne « Dossier électrique » ; cliquer « Réglages avancés » puis « Verdict » ; puis Expert, onglet « Verdict électrique ».
- Lu sur 5 (`1937_5.json`) : rail « Électrique en cours 4 à régler » ; pastille « Prêt à envoyer ? 4 points à régler » ;
  ligne dossier « Dossier électrique À compléter » (sans nombre, comme au constat) ; Réglages avancés › Verdict
  « Dossier électrique : À compléter : 4 points — Aucun motif bloquant ; 4 points restent à compléter : … » ;
  Expert, onglet Verdict électrique : « À compléter : 4 points », rail « 4 à régler ». API : `nombre_a_regler` 4.
  Captures `1937_5_a_guide.png` (rail 4, pastille 4, regardée), `1937_5_c_verdict.png` (Verdict « À compléter : 4 points », regardée).
- Lu sur 551 (`1937_551.json`) : rail « Électrique à faire 4 à régler » ; pastille « 4 points à régler » ; ligne dossier
  « À compléter » ; Réglages avancés › Verdict « À compléter : 4 points » ; Expert « À compléter : 4 points »
  (`1937_551_c_verdict.png`, `1937_551_d_expert_verdict.png`, regardée) — alors que le verdict servi porte 13 points :
  le compte du Verdict suit bien celui du rail.
- Clauses : rail = pastille = Verdict = 4 : vu ; jamais « À compléter : 10 points » (ni 13) au Verdict : vu ; la ligne
  dossier ne porte aucun nombre (« À compléter ») : elle ne contredit pas, elle ne dit pas « 4 » non plus (le plan ne
  demande pas d'y ajouter le nombre : « Hors périmètre : le détail des points »).
- Statut : **PROUVEE**.
- Observation (sans verdict) : au Verdict, « 4 points restent à compléter : » est suivi des phrases du verdict
  électrique lui-même (puissance souscrite, nombre de phases, …), qui ne sont pas les 4 lignes du rail (Dossier,
  Matériel désigné, Chutes de tension, Terre et protections) : le nombre et la liste qui le suit ne parlent pas de la
  même chose (`1937_551_d_expert_verdict.png`).

### ACAL1709 — « Un seul chiffre de production » orange pour un devis récent — PARTIELLE (orange vu ; le bouton de la ligne ne fait rien ; vert NON-JOUEE)

- Montage : 1899 / DEV-202611-0001 n'existent pas sur la pile. Calepinage 473 (« Preuve-R15 B copie 359 », d'un autre
  relecteur, lecture seule ; toute écriture bloquée par le script, `bloque: []`) et son devis 705 (DEV-202612-0034) :
  créé le 05/12/2026, `regles_calcul` 14, statut « accepté », `est_signe` vrai (`1709_473_a.json`).
- API `GET pret-a-envoyer/?etape=documents`, ligne `un_seul_chiffre` : `etat` « a_regler », `valeur` « Le devis retombera
  sur le standard de la ville », `cause` « devis créé après le 21/11 mais resté aux règles d'avant », `geste`
  « Resynchroniser le devis », cible `documents` : la branche n'est plus « info » sans geste.
- Gestes (`j1709.mjs`, `j1709b.mjs`) : ouvrir 473, Guidé, étape Documents ; lire la ligne ; ouvrir son « ? » ; Échap ;
  cliquer le bouton de la ligne.
- Lu à l'écran (`1709_473_a_2_ligne.png`, `1709_473_c_apres_regler.png`, regardées) : groupe « Panneaux », ligne fond
  ambre, triangle orange, « Un seul chiffre de production — Le devis retombera sur le standard de la ville », bouton
  « Régler dans Documents ». La bulle « ? » (`1709_473_b_bulle.png`, regardée) : « devis créé après le 21/11 mais resté
  aux règles d'avant / Vérifie que le devis lié imprimera la production calculée pour cette pose, et pas la production
  standard de la ville. / Resynchroniser le devis / Si ce n'est pas bon : suivez le geste indiqué… ». Le bouton
  « Resynchroniser le devis » existe ailleurs sur la page (en-tête noir en haut à droite, et en bas : 2 occurrences).
- Clause orange : vue (jamais « info » gris sans geste). Clause « avec « Resynchroniser le devis » » : le mot n'est que
  dans la bulle, en gris ; le bouton de la ligne dit « Régler dans Documents ».
- **Défaut D1 (S3) — bouton mort :** sur l'étape Documents, cliquer « Régler dans Documents » de cette ligne ne change
  rien : même URL (`/calepinage/473?onglet=documents`), pas de défilement, rien de surligné, le focus reste sur le bouton
  (`1709b.json` : `focus1` « BUTTON Régler dans Documents cal-pret-regler-un_seul_chiffre », `surligne` []) ; capture
  après clic identique à avant. Attendu : un bouton « Resynchroniser le devis » sur la ligne (ou un clic qui mène au
  bouton d'en-tête). Reproduire : 473 › Guidé › Documents › Panneaux › « Un seul chiffre de production » › « Régler dans
  Documents ».
- Clause verte (« Le devis imprimera la production de cette pose » après resynchronisation) : NON-JOUEE — le seul devis
  de la pile dans ce cas (705) est à un autre relecteur, accepté et signé ; le resynchroniser modifierait un devis signé
  qui n'est pas à moi.
- Réserve (observation) : la ligne invite à resynchroniser un devis déjà accepté et signé ; rien sur la ligne ne le dit.
- Statut : **PARTIELLE**.

