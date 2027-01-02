"""ACAL857 — « prêt à envoyer ? » : les contrôles de PORTE, sans lever.

La porte unique ``feu_vert.verifier_avant_publication`` (geste ``devis``)
LÈVE à la PREMIÈRE porte fermée : capter son erreur ne dit rien de
l'approbation quand le feu vert manque. Ce module l'APPELLE (aucune règle
recopiée) et traduit son verdict en contrôles de la forme du contrat
``contract_samples/calepinage_pret_a_envoyer.json`` — sans jamais lever,
sans rien écrire : lecture seule.

Codes produits ici (``codes_produits`` du contrat) : ``visite_validee``,
``approbation_a_jour``, ``conception_perimee``, ``simulation_fraiche``,
``kwh_declare``.
"""
from __future__ import annotations

import contextlib
import logging
import re
from contextvars import ContextVar

#: H3 (22/11) — la mémoire d'UNE lecture d'``agreger`` (par requête, jamais
#: globale) : le résultat servi, le rapport de publication et le matériel
#: qu'il a résolu sont calculés UNE fois et lus par chaque producteur qui en a
#: besoin. Posée et retirée par ``agreger`` ; hors de lui (un producteur appelé
#: seul), rien n'est gardé : aucune lecture ne peut servir un verdict périmé.
_LECTURE = ContextVar('pret_a_envoyer_lecture', default=None)


def _partage(calepinage, cle, calcul):
    """``calcul()`` une fois par lecture d'``agreger`` (clé : pk + ``cle``)."""
    memoire = _LECTURE.get()
    if memoire is None:
        return calcul()
    cle = (getattr(calepinage, 'pk', None), cle)
    if cle not in memoire:
        memoire[cle] = calcul()
    return memoire[cle]


@contextlib.contextmanager
def une_lecture():
    """Une lecture PURE hors d'``agreger`` (le comparatif des variantes) : la
    même mémoire, posée et retirée ici. Ré-entrant."""
    if _LECTURE.get() is not None:
        yield
        return
    jeton = _LECTURE.set({})
    try:
        yield
    finally:
        _LECTURE.reset(jeton)


def _empreinte_de_lecture(calepinage, cle):
    """H5 — la clé d'``une_fois_par_lecture`` : tout ce dont le calcul dépend.

    Le pk ET l'instance (une autre instance du même pk, relue ou modifiée en
    mémoire, ne reçoit pas le calcul d'une autre), le document et le
    ``resultat`` portés PAR CETTE instance (un document rebranché en mémoire
    change la clé), le devis lié et la société."""
    return (cle, getattr(calepinage, 'pk', None), id(calepinage),
            id(getattr(calepinage, 'roof_layout', None)),
            id(getattr(calepinage, 'resultat', None)),
            getattr(calepinage, 'devis_id', None),
            getattr(calepinage, 'company_id', None))


def une_fois_par_lecture(cle, *, par_document=False):
    """H5 — décorateur : ``fonction(calepinage)`` calculée UNE fois par lecture.

    Seulement pendant une lecture d'``agreger`` (``_LECTURE`` posée) ET pour
    l'appel SANS aucune option (pas d'``entree``/``layout``/``materiel``…, ni
    argument positionnel en plus) : un appel qui évalue autre chose que
    l'enregistré est toujours recalculé. Hors lecture : l'appel tel quel,
    rien n'est gardé. Un refus (exception) est gardé aussi : le calcul est
    déterministe le temps d'une lecture, le même refus est relevé à chaque
    appel, comme avant, sans être recalculé.
    Le résultat gardé est PARTAGÉ : les appelants le lisent sans le modifier.
    Le calcul passe par ``enveloppe.__wrapped__`` (posé par ``wraps``) : un
    test peut l'espionner pour compter les calculs réels.
    ``par_document`` : ``layout=`` (le document d'une variante) est admis lui
    aussi, gardé document par document.
    """
    import functools

    def decorer(fonction):
        @functools.wraps(fonction)
        def enveloppe(calepinage, *args, **options):
            calcul = enveloppe.__wrapped__
            memoire = _LECTURE.get()
            posees = {nom: v for nom, v in options.items() if v is not None}
            document = posees.pop('layout', None) if par_document else None
            if memoire is None or args or posees:
                return calcul(calepinage, *args, **options)
            if document is getattr(calepinage, 'roof_layout', None):
                document = None
            propre = {} if document is None else {'layout': document}
            empreinte = _empreinte_de_lecture(calepinage, cle) + (id(document),)
            if empreinte not in memoire:
                try:
                    memoire[empreinte] = (True, calcul(calepinage, **propre), document)
                except Exception as refus:  # le MÊME refus, relevé à chaque appel
                    logging.getLogger(__name__).debug('refus gardé pour la lecture', exc_info=True)
                    memoire[empreinte] = (False, refus, document)
            reussi, valeur = memoire[empreinte][:2]
            if not reussi:
                raise valeur
            return valeur
        return enveloppe
    return decorer


def _resultat(calepinage):
    """Le ``resultat`` servi (``GET resultat/``), une fois par lecture."""
    from .. import selectors

    return _partage(calepinage, 'resultat',
                    lambda: selectors.resultat_servi(calepinage) or {})


def _rapport(calepinage):
    """``(publication, conception, materiel)`` du verdict publiable, une fois."""
    from .electrique import _rapport_publication

    return _partage(calepinage, 'publication',
                    lambda: _rapport_publication(calepinage))


NON_EXIGE = 'Non exigé par votre société'
SANS_LEAD = 'Sans lead : non applicable'
A_LA_CREATION = 'Vérifié à la création du devis'

CIBLE_VISITE = {'etape': 'documents', 'onglet': 'releve', 'champ': ''}
CIBLE_DOCUMENTS = {'etape': 'documents', 'onglet': 'documents', 'champ': ''}
CIBLE_PRODUCTION = {'etape': 'resultats', 'onglet': 'production',
                    'champ': ''}
CIBLE_KWH = {'etape': 'resultats', 'onglet': 'production',
             'champ': 'conso_mensuelle_kwh'}


def _controle(code, libelle, etat, valeur_texte, *, cause='', geste='',
              cible=None, points=()):
    # T4-U4-007 — ``points`` : les points qui font l'état (servi vide ailleurs).
    return {'code': code, 'libelle': libelle, 'etat': etat,
            'valeur_texte': valeur_texte, 'cause': cause, 'geste': geste,
            'cible': dict(cible or CIBLE_DOCUMENTS), 'seuil_source': None,
            'points': list(points)}


def _visite(etat, valeur, **autres):
    return _controle('visite_validee', 'Visite technique validée', etat,
                     valeur, cible=CIBLE_VISITE, **autres)


def _approbation(etat, valeur, **autres):
    return _controle('approbation_a_jour', 'Approbation à jour', etat,
                     valeur, **autres)


def _premier(detail, cle):
    valeurs = detail.get(cle) if isinstance(detail, dict) else None
    return str(valeurs[0]) if valeurs else ''


def _portes(calepinage):
    """Feu vert de la visite + approbation : LA porte, jamais recopiée."""
    from rest_framework.exceptions import ValidationError

    from .approbation import approbation_exigee
    from .feu_vert import (
        GESTE_DEVIS, _lead_id_de_reference, _option_active,
        verifier_avant_publication,
    )

    lead_id = _lead_id_de_reference(calepinage)
    if lead_id is None and getattr(calepinage, 'devis', None) is None:
        return [_visite('info', SANS_LEAD), _approbation('info', SANS_LEAD)]
    company = getattr(calepinage, 'company', None)
    option = _option_active(company)
    try:
        verifier_avant_publication(calepinage, geste=GESTE_DEVIS)
        refus = {}
    except ValidationError as erreur:
        refus = erreur.detail if isinstance(erreur.detail, dict) else {}
    if 'feu_vert' in refus:
        return [
            _visite('bloquant', 'Non validée',
                    cause=_premier(refus, 'feu_vert'),
                    geste='Faire valider la visite'),
            _approbation('info', "Non évaluée tant que la visite n'est pas "
                                 'validée')]
    if not option:
        visite = _visite('ok', NON_EXIGE)
    elif lead_id is None:
        visite = _visite('info', SANS_LEAD)
    else:
        visite = _visite('ok', 'Validée')
    if 'approbation' in refus:
        approbation = _approbation(
            'bloquant', 'Non approuvée ou périmée',
            cause=_premier(refus, 'approbation'),
            geste='Demander l’approbation de la conception')
    elif not approbation_exigee(company):
        approbation = _approbation('ok', NON_EXIGE)
    else:
        approbation = _approbation('ok', 'À jour')
    return [visite, approbation]


def _onduleur_propose_par_le_calcul(resolu):
    """ACAL858 — vrai quand l'onduleur résolu n'est pas explicite (``resoudre_materiel`` › ``provenances``) ;
    faux sans onduleur (régime micro-onduleurs, ou rien lu) : on ne dit « proposé » que d'un onduleur qui existe."""
    from .electrique import PROVENANCE_EXPLICITE

    provenance = ((resolu or {}).get('provenances') or {}).get('onduleur')
    return provenance is not None and provenance != PROVENANCE_EXPLICITE


def _pompage(calepinage):
    """Lot 11 — vrai pour un calepinage de POMPAGE (marché agricole) : des
    panneaux, une pompe, un variateur ; ni onduleur ni simulation de production
    (le variateur n'est pas un onduleur). Le même prédicat que le rapport."""
    from .rapport import est_pompage

    return est_pompage(calepinage)


def _simulation(calepinage):
    from .agregation_electrique import simulation_partielle
    from .comparaison import (
        _hash_de_simulation, simulation_perimee_du_calepinage,
    )

    libelle = 'Simulation à jour'
    if not _hash_de_simulation(getattr(calepinage, 'resultat', None)):
        return _controle('simulation_fraiche', libelle, 'a_regler',
                         'Jamais lancée', geste='Lancer la simulation',
                         cible=CIBLE_PRODUCTION)
    if simulation_perimee_du_calepinage(calepinage):
        # La cause est celle que SERT ``GET resultat/`` (``motif``, ``electrique._simulation_servie`` : « un réglage
        # de la société a changé » seulement quand la trace figée le prouve) — jamais une cause devinée ici.
        motif = str(_resultat(calepinage).get('motif') or '').strip()
        if not motif:
            motif = ('simulation périmée : le document ou un réglage de la société a changé '
                     'depuis le calcul précédent')
        return _controle(
            'simulation_fraiche', libelle, 'a_regler', 'Périmée',
            cause=motif[:1].upper() + motif[1:] + '.',
            geste='Relancer la simulation', cible=CIBLE_PRODUCTION)
    # Lot 69 (P95-12) — des panneaux câblés manquent au calcul : la phrase de la note et du rapport, jamais « À jour ».
    partielle = simulation_partielle(_resultat(calepinage))
    if partielle:
        return _controle('simulation_fraiche', libelle, 'a_regler', 'Partielle',
                         cause=partielle, geste='Relancer la simulation',
                         cible=CIBLE_PRODUCTION)
    return _controle('simulation_fraiche', libelle, 'ok', 'À jour',
                     cible=CIBLE_PRODUCTION)


#: P95-09 — le seul geste offert sur un devis accepté, refusé ou expiré : le
#: resynchroniser serait refusé, la ligne informe donc sans bouton.
GESTE_REVISER = 'Réviser le devis (nouvelle version)'


def _controle_devis_fige(code, libelle, devis, constat, cible=CIBLE_DOCUMENTS):
    """La ligne « info » d'un devis gelé par son statut, ou ``None`` : elle dit
    ce que le devis garde et renvoie à « Réviser », jamais à « Resynchroniser »
    (le serveur le refuserait)."""
    from apps.ventes.selectors_libelles import devis_fige_par_statut

    statut = devis_fige_par_statut(devis)
    if not statut:
        return None
    return _controle(
        code, libelle, 'info',
        'Devis %s : %s. Pour le changer, révisez-le (nouvelle version)'
        % (statut, constat), geste=GESTE_REVISER, cible=cible)


def _devis_lie(calepinage):
    libelle_conception = 'Devis à jour de la conception'
    libelle_kwh = 'Consommation déclarée cohérente avec les factures'
    devis = getattr(calepinage, 'devis', None)
    if devis is None:
        return [_controle('conception_perimee', libelle_conception, 'info',
                          A_LA_CREATION),
                _controle('kwh_declare', libelle_kwh, 'info', A_LA_CREATION,
                          cible=CIBLE_KWH)]
    from apps.ventes.selectors_calepinage import refus_kwh_declare_du_devis

    from ..serializers import peremption_du_calepinage
    from .equipements import devis_lie_et_pose

    # J1 — UN verdict : celui de l'en-tête (``devis_lie_et_pose``) pour un brouillon ; la péremption quand il est
    # inconnu, ou pour un devis sorti du brouillon.
    lie = devis_lie_et_pose(calepinage) or {}
    if lie.get('statut') == 'brouillon' and lie['a_jour'] is not None:
        perime = not lie['a_jour']
    else:
        perime = peremption_du_calepinage(devis, calepinage).get('layout_stale')
    if perime:
        # T4-X7-006 : « cette version reprend les lignes de la V(n-1) » n'est PAS dite ici : aucun fait servi
        # par apps/ventes ne prouve que les lignes sont encore la copie (resynchronisée puis périmée de
        # nouveau, ou recomposée par reviser_sur_la_conception). Il faudra un marqueur servi par ventes.
        conception = _controle_devis_fige(
            'conception_perimee', libelle_conception, devis,
            'il ne suit plus la conception et reste tel quel') or _controle(
            'conception_perimee', libelle_conception, 'a_regler',
            'Le devis ne suit plus la conception',
            cause=lie.get('ecart') or 'La conception a changé depuis la dernière mise à jour du devis.',
            geste='Resynchroniser le devis')
    else:
        conception = _controle('conception_perimee', libelle_conception,
                               'ok', 'À jour')
    refus = refus_kwh_declare_du_devis(devis)
    if refus is not None:
        kwh = _controle('kwh_declare', libelle_kwh, 'bloquant',
                        'Contredite par les factures',
                        cause=refus.get('detail') or '',
                        geste='Corriger la consommation du lead',
                        cible=CIBLE_KWH)
    else:
        kwh = _controle('kwh_declare', libelle_kwh, 'ok', 'Cohérente',
                        cible=CIBLE_KWH)
    return [conception, kwh]


