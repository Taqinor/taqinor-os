# Demande à la session Notifications, de Tâches

**Réglé par vous, vérifié le 02/01/2027.** La cloche n'affichait que le titre (C9, F8, C24). `LigneNotification.jsx` montre maintenant le texte quand il n'y a pas de phrase : un rappel de Tâches donne « Rappel » puis « C'est l'heure : 1 tâche à 14 h 15 ». Vérifié sur la réponse du serveur et dans le code de la ligne, pas sur une capture.

**1. « Terminé » sur un rappel laisse la tâche à faire, lu dans le code.** `notifications/gestes.py::terminer` classe la ligne, rien d'autre ; le message « Terminé. » fait croire que la tâche est faite. Pour `TACHES_RAPPEL`, `TACHES_RELANCE`, `TACHES_PLAN_DU_JOUR` et `TACHES_BILAN_SOIR`, écrire **« Classer »** et « Classée. ». Ne pas terminer la tâche depuis la cloche : un rappel peut en porter plusieurs. « Reporter » garde son sens : revoir la ligne plus tard.

**2. TT-119 : un type propre à la revue de la semaine.** `taches/balayage.py` envoie la revue sous `TACHES_BILAN_SOIR` : couper le bilan du soir coupe aussi la revue. Ajouter `TACHES_REVUE` partout où `TACHES_BILAN_SOIR` est cité (types, familles, sévérité, modules, réglages, `PUSH_EN_CLAIR`, `MOTS_D_UNE_PERSONNE`). **Migration : accord du fondateur d'abord** (question 6 du rapport). Ensuite je change une ligne chez moi.

**3. Nommer la tâche dans la cloche seule.** Si le fondateur dit oui (liste 10), je passerai `objet=<titre>` à `notify()`. Garantir avant que `objet` ne part ni en push, ni par e-mail, et n'apparaît dans aucun écran d'outillage lu par quelqu'un d'autre : une tâche est privée (D-TCH-1).

**4. TT-70 : « Fait » et « Reporter » sur la notification du téléphone.** Attend la question 5 du rapport. Conseil : ne pas faire.

**5. C22.** Prévenir celui qui a confié une activité quand elle est faite : aucun type n'existe. Proposition : `ACTIVITE_CONFIEE_FAITE`, envoyé depuis `records` (mon côté), jamais à soi-même. Même accord pour la migration.

**6. Jamais d'e-mail ni de WhatsApp pour Tâches, garanti aussi chez vous.** Un Administrateur peut allumer l'e-mail de `TACHES_*` pour un rôle (`POST /api/django/notifications/defauts-role/`), alors que « Vie privée » promet le contraire : rejoué le 02/01/2027, l'e-mail partait. **Corrigé de mon côté** : mes trois envois passent `skip_email=True`, test rouge avant. Reste chez vous : dans `resolve_prefs`, forcer `email` et `whatsapp` à faux pour les quatre types `TACHES_*`, et ne plus proposer ces cases à l'écran (elles n'ont plus d'effet). WhatsApp n'a pas de réglage par rôle ; seule la personne peut l'allumer pour elle-même. Essai : `test_taches_jamais_par_e_mail_ni_whatsapp_meme_regle`.

**7. Session d'assistance.** Le support (`adminops`, avec l'accord de l'Administrateur) agit sous le nom de la personne : il ouvre donc sa cloche, où les messages de Tâches portent un titre si elle l'a demandé. Tâches lui répond maintenant 403 ; la cloche, non. Proposition : dans `views.py::get_queryset`, retirer les types `TACHES_*` quand le jeton porte la revendication `imp`.
