# Preuves P22 — Montages Panneaux (ACAL1501, 1515, 1981, 1519, 1526, 1530, 1533)

Pile : http://127.0.0.1:5251, compte anon_admin, 1440 x 900 clair. Scripts et captures : C:/dev/taqinor-pile-revue/tmp/preuves/P22/.

## Notes de montage
- Les calepinages 1965, 1966, 1959, 2030, 1970, 2048... cités par le plan n'existent pas sur la pile (GET /calepinage/<id>/ affiche « Calepinage introuvable. ») : leurs identifiants sont ceux d'une autre base. Les montages sont refaits sur des objets créés par moi.

## Tableau
(en cours)

## Notes brutes (au fil)
- Calepinage 286 (copie du calepinage 2 de la pile, pan en pente 22°, cheminée saisie 1,5 m, 5 panneaux posés) : « Accès solaire minimal » = 98 saisi (champ #rp9-seuil-acces) : texte lu « valeur de ce dossier : 98 % » et « du plus ombragé 95,1 % au plus dégagé 99,3 %, dont 2 sous le seuil de ce dossier (98 %) » ; mais la note du besoin reste « 5 posés / 8 cible (Factures du lead) · 3 de moins que la cible. » avant ET après le seuil, et la pose garde 5 panneaux (capture d_286_apres.png). Aucun bloc « Personnaliser la disposition », aucune ligne « Portrait : n panneaux » dans le texte de cet écran (ni avant ni après).
- Montage propre : calepinage 291 (lead Preuve-P22 plat), toit plat 10 x 7, 6 panneaux de 715 Wc (le module par défaut de la pile n'est pas 710), cheminée « Relevé sur place » dessinée à la main.
- Pastille « PRODUCTION » de l'étape Panneaux (calepinage 291, rouvert) : lit « — » avec « au dernier enregistrement · avec batterie » (aucune simulation) à t0 et t+15 s (r_291_t0.png). Les chiffres kWh/an visibles sont d'autres lignes : « Densité maximale (plein sud) … 5 859 kWh/an », « Est-Ouest dos à dos … 5 809 kWh/an », « Conception du lead (5,72 kWc) : 8 992 kWh/an — production standard de la ville » ; identiques à t0 et t+15 s.
- Légende / teinte (calepinage 286 et 291, Expert > Panneaux) : le bouton « Carte d'accès solaire » (aria-pressed false -> true). Une fois allumé, la rampe « à l'ombre (0 %) ... plein soleil (100 %) » apparaît avec « Carte d'accès solaire (année entière) : teinte de chaque panneau selon la légende ci-dessous... » ; les panneaux de la carte passent en jaune (l2_286_ete.png). Le titre exact « Ensoleillement de chaque panneau » n'est PAS dans le DOM (texte de la légende = celui ci-dessus). Hiver/Été : aria-pressed hiver=true/ete=false -> (clic Été) hiver=false/ete=true, date 20/12 -> 20/06 -> (clic Hiver) retour hiver=true ; la carte reste allumée (carte=true) aux trois états. Pas de « pastille » identifiable en haut à gauche de la carte (seule la boussole N/S y est).
- Sur 286 et 291 (accès solaire servi : 97,8 % / 97,1 %), légende absente tant que la carte est éteinte (legende=false), présente allumée (legende=true).

## Tableau (pile 2a28c75b2, calepinages propres 286 et 307)

| id | verdict | clauses vues (texte lu) | capture | reproduction |
|---|---|---|---|---|
| ACAL1526 | PROUVEE (partiel : chiffres du plan non reproduits, montage refait) | Calepinage 307 (toit plat 10x7, 6 panneaux, cheminée 3 m), seuil 98 : "0 posés / 8 cible (Factures du lead) · 8 de moins que la cible — seuls 0 tiennent en Plein sud — Aucun module : le seuil d'accès solaire de 98 % a écarté les 6 emplacements." ; toast "Seuil d'accès solaire de 98 % : 6 emplacement(s) sur 6 écarté(s) du posable avant le pavage". Avant : "6 posés / 8 cible … 2 de moins que la cible." Sur 286 (pente) le seuil 98 n'écarte rien, note inchangée "5 posés / 8 cible". | s_307_apres98.png, d_286_apres.png | ouvrir 307, Expert, Panneaux, Accès solaire minimal = 98 |
| ACAL1530 | PROUVEE (partiel) | Après seuil : "Portrait : 0 panneaux, accès solaire moyen 0 % / Paysage : 5 panneaux, accès solaire moyen 99 %" ; bloc "Personnaliser la disposition" présent (bouton "Déplacer les panneaux") | s_307_apres98.png, w_286_deplacer.png | idem |
| ACAL1533 | PROUVEE (partiel) | lignes Portrait/Paysage lues (ci-dessus) ; bloc de personnalisation toujours présent quand la pose tombe à 0 | s_307_apres98.png | idem |
| ACAL1501 | PROUVEE sur la stabilité, DEFAUT d'absence de chiffre | 307 : "Ombrage … −4 % de production annuelle", "moyenne du pan 97,1 % sur 6 module(s)" et estimations 5 859 / 5 809 / 8 992 kWh/an identiques avant enregistrement, après rechargement et à +15 s ; pastille PRODUCTION = "—" ("au dernier enregistrement") donc pas de valeur ≈1 883 kWh/an affichée sans simulation | o5_avant_enreg.png, o5_apres_rechargement.png, o5_apres_15s.png | o5.mjs |
| ACAL1515 | PROUVEE (partiel) | Carte d'accès off : pas de légende ; on : rampe "à l'ombre (0 %) … plein soleil (100 %)" + "teinte de chaque panneau selon la légende ci-dessous" ; panneaux bleus (off) puis jaunes (on) sur 286 ; Hiver/Été basculent (aria-pressed, 20/12 <-> 20/06) carte restant active. Titre exact "Ensoleillement de chaque panneau" absent du DOM ; pas de pastille en haut à gauche (seulement boussole N/S). Sur 291 panneaux crème avec et sans carte : teinte non visible (à vérifier). | l2_286_0.png, l2_286_ete.png, l2_291_1.png | activer "Carte d'accès solaire" |
| ACAL1981 | NON-JOUEE | cas "sans accès servi" : le paragraphe "Accès solaire" est absent sur le calepinage neuf avant obstacle, mais la bascule de la carte dans cet état n'a pas été essayée | o5_sans_obstacle.png | - |
| ACAL1519 | NON-JOUEE (partiel) | Colonne inspecteur 384 px : étiquettes des retraits au-dessus des champs (308 px / 308 px), pas de chevauchement ; unités "kWh/an"/"MAD/an" introuvables (aucune simulation lancée) ; colonne 280 px non essayée | w_286_retraits.png, w_286_deplacer.png | w.mjs 286 |
| ACAL1519 note | | "Déplacer les panneaux" ouvre le bloc ; les quatre nombres et le bloc Total non localisés | | |

## Autres observations (sans verdict)
- Après seuil 98 sur 307 : Paysage proposerait 5 panneaux à 99 % (>= 98) alors que la pose retenue est 0 : le message "Aucun module" ne dit pas qu'une autre orientation convient.
- En-tête de 307 encore "6 panneaux · 4,29 kWc" alors que 0 sont posés (modifications non enregistrées).
- 286 : en-tête "49 panneaux · 34,79 kWc" alors que 5 panneaux sont dessinés ; bandeau "BROUILLON D'UN AUTRE POSTE".
- Module par défaut 715 W (plan : 710 Wc) ; estimations alternatives sur référence 720 Wc.
- Erreurs console 403 au chargement ; les ids du plan (1965, 1966, 1959, 2030, 1970) n'existent pas sur la pile ("Calepinage introuvable.").

## Objets créés
Leads 1556 (calepinage 286, copie de 2), 1557 (287, copie de 266), 1561 (291), 1578 (307) ; calepinages 286, 287, 291, 307 ; éventuels leads orphelins des essais interrompus. Aucun devis envoyé, aucun réglage ni catalogue modifié. Le seuil 98 sur 307 n'a pas été enregistré.
