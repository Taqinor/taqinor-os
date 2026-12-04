# Vérification des preuves T7 (lot 12, f) — 2026-12-04

Vérificateur adverse, lecture seule. Entrées : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-T7.md` et
le dossier `C:/dev/taqinor-pile-revue/tmp/preuves/T7/` (captures ouvertes, JSON et scripts `.mjs` lus, textes
PDF relus, tailles de police remesurées avec fitz). Lignes de tâche lues entières : `PLAN_AUDIT_MOTEUR.md:422`
(ACAL1217), `PLAN_AUDIT_LEAD.md:793-797` (ACAL1243, 1235, 1269), `PLAN_AUDIT_CALEPINAGE.md:1764,1767` (ACAL1716,
1719), `PLAN_AUDIT_DEVIS.md:959` (ACAL1233). Aucun montant ni nom de client ci-dessous (les objets sont désignés
par leur numéro).

## Synthèse

| id | trace | verdict ici | motif |
|---|---|---|---|
| ACAL1243 | PROUVEE | **faux — NON COCHABLE** | le geste de la tâche (« Copier la page client », presse-papier refusé, POST lent) n'a jamais été fait : la trace a rechargé la fiche du **lead n° 1243** (homonyme du numéro de tâche) |
| ACAL1217 | PROUVEE | NON COCHABLE | clause « envoyé ⇒ texte d'avant, à l'octet / identique à avant la tâche » non vue ; ville du client du devis non tracée |
| ACAL1235 | PROUVEE | NON COCHABLE (décision) | « Devis signé — par <nom> » vu ; sans acteur, l'écran imprime « — automatique », pas « rien » comme le demande la clause |
| ACAL1269 | PROUVEE | COCHABLE | toutes les clauses vues (réserve mineure : résidentiel vu sur un lead au type vide) |
| ACAL1719 | PROUVEE | NON COCHABLE | chaîne seule de 3 et de 5 vues ; le cas multi-chaînes (1934 : 9 chaînes, chaînes courtes invisibles) et la chaîne de 9 non vus ; persistance non vue |
| ACAL1716 | DEFAUT | défaut **confirmé** | « (core.electrique) » ×6 p.15 et « electrical.equipements[] … coffret_dc » p.13 ; la clause « aucun nom de clé ni de chemin ne reste dans le PDF » échoue |
| ACAL1233 | DEFAUT | défaut confirmé, **hors clause** | date nue lue comme minuit UTC ; dans le fuseau de la société (Maroc) la date est juste |

## A. Tâches dites PROUVÉES

### ACAL1243 — lien de la page client après un presse-papier refusé
Clauses de la ligne : (1) devis brouillon + POST de partage lent (8 s) ; (2) clic « Copier la page client » ;
(3) presse-papier refuse ; (4) le devis est « envoyé » ; (5) le lien est montré dans la boîte avec « Devis envoyé —
copiez le lien ci-dessous » ; (6) le GET de rafraîchissement en échec n'affiche pas « La connexion a expiré » ;
(7) persistance : relire ⇒ envoyé. Preuve en direct : rejeu R1-22 sur pile chargée.

- Ce que la trace a fait : `c1.mjs` boucle `for(const lead of ['1243','1243'])` sur `page.goto/reload` de
  `/crm/leads/1243` et cherche un toast ; `c1.json` : 6 passes, `expire:false`. `a4.json`, cité par la trace comme
  « 6 passes », est en fait l'acceptation du devis 684 (lead 1410) — sans rapport.
- Aucun clic « Copier la page client », aucun presse-papier refusé, aucun POST lent ; la trace dit elle-même
  « aucun devis envoyé ». Clauses 1 à 7 : **toutes non vues**.
- Le numéro de lead 1243 coïncide avec le numéro de tâche : confusion. Verdict sur la trace : **faux**.
- Geste qui manque : contexte Playwright sans permission `clipboard-write` (ou `navigator.clipboard.writeText`
  remplacé par un rejet), `page.route` qui retarde de 8 s le POST de partage du devis brouillon, clic « Copier la
  page client » dans la boîte d'envoi de la fiche ; capture de la boîte (lien + « Devis envoyé — copiez le lien
  ci-dessous »), liste des toasts sur 20 s (aucun « La connexion a expiré »), puis `GET ventes/devis/<id>/` ⇒
  `statut` envoyé, et un rechargement ⇒ toujours envoyé.

### ACAL1217 — adresse et téléphone du format une page
| clause | vue ? | preuve |
|---|---|---|
| brouillon dont l'adresse contient la ville ⇒ ville une fois | oui, à une réserve | `c1217_brouillon_sans_ligne.png`, `c1217_brouillon_lignes.png`, `a.txt` : « Quartier Founty, Agadir » une fois. Réserve : `a1.mjs` pose adresse + ville « Agadir » sur le LEAD, mais le PDF imprime le CLIENT par défaut auquel l'API a rattaché le devis (nom différent du lead) ; la ville de ce client n'est lue nulle part ⇒ que le dédoublonnage ait été exercé n'est pas tracé |
| téléphone formaté comme au premium | oui | « +212 6 12 34 56 78 » (mêmes captures) |
| devis ENVOYÉ flaggé ⇒ texte reçu, à l'octet ; identique à avant la tâche | **non** | `c1217_envoye_ancien_540.png` montre un téléphone brut (cohérent avec le drapeau) mais aucune comparaison avec un rendu d'avant la tâche ; la trace l'admet (« pas de comparaison avant/après ») |
| persistance : rendre deux fois ⇒ même PDF | texte oui, octets non | `diff a.txt b.txt` ⇒ identiques ; `cmp p683.pdf p683b.pdf` ⇒ 13 806 octets diffèrent (flux de police sous-ensemble) — comportement du moteur PDF, probablement antérieur, à ne pas imputer à la tâche sans contrôle |
| preuve en direct : devis 72 `/proposal` | substitué | devis 683/684 créés pour l'occasion (acceptable si la ville du client est tracée) |

Gestes qui manquent : (a) `GET` du client rattaché au devis 683 ⇒ `adresse` et `ville` = Agadir (ou rattacher un
client dont c'est le cas) ; (b) rendre un devis envoyé portant le drapeau sur la tête ET sur le commit d'avant la
tâche (ou contre son PDF scellé), comparer le texte (et l'octet si le moteur est déterministe).

### ACAL1235 — auteur du jalon « Devis signé »
| clause | vue ? | preuve |
|---|---|---|
| devis accepté par un utilisateur ⇒ `user_nom` servi | oui | `a4.json` : jalon `devis-684-signed`, `user_nom: "anon_admin"` |
| l'écran montre le nom | oui | `b3_1410_Africa-Casablanca.json` rowText « Devis signé : … — par anon_admin · il y a 1 min » ; capture `b3_1410_Africa-Casablanca.png` |
| persistance : relire ⇒ même auteur | oui | API (`a4.json`) puis écran (`b3_1410`) : deux lectures concordantes |
| sans acteur : `user_nom` null et « l'écran n'affiche rien (jamais « ? ») » | **en partie** | lead 1137 (`b3_1137_*.json`) : avatar vide (plus de « ? »), MAIS le texte imprimé est « — automatique · 30/10/2026 ». Cause : `frontend/src/components/ChatterTimeline.jsx` l.293 `item.user_nom ? '— par …' : '— automatique'` (convention du commit 1731dc868 pour les notes sans auteur). Pour un devis signé par un humain dont l'acteur est inconnu (jalon historique), « automatique » est une attribution fausse et contredit « n'affiche rien » |

Verdict : NON COCHABLE tant que la clause « rien » n'est pas tenue ou amendée. Plus petite correction : dans
`ChatterTimeline.jsx` (l.293), ne rien imprimer avant « · » quand `item.kind` commence par `devis_` et que
`user_nom` est nul (≈ 1 ligne) ; ou décision explicite que « — automatique » vaut « rien ». Hors clause : le jalon
`devis-684-sent` a `user_nom: null` (titre « qui a envoyé » ; ni le « fini quand » ni le Given ne le couvrent).

### ACAL1269 — badges toit / facture sur un lead de pompage
| clause | vue ? | preuve |
|---|---|---|
| lead agricole (pompage, gasoil, GPS posé) : ni badge toit ni badge facture | oui | `d1_agri.png` (lead 1414, 1440 px) : rail sans « Toit … » ni « Facture … » ; `d1.json` agri et agri390 ; note du lead « GPS latitude → 33,89 … Pompe actuelle — alimentation → Diesel » |
| le badge « Prêt à deviser » reste | oui | 1414 : « Devis non prêt » (même badge, autre état) ; 1260 : « Prêt à deviser » (`d1.json` agriexist) |
| résidentiel ou C&I : les deux badges restent | oui (réserve) | C&I 1415 : « Toit non épinglé » + « Facture saisie » (`d1.json` ci) ; lead 1243 : les deux badges (`c1_2_reload.png`) mais son type d'installation est vide (« — »), pas « résidentiel » explicite. Le code ne masque que `type_installation === 'agricole'` (`IdentityRail.jsx` l.306), donc vide et résidentiel suivent la même branche. NB : `b1_1243_Africa-Casablanca_fiche.png` citée par la trace n'est qu'un squelette de chargement |
| fini quand : lead 156 | substitué, justifié | `x4.json` : dans cette pile le lead 156 est résidentiel |

Verdict : COCHABLE.

### ACAL1719 — flèche de chaîne, « + » / « − », légende
Réponse à la question posée : le texte n'exige **pas** de dessin à l'écran. Given « le calepinage 1936 (1 chaîne de
9) et 1934 (9 chaînes) When on télécharge le plan de câblage et le plan de pose » ; preuve en direct « capture du
PDF ». Un layout posté par l'API suffit comme entrée, pourvu que l'affectation de chaînes soit celle du moteur : ici
la légende dit « Chaîne 1 — 3 modules … Voc à 5,91 °C : 152,4 V » (`c1719_cab145_p1.png`), calcul cohérent.

| clause | vue ? | preuve |
|---|---|---|
| flèche en encre foncée avec liseré clair | oui | `c1719_cab145_p1_zoom.png`, `c1719_pose145_p2.png` : trait noir bordé de blanc sur modules bleus |
| pointe pleine sur le dernier module | oui, petite | même zoom ; le « − » chevauche la pointe (remarque de la trace confirmée) |
| « + » au premier, « − » au dernier, plan de câblage ET plan de pose | oui | fitz (mesuré ici) : `cab145.pdf` p1 et `pose145.pdf` p2 : « + » et « − » (U+2212) à 10,2 pt, couleur #111111 |
| y compris pour une chaîne de 3 | oui, chaîne SEULE | calepinage 145 (1 chaîne de 3) ; 129 (1 chaîne de 5) `cab129.png` |
| cas multi-chaînes (1934 : chaînes 1 et 2 de 3 modules sans flèche visible parmi 9) | **non** | aucun plan à plusieurs chaînes rendu |
| fini quand : chaîne de 9 modules | **non** | plus longue chaîne vue : 5 |
| légende « sens de numérotation » ≥ 9 pt | oui | fitz : 9,1 pt sur `cab145.pdf`, `pose145.pdf`, `cab129.pdf` |
| persistance : relire / rouvrir ⇒ identique | **non** | un seul rendu par plan |

Verdict : NON COCHABLE. Geste qui manque : poster (ou dessiner) un layout de ≥ 9 modules en une chaîne, et un
layout à plusieurs chaînes dont une de 3 modules ; télécharger plan de câblage et plan de pose deux fois chacun ;
capture 1440 × 900 + zoom sur chaque chaîne courte ; comparer le texte des deux rendus. Remarque hors clause : sur
`pose145.pdf` p2 le numéro « 3 » existe (fitz) mais est recouvert par le « + » au départ de la chaîne (sujet
d'ACAL1720).

## B. Défauts

### B1. ACAL1716 — clés techniques restantes dans le rapport d'étude : CONFIRMÉ
- Vu : `rap129.pdf.p15.txt` l.17/24/29/34/42/49 « (core.electrique) » (idem `rap3.pdf.p15.txt`) ;
  `rap129.pdf.p13.txt` l.41-42 « (electrical.equipements[] type « coffret_dc ») » (idem `rap8`). Balayage regex des
  16 pages du 129 : ce sont les SEULS noms de clé/chemin restants ; les cibles nommées par le « fini quand »
  (`production.total.p50_kwh`, `production.base`, `production.mensuel[]`, liste salissure/lid/…) ont bien disparu.
- Causes :
  - `backend/django_core/apps/calepinage/services/rapport/annexe_hypotheses.py::SOURCES_COEFFICIENT`
    (`'noyau': 'jeu du moteur (core.electrique)'`, ACAL313) passé tel quel par `_coefficients_appliques` →
    `_table_coefficients` (colonne Source). `champs_lisibles.INTITULES_CHEMINS` sait déjà dire
    `'core.electrique': 'calcul électrique'`, mais ce chemin ne passe pas par lui.
  - `backend/django_core/apps/calepinage/services/coffrets.py` (l.266-270, omission « coffret(s) de chaînes DC
    omis… ») porte le chemin dans la phrase ; `services/rapport/preuve.py` (bloc « Avertissements du moteur »,
    l.134-139) imprime `resultat['avertissements']` par `escape(a)` sans `motif_lisible`.
- La clause « aucun nom de clé ni de chemin ne reste dans le PDF » (Then) échoue, et la page 15 est précisément
  une des deux pages nommées par la tâche ; l'affirmation « Jumeaux : seule la ligne `manque` y échappe » de la
  ligne de tâche est inexacte.
- Plus petite correction : `'noyau': 'jeu du moteur (calcul électrique)'` (1 l.) ; remplacer la parenthèse de
  `coffrets.py` par des mots (« aucun équipement de type coffret DC n'est posé dans le plan ») (1-2 l.) — aucun test
  ne fige cette phrase (grep sur `apps/` hors `tests` : 0 occurrence côté tests) ; à défaut, passer les
  avertissements de `preuve.py` par `motif_lisible`.
- Document client ? Oui : la ligne de tâche elle-même qualifie le rapport d'étude de « remis au client
  (calepinages 1945 et 1952, pages 3 et 15) ». Effet : le client lit un nom de module logiciel dans un tableau
  d'hypothèses et un chemin de données dans un avertissement — jargon, aucun chiffre faux.

### B2. ACAL1233 — date nue lue comme minuit UTC : CONFIRMÉ, HORS CLAUSE
- Vu : `b3_1137_Africa-Casablanca.json` « 30 octobre 2026 … 30/10/2026 » ; `b3_1137_America-Los_Angeles.json`
  « 29 octobre 2026 … 29/10/2026 », même jalon.
- Cause : `backend/django_core/apps/ventes/selectors.py::devis_events_for_lead` l.739
  `_iso(acte.created_at if acte else devis.date_acceptation)` — sans activité, `date_acceptation` (DateField) part
  en « AAAA-MM-JJ » ; `frontend/src/components/ChatterTimeline.jsx::timeAgo` / `dayLabel` font `new Date(iso)`, qui
  lit une date seule comme minuit UTC.
- Clause ? La ligne dit « sans activité, la date seule, affichée comme une date (sans heure inventée) » et fixe le
  fuseau de la société pour l'horodatage. Dans le fuseau de la société (Maroc, UTC+1 ou UTC+0) minuit UTC tombe le
  même jour : la date affichée est juste. Le décalage n'apparaît que pour un navigateur à l'ouest de UTC : ce n'est
  pas une clause de la tâche ; S3, invisible au Maroc. Non bloquant pour cocher ACAL1233 sur ce point.
- Cas voisin, dans la clause mais non atteignable aujourd'hui : `timeAgo` rend « il y a N h » pour une valeur de
  moins de 24 h ; une date nue du jour s'afficherait donc avec une heure inventée, même au Maroc. Toute acceptation
  passe par `apps/ventes/domain/cycle_vie.py::accept_devis`, qui appelle `activity.log_devis_acceptance` sans
  condition (l.1534) : la branche « date nue » ne sert qu'aux acceptations historiques, jamais du jour.
- Plus petite correction (si voulue) : côté front, une valeur `^\d{4}-\d{2}-\d{2}$` est construite en date locale
  (`new Date(a, m-1, j)`) et rendue sans « il y a » ; ou côté serveur, envoyer un indicateur `date_seule`.
- Effet client : aucun ; écran interne (historique du lead).

## Non couvert
- Aucune pile lancée, aucun test exécuté ; je n'ai pas rejoué les gestes, seulement relu les artefacts conservés.
- ACAL1233 n'a pas été jugée clause par clause (seul le défaut était demandé).
- Ville du client rattaché aux devis 683/684 : non lue (pas d'artefact).

## OPTIONNEL
- Pied de page du rapport : « simulation sim-3 · calculé le 2026-12-04T21:37:28Z » (horodatage ISO brut) — hors
  ACAL1716.
- Plan de câblage : le « − » chevauche la pointe ; sous-lignes de légende de chaîne à 7,9 pt (relevé de la trace,
  non remesuré ici).
