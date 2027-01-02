"""FG17 — vues des modèles d'e-mail éditables (Paramètres → E-mails).

Parité avec les modèles WhatsApp (``MessageTemplate``) mais côté e-mail : par
société et par clé, un SUJET + un CORPS éditables. Couche de RENDU uniquement —
aucun statut n'est touché.

  * Lecture (``list``, ``retrieve``, ``effective``) : tout rôle.
  * Écriture (``create``, ``update``, ``partial_update``, ``destroy``, ``bulk``) :
    Administrateur ou Responsable promu — jamais le palier limité.

``company`` est filtrée et forcée côté serveur (TenantMixin) — jamais lue du
corps de la requête. L'action e-mail de l'automation reste sur son sujet codé en
dur : le câblage est laissé à une autre lane (on ne fournit ici que le
modèle + l'API + l'aide ``EmailTemplate.get_template``).
"""
from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.parsers import JSONParser
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier,
)

from .models import SettingsAuditLog
from .models_email import (
    CLES_EMAIL_SUJET_SEUL,
    EMAIL_TEMPLATE_DEFAULTS,
    EMAIL_TEMPLATE_PLACEHOLDERS,
    EmailTemplate,
)
from .requetes_strictes import (
    EmailTemplatesBulkRequestSerializer, valider_corps,
)
from .serializers_email import CHAMPS_TEXTE, CHAMPS_TRADUITS, EmailTemplateSerializer
from .views_apercu_emails import ApercuEmailsMixin
from .views_common import SettingsAuditedMixin, societe_exigee

READ_ACTIONS = ['list', 'retrieve', 'effective']

_EMAILS_EFFECTIFS = inline_serializer('EmailTemplatesEffectifs', {
    'results': inline_serializer('EmailTemplateEffectif', {
        'cle': serializers.CharField(),
        'label': serializers.CharField(),
        'sujet': serializers.CharField(),
        'corps': serializers.CharField(),
        'sujet_defaut': serializers.CharField(),
        'corps_defaut': serializers.CharField(),
        # ASOC99 — traductions anglaise et arabe ('' : non traduit).
        'sujet_en': serializers.CharField(), 'sujet_ar': serializers.CharField(),
        'corps_en': serializers.CharField(), 'corps_ar': serializers.CharField(),
        'personnalise': serializers.BooleanField(),
        'corps_modifiable': serializers.BooleanField(),  # AMSG89
        'placeholders': serializers.ListField(child=serializers.CharField()),
    }, many=True),
})


def est_modifie(row, cle):
    """Vrai quand un texte que l'envoi lit diffère du texte d'origine : une
    ligne remise à l'origine, ou enregistrée sans changement, n'est pas
    « modifiée »."""
    if row is None:
        return False
    origine = EMAIL_TEMPLATE_DEFAULTS.get(cle, {})
    return any(
        (getattr(row, champ) or '').strip() not in ('', origine.get(champ, ''))
        for champ in CHAMPS_TEXTE
        if champ.startswith('sujet') or cle not in CLES_EMAIL_SUJET_SEUL)


def effective_email_templates(company):
    """Liste effective [{cle, label, sujet, corps, defaut_*, placeholders}].

    Part des défauts (``EMAIL_TEMPLATE_DEFAULTS``) puis applique la version
    personnalisée de la société quand elle existe. Renvoie TOUJOURS la liste
    complète et ordonnée — même quand rien n'est enregistré.
    """
    rows = {}
    if company is not None:
        rows = {
            r.cle: r for r in EmailTemplate.objects.filter(company=company)
        }
    out = []
    for cle, label in EmailTemplate.Cle.choices:
        row = rows.get(cle)
        default = EMAIL_TEMPLATE_DEFAULTS.get(cle, {'sujet': '', 'corps': ''})
        out.append({
            'cle': cle,
            'label': label,
            'sujet': (row.sujet if row and row.sujet else default['sujet']),
            'corps': (row.corps if row and row.corps else default['corps']),
            'sujet_defaut': default['sujet'],
            'corps_defaut': default['corps'],
            **{champ: (getattr(row, champ, '') or '') if row else ''
               for champ in CHAMPS_TRADUITS},  # ASOC99
            'personnalise': est_modifie(row, cle),
            # AMSG89 — l'envoi d'une clé « sujet seul » ignore le corps.
            'corps_modifiable': cle not in CLES_EMAIL_SUJET_SEUL,
            'placeholders': EMAIL_TEMPLATE_PLACEHOLDERS.get(cle, []),
        })
    return out


