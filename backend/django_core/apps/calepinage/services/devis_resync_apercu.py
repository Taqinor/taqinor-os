"""ACAL1320 (D-ACAL-73 = corriger_dire, fondateur 26/11/2026) — AVANT « Resynchroniser le devis ».

Ce que la resynchronisation CHANGERA au devis lié, dit avant d'agir : la resynchronisation réelle
jouée puis annulée par ``ventes`` (``apps.ventes.services.apercu_de_resynchronisation``), sur les
MÊMES entrées que ``devis.resynchroniser_devis`` (``_avant_resynchro``, ``_devis_a_resynchroniser``,
``_designations_de`` : feu vert, variante, lecture seule, sélection de surfaces, désignations).
Son refus de statut est le même 409 (``_refus_de_resynchro``) : un devis accepté, refusé ou expiré
se révise, l'aperçu ne l'ouvre pas — sauf pour le Directeur qui a passé outre (en-tête, vague 2 du
03/12/2026) : l'aperçu se joue alors sans rien écrire ni tracer, la ligne au journal est celle de la
confirmation. Le verdict électrique ne refuse pas l'aperçu : il est jugé à la
confirmation, par ``sync-devis``, et son refus est annoncé dans ``refus_confirmation``.
Contrat : ``contract_samples/calepinage_apercu_resync.json``.
Lot 69 : sur un devis envoyé, l'aperçu annonce la version suivante (``version_creee``), il ne dit plus
« corrigé sur place ».
"""
from __future__ import annotations

import logging

__all__ = ['apercu_resynchronisation']

logger = logging.getLogger(__name__)

#: D-ACAL-106 — les montants d'une ligne retenus pour qui ne lit pas les devis.
CHAMPS_MONTANTS = ('prix_unitaire', 'total_ht', 'prix_unitaire_avant', 'prix_unitaire_apres',
                   'total_ht_avant', 'total_ht_apres')
#: P98-04 — ceux de l'étude : les économies, et le retour (il se déduit du prix). La production reste.
CHAMPS_ETUDE = ('economies_annuelles', 'payback_annees')


def _caviarder(reponse):
    """D-ACAL-106 (« aucun devis ni aucun prix ») — mêmes clés ; ni référence, ni montant, ni total.
    La désignation et la quantité restent : elles décrivent la pose. Revue du 26/11 (D-ACAL-165) —
    les avertissements qui portent un montant de vente passent sous leur forme sans montant."""
    from .devis import avertissements_sans_montant  # la porte de ventes (cliquet des imports croisés)

    def _sans_montants(ligne):
        return {cle: (None if cle in CHAMPS_MONTANTS else valeur) for cle, valeur in ligne.items()}

    def _etude_sans_montants(etude):
        return etude and dict(etude, **{moment: etude[moment] and {
            option: chiffres and {cle: (None if cle in CHAMPS_ETUDE else valeur) for cle, valeur in chiffres.items()}
            for option, chiffres in etude[moment].items()} for moment in ('avant', 'apres')})

    return dict(reponse, reference=None, totaux=None, devis_id=None, etude=_etude_sans_montants(reponse.get('etude')),
                avertissements=avertissements_sans_montant(reponse.get('avertissements')),
                **{cle: [_sans_montants(li) for li in reponse.get(cle) or ()]
                   for cle in ('ajouts', 'retraits', 'changements')})


def _refus_de_la_confirmation(calepinage, user):
    """Lot 69 — le refus que la confirmation opposerait, dit avant le clic : le verdict électrique bloquant
    (la même garde que ``sync-devis``, jouée à blanc : elle ne fait que lire le verdict). ``None`` s'il n'y en a pas."""
    from .devis import DevisRefuse, _garde_electrique

    try:
        _garde_electrique(calepinage, None, user, geste='resynchronisé')
    except DevisRefuse as refus:
        electrique = (refus.donnees or {}).get('electrique')
        if not electrique:
            return None
        return {'code': 'verdict_electrique_bloquant', 'detail': refus.donnees.get('detail') or str(refus),
                'bloquants': electrique.get('bloquants') or [],
                'derogation_possible': bool(electrique.get('derogation_possible'))}
    return None


