"""L5S-020 — les lectures EN LOT de ``RelanceEtapeSerializer``, sorties du
sérialiseur.

Chaque fonction prend la liste des étapes de la réponse (une liste d'un élément
sur une étape seule) et rend un dictionnaire par lead ; le champ du
sérialiseur le garde en contexte (``lu_par_lot``) et y lit sa valeur. Une
lecture par lot, jamais une par touche.
"""
import datetime
import logging
import os.path

from django.utils import timezone

from . import cadence_temps
from .models import Lead, LeadActivity, RelanceEtape

logger = logging.getLogger(__name__)


def lu_par_lot(contexte, memo, parent, obj, lire, cle='lead_id'):
    """La valeur de ``obj`` dans ``contexte[memo]``, rempli par ``lire(etapes)``
    à la première touche dont la ``cle`` n'y est pas. Sur une réponse de LISTE,
    ``parent`` est le ``ListSerializer`` et son ``.instance`` (déjà lu) porte
    toutes les touches de la réponse ; sur un DÉTAIL, ``parent`` est absent.
    Une touche non enregistrée (contrôles purs) se lit seule, sans mémo.
    Un contexte sert UNE réponse : il n'est jamais réutilisé après une écriture,
    le mémo garderait la valeur d'avant."""
    valeur = getattr(obj, cle)
    if valeur is None:
        return lire([obj])[None]
    lues = contexte.setdefault(memo, {})
    if valeur not in lues:
        instances = getattr(parent, 'instance', None)
        etapes = [obj] if instances is None else list(instances)
        if obj not in etapes:
            etapes.append(obj)
        lues.update(lire(etapes))
    return lues[valeur]


def visite_prevue_ou_faite(lead) -> bool:
    """T5-02 — LA règle sans requête : ``Lead.visite_prevue_le`` (date
    posée par la visite, vidée à son annulation — ACVI69) ou
    ``Lead.visite_effectuee`` (posée à la fin de la visite)."""
    return bool(getattr(lead, 'visite_prevue_le', None)
                or getattr(lead, 'visite_effectuee', False))


def visites_par_lead(etapes):
    """``{lead_id: (id, retour_disponible)}`` de la visite terrain la PLUS
    RÉCENTE de chaque lead, lue par le sélecteur de l'app visites (frontière
    M3 : jamais ``apps.visites.models``), ``(None, False)`` sans visite.

    D2 — COÛT BORNÉ, quel que soit le nombre de leads : aucune requête pour un
    lead sans visite prévue ni effectuée (le cas de presque toute la file) ;
    sinon UNE lecture EN LOT (``visites_recentes_par_lead``), jamais une par
    lead (avant ce correctif : mesuré 11 requêtes pour 1 lead, 21 pour 6).
    Best-effort : une lecture en échec rend ``(None, False)``, jamais une
    erreur de file."""
    lues = {t.lead_id: (None, False) for t in etapes}
    avec_visite = [t for t in etapes if visite_prevue_ou_faite(t.lead)]
    if not avec_visite:
        return lues
    candidats = {t.lead_id for t in avec_visite}
    try:
        from apps.visites.selectors import visites_recentes_par_lead
        lignes = visites_recentes_par_lead(avec_visite[0].lead.company, candidats)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'visites_par_lead', exc_info=True)
        lignes = {}
    for lid in candidats:
        ligne = lignes.get(lid)
        if ligne:
            lues[lid] = (ligne['id'], bool(ligne['retour_disponible']))
    return lues


def message_eligible(obj):
    """RLC3 — seule une touche MESSAGE encore À FAIRE lit « ouvert »."""
    return (obj.statut == RelanceEtape.Statut.A_FAIRE
            and obj.canal in (RelanceEtape.Canal.WHATSAPP,
                              RelanceEtape.Canal.EMAIL))


