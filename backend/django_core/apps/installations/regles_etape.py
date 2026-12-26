"""Chantiers L5, lot 3 — règles d'étape décidées par Reda le 23/12/2026.

Module à part : ``services.py`` et ``views/installation.py`` sont des murs
(≥ 2 000 lignes). Rien ici n'écrit ``Installation.statut`` : tout passage se
fait par ``services.changer_statut_chantier`` (gardes et effets de l'étape).
"""
from .models import Installation

Statut = Installation.Statut

# ── ACHT1908 (D-CHL5-17) — « Matériel commandé » exige un bon ENVOYÉ ────────
RAISON_BON_AU_BROUILLON = (
    "Le chantier reste à l'étape « Signé » : un bon de commande au brouillon "
    "ne suffit pas. Il passera à « Matériel commandé » quand un bon de "
    "commande fournisseur de ce chantier sera envoyé.")
STATUT_BON_BROUILLON = 'brouillon'


def bon_envoye_existe(installation):
    """Un bon de commande fournisseur de CE chantier est-il envoyé (ou déjà
    reçu) ? Annulés et brouillons ne comptent pas. Lu par le sélecteur des
    achats, borné à la société du chantier."""
    from apps.achats.selectors import bcf_du_chantier
    return any(bon['statut'] != STATUT_BON_BROUILLON
               for bon in bcf_du_chantier(installation))


def raison_a_lire(installation, user):
    """ACHT1908 — pourquoi un chantier « Signé » y reste tant que ses bons sont
    au brouillon, déduit des données ; ``None`` dans tous les autres cas."""
    from apps.achats.selectors import bcf_du_chantier

    from . import services
    Statut = installation.Statut
    if installation.annule or Installation.canonical_statut(installation.statut) != Statut.SIGNE:
        return None
    bons = bcf_du_chantier(installation)
    if not bons or any(bon['statut'] != STATUT_BON_BROUILLON for bon in bons):
        return None
    raisons = services._raisons_transition(
        installation, Statut.MATERIEL_COMMANDE, user, None, None)
    return ' ; '.join(raisons) if raisons else RAISON_BON_AU_BROUILLON


def avancer_apres_commande(installation, user):
    """Après ``commander-besoin`` (des bons au BROUILLON viennent de naître) :
    le chantier « Signé » ne passe à « Matériel commandé » que si un bon de ce
    chantier est déjà ENVOYÉ. Ne lève jamais ; rend la raison (texte) pour
    laquelle il n'avance pas, ou None.

    Une garde de l'étape (étape bloquante, site professionnel…) garde sa
    propre phrase, dite en premier comme avant."""
    from . import services
    if Installation.canonical_statut(installation.statut) != Statut.SIGNE:
        return None
    raisons = services._raisons_transition(
        installation, Statut.MATERIEL_COMMANDE, user, None, None)
    if raisons:
        return ' ; '.join(raisons)
    if not bon_envoye_existe(installation):
        return RAISON_BON_AU_BROUILLON
    _avance, raison = services.avancer_materiel_commande_si_couvert(
        installation, user, exiger_couverture=False)
    return raison


# ── ACHT1500 (D-CHL5-21) — le Directeur saute des étapes par passe-outre ────
EFFET_SAUT = (
    "Le chantier traversera dans l'ordre : {etapes}. Chaque étape produira "
    "ses effets (dates, jalons, stock sorti à « Installé », parc et garantie "
    "à « Réceptionné ») et le saut sera inscrit à l'historique du chantier.")
SAUT_ARRETE = "Saut arrêté à l'étape « {etape} » : {raisons} Rien n'a été modifié."


#: Décision de Reda (25/12/2026) — le motif du passe-outre est FACULTATIF :
#: tracé au journal s'il est écrit (corps, ``motif_passe_outre``), jamais
#: exigé. Aucun 409 ne le demande plus.
CHAMP_MOTIF_SAUT = 'motif_passe_outre'


def motif_du_saut(request):
    """Le motif écrit par le Directeur (corps, ``motif_passe_outre``)."""
    corps = getattr(request, 'data', None)
    return str(corps.get(CHAMP_MOTIF_SAUT) or '').strip() if hasattr(
        corps, 'get') else ''


