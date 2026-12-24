# Chantiers L5, lot 3 — rapport du lot `fiche` (24/12/2026)

Branche `lane/l5ch3-fiche`. TEMPS B FAIT côté écran (fusion de `dev-l5-chantiers-lot3` : 6188dad6f2). Contrats lus : `origin/lane/l5ch3-srv-terrain` (99f54bc42f), `origin/lane/l5ch3-srv-fiche` (085909c052), `chantier_changer_statut.json` (déjà intégré).
**Routes ACHT1902 et ACHT1903 servies depuis le pli ca008295aa.** Mon écran a été comparé au code du serveur (`views/confirmation_pose.py`, `views/photos_client.py`, `photos_client.py`) : chemins, corps envoyés (`{date}`, `{decision}`), clés et refus concordent, aucun changement d'écran nécessaire. Comparaison par lecture ; toujours pas joué contre un vrai serveur.

## Temps B, par tâche
| Tâche | Commit | Ce qui est construit | Tests |
|---|---|---|---|
| ACHT1902 | 9a46aa29d4 | Cinquième ligne « Le client a confirmé » (en attente / au téléphone ou par son lien, avec le jour / propose le …). « Noter l'appel », si `peut_confirmer`, demande une confirmation puis envoie la date servie ; un 409 est dit avec sa phrase et l'état relu. Fil et fiche relus après la coche. | PretAPoser (5), FicheChantier (2) |
| ACHT1903 | 04469be8e6 | Bloc « Photos pour le client » dans le fil, seulement si des photos sont proposées : voir en grand, Accepter, Retirer. « Prévenir le client » : message relu, puis WhatsApp par `lien-whatsapp` (409 si le client est opposé). Aucun envoi automatique. | PhotosDuClient (7) |
| ACHT1500 / 1428 | 16aa3b1d1f | Champ « Statut » : le Directeur se voit offrir les étapes suivantes ; dialogue commun par l'intercepteur, rien de réécrit. « Marquer réceptionné » refusé disait un message générique : il dit la phrase du serveur. | cht22 (4) |
| ACHT1510 | 53ffe9a62a | Aucune clé renommée. Neuve : `prochaine_echeance.pourcentage`, affiché sans être doublé quand le libellé le porte. Le reste (dépensé, dates et mentions de la frise, suivi par, accès, puissance) était déjà lu. | ArgentChantier (1) |
| relevé en passant | 04469be8e6 | Erreur « entrées plus anciennes » du fil : écrite en blanc sur blanc, corrigée (`--ch-refus`). | non testé |

ACHT1428 : l'émission du PV part de `ContratsChantier.jsx` et `ReceptionChantier.jsx` (hors de mes fichiers) ; lu dans le code, le premier rend `detail` et le dialogue vient de l'intercepteur. Pas de test ajouté.

## Contrôles
- vitest : `fiche/` 8 fichiers, 76 verts ; `coque/` + InstallationsPage 5 fichiers, 75 verts ; InstallationDetail (9 fichiers) : 74 verts sur 75, le rouge venait de mon test, corrigé puis `cht22` relancé seul, 8 verts.
- Tests de fiche et coque aussi rejoués avec les deux contrats de srv-fiche copiés puis retirés : 113 verts.
- eslint : aucune erreur. `check_ownership.py` : OK. `check_forme_code.py` : NON CONCLUANT (clone superficiel) ; `InstallationDetail.jsx` passe de 2 272 à 2 238 lignes.

## Pour l'orchestrateur
1. **Prochaine action « Confirmer la date avec le client »** (écart 5) : absente des contrats et du code serveur lus. L'écran affiche ce qui est servi ; reste au serveur.
2. **Compteur** : `pret_a_poser` ne sert pas le point du client ; la fiche l'ajoute à « N sur M » (4 sur 5, comme la maquette). S'il est servi un jour sous le libellé « Le client a confirmé », il n'est pas doublé.
3. **Lien de suivi** : il expire le lendemain de l'intervention. Après, « Prévenir le client » le dit et ne prépare aucun message. Relire les photos deux jours plus tard ne permet donc plus de prévenir : décision serveur ou Reda.
4. Exemples recopiés remplacés par les contrats servis dans les trois fichiers de test (fait). Après ce pli : `fiche/` 77 verts, `coque/` 48, InstallationDetail 75, eslint sans erreur.
   Limite lue dans `nouvelles_du_chantier` : une photo acceptée dont l'intervention n'a pas de date prévue (ou est annulée) ne paraît pas sur la page du client, alors que le bureau lit « visible par le client ».
   À rejouer avec un compte non administrateur : le bloc photos lit la même adresse `attachments/<id>/download/` que le défaut 1 du rejeu P4 (404).
5. Écart 1 (lignes « Réservation … », auteurs) : fait par srv-fiche (7b3169a1cd, 28bd1467bb), rien à l'écran.

