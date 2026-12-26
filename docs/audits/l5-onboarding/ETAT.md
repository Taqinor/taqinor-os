# L5 « Prise en main » (onboarding accordé par le Directeur) — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 26/12/2026 par la session cloud du tour 0 · poussé sur `claude/gallant-mendel-qn8nn0`.
**Prochaine action unique** : écrire le contrat de sortie (`contrat-de-sortie.md`) depuis la synthèse et la maquette
v1.2, puis inscrire les tâches dans le plan du propriétaire (unité « parametres »).

## Demande et cadre
- Demande de Reda (26/12/2026), résumée sans la déformer : un L5 sur une nouvelle prise en main que le Directeur peut
  accorder ou non à un nouvel employé ; les meilleures fonctions, bien plus simple à utiliser, très belle ; plusieurs
  tours de recherche dans les forums, des milliers de preuves solides ; une première maquette, puis la suivre ; autant
  de lanes parallèles que possible ; commencer par Commercial et Technicien ; facile à changer quand les fonctions de
  ces rôles changeront, si possible « dynamique » (chaque nouvelle fonction apporte son petit morceau), mais très simple.
- Lecture faite et dite à Reda : « how people like the stock to be » = « comment les gens aiment que la prise en main
  soit » (pas contredit).
- Niveau L5 · régime **MIXTE** lu sur `origin/main@8b8099a44` (P = 5,5 / 14 = 39 % : 1 promesse servie, 9 partielles,
  4 absentes ; détail `inventaire.md`).
- Coût : non mesuré. Session cloud : quota hebdomadaire illisible, aucun instrument de revue → cette session = tour 0
  (recherche, conception, maquettes, contrat, plan). La construction et les tours de relecteurs se font dans des
  sessions neuves, méthode par écran de `.claude/skills/go-deep/L5.md`.
- Poste mesuré : 4 cœurs, 15 Go, 58 Go libres, Docker non démarré.

## Où sont les choses
- Tout vit dans `docs/audits/l5-onboarding/` :
  - `inventaire.md` — l'existant (cinq mécanismes d'accueil, 14 promesses, défauts lus dans le code).
  - `inventaire-gestes.md` — par rôle : droits, écrans, 11 gestes Commercial, 13 gestes Technicien, preuve en base et
    événement du bus pour chacun (existant ou à créer).
  - `recherche/BRIEF.md`, `recherche/R1/` (12 registres), `recherche/R2/`, `recherche/verif/` (contre-vérifications
    par relecteurs neufs), `recherche/SYNTHESE.md` (quand écrite).
  - `conception.md` — proposition v1 (rien n'y est une décision de Reda).
  - `maquettes/` — 14 écrans `.dc.html` + `canvas.json`, `BRIEF-MAQUETTES.md`, `CORRECTIONS-v1.1.md`.
- Maquette en ligne (privée, visible par Reda) : https://claude.ai/artifact/E9MVjETptgs86qRzKVQE9D
- Propriétaire des fichiers `apps/onboarding` : unité « parametres » (`docs/plans/PLAN_AUDIT_PARAMETRES.md`), à
  revérifier avec `scripts/check_ownership.py` avant d'inscrire les tâches.
- Environnement cloud « taqinor-os » : 18 hôtes de recherche ajoutés avec l'accord de Reda (liste dans
  `recherche/BRIEF.md`). `WebFetch` ne les résout pas ; `curl -sL -m 30 -A "Mozilla/5.0"` oui.

## Déroulé
1. Sonde de régime, inventaire de l'existant, inventaire des gestes par rôle.
2. Recherche tour 1 : 12 lanes, 1 839 preuves comptées par script.
3. Contre-vérification V1 (A, B, C, D, E, G) : 179 preuves relues à la source, 168 exactes, 11 proches, 0 introuvable,
   0 fausse ; 6 problèmes de fond et 24 phrases de résumé trop fortes, à corriger dans la synthèse.
4. Conception v1 et 14 écrans de maquette (4 lanes), posés sur le canevas et regardés rendus.
5. Recherche tour 2 : 7 lanes (4 rendues : 565 preuves), contre-vérification V2 (H à L).
6. Corrections v1.1 des maquettes (incohérences entre écrans).

## Décisions de Reda (26/12/2026, recopiées dans `docs/claude-memory/prise-en-main-decisions-l5.md`)
1. Les cinq mécanismes existants sont remplacés par la seule « Prise en main ».
2. Fiche d'exemple d'abord pour le commercial.
3. Le référent valide « Prêt » (le Directeur garde « Valider moi-même »).
4. Texte et image d'abord ; emplacement vidéo caché tant qu'il est vide.
Maquette v1.2 : `maquettes/CORRECTIONS-v1.2.md`.

## Restes connus
- Aucune voix marocaine ou arabophone solide au tour 1 (lane dédiée au tour 2).
- Aucune mesure du délai jusqu'à la première vente solaire.
- Chiffres primaires RH des petites entreprises : sites fermés à la lecture automatique.
- Rien n'est construit ; rien n'est en ligne.
