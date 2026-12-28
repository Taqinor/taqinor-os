"""CAL174 — les SORTIES d'un calepinage, servies en HTTP.

Le studio AO sait convertir un SVG en PNG côté navigateur
(``frontend/src/features/ao/studio/svgToPng.js``), mais RIEN n'était
téléchargeable côté calepinage ventes : la planche existait dans le code et
nulle part sur l'écran.

LA FORME D'URL RESTE UNIQUE (CAL233)
-------------------------------------
Ces sorties sont des SOUS-RESSOURCES du calepinage : elles sont servies en
``@action`` du routeur sous ``/api/django/calepinage/calepinages/<pk>/…``, et
c'est pourquoi ce module expose un MIXIN plutôt qu'un second viewset. Un
deuxième viewset aurait ouvert une seconde famille d'URL pour le même objet —
l'incident PACT10 par construction, et ``tests/test_structure_urls.py`` le
refuse.

CE QUI EST GARANTI, ET PAR QUI
-------------------------------
* **Société** — ``self.get_object()`` passe par le ``get_queryset`` du viewset
  pivot (``CompanyScopedModelViewSet``, ARC2) : un calepinage d'une autre
  société est INTROUVABLE (404), jamais « interdit » (un 403 confirmerait son
  existence). La société n'est jamais lue d'un paramètre.
* **Permission** — chaque action déclare ``PeutVoirCalepinage`` ; la garde de
  classe (``ScopedPermission``) s'y AJOUTE (``get_permissions`` du pivot),
  elle n'est pas remplacée.
* **Le PNG n'est pas servi par le serveur.** Aucun rasteriseur SVG n'est
  installé ; le navigateur convertit le SVG frère (``svgToPng.js``). Ouvrir
  ici un ``planche.png`` obligerait à ajouter une dépendance de rastérisation
  pour un besoin déjà couvert côté client.
* **Aucun statut ne bouge** (règle #4) : ces vues LISENT et rendent un
  document. Elles ne sont pas un chemin de devis client — ce sont des pièces
  techniques internes.
"""
from __future__ import annotations

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import APIException
from rest_framework.exceptions import ValidationError as DrfValidationError
from rest_framework.response import Response

from ..permissions import PeutGererCalepinage, PeutVoirCalepinage
from ..serializers import (
    REPONSE_REFUS_ETAT, forme_du_contrat, forme_reponse,
)
from ..services.planche import (
    MOTIF_SANS_PARCELLE as SANS_PARCELLE)

__all__ = ['SortiesMixin', 'reponse_de_fichier', 'inventaire_des_sorties']

#: Types MIME des sorties servies ici.
MIME_PDF = 'application/pdf'
MIME_SVG = 'image/svg+xml'
MIME_DXF = 'image/vnd.dxf'
MIME_KML = 'application/vnd.google-earth.kml+xml'
MIME_XLSX = ('application/vnd.openxmlformats-officedocument'
             '.spreadsheetml.sheet')
MIME_CSV = 'text/csv; charset=utf-8'

#: Motifs d'indisponibilité — écrits UNE fois, servis à l'identique par
#: l'inventaire (CAL175) et par le refus de l'endpoint correspondant. Deux
#: formulations pour la même cause, c'est un écran qui n'explique pas la même
#: chose que le serveur.
SANS_CONCEPTION = ("Aucune conception enregistrée : la planche se compose de "
                   "la géométrie stockée, jamais d'un tracé reconstitué.")
SANS_RESULTAT = ("Aucune conception enregistrée : la note de calcul ne se rend "
                 "pas à partir de grandeurs absentes.")
SANS_GEOMETRIE = ("Aucune conception enregistrée : la géométrie exportée "
                  "serait vide.")
SANS_IMAGE = "Aucun rendu 3D enregistré pour ce calepinage."
SANS_PIECE = ("Aucune pièce disponible : un dossier technique ne se remet pas "
              "amputé en silence.")


def reponse_de_fichier(contenu, *, mime, nom_fichier):
    """Réponse de TÉLÉCHARGEMENT nommée d'après le calepinage.

    ``Content-Disposition: attachment`` avec un nom ASSAINI (``nom_de_fichier``
    ne laisse passer ni espace, ni guillemet, ni séparateur de chemin) : un nom
    reconstruit d'une saisie brute est une injection d'en-tête.
    """
    from django.http import HttpResponse

    reponse = HttpResponse(contenu, content_type=mime)
    reponse['Content-Disposition'] = en_tete_de_telechargement(nom_fichier)
    return reponse


def _base(calepinage):
    return '/api/django/calepinage/calepinages/%s/' % calepinage.pk


