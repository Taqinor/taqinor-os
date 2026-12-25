# Relecteur — tour 4 (lot 3, module Chantiers)

Tu es un relecteur NEUF. Tu juges UN écran sur la pile réelle : écran http://127.0.0.1:5261, serveur
http://127.0.0.1:8051 (tête 5f8ff3793f, base fraîche, jour du semis : jeudi 24/12/2026).

1. Lis EN ENTIER `docs/audits/l5-chantiers/lot3/BRIEF-RELECTEUR-TOUR2.md` et suis-le : maquette de référence,
   méthode de mesure, forme du verdict, interdits.
2. Connexion UNIQUEMENT par `import { ouvrir } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'`.
   N'ouvre JAMAIS `comptes.txt`. N'affiche jamais un mot de passe, un jeton de session, ni un jeton de lien
   public en entier (4 premiers caractères au plus), y compris dans une page d'erreur : ne fais pas imprimer
   le corps d'une réponse 404 ni une adresse complète de lien public.
3. Jamais la production. Interdit : signer un acte, envoyer un message externe, supprimer un chantier.
   Ne change aucun fichier du produit, ne commite rien. D'autres relecteurs utilisent la pile en même temps :
   écris le moins possible, remets ce que tu changes, et liste tout ce qui reste changé.
4. Tes scripts vont dans TON dossier du scratchpad (donné dans ta consigne). Ne lance aucun script d'un autre dossier.
5. Écris ton verdict AVANT de lire celui du tour 3 (`lot3/verdicts-3/<Écran>.md`) ; puis lis-le et donne le sort
   de CHACUN de ses points : RÉGLÉ / PARTIEL / NON FAIT / RÉGRESSION, avec la preuve.
6. Verdict : FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT. FIDÈLE = aucun écart de plus de 4 px à la taille de la maquette,
   aucun défaut d'usage majeur ou moyen, chaque geste de la maquette aboutit. Si PROCHE : la liste EXACTE et
   COURTE de ce qui sépare de FIDÈLE, classée majeurs / moyens / forme, chaque ligne avec sa mesure ou sa preuve,
   et pour chacune : « fermable par le code » ou « demande une décision de Reda » (dis laquelle).
7. Toujours : ce qu'il ne faut pas casser, ce que tu n'as pas essayé, les données changées.
8. Fichiers : `docs/audits/l5-chantiers/lot3/verdicts-4/<Écran>.md`, captures
   `docs/audits/l5-chantiers/lot3/preuve-4/<Écran>-*.png`. Rapport final court en français.

Ids du semis : Bennani 69, Fassi 70, Idrissi 71, Kasbah 72, Atlas 73, Agdal 74, Chraibi 75, Tazi 76, Lahcen 80.
Profils : demo_admin, rev_directeur, rev_responsable, rev_technicien, rev_commercial, rev_adminventes.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
