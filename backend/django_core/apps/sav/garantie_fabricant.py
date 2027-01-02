"""D17 / XS-F23 — deux garanties par équipement : « envers le client »
(``date_fin_garantie_effective``, inchangée) et « par le fabricant » (saisie).

La date du fabricant n'est JAMAIS déduite de la pose : vide = « à confirmer ».
"""
from django.db import transaction
from django.utils import timezone

from apps.audit.recorder import record_field_change

from .models import Equipement


def deux_garanties(equipement, aujourdhui=None):
    """Les deux dates et leurs deux signaux (vrais seulement si les deux
    dates sont connues)."""
    aujourdhui = aujourdhui or timezone.localdate()
    client = equipement.date_fin_garantie_effective
    fabricant = equipement.garantie_fabricant_fin
    connues = bool(client and fabricant)
    return {
        'client_fin': client,
        'fabricant_debut': equipement.garantie_fabricant_debut,
        'fabricant_fin': fabricant,
        'fabricant_source': equipement.garantie_fabricant_source or '',
        'fabricant_plus_court': connues and fabricant < client,
        'fabricant_fini_client_couvert':
            connues and fabricant < aujourdhui < client,
    }


def _resume(equipement):
    fin = equipement.garantie_fabricant_fin
    if not fin:
        return 'à confirmer'
    debut = equipement.garantie_fabricant_debut
    depart = f'du {debut:%d/%m/%Y} ' if debut else ''
    return f'{depart}au {fin:%d/%m/%Y} ({equipement.garantie_fabricant_source})'


def saisir_garantie_fabricant(equipement, user, *, fin, source, debut=None):
    """Écrit départ, fin et source ; l'auteur va à l'historique."""
    with transaction.atomic():
        verrou = Equipement.objects.select_for_update().get(pk=equipement.pk)
        avant = _resume(verrou)
        verrou.garantie_fabricant_debut = debut
        verrou.garantie_fabricant_fin = fin
        verrou.garantie_fabricant_source = source
        verrou.save(update_fields=[
            'garantie_fabricant_debut', 'garantie_fabricant_fin',
            'garantie_fabricant_source', 'date_modification'])
        texte = f'Garantie du fabricant : {_resume(verrou)}'
        record_field_change(
            verrou, 'garantie_fabricant_fin', avant, _resume(verrou),
            user=user, field_label='Garantie du fabricant', detail=texte)
    return verrou
