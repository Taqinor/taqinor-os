"""ACAL992 / ADEV153 — LA porte unique de chiffrage d'une conception (calepinage).

Forme : ``contract_samples/chiffrage_conception.json`` (ACAL991). AUCUN calcul :
le chiffrage est une LECTURE de la conception rangée du lead
(``ConceptionLead``, ``services.conception_ou_calcul`` : la version courante, ou
UNE relance mise en file quand il n'y en a pas) — ni ``calculer_etude_horaire``,
ni ``etudier_ci``, ni rendu du devis (D-ACAL-97 : un seul moteur, ses valeurs
gardées et lues partout). Agricole : non servi (le chiffrage se lit au devis).
Lecture seule ; ne lève jamais (``etat: 'indisponible'`` et son motif).
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

UNITES = {'kwc': 'kWc', 'production_annuelle_kwh': 'kWh/an',
          'economie_annee1_mad': 'MAD', 'autoconsommation_pct': '%', 'couverture_pct': '%'}
MOTIF_FACTURE = 'renseignez la facture'  # D-ACAL-40
MOTIF_AGRICOLE = 'le chiffrage agricole se lit au devis'
MOTIF_SANS_LEAD = 'aucun lead lié : le chiffrage du devis ne peut pas être calculé'
MOTIF_ECHEC = 'chiffrage indisponible : calcul du devis en échec'
MOTIF_EN_COURS = 'premier calcul de la conception en cours'
#: ACAL1314 — aucune version rangée et la mise en file a échoué : rien ne calcule (jamais « en cours »).
MOTIF_NON_LANCE = 'le calcul de la conception n’a pas pu être lancé ; rouvrez l’écran dans un instant'
SOURCE_POSE, SOURCE_VILLE, SOURCE_CONCEPTION = 'calepinage_enregistre', 'standard_ville', 'conception'
#: ADEV155 (niveau 15) — la production du toit supposé : la conception rangée d'un lead sans
#: toit tracé reste servie tant que l'empreinte ne bouge pas, calepinage ouvert sans pose compris.
SOURCE_PLAN_PAR_DEFAUT = 'plan_par_defaut'
#: La source de la production d'une conception (``valeurs.production_annuelle.source``) → celle du chiffrage.
SOURCES_PRODUCTION = {'pose': SOURCE_POSE, 'plan_par_defaut': SOURCE_PLAN_PAR_DEFAUT}
#: Les entrées de la conception qui disent qu'une consommation est CONNUE (D-ACAL-40).
ENTREES_FACTURE = ('facture_hiver', 'facture_ete', 'conso_mensuelle_kwh', 'bill_kwh', 'releve_conso')


def _bloc(marche, regles, valeurs, *, motif=MOTIF_FACTURE, etat='omis', option=None, motifs_propres=None):
    """Le contrat : ``valeurs`` = ``{grandeur: (valeur, source)}`` ; une
    grandeur absente prend ``etat`` et son motif (``motifs_propres[grandeur]`` d'abord)
    dans ``omissions``."""
    sortie, omissions = {'marche': marche, 'regles_calcul': regles}, []
    for cle, unite in UNITES.items():
        valeur, source = valeurs.get(cle, (None, None))
        servi = valeur is not None
        sortie[cle] = {'valeur': valeur, 'unite': unite,
                       'source': source if servi else None, 'etat': 'servi' if servi else etat}
        if not servi:
            omissions.append({'grandeur': cle, 'motif': (motifs_propres or {}).get(cle, motif)})
    economie = sortie['economie_annee1_mad']
    economie['option'] = option if economie['valeur'] is not None else None
    sortie['omissions'] = omissions
    sortie['plan_conception'] = None  # P08-1 — posé seulement quand la production est celle de la ville
    sortie['recalcul_en_cours'] = False  # lot 58 — vrai seulement quand une file recalcule (``chiffrer_conception``)
    return sortie


def _recalcul_en_cours(company, lead_id, conception):
    """Lot 58 (rejeu 25) — une file recalcule-t-elle VRAIMENT la conception servie ? ``perimee`` seul ne le dit pas :
    ``selectors_conception._perimee`` rend vrai même quand ``mettre_en_file`` a échoué (``'echec'``). Vrai seulement si
    la version est périmée ET que le marqueur de relance du même porteur est posé (en file ou en cours)."""
    if not conception.get('perimee'):
        return False
    from apps.ventes.conception.receivers import relance_en_file
    return relance_en_file(company.pk, lead_id=lead_id)


def _pct(fraction):
    return round(float(fraction) * 100, 1) if fraction is not None else None


def _valeur(table, cle):
    return (table.get(cle) or {}).get('valeur')


def _depuis_conception(conception, marche_du_lead):
    """Le bloc d'une conception rangée : ``valeurs[option retenue]`` lues telles quelles."""
    marche, regles = conception.get('marche') or marche_du_lead, conception.get('niveau_regles')
    if marche == 'agricole':
        return _bloc(marche, regles, {}, motif=MOTIF_AGRICOLE, etat='non_servi')
    if conception.get('etat') != 'complet':
        motif = (conception.get('refus') or {}).get('message') or MOTIF_ECHEC
        return _bloc(marche, regles, {}, motif=motif, etat='indisponible')
    option = conception.get('option_retenue') or 'sans'
    table = (conception.get('valeurs') or {}).get(option) or {}
    source = SOURCES_PRODUCTION.get((table.get('production_annuelle') or {}).get('source'), SOURCE_VILLE)
    valeurs = {'kwc': (_valeur(table, 'puissance_kwc'), SOURCE_CONCEPTION),
               'production_annuelle_kwh': (_valeur(table, 'production_annuelle'), source)}
    if any(cle in (conception.get('entrees_utilisees') or {}) for cle in ENTREES_FACTURE):  # D-ACAL-40
        valeurs['economie_annee1_mad'] = (_valeur(table, 'economies_annuelles'), SOURCE_CONCEPTION)
        valeurs['autoconsommation_pct'] = (_pct(_valeur(table, 'autoconsommation')), SOURCE_CONCEPTION)
        # ACAL2022/2023 — ``couverture`` = l'énergie AUTOCONSOMMÉE ÷ la CONSOMMATION de l'option retenue
        # (``couverture_sans`` / ``couverture_avec`` de l'étude horaire, ``valeurs._bilan`` ; en C&I
        # ``taux_couverture`` du bilan), de la conception du lead. Ce n'est ni la production ÷ la consommation, ni
        # ``autoconsommation`` (autoconsommé ÷ PRODUCTION, la ligne du dessus). Elle diffère de la couverture du
        # calepinage : ``cible_couverture.couverture_a_la_taille`` (même quotient, à une taille de pose ramenée au
        # prorata des kWc) et le ``taux_couverture`` de la pose simulée, sans batterie, sont d'autres grandeurs.
        # Lot 69 (D-ACAL-310) — atelier et vue client lisent d'abord le ``taux_couverture`` de la simulation à jour ;
        # celle-ci seulement sans simulation à jour ni périmée, et pour une option sans batterie (avec batterie :
        # « — » et « simulation à lancer ») — ``vueClient.helpers.js::partDeLaConsommation``.
        valeurs['couverture_pct'] = (_pct(_valeur(table, 'couverture')), SOURCE_CONCEPTION)
    bloc = _bloc(marche, regles, valeurs, option='avec_batterie' if option == 'avec' else 'sans_batterie')
    if marche == 'residentiel' and source == SOURCE_VILLE:
        bloc['plan_conception'] = _plan_de_la_ville(conception)
    return bloc


def _plan_de_la_ville(conception):
    """P08-1 — le plan de la production « ville » résidentielle : l'inclinaison RANGÉE dans l'étude horaire, plein sud
    (``PVGIS_ASPECT_DEG`` = 0, soit 180° à la boussole). Lecture seule ; ``None`` sans inclinaison rangée."""
    from apps.parametres.pvgis_profils import PVGIS_ASPECT_DEG
    bloc = (conception.get('blocs') or {}).get('etude_horaire') or {}
    inclinaison = bloc.get('inclinaison_deg')
    if inclinaison is None:
        return None
    return {'inclinaison_deg': inclinaison, 'azimut_deg': 180 + PVGIS_ASPECT_DEG}


def chiffrer_conception(*, calepinage, company):
    """Le bloc ``chiffrage`` d'un calepinage (forme ``chiffrage_conception.json``)."""
    from apps.ventes.domain.creation import mode_installation_declare
    from apps.ventes.domain.regles_calcul import REGLES_COURANTES

    marche, regles = None, REGLES_COURANTES
    try:
        from apps.crm.selectors import get_company_lead
        lead = get_company_lead(company, calepinage.lead_id) if calepinage.lead_id else None
        marche = mode_installation_declare(lead, defaut='residentiel')
        if lead is None:
            return _bloc(marche, regles, {}, motif=MOTIF_SANS_LEAD, etat='non_servi')
        from apps.ventes.conception.service import conception_ou_calcul
        conception, en_cours = conception_ou_calcul(company, calepinage.lead_id)
        if conception is None:  # jamais un zéro : première conception en file, ou l'échec dit en clair (ACAL1314)
            if not en_cours:
                return _bloc(marche, regles, {}, motif=MOTIF_NON_LANCE, etat='indisponible')
            return dict(_bloc(marche, regles, {}, motif=MOTIF_EN_COURS), recalcul_en_cours=True)
        return dict(_depuis_conception(conception, marche),
                    recalcul_en_cours=_recalcul_en_cours(company, calepinage.lead_id, conception))
    except Exception:  # noqa: BLE001 — lecture servie à l'atelier, jamais bloquante (D-ENF22-BLE001)
        logger.warning('chiffrage de la conception indisponible (calepinage %s)',
                       getattr(calepinage, 'pk', None), exc_info=True)
        return _bloc(marche or 'residentiel', regles, {}, motif=MOTIF_ECHEC, etat='indisponible')
