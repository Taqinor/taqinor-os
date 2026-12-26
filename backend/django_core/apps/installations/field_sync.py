"""N91/F21 — synchronisation IDEMPOTENTE de la capture terrain hors-ligne.

Le terminal (PWA) file localement chaque action de la capture terrain quand le
réseau est mauvais, puis POST le lot au point de synchro à la reconnexion. Ce
module applique ce lot de façon SÛRE À REJOUER :

  * chaque opération porte une **clé d'idempotence** (`client_op_id`, un UUID
    généré côté client) ;
  * la 1re application enregistre son résultat dans ``FieldOp`` (journal de
    dédup, scopé société + utilisateur) ;
  * **rejouer la même clé est un no-op** : on renvoie le résultat mémorisé sans
    ré-appliquer l'effet ;
  * sur des opérations contradictoires (terminaux qui se reconnectent dans le
    désordre), la dernière appliquée gagne (**last-write-wins**) — c'est le
    comportement naturel des handlers, qui posent un état (cocher = bool, statut
    = horodatage), jamais un incrément.

Couvre TOUT le flux intervention (F21) + la checklist chantier et la signature
PV (N91) : préparation (cocher matériel/outil), check-in GPS, n° de série,
matériel consommé (ligne), réserves, sign-off sécurité, signature client, et la
checklist du chantier. Les PHOTOS et MÉMOS VOCAUX (binaires) ne transitent PAS
par ce lot JSON : l'outbox les téléverse via les endpoints multipart existants
quand le réseau revient (l'upload binaire est lui-même rejouable par sa propre
clé applicative). Ici on synchronise les DONNÉES de champ structurées.

Multi-tenant : la société est posée côté serveur depuis ``user.company`` ;
JAMAIS lue du corps. Une cible (intervention/chantier) hors-société est rejetée
proprement (l'op échoue mais ne casse pas le lot). Additif — la machine à états
de l'intervention n'est jamais touchée (séparée du chantier et de STAGES.py).
"""
from datetime import timedelta

from django.db import DatabaseError, IntegrityError, transaction
from django.utils import timezone

from .models import (
    ComponentSerial, FieldOp, Installation, Intervention,
)
from core import texte_libre
from . import field_capture, field_services, intervention_activity
from .selectors_portee import interventions_de_terrain


# Plafond de lot : borne défensive contre un terminal qui aurait accumulé des
# milliers d'ops (poste hors-ligne plusieurs jours). Le terminal renverra le
# reste au prochain flush.
MAX_BATCH = 200


class FieldOpError(Exception):
    """Erreur applicative d'une opération (cible inconnue, corps invalide…).
    N'interrompt PAS le lot : l'op est marquée en échec et le terminal pourra
    la rejouer après correction (elle n'est jamais mémorisée comme succès)."""


class FieldOpConflit(Exception):
    """ACHT32 — l'enregistrement visé a été modifié EN LIGNE après la lecture
    du terminal (`base_updated_at` périmé) : l'op n'est PAS appliquée, elle
    revient `conflit` avec la valeur serveur et reste en file côté terminal."""

    def __init__(self, detail, valeur_serveur):
        super().__init__(detail)
        self.detail = detail
        self.valeur_serveur = valeur_serveur


def _lire_horodatage(brut):
    """ISO 8601 → datetime aware, ou None si absent/illisible."""
    if not brut or not isinstance(brut, str):
        return None
    from django.utils.dateparse import parse_datetime
    try:
        dt = parse_datetime(brut)
    except ValueError:
        return None
    if dt is not None and timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.get_default_timezone())
    return dt


#: ACHT130 — au-delà, un `client_ts` est une horloge de terminal fausse.
FENETRE_HORS_LIGNE_MAX = timedelta(days=7)
#: « Terminer la journée » rejoué hors connexion : au plus 24 h en arrière.
RETOUR_HORS_LIGNE_MAX = timedelta(hours=24)


def _instant_saisie(payload, plancher=None):
    """ACHT32 — instant de SAISIE de l'op (`client_ts`), borné au présent ;
    sans `client_ts` valide, l'instant de synchro (rétrocompatible) ;
    ACHT130 — avant `plancher` ou la fenêtre : heure de synchro, marquée."""
    maintenant = timezone.now()
    saisie = payload.get('_client_ts') if isinstance(payload, dict) else None
    if saisie is None:
        return maintenant
    if saisie < max(plancher or saisie, maintenant - FENETRE_HORS_LIGNE_MAX):
        payload['_saisie_ramenee'] = True
        return maintenant
    return min(saisie, maintenant)


def _plancher(iv, *champs):
    """ACHT130 — plus tardif de la création et des étapes précédentes."""
    return max(d for d in [iv.date_creation, *(getattr(iv, c) for c in champs)] if d)


