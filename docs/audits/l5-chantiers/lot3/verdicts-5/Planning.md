# Planning — relecture du tour 5 (écran réel, 1440×900)

Pile locale 5261/8051, tête 5ff2fc0376 (version servie vérifiée), horloge figée au jeudi 24/12/2026 10:30.
Profils : rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_commercial, demo_admin.
Captures : `docs/audits/l5-chantiers/lot3/preuve-5/Planning-*.png` (nom court entre parenthèses).

## Verdict : PROCHE

Le menu « Plus », la recherche, l'alerte de double chantier et l'alerte sur une absence sont réglés.
Il reste **un majeur nouveau** : le seul chantier en retard, Hôtel Al Kasbah, ne se laisse pas reporter depuis le Planning. Il reste aussi **deux moyens** et de la forme.
ACHT1404 : **NON TENUE** (section 5).

## 1. Points du tour 4

| Point | Sort | Vu à l'écran |
|---|---|---|
| J1 menu « Plus » derrière la grille | RÉGLÉ | 11 entrées sur 11 devant la grille ; 5 cliquées, 5 écrans atteints (`plus`) |
| M1 recherche muette hors semaine | RÉGLÉ | « Ferme Aït Lahcen : lundi 28 décembre, y aller » mène à la bonne semaine ; « zzzz » : « Aucun autre chantier ne correspond. » (`recherche-lahcen`, `recherche-y-aller`, `recherche-rien`) |
| M2 double chantier sans prévenir | RÉGLÉ | « Équipe Karim est déjà sur Hôtel Al Kasbah le lundi 28 décembre… » avant l'envoi (`double-prevenu`) |
| M3 météo par jour | NON FAIT | Une phrase pour toute la bande ; semaine du 28, bande absente sans explication (`reel`, `semaine-28`) |
| M4 pose tombant sur une absence | RÉGLÉ | Après rechargement : cadre rouge « Équipe indisponible ce jour », panneau « UN CONFLIT MARDI 29 », charge « Mardi : posé pendant l'absence », cadre rouge en vue Mois (`m4-semaine`, `m4-mois`) |
| M5 pose de plusieurs jours | PARTIEL | Bennani : se glisse, les deux jours bougent, bandeau « Remettre au… » (`glisse-bennani`, `bennani-bandeau`). Hôtel Al Kasbah : toujours refusé, voir PLA5-J1 |
| M6 pose après son raccordement | RÉGLÉ (prévenu) | « Raccordement prévu le dimanche 27 décembre, avant la fin de cette pose… » (`raccordement-prevenu`) |
| F1 l'essentiel sous le pli | PARTIEL | Semaine du 21 : grille 668 px visibles sur 1014 (1090 au tour 4) ; Hamza Chef, en conflit, et Solo Poseur invisibles ; « Charge de la semaine » n'a que son titre (`reel`). Semaine du 28 : tout tient |
| F2 titres collés | PARTIEL | « Prévenir » corrigée (29 px, `prevenir`) ; « Passer outre » toujours collée au bord, environ 6 px (`refus-directeur`) |
| F3 texte de « Passer outre » | NON FAIT | « Choisissez une autre date ou une autre équipe. La pose sera placée ce jour-là… ce sera inscrit à l'historique… Le geste sera inscrit au journal d'activité. » (`refus-directeur`) |
| F4 « Changer la date » sur deux lignes | RÉGLÉ | Une ligne (`reel`) |
| F5 légende sur deux lignes | RÉGLÉ | Une ligne (`reel`) |
| F6 majuscules du motif | RÉGLÉ | « formation VEICHI relecture tour 5 » sous l'équipe, « Formation VEICHI… » ailleurs (`m4-semaine`) |
| F7 « tout seul » | RÉGLÉ | « Ces chantiers ne bougent pas tout seuls » (`avis-absence`) |

Compte : 9 RÉGLÉ, 3 PARTIEL, 2 NON FAIT, 0 RÉGRESSION.
Points plus anciens encore ouverts au tour 4 : E14 = M3, NON FAIT. E15 NON FAIT (« premier créneau libre trouvé »). G5 et G7 RÉGLÉ. G6 PARTIEL (= M5). G9 PARTIEL (= F2).

