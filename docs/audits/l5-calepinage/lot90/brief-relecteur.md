# Brief — preuves à l'écran du lot 90 (calepinage L5, 27/12/2026)

But : dire, pour chaque tâche de TA liste, si son « fini quand » est TENU sur le produit réel. Tu ne modifies AUCUN fichier du dépôt hors de ton dossier de preuves. Tu ne cherches pas d'autres défauts : un défaut croisé tient en une ligne à la fin de la fiche.

## Le produit
ERP d'essai du serveur, par tunnel : http://127.0.0.1:5260 (écran) et http://127.0.0.1:5260/api/django/ (API, `POST /api/django/token/`). Si le tunnel est tombé : `bash C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh`. Code servi : f3f422e05 (= main pour le calepinage). Copie ANONYMISÉE, aucune clé réelle.
- Comptes `anon_*` : `C:/dev/taqinor-pile-revue/comptes.txt` (ne recopie jamais un mot de passe ailleurs, ni dans une fiche).
- Tu peux créer / modifier des dossiers d'essai (préfixe de nom « CAL90-<ta lettre> ») ; ne supprime rien que tu n'as pas créé ; ne change aucun réglage de société sans le remettre ; ne redémarre rien, ne livre aucun code. Un autre relecteur s'en sert en même temps.
- JAMAIS la production (api.taqinor.ma, taqinor.ma). Aucun message envoyé à un numéro ou une adresse.
- La source météo PVGIS est EN PANNE : toute simulation NEUVE échoue (« La source météo ne répond pas »). Une clause qui exige une simulation neuve = « NON JOUÉE — PVGIS », n'insiste pas. Cherche plutôt un dossier déjà simulé.
- Code en lecture : ce dépôt (`C:\dev\taqinor-os\.claude\worktrees\focused-fermi-862611`).

## Tes tâches
Texte complet : `docs/audits/l5-calepinage/lot90/tri/taches-non-cochees.txt` (une ligne par tâche, très longue : `grep -E "\] \*{0,2}ACAL<n>\b" … | cut -c1-6000`). Ce que le tri a déjà établi par tâche : `docs/audits/l5-calepinage/lot90/tri/tri-sans-fiche.md` et `tri/clauses-manquantes-2612.txt` (grep ton identifiant). Fiches du 26/12 quand elles existent : `C:/dev/taqinor-pile-revue/preuves-2612/lot88/ACAL<n>.md`.

## Méthode
1. Découpe le « fini quand » en clauses numérotées. Ne rejoue que les clauses encore NON TENUES ou NON JOUÉES (les autres : « tenue le 26/12, fiche lot88 »), sauf si la tâche n'a pas de fiche.
2. Preuve la moins chère qui prouve vraiment : clause serveur → appel API, sortie collée ; clause d'écran → navigateur (Playwright, 1440 × 900 sauf taille dite par la tâche), capture enregistrée ET regardée ; clause « un test existe » → nom du test + lecture (non rejoué).
3. Chaque clause d'écran est jouée DEUX fois (second passage après rechargement) ; note la mesure (px, texte exact, code HTTP).
4. 20 minutes par tâche au plus ; au-delà « NON PROUVÉE », raison en une phrase.
5. Au plus 120 appels d'outils ; lectures et commandes groupées.

## Ce que tu rends
Un fichier par tâche, écrit DÈS qu'elle est jugée : `docs/audits/l5-calepinage/lot90/preuves/ACAL<n>.md` ; captures dans `C:/dev/taqinor-pile-revue/preuves-2712/` (hors dépôt : crée le dossier), nommées `ACAL<n>-<k>.png`.
```
# ACAL<n> — PROUVÉE | PARTIELLE | NON PROUVÉE | HORS DE PORTÉE   (ERP d'essai, code f3f422e05, <date heure>)
Clause 1 : <texte court> → TENUE / NON TENUE / NON JOUÉE — passe 1 : … ; passe 2 : … (dossier d'essai, capture, mesure)
Défaut croisé (une ligne, facultatif) :
```
« PROUVÉE » exige TOUTES les clauses tenues, preuve rejouable. Dans le doute : PARTIELLE. Aucun nom de personne réelle dans une fiche. Réponse finale : tableau `tâche | verdict | clause manquante`, 12 lignes au plus.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
