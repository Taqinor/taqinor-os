"""ACHT1900 — LA lecture des indisponibilités (``IndisponibiliteRessource``).

Une ligne vise une personne, une camionnette ou une ÉQUIPE (elle vaut alors
pour chacun de ses membres). Un retrait est marqué, jamais effacé : toute
lecture part d'``indisponibilites_actives``. Module sans dépendance sur
``selectors`` (qui le ré-exporte) : lisible de partout sans cycle."""


def indisponibilites_actives():
    """ACHT1900 — LE point de départ de toute lecture d'indisponibilité : les
    lignes NON retirées (``retiree_le`` vide). Un retrait est marqué, jamais
    effacé ; une ligne retirée ne compte plus nulle part. Le champ arrive par la
    migration 0146 : tant qu'il manque, aucune ligne ne peut être retirée et rien
    n'est filtré. Le filtre société reste à la charge de l'appelant."""
    from .models import IndisponibiliteRessource

    lignes = IndisponibiliteRessource.objects.all()
    if any(f.name == 'retiree_le' for f in IndisponibiliteRessource._meta.get_fields()):
        lignes = lignes.filter(retiree_le__isnull=True)
    return lignes


def absences_des_personnes(company, technicien_ids, debut, fin):
    """ACHT1900 — ``{technicien_id: [(date_debut, date_fin), ...]}`` : les
    absences qui touchent la fenêtre [debut, fin] inclusive, qu'elles visent la
    PERSONNE ou une ÉQUIPE de la société dont elle est membre. Une personne sans
    absence n'a pas d'entrée ; fenêtre absente ou inversée : ``{}``.
    UNE requête quel que soit le nombre de personnes, scopée société."""
    from django.db.models import Q

    ids = set(technicien_ids)
    ids.discard(None)
    if not ids or debut is None or fin is None or fin < debut:
        return {}
    # Un seul ``filter`` : la jointure des membres sert au filtre ET à la
    # colonne lue, donc une ligne d'équipe rend une rangée par membre demandé.
    lignes = indisponibilites_actives().filter(
        Q(technicien_id__in=ids)
        | Q(equipe__company=company, equipe__membres__in=ids),
        company=company, date_debut__lte=fin, date_fin__gte=debut,
    ).order_by('date_debut', 'id').values_list(
        'technicien_id', 'equipe__membres', 'date_debut', 'date_fin')
    absences = {}
    for tech_id, membre_id, du, au in lignes:
        for personne in {tech_id, membre_id} & ids:
            absences.setdefault(personne, []).append((du, au))
    return absences


def jours_d_absence(absences, debut, fin):
    """ACHT1900 — ``{technicien_id: {jour, ...}}`` : le retour
    d'``absences_des_personnes`` déplié jour par jour, borné à [debut, fin]."""
    from datetime import timedelta

    jours = {}
    for personne, periodes in absences.items():
        for du, au in periodes:
            premier = max(du, debut)
            jours.setdefault(personne, set()).update(
                premier + timedelta(days=n)
                for n in range((min(au, fin) - premier).days + 1))
    return jours


def jours_ouvres_presents(jours_ouvres, jours_absents):
    """Capacité d'une personne : les jours ouvrés de la fenêtre moins ses jours
    d'absence du lundi au vendredi (``jours_absents`` borné à la fenêtre)."""
    return jours_ouvres - sum(1 for jour in jours_absents if jour.weekday() < 5)
