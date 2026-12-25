"""CAL207 / ACAL42 — le verrou du calepinage = le prédicat VENTES, rien de plus.

UNE SEULE RÈGLE, CELLE DE VENTES (ACAL42, C-ACAL-096)
-----------------------------------------------------
Le calepinage est en lecture seule EXACTEMENT quand son devis lié refuse le
geste ``CALEPINAGE`` : ``apps.ventes.selectors.devis_modifiabilite(devis,
geste='CALEPINAGE')['modifiable']`` est faux (table ``GESTES`` de
``ventes/domain/modifiabilite.py`` — brouillon et envoyé se corrigent,
D-QJR5-5 ; accepté, refusé, expiré ou remplacé se RÉVISENT). Aucune règle
recopiée ici, aucun déverrouillage : l'ancien « Déverrouiller /
Reverrouiller » (CALX27) et le récepteur ``devis_sent`` sont SUPPRIMÉS — le
seul geste qui rouvre une conception figée est « Réviser (v2) » côté devis.

Un calepinage SANS devis lié n'est jamais verrouillé. Le statut du devis
n'est jamais écrit (règle #4).

LA RESTAURATION DE VERSION (CAL20) HÉRITE DU MÊME REFUS
-------------------------------------------------------
``services.versions.restaurer_version`` appelle ``services.layout.
enregistrer_layout`` — LE chemin d'écriture unique du document de
conception. Le refus posé ICI protège donc les DEUX gestes.
"""
from __future__ import annotations

from rest_framework.exceptions import APIException

__all__ = [
    'VerrouilleRefuse', 'GESTE_CALEPINAGE',
    'est_verrouille', 'verifier_ecriture_autorisee', 'apres_envoi', 'devis_garde_le_resultat',
    'passe_outre_en_cours',
]

#: Le geste ventes que le calepinage interroge (``GESTES`` de ventes).
GESTE_CALEPINAGE = 'CALEPINAGE'


class VerrouilleRefuse(APIException):
    """409 — le calepinage est en lecture seule (devis lié figé).

    ``APIException`` (et pas un simple ``ValueError``) : l'enveloppe d'erreur
    globale (``core.exceptions``) et le handler DRF natif respectent
    ``status_code`` de N'IMPORTE quelle sous-classe — 409 sort donc SANS
    toucher un seul ``except`` de vue.
    """

    status_code = 409
    default_code = 'calepinage_verrouille'

    def __init__(self, message, *, champ='calepinage', marques=None):
        corps = {champ: [message]}
        if marques and 'passe_outre' in marques:
            # Passe-outre du directeur (vague 2) — pour le seul Directeur, le
            # refus porte aussi sa phrase en ``detail`` (relue dans le
            # dialogue commun) et la marque ; inchangé pour tout autre compte.
            corps.update({'detail': message, **marques})
        super().__init__(corps)


def _devis_lie(calepinage):
    return getattr(calepinage, 'devis', None)


def _verdict_verrou(calepinage, devis=None):
    """Le verdict ventes du geste ``CALEPINAGE`` sur le devis lié (ACON6 :
    ou ``devis``, celui que porte une variante), ``None`` sans devis."""
    devis = devis if devis is not None else _devis_lie(calepinage)
    if devis is None:
        return None
    from apps.ventes.selectors import devis_modifiabilite

    return devis_modifiabilite(devis, geste=GESTE_CALEPINAGE)


def est_verrouille(calepinage, *, devis=None):
    """``True`` si le calepinage est en lecture seule : devis lié présent ET
    ``not devis_modifiabilite(devis, geste='CALEPINAGE')['modifiable']``
    (ACON80 : ``devis`` = celui que porte une variante)."""
    verdict = _verdict_verrou(calepinage, devis)
    return verdict is not None and not verdict.get('modifiable', True)


