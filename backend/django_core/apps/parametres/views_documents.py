"""Vues « Modèles de documents » — D2/N60/N67/N26/N59.

Éditeur des portions de texte du devis premium (Paramètres → Modèles de
documents). Lecture pour tout rôle ; écriture réservée à Admin/Responsable
promu. ``company`` est résolue côté serveur (jamais lue du corps). À chaque
sauvegarde modifiée, ``version`` est incrémentée (N67) et chaque champ modifié
est journalisé (SettingsAuditLog).
"""
import copy
import re

from django.db import transaction
from django.db.models import F
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes,
)
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier,
)
from core.conflit_etat import ConflitEtat
from .models import SettingsAuditLog
from .models_documents import DEVIS_TEXT_KEYS, DocumentTemplates
from .serializers_documents import DocumentTemplatesSerializer
from .views_common import _audit_company, societe_exigee


# Libellé FR par champ pour l'audit (N55).
_DOC_AUDIT_FIELDS = {
    'validite_badge_p1': "Validité (badge page 1)",
    'validite_onepage': "Validité (format une page)",
    'cgv_titre': "Conditions générales — titre",
    'cgv_bullets': "Conditions générales — puces",
    'garantie_titre': "Garanties — titre",
    'garantie_detail': "Garanties — détail",
    'garantie_perf_label': "Garanties — libellé performance",
    'bpa_titre': "Bon pour accord — titre",
    'bpa_mention': "Bon pour accord — mention",
    'acceptance_stamp': "Tampon d'acceptation — libellé",
    # APDF23 — conditions générales C&I par mode : journalisées et versionnées
    # comme les autres textes (volontairement HORS ``DEVIS_TEXT_KEYS`` /
    # ``as_doc_texts`` : le rendu résidentiel reste octet-identique).
    'cgv_par_mode': "Conditions générales par mode (C&I)",
}


def _templates(request):
    """DocumentTemplates de la société de l'utilisateur (get-or-create)."""
    return DocumentTemplates.get(company=societe_exigee(request))


#: Mots entre accolades que le PDF sait remplir, champ par champ.
_MOTS_DU_CHAMP = {
    'validite_badge_p1': ('validite',), 'validite_onepage': ('validite',),
    'cgv_bullets': ('acompte', 'materiel', 'solde', 'tva_note',
                    'validite_offre'),
    'cgv_par_mode': ('echeancier', 'retenue', 'tva_note'),
    'acceptance_stamp': ('date', 'nom'),
}


def _textes(valeur):
    if isinstance(valeur, dict):
        return [t for v in valeur.values() for t in _textes(v)]
    if isinstance(valeur, list):
        return [t for v in valeur for t in _textes(v)]
    return [str(valeur or '')]


def _refuser_accolades(avant, apres):
    """409 sur une accolade que le PDF ne remplit pas : elle partirait telle
    quelle chez le client. Un texte déjà enregistré ne bloque rien."""
    for champ, valeur in apres.items():
        anciens = _textes(avant.get(champ))
        mots = _MOTS_DU_CHAMP.get(champ, ())
        for texte in _textes(valeur):
            reste = re.sub('|'.join('{%s}' % m for m in mots) or r'(?!)',
                           '', texte)
            if texte in anciens or not set('{}') & set(reste):
                continue
            message = (
                f'{_DOC_AUDIT_FIELDS[champ]} : « {texte} » contient une '
                'accolade que le PDF imprimerait telle quelle. Mots '
                'possibles : '
                f"{' '.join('{%s}' % m for m in mots) or 'aucun'}.")
            raise ConflitEtat({champ: [message], 'detail': message})


@extend_schema(responses=DocumentTemplatesSerializer)
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier])
def get_document_templates(request):
    obj = _templates(request)
    return Response(DocumentTemplatesSerializer(obj).data)


@extend_schema(request=DocumentTemplatesSerializer,
               responses=DocumentTemplatesSerializer)
@api_view(['PUT', 'PATCH'])
@parser_classes([JSONParser])  # ENF8 (D2) — aucun upload
# ASEC31 — écriture des réglages société : palier ET droit
# `parametres_modifier` (D-ASEC-4/5 : Admin RH, Technicien responsable
# n'y touchent plus).
@permission_classes([IsAdminOrResponsableTier,
                     HasPermissionOrLegacy('parametres_modifier')])
@transaction.atomic
def update_document_templates(request):
    obj = _templates(request)
    partial = request.method == 'PATCH'
    before = {f: copy.deepcopy(getattr(obj, f, None))
              for f in set(DEVIS_TEXT_KEYS) | set(_DOC_AUDIT_FIELDS)}
    serializer = DocumentTemplatesSerializer(
        obj, data=request.data, partial=partial,
        context={'request': request},
    )
    serializer.is_valid(raise_exception=True)
    _refuser_accolades(before, serializer.validated_data)
    updated = serializer.save()

    # Détecte un vrai changement (un seul champ suffit) → version + audit.
    changed = False
    company = _audit_company(request)
    for field, label in _DOC_AUDIT_FIELDS.items():
        old = before.get(field)
        new = getattr(updated, field, None)
        if old == new:
            continue
        changed = True
        SettingsAuditLog.log_change(
            company=company, user=request.user, section='documents',
            field=field, field_label=label, old=old, new=new,
        )
    if changed:
        # N67 — versionnement : nouvelle révision des textes.
        # AUD829 — F() atomic increment: a bare read-decide-write here
        # loses an update under two concurrent PUT/PATCH (lost-update
        # anomaly on the version counter itself).
        DocumentTemplates.objects.filter(pk=updated.pk).update(
            version=F('version') + 1)
        updated.refresh_from_db(fields=['version'])

    return Response(DocumentTemplatesSerializer(updated).data)