def _suffixe(payload):
    if payload.get('_saisie_ramenee'):
        return ' (synchro hors-ligne ; heure du terminal invraisemblable, heure de synchro retenue)'
    return ' (synchro hors-ligne)'


# ── Résolution scopée société des cibles ─────────────────────────────────────
#
# ACHT27 (C-ACHT-025) — la cible est résolue par le MÊME sélecteur que le
# viewset (`selectors_portee.interventions_de_terrain`, équipe comprise ;
# `scoper_chantiers`, portée Feature F) : une op sur une intervention ou un
# chantier invisible pour l'utilisateur revient « inconnu » sans rien écrire.
# Consommation et réserve gardent, comme en ligne, la portée du bureau.
def _portee_du_bureau(qs, user):
    """``selectors.scoper_interventions``, importé à l'appel (pas de cycle)."""
    from .selectors import scoper_interventions
    return scoper_interventions(qs, user)


def _intervention(company, payload, user=None, portee=interventions_de_terrain):
    iv_id = payload.get('intervention')
    qs = portee(Intervention.objects.filter(company=company), user)
    iv = qs.filter(id=iv_id).select_related('installation').first()
    if iv is None:
        raise FieldOpError('Intervention inconnue.')
    # ACHT34 — aucune op terrain (saisie ou statut) sur une intervention
    # annulée tant que le chantier n'est pas réactivé.
    if iv.annulee:
        raise FieldOpError(field_services.MESSAGE_INTERVENTION_ANNULEE)
    return iv


def _chantier(company, payload, user=None):
    # Rejeu C7 — le technicien d'une intervention non annulée coche la
    # check-list de SON chantier (même portée que `cocher-checklist` en ligne).
    from .selectors import scoper_chantiers_du_technicien
    qs = scoper_chantiers_du_technicien(
        Installation.objects.filter(company=company), user)
    inst = qs.filter(id=payload.get('chantier')).first()
    if inst is None:
        raise FieldOpError('Chantier inconnu.')
    return inst


# ── Handlers — un par op_type. Chacun POSE un état (last-write-wins). ─────────
def _garde_accord_geoloc(user):
    """Fondateur 27/10/2026 — même règle que la vue : sans accord aux
    conditions (géolocalisation), l'op reste en file (non mémorisée) avec
    l'erreur serveur, comme la garde de la checklist."""
    refus = field_services.refus_sans_accord_geoloc(user)
    if refus:
        raise FieldOpError(refus)


def _h_depart_depot(company, user, payload):
    iv = _intervention(company, payload, user)
    _garde_accord_geoloc(user)
    # ACHT43 — même geste que la vue (position de départ incluse).
    instant = _instant_saisie(payload, _plancher(iv))
    field_services.enregistrer_depart_depot(
        iv, instant, payload.get('lat'), payload.get('lng'),
        user, suffixe=_suffixe(payload))
    return _deriver_statut(iv, Intervention.Statut.EN_ROUTE, user, {  # ACSV22
        'intervention': iv.id, 'depart_depot_le': iv.depart_depot_le.isoformat()})


def _deriver_statut(iv, cible, user, res):
    """EZ6 / ACSV22 — en ligne, l'écran dérive le statut de l'horodatage
    (départ → « En route », arrivée → « Sur site », retour → « Terminée ») ;
    rejoué hors-ligne, même service que le PATCH (gardes + cascade), jamais de
    recul ; un refus de garde garde l'horodatage (``statut_refuse`` nommé)."""
    from .services import TransitionRefusee, changer_statut_intervention
    ordre = Intervention.STATUT_ORDER
    if iv.statut in ordre and ordre.index(iv.statut) < ordre.index(cible):
        try:
            changer_statut_intervention(iv, cible, user)
        except TransitionRefusee as exc:
            res['statut_refuse'] = ' ; '.join(exc.raisons)
    res['statut'] = iv.statut
    return res


def _h_checkin(company, user, payload):
    iv = _intervention(company, payload, user)
    _garde_accord_geoloc(user)
    # ACHT43 — même geste que la vue (ponctualité XFSM5 incluse).
    try:
        instant = _instant_saisie(payload, _plancher(iv, 'depart_depot_le'))
        field_services.enregistrer_arrivee(
            iv, instant, payload.get('lat'),
            payload.get('lng'), user, suffixe=_suffixe(payload))
    except field_services.CoordonneesInvalides:
        raise FieldOpError('Coordonnées invalides.')
    # ERR-CHT-CHECKIN-HORS-LIGNE-STATUT (EZ6) — « Sur site » dérivé du check-in.
    return _deriver_statut(iv, Intervention.Statut.SUR_SITE, user, {
        'intervention': iv.id, 'arrivee_site_le': iv.arrivee_site_le.isoformat()})


