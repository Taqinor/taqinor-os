# Preuves P37 — calepinage L5, étape Toit

Pile de revue 127.0.0.1:5251 / 8041, compte `anon_admin`, 1440 x 900. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P37/` (noms ci-dessous relatifs à ce dossier).

## Montage commun
Les calepinages 1, 9, 12 et les ids de la mission n'existent pas sur la pile (ids <= ~369). Montage : lead « Preuve-P37 montage » (1639) + calepinage 367 = copie du 366 (pan « Toit plat », 10 x 7 m, 22° de départ sans source) ; lead B (1640) + calepinage 368 = copie du 287 (2 pans inclinés 22° sans source, 1 cheminée) ; lead C (1641) + calepinage 369 = copie du 307 (pan plat, 1 cheminée). Un lead = un calepinage ouvert (le serveur refuse un second). Aucune écriture au catalogue ni aux réglages société.

## Sections par tâche
### ACAL1341 — PROUVEE
Montage : calepinage 367 (pan plat, avant : `roofType flat`, `pitchDeg 22`, pas de `pitchSource`, lu par l'API avant le geste). Étape Toit, clic réel sur « Confirmer ».
- (1) Aucun `pitchDeg` > 0 écrit, `roofType: flat` conservé : après le clic et rechargement du document enregistré, l'API `layout/` rend `roofType flat`, `pitchDeg 0`, `pitchSource {mode: plat}` (`1341.json`). « Modifier la pente » : aucun bouton de ce nom sur la carte d'un pan plat (capture `1341_apres_confirmer.png`, carte « Toit plat · confirmé » sans bouton). Clause « Modifier la pente n'écrit rien » prouvée par absence du bouton (rien à cliquer), pas par un clic.
- (2) L'étape Toit lit « Toit plat · confirmé » : capture `1341_apres_confirmer.png` (« Toit plat confirmé sur le pan « Zone 1 » ») et, après rechargement de la page, `1341_rouvert.png` / texte DOM « Toit plat · confirmé ».
