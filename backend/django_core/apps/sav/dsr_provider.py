"""ASOC67 — DSR (loi 09-08) du SAV, export seul : tickets des clients du sujet."""
from core.montants_ecrits import sans_montant
from core.texte_libre import MENTION


def _description(ticket):
    """Le fichier est remis hors du bureau : un montant écrit en interne y est
    remplacé par la mention, quel que soit le compte qui tire l'export."""
    return sans_montant(ticket.description or '', MENTION, expression=True)


def export_sav(company, subject_identifier):
    from apps.crm.selectors import client_ids_par_identifiant
    from .models import Ticket
    clients = list(client_ids_par_identifiant(company, subject_identifier))
    return {'tickets': [
        {'id': t.pk, 'reference': t.reference, 'type': t.type, 'statut': t.statut, 'description': _description(t),
         'date_ouverture': t.date_ouverture.isoformat() if t.date_ouverture else None}
        for t in Ticket.objects.filter(company=company, client_id__in=clients).order_by('pk')]}


def register():
    from core import dsr
    dsr.register_dsr_provider('sav', export=export_sav)