def _h_retour(company, user, payload):
    iv = _intervention(company, payload, user)
    # Tour 3 — l'heure du GESTE fait hors connexion, bornée : jamais dans le
    # futur, jamais avant l'arrivée, jamais plus de 24 h en arrière (hors
    # bornes : heure du serveur, dite dans la note).
    plancher = max(_plancher(iv, 'depart_depot_le', 'arrivee_site_le'),
                   timezone.now() - RETOUR_HORS_LIGNE_MAX)
    iv.retour_depot_le = _instant_saisie(payload, plancher)
    iv.save(update_fields=['retour_depot_le'])
    intervention_activity.log_note(
        iv, user, 'Retour dépôt enregistré' + _suffixe(payload) + '.')
    res = {'intervention': iv.id, 'retour_depot_le': iv.retour_depot_le.isoformat()}
    if _pose_a_encore_des_jours(iv):
        # Fin de journée d'une pose qui continue (jour 2 sur 4) : l'intervention
        # ne passe PAS à « Terminée », comme le geste fait en ligne.
        res['statut'] = iv.statut
        return res
    return _deriver_statut(iv, Intervention.Statut.TERMINEE, user, res)  # ACSV22


def _pose_a_encore_des_jours(iv):
    from .selectors_lot import jour_sur_total, jours_de_pose_par_chantier
    jour = jour_sur_total(iv, jours_de_pose_par_chantier(iv.company, {iv.installation_id}))
    return bool(jour) and jour['n'] < jour['total']


def _h_cocher_materiel(company, user, payload):
    iv = _intervention(company, payload, user)
    prep = field_services.ensure_preparation(iv)
    ligne = prep.materiel.filter(id=payload.get('ligne')).first()
    if ligne is None:
        raise FieldOpError('Ligne inconnue.')
    charge = bool(payload.get('charge', True))
    ligne.charge = charge
    ligne.save(update_fields=['charge'])
    if not charge and prep.tout_charge:
        prep.tout_charge = False
        prep.save(update_fields=['tout_charge'])
    return {'ligne': ligne.id, 'charge': ligne.charge}


def _h_cocher_outil(company, user, payload):
    iv = _intervention(company, payload, user)
    prep = field_services.ensure_preparation(iv)
    ligne = prep.outils.filter(id=payload.get('ligne')).first()
    if ligne is None:
        raise FieldOpError('Ligne inconnue.')
    coche = bool(payload.get('coche', True))
    # ACHT72 — même geste que la vue (sortie d'outil, 409 → erreur d'op).
    try:
        field_services.cocher_outil_ligne(ligne, coche)
    except field_services.OutilIndisponible as exc:
        raise FieldOpError(str(exc))
    if not coche and prep.tout_charge:
        prep.tout_charge = False
        prep.save(update_fields=['tout_charge'])
    return {'ligne': ligne.id, 'coche': ligne.coche}


def _texte_borne(valeur, modele, champ, libelle):
    """ACSV17 — refus nommé d'un texte que la base rejetterait (NUL, trop long)."""
    if '\x00' in valeur:
        raise FieldOpError(f'{libelle} : texte attendu (sans caractère nul).')
    longueur = modele._meta.get_field(champ).max_length
    if longueur and len(valeur) > longueur:
        raise FieldOpError(f'{libelle} trop long ({longueur} caractères au plus).')
    return valeur


def _h_serial(company, user, payload):
    """F9 — relève un n° de série (sans photo : la plaque est téléversée à part
    par son endpoint multipart quand le réseau revient). N° vide accepté."""
    produit = None
    produit_id = payload.get('produit')
    if produit_id:
        from apps.stock.selectors import get_produit_scoped
        produit = get_produit_scoped(company, produit_id)
        if produit is None:
            raise FieldOpError('Produit inconnu.')
    iv = _intervention(company, payload, user)
    if not field_capture.intervention_modifiable(iv):  # ACHT30
        raise FieldOpError(field_capture.MESSAGE_INTERVENTION_VALIDEE)
    # ACHT37 — même contrôle de doublon que l'action en ligne.
    raison = field_capture.raison_serie_en_double(
        company, payload.get('numero_serie'))
    if raison:
        raise FieldOpError(raison)
    # Revue chantier 26/10/2026 — mêmes champs que l'action en ligne
    # (désignation par défaut = nom du produit, caractéristiques validées,
    # source de capture) ; une op ancienne sans composant reste applicable.
    champs, refus = field_capture.champs_releve_serie(
        produit, payload, exiger_composant=False)
    if refus:
        raise FieldOpError(' ; '.join(str(m) for m in refus.values()))
    serial = ComponentSerial.objects.create(
        company=company, intervention=iv, produit=produit,
        designation=champs['designation'],
        slot_cle=(payload.get('slot') or '').strip(),
        numero_serie=_texte_borne((payload.get('numero_serie') or '').strip(),
                                  ComponentSerial, 'numero_serie', 'N° de série'),  # ACSV17
        caracteristiques=champs['caracteristiques'],
        capture_source=champs['capture_source'],
        created_by=user)
    field_capture.pousser_si_cloturee(iv, user)  # ACHT47
    return {'serial': serial.id, 'numero_serie': serial.numero_serie}