## Rejeu P4, défaut 5 (heure du fil) : PAS UN DÉFAUT DE LA FICHE, ni du serveur
- La chaîne vient du serveur (`fil_chantier.py` : `timezone.localtime(...).isoformat()`, fuseau Africa/Casablanca) ; `FilChantier.jsx` lit l'heure écrite dedans, sans conversion.
- **00:28 est l'heure juste.** Le Maroc est à UTC+0 toute l'année depuis le 20/09/2026 (décret 2.26.530, `core/checks_tz.py`). Vérifié avec le paquet épinglé `tzdata==2026.6` : 00:28Z le 24/12/2026 donne 00:28+00:00 à Casablanca. Le retour noté 00:28Z est donc à 00:28, pas à 01:28 ; de même l'arrivée 08:12Z est à 08:12 (Aujourd'hui a raison).
- Les écrans qui avancent d'une heure sont ceux du terrain : ils prennent le fuseau du POSTE (`Intl.DateTimeFormat` / `toLocaleTimeString` sans `timeZone`). `terrain/FinDeJournee.jsx:26` et `InterventionFieldExecution.jsx:938`. Correction proposée, hors de mes fichiers : `heureMaroc` de `lib/dateLocale.js` (formateur commun, juste même si la base de fuseaux du navigateur est ancienne).
- Même écriture sans fuseau, non vue au rejeu : `AujourdhuiChantiers.jsx:319`, `MaterielChantiers.jsx:233`, `InstallationsPage.jsx:45`, `GpsTrackingToggle.jsx:414`, `SuiviGpsPage.jsx:49` et `:480`. `contrats/outils.js:30` nomme Casablanca sans passer par `fuseauMaroc` : faux seulement sur un navigateur à base ancienne.
- Le poste et le navigateur du rejeu sont sans doute à UTC+1 : non vérifiable d'ici.
- Lecteurs de l'heure dans mes fichiers : `FilChantier::dateDuFil` et `ChantierGateTimeline::heureLocale` (lisent la chaîne servie, justes) ; `InstallationDetail::timeAgo` (durée relative ; au-delà d'un jour, une date au fuseau du poste, laissée telle quelle).
- Code inchangé (confirmé par l'orchestrateur : 00:28 est juste). `FilChantier.test.jsx` compare l'heure du fil à `heureMaroc` : hiver 2026, été 2026 (UTC+1), été 2027 (UTC+0). Le fil n'appelle pas `heureMaroc` : il lit l'heure de Casablanca écrite dans la chaîne servie.

## Consigne « sous-agents en parallèle » (24/12)
Reçue après la construction du temps B : il ne restait que ce rebranchement, trop petit pour être découpé. Aucun sous-agent lancé.

## À juger à l'écran
Pas de 27 px avec « Noter l'appel » dans la ligne ; hauteur de la colonne à cinq lignes ; bloc photos dans le fil ; dialogue « Passer outre » depuis « Mettre à jour ».

## Lecteurs trouvés
`dateCourte` : `FriseEtapes`, `PretAPoser`, `PhotosDuClient` (une seule copie, `fiche/dates.js`). Refus de statut : `handleSave`, `marquerReceptionne`. « Prêt à poser » : aussi lu par `CartesChantiers.jsx` (assistant), qui n'a pas la ligne du client.

## Fichiers partagés touchés
`frontend/src/api/installationsApi.js` (ajout seul, quatre appels). Nouveaux : `fiche/useConfirmationPose.js`, `fiche/PhotosDuClient.jsx` et son test, `fiche/ChampStatut.jsx`.

---

# Temps A (rappel, 24/12/2026)
Tableau écrit avant le temps B ; les lignes « ATTEND » sont remplacées par ce qui précède.

| Écart | État | Preuve |
|---|---|---|
| 2 (a) pas de 27 px de « Prêt à poser » | FERMÉ, b8fe8d8467 | cause : la ligne héritait l'interligne 1,5 de la page (21 px + 9 = 30) ; interligne explicite de 18 px sur la liste (18 + 9 = 27). `npx vitest run …/fiche/PretAPoser.test.jsx` : rouge avant (1 failed, 5 passed), vert après (6 passed). À juger à l'écran. |
| hors tableau (a) interligne des cartes et de la frise | FERMÉ, 251fdd0132 | même cause vue en comparant la maquette : aucun interligne dans la maquette (« normal », environ 1,3), 1,5 hérité à l'écran (« Vendu », « Prochaine échéance », « Coût prévu », libellés et dates de la frise). Règle `line-height: 1.3` sur `.ch-fiche__colonne` et `.ch-fiche__haut > .ch-frise` (62-fiche.css). Test de la feuille dans `ArgentChantier.test.jsx` : rouge avant (1 failed, 6 passed), vert après. À juger à l'écran. |
| 1 (a) lignes « Réservation … soldée », auteurs en courriel | ATTEND LE SERVEUR (ACHT1505, ACHT1503, ACHT1506, lot srv-fiche) | l'écran affiche `titre`, `detail`, `auteur` tels que servis (`FilChantier.jsx`), rien à réécrire, comme le dit le brief. |
| 3 (c) dépensé, pourcentage de l'échéance, dates des étapes | ATTEND LE CONTRAT srv-fiche | l'écran lit déjà `cout.depense`, `prochaine_echeance.libelle`, `frise[].date` et `frise[].mention` ; si le contrat garde ces clés, rien à écrire ; sinon temps B. |
| 4 (c) « suivi par », note d'accès, puissance de l'onduleur | ATTEND LE CONTRAT srv-fiche | l'écran lit déjà `client_site.suivi_par`, `client_site.acces`, `entete.resume_materiel`. |
| 5 (d) ACHT1902, « Le client a confirmé » et coche du responsable | ATTEND LE CONTRAT srv-terrain | l'écran rend déjà tout point servi de `pret_a_poser` et la `prochaine_action` servie ; le geste de coche (route, droit) n'est pas construit. |
| ACHT1903, relecture des 3 photos et « Prévenir le client » | ATTEND LE CONTRAT srv-terrain | pas construit (routes et clés inconnues). |