def _inventaire_des_sorties(calepinage):
    """CAL175 — l'inventaire des sorties d'un calepinage, telles qu'elles sont.

    Un INVENTAIRE, pas une fabrique : cette fonction ne produit aucun document.
    Elle dit ce qui existe, où le télécharger, et — quand une sortie n'est pas
    prête — POURQUOI, en français. Une sortie indisponible reste LISTÉE : la
    masquer laisserait l'écran muet sur une absence qui a une cause.

    La forme est celle de ``contract_samples/calepinage_sorties.json`` (PACT10).
    """
    from ..services.export_dxf import dxf_porte_les_chaines
    from ..services.planche import coins_du_module, geometrie_de_planche, PlancheRefusee
    from ..services.planche_mentions import legende_au_centre

    base = _base(calepinage)
    motif_dessin = motif_geometrie = None
    try:
        geometrie = geometrie_de_planche(calepinage.roof_layout)
    except PlancheRefusee as refus:
        geometrie = None
        # ACAL942 (20/12) — conception ENREGISTRÉE que la planche refuse : la raison servie par l'endpoint.
        motif_dessin = motif_geometrie = str(refus) if calepinage.roof_layout else None
    motif_dessin, motif_geometrie = motif_dessin or SANS_CONCEPTION, motif_geometrie or SANS_GEOMETRIE
    a_parcelle = bool((geometrie or {}).get('parcelle'))
    motif_note = _motif_note(calepinage)  # ACAL214 : lecture stricte
    if motif_note and not calepinage.roof_layout:
        motif_note = SANS_RESULTAT  # ACAL942 — sans conception, jamais « Conception enregistrée — il manque le calcul »
    a_resultat = motif_note is None
    motif_lestage = _motif_plan_lestage(calepinage)  # ACAL565

    # Lot 69 — « sans objet » (note de calcul d’un pompage) est SERVI : l’écran ne le déduit jamais du type de lead.
    from ..services.note_calcul import MOTIF_POMPAGE_SANS_NOTE
    note_sans_objet = motif_note == MOTIF_POMPAGE_SANS_NOTE

    def entree(code, libelle, extension, chemin, disponible, motif,
               produit_par='serveur', sans_objet=False, apercu=None):
        return {
            'code': code,
            'libelle': libelle,
            'format': extension,
            'endpoint': base + chemin,
            'produit_par': produit_par,
            'disponible': bool(disponible),
            'motif_indisponible': None if disponible else motif,
            'sans_objet': bool(sans_objet and not disponible),
            # ACAL1307 — l'image d'une pièce que le navigateur n'ouvre pas (le DXF), rendue depuis le fichier.
            'apercu': base + apercu if apercu else None,
        }

    dessinable = geometrie is not None
    # Lot 69 — « le DXF porte les chaînes » : la MÊME lecture que l'export (``export_dxf``).
    dxf_chaines = dessinable and dxf_porte_les_chaines(calepinage)
    cause_sans_chaines, motif_sans_chaines = _cause_sans_chaines(calepinage, dessinable, dxf_chaines)
    sorties = [
        entree('planche_pdf', 'Planche de calepinage cotée (A3)', 'pdf',
               'planche.pdf/', dessinable, motif_dessin),
        entree('planche_svg',
               'Planche de calepinage cotée (source vectorielle)', 'svg',
               'planche.svg/', dessinable, motif_dessin),
        # Le PNG est la conversion NAVIGATEUR du SVG frère : son endpoint est
        # donc CELUI DU SVG, et `produit_par` le dit.
        entree('planche_png', 'Planche de calepinage cotée (image)', 'png',
               'planche.svg/', dessinable, motif_dessin,
               produit_par='navigateur'),
        entree('plan_pose_pdf', 'Plan de pose (équipe terrain)', 'pdf',
               'plan-pose.pdf/', dessinable, motif_dessin),
        entree('plan_toiture_pdf', 'Plan de toiture', 'pdf',
               'plan-toiture.pdf/', dessinable, motif_dessin),
        entree('plan_masse_pdf', 'Plan de masse (bâtiment dans sa parcelle)',
               'pdf', 'plan-masse.pdf/', a_parcelle, SANS_PARCELLE),
        entree('note_calcul_pdf', 'Note de calcul', 'pdf',
               'note-calcul.pdf/', a_resultat, motif_note,
               sans_objet=note_sans_objet),
        entree('dxf',
               'Export DXF (calques TOITURE / OBSTACLES / MODULES / COTES)',
               'dxf', 'export.dxf/', dessinable, motif_geometrie,
               apercu='export.dxf/apercu.svg/'),
        entree('tableur_xlsx',
               'Modules, chaînes et nomenclature (classeur)', 'xlsx',
               'export.xlsx/', dessinable, motif_geometrie),
        entree('tableur_csv', 'Modules, chaînes et nomenclature (CSV)', 'csv',
               'export.csv/', dessinable, motif_geometrie),
        # Le rendu 3D n'a pas d'endpoint propre : son URL PRÉSIGNÉE voyage
        # dans l'agrégat de détail (clé ``image``). Annoncer ici une route
        # ``image/`` qui n'existe pas serait l'incident PACT10 reproduit.
        entree('image_3d', 'Rendu 3D de la toiture', 'png', '',
               bool(calepinage.roof_image), SANS_IMAGE),
        entree('pack_technique', 'Dossier technique (pièces fusionnées)',
               'pdf', 'pack-technique/', dessinable and a_resultat,
               motif_note or SANS_PIECE),
        # ACAL565 — listé même indisponible, avec le manque nommé.
        entree('plan_lestage_pdf', 'Plan de lestage', 'pdf',
               'plan-lestage.pdf/', motif_lestage is None, motif_lestage),
    ]
    return {
        'calepinage': calepinage.pk,
        'titre': calepinage.titre or '',
        # Discipline du null : une empreinte non calculée n'est pas vide, elle
        # n'existe pas.
        'layout_hash': calepinage.layout_hash or None,
        'version_moteur': calepinage.version_moteur or None,
        'dxf_porte_les_chaines': bool(dxf_chaines),
        # ACAL2154 — pourquoi le DXF ne porte pas les chaînes : conception non enregistrée (rien à dessiner) ou
        # enregistrée sans chaînes affectées ; ``None`` quand il les porte.
        'dxf_sans_chaines_cause': cause_sans_chaines,
        # Lot 73 (E) — ``chaines_non_calculables`` : la cause nommée et le geste qui la lève, ceux des lignes de
        # chaîne de l'étape Électrique ; ``None`` pour toute autre cause.
        'dxf_sans_chaines_motif': motif_sans_chaines,
        # ACAL1834 — des modules du plan de pose n'y sont que des points (ni pose ni pas mesurable, ou cotes inconnues).
        'plan_pose_en_points': legende_au_centre((geometrie or {}).get('pans') or (), coins_du_module)[0],
        'sorties': _selon_la_porte(calepinage, _selon_la_surface(calepinage, sorties)),
    }