class EmailTemplateViewSet(ApercuEmailsMixin, SettingsAuditedMixin, TenantMixin,
                           viewsets.ModelViewSet):
    """Modèles d'e-mail éditables (FG17).

    Filtrée et company forcée côté serveur (TenantMixin). L'upsert par clé est
    exposé via ``effective`` (lecture fusionnée) et ``bulk`` (écriture en masse).
    """
    queryset = EmailTemplate.objects.all()
    serializer_class = EmailTemplateSerializer
    parser_classes = [JSONParser]  # ENF8 (D2) — aucun upload
    # APAR28 — CRUD direct journalisé (le ``bulk`` garde son propre audit).
    audit_section = 'emails'
    audit_libelle = "Modèle d'e-mail"

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [IsAdminOrResponsableTier()]
        # APAR5 — écriture des réglages société : palier ET droit
        # `parametres_modifier` (même couple qu'ASEC31) — Admin RH,
        # Technicien/Commercial responsable n'y écrivent plus.
        return [IsAdminOrResponsableTier(),
                HasPermissionOrLegacy('parametres_modifier')()]

    def perform_create(self, serializer):
        societe_exigee(self.request)
        super().perform_create(serializer)

    def _audit(self, field, label, old, new):
        company = self.request.user.company if (
            self.request.user.company_id) else None
        if old == new:
            return
        SettingsAuditLog.log_change(
            company=company, user=self.request.user, section='emails',
            field=field, field_label=label, old=old, new=new)

    @extend_schema(responses=_EMAILS_EFFECTIFS)
    @action(detail=False, methods=['get'], pagination_class=None)
    def effective(self, request):
        """Liste effective (défauts fusionnés avec les versions société)."""
        company = request.user.company if request.user.company_id else None
        return Response({'results': effective_email_templates(company)})

    def _remettre_a_l_origine(self, company, cle):
        """Vide les textes de la société : l'envoi reprend ceux de
        l'application. Chaque texte effacé reste lisible au journal."""
        obj = EmailTemplate.objects.filter(company=company, cle=cle).first()
        if obj is None:
            return
        origine = EMAIL_TEMPLATE_DEFAULTS.get(cle, {})
        avant = {champ: getattr(obj, champ) or '' for champ in CHAMPS_TEXTE}
        for champ in CHAMPS_TEXTE:
            setattr(obj, champ, '')
        obj.save()
        for champ, ancien in avant.items():
            texte = origine.get(champ, '')
            self._audit(
                f'{cle}.{champ}',
                f"Modèle d'e-mail « {cle} » : {champ} (remis au texte d'origine)",
                ancien or texte, texte)

    @extend_schema(request=EmailTemplatesBulkRequestSerializer,
                   responses=_EMAILS_EFFECTIFS)
    @action(detail=False, methods=['put'], pagination_class=None)
    @transaction.atomic
    def bulk(self, request):
        """Upsert en masse des modèles d'e-mail (sujet/corps), par clé.

        Corps : ``{"templates": [{"cle", "sujet", "corps"}, ...]}``. Seules les
        clés connues sont acceptées ; ``company`` est forcée côté serveur. Un
        placeholder non whitelisté pour la clé est rejeté. ``reset: true``
        remet le texte d'origine de la clé. Renvoie la liste effective à jour.
        """
        company = request.user.company if request.user.company_id else None
        if company is None:
            return Response(
                {'detail': 'Société requise.'},
                status=status.HTTP_400_BAD_REQUEST)
        valid = {c for c, _ in EmailTemplate.Cle.choices}
        # ENF11 — corps validé contre le schéma publié (clé connue, types stricts).
        valider_corps(EmailTemplatesBulkRequestSerializer, request)
        items = request.data.get('templates')
        for item in items:
            item = item or {}
            cle = item.get('cle')
            if cle not in valid:
                # Clé inconnue ignorée silencieusement (robuste à une clé retirée).
                continue
            if item.get('reset'):
                self._remettre_a_l_origine(company, cle)
                continue
            # Validation des placeholders avant écriture (mêmes règles que le
            # sérialiseur de création) — rejette toute la requête si fautif.
            ser = EmailTemplateSerializer(data={
                k: v for k, v in item.items() if k in ('cle', *CHAMPS_TEXTE)
            })
            ser.is_valid(raise_exception=True)
            obj, _ = EmailTemplate.objects.get_or_create(
                company=company, cle=cle)
            before = [getattr(obj, champ) or '' for champ in CHAMPS_TEXTE]
            if 'sujet' in item and item['sujet'] is not None:
                obj.sujet = str(item['sujet'])[:255]
            if 'corps' in item and item['corps'] is not None:
                obj.corps = str(item['corps'])
            for champ in CHAMPS_TRADUITS:  # ASOC99
                if item.get(champ) is not None:
                    valeur = str(item[champ])
                    setattr(obj, champ, valeur[:255] if champ.startswith(
                        'sujet') else valeur)
            obj.save()
            apres = [getattr(obj, champ) or '' for champ in CHAMPS_TEXTE]
            libelle = f"Modèle d'e-mail « {cle} »"
            self._audit(cle, libelle,
                        ' | '.join(before[:2]), ' | '.join(apres[:2]))
            # TP-07 — traductions : une ligne par texte changé.
            for champ, ancien, nouveau in zip(
                    CHAMPS_TRADUITS, before[2:], apres[2:]):
                self._audit(f'{cle}.{champ}', f'{libelle} : {champ}',
                            ancien, nouveau)
        return Response({'results': effective_email_templates(company)})
