# Fiche du chantier — verdict du tour 10 : PROCHE (tour incomplet)

Pile http://127.0.0.1:5261, dossier servi `code-306cc47fd` (aucune adresse de version ne donne le SHA directement), horloge figée au jeudi 24/12/2026 10:30, 1440×900 et 390×844. Captures : `../preuve-10/Fiche-*.png`.

**En trois lignes.** T8-1 est réglé : la fiche dit elle-même « Contact refusé » et n'envoie plus l'Admin Ventes ailleurs.
Deux points moyens bloquent : T7-2 n'est réglé qu'en partie, et la fiche 79 dit « à renseigner » pour un dossier déclaré « Non concerné » (T10-1).
Aucun majeur vu. Les deux points moyens sont fermables par le code. Le tour s'est arrêté avant la fin, voir ci-dessous.

## Arrêt du tour
Vers 17:23, la connexion a échoué : `page.waitForURL: Timeout 30000ms exceeded. waiting for navigation until "load"` (`connexion.mjs:29:14`, rev_technicien, 1440). La pile était très lente (25 à 50 s pour montrer une fiche), chargée par trois de mes scripts et par d'autres relecteurs. La consigne dit de s'arrêter sans contourner : je n'ai plus lancé de parcours.
Deux exceptions, à connaître :
- un script déjà en file s'est enchaîné tout seul et a ouvert une session Technicien à 17:25 avant que je l'arrête. La preuve de T7-2 vient de lui ;
- une connexion Responsable, réussie, a servi seulement à remettre à vide les deux champs de 73 que j'avais remplis.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Ce qu'on voit | Attendu | Qui ferme |
|---|---|---|---|---|
| T7-2 | **moyen (bloque)** | Consignes et horaires de 73, tels que le serveur les envoie au Technicien. Lisibles : « Il a donné 300 au gardien », « Il manque 1 800 sur le règlement », « Négocié à 78k ». Caché à tort : « Récupérer 1 clé » devient « Récupérer [montant réservé au bureau] clé » | sommes cachées, quantités lisibles | fermable par le code |
| T10-1 (nouveau) | **moyen (bloque)** | 79, Admin, 1440 : « Dossier réseau (loi 82-21) — à renseigner » en ambre et « 1 sur 4 ». Le serveur répond `ok: true`, « Non concerné », `dossier_non_concerne: true`, et la carte de la liste ne signale aucun manque | ligne acquise « Non concerné », « 2 sur 4 » | fermable par le code |

Limite de la preuve de T7-2 : lue dans la réponse du serveur (`/installations/chantiers/`, session Technicien), **pas vue sur l'écran de la fiche**. Les captures `Fiche-technicien-73-consignes-*-essaiA-1440` ont été prises avant l'enregistrement du texte : les champs y sont vides, elles ne prouvent rien.

Mineurs, tous fermables par le code :
- **T6-3** : la carte porte deux alertes, la fiche une seule (82 « Client sans nouvelle depuis 9 jours », 75 « 2 réserves ouvertes » absents du bandeau).
- **Fil** : « Date de pose à fixer » sous le passage à « Planifié » de 69, 70 et 72 à 77, dont la date est fixée.
- **T7-4** : 73, Technicien, « Tout le détail » : « Régime : Non concerné » à côté de « Statut du dossier : À renseigner ».
- **T10-2 (nouveau)** : 81 et 82 sans liste de matériel. La fiche dit « Aucun matériel à livrer » avec une coche verte, la carte dit « Matériel à renseigner ». Sur 81, l'Aperçu dit « Matériel incomplet » et « Nomenclature vide ».
- **T10-3 (nouveau)** : horaires d'accès trop longs, refus écrit en mots techniques, « Horaires acces : Assurez-vous que ce champ comporte au plus 200 caractères. », montré trois fois.

Aucun point ne demande une décision de Reda.

## Points rejoués