def messages_ouverts_par_lead(etapes):
    """APRF21 — ``{lead_id: [(body, created_at)]}`` des activités « WhatsApp
    ouvert » (la plus récente d'abord) des leads aux touches éligibles, en UNE
    lecture ; aucune sans touche éligible."""
    from .cadence_reperes import prefixe_activite_message_ouvert

    touches = [t for t in etapes if message_eligible(t)]
    lues = {t.lead_id: [] for t in touches}
    if not touches:
        return lues
    commun = os.path.commonprefix(
        [prefixe_activite_message_ouvert(t) for t in touches])
    for lid, body, cree in (
            LeadActivity.objects
            .filter(lead_id__in=set(lues),
                    kind=LeadActivity.Kind.WHATSAPP,
                    body__startswith=commun)
            .order_by('-created_at')
            .values_list('lead_id', 'body', 'created_at')):
        lues[lid].append((body, cree))
    return lues


def message_de_la_touche(obj, activites):
    """La dernière ouverture portant le libellé de CETTE touche, ou ``None``.
    Le préfixe vient de la même fonction que l'écriture."""
    from .cadence_reperes import prefixe_activite_message_ouvert

    prefixe = prefixe_activite_message_ouvert(obj)
    for body, cree in activites:
        if (body or '').startswith(prefixe):
            return cree
    return None


def devis_envoye_par_lead(etapes):
    """17/11/2026 — ``{lead_id: bool}`` : stade « Devis envoyé » ou au-delà
    (Relance, Signé — couvre un devis parti hors ERP), sinon un devis sorti du
    brouillon dans Ventes (``selectors`` de ventes, UNE requête pour tous les
    leads restants, aucune s'il n'en reste pas)."""
    from . import stages

    stades_avec_devis = (stages.QUOTE_SENT, stages.FOLLOW_UP, stages.SIGNED)
    lues = {t.lead_id: getattr(t.lead, 'stage', None) in stades_avec_devis
            for t in etapes}
    a_lire = {lid for lid, deja in lues.items() if not deja}
    if a_lire:
        from apps.ventes.selectors import leads_ayant_recu_un_devis

        # La société est celle de la première touche à lire (comme avant le
        # rangement), jamais celle d'une touche déjà au stade « devis ».
        societe = next(t.company_id for t in etapes if t.lead_id in a_lire)
        avec = leads_ayant_recu_un_devis(societe, a_lire)
        lues.update({lid: lid in avec for lid in a_lire})
    return lues


def junk_par_lead(etapes):
    """CAD11 — ``{lead_id: bool}`` : PERDU avec un motif « junk » de sa société
    (rapprochement insensible à la casse, comme le signal qualité PUB28 :
    ``Lead.motif_perte`` reste un texte libre). Aucune requête sans lead perdu,
    sinon UNE lecture des motifs junk par société."""
    lues, motifs = {}, {}
    for etape in etapes:
        lead = etape.lead
        motif = (getattr(lead, 'motif_perte', '') or '').strip().lower()
        if not getattr(lead, 'perdu', False) or not motif:
            lues[etape.lead_id] = False
            continue
        if lead.company_id not in motifs:
            from .models import MotifPerte
            motifs[lead.company_id] = {
                (nom or '').strip().lower()
                for nom in MotifPerte.objects.filter(
                    company_id=lead.company_id, est_junk=True,
                ).values_list('nom', flat=True)}
        lues[etape.lead_id] = motif in motifs[lead.company_id]
    return lues


def appels_decision_par_etape(contexte, etapes):
    """CADV118 — ``{pk: bool}`` (``cadence_config.est_appel_de_decision``) ; les
    ordres du barreau lus UNE fois par société pour toute la réponse, aucune
    lecture sans touche après devis."""
    from .cadence_config import est_appel_de_decision, ordres_appel_decision

    ordres = contexte.setdefault('_cadv118_ordres_decision', {})
    lues = {}
    for etape in etapes:
        if etape.cadence != 'apres_devis':
            lues[etape.pk] = False
            continue
        if etape.company_id not in ordres:
            ordres[etape.company_id] = ordres_appel_decision(etape.company_id)
        lues[etape.pk] = est_appel_de_decision(etape, ordres[etape.company_id])
    return lues


