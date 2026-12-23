"""R2-15 / R2-01 — la toiture DÉCLARÉE sur le lead, servie à l'atelier.

Bloc ``toiture_lead`` du contexte de conception (contrat
``contract_samples/calepinage_design_context.json``) : ce que la fiche du lead
dit de son toit et de son site (section « Toiture & site »), TEL QUEL. Chaque
champ vaut ``None`` quand le lead ne le dit pas — jamais une valeur devinée
(D-ACAL-7). Décision Q1 de la recette du 22/11 : l'atelier AFFICHE ces valeurs
en lecture et n'en préremplit aucune (ni pente, ni orientation).

``mode_pose`` est le seul champ qui agit : c'est le mode que le SERVEUR a posé
dans le document à la création du calepinage (CIQ112, ``modePoseDeclare``) et
que le traducteur applique déjà aux pans ; il est relu du DOCUMENT (jamais
recalculé depuis le lead, qui a pu changer depuis). L'atelier le relit lui
aussi dans le document pour son pan vierge ; ce bloc le redit à l'écran.

Lead lu par ``apps.crm.selectors`` (jamais ses modèles). LECTURE PURE.
"""
import math

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import action
from rest_framework.response import Response

from ..permissions import PeutVoirCalepinage
from ..serializers import forme_du_contrat
from ..services.cible_couverture import couverture_a_la_taille
from ..services.devis_retenu import bloc_couverture_devis
from ..services.valeurs import nombre
from .calepinages import CalepinageViewSet

#: Champs à choix : servis par leur LIBELLÉ de fiche (``get_<champ>_display``).
CHAMPS_LIBELLES = ('type_surface', 'type_toiture', 'orientation', 'ombrage', 'structure_pref')
#: Champs numériques : ``float`` fini ou ``None``.
CHAMPS_NOMBRES = ('surface_toiture_m2', 'inclinaison_deg', 'nb_etages', 'roof_age')


def toiture_du_lead(company, calepinage, *, lire_lead=None):
    """Le bloc ``toiture_lead`` : toutes ses clés, toujours présentes."""
    lead = _lead(company, getattr(calepinage, 'lead_id', None), lire_lead)
    bloc = {champ: _libelle(lead, champ) for champ in CHAMPS_LIBELLES}
    bloc.update({champ: nombre(getattr(lead, champ, None)) for champ in CHAMPS_NOMBRES})
    bloc['ombrage_notes'] = str(getattr(lead, 'ombrage_notes', None) or '').strip() or None
    mode = (getattr(calepinage, 'roof_layout', None) or {}).get('modePoseDeclare')
    bloc['mode_pose'] = mode if isinstance(mode, str) and mode else None
    return bloc


#: T4-U3-012 — clé du panneau Pompage (``PompagePanel.jsx`` ``CHAMPS``, la clé
#: que ``views/pompage.py`` relit) → (champ du lead, champ de sa provenance).
#: Le débit souhaité n'a pas de provenance sur la fiche : ``None``.
#: Lot 69 (agricole-atelier) — le besoin DÉCLARÉ (m³/jour) est repris lui aussi ; les heures de marche
#: du lead (``pompage_heures_jour``, la pompe ACTUELLE) ne le sont pas : l'atelier garde ses 7 h.
POMPAGE_DU_LEAD = (
    ('niveau_statique_m', 'niveau_statique_m', 'niveau_statique_source'),
    ('hmt_saisie', 'pompe_hmt_m', 'pompe_hmt_source'),
    ('debit_exploitation_m3h', 'debit_forage_m3h', 'debit_forage_source'),
    ('debit_souhaite_m3h', 'pompe_debit_m3h', None),
    ('besoin_m3_jour', 'besoin_eau_m3j', 'besoin_eau_source'),
)


