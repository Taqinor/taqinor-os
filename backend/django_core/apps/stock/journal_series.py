"""Numéros de série des lignes de pose du journal du stock."""
import re

from django.db.models import Count

from .models import MouvementStock


def _intervention(note, debut):
    trouve = re.match(re.escape(debut) + r'(\d+) \(', note or '')
    return int(trouve.group(1)) if trouve else None


def series_des_poses(company, mouvements):
    """``{mouvement: [numéros]}`` quand le lien est CERTAIN : le mouvement est
    le seul de son intervention pour cet article (une pose répartie sur deux
    lieux ne dit pas quel numéro vient d'où), sa référence est le chantier de
    l'intervention et il ne sort pas moins d'unités qu'il n'y a de numéros.
    Deux requêtes au plus, quel que soit le nombre de lignes."""
    from apps.installations.selectors_series_relevees import series_relevees
    from apps.installations.sorties_de_stock import DEBUT_NOTE_POSE
    poses = {m.pk: (m, _intervention(m.note, DEBUT_NOTE_POSE)) for m in mouvements
             if m.type_mouvement == MouvementStock.TypeMouvement.SORTIE}
    poses = {pk: paire for pk, paire in poses.items() if paire[1]}
    if not poses:
        return {}
    releves = series_relevees(company, {i for _m, i in poses.values()})
    if not releves:
        return {}
    ecrits = {(note, produit): nombre for note, produit, nombre in MouvementStock.objects.filter(
        company=company, note__in={m.note for m, _i in poses.values()},
        type_mouvement=MouvementStock.TypeMouvement.SORTIE,
    ).values_list('note', 'produit_id').annotate(Count('pk'))}
    servis = {}
    for pk, (m, intervention) in poses.items():
        reference, numeros = releves.get((intervention, m.produit_id), (None, []))
        if reference == m.reference and len(numeros) <= m.quantite and ecrits.get((m.note, m.produit_id)) == 1:
            servis[pk] = numeros
    return servis