def verifier_ecriture_autorisee(calepinage, champ='roof_layout', *,
                                devis=None):
    """Refuse (409, clé ``roof_layout``) toute écriture de conception quand le
    calepinage est verrouillé (ACAL43 : ``champ`` nomme l'écriture refusée),
    avec le MOTIF de ventes mot pour mot (ex.
    « Devis accepté : révisez-le ») — no-op sinon.

    ACAL118 — un calepinage ARCHIVÉ refuse TOUTE écriture (409, clé
    ``calepinage`` : « Calepinage archivé : restaurez-le … ») ; restaurer
    est le seul geste qui le rouvre. ACAL373 — un devis lié
    multi-villa refuse aussi (409, la raison de ``design-context`` mot pour
    mot) : « modifiable » à l'écran ⇔ cette porte passe."""
    from .archivage import MESSAGE_ARCHIVE, est_archive

    if est_archive(calepinage):
        raise VerrouilleRefuse(MESSAGE_ARCHIVE, champ='calepinage')
    verdict = _verdict_verrou(calepinage, devis)
    if verdict is not None and not verdict.get('modifiable', True):
        # Passe-outre du directeur (vague 2, 03/12/2026) — le gel PAR STATUT
        # d'un devis lié ACTIF accepté, refusé ou expiré (ou agricole envoyé,
        # D-AGR-16) est la règle de l'équipe : le Directeur le franchit
        # (en-tête, vue qui suit la trace) — jamais un devis remplacé,
        # archivé ou multi-villa (``ventes.domain.modifiabilite.passe_outre_conception``).
        from apps.ventes.selectors_calepinage import (
            marques_refus_conception, passe_outre_conception)

        lie = devis if devis is not None else _devis_lie(calepinage)
        if passe_outre_conception(lie):
            return
        raise VerrouilleRefuse(
            verdict.get('raison_non_modifiable')
            or 'Devis lié figé : révisez-le (nouvelle version).',
            champ=champ, marques=marques_refus_conception(lie))
    if verdict is not None:  # ACAL373 — multi-villa : la raison de l'écran
        from apps.ventes.selectors_calepinage import (
            raison_lecture_seule_conception)
        raison = raison_lecture_seule_conception(
            devis if devis is not None else _devis_lie(calepinage))
        if raison:
            raise VerrouilleRefuse(raison, champ=champ)


def passe_outre_en_cours(calepinage):
    """Lot 69 — ``True`` quand la requête en cours écrit ce calepinage FIGÉ par le passe-outre du directeur (la
    décision de :func:`verifier_ecriture_autorisee`, relue) ; faux hors requête, donc dans une tâche."""
    if not est_verrouille(calepinage):
        return False
    from apps.ventes.selectors_calepinage import passe_outre_conception

    return bool(passe_outre_conception(_devis_lie(calepinage)))


def devis_garde_le_resultat(porteur):
    """D-ACAL-316 (reprise) — ``True`` quand le résultat rangé reste servi : devis lié ENVOYÉ (le client a reçu ses
    chiffres), ou devis qui refuse la relance (:func:`est_verrouille` : accepté, refusé, expiré, remplacé ou
    archivé). ``porteur`` : le calepinage, ou une variante (son propre devis, sinon celui de son calepinage)."""
    devis = _devis_lie(porteur) or _devis_lie(getattr(porteur, 'calepinage', None))
    if devis is None:
        return False
    from apps.ventes.selectors_calepinage import STATUTS_DEVIS_RECU

    return (getattr(devis, 'statut', None) in STATUTS_DEVIS_RECU
            or est_verrouille(porteur, devis=devis))


def apres_envoi(calepinage):
    """ACAL43 — ``True`` quand le devis lié est ENVOYÉ (corrigeable, D-QJR5-5)
    : une saisie écrite alors se TRACE au journal (« corrigé après envoi »)."""
    devis = _devis_lie(calepinage)
    return devis is not None and getattr(devis, 'statut', None) == 'envoye'
