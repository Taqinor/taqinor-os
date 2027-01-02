"""Vues des modèles de message WhatsApp (Paramètres → Messages).

Domaine « Messages & relances ». Extrait de l'ancien ``views.py`` sans aucun
changement d'endpoint ni de comportement (lecture tout rôle, écriture
Administrateur + Responsable promu, mêmes défauts FR/Darija, même audit)."""
import re

from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes,
)
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAnyRole,
)
from .gabarits_schema import corps_messages_par_cle
from .requetes_strictes import (
    MessageTemplateEcritRequestSerializer, valider_corps,
)
from .models import (
    CLES_RELANCE,
    MESSAGE_TEMPLATE_DEFAULTS,
    MESSAGE_TEMPLATE_DEFAULTS_DARIJA,
    PLACEHOLDERS_RELANCE,
    MessageTemplate,
    SettingsAuditLog,
)


# APAR12 — variables FOURNIES PAR LE RENDU de chaque clé, EN PLUS de celles
# que porte son texte livré (``placeholders_autorises`` fait l'union). Avant,
# ce dict tenu à la main ÉTAIT la liste blanche : les 4 modèles livrés absents
# (rappel_rdv, livraison_*, relance_email_j10) refusaient leur PROPRE texte à
# l'enregistrement, et ``{lien_rdv}`` — rendu par
# ``ventes.utils.whatsapp.build_devis_whatsapp`` — était refusé sur les devis.
_VARIABLES_RENDU = {
    'devis_unique': ['{civilite}', '{nom}', '{reference}', '{lien}',
                     '{lien_rdv}', '{marque}'],
    'devis_multi_entete': ['{civilite}', '{nom}', '{n}', '{lien_rdv}',
                           '{marque}'],
    'devis_multi_ligne': ['{reference}', '{lien}', '{lien_rdv}'],
    # APAR50 — {marque} : raison sociale de la société émettrice.
    'facture': ['{civilite}', '{nom}', '{reference}', '{lien}', '{marque}'],
    'relance': ['{civilite}', '{nom}', '{reference}', '{lien}', '{marque}'],
    # XSAV4 — notifications client aux transitions du ticket SAV.
    'ticket_recu': ['{civilite}', '{nom}', '{reference}', '{lien}'],
    'ticket_planifie': ['{civilite}', '{nom}', '{reference}', '{lien}'],
    'ticket_resolu': ['{civilite}', '{nom}', '{reference}', '{lien}'],
    # MRY12 — les clés du moteur de relances partagent LA MÊME liste
    # autorisée (`PLACEHOLDERS_RELANCE`).
    **{cle: list(PLACEHOLDERS_RELANCE) for cle in CLES_RELANCE},
}

# Repère tout token de la forme {foo} dans un corps de message.
_PLACEHOLDER_RE = re.compile(r'\{[^{}]*\}')


def placeholders_autorises(cle):
    """APAR12 — liste blanche DÉRIVÉE de la source : variables fournies par
    le rendu de la clé ∪ variables du texte livré (FR + Darija). Ordre stable
    (rendu d'abord, puis première apparition dans les textes livrés)."""
    vus = list(_VARIABLES_RENDU.get(cle, []))
    for source in (MESSAGE_TEMPLATE_DEFAULTS,
                   MESSAGE_TEMPLATE_DEFAULTS_DARIJA):
        for tok in _PLACEHOLDER_RE.findall(source.get(cle, '') or ''):
            if tok not in vus:
                vus.append(tok)
    return vus


def _accolade_seule(text):
    """D-PP-47 — vrai s'il reste une accolade une fois les ``{mot}`` retirés."""
    reste = _PLACEHOLDER_RE.sub('', text or '')
    return '{' in reste or '}' in reste