| Point | Sort | Preuve |
|---|---|---|
| T8-1 phrase de l'Admin Ventes (81) | RÉGLÉ | « Contact refusé : la personne a demandé à ne plus être contactée », boutons éteints : `Fiche-adminventes-81-client-1440` |
| T6-1 contact refusé (81) | TENU | Admin, Directeur, Responsable à 1440 et 390, par l'adresse, depuis la liste et dans les 7 onglets ; aucun lien `tel:` ni `wa.me`, boutons actifs à aucun instant |
| T7-2 masquage des sommes | PARTIEL, moyen | Les quatre phrases du tour 8 sont masquées ; « 15 décembre », « 3 câbles », « 2 clés », « 8 h à 18 h, code 4521 », « 28 déc. » sont lisibles. Restent les cas ci-dessus |
| T6-3 deux alertes | NON FAIT, mineur | `Fiche-admin-82-1440`, `Fiche-admin-75-1440` |
| Fil, passage à « Planifié » | PARTIEL, mineur | Une seule ligne maintenant, mais encore « à fixer » : `Fiche-technicien-73-1440` |
| T7-4 dossier réseau | PARTIEL, mineur | Le bouton « Ouvrir le dossier réseau » n'existe plus sur 69 et 71. Reste « Non concerné » : `Fiche-technicien-73-consignes-apercu-essaiA-1440`. Renvoi « Photos & fichiers ci-dessous » non vérifié |
| T7-5 coche « Matériel complet » | RÉGLÉ sur la fiche | Les mots ont changé ; reste l'écart avec la carte, T10-2 |
| F-10, T7-6, T6-4, T7-3, T7-1, T6-2, T6-5, T6-6, F-12, D-1 | NON REJOUÉS | Arrêt du tour |

Aucune régression constatée sur ce qui a été rejoué. Ce tour ne dit rien des points non rejoués.

## Demandes propres au tour 10
- **69, Technicien, 1440 : TENU.** « Pose du 28 déc. » en clair, note « Portail : sonner deux fois, chien dans la cour. » lisible, aucun montant, pas de carte « L'argent » (`Fiche-technicien-69-1440`).
- **Dossier 82-21** : 78 « Dossier requis non approuvé (À déposer) » en ambre, bon. 80 « Approuvé », coche verte, bon. 79, faux : T10-1.
- **Coût** : « Coût prévu… » vu par l'administrateur et le Directeur seulement. Absent des textes et des réponses du serveur relevés pour Responsable (69, 71, 81), Admin Ventes (69, 71, 81) et Technicien (69, 70, 73).

## Tâche de fidélité ACHT1401 : NON REJOUÉE EN ENTIER
Vu en place : « Noter l'appel » à côté de « en attente », lien « à facturer », bloc bleu nuit « Terminer la pose — À faire sur place, par l'équipe de pose. » Les gestes (ouvrir « à facturer », contour au survol d'un fichier, fenêtre « Noter l'appel ») n'ont pas été rejoués.

## Forme au gabarit : TENUE
- 69, Admin, 1440 contre la maquette : textes communs à 2,5 px environ. Écarts dus aux données : pastilles « Matériel » (+27,9 px) et « Photos » (+13,3 px), compteurs plus courts ; « en attente ».
- Aucun débordement horizontal : 14 fiches à 1440 (Admin), 69 et 73 à 390 (Technicien). Aucune erreur de console ni de réseau sur ces parcours.

## Ce qui est bon, à ne pas casser
- Contact éteint dès le premier affichage, avec le motif écrit sur la fiche.
- Dates, codes d'accès et quantités au pluriel lisibles par le Technicien.
- Coût réservé à l'administrateur et au Directeur.
- 78 et 80 justes ; « Terminer la pose » sans bouton trompeur pour qui n'est pas sur place.
- Cloisonnement : les chantiers des autres répondent « Chantier introuvable » au Technicien.

## Non essayé, ou à vérifier
- Technicien 2 et Commercial ; Admin Ventes à 390 et dans les onglets de 81 ; T10-1 avec un autre profil que l'Admin ; sommes écrites dans une note du fil.
- Confirmations d'annulation et de suppression, chargement et erreur du fil : non rejoués.
- Vu une fois : juste après l'enregistrement sur 73, « Le fil n'a pas pu être chargé » et « Prochaine action : À renseigner », sans requête en échec (`Fiche-responsable-73-consignes-relues-essaiA-1440`). Au second enregistrement la fiche s'est affichée en entier. Peut venir de la lenteur.
- Peut venir des données semées : « Signé — à renseigner » sous une étape verte ; 75, « Date de pose réelle : jeudi 24 décembre » dans le fil quand la fiche dit 16 décembre.

## Données
- **Changé par moi** : consignes et horaires d'accès de 73, écrits une fois en Responsable, puis remis à vide (relu sur le serveur : `null` pour les deux, comme avant). Restent les journaux automatiques de connexion et de modification.
- **Pas de moi** : quatre réserves « Recette » ajoutées à 73 à 17:25 par le compte Responsable.
- **Incident** : en lisant la fin d'un journal de semis (`semis-tour13.log`), j'ai affiché un jeton entier de lien public dans ma session, contre la règle des 4 caractères. Ni utilisé, ni recopié.
