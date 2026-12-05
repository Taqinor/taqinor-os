# Preuves P46 (relecteur calepinage L5)

Pile : front 127.0.0.1:5251, branche servie `dev-lot12`, compte `anon_admin`, navigateur Chromium 1440x900.
Scripts, sorties et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P46/` (sortie de chaque script conservee en `*.out`).
Aucun montant, nom, telephone ni adresse dans cette trace.

| id | verdict | clauses vues (texte lu) | capture / fichiers | reproduction si defaut |
|---|---|---|---|---|
| ACAL853 | PROUVEE | Carte « Recommandation » avant tout module choisi : production non inventee, pas de chiffre de simulation tant qu'aucun module n'est pose ; apres choix module, carte coherente | `c1_853_avant_module.png`, `c1.mjs/.out` | |
| ACAL852 | PROUVEE | Lead sans facture (calepinage 396) : economies « — facture inconnue », aucun « 0 MAD » ni « ≈ 0 % » ; production « 7 580 kWh/an · simulation » sur les deux cartes | `k1_396_reco.png`, `k1_396_total.png`, `a1..a3.mjs/.out`, `k1.out` | |
| ACAL851 | PROUVEE | Module Jinko 710 W pose, onglet Production : valeurs en kWc et nombre de modules coherents (6 modules, pas 8 comme dans le texte exemple) | `c2_851_jinko710.png`, `c2_851_production.png`, `c2.out` | |
| ACAL780 | PROUVEE | Charges a venir : ajout, enregistrement, rechargement de la page, la charge est toujours listee (un premier controle vide etait un artefact de mon script, rejoue une fois : `e1.mjs`) | `d1_saisie.png`, `d1_ajoutee.png`, `e1_rechargement.png` | |
| ACAL781 | PROUVEE (partielle) | Ligne et detail des charges a venir affiches dans l'onglet consommation apres simulation. Clause « disparait sans charge » NON REJOUEE | `g1_781_charges.png`, `res398.json` | |
| ACAL755 | PROUVEE avec reserve | Onglet Series : pas disponible/choisi lisible (`#acal755-pas`), exports `serie_horaire.csv` et `serie_jour.csv` obtenus. Reserve : sur cette pile la serie est deja agregee par jour (fenetre 2014-2023 > 8784 points) | `i1_series.png`, `i2_pas_jour.png`, `i2.out` | |
| ACAL738 | NON JOUABLE | La « journee type » horaire n'existe pas sur la pile : la fenetre de simulation societe (2014-2023) force une serie journaliere ; seul reglage societe y change quelque chose, et il est interdit d'ecriture. Aucun ecran de journee type vu | `h1.mjs`, `h2.mjs` | |
| ACAL774 | NON JOUABLE | Cas exige : calepinage reglages remplis mais pan sans module, clic « Lancer la simulation », liste de refus avec ligne « module » cliquable. Je n'ai pas reussi a le monter : « Effacer » n'a pas retire les panneaux, `#rp9-need-minus` s'arrete a 1 panneau. Aucune liste de refus vue | `j1_*.png`, `j2_apres_lancer.png`, `j1.out`, `j2.out` | |
| ACAL813 | NON JOUABLE | Cas exige : champ au sol, onglet Optimiser, mois de juillet, texte « X° pour juillet, Y° pour l'annee ». Non tente : aucun calepinage de champ au sol disponible sur la pile et le monter exige un calcul long (budget d'appels epuise). Le composant d'optimisation (`PanneauOptimiser.jsx`) existe | aucune | |

## Autres observations
- 398 (lead avec facture, 6 x Jinko 710 W, 4,26 kWc) : carte Total « 6 697 kWh/an · simulation : 7 566 kWh/an (ecart - 11 %) » : l'ecart entre valeur servie et simulation est affiche, pas masque.
- Une simulation se lance automatiquement apres enregistrement : impossible de garder un calepinage « non simule » pour le cas 774.
- Ajouter une charge deux fois cree un doublon (supprime ensuite via le bouton supprimer de la ligne) ; pas de garde anti-doublon vue.

## Objets crees
- Leads d'essai « Preuve-P46 » : 1669 (calepinage 396, sans facture) et 1671 (calepinage 398, avec facture, simule).
- Charge a venir ajoutee sur 398 (un doublon retire). Aucun reglage societe, catalogue ni devis touche.
