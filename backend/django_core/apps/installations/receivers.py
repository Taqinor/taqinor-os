"""Récepteurs d'événements métier (M6) — app Installations.

Abonne ``installations`` à l'événement ``devis_accepted`` exposé par
``core.events`` pour, à l'acceptation d'un devis, créer AUTOMATIQUEMENT le
chantier correspondant — sans que ``ventes`` importe ``installations``. Câblé
au démarrage par ``InstallationsConfig.ready`` (même schéma que ``crm`` dans
``apps/crm/receivers.py``).

Le récepteur passe par la couche service (``services.create_installation_from_devis``)
qui est IDEMPOTENTE : si un chantier existe déjà pour ce devis, elle le renvoie
sans en créer un second. Ré-accepter un devis (ou ré-émettre l'événement) ne
duplique donc jamais le chantier. La création est company-scopée
(``devis.company``). Le signal est synchrone, comme les autres récepteurs.
"""
from django.db.models.signals import post_delete
from django.dispatch import receiver

from core.events import (
    abonne_best_effort, bon_commande_cree, devis_acceptation_annulee,
    devis_accepted, facture_annulee,
    reception_fournisseur_annulee, retour_fournisseur_valide, bon_commande_fournisseur_annule,
    reception_fournisseur_confirmee, facture_fournisseur_creee, record_restored, ticket_resolu,
)

from .models import Installation, PhotoChecklistMeta
from .services import (
    annuler_chantiers_desaccepte, create_installation_from_devis,
    extourner_gr_ir_reception,
    provisionner_gr_ir_reception, lettrer_gr_ir_facture,
    peupler_series_entrepot_reception,
    reduire_gr_ir_retour, replafonner_reservation_recue_pour_chantier,
    replafonner_reservation_retour, retourner_series_retour,
    reserver_stock_recu_pour_chantier, retourner_series_entrepot_reception,
)


@receiver(devis_accepted,
          dispatch_uid="installations_create_chantier_on_devis_accepted")
def _creer_chantier_on_devis_accepted(sender, devis, user, ancien_statut,
                                      **kwargs):
    """À l'acceptation d'un devis, crée son chantier UNE seule fois.

    Délègue à ``create_installation_from_devis`` qui garde l'anti-doublon
    (retourne le chantier existant le cas échéant) — donc ré-accepter ou
    ré-émettre l'événement ne crée jamais de second chantier. La société du
    chantier est celle du devis (jamais issue d'une entrée client).
    """
    from core.feature_flags import module_actif
    company = getattr(devis, 'company', None)
    # ASOC2 (D-ASOC-2 rien_creer) — Chantiers désinstallé : ni chantier ni réservation.
    if company is None or not module_actif(company, 'installations'):
        return
    inst, _created = create_installation_from_devis(devis, user, company)
    _ouvrir_dossier_8221_ci(devis, inst, user)


@receiver(devis_acceptation_annulee,
          dispatch_uid="installations_annuler_chantier_on_acceptation_annulee")
def _annuler_chantier_on_acceptation_annulee(sender, devis, user, **kwargs):
    """Décision fondateur (08/10/2026) — l'acceptation du devis est annulée
    (lead sorti de « Signé ») : le chantier qu'elle avait créé est annulé
    (drapeau + motif-marqueur, jamais supprimé), ses réservations libérées.
    Synchrone et SANS filet : on est dans la transaction de dés-acceptation,
    une erreur l'annule en bloc. Le dossier 82-21 encore « en constitution »
    reste en place : la ré-acceptation le réutilise (idempotent)."""
    company = getattr(devis, 'company', None)
    if company is None:
        return
    annuler_chantiers_desaccepte(devis, user, company)


