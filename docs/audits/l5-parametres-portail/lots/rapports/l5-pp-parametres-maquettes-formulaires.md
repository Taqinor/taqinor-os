# Paramètres : maquettes, formulaires et suites (02/01/2027)

Branche `l5-pp/parametres-lot1`, avec `origin/l5-pp/pr4-lots` b45e52cac8 fusionné. Aucune PR, aucune migration, aucune dépendance.

## Constat F3 : les comptes du portail dans « Équipe »

Les comptes des clients, fournisseurs et partenaires ne sont plus proposés comme chef, membre ou responsable, ni leurs rôles comme rôle par défaut d'une fonction. Un compte externe déjà en place reste visible, marqué « compte externe, à retirer ».

La même liste fautive servait à trois autres écrans, corrigés aussi : Alertes KPI, Messages d'accueil, Plans de commission. Règle unique : `pages/parametres/comptesEquipe.js`.

Captures avant et après, 1440 et 390 px : `captures-maquettes-parametres/equipe-avant-apres-*.png`. Quatre essais dans `EquipeTerrainSection.test.jsx` ; trois rougissent sans le filtre des comptes.

**Demande à CRM.** `apps/crm/collegues.py::collegues_assignables` rend encore les comptes du portail, et sa réponse ne porte pas leur portée : l'écran ne peut pas les écarter. Elle sert au responsable des nouveaux leads, à l'installateur par défaut et au chef d'une équipe terrain choisi par un responsable terrain. Y ajouter `portee='interne'` suffit.