def _devis_agricole():
    """Lot 69 (agricole-atelier) — un pompage ne se chiffre pas depuis l'atelier : « Générer le devis » y est refusé
    (``devis._refuser_lead_agricole``, rendu 409 par ``views/calepinages._statut_refus_devis``). L'état le DIT,
    jamais un « Prêt à envoyer » d'un devis que l'atelier ne peut pas produire. Code hors ``codes_produits`` :
    ``codes_du_pompage`` du contrat. Le message est LA constante de ventes, jamais recopiée."""
    from apps.ventes.services import MESSAGE_LEAD_AGRICOLE

    return _controle('devis_agricole', 'Devis du pompage', 'bloquant',
                     'Depuis l’écran devis agricole',
                     cause=MESSAGE_LEAD_AGRICOLE,
                     geste='Ouvrir le devis agricole')


def _variateur_du_devis(calepinage):
    """P99-16 — le devis agricole du lead n'a plus de variateur : aucune chaîne n'est vérifiable. ``[]`` sinon."""
    from apps.ventes.selectors_pompage import phrase_devis_sans_variateur

    cause = phrase_devis_sans_variateur(getattr(calepinage, 'lead_id', None), getattr(calepinage, 'company', None))
    return [_controle('variateur_devis', 'Variateur du devis', 'bloquant', 'Absent du devis', cause=cause,
                      geste='Ajouter le variateur au devis')] if cause else []


def lead_refuse_le_devis(calepinage):
    """LE critère du refus serveur (``devis._refuser_lead_agricole``, lu sur la
    fiche du lead), jamais recopié : ``True``/``False``, ``None`` sans lead lisible
    (aucun lead, ou société non enregistrée : une copie en mémoire n'a pas de fiche en base,
    comme ``devis_retenu._lire_conception``). La porte et l'atelier le lisent, pas le
    marché d'une conception rangée."""
    lead_id = getattr(calepinage, 'lead_id', None)
    if not lead_id or getattr(getattr(calepinage, 'company', None), 'pk', None) is None:
        return None
    from apps.crm.selectors import get_company_lead

    from .devis import DevisRefuse, _refuser_lead_agricole

    try:
        _refuser_lead_agricole(get_company_lead(
            calepinage.company, lead_id, avec_corbeille=True))
    except DevisRefuse:
        return True
    return False


def controles_de_porte(calepinage):
    """Les cinq contrôles de porte, dans l'ordre du contrat. Ne lève pas."""
    # Lot 11 — un pompage ne produit aucune simulation : elle ne lui est pas demandée.
    # Lot 69 — son devis se fait depuis l'écran devis agricole : l'état explicite à la place.
    # Le devis agricole suit le critère du refus serveur ; sans lead, le marché
    # de la conception.
    agricole = lead_refuse_le_devis(calepinage)
    if agricole is None:
        agricole = _pompage(calepinage)
    simulation = [_devis_agricole(), *_variateur_du_devis(calepinage)] if agricole else [_simulation(calepinage)]
    return [*_portes(calepinage), *simulation, *_devis_lie(calepinage)]


# ── ACAL858 — les contrôles ÉLECTRIQUES : l'état d'ACAL934 et les lignes
# servies, LUS (aucun seuil, aucun message ni rangement électrique recopié).
#: ACAL1703 — chaque ``cible.onglet`` est une clé d'``ONGLETS`` (``atelier/onglets.js``)
#: ou la route nommée ``reglages`` : une clé inconnue retombait sur « Plan importé ».
CIBLE_MATERIEL = {'etape': 'electrique', 'onglet': 'materiel-electrique', 'champ': ''}
#: ACAL1506 — l'onglet qui RÈGLE chaque contrôle électrique (clés d'``ONGLETS``,
#: ``atelier/onglets.js``, toutes de l'étape Électrique) ; sans entrée : le Schéma.
_ONGLET_DU_CONTROLE = {'verdict_electrique': 'verdict-electrique',
                       'chutes_tension': 'cheminement-cables',
                       'terre_protections': 'decisions-electriques'}
#: Le statut d'un motif de publication (``_rapport_publication``) dit en
#: état de contrôle : bloquant reste bloquant, tout autre non-ok est à régler.
_ETAT_DU_MOTIF = {'bloquant': 'bloquant'}
_RANG = {'ok': 0, 'info': 1, 'a_regler': 2, 'bloquant': 3}


def _elec(code, libelle, etat, valeur, **autres):
    autres.setdefault('cible', {
        'etape': 'electrique',
        'onglet': _ONGLET_DU_CONTROLE.get(code, 'schema'), 'champ': ''})
    return _controle(code, libelle, etat, valeur, **autres)


def _cible_du_code(code, defaut):
    """Lot 69 — la cible d'un motif : celle de ``terre.CIBLES_DES_MOTIFS`` (la table que le 409 de
    ``generer-devis`` sert déjà, ``verdict_de_conception``) quand le code y est ; sinon ``defaut``."""
    from .terre import CIBLES_DES_MOTIFS

    cible = CIBLES_DES_MOTIFS.get(str(code or ''))
    return dict(cible) if cible else defaut


def _depuis_motifs(code, libelle, motifs, *, geste):
    """La ligne qui résume des motifs servis : le pire statut, le 1er motif (sa cible, s'il en a une)."""
    if not motifs:
        return _elec(code, libelle, 'ok', 'Aucun point relevé')
    from . import synthese_publication as _synthese

    etats = [_ETAT_DU_MOTIF.get(m['statut'], 'a_regler') for m in motifs]
    pire = max(etats, key=_RANG.get)
    defaut = {'etape': 'electrique', 'onglet': _ONGLET_DU_CONTROLE.get(code, 'schema'), 'champ': ''}
    # P102-03 — un motif qui connaît SA case (``cible``) y mène, avec son geste.
    return _elec(code, libelle, pire, _synthese._points(len(motifs)),
                 cause=motifs[0]['libelle'], geste=motifs[0].get('geste') or geste,
                 cible=motifs[0].get('cible') or _cible_du_code(motifs[0].get('code'), defaut))


#: Une chaîne dépasse la tension assignée du matériel DC disponible.
CODE_ORGANES_DC = 'CH_VOC_FROID_AU_DESSUS_ORGANES_DC'


def _geste_et_onglet(code, libelle, defaut):
    """T4-U4-007 — ``(geste, onglet)`` d'un motif de publication : les gestes
    des contrôles de cette page, rangés par famille de code ; sinon ``defaut``
    sur l'onglet du Verdict."""
    code = str(code or '')
    if code == 'FICHE_INCOMPLETE':
        return ('Compléter la fiche%s' % _DU_ROLE.get(_role_et_champ(libelle)[0], ' du matériel'),
                CIBLE_MATERIEL['onglet'])
    if code.startswith('TERRE_'):
        return 'Compléter la check-list de terre', _ONGLET_DU_CONTROLE['terre_protections']
    if code.startswith(('TRONCON_', 'CHUTE_')):
        return 'Revoir les sections de câble', _ONGLET_DU_CONTROLE['chutes_tension']
    if code in ('POLYSTRING', 'CH_PANS_PARTAGENT_UNE_ENTREE', 'AFFECTATION_REFUSEE'):
        return 'Revoir l’affectation des chaînes', _ONGLET_DU_CONTROLE['verdict_electrique']
    if code in ('voc_cold_under_vmax', CODE_ORGANES_DC):
        return 'Revoir les chaînes', _ONGLET_DU_CONTROLE['verdict_electrique']
    if code in GESTES_A_CHAUD:
        return GESTES_A_CHAUD[code], _ONGLET_DU_CONTROLE['verdict_electrique']
    return defaut, _ONGLET_DU_CONTROLE['verdict_electrique']


def _points_du_dossier(motifs, defaut):
    """T4-U4-007 — les points que « Bloquant : N » / « À compléter » comptent :
    code, phrase du verdict (servie telle quelle), geste et onglet."""
    from .etat_dossier_electrique import motifs_comptes
    from .raccordement import cible_du_manque

    points = []
    for motif in motifs_comptes(motifs):
        geste, onglet = _geste_et_onglet(motif.get('code'), motif.get('libelle'), defaut)
        points.append({'code': motif.get('code'), 'phrase': motif.get('libelle') or '',
                       'geste': geste,
                       'cible': cible_du_manque(motif.get('libelle')) or _cible_du_code(
                           motif.get('code'),
                           {'etape': 'electrique', 'onglet': onglet, 'champ': ''})})
    return points


def _ligne_detaillant(code):
    """N4 (lot 11) — le code de la ligne de contrôle qui DÉTAILLE le motif ``code``, ou ``None`` : ces lignes (courant
    d'entrée, terre, tensions, orientation, matériel, chutes) lisent les mêmes motifs que le dossier."""
    from .electrique import CODE_FICHE_INCOMPLETE, CODE_POLYSTRING
    from .onduleurs_minimum import CODES_SURCHARGE_COURANT

    code = str(code or '')
    if code in CODES_SURCHARGE_COURANT:
        return 'courant_entree'
    if code.startswith('TERRE_'):
        return 'terre_protections'
    if code.startswith(('TRONCON_', 'CHUTE_')):
        return 'chutes_tension'
    if code in (CODE_POLYSTRING, 'CH_PANS_PARTAGENT_UNE_ENTREE'):
        return 'orientation_mppt'
    if code == CODE_FICHE_INCOMPLETE:
        return 'materiel_designe'
    return {'voc_cold_under_vmax': 'tension_froid', 'vmp_hot_over_mppt_min': 'tension_chaud',
            'vmp_hot_over_demarrage': 'tension_demarrage'}.get(code)


def _verdict_electrique(publication, autres=()):
    """La ligne « Dossier électrique » : la SYNTHÈSE des motifs publiés. N4 (lot 11) — un motif que l'une des
    ``autres`` lignes (déjà calculées, à régler ou bloquantes) détaille n'est PAS compté une seconde fois ici : sur le
    calepinage 78 de la pile, « Bloquant : 3 » doublait « courant des panneaux » et « terre » et le rail disait
    « 5 à régler » pour 4 réglages. Tous les points couverts ⇒ la ligne passe en ``info`` (elle renvoie aux lignes de
    détail, qui portent seules le compte) ; sinon elle ne compte que les points qu'aucune autre ligne ne porte.
    « À compléter » reste tel quel (ACAL1539)."""
    from .etat_dossier_electrique import ETATS_DOSSIER

    etat, points = publication['etat'], publication['points']
    libelle = 'Dossier électrique'
    if etat == ETATS_DOSSIER[0]:
        return _elec('verdict_electrique', libelle, 'ok', 'Prêt')
    geste = ('Compléter le dossier électrique' if etat == ETATS_DOSSIER[1]
             else 'Corriger le dossier électrique')
    detail = _points_du_dossier(publication.get('motifs'), geste)
    a_regler = ({c['code'] for c in autres if c['etat'] in ('bloquant', 'a_regler')}
                if etat == ETATS_DOSSIER[2] else set())
    propres = [p for p in detail if _ligne_detaillant(p['code']) not in a_regler]
    if detail and not propres:
        return _elec('verdict_electrique', libelle, 'info', 'Détaillé ci-dessous', points=[])
    if len(propres) < len(detail):
        detail, points = propres, len(propres)
    cause = detail[0]['phrase'] if detail else ''
    if etat == ETATS_DOSSIER[1]:
        # ACAL1539 — « À compléter » seul : les motifs sont détaillés au Verdict.
        # Lot 90, A19 — « Régler » ouvre la première case réellement vide, sinon le Verdict.
        case = next((p['cible'] for p in detail if p['cible'].get('champ')), None)
        return _elec('verdict_electrique', libelle, 'a_regler', 'À compléter',
                     geste=geste, cause=cause, points=detail, **({'cible': case} if case else {}))
    return _elec('verdict_electrique', libelle, 'bloquant',
                 'Bloquant : %d' % points, geste=geste, cause=cause,
                 points=detail)


def _phrase_du_verdict(ligne, repli):
    """R5C-N3 / T4-X9-002 — la phrase SERVIE d'un verdict refusé (``raison``, ``raisons_verdicts``) : elle dit
    de quoi on parle et ce que l'onduleur admet, là où ``detail`` (la mesure brute de l'installateur) parle de
    « borne de fiche ». Un verdict conforme, ou sans raison servie, garde ``repli``. UNE seule phrase par
    verdict : tous les écrans qui la disent la lisent ici ou dans ``verdicts[].raison``."""
    raison = ligne.get('raison') if not ligne.get('conforme') else None
    if not (isinstance(raison, str) and raison.strip()):
        return repli
    return raison[:1].upper() + raison[1:]


