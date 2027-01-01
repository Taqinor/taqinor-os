"""Lot 7 (V-F-03, V-F-04, V-F-12, V-E-07, V-E-08, V-E-17) — la liste des devis
par onglets : paramètres de la vue, nombres et total calculés par le serveur, et
rangement des vieux brouillons. Les prédicats vivent dans
``selectors_onglets_devis`` ; ici, seulement la requête et la réponse.
"""
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin

from ..gardes_lecture import LectureVentes
from ..openapi_params import choix_requete, entier_requete, qint, qstr
from ..selectors_listes import filtrer_liste_devis
from ..selectors_onglets_devis import (
    BROUILLONS, ONGLETS, TRIS, PredicatsDevis, annoter_lignes, filtrer_vue,
    nombres_de_la_portee, nombres_des_onglets, total_de_la_vue, trier,
)
from ..serializers_onglets import (
    DevisOngletsSerializer, DevisRangerBrouillonsCorpsSerializer,
    DevisRangerBrouillonsSerializer,
)

CORRIGES = ['1']
#: Ce que la liste ET ses onglets acceptent en plus (absent = la liste d'hier).
PARAMS_VUE = [
    qstr('onglet', enum=list(ONGLETS), desc="Onglet de la liste (absent = tous les devis)."),
    qstr('brouillons', enum=list(BROUILLONS),
         desc="« recents » : sans les brouillons restés 30 jours sans modification ni les "
              "brouillons rangés (une recherche les retrouve) ; « vieux » ; « ranges »."),
    qint('client', desc="Seulement les devis de ce client."),
    qstr('corriges_non_relus', enum=CORRIGES,
         desc="« 1 » : envoyés, corrigés après l'envoi, pas rouverts par le client depuis."),
    qstr('tri', enum=list(TRIS), desc="Ordre de toutes les pages ; « - » devant : décroissant."),
]


class DevisOngletsActionsMixin:
    """Lot 7 — onglets, total de la vue et rangement (mixin, aucune base)."""

    def _vue_demandee(self, queryset, predicats, *, q):
        """La vue des paramètres de la requête. La LISTE applique l'onglet et le
        tri et reçoit ses drapeaux de ligne ; ``onglets`` rend la vue commune à
        tous ses onglets (les deux paramètres sont quand même vérifiés)."""
        onglet = choix_requete(self.request, 'onglet', list(ONGLETS))
        tri = choix_requete(self.request, 'tri', list(TRIS))
        queryset = filtrer_vue(
            queryset, predicats, q=q,
            brouillons=choix_requete(self.request, 'brouillons', list(BROUILLONS)),
            client=entier_requete(self.request, 'client'),
            corriges_non_relus=bool(
                choix_requete(self.request, 'corriges_non_relus', CORRIGES)))
        if self.action != 'list':
            return queryset
        if onglet:
            queryset = queryset.filter(predicats.onglet(onglet))
        return annoter_lignes(trier(queryset, tri), predicats)

    # api-only: appelée par la liste des devis (``getDevisOnglets``), lane écran du lot 7.
    @extend_schema(responses=DevisOngletsSerializer)
    @action(pagination_class=None, detail=False, methods=['get'],
            url_path='onglets', permission_classes=[LectureVentes])
    def onglets(self, request):
        """Le nombre de chaque onglet (= ``count`` de la liste aux mêmes
        paramètres), le nombre et le total de TOUTE la vue ouverte, et les
        compteurs de la portée. Aucune écriture. Contrat :
        ``contract_samples/devis_onglets.json``."""
        company = getattr(request.user, 'company', None)
        predicats = PredicatsDevis(company)
        portee = self.get_queryset()
        vue = self.filter_queryset(portee)
        nombres = nombres_des_onglets(vue, predicats)
        onglet = choix_requete(request, 'onglet', list(ONGLETS))
        if onglet:
            vue = vue.filter(predicats.onglet(onglet))
        total, en_attente = total_de_la_vue(vue, company)
        client = entier_requete(request, 'client')
        compteurs = nombres_de_la_portee(
            filtrer_vue(filtrer_liste_devis(portee, company, **self._versions_et_auteurs()),
                        predicats, client=client), predicats)
        nomme = None if client is None else (
            portee.order_by().filter(client_id=client).values('client_id', 'client__nom').first())
        return Response({
            'onglets': [{'cle': cle, 'nombre': nombres[cle]} for cle in ('tous', *ONGLETS)],
            'vue': {
                'nombre': nombres[onglet or 'tous'],
                'total_ttc': total,
                'totaux_a_jour': not en_attente,
                'totaux_en_attente': en_attente,
            },
            'vieux_brouillons': compteurs['vieux_brouillons'],
            'brouillons_ranges': compteurs['brouillons_ranges'],
            'corriges_non_relus': compteurs['corriges_non_relus'],
            'client': {'id': nomme['client_id'], 'nom': nomme['client__nom']} if nomme else None,
        })

    # api-only: appelée par la liste des devis (``rangerBrouillons``), lane écran du lot 7.
    @extend_schema(request=DevisRangerBrouillonsCorpsSerializer,
                   responses=DevisRangerBrouillonsSerializer)
    @action(detail=False, methods=['post'], url_path='ranger-brouillons',
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('ventes_modifier')])
    def ranger_brouillons(self, request):
        """Range (ou remet dans la liste) les vieux brouillons cochés, dans la
        portée du rôle ; rien n'est supprimé, aucun statut ne change. Contrat :
        ``contract_samples/devis_ranger_brouillons.json``."""
        from ..domain.rangement_brouillons import ranger_brouillons
        corps = DevisRangerBrouillonsCorpsSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        faits, ignores = ranger_brouillons(
            self.get_queryset(), corps.validated_data['ids'],
            ranger=corps.validated_data['ranger'], user=request.user)
        return Response({'ranges': len(faits), 'ids': faits, 'ignores': ignores})
