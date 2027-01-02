"""T7-4 — le dossier réseau (loi 82-21) : « Non concerné » dit par quelqu'un, ou
rien de renseigné.

``non_concerne`` est la valeur de départ de ``regime_8221`` ET de
``dossier_statut`` : seule, elle ne dit pas si quelqu'un a répondu. Dès qu'un
PATCH de la fiche ENVOIE l'une des deux clés à ``non_concerne`` (l'écran
n'envoie que les champs modifiés), ``custom_data[CLE_NON_CONCERNE]`` le
retient ; toute autre valeur envoyée le retire. Même procédé que l'estampille
de ``date_de_pose`` : clé interne, jamais écrivable par le client.

La phrase servie partout (fiche, carte, Matériel, Planning, Réception) vient de
``carte_chantier.verdict_du_dossier``."""
from .models import Installation

#: Clé interne de ``custom_data`` (jamais écrivable par le PATCH).
CLE_NON_CONCERNE = 'dossier_non_concerne'
_CLES = ('regime_8221', 'dossier_statut')
_NON_CONCERNE = 'non_concerne'

#: Ce que l'écran et la porte de la Réception demandent tant que rien n'est parti.
DOSSIER_A_DEPOSER = 'dossier à déposer'


def dit_non_concerne(installation):
    """Vrai si quelqu'un a répondu « Non concerné » et que ni le régime ni le
    statut du dossier ne disent autre chose depuis."""
    marque = installation.custom_data
    return (isinstance(marque, dict) and marque.get(CLE_NON_CONCERNE) is True
            and installation.regime_8221 == Installation.Regime8221.NON_CONCERNE
            and installation.dossier_statut == Installation.DossierStatut.NON_CONCERNE)


def regler_patch_dossier(champs, ancien):
    """Pose ou retire la marque selon ce que le PATCH envoie (``champs``
    validés, modifiés sur place) ; sans l'une des deux clés, rien ne bouge."""
    envoyes = [champs[c] for c in _CLES if c in champs]
    if not envoyes:
        return
    donnees = dict(champs.get('custom_data', ancien.custom_data) or {})
    donnees.pop(CLE_NON_CONCERNE, None)
    if all(v == _NON_CONCERNE for v in envoyes):
        donnees[CLE_NON_CONCERNE] = True
    if donnees != (champs.get('custom_data', ancien.custom_data) or {}):
        champs['custom_data'] = donnees or None


def lire_statut(installation):
    """``dossier_statut`` pour le journal : ``None`` (« — ») tant que rien n'est
    renseigné, pour que « Non concerné » laisse une ligne quand on le dit."""
    if installation.dossier_statut == _NON_CONCERNE and not dit_non_concerne(installation):
        return None
    return installation.dossier_statut


def dossier_depose(statut, refuse):
    """PUBLIC — D-CHL5-97 : le dossier 82-21 est-il parti chez l'autorité ?
    « Déposé » et les statuts qui le suivent. « À déposer » (dont un dossier
    « En constitution », référence ou non) et un dossier refusé : non. SEULE
    règle qui dit si la pièce est remise ; l'écran « Pièces à fournir » et la
    porte de la Réception la lisent tous deux par ``piece_de_remise``."""
    Statut = Installation.DossierStatut
    return not refuse and statut in (
        Statut.DEPOSE, Statut.APPROUVE, Statut.COMPTEUR_POSE)


def piece_de_remise(installation):
    """La pièce « Dossier réglementaire loi 82-21 » du pack de remise (écran
    Réception). Obligatoire seulement si le régime l'exige ; AGR625 — la
    « déclaration hors réseau » (art. 3, modalités non sourcées) est
    facultative. Présente : un dossier déposé (``dossier_depose``), ou « Non
    concerné » dit par quelqu'un ; un dossier refusé, jamais (CIQ617). Une
    référence seule ne suffit pas : ``detail`` dit alors ce qui reste à faire.
    Rien de renseigné : « à renseigner », jamais « Non concerné »."""
    from .carte_chantier import verdict_du_dossier
    from .services import (
        RAISON_DOSSIER_REFUSE, REFERENCE_DECLARATION_HORS_RESEAU,
        etat_dossier_8221,
    )
    Regime, Statut = Installation.Regime8221, Installation.DossierStatut
    statut, refuse, resume = etat_dossier_8221(installation)
    ok, detail = verdict_du_dossier(statut, refuse, dit_non_concerne(installation))
    reference = resume.get('reference')
    hors_reseau = installation.regime_8221 == Regime.DECLARATION_HORS_RESEAU
    present = dossier_depose(statut, refuse) or (ok and not hors_reseau)
    a_deposer = not present and not refuse and not hors_reseau and (
        statut == Statut.A_DEPOSER or bool(reference))
    if hors_reseau:
        dit = REFERENCE_DECLARATION_HORS_RESEAU
    elif refuse:
        dit = RAISON_DOSSIER_REFUSE
    else:
        dit = detail if statut == Statut.NON_CONCERNE else Statut(statut).label
    piece = {
        'type': 'dossier_8221', 'libelle': 'Dossier réglementaire loi 82-21',
        'reference': reference or dit,
        'present': present,
        'obligatoire': (not hors_reseau
                        and installation.regime_8221 != Regime.NON_CONCERNE),
    }
    if a_deposer:
        piece['detail'] = DOSSIER_A_DEPOSER
    return piece


def dossier_du_client(installation):
    """PT-14 — la ligne du dossier réseau sur la page du client, une fois la pose
    faite : ``{etat, depose_le, organisme, accepte_le}``, ou ``None``.

    ``etat`` : ``depose`` (l'organisme doit répondre), ``complement`` (il attend
    une pièce), ``accepte``. Rien tant que rien n'est déposé, pour un dossier
    refusé (le bureau appelle) ou non concerné ; une date ou un organisme non
    saisis sont ``None``, jamais devinés. La référence n'est pas servie."""
    from .periode_pose import pose_finie
    from .services import _STATUTS_CHANTIER_APPROUVES, etat_dossier_8221
    if not pose_finie(installation):
        return None
    statut, refuse, resume = etat_dossier_8221(installation)
    accepte = statut in _STATUTS_CHANTIER_APPROUVES
    if refuse or not (accepte or statut == Installation.DossierStatut.DEPOSE):
        return None
    etat = 'accepte' if accepte else (
        'complement' if resume.get('statut') == 'complement_demande' else 'depose')
    return {'etat': etat, 'depose_le': resume.get('date_depot') or None,
            'organisme': (resume.get('operateur') or '').strip() or None,
            'accepte_le': (resume.get('date_decision') or None) if accepte else None}
