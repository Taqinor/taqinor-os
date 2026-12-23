# Chantiers lot 2 — lane fid-tel (trois écrans téléphone)

Branche `lane/l5ch2-fid-tel`. Référence : `maquettes/<Écran>.dc.html` + `captures/<Écran>.png`.
Liste de travail : `lot1/verdicts/<Écran>-T2.md`. Aucun fichier serveur touché ; rien de GATED construit.

## ACHT1407 — « Sur le toit » ↔ TelIntervention (commit 6c32409524)

| écart nommé | ce qui a changé (`fichier::symbole`) | reste ouvert et pourquoi |
|---|---|---|
| « Arrivée » (étape 1) | `InterventionFieldExecution.jsx::ETAPES_TOIT` | — |
| Description sur une ligne | `InterventionFieldExecution.jsx::SurLeToit` (`ligne`, `.ch-toit__ligne-tete` + `small`), `68-sur-le-toit.css` | — |
| C — « tout est gardé » contredit par la note vocale hors ligne | `InterventionFieldExecution.jsx::SurLeToit` (pied selon `online`, micro `disabled` hors ligne) | les notes vocales ne passent pas par la file (VX105) : dit, pas réparé |
| D — champs du volet < 48 px, bouton fichier en anglais | `68-sur-le-toit.css` (`.ch-volet` 48 px), `InterventionCapturePanels.jsx::SerialsPanel` (« Choisir une photo ») | — |
| E — toast sous le bandeau | `68-sur-le-toit.css` (`body:has(.ch-toit) [data-sonner-toaster]`) | — |
| F — étape 4 sans issue | `InterventionFieldExecution.jsx::SurLeToit` (lien vers `/ma-journee/fin-de-journee/:id`) | — |
| A — lien « Tout le détail » en plus | gardé | seul accès aux 12 panneaux ; s'ouvre sur place |
| B — visionneuse | déjà corrigé (f0fd3a8571) | — |
| GPS 11–12 px | `GpsTrackingToggle.jsx` (13 px) ; règle de surcharge retirée de `67-ma-journee.css` | — |
| sous-titre « jour 2 sur 4 » | omis | **clé manquante** `jour_pose` / `jours_pose_total` dans `ma_tournee_journee` |
| unité « panneaux » après le total des séries | omise | **clé manquante** d'unité (les séries comptent aussi onduleurs, batteries) |

## ACHT1408 — « Fin de journée » ↔ TelPhotos (commit 1782d26690)

| écart nommé | ce qui a changé (`fichier::symbole`) | reste ouvert et pourquoi |
|---|---|---|
| C — total des séries en rond vide | `FinDeJournee.jsx::FinDeJournee` (« Au total : N sur M numéros relevés », coché si relevé et total servis) | « posés » de la maquette omis : `panneaux_poses` servi `null` |
| D — champ « Un mot pour demain » étiré | `69-fin-de-journee.css` (`.ch-fin__mot` `flex: none`, textarea 60 px, Dicter à côté) | l'espace de « Pour le client » reste libre : ACHT1903 GATED |
| A — constat « envoyée » en forme de bouton | déjà un `p role=status` ; test ajouté | — |
| Réouverture après rechargement | test ajouté (`retour_depot_le` + `terminee` ⇒ bouton éteint, aucun second retour) | `retour_depot_le` absent de l'échantillon du contrat : non vérifié sur un vrai serveur |
| « Pour le client » (3 photos) et « Le client reçoit… » | non construits | GATED ACHT1903 |
| « jour 2 sur 4 » | omis | **clé manquante** `jour_pose` / `jours_pose_total` |
| « Chantier nettoyé, photo prise » | omis | **clé manquante** (ex. `bilan_du_jour.nettoyage_photo`) |
| « 52 panneaux posés » | « à renseigner » | **clé manquante remplie** : `bilan_du_jour.panneaux_poses` servi `null` |

## ACHT1406 — « Suivi du client » ↔ TelClient (commit d93d4fe3b1)

| écart nommé | ce qui a changé (`fichier::symbole`) | reste ouvert et pourquoi |
|---|---|---|
| titre d'onglet « ERP » | `SuiviClient.jsx::SuiviClient` (`useDocumentTitle`, niveau 1 seulement : « Suivi de votre installation · société servie ») | l'aperçu interne (niveau 3) garde l'onglet de l'ERP |
| T2-1 pied blanc, T2-2 panne lue comme lien expiré, T2-5 en route | déjà corrigés (CSS `margin: auto -16px 0`, « Réessayer », `arrivee`) ; tests présents | — |
| Phrase « Nous vous écrivons à chaque étape… le jour même, avec la raison » | **omise** | fausse aujourd'hui : aucun WhatsApp automatique, aucun avis de date changée (`services.py::_notifier_client_jalon_atteint`). Décision de Reda |
| « Garanties et notices : remises le jour de la réception » | **omise** | aucune garantie servie dans `documents` : **clé manquante** (document de type garantie) |
| T2-6 « Bonjour M. Bennani » | « Bonjour » seul (décision C12) | **clé manquante** `client_civilite` |
| T2-6 « Salma, votre conseillère », joindre Salma | « Salma, suit votre dossier », numéro de la société | **clés manquantes** `conseiller.genre` (ou libellé de rôle), `conseiller.telephone` |
| T2-3 confirmer la date, T2-7 marque sur lien expiré, T2-4 nouvelles et photos | non construits | GATED ACHT1902, ACHT1907, ACHT1903 |