def _ouvrir_dossier_8221_ci(devis, inst, user):
    """CIQ618 — un chantier C&I (``industriel``) ouvre SEUL son dossier 82-21
    (D-CIQ-18) par la façade ``ventes.services.ouvrir_dossier_8221``
    (idempotente : un seul dossier par affaire, révisions comprises), puis le
    chantier reçoit le miroir de son état (CIQ617). Résidentiel et agricole :
    rien. Aucun délai promis au client."""
    if (inst is None or inst.type_installation
            != Installation.TypeInstallation.INDUSTRIEL):
        return
    from apps.ventes.selectors import dossier_8221_resume
    from apps.ventes.services import ouvrir_dossier_8221

    from .services import refleter_dossier_8221

    dossier, _ = ouvrir_dossier_8221(devis, inst.pk, inst.regime_8221,
                                     user=user)
    if dossier is not None:
        refleter_dossier_8221(
            inst.pk, dossier_8221_resume(inst.company, dossier.devis_id),
            company=inst.company)


@receiver(reception_fournisseur_confirmee,
          dispatch_uid="installations_provisionner_gr_ir_on_reception")
@abonne_best_effort
def _provisionner_gr_ir_on_reception(sender, reception, company, user,
                                     **kwargs):
    """YPROC3 — à la confirmation d'une réception fournisseur, provisionne la
    dette latente GR/IR (idempotent, no-op sans BCF lié)."""
    provisionner_gr_ir_reception(
        reception=reception, company=company, user=user)


@receiver(reception_fournisseur_confirmee,
          dispatch_uid="installations_peupler_series_entrepot_on_reception")
@abonne_best_effort
def _peupler_series_entrepot_on_reception(sender, reception, company, user,
                                          **kwargs):
    """YSTCK7 — à la confirmation d'une réception fournisseur, peuple le
    registre entrepôt (SerieEntrepot) depuis les séries capturées à la ligne
    (idempotent, best-effort)."""
    peupler_series_entrepot_reception(
        reception=reception, company=company, user=user)


@receiver(reception_fournisseur_confirmee,
          dispatch_uid="installations_reserver_stock_chantier_on_reception")
@abonne_best_effort
def _reserver_stock_chantier_on_reception(sender, reception, company, user,
                                          **kwargs):
    """YPROC10 — à la confirmation d'une réception fournisseur dont le BCF
    porte un `chantier_origine`, réserve les quantités reçues pour ce
    chantier (idempotent, plafonné au manque recalculé, no-op sans lien)."""
    reserver_stock_recu_pour_chantier(reception=reception)


@receiver(reception_fournisseur_annulee,
          dispatch_uid="installations_extourner_gr_ir_on_reception_annulee")
@abonne_best_effort
def _extourner_gr_ir_on_reception_annulee(sender, reception, company,
                                          user=None, **kwargs):
    """ASTK57 — jumeau d'annulation de YPROC3 : extourne la provision GR/IR
    ouverte de la réception annulée (idempotent)."""
    extourner_gr_ir_reception(reception=reception, company=company)


@receiver(reception_fournisseur_annulee,
          dispatch_uid="installations_retourner_series_on_reception_annulee")
@abonne_best_effort
def _retourner_series_on_reception_annulee(sender, reception, company,
                                           user=None, **kwargs):
    """ASTK57 — jumeau d'annulation de YSTCK7 : les séries « en stock » de
    la réception annulée passent « retourné » (idempotent)."""
    retourner_series_entrepot_reception(
        reception=reception, company=company)


@receiver(reception_fournisseur_annulee,
          dispatch_uid="installations_replafonner_resa_on_reception_annulee")
@abonne_best_effort
def _replafonner_reservation_on_reception_annulee(sender, reception, company,
                                                  user=None, **kwargs):
    """ASTK57 — jumeau d'annulation de YPROC10 : la réservation du chantier
    d'origine ne dépasse plus le reçu net (idempotent)."""
    replafonner_reservation_recue_pour_chantier(
        reception=reception, company=company)


@receiver(retour_fournisseur_valide,
          dispatch_uid="installations_reduire_gr_ir_on_retour_valide")
