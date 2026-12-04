# Le lot 9 a-t-il été rejoué en direct ? — état des preuves (HEAD 37f9acc0e, 04/12/2026)

Réponse en 5 lignes (tâches de plan CONSTRUITES par le lot 9 = 8, voir « Méthode ») :
1. Le lot 9 a construit 8 tâches de plan (ACAL1253, 1317, 1320, 1720, 1813, 1910, 2012, 2049) ; 11 autres ids de plan sont seulement cités (tableau B).
2. Cochées `- [x]` aujourd'hui : 1 sur 8 (ACAL2049). Les 7 autres sont `- [BLOCKED: code livré … preuve en direct due]` ou `- [ ]`.
3. Prouvées en direct avec enregistrement : 1 (ACAL2049, `2026-12-04-27d1db741.md`, PASS, quatre rejeux sur `dev-lot9`).
4. Construites mais jamais rejouées : 7 (ACAL1253, 1317, 1320, 1720, 1813, 1910, 2012) : aucun enregistrement, aucune dette, aucune trace ne les nomme. Rejouées sans enregistrement : 0.
5. N'exigent pas de preuve en direct : 0 (les 8 lignes portent « Preuve en direct »). Réponse au fondateur : NON, le lot 9 n'a été rejoué en direct que pour le panneau par défaut ; le reste du lot est fusionné sans rejeu.

Chevauchement avec les 127 tâches du lot 10 (`preuves-a-jouer.md`) : aucun pour les 8 construites ; un seul pour les citées (ACAL1331). Les 7 ids à rejouer ne sont donc dans aucune liste de rejeu existante.

## Méthode

- Commits de la branche du lot : `git log --no-merges 7dfec39c3^1..7dfec39c3^2` = 136 commits ; ids extraits des messages entiers (36 ids distincts).
- « Construite » = la tâche est l'objet du commit (sujet ou corps). « Citée » = l'id n'apparaît que comme repère d'un code plus ancien (test, garde, refonte de frontière) ; ces lignes sont au tableau B.
- Enregistrement : champ `couvre:` de `docs/audits/acceptation/ACAL/*.md` ; dette : `_dette.yml` ; trace : `grep -rlw <id> docs/audits/acceptation/ACAL/traces/` (dossier du 04/12 inclus : lot 10 et lot 11). Le texte des traces du 04/12 a aussi été cherché par mots du lot (RIB, historique, Technicien, Calques, négocié, Réviser, panneau par défaut, aperçu, Retenir, Bloquant, liaison DC, Resynchroniser, deux doigts, module posé) : aucune trace ne rejoue autre chose que ACAL2049.
- Ce que le corps de la PR #1566 dit : « Non fait à l'ouverture : rejeu en direct du lot sur la pile de revue … ne pas fusionner avant le rejeu et la relecture finale ». Le seul rejeu retrouvé après coup est celui d'ACAL2049.

## A. Tableau — tâches construites par le lot 9

| id | plan | cochée | preuve en direct exigée | enregistrement ou trace | état |
|---|---|---|---|---|---|
| ACAL1253 | PLAN_AUDIT_CALEPINAGE.md | non (BLOCKED, code livré) | oui (rejeu R3-11 : dupliquer, simuler, même P50) | aucun | JAMAIS REJOUÉE |
| ACAL1317 | PLAN_AUDIT_CALEPINAGE.md (D-ACAL-70) | non (BLOCKED, code livré) | oui (PA2) | aucun | JAMAIS REJOUÉE |
| ACAL1320 | PLAN_AUDIT_CALEPINAGE.md (D-ACAL-73) | non (`[ ]`) | oui (PA2) | aucun | JAMAIS REJOUÉE |
| ACAL1720 | PLAN_AUDIT_CALEPINAGE.md | non (BLOCKED, retirée du lot 7 puis reconstruite au lot 9) | oui (PA2) | aucun | JAMAIS REJOUÉE |
| ACAL1813 | PLAN_AUDIT_CALEPINAGE.md | non (`[ ]`) | oui (PA4, WebKit iPhone 13) | aucun | JAMAIS REJOUÉE |
| ACAL1910 | PLAN_AUDIT_CALEPINAGE.md | non (BLOCKED, code livré) | oui (PA2) | aucun | JAMAIS REJOUÉE |
| ACAL2012 | PLAN_AUDIT_CALEPINAGE.md | non (BLOCKED, code livré) | oui (PA2) | aucun | JAMAIS REJOUÉE |
| ACAL2049 | PLAN_AUDIT_TRANSVERSE.md (D-ACAL-169) | OUI `[x]` | oui | `2026-12-04-27d1db741.md` (`couvre: [ACAL2049]`, PASS) ; trace `traces/2026-12-04/acal2049-panneau-par-defaut.md` | PROUVÉE |