def _non_calcule(code, libelle, ligne, motif_fiche):
    """Le contrôle d'un verdict servi SANS jugement (``conforme`` None) : en régime micro-onduleurs le serveur sert
    ``detail = MOTIF_MICRO_SEUL`` (aucun onduleur de chaîne) — la fiche n'est PAS incomplète, on dit ce détail servi,
    sans geste (comme ``_tension_froid``) ; sinon la borne manque à la fiche de l'onduleur : ``motif_fiche`` + geste.
    UN seul helper pour la chaleur et le courant."""
    from .chaines import MOTIF_MICRO_SEUL

    if ligne.get('detail') == MOTIF_MICRO_SEUL:
        return _elec(code, libelle, 'info', MOTIF_MICRO_SEUL)
    return _elec(code, libelle, 'info', motif_fiche,
                 geste='Compléter la fiche de l’onduleur', cible=CIBLE_MATERIEL)


#: Critique lot22 (F1) — le libellé de la ligne de contrôle qui PORTE chaque
#: verdict de chaîne : la carte « Compatibilité du matériel » y renvoie au lieu
#: de compter le même problème une seconde fois.
LIGNE_DU_VERDICT = {
    'courant_par_entree_mppt': 'Courant des panneaux face à l’entrée de l’onduleur',
    'voc_cold_under_vmax': 'Tension des chaînes par grand froid',
    'vmp_hot_over_mppt_min': 'Tension des chaînes par forte chaleur',
    'vmp_hot_over_demarrage': 'Tension de démarrage de l’onduleur'}


#: ACAL2013 — le texte d'une ligne de chaîne quand AUCUNE chaîne n'est servie.
NON_EVALUEE_SANS_CHAINE = 'Non évaluée : chaînes non calculées'
#: Reprise ACAL2013 — le geste d'une ligne de chaîne dont la cause se règle
#: à la ligne « Matériel électrique désigné » (le seul point compté).
GESTE_RENVOI_MATERIEL = 'Se règle à la ligne « Matériel électrique désigné »'


def _pourquoi_sans_chaine(conception, resolu):
    """ACAL2013 (D-ACAL-228) — POURQUOI aucune chaîne n'est servie, en clair :
    ``(cause, geste, cible)`` lus sur ce que le calcul a DÉJÀ dit, jamais deviné.

    Les verdicts de chaîne manquent seulement quand ``concevoir_par_pan`` n'a
    rien chaîné (``electrique._verdicts_electriques`` : ``resultat`` absent) :
    matériel non désigné ou perdu (``resoudre_materiel`` → ``absents``), fiche
    incomplète (``Conception.manquantes``) ou aucun module posé. Une longueur de
    la conception refusée ou non imposée ne l'explique jamais : le noyau retombe
    alors sur sa propre découpe (``core/electrique/chaines.py``, ``choix``).
    ``('', '', None)`` quand rien n'est nommé."""
    absents = list((resolu or {}).get('absents') or ())
    if absents:
        return ' ; '.join(absents), 'Choisir le module et l’onduleur', CIBLE_MATERIEL
    manquantes = list(getattr(conception, 'manquantes', None) or ())
    if manquantes:
        return ('Fiche technique incomplète — %s' % ' ; '.join(manquantes),
                'Compléter la fiche technique', CIBLE_MATERIEL)
    rien = [a for a in getattr(conception, 'alertes', None) or ()
            if isinstance(a, str) and a.startswith('aucun module posé')]
    if rien and getattr(conception, 'resultat', None) is None:
        # Critique lot 24 (constat 2) — la phrase décidée (D-ACAL-169), pas le
        # texte brut du noyau ; le lien mène à l'étape Panneaux, pas au Schéma.
        from .sans_chaine import MOTIF_RIEN_A_RACCORDER

        return MOTIF_RIEN_A_RACCORDER, 'Poser les panneaux', CIBLE_PANNEAUX
    return '', '', None


def pourquoi_sans_chaine_du_calepinage(calepinage):
    """Lot 73 (E) — LA cause d'un calepinage sans chaîne, UNE lecture pour la carte DXF (``sorties/`` ›
    ``dxf_sans_chaines_cause``) et pour les lignes de chaîne de l'étape Électrique (:func:`controles_electriques`) :
    ``(cause, geste, cible)`` quand le calcul nomme ce qui empêche les chaînes (matériel, fiche, aucun module posé),
    ``('', '', None)`` sinon — seul ce cas vide veut dire « aucune chaîne affectée »."""
    _publication, conception, resolu = _rapport(calepinage)
    return _pourquoi_sans_chaine(conception, resolu)


def chaines_calculees(calepinage):
    """Lot 69 — vrai quand le calcul SERT au moins un verdict de chaîne (``resultat.electrique.verdicts``) : les
    chaînes sont calculées, seule leur affectation manque. L'étape Électrique ne dit la cause de
    :func:`pourquoi_sans_chaine_du_calepinage` que sur une ligne de chaîne ABSENTE ; la carte DXF (``sorties/``)
    lit ce même critère pour ne pas masquer « Affecter les chaînes » sous « chaînes non calculables »."""
    verdicts = ((_resultat(calepinage).get('electrique') or {}).get('verdicts')) or ()
    return any(v.get('code') in _CHAMP_DU_VERDICT_DE_CHAINE for v in verdicts)


def _sans_chaine(code, libelle, pourquoi):
    """La ligne d'un verdict de chaîne absent : le texte reste celui d'aujourd'hui,
    la CAUSE et le geste qui la lèvent sont dits quand le calcul les nomme.

    Critique serveur-calepinage 2 (reprise ACAL2013) — UN problème, UN point :
    matériel absent ou fiche incomplète, c'est la ligne « Matériel électrique
    désigné » qui est « à régler » avec son lien vers l'onglet Matériel
    électrique (``controles_electriques`` : ``absents`` ⇒ « Non désigné »,
    ``Conception.manquantes`` ⇒ motif ``FICHE_INCOMPLETE`` ⇒ « Fiche
    incomplète »). Les trois lignes de chaîne restent « info » : elles gardent la
    cause et RENVOIENT à cette ligne, sans compter trois points de plus."""
    cause, geste, cible = pourquoi or ('', '', None)
    if cause and cible == CIBLE_MATERIEL:
        geste = GESTE_RENVOI_MATERIEL
    autres = {'cause': cause, 'geste': geste}
    if cible is not None:
        autres['cible'] = cible
    etat = 'info'
    texte = 'Non évalué : chaînes non calculées' if code == 'courant_entree' else NON_EVALUEE_SANS_CHAINE
    return _elec(code, libelle, etat, texte, **autres)


def _courant_entree(verdicts, pourquoi=None):
    """R5C-N3 — le courant des panneaux face à l'entrée de l'onduleur (verdict servi
    ``courant_par_entree_mppt``) : jusqu'ici absent des contrôles, « Contrôles · 7 bons » se taisait alors que
    le plan disait « à revoir ». Même rangement que la chaleur : non conforme ⇒ bloquant si le verdict l'est
    (Isc publié dépassé), sinon à régler (l'Imp dépassé fait écrêter, c'est une alerte par décision) ; borne
    absente ⇒ « non calculé », jamais vert."""
    libelle = LIGNE_DU_VERDICT['courant_par_entree_mppt']
    ligne = next((v for v in verdicts if v.get('code') == 'courant_par_entree_mppt'), None)
    if ligne is None:
        return _sans_chaine('courant_entree', libelle, pourquoi)
    if ligne.get('conforme') is None:
        return _non_calcule('courant_entree', libelle, ligne,
                            'Non calculé : courant admissible manquant sur la fiche de l’onduleur')
    if ligne.get('conforme'):
        etat = 'ok'
    else:
        etat = 'bloquant' if ligne.get('bloquant') else 'a_regler'
    controle = _elec('courant_entree', libelle, etat, _phrase_du_verdict(ligne, ligne.get('detail') or ''),
                     geste='' if etat == 'ok' else 'Revoir les chaînes')
    controle['seuil_source'] = ligne.get('source')
    return controle


def _avec_temperature(phrase, temperature_c):
    """La température de contrôle, placée AVANT la valeur mesurée (« Chaîne la plus courte par forte chaleur
    (70,0 °C) : 562,0 V, … ») : la phrase servie dit « <ce qui est mesuré> : <valeur>, … ». Une phrase d'une autre
    forme (borne absente, règle substituée) garde la température en fin, comme avant."""
    from core.electrique.types import fr

    if temperature_c is None:
        return phrase
    temperature = '%s °C' % fr(temperature_c, 1)
    avant, separateur, apres = phrase.partition(' : ')
    if separateur:
        return '%s (%s)%s%s' % (avant, temperature, separateur, apres)
    return '%s à %s' % (phrase, temperature)


def _tension_froid(verdicts, pourquoi=None):
    libelle = LIGNE_DU_VERDICT['voc_cold_under_vmax']
    ligne = next((v for v in verdicts
                  if v.get('code') == 'voc_cold_under_vmax'), None)
    if ligne is None:
        return _sans_chaine('tension_froid', libelle, pourquoi)
    if ligne.get('conforme') is None:
        etat = 'info'
    elif ligne.get('conforme'):
        etat = 'ok'
    else:
        etat = 'bloquant' if ligne.get('bloquant') else 'a_regler'
    valeur = ligne.get('detail') or ''
    valeur = _avec_temperature(valeur, ligne.get('temperature_c'))
    valeur = _phrase_du_verdict(ligne, valeur)  # R5C — la phrase d'un refus se dit en mots du métier
    controle = _elec('tension_froid', libelle, etat, valeur,
                     cause=ligne.get('temperature_mention') or '',
                     geste='' if etat == 'ok' else 'Revoir les chaînes')
    controle['seuil_source'] = ligne.get('source')
    return controle


#: T4-U4-012 — le geste quand la chaîne tombe sous le bas de la plage MPPT à chaud.
GESTE_TENSION_CHAUD = ('Ajoutez des panneaux à la chaîne ou choisissez un onduleur '
                       'dont la plage commence plus bas')
CAUSE_TENSION_CHAUD = ('La chaîne est trop courte : quand les panneaux chauffent, sa '
                       'tension passe sous le bas de la plage de l’onduleur et la '
                       'production de ces heures est perdue.')


def _tension_chaud(verdicts, pourquoi=None):
    """T4-U4-012 — le jumeau de :func:`_tension_froid`, à la température chaude.

    Lit le verdict servi ``vmp_hot_over_mppt_min`` (``electrique._verdicts_electriques``) :
    une chaîne trop courte sort de la plage MPPT quand les modules chauffent, et la
    simulation retire ces heures (étape « Fenêtre MPPT », ``etapes/mppt.py``). Même
    rangement que le froid : non conforme ⇒ bloquant si le verdict l'est, sinon à
    régler ; borne absente de la fiche ⇒ « non calculé » qui NOMME le champ, jamais vert.
    """
    libelle = LIGNE_DU_VERDICT['vmp_hot_over_mppt_min']
    ligne = next((v for v in verdicts
                  if v.get('code') == 'vmp_hot_over_mppt_min'), None)
    if ligne is None:
        return _sans_chaine('tension_chaud', libelle, pourquoi)
    if ligne.get('conforme') is None:
        return _non_calcule('tension_chaud', libelle, ligne,
                            'Non calculé : bas de la plage MPPT manquant sur la fiche '
                            'de l’onduleur')
    if ligne.get('conforme'):
        etat = 'ok'
    else:
        etat = 'bloquant' if ligne.get('bloquant') else 'a_regler'
    valeur = ligne.get('detail') or ''
    valeur = _avec_temperature(valeur, ligne.get('temperature_c'))
    valeur = _phrase_du_verdict(ligne, valeur)  # R5C — la phrase d'un refus se dit en mots du métier
    mention = ligne.get('temperature_mention') or ''
    cause = mention if etat == 'ok' else ' '.join(
        filter(None, (CAUSE_TENSION_CHAUD, mention)))
    controle = _elec('tension_chaud', libelle, etat, valeur, cause=cause,
                     geste='' if etat == 'ok' else GESTE_TENSION_CHAUD)
    controle['seuil_source'] = ligne.get('source')
    return controle


#: D-ACAL-422 — le sixième contrôle : la chaîne la plus courte reste sous la tension de démarrage de l'onduleur.
GESTE_DEMARRAGE = 'Ajoutez des panneaux à la chaîne ou choisissez un onduleur qui démarre plus bas'
CAUSE_DEMARRAGE = ('La chaîne est trop courte : quand les panneaux chauffent, sa tension reste sous la '
                   'tension de démarrage de l’onduleur, qui risque de ne pas démarrer.')
GESTES_A_CHAUD = {'vmp_hot_over_mppt_min': GESTE_TENSION_CHAUD, 'vmp_hot_over_demarrage': GESTE_DEMARRAGE}


def _tension_demarrage(verdicts, pourquoi=None):
    """D-ACAL-422 — la ligne du verdict servi ``vmp_hot_over_demarrage``, rangée comme :func:`_tension_chaud` :
    sous le démarrage ⇒ « à régler » (le devis n'est plus prêt à envoyer) ; tension de démarrage absente de la
    fiche ⇒ « non calculé » qui nomme le champ, jamais vert."""
    libelle = LIGNE_DU_VERDICT['vmp_hot_over_demarrage']
    ligne = next((v for v in verdicts if v.get('code') == 'vmp_hot_over_demarrage'), None)
    if ligne is None:
        return _sans_chaine('tension_demarrage', libelle, pourquoi)
    if ligne.get('conforme') is None:
        return _non_calcule('tension_demarrage', libelle, ligne,
                            'Non calculé : tension de démarrage manquante sur la fiche de l’onduleur')
    etat = 'ok' if ligne.get('conforme') else 'a_regler'
    valeur = _phrase_du_verdict(ligne, _avec_temperature(ligne.get('detail') or '', ligne.get('temperature_c')))
    mention = ligne.get('temperature_mention') or ''
    controle = _elec('tension_demarrage', libelle, etat, valeur, geste='' if etat == 'ok' else GESTE_DEMARRAGE,
                     cause=mention if etat == 'ok' else ' '.join(filter(None, (CAUSE_DEMARRAGE, mention))))
    controle['seuil_source'] = ligne.get('source')
    return controle


