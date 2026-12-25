"""ACAL104 + ACAL1915 — l'écart entre la production du DEVIS lié et le P50 de
la simulation de la pose, ou la phrase qui dit pourquoi il manque.

Extrait de ``services/electrique.py`` (ACAL1915 : le module dépasse 2 000
lignes). LECTURE PURE : la figure du devis est LUE par
``apps.ventes.selectors_calepinage.conception_retenue_du_devis`` (la même que
l'étape Résultats cite, lot 57) — jamais un rendu du
devis (boucle devis → ombrage servi → ce résultat ; profil créé, ACON87) —, et
le devis ne lit jamais le P50 (D-ACAL-6).
"""
from __future__ import annotations

#: ACAL104 + ACAL1755 (D-ACAL-86, D-ACAL-96) — la mention publiée avec l'écart
#: (contrat ``calepinage_resultat.json``, ``exemple_ecart_devis``), mot pour mot.
MENTION_ECART_DEVIS = ("Deux chiffres : celui du devis déjà remis au client et celui de la "
                       "simulation de la pose, le plus réaliste. Le devis envoyé n'est pas "
                       "modifié : une révision est proposée.")

#: ACAL2092 — la mention quand le devis lié n'est PAS encore reçu par le client (brouillon, etc.) :
#: ni « déjà remis au client », ni « révision proposée » (rien n'a été envoyé à réviser).
MENTION_ECART_DEVIS_BROUILLON = ("Deux chiffres : celui du devis, encore en brouillon (pas encore "
                                 "remis au client), et celui de la simulation de la pose, le plus "
                                 "réaliste.")

#: ACAL1915 — la garde en cause quand un devis est LIÉ et qu'aucun écart n'est
#: servi, dans l'ordre où elles sont évaluées (contrat ``acal1915_motifs``).
_PREFIXE = 'Écart au devis non calculé : '
MOTIFS_ECART_DEVIS = {
    'simulation': _PREFIXE + "la pose n'a pas de simulation à jour. Lancez la simulation.",
    'devis_introuvable': _PREFIXE + 'le devis lié est introuvable dans votre société.',
    'a_resynchroniser': _PREFIXE + 'devis à resynchroniser, il décrit une autre conception que cette pose.',
    'production_recalculee_au_rendu': _PREFIXE + (
        'ce devis imprime une production recalculée à son rendu (règles corrigées, ou chiffrage '
        "C&I ou agricole) ; l'atelier ne la lit pas sans rendre le devis."),
    'sans_production': _PREFIXE + 'le devis ne porte aucune production annuelle.',
    # Lot 67 (L66R-G2-01) — pertes de la société non renseignées : le P50 n'est qu'une borne haute, jamais
    # « le plus réaliste » ; deux chiffres sortent, le dossier dit lequel est retenu et pourquoi.
    'simulation_incomplete': _PREFIXE + (
        "la simulation de la pose est incomplète (pertes de la société non renseignées), sa production n'est "
        "qu'une borne haute. La production du devis est retenue."),
}