def _h_consommation_ligne(company, user, payload):
    """F11 — pose la quantité réellement utilisée d'une ligne de consommation
    (last-write-wins : on remplace, jamais d'incrément). Ne valide PAS la
    réconciliation (la validation reste une action en ligne explicite)."""
    iv = _intervention(company, payload, user, _portee_du_bureau)
    cons = field_capture.ensure_consommation(iv)
    if not field_capture.consommation_modifiable(cons):  # ACHT30
        raise FieldOpError(field_capture.MESSAGE_CONSOMMATION_VALIDEE)
    ligne = cons.lignes.filter(id=payload.get('ligne')).first()
    if ligne is None:
        raise FieldOpError('Ligne de consommation inconnue.')
    # ACHT32 — option (a) d'ACHT91 : la détection de conflit est celle de
    # `offlinesync/conflicts.py` (version lue par le terminal vs serveur).
    from apps.offlinesync import conflicts
    if conflicts.detecter(ligne, payload):
        raise FieldOpConflit(conflicts.MESSAGE, {
            'ligne': ligne.id,
            'quantite_utilisee': str(ligne.quantite_utilisee),
            'justification': texte_libre.sans_montant(ligne.justification, user, ligne, 'justification'),
            'date_modification': ligne.date_modification.isoformat(),
        })
    from decimal import Decimal, InvalidOperation
    avant = ligne.quantite_utilisee
    # ACHT1984 — comptée sur les numéros relevés : la quantité envoyée est ignorée, l'op le dit.
    ignores = []
    if 'quantite_utilisee' in payload and field_capture.comptee_par_series(ligne):
        ignores.append({'champ': 'quantite_utilisee', 'motif': field_capture.MOTIF_PAR_SERIES})
    elif 'quantite_utilisee' in payload:
        try:
            ligne.quantite_utilisee = Decimal(str(payload.get('quantite_utilisee')))
        except (InvalidOperation, TypeError, ValueError):
            raise FieldOpError('Quantité invalide.')
        if (not ligne.quantite_utilisee.is_finite()
                or ligne.quantite_utilisee != ligne.quantite_utilisee.to_integral_value()):
            raise FieldOpError(field_capture.MESSAGE_QTE_ENTIERE_F11)  # AAPV52
    if 'justification' in payload:
        nouvelle = (payload.get('justification') or '').strip()
        if texte_libre.ecrire(ligne, 'justification', nouvelle, user):
            if nouvelle != ligne.justification:
                from .auteurs_textes import noter_retouche
                noter_retouche(ligne, 'justification', user)   # il en devient l'auteur
            ligne.justification = nouvelle
        else:
            # Elle porte un montant réservé au bureau : jamais écrasée, quoi
            # que ce profil envoie ; la quantité, elle, est posée. L'op le dit.
            ignores.append({'champ': 'justification', 'motif': texte_libre.MOTIF_RESERVE})
    ligne.save(update_fields=[
        'quantite_utilisee', 'justification', 'date_modification'])
    from .auteurs_textes import quantite_notee
    quantite_notee(ligne, avant, user)
    return dict({'champs_ignores': ignores} if ignores else {}, ligne=ligne.id,
                quantite_utilisee=str(ligne.quantite_utilisee),
                origine_quantite=ligne.origine_quantite)


def _h_reserve(company, user, payload):
    """F16 — crée une réserve (punch-list). Idempotente par sa clé d'op."""
    iv = _intervention(company, payload, user, _portee_du_bureau)
    if not field_capture.intervention_modifiable(iv):  # ACHT30
        raise FieldOpError(field_capture.MESSAGE_INTERVENTION_VALIDEE)
    from .models import Reserve
    reserve = Reserve.objects.create(
        company=company, intervention=iv,
        description=_texte_borne((payload.get('description') or '').strip(),
                                 Reserve, 'description', 'Description'),  # ACSV17
        created_by=user)
    return {'reserve': reserve.id}


