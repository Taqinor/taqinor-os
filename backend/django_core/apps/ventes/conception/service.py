"""ADEV135 — L'ÉCRIVAIN UNIQUE des versions de conception (D-ACAL-97).

``relancer`` calcule par le moteur unique (``conception/moteur.py::
calculer_conception``, aucune écriture), compare l'empreinte à la version
courante du porteur — égale ⇒ RIEN n'est écrit, sauf ``forcer`` — puis range la
version suivante par la primitive ``ConceptionLead.ranger`` (plus haut + 1 sous
point de sauvegarde ; l'ancienne passe à ``courante=False``) et émet
``core.events.conception_recalculee`` APRÈS la validation de la transaction.
Rien d'autre dans le code n'écrit une ``ConceptionLead``.

Ce qui est rangé (contrat ``contract_samples/conception_lead.json``) : la
sortie du moteur, dont ``blocs`` = le contenu COMPLET de ``etude_params`` tel
que le devis automatique né de cette conception le porterait (sans les notes
vendeur ``journal_auto``), et ``declencheur`` dont la ``raison`` est LA phrase
que lit l'utilisateur (« Recalculé le 23/11 à 14 h 05 : Facture mensuelle (MAD/mois) 900 →
1 200 MAD »), recopiée telle quelle par le chatter du CRM. Aucune clé d'achat ni de
marge n'entre dans ``valeurs`` ni ``blocs`` (parcours récursif). Aucun devis
n'est lu ni écrit ici : un devis envoyé ou accepté ne bouge jamais.
"""
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
import json
import logging

logger = logging.getLogger(__name__)

#: Unité dite après « avant → après » (relecture m4 : « … 900 → 1 200 MAD ») ;
#: les colonnes en kWh portent déjà l'unité dans leur libellé.
UNITES = {'facture_hiver': 'MAD', 'facture_ete': 'MAD'}
#: Origines admises d'un déclencheur (contrat, clé ``declencheur.origine``).
ORIGINES = ('lead_entrees_modifiees', 'pose_enregistree', 'regles', 'remplissage', 'manuel', 'filet',
            'calepinage_simule')
#: La fin de la phrase « pourquoi » quand aucun champ n'est nommé.
MOTIFS_ORIGINE = {
    'lead_entrees_modifiees': 'fiche du lead modifiée',
    'pose_enregistree': 'pose enregistrée sur le calepinage',
    'regles': 'règles de calcul mises à jour',
    'remplissage': 'premier calcul',
    'manuel': 'recalcul demandé',
    'filet': 'entrées du lead changées hors du chemin habituel',
    'calepinage_simule': 'simulation du calepinage refaite',
}


@dataclass(frozen=True)
class Relance:
    """Ce que ``relancer`` rend : la version COURANTE du porteur après l'appel
    (``None`` si le porteur est refusé), ``ecrite`` (une version a-t-elle été
    rangée), le résultat du moteur (``None`` sans calcul) et le ``refus`` du
    PORTEUR (``{code, champ, message}``, ex. dossier d'appel d'offres)."""
    conception: object
    ecrite: bool
    resultat: object = None
    refus: object = None


