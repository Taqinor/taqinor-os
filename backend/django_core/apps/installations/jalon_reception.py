"""AARG46 — retour arrière d'un chantier réceptionné : symétrique de
``services.notifier_reception_solde_a_facturer`` (YSERV7). Module à part :
``services.py`` est un mur (≥ 2 000 lignes).

ACHT1514 — les jalons que les ÉTAPES atteignent (« Matériel commandé »,
« Installé ») et la tranche d'échéancier que chacun rend exigible."""

import logging

logger = logging.getLogger(__name__)

# ACSV113 — clé interne de ``custom_data`` (jamais écrivable par le PATCH).
CLE_RECEPTION_DEFAITE = 'date_reception_defaite'

# ADOC172 — statut canonique atteint → (phase du jalon, libellé).
_STATUT_JALON_SUIVI = {
    'materiel_commande': ('appro', 'Matériel commandé'),
    'installe': ('pose', 'Installation'),
}
#: ACHT1514 (D-CHL5-23) — clés d'échéance de la vente (``prochaines_echeances``,
#: ``cle`` sans son suffixe ``#n``) que l'étape rend EXIGIBLES : la tranche
#: matériel à « Matériel commandé ».
#: ACHT1533 (Reda 24/12/2026) — à « Installé », la SEULE tranche « mise en
#: service », quand l'échéancier en a une ; sinon rien (le solde reste dû à la
#: réception).
CLES_TRANCHE_PAR_PHASE = {
    'appro': ('materiel', 'livraison_materiel'),
    'pose': ('mise_en_service',),
}
#: ACHT1533 — champ de ``JalonProjet`` qui porte la CLÉ de l'échéance rendue
#: exigible (texte court, vide autorisé). Sa migration est portée par le lot
#: ``srv-terrain`` : tant qu'elle n'a pas atterri, rien n'est écrit ni lu.
CHAMP_CLE_ECHEANCE = 'cle_echeance'
TRANCHE_INTERMEDIAIRE = 'intermediaire'
TRANCHE_SOLDE = 'solde'
#: Types de facture admis par étape. La mise en service FERME le barème
#: commercial 40/50/10 : la vente la type alors « solde »
#: (``ventes.utils.echeancier._tranche_type``), et elle reste due à « Installé ».
TYPES_PAR_PHASE = {'appro': (TRANCHE_INTERMEDIAIRE,),
                   'pose': (TRANCHE_INTERMEDIAIRE, TRANCHE_SOLDE)}


def jalon_porte_la_cle():
    """Le modèle ``JalonProjet`` a-t-il déjà le champ ``cle_echeance`` ?"""
    from .models import JalonProjet
    return any(f.name == CHAMP_CLE_ECHEANCE
               for f in JalonProjet._meta.get_fields())


def cle_du_jalon(jalon):
    """La clé d'échéance que porte ``jalon`` ('' tant que le champ n'existe
    pas ou qu'il est vide)."""
    return getattr(jalon, CHAMP_CLE_ECHEANCE, None) or ''


def _porte_le_solde(jalon):
    return jalon.tranche_echeancier == TRANCHE_SOLDE and bool(cle_du_jalon(jalon))


def solde_deja_rappele(jalon):
    """Le solde que la réception réclamerait est la tranche « mise en service »
    déjà réclamée à « Installé » : un seul rappel pour une seule tranche."""
    if jalon.tranche_echeancier != TRANCHE_SOLDE or cle_du_jalon(jalon):
        return False
    return type(jalon).objects.filter(
        installation_id=jalon.installation_id, atteint=True, cle_echeance__gt='',
        tranche_echeancier=TRANCHE_SOLDE, rappel_facturation_envoye=True).exists()


def jalons_non_factures(jalons, user=None):
    """ACHT1533 — parmi des jalons atteints à tranche, ceux dont la tranche
    n'est PAS encore facturée : par CLÉ d'échéance quand le jalon la porte
    (encore « à venir » dans l'état de la vente), sinon par type de facture
    (``ventes.selectors.tranches_facturees``, verdict d'avant). Lots chargés
    une fois (APRF24) ; un jalon sans devis n'est jamais dû."""
    from apps.ventes.selectors import echeances_a_venir, tranches_facturees
    jalons = list(jalons)
    devis_de = [getattr(j.installation, 'devis', None) for j in jalons]
    facturees = tranches_facturees(devis_de)
    a_venir = echeances_a_venir(
        [d for j, d in zip(jalons, devis_de) if cle_du_jalon(j)], user)
    soldes = {j.installation_id for j in jalons if _porte_le_solde(j)}
    dus = []
    for jalon, devis in zip(jalons, devis_de):
        if devis is None:
            continue
        cle = cle_du_jalon(jalon)
        if (soldes and not cle and jalon.tranche_echeancier == TRANCHE_SOLDE
                and jalon.installation_id in soldes):
            continue  # la même tranche, déjà portée par sa clé à « Installé »
        if (cle not in a_venir.get(devis.pk, ()) if cle else
                jalon.tranche_echeancier in facturees.get(devis.pk, ())):
            continue
        dus.append(jalon)
    return dus


