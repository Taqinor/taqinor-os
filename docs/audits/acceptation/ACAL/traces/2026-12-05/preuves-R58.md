# Preuves R58 — Démarrage rapide, motifs et réglages (seul relecteur qui écrit les réglages, D-ACAL-182)

- Code servi : `702c2e3f5` (main, lot 21 compris). Front : http://127.0.0.1:5251. API : :8041. Compte : `anon_admin`.
- Date : 06/12/2026. Toutes les heures sont en UTC.
- Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/R58/`. Chaque capture citée a été REGARDÉE avant le verdict.
- Sauvegarde intégrale des réglages, prise avant toute écriture : `SAUVEGARDE_0.json` (GET `calepinage/parametres/`, 200, 14 sections, 03:22:59Z).
- Objets créés : lead 1820 « Preuve-R58 … » ; calepinage 548 « Preuve-R58 copie 404 » (CAL-2612-0548), copie de 404 par `POST calepinages/404/dupliquer/` (03:24Z).
- Calepinages cités par la mission : 1983, 2018, 1898 et 1899 donnent 404 sur cette pile (`s0.out`). Équivalents dits à chaque tâche.
- Aucune simulation lancée (un autre relecteur simule). Aucun devis envoyé. Lecture seule du calepinage 241 (déjà simulé, objet d'un autre relecteur).

## ACAL1619 — « Pour un résultat complet » : le compte égale les lignes, chaleur comprise

Calepinage cité : 1983 → 404. Pour un équivalent il faut un résultat RANGÉ, frais et incomplet. Le parcours `scan2.mjs` lit `GET calepinages/<id>/resultat/` sur la pile (`scan2.out`) : 92 résultats frais, tous `complete: true` ; 9 périmés, sans `complete`. Le bloc `ResultatIncomplet` n'est rendu que si `total.complete === false` (`BandeauProvenanceProduction.helpers.js::estIncomplet`). En plus, le profil de départ est appliqué en entier (Démarrage rapide : « Aucun réglage à remplir », capture `1311_1_reel.png`).

| Clause | Geste | Vu | Verdict |
|---|---|---|---|
| L'écran qui annonce « N pertes ne sont pas encore comptées » en liste N (ou « N autres dans Voir les étapes ») | Résultats en Guidé sur 241 (`a1.mjs`) | Résultat complet. Pas de bloc « Pour un résultat complet ». Bandeau du bas : « Non renseigné(s) : « dégradation annuelle du module (%/an) », « dégradation du module la première année (%) » » (`1619_1_resultats_guide.png`, regardée) | NON-JOUEE : il faut un résultat incomplet, donc une SIMULATION après avoir vidé des réglages. Interdit à ce relecteur |
| Chaleur comprise, avec son remède « Réglages simulation › coefficients par type de pose » | idem | idem | NON-JOUEE (même motif) |

Couverture hors écran : `backend/django_core/apps/calepinage/tests/test_acal_pertes_servies.py::test_remede_societe_localise_ligne_servie`. La preuve en direct est due par le relecteur qui simule.

## ACAL1741 — « ? » du P90 « non publiée » sans unité ; dégradation nommée en français

Calepinage cité : 2018 → 404. Équivalent : 473 (objet d'un autre relecteur, LECTURE seule). Sur 473, `resultat` sert `p75/p90/p95_kwh: null` avec `p90_kwh_motif: ""` (`c1.out`). Contre-épreuve : 241, où le P90 est servi. Parcours `c2.mjs` : Expert › rail « Résultats » › onglet Production › « Détails statistiques » › « ? » du P90, puis P75 et P95.

| Clause | Geste | Vu (mot pour mot) | Verdict |
|---|---|---|---|
| Le « ? » du P90 lit « non publiée », sans unité | 473, clic sur le « ? » de « P90 (ANNUEL) » | Bulle : « Année basse : la production l'atteint ou la dépasse neuf années sur dix ; ici valeur non publiée. C'est la valeur prudente à retenir pour un financement. Voir le lexique complet ». Aucun « kWh » collé. P75 et P95 : même forme, « ici valeur non publiée. » (`1741_a_p90_bulle.png`, regardée). Recherche `non publiée? (kWh\|%\|m³/h)` sur la page : 0 occurrence | PROUVEE |
| Contre-épreuve : la valeur présente garde son unité | 241, même geste | « … ; ici 7 139,9 kWh. … » (`c2_b.out`) | PROUVEE |
| La phrase sous « Pourquoi ce chiffre ? » ne montre plus « FicheTechnique.degradation_annuelle_pct » | 473 et 241, Production, sous « Pourquoi ce chiffre ? » | « La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est OMIS et seule l'année 1 est publiée. Non renseigné(s) : « dégradation annuelle du module (%/an) », « dégradation du module la première année (%) ». Voir la fiche du module » (`1741_a_degradation.png`, regardée ; idem en Guidé sur 241, `1619_1_resultats_guide.png`). Aucun « FicheTechnique » sur la page | PROUVEE |

Écart avec le Given/Then, hors « fini quand » : la bulle ne donne pas de raison (« Cette valeur n'est pas publiée : <raison> » attendu). Sur 473 le serveur sert `p90_kwh_motif: ""`, donc il n'y a aucune raison à dire. Non jouées : les bulles Raccordement, Cheminement et Pompage citées par le constat (« valeur non publiée % / m³/h »). Aucun calepinage servi n'avait ces valeurs absentes sous la main.

## ACAL1637 — Refus de l'export « Ombrage module par module » : la vraie consigne, sans clé

Calepinage cité : 1898 → 404. Équivalent : ma copie 548 (aucun accès solaire par module rangé). Parcours `d2.mjs` : Expert › rail « Résultats » › onglet « Séries » › 4e carte « Ombrage module par module (CSV) » › « Télécharger ».

| Clause | Geste | Vu (mot pour mot) | Verdict |
|---|---|---|---|
| Le refus dit « saisissez un obstacle avec sa hauteur dans l'atelier puis enregistrez » | clic « Télécharger » de la 4e carte | Sous la carte, en rouge : « Aucun accès solaire par module n'est enregistré : saisissez un obstacle avec sa hauteur dans l'atelier puis enregistrez. ». Le bouton passe grisé (`1637_4_refus.png`, regardée). Réseau : `GET export-csv/?quoi=ombrage_modules` → 409 | PROUVEE |
| Sans la clé `acces_modules` en tête | idem | Le texte affiché commence par « Aucun accès… ». « acces_modules » n'apparaît nulle part dans le texte de la page (`d2.out`, `refusPage`). La clé n'existe que comme nom de champ JSON de la réponse 409 | PROUVEE |

## ACAL1970 — Motif `orientation_nord` d'un pan en pente tourné au nord, sans module

Équivalent : ma copie 548. Sa Zone 1 est en pente (22°). Parcours `d1.mjs` : Expert › Toit › « 1 pan » (03:38Z), puis « Enregistrer le calepinage » (03:38:10Z), puis relecture et réouverture. Lecture du plan de pose : `pp.mjs` (03:44Z).

| Clause | Geste | Vu (mot pour mot) | Verdict |
|---|---|---|---|
| Un pan en pente à 22° orienté au nord (azimut 0°) sans module enregistre `motifsPansVides.<pan> = {code:'orientation_nord', message, mesures}` | « 1 pan », puis « Enregistrer le calepinage », puis `GET calepinages/548/layout/` | Statut : « Toit découpé en 1 pan. », « Conception enregistrée. » (`1970_2_enregistre.png`, regardée). Document : `"area-5": {"code":"orientation_nord","message":"Aucun module : pan en pente (22°) orienté au nord (azimut 0°)","mesures":{"penteDeg":22,"azimutDeg":0}}`. Zone 1 = area-5, 0 panneau (`d1.out`, `pp.out`) | PROUVEE |
| Le message dit « pan orienté au nord » | idem | « … pan en pente (22°) orienté au nord (azimut 0°) » | PROUVEE |
| Persistance : rouvrir ⇒ identique | réouverture de 548 (Expert) | Carte Recommandation « Toit en pente ~22° · face nord · portrait », sous « Panneaux à poser 15 » : « 0 posés / 15 cible — seuls 0 tiennent en pente — Aucun module : pan en pente (22°) orienté au nord (azimut 0°). » (`1970_5_tiennent.png`, regardée) | PROUVEE |
| La planche l'imprime | `GET plan-pose.pdf/` (200), page 1 rendue en PNG | Au barycentre de la Zone 1 : « Aucun module : pan en pente (22°) orienté au nord (azimut 0°) » (`1970_plan_pose_p0.png`, regardée ; texte extrait par PyMuPDF) | PROUVEE (plan de pose) |

La planche d'implantation (`planche.svg/` et `planche.pdf/`, 200) n'imprime PAS le motif. On y lit seulement « Zone 1 — azimut 0° · inclinaison 22° » (`1970_3_planche_svg.png`, regardée). C'est voulu par le code servi : `services/planche.py::_motif_de_pan_vide` n'est appelé que pour `contenu == CONTENU_POSE` (ACAL550). Ce n'est donc pas un défaut de cette tâche. Le lecteur nommé par le plan est le plan de pose, et il imprime le motif.

## ACAL1311 — Démarrage rapide : page à soi, case par réglage, « Remplir les N réglages vides » n'écrase pas les saisies

État d'entrée : le profil était appliqué en entier, et l'écran disait « Aucun réglage à remplir » (`1311_1_reel.png`, regardée). Pour jouer les clauses, j'ai fait une écriture contrôlée D-ACAL-182 (`e1.mjs`, sortie `e1.out`). À 03:49:40Z, un PUT `parametres/` (200) a vidé 3 réglages (`b0_iam`, `salissure_mensuelle_pct`, `indisponibilite_forfait_pct`) et posé 2 saisies société (`mismatch_fabricant_pct` 1,5 ; `ohmique_dc_conception_pct` 1,2). Le parcours se fait ensuite à l'écran, à 1440×900. Tout est remis à 03:49:59Z (voir le tableau plus bas).

| Clause | Geste | Vu (mot pour mot) | Verdict |
|---|---|---|---|
| Page à elle, `/calepinage/reglages/demarrage-rapide`, avec un fil d'Ariane | ouvrir l'URL | Fil d'Ariane « Réglages / Calepinage / Démarrage rapide ». Titre « Démarrage rapide » (`1311_2_vides.png`, regardée) | PROUVEE |
| 5 colonnes, sans JSON brut | idem | En-têtes « Remplir · Réglage · Valeur proposée · Source · État ». 16 lignes. Aucune accolade, aucune clé technique (`_pct`…) dans le texte des lignes (`e1.out`, `ecran1.rows`) | PROUVEE |
| Nom français par réglage | idem | « Reflets du verre », « Façon de calculer les reflets », « Écarts entre panneaux », « Échauffement selon la pose », « Poussière sur les panneaux », « Arrêts de l'installation »…, chacun avec sa phrase d'explication | PROUVEE |
| Source courte « PVsyst · ouvrir » | idem | « PVsyst ouvrir ↗ » sur les lignes PVsyst. Sur les lignes sans logiciel : « valeur de départ SUPPOSÉE ouvrir ↗ » (voir les observations pour l'alignement) | PROUVEE |
| Une case par ligne : cochée sur les vides, et on ne peut pas la cocher sur les saisies | idem, puis décocher et recocher une case | Les 3 « Vide » sont cochées et actives. « Déjà renseigné par vous (1,5 %) — conservé » : case décochée et désactivée. « Posée par le profil (retirable) » : case désactivée. Si je décoche une case, le bouton dit « Remplir les 2 réglages cochés » ; si je la recoche, « Remplir les 3 réglages vides » (`e1.out`) | PROUVEE |
| « Tout saisir à la main » et « Remplir les N réglages vides » remplacent les anciens boutons | idem | Pied de page : « Retirer le profil », « Tout saisir à la main », « Remplir les 3 réglages vides → » (`1311_2_vides.png`) | PROUVEE |
| Remplir écrit seulement les vides et garde les saisies | clic « Remplir les 3 réglages vides » (03:49:50Z) | Réseau : `POST profil-depart/ {"cles":["b0_iam","salissure_mensuelle_pct","indisponibilite_forfait_pct"]}` → 200, `appliquees` = ces 3, `ignorees` []. Écran : « 3 valeurs appliquées ». Les 3 lignes passent à « Posée par le profil (retirable) ». Le bouton devient « Aucun réglage à remplir » (grisé). « Déjà renseigné par vous (1,5 %) — conservé » reste (`1311_3_apres.png`, regardée). Document : les 2 saisies valent toujours 1,5 et 1,2 (source societe). Rien n'est écrit dans `electrique_societe` | PROUVEE |
| Persistance | recharger la page | Mêmes états, rien à remplir (`1311_4_recharge.png`, regardée) | PROUVEE |

Fidélité à la maquette (`1311_0_maquette_v2.png` et `_v1`, regardées, contre `1311_2_vides.png`) : PROCHE. Le fil d'Ariane, le titre, le chapeau, la pastille « valeur publiée, non mesurée », les 5 colonnes, les cases, le libellé d'état « Déjà renseigné par vous (…) — conservé » et le pied de page sont ceux de la maquette. Ce qui diffère :
- le servi liste aussi les réglages déjà posés par le profil (« Posée par le profil (retirable) ») ;
- les réglages sans valeur publiée sont repliés dans « 60 réglages sans valeur publiée (à saisir par vous) », avec un lien « Saisir », au lieu d'une ligne « Aucune valeur publiée — Saisir » ;
- le pied de page a en plus « Retirer le profil » ;
- Échauffement lit « 29 · 15 W/m²K » (« Pose libre · dos isolé ») contre « 29 · 20 · 15 » dans la maquette.

### Réglages société écrits (D-ACAL-182) — heures UTC

| Réglage | Avant (SAUVEGARDE_0, 03:22:59Z) | Pendant | Remis (relu) |
|---|---|---|---|
| `simulation.b0_iam` (Reflets du verre) | 0,05, source texte | absente (PUT 03:49:40Z), puis 0,05 par « Remplir » (03:49:50Z) | 0,05 texte, relu 03:49:59Z |
| `simulation.salissure_mensuelle_pct` (Poussière) | 3, texte | absente (03:49:40Z), puis 3 par « Remplir » (03:49:50Z) | 3 texte, relu 03:49:59Z |
| `simulation.indisponibilite_forfait_pct` (Arrêts) | 2, texte | absente (03:49:40Z), puis 2 par « Remplir » (03:49:50Z) | 2 texte, relu 03:49:59Z |
| `simulation.mismatch_fabricant_pct` (Écarts entre panneaux) | 2, texte | 1,5 societe (03:49:40Z) | 2 texte : PUT 03:49:58Z, relu 03:49:59Z |
| `simulation.ohmique_dc_conception_pct` (Câbles côté panneaux) | 1,5, texte | 1,2 societe (03:49:40Z) | 1,5 texte : PUT 03:49:58Z, relu 03:49:59Z |

Durée entre la première écriture et la remise : 18 s. Relecture à 03:49:59Z : diff [] contre la sauvegarde (`APRES_e1.json`). Contrôle final `fin.mjs` à 03:52:20Z : `GET parametres/` → 200, 14 sections sur 14, comparaison clé par clé et section par section : **diff []** (`fin.out`, `APRES_fin.json`). Aucun autre réglage n'a été écrit pendant la mission.

## Autres observations

- À vérifier (548, après « 1 pan ») : le statut dit « Panneaux qui tiennent : 8 », alors que la carte Recommandation dit « 0 posés / 15 cible — seuls 0 tiennent en pente ». Les deux textes sont dans le DOM (y≈1920 et y≈5970), mais seul le second a été capturé (`1970_5_tiennent.png`). Ces deux chiffres se contredisent sur le même écran.
- À vérifier (548) : la Zone 2 est elle aussi un pan nord à 22° sans module, et je n'ai pas vu de motif pour elle. Les zones de la géométrie copiée se recouvrent. Sur le plan de pose, le motif de la Zone 1 recouvre des modules de la Zone 3 (`1970_plan_pose_p0.png`).
- La légende du plan de pose n'a pas d'entrée « Module posé » (`1970_plan_pose_p0.png`).
- Démarrage rapide : sur les lignes « valeur de départ SUPPOSÉE », le lien « ouvrir ↗ » sort de la colonne Source et se colle à la colonne État (x≈1043–1098 ; `1311_2_vides.png`). Le message « 3 valeurs appliquées » s'affiche en petit gris sous la carte du pied de page, hors de la carte (`1311_3_apres.png`), et passe facilement inaperçu.
- ACAL1741 : la carte dit « non calculée » et la bulle dit « non publiée ». Sur 241, la bulle donne 7 139,9 kWh et la carte 7 140. Sur 473, P50 vaut 0 kWh et PR 0,0 % (le résultat de 473 appartient à un autre relecteur).
- La console affiche des 403 répétés à l'ouverture de l'atelier (compte anon_admin).

## Objets créés (à nettoyer)

- Lead 1820 « Preuve-R58 … ».
- Calepinage 548 « Preuve-R58 copie 404 » (CAL-2612-0548), modifié par « 1 pan » puis « Enregistrer » (03:38:10Z).
- Aucun réglage société laissé modifié (diff [] à 03:52:20Z).
