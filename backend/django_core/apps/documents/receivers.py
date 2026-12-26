"""Récepteurs d'événements du dossier contractuel (conception § 5).

Câblé au démarrage par ``DocumentsConfig.ready``. Aucun import d'une autre
app métier au chargement : le chantier d'un devis est lu par
``apps.installations.selectors`` au moment de l'événement.

- ``devis_accepted`` → APRÈS le commit de l'acceptation
  (``transaction.on_commit``), les cinq brouillons du chantier du devis sont
  préparés. Jamais dans la transaction de signature, jamais bloquant : une
  erreur est journalisée et n'annule rien (une vraie signature ne tombe
  jamais pour un contrat).
- ``echeancier_vente_modifie`` → après le commit aussi, le dossier est repris :
  un acte émis qui ne porte plus l'échéancier redevient un brouillon, sans
  attendre une lecture du dossier (D-ACTR-1).
- ``devis_modifie_apres_acceptation`` (passe-outre du Directeur) → le même
  geste : un acte émis à l'ancien prix redevient un brouillon, son lien client
  ne vaut plus ; un acte signé ne bouge pas.
- ``devis_acceptation_annulee`` et ``chantier_annule`` → les actes non signés
  passent « annulé » (best-effort, point de sauvegarde) ; une ré-acceptation
  les rétablit (``preparer_dossier``).
- ``paiement_rejete``, ``facture_annulee``, ``avoir_annule`` et
  ``reste_du_facture_augmente`` (saisie de paiement annulée, paiement
  réaffecté ou supprimé, abandon repris, facture remise en brouillon, note de
  débit) → après le commit, le quitus émis d'une vente qui n'est plus soldée redevient
  un brouillon.
"""
import logging

from django.db import transaction
from django.dispatch import receiver

from core.events import (
    abonne_best_effort, avoir_annule, chantier_annule,
    devis_acceptation_annulee, devis_accepted,
    devis_modifie_apres_acceptation, echeancier_vente_modifie,
    facture_annulee, paiement_rejete, reste_du_facture_augmente,
)

logger = logging.getLogger(__name__)

MOTIF_DESACCEPTATION = "Acceptation du devis annulée"
MOTIF_CHANTIER_ANNULE = 'Chantier annulé'


def _chantier_du_devis(devis):
    from apps.installations.selectors import installation_for_devis
    company = getattr(devis, 'company', None)
    if company is None or getattr(devis, 'pk', None) is None:
        return None
    return installation_for_devis(devis, company=company)


def preparer_dossier_du_devis(devis, user=None):
    """Prépare le dossier du chantier de ``devis`` (s'il existe). Ne lève
    jamais : une erreur est journalisée."""
    try:
        chantier = _chantier_du_devis(devis)
        if chantier is None or chantier.annule:
            return None
        from .contrats.services import preparer_dossier
        return preparer_dossier(chantier, user)
    except Exception:  # noqa: BLE001 — jamais bloquant pour la vente
        logger.exception('contrats : préparation du dossier impossible '
                         '(devis %s)', getattr(devis, 'pk', None))
        return None


def _devis_de_la_facture(facture):
    """Les devis que ``facture`` facture : le sien, celui de son bon de
    commande, ceux d'une facture consolidée. Sans doublon."""
    if facture is None:
        return []
    lies = [facture.devis, getattr(facture.bon_commande, 'devis', None)]
    lies += [s.devis for s in facture.sources.select_related('devis')]
    return list({d.pk: d for d in lies if d is not None}.values())


def rouvrir_quitus_du_devis(devis):
    """Relit le quitus du chantier de la vente de ``devis``. La facture peut
    citer une version remplacée et le chantier suivre la dernière : toute la
    chaîne est lue. Ne lève jamais : une erreur est journalisée."""
    try:
        from apps.ventes.vente_facturation import chaine_vente

        from .contrats.services import rouvrir_quitus_non_solde
        for version in chaine_vente(devis):
            chantier = _chantier_du_devis(version)
            if chantier is not None:
                rouvrir_quitus_non_solde(chantier)
    except Exception:  # noqa: BLE001 — jamais bloquant pour la vente
        logger.exception('contrats : relecture du quitus impossible '
                         '(devis %s)', getattr(devis, 'pk', None))


