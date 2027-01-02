# Demande à Reporting : mes tâches et les jours fériés dans `/calendrier` (02/01/2027)

Décision du fondateur : le calendrier principal montre à chacun SES tâches datées (les privées restent privées) et les
jours fériés. Côté Tâches, c'est fait : `apps/taches/selectors/calendrier.py` (droit, module, société, confidentialité,
jour prévu sinon échéance « à rendre », fériés datés et annuels). Reporting n'a qu'à les appeler et les montrer.
Le correctif complet, tests compris : `git apply docs/audits/l5-parametres-portail/lots/rapports/demande-reporting-taches.patch`.

## Règle à ne jamais casser

Ces tâches n'entrent JAMAIS dans le lien `.ics` (`_user_calendar_events`) ni dans la vue d'un autre compte : pas
d'appel avec un autre `user` que `request.user`, administrateur compris. Toujours passer `requete=request` (titres
confidentiels masqués pour l'assistant, rien pour une session d'assistance).

## 1. `reporting/calendar.py`, dans `calendar_events`, juste avant `events.sort(...)`

```python
    if want('tache'):
        from apps.taches.selectors.calendrier import taches_pour_calendrier
        events.extend(taches_pour_calendrier(
            request.user, start, end, assignee_id, requete=request))

    # Le filtre par responsable ne masque pas les fériés.
    if want('ferie') and request.user.company_id:
        from apps.taches.selectors.calendrier import feries_pour_calendrier
        events.extend(feries_pour_calendrier(request.user.company, start, end))
```

## 2. `frontend/src/pages/CalendarPage.jsx`

À la fin de `TYPES` (jetons de `design/tokens.css`, clair et sombre ; le violet est emprunté aux Appels d'offres : les sept
`--module-accent-*` sont déjà prises, et `primary` se confond avec « Maintenance ») :

```js
  { key: 'tache', label: 'Mes tâches', token: '--ao-provenance-devine' },
  { key: 'ferie', label: 'Jours fériés', token: '--module-accent-destructive' },
```

Première ligne de `openEvent` (la tâche, elle, s'ouvre déjà par son `url` : `/taches/aujourdhui?tache=<id>`) :

```js
    if (ev.type === 'ferie') return // un jour férié n'a pas de fiche
```

Dans `renderCell`, un férié passé n'est pas « en retard » : après `const heure = heureEvenement(ev)`, ajouter
`const passe = isPast && ev.type !== 'ferie'`, puis remplacer `isPast` par `passe` dans `title` et `className`, et
`cursor: deplacable(ev) ? 'grab' : ev.type === 'ferie' ? 'default' : 'pointer',`.

## 3. `frontend/src/features/offlinesync/mobile/CommercialHome.jsx`

La carte « Mes RDV » du téléphone lit le même calendrier sans filtre : sans ce changement, elle compterait mes tâches
et les fériés comme des rendez-vous (test ajouté à `CommercialHome.test.jsx`) :

```js
      .then((r) => { if (alive) setEvents((r.data?.events ?? []).filter((e) => e.type !== 'tache' && e.type !== 'ferie')) })
```

## 4. Tests

`reporting/tests_calendar.py`, classe `TestCalendarTachesEtFeries` :
- un compte avec `taches_voir` voit sa tâche et le férié ; `?types=tache` ne rend que la tâche ;
- un administrateur ne la voit pas, même avec `?assignee=<l'autre>` ;
- le flux `.ics` du compte ne contient pas le titre de la tâche.

`frontend/src/pages/CalendarPage.test.jsx` (date figée au 20/01/2027) :
- clic sur un férié : aucune navigation, pas de classe `cp-event-past` ; clic sur une tâche : sa fiche ;
- les puces « Mes tâches » et « Jours fériés » masquent chacune leur sorte.

## Reste à décider par Reporting

La vue Jour et Semaine (`CalendrierJours.jsx`) rend un férié comme un bouton qui ne fait rien : à rendre en simple
ligne si vous voulez. Le texte d'état vide et celui de l'abonnement ne parlent ni des tâches ni des fériés.