def _ecart_devis_et_motif(calepinage, p50, complete=True):
    """``(ecart_devis, ecart_devis_motif)``.

    ``ecart_devis`` = ``{devis, reference, production_devis_kwh,
    p50_calepinage_kwh, ecart_pct, recu, mention}`` ou ``None`` ; ``ecart_pct`` =
    (P50 − devis) / devis, au dixième. ``ecart_devis_motif`` = ``''`` sans
    devis lié ou quand l'écart est servi ; sinon la phrase de la PREMIÈRE
    garde en cause : pas de P50 servi (jamais simulé, ou périmé), devis absent
    ou d'une autre société, conception différente (ACON27), figure que le PDF
    n'imprime pas (ACAL1274), aucune production au devis."""
    devis_id = getattr(calepinage, 'devis_id', None)
    if not devis_id:
        return None, ''
    if not isinstance(p50, (int, float)) or isinstance(p50, bool):
        return None, MOTIFS_ECART_DEVIS['simulation']
    from apps.ventes.selectors import get_devis_by_pk
    from apps.ventes.selectors_calepinage import (
        STATUTS_DEVIS_RECU, _conception_a_jour, figure_stockee_imprimee,
    )

    from .devis_retenu import conception_du_devis_lie

    devis = get_devis_by_pk(devis_id)
    if devis is None or devis.company_id != getattr(calepinage, 'company_id', None):
        return None, MOTIFS_ECART_DEVIS['devis_introuvable']
    if _conception_a_jour(devis, calepinage) is False:  # ACON27
        return None, MOTIFS_ECART_DEVIS['a_resynchroniser']
    # Lot 57 (rejeu 24) — LA production que l'étape Résultats cite pour ce devis (« Devis … envoyé le … :
    # N kWh par an ») : ``conception_retenue_du_devis`` (étude horaire rangée, à défaut la figure recalée,
    # ACAL101), lue une fois par instance. Un ancien devis qui ne la range que dans son étude a son écart.
    conception = conception_du_devis_lie(calepinage) or {}
    production = conception.get('production_annuelle_kwh')
    # Lot 59 (rejeu 24) — la garde ACAL1274 vise la figure RECALÉE ; l'étude horaire rangée est celle que
    # le PDF relit (``pricing._lire_etude_horaire``) et que l'écran cite : l'écart est servi.
    if (not str(conception.get('production_origine') or '').startswith('etude_horaire')
            and not figure_stockee_imprimee(devis)):  # ACAL1274
        return None, MOTIFS_ECART_DEVIS['production_recalculee_au_rendu']
    if production is None or production <= 0:
        return None, MOTIFS_ECART_DEVIS['sans_production']
    recu = getattr(devis, 'statut', None) in STATUTS_DEVIS_RECU  # ACAL2092 : envoyé ou accepté
    if complete is False and getattr(devis, 'statut', None) != 'brouillon':
        # Lot 67 : la borne haute n'est jamais comparée comme « le plus réaliste ». ACAL2147 (D-ACAL-310) :
        # seul un devis sorti du brouillon (base RANGÉE, rendu figé) garde encore sa production ; un
        # brouillon reprend celle du rapport d'étude (``ventes/horaire/productible_pose.base_depuis_servi``)
        # et son écart est servi : il s'annule quand le brouillon est rendu à nouveau.
        return None, MOTIFS_ECART_DEVIS['simulation_incomplete']
    production, p50 = float(production), float(p50)
    ecart_pct = round((p50 - production) / production * 100.0, 1) + 0.0  # + 0.0 : jamais « -0,0 »
    return {
        'devis': devis.pk,
        'reference': devis.reference or '',
        'production_devis_kwh': production,
        'p50_calepinage_kwh': p50,
        'ecart_pct': ecart_pct,
        'recu': recu,
        # Lot 69 — un écart qui s'affiche « 0,0 % » n'est pas un écart : aucune mention « deux chiffres… ».
        'mention': ('' if ecart_pct == 0 else
                    MENTION_ECART_DEVIS if recu else MENTION_ECART_DEVIS_BROUILLON),
    }, ''


def cles_ecart_devis(calepinage, p50, complete=True, blocs=None):
    """Les clés racine du résultat servi (``GET resultat/``) : l'écart, son motif, et la
    référence du devis LIÉ (``devis_lie_reference``, ``''`` sans devis lié) : servie même sans
    conception complète, où ``conception.devis_lie`` n'existe pas, pour que l'écran nomme le devis.
    ``blocs`` (les blocs de simulation servis) : la batterie du devis que ces taux ne comptent pas, clé
    ABSENTE quand il n'y a rien à dire (réponse et empreinte des documents inchangées)."""
    from .equipements import devis_lie_et_pose

    ecart, motif = _ecart_devis_et_motif(calepinage, p50, complete)
    lie = devis_lie_et_pose(calepinage)
    non_simulee = _batterie_du_devis_non_simulee(calepinage, blocs)
    autre_conso = _consommation_autre_que_le_devis(calepinage, blocs)
    return {'ecart_devis': ecart, 'ecart_devis_motif': motif,
            'devis_lie_reference': (lie or {}).get('reference') or '',
            **({'batterie_du_devis_non_simulee': non_simulee} if non_simulee else {}),
            **({'consommation_autre_que_le_devis': autre_conso} if autre_conso else {})}


#: P94-02 (D-ACAL-311) — le devis lié vend une batterie que la simulation de la pose n'a pas comptée : la
#: ``phrase`` accompagne les taux partout où ils se lisent (le client compris), le ``geste`` reste à l'atelier.
PHRASE_SANS_LA_BATTERIE_DU_DEVIS = (
    "Simulation faite sans la batterie du devis%s : la couverture et l'autoconsommation ne la comptent pas.")


def _batterie_du_devis_non_simulee(calepinage, blocs):
    """``{reference, phrase, geste}`` quand les taux SERVIS (``blocs``) sont calculés sans batterie alors que
    le devis lié en porte une ligne ; sinon ``None``. Lecture pure, sans aucun prix : le devis, brouillon ou
    envoyé, n'est pas modifié. Le devis n'est lu que si des taux sans batterie sont servis."""
    if not isinstance(blocs, dict) or not getattr(calepinage, 'devis_id', None):
        return None
    taux = (blocs.get('autoconsommation') or {}).get('taux_couverture')
    if not isinstance(taux, (int, float)) or isinstance(taux, bool) or (blocs.get('batterie') or {}).get('groupes'):
        return None
    from .batterie_du_devis import geste_pour_la_compter
    from .batterie_du_dossier import devis_et_lignes

    devis, lignes = devis_et_lignes(calepinage)
    if not any(ligne['element'] == 'batterie' for ligne in lignes):
        return None
    reference = devis.reference or ''
    return {'reference': reference,
            'phrase': PHRASE_SANS_LA_BATTERIE_DU_DEVIS % (' ' + reference if reference else ''),
            'geste': geste_pour_la_compter(blocs.get('batterie'), calepinage)}


#: R104-12 — la simulation et l'étude du devis n'ont pas lu la même consommation : les deux valeurs, et leur origine.
PHRASE_CONSOMMATIONS = (
    "Consommation comptée par an : %s kWh au calepinage%s, d'après « %s » ; %s kWh au devis%s, d'après « %s ». "
    "La part de la consommation couverte n'est pas calculée sur la même base.")
PHRASE_APPAREILS_AJOUTES = ' (dont %s kWh d’appareils ajoutés)'

#: En dessous, le même chiffre : arrondis des douze mois, année bissextile du fichier météo (0,3 %).
ECART_CONSO_PCT = 1.0
ECART_CONSO_KWH = 12.0


def _source_de_la_consommation(calepinage, blocs):
    """D'où vient la consommation SIMULÉE, en mots : la conception du lead (posée par le serveur sans saisie), le champ
    de la fiche du lead, sinon l'origine de la courbe telle que le rapport d'étude l'écrit."""
    from .consommation import _lire_lead, champ_facture_du_lead
    from .etapes.autoconsommation import CLE_CONSO_SIMULEE
    from .rapport.consommation import _origine

    if (blocs.get('autoconsommation') or {}).get(CLE_CONSO_SIMULEE):
        return 'conception du lead'
    bloc = blocs['consommation']
    lead_id = getattr(calepinage, 'lead_id', None)
    if bloc.get('courbe_origine') == 'facture_lead' and lead_id:
        lead = _lire_lead(calepinage.company, lead_id)
        if lead is not None:
            return champ_facture_du_lead(lead, calepinage.company)
    return _origine(bloc, 'fr')


