# Appel guidé : ce qui existe et ce qui reste (L5F-233)

Lecture du code seulement, rien n'a été joué à l'écran. Chemins : `relances/`, `workspace/` et `CallLogPopover.jsx` sont sous `frontend/src/features/crm/` ; les autres sont sous `backend/django_core/apps/crm/`.

## 1. La fenêtre d'appel guidé (`relances/PanneauScriptAppel.jsx`)

- **Quand.** Sur une étape de suivi qui est un appel, ou à la demande (`relances/RelanceEtapeRow.jsx:567-584`).
- **Contenu.** Le script à lire et à copier, le créneau du jour, les questions qui restent, la note du lead, les objections, les phrases à éviter, les messages de visite (`PanneauScriptAppel.jsx:338-511`). En bas, « Saisir l'issue de l'appel » et « Composer le numéro » (`relances/IssuesAppel.jsx`).
- **Envois.** Elle lit à l'ouverture (`PanneauScriptAppel.jsx:106-178`). Chaque réponse à une question part tout de suite sur la fiche, une requête par réponse (`:210-256`).
- **Résultat.** Il se saisit dans « Fait » (`relances/PanneauFait.jsx`) : la réponse du client, une note facultative, la date de rappel ou le motif selon la réponse. Un seul envoi (`relances/RelanceEtapeRow.jsx:474-498`).
- **Journal.** Le serveur écrit une ligne pour l'étape, avec le résultat et la note (`cadence_touche.py:199-252`), puis prépare l'étape suivante. Il peut ajouter d'autres lignes, par exemple quand l'étape commerciale avance.

## 2. Le journal d'appel (`CallLogPopover.jsx`, bouton « Journaliser »)

- **Quand.** Seulement à la main (`:210-221`). Il ne s'ouvre pas tout seul à l'appel depuis la fiche.
- **Contenu.** Un résultat parmi cinq, une note facultative, une prochaine action (aujourd'hui, demain, 3 j, 7 j ou date), heure et objet facultatifs (`:236-331`). « Enregistrer » reste grisé sans résultat (`:367`).
- **Envois.** Jusqu'à trois requêtes : l'appel (`:153`), la date de relance (`:162-164`), l'activité si un objet est saisi (`:172-177`).
- **Journal.** Une ligne d'appel (`fiche_ecritures.py:650-668`). La date et l'objet sont enregistrés à part.

## 3. Où la fiche les ouvre

- Menu « Appeler », clic sur le numéro ou barre du bas au téléphone : une fenêtre « Appel » s'ouvre (`workspace/IdentityRail.jsx:476-486, 668-678` ; `workspace/LeadWorkspace.jsx:1055-1070`).
- Dans cette fenêtre, s'il y a une étape ouverte, on trouve l'appel guidé et « Fait ». Sinon on a le script, **sans aucun moyen de saisir le résultat** : un texte renvoie à « Journaliser » (`IdentityRail.jsx:1070-1093`).
- « Journaliser » est à côté de « Noter », dans l'historique et dans la feuille de note du téléphone (`workspace/NoteComposer.jsx:138-147`).

## 4. Écarts avec la tâche L5F-234

| Demande | Aujourd'hui | À ajouter, où, et par qui |
|---|---|---|
| S'ouvre dès l'appel lancé, ou à la main | Tenu avec une étape ouverte : la fenêtre s'ouvre, le résultat est à un clic (« Saisir l'issue »). Sans étape : à la main seulement, hors de la fenêtre | Manque sans étape : un bouton dans la fenêtre qui ouvre le journal existant (`IdentityRail.jsx`, `CallLogPopover.jsx` ; fiche) |
| Note pendant l'appel | Tenu : note dans « Fait » et dans le journal | Rien |
| Résultat, étape et relance en UN envoi | « Fait » : résultat, note et suite en un envoi, mais l'étape commerciale ne se choisit pas. Journal : deux envois dès qu'il y a une date | Manque. Aucune route du serveur ne reçoit une étape choisie avec le résultat (`chatter_views.py:173-240`, `geste_touche.py` `controler_fait`) : serveur. Regrouper la date du journal : fiche et serveur, car la route ne prend la date que pour « rappel » |
| Seul le résultat est obligatoire | Tenu par le journal (`:367`). « Fait » exige en plus une date ou un motif pour certaines réponses (`RelanceEtapeRow.jsx:460-470`) | Rien : ces exigences sont des règles voulues du suivi (à confirmer par « suivi ») |
| 1 requête | « Fait » : oui. Journal : oui sans date, sinon 2 ou 3 | Même ligne que « UN envoi » |
| 1 entrée au journal | Une ligne par appel dans les deux cas ; les changements automatiques peuvent en ajouter | À vérifier par un test serveur si « une seule ligne au total » est exigée |
| Fermer sans enregistrer n'écrit rien | Tenu pour le résultat : seul « Confirmer » ou « Enregistrer » envoie (`CallLogPopover.jsx:143-204`). Les réponses aux questions, elles, sont déjà enregistrées | Rien |
| Marche à 390 px | Journal : prévu et testé (`CallLogPopover.test.jsx:390-403`). Fenêtre guidée : non vérifié | À jouer à l'écran |

L'étape commerciale avance déjà seule quand le client est joint (`receivers.py:476-495`) et se change à la main sur la fiche.

## 5. Recommandation

**Réduire L5F-234** : ne pas créer de second panneau, et ne pas ajouter le choix de l'étape à l'envoi.
Faire seulement le bouton qui ouvre le journal existant dans la fenêtre d'appel quand aucune étape n'est ouverte.
Puis chronométrer « appeler, noter, changer l'étape » trois fois avant et après ; sans gain, retirer l'ajout, comme le dit la tâche.

**Question à la session « suivi »** : « Confirmez-vous que, pendant un appel, la fenêtre guidée avec "Fait" reste l'entrée unique, que la fiche peut ouvrir le journal existant quand aucune étape n'est ouverte, et que l'étape commerciale reste avancée par le serveur, sans choix dans "Fait" ? »

Réponse de la session « suivi » : pas encore reçue.