def echeance_exigible(installation, phase):
    """ACHT1514 / ACHT1533 — l'échéance de la vente que ``phase`` rend
    exigible : ``{'cle', 'type', ...}`` de la première échéance encore À
    FACTURER de cette étape, sinon None (pas de devis, échéancier sans cette
    tranche, tranche déjà facturée, devis remplacé). Lu par
    ``ventes.selectors.etat_vente`` ; jamais deviné, ne lève jamais.

    L'acompte et le « Solde » d'un barème ordinaire gardent leurs propres
    jalons ; la mise en service est posée ici, dernière tranche comprise
    (``TYPES_PAR_PHASE``)."""
    if not getattr(installation, 'devis_id', None):
        return None
    try:
        from apps.ventes.selectors import etat_vente
        echeances = etat_vente(installation.devis).get('prochaines_echeances') or []
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning('ACHT1514 — échéances du chantier %s illisibles',
                       installation.pk, exc_info=True)
        return None
    cles = CLES_TRANCHE_PAR_PHASE.get(phase, ())
    for echeance in echeances:
        if (str(echeance.get('cle') or '').split('#')[0] in cles
                and str(echeance.get('type') or '') in TYPES_PAR_PHASE.get(phase, ())):
            return echeance
    return None


def tranche_exigible(installation, phase):
    """Le type de tranche de ``echeance_exigible``, ou None."""
    echeance = echeance_exigible(installation, phase)
    return str(echeance['type']) if echeance else None


def _jour_reel_du_jalon(inst, phase, estampille):
    """Le jour RÉEL du jalon (règle de ``jours_reels``) : saisi ou constaté,
    jamais celui d'un clic ; ``None`` sinon, l'écran dit « à renseigner ».

    ``estampille`` : le champ que CE clic vient de remplir seul ; le journal ne
    porte pas encore ce passage, ``jours_reels`` le lirait comme une saisie."""
    from .jours_reels import (
        CHAMP_ESTAMPILLE, aujourd_hui_local, dates_dites_au_client, jours_reels_de_pose,
    )
    from .models import Installation
    Statut = Installation.Statut
    if phase == 'pose':
        premier, dernier = jours_reels_de_pose(
            inst.company, [inst.pk]).get(inst.pk, (None, None))
        # ``dernier`` : un jour pointé sur site ; sans lui, la date du chantier.
        saisi = None if estampille == CHAMP_ESTAMPILLE[Statut.INSTALLE] else premier
        return dernier or saisi
    if estampille == CHAMP_ESTAMPILLE[Statut.MATERIEL_COMMANDE]:
        from apps.achats.selectors import date_de_commande_du_chantier
        jour = date_de_commande_du_chantier(inst)
        return jour if jour and jour <= aujourd_hui_local() else None
    return dates_dites_au_client(inst)[Statut.MATERIEL_COMMANDE][0]


