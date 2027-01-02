"""Rangement S13 (L5F-045) — la liste des leads et ses lectures en lot
(prochaine activité, chantiers, ancienneté d'étape, liens de partage,
lectures, nombre de tentatives).

Mixin hérité par ``views.LeadViewSet`` ; ``get_queryset`` reste sur le
viewset.
"""
from django.db.models import QuerySet
from rest_framework.response import Response

from .leads_selectors import q_recherche_leads
from .models import Lead
from .params_requete import filtre_responsable_param, rejeter_param_repete

#: L5F-311 — valeur de ``?ordering=`` qui range la liste par urgence.
TRI_URGENCE = 'urgence'


class LeadListeMixin:
    """La liste paginée et les cartes chargées une fois pour tout le lot."""

    #: Lot S19 — la condition de ``?search=``, lue par ``_RechercheSansPii``.
    condition_recherche = staticmethod(q_recherche_leads)

    def list(self, request, *args, **kwargs):
        # YOPSB13 — cartes {lead_id/devis_id: …} préchargées en UNE requête
        # pour toute la page (``_serialiser_leads_en_lot``), jamais une par
        # ligne (tests_yopsb13_lead_query_budget.py / tests_perf_n1_leads.py).
        # CRXB1 (PACT10) — l'enveloppe est un DICT EXPLICITE, lisible par
        # ``check_api_shapes`` (contrat ``contract_samples/lead_list.json``) :
        # mêmes clés, même ordre que ``PageNumberPagination`` (octet pour
        # octet). Le viewset est toujours paginé (``StandardPagination``,
        # ``page_size`` jamais nul) : ``page`` n'est donc jamais ``None``.
        # Demande 3 du suivi — ``?owner=`` borné comme sur ``compteurs``,
        # ou ``__sans__`` (essai 5) : les leads sans responsable.
        rejeter_param_repete(request, 'owner')
        responsable = filtre_responsable_param(request)
        leads = self.filter_queryset(self.get_queryset()).filter(**responsable)
        seuil = None
        # L5F-311 — ``?ordering=urgence`` : la plus urgente d'abord, dans
        # l'ordre de l'écran ; la première page porte donc les retards.
        if request.query_params.get('ordering') == TRI_URGENCE:
            from .leads_selectors import trier_par_urgence
            leads, seuil = trier_par_urgence(leads, request.user.company)
        # Le tri et le filtre ne rendent que les identifiants de la page ; les
        # annotations d'une ligne (score, dernier contact, tentatives) ne se
        # calculent que pour elle, pas pour toutes les lignes sautées avant.
        ids = self.paginate_queryset(leads.values_list('pk', flat=True))
        lignes = leads.order_by().in_bulk(ids) if ids else {}
        page = [lignes[pk] for pk in ids if pk in lignes]
        return Response({
            'count': self.paginator.page.paginator.count,
            'next': self.paginator.get_next_link(),
            'previous': self.paginator.get_previous_link(),
            'results': self._serialiser_leads_en_lot(page, seuil_retard=seuil),
        })

    def _serialiser_leads_en_lot(self, objects, seuil_retard=None):
        """APRF18 (C-APRF-009) — LA sérialisation EN LOT d'une liste de
        leads : les cartes ``{lead_id/devis_id: …}`` (prochaine activité,
        chantiers, ancienneté d'étape, liens de partage, lectures) sont
        calculées UNE fois pour tout le lot et posées dans le contexte, que le
        sérialiseur préfère à son repli requête-par-ligne. Partagée par
        ``list``, ``relances`` et ``sla_breach`` : aucune des trois ne paie
        une requête par lead."""
        # L5F-298 — les jumelles de la liste passent leur queryset : il reçoit
        # ici la date de dernier contact (la page de la liste l'a déjà).
        if isinstance(objects, QuerySet):
            objects = self._annoter_dernier_contact(
                objects, self.request.user.company)
        objects = list(objects)
        extra_context = {
            'next_activity_map': self._next_activity_map(objects),
            'chantier_map': self._chantier_map(objects),
            'stage_since_map': self._stage_since_map(objects),
            'share_link_map': self._share_link_map(objects),
            'lecture_map': self._lecture_map(objects),
        }
        if seuil_retard is not None:
            # Déjà lu par le tri : ``get_touche_en_retard`` ne le relit pas.
            from core.dates import aujourd_hui_local
            extra_context['_alea32_seuil'] = {
                (self.request.user.company_id, aujourd_hui_local()):
                    seuil_retard}
        serializer = self.get_serializer(
            objects, many=True, context={
                **self.get_serializer_context(), **extra_context})
        return serializer.data

    @staticmethod
    def _next_activity_map(leads):
        """{lead_id: Activity} — l'activité ouverte la plus proche par lead,
        en UNE requête pour tout le lot (au lieu d'une par lead)."""
        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Activity

        ids = [lead.id for lead in leads]
        if not ids:
            return {}
        ct = ContentType.objects.get_for_model(Lead)
        out = {}
        acts = (Activity.objects
                .filter(content_type=ct, object_id__in=ids, done=False,
                        due_date__isnull=False)
                .select_related('activity_type')
                .order_by('object_id', 'due_date', 'pk'))
        for act in acts:
            # order_by garantit due_date croissant par lead — on ne garde
            # que la PREMIÈRE (la plus proche) rencontrée par lead.
            out.setdefault(act.object_id, act)
        return out

    @staticmethod
    def _chantier_map(leads):
        """{devis_id: chantier-summary} pour TOUS les devis de TOUS les leads
        du lot, en UNE requête (au lieu d'une par lead via get_devis)."""
        from apps.installations.selectors import (
            installation_summaries_for_devis,
        )
        devis_ids = [d.id for lead in leads for d in lead.devis.all()]
        if not devis_ids:
            return {}
        return installation_summaries_for_devis(devis_ids)

    @staticmethod
    def _share_link_map(leads):
        """{devis_id: {niveau, otp_lecture, sections}} pour TOUS les devis de
        TOUS les leads du lot, en UNE requête (au lieu d'une par lead via
        ``get_devis``). Sans ce préchargement, L-NIV-UI ré-interrogeait
        ``ShareLink`` pour CHAQUE ligne de la liste (N+1 réel : le budget de
        requêtes passait de 17 à 22 entre 5 et 10 leads). Lecture cross-app
        par ``apps.ventes.selectors`` uniquement."""
        from apps.ventes.selectors import share_link_niveau_map
        devis_ids = [d.id for lead in leads for d in lead.devis.all()]
        if not devis_ids:
            return {}
        return share_link_niveau_map(devis_ids)

    @staticmethod
    def _lecture_map(leads):
        """QJ-VUES — {devis_id: {nombre_vues, premiere/derniere_consultation}}
        pour TOUS les devis du lot en UNE requête (même garde N+1 que
        ``_share_link_map`` juste au-dessus). Lecture cross-app par
        ``apps.ventes.selectors`` uniquement."""
        from apps.ventes.selectors import share_link_lecture_map
        devis_ids = [d.id for lead in leads for d in lead.devis.all()]
        if not devis_ids:
            return {}
        return share_link_lecture_map(devis_ids)

    @staticmethod
    def _stage_since_map(leads):
        """{lead_id: datetime du dernier changement d'étape} pour tout le lot
        en UNE requête (au lieu d'une par lead via get_stage_since_days)."""
        from .models import LeadActivity
        ids = [lead.id for lead in leads]
        if not ids:
            return {}
        out = {}
        rows = (LeadActivity.objects
                .filter(lead_id__in=ids,
                        kind=LeadActivity.Kind.MODIFICATION, field='stage')
                .order_by('lead_id', '-created_at')
                .values('lead_id', 'created_at'))
        for r in rows:
            # -created_at → on garde la PREMIÈRE (la plus récente) par lead.
            out.setdefault(r['lead_id'], r['created_at'])
        return out

    @staticmethod
    def _annoter_dernier_contact(qs, company):
        """L5F-298 — ``dernier_contact_le`` : le plus récent des contacts du
        journal (``activites_de_contact``) et des visites réalisées, en
        sous-requêtes (aucune requête de plus). ``None`` : jamais contacté."""
        from django.db.models import OuterRef, Subquery
        from django.db.models.functions import Greatest

        from apps.visites.selectors_delais import visites_realisees

        from .selectors import activites_de_contact

        return qs.annotate(dernier_contact_le=Greatest(
            Subquery(
                activites_de_contact(company).filter(lead=OuterRef('pk'))
                .order_by('-created_at').values('created_at')[:1]),
            Subquery(
                visites_realisees(company).filter(lead=OuterRef('pk'))
                .order_by('-date_realisee').values('date_realisee')[:1])))

    @staticmethod
    def _annoter_nb_tentatives(qs):
        """MRY20 — combien de fois a-t-on VRAIMENT essayé ? Seules les
        tentatives HUMAINES comptent (appel / WhatsApp / e-mail avec un
        auteur) : compter les lignes système gonflerait le chiffre jusqu'à le
        rendre inutilisable, et c'est lui qui décide quand un dossier a été
        assez travaillé pour être classé.

        APRF20 — sous-requête CORRÉLÉE (et non un ``Count`` joint) : la page
        de leads ne joint pas ``crm_leadactivity`` au niveau principal, le
        tri/limite ne porte pas sur leads × activités."""
        from django.db.models import Count, IntegerField, OuterRef, Subquery
        from django.db.models.functions import Coalesce

        from .models import LeadActivity

        return qs.annotate(nb_tentatives=Coalesce(
            Subquery(
                LeadActivity.objects
                .filter(lead=OuterRef('pk'), user__isnull=False,
                        kind__in=[
                            LeadActivity.Kind.APPEL,
                            LeadActivity.Kind.WHATSAPP,
                            LeadActivity.Kind.EMAIL,
                        ])
                .order_by()
                .values('lead')
                .annotate(n=Count('pk'))
                .values('n')[:1],
                output_field=IntegerField()),
            0))
