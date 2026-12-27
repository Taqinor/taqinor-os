"""Démarrage d'un suivi depuis la fiche : ce que la vue n'a pas à savoir.

``LeadCadenceActionsMixin`` (``cadence_lead_views.py``) lit la requête et rend
la réponse ; le choix du devis cité par un suivi « après devis », la
confirmation d'un remplacement et la lecture du lot de placement vivent ici.
Les lectures d'avant le démarrage n'écrivent rien : elles disent quoi demander.

La création du plan (``initialiser_plan_relance``), ses refus, ses deux
exceptions et le verrou de ligne du lead y vivent aussi (L5S-023) :
``cadence_plan`` les réexporte, et ce module ne l'importe pas en tête.

Imports à la demande, comme dans la vue d'origine : ``cadence_plan`` et
``cadence_placement`` ne sont chargés qu'à l'appel.
"""
import logging

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.parametres.models_relance import Cadence

from .activity import journal_systeme
from .cadence_echeances import (
    _normaliser_depart,
    calculer_echeances_cadence,
)
from .cadence_messages import (
    MOTIF_VALIDITE_SUBVENTION,
    SEGMENTS_PRO,
    _validite_selon_financement,
    lead_dossier_subvention_en_instruction,
    lead_en_attente_d_accord,
    lead_finance_a_credit,
    lead_financement_pro_declare,
)
from .cadence_reperes import _canal_effectif, _lead_premier_argument, q_visite
from .models import Lead, LeadActivity, RelanceEtape

logger = logging.getLogger(__name__)

#: Valeurs lues comme « oui » dans le corps d'une requête de démarrage.
OUI = (True, 'true', 'True', '1', 1)


class DevisHorsRelance(Exception):
    """Le ``devis`` demandé n'est pas un devis envoyé de la fiche, en attente
    de réponse : la vue en fait son 404."""


def devis_pour_relance(lead, cadence, donnees):
    """CAD55 — le devis que le suivi « après devis » citera.

    Rend ``(devis, questions, erreurs)``. Un plan après-devis déjà OUVERT est
    renvoyé tel quel (idempotence MRY5, inchangée) : aucune question, et
    jamais un second plan à côté. SUIVI E1 (30/09/2026) — un plan ouvert = un
    BARREAU du protocole : une étape de visite ouverte (même cadence) ne
    l'est pas. Lève ``DevisHorsRelance`` si le devis demandé n'est pas un
    devis envoyé de la fiche."""
    from .cadence_plan import (
        MESSAGE_RELANCE_PLUSIEURS_DEVIS,
        MESSAGE_RELANCE_SANS_DEVIS,
        choix_devis_relance,
        devis_envoyes_pour_relance,
    )
    from .cadence_reperes import q_visite
    questions, erreurs = {}, {}
    devis = None
    if cadence == Cadence.APRES_DEVIS and not lead.relance_etapes.filter(
            cadence=Cadence.APRES_DEVIS,
            statut=RelanceEtape.Statut.A_FAIRE,
    ).exclude(q_visite()).exists():
        envoyes = devis_envoyes_pour_relance(lead)
        devis_id = donnees.get('devis')
        if devis_id not in (None, ''):
            devis = next(
                (d for d in envoyes if str(d.pk) == str(devis_id)), None)
            if devis is None:
                raise DevisHorsRelance()
        elif len(envoyes) == 1:
            devis = envoyes[0]
        elif len(envoyes) > 1:
            questions['devis_a_choisir'] = {
                'choix': choix_devis_relance(envoyes),
                'propose': envoyes[0].pk}
            erreurs['devis'] = [MESSAGE_RELANCE_PLUSIEURS_DEVIS]
        elif donnees.get('sans_devis_confirme') not in OUI:
            questions['sans_devis'] = True
            erreurs['devis'] = [MESSAGE_RELANCE_SANS_DEVIS]
    return devis, questions, erreurs


def remplacement_a_confirmer(lead, cadence, devis, confirme, questions, erreurs):
    """CAD51 — ce que ce démarrage ARRÊTERAIT, lu sans rien écrire.

    Rend ``(apercu, message, messages)`` et ajoute à ``questions`` et
    ``erreurs`` la demande de confirmation quand elle manque. ``messages``
    porte les phrases du refus, dans l'ordre : le remplacement, puis le
    devis."""
    from .cadence_plan import (
        apercu_remplacement_cadence,
        message_remplacement_cadence,
    )
    apercu = apercu_remplacement_cadence(lead, cadence, devis=devis)
    message = message_remplacement_cadence(apercu) if apercu else ''
    messages = []
    if apercu is not None and not confirme:
        questions['remplacement'] = apercu
        erreurs['confirmer_remplacement'] = [message]
        messages.append(message)
    messages.extend(erreurs.get('devis', []))
    return apercu, message, messages