def _consommation_autre_que_le_devis(calepinage, blocs):
    """R104-12 — ``{reference, calepinage_kwh, devis_kwh, phrase}`` quand la consommation annuelle SERVIE n'est pas
    celle que l'étude rangée du devis lié a lue ; sinon ``None``. Lecture pure : celle du devis ne change pas."""
    if not isinstance(blocs, dict) or not getattr(calepinage, 'devis_id', None):
        return None
    bloc = blocs.get('consommation') or {}
    simulee = bloc.get('total_kwh')
    if not isinstance(simulee, (int, float)) or isinstance(simulee, bool) or not bloc.get('courbe_origine'):
        return None
    from apps.ventes.selectors_conception import consommation_du_devis

    from .batterie_du_dossier import devis_et_lignes
    from .periode_meteo import periode_partielle
    from .rapport import energie_kwh_fr

    devis, _lignes = devis_et_lignes(calepinage)
    lue = consommation_du_devis(devis) if devis is not None else None
    if lue is None or periode_partielle(blocs):  # sept mois de météo ne font pas une année de consommation
        return None
    du_devis, champ = lue
    if abs(simulee - du_devis) <= max(ECART_CONSO_KWH, du_devis * ECART_CONSO_PCT / 100.0):
        return None
    ajoutes, reference = bloc.get('total_charges_kwh') or 0, devis.reference or ''
    return {'reference': reference, 'calepinage_kwh': float(simulee), 'devis_kwh': du_devis,
            'phrase': PHRASE_CONSOMMATIONS % (
                energie_kwh_fr(simulee), PHRASE_APPAREILS_AJOUTES % energie_kwh_fr(ajoutes) if ajoutes > 0 else '',
                _source_de_la_consommation(calepinage, blocs),
                energie_kwh_fr(du_devis), ' ' + reference if reference else '', champ)}


def _ecart_devis(calepinage, p50):
    """ACAL104 (C-ACAL-101) — l'écart seul, ou ``None`` (voir
    :func:`_ecart_devis_et_motif`)."""
    return _ecart_devis_et_motif(calepinage, p50)[0]


#: R104-11 — la même batterie dite SANS condition sur la consommation, et pour le devis du lead non lié. Une option
#: que le devis n'a pas retenue se dit « propose », jamais « comporte ».
PHRASE_DEVIS_AVEC_BATTERIE = 'Le devis%s comporte une batterie : ces résultats sont calculés sans batterie.'
PHRASE_DEVIS_OPTION_BATTERIE = (
    'Le devis%s propose une option avec batterie : ces résultats sont calculés sans batterie.')


def _devis_du_dossier(calepinage):
    """``(devis, lignes, conception retenue, lié)`` : le devis lié, sinon — sans devis lié — le dernier devis reçu
    du lead (``devis_retenu._devis_recu_du_calepinage``) ; ``(None, [], {}, False)`` sans devis de la société."""
    from .batterie_du_dossier import devis_et_lignes
    from .devis_retenu import _devis_recu_du_calepinage, conception_du_devis_lie

    if getattr(calepinage, 'devis_id', None):
        devis, lignes = devis_et_lignes(calepinage)
        return devis, lignes, (conception_du_devis_lie(calepinage) if lignes else None) or {}, True
    retenue = _devis_recu_du_calepinage(calepinage)
    if not retenue:
        return None, [], {}, False
    from apps.ventes.selectors_calepinage import devis_lu_par_pk

    from .arbitrage_devis import _lignes_du_devis

    devis = devis_lu_par_pk(retenue['devis'])
    if devis is None or devis.company_id != getattr(calepinage, 'company_id', None):
        return None, [], {}, False
    return devis, _lignes_du_devis(devis), retenue, False


def _batterie_retenue(lignes, conception):
    """Vrai : l'option retenue du devis (ou sa seule option) porte la batterie. L'option « sans » d'un devis à deux
    options n'en a jamais, même quand la ligne est commune (scénario « Les deux », ``domain.lignes``)."""
    option = conception.get('option')
    if conception.get('deux_options') and option == 'sans':
        return False
    return any((ligne.get('variante') or option) == option for ligne in lignes)


