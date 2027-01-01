# Mission 7e — un seul système d'envois programmés (F11, D16, D23), et un endroit par sujet (D12).
Branche `l5-reporting/lot7e-envois`, base de tests `lot7a`.
Maquette : `docs/audits/l5-reporting/maquettes/05-envois-programmes.html`, captures `captures/05-*.png` (à REGARDER avec Read).

Existant : `SavedReport` + `EnvoiRapport` + `scheduled_reports.py` (écran `frontend/src/features/reporting/EnvoisProgrammesPage.jsx`, CRUD
`saved_reports_api.py`) = LE système gardé. `RapportAbonnement` + `rapport_abonnements.py` = l'ancien second système, sans écran ni API : ses lignes
existantes continuent de partir, aucune n'est supprimée, mais plus rien n'en crée ; elles apparaissent en LECTURE dans la liste (« ancien envoi »).

1. Serveur. (a) `SavedReport.target_kind` accepte aussi un rapport croisé (`RapportDefinition`), rendu par le moteur existant de
   `rapport_builder`/`rapport_abonnements` avec les mêmes droits par destinataire. (b) PÉRIODE COUVERTE : chaque envoi porte du/au, calculés
   de la cadence (quotidien = la veille ; hebdomadaire = lundi à dimanche précédents ; mensuel = mois précédent), écrits dans l'objet, le corps du
   message et l'historique. Une cible que la période ne peut pas filtrer (stock, balance, tableau de bord sans date) dit « au <jour> », jamais une
   période fausse ; `render_sales` et un rapport croisé doté d'une date se filtrent vraiment sur la période. (c) `EnvoiRapport` : deux dates
   NULLABLES + un statut « rien à envoyer ». UNE seule migration additive `0029`, permise, rien d'autre. (d) Rapport vide : ne part pas,
   historique « rien à envoyer » avec la raison. (e) Échec : notification dans l'ERP au propriétaire (trouve le service de l'app de
   notifications ; une seule par envoi, jamais par destinataire) avec la raison en français. (f) D23 : un compte interne sans `reporting_export` ne
   reçoit AUCUN fichier ; motif dans l'historique ; idem si le propriétaire l'a perdu. (g) action POST « envoyer maintenant » (propriétaire,
   ou admin), anti double clic, mêmes droits, ne décale pas la cadence. (h) la liste API rend prochain envoi, période du prochain, dernier
   envoi (statut, motif, période). Sans canal e-mail configuré : l'écran le dit, aucun faux « envoyé ».
   Pièges connus : Commercial, Technicien, Viewer ont `reporting_voir` sans `reporting_export` ; ne casse pas F25 (`tests_f25_*`), ACEL31,
   la reprise d'un envoi interrompu ni l'anti-doublon mensuel.
2. Écran EnvoisProgrammesPage selon la maquette : tableau, bouton « Programmer un envoi » → panneau (rapport choisi par son NOM dans des listes,
   jamais un numéro tapé ; rythme ; heure ; destinataires = collègues cochés + adresses libres ; phrase « le premier envoi partira le … et
   couvrira du … au … »), modifier, supprimer avec confirmation, « Envoyer maintenant », « Renvoyer » sur un échec, historique. États ; téléphone 390.
3. D12. (a) Créances : le bloc créances de `pages/Reporting.jsx` devient UNE ligne (total dû, en retard) qui mène à `/reporting/balance-agee` ;
   cherche les autres listes de créances DANS Reporting et fais pareil ; `Dashboard.jsx` est hors périmètre, dis-le. (b) « Rapports croisés » et
   « Mes rapports » : une seule entrée de menu « Mes rapports » → `/reporting/rapport-builder`, avec deux onglets (rapports croisés, rapports
   enregistrés) ; l'onglet « Mes rapports » de `Rapports.jsx` devient un lien vers elle ; aucune adresse existante ne casse.
Tests serveur dans les fichiers existants (`tests_saved_reports.py`, `tests_ntdata40_envois.py`, `tests_f25_*`) ou UN fichier neuf par module neuf ;
tests écran dans `EnvoisProgrammesPage.test.jsx` (à créer s'il n'existe pas) et les existants. Un commit par point.