def limite_du_lot_de_placement(donnees):
    """ERR-ENF11-FUZZ-CRM — ``limite`` est un ENTIER JSON (schéma) : absente
    = lot par défaut ; ``null``, une chaîne ou un booléen (`bool` est un
    `int` en Python : `{"limite": true}` passerait pour un lot de 1) sont
    refusés au lieu d'être lus comme le défaut. Rend l'entier admis, ou
    ``None`` quand la valeur est refusée (hors de 1..``PLACEMENT_LOT_MAX``
    comprise) : la vue en fait son 400."""
    from .cadence_placement import PLACEMENT_LOT_DEFAUT, PLACEMENT_LOT_MAX
    if 'limite' not in donnees:
        limite = PLACEMENT_LOT_DEFAUT
    else:
        limite = donnees.get('limite')
        if isinstance(limite, bool) or not isinstance(limite, int):
            limite = None
    if limite is None or not 1 <= limite <= PLACEMENT_LOT_MAX:
        return None
    return limite


def _verrouiller_lead(lead):
    """ACRM35 (C-ACRM-030) — pose un verrou de LIGNE sur ``lead``
    (``SELECT … FOR UPDATE``) dans la transaction en cours : deux gestes de
    cadence sur le MÊME lead (double clic, deux onglets, récepteur + clic)
    s'exécutent l'un APRÈS l'autre, et le second lit l'état écrit par le
    premier. À appeler sous ``transaction.atomic()``."""
    if lead is None or getattr(lead, 'pk', None) is None:
        return
    list(Lead._base_manager.select_for_update()
         .filter(pk=lead.pk).values_list('pk', flat=True))


def _sous_verrou_du_lead(lead_de):
    """ACRM35 — décorateur : exécute la fonction dans ``transaction.atomic()``
    APRÈS ``_verrouiller_lead`` sur le lead que ``lead_de(*args, **kwargs)``
    désigne. Les lectures d'idempotence de la fonction (touches ouvertes,
    cadences actives, ordres déjà pris) se font donc APRÈS le verrou : deux
    initialisations concurrentes ne créent qu'un plan."""
    import functools

    def decorer(fonction):
        @functools.wraps(fonction)
        def enveloppe(*args, **kwargs):
            from django.db import transaction
            with transaction.atomic():
                _verrouiller_lead(lead_de(*args, **kwargs))
                return fonction(*args, **kwargs)
        return enveloppe
    return decorer


# ── RELANCE FOUNDATION — plan de relance structuré (multi-touches) ──────────
#
# Distinct de ``cadence_plan.sync_relance_activity`` (rappel UNIQUE piloté par
# ``Lead.relance_date``) : ce plan matérialise plusieurs touches successives
# (gabarit ``parametres.CadenceRelanceEtape``, ex. J+2/J+5/J+10/J+20/J+35) sur
# UN lead, chacune avec son propre canal SUGGÉRÉ et son propre statut. AUCUN
# envoi automatique (WhatsApp/e-mail) n'est jamais déclenché ici — ce sont des
# rappels VISUELS pour le commercial (panneau « Relances du jour »), jamais un
# message sortant.
def _refus_cadence(lead, user, raison):
    """Note chatter expliquant pourquoi AUCUNE cadence n'a été posée.

    Un refus silencieux est le pire des deux mondes : Meryem croit le lead
    relancé alors qu'il ne l'est pas. Le refus est donc toujours écrit.

    FG28/MRY19 — note SYSTÈME (``user=None``), jamais l'utilisateur qui a
    déclenché la création/l'initialisation : même motif que
    ``create_lead_depuis_ticket`` (ZSAV8). Le récepteur QJ7
    (``_avancer_stage_on_contact_activity``) ne fait avancer NEW → CONTACTED
    (et ne stampe ``first_contacted_at``) que sur un contact MANUEL
    (``instance.user is not None``) — un refus automatique de cadence n'est
    JAMAIS un premier contact, et posait pourtant CONTACTED + le stamp SLA
    dès la simple création d'un lead sans numéro exploitable."""
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE,
        body=f'Cadence de relance non initialisée : {raison}.')
    return []


