# Paramètres : maquettes, formulaires et suites (02/01/2027)

Branche `l5-pp/parametres-lot1`, avec `origin/l5-pp/pr4-lots` b45e52cac8 fusionné. Aucune PR, aucune migration, aucune dépendance.

## Constat F3 : les comptes du portail dans « Équipe »

Les comptes des clients, fournisseurs et partenaires ne sont plus proposés comme chef, membre ou responsable, ni leurs rôles comme rôle par défaut d'une fonction. Un compte externe déjà en place reste visible, marqué « compte externe, à retirer ».

La même liste fautive servait à trois autres écrans, corrigés aussi : Alertes KPI, Messages d'accueil, Plans de commission. Règle unique : `pages/parametres/comptesEquipe.js`.

Captures avant et après, 1440 et 390 px : `captures-maquettes-parametres/equipe-avant-apres-*.png`. Quatre essais dans `EquipeTerrainSection.test.jsx` ; trois rougissent sans le filtre des comptes.

**Demande à CRM.** `apps/crm/collegues.py::collegues_assignables` rend encore les comptes du portail, et sa réponse ne porte pas leur portée : l'écran ne peut pas les écarter. Elle sert au responsable des nouveaux leads, à l'installateur par défaut et au chef d'une équipe terrain choisi par un responsable terrain. Y ajouter `portee='interne'` suffit.

**Et le serveur ?** Essayé sur la base locale, puis annulé : `POST crm/equipes/` et `POST installations/equipes/` acceptent (201) un compte client comme responsable et comme membre. L'écran ne le propose plus, mais rien ne l'empêche ailleurs. **Demande à Sécurité et Chantiers** : refuser un compte dont la portée n'est pas `interne` dans `authentication/equipes_structure.py::valider_membres_uniques` (équipes commerciales) et dans `installations/serializers.py::EquipeSerializer` (équipes terrain).

## 1. Écrans comparés à leurs maquettes

Montages (maquette à gauche, écran réel à droite) : `captures-maquettes-parametres/`. Les données diffèrent : la maquette a les siennes, l'écran montre la société de démonstration. À 1440 et 390 px, aucun élément ne dépasse la largeur.

Maquettes existantes : accueil, une section, « Ce que vos clients reçoivent », journal, une section au téléphone, Équipe, accès refusé. Société, Documents, Messages automatiques et Sauvegarde n'en ont pas : ils sont comparés à la maquette « une section ». L'accueil et le journal n'ont pas de maquette de téléphone.

### Corrigé

1. Accueil : il n'existait pas, `/parametres` ouvrait Société. Il y a maintenant la grande recherche, « Il reste à régler » et « Derniers changements ».
2. Recherche : chaque résultat dit son chemin et sa valeur actuelle.
3. Menu : sept familles aux noms de la maquette, le même sur toutes les pages, journal et sauvegarde compris.
4. Section : le titre est le nom de la section, la famille au-dessus.
5. Section : la barre dit ce qui change, de quoi à quoi, avec « Annuler » ; chaque champ changé garde sa valeur d'avant.
6. Ce que vos clients reçoivent : tableau serré, et à côté l'e-mail tel que le client le lit, avec l'essai. Au téléphone le détail s'ouvre sous la ligne.
7. Journal : avant et après côte à côte, chemin du réglage, portée du changement, heure dite en mots, première ligne ouverte.
8. Journal : les familles du filtre sont celles du menu (un essai serveur les compare).
9. Sauvegarde et export : marges, et « listes choisies » au lieu d'un nombre seul.
10. Téléphone : barre d'enregistrement sur une ligne, menu avec son titre sur toutes les pages.

Puis, sur les constats d'un relecteur neuf (captures seules, sans ce rapport) :

11. Journal : 34 réglages de la société (remise maximale, mot de passe, horaires du Ramadan, forfaits…) étaient rangés sous « Société », sans lien vers leur écran. Chacun a maintenant sa famille et son bouton « Ouvrir le réglage ».
12. Journal : le barème s'affichait en vidage technique ; il se lit « jusqu'à 100 kWh 0,916272 MAD/kWh », et seules les tranches changées paraissent. Décimales à virgule.
13. Accueil : « Derniers changements » dit avant et après, sur deux lignes au lieu d'une valeur coupée.
14. Recherche « relance » : quatre réponses au lieu de deux (niveaux des impayés d'abord, envoi, texte de l'e-mail, cadences commerciales).
15. Ce que vos clients reçoivent : « Coupé » ne s'affiche plus à côté d'un interrupteur allumé, et la page dit à qui demander le branchement des e-mails.
16. Messages et relances : « Jours de retard » au lieu de « Jours (J+) », et la portée (« vaut pour les prochaines relances »).
17. Menu : l'entrée « Chercher un réglage », qui doublait le champ de recherche, s'appelle « Accueil des réglages ».

### Gardé, et pourquoi