def relancer(lead, *, company, declencheur, auteur=None, forcer=False, toit=None, calepinage_id=None,
             imposes=None):
    """La conception du porteur (de ``company`` seulement) recalculée et, si
    son empreinte a changé (ou ``forcer``), rangée en version suivante.

    Porteur (ADEV136, réponse Q3 du 23/11) : le ``lead`` ; sans lead, le
    calepinage ``calepinage_id`` lui-même (son lead s'il en a un, sinon la
    version est rangée sur ``calepinage_id`` avec ``lead=None``). Un dossier
    d'appel d'offres n'est PAS calculé : ses règles de cahier des charges
    restent hors du moteur (``Relance.refus``, rien n'est écrit).
    ``declencheur`` : ``{champs: [{champ, avant, apres}], origine}`` (``raison``
    est construite ici, une ``raison`` passée est remplacée) ; ``auteur`` :
    l'utilisateur (``None`` = tâche du moteur) ; ``toit`` : la pose servie (son
    ``empreinte`` et son ``plafond_panneaux`` entrent dans le calcul). Une
    empreinte égale n'appelle même pas le calcul (``Relance.resultat`` vaut
    alors ``None``).

    ``imposes`` (ADEV135, forme ``composition_imposee.CHAMPS_IMPOSES``) : la
    composition IMPOSÉE par un humain ; absente, celle que le calepinage
    ``calepinage_id`` porte (ACAL2013 : module / onduleur désignés à la main à
    l'étape Électrique, ``porte_calepinage.designations_du_calepinage``) — elle
    entre dans l'empreinte, donc une désignation changée range une version."""
    from django.utils import timezone

    from apps.ventes.conception.entrees import entrees_pour
    from apps.ventes.conception.moteur import calculer_conception, empreinte_conception, reglages_lus_sans_creer
    from apps.ventes.models import ConceptionLead

    from apps.crm.selectors import lead_efface

    debut = timezone.now()  # relecture E3 Q5 : avant toute lecture des entrées
    origine, champs = _declencheur_valide(declencheur)
    if lead is not None and calepinage_id is None:
        # Lane E6e (T4-X5-003) — UNE conception par lead : son calepinage ouvert (pose et
        # désignations) entre quel que soit le déclencheur, pas seulement côté calepinage.
        from apps.ventes.conception.porte_calepinage import calepinage_du_lead
        calepinage_id, toit = calepinage_du_lead(company, lead, None, toit)
    try:
        lead, porteur, refus = _porteur(lead, company, calepinage_id)
    except ValueError:
        if lead is None or calepinage_id is None:
            raise
        # Relecture E3 M1 — porteur LEAD : son calepinage archivé, illisible
        # ou relié à un autre lead n'est pas une erreur ; la conception du lead
        # continue SANS cette pose (sinon elle ne bougerait plus jamais).
        logger.warning('Conception du lead #%s : calepinage #%s archivé ou relié ailleurs, '
                       'recalcul sans cette pose', getattr(lead, 'pk', None), calepinage_id)
        calepinage_id, toit = None, None
        lead, porteur, refus = _porteur(lead, company, None)
    if refus is not None:
        return Relance(None, False, None, refus)
    if lead_efface(lead):  # relecture E3 B1 (loi 09-08) : rien calculé, rangé ni émis
        return Relance(None, False, None, dict(REFUS_LEAD_EFFACE))
    courante = _courante(ConceptionLead, company, porteur)
    souple, lu = False, None
    if calepinage_id:
        from apps.ventes.conception.porte_calepinage import toit_avec_hors_chaine
        from apps.ventes.selectors_calepinage import calepinage_de_societe
        # D-ACAL-275 — la ligne du calepinage lue UNE fois (désignations, relevé collé, panneaux
        # hors chaîne) : décâbler un module change l'empreinte, la conception est refaite.
        lu = calepinage_de_societe(calepinage_id, company)
        toit = toit_avec_hors_chaine(toit, lu)
    if imposes is None and calepinage_id:
        from apps.ventes.conception.porte_calepinage import designations_du_calepinage
        # Relecture E6 B2 : désignations du calepinage = imposition SOUPLE (jamais un refus).
        imposes = designations_du_calepinage(company, calepinage_id, lu) or None
        souple = imposes is not None
    from apps.ventes.conception.moteur import consommation_imposee, separer_consommation
    from apps.ventes.conception.porte_calepinage import contexte_de_la_relance
    # Reste d'ACAL2020 (niveau 15) : la consommation imposée (``imposes.consommation`` ou le relevé
    # collé au calepinage) — une COPIE du lead la porte (jamais écrite), comptée dans l'empreinte.
    imposes_recus = imposes
    lead, _conso = consommation_imposee(lead, company, calepinage_id, imposes, lu=lu)
    imposes = separer_consommation(imposes)[0]
    # Relecture E6 — jamais de simulation de pose dans une requête (la tâche et la commande
    # posent ``contexte_de_pose(simuler=True)``) ; une requête la met en file au nom de l'auteur.
    with reglages_lus_sans_creer(company), contexte_de_la_relance(auteur):
        entrees = entrees_pour(lead, company, toit=toit)
        if courante is not None and courante.empreinte == empreinte_conception(entrees, imposes) and not forcer:
            return Relance(courante, False, None)
        resultat = calculer_conception(lead, company, entrees=entrees, toit=toit, calepinage_id=calepinage_id,
                                       imposes=imposes, **({'souple': True} if souple else {}))
    from apps.ventes.conception.batterie_dite import batterie_changee
    origine, champs = _pourquoi(courante, entrees, origine, champs)
    champs = champs + batterie_changee(courante, resultat, company)  # lot 69 : ancienne → nouvelle, dite
    maintenant = timezone.now()

    def fiche_inchangee():  # ACAL2127 : la fiche relue donne-t-elle encore les entrées de CE calcul ?
        from apps.crm.selectors import get_company_lead
        relu = get_company_lead(company, lead.pk) if porteur.get('lead') is not None else None
        if relu is None:
            return False
        relu = consommation_imposee(relu, company, calepinage_id, imposes_recus)[0]
        with reglages_lus_sans_creer(company), contexte_de_la_relance(auteur):
            return (empreinte_conception(entrees_pour(relu, company, toit=toit), imposes)
                    == empreinte_conception(entrees, imposes))
    version = ConceptionLead.ranger(
        lead=porteur.get('lead'), calepinage_id=calepinage_id, company=company,
        calcule_le=maintenant, calcule_par=auteur,
        declencheur={'raison': phrase_du_declencheur(porteur.get('lead'), champs, origine, maintenant, company),
                     'champs': champs, 'origine': origine},
        empreinte_pose=entrees.empreinte_pose, sauf_empreinte=None if forcer else resultat.empreinte,
        garde=_garde_de_rangement(company, porteur.get('lead'), debut, entrees.empreinte_pose, fiche_inchangee,
                                  calepinage_id),
        **_champs_ranges(resultat))
    if version is None:  # lead effacé entre-temps, ou version plus récente déjà rangée : rien
        return Relance(None, False, resultat)
    if not version.ecrite:  # relance simultanée des mêmes entrées : déjà rangée (relecture m1)
        return Relance(version, False, resultat)
    _annoncer_apres_validation(version)
    from apps.ventes.conception.porte_calepinage import resimuler_si_la_conso_a_change
    resimuler_si_la_conso_a_change(company, calepinage_id)  # R27-5 : jamais l'ancienne conso « à jour »
    return Relance(version, True, resultat)


def _pourquoi(courante, entrees, origine, champs):
    """Relecture E4 B1 — ce que la phrase DIT : les champs nommés par
    l'appelant, plus les réglages société changés depuis la version courante
    (« catalogue modifié », « TVA modifiée ») et, quand l'appelant n'en nomme
    aucun (filet, devis demandé), les entrées du lead changées (« Raccordement
    Monophasé → Triphasé »). Une version d'avant ce suivi, sans autre
    changement, est dite « règles de calcul mises à jour »."""
    from apps.ventes.conception.societe import changements, format_d_avant

    if courante is None:
        return origine, champs
    ancienne = courante.entrees_utilisees
    releves = changements(ancienne, entrees.entrees_utilisees, champs)
    if not champs and not releves and origine == 'filet' and format_d_avant(ancienne):
        return 'regles', champs
    return origine, champs + _declencheur_valide({'origine': origine, 'champs': _phase_saisie(_materiel_designe(
        releves, ancienne, entrees.entrees_utilisees), entrees.entrees_utilisees)})[1]


