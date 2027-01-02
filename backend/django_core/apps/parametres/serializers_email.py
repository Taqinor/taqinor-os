"""FG17 — sérialiseur des modèles d'e-mail éditables (``EmailTemplate``)."""
import re

from rest_framework import serializers

from core.conflit_etat import ConflitEtat
from .journal_lisible import NOMS_CHAMPS
from .gabarits_schema import motif_gabarit, promouvoir_texte_gabarit
from .requetes_strictes import TypageStrictParametres

from .models_email import (
    EMAIL_TEMPLATE_PLACEHOLDERS, EmailTemplate, erreur_de_rendu,
)


# Repère tout token de la forme {foo} dans un sujet/corps.
_PLACEHOLDER_RE = re.compile(r'\{[^{}]*\}')


def _unknown_placeholders(text, cle):
    """Tokens {…} présents dans ``text`` mais NON autorisés pour cette clé.

    Renvoie la liste, dans l'ordre et dédoublonnée, des tokens inconnus pour
    pouvoir nommer le fautif dans l'erreur FR.
    """
    allowed = set(EMAIL_TEMPLATE_PLACEHOLDERS.get(cle, []))
    seen = []
    for tok in _PLACEHOLDER_RE.findall(text or ''):
        if tok not in allowed and tok not in seen:
            seen.append(tok)
    return seen


# 3e drainage api-fuzz — le schéma dit quels placeholders un texte peut porter.
# La clé n'est pas toujours dans le corps (PATCH) : on publie les jetons
# COMMUNS à toutes les clés, donc un schéma au plus aussi large que le serveur.
_MOTIF_TEXTE = motif_gabarit(set.intersection(
    *(set(v) for v in EMAIL_TEMPLATE_PLACEHOLDERS.values())))


#: ASOC99 — sujets et corps traduits (colonnes NTI18N26, migration 0092).
CHAMPS_TRADUITS = ('sujet_en', 'sujet_ar', 'corps_en', 'corps_ar')
CHAMPS_TEXTE = ('sujet', 'corps', *CHAMPS_TRADUITS)


class EmailTemplateSerializer(TypageStrictParametres, serializers.ModelSerializer):
    class Meta:
        model = EmailTemplate
        # ASOC99 — les traductions NTI18N26 (anglais, arabe) sont servies et
        # éditables comme le français.
        fields = ['id', 'cle', 'sujet', 'corps', *CHAMPS_TRADUITS]
        # company posée côté serveur (TenantMixin) — jamais depuis le corps.

    def get_fields(self):
        # Motif des placeholders publié côté REQUÊTE seulement (gabarits_schema).
        fields = super().get_fields()
        for champ in CHAMPS_TEXTE:
            if champ in fields:
                promouvoir_texte_gabarit(fields[champ], _MOTIF_TEXTE)
        return fields

    def _check_placeholders(self, attrs):
        # La clé effective (création : du corps ; mise à jour : conservée).
        cle = attrs.get('cle') or getattr(self.instance, 'cle', None)
        if not cle:
            return
        for champ in CHAMPS_TEXTE:
            libelle = NOMS_CHAMPS[champ]
            if champ not in attrs:
                continue
            # APAR13 — validé par le RENDU réel : une accolade non appariée
            # (« Total 5 } », « Réf {abc ») est refusée sous le champ.
            erreur = erreur_de_rendu(attrs.get(champ) or '')
            if erreur:
                raise serializers.ValidationError({champ: erreur})
            inconnus = _unknown_placeholders(attrs.get(champ) or '', cle)
            if inconnus:
                autorises = ' '.join(
                    EMAIL_TEMPLATE_PLACEHOLDERS.get(cle, [])) or 'aucun'
                raise serializers.ValidationError({
                    champ: (
                        f'Mot entre accolades non reconnu ({libelle}) : '
                        f'{", ".join(inconnus)}. '
                        f'Mots possibles : {autorises}.'),
                })

    def validate(self, attrs):
        self._check_placeholders(attrs)
        # La clé d'un modèle existant ne se réaffecte pas (créer une autre ligne).
        if self.instance is not None:
            new_cle = attrs.get('cle')
            if new_cle and new_cle != self.instance.cle:
                # ENF11 — refus d'ÉTAT (clé déjà posée) : 409, pas 400.
                raise ConflitEtat(
                    "La clé d'un modèle d'e-mail ne peut pas changer — "
                    "créez-en un autre.")
        return attrs
