# Demande à la session CRM, de Tâches

Vérifié le 02/01/2027 dans le code de cette branche ; « rejoué » = relancé ce jour-là, « vu » = semaine simulée, pas rejoué à l'écran depuis.

**1. C21, grave, rejoué.** Dans Mes activités, « Fait » et « Reporter » sur « Relance commerciale » ne touchent pas le lead. Essai : lead avec relance aujourd'hui ; `POST records/activities/<id>/done/` rend 200, l'activité est faite, `lead.relance_date` reste aujourd'hui. `PATCH due_date` à J+4 rend 200, l'activité bouge, le lead non. Le lead reste « En retard ».
- Cause : `cadence_plan.sync_relance_activity` va du lead vers l'activité ; rien ne va dans l'autre sens.
- À faire chez vous : un service, par exemple `crm.services.solder_relance_depuis_activite(activite, user, nouvelle_date=None)`, qui solde ou reporte la relance, et la touche si une cadence est active. `records` l'appellera depuis « Fait », « Reporter » et « Annuler » quand `auto_relance` est vrai : cet appel est à moi, dites-moi quand le service existe.
- Preuve attendue : les deux gestes, avec et sans cadence, puis « Annuler ». **TT-68 (ouvrir Tâches aux autres rôles) attend ce point.**

**2. C5, grave, lu dans le code.** `CallLogPopover.jsx` : si une relance existe, la nouvelle date n'est écrite que si « Remplacer » est choisi ; le message dit pourtant « Appel journalisé. » sans dire que la date n'a pas bougé, et au téléphone ce choix était sous le bord de l'écran (vu). À faire : dire « Relance gardée au … » et garder le choix visible au-dessus d'« Enregistrer ». Même panneau (C6) : la phrase `journal_sans_effet` de `suite_phrases.json` (« aucune relance n'est ajoutée, déplacée ni arrêtée ») s'affichait juste au-dessus des boutons qui en posent une (vu).

**3. TT-45 (C1, F7), vu.** « Nouvelle tâche liée » dans la fiche du lead telle qu'on l'ouvre. Aujourd'hui le bouton vit dans l'en-tête de l'ERP et n'existe que si l'adresse porte le lead ; il est alors sous la fiche. `BoutonTachesIci` est prêt : la fiche chantier le monte déjà (`installations/fiche/FicheChantier.jsx`), à monter de même dans l'en-tête de `LeadWorkspace`. Preuve : depuis le pipeline, à 390 px, en 3 gestes.

**4. TT-65 et reste de TT-52, lu dans le code.** `components/ActivitiesPanel.jsx:254` écrit `échéance 2027-01-04` : utiliser le format de la maison. La croix d'annulation sortait de l'écran à 390 px, et « Prochaine action » ne se relisait pas après un geste (vu).

**5. « Assigné à ».** `AssigneePicker` montre l'identifiant (`u.username`), pas le nom ; `collegues_assignables` (`crm/collegues.py`) rend aussi les comptes du portail : les écarter.

**6. T1, bloquant pour un technicien, vu.** Une activité posée sur un lead et confiée à un technicien s'ouvre sur « Accès refusé (403) » par les quatre chemins. Au choix : refuser de confier à qui ne peut pas ouvrir, ou ouvrir une vue réduite (nom, téléphone, adresse). Conseil : la vue réduite.

**7. C4.** Lier une tâche à un lead après coup : il me faut une recherche de leads (nom, ville, identifiant) dans la portée du compte, 10 lignes au plus.

**Fait de mon côté.** C22 : l'historique du lead dit « Activité « À faire : Mesurer le toit » faite par Karim Tahiri » au lieu de trois lignes identiques. C11 : « Suivi des relances » ne compte que les étapes d'une cadence ; une relance simple garde sa propre ligne dans Aujourd'hui (règle écrite) : rien à faire.