def _canal_protocole(contexte, etape) -> str:
    """CIQ505 — le canal que le PROTOCOLE de la société donne à cette touche
    (par cadence et rang), mis en cache pour la réponse : sert à reconnaître une
    touche née WhatsApp puis convertie. Lecture seule — jamais
    ``cadence_pour``, qui sème à la volée."""
    canaux = contexte.setdefault('_ciq505_canaux_protocole', {})
    cle = (etape.company_id, etape.cadence)
    if cle not in canaux:
        from apps.parametres.models_relance import CadenceRelanceEtape
        canaux[cle] = dict(CadenceRelanceEtape.objects.filter(
            company_id=etape.company_id, cadence=etape.cadence, actif=True,
        ).values_list('ordre', 'canal'))
    return canaux[cle].get(etape.ordre, '')


def _canal_adapte(contexte, etape) -> str:
    if (getattr(etape.lead, 'contact_preference', '')
            == Lead.ContactPreference.WHATSAPP_ONLY):
        return ('Canal adapté à la préférence du client : '
                'WhatsApp uniquement.')
    # CIQ505 — la conversion d'un fixe (e-mail, sinon appel) : la MÊME
    # fonction pure que le moteur (`cadence_temps.conversion_numero`),
    # appliquée aux seules touches nées WhatsApp au protocole.
    if (etape.canal in (cadence_temps.CANAL_EMAIL, cadence_temps.CANAL_APPEL)
            and etape.template_cle
            and _canal_protocole(contexte, etape) == cadence_temps.CANAL_WHATSAPP):
        conversion = cadence_temps.conversion_numero(
            etape.lead, etape.template_cle)
        if conversion is not None and conversion[0] == etape.canal:
            return conversion[1]
    return ''


def canaux_adaptes_par_etape(contexte, etapes):
    """CAD32 — ``{pk: phrase}`` qui explique un canal qui n'est pas celui du
    libellé (jamais un comportement caché), ``''`` quand rien n'est adapté."""
    return {etape.pk: _canal_adapte(contexte, etape) for etape in etapes}


def _lire_ordres(contexte, etapes):
    """Les barreaux actifs de chaque (société, cadence) des touches À FAIRE,
    posés dans ``_cad17_ordres`` avant les suites ET les conditions. Toutes
    les cadences d'une société se lisent d'un coup (L5S-220)."""
    from .suite_touche import ordres_des_cadences

    ordres = contexte.setdefault('_cad17_ordres', {})
    for etape in etapes:
        cle = (etape.company_id, etape.cadence)
        if etape.statut == RelanceEtape.Statut.A_FAIRE and cle not in ordres:
            ordres[cle] = frozenset()  # une cadence hors référentiel
            ordres.update({(etape.company_id, cadence): actifs for cadence, actifs
                           in ordres_des_cadences(etape.company_id).items()})
    return ordres


def suites_par_etape(contexte, etapes, conditions):
    """CAD17 — ``{pk: {cle_de_reponse: [codes d'effet]}}`` ; ``{}`` pour une
    touche déjà traitée. ``conditions(etape)`` : le champ ``conditions_suite``.

    COÛT BORNÉ : aucune requête pour une touche traitée ; sinon UNE lecture des
    barreaux actifs par (société, cadence) et par réponse, et un lecteur
    paresseux des paliers par société (PARAM-CADENCE, au plus une requête)."""
    from .suite_touche import lecteur_paliers_actifs, promesses_touche

    ordres = _lire_ordres(contexte, etapes)
    paliers = contexte.setdefault('_param_cad_paliers', {})
    lues = {}
    for etape in etapes:
        if etape.statut != RelanceEtape.Statut.A_FAIRE:
            lues[etape.pk] = {}
            continue
        if etape.company_id not in paliers:
            paliers[etape.company_id] = lecteur_paliers_actifs(etape.company_id)
        phrases = conditions(etape)
        lues[etape.pk] = promesses_touche(
            etape, ordres=ordres[(etape.company_id, etape.cadence)],
            est_actif=paliers[etape.company_id], conditions=phrases,
            lecteur=contexte.get('_cadv22_lecteur'))
    return lues


