# Lot 2, fid-bureau-2 — passe 2 des six écrans du bureau (côté écran seulement)

Branche `lane/l5ch2-fid-bureau-2` (depuis `lane/l5ch2-assemblage`). Une ligne par écart des verdicts
`lot2/verdicts/*.md` : changé (`fichier::symbole`) ou laissé, et pourquoi. Serveur Python non touché.
Rien de GATED construit (météo, « Nouveau chantier », ACHT1428, 1900-1908) ; aucune clé non servie inventée.
Aucun fichier sous `docs/` n'a de propriétaire (`docs/ownership.yml`, en-tête : hors racines).

## Planning — `b5d207275b`
- Libellés d'équipe glissant sous les avatars, cartes rognées → changé (`66-planning.css::.ch-planning__grille`, rangées `minmax(112px, auto)`).
- Page 963 px pour 900 → changé (`66-planning.css`, plein cadre ≥ 1101 px : hauteur de fenêtre, défilement interne, têtes de jour collantes).
- « Replanifier la pose » pour un chantier en cours → changé (`PlanificationPage.jsx::DialoguePlanifier`, `AujourdhuiChantiers.jsx::BoutonRegler`).
- Les deux « Youssef » → changé (`PlanificationPage.jsx::nomDistinct`, poste sinon identifiant).
- Villa Idrissi absente, conflit Riad Fassi → laissé : données, lane serveur.
- Vues mois / carte / météo → laissé : GATED. Ligne « l'acompte encaissé est exigé » → laissée (règle serveur).

## Réception — `0d4becb57e`
- Page dans 820 px → changé (`71-reception.css`, bloc `min-width: 961px and min-height: 640px`, colonnes à défilement propre).
- « Remis au client » coché selon `present` → changé (`ReceptionChantier.jsx`, case `ch-reception__case` ✓ / vide).
- « Retirer » une réserve → laissé : aucune route de suppression servie (seulement `reserves` GET/POST et `reserves/<rid>/lever`).
- Phrase « Une réserve n'empêche pas de signer », Photo / Dicter → laissé : comportement serveur non vérifié, clés non servies.

## Tous les chantiers — `0ad1405f7b`
- G1 « Tous » ne retire pas « Mes chantiers » → changé (`KanbanView.jsx::VueParEtape` `onTous`, `InstallationsPage.jsx` `setFilters(EMPTY_FILTERS)`).
- Téléphone 390 px ouvert sur l'ancienne liste → changé (`InstallationsPage.jsx`, `useEstTelephone` ⇒ « Par étape »).
- Colonnes vides → changé (`KanbanView.jsx` nav `cte-saut` « Chantiers dans : … », colonnes vides rétrécies, rien ne disparaît).
- « Prêts à poser » qui compte des chantiers en cours → laissé : données, lane serveur.
- Ligne d'état répétant la colonne, badge Matériel du rail, vue Carte → laissé (GATED ou non servi).

## Aujourd'hui — `c9da7569c7`
- Carte d'équipe sur place sans barre ni ligne check-list / photos / séries → changé (`AujourdhuiChantiers.jsx::Equipe`, « à renseigner » ; `64-aujourdhui.css::.ch-auj__a-renseigner`).
- Lien « Voir le planning » noir → laissé : aucun jeton `--ch-*` bleu.
- Conflit Riad Fassi absent de « À régler maintenant » → laissé : données, lane serveur.

## Matériel — `86b3787e7b`
- « 20 unité de câble… (au mètre) » → changé (`MaterielChantiers.jsx::mesure` / `de`, « 20 m de câble… », « 216 unités »).
- Ligne de SERVICE dans la liste → laissée : `chantiers_materiel` ne sert que `{designation, quantite, unite}`, aucun type de produit.
- « prêt » qui contredit l'acompte, Omar Tazi « équipe à choisir » → laissé : données, lane serveur. Hauteur 1162 px → laissée.

## Fiche — `0a0d088a9d`
- G2 « Supprimer le chantier » rouge plein au pied collant → changé (`SupprimerChantierDirecteur.jsx`, variant `outline`, mot en rouge ; `InstallationDetail.jsx` non touché).
- Dates ISO du fil (« — → 2026-12-21 ») → changé (`FilChantier.jsx::lisible`, « 21 déc. 2026 »).
- Pastille Matériel sans compteur → changé (`FilChantier.jsx::compteurMateriel`, à défaut du fil : point `materiel` servi par `pret_a_poser`, forme « n / m » seulement ; `FicheChantier.jsx`).
- Lignes de stock en jargon (« Réservation INST-STD soldée par DEV-L5-01… ») → laissé : titres écrits par le serveur (`fil_chantier.py::_journal`) ; les réécrire ou les cacher côté écran masquerait la donnée.
- « par demo_admin@… », « Technicien : demo_admin » → laissé : seul l'identifiant est servi ; un nom serait inventé. Lane serveur : servir le prénom (comme `conseiller.prenom`).
- Pied de l'aperçu « Responsable, / suit votre dossier » → déjà réglé par `11162a004d` (fid-tel-2, `SuiviClient.jsx::estPrenom`), postérieur à la pile du verdict.
- « Bonjour » sans nom → laissé : C12, aucune civilité servie.
- Argent « à renseigner », « Prochaine action » D-CHL5-3 / ACHT1902, frise sans dates → laissé : non servi ou GATED.

## Non prouvé ici
Hauteurs et défilements CSS (jsdom ne met pas en page ; ATST53 interdit de lire une feuille par motif) : à revoir à l'écran.