def _h_cocher_safety(company, user, payload):
    iv = _intervention(company, payload, user)
    signoff = field_capture.ensure_safety_signoff(iv)
    item = signoff.items.filter(cle=payload.get('cle')).first()
    if item is None:
        raise FieldOpError('Consigne inconnue.')
    coche = bool(payload.get('coche', True))
    if signoff.signe and not coche:  # ACSV16
        raise FieldOpError(field_capture.MESSAGE_CONSIGNES_SIGNEES)
    item.coche = coche
    item.coche_par = user if coche else None
    item.coche_le = _instant_saisie(payload, _plancher(iv, 'arrivee_site_le')) if coche else None  # ACSV23
    item.save(update_fields=['coche', 'coche_par', 'coche_le'])
    return {'cle': item.cle, 'coche': item.coche}


def _h_confirmer_charge(company, user, payload):
    """B11 — « Tout est chargé » gardé hors réseau : même service et même
    refus qu'en ligne ; déjà confirmé = rien de réécrit."""
    iv = _intervention(company, payload, user)
    prep = field_services.ensure_preparation(iv)
    if not (prep.tout_charge and field_services.can_confirm_charge(prep)):
        try:
            field_services.confirm_charge(prep, user)
        except ValueError as exc:
            raise FieldOpError(str(exc))
        prep.confirme_le = _instant_saisie(payload, _plancher(iv))
        prep.save(update_fields=['confirme_le'])
        intervention_activity.log_note(
            iv, user,
            f'Préparation confirmée — « Tout est chargé »{_suffixe(payload)}.')
        return _statut_retenu(iv, user, {'tout_charge': True})
    return {'tout_charge': True}


def _statut_retenu(iv, user, res):
    """Un départ ou une arrivée du jour, refusés tant que « Tout est chargé »
    manquait : en ligne l'écran repose le statut après la confirmation ;
    rejouée hors connexion, c'est ici (même règle que ``statutDerive``)."""
    if iv.statut != Intervention.Statut.A_PREPARER:
        return res
    for instant, cible in ((iv.arrivee_site_le, Intervention.Statut.SUR_SITE),
                           (iv.depart_depot_le, Intervention.Statut.EN_ROUTE)):
        if (instant and timezone.localdate(instant) == timezone.localdate()
                and not (iv.retour_depot_le and instant <= iv.retour_depot_le)):
            return _deriver_statut(iv, cible, user, res)
    return res


def _h_signer_safety(company, user, payload):
    """B11 — signature des consignes gardée hors réseau : mêmes points exigés
    qu'en ligne (ACSV16) ; déjà signées = rien de réécrit."""
    iv = _intervention(company, payload, user)
    signoff = field_capture.ensure_safety_signoff(iv)
    if not signoff.signe:
        manquants = field_capture.points_non_coches(signoff)
        if manquants:
            raise FieldOpError(
                'Points non cochés : ' + ' ; '.join(manquants) + '.')
        signoff.signe = True
        signoff.signe_par = user
        signoff.signe_le = _instant_saisie(
            payload, _plancher(iv, 'arrivee_site_le'))
        signoff.save(update_fields=['signe', 'signe_par', 'signe_le'])
        intervention_activity.log_note(
            iv, user, f'Consignes de sécurité signées{_suffixe(payload)}.')
    return {'signe': True}


def _h_signer_client(company, user, payload):
    """N91 — signature PV de réception / intervention. ACHT28 : plus de
    last-write-wins — une intervention déjà signée refuse l'op (erreur, la
    re-signature motivée se fait en ligne)."""
    from .signature_validation import (
        SignatureRefusee, enregistrer_signature_intervention,
    )
    iv = _intervention(company, payload, user)
    nom = (payload.get('signataire_nom') or '').strip()
    # ACHT28 — même service que l'action `signer-client` : signature
    # validée (jamais une URL), jamais d'écrasement silencieux d'une
    # signature existante (l'op hors-ligne ne porte pas de motif).
    try:
        enregistrer_signature_intervention(
            iv, user, payload.get('signature_client'), nom=nom)
    except SignatureRefusee as exc:
        raise FieldOpError(exc.message)
    # ACHT32 — `signe_le` = instant de saisie (borné au présent).
    if payload.get('_client_ts') is not None:
        iv.signe_le = _instant_saisie(payload, _plancher(iv, 'arrivee_site_le'))  # ACSV23
        iv.save(update_fields=['signe_le'])
    intervention_activity.log_note(
        iv, user, f"Signature client enregistrée ({nom or 'anonyme'}, synchro hors-ligne).")
    return {'intervention': iv.id, 'signe_le': iv.signe_le.isoformat()}


