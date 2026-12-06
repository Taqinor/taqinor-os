# Lot 22 — fichiers de référence dont un TEXTE a changé (lane `lot22/refus-references`, 06/12/2026)

Autorisation : réponse n° 3 du fondateur (`reponses-fondateur-0612-d.md`) — un fichier de référence (golden,
`contract_samples`) n'est mis à jour que si SEUL un texte y change. Chaque chaîne a été éditée à la main ; la preuve
« texte seul » est un parcours JSON avant / après (même suite de clés, même structure, aucune valeur non textuelle
changée) ; la preuve « identique à ce que le code produit » est dite à chaque ligne.

Format : fichier, chemin JSON, phrase avant → phrase après, preuve.

## Travail 1 — motif de l'étape « thermique » (`services/thermique.py::perte_thermique`)

Fichier : `backend/django_core/apps/calepinage/tests/golden_simulation/cascade_pluriannuelle_casablanca.json`
(`/attendu/cascade/etapes[11]/motif_omission_non_compare`)

- Avant : « La fiche du panneau ne porte pas son coefficient de puissance (« temp_coeff_pmax_pct_c ») : la perte
  thermique ne peut pas être calculée. Champ manquant : « fiche_module.temp_coeff_pmax_pct_c ». »
- Après : « La fiche du panneau ne porte pas son coefficient de puissance (« Coefficient de température Pmax ») : la perte
  thermique ne peut pas être calculée. Champ manquant : « fiche_module.temp_coeff_pmax_pct_c ». »
- Le « Champ manquant : « chemin » » final est le contrat relu par `a_renseigner.py` : il ne change pas.
- Preuve code : la fonction pure `perte_thermique({}, [])` appelée hors Django, privée de la phrase du forfait
  (`PHRASE_FORFAIT`, retirée par `etapes/thermique.py`) puis suivie du suffixe du contrat, est égale caractère pour
  caractère à la chaîne du fichier.
- Le mot « Coefficient de température Pmax » est le `<label>` du champ dans le formulaire de la fiche produit
  (`frontend/src/pages/stock/ProduitForm.jsx`, champ `temp_coeff_pmax_pct_c`).