def _unknown_placeholders(text, cle):
    """Tokens {…} présents dans ``text`` mais NON autorisés pour cette clé.

    L775 — un modèle ne peut référencer que les placeholders whitelistés
    (``placeholders_autorises``, APAR12). Renvoie la liste, dans l'ordre, des
    tokens inconnus (dédoublonnée) pour nommer le fautif dans l'erreur FR.
    """
    allowed = set(placeholders_autorises(cle))
    seen = []
    for tok in _PLACEHOLDER_RE.findall(text or ''):
        if tok not in allowed and tok not in seen:
            seen.append(tok)
    return seen


_MESSAGE_LIGNE = inline_serializer('MessageTemplateLigne', many=True, fields={
    'cle': serializers.CharField(),
    'label': serializers.CharField(),
    'corps_fr': serializers.CharField(),
    'corps_darija': serializers.CharField(),
    'default_fr': serializers.CharField(),
    'default_darija': serializers.CharField(),
    'placeholders': serializers.ListField(child=serializers.CharField()),
})
_MESSAGE_ECRIT = inline_serializer('MessageTemplateEcrit', {
    'cle': serializers.CharField(),
    'corps_fr': serializers.CharField(),
    'corps_darija': serializers.CharField(),
    'default_fr': serializers.CharField(required=False),
})


# 3e drainage api-fuzz — un texte n'a que les placeholders de SA clé (L775) ;
# ``reset: true`` ne lit aucun texte.
_CORPS_ECRIT = corps_messages_par_cle(
    [c for c, _ in MessageTemplate.Cle.choices], placeholders_autorises)


@extend_schema(methods=['GET'], responses=_MESSAGE_LIGNE)
# ENF11 — PUT seul : l'écriture identifie la ligne par ``cle`` (obligatoire).
# Un PATCH « partiel » annonçait au schéma un corps sans ``cle`` que le serveur
# refusait (400) ; l'écran n'a toujours utilisé que PUT.
@extend_schema(methods=['PUT'],
               request=MessageTemplateEcritRequestSerializer,
               extensions=_CORPS_ECRIT,
               responses=_MESSAGE_ECRIT)
@api_view(['GET', 'PUT'])
@parser_classes([JSONParser])  # ENF8 (D2) — aucun upload
@permission_classes([IsAnyRole])
def messages_endpoint(request):
    """GET : lecture (tout rôle). PUT : enregistrement (Administrateur +
    Responsable promu, jamais le palier limité)."""
    if request.method == 'GET':
        return _messages_list(request)
    # APAR5 — palier ET droit `parametres_modifier` (couple ASEC31) : le
    # texte envoyé au client n'est plus réécrit par un rôle non habilité.
    if not (IsAdminOrResponsableTier().has_permission(request, None)
            and HasPermissionOrLegacy('parametres_modifier')()
            .has_permission(request, None)):
        return Response(
            {'detail': "Droit « Modifier les paramètres » requis.",
             'code': 'droit_manquant'},
            status=status.HTTP_403_FORBIDDEN,
        )
    return _messages_save(request)


def _messages_list(request):
    """Tous les modèles de message (FR + Darija), défaut si non personnalisé."""
    company = request.user.company if request.user.company_id else None
    rows = {
        r.cle: r for r in MessageTemplate.objects.filter(company=company)
    } if company else {}
    out = []
    for cle, label in MessageTemplate.Cle.choices:
        row = rows.get(cle)
        default = MESSAGE_TEMPLATE_DEFAULTS.get(cle, '')
        out.append({
            'cle': cle,
            'label': label,
            'corps_fr': (row.corps_fr if row and row.corps_fr else default),
            'corps_darija': (row.corps_darija if row else ''),
            'default_fr': default,
            # MRY12 — défaut Darija validé, exposé à côté du défaut FR :
            # sans lui, l'écran Paramètres → Messages n'avait aucun moyen de
            # montrer le texte Darija validé en aperçu/défaut.
            'default_darija': MESSAGE_TEMPLATE_DEFAULTS_DARIJA.get(cle, ''),
            'placeholders': placeholders_autorises(cle),
        })
    return Response(out)