#: Lot 41 — le raccordement lu dans les Saisies électriques du calepinage (fiche muette), dit en mots.
CHAMP_PHASE_SAISIE = 'phase_du_calepinage'
PHASES_DITES = {'monophase': 'monophasé', 'triphase': 'triphasé'}


def _phase_saisie(releves, nouvelle):
    """Le changement de « raccordement » dont la valeur vient du calepinage (``source`` des entrées)
    porte le champ :data:`CHAMP_PHASE_SAISIE` : la phrase dit d'où la phase est lue."""
    entree = (nouvelle or {}).get('raccordement') or {}
    if entree.get('source') != 'calepinage' or entree.get('valeur') not in PHASES_DITES:
        return releves
    return [dict(c, champ=CHAMP_PHASE_SAISIE) if c['champ'] == 'raccordement' else c for c in releves]


#: Lane E6e — les entrées du matériel DÉSIGNÉ à l'étape Électrique, dites en UN morceau.
DESIGNES = ('module_designe', 'onduleur_designe')
CHAMP_MATERIEL_DESIGNE = 'materiel_designe'


def _materiel_designe(releves, ancienne, nouvelle):
    """Les changements relevés, ceux du module / onduleur désignés réunis en UN champ
    ``materiel_designe`` (``avant`` / ``apres`` = « <module> / <onduleur> », un rôle sans
    désignation dit « matériel du moteur ») ; rien quand la paire n'a pas changé."""
    autres = [c for c in releves if c['champ'] not in DESIGNES]
    paires = [tuple(((e or {}).get(cle) or {}).get('valeur') for cle in DESIGNES) for e in (ancienne, nouvelle)]
    if paires[0] == paires[1]:
        return autres

    def _dite(paire):
        return None if not any(paire) else ' / '.join(v or 'matériel du moteur' for v in paire)
    return autres + [{'champ': CHAMP_MATERIEL_DESIGNE, 'avant': _dite(paires[0]), 'apres': _dite(paires[1])}]


def _garde_de_rangement(company, lead, debut, empreinte_pose=None, fiche_inchangee=None, calepinage_id=None):
    """La garde de ``ConceptionLead.ranger``, SOUS sa transaction :

    * relecture E3 B1(b) — la ligne du lead est VERROUILLÉE et relue : effacé
      (ou disparu) pendant le calcul ⇒ rien n'est rangé (le scrub prend le
      même verrou : il passe avant ou après, jamais au milieu) ;
    * relecture E3 Q5 — une version courante calculée APRÈS le début de cette
      relance (une relance plus récente, d'autres entrées) n'est jamais
      recouverte par des entrées plus anciennes ;
    * ACAL2127 — sauf quand c'est ELLE qui porte les entrées anciennes : un recalcul
      plus lent, parti avant, a rangé pendant ce calcul-ci. Même pose et fiche relue
      identique à ce que ce calcul a lu (``fiche_inchangee``) ⇒ ce calcul est celui
      du dernier état de la fiche, il est rangé (sinon l'ancienne note restait) ;
    * lot 55 (rejeu 24) — de même quand la version courante porte une AUTRE pose que
      celle que le calepinage a enregistrée et que ce calcul-ci porte la pose enregistrée
      (relue sous la garde) : la relance de la pose N, partie avant, a rangé N pendant le
      calcul de la pose N+1 ; refusée, la fiche gardait N, une pose de retard."""
    from apps.crm.selectors import lead_efface_sous_verrou

    def garde(deja):
        if lead is not None and lead_efface_sous_verrou(company, lead.pk):
            logger.info('Conception du lead #%s non rangée : lead effacé pendant le calcul', lead.pk)
            return False
        courante = deja.filter(courante=True).only('pk', 'calcule_le', 'empreinte_pose').first()
        if courante is not None and courante.calcule_le is not None and courante.calcule_le > debut:
            meme_pose = (courante.empreinte_pose or '') == (empreinte_pose or '')
            pose_du_jour = meme_pose or _pose_enregistree(company, calepinage_id, empreinte_pose)
            if fiche_inchangee is not None and pose_du_jour and fiche_inchangee():
                return True
            logger.info('Conception non rangée : la version #%s, plus récente, est déjà courante', courante.pk)
            return False
        return True
    return garde


def _pose_enregistree(company, calepinage_id, empreinte_pose):
    """Lot 55 — ``empreinte_pose`` est-elle LA pose que le calepinage ``calepinage_id`` (de
    ``company``) porte en base à cet instant ? ``False`` sans pose ou sans calepinage."""
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    if not empreinte_pose or not calepinage_id:
        return False
    calepinage = calepinage_de_societe(calepinage_id, company)
    return calepinage is not None and (calepinage.layout_hash or '').strip() == empreinte_pose


def _courante(modele, company, porteur):
    """La version courante lue AVANT le calcul (sans verrou : la décision
    d'écrire est reprise sous verrou par ``ConceptionLead.ranger``)."""
    return modele.objects.filter(company=company, courante=True, **porteur).first()