#: MRY11 × MRY12 — les gabarits de la cadence « réveil » dépendent du DOSSIER.
#: Le gabarit seedé dit « reveil_a1 » (A1 du Guide : « vous aviez reçu un
#: devis chez nous ») à J30 pour tout le monde — faux, donc interdit, pour un
#: lead jamais chiffré (clôture de la cadence de contact). Un lead sans devis
#: reçoit M6 (« reveil_a2 ») à J30 ; à J60, tous reçoivent la dernière chance
#: (« reveil_a3 »). Seuls les barreaux encore au gabarit d'origine sont
#: adaptés : une clé personnalisée par le fondateur est respectée.
_REVEIL_GABARITS = {
    True: ('reveil_a1', 'reveil_a3'),    # dormant AVEC devis
    False: ('reveil_a2', 'reveil_a3'),   # jamais chiffré
}
_REVEIL_CLES_SEEDEES = frozenset({'reveil_a1', 'reveil_a2'})


#: CADV103 (D-CADV-10) — la raison du refus : l'appel trimestriel (CADV102) est le
#: réveil du pro.
REFUS_REVEIL_PRO = 'réveil non posé : lead pro (appel trimestriel)'


def _adapter_gabarits_reveil(lead, etapes, *, rang_initial=0):
    """Réassigne, EN PLACE, les ``template_cle`` des touches « réveil » selon
    que le lead a déjà reçu une proposition ou non (lecture cross-app par le
    sélecteur ``ventes.lead_a_un_devis``). Best-effort : en cas d'erreur de
    lecture, le gabarit seedé reste tel quel.

    CKP2 — l'affectation se fait par RANG dans la partition, plus par
    consommation d'un itérateur sur la liste reçue : depuis que la cadence est
    réactive, la touche J+60 est matérialisée SEULE, des semaines après la
    J+30, et un itérateur reparti de zéro lui aurait redonné le message de la
    PREMIÈRE relance. ``rang_initial`` est son rang réel dans le gabarit."""
    from apps.ventes.selectors import lead_a_un_devis
    try:
        avec_devis = bool(lead_a_un_devis(lead))
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning('MRY11: lecture des devis du lead #%s impossible',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return
    from apps.parametres.models_messages import CLE_APPEL_PAR_CLE_REVEIL

    cles = _REVEIL_GABARITS[avec_devis]
    for decalage, etape in enumerate(sorted(etapes, key=lambda e: e.ordre)):
        rang = rang_initial + decalage
        if etape.template_cle in _REVEIL_CLES_SEEDEES and rang < len(cles):
            etape.template_cle = cles[rang]
            # 17/11/2026 — un réveil en APPEL lit le script d'appel.
            if etape.canal == RelanceEtape.Canal.APPEL:
                etape.template_cle = CLE_APPEL_PAR_CLE_REVEIL.get(
                    etape.template_cle, etape.template_cle)


# ── CADX (fondateur 15/09/2026) — UNE SEULE cadence active par lead ──────────
#
# « Make sure no lead have two cadences in parallel, this should never
# happen. » Le point d'entrée UNIQUE de création (`initialiser_plan_relance`)
# arbitre par PRIORITÉ : démarrer une cadence plus prioritaire REMPLACE
# l'active (annulée moteur, motif tracé) ; une cadence de priorité inférieure
# ou égale est REFUSÉE — l'humain passe par « Arrêter la cadence » d'abord
# (recette du 08/09), et un job système (le placement « contact » du 11/09
# par-dessus un après-devis actif — lead #348) est neutralisé net.
_PRIORITE_CADENCE = {'reveil': 0, 'generique': 1, 'contact': 2,
                     # CAD128 — « deuxième affaire » a la MÊME priorité que
                     # la prise de contact : c'est le même moment du cycle
                     # (l'ouverture), pour un client acquis. Elle ne prend
                     # donc jamais la place d'un suivi après-devis en cours.
                     'deuxieme_affaire': 2,
                     'apres_devis': 3}


class CadenceActiveConflit(Exception):
    """CADX — une cadence au moins aussi prioritaire est déjà active."""


class CadenceRemplacementAConfirmer(Exception):
    """CAD51 — démarrer la cadence demandée ARRÊTERAIT une cadence en cours.

    Le moteur (devis envoyé, placement…) remplace en silence, c'est voulu :
    la cadence la plus prioritaire gagne (CADX). Mais un HUMAIN qui clique
    « Relancer la cadence » doit savoir ce qu'il tue : ce refus porte
    ``apercu`` (``apercu_remplacement_cadence``) — la ou les cadences qui
    seraient arrêtées et le nombre de touches ouvertes perdues — et n'est
    levé que sur demande (``exiger_confirmation``), tant qu'aucun motif
    d'arrêt n'accompagne la demande."""

    def __init__(self, message, *, apercu):
        super().__init__(message)
        self.apercu = apercu


def _libelle_cadence(cadence):
    """Libellé FR d'une cadence (``parametres.Cadence``), la clé sinon."""
    from apps.parametres.models_relance import Cadence
    return dict(Cadence.choices).get(cadence, cadence)


def apercu_remplacement_cadence(lead, cadence, *, devis=None):
    """CAD51 — ce que DÉMARRER ``cadence`` sur ``lead`` arrêterait, SANS rien
    écrire. ``None`` quand rien ne serait arrêté.

    Miroir EXACT des gardes de ``initialiser_plan_relance``, dans le même
    ordre : un lead ``ne_plus_contacter``/perdu/archivé n'arrête rien (refus
    en amont) ; un plan OUVERT de la même cadence (du même devis pour
    ``apres_devis``) est renvoyé tel quel (idempotence) ; une cadence active
    au moins aussi prioritaire est un REFUS (``CadenceActiveConflit``), pas un
    remplacement. Reste le cas qui tuait en silence : une cadence MOINS
    prioritaire est en cours.

    Renvoie ``{cadence, cadence_libelle, cadences_arretees,
    cadences_arretees_libelles, touches_ouvertes}`` — la forme publiée dans
    ``contract_samples/lead_relance_initialiser.json`` (``remplacement``)."""
    if (getattr(lead, 'ne_plus_contacter', False)
            or getattr(lead, 'perdu', False)
            or getattr(lead, 'is_archived', False)):
        return None
    ouvertes = lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE)
    # SUIVI E1 — même lecture que l'idempotence de `initialiser_plan_relance` :
    # une étape de VISITE (cadence `apres_devis`, hors protocole) n'est pas un
    # plan ouvert de cette cadence.
    meme = ouvertes.filter(cadence=cadence).exclude(q_visite())
    if cadence == 'apres_devis' and devis is not None:
        meme = meme.filter(devis=devis)
    if meme.exists():
        return None
    autres = ouvertes.exclude(cadence=cadence)
    actives = sorted(set(autres.values_list('cadence', flat=True)))
    if not actives:
        return None
    prio = _PRIORITE_CADENCE.get(cadence, 1)
    if any(_PRIORITE_CADENCE.get(c, 1) >= prio for c in actives):
        return None
    return {
        'cadence': cadence,
        'cadence_libelle': _libelle_cadence(cadence),
        'cadences_arretees': actives,
        'cadences_arretees_libelles': [_libelle_cadence(c) for c in actives],
        'touches_ouvertes': autres.count(),
    }


