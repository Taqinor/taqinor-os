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


def piece_de_remise(installation):
    """La pièce « Dossier réglementaire loi 82-21 » du pack de remise (écran
    Réception). Obligatoire seulement si le régime l'exige ; AGR625 — la
    « déclaration hors réseau » (art. 3, modalités non sourcées) est
    facultative. Présente : une référence, un dossier approuvé, ou « Non
    concerné » dit par quelqu'un ; un dossier refusé, jamais (CIQ617). Rien de
    renseigné : « à renseigner », jamais « Non concerné »."""
    from .carte_chantier import verdict_du_dossier
    from .services import (
        _STATUTS_CHANTIER_APPROUVES, RAISON_DOSSIER_REFUSE,
        REFERENCE_DECLARATION_HORS_RESEAU, etat_dossier_8221,
    )
    Regime, Statut = Installation.Regime8221, Installation.DossierStatut
    statut, refuse, resume = etat_dossier_8221(installation)
    ok, detail = verdict_du_dossier(statut, refuse, dit_non_concerne(installation))
    reference = resume.get('reference')
    hors_reseau = installation.regime_8221 == Regime.DECLARATION_HORS_RESEAU
    present = not refuse and (bool(reference) or statut in _STATUTS_CHANTIER_APPROUVES)
    if hors_reseau:
        dit = REFERENCE_DECLARATION_HORS_RESEAU
    elif refuse:
        dit = RAISON_DOSSIER_REFUSE
    else:
        dit = detail if statut == Statut.NON_CONCERNE else Statut(statut).label
    return {
        'type': 'dossier_8221', 'libelle': 'Dossier réglementaire loi 82-21',
        'reference': reference or dit,
        'present': present or (ok and not hors_reseau),
        'obligatoire': (not hors_reseau
                        and installation.regime_8221 != Regime.NON_CONCERNE),
    }