def apercu_resynchronisation(calepinage, *, user=None, devis_id=None, surfaces_chiffrees=None,
                             lit_les_devis=True):
    """La forme du contrat ``calepinage_apercu_resync.json`` ; rien n'est écrit.

    Raises:
        DevisRefuse: les mêmes refus que « Resynchroniser le devis » (aucun devis lié, feu vert,
            lecture seule, statut du devis), hors verdict électrique.
    """
    from .devis import (
        _apercu_de_ventes, _avant_resynchro, _designations_de, _devis_a_resynchroniser, _refus_de_resynchro,
        _relier_en_memoire, _version_suivante, annonce_de_version, cree_une_version,
    )

    variante, layout = _avant_resynchro(calepinage, devis_id)
    devis, layout = _devis_a_resynchroniser(calepinage, variante, layout, surfaces_chiffrees)
    # Revue du 26/11 — l'aperçu montre ce que la resynchro CONFIRMÉE écrirait (``apercu_confirme``).
    # Un devis ENVOYÉ : jouée sur la version suivante que la confirmation créera (créée puis défaite ici), jamais
    # sur le devis envoyé, qui ne suit ni la longueur de liaison ni la règle des paires d'un brouillon.
    versionne = cree_une_version(calepinage, variante, devis)
    try:
        reponse, refus = _apercu_de_ventes(
            devis, layout, user, _designations_de(variante or calepinage, apercu_confirme=True),
            version_suivante=(lambda: _version_suivante(calepinage, variante, devis, user)) if versionne else None)
    finally:
        _relier_en_memoire(calepinage, variante, devis)  # la version suivante est défaite : le lien lu aussi
    if refus is not None:
        raise _refus_de_resynchro(calepinage, devis, refus) from refus
    # Lot 69 (D-ACAL-73) — un devis ENVOYÉ n'est plus corrigé sur place : la clé « corrigé après envoi »
    # (réservée au geste de ventes lui-même) cède la place à l'annonce de la version suivante, de la forme
    # de ``version_creee`` de la réponse de « Mettre à jour le devis » ; rien à changer ⇒ pas de version.
    reponse = {cle: valeur for cle, valeur in reponse.items() if cle != 'corrige_apres_envoi'}
    reponse['version_creee'] = (
        annonce_de_version(devis, (getattr(devis, 'version', None) or 1) + 1, lit_les_devis, 'la mise à jour')
        if not reponse.get('inchange') and versionne else None)
    # Lot 69 (version2-fin) — l'identifiant du devis lu : après une confirmation restée sans réponse,
    # l'écran relit l'aperçu et, si la version suivante existe, ouvre CE devis (référence + lien).
    reponse['devis_id'] = devis.pk
    try:
        reponse['refus_confirmation'] = _refus_de_la_confirmation(calepinage, user)
    except Exception:  # noqa: BLE001 — annonce seulement : son échec ne prive pas l'aperçu (le POST garde sa porte)
        logger.exception('apercu-resync : verdict électrique illisible, refus_confirmation à null (calepinage %s)',
                         getattr(calepinage, 'pk', None))
        reponse['refus_confirmation'] = None
    # P98-03 — l'autre refus de la confirmation : le devis et le calepinage ne portent pas le même article.
    articles = reponse.pop('articles_a_trancher', None)
    if articles and reponse['refus_confirmation'] is None:
        from .ecart_devis import refus_choix_article  # la porte de ventes (cliquet des imports croisés)

        reponse['refus_confirmation'] = refus_choix_article(articles)
    # J1 — une quantité tapée à la main contredit la pose : la confirmation refuse, l'aperçu le dit avant.
    compte = reponse.pop('refus_de_compte', None)
    reponse['refus_confirmation'] = reponse['refus_confirmation'] or compte
    if compte:  # L93F-7 — aucune version ne naîtra : ne pas l'annoncer à côté du refus
        reponse['version_creee'] = None
    return reponse if lit_les_devis else _caviarder(reponse)