CODE_APPEL_OFFRES = 'appel_offres_hors_moteur'
#: Relecture E3 B1 — un lead effacé (loi 09-08) n'a plus de conception : ses
#: entrées effacées ne sont jamais recopiées dans une version.
REFUS_LEAD_EFFACE = {'code': 'lead_efface', 'champ': 'nom',
                     'message': 'Lead effacé (loi 09-08) : aucune conception.'}


def _porteur(lead, company, calepinage_id, calepinage=None):
    """``(lead du calcul, filtre du porteur, refus)``. Un calepinage d'une
    autre société est introuvable (``ValueError``, comme un lead étranger).
    Résolution bornée à la SOCIÉTÉ seulement : pour les appelants système (la
    tâche du moteur n'a pas d'utilisateur). Une route passe ``calepinage``
    (et le lead) déjà résolus dans la portée de l'appelant (relecture B1)."""
    if calepinage is not None:
        calepinage_id = calepinage.pk
    if calepinage_id is None:
        if getattr(lead, 'company_id', None) != getattr(company, 'pk', None):
            raise ValueError('Lead hors de la société : aucune conception.')
        return lead, {'lead': lead}, None
    from apps.crm.selectors import get_company_lead
    from apps.ventes.selectors_calepinage import calepinage_de_societe

    calepinage = calepinage if calepinage is not None else calepinage_de_societe(calepinage_id, company)
    if calepinage is None or calepinage.company_id != company.pk:
        raise ValueError('Calepinage hors de la société : aucune conception.')
    if calepinage.appel_offre_id:
        return None, None, {
            'code': CODE_APPEL_OFFRES, 'champ': 'appel_offre_id',
            'message': "Dossier d'appel d'offres : ses règles de cahier des charges (16 modules par chaîne, "
                       "60 kWc par onduleur) restent hors du moteur unique."}
    lead = lead or (get_company_lead(company, calepinage.lead_id) if calepinage.lead_id else None)
    if lead is not None:
        if lead.company_id != company.pk or (calepinage.lead_id and calepinage.lead_id != lead.pk):
            raise ValueError("Ce lead n'est pas celui du calepinage : aucune conception.")
        return lead, {'lead': lead}, None
    from apps.ventes.conception.moteur import lead_du_calepinage
    return lead_du_calepinage(calepinage, company), {'lead__isnull': True, 'calepinage_id': calepinage.pk}, None


class SaisieRefusee(ValueError):
    """Une valeur tapée de l'aperçu inexploitable : ``champ`` la nomme."""

    def __init__(self, message, champ):
        super().__init__(message)
        self.champ = champ


@contextmanager
def _pose_lue_une_fois():
    """L93K-1 — l'aperçu n'écrit rien : la simulation du calepinage et le productible qu'il en tire y sont lus une
    fois. Une taille autre que la pose (l'option à 5 panneaux d'une pose de 8) les relisait 27 fois."""
    from apps.ventes.conception.porte_calepinage import pose_lue_une_fois, une_publication_par_dossier
    from apps.ventes.horaire.productible_pose import servi_lu_une_fois

    with une_publication_par_dossier(), servi_lu_une_fois(), pose_lue_une_fois():
        yield


#: L93K-1 — l'état de la colonne « avec batterie » d'un aperçu à deux colonnes dont le calcul n'a pas abouti.
ETAT_COLONNE_ECHEC, CODE_COLONNE_INDISPONIBLE = 'echec', 'colonne_avec_indisponible'
MESSAGE_COLONNE_INDISPONIBLE = ("Le calcul de l'option avec batterie n'a pas abouti : les chiffres de l'option sans "
                                "batterie restent affichés. Réessayez dans un instant.")


@_pose_lue_une_fois()
def apercu_des_deux_colonnes(lead, company, *, imposes_avec, **commun):
    """L93K-1 — l'aperçu d'un devis à DEUX options de tailles différentes, en une réponse : la colonne « sans
    batterie » (``commun['imposes']``) à la forme habituelle, et ``colonne_avec`` = l'aperçu de l'option « avec
    batterie » (``imposes_avec``), même forme. L'écran les demandait en deux requêtes et n'affichait rien quand la
    seconde échouait : ici l'échec de la colonne batterie (refus de saisie, pose en cours de simulation, erreur) se
    range dans ``colonne_avec`` (``etat`` « echec », sa phrase) et la colonne « sans » est servie. La pose du
    calepinage est lue une fois pour les deux. Rien n'est écrit."""
    from apps.ventes.conception.porte_calepinage import SimulationEnCours

    sortie, refus = apercu_conception(lead, company, deux_options=True, **commun)
    if refus is not None or sortie.get('etat') != 'complet':
        return sortie, refus
    echec = {'etat': ETAT_COLONNE_ECHEC, 'code': CODE_COLONNE_INDISPONIBLE, 'detail': MESSAGE_COLONNE_INDISPONIBLE}
    try:
        avec = apercu_conception(lead, company, deux_options=True, **dict(commun, imposes=imposes_avec))[0]
    except SaisieRefusee as exc:
        avec = dict(echec, detail=str(exc), champ=exc.champ)
    except SimulationEnCours as exc:
        avec = dict(echec, detail=exc.message, champ=exc.field or 'calepinage')
    except Exception:  # noqa: BLE001 — la colonne « sans » déjà calculée reste servie (D-ENF22-BLE001)
        logger.exception("Aperçu à deux colonnes : la colonne « avec batterie » n'a pas abouti")
        avec = echec
    return dict(sortie, colonne_avec=avec), None