#: ACAL1704 — le complément d'un champ de fiche manquant (« module : Vmp » est
#: le libellé servi par ``chaines.concevoir`` : « <rôle> : <champ> »).
_DU_ROLE = {'module': ' du module', 'onduleur': ' de l’onduleur'}


def _role_et_champ(libelle):
    """``('module', 'tension … (Vmp)')`` d'un motif « module : tension … (Vmp) »."""
    role, separateur, champ = str(libelle or '').partition(' : ')
    return (role.strip().lower(), champ.strip()) if separateur else ('', str(libelle or ''))


def _ratio_dc_ac(ratio, *, pourquoi='onduleur non désigné', devis_recu=False, verdict=None):
    """Dossier d'APPEL D'OFFRES seulement (hors moteur unique) : le bloc servi du calepinage,
    jugé contre l'exigence de marché du dossier."""
    valeur = (ratio or {}).get('valeur')
    if valeur is None:
        # Reprise lot 22 — le verdict range le MOTIF quand aucun panneau n'est raccordé à l'onduleur
        # (``chaines.MOTIF_RATIO_SANS_RACCORDEMENT``) : c'est lui qui est dit, jamais « onduleur non désigné »
        # (faux : l'onduleur l'est) ni un ratio vide.
        motif = str((verdict or {}).get('detail') or '').strip()
        if motif:
            return _elec('ratio_dc_ac', LIBELLE_RATIO, 'info', motif[0].upper() + motif[1:])
        return _elec('ratio_dc_ac', LIBELLE_RATIO, 'info', 'Non calculé : %s' % pourquoi)
    from core.electrique.types import fr

    from .ratio_devis import detail_ratio, phrase_du_ratio

    conforme = bool(ratio.get('dans_bornes'))
    texte = phrase_du_ratio((verdict or {}).get('detail')) or detail_ratio(fr(valeur, 2), conforme, (
        ratio.get('borne'), None, ratio.get('borne_source'), ratio.get('borne_reference')))
    return _ratio_juge(conforme, texte, _source_du_ratio(ratio, conforme), devis_recu=devis_recu)


LIBELLE_RATIO = 'Puissance des panneaux face à l’onduleur'
#: ACAL2016 — sans conception rangée, le contrôle ne rejuge rien : il le dit.
MOTIF_SANS_CONCEPTION = 'Non calculé : conception non calculée'


def _source_du_ratio(ratio, conforme):
    """ACAL1538 — LA source du seuil qui a jugé. Refusé SOUS la borne qui plafonne, seul le seuil
    bas de la société a pu juger (``ratio_devis.juger_ratio`` ; la règle du devis n'a pas de borne
    basse) : la source est la société, jamais celle du plafond."""
    from .ratio_devis import SOURCE_BORNE_SOCIETE

    valeur, borne = ratio.get('valeur'), ratio.get('borne')
    if conforme is False and valeur is not None and borne is not None and valeur < borne:
        return SOURCE_BORNE_SOCIETE
    return ratio.get('borne_source')


def _ratio_juge(conforme, texte, source, *, devis_recu=False, cause=''):
    if conforme:
        controle = _elec('ratio_dc_ac', LIBELLE_RATIO, 'ok', texte)
    elif devis_recu:
        # Le client a déjà reçu ce devis : un écart avec lui s'INFORME, il ne bloque pas.
        controle = _elec('ratio_dc_ac', LIBELLE_RATIO, 'info', texte,
                         cause=' '.join(filter(None, ('Écart avec le devis déjà envoyé.', cause))))
    else:
        controle = _elec('ratio_dc_ac', LIBELLE_RATIO, 'a_regler', texte, cause=cause,
                         geste='Revoir le choix de l’onduleur')
    controle['seuil_source'] = source
    return controle


def _ratio_de_la_conception(jugement, *, devis_recu=False):
    """ACAL2016 (D-ACAL-97) — les verdicts RANGÉS par le moteur unique (``valeurs.verdicts``
    de l'option retenue, contrat ``conception_lead.json``), LUS tels quels : ratio panneaux /
    onduleur, capacité publiée d'un hybride (D-HYB-1), longueur de chaîne. Relecture E6 M4 :
    une pose d'un AUTRE nombre de panneaux est jugée par la MÊME règle, à la porte du moteur
    (``ventes.selectors_conception.verdicts_pour_le_calepinage``), et la ligne dit pour quoi.
    ``jugement`` = ``(verdicts | None, note, a_recalculer)``."""
    from apps.ventes.selectors_conception import MOTIF_A_RECALCULER

    from .ratio_devis import phrase_du_ratio  # rejeu L11 C5 : la phrase RANGÉE, relue avec sa grandeur

    verdicts, note, a_recalculer = jugement
    if a_recalculer:  # relecture E6 m3 : version d'avant les verdicts, relance en file
        return _elec('ratio_dc_ac', LIBELLE_RATIO, 'info', 'Non calculé : %s' % MOTIF_A_RECALCULER)
    if verdicts is None:
        return _elec('ratio_dc_ac', LIBELLE_RATIO, 'info', MOTIF_SANS_CONCEPTION)
    ratio = verdicts.get('ratio_dc_ac') or {}
    if ratio.get('conforme') is None:
        motif = verdicts.get('non_calcule') or 'onduleur non désigné par la conception'
        if 'autre option' in motif:  # relecture E6 m3 : rien à compléter, l'option servie est l'autre
            return _elec('ratio_dc_ac', LIBELLE_RATIO, 'info', 'Non calculé : %s' % motif)
        # Relecture E6 — jamais un « conforme » muet : le moteur DIT ce qui manque et où le remplir.
        return _elec('ratio_dc_ac', LIBELLE_RATIO, 'a_regler', 'Non calculé : %s' % motif,
                     geste='Compléter la fiche technique du produit', cible=CIBLE_MATERIEL)
    autres = [v for v in (verdicts.get('capacite_hybride'), verdicts.get('longueur_chaine')) if v]
    conforme = ratio['conforme'] and all(v.get('conforme') for v in autres)
    cause = ' ; '.join(v.get('detail') or '' for v in autres if not v.get('conforme'))
    texte = phrase_du_ratio(ratio.get('detail'))
    return _ratio_juge(conforme, '%s (%s)' % (texte, note) if note else texte,
                       _source_du_ratio(ratio, ratio['conforme']),
                       devis_recu=devis_recu, cause=cause)


def _ratio_hors_usage(controle, ratio, *, devis_recu=False):
    """P100-06 — un champ BIEN au-delà de l'usage face à l'onduleur de CE calepinage bloque
    l'envoi, dit avec ses deux puissances. Lu sur le bloc SERVI (``ratio_dc_ac`` : panneaux et
    onduleurs réellement en place), quoi que dise la conception rangée : elle peut manquer, ou
    juger un autre nombre d'onduleurs. Un devis déjà reçu : information seulement. En deçà du
    seuil (``ratio_devis.seuil_hors_usage``), ou borne tenue, ``controle`` est rendu tel quel."""
    from core.electrique.types import fr

    from .ratio_devis import MOTIF_HYBRIDE_SANS_CAPACITE, seuil_hors_usage

    ratio = ratio or {}
    valeur, borne, dc, ac = (ratio.get(c) for c in ('valeur', 'borne', 'puissance_dc_kwc', 'puissance_ac_kw'))
    if (ratio.get('dans_bornes') is not False or None in (valeur, borne, dc, ac)
            or valeur <= seuil_hors_usage(borne, ratio.get('seuil_alerte'))):
        return controle
    texte = ('Champ de %s kWc pour %s kW d’onduleur : ratio %s, bien au-delà de l’usage (%s au plus, %s)'
             % (fr(dc, 1), fr(ac, 1), fr(valeur, 2), fr(borne, 2), ratio.get('borne_source')))
    # La fiche hybride à compléter reste dite : elle peut suffire à lever le point. L'autre cause aussi, à la
    # SUITE : le parcours guidé montre la cause seule quand il y en a une, et tairait alors le champ.
    fiche = MOTIF_HYBRIDE_SANS_CAPACITE if MOTIF_HYBRIDE_SANS_CAPACITE in controle['valeur_texte'] else ''
    grave = _elec('ratio_dc_ac', LIBELLE_RATIO, 'info' if devis_recu else 'bloquant',
                  ' ; '.join(filter(None, (texte, '' if devis_recu else controle['cause'], fiche))),
                  cause=controle['cause'] if devis_recu else '',
                  geste='Prendre un onduleur plus puissant ou plusieurs onduleurs', cible=CIBLE_MATERIEL)
    grave['seuil_source'] = ratio.get('borne_source')
    return grave


#: P102-03 — le geste d'un point que la longueur d'une liaison règle (onglet « Saisies électriques »).
GESTE_LONGUEUR_LIAISON = 'Renseigner la longueur de la liaison'


def _chutes_dites(troncons):
    """P102-03 — « courant continu : 1,42 % sur 80,0 m » par côté jugé : la chute du verdict et sa longueur
    (somme des tronçons du côté). Rien sans verdict."""
    from core.electrique.types import fr

    dites = []
    for verdict in (troncons or {}).get('verdicts') or ():
        longueurs = [t.get('longueur_m') for t in (troncons or {}).get('troncons') or ()
                     if t.get('cote') == verdict.get('cote')]
        if verdict.get('valeur_pct') is None or not longueurs or None in longueurs:
            continue
        dites.append('%s : %s %% sur %s m' % (
            {'dc': 'courant continu', 'ac': 'courant alternatif'}.get(verdict.get('cote'), verdict.get('libelle')),
            fr(verdict['valeur_pct'], 2), fr(sum(longueurs), 1)))
    return ' ; '.join(dites)


def _chutes(troncons, conception=None, materiel=None):
    from .troncons import cible_de_l_omission, cible_du_verdict

    libelle = 'Chutes de tension des câbles'
    servis = (troncons or {}).get('troncons') or ()
    lignes = [{'statut': 'bloquant' if v.get('bloquant') else 'alerte',
               'libelle': v.get('detail') or v.get('libelle') or '',
               'cible': cible_du_verdict(v, servis, conception)}
              for v in (troncons or {}).get('verdicts') or ()
              if not v.get('conforme')]
    lignes += [{'statut': 'omis', 'libelle': o.get('motif') or '',
                'cible': cible_de_l_omission(o, conception, materiel)}
               for o in (troncons or {}).get('omissions') or ()]
    for ligne in lignes:
        ligne['geste'] = GESTE_LONGUEUR_LIAISON if ligne['cible'] else ''
    # M3 — des longueurs saisies sans tracé lèvent le point, et l'écran le dit.
    if not lignes and servis:
        valeur = 'Aucun point relevé%s' % (
            ' (longueurs saisies, non tracées sur le plan)'
            if all(t.get('longueur_origine') == 'saisie' for t in servis) else '')
        dites = _chutes_dites(troncons)
        return _elec('chutes_tension', libelle, 'ok', '%s — %s' % (valeur, dites) if dites else valeur)
    return _depuis_motifs('chutes_tension', libelle, lignes,
                          geste='Revoir les sections de câble')


def _verdicts_de_la_conception(calepinage):
    """``(verdicts, note, a_recalculer)`` pour CETTE pose face à la conception COURANTE
    (relecture E6 M4, ``ventes.selectors_conception.verdicts_pour_le_calepinage``) ;
    ``(None, '', False)`` sans conception complète (ACAL2016)."""
    from apps.ventes.selectors_conception import verdicts_pour_le_calepinage

    from .devis_retenu import conception_du_calepinage
    from .equipements import option_que_le_devis_porte

    conception = conception_du_calepinage(calepinage)
    if not conception or conception.get('etat') != 'complet':
        return None, '', False
    # J2 (lot 93) — l'option jugée est celle que l'étape Électrique lit : deux règles donnaient deux comptes.
    conception = dict(conception, option_retenue=option_que_le_devis_porte(calepinage, conception))
    pose = _pose_jugee(calepinage)
    # Lot 73 (B) — la note est servie entière par ``ventes`` (provenance et nom de l'onduleur jugé lus dans
    # ``pose``) : aucune phrase n'est recoupée ici.
    return verdicts_pour_le_calepinage(calepinage.company, conception, pose)


def _pose_jugee(calepinage):
    """La pose de ce calepinage telle que le contrôle la juge : compte et kWc posés, ratio et
    chaînes de SA conception électrique, onduleur résolu avec sa provenance et son nom (lectures déjà faites)."""
    from .. import selectors

    mesures = selectors.mesures_du_calepinage(calepinage) or {}
    _publication, conception, resolu = _rapport(calepinage)
    provenance = ((resolu or {}).get('provenances') or {}).get('onduleur')
    return {'nb_panneaux': mesures.get('modules'), 'kwc': mesures.get('kwc'),
            'ratio': (_resultat(calepinage).get('ratio_dc_ac') or {}).get('valeur'),
            'onduleur_produit': ((resolu or {}).get('produits') or {}).get('onduleur'),
            'onduleur_provenance': provenance,
            'onduleur_origine': _origine_de_l_onduleur(calepinage, resolu, provenance),
            'onduleur_designation': ((resolu or {}).get('designations') or {}).get('onduleur') or None,
            'chaines': [{'nb_modules': c.nb_modules} for c in getattr(conception, 'chaines', None) or ()]}


