# Lot 93 : brief commun des relecteurs à l'écran

Lis d'abord en entier `docs/audits/l5-calepinage/lot90/brief-relecteur.md` (ERP d'essai `http://127.0.0.1:5260`, copie anonymisée, comptes, captures, interdits). Ce fichier le complète.

## But

Le fondateur veut que ce lot COCHE des tâches. Ta mission : pour chaque tâche de ta liste, rendre un verdict qui permet de cocher ou de corriger tout de suite. Une tâche « PARTIELLE » sans la correction exacte à faire ne sert à rien.

## Code servi

L'ERP d'essai sert la branche `dev-lot93` (tête 25cf6bcdc ou plus récente). Écris en tête de chaque fiche le nom du paquet du front servi (`index-….js`) et l'heure. Ne relivre jamais, ne redémarre rien, aucune commande `docker` ni `ssh`. Tunnel : `bash C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh`.

Deux autres relecteurs s'en servent en même temps : ne touche qu'à TES dossiers (préfixe `CAL93-<ta lettre>`), lecture seule sur tout le reste. Des dossiers déjà simulés existent : 853, 984, 992, 737, 925, 763, 751, et les « CAL90-* », « CAL92-* » (lecture seule). PVGIS est en panne : aucune nouvelle simulation n'aboutira.

## Pour chaque tâche

1. Lis sa ligne COMPLÈTE dans le plan : `cd C:/dev/taqinor-os/.claude/worktrees/focused-fermi-862611 && git grep -n -E "^\s*- \[.{1,90}\] \*{0,2}ACAL<n>\b" -- docs/plans` (jamais de checkout, commit, push, stash). La clause qui compte est « fini quand … » ; s'il y a une « Preuve en direct », joue-la telle qu'écrite.
2. Lis le parcours conseillé, s'il existe : `docs/audits/l5-calepinage/cloud/lot93-A-RAPPORT.md`, section « À rejouer », et `lot93-B-RAPPORT.md`. Lis la fiche précédente de la tâche s'il y en a une : `docs/audits/l5-calepinage/lot92/preuves/L92*-ACAL<n>.md`.
3. Joue CHAQUE clause à l'écran (ou à l'API quand la clause porte sur une réponse), deux passages. Tâche « à la maquette » : capture à la taille de la maquette, posée à côté d'elle (`docs/audits/l5-calepinage/maquettes-v2/`), écarts mesurés en px ; verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT. Seul FIDÈLE permet de cocher (D-ACAL-400). Le « test utilisateur » n'est plus exigé (D-ACAL-398).
4. Verdict par clause : TENUE / NON TENUE / NON JOUÉE, avec la mesure. « NON JOUÉE » doit dire pourquoi et ce qu'il faudrait pour la jouer.
5. Conclusion de la fiche, une de ces trois lignes exactement :
   - `COCHABLE : OUI` (toutes les clauses TENUES, aucune NON JOUÉE) ;
   - `COCHABLE : NON — À CORRIGER : <écran ou fichier, ce qui est attendu, ce qui est vu, mesure>` ;
   - `COCHABLE : NON — BLOQUÉE HORS CODE : <PVGIS, geste en production, décision du fondateur, texte de tâche faux : dis lequel et propose le texte>`.

Ne dis jamais « cochable » pour une clause que tu n'as pas jouée toi-même dans cette session.

## Livrables

- Une fiche par tâche : `docs/audits/l5-calepinage/lot93/preuves/L93<ta lettre>-ACAL<n>.md` (tableau clause | verdict | mesure, puis la ligne de conclusion). Captures `L93<lettre>-*` dans `C:/dev/taqinor-pile-revue/preuves-2812/` (crée le dossier).
- Rends la main dès que tu as jugé 6 tâches (rapport intermédiaire par message de fin), sans attendre d'avoir fini ta liste : l'orchestrateur coche et fait corriger pendant que tu serais relancé sur la suite.
- Rapport final : tableau tâche | cochable OUI / NON | correction exacte ou blocage ; « BLOQUE LA FUSION » (chiffre client faux, donnée perdue, devis envoyé modifié, écran inutilisable, API gelée) à part ; ce que tu as créé sur l'ERP d'essai.

## Interdits

Aucun mot de passe ni jeton dans une sortie ou une fiche (n'imprime jamais `comptes.txt`, un en-tête d'autorisation, un lien de partage complet). Aucun message, e-mail ni WhatsApp. Aucun réglage de société changé. Aucun nom de personne dans les fiches (numéros de dossier seulement).

Bloc d'ancrage : « Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »
