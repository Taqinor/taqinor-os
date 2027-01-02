# Lot 96 : brief commun des relecteurs à l'écran

Lis d'abord en entier `docs/audits/l5-calepinage/lot90/brief-relecteur.md` (ERP d'essai `http://127.0.0.1:5260`, copie anonymisée, comptes, captures, interdits) puis `docs/audits/l5-calepinage/lot93/brief-relecteurs.md` (méthode par clause, verdicts, forme de la conclusion). Ce fichier les complète ; en cas d'écart, c'est lui qui vaut.

## But

Le fondateur veut finir la campagne au plus tôt. Pour chaque tâche de ta liste, rends un verdict qui permet de COCHER ou de CORRIGER tout de suite. Ne rejoue pas ce qu'une fiche précédente a déjà établi TENU sur un code que ce lot n'a pas touché : cite la fiche et passe aux clauses restantes.

## Code servi

L'ERP d'essai sert la branche `dev-lot96` (tête `208fc2314` ou plus récente). Écris en tête de chaque fiche le nom du paquet du front servi (`index-….js`) et l'heure UTC. Ne relivre jamais, ne redémarre rien, aucune commande `docker` ni `ssh`. Tunnel : `bash C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh`.

D'autres relecteurs s'en servent en même temps : ne touche qu'à TES dossiers (préfixe `CAL96-<ta lettre>`), lecture seule sur le reste. Dossiers déjà simulés, en lecture seule : 853, 984, 992, 737, 925, 763, 751, 773, 1253, 1254, 1356, 1359, 1360, 1361, et les « CAL9x-* ». PVGIS est en panne : une simulation neuve n'aboutit que si tu déposes une météo synthétique comme l'ont fait les relecteurs du lot 93 (voir `lot93/preuves/L93L-ACAL2148.md`, en-tête).

## Lire une tâche

Le dépôt du lot est `C:/dev/taqinor-os/.claude/worktrees/lot96` (jamais de checkout, commit, push, stash) :
`cd C:/dev/taqinor-os/.claude/worktrees/lot96 && git grep -n -E "^\s*- \[.{1,400}\] \*{0,2}ACAL<n>\b" -- docs/plans docs/audits/l5-calepinage/T2`

Parcours conseillés : `docs/audits/l5-calepinage/cloud/lot96-A-RAPPORT.md` (sections « À rejouer ») ; fiches précédentes : `docs/audits/l5-calepinage/lot93/preuves/L93L-ACAL<n>.md`. Décisions du fondateur : `docs/audits/decisions.yml` (cherche l'identifiant cité).

## Livrables

- Une fiche par tâche : `docs/audits/l5-calepinage/lot96/preuves/L96<ta lettre>-ACAL<n>.md` (tableau clause | verdict | mesure, puis UNE ligne de conclusion : `COCHABLE : OUI`, `COCHABLE : NON — À CORRIGER : …` ou `COCHABLE : NON — BLOQUÉE HORS CODE : …`). Captures `L96<lettre>-*` dans `C:/dev/taqinor-pile-revue/preuves-0201/` (crée le dossier).
- Rends la main dès que ta liste est jugée, par un message de fin : tableau tâche | cochable OUI / NON | correction exacte ou blocage ; « BLOQUE LA FUSION » à part (chiffre client faux, donnée perdue, devis envoyé modifié, écran inutilisable) ; ce que tu as créé sur l'ERP d'essai.
- Budget : 90 minutes au plus. Si une clause résiste plus de 15 minutes, écris « NON JOUÉE » avec la raison et avance.

## Interdits

Aucun mot de passe ni jeton dans une sortie ou une fiche (n'imprime jamais `comptes.txt`, un en-tête d'autorisation, un lien de partage complet). Aucun message, e-mail ni WhatsApp. Aucun réglage de société changé. Aucun nom de personne dans les fiches (numéros de dossier seulement). Ne dis jamais « cochable » pour une clause que tu n'as pas jouée toi-même dans cette session ou qu'une fiche citée n'établit pas.

Bloc d'ancrage : « Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »
