# Lot 90, critique du delta serveur (1a4674b1e9..5b1c637200)

**Verdict : PEUT FUSIONNER SAUF 1 correction** (D1, D-ACAL-387 : la révision retire des lignes qui ne sont pas des doubles).

Réserve : `gh pr checks 1770` ne montre aucun rouge à la rédaction, mais les huit `backend-tests-shard` et les huit
`api-fuzz-pr` sont encore en attente. Le verdict suppose qu'ils finissent verts.

Méthode : lecture du code et du diff des 24 commits « lot 90 » (39 fichiers) ; exécutions en Python pur. Django n'est pas
installé sur ce poste : aucun test à base de données n'a été joué ici. Ce qui est lu et ce qui est exécuté est dit à chaque fois.

## BLOQUANT

Aucun.

## MAJEUR

### D1. À la révision, une ligne vendue qui n'est pas un double est retirée de la V2 (D-ACAL-387)

`backend/django_core/apps/ventes/domain/revision_lignes.py:45-47` (`GENRES_PAR_LE_NOM`), `:141-160` (`_genre`),
`:163-171` (`_double_possible`), appliqués par `garder_les_lignes_non_decidees` (`:224-253`).

**Cause.** À 1a4674b1e9, cette ressemblance par mot ne servait qu'à un avertissement (« peut faire double ») : la ligne restait.
Le delta en fait une suppression sans resserrer la règle. Un seul mot suffit, où qu'il soit dans la désignation :
« pose », « montage », « protection », « tableau », « livraison », « supervision ».

**Scénario.** Devis résidentiel envoyé, ligne ancienne « Pose d'un garde-corps » (`ligne_composee` vide, ni prix ni quantité
verrouillés), puis « Réviser » sur la conception du lead. La V2 porte « Installation », donc le garde-corps part. Le total
baisse de son prix et le travail n'est plus vendu.

**Exécution.** `_contredite` et `_double_possible` réels, `classer_produit` extrait du fichier, produit absent, sélecteurs de
stock doublés ; lignes composées : Tableau De Protection AC/DC, Installation, Transport, Suivi journalier.

| Ancienne ligne | Déjà écartée avant D-387 (`_contredite`) | Dite en double avec |
|---|---|---|
| Coffret de protection AC/DC (cas de la décision) | non | Tableau De Protection AC/DC : juste |
| Main d'œuvre et pose (cas de la décision) | non | Installation : juste |
| Pose d'un garde-corps | non | Installation : **faux** |
| Pose d'une borne de recharge | non | Installation : **faux** |
| Dépose de l'ancien chauffe-eau et pose du nouveau | non | Installation : **faux** |
| Percement et pose de fourreaux | non | Installation : **faux** |
| Montage échafaudage | non | Installation : **faux** |
| Grille de protection anti-oiseaux | non | Tableau De Protection AC/DC : **faux** |
| Protection incendie extincteur | non | Tableau De Protection AC/DC : **faux** |
| Clôture de protection | non | Tableau De Protection AC/DC : **faux** |
| Supervision du chantier | non | Suivi journalier… : **faux** |
| Démontage de l'ancienne installation | oui | Installation : **faux** |
| Extension de garantie installation 5 ans | oui | Installation : **faux** |
| Installation d'une borne de recharge | oui | Installation : **faux** |
| Contrat annuel de nettoyage de l'installation | oui | Installation : **faux** |