## 2. Contre-vérifications demandées

| Demande | Résultat |
|---|---|
| (1) « Plus » passe devant la grille | OK |
| (2) Admin Ventes et « Indisponibilité » | OK : aucun bouton d'écriture, rien à l'écran, aucun « [object Object] » (`rev_adminventes`). Un 403 reste en console sur la lecture des équipes, sans effet visible |
| (3) Recherche au-delà de la première page | Non jugeable à l'écran : 13 chantiers dans la base, une seule page. Le dernier créé (Ferme Aït Lahcen) est bien trouvé |
| (4) Chantier reporté par glisser, plus « en retard » | **ÉCHEC** : le report est refusé, le chantier reste « En retard de 2 jours » (PLA5-J1) |

## 3. Constats nouveaux

- **PLA5-J1 — MAJEUR — Le chantier en retard ne peut pas être reporté depuis le Planning. Fermable par le code.**
  Gestes : semaine du 28, glisser Hôtel Al Kasbah du lundi 28 au mercredi 30, « Replanifier la pose ». La fenêtre annonce « Les 2 autres se déplacent : mercredi 30 décembre, jeudi 31 décembre », puis refuse en rouge : « les jours de cette pose n'ont pas pu être lus, rien n'a été déplacé. Fermez et réessayez. » Rejoué par « Changer la date » avec un autre profil, après 8 s d'attente : même refus (`kasbah-glisse`, `kasbah-refus-rejoue`). Rien n'est parti au serveur ; le chantier est inchangé.
  Réessayer ne servira jamais : la carte compte 4 jours (le début prévu du 19, puis les poses des 20, 27 et 28), le chantier n'a que 3 poses, et l'écran exige autant de poses que de jours (lu dans `PlanificationPage.jsx`, ligne 1108, et `selectors_lot.py`, `jours_de_pose_par_chantier`).
  Attendu : le report passe, et « En retard » disparaît. La phrase commence aussi sans majuscule.
- **PLA5-M1 — MOYEN — Après tout enregistrement, les cases « Proposé ici » de la semaine disparaissent. Fermable par le code.**
  Gestes : semaine du 28, enregistrer une absence sans rapport (Équipe Youssef, 2 janvier). Omar Tazi et Riad Fassi, proposés le mardi 29 avec « Valider », disparaissent et les cases disent « Libre » (`propositions-disparues`). Toujours absents après 15 s et après le retrait de l'absence ; ils reviennent en repassant par la semaine du 21. Même effet après avoir déplacé Bennani (`bennani-bandeau`). Le planificateur perd ses deux remèdes sans un mot.