def _h_terminer(company, user, payload):
    """AUD317 — CLÔTURE une intervention depuis la synchro terrain hors-ligne.

    Trou refermé : AUCUN des op_types existants n'écrivait
    `Intervention.statut`. Un technicien qui terminait et faisait signer le
    client dans une zone blanche voyait, au retour en ligne, sa signature et
    ses photos remonter… mais le statut rester « Sur site » à jamais — donc ni
    `intervention_completed` (le ticket SAV lié ne se résolvait pas), ni le
    jeton du compte-rendu signé (ZFSM2), ni la facturation (ZFSM4).

    Passe par le service unique `changer_statut_intervention` : MÊMES gardes
    (F5/F8 — une photo obligatoire manquante refuse la clôture, exactement
    comme en ligne) et MÊME cascade que le PATCH. Statut par défaut
    « Terminée » ; `payload['statut']` accepte « validee ».
    Un refus de garde devient une `FieldOpError` — l'op n'est PAS mémorisée,
    le terminal peut la rejouer après avoir téléversé la photo manquante."""
    from .services import TransitionRefusee, changer_statut_intervention

    # Valider est une écriture du bureau : l'équipe n'y ouvre rien de plus.
    iv = _intervention(company, payload, user, *(
        [_portee_du_bureau] if payload.get('statut') == Intervention.Statut.VALIDEE else []))
    statut = (payload.get('statut') or Intervention.Statut.TERMINEE)
    if statut not in Intervention.Statut.values:
        raise FieldOpError('Statut inconnu.')
    # ACHT36 — la synchro ne CLÔTURE que : jamais de recul par cette voie.
    if statut not in (Intervention.Statut.TERMINEE,
                      Intervention.Statut.VALIDEE):
        raise FieldOpError('Statut non admis par la synchro.')
    if statut == Intervention.Statut.VALIDEE:  # ACHT1529 — valider reste au bureau
        from .droits_intervention import gere_les_interventions, message_du_refus
        if not gere_les_interventions(user):
            raise FieldOpError(message_du_refus({'statut': statut}))
    try:
        recu = changer_statut_intervention(iv, statut, user)
    except TransitionRefusee as exc:
        raise FieldOpError(' ; '.join(exc.raisons))
    intervention_activity.log_note(
        iv, user, 'Intervention clôturée (synchro hors-ligne).')
    return {'intervention': iv.id, 'statut': iv.statut,
            'ancien_statut': recu['ancien']}


def _h_cocher_checklist(company, user, payload):
    """N91 — coche/décoche une étape de la checklist CHANTIER (last-write-wins).
    ACHT70 — accepte `equipements` ([{produit, numero_serie}], forme du corps
    en ligne de `cocher-checklist`) et crée les équipements par le MÊME
    service (`services.enregistrer_series_lot` → écrivain unique du parc) ;
    sans `equipements` (files déjà en attente) l'op coche seulement. Le rejeu
    ne recrée rien : une série déjà au parc ressort en `doublon`."""
    from .services import (
        ensure_checklist_items, enregistrer_series_lot,
        raison_refus_cocher_etape,
    )
    inst = _chantier(company, payload, user)
    ensure_checklist_items(inst)
    item = inst.checklist.filter(cle=payload.get('cle')).first()
    if item is None:
        raise FieldOpError('Étape inconnue.')
    fait = bool(payload.get('fait', True))
    # Revue chantier 26/10/2026 — même garde que `cocher-checklist` en
    # ligne : l'op reste en file (non mémorisée) jusqu'à la photo.
    refus = raison_refus_cocher_etape(item, fait)
    if refus:
        raise FieldOpError(refus)
    item.fait = fait
    item.fait_par = user if fait else None
    item.fait_le = _instant_saisie(payload, _plancher(inst)) if fait else None  # ACSV23
    item.save(update_fields=['fait', 'fait_par', 'fait_le'])
    from . import activity
    activity.log_note(inst, user, f"Étape « {item.libelle} » {'cochée' if fait else 'décochée'}{_suffixe(payload)}")
    lignes = [eq for eq in (payload.get('equipements') or [])
              if isinstance(eq, dict) and eq.get('produit')]
    if lignes:
        enregistrer_series_lot(inst, lignes, user=user)
    return {'cle': item.cle, 'fait': item.fait}