def _relire_quitus_apres_commit(*factures):
    """Les devis se lisent tout de suite (un avoir supprimé n'existe plus
    après), le solde après le commit."""
    lies = {d.pk: d for f in factures for d in _devis_de_la_facture(f)}
    if lies:
        transaction.on_commit(
            lambda: [rouvrir_quitus_du_devis(d) for d in lies.values()])


@receiver(devis_accepted,
          dispatch_uid='documents_preparer_dossier_on_devis_accepted')
def _preparer_dossier_on_devis_accepted(sender, devis, user=None, **kwargs):
    """Après le commit de l'acceptation : le chantier existe (créé par
    ``installations`` dans la même transaction), ses actes sont préparés."""
    try:
        transaction.on_commit(
            lambda: preparer_dossier_du_devis(devis, user))
    except Exception:  # noqa: BLE001 — jamais bloquant pour la vente
        logger.exception('contrats : préparation différée impossible '
                         '(devis %s)', getattr(devis, 'pk', None))


@receiver(echeancier_vente_modifie,
          dispatch_uid='documents_rouvrir_actes_on_echeancier_vente_modifie')
@abonne_best_effort
def _rouvrir_actes_on_echeancier_vente_modifie(sender, devis, user=None,
                                               **kwargs):
    transaction.on_commit(lambda: preparer_dossier_du_devis(devis, user))


@receiver(
    devis_modifie_apres_acceptation,
    dispatch_uid='documents_rouvrir_actes_on_devis_modifie_apres_acceptation')
@abonne_best_effort
def _rouvrir_actes_on_devis_modifie_apres_acceptation(sender, devis, user=None,
                                                      **kwargs):
    transaction.on_commit(lambda: preparer_dossier_du_devis(devis, user))


@receiver(devis_acceptation_annulee,
          dispatch_uid='documents_annuler_dossier_on_acceptation_annulee')
@abonne_best_effort
def _annuler_dossier_on_acceptation_annulee(sender, devis, user=None,
                                            **kwargs):
    chantier = _chantier_du_devis(devis)
    if chantier is None:
        return
    from .contrats.services import annuler_dossier
    annuler_dossier(chantier, MOTIF_DESACCEPTATION)


@receiver(chantier_annule, dispatch_uid='documents_annuler_dossier_on_chantier_annule')
@abonne_best_effort
def _annuler_dossier_on_chantier_annule(sender, installation, user=None,
                                        **kwargs):
    if installation is None:
        return
    from .contrats.services import annuler_dossier
    annuler_dossier(installation, getattr(installation, 'motif_annulation', '')
                    or MOTIF_CHANTIER_ANNULE)


@receiver(paiement_rejete,
          dispatch_uid='documents_rouvrir_quitus_on_paiement_rejete')
@abonne_best_effort
def _rouvrir_quitus_on_paiement_rejete(sender, paiement, facture=None,
                                       **kwargs):
    """Une avance rejetée n'a pas de facture : celles qu'elle servait sont ses
    affectations."""
    factures = [facture] if facture is not None else [
        a.facture for a in paiement.affectations.select_related('facture')]
    _relire_quitus_apres_commit(*factures)


@receiver(facture_annulee,
          dispatch_uid='documents_rouvrir_quitus_on_facture_annulee')
@abonne_best_effort
def _rouvrir_quitus_on_facture_annulee(sender, instance, **kwargs):
    _relire_quitus_apres_commit(instance)


@receiver(avoir_annule,
          dispatch_uid='documents_rouvrir_quitus_on_avoir_annule')
@abonne_best_effort
def _rouvrir_quitus_on_avoir_annule(sender, instance, **kwargs):
    _relire_quitus_apres_commit(instance.facture)


@receiver(reste_du_facture_augmente,
          dispatch_uid='documents_rouvrir_quitus_on_reste_du_facture_augmente')
@abonne_best_effort
def _rouvrir_quitus_on_reste_du_facture_augmente(sender, facture, **kwargs):
    _relire_quitus_apres_commit(facture)