@_pose_lue_une_fois()
def apercu_conception(lead, company, *, calepinage_id=None, calepinage=None, saisies=None, imposes=None,
                      investissement=None, devis=None, deux_options=False):
    """ADEV137/ADEV152 — la sortie du moteur (contrat, clés ``CLES_SORTIE``)
    pour des valeurs TAPÉES et non enregistrées, SANS AUCUNE ÉCRITURE : le
    porteur (lead, ou calepinage sans lead) est copié en mémoire, ses colonnes
    d'entrée (``CHAMPS_ENTREES`` du marché) reçoivent ``saisies`` (provenance
    ``saisie``), ``imposes`` = champs imposés de ``POST devis/auto/``
    (``composition_imposee.CHAMPS_IMPOSES``, résidentiel). Rend ``(sortie,
    refus du porteur)`` ; ``SaisieRefusee`` pour une saisie hors liste ou
    illisible. E7d (M1) : ``investissement`` = ``{option: MAD TTC de vente}`` des
    lignes de l'écran, le prix du payback de chaque option (``valeurs._payback``).
    MAJEUR1i : ``devis`` = le devis ouvert ; la pose écartée par la saisie, le calcul se fait sur SA
    production (celle de son étude et de son document), pas sur le plan par défaut d'un toit supposé.
    L93K-4 : ``deux_options`` = l'option imposée est la colonne d'un devis à deux options. D-ACAL-416 : « sans »
    y lit la simulation heure par heure du calepinage, comme son document et comme un devis sans batterie."""
    import copy

    from django.core.exceptions import ValidationError

    from apps.ventes.conception import pose_de_l_apercu as P
    from apps.ventes.conception.champs import CHAMPS_ENTREES
    from apps.ventes.conception.entrees import marche_du_lead
    from apps.ventes.conception.livrabilite import livrabilite
    from apps.ventes.conception.moteur import (
        calculer_conception, consommation_imposee, reglages_lus_sans_creer, sans_cles_interdites)
    from apps.ventes.conception.porte_calepinage import SimulationEnCours
    from apps.ventes.domain.composition_imposee import imposition_du_corps
    from apps.ventes.domain.geometrie import batterie_choisie

    if lead is None and calepinage is None and calepinage_id is None:
        # ADEV152 — devis SANS lead ni calepinage : un lead NON ENREGISTRÉ de la
        # société ne portant que les valeurs tapées (comme ``lead_du_calepinage``).
        from django.apps import apps as registre
        lead = registre.get_model('crm', 'Lead')(company=company)
        lead.devis_sans_lead = True  # R11-20 : un refus de lieu nomme le champ « Ville » du devis
    lead, _filtre, refus = _porteur(lead, company, calepinage_id, calepinage)
    if refus is not None:
        return None, refus
    copie, saisies = copy.copy(lead), dict(saisies or {})  # jamais enregistrée
    if 'type_installation' in saisies:
        copie.type_installation = saisies['type_installation']
    try:
        admis = CHAMPS_ENTREES[marche_du_lead(copie)]
    except ValueError as exc:
        raise SaisieRefusee(str(exc), 'type_installation')
    for champ, valeur in saisies.items():
        if champ not in admis:
            raise SaisieRefusee('« %s » n\'est pas une entrée du moteur pour ce marché.' % champ, champ)
        try:
            setattr(copie, champ, copie._meta.get_field(champ).to_python(valeur))
        except (ValidationError, TypeError, ValueError):
            raise SaisieRefusee('Valeur illisible pour « %s ».' % champ, champ)
    copie = _avec_la_consommation_de_l_apercu(copie, company, imposes)
    prix = _investissement_valide(investissement)
    if devis is not None:  # L93K-1 : ses lignes, relues à chaque taille jugée (11 fois), lues une fois
        from django.db.models import prefetch_related_objects
        prefetch_related_objects([devis], 'lignes')
    # MAJEUR1 — un devis neuf ne nomme aucun calepinage : la pose du lead, celle que lit sa fiche ; un autre
    # matériel tapé : le calcul suit la saisie, sans la pose. Rejeu 25 — nommé : la même règle.
    lu, nomme = P.calepinage_lu(lead, company, calepinage), calepinage is not None
    copie = consommation_imposee(copie, company, lu.pk if lu is not None else None, lu=lu)[0]
    with reglages_lus_sans_creer(company):
        pk, composition, souple = P.pose_a_lire(lead, company, lu, marche_du_lead(copie),
                                                imposition_du_corps(imposes or {}) or None)
        try:
            resultat = calculer_conception(copie, company, imposes=composition, investissement=prix,
                                           calepinage_id=pk, souple=souple, pour_l_ecran=True,
                                           deux_options=deux_options,
                                           devis_ouvert=devis if lu is not None and pk is None else None)
        except SimulationEnCours:
            if nomme:
                raise
            resultat = calculer_conception(copie, company, imposes=composition, investissement=prix, souple=souple,
                                           pour_l_ecran=True)
            resultat.suppositions = [*resultat.suppositions, P.pose_non_simulee()]
        _tailles_des_options(resultat)
    for champ in saisies:
        resultat.entrees_utilisees[champ] = {'valeur': _en_json(getattr(copie, champ)), 'source': 'saisie'}
    sortie = sans_cles_interdites(_en_json(resultat.sortie()))
    # MAJEUR1 — le même verdict que la fiche du lead (``selectors_conception._forme``), de la même fonction.
    return dict(sortie, sur_la_pose=P.sur_la_pose(resultat), livrabilite=livrabilite(*(
        sortie[cle] for cle in ('etat', 'marche', 'option_retenue', 'valeurs', 'blocs')),
        choisie=lambda: batterie_choisie(getattr(lu, 'roof_layout', None), copie))), None


