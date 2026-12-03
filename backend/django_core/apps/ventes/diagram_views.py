"""FG252 — endpoints du brouillon de schéma unifilaire (SVG).

Deux entrées, toutes deux en LECTURE (aucun changement de statut de devis,
couche additive séparée du PDF premium et de `/proposal`, RULE #4) :

  POST /ventes/schema-unifilaire/                → SVG depuis des paramètres
       (panneaux/strings/onduleur/comptage/ONEE) fournis dans le corps.
  GET  /ventes/devis/<id>/schema-unifilaire/     → SVG déduit du devis (lignes
       + etude_params), scopé société.

Sortie : ``Content-Type: image/svg+xml`` (ou JSON via ?format=json renvoyant
les paramètres normalisés + le SVG, ou PDF via ?format=pdf), jamais de prix /
prix d'achat / marge.

PV40 — ``?format=pdf`` rend la MÊME planche en PDF, via le service de rendu
PARTAGÉ ``core.pdf.render_pdf`` (ARC11 : aucun appel direct à WeasyPrint dans
une app, le garde-fou ``scripts/check_platform.py`` l'arme). Ce n'est pas un
document client : c'est la pièce « schéma unifilaire » du dossier technique,
donc elle ne passe évidemment PAS par le moteur de devis premium ni par
``/proposal`` (règle #4) et ne touche aucun statut.

Fondateur 03/12/2026 — ``?destinataire=client`` (« give me and Meryem the
possibility to download the schema electric if someone does not find it so we
can send it directly ») : le schéma électrique que la PAGE du devis montre au
client (``schema_electrique_de_la_page`` ci-dessous : mêmes options, même
niveau de détail), dessiné en blocs comme elle, une planche par option, avec
l'en-tête de la société — un fichier à envoyer tel quel. Aucun montant ; ce
n'est pas un PDF de devis (``/proposal`` reste le seul chemin, règle #4).
"""
from drf_spectacular.utils import extend_schema
from . import openapi_shapes as SH
from .openapi_params import choix_requete, qstr
import logging
import re

from html import escape

from django.http import HttpResponse, Http404
from rest_framework.exceptions import NotFound
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes, renderer_classes)
from rest_framework.parsers import JSONParser
from rest_framework.renderers import BaseRenderer
from rest_framework.response import Response
from rest_framework.settings import api_settings

from authentication.permissions import IsAnyRole
from core.electrique.schema import FORMAT_A4_PAYSAGE
from .models import Devis, ShareLink
from .single_line_diagram import (
    build_single_line_svg,
    normalize_diagram_params,
    diagram_params_from_devis,
)


logger = logging.getLogger(__name__)


class PdfRenderer(BaseRenderer):
    """PV40 — rend ``?format=pdf`` NÉGOCIABLE côté DRF.

    Sans ce renderer, la négociation de contenu de DRF refuse un ``format``
    inconnu par un 404 AVANT même d'atteindre la vue : déclarer le format est
    donc la condition pour que ``?format=pdf`` existe. Les vues retournent une
    ``HttpResponse`` déjà construite, ce renderer n'est jamais appelé pour
    sérialiser — il ne fait que rendre le format déclarable.
    """

    media_type = 'application/pdf'
    format = 'pdf'
    charset = None
    render_style = 'binary'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        # ENF11 — une ERREUR (404 devis inconnu, 401/403…) arrive ici comme un
        # dict : la rendre « telle quelle » donnait les NOMS de clés en
        # ``application/pdf`` (``detailerror``). Les erreurs sortent en JSON,
        # avec leur vrai Content-Type — celui que le contrat déclare.
        if isinstance(data, (bytes, bytearray)):
            return data
        from rest_framework.renderers import JSONRenderer
        reponse = (renderer_context or {}).get('response')
        if reponse is not None:
            reponse['Content-Type'] = 'application/json'
        return JSONRenderer().render(data, 'application/json', renderer_context)


#: Les renderers PAR DÉFAUT du projet + le PDF — la négociation existante
#: (``?format=json``, Accept navigateur) reste identique.
_RENDERERS = list(api_settings.DEFAULT_RENDERER_CLASSES) + [PdfRenderer]

#: Marge de planche (mm) — le SVG occupe toute la surface utile restante.
_MARGE_MM = 8

_VIEWBOX_RE = re.compile(
    r'viewBox\s*=\s*"\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*"')
_WIDTH_RE = re.compile(r'\bwidth\s*=\s*"([\d.]+)"')