1. Barre latérale et barre du haut sombres : ce sont celles de toute l'application.
2. Familles toujours dépliées, sans accordéon : « liste toujours à gauche » (D-PP-37).
3. Interrupteurs et boutons dorés : thème de l'application.
4. Quatorze messages au lieu de dix : la maquette en montrait dix, l'application en envoie quatorze.
5. Pas de ligne « Prochain : date, client » dans le détail d'un message : le serveur ne la calcule pas.
6. Aperçu proposé aussi en anglais : l'application écrit dans les deux langues.
7. « Dernière modification » au-dessus du tableau et non dans le panneau : elle vaut pour toute la section.
8. « Envoi des e-mails non branché » : vrai sur ce poste, qui n'a pas de service d'envoi.
9. Page « Accès refusé » : elle appartient à la session Rôles, déjà comparée dans `l5-pp-roles-maquettes.md`.

10. Messages et relances : pas d'aperçu à côté du texte, et un bouton par bloc. Chaque bloc est un réglage différent ; l'aperçu et l'essai sont sur « Ce que vos clients reçoivent ».
11. Équipe : organigramme, fonctions et départements. La liste des personnes de la maquette (dernière connexion, invitation) est l'écran « Utilisateurs », à la session Rôles.
12. Sauvegarde et export : pas de champ de recherche au-dessus du menu, comme le journal ; la recherche est sur l'accueil.

Verdict du relecteur, avant les corrections 11 à 17 : PROCHE pour accueil, recherche, section, envois, journal et documents ; ÉLOIGNÉ pour messages, équipe, refus et sauvegarde, pour les raisons 9 à 12 ci-dessus. Il dit aussi « pas de lien » dans « Il reste à régler » : chaque ligne y est un bouton qui ouvre le champ.

**Demande à l'habillage commun.** Au téléphone, la barre du haut coupe le titre : « Para… » sous « Administ… », sur toutes les pages (maquette : titre entier). Le titre a besoin de la place des icônes, ou de la ligne « Administration ».

## 2. Les formulaires

Rejoué dans l'application, sur la version finale : les 42 entrées du menu et les 8 pages à adresse propre. Trente-deux ont un champ à saisir ; les autres n'ont que des interrupteurs, des lignes ou de la lecture.

| Règle | Résultat |
|---|---|
| « Enregistrer » paraît au premier changement | Aucun à l'ouverture, un après la saisie, plus aucun si la valeur d'origine est remise |
| Quitter demande une fois | Une question exactement ; « Rester » garde la saisie, aucune écriture |
| Changer de section | La saisie est gardée partout |
| Valeur refusée | Sous son champ, en français, la saisie reste |
| Deux personnes | La seconde est prévenue et rien n'est écrasé |

### Exceptions, et pourquoi

1. Confidentialité, « Enregistrer le consentement » : c'est un bouton d'ajout, toujours là.
2. Données, « Quantité » : un calculateur, rien à enregistrer. Pièces jointes : des filtres.
3. Lignes de listes (checklists, kits, photos, consignes) : chaque ligne s'enregistre en quittant son champ, sans bouton.
4. Sécurité du compte : à la session Sécurité. Quitter avec un mot de passe à moitié tapé ne demande rien.

### Deux personnes sur la même section

Joué à deux fenêtres sur le vrai serveur, puis remis en état. « Question » : la seconde personne choisit « Garder ma version » ou « Ne pas enregistrer ».

| Famille | Écran joué | La seconde personne voit | Essai automatique |
|---|---|---|---|
| Profil de la société | Société, Leads | Refus du serveur, avec le nom de l'autre et « Recharger les valeurs » | `ParametresEntreprise.diff` |
| Textes, e-mails, documents, traductions, statuts | Email | Question | `saisieReglages` |
| Tarification | Barème | Question | `saisieReglages` |
| Relances des impayés, messages WhatsApp | Par essai seulement | Question | `ecrituresConcurrentes`, `ParametresEntreprise.lignes` |
| Messages automatiques | Délai du rappel | Question | `EnvoisClientsSection` |
| Devis | % des variantes | Question | `DevisSection.ci` |
| Achats, Gammes, Affichage, Fiabilité | Les quatre pages | Question | `AchatsParametresPage` (formulaire commun aux quatre) |
| Données, Supervision | Par essai seulement | Question | `DonneesSection`, `MonitoringSection` |
| Équipes, cadences, attribution | Par essai seulement | Question | `EquipesCommercialesSection.concurrence`, `CadenceRelanceEditor.concurrence`, `ReglesAttributionEditor` |

### À savoir

- Hors du profil de la société, la vérification relit la valeur juste avant d'écrire. Deux clics dans la même seconde passent encore ; seul le profil a un verrou côté serveur.
- Un refus s'affiche sous le champ et aussi en bulle : la bulle vient du code commun à toute l'application (`api/axios.js`).

**Demande à Stock.** `PATCH` des réglages d'achat accepte une tolérance de prix négative (−9 % enregistré, puis remis). Borner à 0 `tolerance_prix_pct` et `tolerance_prix_absolu_mad` (`apps/stock/models.py`, `AchatsParametres`).

## 3. Tâches décidées

Faites et revérifiées : TP-17, 30, 34, 38, 40, 48, 50 à 54, 56 à 58, 67, 68, 69 (sauf bloc téléphone), 70. TP-29 est à Ventes et Chantiers. TP-59, 60 et 66 demandent un geste dans le monde réel. TP-71 à 73 sont parquées.