Les quatre dernières partaient déjà à 1a4674b1e9, par `_contredite` : le mot « installation » suffit à les classer. Le delta
leur ajoute une phrase fausse, « faisait double avec « Installation » ». La dernière contredit C16 (un service d'entretien reste) :
`SERVICE_D_ENTRETIEN.match` ne regarde que le début de la désignation.

`_double_possible` ignore aussi `optionnelle` : une option gratuite ou facultative part de la même façon (lu, pas exécuté).

**Ce qui limite la portée.**
- Seules les lignes de provenance inconnue sont visées. `ligne_composee=False`, un prix ou une quantité verrouillés, une remise de
  ligne rendent le devis « retouché » : il n'est pas recomposé (`brouillons.py::_realigner`, `est_retouche`). Un prix négocié
  marqué comme tel est donc protégé.
- « Nettoyage des panneaux », « Entretien… » en tête de désignation : gardés.
- Sur les 121 désignations tirées de `seed_catalogue.py`, 12 partent par cette seule règle, toutes de vraies protections AC ou DC.
  Le défaut vise les désignations libres.
- La V2 est un brouillon, et la ligne retirée figure dans `lignes_changees` avec son prix.
- `origin/main` n'a pas `revision_lignes.py` et recompose sans rien remettre : ce n'est pas une perte nouvelle face à la
  production, c'en est une face à 1a4674b1e9 et un écart à la décision (« ancienne ligne qui peut faire double »).

**Provenance vide, pas seulement ancienne.** Le modèle vaut `NULL` par défaut et `LigneDevisViewSet.perform_create` ne pose pas la
provenance dans le code lu : une ligne ajoutée aujourd'hui par `POST devis-lignes/` paraît donc visée aussi (lu, pas exécuté).

**Correction attendue.** Pour retirer, exiger que la désignation ne dise que le genre (« main d'œuvre et pose », « pose et
installation », « coffret de protection AC/DC ») ; dès qu'elle nomme un autre objet, garder la ligne et la signaler, comme
avant. Lire l'entretien partout dans le nom (`search`). Épargner `optionnelle=True`. Ajouter au test de D-ACAL-387 des désignations
qui doivent rester : il n'en a qu'une proche du piège, « Livraison sur site », et la V2 n'y vend pas de transport.

## MOYEN

Aucun.

## Points jugés sans défaut

| Point | Jugement | Preuve |
|---|---|---|
| D-ACAL-384, total annuel | juste : seule la répartition change, `prod_kwh` n'est pas touché ; la somme des 12 barres arrondies peut s'écarter de quelques kWh, comme avant | lu : `etude_chiffrage.py:341-371`, `productible.production_mensuelle` |
| D-ACAL-384, PDF et page publique | même série : `prod_kwh` et `prod_profil_mensuel` | lu : `charts.py:426`, `payload_economie._monthly_production` |
| D-ACAL-384, devis déjà envoyé | garde ses barres, clé absente ou posée après l'envoi | lu : `regles_calcul`, `selectors_deploiement` |
| D-ACAL-384, étude absente, moins de 12 mois, somme nulle | profil d'avant | lu : `_mois_de_l_etude_horaire` |
| D-ACAL-386, sans courbe ni débit déclaré | aucun m³/jour ; test présent, non joué ici | lu : `test_d_acal_386_ni_envoye_ni_sans_courbe` |
| D-ACAL-386, devis envoyé | plan rangé au devis, jamais le dessin | lu : `pompage_pose.py:64-70` |
| D-ACAL-386, sans pans | comportement d'avant | lu : `pans_de_pompage` rend `[]` |
| D-ACAL-386, écran et deux PDF | même volume ; test présent, non joué ici | lu : `test_d_acal_386_ecran_et_deux_pdf_disent_le_meme_volume` |
| D-ACAL-387, devis envoyé ou signé | jamais écrit : la V2 est créée puis recomposée, dans une transaction | lu : `brouillons.py:627-657` |
| C19, C20 | le nettoyage ne prend plus le barème de la pose ; avertissement par l'éditeur et par `devis-lignes/` (POST et PATCH) | lu : `suit_le_bareme_par_panneau`, `ligne_devis.py:251-264` |
| C19, autres lecteurs de `porte_bareme_par_panneau` | aucun ne redonne le barème à un nettoyage : gel à l'envoi, remise, variante de taille, décision (clé `installation`) | lu : `envoi.py:121`, `tarification.py:165`, `variantes_taille.py:38`, `decisions.py:449` |
| A62, A65 | changement de classe sous la coupure de C8 ; un devis parti avant garde son compte | lu : `role_du_texte`, `economie_ci._est_panneau`, `pipeline._categorie_soeur` |
| A66 | filtre de société gardé, autre société : 404 | lu : `calepinages.py:1190-1205`, `calepinages_visibles` |
| B1 du premier critique | corrigé | exécuté : `python -m unittest apps.calepinage.tests.test_imports_croises_ventes core.tests.test_calepinage_purete`, 12 tests, OK |
| M1 | corrigé | exécuté : `est_prestation` sur neuf noms |
| M2, M3 | corrigés | lu : `dossier_8221.py:338-370`, `classe_ligne.py:107-133` |
| `prix_achat`, marge | aucune ligne ajoutée n'en parle | exécuté : grep sur le diff du lot |
| Imports entre domaines | aucun `models` ni `views` d'un autre domaine ajouté | exécuté : même grep |
| Migrations | aucune dans les commits du lot ; les deux du diff viennent de la fusion de `main` | exécuté : `git diff --stat` |
| Tests | les assertions retirées suivent D-ACAL-384 et D-ACAL-387 ; `VERSION_RENDU` 14 à 15 est justifié dans le code | lu : lignes retirées des commits du lot |

**D-ACAL-386, plusieurs pans : la règle est écrite.** Chaque pan est calculé à son plan et pondéré par ses panneaux. Mais la pente de la
fiche du lead, quand elle est saisie, remplace celle de tous les pans du toit. Exécuté sur `plans_de_la_pose`, pans à 10° sud
(6 panneaux) et 45° ouest (4) : sans fiche, 10° et 45° ; avec une fiche à 20°, 20° et 20°. C'est la règle de D-ACAL-325, que
D-ACAL-386 étend. Le libellé de D-ACAL-386 dit pourtant « inclinaison et orientation des pans du calepinage ». Ce n'est pas compté
comme défaut ; l'orchestrateur doit savoir qu'un brouillon dont la fiche porte une pente ne suit pas la pente dessinée.

## Non couvert

- Aucun test Django, aucun rendu PDF, aucune route appelée. D1 est prouvé sur les fonctions de décision, pas sur une révision en base.
- Résultat des tests serveur de la CI pour la tête 5b1c637200 : en attente.
- Commerce, industrie et pompage pour D1 : les rôles de marché étaient doublés, seul le résidentiel a été exécuté.
- Si un devis envoyé dont l'eau vient des pans dessinés est recalculé (correction sur place) pendant une panne de PVGIS, je n'ai pas
  établi s'il garde son m³/jour : aucun test ne part d'un devis envoyé avec un plan estimé rangé.
- Écran et site public.

## OPTIONNEL

- Test de pompage à deux pans de pentes différentes : la suite n'a que deux pans de même pente (20° est et ouest).
- `ChangementsVersion.jsx` n'affiche pas `motif` : le vendeur lit « Retirée : … » et le prix, pas la raison.
- « Panneaux solaires : nettoyage annuel » redevient un panneau depuis A61 (exécuté : prestation à 1a4674b1e9, panneau ici et sur
  `main`). Choix écrit au rapport A61.