def _tailles_des_options(resultat):
    """T4-X4-018 — le tableau des tailles de l'APERÇU (``blocs.dimensionnement.tableau``)
    porte une ligne à la taille de CHAQUE option servie, marquée ``taille_du_devis``
    (options de cette taille) : ``recommander_taille`` borne son balayage à la parité + 1
    panneau (``bornes_candidates``) quand l'option avec batterie de la conception monte
    au-delà pour remplir sa batterie. Une taille absente est calculée par LE même
    balayage, à cette seule taille (``etudes_lignes.lignes_aux_tailles``). Aperçu
    seulement : la version rangée n'est pas touchée."""
    from apps.ventes.conception.etudes_lignes import lignes_aux_tailles
    from apps.ventes.conception.livrabilite import ligne_avec_la_batterie_du_devis
    from apps.ventes.conception.valeurs import batteries_de_l_option

    bloc = (resultat.blocs or {}).get('dimensionnement')
    if resultat.etat != 'complet' or resultat.marche != 'residentiel' or not isinstance(bloc, dict) \
            or not resultat.lignes:
        return
    tailles = {}
    for option, table in (resultat.valeurs or {}).items():
        nb = (table.get('nb_panneaux') or {}).get('valeur')
        if nb:
            tailles.setdefault(int(nb), []).append(option)
    if not tailles:
        return
    tableau = [dict(li, taille_du_devis=tailles[li.get('panneaux')]) if li.get('panneaux') in tailles else li
               for li in bloc.get('tableau') or []]
    presentes = {li.get('panneaux') for li in tableau}
    manquantes = [nb for nb in tailles if nb not in presentes]
    if manquantes:
        ajoutees = lignes_aux_tailles(resultat.lignes[0].devis, resultat.lignes, manquantes)
        tableau += [dict(li, taille_du_devis=tailles[li['panneaux']]) for li in ajoutees]
    if 'avec' in resultat.valeurs:  # MAJEUR1c — à la taille du devis, les économies de SA batterie
        batteries = batteries_de_l_option(resultat, 'avec')
        tableau = [ligne_avec_la_batterie_du_devis(li, resultat.valeurs['avec'], batteries)
                   if 'avec' in (li.get('taille_du_devis') or ()) else li for li in tableau]
    resultat.blocs = dict(resultat.blocs, dimensionnement=dict(
        bloc, tableau=sorted(tableau, key=lambda li: li.get('panneaux') or 0)))


def _investissement_valide(brut):
    """E7d (revue lot 4, M1) — ``{option: MAD}`` (options ``sans`` / ``avec``, montant de
    VENTE TTC > 0, fini), ou ``None`` ; ``SaisieRefusee`` nommant ``investissement[.<option>]``."""
    import math

    if brut is None:
        return None
    if not isinstance(brut, dict):
        raise SaisieRefusee('« investissement » est un objet {option : montant TTC}.', 'investissement')
    propre = {}
    for option, montant in brut.items():
        champ = 'investissement.%s' % option
        if option not in ('sans', 'avec'):
            raise SaisieRefusee('Option inconnue : %s (sans ou avec).' % option, champ)
        if isinstance(montant, bool) or not isinstance(montant, (int, float)) or not math.isfinite(montant) \
                or montant <= 0:
            raise SaisieRefusee('« %s » : un montant TTC positif est attendu.' % champ, champ)
        propre[option] = float(montant)
    return propre or None


def _avec_la_consommation_de_l_apercu(copie, company, imposes):
    """Reste d'ACAL2020 — ``imposes.consommation`` de l'écran devis (``conception/
    consommation_imposee.py`` : douze factures saisies, facture réelle, saisie), validée UNE
    fois là-bas et posée sur la copie du porteur ; l'aperçu n'écrit rien, donc elle est
    acceptée au niveau de règles courant. Hors forme ⇒ ``SaisieRefusee`` nommant le champ."""
    from apps.ventes.conception import consommation_imposee as CI

    brute = CI.separer(imposes)[1]
    if brute is None:
        return copie
    try:
        imposee = CI.valider(brute)
    except CI.ConsommationRefusee as exc:
        raise SaisieRefusee(str(exc), 'imposes.' + exc.champ)
    return CI.imposer(copie, company, imposee=imposee)[0]


def _declencheur_valide(declencheur):
    declencheur = declencheur or {}
    origine = declencheur.get('origine')
    if origine not in ORIGINES:
        raise ValueError('Origine de relance inconnue : « %s » (admises : %s).' % (origine, ', '.join(ORIGINES)))
    champs = [{'champ': str(c['champ']), 'avant': _en_json(c.get('avant')), 'apres': _en_json(c.get('apres'))}
              for c in declencheur.get('champs') or []]
    return origine, champs


def _champs_ranges(resultat):
    """La sortie du moteur à la forme des colonnes (JSON pur, sans achat ni
    marge : ``moteur.sans_cles_interdites``, seule définition du paquet).
    ``blocs`` est celui du moteur (``etude_params`` complet)."""
    from apps.ventes.conception.moteur import sans_cles_interdites as _sans_achat_ni_marge
    return {
        'etat': resultat.etat, 'refus': _en_json(resultat.refus), 'marche': resultat.marche,
        'option_retenue': resultat.option_retenue or '',
        'valeurs': _sans_achat_ni_marge(_en_json(resultat.valeurs)),
        'blocs': _sans_achat_ni_marge(_en_json(resultat.blocs)),
        'entrees_utilisees': _en_json(resultat.entrees_utilisees),
        'suppositions': _en_json(resultat.suppositions),
        'empreinte': resultat.empreinte, 'niveau_regles': resultat.niveau_regles,
        'version_moteur': resultat.version_moteur,
    }