def prefill_du_lead(company, calepinage, *, lire_lead=None):
    """T4-U3-012 — le bloc ``prefill_lead`` : ce que la fiche du lead dit du
    pompage, à PRÉREMPLIR dans le panneau Pompage (jamais écrit ici).

    ``{lead, pompage: {<clé du panneau>: {valeur, origine, origine_libelle}}}``
    — ``valeur`` ``None`` quand la question n'a pas été posée ; ``origine`` est
    la provenance telle que la fiche la garde (« déclaré », « mesuré en
    visite »…). ``None`` sans lead, ou pour un lead d'une autre société (le
    sélecteur CRM est borné société)."""
    lead = _lead(company, getattr(calepinage, 'lead_id', None), lire_lead)
    if lead is None:
        return None
    pompage = {}
    for cle, champ, provenance in POMPAGE_DU_LEAD:
        valeur = nombre(getattr(lead, champ, None))
        origine = (getattr(lead, provenance, None) or None) if provenance else None
        pompage[cle] = {
            'valeur': valeur,
            'origine': origine if valeur is not None else None,
            'origine_libelle': (_libelle(lead, provenance)
                                if origine and valeur is not None else None)}
    return {'lead': lead.pk, 'pompage': pompage}


def _lead(company, lead_id, lire_lead):
    """Le lead de la société (sélecteur CRM), ou ``None``."""
    if company is None or not lead_id:
        return None
    if lire_lead is None:
        from apps.crm.selectors import get_company_lead as lire_lead
    return lire_lead(company, lead_id)


def _libelle(lead, champ):
    """Le libellé de fiche d'un champ à choix renseigné, sinon ``None``."""
    if lead is None or not getattr(lead, champ, None):
        return None
    return str(getattr(lead, f'get_{champ}_display')()) or None


def cible_factures_et_refus(calepinage, *, lire_cible=None, lire_lead=None, avec_code=False):
    """ACAL1500 — ``(cible_factures, refus)`` d'UNE seule lecture de la cible
    du garde R2-17 (``services.devis._cible_du_calepinage`` →
    ``apps.ventes.selectors.cible_depuis_lead``) : le dimensionnement n'est
    joué qu'une fois. ``refus`` est la phrase NOMMÉE qui dit pourquoi aucune
    taille ne se tire des factures : celle de ``cible_depuis_lead`` (C&I,
    agricole, facture absente…) ou, quand la taille souhaitée du lead est
    souveraine (R6-N4, ``source`` ``'lead'``), la phrase de
    :func:`_refus_taille_souhaitee` ; ``''`` quand la cible vient des
    factures (``cible_factures`` servi) ou qu'il n'y a ni lead ni refus.
    Lot 69 (parcours-suite) — ``avec_code`` : un troisième terme, le CODE servi du refus du moteur
    (``refus_code``, ex. ``prix_a_renseigner``), ``''`` sans code : l'écran choisit sa ligne sans lire la phrase."""
    if lire_cible is None:
        from ..services.devis import _cible_du_calepinage as lire_cible
    cible = lire_cible(calepinage)
    servi = _cible_et_refus(calepinage, cible, lire_lead)
    return (*servi, str((cible or {}).get('refus_code') or '') if servi[1] else '') if avec_code else servi


def _cible_et_refus(calepinage, cible, lire_lead):
    des_factures = _cible_des_factures(cible)
    if des_factures is not None:
        return des_factures, ''
    if cible and cible.get('source') == 'lead' and cible.get('panneaux'):
        lead = _lead(getattr(calepinage, 'company', None), getattr(calepinage, 'lead_id', None), lire_lead)
        return None, _refus_taille_souhaitee(cible, nombre(getattr(lead, 'taille_souhaitee_kwc', None)))
    return None, str((cible or {}).get('refus') or '')


def _cible_des_factures(cible):
    """Le bloc ``cible_factures`` quand la taille vient des factures, sinon ``None`` (aucune lecture de lead)."""
    if not (cible and cible.get('source') == 'factures' and cible.get('panneaux')):
        return None
    return {'panneaux': int(cible['panneaux']), 'kwc': nombre(cible.get('kwc')),
            'module_wc': nombre(cible.get('panel_watt')),
            # Lane E9 — la version de la conception qui fait ces chiffres et la raison de son calcul.
            'version': cible.get('version'), 'raison': cible.get('raison')}


def _kwc_fr(valeur):
    """``6.0`` → « 6 », ``6.39`` → « 6,39 », ``6.5`` → « 6,5 » : jamais de décimales forcées (« 6,00 kWc »)."""
    from core.electrique.types import fr

    return fr(valeur).rstrip('0').rstrip(',')


