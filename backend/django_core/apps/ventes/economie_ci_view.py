"""CIQ210 — Aperçu de l'économie C&I : POST /ventes/economie-ci/preview/.

Porte HTTP sur :func:`apps.ventes.economie_ci.assembler_economie_ci` — la
MÊME fonction que la lecture d'un devis (``GET devis/<pk>/economie-ci/``), le
PDF et /proposition (ces deux-là par ``economie_ci_publique``). Corps (contrat
``contract_samples/economie_ci.json``, ``corps_preview``) : ``sortie_etude_ci``
(réponse de l'aperçu C&I, contrat ``etude_ci_preview.json``), ``saisies``
(forme ``saisies_economie_ci``) et ``lignes`` [{produit, quantite, taux_tva,
totaux {ht, ttc}, optionnelle}].

AUCUNE ÉCRITURE (patron ``etude_ci_view.py`` : ``@api_view``, jamais une
action de ViewSet). Société = celle de l'appelant : un ``produit`` est lu DANS
la société (un identifiant étranger n'apporte rien). L'investissement est le
TOTAL CLIENT transmis (HT/TTC), jamais ``Produit.prix_achat``. Rend le bloc
INTERNE (avec ``vue_interne``) : écran interne seulement.
"""
from __future__ import annotations

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsAnyRole

#: Forme documentée (PACT7 — jamais un « object » vide) : les clés de
#: ``exemple`` du contrat ``contract_samples/economie_ci.json``.
EconomieCiResponse = inline_serializer('EconomieCiResponse', {
    cle: serializers.JSONField(allow_null=True, required=False)
    for cle in (
        'statut', 'motifs_omission', 'base', 'motif_base', 'tarif',
        'economie_annee1', 'facture_avant', 'facture_apres', 'revente',
        'flux_ht', 'flux_ttc', 'jalons', 'jalons_ttc', 'indicateurs',
        'remplacements', 'om', 'entretien', 'sensibilites', 'financement',
        'hypotheses', 'omissions', 'alertes_internes', 'vue_interne')
})


def refus_saisie(refus):
    """400 qui NOMME le champ refusé (``SaisieEconomieCiInvalide``)."""
    return Response({'detail': str(refus), 'champ': refus.champ},
                    status=status.HTTP_400_BAD_REQUEST)


def _nombre(valeur):
    from .economie_ci_options import fini
    return None if valeur is None or isinstance(valeur, bool) else fini(valeur)


def lignes_ecran(company, lignes, produits=None, remise_globale=0):
    """``(investissement {ht, ttc}, lignes)`` depuis les lignes de l'écran.

    Montants = totaux CLIENT transmis ; rôle onduleur / O&M lus sur le
    produit DE la société (jamais son prix d'achat). ``produits`` (AMOT99) :
    liste facultative qui reçoit les produits des lignes non optionnelles.
    ``remise_globale`` (% de l'en-tête du devis) : appliquée ICI, comme
    ``economie_ci.lignes_pour_economie_ci`` que lit le PDF — l'aperçu et le
    document partent du même prix net (lot 11)."""
    from apps.stock.selectors import get_produit_scoped

    from .economie_ci import _est_onduleur, _est_panneau

    taux = _nombre(remise_globale) or 0.0
    facteur = 1.0 - min(max(taux, 0.0), 100.0) / 100.0
    sorties = []
    ht_total = ttc_total = 0.0
    for ligne in lignes if isinstance(lignes, list) else []:
        if not isinstance(ligne, dict):
            continue
        totaux = ligne.get('totaux') if isinstance(ligne.get('totaux'),
                                                   dict) else {}
        ht, ttc = _nombre(totaux.get('ht')), _nombre(totaux.get('ttc'))
        ht = None if ht is None else round(ht * facteur, 2)
        ttc = None if ttc is None else round(ttc * facteur, 2)
        produit = None
        try:
            if ligne.get('produit') not in (None, ''):
                produit = get_produit_scoped(company, int(ligne['produit']))
        except (TypeError, ValueError):
            produit = None
        optionnelle = bool(ligne.get('optionnelle'))
        if not optionnelle:
            ht_total += ht or 0.0
            ttc_total += ttc or 0.0
            if produits is not None and produit is not None:
                produits.append(produit)
        sorties.append({
            'designation': ligne.get('designation')
            or (getattr(produit, 'nom', '') if produit else ''),
            'ht': ht, 'ttc': ttc, 'optionnelle': optionnelle,
            'quantite': _nombre(ligne.get('quantite')),  # CEC10 (alerte O&M)
            'onduleur': _est_onduleur(produit),
            'panneau': _est_panneau(produit, ligne.get('designation')),  # ADEV115
            'role_ci': (getattr(produit, 'role_ci', '') or None)
            if produit is not None else None,
        })
    investissement = {'ht': round(ht_total, 2), 'ttc': round(ttc_total, 2)} \
        if sorties else None
    return investissement, sorties