def avec_batterie_du_devis(servi, calepinage):
    """R104-11 — ``servi`` (``GET resultat/``) avec ``batterie_du_devis`` ``{reference, lie, phrase, geste}`` quand une
    simulation SANS batterie est servie alors que le devis du dossier en vend une ; ``servi`` inchangé sinon. Posée par
    la vue seule : dans ``resultat_calepinage`` elle changerait l'empreinte des documents remis. Lecture pure."""
    if not servi.get('simule') or (servi.get('batterie') or {}).get('groupes'):
        return servi
    devis, lignes, conception, lie = _devis_du_dossier(calepinage)
    batteries = [ligne for ligne in lignes if ligne['element'] == 'batterie']
    if not batteries:
        return servi
    from .batterie_du_devis import geste_pour_la_compter

    phrase = (PHRASE_DEVIS_AVEC_BATTERIE if _batterie_retenue(batteries, conception)
              else PHRASE_DEVIS_OPTION_BATTERIE)
    reference = devis.reference or ''
    return dict(servi, batterie_du_devis={
        'reference': reference, 'lie': lie, 'phrase': phrase % (' ' + reference if reference else ''),
        'geste': geste_pour_la_compter(servi.get('batterie'), calepinage)})


def pompe_du_devis(calepinage):
    """D-ACAL-322 — la pompe que vend le devis du calepinage : ``{produit, designation,
    pompe_kw}`` ou ``None``. Le devis LIÉ d'abord, et lui seul quand il existe (jamais la
    pompe d'un autre devis du lead sous sa référence) ; sans devis lié, le devis agricole
    courant du lead, la lecture de l'atelier (``views.chiffrage_contexte``). Bornée société,
    aucun prix. Même cliquet."""
    from apps.ventes.selectors_calepinage import cible_du_devis_agricole_du_lead as cible
    from apps.ventes.selectors_pompage import pompe_du_devis_lie

    if getattr(calepinage, 'devis_id', None):
        return pompe_du_devis_lie(calepinage.devis_id, getattr(calepinage, 'company', None))
    lu = cible(getattr(calepinage, 'lead_id', None), getattr(calepinage, 'company', None))
    return (lu or {}).get('pompe')


def autre_pompe_au_devis(calepinage, resultat):
    """La désignation de la pompe du devis quand le dernier dimensionnement rangé
    (``pompage_dernier``) est calculé avec une AUTRE, sinon ``''``. Rien n'est lu
    sans pompe dimensionnée."""
    dernier = (resultat if isinstance(resultat, dict) else {}).get('pompage_dernier')
    calculee = (dernier if isinstance(dernier, dict) else {}).get('pompe') or {}
    if not calculee.get('produit'):
        return ''
    vendue = pompe_du_devis(calepinage)
    if not vendue or vendue['produit'] == calculee['produit']:
        return ''
    return str(vendue['designation'] or '')


def suivre_le_calepinage(devis, elements):
    """P98-03 — la prochaine mise à jour pose l'article désigné au calepinage
    (``apps.ventes.services.suivre_le_calepinage``), passé par ce module déjà importateur de ventes
    (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.services import suivre_le_calepinage as suivre

    return suivre(devis, elements)


def refus_choix_article(articles):
    """P98-03 — le refus « le devis et le calepinage ne portent pas le même article »
    (``apps.ventes.services.refus_choix_article``). Même cliquet."""
    from apps.ventes.services import refus_choix_article as refus

    return refus(articles)


def ligne_comparee_au_calepinage(devis, element, produit_id, nom):
    """Lot 69 — l'identifiant de LA ligne du devis comparée à l'article désigné par le calepinage
    (``apps.ventes.services.ligne_comparee_au_calepinage``). Même cliquet."""
    from apps.ventes.services import ligne_comparee_au_calepinage as ligne

    return ligne(devis, element, produit_id, nom)


def onduleur_du_devis_sur_la_pose(devis, calepinage):
    """R104 — la phrase sur l'onduleur du devis trop petit pour la pose
    (``apps.ventes.selectors_conception.onduleur_du_devis_sur_la_pose``). Même cliquet."""
    from apps.ventes.selectors_conception import onduleur_du_devis_sur_la_pose as juger

    return juger(devis, calepinage)