def _origine_de_l_onduleur(calepinage, resolu, provenance):
    """Lot 69 (onduleur-sol, relecture) — l'origine VRAIE de l'onduleur jugé : ``designe`` (choisi à la main),
    ``repris`` (copié de l'original : provenance ``explicite`` aussi), ``devis`` (celui du devis lié, lu avant
    l'aplatissement en ``moteur``) ou ``moteur`` (proposé par le calcul) ; ``None`` sans onduleur résolu."""
    if provenance is None:
        return None
    if provenance == 'explicite':
        from .variantes import onduleur_designe_a_la_main

        return 'designe' if onduleur_designe_a_la_main(calepinage) else 'repris'
    fine = ((resolu or {}).get('provenances_fines') or {}).get('onduleur')
    return 'devis' if fine == 'devis' else 'moteur'


def _refuse_par_le_catalogue(calepinage, materiel):
    """Lot 90, A20 — un matériel désigné que le catalogue de vente refuse n'est pas « Désigné » : le contrôle dit la
    phrase du bandeau de la conception, du même jugement (``ventes.selectors_conception.designations_refusees``).
    Un matériel absent ou à fiche incomplète garde sa cause."""
    from apps.ventes.selectors_conception import designations_refusees

    if materiel['etat'] == 'a_regler' or not getattr(calepinage, 'company', None):
        return materiel
    phrases = designations_refusees(calepinage)
    if not phrases:
        return materiel
    return _controle('materiel_designe', materiel['libelle'], 'a_regler', 'Désigné, absent du catalogue de vente',
                     cause=' '.join(phrases), geste='Désigner un autre produit, ou remettre celui-ci en vente',
                     cible=CIBLE_MATERIEL)


def controles_electriques(calepinage):
    """ACAL858 — les dix contrôles électriques (T4-U4-012 : la chaleur ; D-ACAL-422 : le démarrage), LUS. Ne lève pas.

    Le verdict est celui de ``verdict_publiable`` (``_rapport_publication``
    en est le seul calcul : son matériel est gardé pour ACAL906)."""
    if _pompage(calepinage):
        return []  # lot 11 — ni onduleur, ni chaînes MPPT : le variateur n'est pas un onduleur
    from .electrique import CODE_FICHE_INCOMPLETE, CODE_POLYSTRING, entree_stockee
    from .devis_retenu import conception_du_devis_lie  # ACAL1954
    from .equipements import conception_en_recalcul  # lot 69 : la seule source
    from .onduleurs_minimum import nombre_saisi
    from .troncons import troncons_du_calepinage

    publication, conception, resolu = _rapport(calepinage)
    motifs = publication['motifs']
    resultat = _resultat(calepinage)
    verdicts = ((resultat.get('electrique') or {}).get('verdicts')) or ()
    fiche = [m for m in motifs if m['code'] == CODE_FICHE_INCOMPLETE]
    # ACAL1704 — « Non désigné » (rien choisi : ``resoudre_materiel`` le nomme
    # dans ``absents``) n'est pas « Fiche incomplète » (choisi, fiche à compléter).
    absents = list((resolu or {}).get('absents') or ())
    if absents:
        materiel = _controle('materiel_designe', 'Matériel électrique désigné',
                             'a_regler', 'Non désigné', cause=' ; '.join(absents),
                             geste='Choisir le module et l’onduleur',
                             cible=CIBLE_MATERIEL)
    elif fiche:
        role, champ = _role_et_champ(fiche[0]['libelle'])
        materiel = _controle('materiel_designe', 'Matériel électrique désigné',
                             'a_regler', 'Fiche incomplète : %s%s' % (
                                 champ, _DU_ROLE.get(role, '')),
                             cause=' ; '.join(m['libelle'] for m in fiche),
                             geste='Compléter la fiche%s' % _DU_ROLE.get(role, ''),
                             cible=CIBLE_MATERIEL)
    elif _onduleur_propose_par_le_calcul(resolu):
        # ACAL858 — la MÊME parole que l'étape Électrique (``CarteOnduleur`` : « Onduleur à désigner » tant que rien
        # n'est désigné à la main) : un onduleur qui vient du calcul n'est pas « Désigné ». Information seulement.
        cause = 'L’onduleur vient du calcul, pas d’un choix de la commerciale.'
        saisi = nombre_saisi(entree_stockee(calepinage))[0]
        if saisi is not None:  # lot 74 : ce nombre va au devis avec l'onduleur proposé
            cause += ' Nombre d’onduleurs saisi à l’étape Électrique : %d.' % saisi
        valeur = 'Proposé par le calcul'
        if conception_en_recalcul(calepinage):
            cause += ' La conception se recalcule : il peut encore changer.'
            valeur += ' (provisoire)'  # ACAL2155 — la ligne elle-même le dit
        materiel = _controle('materiel_designe', 'Matériel électrique désigné',
                             'info', valeur, cause=cause,
                             geste='Désignez-le à l’étape Électrique pour le fixer',
                             cible=CIBLE_MATERIEL)
    elif conception_en_recalcul(calepinage):
        # Lot 69 — la MÊME lecture que le badge « en recalcul » de l'écran (``resultat/`` ›
        # ``conception.en_recalcul``) : le matériel retenu par la conception peut encore changer.
        materiel = _controle('materiel_designe', 'Matériel électrique désigné',
                             'info', 'Désigné, conception en recalcul (provisoire)',
                             cause=('La conception se recalcule : le matériel '
                                    'qu’elle retient peut encore changer.'),
                             cible=CIBLE_MATERIEL)
    else:
        materiel = _controle('materiel_designe', 'Matériel électrique désigné',
                             'ok', 'Désigné', cible=CIBLE_MATERIEL)
    materiel = _refuse_par_le_catalogue(calepinage, materiel)
    if absents:
        pourquoi_ratio = absents[0].split(' — ')[0]
    elif fiche:
        pourquoi_ratio = 'fiche%s incomplète' % _DU_ROLE.get(_role_et_champ(fiche[0]['libelle'])[0], '')
    else:
        pourquoi_ratio = 'onduleur non désigné'
    devis_recu = bool((conception_du_devis_lie(calepinage) or {}).get('recu'))
    poly = [m for m in motifs if m['code'] in (
        CODE_POLYSTRING, 'CH_PANS_PARTAGENT_UNE_ENTREE')]
    terre = [m for m in motifs if str(m['code']).startswith('TERRE_')]
    pourquoi = pourquoi_sans_chaine_du_calepinage(calepinage)  # ACAL2013 ; lot 73 (E) : celle de la carte DXF
    detail = [
        materiel,
        _tension_froid(verdicts, pourquoi), _tension_chaud(verdicts, pourquoi),
        _tension_demarrage(verdicts, pourquoi), _courant_entree(verdicts, pourquoi),
        _depuis_motifs('orientation_mppt', 'Une seule orientation par entrée',
                       poly, geste='Revoir l’affectation des chaînes'),
        _ratio_hors_usage(
            _ratio_dc_ac(resultat.get('ratio_dc_ac'), pourquoi=pourquoi_ratio, devis_recu=devis_recu,
                         verdict=next((v for v in verdicts if v.get('code') == 'ratio_dc_ac'), None))
            if getattr(calepinage, 'appel_offre_id', None) else
            _ratio_de_la_conception(_verdicts_de_la_conception(calepinage), devis_recu=devis_recu),
            resultat.get('ratio_dc_ac'), devis_recu=devis_recu),
        _chutes(troncons_du_calepinage(calepinage, longueurs_saisies=True), conception, resolu),
        _depuis_motifs('terre_protections', 'Terre et protections', terre,
                       geste='Compléter la check-list de terre'),
    ]
    # N4 — la synthèse du dossier vient en tête mais se calcule APRÈS ses lignes de détail (elle ne les double pas).
    return [_verdict_electrique(publication, detail), *detail]


# ── ACAL859 — RÉSULTAT et DOSSIER : écart PVGIS, ombrage, pièces, hypothèses.
# Aucun seuil ici : la tolérance est celle que la société a saisie.
def _ecart_pvgis(validation):
    from core.electrique.types import fr

    from .validation import VERDICT_DANS_LA_TOLERANCE, VERDICT_HORS_TOLERANCE

    libelle = 'Écart avec PVGIS'
    validation = validation or {}
    ecart, verdict = validation.get('ecart_pct'), validation.get('verdict')
    if ecart is None:
        return _controle('ecart_pvgis', libelle, 'info', 'Non comparé',
                         cause=validation.get('motif') or '',
                         cible=CIBLE_PRODUCTION)
    texte = '%s %%' % fr(ecart, 2)
    if verdict not in (VERDICT_DANS_LA_TOLERANCE, VERDICT_HORS_TOLERANCE):
        return _controle('ecart_pvgis', libelle, 'info', texte,
                         cause='Écart publié sans verdict : aucune tolérance '
                               'saisie par votre société.',
                         geste='Saisir une tolérance dans les réglages',
                         cible=CIBLE_PRODUCTION)
    hors = verdict == VERDICT_HORS_TOLERANCE
    controle = _controle(
        'ecart_pvgis', libelle, 'a_regler' if hors else 'ok', '%s pour %s %% '
        'admis' % (texte, fr(validation.get('tolerance_pct'), 2)),
        cause=(validation.get('avertissement') or '') if hors else '',
        geste='Vérifier les pertes de la chaîne' if hors else '',
        cible=CIBLE_PRODUCTION)
    controle['seuil_source'] = validation.get('tolerance_source')
    return controle


def _lisible(motif):
    """Le motif servi, rendu sans nom interne (R3-19) : la donnée ne change pas."""
    from .rapport.champs_lisibles import motif_lisible

    return motif_lisible(motif)


def _cause_ombrage_perime(pans):
    """Lot 69 — la phrase du refus : le ou les pans, puis le geste."""
    noms = ', '.join('« %s »' % pan for pan in pans)
    sujet = ("L'ombrage du pan %s date" if len(pans) == 1
             else "L'ombrage des pans %s date") % noms
    return (sujet + " d'avant un changement de panneaux : rouvrez le toit et "
            "relancez le calcul d'ombrage avant d'envoyer")


def _ombrage_chiffre(cascade, layout=None):
    from .etapes.ombrage_proche import POSTE
    from .ombrage_chaines import pans_a_acces_perime

    libelle = "Ombrage proche chiffré"
    # Lot 69 — une table d'accès d'une autre pose n'est pas comptée : la
    # production servie l'ignore. Rien ne part tant qu'elle n'est pas refaite : un
    # brouillon de cette conception est refusé à l'envoi par tous les gestes
    # (``ventes.domain.envoi.exiger_ombrage_a_jour``, 409 ``ombrage_a_recalculer``).
    perimes = [pan for pan, _valeurs, _panneaux in pans_a_acces_perime(layout)]
    if perimes:
        return _controle('ombrage_chiffre', libelle, 'bloquant', 'À recalculer',
                         cause=_cause_ombrage_perime(perimes),
                         geste="Relancer le calcul d'ombrage",
                         cible=CIBLE_PANNEAUX)
    etape = next((e for e in (cascade or {}).get('etapes') or ()
                  if isinstance(e, dict) and e.get('etape') == POSTE), None)
    if etape is None:
        return _controle('ombrage_chiffre', libelle, 'info',
                         'Non simulé', cible=CIBLE_PRODUCTION)
    if etape.get('motif_omission'):
        return _controle('ombrage_chiffre', libelle, 'a_regler', 'Omis',
                         cause=_lisible(etape['motif_omission']),
                         geste='Compléter les obstacles et relancer',
                         cible=CIBLE_PRODUCTION)
    perte = etape.get('perte_pct')
    return _controle('ombrage_chiffre', libelle, 'ok', 'Calculé' + (
        '' if perte is None else ' : %s %%' % perte), cible=CIBLE_PRODUCTION)


def _dossier_pieces(calepinage):
    from .reglementaire import (
        ETAT_FOURNIE, STATUT_INCOMPLET, dossiers_du_calepinage,
    )

    libelle = 'Pièces du dossier réglementaire'
    pieces = [piece['intitule']
              for dossier in dossiers_du_calepinage(calepinage)['dossiers']
              if dossier.get('statut') == STATUT_INCOMPLET
              for piece in dossier.get('pieces') or ()
              if piece.get('obligatoire') and piece['etat'] != ETAT_FOURNIE]
    if not pieces:
        return _controle('dossier_pieces', libelle, 'ok', 'Complet')
    return _controle('dossier_pieces', libelle, 'a_regler',
                     '%d pièce(s) à fournir' % len(pieces),
                     cause=', '.join(pieces), geste='Joindre les pièces')


def _hypotheses_conso(suppose):
    # DOC-HYPOTHESES — la source est ``resultat.suppose[]``, celle que l'étape Résultats liste
    # (``suppositions.supposition_conso_du_lead``) : le bloc ``consommation`` ne sert aucune hypothèse.
    libelle = 'Hypothèses de consommation'
    hypotheses = [entree['libelle'] for entree in suppose or ()
                  if entree.get('code') == 'consommation_facture_lead']
    if not hypotheses:
        return _controle('hypotheses_conso', libelle, 'info',
                         'Aucune hypothèse servie', cible=CIBLE_KWH)
    # Pour information : la facture du lead est la source normale, elle ne retient pas le dossier (à confirmer).
    return _controle('hypotheses_conso', libelle, 'info',
                     '%d hypothèse%s à confirmer' % (len(hypotheses), 's' if len(hypotheses) > 1 else ''),
                     cause=str(hypotheses[0]),
                     geste='Confirmer la consommation', cible=CIBLE_KWH)


def controles_du_resultat(calepinage):
    """ACAL859 — les quatre contrôles de résultat et de dossier. Ne lève pas."""
    if _pompage(calepinage):
        # Lot 11 — ni écart PVGIS, ni ombrage simulé, ni hypothèses de consommation : seules les pièces.
        return [_dossier_pieces(calepinage)]
    resultat = _resultat(calepinage)
    return [_ecart_pvgis(resultat.get('validation')),
            _ombrage_chiffre(resultat.get('cascade'),
                             getattr(calepinage, 'roof_layout', None)),
            _dossier_pieces(calepinage),
            _hypotheses_conso(resultat.get('suppose'))]


# ── ACAL863 — un obstacle qui dépasse de son pan (dedans ou dehors, aucune
# distance, aucune tolérance).
#: Points d'un disque testés sur son pourtour : un ÉCHANTILLONNAGE du cercle
#: (8 = un point tous les 45°), pas une règle métier.
POINTS_DU_CERCLE = 8
#: ACAL1703 — l'écran Toit (onglet essentiel ``pente``) porte la liste « Objets du site ».
CIBLE_OBSTACLES = {'etape': 'toit', 'onglet': 'pente', 'champ': ''}


def _points_de_l_obstacle(obstacle, local):
    """Les points de l'obstacle en mètres, ou ``None`` si dimensions absentes."""
    import math

    from .planche import _points_geo
    from .valeurs import nombre

    if obstacle.get('forme') == 'polygone':
        points = _points_geo(obstacle.get('contour'), 'lnglat')
        return [local(lat, lng) for lat, lng in points] or None
    lat, lng = nombre(obstacle.get('centerLat')), nombre(
        obstacle.get('centerLng'))
    if lat is None or lng is None:
        return None
    est, nord = local(lat, lng)
    if obstacle.get('forme') == 'cercle':
        rayon = nombre(obstacle.get('rayonM'))
        if rayon is None:
            return None
        return [(est + rayon * math.cos(2 * math.pi * k / POINTS_DU_CERCLE),
                 nord + rayon * math.sin(2 * math.pi * k / POINTS_DU_CERCLE))
                for k in range(POINTS_DU_CERCLE)]
    # ``lengthM`` = étendue NORD-SUD, ``widthM`` = EST-OUEST (schéma v2).
    nord_sud, est_ouest = (nombre(obstacle.get('lengthM')),
                           nombre(obstacle.get('widthM')))
    if nord_sud is None or est_ouest is None:
        return None
    return [(est + de * est_ouest / 2.0, nord + dn * nord_sud / 2.0)
            for de in (-1, 1) for dn in (-1, 1)]


def _libelle_obstacle(type_obstacle):
    from .degagements import DEGAGEMENTS_ATELIER, TYPES_SANS_VALEUR_ATELIER

    libelles = {t: lib for t, *_v, lib in DEGAGEMENTS_ATELIER}
    libelles.update(TYPES_SANS_VALEUR_ATELIER)
    return libelles.get(type_obstacle) or 'Obstacle'


#: Égalité de distance (m) : en deçà, l'obstacle reste au pan qui le range.
EGALITE_DE_DISTANCE_M = 0.05


def _distance_au_contour(point, contour):
    """Distance (m) d'un point au contour fermé (``[(x, y)]``)."""
    import math

    distances = []
    for rang, (ax, ay) in enumerate(contour):
        bx, by = contour[(rang + 1) % len(contour)]
        dx, dy = bx - ax, by - ay
        carre = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((point[0] - ax) * dx + (point[1] - ay) * dy) / carre)) if carre > 0 else 0.0
        distances.append(math.hypot(point[0] - ax - t * dx, point[1] - ay - t * dy))
    return min(distances)


def _rang_du_pan_du_centre(obstacle, origine, zones, contours, local):
    """Le rang du pan de l'obstacle, celui de son CENTRE : MÊME règle que l'atelier
    (``roofPro11/obstacleHorsToit.ts::panDuCentre``). ``origine`` = le rang du pan qui le range au document.

    Le pan d'origine d'abord, puis le premier autre qui contient le centre ; centre hors de tout pan : le plus
    proche (à égalité, l'origine). Un pan verrouillé ne reçoit rien et garde les siens. Lecture seule : un document
    ancien, rangé autrement, n'est pas réécrit.
    """
    from core.calepinage.geometrie import point_dans_polygone

    from .valeurs import nombre

    lat, lng = nombre(obstacle.get('centerLat')), nombre(obstacle.get('centerLng'))
    if lat is None or lng is None:
        return origine
    centre = local(lat, lng)
    ferme = len(contours[origine]) >= 3
    if ferme and point_dans_polygone(centre, contours[origine]):
        return origine
    autres = [rang for rang, contour in enumerate(contours)
              if rang != origine and len(contour) >= 3 and not zones[rang].get('verrouille')]
    for rang in autres:
        if point_dans_polygone(centre, contours[rang]):
            return rang
    if not ferme or zones[origine].get('verrouille'):
        return origine
    retenu, mini = origine, _distance_au_contour(centre, contours[origine]) - EGALITE_DE_DISTANCE_M
    for rang in autres:
        distance = _distance_au_contour(centre, contours[rang])
        if distance < mini:
            retenu, mini = rang, distance
    return retenu


def controle_obstacle_hors_pan(calepinage):
    """ACAL863 — ``obstacle_hors_pan`` : un point hors du contour du pan, celui du CENTRE
    de l'obstacle (:func:`_rang_du_pan_du_centre`), même dans un document ancien."""
    from core.calepinage.geometrie import point_dans_polygone

    from .planche import _points_geo, _projection, _zones

    libelle = 'Obstacles dans leur pan'
    layout = getattr(calepinage, 'roof_layout', None) or {}
    projection = _projection(layout)
    hors, illisible, vus = [], False, 0
    # ACAL1971 — l'`id` STABLE du premier obstacle fautif (jamais son rang dans la liste).
    premier_id, geste = '', ''
    # T4-B4-012 — « du pan A », mais « du pan Sud » pour un pan nommé « Pan Sud »
    # (jamais « du pan Pan Sud »).

    def _nom_du_pan(zone):
        return _le_pan(zone.get('label') or zone.get('id') or '—')
    zones = _zones(layout)
    contours = [[projection.vers_local(lat, lng) for lat, lng in _points_geo(zone.get('vertices'), 'lnglat')]
                if projection is not None else [] for zone in zones]
    for origine, zone_de_rangement in enumerate(zones):
        for obstacle in zone_de_rangement.get('obstacles') or ():
            if not isinstance(obstacle, dict):
                continue
            vus += 1
            rang = (_rang_du_pan_du_centre(obstacle, origine, zones, contours, projection.vers_local)
                    if projection is not None else origine)
            zone, contour = zones[rang], contours[rang]
            points = (_points_de_l_obstacle(obstacle, projection.vers_local)
                      if len(contour) >= 3 else None)
            if points is None:
                illisible = True
            elif not all(point_dans_polygone(p, contour) for p in points):
                if not hors:
                    premier_id = str(obstacle.get('id') or '')
                    # ACAL1971 — le geste nomme l'obstacle et le pan, comme la ligne.
                    geste = "Sélectionnez l'obstacle « %s » et ramenez-le dans le %s" % (
                        _libelle_obstacle(obstacle.get('type')), _nom_du_pan(zone))
                hors.append('%s dépasse du %s' % (
                    _libelle_obstacle(obstacle.get('type')),
                    _nom_du_pan(zone)))
    if hors:
        return _controle('obstacle_hors_pan', libelle, 'a_regler',
                         hors[0], cause=' ; '.join(hors),
                         geste=geste,
                         cible=dict(CIBLE_OBSTACLES, champ=premier_id))
    if illisible:
        return _controle('obstacle_hors_pan', libelle, 'info',
                         'Non vérifiable : contour ou dimensions absents',
                         cible=CIBLE_OBSTACLES)
    return _controle('obstacle_hors_pan', libelle, 'ok',
                     'Tous dans leur pan' if vus else 'Aucun obstacle',
                     cible=CIBLE_OBSTACLES)


# ── P102-01 — deux tracés au même endroit : leurs panneaux seraient comptés deux fois.
def controle_pans_superposes(calepinage):
    """P102-01 — ``pans_superposes`` : un même endroit ne porte des panneaux qu'une fois. Lecture seule."""
    from core.electrique.types import fr

    from .pans_superposes import paires_superposees, traces_compares

    libelle = 'Pans sans superposition'
    layout = getattr(calepinage, 'roof_layout', None) or {}
    traces = traces_compares(layout)
    paires = paires_superposees(traces)
    phrases = ['Le %s recouvre le %s sur %s m²' % (nom, autre, fr(max(aire, 0.1), 1))
               for nom, autre, aire in paires]
    if phrases:
        nom, autre, _aire = paires[0]
        return _controle('pans_superposes', libelle, 'bloquant', phrases[0],
                         cause='%s : un même endroit ne peut porter des panneaux qu’une fois' % ' ; '.join(phrases),
                         geste='Corrigez le contour du %s ou du %s' % (nom, autre), cible=CIBLE_OBSTACLES)
    sans_contour = [nom for nom, contour, _hauteur in traces if len(contour) < 3]
    if sans_contour and len(traces) > 1:
        return _controle('pans_superposes', libelle, 'info',
                         'Non vérifiable : contour absent (%s)' % ', '.join(sans_contour), cible=CIBLE_OBSTACLES)
    return _controle('pans_superposes', libelle, 'ok',
                     'Aucune superposition' if traces else 'Aucun pan dessiné', cible=CIBLE_OBSTACLES)


# ── ACAL864 — les pans laissés vides, nommés avec le motif servi.
CIBLE_PANNEAUX = {'etape': 'panneaux', 'onglet': '', 'champ': ''}


def _le_pan(nom):
    """« pan <nom> » sans doublon : un pan nommé « Pan nord » se lit « pan nord »
    (ACAL1734 — le nom de l'écran, pour les obstacles comme pour les pans vides)."""
    nom = str(nom).strip()
    return 'pan ' + (nom[4:].strip() if nom[:4].lower() == 'pan ' else nom)


def controle_pans_vides(calepinage):
    """ACAL864 — ``pans_vides`` lu de ``mesures_du_document`` (aucun seuil)."""
    from .mesures import mesures_du_document

    libelle = 'Pans garnis de panneaux'
    mesures = mesures_du_document(getattr(calepinage, 'roof_layout', None))
    pans = mesures['pans']
    if not pans:
        # Décision fondateur 05/12/2026 — un pompage sans aucun panneau posé
        # n'est pas prêt à envoyer (``None`` ou 0 module : rien n'est posé).
        if _pompage(calepinage) and not mesures.get('modules'):
            return _controle(
                'pans_vides', libelle, 'a_regler',
                'aucun panneau posé : un devis de pompage sans panneau '
                'n’est pas prêt à envoyer',
                geste='Poser les panneaux', cible=CIBLE_PANNEAUX)
        return _controle('pans_vides', libelle, 'info', 'Aucun pan dessiné',
                         cible=CIBLE_PANNEAUX)
    vides = [pan for pan in pans if pan['motif']]
    if not vides:
        return _controle('pans_vides', libelle, 'ok', 'Tous garnis',
                         cible=CIBLE_PANNEAUX)
    if len(vides) < len(pans):
        # T4-X5-006 / ACAL1734 — un pan laissé vide à côté d'un pan garni est
        # permis : une information sans geste, qui dit où est la pose.
        poses = _et([pan for pan in pans if not pan['motif']])
        return _controle('pans_vides', libelle, 'info', ' ; '.join(
            'Le %s n’a pas de panneau (la pose est sur %s)' % (_le_pan(pan['pan']), poses)
            for pan in vides), cible=CIBLE_PANNEAUX)
    # ACAL1734 — toit entièrement vide : à régler, geste « Poser les
    # panneaux », les pans nommés sans le motif interne (« non pavé »).
    texte = 'aucun panneau posé : %s %s' % (_et(vides), 'est vide' if len(vides) == 1 else 'sont vides')
    return _controle('pans_vides', libelle, 'a_regler', texte,
                     geste='Poser les panneaux', cible=CIBLE_PANNEAUX)


def _et(pans):
    """« le pan A », « le pan A et le pan B », « le pan A, le pan B et le pan C »."""
    noms = ['le %s' % _le_pan(pan['pan']) for pan in pans]
    return ' et '.join([', '.join(noms[:-1]), noms[-1]] if len(noms) > 1 else noms)


# ── ACAL862 — la puissance annoncée par le document = modules × Wc des fiches.
#: L'epsilon d'ÉGALITÉ des deux kWc : l'arrondi d'affichage à deux décimales
#: (0,01 kWc). Ce n'est pas un seuil métier : de l'arithmétique d'arrondi,
#: comme ``validation.EPSILON_PERTE_PCT``.
EPSILON_KWC = 0.01