def _libelle(statut):
    return str(dict(Statut.choices).get(statut, statut))


def etapes_du_saut(etat_avant, nouveau_statut, ordre=None):
    """Les statuts canoniques qu'un saut EN AVANT de plus d'un rang traverse,
    cible comprise, dans l'ordre de l'entonnoir de la société (le même que
    ``services.raison_machine_etats``). Liste vide quand il n'y a pas de
    saut en avant : pas adjacent, recul, chantier annulé, statut inconnu."""
    from . import services
    if getattr(etat_avant, 'annule', False):
        return []
    depart = Installation.canonical_statut(etat_avant.statut)
    cible = Installation.canonical_statut(nouveau_statut)
    if ordre is None:
        ordre = services._ordre_statuts_effectif(etat_avant.company)
    if depart not in ordre or cible not in ordre:
        ordre = list(Installation.STATUT_ORDER)
    if depart not in ordre or cible not in ordre:
        return []
    i, j = ordre.index(depart), ordre.index(cible)
    return ordre[i + 1:j + 1] if j - i > 1 else []


# ── Rejeu des droits (P42-04) — le RECUL de plusieurs étapes, même règle ────
EFFET_RECUL = (
    "Le chantier reculera dans l'ordre : {etapes}. Chaque recul produira les "
    "mêmes effets qu'un recul pas à pas et sera inscrit à l'historique du "
    "chantier.")


def etapes_du_recul(etat_avant, nouveau_statut, ordre=None):
    """Les statuts qu'un RECUL de plus d'un rang traverse, cible comprise,
    dans l'ordre du recul. Liste vide sinon (mêmes exclusions que le saut ;
    un Clôturé se rouvre par son propre verrou, jamais ici)."""
    from . import services
    if getattr(etat_avant, 'annule', False):
        return []
    depart = Installation.canonical_statut(etat_avant.statut)
    cible = Installation.canonical_statut(nouveau_statut)
    if ordre is None:
        ordre = services._ordre_statuts_effectif(etat_avant.company)
    if depart not in ordre or cible not in ordre:
        ordre = list(Installation.STATUT_ORDER)
    if (depart not in ordre or cible not in ordre
            or depart == Statut.CLOTURE):
        return []
    i, j = ordre.index(depart), ordre.index(cible)
    return ordre[j:i][::-1] if i - j > 1 else []


def trajet(etat_avant, nouveau_statut, ordre=None):
    """``(etapes, recul)`` d'un changement de plus d'un rang, en avant ou en
    arrière ; ``([], False)`` pour un pas adjacent ou un cas fermé.
    ``ordre`` : l'entonnoir de la société déjà lu par l'appelant."""
    etapes = etapes_du_saut(etat_avant, nouveau_statut, ordre)
    if etapes:
        return etapes, False
    etapes = etapes_du_recul(etat_avant, nouveau_statut, ordre)
    return etapes, bool(etapes)


def effet_du_trajet(etapes, recul, sans_bon=False):
    if recul:
        return EFFET_RECUL.format(etapes=', '.join(_libelle(e) for e in etapes))
    return effet_du_saut(etapes, sans_bon)


def motif_ou_refus(etapes, recul, sans_bon, request):
    """Pour un trajet de plusieurs rangs : rend le motif écrit (``''`` s'il
    n'y en a pas — il est facultatif) quand le Directeur passe outre
    (en-tête) ; None quand le passe-outre n'est pas accordé (le pas refusé
    sera servi marqué). Ne refuse plus rien : le nom est gardé pour ses
    appelants."""
    from core import passe_outre
    if not etapes or not passe_outre.accorde(request):
        return None
    return motif_du_saut(request)


#: Critique du serveur (tour 2) — le saut qui enjambe « Matériel commandé »
#: sans bon envoyé l'annonce au Directeur et l'inscrit.
EFFET_SAUT_SANS_BON = (" Aucun bon de commande fournisseur de ce chantier "
                       "n'est envoyé : ce sera inscrit aussi.")
GESTE_SAUT_SANS_BON = ' ; aucun bon de commande fournisseur envoyé'