def _cause_sans_chaines(calepinage, dessinable, dxf_chaines):
    """ACAL2154 — pourquoi le DXF ne porte pas les chaînes : ``(code, motif)``. Codes : ``None`` (il les porte),
    ``non_enregistre`` (aucune conception), ``planche_refusee`` (conception enregistrée que la planche refuse),
    ``en_recalcul`` (les chaînes ne sont pas publiées tant que le calcul tourne), ``chaines_non_calculables``
    (lot 73 : le calcul nomme ce qui les empêche — matériel, fiche, aucun module posé ; ``motif`` =
    ``{cause, geste, cible}``), ``sans_affectation`` (rien de nommé : aucune chaîne affectée). La cause est celle
    des lignes de chaîne de l'étape Électrique (``pret_a_envoyer.pourquoi_sans_chaine_du_calepinage``), et comme
    elle, seulement quand aucun verdict de chaîne n'est servi (lot 69 : ``chaines_calculees``)."""
    from ..services.equipements import conception_en_recalcul
    from ..services.pret_a_envoyer import chaines_calculees, pourquoi_sans_chaine_du_calepinage

    if dxf_chaines:
        return None, None
    if not calepinage.roof_layout:
        return 'non_enregistre', None
    if not dessinable:
        return 'planche_refusee', None
    if conception_en_recalcul(calepinage):
        return 'en_recalcul', None
    cause, geste, cible = pourquoi_sans_chaine_du_calepinage(calepinage)
    if cause and not chaines_calculees(calepinage):  # lot 69 : verdicts de chaîne servis => seule l'affectation manque
        return 'chaines_non_calculables', {'cause': cause, 'geste': geste, 'cible': cible}
    return 'sans_affectation', None