def _largeur_svg(svg):
    """Largeur déclarée par le schéma LUI-MÊME (viewBox, sinon ``width``)."""
    trouve = _VIEWBOX_RE.search(svg or "")
    if trouve:
        return float(trouve.group(1))
    trouve = _WIDTH_RE.search(svg or "")
    return float(trouve.group(1)) if trouve else 0.0


def _format_planche(svg):
    """Format ``@page`` déduit de la taille du schéma — A4 sinon A3, paysage.

    Le noyau (PV39) publie ses planches en pixels CSS à 96 ppp : une planche
    plus large que l'A4 paysage EST une planche A3. Le brouillon v1
    (980 px de large) tient donc en A4 paysage, et un schéma v2 basculé en A3
    par le noyau sort en A3 sans que cette vue ait à le savoir.
    """
    return ("A3 landscape"
            if _largeur_svg(svg) > FORMAT_A4_PAYSAGE[0] else "A4 landscape")


def _pdf_html(svg):
    """Enveloppe HTML minimale : une planche, un schéma, rien d'autre."""
    return (
        '<!DOCTYPE html><html><head><meta charset="utf-8">'
        '<title>Schéma unifilaire</title><style>'
        '@page { size: %s; margin: %dmm; }'
        'html, body { margin: 0; padding: 0; }'
        'svg { display: block; width: 100%%; height: auto; }'
        '</style></head><body>%s</body></html>'
        % (_format_planche(svg), _MARGE_MM, svg))


def _svg_response(svg):
    return HttpResponse(svg, content_type="image/svg+xml; charset=utf-8")


def _reponse_pdf(html, nom_fichier, disposition="inline"):
    """PDF d'un HTML via le service PARTAGÉ ``core.pdf`` (ARC11).

    Import FONCTION-LOCAL : WeasyPrint est une lib lourde, et c'est aussi le
    point d'ancrage que les tests remplacent (``mock.patch('core.pdf.render_pdf')``).
    """
    from core.pdf import render_pdf
    pdf = render_pdf(html=html)
    reponse = HttpResponse(pdf, content_type="application/pdf")
    reponse["Content-Disposition"] = (
        '%s; filename="%s"' % (disposition, nom_fichier))
    return reponse


def _pdf_response(svg, nom_fichier):
    """PDF de la planche (un schéma, rien d'autre) — voir :func:`_reponse_pdf`."""
    return _reponse_pdf(_pdf_html(svg), nom_fichier)


def _reference_fichier(devis):
    """La référence du devis, assainie pour un nom de fichier."""
    return re.sub(r'[^A-Za-z0-9_.-]+', '-', str(devis.reference or devis.pk))


# ─────────────────────────────────── le schéma « pour le client » (03/12/2026)
#: Surface du dessin sur la planche A4 paysage (px CSS à 96 ppp), sous l'en-tête.
_CLIENT_LARGEUR_PX = 1040
_CLIENT_HAUTEUR_MAX_PX = 540
#: Le nom de l'option, écrit seulement quand le fichier porte les deux.
_OPTIONS_CLIENT = {"sans_batterie": "Option sans batterie",
                   "avec_batterie": "Option avec batterie"}
#: La phrase d'introduction de la section « Schéma électrique » de la page.
_INTRO_CLIENT = ("Le schéma électrique de votre installation : vos panneaux en "
                 "chaînes, l’onduleur, la batterie si votre option en "
                 "comporte une, puis le raccordement au réseau.")
_STYLE_CLIENT = (
    '@page { size: A4 landscape; margin: 10mm; }'
    'html, body { margin: 0; padding: 0; color: #0c1335;'
    ' font-family: "DM Sans", Helvetica, Arial, sans-serif; }'
    '.planche { page-break-after: always; }'
    '.planche:last-child { page-break-after: auto; }'
    '.tete { display: table; width: 100%; padding-bottom: 3mm;'
    ' border-bottom: 0.3mm solid #dddee3; margin-bottom: 5mm; }'
    '.tete > div { display: table-cell; vertical-align: bottom; }'
    '.marque { text-align: right; font-size: 11pt; font-weight: 700; }'
    '.titre { font-size: 15pt; font-weight: 700; }'
    '.sous { font-size: 9pt; color: #4a5072; margin-top: 1mm; }'
    '.dessin { text-align: center; }'
    '.dessin svg { display: inline-block; }')