@abonne_best_effort
def _reduire_gr_ir_on_retour_valide(sender, retour, company, user=None, **kwargs):
    """AAPV9 — la provision GR/IR ouverte du BCF baisse de la valeur
    retournée (idempotent, état persisté)."""
    reduire_gr_ir_retour(retour=retour, company=company)


@receiver(retour_fournisseur_valide,
          dispatch_uid="installations_replafonner_resa_on_retour_valide")
@abonne_best_effort
def _replafonner_reservation_on_retour_valide(sender, retour, company, user=None, **kwargs):
    """AAPV9 — la réservation du chantier d'origine ne dépasse plus le reçu
    net du BCF après le retour (idempotent)."""
    replafonner_reservation_retour(retour=retour, company=company)


@receiver(retour_fournisseur_valide,
          dispatch_uid="installations_retourner_series_on_retour_valide")
@abonne_best_effort
def _retourner_series_on_retour_valide(sender, retour, company, user=None, **kwargs):
    """AAPV65 — les séries citées par le retour passent « retourné »."""
    retourner_series_retour(retour=retour, company=company)


@receiver(bon_commande_cree,
          dispatch_uid="installations_rattacher_chantier_on_bon_commande_cree")
@abonne_best_effort
def _rattacher_chantier_on_bon_commande_cree(sender, instance, company,
                                             **kwargs):
    """CHT15 — à la création d'un bon de commande, rattache AUTOMATIQUEMENT
    le chantier né du même devis (``Installation.bon_commande`` existe déjà
    mais n'était jamais posé par ce chemin — la jointure devis↔BC↔chantier
    restait IMPLICITE, jamais matérialisée sur la ligne chantier).

    Idempotent (``bon_commande__isnull=True`` — un second envoi, ou un
    chantier déjà rattaché à la main, n'est jamais écrasé) et tenant-safe
    (``company`` posée côté serveur par l'émetteur, jamais du corps de
    requête). No-op si le BC n'a pas de devis (BC manuel hors échéancier).
    Best-effort : ne bloque jamais la création du BC."""
    devis_id = getattr(instance, 'devis_id', None)
    if devis_id is None:
        return
    Installation.objects.filter(
        devis_id=devis_id, company=company, bon_commande__isnull=True,
    ).update(bon_commande=instance)


@receiver(facture_annulee,
          dispatch_uid="installations_rouvrir_resa_on_facture_annulee")
@abonne_best_effort
def _rouvrir_reservation_on_facture_annulee(sender, instance, company,
                                            **kwargs):
    """ASTK263 — la facture annulée a rendu son stock (ASTK262) : la
    réservation que la vente avait soldée redevient active."""
    from apps.installations.selectors import installation_for_devis
    from .services_solde_vente import rouvrir_reservations_vente
    devis = getattr(instance, 'devis', None)
    if devis is not None:
        rouvrir_reservations_vente(installation_for_devis(
            devis, company=company), devis.reference)


@receiver(ticket_resolu,
          dispatch_uid="installations_lever_reserves_on_ticket_resolu")
@abonne_best_effort
def _lever_reserves_on_ticket_resolu(sender, ticket, company, user=None,
                                     **kwargs):
    """ACSV66 — le ticket SAV né d'une réserve est résolu : la réserve est
    levée (boucle évitée : une réserve déjà levée n'est pas retouchée ; une
    réserve retirée ne l'est jamais — ACHT1528)."""
    from .models import Reserve
    from .selectors_recette import filtre_reserves_ouvertes
    from .services import lever_reserve_chantier
    for reserve in Reserve.objects.filter(
            filtre_reserves_ouvertes(), ticket=ticket, company=company):
        lever_reserve_chantier(
            reserve, user, resolution=f'Résolue par le ticket {ticket.reference}')


@receiver(facture_fournisseur_creee,
          dispatch_uid="installations_lettrer_gr_ir_on_facture")