def publier_jalon_statut(inst, canon_old, canon_new, user, estampille=None):
    """ADOC172 — à l'ARRIVÉE à ``materiel_commande`` / ``installe``, atteint le
    jalon de phase correspondant (``appro`` / ``pose``) puis le publie au suivi
    client par ``synchroniser_jalon_portail`` (même primitive que la réception).
    Idempotent (contrainte unique installation+phase) ; un retour en arrière
    n'atteint rien de nouveau ; best-effort, ne bloque jamais la transition.
    AARG46 — le retour avant RÉCEPTIONNÉ défait le jalon RÉCEPTION.

    ACHT1514 (D-CHL5-23) — le MÊME jalon porte la tranche de l'échéancier que
    l'étape rend exigible (``tranche_exigible``), posée dans la MÊME écriture
    (une ligne par phase, AUD321), puis le rappel « à facturer » part une
    fois (``notifier_jalon_a_facturer``, verrou d'idempotence YSERV7). Un
    recul défait le jalon (``defaire_jalons_quittes``) : une tranche d'un
    jalon non atteint n'est plus exigible.

    La date du jalon est un jour réel ou rien (``_jour_reel_du_jalon``)."""
    from django.db import transaction

    from . import services
    from .models import JalonProjet

    defaire_jalons_quittes(inst, canon_old, canon_new)  # AARG46, ACSV3
    if canon_new == canon_old or canon_new not in _STATUT_JALON_SUIVI:
        return None
    phase, libelle = _STATUT_JALON_SUIVI[canon_new]
    echeance = echeance_exigible(inst, phase)
    tranche = str(echeance['type']) if echeance else None
    try:
        with transaction.atomic():
            jalon, _ = JalonProjet.obtenir_ou_creer_phase(
                inst, phase,
                defaults={'company': inst.company, 'libelle': libelle})
            champs = []
            if not jalon.atteint:
                jalon.atteint = True
                champs.append('atteint')
            if jalon.date_reelle is None:
                jalon.date_reelle = _jour_reel_du_jalon(inst, phase, estampille)
                if jalon.date_reelle:
                    champs.append('date_reelle')
            if tranche and not jalon.tranche_echeancier:
                jalon.tranche_echeancier = tranche
                champs.append('tranche_echeancier')
            if tranche and jalon_porte_la_cle() and not cle_du_jalon(jalon):
                # ACHT1533 — la clé de SON échéance, dans la même écriture.
                setattr(jalon, CHAMP_CLE_ECHEANCE, str(echeance['cle']))
                champs.append(CHAMP_CLE_ECHEANCE)
            if champs:
                jalon.save(update_fields=champs)
        services.synchroniser_jalon_portail(jalon, user)
        services.notifier_jalon_a_facturer(jalon, user)
        return phase
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning('ADOC172 — jalon %s du chantier %s non publié',
                       phase, inst.pk, exc_info=True)
        return None


def defaire_jalons_quittes(installation, canon_old, canon_new):
    """Recul de statut ⇒ les jalons des statuts QUITTÉS vers l'arrière ne sont
    plus atteints, ici et au portail (AARG46 : RÉCEPTION, plus de solde « à
    facturer » ; ACSV3 : POSE quittant « Installé », APPRO quittant « Matériel
    commandé »). Un nouveau passage les réatteint (même ligne, AUD321) ; un
    pas en avant (RÉCEPTIONNÉ → CLÔTURÉ) ne défait rien.

    Rend vrai si un jalon a été défait."""
    from apps.portail import services as portail_services

    from .models import Installation, JalonProjet

    Statut, Phase = Installation.Statut, JalonProjet.Phase
    table = {Statut.RECEPTIONNE: Phase.RECEPTION, Statut.INSTALLE: Phase.POSE,
             Statut.MATERIEL_COMMANDE: Phase.APPRO}
    ordre = Installation.STATUT_ORDER
    if canon_old not in ordre or canon_new not in ordre:
        return False
    quittes = ordre[ordre.index(canon_new) + 1:ordre.index(canon_old) + 1]
    if Statut.RECEPTIONNE in quittes:
        _defaire_dates_reception(installation)
    jalons = list(JalonProjet.objects.filter(
        installation=installation, atteint=True,
        phase__in=[table[s] for s in quittes if s in table]))
    for jalon in jalons:
        jalon.atteint = False
        jalon.save(update_fields=['atteint'])
        portail_services.upsert_jalon_chantier(
            installation.company, installation.id, jalon.phase, jalon.libelle)
    return bool(jalons)


def _defaire_dates_reception(installation):
    """ACSV31 — recul depuis « Réceptionné » : ``date_reception`` et
    ``date_reception_definitive`` remises à nul (le diff du chatter les trace),
    l'ancienne réception gardée dans ``custom_data[CLE_RECEPTION_DEFAITE]``
    pour recaler le parc à la prochaine réception (``_apply_reception_handover``)."""
    from . import activity
    ancienne = installation.date_reception
    if ancienne is None and installation.date_reception_definitive is None:
        return
    if ancienne is not None:
        installation.custom_data = {**(installation.custom_data or {}),
                                    CLE_RECEPTION_DEFAITE: ancienne.isoformat()}
        activity.log_note(installation, None, f'Réception du {ancienne:%d/%m/%Y} défaite.')
    installation.date_reception = installation.date_reception_definitive = None
    installation.save(update_fields=['date_reception', 'date_reception_definitive', 'custom_data'])