def schema_electrique_de_la_page(devis, link):
    """Le schéma électrique que la PAGE de ce devis montre au client, pour le
    lui envoyer en fichier : la même enveloppe que
    ``public_views._section_sld_publique`` (``schema_electrique_public`` au
    niveau du lien, options PUBLIÉES lues sur un ``data`` préparé comme la page
    le prépare), SANS la case « Schéma » du lien — ici c'est le vendeur qui
    choisit de l'envoyer. Sans lien (devis jamais envoyé) : le niveau d'un lien
    neuf (``ShareLink.niveau`` par défaut). ``None`` quand la page n'a de
    schéma pour aucune option. Lecture pure : rien n'est rangé, aucune visite.

    Vit ici, auprès de son seul appelant (``public_views.py`` est un fichier de
    plus de 2 000 lignes, qui ne grossit pas) ; ses dépendances de la page sont
    importées à l'appel."""
    from .electrical_service import schema_electrique_public
    from .public.noyau import _niveau_lien, _strip_confidential_deep
    from .public_views import _data_pour_taille_detail

    data, _resid = _data_pour_taille_detail(devis, link)
    niveau = (ShareLink._meta.get_field('niveau').default if link is None
              else _niveau_lien(link))
    schema = schema_electrique_public(
        devis, standard=niveau == ShareLink.NIVEAU_STANDARD, option_totals={
            'sans_batterie': data.get('totaux_sans'),
            'avec_batterie': data.get('totaux_avec')})
    return None if schema is None else _strip_confidential_deep(schema)


def _planches_du_client(devis):
    """``(planches, enveloppe)`` — ``[{option, svg}]`` : le dessin en blocs de
    chaque option que la page du client montre (l'enveloppe de
    ``schema_electrique_de_la_page``, au niveau du lien que le client tient :
    le lien non révoqué qui expire le plus tard, comme ``ShareLink.for_devis``
    — sans jamais en créer un). Lecture pure."""
    from core.electrique.schema_blocs_svg import rendre_schema_blocs_svg
    from core.electrique.schema_electrique import OPTIONS
    lien = (ShareLink.objects.filter(devis=devis, revoque_le__isnull=True)
            .order_by('-expires_at').first())
    try:
        enveloppe = schema_electrique_de_la_page(devis, lien)
    except Exception:  # noqa: BLE001 — comme la page (« Proposition indisponible ») : 404, jamais 500 (D-ENF22-BLE001)
        logger.warning(
            "Schéma électrique du client indisponible pour le devis %s",
            getattr(devis, "pk", None), exc_info=True)
        enveloppe = None
    enveloppe = enveloppe or {"options": {}}
    planches = []
    for cle in OPTIONS:
        svg = rendre_schema_blocs_svg(
            (enveloppe.get("options") or {}).get(cle), "fr",
            _CLIENT_LARGEUR_PX, _CLIENT_HAUTEUR_MAX_PX)
        if svg:
            planches.append({"option": cle, "svg": svg})
    return planches, enveloppe


def _pdf_client_html(devis, planches):
    """Une planche A4 paysage par option : l'en-tête de la société (LE logo
    des devis — décision du 24/11/2026 —, sinon son nom), la référence du
    devis, le client, l'option quand il y en a deux, puis le dessin."""
    from .utils.pdf import _company_context

    identite = _company_context(devis.company)
    marque = identite.get('logo_html') or escape(identite.get('entreprise_nom') or '')
    client = (getattr(getattr(devis, 'client', None), 'nom', '') or '').strip()
    pages = []
    for planche in planches:
        mentions = ["Devis %s" % (devis.reference or devis.pk)]
        if client:
            mentions.append(client)
        if len(planches) > 1:
            mentions.append(_OPTIONS_CLIENT.get(planche["option"], ""))
        pages.append(
            '<section class="planche"><div class="tete"><div>'
            '<div class="titre">Schéma électrique de l’installation</div>'
            '<div class="sous">%s</div><div class="sous">%s</div></div>'
            '<div class="marque">%s</div></div>'
            '<div class="dessin">%s</div></section>'
            % (escape(" · ".join(m for m in mentions if m)),
               escape(_INTRO_CLIENT), marque, planche["svg"]))
    return ('<!DOCTYPE html><html><head><meta charset="utf-8">'
            '<title>Schéma électrique</title><style>%s</style></head>'
            '<body>%s</body></html>' % (_STYLE_CLIENT, "".join(pages)))