def _kwc_des_surfaces(mesures):
    """Le kWc des surfaces de pose PAVÉES (champ au sol, ombrière, façade) de ``mesures_du_document`` :
    ``0.0`` sans surface, ``None`` si l'une n'a pas de fiche de module (rien n'est deviné)."""
    from .valeurs import nombre

    valeurs = [nombre(pan.get('kwc')) for pan in mesures.get('pans') or ()
               if pan.get('kind') != 'toit' and (pan.get('modules') or 0) > 0]
    if any(valeur is None for valeur in valeurs):
        return None
    return sum(valeurs)


def controle_kwc_coherent(calepinage):
    """ACAL862 — ``kwc_coherent`` : la puissance annoncée contre la fiche des modules, TOTAL DU SITE contre
    total du site (le chiffre de l'en-tête de l'atelier, ``surfacePose.js::totalPose``).

    ``result.kwc`` est le résumé du TOIT seul (contrat de ``pans_du_document``, ``lire_layout``) : le
    champ au sol, l'ombrière et la façade s'ajoutent du côté « annoncé » (kWc de leurs modules posés),
    au lieu de se retirer de la fiche. Le texte servi à l'état « ok » est ce total, jamais le toit seul."""
    from core.electrique.types import fr

    from .mesures import mesures_du_document
    from .valeurs import nombre

    libelle = 'Puissance annoncée cohérente avec les modules'
    layout = getattr(calepinage, 'roof_layout', None) or {}
    toit_annonce = nombre((layout.get('result') or {}).get('kwc')) \
        if isinstance(layout, dict) else None
    mesures = mesures_du_document(layout)
    surfaces = _kwc_des_surfaces(mesures)
    fiche = nombre(mesures.get('kwc'))
    if toit_annonce is None or fiche is None or surfaces is None:
        return _controle('kwc_coherent', libelle, 'info', 'Non vérifiable',
                         cible=CIBLE_PANNEAUX)
    annonce = toit_annonce + surfaces
    if abs(annonce - fiche) <= EPSILON_KWC + 1e-9:
        return _controle('kwc_coherent', libelle, 'ok',
                         '%s kWc' % fr(annonce, 2), cible=CIBLE_PANNEAUX)
    if surfaces:
        # Un écart du toit OU des surfaces : chaque nombre dit d'où il vient.
        phrase = ('le résumé enregistré du calepinage annonce %s kWc au total (toit %s + surfaces de pose %s), '
                  'la fiche des modules donne %s kWc (toit %s + surfaces de pose %s)'
                  % (fr(annonce, 2), fr(toit_annonce, 2), fr(surfaces, 2),
                     fr(fiche, 2), fr(fiche - surfaces, 2), fr(surfaces, 2)))
    else:
        phrase = ('le résumé enregistré du calepinage annonce %s kWc, la fiche des modules donne %s kWc'
                  % (fr(annonce, 2), fr(fiche, 2)))
    return _controle('kwc_coherent', libelle, 'a_regler', phrase,
                     geste='Enregistrer le calepinage', cible=CIBLE_PANNEAUX)


# ── ACAL861 — rien ne dimensionne le système : la MÊME condition que la porte
# d'ACAL922 (``devis.taille_non_dimensionnee``), aucun seuil de taille.
CIBLE_FACTURE = {'etape': 'toit', 'onglet': '', 'champ': 'facture'}


def controle_taille_sans_facture(calepinage):
    """ACAL861 — ``taille_sans_facture`` : avertit, ne bloque jamais."""
    from core.electrique.types import fr

    from .devis import lead_sans_facture_ni_taille, taille_non_dimensionnee
    from .mesures import mesures_du_document

    # P99-10 — en pompage, le champ se dimensionne sur la pompe : ni facture ni taille souhaitée à contrôler.
    if _pompage(calepinage):
        return []
    libelle = 'Facture ou taille souhaitée renseignée'  # ACAL1332 (D-ACAL-77)
    # ACAL1342 — ni facture ni taille souhaitée : la réponse est connue, aucun balayage.
    if not lead_sans_facture_ni_taille(calepinage) \
            and taille_non_dimensionnee(calepinage) is None:
        return _controle('taille_sans_facture', libelle, 'ok', 'Renseignée',
                         cible=CIBLE_FACTURE)
    kwc = mesures_du_document(getattr(calepinage, 'roof_layout', None)).get(
        'kwc')
    if not kwc:
        return _controle('taille_sans_facture', libelle, 'info',
                         'Puissance inconnue', cible=CIBLE_FACTURE)
    return _controle(
        'taille_sans_facture', libelle, 'a_regler',
        'taille non vérifiée faute de facture : %s kWc posés' % fr(kwc, 2),
        cause='aucune facture ni taille souhaitée : le système n’est pas '
              'dimensionné sur la consommation',
        geste='Saisir la facture', cible=_cible_facture(calepinage))


def _cible_facture(calepinage):
    """La facture se saisit sur la fiche du lead : la cible porte son id (``lienManque`` y mène). Sans lead,
    aucun lien inventé."""
    lead_id = getattr(calepinage, 'lead_id', None)
    return dict(CIBLE_FACTURE, lead=lead_id) if lead_id else CIBLE_FACTURE


# ── ACAL1171 — le chiffre que le PDF du devis imprimera : la pose réelle ou la
# ville. La cause est celle du résolveur du devis (ventes), CLASSÉE ici en geste.
#: ``reglages`` = la route ``/calepinage/reglages`` (``lienManque.js``, ``PretAEnvoyer.jsx``).
CIBLE_PERTES = {'etape': 'resultats', 'onglet': 'reglages', 'champ': ''}
#: Le motif du résolveur → (état, geste, cible), au premier mot trouvé ;
#: sans mot connu : la simulation est périmée.
_MOTIFS_UN_SEUL_CHIFFRE = (
    ('illisible', 'info', '', None),
    ('rangé', 'info', '', None),  # devis envoyé : sa base rangée, sans geste
    ('marché non', 'info', '', None),
    ('aucune simulation', 'a_regler', 'Lancer la simulation', CIBLE_PRODUCTION),
    ('aucun calepinage', 'a_regler', 'Lancer la simulation', CIBLE_PRODUCTION),
    # « incompl » : le masculin (« résultat incomplet ») ET le féminin (« simulation incomplète »).
    ('incompl', 'a_regler', 'Renseigner les pertes manquantes', CIBLE_PERTES),
    ('resynchronis', 'a_regler', 'Resynchroniser le devis', CIBLE_DOCUMENTS),
    ('différentes', 'a_regler', 'Resynchroniser le devis', CIBLE_DOCUMENTS),
)


#: ACAL2056 — la phrase décidée (D-ACAL-223) d'un devis signé électroniquement.
SIGNE_GARDE_LA_VILLE = ('Ce devis est signé : il garde la production standard '
                        'de la ville, il ne sera pas modifié.')


def controle_un_seul_chiffre(calepinage):
    """ACAL1171 — ``un_seul_chiffre`` : le devis lié imprimera-t-il la
    production de cette pose ? Jamais bloquant, ne lève pas.

    Lot 69 (D-ACAL-311) — un seul calcul de batterie : production servie mais
    brouillon qui n'a pas pu lire la batterie du calepinage → « à régler » (non
    bloquant) avec la cause servie par ventes. Une production à régler passe
    d'abord : la batterie se relit à la simulation suivante. D-ACAL-324 : même
    ligne quand un devis sans batterie n'a pas lu le bilan de la simulation."""
    controle = _un_seul_chiffre_production(calepinage)
    if not isinstance(controle, dict) or controle['etat'] != 'ok':
        return controle
    from apps.ventes.selectors_calepinage import refus_batterie_du_devis

    refus = refus_batterie_du_devis(
        getattr(calepinage.devis, 'pk', None),
        getattr(calepinage, 'company', None))
    if not refus:
        return controle
    return _controle(
        'un_seul_chiffre', controle['libelle'], 'a_regler',
        'Le devis imprimera la production de cette pose, mais pas '
        + ("l'autoconsommation de sa simulation" if refus.get('sans_batterie')
           else 'la batterie du calepinage'),
        cause=refus.get('cause') or '',
        geste='Régler ce qui est indiqué puis relancer la simulation',
        cible=CIBLE_PRODUCTION)


def _un_seul_chiffre_production(calepinage):
    from apps.ventes.selectors_calepinage import production_annoncee_du_devis

    if _pompage(calepinage):
        return []  # lot 11 — aucune production à imprimer pour un pompage
    libelle = 'Un seul chiffre de production'
    devis = getattr(calepinage, 'devis', None)
    if devis is None:
        return _controle('un_seul_chiffre', libelle, 'info', A_LA_CREATION,
                         cible=CIBLE_PRODUCTION)
    lu = production_annoncee_du_devis(
        getattr(devis, 'pk', None), getattr(calepinage, 'company', None))
    if lu is None:
        return _controle('un_seul_chiffre', libelle, 'info', 'Non vérifiable',
                         cible=CIBLE_PRODUCTION)
    # ACAL2056 (D-ACAL-223) — un devis SIGNÉ n'est jamais resynchronisé : ce que
    # le client a signé ne change pas, la ligne informe sans geste.
    signe = _controle('un_seul_chiffre', libelle, 'info', SIGNE_GARDE_LA_VILLE,
                      cible=CIBLE_PRODUCTION)
    fige = _controle_devis_fige(
        'un_seul_chiffre', libelle, devis,
        'il garde la production standard de la ville', cible=CIBLE_PRODUCTION)
    if not lu['regles_a_jour'] and lu.get('signe'):
        return signe
    if not lu['regles_a_jour'] and lu['cree_apres_le_niveau']:
        # ACAL1709 — créé après la déclaration du niveau (D-ACAL-36), il devrait
        # imprimer la pose : jamais « info » sans geste.
        return fige or _controle(
            'un_seul_chiffre', libelle, 'a_regler',
            'Le devis retombera sur le standard de la ville',
            cause='devis créé après le 21/11 mais resté aux règles d’avant',
            geste='Resynchroniser le devis', cible=CIBLE_DOCUMENTS)
    if not lu['regles_a_jour']:
        return _controle(
            'un_seul_chiffre', libelle, 'info',
            'Ce devis garde la production standard de la ville (règles '
            'd’avant le 21/11)', cible=CIBLE_PRODUCTION)
    if lu['servie'] and lu.get('incomplete'):
        # D-ACAL-310 — servie MAIS incomplète : la production est une borne haute
        # tant que les pertes manquent, le vendeur doit le voir avant l'envoi.
        geste = 'Renseigner les pertes manquantes'
        pertes = re.search(r'(\d+) pertes?', lu['motif'])
        if pertes:
            geste = 'Renseigner les %s pertes manquantes' % pertes.group(1)
        return _controle(
            'un_seul_chiffre', libelle, 'a_regler',
            'Le devis imprimera la production de cette pose, borne haute '
            'tant que les pertes manquent',
            cause=lu['motif'], geste=geste, cible=CIBLE_PERTES)
    if lu['servie']:
        return _controle('un_seul_chiffre', libelle, 'ok',
                         'Le devis imprimera la production de cette pose',
                         cible=CIBLE_PRODUCTION)
    motif = lu['motif']
    etat, geste, cible = next(
        ((e, g, c) for mot, e, g, c in _MOTIFS_UN_SEUL_CHIFFRE if mot in motif),
        ('a_regler', 'Relancer la simulation', CIBLE_PRODUCTION))
    if geste == 'Resynchroniser le devis' and (lu.get('signe') or fige):
        return signe if lu.get('signe') else fige
    pertes = re.search(r'(\d+) pertes?', motif)
    if pertes and geste.startswith('Renseigner'):
        geste = 'Renseigner les %s pertes manquantes' % pertes.group(1)
    return _controle('un_seul_chiffre', libelle, etat,
                     'Le devis retombera sur le standard de la ville',
                     cause=motif, geste=geste, cible=cible or CIBLE_PRODUCTION)


# ── ACAL906 — la compatibilité panneau ↔ onduleur et batterie ↔ onduleur : le
# verdict de ventes (ACAL901), RELAYÉ tel quel — aucune règle recalculée ici.
#: Verdict de ventes → (rang de gravité, état du contrôle, mot affiché).
_COMPATIBILITE = {'compatible': (0, 'ok', 'Compatible'),
                  'inconnu': (1, 'info', 'Non vérifiable'),
                  'fiche_incomplete': (1, 'info', 'Fiche incomplète'),
                  # Critique lot22 (F1) — le refus est compté sur sa ligne de
                  # détail : la carte y renvoie (mot servi par la pose).
                  'voir_ligne': (1, 'info', 'Voir la ligne de détail'),
                  'reserve': (2, 'a_regler', 'Compatible sous réserve'),
                  # F2 — la pose passe, la génération du devis refusera.
                  'refus_au_devis': (2, 'a_regler', 'Le devis refusera ce couple'),
                  'incompatible': (3, 'a_regler', 'Incompatible')}

#: Rejeu R59 (obs. 1 et 2) — les verdicts électriques de la POSE qui jugent le
#: couple panneau ↔ onduleur, et le champ de fiche (``chaines.CHAMPS_ONDULEUR``)
#: dont chacun a besoin : une borne absente se NOMME, jamais remplacée.
_CHAMP_DU_VERDICT_DE_CHAINE = {'voc_cold_under_vmax': 'v_max_abs',
                               'vmp_cold_under_mppt_max': 'mppt_v_max',
                               'vmp_hot_over_mppt_min': 'mppt_v_min',
                               'courant_par_entree_mppt': 'i_max_mppt_a'}