# op_type → (handler, target_type, payload-key-pour-target_id)
FIELD_OP_HANDLERS = {
    'intervention.depart_depot': (_h_depart_depot, 'intervention', 'intervention'),
    'intervention.checkin': (_h_checkin, 'intervention', 'intervention'),
    'intervention.retour': (_h_retour, 'intervention', 'intervention'),
    'intervention.confirmer_charge': (_h_confirmer_charge, 'intervention', 'intervention'),
    'intervention.cocher_materiel': (_h_cocher_materiel, 'intervention', 'intervention'),
    'intervention.cocher_outil': (_h_cocher_outil, 'intervention', 'intervention'),
    'intervention.serial': (_h_serial, 'intervention', 'intervention'),
    'intervention.consommation_ligne': (_h_consommation_ligne, 'intervention', 'intervention'),
    'intervention.reserve': (_h_reserve, 'intervention', 'intervention'),
    'intervention.cocher_safety': (_h_cocher_safety, 'intervention', 'intervention'),
    'intervention.signer_safety': (_h_signer_safety, 'intervention', 'intervention'),
    'intervention.signer_client': (_h_signer_client, 'intervention', 'intervention'),
    # AUD317 — le 12e op_type : clôturer l'intervention au retour en ligne.
    # Sans lui, AUCUN op_type n'écrivait `Intervention.statut` et une
    # intervention terminée hors-ligne restait « Sur site » à jamais.
    'intervention.terminer': (_h_terminer, 'intervention', 'intervention'),
    'chantier.cocher_checklist': (_h_cocher_checklist, 'chantier', 'chantier'),
}


def _fieldop_memorise(company, op_id):
    """Journal de dédup : le ``FieldOp`` déjà appliqué pour cette clé, ou None.

    UN SEUL point de lecture, partagé par le test de rejeu (avant application)
    ET par la reprise sur collision d'unicité (AUD319, après application) — les
    deux doivent voir exactement la même chose."""
    return FieldOp.objects.filter(
        company=company, client_op_id=op_id, ok=True).first()


def rejeu_op_en_ligne(company, op_id, op_type):
    """ADEP44 — idempotence d'une action EN LIGNE par `client_op_id` : renvoie
    le résultat MÉMORISÉ (dict) si cette clé a déjà été appliquée (en ligne ou
    par la synchro), sinon None. Une clé déjà prise par une AUTRE opération
    lève `FieldOpError` (jamais de collision silencieuse)."""
    op_id = (op_id or '').strip()
    if not op_id:
        return None
    existant = _fieldop_memorise(company, op_id)
    if existant is None:
        return None
    if existant.op_type != op_type:
        raise FieldOpError(
            "client_op_id déjà utilisé pour une autre opération.")
    return existant.result


def memoriser_op_en_ligne(company, user, op_id, op_type, cible_id, result):
    """ADEP44 — inscrit la clé dans `FieldOp` (à appeler DANS la même
    transaction que l'effet : l'effet et sa clé existent ensemble ou pas du
    tout). Sans clé : no-op. Contrainte `(company, client_op_id)` : une course
    lève `IntegrityError` (l'appelant relit le gagnant)."""
    op_id = (op_id or '').strip()
    if not op_id:
        return
    FieldOp.objects.create(
        company=company, client_op_id=op_id, op_type=op_type,
        target_type='intervention', target_id=cible_id, result=result,
        ok=True, created_by=user)