def conditions_par_etape(contexte, etapes, message_ouvert):
    """D-CADV22-PROMESSE — ``{pk: {cle: phrase}}``
    (``suite_touche.conditions_de_parcage``), ``{}`` pour une touche traitée.
    Aucune requête hors d'une dernière touche À FAIRE ; un seul
    ``LecteurParcage`` pour la réponse, chaque touche lue une fois
    (``_cadv22_conditions``, que les suites relisent)."""
    from .suite_touche import LecteurParcage, conditions_de_parcage

    a_faire = [t for t in etapes if t.statut == RelanceEtape.Statut.A_FAIRE]
    if '_cadv22_lecteur' not in contexte:
        contexte['_cadv22_lecteur'] = LecteurParcage(
            a_faire, message_ouvert=message_ouvert)
    ordres = contexte.setdefault('_cad17_ordres', {})
    lues = {t.pk: {} for t in etapes}
    for etape in a_faire:
        lues[etape.pk] = conditions_de_parcage(
            etape, ordres=ordres.get((etape.company_id, etape.cadence)),
            lecteur=contexte['_cadv22_lecteur'])
    return lues


def _lire_effets(etapes):
    """L5S-058 — les étapes NÉES et les mouvements d'étape des fiches, sur la
    plage de toutes les clôtures de la liste : DEUX requêtes en tout."""
    fiches = {t.etape.lead_id for t in etapes}
    plage = {'lead_id__in': fiches,
             'created_at__gte': min(t.debut for t in etapes),
             'created_at__lte': max(t.fin for t in etapes)}
    nees = list(RelanceEtape.objects.filter(**plage).values_list(
        'pk', 'lead_id', 'created_at', 'cadence', 'statut'))
    mouvements = list(LeadActivity.objects.filter(
        kind=LeadActivity.Kind.MODIFICATION, field='stage', **plage,
    ).order_by('created_at', 'pk'))
    return nees, mouvements


def annulations_par_etape(contexte, etapes):
    """L5S-058 — ``{pk: (possible, phrase, jusqu_a)}`` : la réponse que ferait
    « Annuler », par LA fonction du geste (``motif_non_annulable``). Aucune
    requête tant qu'aucune touche traitée depuis moins de 24 h n'a passé les
    refus lisibles sans elle ; sinon DEUX pour toute la réponse.

    L5S-289 — jugée pour le compte de la requête (``contexte['request']``) :
    le geste d'un autre, que ce compte n'encadre pas, s'annonce refusé. La
    hiérarchie n'est lue que si un tel geste est dans la liste."""
    from .cadence_touche import (
        ANNULATION_TOUCHE_HEURES, Demandeur, _EffetsCloture,
        motif_non_annulable)

    user = getattr(contexte.get('request'), 'user', None)
    demandeur = (Demandeur(user)
                 if getattr(user, 'is_authenticated', False) else None)

    seuil = timezone.now() - datetime.timedelta(hours=ANNULATION_TOUCHE_HEURES)
    recentes = [_EffetsCloture(t) for t in etapes
                if t.traite_le is not None and t.traite_le >= seuil]
    lot = {}

    class _EffetsDuLot(_EffetsCloture):
        def lead(self):
            return self.etape.lead

        def _lu(self):
            if not lot:
                lot['nees'], lot['mouvements'] = _lire_effets(recentes)
            return lot

        @property
        def mouvements(self):
            return [m for m in self._lu()['mouvements']
                    if m.lead_id == self.etape.lead_id
                    and self.debut <= m.created_at <= self.fin]

        def _nees_lues(self):
            return [(cadence, statut)
                    for pk, lead_id, cree, cadence, statut in self._lu()['nees']
                    if lead_id == self.etape.lead_id and pk != self.etape.pk
                    and self.debut <= cree <= self.fin]

        def reveil_ne(self):
            return any(c == 'reveil' for c, _ in self._nees_lues())

        def nee_traitee(self):
            return any(s != RelanceEtape.Statut.A_FAIRE
                       for _, s in self._nees_lues())

    lues = {}
    for etape in etapes:
        motif = motif_non_annulable(etape, _EffetsDuLot(etape), demandeur)
        lues[etape.pk] = (
            (False, motif[1], None) if motif else
            (True, '', etape.traite_le
             + datetime.timedelta(hours=ANNULATION_TOUCHE_HEURES)))
    return lues
