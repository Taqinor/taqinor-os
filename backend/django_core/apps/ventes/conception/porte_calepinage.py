"""La SEULE porte du moteur unique vers ``apps/calepinage`` (D-ACAL-97).

Le moteur (``apps/ventes/conception/``) lit le calepinage par ses portes
``selectors`` / ``services`` seulement, et toujours depuis ce module (un seul
fichier de ``ventes`` en plus au cliquet ACAL1009) :

* ACAL2016 — les VERDICTS électriques d'une option, jugés par LA règle
  existante du ratio (``calepinage/services/ratio_devis.py::juger_ratio``,
  ACAL1954, D-ACAL-91) et la règle D-HYB-1 de la capacité publiée d'un hybride
  (``core.electrique.onduleurs.capacite_publiee_hybride``) : aucune seconde
  règle ici, le moteur RANGE le verdict et « Prêt à envoyer ? » le relit ;
* ACAL2018 — la pose du toit tracé et LA simulation de la pose, par la façade
  ``calepinage/services/pose_pour_moteur.py`` (jamais ``simulation.py``).

Rien n'est écrit, sauf LA simulation de la pose (``simuler_la_pose`` : le détail rangé
dans ``Calepinage.resultat`` comme le bouton), en tâche seulement (relecture E6).
"""
import logging
from contextlib import contextmanager
from contextvars import ContextVar
from types import SimpleNamespace

from apps.ventes.domain.taille import AutoDevisError