def message_remplacement_cadence(apercu):
    """CAD51 — la phrase qui NOMME ce qui sera arrêté (écran + refus 409)."""
    libelles = apercu['cadences_arretees_libelles']
    arretees = ('la cadence ' if len(libelles) == 1 else 'les cadences ') \
        + ', '.join(f'« {x} »' for x in libelles)
    n = apercu['touches_ouvertes']
    perte = ('1 touche ouverte sera annulée' if n == 1
             else f'{n} touches ouvertes seront annulées')
    return (f'Relancer la cadence « {apercu["cadence_libelle"]} » arrête '
            f'{arretees} en cours : {perte}. '
            "Confirmez, avec un motif d'arrêt.")


def devis_envoyes_pour_relance(lead):
    """CAD55 — les devis ENVOYÉS du lead, toujours en attente de réponse, le
    PLUS RÉCENT d'abord : ceux qu'un suivi « après devis » peut citer.

    Même ensemble que ``ventes.selectors.dernier_devis_envoye_par_lead``
    (statut ``envoye``, ``date_envoi`` renseignée) — dont le premier élément
    est donc le « dernier devis envoyé ». Lecture via le sélecteur de ventes
    (frontière M3), jamais ``ventes.models``."""
    from apps.ventes.selectors import devis_envoyes_en_attente
    return list(
        devis_envoyes_en_attente(lead.company)
        .filter(lead_id=lead.pk).order_by('-date_envoi', '-id'))