def _annoncer_apres_validation(version):
    """``conception_recalculee`` une fois la version validée en base."""
    from django.db import transaction

    from core.events import conception_recalculee

    def annoncer():
        conception_recalculee.send_robust(
            sender=type(version), company_id=version.company_id, lead_id=version.lead_id,
            calepinage_id=version.calepinage_id, version=version.version, declencheur=version.declencheur)
    transaction.on_commit(annoncer)
    if version.lead_id and version.etat == 'complet':
        # Relecture E4 M2 — ADEV147 après CHAQUE écriture, en tâche (jamais dans la requête).
        from apps.ventes.conception.receivers import mettre_suivi_en_file
        transaction.on_commit(lambda: mettre_suivi_en_file(version.company_id, version.lead_id))


# ── Relecture E5 B1 — la porte de LECTURE du calepinage (jamais une impasse) ─

def conception_ou_calcul(company, lead_id=None, *, calepinage_id=None, en_liste=False):
    """``(conception, en_cours)`` du porteur : la version COURANTE à la forme du
    contrat (``selectors_conception.conception_courante``, qui reste une
    lecture) ; sans version rangée d'un LEAD, UNE relance dédupliquée part en
    file (``receivers.mettre_en_file``, le mécanisme du filet ADEV140 — jamais
    une seconde file, jamais un calcul dans la requête ; origine
    ``remplissage`` : « premier calcul ») et ``en_cours`` dit qu'elle est partie
    ou déjà en file. Un calepinage SANS lead n'en met aucune : le moteur le
    refuserait faute de lieu (``moteur.lead_du_calepinage`` ne porte ni ville
    ni GPS). Lue UNE fois par requête (mémo ``core.request_cache``), sans le suivi des
    devis (``ecart_devis`` / brouillons servis vides : le calepinage sert son propre écart).
    ``en_liste`` (une LISTE, ex. la file « à traiter ») : rien du moteur — ni empreinte des
    entrées (péremption), ni relance en file ; la version rangée est lue telle quelle
    (``perimee`` à faux), ``None`` sans version."""
    from core import request_cache

    if company is None or not getattr(company, 'pk', None):
        return None, False
    cle = ('ventes.conception.courante', company.pk, lead_id, None if lead_id else calepinage_id, en_liste)
    return request_cache.memoize(cle, lambda: _conception_ou_calcul(company, lead_id, calepinage_id, en_liste))


def _conception_ou_calcul(company, lead_id, calepinage_id, en_liste=False):
    from apps.ventes.conception.receivers import mettre_en_file
    from apps.ventes.selectors_conception import conception_courante

    # Le calepinage sert lui-même l'écart du devis qu'il montre (``devis_retenu.bloc_conception``).
    conception = conception_courante(company, lead_id, calepinage_id=calepinage_id, suivi_des_devis=False,
                                     peremption=not en_liste)
    if conception is not None or not lead_id or en_liste:
        return conception, False
    issue = mettre_en_file(company.pk, lead_id=lead_id, origine='remplissage', champs=[])
    return None, issue in ('lancee', 'deja_en_file')


def premier_calcul_en_masse(company, lead_id):
    """Lot 41 — un travail de masse (« Tout recalculer ») a simulé la pose d'un lead SANS conception
    rangée : son premier calcul part dans la file ``bulk`` (jamais devant le geste d'un commercial),
    dédupliqué comme toute relance. Rend l'issue de ``mettre_en_file``, ``None`` quand une version
    courante existe déjà (rien à faire) ou sans lead."""
    from apps.ventes.conception.receivers import mettre_en_file
    from apps.ventes.selectors_conception import conception_courante

    if company is None or not getattr(company, 'pk', None) or not lead_id:
        return None
    if conception_courante(company, lead_id, suivi_des_devis=False, peremption=False) is not None:
        return None
    return mettre_en_file(company.pk, lead_id=lead_id, origine='remplissage', champs=[], file='bulk')


# ── La phrase « pourquoi » (lue telle quelle au chatter du lead) ─────────────

def phrase_du_declencheur(lead, champs, origine, quand, company=None):
    """« Recalculé le 23/11 à 14 h 05 : Facture mensuelle (MAD/mois) 900 → 1 200 MAD » — date et
    heure locales, chaque champ changé sous le libellé que montrent la fiche et
    l'historique du lead (``crm.selectors.libelle_champ_lead``), avant → après."""
    from apps.ventes.conception.batterie_dite import CHAMP_BATTERIE
    from core.tz_display import to_company_tz

    # Heure de la SOCIÉTÉ (la même que l'arbre du lead), pas celle du serveur.
    moment = to_company_tz(quand, company or getattr(lead, 'company', None))
    debut = 'Recalculé le %s à %d h %02d' % (moment.strftime('%d/%m'), moment.hour, moment.minute)
    champs = _champs_dits(lead, champs)
    if not champs:
        return '%s : %s' % (debut, MOTIFS_ORIGINE[origine])
    morceaux = [_morceau(lead, c) for c in champs]
    if all(c['champ'] == CHAMP_BATTERIE for c in champs):  # lot 69 : la batterie est un effet, le motif se dit d'abord
        morceaux.insert(0, MOTIFS_ORIGINE[origine])
    return '%s : %s' % (debut, ' ; '.join(morceaux))


HEURES = ('heure_debut', 'heure_fin')


