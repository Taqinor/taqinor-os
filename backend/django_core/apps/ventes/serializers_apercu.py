"""Lot 8 (V-B-07) — ce que le devis ouvert à côté de la liste dit de plus : les
panneaux qu'il vend et la suite prévue dans la file du CRM. DÉTAIL seulement :
en liste, rien n'est calculé. Lecture seule, aucun prix."""
import re

from django.utils import timezone
from drf_spectacular.utils import inline_serializer, extend_schema_field
from rest_framework import serializers

from core.serializer_mixins import _user_may_see

from .serializers_onglets import ChampsOngletsMixin


def composition_panneaux(devis):
    """``{groupes: [{nombre, watt}], kwc}`` lu sur les LIGNES, ``None`` sans panneau.
    ``watt`` et ``kwc`` restent ``None`` quand rien n'est lisible : jamais supposés.
    Un devis à deux options signé dit les panneaux de l'option SIGNÉE, celle de son total."""
    from .domain.scenario import _lignes_du_kwc, panneaux_composes_du_devis, puissance_kwc_du_devis
    from .quote_engine.lignes_classement import kwc_lu_des_panneaux, paires_panneaux_lues
    from .utils.options import deux_options_declarees, filter_lines_for_option

    if devis.option_acceptee and deux_options_declarees(devis):
        signees = filter_lines_for_option(_lignes_du_kwc(devis)[0], devis.option_acceptee, devis=devis)
        paires, kwc = paires_panneaux_lues(signees), kwc_lu_des_panneaux(signees)
    else:
        paires, kwc = panneaux_composes_du_devis(devis), puissance_kwc_du_devis(devis)
    nombres = {}
    for quantite, watt in paires:
        nombres[watt] = nombres.get(watt, 0) + quantite
    groupes = [{'nombre': n, 'watt': watt} for watt, n in nombres.items() if n]
    return {'groupes': groupes, 'kwc': kwc} if groupes else None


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


def statut_affiche_facture(facture, devis, complet=True):
    """Le statut que la LISTE DES FACTURES affiche (``factureHelpers.isOverdue``) : une facture émise dont
    l'échéance est passée se dit « En retard ». Même règle de retard que la facture elle-même ;
    en page (``complet=False``), l'échéance seule : le reste coûterait une requête par facture."""
    from apps.facturation.models import Facture
    from apps.facturation.serializers import FactureSerializer
    emise = facture.statut == Facture.Statut.EMISE
    if facture.client_id == devis.client_id:
        facture.client = devis.client  # déjà chargé : aucune requête par facture
    echeance = facture.echeance_appliquee if emise else None
    retard = emise and (
        (echeance is not None and echeance < timezone.localdate())
        or (complet and FactureSerializer().get_is_overdue(facture)))
    statut = Facture.Statut.EN_RETARD if retard else Facture.Statut(facture.statut)
    return {'statut_affiche': statut.value, 'statut_affiche_display': statut.label}


class ChampsApercuMixin(serializers.Serializer):
    composition_panneaux = serializers.SerializerMethodField()
    suite_prevue = serializers.SerializerMethodField()
    ligne_de_liste = serializers.SerializerMethodField()

    def _un_seul_devis(self):
        """Une page, ou une réponse à plusieurs devis (``sans_apercu``), ne calcule rien ici."""
        return self.parent is None and not self.context.get('sans_apercu')

    @extend_schema_field(ChampsOngletsMixin(allow_null=True))
    def get_ligne_de_liste(self, obj):
        """Ce que la rangée de la liste dit de plus (ville, à facturer, corrigé…) : après un geste, l'écran
        remplace la rangée par ce détail et ne perd aucune alerte."""
        if not obj.pk or not self._un_seul_devis():
            return None
        return ChampsOngletsMixin(obj, context=self.context).data

    @extend_schema_field(inline_serializer('CompositionPanneaux', {
        'groupes': inline_serializer('GroupePanneaux', {
            'nombre': serializers.IntegerField(),
            'watt': serializers.IntegerField(allow_null=True)}, many=True),
        'kwc': serializers.FloatField(allow_null=True)}, allow_null=True))
    def get_composition_panneaux(self, obj):
        return composition_panneaux(obj) if self._un_seul_devis() else None

    @extend_schema_field(inline_serializer('SuitePrevue', {
        'canal': serializers.CharField(), 'date': serializers.DateField()}, allow_null=True))
    def get_suite_prevue(self, obj):
        request = self.context.get('request')
        if request is None or not self._un_seul_devis():
            return None
        return suite_prevue(obj, request.user)


#: Les droits qui ouvrent la lecture d'une fiche client (``crm.ClientViewSet``, ACRM3).
DROITS_LECTURE_CLIENT = ('crm_voir', 'sav_voir', 'installation_voir')


def adresse_client_lisible(user):
    """Vrai si ``user`` lirait l'adresse e-mail sur la fiche du client : il ouvre la fiche
    ET voit ses coordonnées (``client_pii_voir``). Un compte sans rôle fin garde son accès."""
    return (any(_user_may_see(user, droit) for droit in DROITS_LECTURE_CLIENT)
            and bool(getattr(user, 'can_view_client_pii', False)))


class ChampsEmailClientMixin(serializers.Serializer):
    """L'adresse du client pour qui peut lire sa fiche ; pour tous, le seul fait qu'elle existe,
    de quoi éteindre « Envoyer » quand aucune adresse n'est connue."""
    client_email = serializers.SerializerMethodField()
    client_a_email = serializers.SerializerMethodField()

    def get_client_email(self, obj) -> str | None:
        request = self.context.get('request')
        if request is not None and not adresse_client_lisible(request.user):
            return None
        return getattr(obj.client, 'email', None)

    def get_client_a_email(self, obj) -> bool:
        return bool((getattr(obj.client, 'email', None) or '').strip())


ADRESSE_MASQUEE = '(adresse masquée)'
#: Les deux notes que le système écrit avec une adresse : l'envoi (``devis_envoi``,
#: ``email_service``) et la réponse reçue (``inbound_email``).
_NOTE_ENVOI = re.compile(r"^(Email du devis .+ — (?:envoyé|échec d'envoi)) \(à .*\)\.$", re.S)
_NOTE_REPONSE = re.compile(r'^Réponse email reçue de .*? : «', re.S)


def note_sans_adresse(texte, client):
    """La note d'un devis sans adresse e-mail : celle des deux notes du système, quelle qu'elle
    soit, et celle du client partout ailleurs (une note tapée à la main). Lecture seule."""
    texte = _NOTE_ENVOI.sub(rf'\1 {ADRESSE_MASQUEE}.', texte)
    texte = _NOTE_REPONSE.sub(f'Réponse email reçue {ADRESSE_MASQUEE} : «', texte)
    adresse = (getattr(client, 'email', None) or '').strip()
    return re.sub(re.escape(adresse), ADRESSE_MASQUEE, texte, flags=re.I) if adresse else texte


class NoteSansAdresseMixin:
    """Historique d'un devis : qui ne peut pas lire la fiche du client lit la note sans l'adresse.
    Rien n'est réécrit en base."""

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        request = self.context.get('request')
        if request is None or adresse_client_lisible(request.user):
            return donnees
        for nom in ('old_value', 'new_value', 'body'):
            if donnees.get(nom):
                donnees[nom] = note_sans_adresse(donnees[nom], instance.devis.client)
        return donnees