@extend_schema(
    summary="Aperçu de l'économie commercial / industriel (CIQ210, aucune "
            "écriture)",
    description=("Valorisation horaire au tarif du poste, base HT/TTC, flux "
                 "25 ans, revente, financement, vue interne — forme du "
                 "contrat economie_ci.json. Société = celle de l'appelant."),
    request=OpenApiTypes.OBJECT, responses={200: EconomieCiResponse},
)
@api_view(['POST'])
@permission_classes([IsAnyRole])
def economie_ci_preview(request):
    """POST /ventes/economie-ci/preview/ — calcule, n'écrit rien."""
    from .economie import EconomieInvalide
    from .economie_ci import (
        SaisieEconomieCiInvalide, assembler_economie_ci, reglages_au_niveau_du_devis, reglages_economie_ci)
    from .etude_ci_view import _devis_de_la_societe

    # CI #997 — corps non objet (``[null, null]``) : 400, plus un calcul
    # « omis » rendu 200 sur un corps hors schéma.
    if not isinstance(request.data, dict):
        from rest_framework.exceptions import ParseError
        raise ParseError('Corps JSON objet attendu.')
    corps = request.data
    company = getattr(request.user, 'company', None)
    sortie = corps.get('sortie_etude_ci')
    saisies = corps.get('saisies')
    produits = []
    investissement, lignes = lignes_ecran(
        company, corps.get('lignes'), produits,
        remise_globale=corps.get('remise_globale'))
    sortie = sortie if isinstance(sortie, dict) else {}
    mode = _mode(sortie)
    # AMOT99 — la courbe de garantie de la fiche module, comme le document.
    from .domain.etude_ci import courbe_degradation_des_produits
    reglages = dict(reglages_economie_ci(company),
                    degradation_module=courbe_degradation_des_produits(
                        produits))
    # ACAL1213 — un devis EXISTANT (``devis`` du corps, borné à la société et à
    # l'équipe) est chiffré sous SES règles, comme sa lecture et son PDF.
    devis = _devis_de_la_societe(company, corps.get('devis'), request.user)
    controle = True if devis is None else reglages_au_niveau_du_devis(reglages, devis)
    try:
        bloc = assembler_economie_ci(
            sortie, saisies=saisies if isinstance(saisies, dict) else {},
            investissement=investissement, lignes=lignes,
            mode_installation=mode, reglages=reglages,
            controle_lignes=controle)  # ADEV115 — comme le devis (ADEV81)
    except (SaisieEconomieCiInvalide, EconomieInvalide) as refus:  # CEC14
        return refus_saisie(refus)
    except (TypeError, ValueError, AttributeError, KeyError):  # CEC18
        # ``sortie_etude_ci`` vient du corps : une forme hors contrat
        # (``etude_ci_preview.json``) est un 400 nommé, jamais un 500 — et
        # journalisée, pour qu'un vrai bug serveur ne s'y cache jamais.
        import logging
        logging.getLogger(__name__).warning(
            "economie_ci_preview : sortie_etude_ci refusée (400)", exc_info=True)
        return Response({'detail': "sortie_etude_ci : forme hors du contrat "
                                   "etude_ci_preview.json.",
                         'champ': 'sortie_etude_ci'},
                        status=status.HTTP_400_BAD_REQUEST)
    # T4-X6-007 / ACAL1224 — ``indicateurs.retour_dixieme_ans`` (le retour imprimé au PDF)
    # est servi par ``assembler_economie_ci`` lui-même, en lecture comme en aperçu.
    return Response(bloc)


def _mode(sortie):
    entree = (sortie.get('entrees_resolues') or {}).get('mode')
    return entree.get('valeur') if isinstance(entree, dict) else entree