Note : ACAL2049 porte seule D-ACAL-169 ; or D-ACAL-169 est aussi lue par le calepinage, le générateur, les devis C&I et le stock (commits `D-ACAL-169 (…)`). Les quatre rejeux de l'enregistrement couvrent la tâche telle que le plan la décrit ; je n'ai pas relu étape par étape si chaque écran touché (générateur, C&I) y figure.

## B. Tableau — ids de plan seulement cités par le lot 9

| id | plan | cochée | enregistrement, dette ou trace | état |
|---|---|---|---|---|
| ACAL31 | CALEPINAGE | oui | dette gelée ; aucun enregistrement | SANS PREUVE EXIGÉE par ce lot (déjà en dette) |
| ACAL92 | CALEPINAGE | oui | dette gelée ; aucun enregistrement (le lot 9 déplace son corps dans `services.liens`) | SANS PREUVE EXIGÉE par ce lot (déjà en dette) |
| ACAL144 | TRANSVERSE | oui | dette gelée | SANS PREUVE EXIGÉE par ce lot (déjà en dette) |
| ACAL174 | CALEPINAGE | oui | dette gelée | SANS PREUVE EXIGÉE par ce lot (déjà en dette) |
| ACAL264 | CALEPINAGE | oui | dette gelée ; trace de 2026-10-26 la nomme | SANS PREUVE EXIGÉE par ce lot (déjà en dette) |
| ACAL358 | CALEPINAGE | oui | enregistrement `2026-10-26-e5a02b61e.md` (antérieur au lot 9) | SANS PREUVE EXIGÉE par ce lot |
| ACAL343 | DEPLOY | oui | aucun (garde de test mise à jour) | SANS PREUVE EXIGÉE par ce lot |
| ACAL573 | CALEPINAGE | oui | aucun | SANS PREUVE EXIGÉE par ce lot |
| ADEV69 | TRANSVERSE | oui | aucun | SANS PREUVE EXIGÉE par ce lot |
| ACAL935 | CALEPINAGE | non (BLOCKED, preuve due à ACAL1031) | aucun | SANS PREUVE EXIGÉE par ce lot (le lot 9 ne change qu'un libellé de l'écran) |
| ACAL1331 | CALEPINAGE | non (BLOCKED) | trace `lot11-R1a.md` : rejouée, constat DEFAUT (cible 6 panneaux contre 15 posés) ; sans enregistrement ; dans la liste des 127 du lot 10 (R1) | REJOUÉE SANS ENREGISTREMENT (déjà dans la liste du lot 10) |

Le tableau B ne dit pas, ligne par ligne, si le texte de chaque tâche exige une preuve en direct : la mention « Preuve en direct » est présente dans les 20 lignes, le détail n'a pas été lu pour les 11 citées.

## C. Constats du lot sans ligne de plan (pas de case à cocher)

R6-N1, R6-N2, R6-N3, R6-N4, R7-N2, T4-U1-009, T4-X3-016, T4-X7-015, T4-X7-020, T4-X8-012, T4-X8-016, et les décisions D-ACAL-73, D-ACAL-97, D-ACAL-106, D-ACAL-126, D-ACAL-155 (celles-ci rattachées à ACAL1320, ACAL2012, ACAL1317). Aucun n'a de ligne `- [x]` dans `docs/plans/PLAN_AUDIT_*.md`, aucun n'est dans un `couvre:` ni dans une trace. Ce sont des correctifs issus des rejeux des lots 8 et 9 : leur contenu (RIB au PDF du devis final, droits du Technicien, historique du devis public, comptes de l'étape Électrique, calque Électrique, révision d'un devis négocié, module posé au schéma) n'a pas été rejoué en direct non plus ; la seule trace du lot 10/11 qui touche le même sujet est `lot10-rejeu-avant-fusion.md` (PDF de 13 devis), qui dit elle-même ne couvrir aucune tâche cochée.

## D. Ids à rejouer (liste nue)

ACAL1253
ACAL1317
ACAL1320
ACAL1720
ACAL1813
ACAL1910
ACAL2012

(Hors ligne de plan, à rejouer avec : ACAL1331 déjà dans R1 du lot 10 ; les correctifs de la section C.)