def saut_sans_bon(etat_avant, etapes):
    """Le saut traverse-t-il « Matériel commandé » depuis « Signé » sans bon
    de commande fournisseur envoyé ?"""
    return bool(etapes) and passage_manuel_sans_bon(etat_avant, etapes[0])


def effet_du_saut(etapes, sans_bon=False):
    """La conséquence annoncée au Directeur avant son oui."""
    return (EFFET_SAUT.format(etapes=', '.join(_libelle(e) for e in etapes))
            + (EFFET_SAUT_SANS_BON if sans_bon else ''))


def _sauter(installation, etapes, nouveau_statut, request, etat_avant, motifs,
            sans_bon=False, motif='', recul=False, depart=None):
    """Traverse CHAQUE étape par ``services.changer_statut_chantier`` (gardes
    et effets de chacune, rien de levé en silence), dans une transaction : une
    étape refusée annule tout le saut. Puis une ligne au journal d'activité et
    une note à l'historique du chantier."""
    from django.db import transaction

    from core import passe_outre

    from . import activity, services
    depart, recu, avant = depart or etat_avant.statut, None, etat_avant
    with transaction.atomic():
        for etape in etapes:
            dernier = etape == etapes[-1]
            cible = nouveau_statut if dernier else etape
            # L'étape configurée (``avancer-etape``) ne vaut que pour l'arrivée.
            options = motifs if dernier else {
                k: v for k, v in motifs.items()
                if k not in ('etape', 'champs_supplementaires')}
            try:
                recu = services.changer_statut_chantier(
                    installation, cible, request.user, etat_avant=avant, **options)
            except services.TransitionRefusee as exc:
                raise services.TransitionRefusee([SAUT_ARRETE.format(
                    etape=_libelle(etape), raisons=' ; '.join(exc.raisons))])
            avant = None  # l'étape suivante relit l'état que celle-ci a écrit
        noms = ', '.join(_libelle(e) for e in etapes)
        geste = (f"{'Recul' if recul else 'Saut'} du chantier "
                 f'{installation.reference} de '
                 f'« {_libelle(Installation.canonical_statut(depart))} » à '
                 f'« {_libelle(etapes[-1])} » (étapes '
                 f"{'reculées' if recul else 'traversées'} dans "
                 f"l'ordre : {noms})"
                 + (GESTE_SAUT_SANS_BON if sans_bon else ''))
        passe_outre.tracer(
            installation, geste, request=request,
            changes=[{'field': 'statut', 'old': depart, 'new': nouveau_statut}],
            motif=motif)
        activity.log_note(installation, request.user,
                          _note_du_geste(geste, motif))
    return recu


# ── ACHT1531 (Reda 24/12/2026) — le passage MANUEL exige aussi un bon envoyé ─
RAISON_PASSAGE_SANS_BON = (
    "Passage à « Matériel commandé » refusé : aucun bon de commande "
    "fournisseur de ce chantier n'est envoyé. Créez le bon de commande depuis "
    "l'approvisionnement du chantier puis envoyez-le au fournisseur : le "
    "chantier passera alors de lui-même à « Matériel commandé ».")
EFFET_PASSAGE_SANS_BON = (
    "Le chantier passera à « Matériel commandé » sans bon de commande "
    "fournisseur envoyé ; ce sera inscrit à l'historique du chantier.")
GESTE_PASSAGE_SANS_BON = ('Passage du chantier {reference} à « Matériel '
                          'commandé » sans bon de commande fournisseur envoyé')


def passage_manuel_sans_bon(etat_avant, nouveau_statut):
    """Vrai pour un pas « Signé » → « Matériel commandé » demandé à la main
    alors qu'aucun bon de commande fournisseur de ce chantier n'est envoyé
    (un seul suffit). Un chantier annulé garde le refus de la machine
    d'états."""
    return (not getattr(etat_avant, 'annule', False)
            and Installation.canonical_statut(etat_avant.statut) == Statut.SIGNE
            and Installation.canonical_statut(nouveau_statut)
            == Statut.MATERIEL_COMMANDE
            and not bon_envoye_existe(etat_avant))


