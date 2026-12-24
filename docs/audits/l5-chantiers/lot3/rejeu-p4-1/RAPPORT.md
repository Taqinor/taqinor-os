# L5 Chantiers, lot 3 — rejeu de P4 (technicien, téléphone) : **FAIL**

Banc `8b5af2567` (http://127.0.0.1:5261), `rev_technicien`, 390×844, horloge du navigateur figée au 24/12/2026 10:30 Africa/Casablanca. Traces : `p4.json`. Les captures citées ont été regardées.

En bref : la fin de journée tient (R5-3 du lot 2 est corrigé, avant et après rechargement). P4 échoue sur deux points : la photo que le technicien vient de prendre ne s'affiche jamais (404), et, GPS refusé, « Il me manque du matériel » est coupé par le pied de page.

## Étapes

| Étape | Résultat | Ce que j'ai vu | Preuve |
|---|---|---|---|
| 1. Ma journée à l'arrivée | **FAIL** GPS refusé, PASS GPS accordé | Pastille « Maintenant », Usine Atlas Plast, « Sur site depuis 09:12 », libellés du bas sur une ligne. GPS refusé : `scrollingElement` 844 mais `.layout-content` 860 pour 844 ; bouton « Il me manque » de 670 à 718 px, pied à 712. GPS accordé : 844 pour 844 ; bouton 650 à 698, pied à 708. | `01`, `01b` |
| 2. Sur le toit | **PASS pour les gestes**, avec le défaut 1 | « Pose · jour 2 sur 4 », boucliers 16×16 ; « Coffret DC » coché (6 à 7 sur 11) ; photo 201 (6 à 7) ; n° de série 201 (96 à 97 sur 222) ; demande DA-202612-0001 envoyée. Case et « Il me manque » faits depuis Ma journée, l'étape check-list de Sur le toit restant fermée avant signature des consignes. | `02`, `03`, `04`, `05`, `06`, `07` |
| 3. Fin de journée | **PASS** sur ce qui est affiché | En-tête « Usine Atlas Plast · jour 2 sur 4 / Jeu. 24 déc. ». Panneaux posés « à renseigner » (le serveur renvoie `null`). « Pour le client » : **NON JOUABLE** (`photos-client/` 404). « Chantier nettoyé » : **NON JOUABLE** (clé absente du serveur, ligne absente). | `08` |
| 4. Terminer la journée, puis retour | **PASS** (R5-3 corrigé) | Voir ci-dessous. | `09`, `10`, `11`, `12` |
| 5. Erreurs, argent, droits | **FAIL** | `attachments/153/download/` 404 dans 3 sessions, avec erreur console. Aucun `pageerror`. Aucun montant en DH, aucun prix d'achat, aucun bordereau, pas d'« Envoyer le compte rendu » sur les écrans parcourus. | `05b`, `p4.json` |

### Étape 4, mot pour mot
- Après l'appui : « Journée terminée », « Journée terminée, envoyée. », et le mot pour demain repris (`noter` 201, `retour` 200).
- Retour à Ma journée : pastille « Prochaine intervention », arrêt **Omar Tazi** (Casablanca · pose, jour 1 sur 1), **aucune ligne « depuis »**, bouton « Continuer le chantier ». Atlas n'est plus proposé. Identique après rechargement.
- Sur le toit d'Atlas : « Fin de journée 01:28 — Journée terminée, retour au dépôt noté ». 01:28 est l'heure réelle du serveur, pas un défaut.
- Cas sans autre arrêt, **simulé** (Omar Tazi retiré de la réponse dans mon navigateur, rien d'écrit) : pastille « Journée terminée », « Retour au dépôt à 01:28 », bouton « Voir le bilan du jour », identique après rechargement (`26_SIMULE`).

## Défauts, du plus grave au moins grave

1. **La photo du chantier ne s'affiche jamais.** Sur le toit, ajouter une photo, ouvrir le détail. Attendu : la photo. Vu : image cassée, `naturalWidth` 0, 404 « No Attachment matches the given query. » ; rejoué dans une autre session et depuis la fiche du chantier (`05`, `05b`). Piste lue dans le code servi, non prouvée à l'exécution : `pieces_visibles` (`apps/records/views.py`) masque aux non-administrateurs les pièces dont la cible n'est pas déclarée, et `record_targets` de `apps/installations/platform.py` ne déclare pas `installations.intervention`. Autre rôle non essayé.
2. **« Aucun mot laissé pour demain. » alors que le mot est enregistré.** Terminer la journée avec un mot, puis rouvrir Fin de journée. Attendu : le mot. Vu : la phrase contraire, le mot étant bien dans le fil du chantier (`09` puis `13`).
3. **Le technicien se voit proposer d'approuver sa propre demande.** Plus, Carte et liste du jour, « Réquisition DA-202612-0001 ». Attendu : le suivi de sa demande. Vu : « Approbations en attente », avec « Approuver » et « Refuser » actifs, et « Demandeur — » (`25`, `25b`). Non appuyé : je ne sais pas si le serveur refuserait.
4. **Deux réponses sur demain.** Ma journée : « Demain vendredi 25 · Usine Atlas Plast, jour 3 » ; « Voir la liste » ouvre Matériel : « Aucune équipe ne sort demain. » (`10`, `20`).
5. **Une heure d'écart entre écrans.** Arrivée à 09:12 sur Ma journée et Sur le toit, 08:12 sur Aujourd'hui (`22b`) ; dans le fil de la fiche, le mot est à 00:28 alors que le retour est affiché à 01:28. Le serveur renvoie 08:12Z : l'heure semble affichée sans conversion. Aujourd'hui et la liste du jour disent encore « Sur site » après la fin de journée.
6. **GPS refusé : « Il me manque du matériel » coupé de 6 px, 16 px de défilement** (`01`). Cause : « Suivi interrompu — autorisez la géolocalisation / Pourquoi ? » passe sur deux lignes. Après l'envoi d'un manque, 934 pour 844 (`07`). Encore coupé dans l'état « Journée terminée » simulé (`26_SIMULE`).
7. **Volet Photos du jour : « Caméra » sort de l'écran** (bord droit à 456 puis 414 px pour 390) (`03a`).
8. **Après la fin de journée, Sur le toit pousse encore à travailler** : bouton doré « Prendre la photo suivante », « Sécurité En cours », « 2 sur 5 aujourd'hui » (`12`).
9. **« Continuer le chantier » pour un chantier jamais commencé** : Omar Tazi est « À préparer », arrivée non déclarée (`10`, `16`). Ma journée ne dit plus rien de la journée Atlas terminée, et Plus, Fin de journée ouvre celle d'Omar Tazi avec « Terminer la journée » actif (`17`).
10. **Liste du jour incomplète** : seul Atlas y figure, n° 1, alors que son repère porte le 2 ; Omar Tazi, le prochain arrêt, n'y est pas. Titre interne visible : « Liste des points de la carte (accès clavier) » (`15c`).
11. **Le volet d'Atlas se rouvre seul** au chargement suivant de Ma journée après l'avoir ouvert depuis la liste ; il cache le prochain arrêt. Vu deux fois (`27`).
12. **Mineurs** : coche verte sur « 0 sur 17 numéros relevés » (`17`) ; check-list d'Omar Tazi « à renseigner », puis « 0 / 8 » une fois Sur le toit ouvert (`10`, `15b`) ; fiche « Photos 0 » alors que la journée en compte 7 (`19`).

## À vérifier (non prouvé)
- Interventions propose au technicien de changer le statut jusqu'à « Validée » ; la fiche affiche « Émettre » et « Annuler l'intervention ». Droits non essayés.
- « Compte-rendu PDF » visible sur le volet d'Atlas (`24`) : non ouvert, contenu non contrôlé.
- « 6 prises » alors que les emplacements disaient « Aucune photo » : peut venir du jeu d'essai (`03a`).
- Bande d'ombre grise au bord gauche de presque toutes les captures : à revoir sur un vrai téléphone.

## Non joué
- Signature des consignes de sécurité (signer un acte est interdit) : l'étape « Pose et photos » de Sur le toit ne s'est donc jamais ouverte, grille de photos et Scanner compris.
- « Pour le client », « Chantier nettoyé » : absents, voir étape 3.
- Fin du dernier jour et signature du client ; approbation de la réquisition ; PDF.
- GPS accordé : l'envoi de position était bloqué dans mon navigateur.

## Ce que je laisse sur le banc
- Conditions GPS acceptées pour `rev_technicien` (obligatoire pour entrer, non prévu par le brief) et navigateur enregistré comme appareil de l'équipe.
- Chantier 73 : « Coffret DC » coché, note 134 (« Un mot pour demain : Rejeu P4-1… »).
- Intervention 4 : photo 153, n° de série `SN-REJEU-P4-0001` (97), retour au dépôt du 24/12 à 00:28Z.
- Demande DA-202612-0001 (30), soumise.
- Omar Tazi : la check-list de 8 points est apparue après l'ouverture de l'arrêt.

Un nouveau rejeu de P4 demande donc une base neuve. Aucun fichier du produit modifié.

## Sur mes propres erreurs
Une première connexion en 401 venait de mon script et n'est pas dans `p4.json`. L'`ERR_ABORTED` de `p4.json` vient de ma navigation. Les `photos-client/` 404 étaient annoncés ; chacun laisse tout de même une erreur console.
