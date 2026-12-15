# Relecture adverse — cloud/toit-plat
Tête relue : 55d2813024 · base : origin/dev-lot25 2909ce1b8b (une seule base de fusion) · 2026-12-15
Tâche visée : ACAL1250 (D-ACAL-62 = tous, sauf calepinages liés à un devis accepté ou signé ; « liste des écarts produite avant tout changement »).
Fichiers : nouvelle commande `calepinage/management/commands/acal_dryrun_toit_plat.py`, `calepinage/selectors_devis.py::etats_des_devis_du_calepinage`,
test `calepinage/tests/test_traduction_layout.py` (classe `LaCommandeABlancToitPlatNEcritRien`, TestCase). Aucun golden, liste figée ni contract_samples touché.

## Exécuté
- `manage.py test` des classes sans base `LesTypesDObstacleDeLAtelierSeTraduisent`, `LaLatitudeDuSiteEstDeclaree` (porte
  `test_un_toit_plat_au_curseur_garde_ses_rangees` : plat + 22° ⇒ ANTI_OMBRAGE, pente 0), `LeDocumentDOrEstAccepteParLeSchema` : 14 tests OK.
- Script pur (`scripts/toit_plat_check.py`) sur `grandeurs_qui_changent` : plat 22° posé → inclinaison + production ; plat 0°, incliné 22°,
  plat avec châssis `tiltDeg`, plat non pavé → [] ; plat 22° + incliné 22° même azimut → + chaînes ; zone non-dict en tête → alignement gardé.
  `_categorie` : accepté → EXCLU ; envoyé + signé → EXCLU ; refusé → envoyé ; brouillon → libre (conforme à D-ACAL-62).
- Mutant : `_visee` sans la garde « pente non nulle » → le plat 0° est listé (le script le montre). Le test qui le rougirait
  (`test_trois_categories…`, cas `pente_nulle`) est avec base : NON exécuté. Arbre remis propre (`git checkout`).
- flake8 (max 120) sur les 3 fichiers : propre.

## Bloquant
aucun

## Facultatif
- La tâche ACAL1250 n'est PAS close par cette branche (voulu : commande à blanc d'abord). État lu : la traduction au chiffrage est déjà
  plate (`services/traduction.py::_pente_et_azimut`, D-ACAL-149) et le devis lit déjà le plat à 0 par `regles_calcul.toit_plat_ouvert`
  (D-ACAL-194) ; il reste les lecteurs du calepinage lui-même qui appellent `pans_du_document(document)` sans `toit_plat_corrige`
  (`services/simulation.py` l.249, `services/production.py` l.144, `services/chaines.py`) : c'est le changement à faire après lecture de la liste.
- Écart à trancher pour la suite : `toit_plat_ouvert` (D-ACAL-194) ouvre aussi un devis ACCEPTÉ non signé électroniquement, alors que
  D-ACAL-62 dit « accepté ou signé ⇒ garde son calcul ». La commande les range bien en EXCLU ; le chemin devis ne le fait pas.
- Chaînes : la commande compare des partitions exactes (inclinaison, azimut) ; `services/chaines.py` fusionne avec une tolérance
  (`_fusions_de_pans(..., tolerance_deg)`) : la grandeur « chaînes » peut être sur- ou sous-annoncée.
- Garde « SELECT seulement » par préfixe de texte : une requête `WITH …` serait refusée à tort (aucune aujourd'hui).
- `etats_des_devis_du_calepinage` : import de `apps.ventes.selectors_calepinage` depuis un fichier déjà importeur (l.140) : conforme.

## Non vérifié
- Les 6 tests de la commande (TestCase, Postgres requis) : non exécutés ; commande non lancée sur une base.
- Jumeaux 2D/3D/planche (`services/planche.py`) et site public (`apps/web` `panVierge`, pitchDeg 22) : hors de ce commit, non relus en détail.

PRÊTE