def _apply_one(company, user, op):
    """Applique UNE opération de façon idempotente. Renvoie un dict de statut :
    {client_op_id, op_type, status: applied|replayed|error, result|error}.

    La transaction par-op garantit qu'un échec n'écrit RIEN (ni effet métier ni
    journal FieldOp) → le terminal peut rejouer la même clé après correction."""
    op_id = (op.get('client_op_id') or '').strip()
    op_type = (op.get('op_type') or '').strip()
    if not op_id:
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'error', 'error': 'client_op_id manquant.'}
    if op_type not in FIELD_OP_HANDLERS:
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'error', 'error': f'op_type inconnu : {op_type}.'}
    # ADRG42 — le code du GESTE rejoué, comme en ligne (ASEC72 / ASEC75) :
    # sémantique ``HasPermissionOrLegacy`` (rôle fin → code ; hérité → palier).
    from types import SimpleNamespace
    from apps.roles.permissions import DroitDeLaGrille
    garde = DroitDeLaGrille('intervention_gerer' if op_type.startswith('intervention.')
                            else 'installation_gerer')()
    if not garde.has_permission(SimpleNamespace(user=user), None):
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'error', 'error': garde.message['detail']}

    # REJEU : la même clé d'un même locataire ne s'applique qu'une fois → on
    # renvoie le résultat mémorisé SANS rejouer l'effet (no-op idempotent).
    existing = _fieldop_memorise(company, op_id)
    if existing is not None:
        return {'client_op_id': op_id, 'op_type': existing.op_type,
                'status': 'replayed', 'result': existing.result}

    handler, target_type, target_key = FIELD_OP_HANDLERS[op_type]
    payload = op.get('payload') or {}
    if isinstance(payload, dict):
        # ACHT32 — `client_ts` (instant de saisie) et `base_updated_at`
        # (version lue) voyagent au niveau de l'op ; le payload les reçoit
        # pour les handlers (copie : le corps reçu n'est pas muté).
        payload = dict(payload)
        saisie = _lire_horodatage(
            op.get('client_ts') or payload.get('client_ts'))
        if saisie is not None:
            payload['_client_ts'] = saisie
        if op.get('base_updated_at') and not payload.get('base_updated_at'):
            payload['base_updated_at'] = op.get('base_updated_at')
    # N° 11 — hors ligne non plus, un champ réservé au bureau n'est jamais
    # écrasé : chaque geste en décide sur la valeur EN BASE
    # (``texte_libre.ecrire``), l'élément est accepté, son résultat le dit.
    try:
        with transaction.atomic():
            result = handler(company, user, payload)
            FieldOp.objects.create(
                company=company, client_op_id=op_id, op_type=op_type,
                target_type=target_type,
                target_id=payload.get(target_key) if isinstance(
                    payload.get(target_key), int) else None,
                result=result, ok=True, created_by=user)
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'applied', 'result': result}
    except FieldOpConflit as exc:
        # ACHT32 — enregistrement modifié en ligne depuis la lecture du
        # terminal : op NON appliquée ni mémorisée, le terminal arbitre.
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'conflit', 'detail': exc.detail,
                'valeur_serveur': exc.valeur_serveur}
    except FieldOpError as exc:
        # Erreur applicative attendue (cible inconnue, corps invalide) : l'op
        # n'est pas mémorisée → rejouable. Le lot CONTINUE.
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'error', 'error': str(exc)}
    except IntegrityError:
        # AUD319 — COURSE sur la clé d'idempotence. Le test d'existence
        # ci-dessus est fait HORS de tout verrou (TOCTOU) : deux onglets/
        # appareils du même technicien (ou un retry réseau) postant le même
        # `client_op_id` passaient tous deux la lecture, et la seconde
        # transaction violait `UniqueConstraint(company, client_op_id)`. Seule
        # `FieldOpError` était catchée : l'`IntegrityError` remontait à travers
        # `apply_batch` et `FieldSyncView.post` (qui ne catche que
        # `ValueError`) → 500 générique, alors que les opérations PRÉCÉDENTES
        # du même lot étaient déjà committées et que le terminal ne savait plus
        # ce qui avait réellement été appliqué.
        # La transaction interne est déjà annulée : on relit le `FieldOp` créé
        # entre-temps par le gagnant de la course et on renvoie son résultat
        # mémorisé, exactement comme un rejeu ordinaire.
        gagnant = _fieldop_memorise(company, op_id)
        if gagnant is not None:
            return {'client_op_id': op_id, 'op_type': gagnant.op_type,
                    'status': 'replayed', 'result': gagnant.result}
        # Collision d'intégrité SANS FieldOp concurrent : c'est une contrainte
        # métier violée par le handler lui-même — le lot continue, l'op reste
        # rejouable après correction (jamais un 500 opaque).
        return {'client_op_id': op_id, 'op_type': op_type,
                'status': 'error',
                'error': "Conflit d'intégrité — opération non appliquée."}
    except (DatabaseError, ValueError, ArithmeticError):
        # ACSV17 — valeur que la base refuse (texte trop long, NUL, nombre hors
        # colonne) : SEULE cette op échoue (sa transaction est annulée), le lot
        # continue et l'op reste rejouable après correction.
        return {'client_op_id': op_id, 'op_type': op_type, 'status': 'error',
                'error': 'Valeur refusée par la base — opération non appliquée.'}


def apply_batch(company, user, ops):
    """N91/F21 — applique un lot d'opérations de capture terrain, dans l'ordre,
    de façon idempotente et company-scopée. Renvoie un dict :
        {applied, replayed, errors, results: [<statut par op>]}.

    `company` est posé par l'appelant depuis `user.company` (jamais le corps).
    Lève ValueError si `ops` n'est pas une liste ou dépasse MAX_BATCH."""
    if not isinstance(ops, list):
        raise ValueError('« ops » doit être une liste.')
    if len(ops) > MAX_BATCH:
        raise ValueError(
            f'Lot trop grand ({len(ops)} > {MAX_BATCH}). '
            'Renvoyez le reste au prochain flush.')
    results = []
    applied = replayed = errors = 0
    for op in ops:
        if not isinstance(op, dict):
            results.append({'status': 'error', 'error': 'Opération invalide.'})
            errors += 1
            continue
        res = _apply_one(company, user, op)
        results.append(res)
        if res['status'] == 'applied':
            applied += 1
        elif res['status'] == 'replayed':
            replayed += 1
        else:
            errors += 1
    return {'applied': applied, 'replayed': replayed,
            'errors': errors, 'results': results}