def _refus_taille_souhaitee(cible, souhait):
    """R6-N4 — la taille souhaitée du lead est SOUVERAINE (``cible_depuis_lead`` : ``source`` ``'lead'``) : le moteur
    n'a donc rien lu dans les factures, et ``cible_factures`` reste ``null``. Sans phrase, l'étape Panneaux retombait
    sur « Aucune taille ne se tire des factures de ce lead », fausse pour un lead qui porte une facture ET une taille.
    La phrase dit le SOUHAIT tel qu'il est sur la fiche (``souhait`` = ``taille_souhaitee_kwc``, lu par le
    sélecteur CRM) et, à côté, la pose calculée NOMMÉE comme telle (« conception ») : le calcul n'est jamais
    présenté comme le souhait."""
    n, kwc = int(cible['panneaux']), nombre(cible.get('kwc'))
    pose = '%d panneau%s' % (n, 'x' if n > 1 else '') + (' · %s kWc' % _kwc_fr(kwc) if kwc else '')
    morceaux = (['%s kWc' % _kwc_fr(souhait)] if souhait else []) + ['conception : %s' % pose]
    detail = ' ; '.join(morceaux)
    return 'La taille de ce lead vient de la taille souhaitée sur sa fiche (%s), pas de ses factures.' % detail


def cible_factures(calepinage, *, lire_cible=None):
    """Maquette Panneaux (22/11) — le bloc ``cible_factures`` : la taille que
    le devis automatique tirerait des FACTURES du lead, par LA fonction du
    garde R2-17 — jamais un second dimensionnement. ``{panneaux, kwc,
    module_wc}``, ou ``None`` quand la taille ne vient pas des factures (sans
    lead, sans facture, taille souhaitée, C&I, agricole, refus ; le motif est
    dit par ``cible_factures_et_refus``). LECTURE PURE."""
    if lire_cible is None:
        from ..services.devis import _cible_du_calepinage as lire_cible
    return _cible_des_factures(lire_cible(calepinage))


# ── H3 (22/11) — ``GET calepinages/<pk>/cible-factures/`` : le bloc ci-dessus, LU À PART.
# Le dimensionnement horaire qu'il appelle coûtait ~1,9 s et ~28 requêtes à CHAQUE ouverture de
# l'atelier quand il vivait dans le design-context (sur le chemin de démarrage) : il est servi ici,
# lu par les étapes Toit et Panneaux seules. Mêmes droits que le design-context (``PeutVoirCalepinage``),
# société bornée par ``get_object()`` (404 pour une autre société). Contrat
# ``contract_samples/calepinage_cible_factures.json``.
@extend_schema(responses=forme_du_contrat('CalepinageCibleFactures', 'calepinage_cible_factures.json'))
@action(detail=True, methods=['get'], url_path='cible-factures', permission_classes=[PeutVoirCalepinage])
def cible_factures_servie(self, request, pk=None):
    """La taille tirée des factures du lead (``cible_factures``), ou ``null`` avec le ``refus`` nommé ;
    ``calcul_en_cours`` (relecture E5 B1) : le premier calcul de la conception est en file, l'écran relit."""
    from ..services.devis_retenu import attend_son_premier_calcul

    calepinage = self.get_object()
    lues = []

    def lire(c):
        from ..services.devis import _cible_du_calepinage

        lues.append(_cible_du_calepinage(c))
        return lues[-1]

    cible, refus, refus_code = cible_factures_et_refus(calepinage, lire_cible=lire, avec_code=True)
    return Response(corps_cible_factures(calepinage, cible, refus, attend_son_premier_calcul(calepinage),
                                         refus_code=refus_code, lue=lues[-1] if refus else None))


CalepinageViewSet.cible_factures_servie = cible_factures_servie


