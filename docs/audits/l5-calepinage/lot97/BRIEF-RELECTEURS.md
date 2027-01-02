# Lot 97 — brief commun des relecteurs à l'écran

Instrument : ERP d'essai `http://127.0.0.1:5260` (copie anonymisée), comptes `anon_*`, mots de passe dans
`C:/dev/taqinor-pile-revue/comptes.txt`. **Ne jamais afficher ce fichier dans une sortie d'outil ni recopier un mot de passe,
un cookie ou un jeton** : lis-le dans un script qui se connecte, rien d'autre. Fichiers de travail dans
`C:/dev/taqinor-pile-revue/tmp/l97<lettre>/`, supprimés à la fin (cookies et jetons compris).

Code servi : branche `dev-lot97` (PR 1843). Rapports des constructeurs, à lire d'abord :
`docs/audits/l5-calepinage/cloud/lot97-A-RAPPORT.md` et `lot97-B-RAPPORT.md`. Fiches du lot 96 :
`docs/audits/l5-calepinage/lot96/preuves/`. Décisions : `docs/claude-memory/calepinage-decisions-fondateur.md`
(D-ACAL-361, 416, 420 à 428).

Règles :
- Tu UTILISES le produit comme un commercial : navigateur piloté, gestes réels, captures. Tu ne modifies aucun fichier du produit.
- Verdict par tâche : « cochable » seulement si CHAQUE clause du « fini quand » de la ligne de
  `docs/plans/PLAN_AUDIT_CALEPINAGE.md` est vue, preuve citée (capture, valeur lue, requête). Sinon « non », avec la clause qui manque.
- Chiffres montrés au client : lis-les à l'écran ET dans le PDF `/proposal`, ils doivent être identiques.
- Objets d'essai : crée les tiens, note leurs numéros dans ta fiche. Ne touche à aucun devis envoyé ou signé.
- Rends UNE fiche `docs/audits/l5-calepinage/lot97/preuves/L97<lettre>-<sujet>.md` par tâche, écrite au fur et à mesure.
- Avant de rendre compte, vérifie chaque affirmation contre une sortie d'outil de cette session. Ne rapporte que ce dont tu peux
  montrer la preuve ; ce qui n'est pas vérifié, dis-le explicitement. Si un test échoue, dis-le avec la sortie.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence
for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Relecteur J — devis et chiffres (cloud A)
1. L96F-2 / ACAL2148 : sur un calepinage avec batterie simulée (resimule-le : une simulation ancienne n'a pas le nouveau bilan),
   le « sans batterie » (MAD/an et années de retour) est le MÊME sur la carte « Tailles », la tuile de l'aperçu, la carte du lead,
   le devis et le PDF. Mesure avant/après l'ajout de la batterie.
2. L96F-3, L96F-4 : texte de Résultats en mode Guidé et Expert quand l'onduleur risque de ne pas démarrer ; libellé « bas de la
   plage de travail » quand la fiche n'a pas de tension de démarrage.
3. ACAL2147 : une étude commerciale de 71 panneaux de 715 Wc affiche 71, à l'écran, au PDF et sur la page web publique du devis
   (lien client) ; essaie aussi 3 autres tailles non rondes.
4. L96F-1, L96F-6 : option batterie qui échoue la première ; « Devis à jour » pendant un choix de matériel en attente.

## Relecteur K — atelier et plan (cloud B)
1. ACAL1720 : numéros des panneaux. Toit de 6 panneaux → imprimé 1…6. Paysage → Portrait → Paysage : les numéros de départ
   reviennent. Un dossier câblé À LA MAIN garde ses numéros ; un câblage automatique ne les protège pas (D-ACAL-426, 427).
   Lis aussi la planche PDF.
2. Défauts H du lot 96 : double-clic de fermeture d'un obstacle (aucun sommet ajouté au toit), « Réessayer » du catalogue visible
   à 1280 et 390 px, sélecteur de lead qui ne relance plus sa recherche.
3. ACAL1833 : « Conforme » en vert et « Voir les valeurs » en or là où l'écran peut les montrer ; dis ce qui reste non montrable.
4. ACAL1286, ACAL1312 : rejoue les specs nommées dans le rapport B (dont `calepinage-atelier-telephone.spec.js -g "ACAL482"` sous
   WebKit et `calepinage-parcours.spec.js` entier) contre l'ERP d'essai ; sortie citée.

## Ajouts après le deuxième tour de cloud A (code servi : 1e7d823a3a)
- Relecteur J, point 5 — L96F-5 : un BROUILLON enregistré avant la règle relit son étude à l'ouverture (carte « Tailles » = tuile) ;
  un devis envoyé ne bouge pas (lecture seule, ne le modifie pas). Point 4 — L96F-6 : « Devis à jour » doit être faux dès
  l'ouverture du dossier quand le brouillon porte un autre matériel, sans passer par l'étape Documents.
- Relecteur K, point 5 — constat G1 : planche d'un plan Paysage serré (72 panneaux) : chaque numéro et chaque repère + / − tient
  dans son panneau, lu sur le PDF de la planche. Point 1 — la mémoire des numéros doit survivre à un enregistrement puis à un
  rechargement de la page.

## Relecteurs L, M, N — acceptations de groupe
Chacun joue UNE ou DEUX tâches « @acceptation » du plan (ta consigne te dit lesquelles). Lis la ligne entière de la tâche dans
`docs/plans/PLAN_AUDIT_CALEPINAGE.md` : elle liste les tâches cochées à couvrir. Pour CHACUNE de ces tâches cochées, lis son
« fini quand » / « Preuve en direct » et rejoue-le sur l'ERP d'essai (capture 1440 × 900 regardée, chiffre relu). Verdict par id :
TIENT / NE TIENT PAS (clause, preuve) / NON REJOUABLE ICI (raison précise : PVGIS en panne jusqu'au 4 janvier, clé de carte absente…).
Une tâche cochée qui ne tient pas est un défaut numéroté, jamais passée sous silence. Ne rejoue pas ce qu'un enregistrement de
`docs/audits/acceptation/ACAL/` daté d'après le 20/12/2026 couvre déjà pour le même id : cite-le.
Fiche : `docs/audits/l5-calepinage/lot97/preuves/L97<lettre>-<ACALxxxx>.md`, un tableau id | clause | preuve | verdict, écrite au fur
et à mesure. Dossier de travail `C:/dev/taqinor-pile-revue/tmp/l97<lettre>/`. Les règles communes du haut s'appliquent toutes.