def _nombre(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def _onduleur_lu(company, produit_id):
    """``(fiche, produit)`` : la fiche (bloc plat) de l'onduleur ``produit_id`` de ``company``
    et le produit, UNE lecture (D-HYB-1 : son nom et son rôle servent aussi) ; ``({}, None)`` sinon."""
    from apps.stock.selectors import get_produit_scoped, specs_for_produit

    produit = get_produit_scoped(company, produit_id) if company is not None and produit_id else None
    return ((specs_for_produit(produit) or {}) if produit is not None else {}), produit


def _reglages_electriques(company):
    """La section « electrique_societe » des réglages calepinage (seuils DC/AC saisis)."""
    from apps.calepinage.selectors import parametres_de_societe
    from apps.calepinage.services.parametres_cles import SECTION_ELECTRIQUE_SOCIETE

    return parametres_de_societe(company).get(SECTION_ELECTRIQUE_SOCIETE) or {}


def _verdict_ratio(ratio, evaluation, conception, reglages):
    from apps.calepinage.services.ratio_devis import bornes_du_verdict, bornes_ratio, detail_ratio, juger_ratio
    from core.electrique.types import fr

    bornes = bornes_du_verdict(bornes_ratio(reglages=reglages), evaluation, conception)
    conforme = juger_ratio(ratio, bornes, reglages)
    return {'conforme': conforme, 'valeur': ratio, 'borne': bornes[0], 'borne_source': bornes[2],
            'detail': detail_ratio(fr(ratio, 2), conforme, bornes, valeur=ratio, reglages=reglages,
                                   conception=conception)}


def _verdict_capacite(onduleur, nombre, puissance_kwc):
    from core.electrique.onduleurs import capacite_publiee_hybride
    from core.electrique.types import fr

    capacite = capacite_publiee_hybride(onduleur, nombre)
    if capacite is None or puissance_kwc is None:
        return None
    conforme = puissance_kwc <= capacite + 1e-9
    return {'conforme': conforme, 'capacite_kwc': capacite, 'puissance_kwc': puissance_kwc,
            'detail': '%s kWc %s la capacité publiée de l\'onduleur hybride (%s kWc)' % (
                fr(puissance_kwc, 2), 'dans' if conforme else 'au-delà de', fr(capacite, 0))}


def _verdict_longueur(chaines):
    longueurs = [c.get('nb_modules') for c in chaines if c.get('nb_modules')]
    if not longueurs:
        return None
    conforme = all(c.get('conforme') is not False for c in chaines)
    return {'conforme': conforme, 'longueurs': longueurs, 'longueur': max(longueurs),
            'detail': 'chaînes de %s modules %s dans la fenêtre de tension de l\'onduleur' % (
                '/'.join(str(n) for n in sorted(set(longueurs))), 'toutes' if conforme else 'pas toutes')}


def _ratio_des_retenus(company, ratio, onduleurs, ac_premier, puissance_kwc):
    """Lot 90, A14 — le ratio DC/AC de l'installation RETENUE : kWc ÷ somme des kW AC de tous ses onduleurs. La
    conception électrique d'une option (ou la pose) peut avoir rapporté le champ entier à UN appareil : 291,72 kWc
    sur quinze 20 kW se disait 14,59. Un ratio plus bas (une part du champ raccordée) reste le sien ; un seul
    onduleur, ou une puissance non publiée : ``ratio`` tel quel."""
    if ratio is None or puissance_kwc is None or sum(int(o.get('quantite') or 0) for o in onduleurs) < 2:
        return ratio
    total = 0.0
    for rang, ligne in enumerate(onduleurs):
        ac_kw = ac_premier if rang == 0 else _nombre(_onduleur_lu(company, ligne.get('produit'))[0].get('ac_kw'))
        if not ac_kw:
            return ratio
        total += ac_kw * int(ligne.get('quantite') or 0)
    return min(ratio, round(puissance_kwc / total, 3)) if total else ratio


def verdicts_electriques(company, design, onduleurs, puissance_kwc):
    """ACAL2016 — ``{ratio_dc_ac, capacite_hybride, longueur_chaine}`` de l'option dont la
    conception électrique ``design`` porte l'onduleur (``onduleurs`` : ses lignes, forme
    ``valeurs.onduleurs``), ``None`` sans conception électrique. Chaque verdict =
    ``{conforme, …, detail}`` ou ``None`` quand il ne s'applique pas (onduleur réseau ou
    capacité non publiée pour la capacité ; aucune chaîne pour la longueur)."""
    if not design or not onduleurs:
        return None
    from apps.calepinage.services.ratio_devis import famille_de_l_onduleur

    fiche, produit = _onduleur_lu(company, onduleurs[0].get('produit'))
    role, famille_par_nom = famille_de_l_onduleur(produit)  # D-HYB-1 : la règle du calepinage
    materiel = (design.get('materiel') or {}).get('onduleur') or {}
    nombre = sum(int(o.get('quantite') or 0) for o in onduleurs) or 1
    # D-HYB-1 (lead 1742) — une pose jugée sur un onduleur absent des lignes de la conception
    # arrive sans désignation : le NOM du produit dit s'il est hybride, jamais « réseau » par défaut.
    # D-HYB-1 (fondateur 24/11/2026) — le RÔLE, puis le port batterie de la fiche, puis le nom.
    onduleur = SimpleNamespace(designation=(materiel.get('designation') or onduleurs[0].get('designation')
                                            or getattr(produit, 'nom', None)),
                               role=role, famille_par_nom=famille_par_nom,
                               bat_max_charge_kw=fiche.get('bat_max_charge_kw'),
                               bat_max_decharge_kw=fiche.get('bat_max_decharge_kw'),
                               dc_max_kwc=fiche.get('dc_max_kwc'))
    ac_kw = _nombre(materiel.get('ac_kw')) or _nombre(fiche.get('ac_kw')) or 0.0
    evaluation = SimpleNamespace(nombre=nombre, puissance_ac_kw=nombre * ac_kw)
    ratio = _ratio_des_retenus(company, _nombre(design.get('ratio_dc_ac')), onduleurs, ac_kw, _nombre(puissance_kwc))
    return {
        'ratio_dc_ac': (_verdict_ratio(ratio, evaluation, SimpleNamespace(entree=SimpleNamespace(onduleur=onduleur)),
                                       _reglages_electriques(company)) if ratio is not None else None),
        'capacite_hybride': _verdict_capacite(onduleur, nombre, _nombre(puissance_kwc)),
        'longueur_chaine': _verdict_longueur(design.get('chaines') or []),
    }


# ── ACAL2018 / ADEV149 — la pose du toit tracé, par la façade du calepinage ──

#: L93K-1 — la pose servie d'un aperçu (lecture pure), lue une fois par calepinage sous :func:`pose_lue_une_fois`.
_POSE_LUE = ContextVar('porte_calepinage_pose_lue', default=None)


@contextmanager
def pose_lue_une_fois():
    """Le temps d'un aperçu, qui n'écrit rien : :func:`pose_du_calepinage` ne relit pas la pose d'un même calepinage
    (l'aperçu la demandait deux fois par colonne). Hors du bloc : relue à chaque appel."""
    if _POSE_LUE.get() is not None:
        yield
        return
    jeton = _POSE_LUE.set({})
    try:
        yield
    finally:
        _POSE_LUE.reset(jeton)


def pose_du_calepinage(company, calepinage_id):
    """``pose_servie`` de la façade (``{nb_panneaux, kwc, complete, a_la_main,
    empreinte_pose, manquants}``), ``None`` sans calepinage de la société."""
    import copy

    from apps.calepinage.services.pose_pour_moteur import pose_servie

    if not calepinage_id:
        return None
    lues, cle = _POSE_LUE.get(), (getattr(company, 'pk', None), calepinage_id)
    if lues is None:
        return pose_servie(company, calepinage_id)
    if cle not in lues:
        lues[cle] = pose_servie(company, calepinage_id)
    return copy.deepcopy(lues[cle])


def cablage_de_la_pose(company, calepinage_id, layout=None):
    """R47-3 / R48-1 — le compte et les chaînes de la pose, avec ce qu'ils disent du couple (façade du
    calepinage) : ce que lit ``compatibilites.verdict_du_couple``. ``None`` sans calepinage posé.
    ``layout`` : le document réellement chiffré, comme à la génération."""
    from apps.calepinage.services.pose_pour_moteur import cablage_de_la_pose as lire

    if not calepinage_id:
        return None
    return lire(company, calepinage_id) if layout is None else lire(company, calepinage_id, layout)


def cablage_de_la_pose_du_devis(devis, layout=None):
    """Lot 49 (ACAL2136) — :func:`cablage_de_la_pose` du calepinage LIÉ au devis : la resynchro juge
    le couple sur la pose relue, comme la génération ; ``None`` sans calepinage lié (câblage supposé)."""
    company, devis_id = getattr(devis, 'company', None), getattr(devis, 'pk', None)
    calepinage = calepinage_lie_au_devis(devis_id, company) if devis_id and company is not None else None
    return cablage_de_la_pose(company, calepinage.pk, layout or None) if calepinage is not None else None


def longueurs_de_cable_du_devis(devis, layout=None):
    """Les longueurs de liaison du calepinage LIÉ au devis (``selectors_devis.longueurs_de_cable_du_calepinage``) :
    ``{'dc_m', 'ac_m'}``, ``{}`` quand il n'en porte aucune, ``None`` sans calepinage lié."""
    from apps.calepinage.selectors_devis import longueurs_de_cable_du_calepinage

    company, devis_id = getattr(devis, 'company', None), getattr(devis, 'pk', None)
    calepinage = calepinage_lie_au_devis(devis_id, company) if devis_id and company is not None else None
    return None if calepinage is None else longueurs_de_cable_du_calepinage(calepinage, layout) or {}


def refus_du_couple_sur_la_pose(company, calepinage_id, panneau_id, onduleur_id):
    """ACAL2095 — les refus bloquants du couple sur les chaînes RÉELLES de la pose (façade du
    calepinage), ``None`` quand la pose ne peut pas le juger."""
    from apps.calepinage.services.pose_pour_moteur import refus_du_couple_sur_la_pose as lire

    return lire(company, calepinage_id, panneau_id, onduleur_id)


def bloquants_electriques_en_mots(calepinage):
    """Rejeu 23 — les bloquants électriques de la pose de l'atelier (``verdict_de_conception``), en mots de
    métier (``en_mots``) : ce qui empêche de la reprendre sur un devis envoyé. ``[]`` si illisible."""
    from apps.calepinage.services.bloquants_en_mots import en_mots
    from apps.calepinage.services.electrique import verdict_de_conception

    try:
        bloquants = verdict_de_conception(calepinage).get('bloquants') or []
    except Exception:  # une lecture de page : jamais un 500
        logging.getLogger(__name__).warning('Bloquants électriques illisibles (calepinage %s)',
                                            getattr(calepinage, 'pk', None), exc_info=True)
        return []
    return [str(en_mots(b).get('libelle') or '').rstrip('. ') for b in bloquants if en_mots(b).get('libelle')]


class SimulationEnCours(AutoDevisError):
    """Relecture E6 (règle « jamais de simulation dans une requête ») — la pose doit être
    simulée et ne l'est pas encore : la simulation est mise en file, rien n'est rangé, le
    devis automatique répond 409 avec :data:`MESSAGE_SIMULATION_EN_COURS`."""


MESSAGE_SIMULATION_EN_COURS = 'La simulation de la pose est en cours : réessayez dans une minute.'
#: Qui peut simuler la pose dans CE contexte : une tâche, une commande (``simuler``) ;
#: l'utilisateur de la requête (``auteur``) qui met la simulation en file sinon.
_CONTEXTE_POSE = ContextVar('ventes_conception_contexte_de_pose', default=None)


@contextmanager
def contexte_de_pose(*, simuler=False, auteur=None):
    """``simuler=True`` : la tâche du moteur ou la commande — la simulation tourne ici ;
    sinon (requête web, défaut) la pose non simulée est mise en file au nom d'``auteur``.

    Lot 22 (simulation 534) — rend l'ÉTAT du contexte : une tâche y lit ce que le moteur
    tait (``moteur._base_de_la_pose`` garde la production de la ville sur un refus) —
    ``refus_pose`` (l'exception de la simulation) ou ``manquants_pose`` (pose incomplète)."""
    etat = {'simuler': simuler, 'auteur': auteur}
    jeton = _CONTEXTE_POSE.set(etat)
    try:
        yield etat
    finally:
        _CONTEXTE_POSE.reset(jeton)


def etat_du_contexte_de_pose():
    """L'état du contexte de pose en cours (:func:`contexte_de_pose`), ``{}`` hors contexte."""
    return _CONTEXTE_POSE.get() or {}


def contexte_de_la_relance(auteur):
    """Le contexte d'une relance : celui de l'appelant s'il en a posé un (tâche, commande),
    sinon celui d'une REQUÊTE au nom d'``auteur`` (aucune simulation, mise en file)."""
    from contextlib import nullcontext
    return nullcontext() if _CONTEXTE_POSE.get() is not None else contexte_de_pose(auteur=auteur)


#: Lot 69 — clé de l'état du contexte de pose : la relance de la conception (``receivers.executer_relance``) sert la
#: simulation rangée d'un dossier figé ou archivé, sans la refaire. Un calcul demandé sur le dossier ne la pose pas.
CLE_GARDE_LE_GEL = 'garde_le_gel'


#: Lot 69 — clé du contexte de pose : l'identifiant du calepinage figé que le directeur vient de modifier en
#: passe-outre (geste d'écriture voulu) ; lui seul est re-simulé par cette relance.
CLE_PASSE_OUTRE = 'passe_outre'


def _pose_non_modifiable(calepinage):
    """Lot 69 — calepinage archivé, ou figé par son devis (accepté, refusé, expiré, remplacé) sauf passe-outre
    du directeur porté par cette relance (:data:`CLE_PASSE_OUTRE`)."""
    from apps.calepinage.services.archivage import est_archive
    from apps.calepinage.services.verrou import est_verrouille

    if est_archive(calepinage):
        return True
    franchi = (_CONTEXTE_POSE.get() or {}).get(CLE_PASSE_OUTRE)
    return franchi != calepinage.pk and est_verrouille(calepinage)


def productible_de_la_pose(company, calepinage_id, materiel):
    """Relecture E6 M1 — le productible posé SERVI du calepinage (contrat
    ``calepinage_productible_pose.json``, ``selectors_devis.productible_pose_du_calepinage``)
    quand son résultat rangé est celui de la pose ; une pose jamais simulée ou dont la
    simulation est périmée est simulée pour ``materiel`` dans une tâche
    (:func:`contexte_de_pose` ``simuler``), mise en file et dite
    (:class:`SimulationEnCours`) dans une requête. ``None`` sans calepinage. P94-02 — ``forcer_pose``
    dans l'état du contexte : la tâche re-simule UNE fois la pose, même à jour. Lot 69 —
    :data:`CLE_GARDE_LE_GEL` : dossier figé ou archivé, le résultat rangé est servi tel quel, rien n'est écrit."""
    from apps.calepinage.selectors_devis import productible_pose_du_calepinage, seule_la_batterie_a_change
    from apps.ventes.coherence.registre import TOLERANCES
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    calepinage = calepinage_de_societe(calepinage_id, company) if calepinage_id else None
    if calepinage is None:
        return None

    def lire():
        return productible_pose_du_calepinage(calepinage, tolerance_kwc_ratio=TOLERANCES['kwc_calepinage_ratio'])
    servi, contexte = lire(), _CONTEXTE_POSE.get() or {}
    forcer = bool(contexte.get('simuler') and contexte.get('forcer_pose'))
    # Jamais simulée, ou simulation d'une AUTRE pose (``kwc_simule`` absent) ou d'une autre batterie du devis
    # (P94-02) ; un résultat incomplet (pertes non saisies) n'est pas refait : la simulation n'y changerait rien.
    a_refaire = servi is None or (servi.get('perime') and (
        servi.get('kwc_simule') is None or seule_la_batterie_a_change(servi)))
    if not forcer and not a_refaire:
        return servi
    if contexte.get(CLE_GARDE_LE_GEL) and _pose_non_modifiable(calepinage):
        return servi
    if contexte.get('simuler'):
        # Lot 22 (simulation 534) — l'issue dite est celle de la DERNIÈRE simulation de la
        # relance : un refus d'un premier appel (repli d'une désignation, autre option) ne
        # survit pas à une simulation qui réussit ensuite.
        contexte.pop('refus_pose', None)
        contexte.pop('manquants_pose', None)
        pose_simulee = calepinage.layout_hash or ''
        try:
            rendu = simuler_la_pose(company, calepinage_id, materiel, **({'forcer': True} if forcer else {}))
        except Exception as exc:
            # Lot 22 (simulation 534) — le moteur tait ce refus : la tâche le lit et le DIT.
            contexte['refus_pose'] = exc
            raise
        contexte.pop('forcer_pose', None)  # faite : les lectures suivantes de la relance la servent
        if isinstance(rendu, dict) and rendu.get('complete') is False:
            contexte['manquants_pose'] = list(rendu.get('manquants') or [])
        calepinage.refresh_from_db()
        if (calepinage.layout_hash or '') != pose_simulee:
            # R26-8 — la pose a été enregistrée PENDANT cette simulation : elle ne vaut plus pour la pose,
            # la conception calculée dessus serait un second chiffre (production de la ville). Rien n'est
            # rangé ; la relance de la pose enregistrée, déjà en file, range la sienne.
            raise SimulationEnCours(MESSAGE_SIMULATION_EN_COURS, field='calepinage')
        return lire()
    if contexte.get('auteur') is not None:
        from apps.calepinage.services.simulation_auto import lancer_simulation_automatique
        lancer_simulation_automatique(calepinage, user=contexte['auteur'])
    raise SimulationEnCours(MESSAGE_SIMULATION_EN_COURS, field='calepinage')


def simuler_la_pose(company, calepinage_id, materiel, *, forcer=False):
    """La production de LA simulation de la pose pour le matériel du moteur
    (``{module, onduleur}`` : identifiants produit) ; ``None`` sans calepinage."""
    from apps.calepinage.services.pose_pour_moteur import simuler_pose
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    calepinage = calepinage_de_societe(calepinage_id, company) if calepinage_id else None
    return simuler_pose(calepinage, materiel=materiel, forcer=forcer) if calepinage is not None else None


def resimuler_si_la_conso_a_change(company, calepinage_id):
    """R27-5 — une version de la conception vient d'être rangée : si la simulation rangée de la pose
    a lu la consommation d'une AUTRE conception (facture du lead corrigée : la relance a simulé la
    pose AVANT de ranger la nouvelle version), la pose est re-simulée ICI, dans la tâche
    (``contexte_de_pose(simuler=True)``), sur la consommation du jour ; la production n'en dépend pas.
    Une requête ne simule jamais : la lecture sert alors la simulation périmée, dite. Rend vrai si
    la pose a été re-simulée. Ne lève jamais : la version rangée reste rangée. Lot 69 : la pose simulée
    SANS conception (lead neuf, calcul de repli en file) est re-simulée FORCÉE (l'empreinte d'entrée
    ne compte pas la consommation de la conception), une fois par consommation, jamais sur un devis
    envoyé ou accepté (``simulation_auto.pose_a_resimuler_pour_la_conso``). R27-5 re-simule encore sous un
    devis envoyé, jamais sur un dossier archivé ou figé par son devis : son résultat ne change plus."""
    if not calepinage_id or not (_CONTEXTE_POSE.get() or {}).get('simuler'):
        return False
    from apps.calepinage.services.etapes.autoconsommation import motif_conso_de_la_conception_changee
    from apps.calepinage.services.simulation_auto import noter_pose_resimulee, pose_a_resimuler_pour_la_conso
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    calepinage = calepinage_de_societe(calepinage_id, company)
    if calepinage is None or _pose_non_modifiable(calepinage):
        return False
    r27_5 = motif_conso_de_la_conception_changee(calepinage.resultat, calepinage.roof_layout, calepinage)
    cle = '' if r27_5 else pose_a_resimuler_pour_la_conso(calepinage)
    if not r27_5 and not cle:
        return False
    try:
        rendu = simuler_la_pose(company, calepinage_id, None, forcer=bool(cle))
    except Exception:  # noqa: BLE001 — la conception rangée ne se perd pas (D-ENF22-BLE001) ; lue « périmée »
        logging.getLogger(__name__).warning('R27-5 : pose du calepinage #%s non re-simulée', calepinage_id,
                                            exc_info=True)
        return False
    if cle:  # Lot 69 — la clé APRÈS une simulation refaite : un échec ou un arrêt ne bloque rien
        if not (rendu or {}).get('complete'):
            return False
        noter_pose_resimulee(calepinage, cle)
    return True


def rendements_par_inclinaison(devis, inclinaisons):
    """Fondateur 05/12/2026 — ``{inclinaison: kWh/kWc/an (P50)}`` de la pose RÉELLE du calepinage
    du devis : la simulation complète À BLANC du balayage, mêmes positions, rien n'est écrit
    (commande ou tâche seulement : ~2 min par inclinaison). ``{}`` sans calepinage."""
    from apps.calepinage.services.balayage import balayer
    from apps.ventes.selectors_calepinage import calepinage_de_societe, calepinage_du_devis

    lu = calepinage_du_devis(devis)
    calepinage = calepinage_de_societe(lu['id'], devis.company) if lu else None
    sortie = {}
    for inclinaison in (sorted(set(inclinaisons)) if calepinage is not None else ()):
        grille = balayer(calepinage, {'pan': 1, 'axes': [
            {'nom': 'inclinaison_deg', 'min': inclinaison, 'max': inclinaison, 'pas': 1}]}).get('grille') or [{}]
        rendement = grille[0].get('rendement_specifique_kwh_kwc')
        if isinstance(rendement, (int, float)):
            sortie[float(inclinaison)] = float(rendement)
    return sortie


def production_du_plan_par_defaut(company, lead, kwc, produits, nb_panneaux=None):
    """ADEV154 / ACAL2026 — la production du PLAN PAR DÉFAUT d'un lead sans toit tracé
    (``calepinage/services/plan_par_defaut.py``, sans écriture) : ``kwc`` du moteur, son
    matériel (``{module, onduleur}`` : identifiants produit), le point du lead et sa pente
    déclarée (``Lead.inclinaison_deg``, sinon la pente supposée — 20° — dite) ; ``nb_panneaux`` : le compte de la
    conception, qui pose le plan à SA taille quand la fiche du module ne porte aucune
    puissance (correction d'ACAL2026). Une simulation refusée rend ``{refus: <motif
    nommé>}`` (aucun autre fichier de ventes n'importe le calepinage)."""
    from apps.calepinage.services.plan_par_defaut import simuler_plan_par_defaut
    from apps.calepinage.services.refus_simulation import SimulationRefusee

    pente = getattr(lead, 'inclinaison_deg', None)
    try:
        return simuler_plan_par_defaut(company, None, None, kwc, lead_id=lead.pk, produits=produits,
                                       nb_panneaux=nb_panneaux,
                                       pente=float(pente) if pente is not None else None,
                                       type_installation=getattr(lead, 'type_installation', None),
                                       type_toiture=getattr(lead, 'type_toiture', None))
    except SimulationRefusee as refus:
        return {'refus': refus.motif or str(refus)}


#: ADEV155 — une fiche de module vide fait omettre des pertes : la production serait SURESTIMÉE.
CODES_FICHE_VIDE = ('fiche_module_incomplete', 'puissance_module_de_la_conception')
MESSAGE_PRODUCTION_PLAN = ('Production simulée sur un toit supposé (un seul pan, pente %s°, %s, sans ombre '
                           'proche : %s kWh/kWc) : tracer le toit au calepinage pour la production de la pose réelle.')


def productible_du_plan_par_defaut(company, lead, kwc, produits):
    """ADEV155 (D-ACAL-108, niveau 15 seulement) — ``(servi | None, suppositions, motif)`` :
    le plan par défaut de :func:`production_du_plan_par_defaut` (au kWc et au matériel du
    moteur) à la forme du productible servi d'une pose (kWh/kWc, pertes incluses,
    ``source`` = ``SOURCE_PLAN_PAR_DEFAUT``), lu par ``horaire/productible_pose.base_depuis_servi``
    comme celui d'une pose. ``kwc_simule`` absent : un rendement par kWc, le même pour les
    deux options du lead. Jamais servi (motif dit) : plan refusé, incomplet, ou fiche du
    module vide (pertes omises, production surestimée)."""
    from apps.ventes.horaire.productible_pose import SOURCE_PLAN_PAR_DEFAUT

    if not kwc:
        return None, [], 'puissance du moteur inconnue'
    plan = production_du_plan_par_defaut(company, lead, kwc, produits)
    if plan.get('refus'):
        return None, [], 'plan par défaut refusé : %s' % plan['refus']
    suppositions = list(plan.get('suppositions') or ())
    vides = [s for s in suppositions if s.get('code') in CODES_FICHE_VIDE]
    if vides:  # B1 (relecture lot 5) : toute étape omise faute de fiche, puissance portée ou non
        champs = [str(s['valeur']) for s in vides if s.get('code') == 'fiche_module_incomplete' and s.get('valeur')]
        return None, [], 'fiche technique du module incomplète : pertes non appliquées%s' % (
            ' (champ manquant : %s)' % ' ; '.join('« %s »' % c for c in champs) if champs else '')
    annuel, mensuel, kwc_plan = plan.get('production_annuelle'), plan.get('production_mensuelle'), plan.get('kwc')
    if (not plan.get('complete') or not annuel or not kwc_plan or not isinstance(mensuel, list) or len(mensuel) != 12
            or any(m is None for m in mensuel)):  # un mois absent : jamais servi comme zéro
        return None, [], 'plan par défaut incomplet'
    par_mois = [round(float(m) / float(kwc_plan), 1) for m in mensuel]
    # Le rendement annuel = la somme des 12 mois servis : celle que relit un brouillon C&I
    # (``horaire/productible_pose._base_du_plan_rangee``), une seule valeur de bout en bout.
    rendement = round(sum(par_mois), 1)
    azimut = float(plan.get('azimut_deg') or 180.0)
    suppositions.append({'code': 'production_plan_par_defaut', 'champ': 'calepinage', 'valeur': rendement,
                         'source': 'defaut', 'message': MESSAGE_PRODUCTION_PLAN % (
                             '{:g}'.format(float(plan.get('pente_deg') or 0)),
                             'plein sud' if azimut == 180.0 else 'azimut {:g}°'.format(azimut),
                             '{:g}'.format(rendement).replace('.', ','))})
    return {'perime': False, 'motif': '', 'source': SOURCE_PLAN_PAR_DEFAUT, 'kwc_simule': None,
            'kwh_kwc_annuel': rendement,
            'kwh_kwc_mensuel': par_mois,
            # P08-1 — le plan simulé (boussole), dit avec le chiffre qu'il a produit.
            'plan_pose': {'inclinaison_deg': plan.get('pente_deg'), 'azimut_deg': azimut},
            'complete': True, 'pertes_et_ombrage_inclus': True}, suppositions, ''


#: Reste d'ACAL2020 — l'origine du RELEVÉ collé à l'étape Panneaux (``consumption.source``
#: du document, écrite par ``calepinage/services/consommation.py::proposer_consommation``).
ORIGINE_RELEVE = 'csv'


def consommation_du_calepinage(company, calepinage_id, lu=None):
    """Reste d'ACAL2020 — le RELEVÉ collé au calepinage (``roof_layout.consumption`` dont la
    source est ``csv`` : la journée moyenne de 24 h du relevé) à la forme de la consommation
    imposée du moteur (``conception/consommation_imposee.py``) : ``{kwh_annuel, kwh_mensuels:
    None, source: 'releve'}`` (journée moyenne × 365, la convention de l'étape pour une courbe
    sans saisons) ; ``None`` sans calepinage de la société, sans relevé (factures, appareils,
    consommation du lead) ou sans courbe lisible de 24 valeurs. ``lu`` : le calepinage déjà lu
    par l'appelant (coût des requêtes de la lecture ADEV140), jamais relu."""
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    calepinage = (lu if lu is not None and lu.pk == calepinage_id
                  else calepinage_de_societe(calepinage_id, company) if calepinage_id else None)
    conso = ((getattr(calepinage, 'roof_layout', None) or {}).get('consumption') or {}) if calepinage else {}
    source = conso.get('source') if isinstance(conso, dict) and isinstance(conso.get('source'), dict) else {}
    courbe = [_nombre(v) for v in conso.get('courbe24') or []] if source.get('origine') == ORIGINE_RELEVE else []
    if len(courbe) != 24 or any(v is None or v < 0 for v in courbe) or not sum(courbe):
        return None
    return {'kwh_annuel': round(sum(courbe) * 365, 1), 'kwh_mensuels': None, 'source': 'releve'}


#: Relecture E6 B2 — une désignation que le catalogue de vente du moteur refuse.
CODE_DESIGNATION_HORS_CATALOGUE = 'designation_hors_catalogue'
MESSAGE_HORS_CATALOGUE = ('Le matériel désigné « %s » n\'est plus au catalogue de vente : la conception utilise le '
                          'matériel choisi par le moteur. Désignez un autre produit à l\'étape Électrique, ou '
                          'remettez celui-ci en vente dans Stock.')
#: Lot 90 (jumeau d'ACAL2052) — la vraie cause d'un produit de la société NON archivé : « plus au catalogue » serait
#: faux. ``%s`` : le nom, la cause, le geste.
MESSAGE_DESIGNATION_ECARTEE = ('Le matériel désigné « %s » %s : la conception utilise le matériel choisi par le '
                               'moteur. %s, ou désignez un autre produit à l\'étape Électrique.')
CAUSE_SANS_PRIX = ('n\'a pas de prix de vente', 'Renseignez son « Prix de vente » dans Stock')
CAUSE_AUTRE_GENRE = {'panneau': ('n\'est pas reconnu comme un panneau', 'Vérifiez son « Rôle de devis » dans Stock'),
                     'onduleur': ('n\'est pas reconnu comme un onduleur',
                                  'Vérifiez son « Rôle de devis » dans Stock')}
#: Rôle de l'étape Électrique → (champ imposé du moteur, genre du vivier).
_ROLES_DESIGNES = (('module_produit', 'panneau_produit_id', 'panneau'),
                   ('onduleur_produit', 'onduleur_produit_id', 'onduleur'))


def _designations(company, calepinage_id, lu=None):
    """``(imposes, écartées)`` : les désignations que le vivier du moteur accepte (forme des
    champs imposés) et ``[{champ, nom}]`` de celles qu'il refuse (archivé, sans prix de
    vente, d'un autre genre, inconnu) — jamais imposées (relecture E6 B2)."""
    from apps.calepinage.services.electrique import entree_stockee
    from apps.calepinage.services.variantes import onduleur_designe_a_la_main
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    calepinage = (lu if lu is not None and lu.pk == calepinage_id
                  else calepinage_de_societe(calepinage_id, company) if calepinage_id else None)
    entree = (entree_stockee(calepinage) or {}) if calepinage is not None else {}
    # Lot 8 — un onduleur « repris de l'original » (copie, ACAL1253) n'est pas imposé : seul ce que le
    # vendeur a désigné à la main l'est (lu par le calepinage, qui porte le marqueur).
    if entree.get('onduleur_produit') not in (None, '') and not onduleur_designe_a_la_main(calepinage):
        entree.pop('onduleur_produit')
    designes = [(role, cle, genre, entree[role]) for role, cle, genre in _ROLES_DESIGNES
                if entree.get(role) not in (None, '')]
    if not designes:
        return {}, []
    from apps.ventes.domain import resolution_catalogue as rc

    vivier = rc.vivier(company)
    imposes, ecartees = {}, []
    for role, cle, genre, produit_id in designes:
        if rc.resoudre_par_id(company, genre, produit_id, entrees=vivier).statut == rc.STATUT_UNIQUE:
            imposes[cle] = produit_id
        else:
            ecartees.append({'champ': role, **_produit_ecarte(company, produit_id, genre)})
    return imposes, ecartees


def _produit_ecarte(company, produit_id, genre):
    """``{nom, cause}`` d'une désignation refusée. ``cause`` : ``None`` = plus au catalogue (supprimé, archivé, d'une
    autre société) ; sinon ``(constat, geste)`` d'un produit actif sans prix de vente, ou d'un autre genre."""
    from apps.stock.selectors import get_produit_scoped
    from apps.ventes.domain.catalogue import _has_price
    try:
        produit = get_produit_scoped(company, int(produit_id)) if company is not None else None
    except (TypeError, ValueError):
        produit = None
    nom = getattr(produit, 'nom', None) or None
    if nom is None or produit.is_archived:
        return {'nom': nom, 'cause': None}
    return {'nom': nom, 'cause': CAUSE_AUTRE_GENRE[genre] if _has_price(produit) else CAUSE_SANS_PRIX}


def calepinage_du_lead(company, lead, calepinage_id=None, toit=None):
    """``(calepinage_id, toit)`` — :func:`calepinage_et_toit_du_lead` sans l'objet lu."""
    return calepinage_et_toit_du_lead(company, lead, calepinage_id, toit)[:2]


def calepinage_et_toit_du_lead(company, lead, calepinage_id=None, toit=None):
    """Lane E6e (T4-X5-003) — ``(calepinage_id, toit)`` d'une relance du LEAD : ceux que
    l'appelant passe, sinon le calepinage OUVERT du lead (hors appel d'offres) et sa pose
    enregistrée (``layout_hash``) comme toit. LA résolution unique des entrées imposées
    d'un lead : quel que soit le déclencheur (fiche, lecture, devis, calepinage), la
    conception lit le même toit et les mêmes désignations. Sans calepinage : inchangés."""
    from types import SimpleNamespace

    if calepinage_id or lead is None or not getattr(lead, 'pk', None):
        return calepinage_id, toit, None
    from apps.calepinage.selectors import calepinage_ouvert_du_lead

    calepinage = calepinage_ouvert_du_lead(company, lead.pk)
    if calepinage is None or calepinage.appel_offre_id:
        return None, toit, None
    empreinte = (calepinage.layout_hash or '').strip()
    if toit is None and empreinte:
        toit = SimpleNamespace(empreinte=calepinage.layout_hash, plafond_panneaux=None)
    return calepinage.pk, toit, calepinage  # coût des requêtes : l'objet lu sert ses désignations


def panneaux_dessines_du_lead(company, lead):
    """P99-12 — le nombre de panneaux du calepinage OUVERT du lead, lu sur sa pose dessinée
    (``mesures_du_calepinage``) ; ``None`` sans calepinage ni pose. Lecture seule."""
    from apps.calepinage.selectors import calepinage_ouvert_du_lead, mesures_du_calepinage

    return mesures_du_calepinage(calepinage_ouvert_du_lead(company, lead.pk)).get('modules')


def phase_saisie_lue(calepinage):
    """Lot 41 — ``(phase,)`` des « Saisies électriques » d'un calepinage DÉJÀ lu (``None`` : aucun
    calepinage), à passer à ``entrees_pour`` : l'empreinte ne relit pas le calepinage."""
    from apps.calepinage.selectors_devis import phase_saisie_du_calepinage

    return (phase_saisie_du_calepinage(calepinage),)


def production_comptee_lue(calepinage):
    """D-ACAL-275 — ``calepinage.selectors_devis.production_comptee_du_calepinage`` d'un calepinage
    DÉJÀ lu (``None`` : aucun panneau hors chaîne, phrase vide) ; aucune requête."""
    from apps.calepinage.selectors_devis import production_comptee_du_calepinage

    if calepinage is None:
        return {'hors_chaine': 0, 'phrase': '', 'kwh_kwc_annuel': None}
    return production_comptee_du_calepinage(calepinage)


def production_nulle_lue(calepinage):
    """Lot 59 (rejeu 25) — ``calepinage.selectors_devis.production_nulle_du_calepinage`` d'un
    calepinage DÉJÀ lu : ``None``, ou les raisons de l'étape Résultats quand la pose ne produit rien."""
    from apps.calepinage.selectors_devis import production_nulle_du_calepinage

    return production_nulle_du_calepinage(calepinage) if calepinage is not None else None


def toit_avec_hors_chaine(toit, calepinage):
    """D-ACAL-275 — le ``toit`` d'une relance ou d'une lecture, portant le nombre de panneaux
    posés HORS CHAÎNE du calepinage déjà lu (``hors_chaine``) : décâbler un module ne change pas
    ``layout_hash`` mais change la production de la pose, la conception doit donc être refaite.
    Rendu tel quel sans toit ou tous raccordés (l'empreinte d'avant ne bouge pas) ; une copie
    sinon (le toit de l'appelant n'est jamais modifié)."""
    import copy

    nombre = production_comptee_lue(calepinage)['hors_chaine'] if toit is not None else 0
    if not nombre:
        return toit
    copie = copy.copy(toit)
    copie.hors_chaine = nombre
    return copie


def designations_du_calepinage(company, calepinage_id, calepinage=None):
    """ACAL2013 — le module et l'onduleur DÉSIGNÉS À LA MAIN à l'étape Électrique du
    calepinage (entrée électrique stockée : ``module_produit``, ``onduleur_produit``), à la
    forme des champs imposés du moteur (``panneau_produit_id``, ``onduleur_produit_id``) ;
    ``{}`` sans désignation ou sans calepinage de la société. Relecture E6 B2 : seulement
    celles que le catalogue de vente du moteur accepte (les autres :
    :func:`designations_ecartees`)."""
    return _designations(company, calepinage_id, calepinage)[0]


def designations_ecartees(company, calepinage_id, calepinage=None):
    """Relecture E6 B2 — les suppositions (forme du contrat) des désignations du calepinage
    que le catalogue de vente refuse : la conception garde le matériel du moteur et le DIT,
    le produit nommé (jamais son identifiant)."""
    return [{'code': CODE_DESIGNATION_HORS_CATALOGUE, 'champ': e['champ'], 'valeur': None, 'source': 'defaut',
             'message': (MESSAGE_DESIGNATION_ECARTEE % (e['nom'], *e['cause']) if e['cause'] else
                         MESSAGE_HORS_CATALOGUE % e['nom'] if e['nom'] else
                         MESSAGE_HORS_CATALOGUE.replace('« %s »', "à l'étape Électrique"))}
            for e in _designations(company, calepinage_id, calepinage)[1]]


# Cliquet ACAL1009 — portes minces pour le reste de ``ventes`` (pur ré-acheminement,
# lecture à l'appel : un ``mock.patch`` du module du calepinage reste vu).

def calepinage_lie_au_devis(devis_id, company):
    """Le calepinage du devis (``apps.calepinage.selectors.calepinage_du_devis``) —
    lu par ``domain/revision.py``."""
    from apps.calepinage.selectors import calepinage_du_devis

    return calepinage_du_devis(devis_id, company)


def relier_calepinage_au_devis_revise(ancien, nouveau, *, user=None):
    """LE service de re-liaison du calepinage à la V+1
    (``apps.calepinage.services.relier_au_devis_revise``) — appelé par
    ``domain/revision.py``."""
    from apps.calepinage import services as calepinage_services

    return calepinage_services.relier_au_devis_revise(ancien, nouveau, user=user)


def synchroniser_sans_changer_une_ligne(devis, user=None):
    """Lot 90, C14 — la V2 que la révision vient de composer reçoit la pose du calepinage qui lui est lié (document et
    empreinte, posés par LA resynchronisation) quand celle-ci n'a AUCUNE ligne à changer ; sinon rien n'est écrit et le
    devis reste « à resynchroniser ». Les études se calculent après, par l'appelant. Vrai : le devis est synchronisé."""
    from django.db import transaction

    from apps.calepinage.selectors_devis import document_du_devis_lie
    from apps.ventes.conception.brouillons import empreinte_des_lignes
    from apps.ventes.domain.resynchronisation import SyncLayoutError, sync_devis_from_layout

    layout = document_du_devis_lie(devis)
    if not layout:
        return False
    avant = empreinte_des_lignes(devis)
    try:
        with transaction.atomic():
            sync_devis_from_layout(devis, layout, user)
            if empreinte_des_lignes(devis) == avant:
                return True
            transaction.set_rollback(True)
    except SyncLayoutError:
        pass
    devis.refresh_from_db()
    return False


def specs_module_du_calepinage(specs, nom):
    """La fiche électrique d'un module (``apps.calepinage.services.chaines.specs_module``)
    — lue par ``domain/etude_ci_module.py``."""
    from apps.calepinage.services.chaines import specs_module

    return specs_module(specs, nom)


def verrouiller_calepinage_du_devis(devis):
    """Relais (lot 69) : la révision d'un devis prend d'abord, sans attendre, la ligne de son
    calepinage. La porte garde l'import du calepinage en un seul fichier de ventes."""
    from apps.calepinage.services.liens import verrouiller_calepinage_du_devis as verrouiller
    return verrouiller(devis)


def articles_designes(calepinage):
    """P98-03 — l'onduleur et la batterie désignés à l'étape Électrique : ``{'onduleur': {'produit_id',
    'nombre'} | None, 'batterie': …}`` (``nombre`` saisi, ``None`` sinon). Un onduleur repris de l'original qui ne
    convient plus à la pose n'est pas désigné (la mise à jour ne l'applique pas). Lecture seule."""
    from apps.calepinage.services.devis import raison_onduleur_repris_inadapte
    from apps.calepinage.services.electrique import entree_stockee

    entree = entree_stockee(calepinage)
    batterie = entree.get('batterie') if isinstance(entree.get('batterie'), dict) else {}
    lus = {'onduleur': (entree.get('onduleur_produit'), entree.get('nombre_onduleurs')),
           'batterie': (batterie.get('produit'), batterie.get('packs'))}
    if lus['onduleur'][0] not in (None, '') and raison_onduleur_repris_inadapte(calepinage) is not None:
        lus['onduleur'] = (None, None)
    return {element: None if produit in (None, '') else {'produit_id': produit, 'nombre': nombre}
            for element, (produit, nombre) in lus.items()}


def specs_onduleur_du_calepinage(specs, nom):
    """La fiche électrique d'un onduleur (``apps.calepinage.services.chaines.specs_onduleur``)
    — lue par ``domain/chaines_schema_ci.py``."""
    from apps.calepinage.services.chaines import specs_onduleur
    return specs_onduleur(specs, nom)


def une_publication_par_dossier():
    """Le bloc sous lequel le résultat d'un même calepinage n'est calculé qu'une fois (lot 93, R1)."""
    from apps.calepinage.services.publication_unique import une_publication_par_dossier as bloc
    return bloc()
