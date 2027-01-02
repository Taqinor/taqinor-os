"""Lot 7 (V-F-04, D-VENTES-3) — ranger de vieux brouillons par lot, et les
remettre dans la liste.

Ranger pose ``Devis.range_le`` et rien d'autre : aucun devis supprimé, aucun
statut écrit, ``updated_at`` intact (c'est lui qui dira qu'une retouche a ramené
le brouillon). Chaque geste laisse une trace au journal du devis.
"""
from django.db import transaction
from django.utils import timezone

INTROUVABLE = 'Devis introuvable.'
PAS_BROUILLON = "Ce devis n'est pas un brouillon."
DEJA_RANGE = 'Ce brouillon est déjà rangé.'
PAS_RANGE = "Ce brouillon n'est pas rangé."
TROP_RECENT = 'Ce brouillon a été modifié il y a moins de %d jours.'


def ranger_brouillons(visibles, ids, *, ranger, user):
    """Range (``ranger``) ou remet les devis ``ids`` de ``visibles`` — la portée
    de la vue, société et rôle. Rend ``(ids faits, ignorés)`` ; un devis hors de
    la portée n'est ni modifié ni nommé. La règle des 30 jours est relue sous
    verrou."""
    from ..activity import log_devis_rangement
    from ..models import Devis
    from ..selectors_onglets_devis import JOURS_VIEUX_BROUILLON, PredicatsDevis
    ids = list(dict.fromkeys(ids))
    with transaction.atomic():
        portee = list(visibles.order_by().filter(pk__in=ids).values_list('pk', flat=True))
        lot = Devis.all_objects.filter(pk__in=portee)
        trouves = {d['pk']: d for d in lot.order_by('pk').select_for_update().values(
            'pk', 'reference', 'statut', 'company_id')}
        predicats = PredicatsDevis(getattr(user, 'company', None))
        ranges = set(lot.filter(predicats.brouillon_range).values_list('pk', flat=True))
        vieux = set(lot.filter(predicats.vieux_brouillon).values_list('pk', flat=True))
        a_faire, autrement = ((vieux, TROP_RECENT % JOURS_VIEUX_BROUILLON) if ranger
                              else (ranges, PAS_RANGE))
        faits, ignores = [], []
        for pk in ids:
            devis = trouves.get(pk)
            if devis is not None and pk in a_faire:
                faits.append(pk)
                continue
            raison = (INTROUVABLE if devis is None
                      else PAS_BROUILLON if devis['statut'] != Devis.Statut.BROUILLON
                      else DEJA_RANGE if ranger and pk in ranges else autrement)
            ignores.append({'id': pk, 'reference': devis['reference'] if devis else '',
                            'raison': raison})
        if faits:
            Devis.all_objects.filter(pk__in=faits).update(
                range_le=timezone.now() if ranger else None)
            log_devis_rangement([trouves[pk] for pk in faits], user, ranger=ranger)
    return faits, ignores
