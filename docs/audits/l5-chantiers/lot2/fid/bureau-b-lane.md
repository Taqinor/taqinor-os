# Lot 2, lane fid-bureau-b : Fiche, Planning, Réception

Branche `lane/l5ch2-fid-bureau-b`, partie de `dev-l5-chantiers-lot2` (177b4ce070).
Travail à partir des verdicts `lot1/verdicts/<Écran>-T2.md`, maquettes `maquettes/<Écran>.dc.html`.
Aucun navigateur ni stack : les mesures en pixels (hauteur, lignes) restent à refaire par l'orchestrateur.

## ACHT1401 : Fiche (commit 74033d52f5)

| écart nommé | ce qui a changé (`fichier::symbole`) | reste ouvert et pourquoi |
|---|---|---|
| « à facturer » en texte, la maquette en fait un lien bleu vers la vente | `fiche/ArgentChantier.jsx::AFacturer` ; `fiche/FicheChantier.jsx` (prop `facturer`, `/ventes/devis?devis=`) ; jeton `--ch-lien` (`60-jetons-v2.css`) ; `.ch-argent__facturer` (`62-fiche.css`) | Sans devis lié, le texte reste du texte. |
| Zone de note : on ne peut pas y déposer de photo ni de document | `fiche/FilChantier.jsx::FilChantier` (`deposer`, `onDeposer`, état `depot`) ; `FicheChantier.jsx::onDeposer` (`recordsApi.uploadAttachment('installations.installation', …)`) | Pas vérifié : qu'un document qui n'est pas une image apparaisse dans le fil. |
| Vignettes du fil sous le texte, en 56 px | `FilChantier.jsx` (`.ch-fil__vignettes`, à droite, 44 px, 4 au plus) | **Clé manquante** : pas de tuile « +N », faute d'un total de photos par entrée (`vignettes_total`). |
| N6 « Le client a confirmé » / « Confirmer la pose » | rien | Décision D-CHL5-3 / ACHT1902 non tranchée. |
| N1, T1-2, N3, hauteur des lignes du fil | rien | Repris par ACHT1207. À mesurer à nouveau dans un navigateur. |

## ACHT1404 : Planning (commit 5fea375166)

| écart nommé | ce qui a changé (`fichier::symbole`) | reste ouvert et pourquoi |
|---|---|---|
| T1-5 bouton navy « Planifier » en trop, aucune aide pour glisser | `PlanificationPage.jsx::PlanningSemaine` : carte prête `draggable`, poignée (bouton « Planifier <client> »), aide « Glissez une carte sur un jour libre de la grille. », dépôt sur `.pl-case` (`depot`, `viser`) qui ouvre `DialoguePlanifier` avec la date ; `66-planning.css` (`.pl-placer__poignee`, `.pl-placer__aide`, `.pl-case[data-survol]`) | Le dépôt donne seulement la date. Il ne transmet pas l'équipe de la ligne : le dialogue n'a pas de champ équipe. |
| T1-5 Boulangerie sans phrase d'attente | `PlanningSemaine` : « Se place dès que … est en règle. », tirée de `manques` | La maquette dit « commandé ». Le serveur dit « en règle » (`prete`), donc le produit garde le mot du serveur. |
| N3 titre du dialogue collé en haut | déjà fait au lot 1 (`66-planning.css`, `.pl-dialogue` padding-top) | rien |
| N2 / T1-2 Semaine / Mois / Carte | rien | Il n'existe ni vue mois ni vue carte. **Clé manquante** : coordonnées des chantiers (`latitude`, `longitude`), absentes de `chantiers_planning_semaine`. Un sélecteur à une seule option mentirait. |
| T1-2 recherche, « Tout est à jour », « Nouveau chantier » | rien | « Nouveau chantier » est GATED (ACHT1905). La recherche relève de l'en-tête du module (coque). |
| N4 météo | rien | GATED (ACHT1901). |
| N5 équipes, hachures, pointillés | rien | GATED (ACHT1900, ACHT1902). Données d'exemple : une seule équipe. |

## ACHT1405 : Réception (commit 6a66d425b3)

| écart nommé | ce qui a changé (`fichier::symbole`) | reste ouvert et pourquoi |
|---|---|---|
| T1-7 bandeau avec la référence interne | `reception/ReceptionChantier.jsx` : `BandeauChantier` sans `reference` | **Clés manquantes** dans `entete` : date de pose et équipe (`date_pose`, `equipe_nom`), donc omises. « À l'heure » en 12 px se règle dans `coque/BandeauChantier`, hors de cette lane. |
| T1-10 lien « Tout le détail du chantier » en trop | lien retiré (le retour du bandeau mène à `/chantiers?id=`) | Hauteur de 928 px contre 820 (T2-3) à mesurer à nouveau dans un navigateur. |
| T1-8 promesse « Après la signature » | phrase de l'état « signer » : « Après la signature : le procès-verbal est figé et rangé dans l'onglet Contrats du chantier. » | « reçoit son dossier par WhatsApp » et « ses garanties démarrent » : le serveur ne fait ni l'un ni l'autre seul, donc rien n'est promis. |
| T2-1 la signature reste visible après « Signer » | déjà fait au lot 1 (bloc « Réception signée · Signée le … par … » à la place de la zone et du doré) | **Clé manquante** : l'image de la signature sur l'acte (`signature_image`). L'acte servi ne la porte pas, donc le tracé n'est pas montré à nouveau. |
| T2-2 jargon « Émettre » | déjà fait au lot 1 (« Faire signer la réception · 1 sur 2 ») | Deux fenêtres restent au lieu de la zone en place, car la signature passe par `SignatureActeDialog`, qui est partagé. |
| T2-4 message après « Lever » | déjà fait au lot 1 (confirmation, `setNotee(null)`) | rien |
| T1-4 Photo / Dicter | rien | La route des réserves du chantier ne porte ni photo ni mémo vocal. **Clés manquantes** : `photo`, `memo_vocal` sur la réserve du chantier. |
| T2-5 signataire, lieu, valeurs d'exemple | rien | DONNÉE : les exemples de contrats sont mélangés entre eux. |