def corps_cible_factures(calepinage, cible, refus, calcul_en_cours, *, lire_couverture=None,
                         lire_couverture_devis=None, refus_code='', lue=None):
    """Le corps de ``cible-factures/`` : la cible et sa part couverte (ACAL1917), le refus, ``calcul_en_cours``,
    et ACAL1613 ``couverture_devis`` — la part que le devis LIÉ annonce, lue du devis figé
    (``services.devis_retenu.bloc_couverture_devis``), à côté de la nôtre, jamais à sa place."""
    if lire_couverture_devis is None:
        lire_couverture_devis = bloc_couverture_devis
    from ..services.equipements import postes_prix_a_renseigner

    return {'cible_factures': avec_couverture(calepinage, cible, lire_couverture=lire_couverture),
            'refus': refus, 'refus_code': refus_code, 'calcul_en_cours': calcul_en_cours,
            # Lot 73 (P87-1) — les postes sans prix du refus, en liste (``[]`` pour tout autre refus).
            'prix_manquants': postes_prix_a_renseigner(refus),
            # Lot 73 (P87-4) — le champ que le refus nomme et son libellé en mots (``''`` sans champ).
            'refus_champ': str((lue or {}).get('refus_champ') or ''),
            'refus_objet': str((lue or {}).get('refus_objet') or ''),
            'couverture_devis': lire_couverture_devis(calepinage)}


def avec_couverture(calepinage, cible, *, lire_couverture=None):
    """ACAL1917 (a) — ``cible_factures`` et sa ``couverture_pct`` : la part de la consommation couverte à la
    taille des FACTURES (``cible['kwc']``, gardée quand la pose est rejouée), par LA fonction de
    ``couverture/?kwc=`` (``services.cible_couverture.couverture_a_la_taille``). ``None`` reste ``None``."""
    if cible is None:
        return None
    if lire_couverture is None:
        lire_couverture = couverture_a_la_taille
    return {**cible, 'couverture_pct': lire_couverture(calepinage, cible.get('kwc'))}


#: ACAL1917 (b) — D-ACAL-228 : le refus d'un ``kwc`` absent ou illisible nomme le champ, en français.
MOTIF_KWC_INVALIDE = 'Indiquez la puissance en kWc : un nombre supérieur à zéro (par exemple 8,12).'


def kwc_demande(brut):
    """Le ``kwc`` de la requête (« 8.12 » ou « 8,12 ») en nombre fini > 0, sinon ``None``."""
    try:
        valeur = float(str(brut).strip().replace(',', '.')) if brut is not None else None
    except ValueError:
        return None
    return valeur if valeur is not None and math.isfinite(valeur) and valeur > 0 else None


def corps_couverture(calepinage, kwc, *, lire_couverture=None):
    """``{kwc, couverture_pct: {valeur, unite, etat}, motif}`` de ``couverture/?kwc=`` (contrat
    ``acal1917_couverture``) : la même fonction que ``cible_factures.couverture_pct``."""
    if lire_couverture is None:
        lire_couverture = couverture_a_la_taille
    lu = lire_couverture(calepinage, kwc)
    return {'kwc': kwc, 'couverture_pct': {cle: lu[cle] for cle in ('valeur', 'unite', 'etat')},
            'motif': lu['motif']}


# ACAL1917 (b) — ``GET calepinages/<pk>/couverture/?kwc=<x>`` : la part couverte à une taille DONNÉE (carte
# « Le plus de panneaux »). Calcul pur sur la série horaire déjà rangée (aucune file, aucun réseau) : servi
# dans la réponse. Mêmes droits que ``cible-factures/`` ; société bornée par ``get_object()`` (404 sinon).
@extend_schema(
    parameters=[OpenApiParameter(
        'kwc', {'type': 'string', 'pattern': r'^[1-9][0-9]{0,5}([.,][0-9]{1,3})?$'}, OpenApiParameter.QUERY,
        required=True,
        description="Puissance en kWc, supérieure à zéro (le point ou la virgule sont acceptés : 8.12 ou 8,12).")],
    responses=forme_du_contrat('CalepinageCouverture', 'calepinage_cible_factures.json', cle='exemple_couverture'))
@action(detail=True, methods=['get'], url_path='couverture', permission_classes=[PeutVoirCalepinage])
def couverture_servie(self, request, pk=None):
    """La part de la consommation couverte à ``?kwc=`` ; 400 nommé quand ``kwc`` manque ou ne se lit pas."""
    calepinage = self.get_object()
    kwc = kwc_demande(request.query_params.get('kwc'))
    if kwc is None:
        return Response({'kwc': [MOTIF_KWC_INVALIDE]}, status=400)
    return Response(corps_couverture(calepinage, kwc))


CalepinageViewSet.couverture_servie = couverture_servie