def choix_devis_relance(devis_liste):
    """CAD55 — la ligne de choix « lequel ? » : ``[{id, reference,
    date_envoi}]`` (date LOCALE Casablanca, AAAA-MM-JJ). Aucun montant."""
    from . import horaires
    return [
        {'id': d.pk, 'reference': d.reference or '',
         'date_envoi': (timezone.localtime(d.date_envoi, horaires.CASABLANCA)
                        .date().isoformat() if d.date_envoi else None)}
        for d in devis_liste]


@_sous_verrou_du_lead(_lead_premier_argument)
def initialiser_plan_relance(lead, user, *, depart=None, cadence='contact',
                             devis=None, exiger_confirmation=False,
                             motif_remplacement='', reveil_justifie=False,
                             date_du_client=False):
    """Matérialise UNE cadence de relance sur ``lead`` depuis le gabarit de sa
    société (``parametres.CadenceRelanceEtape.cadence_pour``).

    IDEMPOTENT **PAR CADENCE** (MRY5) : un lead peut porter simultanément sa
    prise de contact et le suivi d'un devis ; l'ancienne idempotence globale
    « ce lead a déjà des étapes » les aurait confondus et un devis envoyé
    n'aurait jamais eu son plan. Pour ``apres_devis``, l'idempotence est en
    plus portée PAR DEVIS.

    ``depart`` est un datetime AWARE (défaut : maintenant). CAD19 — toutes les
    touches se comptent depuis l'ORIGINE (``prochain_creneau_appel(depart,
    canal='whatsapp')``, le premier instant réellement joignable), plus depuis
    l'instant brut d'arrivée : sans quoi un lead du week-end voyait J0, J+1 et
    J+2 s'écraser sur le même lundi. Seule la cadence ``reveil`` garde
    ``depart`` pour ancre (MRY30 le rétrodate exprès sur son créneau).
    Chaque touche vaut donc
    ``ancre + delai_jours + delai_minutes``, puis — si le gabarit porte une
    ``heure_cible`` — l'heure locale est REMPLACÉE par celle-ci, et enfin
    l'instant est recalé sur la fenêtre d'appel de la société
    (``horaires.prochain_creneau_appel``, MRY8) — sur la fenêtre de SON CANAL
    (07/09/2026) : un message dès ``message_heure_debut`` (08:30), un appel
    jamais avant ``appel_heure_debut`` (09:00). EXCEPTION pour les touches du
    JOUR MÊME (``delai_jours == 0`` sans ``heure_cible``) : elles s'enchaînent
    depuis l'ORIGINE ouvrable (``prochain_creneau_appel(depart,
    canal='whatsapp')``, l'ouverture du message d'identité) et non depuis
    l'heure brute d'arrivée, sans quoi un lead arrivé la nuit voyait ses trois
    premières touches écrasées sur la même minute d'ouverture. Une
    touche marquée
    ``dimanche_ok`` échappe à cette formule : elle est PLACÉE sur le premier
    dimanche atteignant ``depart + delai_jours``, à 16 h 30 (fenêtre
    dominicale 16 h-19 h du Protocole v3, ``horaires.prochain_dimanche``).
    ``due_date`` = date LOCALE de ``due_at`` : les filtres `scope` gardent
    leur grain jour.

    ÉCARTE (MRY4) le barreau ``dimanche_famille`` du suivi après devis quand
    le lead ne porte PAS l'étiquette « Décision à plusieurs » : le Guide v2.1
    le réserve aux dossiers décidés en famille.

    REFUSE (liste vide + note chatter) un lead ``ne_plus_contacter``, ``perdu``
    ou archivé — les trois cas où relancer serait une faute.

    Pose aussi ``Lead.relance_date`` sur l'échéance de la première touche (via
    ``sync_relance_activity``) : le Calendrier / « Ma file » reflètent la
    prochaine touche sans second système de rappel concurrent.

    Le CALCUL des échéances vit dans ``calculer_echeances_cadence`` (partagé
    avec l'aperçu du placement MRY30) : cette fonction ne fait qu'en
    matérialiser le résultat, si bien qu'aperçu et application ne peuvent pas
    dater deux choses différentes.

    CKP2 — MATÉRIALISATION RÉACTIVE (fondateur 2026-09-10) : cette fonction ne
    crée plus la cadence entière. Elle crée les touches DÉJÀ ÉCHUES (une
    cadence rétrodatée doit pouvoir montrer, et annuler, ce qui n'a pas eu
    lieu) PLUS la première encore à venir — et elle seule. Les suivantes
    naissent de l'ISSUE saisie, une par une
    (``materialiser_touche_suivante``). ``calculer_echeances_cadence`` reste la
    PARTITION complète : l'aperçu MRY30 annonce le plan entier, la
    matérialisation le suit. Chaque touche créée porte l'ancre
    ``cadence_depart`` pour que la J+5 tombe, des semaines plus tard, très
    exactement là où l'aperçu l'avait annoncée.

    CAD51 — ``exiger_confirmation`` (le chemin HUMAIN « Relancer la
    cadence ») : si démarrer cette cadence en ARRÊTAIT une autre, la demande
    est refusée (``CadenceRemplacementAConfirmer``, avant toute écriture)
    tant que ``motif_remplacement`` est vide ; avec un motif, l'arrêt passe
    par ``arreter_cadence`` comme un arrêt normal, sous ce motif. Sans
    ``exiger_confirmation`` (le moteur), le remplacement reste silencieux.

    CADV25 — ``reveil`` sur un lead jamais joint ni chiffré : liste vide, sans
    exception (``nombre_reveils_permis``). Sauf ``reveil_justifie`` (l'appelant
    établit l'historique : date donnée par le client, suivi d'un devis) et le
    chemin humain ``exiger_confirmation`` : une décision, pas un réveil d'office.

    CADV103 — ``reveil`` sur un lead pro : refusé, liste vide et une seule note ;
    le chemin humain reçoit le refus nommé (``CadenceActiveConflit``). Seule une
    date donnée par le client (``date_du_client``, veille au-delà d'un mois) pose
    son réveil daté, pro compris (CIQ508) : ce n'est pas un réveil d'office.

    Retourne la liste des ``RelanceEtape`` MATÉRIALISÉES de CETTE cadence
    (créées ou déjà existantes)."""
    from apps.parametres.models_relance import CadenceRelanceEtape

    from . import horaires
    from .cadence_plan import (
        _barreaux_ouverts,
        _q_plan_ouvert,
        _recaler_file,
        arreter_cadence,
    )

    if getattr(lead, 'ne_plus_contacter', False):
        return _refus_cadence(lead, user, 'lead marqué « ne plus contacter »')
    if getattr(lead, 'perdu', False):
        return _refus_cadence(lead, user, 'lead perdu')
    if getattr(lead, 'is_archived', False):
        return _refus_cadence(lead, user, 'lead archivé')
    if (cadence == 'reveil' and not date_du_client
            and getattr(lead, 'type_installation', None) in SEGMENTS_PRO):
        if exiger_confirmation:
            raise CadenceActiveConflit(f'{REFUS_REVEIL_PRO.capitalize()}.')
        if lead.activites.filter(body__contains=REFUS_REVEIL_PRO).exists():
            return []
        return _refus_cadence(lead, user, REFUS_REVEIL_PRO)

    deja = lead.relance_etapes.filter(cadence=cadence)
    if cadence == 'apres_devis' and devis is not None:
        deja = deja.filter(devis=devis)
    # TREADMILL-1538 (fondateur 15/09/2026) — l'idempotence porte sur le plan
    # OUVERT, jamais sur l'HISTORIQUE : des touches toutes closes (faites/
    # sautées/annulées) ne bloquent plus un (re)démarrage. C'est ce blocage
    # qui enfermait le lead TEST-16 : plan après-devis démarré en avance par
    # « préparer et envoyer », arrêté par « le client a répondu », puis
    # l'ENVOI RÉEL du devis restait muet (« déjà créé » → rien d'ouvert) et
    # le filet se re-posait à l'infini. Répare AUSSI « Arrêter la cadence »
    # puis « Relancer » (recette du 08/09), qui butait sur le même mur.
    # SUIVI E1 (30/09/2026) — seuls les BARREAUX du protocole sont un plan
    # ouvert : les gestes de VISITE (planifier, confirmer, débrief, devis
    # modifié) portent la cadence `apres_devis` sans en être. Les compter
    # rendait l'étape de visite comme « plan déjà en cours » et aucun suivi
    # de proposition ne démarrait.
    ouvertes_deja = list(
        deja.filter(_q_plan_ouvert())  # ACRM46 — prédicat partagé
        .order_by('ordre', 'due_date'))
    if ouvertes_deja:
        return ouvertes_deja

    # CADX — jamais deux cadences en parallèle (voir le bandeau plus haut).
    # CAD51 — `set` : le tri Meta (`ordre`, `due_date`) entre dans le SELECT
    # DISTINCT et répète la clé (« Cadence reveil, reveil arrêtée »).
    actives = sorted(set(
        lead.relance_etapes.filter(statut=RelanceEtape.Statut.A_FAIRE)
        .exclude(cadence=cadence)
        .values_list('cadence', flat=True)))
    if actives:
        prio = _PRIORITE_CADENCE.get(cadence, 1)
        bloquantes = sorted(
            c for c in actives if _PRIORITE_CADENCE.get(c, 1) >= prio)
        if bloquantes:
            raise CadenceActiveConflit(
                'Une seule cadence à la fois : la cadence '
                f'« {bloquantes[0]} » est déjà active sur ce lead — '
                'arrêtez-la d’abord (« Arrêter la cadence »).')
        motif_humain = (motif_remplacement or '').strip()
        if exiger_confirmation and not motif_humain:
            # CAD51 — jamais un arrêt silencieux depuis la fiche : on refuse
            # AVANT toute écriture, en nommant ce qui serait arrêté.
            apercu = apercu_remplacement_cadence(lead, cadence, devis=devis)
            if apercu is not None:
                raise CadenceRemplacementAConfirmer(
                    message_remplacement_cadence(apercu), apercu=apercu)
        if motif_humain:
            # CAD51 — l'arrêt confirmé est un arrêt NORMAL : même fonction,
            # le motif de l'humain en tête, le remplacement nommé à la suite.
            motif = (f'{motif_humain} (remplacée par la cadence '
                     f'« {_libelle_cadence(cadence)} »)')
        else:
            motif = f'remplacée par la cadence « {cadence} »'
        arreter_cadence(lead, user=user, motif=motif, cadences=actives)

    gabarits = CadenceRelanceEtape.cadence_pour(lead.company, cadence)
    if not gabarits:
        return []

    ancre = _normaliser_depart(depart)
    echeances = calculer_echeances_cadence(
        lead, cadence, ancre, gabarits=gabarits,
        reveil_justifie=reveil_justifie or exiger_confirmation or date_du_client)
    # CKP2 (fondateur 2026-09-10, décision (3) « CADENCE RÉACTIVE ») — on ne
    # programme QUE le prochain geste. Les trois appels J0 créés d'avance
    # tombaient tous les trois dans la file même quand le premier avait suffi.
    # Sont matérialisées : les touches DÉJÀ ÉCHUES (une cadence rétrodatée —
    # reprise MRY23, placement MRY30 — doit pouvoir les annuler et montrer ce
    # qui n'a pas eu lieu) PLUS la première encore à venir, et elle seule. La
    # suite naît de l'ISSUE, dans ``materialiser_touche_suivante``.
    # EXCEPTION `reveil` : les deux réveils J30/J60 du PARKING (MRY11) ne sont
    # pas un protocole de gestes qui s'enchaînent — ce sont les deux alarmes
    # d'un dossier mis de côté, et la décision fondateur (3) vise les trois
    # appels J0 de la prise de contact, pas elles. `cloturer_cadence` refuse
    # d'ailleurs de clore une cadence `reveil` : elle n'a aucune mécanique de
    # clôture pour faire naître la seconde. Elles restent posées ensemble.
    maintenant = timezone.now()
    reactive = cadence != 'reveil'
    a_creer = []
    for rang, (gabarit, echeance) in enumerate(echeances):
        a_creer.append((rang, gabarit, echeance))
        if reactive and echeance >= maintenant:
            break
    # COCKPIT-CONTRÔLE — ``due_initial_at`` posée ICI : un ``bulk_create`` ne
    # passe pas par ``RelanceEtape.save``, qui la pose pour tout le reste.
    etapes = [
        RelanceEtape(
            company=lead.company, lead=lead, cadence=cadence,
            ordre=gabarit.ordre, due_at=echeance, due_initial_at=echeance,
            due_date=echeance.astimezone(horaires.CASABLANCA).date(),
            canal=_canal_effectif(gabarit), libelle=gabarit.libelle,
            template_cle=getattr(gabarit, 'template_cle', '') or '',
            devis=devis, cadence_depart=ancre,
        )
        for _rang, gabarit, echeance in a_creer
    ]
    if not etapes:
        # Tous les barreaux de la cadence ont été écartés (cas limite : une
        # société dont la cadence ne contient QUE la touche réservée).
        return []
    if cadence == 'reveil':
        _adapter_gabarits_reveil(lead, etapes)
    try:
        with transaction.atomic():
            RelanceEtape.objects.bulk_create(etapes)
    except IntegrityError:
        # ACRM55 — le barreau est DÉJÀ ouvert (contrainte) : on relit
        # l'existant, sans seconde note ni 500.
        return _barreaux_ouverts(lead, cadence, devis)
    # SUIVI E1 — les barreaux de CETTE cadence, jamais les gestes de visite
    # qui partagent sa cadence.
    resultats = list(
        lead.relance_etapes.filter(cadence=cadence).exclude(q_visite())
        .order_by('ordre', 'due_date'))
    if devis is not None:
        resultats = [e for e in resultats if e.devis_id == devis.pk]

    premiere = resultats[0]
    quand = (premiere.due_at.astimezone(horaires.CASABLANCA)
             .strftime('%d/%m/%Y à %H:%M') if premiere.due_at
             else str(premiere.due_date))
    # FG28/MRY19 — note SYSTÈME (``user=None``), pas l'utilisateur qui a
    # déclenché l'initialisation : DÉMARRER une cadence n'est pas AVOIR
    # contacté le lead. Avec ``user`` posé ici, le récepteur QJ7 la traitait
    # comme un premier contact manuel et avançait NEW → CONTACTED (+ stampait
    # ``first_contacted_at``) dès la création — avant qu'un humain n'ait
    # réellement appelé/écrit. Même motif que ``_refus_cadence`` ci-dessus.
    # CKP2 — la note annonce le PLAN COMPLET (la partition, `len(echeances)`),
    # pas le nombre de lignes matérialisées : « 1 touche » sur un protocole de
    # onze aurait fait croire à un plan tronqué. Le plan est annoncé, la
    # matérialisation suit les issues.
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE,
        body=f'Plan de relance initialisé — cadence « {cadence} » '
             f'({len(echeances)} touche(s) prévue(s), première le {quand}).')

    # ACRM37 — LE recalage unique (``_recaler_file``) : une ancienne
    # ``relance_date`` déjà passée n'est plus conservée — le lead n'apparaît
    # plus « en retard » alors que sa première touche est à venir.
    _recaler_file(lead, user)
    # CADV81 (D-CADV-3, remplace VALID1 et CAD57) — le plan après-devis POSE la
    # validité de la proposition (si vide) : le réglage société depuis l'envoi,
    # pour tous, jamais lue sur ses barreaux. Les messages « validité de la
    # proposition » cessent d'omettre leur phrase. Frontière M3 : écriture via
    # la façade services de ventes.
    if cadence == 'apres_devis' and devis is not None:
        try:
            from apps.ventes.services import jours_validite_societe, poser_validite_devis
            validite = _validite_selon_financement(devis)
            motif = f"{jours_validite_societe(lead.company)} jours depuis l'envoi"
            # AGR523 / CIQ510 — la note garde le contexte d'une subvention en
            # instruction ou d'une attente d'accord (la date reste la même).
            if not (lead_finance_a_credit(lead)
                    or lead_financement_pro_declare(lead)):
                if lead_en_attente_d_accord(lead):
                    motif = MOTIF_VALIDITE_ATTENTE
                elif lead_dossier_subvention_en_instruction(lead):
                    motif = MOTIF_VALIDITE_SUBVENTION
            if poser_validite_devis(devis, validite):
                journal_systeme(
                    company=lead.company, lead=lead,
                    kind=LeadActivity.Kind.NOTE,
                    body=f'Validité posée au {validite:%d/%m/%Y} — {motif}.')
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning('%s : échec ignoré (dégradé)', 'initialiser_plan_relance', exc_info=True)
    return resultats


#: CIQ510 — la fin de la note quand la validité vient d'une attente d'accord.
MOTIF_VALIDITE_ATTENTE = "en attente d'un accord (réglage société)"