def _schema_du_client(devis, format_demande):
    """``?destinataire=client`` — le schéma de la page du client : PDF à
    télécharger (une planche par option), ou la même enveloppe en JSON, ou le
    dessin de la première option en SVG. 404 quand la page n'en montre aucun."""
    planches, enveloppe = _planches_du_client(devis)
    if not planches:
        raise NotFound("Aucun schéma électrique à envoyer : la page du client "
                       "n'en montre pas pour ce devis.")
    if format_demande == 'pdf':
        return _reponse_pdf(
            _pdf_client_html(devis, planches),
            "schema-electrique-%s.pdf" % _reference_fichier(devis), "attachment")
    if format_demande == 'json':
        return Response({"params": diagram_params_from_devis(devis),
                         "svg": planches[0]["svg"],
                         "schema_electrique": enveloppe})
    return _svg_response(planches[0]["svg"])


@extend_schema(parameters=[qstr('format', enum=['json', 'pdf'])],
               request=SH.SchemaUnifilaireRequest,
               responses=SH.SCHEMA_UNIFILAIRE_RESPONSES)
@api_view(['POST'])
@permission_classes([IsAnyRole])
@renderer_classes(_RENDERERS)
@parser_classes([JSONParser])  # CI #997 (D2) : JSON seul, aucun fichier
def schema_unifilaire(request):
    """POST /ventes/schema-unifilaire/

    Génère un schéma unifilaire SVG à partir de paramètres bruts. Ne touche
    aucune donnée : pur rendu. ?format=json → ``{params, svg}`` ;
    ?format=pdf → la même planche en PDF (PV40).
    """
    # CI #997 — corps validé contre sa forme publiée (400 nommé : type JSON
    # faux, corps non objet) ; un formulaire reçoit 415 (D2).
    from core.parseurs import corps_valide
    corps_valide(request, SH.SchemaUnifilaireRequest)
    params = normalize_diagram_params(request.data or {})
    svg = build_single_line_svg(params)
    format_demande = choix_requete(request, 'format', ['json', 'pdf'])
    if format_demande == 'json':
        return Response({"params": params, "svg": svg})
    if format_demande == 'pdf':
        return _pdf_response(svg, "schema-unifilaire.pdf")
    return _svg_response(svg)


@extend_schema(parameters=[
    qstr('format', enum=['json', 'pdf']),
    qstr('destinataire', enum=['client'],
         desc="« client » : le schéma électrique que la page du devis montre "
              "au client (PDF à lui envoyer), au lieu de la planche interne.")],
               responses=SH.SCHEMA_UNIFILAIRE_DEVIS_RESPONSES)
@api_view(['GET'])
@permission_classes([IsAnyRole])
@renderer_classes(_RENDERERS)
def schema_unifilaire_devis(request, pk):
    """GET /ventes/devis/<id>/schema-unifilaire/

    Déduit les paramètres depuis le devis (lignes + etude_params) puis rend le
    SVG. Scopé société : un devis d'une autre société renvoie 404.
    ?format=json → ``{params, svg}`` ; ?format=pdf → la planche en PDF (PV40),
    nommée d'après la référence du devis. ?destinataire=client → le schéma de
    la page du client (:func:`_schema_du_client`).
    """
    user = request.user
    qs = Devis.objects.all()
    if getattr(user, 'company_id', None):
        # ADEV41 — même portée équipe que ``DevisViewSet``/ADEV21 : un devis
        # hors portée est introuvable (404), jamais servi.
        from core.scoping import scope_queryset
        qs = scope_queryset(qs.filter(company=user.company), user,
                            ['created_by'])
    elif not user.is_superuser:
        qs = qs.none()
    # ADEV41 — portée équipe (mêmes ``owner_fields`` que ADEV21) : un devis
    # hors portée répond 404, comme sur ``DevisViewSet``.
    from core.scoping import scope_queryset
    qs = scope_queryset(qs, user, ['created_by'])
    try:
        devis = qs.prefetch_related('lignes').get(pk=pk)
    except Devis.DoesNotExist:
        raise Http404("Devis introuvable.")

    format_demande = choix_requete(request, 'format', ['json', 'pdf'])
    if choix_requete(request, 'destinataire', ['client']) == 'client':
        return _schema_du_client(devis, format_demande)
    params = diagram_params_from_devis(devis)
    svg = build_single_line_svg(params)
    if format_demande == 'json':
        # SCHEL-B3 (lot 6) — le schéma électrique, un document par option
        # (niveau « confiance »), la même enveloppe que la page client. Lecture
        # pure : l'autre option est conçue sans rien ranger sur le devis.
        from .electrical_service import schema_electrique_du_devis
        return Response({"params": params, "svg": svg,
                         "schema_electrique": schema_electrique_du_devis(devis)})
    if format_demande == 'pdf':
        return _pdf_response(
            svg, "schema-unifilaire-%s.pdf" % _reference_fichier(devis))
    return _svg_response(svg)