def garder_passage_manuel_sans_bon(installation, etat_avant, nouveau_statut,
                                   request):
    """Refuse (409 rangé sous ``statut``, marqué passable outre pour un
    Directeur) le passage manuel sans bon envoyé. Rend vrai quand un
    Directeur passe outre : l'appelant l'inscrit APRÈS le passage réussi."""
    from core import passe_outre
    if not passage_manuel_sans_bon(etat_avant, nouveau_statut):
        return False
    if not passe_outre.accorde(request):
        raise passe_outre.refus({'statut': [RAISON_PASSAGE_SANS_BON]}, request,
                                effet=EFFET_PASSAGE_SANS_BON)
    return True


def _tracer_passage_sans_bon(installation, request):
    from core import passe_outre

    from . import activity
    geste = GESTE_PASSAGE_SANS_BON.format(reference=installation.reference)
    passe_outre.tracer(installation, geste, request=request)
    activity.log_note(installation, request.user,
                      f'{passe_outre.PREFIXE_JOURNAL} : {geste}.')


def _note_du_geste(geste, motif):
    """La ligne du fil d'un saut ou d'un recul : UN seul point final, que le
    motif écrit en porte déjà un ou non (ACHT1982)."""
    from core import passe_outre

    from .carte_chantier import phrase_finie
    return phrase_finie(f'{passe_outre.PREFIXE_JOURNAL} : {geste}'
                        + (f' — motif : {motif}' if motif else ''))


def changer_ou_sauter(installation, nouveau_statut, request, *, etat_avant,
                      **motifs):
    """Le changement de statut du PATCH : un pas par le service, ou — pour un
    Directeur qui a confirmé « Passer outre » — un saut en avant étape par
    étape. ACHT1531 : le pas manuel « Signé » → « Matériel commandé » exige
    un bon de commande envoyé (``garder_passage_manuel_sans_bon``). Tout
    refus sort en 409 rangé sous ``statut`` ; seul le refus « un
    pas à la fois » d'un saut en avant est marqué passable outre (et pour un
    Directeur seulement : ``passe_outre.marquer``)."""
    from core import passe_outre
    from core.conflit_etat import ConflitEtat

    from . import services
    etapes, recul = trajet(etat_avant, nouveau_statut)
    sans_bon_saut = not recul and saut_sans_bon(etat_avant, etapes)
    motif = motif_ou_refus(etapes, recul, sans_bon_saut, request)
    saute = motif is not None
    try:
        if saute:
            return _sauter(installation, etapes, nouveau_statut, request,
                           etat_avant, motifs, sans_bon_saut, motif, recul)
        sans_bon = garder_passage_manuel_sans_bon(
            installation, etat_avant, nouveau_statut, request)
        recu = services.changer_statut_chantier(
            installation, nouveau_statut, request.user, etat_avant=etat_avant,
            **motifs)
        if sans_bon:
            _tracer_passage_sans_bon(installation, request)
        return recu
    except services.TransitionRefusee as exc:
        corps = {'statut': exc.raisons}
        if etapes and not saute:
            corps = passe_outre.marquer(
                corps, request,
                effet=effet_du_trajet(etapes, recul, sans_bon_saut))
        raise ConflitEtat(corps)


def avancer_par_etape(installation, statut_cible, request, **options):
    """Critique du serveur (tour 2) — ``avancer-etape`` : le pas « Signé » →
    « Matériel commandé » y exige le même bon envoyé que le PATCH (même 409,
    même passe-outre du Directeur, inscrit après le passage)."""
    from core import passe_outre
    from core.conflit_etat import ConflitEtat

    from . import services
    # Rejeu des droits (P42-04) — plusieurs rangs, en avant comme en arrière :
    # même refus marqué pour le Directeur, même passe-outre.
    etapes, recul = trajet(installation, statut_cible)
    sans_bon_saut = not recul and saut_sans_bon(installation, etapes)
    motif = motif_ou_refus(etapes, recul, sans_bon_saut, request)
    if motif is not None:
        return _sauter(installation, etapes, statut_cible, request, None,
                       options, sans_bon_saut, motif, recul,
                       depart=installation.statut)
    if etapes:
        raison = services.raison_machine_etats(installation, statut_cible)
        corps = passe_outre.marquer(
            {'statut': [raison]}, request,
            effet=effet_du_trajet(etapes, recul, sans_bon_saut)) if raison else {}
        # Marqué pour le seul Directeur ; l'équipe garde le refus d'aujourd'hui
        # de sa route (levé par le service d'écriture ci-dessous).
        if passe_outre.CLE in corps:
            raise ConflitEtat(corps)
    sans_bon = garder_passage_manuel_sans_bon(
        installation, installation, statut_cible, request)
    recu = services.changer_statut_chantier(
        installation, statut_cible, request.user, **options)
    if sans_bon:
        _tracer_passage_sans_bon(installation, request)
    return recu


