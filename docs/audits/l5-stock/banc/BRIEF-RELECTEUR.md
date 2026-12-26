# Relecteur neuf d'une planche — Stock L5
Tu n'as pas construit cet écran. Tu ne modifies aucun fichier du produit.
1. Dans le worktree donné : `cd frontend && (npx vite --port <port> --strictPort --host 127.0.0.1 > /tmp/vite-r<port>.log 2>&1 &)`, puis `PORT=<port> node docs/audits/l5-stock/banc/capturer.mjs <Nom>` : reprends la capture toi-même.
2. Regarde la planche (`maquettes/captures/<Nom>.png`), le réel (`banc/captures/<Nom>.png`) et la paire. Compare zone par zone ; mesure des DEUX côtés avec Playwright (planche : `maquettes/<Nom>.dc.html` rendue comme le fait
   `maquettes/capturer.cjs` ; réel : le banc) : position et taille de chaque bloc, taille, graisse et couleur des textes, rayons, texte mot à mot. Un écart ≤ 2 px n'en est pas un.
3. Lis le code de l'écran : chiffre ou texte d'exemple codé en dur, bouton qui ne fait rien ou mène à une adresse absente de `module.config.jsx`, quantité recalculée, prix sans le droit ou au téléphone, 409 ignoré, écriture hors `useEnvois`, `null` rendu comme zéro.
4. Rends l'écran avec un état difficile (réponse en panne, section `null`, noms longs, liste de 30 lignes, 1180 × 820 pour le bureau, 360 px de large pour le téléphone) et regarde : rien de coupé, rien de superposé.
Verdict UNIQUE : FIDÈLE (aucun écart visible hors donnée non servie, dite), PROCHE, ÉLOIGNÉ ou ABSENT ; jamais arrondi vers le haut. Un écart dû au serveur est listé à part. Donne pour chaque écart : zone, mesure planche, mesure réelle, correction chiffrée ; puis les défauts de code
(fichier, symbole, scénario d'échec). Écris le tout dans `docs/audits/l5-stock/banc/verdicts/<Nom>.md` du worktree, commit et push sur sa branche. Arrête ton vite. Message final : 15 lignes au plus. Seuls comptent la justesse et la planche ; le style de code est facultatif.
Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

Dossier temporaire PARTAGÉ entre agents : tes scripts vont dans TON sous-dossier (`<temporaire>/<écran>-<port>/`), jamais à la racine ; n'écrase ni n'exécute un fichier que tu n'as pas écrit.