def _compatibilite_de_la_pose(calepinage):
    """Rejeu R59 — le couple panneau ↔ onduleur jugé sur la POSE RÉELLE.

    Lit les verdicts électriques SERVIS de cette pose (``GET resultat/`` →
    ``electrique.verdicts``, calculés sur ses chaînes, à la température du
    site) au lieu de recalculer une configuration supposée : aucun refus n'est
    plus prononcé pour un nombre de panneaux ou un froid qui ne sont pas ceux
    du toit. Rend ``{statut, raisons}``, ou ``None`` sans pose chaînée (aucun
    verdict) ni onduleur de chaîne (régime micro-onduleurs) : le verdict de
    ventes, qui annonce alors sa configuration supposée, reste lu.

    Un refus bloquant ⇒ ``incompatible`` ; un refus d'alerte ⇒ ``reserve`` ;
    sinon une borne absente de la fiche ⇒ ``fiche_incomplete`` qui nomme le
    champ (jamais « Compatible » sur une limite non publiée) ; sinon
    ``compatible``. Une règle SUBSTITUÉE par les optimiseurs (``source``
    posée, ``conforme`` null) n'est ni un refus ni un manque."""
    from core.electrique.types import fr

    from .chaines import CHAMPS_ONDULEUR, MOTIF_MICRO_SEUL

    verdicts = [v for v in ((_resultat(calepinage).get('electrique') or {})
                            .get('verdicts') or ())
                if v.get('code') in _CHAMP_DU_VERDICT_DE_CHAINE]
    if not verdicts or any(v.get('detail') == MOTIF_MICRO_SEUL for v in verdicts):
        return None

    def phrase(ligne):
        texte = _phrase_du_verdict(ligne, ligne.get('detail') or '')
        if ligne.get('temperature_c') is None:
            return texte
        if ' : ' in texte:  # la phrase servie « <mesuré> : <valeur>, … » : la température va avant la valeur
            return _avec_temperature(texte, ligne['temperature_c'])
        return '%s, à %s °C' % (texte, fr(ligne['temperature_c'], 1))

    refus = [v for v in verdicts if v.get('conforme') is False]
    # Critique lot22 (F1) — un refus qu'une ligne de contrôle PORTE déjà (courant
    # d'entrée, tension par grand froid, par forte chaleur) n'est pas compté une
    # seconde fois ici : la carte passe en information et renvoie à cette ligne.
    detailles = [v for v in refus if v['code'] in LIGNE_DU_VERDICT]
    propres = [v for v in refus if v['code'] not in LIGNE_DU_VERDICT]
    noms = list(dict.fromkeys(LIGNE_DU_VERDICT[v['code']] for v in detailles))
    renvoi = ' et '.join('« %s »' % nom for nom in noms)
    # Rejeu du 21/12 (ACAL2145 bis) — un refus BLOQUANT porté par une ligne de détail (tension par grand
    # froid, courant d'entrée) rend le couple incompatible aussi : une seule source du verdict, celle qui
    # refuse le devis ; jamais « Compatible sous réserve » parce que le seul refus propre est une alerte.
    # Lot 70 (R5, B1) — même quand AUCUN refus propre n'existe : le prédicat est celui de la garde du devis
    # (``refus_du_couple_sur_la_pose`` : tout refus bloquant de ces verdicts), jamais « Voir … » en information.
    bloquants = [v for v in propres if v.get('bloquant')] + [v for v in detailles if v.get('bloquant')]
    if propres or bloquants:
        retenus = bloquants or propres
        raisons = ['Pose relue : ' + ' ; '.join(phrase(v) for v in retenus)]
        if renvoi:
            raisons.append('voir aussi %s' % renvoi)
        return {'statut': 'incompatible' if bloquants else 'reserve',
                'raisons': raisons}
    if detailles:
        return {'statut': 'voir_ligne', 'valeur': 'Voir %s' % renvoi,
                'raisons': ['Pose relue : %s — %s %s' % (
                    ' ; '.join(phrase(v) for v in detailles),
                    'ce point est compté sur la ligne' if len(noms) == 1
                    else 'ces points sont comptés sur les lignes', renvoi)]}
    libelles = dict(CHAMPS_ONDULEUR)
    manquants = [libelles[_CHAMP_DU_VERDICT_DE_CHAINE[v['code']]] for v in verdicts
                 if v.get('conforme') is None and v.get('source') is None]
    if manquants:
        return {'statut': 'fiche_incomplete', 'raisons': [
            'Fiche de l’onduleur incomplète : %s — la pose ne peut pas être '
            'jugée sans cette limite' % ', '.join(manquants)]}
    return {'statut': 'compatible', 'raisons': []}


#: Le geste de chaque état de la carte (``fiche_incomplete`` : la fiche à compléter).
_GESTE_COMPATIBILITE = {'incompatible': 'Revoir le choix du matériel',
                        'reserve': 'Revoir le choix du matériel',
                        'refus_au_devis': 'Revoir le choix du matériel',
                        'fiche_incomplete': 'Compléter la fiche de l’onduleur'}

#: Critique lot22 (F2) — la pose ne refuse pas le couple d'elle-même : c'est là
#: seulement que la carte pourrait dire « Compatible » quand le devis le refusera.
_POSE_SANS_REFUS_PROPRE = ('compatible', 'fiche_incomplete', 'voir_ligne')

GESTE_REFUS_AU_DEVIS = ('choisir un autre module ou remplacer l’onduleur dans le '
                        'devis, puis resynchroniser')


def _avec_refus_au_devis(pose, raison):
    """Critique lot22 (F2) — la carte ne dit JAMAIS « Compatible » quand la
    génération du devis refusera ce couple (``SyncLayoutError`` de
    ``composition._refuser_couple_panneau_onduleur_impossible``, servi par
    ventes en ``refus_au_devis``) : elle dit les deux faits. Une pose déjà
    renvoyée à une ligne de détail reste une information (le point y est déjà
    compté) ; elle ajoute seulement ce que le devis dira."""
    devis = 'le devis refusera ce couple panneau / onduleur : %s' % raison
    if pose['statut'] == 'voir_ligne':
        return {**pose, 'raisons': [*pose['raisons'], 'et ' + devis]}
    constat = (pose['raisons'][0] if pose['statut'] == 'fiche_incomplete'
               else 'La pose relue respecte les limites de l’onduleur')
    return {'statut': 'refus_au_devis', 'raisons': [
        '%s, mais %s. Pour le régler : %s' % (constat, devis, GESTE_REFUS_AU_DEVIS)]}


def controle_compatibilite(calepinage):
    """ACAL906 — ``compatibilite_equipements`` : le pire des deux verdicts.

    Rejeu R59 — panneau ↔ onduleur : la POSE réelle quand elle existe
    (:func:`_compatibilite_de_la_pose`), sinon le verdict de ventes ;
    batterie ↔ onduleur : toujours le verdict de ventes."""
    from apps.ventes.selectors import compatibilite_du_materiel

    from .electrique import entree_stockee, resoudre_materiel
    from .equipements import equipements_du_calepinage

    if _pompage(calepinage):
        return []  # lot 11 — pas d'onduleur : rien à apparier avec le panneau
    libelle = 'Compatibilité du matériel'
    company = getattr(calepinage, 'company', None)
    entree = entree_stockee(calepinage)
    # H3 — le matériel que le verdict électrique vient de résoudre (même
    # entrée stockée, même devis lié) quand cette lecture l'a déjà calculé.
    memoire = _LECTURE.get() or {}
    rapport = memoire.get((getattr(calepinage, 'pk', None), 'publication'))
    materiel = (rapport[2] if rapport and rapport[2] is not None else
                resoudre_materiel(company, entree, calepinage=calepinage))
    produits = materiel['produits']
    if not (produits.get('module') and produits.get('onduleur')):
        return _controle('compatibilite_equipements', libelle, 'info',
                         'Non vérifiable : matériel non désigné',
                         cause=' ; '.join(materiel['absents']),
                         geste='Choisir le module et l’onduleur',
                         cible=CIBLE_MATERIEL)
    batterie = (entree.get('batterie') or {}).get('produit')
    if batterie in (None, '') and getattr(calepinage, 'devis_id', None):
        batterie = ((equipements_du_calepinage(calepinage) or {})
                    .get('batterie') or {}).get('produit')
    pose = _compatibilite_de_la_pose(calepinage)
    devis_id = getattr(calepinage, 'devis_id', None)
    # F2 — le devis lié juge le couple : demandé seulement quand la pose ne le
    # refuse pas elle-même (sinon la carte est déjà à régler).
    au_devis = ({'devis_id': devis_id} if devis_id and pose is not None
                and pose['statut'] in _POSE_SANS_REFUS_PROPRE else {})
    servis = compatibilite_du_materiel(
        produits['module'], produits['onduleur'], company, batterie, **au_devis)
    panneau = pose or servis['panneau_onduleur']
    if au_devis and servis.get('refus_au_devis'):
        panneau = _avec_refus_au_devis(panneau, servis['refus_au_devis'])
    lignes = [v for v in (panneau, servis['batterie_onduleur']) if v]
    rang = max(_COMPATIBILITE[v['statut']][0] for v in lignes)
    pires = [v for v in lignes if _COMPATIBILITE[v['statut']][0] == rang]
    statut = pires[0]['statut']
    _, etat, valeur = _COMPATIBILITE[statut]
    valeur = pires[0].get('valeur') or valeur
    return _controle(
        'compatibilite_equipements', libelle, etat, valeur,
        cause=' ; '.join(r for v in pires for r in v['raisons']),
        geste=_GESTE_COMPATIBILITE.get(statut, ''),
        cible=CIBLE_MATERIEL)


# ── ACAL860 — l'agrégat : tous les contrôles, rangés rouge, orange, info, vert.
CIBLE_PENTE = {'etape': 'toit', 'onglet': 'pente', 'champ': ''}
#: L'ordre d'affichage : le plus grave en tête (rangement, pas un seuil).
ORDRE_DES_ETATS = ('bloquant', 'a_regler', 'info', 'ok')


def controle_pentes_confirmees(calepinage):
    """ACAL860 — ``pentes_confirmees`` : les messages d'ACAL426, LUS."""
    from .hypotheses_toit import avertissements_hypotheses

    libelle = 'Pentes et faces confirmées'
    messages = avertissements_hypotheses(
        getattr(calepinage, 'roof_layout', None))
    # P99-10 — un champ au sol de pompage n'a ni pente ni face de toit à confirmer : pas de « Confirmées » à vide.
    if not messages and _pompage(calepinage) and not _porte_un_toit(calepinage):
        return []
    if not messages:
        return _controle('pentes_confirmees', libelle, 'ok', 'Confirmées',
                         cible=CIBLE_PENTE)
    return _controle('pentes_confirmees', libelle, 'a_regler',
                     '%d hypothèse%s à confirmer' % (len(messages), 's' if len(messages) > 1 else ''),
                     cause=' '.join(messages), geste='Confirmer la pente',
                     cible=CIBLE_PENTE)


def _porte_un_toit(calepinage):
    """P99-10 — vrai quand la conception porte au moins un pan de toit (``mesures_du_document``)."""
    from .mesures import mesures_du_document

    mesures = mesures_du_document(getattr(calepinage, 'roof_layout', None))
    return any(pan.get('kind') == 'toit' for pan in mesures.get('pans') or ())


def agreger(calepinage, producteurs, *, etape=None):
    """ACAL860 — la réponse de ``GET pret-a-envoyer/`` (lecture seule).

    ``producteurs`` : les fonctions de contrôle de ce module (la table vit
    dans ``views/pret_a_envoyer.py``) ; chacune rend un contrôle ou une liste.
    Tri STABLE : à état égal, l'ordre des producteurs est gardé.
    H3 — une mémoire de lecture (``_LECTURE``) vit le temps de cet appel ;
    ``etape`` (le filtre ``?etape=`` de la vue, ``None`` = tous) est rendu."""
    controles = []
    jeton = _LECTURE.set({})
    try:
        for producteur in producteurs:
            rendu = producteur(calepinage)
            controles.extend(rendu if isinstance(rendu, list) else [rendu])
    finally:
        _LECTURE.reset(jeton)
    controles.sort(key=lambda c: ORDRE_DES_ETATS.index(c['etat']))
    bloquants = sum(c['etat'] == 'bloquant' for c in controles)
    a_regler = sum(c['etat'] == 'a_regler' for c in controles)
    return {'calepinage': calepinage.pk, 'etape': etape,
            'pret': not (bloquants or a_regler),
            'nombre_bloquants': bloquants, 'nombre_a_regler': a_regler,
            'controles': controles}


#: H3 / ACAL1937 — les producteurs de l'étape Électrique (``?etape=electrique``) : la vue les lit ICI.
PRODUCTEURS_ELECTRIQUE = (controles_electriques, controle_compatibilite)


def points_a_regler(calepinage, lecture):
    """ACAL934 / ACAL1937 — LE nombre de points du dossier électrique, le seul servi.

    « À compléter » : le compte du rail de l'étape Électrique (``nombre_a_regler`` +
    ``nombre_bloquants``), celui du rail, de la pastille et du titre du Verdict ; sinon (ou
    rail muet) les ``points`` de ``lecture`` (``etat_dossier_electrique``). Lu par la racine et
    le bloc ``publication`` de ``evaluer-electrique``, le résumé de l'assistant et le devis."""
    points = (lecture or {}).get('points')
    if not lecture or lecture.get('etat') != 'a_completer':
        return points
    lu = agreger(calepinage, PRODUCTEURS_ELECTRIQUE, etape='electrique')
    return (lu['nombre_a_regler'] + lu['nombre_bloquants']) or points