# ── ACHT1428 — pas de PV de réception avant l'étape « Installé » ────────────
RAISON_PV_AVANT_INSTALLE = (
    "Le PV de réception ne peut pas encore être émis : le chantier est à "
    "l'étape « {etape} » et la pose n'est pas terminée. Passez d'abord le "
    "chantier à l'étape « Installé ».")
EFFET_PV_AVANT_INSTALLE = (
    "Le PV de réception sera émis alors que le chantier n'est pas encore à "
    "l'étape « Installé ».")


def raison_pv_reception_avant_installe(installation):
    """La phrase qui refuse d'émettre le PV de réception (ce qui ne va pas,
    quelle étape manque), ou None à partir de l'étape « Installé ». Un statut
    hors entonnoir n'est jamais refusé ici (rien n'est deviné)."""
    canon = Installation.canonical_statut(installation.statut)
    ordre = list(Installation.STATUT_ORDER)
    if canon not in ordre or ordre.index(canon) >= ordre.index(Statut.INSTALLE):
        return None
    return RAISON_PV_AVANT_INSTALLE.format(etape=_libelle(canon))


def _geste_pv_avant_installe(installation):
    return (f'Émission du PV de réception du chantier '
            f'{installation.reference} avant l\'étape « Installé »')


def refus_emission_pv_reception(installation, request=None):
    """Pour un chemin d'émission qui sert ses refus dans SA forme (les actes
    du dossier contractuel, ``apps/documents``) : ``(phrase, effet)`` quand
    l'émission du PV de réception est refusée, sinon None. Le passe-outre
    d'un Directeur (en-tête commun) laisse passer ; rien n'est inscrit ici :
    l'appelant appelle ``tracer_emission_pv_reception`` APRÈS l'émission
    réussie."""
    from core import passe_outre
    raison = raison_pv_reception_avant_installe(installation)
    if raison is None or passe_outre.accorde(request):
        return None
    return raison, EFFET_PV_AVANT_INSTALLE


def tracer_emission_pv_reception(installation, request=None, motif=''):
    """Après une émission RÉUSSIE du PV de réception : si elle a eu lieu avant
    « Installé » par passe-outre du Directeur, une ligne au journal
    d'activité, avec son ``motif``. Rend vrai quand la ligne est écrite."""
    from core import passe_outre
    if (raison_pv_reception_avant_installe(installation) is None
            or not passe_outre.accorde(request)):
        return False
    passe_outre.tracer(installation, _geste_pv_avant_installe(installation),
                       request=request, motif=motif or None)
    return True


def garder_emission_pv_reception(installation, request=None, user=None):
    """Pour tout autre chemin qui émettrait le PV de réception d'un chantier.

    Avant « Installé » : 409 en mots clairs (``ConflitEtat``), marqué passable
    outre pour un Directeur ; rejoué avec l'en-tête commun par un Directeur,
    l'émission passe et laisse une ligne au journal d'activité. À partir de
    « Installé » : ne fait rien. Rend vrai quand un passe-outre a servi."""
    from core import passe_outre
    raison = raison_pv_reception_avant_installe(installation)
    if raison is None:
        return False
    return passe_outre.franchir(
        {'detail': raison}, request=request, user=user, objet=installation,
        geste=_geste_pv_avant_installe(installation),
        effet=EFFET_PV_AVANT_INSTALLE)