def _champs_dits(lead, champs):
    """R45-7 — une valeur inchangée (« 22 → 22 ») ne se dit pas ; début et fin de journée se lisent
    ensemble, en plage : « Heures d'ouverture : 8 h–22 h → 6 h–22 h » (l'heure inchangée vient du lead)."""
    changes = [c for c in champs or [] if c.get('avant') is None or c.get('avant') != c.get('apres')]
    heures = {c['champ']: c for c in changes if c['champ'] in HEURES}
    if not heures:
        return changes

    def borne(champ, cote):
        return heures[champ][cote] if champ in heures else getattr(lead, champ, None)

    plage = {'champ': 'plages',
             'avant': {'ouvre': [[borne('heure_debut', 'avant'), borne('heure_fin', 'avant')]]},
             'apres': {'ouvre': [[borne('heure_debut', 'apres'), borne('heure_fin', 'apres')]]}}
    place = min(i for i, c in enumerate(changes) if c['champ'] in HEURES)
    autres = [c for c in changes if c['champ'] not in HEURES]
    return autres[:place] + [plage] + autres[place:]


def _morceau(lead, c):
    from apps.ventes.conception.societe import MOTIFS

    if c['champ'] == CHAMP_MATERIEL_DESIGNE:  # lane E6e : la désignation de l'atelier, en mots
        return ("matériel désigné à l'atelier : %s" % c['apres'] if c['apres']
                else "désignation retirée à l'atelier : matériel du moteur")
    if c['champ'] == CHAMP_PHASE_SAISIE:
        return 'Raccordement %s, lu dans les Saisies électriques du calepinage' % PHASES_DITES.get(
            c['apres'], c['apres'])
    if c['champ'] == 'plages':  # R44-5 : {'ouvre': [[8, 22]]} se lit « 8 h–22 h », jamais en dictionnaire brut
        return "Heures d'ouverture : %s → %s" % (_plages_lisibles(c['avant']), _plages_lisibles(c['apres']))
    if c['champ'] in MOTIFS:  # relecture E4 B1 : un réglage société, dit en mots
        if c['avant'] is None or c['apres'] is None:
            return MOTIFS[c['champ']]
        return '%s (%s → %s %%)' % (MOTIFS[c['champ']], _lisible(lead, c['champ'], c['avant']),
                                    _lisible(lead, c['champ'], c['apres']))
    return ('%s %s → %s' % (libelle_champ(lead, c['champ']), _lisible(lead, c['champ'], c['avant']),
                            _lisible(lead, c['champ'], c['apres']))
            + (' ' + UNITES[c['champ']] if c['champ'] in UNITES else ''))


def _plages_lisibles(plages):
    """R44-5 — ``{'ouvre': [[8, 22], [14, 18]]}`` → « 8 h–22 h, 14 h–18 h » ; « — » si rien de lisible."""
    intervalles = (plages or {}).get('ouvre') if isinstance(plages, dict) else None
    morceaux = []
    for intervalle in intervalles or []:
        if isinstance(intervalle, (list, tuple)) and len(intervalle) == 2:
            morceaux.append('%s h–%s h' % tuple(_nombre_francais(_nombre(v)) if _nombre(v) is not None else '?'
                                                for v in intervalle))
    return ', '.join(morceaux) or '—'


def _champ_du_modele(lead, champ):
    from django.core.exceptions import FieldDoesNotExist

    try:
        return lead._meta.get_field(champ) if lead is not None else None
    except FieldDoesNotExist:  # colonne inconnue du modèle : libellé brut
        return None


def libelle_champ(lead, champ):
    # Le nom du champ tel que la fiche du lead l'affiche (L5F-198) : la ligne « pourquoi » s'y pose (ALEA69).
    from apps.crm.selectors import libelle_champ_lead
    from apps.ventes.conception.societe import LIBELLES

    libelle = LIBELLES.get(champ) or libelle_champ_lead(champ, lead)
    if libelle:
        return libelle
    modele = _champ_du_modele(lead, champ)
    return str(modele.verbose_name).capitalize() if modele is not None else champ


def _lisible(lead, champ, valeur):
    if valeur in (None, '', [], {}):
        return '—'
    if isinstance(valeur, bool):
        return 'Oui' if valeur else 'Non'
    choix = dict(getattr(_champ_du_modele(lead, champ), 'choices', None) or [])
    if not isinstance(valeur, (list, dict)) and valeur in choix:
        return str(choix[valeur])
    if isinstance(valeur, (int, float, Decimal)) or _nombre(valeur) is not None:
        return _nombre_francais(_nombre(valeur))
    if isinstance(valeur, list):
        return ', '.join(str(v) for v in valeur)
    return str(valeur)


def _nombre(valeur):
    try:
        nombre = Decimal(str(valeur))
    except (InvalidOperation, TypeError, ValueError):  # texte non numérique
        return None
    return nombre if nombre.is_finite() else None


def _nombre_francais(nombre):
    """1200 → « 1 200 » ; 1234.5 → « 1 234,5 » (zéros de fin retirés)."""
    entier = nombre == nombre.to_integral_value()
    texte = '{:,.0f}'.format(nombre) if entier else '{:,.2f}'.format(nombre).rstrip('0').rstrip('.')
    return texte.replace(',', ' ').replace('.', ',')


# ── JSON pur ────────────────────────────────────────────────────────────────

def _defaut_json(valeur):
    if isinstance(valeur, Decimal):
        return int(valeur) if valeur == valeur.to_integral_value() and valeur.as_tuple().exponent >= 0 \
            else float(valeur)
    if isinstance(valeur, (date, datetime)):
        return valeur.isoformat()
    return str(valeur)


def _en_json(valeur):
    return json.loads(json.dumps(valeur, default=_defaut_json))
