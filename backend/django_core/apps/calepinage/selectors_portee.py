"""La portée « les siens » d'un rôle limité sur la liste des calepinages (C108-3)."""
from django.db.models import Q

from apps.crm.selectors import client_base_qs, leads_visibles
from core.scoping import scope_client_queryset


def pks_des_siens(model, user, de_ses_visites):
    """Les pk des calepinages de la société de ``user`` qu'il voit par son rôle.

    Une UNION et non un OU de sous-requêtes : sous un OU, PostgreSQL ne peut en
    joindre aucune (mêmes dossiers, chaque voie planifiée seule).
    """
    company = getattr(user, 'company', None)
    leads = leads_visibles(user, company).values('id')
    siens = model.objects.filter(company=company).order_by()
    sans_lead = siens.filter(lead_id__isnull=True)
    clients = scope_client_queryset(
        client_base_qs(company).filter(pk__in=sans_lead.values('client_id')), user)
    voies = (siens.filter(lead_id__in=leads), sans_lead.filter(client__in=clients),
             siens.filter(Q(responsable=user) | Q(cree_par=user)),
             siens.filter(de_ses_visites))
    premiere, *autres = [voie.values('pk') for voie in voies]
    return premiere.union(*autres)
