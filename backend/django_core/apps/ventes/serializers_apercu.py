"""Lot 8 (V-B-07) — ce que le devis ouvert à côté de la liste dit de plus : les
panneaux qu'il vend et la suite prévue dans la file du CRM. DÉTAIL seulement :
en liste, rien n'est calculé. Lecture seule, aucun prix."""
from django.utils import timezone
from drf_spectacular.utils import inline_serializer, extend_schema_field
from rest_framework import serializers

from .serializers_onglets import ChampsOngletsMixin


def composition_panneaux(devis):
    """``{groupes: [{nombre, watt}], kwc}`` lu sur les LIGNES, ``None`` sans panneau.
    ``watt`` et ``kwc`` restent ``None`` quand rien n'est lisible : jamais supposés."""
    from .domain.scenario import panneaux_composes_du_devis, puissance_kwc_du_devis

    nombres = {}
    for quantite, watt in panneaux_composes_du_devis(devis):
        nombres[watt] = nombres.get(watt, 0) + quantite
    groupes = [{'nombre': n, 'watt': watt} for watt, n in nombres.items() if n]
    return {'groupes': groupes, 'kwc': puissance_kwc_du_devis(devis)} if groupes else None


def suite_prevue(devis, user):
    """``{canal, date}`` de la prochaine touche ouverte du lead, ``None`` sans touche,
    sans le droit de lire le CRM, ou quand le lead est hors de la portée de ``user``."""
    from apps.crm.selectors import leads_visibles, prochaine_touche_par_lead
    from core.permissions import _user_has_or_legacy

    if (not devis.lead_id or getattr(user, 'company_id', None) != devis.company_id
            or not _user_has_or_legacy(user, 'crm_voir')
            or not leads_visibles(user, devis.company).filter(pk=devis.lead_id).exists()):
        return None
    touche = prochaine_touche_par_lead(devis.company, [devis.lead_id]).get(devis.lead_id)
    if touche is None:
        return None
    due_at, due_date, _cadence, canal = touche
    jour = timezone.localdate(due_at) if due_at else due_date
    return {'canal': canal, 'date': jour.isoformat()}


def statut_affiche_facture(facture, complet=True):
    """Le statut que la LISTE DES FACTURES affiche (``factureHelpers.isOverdue``) : une facture émise dont
    l'échéance est passée se dit « En retard ». Même règle de retard que la facture elle-même ;
    en page (``complet=False``), l'échéance seule : le reste coûterait une requête par facture."""
    from apps.facturation.models import Facture
    from apps.facturation.serializers import FactureSerializer
    retard = facture.statut == Facture.Statut.EMISE and (
        (facture.date_echeance is not None and facture.date_echeance < timezone.localdate())
        or (complet and FactureSerializer().get_is_overdue(facture)))
    statut = Facture.Statut.EN_RETARD if retard else Facture.Statut(facture.statut)
    return {'statut_affiche': statut.value, 'statut_affiche_display': statut.label}


class ChampsApercuMixin(serializers.Serializer):
    composition_panneaux = serializers.SerializerMethodField()
    suite_prevue = serializers.SerializerMethodField()
    ligne_de_liste = serializers.SerializerMethodField()

    @extend_schema_field(ChampsOngletsMixin(allow_null=True))
    def get_ligne_de_liste(self, obj):
        """Ce que la rangée de la liste dit de plus (ville, à facturer, corrigé…) : après un geste, l'écran
        remplace la rangée par ce détail et ne perd aucune alerte."""
        if self.parent is not None or not obj.pk:
            return None
        return ChampsOngletsMixin(obj, context=self.context).data

    @extend_schema_field(inline_serializer('CompositionPanneaux', {
        'groupes': inline_serializer('GroupePanneaux', {
            'nombre': serializers.IntegerField(),
            'watt': serializers.IntegerField(allow_null=True)}, many=True),
        'kwc': serializers.FloatField(allow_null=True)}, allow_null=True))
    def get_composition_panneaux(self, obj):
        return None if self.parent is not None else composition_panneaux(obj)

    @extend_schema_field(inline_serializer('SuitePrevue', {
        'canal': serializers.CharField(), 'date': serializers.DateField()}, allow_null=True))
    def get_suite_prevue(self, obj):
        request = self.context.get('request')
        if self.parent is not None or request is None:
            return None
        return suite_prevue(obj, request.user)