def _messages_save(request):
    """Enregistre un modèle de message pour la société (upsert par clé)."""
    company = request.user.company if request.user.company_id else None
    if company is None:
        return Response(
            {'detail': 'Société requise.'},
            status=status.HTTP_400_BAD_REQUEST,
        )
    # ENF11 — corps validé contre le schéma publié (clé connue, types stricts).
    cle = valider_corps(MessageTemplateEcritRequestSerializer, request)['cle']
    # L776 — réinitialisation au modèle par défaut : restaure corps_fr au défaut
    # et efface l'override Darija (le défaut FR sert alors aussi de repli Darija).
    if request.data.get('reset'):
        obj, _ = MessageTemplate.objects.get_or_create(company=company, cle=cle)
        before_fr, before_darija = obj.corps_fr, obj.corps_darija
        default = MESSAGE_TEMPLATE_DEFAULTS.get(cle, '')
        obj.corps_fr = default
        obj.corps_darija = ''
        obj.save()
        if obj.corps_fr != before_fr:
            SettingsAuditLog.log_change(
                company=company, user=request.user, section='messages',
                field=cle, field_label=f'Message {cle} (réinitialisé)',
                old=before_fr, new=obj.corps_fr,
            )
        if obj.corps_darija != before_darija:
            # APAR28 — le texte Darija EFFACÉ par la réinitialisation reste
            # lisible dans le journal (il n'était tracé nulle part).
            SettingsAuditLog.log_change(
                company=company, user=request.user, section='messages',
                field=cle, field_label=f'Message {cle} (Darija réinitialisé)',
                old=before_darija, new=obj.corps_darija,
            )
        return Response({
            'cle': obj.cle, 'corps_fr': obj.corps_fr,
            'corps_darija': obj.corps_darija,
            'default_fr': default,
        })
    # L775 — n'accepter que les placeholders whitelistés pour cette clé
    # (et D-PP-47 : aucune accolade seule).
    for champ, langue in (('corps_fr', 'FR'), ('corps_darija', 'Darija')):
        if champ not in request.data:
            continue
        if _accolade_seule(request.data.get(champ) or ''):
            phrase = (f'Accolade seule ou mal fermée dans le message {langue}. '
                      'Un mot remplacé s\'écrit entre deux accolades, par '
                      'exemple {reference}.')
            return Response({'detail': phrase, champ: [phrase]},
                            status=status.HTTP_400_BAD_REQUEST)
        inconnus = _unknown_placeholders(request.data.get(champ) or '', cle)
        if inconnus:
            autorises = ' '.join(placeholders_autorises(cle)) or 'aucun'
            return Response(
                {'detail': f'Placeholder non supporté dans le message {langue} : '
                           f'{", ".join(inconnus)}. '
                           f'Placeholders autorisés : {autorises}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
    obj, _ = MessageTemplate.objects.get_or_create(company=company, cle=cle)
    before_fr, before_darija = obj.corps_fr, obj.corps_darija
    if 'corps_fr' in request.data:
        obj.corps_fr = request.data.get('corps_fr') or ''
    if 'corps_darija' in request.data:
        obj.corps_darija = request.data.get('corps_darija') or ''
    obj.save()
    if obj.corps_fr != before_fr:
        SettingsAuditLog.log_change(
            company=company, user=request.user, section='messages',
            field=cle, field_label=f'Message {cle} (FR)',
            old=before_fr, new=obj.corps_fr,
        )
    if obj.corps_darija != before_darija:
        SettingsAuditLog.log_change(
            company=company, user=request.user, section='messages',
            field=cle, field_label=f'Message {cle} (Darija)',
            old=before_darija, new=obj.corps_darija,
        )
    return Response({
        'cle': obj.cle, 'corps_fr': obj.corps_fr,
        'corps_darija': obj.corps_darija,
    })