def porte_execution(calepinage, piece):
    """ACAL116 — la porte UNIQUE des pièces d'exécution
    (``feu_vert.PIECES_EXECUTION``) : feu vert / approbation à jour, sinon
    409 ``{approbation | feu_vert}`` nommé (un ÉTAT à corriger, pas une
    entrée mal formée) et RIEN n'est produit."""
    from ..services.feu_vert import (
        GESTE_EXECUTION, PIECES_EXECUTION, verifier_avant_publication,
    )

    if piece not in PIECES_EXECUTION:
        # Lot 2 critique #20 — une vraie exception (``assert`` disparaît
        # sous ``python -O`` et la pièce passerait sans porte).
        raise ValueError(f"Pièce d'exécution inconnue : {piece!r}")
    try:
        verifier_avant_publication(calepinage, geste=GESTE_EXECUTION)
    except DrfValidationError as refus:
        raise PieceNonPubliable(refus.detail)


def _kwc_lisible(valeur):
    try:
        return ('%.1f' % float(valeur)).replace('.', ',')
    except (TypeError, ValueError):
        return None


def porte_conception_vendue(calepinage):
    """ACON42 (D-ACAL-6, D-ACAL-23) — aucune pièce versionnée d'une
    conception qui a DIVERGÉ d'un devis lié envoyé ou accepté : 409
    ``{conception, devis}`` (prédicat ACAL46 ``peremption_layout_devis``,
    aucun second) ; brouillon, empreintes égales ou sans devis : no-op."""
    from apps.ventes.selectors import (
        peremption_layout_devis, puissance_kwc_projet,
    )

    from ..selectors import mesures_du_calepinage
    from ..services.devis import _devis_lie_actif

    devis = (_devis_lie_actif(calepinage)
             if getattr(calepinage, 'devis_id', None) else None)
    if devis is None or devis.statut not in ('envoye', 'accepte'):
        return
    if not peremption_layout_devis(devis, calepinage).get(
            'conception_divergente'):
        return
    kwc_c = _kwc_lisible(mesures_du_calepinage(calepinage).get('kwc'))
    kwc_d = _kwc_lisible(puissance_kwc_projet(devis))
    raise PieceNonPubliable({
        'conception': (
            'La conception%s diffère du devis %s (%s%s) : resynchronisez ou '
            'révisez avant de produire cette pièce.'
            % (f' ({kwc_c} kWc)' if kwc_c else '', devis.reference,
               devis.get_statut_display().lower(),
               f', {kwc_d} kWc' if kwc_d else '')),
        'devis': devis.reference})


class PieceNonPubliable(APIException):
    """ERR-ENF11-FUZZ-CALEPINAGE — le refus d'état de la porte d'exécution
    (feu vert / approbation) : 409, corps ``{champ: [messages]}`` inchangé."""

    status_code = status.HTTP_409_CONFLICT
    default_code = 'piece_non_publiable'


