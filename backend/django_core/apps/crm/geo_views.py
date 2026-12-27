"""Rangement S13 (L5F-044) — la position et la ville d'un lead : GPS, contrôle
de ville, client locataire et réalisations proches.

Mixin hérité par ``views.LeadViewSet`` (URL, noms de route et droits
inchangés) ; les droits effectifs restent posés par son ``get_permissions``.
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy

from . import schema_docs as sd
from .params_requete import (
    CORPS_RESOUDRE_GPS, CORPS_VILLE_STATUT, RESOUDRE_GPS_REPERE, booleen_param,
    corps_lu, corps_objet)


class LeadGeoMixin:
    """GPS, ville, locataire et références proches de la fiche lead."""

    @extend_schema(responses=sd.OBJ)
    @action(detail=True, methods=['get'], url_path='references-proches',
            permission_classes=[HasPermissionOrLegacy('crm_voir')])
    def references_proches(self, request, pk=None):
        """AGR516 — les réalisations RÉELLES proches de ce lead (« allez voir
        chez un voisin »). Lecture seule, bornée à la société (``get_object``
        → 404 pour un lead d'une autre société). Le choix, le filtre de
        segment (AGR513) et le tri par distance vivent dans la fondation
        ``parametres`` (``selectors.realisations_proches``) ; forme du contrat
        ``lead_references_proches.json``. Aucune écriture."""
        from apps.parametres.selectors import realisations_proches
        lead = self.get_object()
        return Response({
            'segment': lead.type_installation or '',
            'references': realisations_proches(lead, limite=5),
        })

    @extend_schema(request=CORPS_RESOUDRE_GPS, responses=sd.OBJ, extensions=RESOUDRE_GPS_REPERE)
    @action(detail=False, methods=['post'], url_path='resoudre-gps',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    def resoudre_gps(self, request):
        """GPS7 — résout des coordonnées GPS, SANS RIEN ÉCRIRE.

        Corps : ``{lien}`` (lien Google Maps, y compris lien court) OU
        ``{adresse, ville}``. L'écran remplit ``gps_lat``/``gps_lng`` (et
        ``lien_maps``) avec la réponse ; l'enregistrement normal du lead
        persiste et journalise — ce résolveur reste PUR, utilisable aussi
        en création avant tout enregistrement. ``lien`` accepte un lien
        Google, des coordonnées, un plus code ou une adresse. ``precision``
        dit d'où vient le point : ``lien`` (exact, choisi par le client),
        ``adresse`` (géocodeur), ``lieu-dit``, ``ville`` (centre-ville
        approximatif)."""
        from .geolocalisation import (
            coords_depuis_adresse, est_lien_court, resoudre_lien_maps)
        corps = corps_lu(request, CORPS_RESOUDRE_GPS)  # ERR-ENF11-FUZZ-CRM
        if lien := corps.get('lien', '').strip():
            resultat = resoudre_lien_maps(lien, corps.get('ville', ''))
            if resultat is None:  # rien à trouver dans ce lien : 404
                return Response(
                    {'detail': "Ce lien court n'a pas pu être ouvert : "
                               'collez plutôt les coordonnées (latitude, '
                               'longitude).' if est_lien_court(lien) else
                               'Aucune position trouvée dans ce texte : '
                               'collez un lien Google Maps, des coordonnées '
                               'ou un plus code.'},
                    status=status.HTTP_404_NOT_FOUND)
            lat, lng, precision = resultat
        else:
            resultat = coords_depuis_adresse(
                corps.get('adresse'), corps.get('ville'))
            if resultat is None:
                return Response(
                    {'detail': "Adresse introuvable (ni géocodable, ni une "
                               'ville connue du gazetier).'},
                    status=status.HTTP_404_NOT_FOUND)
            lat, lng, precision = resultat
        return Response({
            'gps_lat': str(lat), 'gps_lng': str(lng),
            'precision': precision,
        })

    @extend_schema(request=CORPS_VILLE_STATUT, responses=sd.OBJ)
    @action(detail=False, methods=['post'], url_path='ville-statut',
            permission_classes=[HasPermissionOrLegacy('crm_modifier')])
    def ville_statut(self, request):
        """VREF — statut d'une ville tapée + villes ERP proches, SANS RIEN
        ÉCRIRE (l'écran « Vérifier la ville » décide, l'enregistrement
        normal persiste).

        Corps : ``{ville, gps_lat?, gps_lng?}``. La position pour les villes
        proches vient du GPS fourni (le repère du lead — le plus fiable),
        sinon du géocodage de la ville tapée (Nominatim, repli gazetier).
        ``statut`` ∈ exacte/corrigee/ambigue/inconnue ; ``proches`` liste
        les villes ERP triées par distance (vide sans position)."""
        from apps.parametres.villes_resolution import (
            resoudre_ville, villes_proches)
        ville = corps_lu(request, CORPS_VILLE_STATUT).get('ville', '').strip()
        resultat = resoudre_ville(ville)
        position = None
        proches = []
        gps_hors_zone = False
        # ``proches: true`` = l'écran-carte (dialogue) ; le simple contrôle
        # de statut (débouncé à la frappe) reste PUR — aucun géocodage réseau.
        if booleen_param(request.data, 'proches', nul_refuse=True):
            try:
                lat = float(request.data.get('gps_lat'))
                lng = float(request.data.get('gps_lng'))
                # Garde de PLAUSIBILITÉ (incident 08/09 : un GPS de test à
                # 19.59/-30.61 — plein Atlantique — rendait « Bir Ghandouz,
                # 1 466 km » comme ville la plus proche). Hors de l'emprise
                # Maroc + Sahara, le repère est IGNORÉ et signalé — jamais
                # une liste de villes calculée depuis un point absurde.
                if 20.0 <= lat <= 36.5 and -17.5 <= lng <= -0.9:
                    position = (lat, lng)
                elif -90 <= lat <= 90 and -180 <= lng <= 180:
                    gps_hors_zone = True
            except (TypeError, ValueError):
                position = None
            if position is None and resultat['coords']:
                position = (float(resultat['coords'][0]),
                            float(resultat['coords'][1]))
            if position is None and ville:
                from .geolocalisation import coords_depuis_adresse
                geo = coords_depuis_adresse(ville)
                if geo:
                    position = (float(geo[0]), float(geo[1]))
            if position:
                proches = villes_proches(position[0], position[1])
        return Response({
            'statut': resultat['statut'],
            'ville_canonique': resultat['ville'],
            # T4-U3-020 — la phrase que l'écran imprime à côté du champ.
            'raison': resultat['raison'],
            # T4-U3-019 — la seule ville que l'écran peut cocher d'avance : une
            # ville RECONNUE ; sinon ``null`` (les proches restent des
            # suggestions, jamais un choix fait à la place de l'utilisateur).
            'preselection': (resultat['ville'] if resultat['statut']
                             in ('exacte', 'corrigee') else None),
            'candidats': resultat['candidats'],
            'position': ({'lat': position[0], 'lng': position[1]}
                         if position else None),
            'proches': proches,
            'gps_hors_zone': gps_hors_zone,
        })

    # ENF11 (nocturne 15/10) — GET et POST ne servent pas la même forme : le
    # POST rend l'issue (201 fiche propriétaire créée, 200 sinon), déclarée.
    @extend_schema(methods=['GET'], responses=inline_serializer('CrmLeadLocataire', {
        'locataire': serializers.BooleanField(),
        'propose': serializers.ListField(child=serializers.CharField()),
        'motif_perte': serializers.CharField(),
    }))
    @extend_schema(methods=['POST'], request=sd.corps(
        'CrmLocataireRequest', proprietaire=serializers.DictField(required=False),
        proprietaire_inconnu=serializers.BooleanField(required=False)),
        extensions=sd.LOCATAIRE_SUITE, responses={code: sd.LOCATAIRE_ISSUE for code in (200, 201)})
    @action(detail=True, methods=['get', 'post'], url_path='locataire')
    def locataire(self, request, pk=None):
        """CAD164 — [TRANCHÉ 21/09/2026] le client est LOCATAIRE.

        ``GET`` : ce que l'écran propose — les deux suites (créer la fiche du
        propriétaire, ou « Perdu — Locataire ») quand la réponse est
        « locataire ».

        ``POST`` : ``{proprietaire: {nom, prenom?, telephone|whatsapp}}`` crée
        (ou relie, s'il est déjà connu) la fiche du propriétaire, liée au
        locataire — 201 ; ``{proprietaire_inconnu: true}`` clôt la fiche du
        locataire avec le motif EXISTANT « Locataire » — 200. Chaque refus
        NOMME son champ. Aucune valeur d'énumération neuve (contrat
        ``lead_locataire``)."""
        from .cadence_reponses import (
            clore_locataire_sans_proprietaire,
            creer_lead_proprietaire,
            proposition_locataire,
            refus_longueur_proprietaire,
            refus_proprietaire,
        )

        lead = self.get_object()
        if request.method == 'GET':
            return Response(proposition_locataire(lead))

        # Nocturne 24/10 : un corps qui n'est pas un objet JSON (texte, liste,
        # nombre) levait ``.get`` (500) — 400 nommé.
        if corps_objet(request).get('proprietaire_inconnu') is True:
            clore_locataire_sans_proprietaire(lead, request.user)
            lead.refresh_from_db()
            return Response({
                'issue': 'perdu_locataire',
                'lead_proprietaire': None,
                'locataire': {'id': lead.pk, 'ownership': lead.ownership,
                              'perdu': lead.perdu,
                              'motif_perte': lead.motif_perte or ''},
            })

        donnees = request.data.get('proprietaire')
        if donnees is None:
            return Response(
                {'proprietaire': ['« Propriétaire » : ses coordonnées, ou '
                                  '« propriétaire inconnu » pour clore la '
                                  'fiche avec le motif « Locataire ».']},
                status=status.HTTP_400_BAD_REQUEST)
        if refus := refus_proprietaire(donnees) or refus_longueur_proprietaire(donnees):
            # Les erreurs de CHAMP vivent sous `proprietaire` (même forme que
            # le corps) ; une charge illisible est refusée sur `proprietaire`.
            corps = refus if 'proprietaire' in refus else {'proprietaire': refus}
            return Response(corps, status=status.HTTP_400_BAD_REQUEST)
        # ACRM7 — rapprochement borné aux leads en portée (D-ACRM-1).
        proprietaire, cree = creer_lead_proprietaire(
            lead, request.user, donnees, queryset=self._leads_en_portee())
        lead.refresh_from_db()
        return Response({
            'issue': 'proprietaire_cree' if cree else 'proprietaire_relie',
            'lead_proprietaire': {'id': proprietaire.pk,
                                  'nom': proprietaire.nom,
                                  'prenom': proprietaire.prenom or ''},
            'locataire': {'id': lead.pk, 'ownership': lead.ownership,
                          'perdu': lead.perdu,
                          'motif_perte': lead.motif_perte or ''},
        }, status=status.HTTP_201_CREATED if cree else status.HTTP_200_OK)
