# Lot 3 — relecture de fidélité, tour 2 (complément au brief du relecteur)

Lis d'abord `BRIEF-RELECTEUR-LOT3.md` (il tient en entier), puis ceci, qui le corrige sur quatre points.

1. **Base neuve.** La pile a été re-semée : l'état est celui du semis (jeudi 24/12/2026), sans trace du tour 1.
   Ne suppose rien de ce que dit un verdict du tour 1 sur les données.
2. **Écrans du technicien : deux écritures de plus sont permises**, sur la pile d'essai seulement, parce que sans
   elles l'écran reste fermé : accepter les conditions du suivi GPS (`a_accepter`) pour `rev_technicien`, et signer
   les consignes de sécurité de l'intervention 4. Fais-les À L'ÉCRAN, comme un technicien, et dis-le dans ton
   verdict. Aucune simulation dans le navigateur : une capture nommée `SIMULE` ne vaut plus rien au tour 2.
3. **« Fin de journée » se juge sur l'intervention 4** (Usine Atlas, sur site, jour 2 sur 4), avec `rev_technicien`.
   L'intervention 7 appartient à un autre technicien : elle sert au suivi public du client, pas à cet écran.
4. **Ton verdict du tour 1 est dans `verdicts-1/<Écran>.md`.** Tu es un relecteur NEUF : juge d'abord l'écran sans
   le lire (forme à la taille de la maquette, gestes, droits), écris ton verdict, PUIS ouvre celui du tour 1 et
   dis, écart par écart, RÉGLÉ / PARTIEL / NON FAIT / RÉGRESSION, avec la capture.

Sortie : `verdicts-2/<Écran>.md`, captures `preuve-2/<Écran>-*.png`. Verdict : FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT.
FIDÈLE exige : aucun écart de forme au-delà de 4 px à la taille de la maquette, aucun texte différent hors écart
gardé par une décision nommée, aucun geste en échec, aucun montant sans le droit. Tout le reste est PROCHE, avec la
liste exacte de ce qui sépare.

Rappels qui ne bougent pas : les mots de passe se lisent depuis ton script (`comptes.txt`), jamais affichés ni
recopiés, ni les jetons de session ; jamais la production ; ne signe aucun acte, n'envoie aucun message externe, ne
supprime aucun chantier ; dis chaque donnée que tu as changée.

## Connexion : une seule façon (ajout du 24/12, après trois fuites de mots de passe d'essai)
Tu n'ouvres JAMAIS `comptes.txt` (ni `cat`, ni Read, ni `grep`, ni `readFileSync` dans ton script). Les profils sont :
`demo_admin` et `rev_directeur` (Directeur), `rev_responsable`, `rev_technicien`, `rev_commercial`,
`rev_adminventes`. Pour te connecter, ton script fait seulement :
`import { ouvrir } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'` puis
`const { browser, page } = await ouvrir('rev_technicien', { width: 390, height: 844 })`.
N'affiche jamais le contenu d'une requête de connexion, d'un `localStorage`, d'un cookie ou d'un en-tête
`Authorization`. Si `ouvrir` échoue, rends l'erreur telle quelle et arrête-toi : ne contourne pas.