- **PLA5-F1 — Forme.** Vue Mois : le texte est coupé dans les cases chargées (« deux chantiers » le 24, l'absence le 29) ; le cadre rouge du 29 n'y dit pas sa raison (`m4-mois`). Fermable par le code.
- **PLA5-F2 — Forme.** Une carte en retard a un bord gauche rouge dans la maquette ; Hôtel Al Kasbah l'a bleu nuit (`reel`). Fermable par le code.
- **PLA5-F3 — Forme.** Redonner la même date affiche « pose déplacée du lun. 28 au lun. 28 décembre. Remettre au lun. 28 » (`bennani-remis`). Fermable par le code.

## 4. Liste exacte de ce qui sépare de FIDÈLE

1. PLA5-J1, report d'Hôtel Al Kasbah refusé — majeur — **fermable par le code**.
2. PLA5-M1, propositions perdues après un enregistrement — moyen — **fermable par le code**.
3. M3, une case de météo par jour, et une bande qui s'explique au lieu de disparaître — moyen — **fermable par le code** (déjà décidé, D-CHL5-2). **Demande une décision de Reda** : que montrer pour les 6 chantiers sur 7 sans position (la météo de leur ville, ou rien ?).
4. F1, « Charge de la semaine » et deux lignes de la grille sous le pli la semaine du 21 — forme, écart très supérieur à 4 px (la charge commence à 852 px contre 676) — **fermable par le code** (la hauteur vient aussi des données : deux conflits, trois cartes à placer).
5. F2, titre de « Passer outre » collé au bord — forme — **fermable par le code**.
6. F3, texte de « Passer outre » contradictoire et répété — forme — **fermable par le code**.
7. E15, le remède ne dit pas pourquoi (la maquette : « après la pluie, et le matériel sera arrivé ») — forme — **fermable par le code** pour le matériel ; la pluie dépend du point 3.
8. PLA5-F1, PLA5-F2, PLA5-F3 — forme — **fermables par le code**.

Ne compte pas : « Autres vues » au lieu de « Nouveau chantier » (D-CHL5-12), bouton « Indisponibilité » (D-CHL5-1), dimanche affiché car occupé.

## 5. ACHT1404 : NON TENUE

| Contrôle | Résultat |
|---|---|
| « Charge de la semaine » visible à 1440×900, Directeur | **Non** la semaine du 21 : titre seul, page de 1254 px comme avant. Oui la semaine du 28 sans conflit |
| Cadre de conflit non caché par une carte étirée | Oui : il passe derrière la barre, texte entier |
| Glisser une carte sur un jour | Oui pour Villa Idrissi (fenêtre ouverte et remplie, non envoyée) et Bennani (envoyé). Non pour Hôtel Al Kasbah |
| N2 bascules Semaine / Mois / Carte | Levé : même place que la maquette, les trois vues répondent |
| N3 titre de la fenêtre | Levé pour planifier, replanifier et prévenir ; reste « Passer outre » (F2) |
| N5 équipes et hachures | Levé : 3 équipes, hachures sur les jours d'absence |
| T1-5 bouton « Planifier » | Gardé avec raison : la poignée « À placer » le remplace, comme la maquette ; elle ouvre la même fenêtre |

« Fini quand » n'est pas atteint : le verdict est PROCHE avec des écarts nommés, et la charge reste sous le pli.

## 6. À ne pas casser
- Le menu « Plus » et « Autres vues » devant la grille ; la recherche avec « y aller ».
- Les alertes avant l'envoi : double chantier, absence, raccordement trop tôt.
- Le refus d'une équipe absente (409) sans « Passer outre » pour le Responsable, avec pour le Directeur.
- Le conflit d'absence dit partout de la même façon : grille, panneau, charge, Mois.
- Bennani déplacé en entier, avec « Remettre » ; l'avis « Déjà placés ces jours-là ».
- Admin Ventes et Technicien sans écriture ni montant ; « Non visible » pour les autres équipes ; Commercial sans accès.
- Le cadre général, aux mesures de la maquette.

## 7. À vérifier, non essayé
- « En retard » qui s'efface après un report fait depuis la fiche ou Aujourd'hui : fenêtres ouvertes, non envoyées. Aucun écran ne rend la fin de pose d'origine (22/12), et c'est le seul chantier en retard de la base partagée.
- « Remettre au… » présélectionne le poseur (Hamza Chef) ; d'après le code du serveur, l'envoi remplacerait la responsable Nadia Berrada. Non envoyé.
- Le déplacement de plusieurs jours part jour par jour : navigateur fermé juste après l'envoi, un seul jour avait bougé. Provoqué par mon script.
- Une date passée (20/12) ne donne aucun avertissement dans la fenêtre. Non envoyée, le serveur la refuse peut-être.
- Vue Carte : fond gris, un seul point ; cause inconnue (peut-être l'accès extérieur bloqué).
- Lecture `/chantiers/materiel/` coupée à 20 s deux fois ; pile partagée, non retenu contre l'écran.
- Envoi de « Régler le conflit », « Valider », Villa Idrissi ; « Ouvrir WhatsApp » ; « Passer outre » (annulé ou fermé, jamais confirmé).

## 8. Données changées
- Youssef Bennani (69) : déplacé plusieurs fois, **remis aux 28 et 29/12**, Hamza Chef, Équipe Hamza, responsable Nadia Berrada. Reste : ses deux journées ont échangé leur place (intervention 11 le 28, intervention 10 le 29), des lignes d'historique et le nombre de reports.
- Trois absences d'essai créées puis retirées (Équipe Hamza deux fois, Équipe Youssef une fois) ; plus aucune à l'écran.
- Omar Tazi, Riad Fassi, Villa Idrissi et Hôtel Al Kasbah : identiques au relevé de départ.
- Aucun message envoyé, aucun acte signé, aucun chantier supprimé.