class SortiesMixin:
    """Les ``@action`` de sortie, greffées sur le viewset pivot du module."""

    @extend_schema(responses=forme_du_contrat(
        'CalepinageSortiesInventaire', 'calepinage_sorties.json'))
    @action(detail=True, methods=['get'], url_path='sorties',
            permission_classes=[PeutVoirCalepinage])
    def sorties(self, request, pk=None):
        """CAL175 — l'INVENTAIRE des sorties disponibles de ce calepinage."""
        return Response(inventaire_des_sorties(self.get_object()))

    @extend_schema(responses={(200, MIME_PDF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'planche\.pdf',
            url_name='planche-pdf', permission_classes=[PeutVoirCalepinage])
    def planche_pdf(self, request, pk=None):
        """CAL171/CAL174 — la planche de calepinage cotée, en PDF A3."""
        from ..services.planche import (
            PlancheRefusee, nom_de_fichier, rendre_planche_pdf,
        )

        calepinage = self.get_object()  # borné société par get_queryset
        try:
            # ACAL1003 — la pièce de l'ATELIER : la marche à suivre y figure.
            octets = rendre_planche_pdf(calepinage, interne=True,
                                        company=calepinage.company)
        except PlancheRefusee as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            octets, mime=MIME_PDF,
            nom_fichier=nom_de_fichier(calepinage, 'pdf'))

    @extend_schema(responses={(200, MIME_SVG): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    @action(detail=True, methods=['get'], url_path=r'planche\.svg',
            url_name='planche-svg', permission_classes=[PeutVoirCalepinage])
    def planche_svg(self, request, pk=None):
        """CAL174 — le SVG SOURCE de la même planche.

        C'est LUI que le navigateur convertit en PNG (``svgToPng.js``) : le
        serveur n'a donc aucune sortie PNG à ouvrir, et aucune dépendance de
        rastérisation à ajouter.
        """
        from ..services.planche import (
            PlancheRefusee, nom_de_fichier, rendre_planche_svg,
        )

        calepinage = self.get_object()  # borné société par get_queryset
        try:
            svg = rendre_planche_svg(calepinage, interne=True)  # ACAL1003
        except PlancheRefusee as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            svg.encode('utf-8'), mime=MIME_SVG,
            nom_fichier=nom_de_fichier(calepinage, 'svg'))

    # ── CAL194 / CAL211 — les trois plans dérivés ──────────────────────────
    def _plan(self, contenu):
        """Sert un plan PDF, ou reporte le REFUS du service mot pour mot."""
        from ..services.planche import (
            CONTENU_POSE, PlancheRefusee, nom_de_fichier, rendre_plan_pdf,
            rendre_plan_pose_pdf,
        )

        calepinage = self.get_object()  # borné société par get_queryset
        try:
            if contenu == CONTENU_POSE:
                octets = rendre_plan_pose_pdf(calepinage, interne=True,
                                              company=calepinage.company)
            else:
                octets = rendre_plan_pdf(calepinage, contenu=contenu,
                                         interne=True,
                                         company=calepinage.company)
        except PlancheRefusee as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        nom = (nom_de_livrable(calepinage, 'plan-de-pose')
               if contenu == CONTENU_POSE
               else nom_de_fichier(calepinage, '%s.pdf' % contenu))
        return reponse_de_fichier(octets, mime=MIME_PDF, nom_fichier=nom)

    @extend_schema(responses={(200, MIME_PDF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'plan-pose\.pdf',
            url_name='plan-pose-pdf', permission_classes=[PeutVoirCalepinage])
    def plan_pose_pdf(self, request, pk=None):
        """CAL211 — le plan de pose de l'équipe terrain (aucun montant)."""
        from ..services.planche import CONTENU_POSE

        porte_execution(self.get_object(), 'plan_pose')  # ACAL116

        return self._plan(CONTENU_POSE)

    @extend_schema(responses={(200, MIME_PDF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'plan-toiture\.pdf',
            url_name='plan-toiture-pdf',
            permission_classes=[PeutVoirCalepinage])
    def plan_toiture_pdf(self, request, pk=None):
        """CAL194 — la toiture seule, sans modules."""
        from ..services.planche import CONTENU_TOITURE

        return self._plan(CONTENU_TOITURE)

    @extend_schema(responses={(200, MIME_PDF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'plan-masse\.pdf',
            url_name='plan-masse-pdf',
            permission_classes=[PeutVoirCalepinage])
    def plan_masse_pdf(self, request, pk=None):
        """CAL194 — le bâtiment dans sa parcelle. REFUSÉ sans parcelle saisie."""
        from ..services.planche import CONTENU_MASSE

        return self._plan(CONTENU_MASSE)

    # ── CAL176/CAL177 — la note de calcul ──────────────────────────────────
    @extend_schema(responses={(200, MIME_PDF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'note-calcul\.pdf',
            url_name='note-calcul-pdf',
            permission_classes=[PeutVoirCalepinage])
    def note_calcul_pdf(self, request, pk=None):
        """La note de calcul — hypothèses sourcées, verdict de preuve."""
        from ..services.note_calcul import NoteRefusee, rendre_note_calcul

        calepinage = self.get_object()  # borné société par get_queryset
        try:
            octets = rendre_note_calcul(calepinage,
                                        company=calepinage.company)
        except NoteRefusee as refus:
            return Response({refus.champ or 'resultat': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            octets, mime=MIME_PDF,
            nom_fichier=nom_de_livrable(calepinage, 'note-de-calcul'))

    # ── CAL178/CAL179 — les exports réutilisables ──────────────────────────
    @extend_schema(responses={(200, MIME_DXF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'export\.dxf',
            url_name='export-dxf', permission_classes=[PeutVoirCalepinage])
    def export_dxf(self, request, pk=None):
        """CAL178 — le DXF, pour le bureau d'études."""
        return self._reponse_dxf(MIME_DXF, 'dxf', lambda octets: octets)

    @extend_schema(responses={(200, MIME_SVG): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via la clé ``apercu`` servie par sorties/ (ACAL1307)
    @action(detail=True, methods=['get'], url_path=r'export\.dxf/apercu\.svg',
            url_name='export-dxf-apercu', permission_classes=[PeutVoirCalepinage])
    def export_dxf_apercu(self, request, pk=None):
        """ACAL1307 — l'image du MÊME fichier DXF (ses octets relus), sous la même porte."""
        from ..services.apercu_dxf import svg_du_dxf

        return self._reponse_dxf(MIME_SVG, 'svg', svg_du_dxf)

    def _reponse_dxf(self, mime, extension, rendre):
        """Le fichier DXF du calepinage, tel quel ou passé à ``rendre`` : une seule porte et une seule écriture."""
        from ..services.export_dxf import affectation_pour_dxf, exporter_dxf
        from ..services.planche import PlancheRefusee, nom_de_fichier

        calepinage = self.get_object()  # borné société par get_queryset
        porte_execution(calepinage, 'export_dxf')  # ACAL116
        try:
            octets = exporter_dxf(
                calepinage, affectation=affectation_pour_dxf(calepinage))
        except PlancheRefusee as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            rendre(octets), mime=mime,
            nom_fichier=nom_de_fichier(calepinage, extension))

    @extend_schema(responses={(200, MIME_KML): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    @action(detail=True, methods=['get'], url_path=r'export\.kml',
            url_name='export-kml', permission_classes=[PeutVoirCalepinage])
    def export_kml(self, request, pk=None):
        """ACAL536 — le KML (pans, zones, modules) pour Google Earth.

        Contrat : ``contract_samples/calepinage_export_kml.json``."""
        from ..services.export_kml import exporter_kml
        from ..services.planche import PlancheRefusee, nom_de_fichier

        calepinage = self.get_object()  # borné société par get_queryset
        porte_execution(calepinage, 'export_kml')
        try:
            octets = exporter_kml(calepinage)
        except PlancheRefusee as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            octets, mime=MIME_KML,
            nom_fichier=nom_de_fichier(calepinage, 'kml'))

    @extend_schema(responses={(200, MIME_XLSX): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    @action(detail=True, methods=['get'], url_path=r'export\.xlsx',
            url_name='export-xlsx', permission_classes=[PeutVoirCalepinage])
    def export_xlsx(self, request, pk=None):
        """CAL179 — modules, chaînes et nomenclature. AUCUN prix."""
        return self._tableur('xlsx')

    @extend_schema(responses={(200, 'text/csv'): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    @action(detail=True, methods=['get'], url_path=r'export\.csv',
            url_name='export-csv', permission_classes=[PeutVoirCalepinage])
    def export_csv(self, request, pk=None):
        """CAL179 — la même chose en CSV (``?feuille=`` pour en choisir une)."""
        return self._tableur('csv')

    def _tableur(self, extension):
        from ..services.export_tableur import (
            ExportRefuse, exporter_csv, exporter_xlsx,
        )
        from ..services.planche import PlancheRefusee, nom_de_fichier

        calepinage = self.get_object()  # borné société par get_queryset
        porte_execution(calepinage, 'export_%s' % extension)  # ACAL116
        params = getattr(self.request, 'query_params', {}) or {}
        try:
            if extension == 'csv':
                octets = exporter_csv(calepinage,
                                      feuille=params.get('feuille'))
            else:
                octets = exporter_xlsx(calepinage)
        except (ExportRefuse, PlancheRefusee) as refus:
            return Response({getattr(refus, 'champ', '') or 'roof_layout':
                             str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            octets, mime=MIME_CSV if extension == 'csv' else MIME_XLSX,
            nom_fichier=nom_de_fichier(calepinage, extension))

    # ── CAL181 — le dossier technique ──────────────────────────────────────
    @extend_schema(request=None, responses={201: forme_reponse(
        'CalepinagePackTechnique', 'document', 'nom', 'pieces',
        'pages_attendues', 'signalements')})
    @action(detail=True, methods=['post'], url_path='pack-technique',
            url_name='pack-technique',
            permission_classes=[PeutGererCalepinage])
    def pack_technique(self, request, pk=None):
        """CAL181 — produit le dossier technique et le RANGE dans la GED.

        En ÉCRITURE (POST) et gardée par ``calepinage_gerer`` : l'appel CRÉE
        des documents GED. Une lecture n'a pas à écrire dans le référentiel.
        """
        from ..services.pack_technique import PackRefuse, construire_pack

        calepinage = self.get_object()  # borné société par get_queryset
        porte_execution(calepinage, 'pack_technique')  # ACAL116
        porte_conception_vendue(calepinage)  # ACON42
        try:
            resultat = construire_pack(calepinage,
                                       company=calepinage.company,
                                       created_by=request.user)
        except PackRefuse as refus:
            return Response({refus.piece or 'pieces': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        document = resultat['document']
        return Response({
            'document': getattr(document, 'pk', None),
            'nom': getattr(document, 'nom', ''),
            'pieces': [{'code': code, 'libelle': libelle, 'pages': pages}
                       for code, libelle, pages in resultat['pieces']],
            'pages_attendues': resultat['pages_attendues'],
            # Les pièces ABSENTES sont dites, jamais tues.
            'signalements': resultat['signalements'],
        }, status=status.HTTP_201_CREATED)

    # ── CALX17 — la masse posée et la feuille de lestage ───────────────────
    @extend_schema(responses=forme_du_contrat(
        'CalepinageMasseLestage', 'calepinage_masse_lestage.json'))
    @action(detail=True, methods=['get'], url_path='masse-lestage',
            url_name='masse-lestage',
            permission_classes=[PeutVoirCalepinage])
    def masse_lestage(self, request, pk=None):
        """CALX17 — la masse installée et le lest requis, TELS QUE CALCULÉS.

        ``services/lestage.masse_et_lestage`` (CAL163/CAL164) composait la
        masse posée et la feuille de lestage depuis le poids de FICHE et les
        saisies de la société — sans aucun appelant hors de ses tests, donc
        sans aucun consommateur. Cette porte est ce consommateur, et elle ne
        met RIEN de son cru : la réponse est la sortie du service mot pour
        mot (contrat ``contract_samples/calepinage_masse_lestage.json``).

        Le MODULE dont le poids est lu est celui que l'appelant DÉSIGNE
        (``?module=<id du produit>``), borné à la société par le sélecteur du
        stock ; à défaut, c'est le panneau du devis lié (CAL243). Aucun poids
        « moyen de catalogue » n'existe : sans fiche, la masse n'est pas
        publiée et le champ fautif est nommé par le service.

        Lecture PURE : aucun statut ne bouge, aucun document n'est écrit, et
        aucune somme d'argent n'apparaît ici.
        """
        from ..services.lestage import masse_et_lestage

        calepinage = self.get_object()  # borné société par get_queryset
        demande = str(request.query_params.get('module') or '').strip()
        if demande:
            try:
                produit_module_id = int(demande)
            except (TypeError, ValueError):
                # L'erreur NOMME le champ fautif — jamais un refus générique.
                return Response(
                    {'module': "« module » attend l'identifiant numérique "
                               f"d'un produit (reçu : « {demande} »)."},
                    status=status.HTTP_400_BAD_REQUEST)
        else:
            produit_module_id = self._module_pose(calepinage)
        return Response(masse_et_lestage(
            calepinage, produit_module_id=produit_module_id))

    @staticmethod
    def _module_pose(calepinage):
        """L'identifiant du produit MODULE posé, d'après le devis lié.

        ``equipements_du_calepinage`` (CAL243) rend déjà la famille
        ``panneau`` du devis : la relire ici évite une deuxième règle de
        choix du module, qui finirait par diverger de la première. Aucun
        devis lié, ou aucun panneau sur ses lignes ⇒ ``None`` : le service
        liste alors le poids comme manquant, il n'en suppose pas un.
        """
        if not getattr(calepinage, 'devis_id', None):
            return None
        from ..services.equipements import equipements_du_calepinage

        panneau = (equipements_du_calepinage(calepinage) or {}).get('panneau')
        return (panneau or {}).get('produit')

    # ── ACAL565 — le plan de lestage (toit plat lesté) ─────────────────────
    @extend_schema(responses={(200, MIME_PDF): OpenApiTypes.BINARY,
                              409: REPONSE_REFUS_ETAT})
    # headless: appelée via l'endpoint servi par sorties/ (CAL175)
    @action(detail=True, methods=['get'], url_path=r'plan-lestage\.pdf',
            url_name='plan-lestage-pdf',
            permission_classes=[PeutVoirCalepinage])
    def plan_lestage_pdf(self, request, pk=None):
        """ACAL565 — centre, rive, coin et le lest saisi de chaque module."""
        from ..services.plan_lestage import rendre_plan_lestage_pdf
        from ..services.planche import PlancheRefusee, nom_de_fichier

        calepinage = self.get_object()  # borné société par get_queryset
        porte_execution(calepinage, 'plan_lestage')
        try:
            octets = rendre_plan_lestage_pdf(calepinage,
                                             company=calepinage.company)
        except PlancheRefusee as refus:
            return Response({refus.champ or 'roof_layout': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        return reponse_de_fichier(
            octets, mime=MIME_PDF,
            nom_fichier=nom_de_fichier(calepinage, 'plan-lestage.pdf'))


def _motif_plan_lestage(calepinage):
    """ACAL565 — ``None`` si le plan de lestage se rend, sinon son motif."""
    from ..services.plan_lestage import motif_plan_lestage

    return motif_plan_lestage(calepinage)


def _motif_note(calepinage):
    """ACAL214 — ``None`` si la note se rend (lecture STRICTE du résultat servi).

    Déclarée en FIN de fichier pour ne déplacer aucun ``@action`` (la liste
    figée ``scripts/calepinage_actions_allow.txt`` est ancrée sur les lignes).
    """
    from ..services.note_calcul import motif_note_indisponible

    return motif_note_indisponible(calepinage)


def en_tete_de_telechargement(nom_fichier):
    """ACAL234 — LA valeur ``Content-Disposition`` d'un téléchargement du module.

    RFC 6266 par ``django.utils.http.content_disposition_header`` : un nom
    ASCII sort ``attachment; filename="…"`` (identique à avant), un nom portant
    de l'arabe ou des accents sort ``attachment; filename*=utf-8''…`` — jamais
    un mot encodé RFC 2047 (``=?utf-8?b?…?=``) qui remplaçait l'en-tête ENTIER
    et faisait perdre au fichier son nom et son extension. Déclarée en FIN de
    fichier : aucun ``@action`` ne se décale. UNE fonction pour toutes les
    pièces (``reponse_de_fichier``, ``export-projet.json``, ``export-csv``).
    """
    from django.utils.http import content_disposition_header

    return content_disposition_header(True, nom_fichier)


def inventaire_des_sorties(calepinage):
    """CAL175 — l'inventaire des sorties (corps : ``_inventaire_des_sorties``).

    Lot 69 (mémoire de l'onglet Fixation) : la note de calcul et l'indicateur
    DXF lisent la MÊME publication ``GET resultat/`` ; le cadre la calcule une
    seule fois pour toute la liste, puis la relâche. Défini en fin de module :
    les lignes des ``@action`` (``scripts/calepinage_actions_allow.txt``) ne
    bougent pas.
    """
    from ..services.publication_unique import une_publication_par_lecture

    with une_publication_par_lecture():
        return _inventaire_des_sorties(calepinage)


#: Les codes de l'inventaire dont le téléchargement passe par :func:`porte_execution`.
CODES_SOUS_PORTE = frozenset({
    'plan_pose_pdf', 'dxf', 'tableur_xlsx', 'tableur_csv', 'pack_technique', 'plan_lestage_pdf'})


def _selon_la_porte(calepinage, sorties):
    """Lot 90 (A17) — une pièce que la porte d'exécution refuse (approbation ou feu vert) n'est pas « disponible » :
    même jugement que son téléchargement, et le motif servi est le texte du refus. Une pièce déjà indisponible
    garde sa cause. L'inventaire la disait prête et le bouton répondait 409."""
    if getattr(calepinage, 'company', None) is None:
        return sorties
    try:
        porte_execution(calepinage, 'plan_pose')
    except PieceNonPubliable as refus:
        motif = ' '.join(str(m) for messages in refus.detail.values() for m in messages)
        return [dict(s, disponible=False, motif_indisponible=motif)
                if s['disponible'] and s['code'] in CODES_SOUS_PORTE else s for s in sorties]
    return sorties


def nom_de_livrable(calepinage, quoi, extension='pdf'):
    """Lot 69 — ``<quoi>-<nom du calepinage>.<ext>`` (ex. ``plan-de-pose-villa-anfa.pdf``).

    Lettres, chiffres et tirets seulement ; un nom vide se replie sur
    l'identifiant du calepinage (``plan-de-pose-12.pdf``). Même en-tête RFC 6266
    que les autres pièces (``en_tete_de_telechargement``).
    """
    texte = (getattr(calepinage, 'titre', '') or '').strip().lower()
    assaini = ''.join(c if c.isalnum() else '-' for c in texte)
    while '--' in assaini:
        assaini = assaini.replace('--', '-')
    assaini = assaini.strip('-')[:60].strip('-')
    # D107-14 — l'instant de la pose : deux versions ne portent plus le même nom.
    from ..services.versions import suffixe_de_version

    return '%s-%s%s.%s' % (quoi, assaini or getattr(calepinage, 'pk', None) or 'sans-numero',
                           suffixe_de_version(calepinage), extension)


def _selon_la_surface(calepinage, sorties):
    """Une conception sans aucun pan de toit ne propose pas de « plan de toiture », et dit ses pièces en mots de
    terrain ; un dossier mixte (toit et sol) garde l'inventaire entier."""
    from ..services.mesures import sans_pan_de_toit

    if not sans_pan_de_toit(getattr(calepinage, 'roof_layout', None)):
        return sorties
    mots = {'plan_masse_pdf': 'Plan de masse (terrain dans sa parcelle)', 'image_3d': 'Rendu 3D du terrain'}
    return [dict(s, libelle=mots.get(s['code'], s['libelle'])) for s in sorties if s['code'] != 'plan_toiture_pdf']
