"""D3 — écrire une décision « qui paie » au journal d'un ticket ou d'un
équipement. À part de ``couverture.py`` : ``services.py`` lit celui-ci, et les
ventes qui lisent ``sav.selectors`` ne doivent jamais atteindre ``audit``
(contrat d'import)."""
from datetime import date

from django.db import transaction
from django.utils import timezone

from apps.audit.recorder import record_field_change
from apps.parametres.selectors import nom_intervenant

from .activity import log_note
from .couverture import LIBELLES
from .models import Ticket


def _phrase(entree):
    fin = (f" jusqu'au {date.fromisoformat(entree['fin']):%d/%m/%Y}"
           if entree['fin'] else '')
    return (f"Couverture décidée, {LIBELLES[entree['ligne']]} : "
            f"{entree['verdict']}{fin}. Motif : {entree['motif']}")


def ajouter_decision(objet, user, *, ligne, verdict, motif, fin=None):
    """Ajoute une entrée au journal d'un ticket ou d'un équipement. Jamais
    réécrit ; ligne verrouillée : deux décisions simultanées s'ajoutent."""
    with transaction.atomic():
        verrou = type(objet).objects.select_for_update().get(pk=objet.pk)
        entree = {
            'ligne': ligne, 'verdict': verdict, 'motif': motif,
            'fin': fin.isoformat() if fin else None, 'par': user.pk,
            'par_nom': nom_intervenant(user, verrou.company) or '',
            'le': timezone.localtime().isoformat(),
        }
        verrou.couverture_decisions = [
            *(verrou.couverture_decisions or []), entree]
        verrou.save(update_fields=['couverture_decisions',
                                   'date_modification'])
        if isinstance(verrou, Ticket):
            log_note(verrou, user, _phrase(entree))
        else:
            record_field_change(
                verrou, 'couverture_decisions', '', _phrase(entree),
                user=user, field_label='Couverture', detail=_phrase(entree))