@abonne_best_effort
def _lettrer_gr_ir_on_facture(sender, instance, company, user=None, **kwargs):
    """YPROC3 — à la création d'une facture fournisseur, lettre les
    provisions GR/IR ouvertes du même bon de commande (idempotent).

    Contrat unifié du signal (core/events.py) : ``instance`` = la
    stock.FactureFournisseur, ``user`` optionnel (None pour une création
    système/hors-requête, ex. saisie manuelle via la vue)."""
    lettrer_gr_ir_facture(facture=instance, company=company, user=user)


@receiver(bon_commande_fournisseur_annule,
          dispatch_uid="installations_rouvrir_da_on_bcf_annule")
def _rouvrir_da_on_bcf_annule(sender, bon_commande_id, company, user=None,
                              supprime=False, **kwargs):
    """AAPV71 — abonné OBLIGATOIRE (pas best-effort) : la DA suit le BCF
    annulé/supprimé dans la même transaction."""
    from .services import rouvrir_demande_achat_bcf_annule
    rouvrir_demande_achat_bcf_annule(
        bon_commande_id=bon_commande_id, company=company, user=user, supprime=supprime)


@receiver(post_delete, sender=PhotoChecklistMeta,
          dispatch_uid="installations_preuve_checklist_retiree")
def _preuve_checklist_retiree(sender, instance, **kwargs):
    """ACSV18 — photo d'étape supprimée : l'étape à photo obligatoire sans
    photo restante est décochée et la suppression notée au chatter."""
    if instance.checklist_item_id:
        from .field_capture import preuve_checklist_retiree
        preuve_checklist_retiree(instance)


@receiver(record_restored, dispatch_uid='installations_piece_restauree')
def _noter_piece_restauree(sender, element=None, obj=None, user=None, **kwargs):
    """Une photo, un fichier ou un mémo revenu de la corbeille : le fil dit par qui."""
    from .pieces_retirees import CLE, CLE_MEMO, noter_restauration, noter_restauration_memo
    noter = {CLE: noter_restauration, CLE_MEMO: noter_restauration_memo}.get(
        element.cle_modele if element is not None else None)
    if obj is not None and noter is not None:
        noter(obj, user)


# ── Critique du lot 3 (ACHT1902) — réponses à la date de pose ─────────────
from django.db.models.signals import post_save, pre_save  # noqa: E402


def _perimer_les_reponses(sender, instance, **kwargs):
    """Critique du lot 3 (ACHT1902) — après chaque enregistrement d'un chantier
    ou d'une intervention : une réponse dont la date n'est plus la date de
    pose est marquée périmée (``confirmation_pose.perimer``)."""
    from .confirmation_pose import perimer_apres_ecriture
    perimer_apres_ecriture(instance)


for _modele in ('installations.Installation', 'installations.Intervention'):
    post_save.connect(_perimer_les_reponses, sender=_modele,
                      dispatch_uid=f'acht1902-perimer-save-{_modele}')
post_delete.connect(_perimer_les_reponses, sender='installations.Intervention',
                    dispatch_uid='acht1902-perimer-delete-intervention')


# ── D-CHL5-6 — une pose déplacée au-delà de la fin saisie efface cette fin, et
# la date de pose du chantier suit son premier jour de pose ──
# Seul point commun à tous les reports (fiche, rendez-vous, masse, agenda,
# « Replanifier ») : l'enregistrement de l'intervention.

@receiver(pre_save, sender='installations.Intervention',
          dispatch_uid='dchl56-pose-deplacee-avant')
def _pose_deplacee_avant(sender, instance, raw=False, update_fields=None, **kwargs):
    """L'ancienne date n'est lisible en base qu'AVANT l'écriture."""
    from .planification_pose import deplacement_a_suivre
    instance._pose_deplacee = None if raw else deplacement_a_suivre(instance, update_fields)


@receiver(post_save, sender='installations.Intervention',
          dispatch_uid='dchl56-pose-deplacee-apres')
def _pose_deplacee_apres(sender, instance, **kwargs):
    deplacement = instance.__dict__.pop('_pose_deplacee', None)
    if deplacement is not None:
        from .planification_pose import suivre_deplacement
        suivre_deplacement(instance, deplacement)
