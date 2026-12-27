PAS PRÊT

# Lot 90, cloud A (serveur) : rapport

Branche `lot90/cloud-a-serveur`, tirée de `origin/main` 11dee73e6c.

**Limite de l'environnement** : base PostgreSQL locale dont les tables viennent des modèles, sans rejouer les
migrations. Les tests Django cités ont tourné là ; la CI reste le juge.

## Tâches

### A1, ACAL2052 : corrigée
- Commits : 4c65109f7a, 17ba46af33, 24c681407a, et celui qui porte ce rapport.
- Un onduleur actif dont la fiche est incomplète dit maintenant « sa fiche technique est à compléter : <champs> ».
  « plus au catalogue » reste réservé au produit supprimé, archivé ou d'une autre société.
- Jumeaux : module et onduleur désignés sur le lead (`porte_calepinage.py`) disent « sans prix » ou « autre genre »
  quand c'est la vraie cause. Batterie : distinguait déjà « introuvable » et « sans prix »
  (`ventes/domain/creation_calepinage.py`), rien à changer.
- Tests : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_onduleur_actif_a_fiche_incomplete_dit_le_champ_a_remplir_jamais_plus_au_catalogue` ;
  `ventes/tests/test_conception_lead.py::test_e6b1_designation_sans_prix_jamais_un_refus` et `…archivee…`.
- Joué : `manage.py test apps.calepinage.tests.test_acal_regle_de_copie`, 63 tests OK ; `test_conception_lead -k e6b1` OK ;
  rouge constaté avec le correctif retiré.
- Fichiers : `calepinage/services/{equipements,devis,variantes}.py`, `ventes/conception/porte_calepinage.py`, les deux tests.
