# Chantiers L5, lot 3 — rapport du lot `fiche` (24/12/2026)

Branche `lane/l5ch3-fiche`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb6b). TEMPS A FAIT, TEMPS B NON COMMENCÉ :
à la fin du temps A, ni `origin/lane/l5ch3-srv-fiche` ni `origin/lane/l5ch3-srv-terrain` n'existent
(`git branch -r | grep -c l5ch3-srv` → 0, relu trois fois). Rien n'a été inventé ; une autre session fait le temps B.

## Par écart
| Écart | État | Preuve |
|---|---|---|
| 2 (a) pas de 27 px de « Prêt à poser » | FERMÉ, b8fe8d8467 | cause : la ligne héritait l'interligne 1,5 de la page (21 px + 9 = 30) ; interligne explicite de 18 px sur la liste (18 + 9 = 27). `npx vitest run …/fiche/PretAPoser.test.jsx` : rouge avant (1 failed, 5 passed), vert après (6 passed). À juger à l'écran. |
| hors tableau (a) interligne des cartes et de la frise | FERMÉ, 251fdd0132 | même cause vue en comparant la maquette : aucun interligne dans la maquette (« normal », environ 1,3), 1,5 hérité à l'écran (« Vendu », « Prochaine échéance », « Coût prévu », libellés et dates de la frise). Règle `line-height: 1.3` sur `.ch-fiche__colonne` et `.ch-fiche__haut > .ch-frise` (62-fiche.css). Test de la feuille dans `ArgentChantier.test.jsx` : rouge avant (1 failed, 6 passed), vert après. À juger à l'écran. |
| 1 (a) lignes « Réservation … soldée », auteurs en courriel | ATTEND LE SERVEUR (ACHT1505, ACHT1503, ACHT1506, lot srv-fiche) | l'écran affiche `titre`, `detail`, `auteur` tels que servis (`FilChantier.jsx`), rien à réécrire, comme le dit le brief. |
| 3 (c) dépensé, pourcentage de l'échéance, dates des étapes | ATTEND LE CONTRAT srv-fiche | l'écran lit déjà `cout.depense`, `prochaine_echeance.libelle`, `frise[].date` et `frise[].mention` ; si le contrat garde ces clés, rien à écrire ; sinon temps B. |
| 4 (c) « suivi par », note d'accès, puissance de l'onduleur | ATTEND LE CONTRAT srv-fiche | l'écran lit déjà `client_site.suivi_par`, `client_site.acces`, `entete.resume_materiel`. |
| 5 (d) ACHT1902, « Le client a confirmé » et coche du responsable | ATTEND LE CONTRAT srv-terrain | l'écran rend déjà tout point servi de `pret_a_poser` et la `prochaine_action` servie ; le geste de coche (route, droit) n'est pas construit. |
| ACHT1903, relecture des 3 photos et « Prévenir le client » | ATTEND LE CONTRAT srv-terrain | pas construit (routes et clés inconnues). |

## Contrôles (sorties de cette session)
- `npx vitest run src/features/installations/fiche src/features/installations/coque` : Test Files 11 passed (11), Tests 98 passed (98).
- `npx eslint` sur InstallationDetail.jsx, `fiche/`, les trois fichiers de coque et ChantierGateTimeline.jsx : aucune sortie, code 0.
- `python scripts/check_forme_code.py --base origin/main` : NON CONCLUANT ici (« clone superficiel : garde inopérante »). `InstallationDetail.jsx` n'est pas touché (`git diff --stat` : 4 fichiers, +29 −2).

## Lecteurs trouvés
Interligne : `PretAPoser.jsx` (liste), `ArgentChantier.jsx` et `ClientChantier.jsx` (par la colonne), `FriseEtapes.jsx` (par `.ch-fiche__haut`).
`FilChantier.jsx` fixait déjà 1,3 ; `.ch-prochaine__*` (61-coque.css) fixe les siens. Seule la fiche rend ces composants sous ces deux sélecteurs.

## Reste à faire (temps B, autre session)
ACHT1902 (coche), ACHT1903 (relecture des photos, lien WhatsApp derrière `peut_contacter`), vérification des clés de srv-fiche contre les lecteurs ci-dessus.
Extraire hors de `InstallationDetail.jsx` tout ajout (2 272 lignes, il ne grossit pas).

## Vu, hors de mes fichiers
« Matériel commandé » de la frise : la maquette pose `white-space: nowrap` et `letter-spacing: -0.01em` ; la règle vit dans `61-coque.css` (pas à moi), non touchée.

## Fichiers partagés touchés
Aucun.
