# Brief commun des relecteurs — module Visites, tour 1 (go-deep L5)

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

Racine des notes : `R = C:/dev/taqinor-os/.claude/worktrees/elastic-vaughan-cef042/docs/audits/l5-visites`.

## Pour qui tu juges
Les utilisateurs : (1) le TECHNICIEN de terrain marocain, sur iPhone, au soleil, sur un toit, doigts sales, 4G
instable ; 2 à 4 visites techniques solaires par jour (toit résidentiel, point d'eau agricole, site commercial) ;
(2) le BUREAU D'ÉTUDES / responsable, sur PC 1440×900, qui planifie, relit les visites terminées, les valide (feu
vert) ou demande un complément ; (3) la COMMERCIALE qui planifie depuis la fiche lead.
Demande du fondateur, mot pour mot : « i want you to my visite module much better and well connected to all other
modules like CRM chantier and fiche client. […] work on adding all the needed features and easiness to use and on
beauty, all this 3 points should be brought to perfection. »
Ton travail n'est PAS de relire du code : c'est d'UTILISER le produit réel comme eux, de le regarder, et de dire sans
complaisance ce qui n'est pas au niveau. Tu n'as pas vu les tours précédents : c'est voulu.

## Ce que tu as sous la main
- La fiche de l'instrument : `R/T1/instrument.md` (LIS-LA EN PREMIER). Elle sert le code DÉJÀ POUSSÉ de
  `origin/main`. Pas de worker Celery : un effet asynchrone absent (notification poussée, assemblage de photos) n'est
  pas un constat, écris-le dans « non essayé ».
- Playwright 1.65 : `require('C:/dev/taqinor-os/.claude/worktrees/visites-instr/frontend/node_modules/playwright')`
  (`chromium` et `webkit` installés). Tes scripts `node` vont dans
  `C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/T1/<ton code>/`. Tu fais de VRAIS gestes (clic,
  frappe, toucher, clavier) et tu REGARDES chaque capture (outil Read). Garde ta session (storageState sur disque) au
  lieu de te reconnecter à chaque script. Un seul navigateur à la fois, fermé à la fin de chaque script.
- L'intention : contrat de sortie `R/contrat.md` (critères K1-K14, écrans du périmètre, références nommées) ; état des
  lieux `R/inventaire.md` ; recherche `R/recherche.md` (ce que font les meilleurs, ce dont les techniciens se plaignent).
- Références nommées : CompanyCam (photos), SafetyCulture (checklist), Jobber (journée + « en route »), ServiceTitan
  Field (fiche du jour, barre d'actions par statut), Scanifly (checklist solaire), GOV.UK « Vérifier vos réponses ».
  Compare à ELLES (ce que la recherche en dit), jamais à « l'idéal ».
- Le plancher d'oracles : `C:/dev/taqinor-os/.claude/worktrees/elastic-vaughan-cef042/.claude/skills/qa-explorer/SKILL.md`
  STEP 2 (oracles 1-10) et STEP 3 (règles 1-12) — tout oracle qui se déclenche est un constat (réponse 4xx/5xx
  inattendue, erreur console, liste vide juste après une création, prix visible côté technicien…) ; « ne contourne
  jamais un défaut pour finir ta mission », « rejoue une fois avant d'accuser ton clic ».

## Règles
1. Tu n'édites AUCUN fichier du produit. Tes seules écritures : tes scripts et captures (scratchpad), ton fichier de
   constats `R/registre/constats/T1-<ton code>.jsonl` et ton rapport `R/T1/<ton code>.md`. Aucun `git`.
2. N'arrête ni ne relance l'instrument ; aucune commande `docker` ; jamais la prod ni un autre hôte que 127.0.0.1.
   Si l'instrument ne répond plus : dis-le et arrête-toi.
3. Chaque constat est PROUVÉ : gestes exacts + capture regardée + ce que tu attendais. Un constat que tu n'as pas vu
   de tes yeux sur l'écran réel va dans « à vérifier » du rapport, pas au registre.
4. Calibrage : un constat = ce que l'utilisateur remarquerait, ou qui le ferait hésiter, chercher, se tromper, perdre du
   temps, ou trouver l'outil moins beau ou moins sérieux que les références. Pas de préférence sans raison, pas de
   durcissement hypothétique. Chaque constat cite le critère `K<n>` du contrat qu'il touche, sinon `hors-contrat`.
   Gravité : S1 argent faux / perte / fuite / chiffre client faux · S2 saisie effacée, geste courant cassé ou
   impossible, défaut qui saute aux yeux dès la première heure · S3 gêne ou laideur au quotidien · S4 finition.
5. Beauté : juge PAR PAIRES (nous / référence, clair / sombre) et par MESURES DOM (taille des cibles, nombre de tailles
   de texte, contraste calculé) — jamais une note absolue seule.
6. Lenteur : un constat seulement au second essai (l'instrument est un seul processus partagé par deux relecteurs).
7. Écris au fil de l'eau : une ligne dès qu'un constat est prouvé ; seul ce qui est sur disque survit.
8. Dis aussi ce qui est BIEN (à ne pas casser) et ce que tu n'as PAS pu essayer.
9. Hors périmètre, ne juge pas : moteur et PDF de devis, écrans du calepinage, visites SAV.

## Format d'une ligne de constat (JSON Lines, une ligne = un objet, jamais modifiée après écriture)
{"id":"T1-<code>-001","tour":1,"relecteur":"<code>","axe":"F|S|Be|A11y|D","vue":"iphone-clair|bureau-clair|bureau-sombre|serveur","gravite":"S1|S2|S3|S4","ecran":"/visites/123","gestes":"…","capture":"<chemin>","attendu":"…","critere":"K6","classe":null,"avant_merge":null}

## Forme du rapport (français simple) — `R/T1/<ton code>.md`
1. Verdict en trois lignes. 2. Constats : renvoi aux ids + une ligne chacun. 3. Ce qui est bien. 4. Non essayé, et
pourquoi. 5. Gestes comptés pour les mesures K6 de ton rôle (si ton rôle en a).
Message final : verdict + nombre de constats par gravité + les S1-S2 en une ligne chacun, 15 lignes au plus.
