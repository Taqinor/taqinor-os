"""ADEV137 — les LECTEURS de la conception rangée (D-ACAL-97), bornés société.

Lecture seule : rien n'est calculé, rien n'est écrit (le seul écrivain est
``conception/service.py::relancer``). Forme servie : contrat
``contract_samples/conception_lead.json`` (sortie du moteur + clés de la
version rangée). Ré-exportés par ``selectors.py``.

* ``conception_courante(company, lead_id=None, *, calepinage_id=None)`` — la
  version courante du porteur à la forme du contrat, ou ``None`` ;
* ``historique_conception(...)`` — les versions, la plus récente d'abord ;
* ``manques_du_moteur(lead)`` — ``[{champ, label}]`` des champs sans lesquels
  le moteur refuse (lieu, puis les groupes requis du devis automatique) ;
* ``ecart_devis(devis)`` — ce qui diffère entre un devis (FIGÉ, lu sans être
  touché) et la conception courante de son lead ;
* ``champs_entrees(marche)`` — les colonnes du lead entrées du moteur
  (``conception/champs.py::CHAMPS_ENTREES``), lues par l'émetteur du CRM.

``perimee`` (ADEV140, le FILET d'empreinte) : l'empreinte des ENTRÉES
actuelles du porteur (jamais le calcul) comparée à celle de la version ; un
écart (écriture hors du chemin normal, événement perdu) sert la version telle
quelle avec ``perimee: true`` et met UNE relance en file (origine ``filet``) —
la lecture n'écrit rien. ``brouillons_a_mettre_a_jour`` (ADEV148) et l'écart
servi de chaque brouillon (lot 69) : :func:`_suivi_des_devis`.
"""
import logging

from .selectors_listes import BLOCS_LOURDS

logger = logging.getLogger(__name__)

#: Les valeurs comparées entre un devis et la conception (clés de ``valeurs``).
VALEURS_COMPAREES = ('nb_panneaux', 'module', 'nombre_onduleurs', 'production_annuelle')


def _porteur(lead_id, calepinage_id):
    if lead_id:
        return {'lead_id': lead_id}
    if calepinage_id:
        return {'lead__isnull': True, 'calepinage_id': calepinage_id}
    raise ValueError('Une conception se lit par son lead ou son calepinage.')


def _versions(company, lead_id, calepinage_id):
    from .models import ConceptionLead
    if company is None:
        return ConceptionLead.objects.none()
    return ConceptionLead.objects.filter(company=company, **_porteur(lead_id, calepinage_id))


def conception_courante(company, lead_id=None, *, calepinage_id=None, suivi_des_devis=True,
                        peremption=True):
    """La version COURANTE du porteur (de ``company``), forme du contrat.
    ``suivi_des_devis=False`` (relecture E5, coût des requêtes) : ``ecart_devis`` et
    ``brouillons_a_mettre_a_jour`` servis vides — pour un lecteur qui sert lui-même
    l'écart du devis qu'il montre (le calepinage, ``devis_retenu.bloc_conception``).
    ``peremption=False`` (coût d'une LISTE) : ni empreinte des entrées recalculée, ni relance
    du filet ADEV140 — ``perimee`` servi ``False`` ; réservé aux listes qui n'en lisent rien."""
    version = _versions(company, lead_id, calepinage_id).filter(courante=True).select_related('company').first()
    return None if version is None else _forme(version, suivi_des_devis=suivi_des_devis, peremption=peremption)


def versions_courantes_des_leads(company, lead_ids):
    """Lot 69 (liste des calepinages) — ``{str(lead_id): version}`` : la version COURANTE de chaque lead
    de ``lead_ids`` (de ``company``) en UNE requête, la même lecture que :func:`conception_courante`
    (``courante=True``, société jointe) pour tous les leads d'une page. Lecture seule, sans effet de
    bord ; un lead sans version rangée n'est pas dans le dictionnaire."""
    from .models import ConceptionLead
    ids = list(dict.fromkeys(str(pk) for pk in lead_ids or () if pk))
    if company is None or not ids:
        return {}
    return {str(version.lead_id): version for version in ConceptionLead.objects.filter(
        company=company, lead_id__in=ids, courante=True).select_related('company')}


def conception_de_la_version(version, *, suivi_des_devis=True, peremption=True, payback=True):
    """Lot 69 — la forme du contrat d'une version COURANTE déjà lue (:func:`versions_courantes_des_leads`) :
    exactement ce que :func:`conception_courante` rend pour elle, sans relire la version.
    ``payback=False`` (le jugement « simulation à jour » d'une LISTE, qui ne lit que ``etat``, ``valeurs``
    et ``option_retenue``) : ni devis de référence ni lignes lus, ``payback_devis`` servi ``None`` ; avec
    ``peremption=False``, la lecture n'a plus aucun effet de bord (aucune relance en file)."""
    return _forme(version, suivi_des_devis=suivi_des_devis, peremption=peremption, payback=payback)


def versions_completes_anciennes(company, lead_id=None, *, calepinage_id=None, sauf_version=None):
    """Lot 59 — les versions COMPLÈTES du porteur, la plus récente d'abord, ``sauf_version`` exclue :
    ``option_retenue``, ``valeurs``, ``entrees_utilisees`` et, MAJEUR1d, le verdict ``livrabilite`` de chaque
    version (du seul tableau des tailles de ses ``blocs``) ; lecture seule, itérée par paquets de 20."""
    from .conception.livrabilite import livrabilite

    versions = _versions(company, lead_id, calepinage_id).filter(etat='complet')
    if sauf_version is not None:
        versions = versions.exclude(version=sauf_version)
    for lue in (versions.order_by('-version').values(
            'marche', 'option_retenue', 'valeurs', 'entrees_utilisees', 'blocs__dimensionnement__tableau')
            .iterator(chunk_size=20)):
        blocs = {'dimensionnement': {'tableau': lue.pop('blocs__dimensionnement__tableau')}}
        yield dict(lue, livrabilite=livrabilite(
            'complet', lue['marche'], lue['option_retenue'], lue['valeurs'], blocs))


def option_montree(calepinage, conception):
    """MAJEUR1d — l'option que les écrans du ``calepinage`` disent retenue pour ``conception`` (forme servie) : LA
    règle de la fiche et du Total de l'atelier (``livrabilite.option_a_montrer``), le choix écrit du vendeur gardé
    (pose, sinon fiche du lead, lue seulement quand la batterie n'est pas livrable). ``None`` : batterie non
    livrable, seule option, que personne n'a choisie."""
    from .conception.livrabilite import option_a_montrer
    from .domain.geometrie import batterie_choisie

    montree = option_a_montrer(conception)
    if montree == (conception.get('option_retenue') or None):
        return montree
    from apps.crm.selectors import get_company_lead
    lead_id = getattr(calepinage, 'lead_id', None)
    lead = get_company_lead(calepinage.company, lead_id) if lead_id else None
    return option_a_montrer(conception, batterie_choisie=batterie_choisie(
        getattr(calepinage, 'roof_layout', None), lead))


def conception_en_calcul(company, lead_id):
    """Vrai tant qu'un calcul de la conception du lead est en file ou en cours :
    la puissance servie est encore celle d'avant le dernier changement. Lecture
    du marqueur de la relance, aucune requête en base."""
    from .conception.receivers import relance_en_file
    return relance_en_file(getattr(company, 'pk', None), lead_id=lead_id)


def kwc_de_la_conception_courante(company, lead_id):
    """ACAL2021 — le kWc de l'option retenue de la conception COURANTE d'un lead, lu en UNE
    requête de trois colonnes (la pastille de la fiche du lead n'a besoin ni du payback, ni de
    l'écart des devis, ni de « périmée » : ``conception_courante`` en coûtait plusieurs à chaque
    ouverture de fiche). ``None`` sans conception, en refus ou sans valeur — jamais supposé."""
    return _kwc_et_source_courants(company, lead_id)[0]


def _kwc_et_source_courants(company, lead_id):
    """Y-3 — ``(kwc, source)`` de la même ligne, en UNE requête : ``source`` vaut ``pose`` ou
    ``impose`` quand des panneaux posés donnent la taille, ``moteur`` pour un besoin estimé."""
    ligne = (_versions(company, lead_id, None).filter(courante=True)
             .values('etat', 'valeurs', 'option_retenue').first())
    if not ligne or ligne['etat'] != 'complet':
        return None, None
    valeurs = ligne['valeurs'] or {}
    option = ligne['option_retenue'] or next(iter(valeurs), None)
    puissance = (valeurs.get(option) or {}).get('puissance_kwc') or {}
    return puissance.get('valeur'), puissance.get('source')


def historique_conception(company, lead_id=None, *, calepinage_id=None):
    """``[{version, courante, etat, calcule_le, empreinte, declencheur,
    entrees_utilisees}]``, la plus récente d'abord (le journal par version)."""
    return [{'version': v.version, 'courante': v.courante, 'etat': v.etat,
             'calcule_le': v.calcule_le.isoformat(), 'empreinte': v.empreinte,
             'declencheur': v.declencheur, 'entrees_utilisees': v.entrees_utilisees}
            for v in _versions(company, lead_id, calepinage_id).order_by('-version')]


#: Le calepinage de la version n'a pas encore été lu (``None`` = lu, introuvable).
_NON_LU = object()


def _production_de_la_pose(valeurs):
    """D-ACAL-275 — ``True`` quand une option chiffre sa production sur la pose du calepinage."""
    return any(isinstance(v, dict) and isinstance(v.get('production_annuelle'), dict)
               and v['production_annuelle'].get('source') == 'pose'
               for v in (valeurs or {}).values())


def _phrase_production_comptee(lu):
    """D-ACAL-275 — LA phrase de « Montrer au client » quand des panneaux posés sont hors chaîne
    (``calepinage/services/rapport/synthese.py::phrase_production_comptee``, une seule source de
    texte), ``None`` sinon : la production servie est le P50 de la pose, comptée sans eux."""
    if lu is _NON_LU:
        return None
    from .conception.porte_calepinage import production_comptee_lue
    return production_comptee_lue(lu)['phrase'] or None


def _production_nulle(lu):
    """Lot 59 (rejeu 25) — ``None``, ou ``{raisons}`` quand la pose du calepinage ne produit rien :
    la fiche dit la réserve de l'étape Résultats, à partir du même verdict, et garde ses chiffres."""
    if lu is _NON_LU:
        return None
    from .conception.porte_calepinage import production_nulle_lue
    return production_nulle_lue(lu)


def designations_refusees(calepinage):
    """Lot 90, A20 — les phrases des matériels désignés à l'étape Électrique que le catalogue de vente refuse :
    le jugement même du bandeau de la conception (``porte_calepinage.designations_ecartees``)."""
    from .conception.porte_calepinage import designations_ecartees
    return [e['message'] for e in designations_ecartees(calepinage.company, calepinage.pk, calepinage)]


def _batterie_choisie(version, lu):
    """D-ACAL-366 — le choix du vendeur que la fiche et l'atelier disent tous deux : écrit dans la pose du calepinage
    de la version (``lu``), sinon du calepinage ouvert du lead, sinon sur la fiche. Une LISTE ne le demande pas."""
    from .conception.porte_calepinage import calepinage_et_toit_du_lead
    from .domain.geometrie import batterie_choisie
    lead = version.lead if version.lead_id else None
    if not version.calepinage_id and lead is not None:
        lu = calepinage_et_toit_du_lead(version.company, lead)[2]
    return batterie_choisie(getattr(lu, 'roof_layout', None), lead)


def _forme(version, suivi_des_devis=True, peremption=True, payback=True):
    from .conception.livrabilite import livrabilite
    from .conception.moteur import CLES_SORTIE
    forme = {cle: getattr(version, cle) for cle in CLES_SORTIE}
    suivi = suivi_des_devis and version.lead_id
    pose = _production_de_la_pose(forme.get('valeurs'))
    # D-ACAL-275 — la ligne du calepinage de la version lue UNE fois : le filet et la phrase.
    lu = _NON_LU
    if version.calepinage_id and (peremption or pose):
        from .selectors_calepinage import calepinage_de_societe
        lu = calepinage_de_societe(version.calepinage_id, version.company)
    forme.update(
        option_retenue=version.option_retenue or None, lead=version.lead_id, calepinage=version.calepinage_id,
        empreinte_pose=version.empreinte_pose, declencheur=version.declencheur, version=version.version,
        calcule_le=version.calcule_le.isoformat(), perimee=_perimee(version, lu) if peremption else False,
        production_comptee=_phrase_production_comptee(lu) if pose else None,
        production_nulle=_production_nulle(lu),
        livrabilite=livrabilite(version.etat, version.marche, version.option_retenue, version.valeurs, version.blocs,
                                choisie=(lambda: _batterie_choisie(version, lu)) if peremption else None),
        **(_suivi_des_devis(version) if suivi else {'brouillons_a_mettre_a_jour': [], 'ecart_devis': []}))
    forme['valeurs'], forme['payback_devis'] = (_payback_servi(version, forme['valeurs']) if payback
                                                else (forme['valeurs'], None))
    from core.electrique.en_mots import redire  # lot 42 (S3-2, S3-3) : les phrases se disent à la lecture
    if isinstance(forme.get('refus'), dict):  # lot 42 (R42-3) : l'objet du refus en mots, jamais le nom du champ
        from .conception.societe import objet_du_refus
        champ = forme['refus'].get('champ')
        forme['refus'] = dict(forme['refus'],
                              objet=objet_du_refus(champ, version.lead if champ == 'facture_hiver' else None),
                              message=redire(forme['refus'].get('message')))
    forme['suppositions'] = [dict(s, message=redire(s['message'])) if isinstance(s, dict) and s.get('message')
                             else s for s in forme.get('suppositions') or []]
    return forme


#: Relecture E6 — sans devis de référence, le retour sur investissement n'est pas chiffrable.
MOTIF_PAYBACK_SANS_DEVIS = 'retour sur investissement : après un premier devis'
#: ACAL2029 — le devis de référence porte une autre taille que l'option de la conception.
MOTIF_PAYBACK_AUTRE_TAILLE = ('retour sur investissement non chiffré : le devis %s porte %d panneaux, '
                              'la conception %d (%s batterie)')

#: L93F-14 — le devis de référence ne vend pas cette option : aucun prix, donc aucun retour.
MOTIF_PAYBACK_OPTION_NON_VENDUE = 'retour sur investissement non chiffré : le devis %s ne vend pas l’option %s batterie'


def _devis_de_reference(version):
    """Le devis de RÉFÉRENCE du lead pour le payback : le brouillon ou devis actif qui pointe
    sur CETTE version (``Devis.conception_source``), sinon le devis envoyé ou accepté le plus
    récent, sinon (R40-I4 : le brouillon né du calepinage ne porte pas ``conception_source``)
    le brouillon actif le plus récent ; ``None`` sinon. Lu, jamais écrit (deux requêtes, comme avant)."""
    from django.db.models import Case, IntegerField, Value, When

    from .models import Devis
    if not version.lead_id:
        return None
    actifs = Devis.objects.filter(company_id=version.company_id, lead_id=version.lead_id,
                                  is_active=True).defer(*BLOCS_LOURDS)
    brouillon_apres = Case(When(statut=Devis.Statut.BROUILLON, then=Value(1)), default=Value(0),
                           output_field=IntegerField())
    return (actifs.filter(conception_source__version=version.version).order_by('-pk').first()
            or actifs.filter(statut__in=(Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE, Devis.Statut.BROUILLON))
            .order_by(brouillon_apres, '-pk').first())


def _vend_l_option(devis, option, lignes):
    """L93F-14 — le devis vend-il cette option ? Deux options : les deux ; une seule : « avec » quand ses lignes
    portent une batterie, sinon « sans ». Les lignes sont déjà lues."""
    from .domain.role_ligne import role_de_ligne
    from .utils.options import deux_options_declarees
    if deux_options_declarees(devis, lignes=lignes):
        return True
    batterie = any(role_de_ligne(li, getattr(li.produit, 'nom', '') or li.designation, devis=devis) == 'batterie'
                   for li in lignes if li.type_ligne == 'produit')
    return batterie == (option == 'avec')


def _lignes_par_option(devis, options, lignes):
    """``{option: (ses lignes, ses lignes produit)}`` pour chaque option de la conception, découpées comme le PDF
    (une option seule : ses lignes). T4-X7-001 — le DEVIS dit s'il porte deux options, pas la conception : une
    conception à une option lue sur un devis à deux options sommait les lignes des deux (97 400 MAD pour
    7 987 MAD/an). Budget de requêtes : ``lignes`` déjà lues, jamais relues pour ce prédicat."""
    from .utils.options import AVEC_BATTERIE, SANS_BATTERIE, deux_options_declarees, filter_lines_for_option

    deux_au_devis, decoupees = len(options) > 1 or deux_options_declarees(devis, lignes=lignes), {}
    for option in options:
        panier = AVEC_BATTERIE if option == 'avec' else SANS_BATTERIE
        de_l_option = filter_lines_for_option(lignes, panier, devis=devis) if deux_au_devis else lignes
        decoupees[option] = (de_l_option, [li for li in de_l_option if li.type_ligne == 'produit'])
    return decoupees


def _autre_taille(produits, table):
    """Lot 69 — ``(panneaux du devis, panneaux de la conception)`` d'une option quand ils diffèrent, sinon
    ``None``. LA comparaison : la phrase du retour sur investissement et la liste ``ecart_devis`` la lisent."""
    from .quote_engine.lignes_classement import panneaux_et_watt_lu

    au_devis, a_la_conception = panneaux_et_watt_lu(produits)[0], (table.get('nb_panneaux') or {}).get('valeur')
    differe = au_devis and a_la_conception and au_devis != int(a_la_conception)
    return (au_devis, int(a_la_conception)) if differe else None


def _payback_servi(version, valeurs, devis=None):
    """Relecture E6 — le payback SERVI À LA LECTURE (jamais rangé périmé) : par option, LA
    fonction du PDF (``quote_engine/pricing.payback_publiable``, appelée telle quelle) sur
    l'investissement TTC de l'option du devis de référence et l'économie de la conception,
    provision d'onduleur au prix de ses lignes ; ``source: 'devis'``. Rend ``(valeurs,
    {devis_ref, motif})`` ; sans devis : payback ``None`` et le motif dit. ``devis`` : le devis accepté d'un lead signé,
    seul à faire référence alors (``conception/devis_accepte.py``)."""
    import copy

    if version.etat != 'complet' or version.marche == 'agricole':
        return valeurs, {'devis_ref': None, 'motif': None}
    signe, devis = devis is not None, devis or _devis_de_reference(version)
    if devis is None:
        return valeurs, {'devis_ref': None, 'motif': MOTIF_PAYBACK_SANS_DEVIS}
    from . import offres_tailles
    from .conception.valeurs import entrees_du_payback
    from .domain.role_ligne import role_de_ligne
    from .quote_engine.pricing import payback_publiable
    from .utils.options import deux_options_declarees, lignes_avec_produit, option_totaux

    servies, lignes = copy.deepcopy(valeurs), list(lignes_avec_produit(devis))
    if version.marche in ('commercial', 'industriel'):
        # T4-X6-006 — C&I : LE retour que le PDF du devis imprime, lu, jamais recalculé.
        for option, table in servies.items():
            if 'payback' in table:
                table['payback'] = _payback_ci(devis, option, len(servies) > 1 or (
                    signe and deux_options_declarees(devis, lignes=lignes)))
        return servies, {'devis_ref': devis.reference, 'motif': None}
    decoupees = _lignes_par_option(devis, list(servies), lignes)
    motif, motifs = None, {}  # rejeu 22 : un motif PAR option (sa colonne), jamais celui de l'autre
    for option, table in servies.items():
        if 'payback' not in table:
            continue
        if len(servies) > 1 and not _vend_l_option(devis, option, lignes):  # L93F-14
            motif = motifs[option] = MOTIF_PAYBACK_OPTION_NON_VENDUE % (devis.reference, option)
            continue
        de_l_option, portees = decoupees[option]
        # ACAL2029 — un devis d'une AUTRE taille que l'option (pose non souveraine, brouillon retouché) :
        # son prix sur l'économie de la conception mêlerait deux installations ; le retour est tu et dit.
        tailles = _autre_taille(portees, table)
        if tailles:
            motif = motifs[option] = MOTIF_PAYBACK_AUTRE_TAILLE % (devis.reference, *tailles, option)
            continue
        # Lane E6d — LA provision d'onduleur des cartes (``offres_tailles._cout_onduleur_ttc``),
        # rôles du classifieur catalogue, remise du devis : un seul calcul. Lecteurs en aval
        # (constat 5) : le rôle RANGÉ d'abord, comme le PDF (``etude_chiffrage._cout_onduleur``) ;
        # devis envoyé avant ``COUPURE_CLASSE_PAR_ROLE`` : le classifieur d'hier.
        cout = offres_tailles._cout_onduleur_ttc(
            portees,
            [role_de_ligne(li, getattr(li.produit, 'nom', '') or li.designation, devis=devis) for li in portees],
            1 - float(devis.remise_globale or 0) / 100, devis.taux_tva, getattr(devis, 'company', None), devis)
        investissement = option_totaux(devis, '', lignes=de_l_option)['ttc']
        _lire_la_simulation_du_devis(version, devis, option, table)
        economie = (table.get('economies_annuelles') or {}).get('valeur')
        # Modèle HORAIRE (résidentiel) : l'économie « avec » est déjà nette du rendement de la batterie,
        # le cashflow n'en re-déduit rien (part stockée 0, comme le PDF, AMOT58).
        horaire = {'part_batterie': 0} if version.marche == 'residentiel' else {}

        def retour(eco, option=option, investissement=investissement, cout=cout, horaire=horaire):
            return payback_publiable(investissement, eco, stockage=option == 'avec', cout_onduleur_ttc=cout,
                                     **horaire)['payback_years']

        table['payback'] = dict({'valeur': retour(economie), 'unite': 'ans', 'source': 'devis'},
                                **entrees_du_payback(investissement, economie, cout,
                                                     stockage=option == 'avec' and version.marche != 'residentiel'))
        table['payback'].update(_ecart_au_devis_range(devis, option, table, retour))
    return servies, dict({'devis_ref': devis.reference, 'motif': motif}, **({'motifs': motifs} if motifs else {}))


def _lire_la_simulation_du_devis(version, devis, option, table):
    """L93F-13 — la carte du lead dit l'économie et les taux du devis quand seule la méthode les sépare : la
    simulation heure par heure fait foi, fiche du lead comprise (D-ACAL-324). ``table`` est déjà une copie."""
    from .horaire.bilan_sans_batterie import simulation_lue_par_le_devis

    lu = option == 'sans' and simulation_lue_par_le_devis(
        devis.etude_params, version.blocs, (table.get('economies_annuelles') or {}).get('valeur'))
    for cle, champ in (('economies_annuelles', 'economie_sans_mad'), ('autoconsommation', 'taux_autoconso_sans'),
                       ('couverture', 'couverture_sans')) if lu else ():
        if isinstance(table.get(cle), dict) and lu.get(champ) is not None:
            table[cle]['valeur'] = lu[champ]


def _mad(valeur):
    return '{:,.0f}'.format(valeur).replace(',', '\u202f')


#: Le format des montants de la fiche du lead, lu aussi par ``domain.concordance_calepinage``.
mad = _mad


def economies_en_ecart(devis, calepinage):
    """R104-7 — ``(économie du devis, économie de la conception)`` en MAD par an quand elles diffèrent au dirham
    (la comparaison de :func:`_ecart_au_devis_range`), sinon ``None`` : rien de rangé d'un côté, conception
    incomplète, d'un autre marché que le résidentiel, ou calculée sur une AUTRE pose que celle du calepinage. L'option
    lue est une option que le devis VEND (la retenue d'abord) ; ses lignes ne sont lues que s'il y a un écart.
    Lecture seule : une requête, ni relance ni péremption."""
    from types import SimpleNamespace

    from .conception.valeurs import _bilan
    from .domain.ecretage_onduleur import _options_du_devis
    from .horaire.bilan_sans_batterie import simulation_lue_par_le_devis
    from .quote_engine.builder import _compte_du_layout

    params = getattr(devis, 'etude_params', None)
    lead_id, pk = getattr(calepinage, 'lead_id', None), getattr(calepinage, 'pk', None)
    if not (isinstance(params, dict) and params.get('etude_horaire') and (lead_id or pk)):
        return None
    version = (_versions(devis.company, lead_id, pk).filter(courante=True, etat='complet', marche='residentiel')
               .values('option_retenue', 'valeurs', 'empreinte_pose', 'blocs').first())
    if version is None or (version['empreinte_pose'] and version['empreinte_pose'] != calepinage.layout_hash):
        return None
    poses, trouves = _compte_du_layout(getattr(calepinage, 'roof_layout', None)), {}
    for option, table in (version['valeurs'] or {}).items():
        rangee = _bilan(SimpleNamespace(marche='residentiel', etude_params=params), option)[4]
        economie = (table.get('economies_annuelles') or {}).get('valeur')
        nb = (table.get('nb_panneaux') or {}).get('valeur')
        if None in (rangee, economie) or (poses and nb and int(nb) != poses):
            continue
        if round(float(rangee)) != round(float(economie)) and not (
                option == 'sans' and simulation_lue_par_le_devis(params, version['blocs'], economie)):
            trouves[option] = (float(rangee), float(economie))
    vendues = _options_du_devis(devis) if trouves else ()
    return next((trouves[option] for option in (version['option_retenue'], *trouves)
                 if option in trouves and option in vendues), None)


def ecart_du_devis_lie(devis, calepinage, a_jour):
    """R104-7 — POURQUOI le devis LIÉ n'est pas celui du calepinage, pour l'équipe : la phrase que la page du devis
    sert (``selectors_calepinage._ecart_en_mots``) pour un brouillon ; pour un devis sorti du brouillon, dont le
    verdict et les chiffres ne bougent pas, l'écart d'économie seul. ``None`` : rien à dire. Lecture seule."""
    from .domain.choix_article import ecart_avec_onduleur
    from .domain.concordance_calepinage import ecart_d_economie
    from .selectors_calepinage import _conception_a_jour, _ecart_en_mots

    if getattr(devis, 'statut', None) == 'brouillon':
        pose = _conception_a_jour(devis, calepinage)
        dit = _ecart_en_mots(devis, calepinage, pose, a_jour) if a_jour is False else None
        return ecart_avec_onduleur(devis, calepinage, pose, a_jour, dit)
    return ecart_d_economie(devis, calepinage) if a_jour else None


def onduleur_du_devis_sur_la_pose(devis, calepinage):
    """R104 — la phrase qui juge l'onduleur VENDU d'un brouillon sur la pose du calepinage, seule (la même que
    l'``ecart`` de la page du devis), ou ``None`` : il la tient, ou la pose ne se compare pas. Lecture seule."""
    from .domain.choix_article import ecart_avec_onduleur
    from .selectors_calepinage import _conception_a_jour, _pose_comparee_au_devis

    pose = _conception_a_jour(devis, calepinage)
    pose = _pose_comparee_au_devis(devis, calepinage) if pose is None else pose
    return ecart_avec_onduleur(devis, calepinage, pose, pose, None)


#: R104-12 — la source de consommation que l'étude RANGÉE du devis nomme (``horaire.conso.profil_depuis_factures``), en
#: mots : la saisie du devis ou le champ de la fiche du lead. Une source inconnue garde ``CONSO_ETUDE_DU_DEVIS``.
CHAMPS_CONSOMMATION_DU_DEVIS = {
    'kwh_mensuels_saisis': 'douze mois de consommation saisis au devis',
    'kwh_mensuel_saisi': 'fiche du lead : consommation mensuelle déclarée (kWh)',
    'factures_mensuelles_reelles': 'douze factures saisies au devis',
    'facture_hiver': "fiche du lead : facture d'hiver",
    'facture_hiver_ete': "fiche du lead : facture d'hiver et facture d'été",
}
#: Les mêmes factures quand elles sont TAPÉES au devis (``factures_hiver_ete``, AGNR6) : elles priment sur la fiche.
FACTURES_TAPEES_AU_DEVIS = {
    'facture_hiver': "facture d'hiver saisie au devis",
    'facture_hiver_ete': "facture d'hiver et facture d'été saisies au devis",
}
CONSO_ETUDE_DU_DEVIS = 'étude du devis'


def consommation_du_devis(devis):
    """R104-12 — ``(kWh par an, d'où ils viennent en mots)`` : la consommation que l'étude RANGÉE du devis a lue, ou
    ``None`` sans étude rangée (devis agricole compris). Lecture pure : rien n'est recalculé ni relu sur le lead."""
    from types import SimpleNamespace

    from .conception.valeurs import _bilan
    from .domain.etude_schema import factures_hiver_ete_saisies

    params = getattr(devis, 'etude_params', None)
    if not isinstance(params, dict):
        return None
    etude = params.get('etude_horaire')
    kwh = _bilan(SimpleNamespace(marche='residentiel' if etude else 'industriel', etude_params=params), 'sans')[5]
    if not isinstance(kwh, (int, float)) or isinstance(kwh, bool) or not kwh > 0:
        return None
    source = (etude or {}).get('source_consommation')
    tapees = FACTURES_TAPEES_AU_DEVIS if factures_hiver_ete_saisies(params) else {}
    return float(kwh), (tapees.get(source) or CHAMPS_CONSOMMATION_DU_DEVIS.get(source) or CONSO_ETUDE_DU_DEVIS)


def _ecart_au_devis_range(devis, option, table, retour):
    """R27-6 (D-ACAL-228) — « d'après le devis X » seulement avec les chiffres RANGÉS de X : quand
    l'économie que X porte (ses études, celles de son PDF : ``valeurs._bilan``) n'est plus celle
    de la conception (facture corrigée après lui), le retour sur l'économie de la conception n'est
    plus « du devis » (``source: 'conception'``) ; ``devis`` dit ce que X porte encore et
    ``phrase`` le dit en clair. Économie rangée absente : rien n'est comparé (``{}``)."""
    from types import SimpleNamespace

    from .conception.valeurs import _bilan

    rangee = _bilan(SimpleNamespace(marche='residentiel', etude_params=devis.etude_params or {}), option)
    economie = (table.get('economies_annuelles') or {}).get('valeur')
    if rangee[4] is None or economie is None or round(float(rangee[4])) == round(float(economie)):
        return {}
    porte = {'reference': devis.reference, 'economie_annuelle': float(rangee[4]), 'valeur': retour(rangee[4])}
    conso = (table.get('consommation_annuelle') or {}).get('valeur')
    cause = ('Avec la nouvelle facture' if conso is not None and rangee[5] is not None
             and round(float(conso)) != round(float(rangee[5])) else 'Avec la conception à jour')

    def dit(ans):
        return 'un retour de %s ans' % ('%.1f' % ans).replace('.', ',') if ans is not None else 'aucun retour chiffré'

    return {'source': 'conception', 'devis': porte, 'phrase': (
        '%s : %s MAD par an, %s sur le montant du devis %s. Le devis %s porte encore %s MAD par an et %s.' % (
            cause, _mad(economie), dit(retour(economie)), devis.reference, devis.reference,
            _mad(porte['economie_annuelle']), dit(porte['valeur'])))}


def _payback_ci(devis, option, deux_options):
    """T4-X6-006 — le retour C&I de ``option`` tel que le PDF du devis l'imprime : « avec »
    d'un devis à deux options (ou toute option qui sert ``option_avec``) =
    ``etude_ci.option_avec.retour_simple_ans`` et son flux ``economie_flux``
    (``ci/options_cote.lignes_avec``) ; sinon le bloc ``economie_ci_pour_devis`` au dixième
    (``ci/couverture.retour_dixieme``, CE2E3 — comme la bannière ``_resume_devis_auto``).
    À côté : montant et économie de l'année 1 de CE flux, sur SA base (HT quand la TVA est
    récupérable, D-CIQ-3). Rien de servi (flux absent, investissement non chiffré) ⇒ valeur
    ``None`` et ``calcul`` dit pourquoi — jamais un second calcul."""
    from .domain.regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins
    from .quote_engine.ci.couverture import retour_dixieme

    etude = (devis.etude_params or {}).get('etude_ci') or {}
    avec = etude.get('option_avec') if isinstance(etude.get('option_avec'), dict) else None
    if option == 'avec' and (deux_options or avec):
        bloc, retour = (avec or {}).get('economie_flux'), (avec or {}).get('retour_simple_ans')
    else:
        from .economie_ci import STATUT_CALCULE, economie_ci_pour_devis
        try:
            bloc = economie_ci_pour_devis(devis, devis.company) or {}
        except Exception:  # lecture seule : la carte se passe du retour, le PDF le dira
            logger.warning('conception : retour C&I du devis %s indisponible', devis.reference, exc_info=True)
            bloc = {}
        bloc = bloc if bloc.get('statut') == STATUT_CALCULE else None
        retour = ((bloc or {}).get('indicateurs') or {}).get('retour_ans')
        if retour is not None and regles_au_moins(devis, REGLES_CORRIGEES_2710):
            retour = retour_dixieme(bloc, retour)
    return dict({'valeur': retour, 'unite': 'ans', 'source': 'devis'}, **_entrees_flux_ci(bloc, retour))


def _entrees_flux_ci(bloc, retour):
    """Montant, économie de l'année 1 et base du flux PRINCIPAL servi (hypothèses de
    ``economie.flux_de_tresorerie`` : les entrées exactes du retour imprimé)."""
    from core.money import quantize_mad

    from .economie_ci import BASE_TTC

    bloc = bloc if isinstance(bloc, dict) else {}
    base = 'TTC' if bloc.get('base') == BASE_TTC else 'HT'
    flux = bloc.get('flux_ttc' if base == 'TTC' else 'flux_ht') or {}
    lues = {h.get('cle'): h.get('valeur') for h in flux.get('hypotheses') or [] if isinstance(h, dict)}
    montant, economie = lues.get('investissement_mad'), lues.get('economie_annee1_mad')
    remplacements = ', '.join('%s la %de année' % (r.get('equipement'), r.get('annee'))
                              for r in lues.get('remplacements') or [] if isinstance(r, dict))
    if retour is None:
        calcul = 'Retour non chiffré sur ce devis : investissement ou économies non servis.'
    else:
        calcul = 'Cumul des économies %s du flux du devis sur %s ans%s jusqu’à couvrir le montant %s.' % (
            base, lues.get('horizon_ans') or 25, ' (remplacements : %s)' % remplacements if remplacements else '',
            base)
    return {'investissement': float(quantize_mad(montant)) if montant else None, 'base': base,
            'investissement_ttc': None, 'economie_annuelle': float(quantize_mad(economie)) if economie else None,
            'cout_onduleur_ttc': None, 'calcul': calcul}


def _suivi_des_devis(version):
    """Les deux clés du contrat qui comparent les devis du lead à SA conception :

    * ``ecart_devis`` — l'écart du devis envoyé ou accepté (:func:`ecart_devis`, l'option qu'il retient), puis,
      lot 69 (AGEN12), les panneaux de CHAQUE brouillon actif qui diffèrent de la version servie, option par
      option, quel que soit le chemin qui l'a créé (:func:`_autre_taille`, la comparaison de la phrase du
      retour sur investissement) ; ``option`` nomme l'option comparée ;
    * ``brouillons_a_mettre_a_jour`` — ADEV148, les brouillons RETOUCHÉS nés d'une version plus ancienne, et
      ceux qu'aucune conception n'a fait naître (générateur) quand une option qu'ils VENDENT est en écart."""
    from .conception.brouillons import brouillons_a_mettre_a_jour
    from .domain.ecretage_onduleur import _options_du_devis
    from .selectors_calepinage import conception_retenue_du_devis

    envoye, servis = _devis_envoye_du_lead(version), []
    if envoye is not None:
        retenue = conception_retenue_du_devis(envoye) or {}
        servis = [dict(ecart, option=retenue.get('option')) for ecart in ecart_devis(envoye, retenue=retenue)]
    en_ecart = [(devis, tailles, _options_du_devis(devis))
                for devis, tailles in _brouillons_d_une_autre_taille(version)]
    a_jour = brouillons_a_mettre_a_jour(
        version.company_id, version.lead_id, version.version,
        en_ecart=[devis.pk for devis, tailles, vendues in en_ecart if set(vendues) & set(tailles)])
    proposes = {brouillon['devis'] for brouillon in a_jour}
    for devis, tailles, vendues in en_ecart:
        servis += [{'valeur': 'nb_panneaux', 'devis': au_devis, 'conception': a_la_conception,
                    'devis_ref': devis.reference, 'reviser_possible': False,
                    'mise_a_jour_proposee': devis.pk in proposes and option in vendues,
                    'courante_refusee': False, 'option': option}
                   for option, (au_devis, a_la_conception) in tailles.items()]
    return {'brouillons_a_mettre_a_jour': a_jour, 'ecart_devis': servis}


def _brouillons_d_une_autre_taille(version):
    """``[(brouillon, {option: (panneaux du devis, panneaux de la conception)})]`` : les brouillons actifs du
    lead dont une option au moins porte un autre nombre de panneaux que ``version``. Lignes lues en lot."""
    from .models import Devis
    from .utils.options import lignes_avec_produit

    valeurs = version.valeurs or {}
    if version.etat != 'complet' or not valeurs:
        return []
    trouves = []
    for devis in (Devis.objects.filter(company_id=version.company_id, lead_id=version.lead_id, is_active=True,
                                       statut=Devis.Statut.BROUILLON)
                  .defer(*BLOCS_LOURDS).select_related('company').prefetch_related('lignes__produit').order_by('pk')):
        lignes = _lignes_par_option(devis, sorted(valeurs, reverse=True), list(lignes_avec_produit(devis)))
        tailles = {option: _autre_taille(produits, valeurs[option]) for option, (_toutes, produits) in lignes.items()}
        tailles = {option: ecart for option, ecart in tailles.items() if ecart}
        if tailles:
            trouves.append((devis, tailles))
    return trouves


def _empreinte_des_entrees(version, lu=_NON_LU):
    """L'empreinte des entrées ACTUELLES du porteur de ``version`` (la pose
    qu'elle a utilisée comprise), par les mêmes fonctions que l'écrivain —
    aucune seconde comparaison, aucun calcul, aucune écriture."""
    from types import SimpleNamespace

    from .conception.entrees import entrees_pour
    from .conception.moteur import empreinte_conception, reglages_lus_sans_creer
    from .conception.service import _porteur

    from .selectors_calepinage import calepinage_de_societe

    company = version.company
    # Lot 25 — la ligne du calepinage de la version est lue UNE fois, par la même porte que
    # ``_porteur`` / ``designations_du_calepinage`` / ``consommation_imposee`` (qui la reliraient
    # chacune sinon) : le même objet sert les trois, ``None`` (introuvable / autre société)
    # laisse ``_porteur`` refuser comme avant.
    porte = None if version.lead_id else version.calepinage_id
    if lu is _NON_LU:
        lu = calepinage_de_societe(version.calepinage_id, company) if version.calepinage_id else None
    lead, _filtre, refus = _porteur(version.lead, company, porte, calepinage=lu if porte else None)
    if refus is not None or lead is None:
        return None
    pose = version.empreinte_pose
    toit = SimpleNamespace(empreinte=pose, plafond_panneaux=None) if pose else None
    # Relecture E6 B1 — les désignations à la main du calepinage de la version entrent
    # dans l'empreinte rangée (``service.relancer``) : la lecture les relit par la MÊME porte.
    imposes, calepinage_id = None, version.calepinage_id
    if version.lead_id and not calepinage_id:
        # Lane E6e — la résolution de l'écrivain (``porte_calepinage.calepinage_du_lead``) : une
        # version rangée sans le calepinage ouvert du lead est périmée, une relance la range avec.
        # Coût des requêtes : le calepinage lu sert aussi ses désignations (pas de seconde lecture).
        from .conception.porte_calepinage import calepinage_et_toit_du_lead
        calepinage_id, toit, lu = calepinage_et_toit_du_lead(company, lead, None, toit)
    elif version.lead_id and lu is not None:
        # Lot 55 (rejeu 24) — la pose ENREGISTRÉE du calepinage, jamais celle que la version a lue :
        # comparée à sa propre pose, une version d'une pose de retard n'était jamais dite périmée.
        pose = (lu.layout_hash or '').strip()
        toit = SimpleNamespace(empreinte=lu.layout_hash, plafond_panneaux=None) if pose else None
    if calepinage_id:
        from .conception.porte_calepinage import toit_avec_hors_chaine
        toit = toit_avec_hors_chaine(toit, lu)  # D-ACAL-275 : les panneaux hors chaîne, comme l'écrivain
        from .conception.moteur import consommation_imposee
        from .conception.porte_calepinage import designations_du_calepinage
        imposes = designations_du_calepinage(company, calepinage_id, lu) or None
        # Reste d'ACAL2020 — le relevé collé, relu par LA MÊME porte que l'écrivain (niveau 15) ;
        # bascule 15 (budget de requêtes) : sur le calepinage déjà lu ci-dessus, jamais relu.
        lead, _conso = consommation_imposee(lead, company, calepinage_id, lu=lu)
    from .conception.porte_calepinage import phase_saisie_lue
    with reglages_lus_sans_creer(company):  # lot 41 : la phase saisie du calepinage déjà lu, jamais relu
        return empreinte_conception(entrees_pour(lead, company, toit=toit, phase_saisie=phase_saisie_lue(lu)),
                                    imposes)


def _perimee(version, lu=_NON_LU):
    """ADEV140 — ``True`` quand les entrées du porteur ne sont plus celles de
    la version ; la relance (``conception/receivers.py::mettre_en_file``,
    dédupliquée) part alors une fois. Une lecture illisible ne dit rien."""
    import logging

    from .conception.receivers import mettre_en_file

    try:
        actuelle = _empreinte_des_entrees(version, lu)
    except RecursionError:
        raise  # lot 93 (R2) : une boucle se voit, elle ne se relance pas
    except Exception:  # noqa: BLE001 — une lecture ne tombe jamais pour le filet (D-ENF22-BLE001)
        logging.getLogger(__name__).warning('ADEV140 : empreinte des entrées illisible (conception #%s)',
                                            version.pk, exc_info=True)
        return False
    if actuelle is None or actuelle == version.empreinte:
        return False
    mettre_en_file(version.company_id, lead_id=version.lead_id,
                   calepinage_id=None if version.lead_id else version.calepinage_id, origine='filet', champs=[])
    return True


#: Relecture E6 m3 — une version rangée AVANT les verdicts (ACAL2016) : rien n'est jugé.
MOTIF_A_RECALCULER = 'conception à recalculer'


def coupure_longueurs_saisies():
    """P102-03 — le jour (``datetime.date``) à partir duquel un calcul compte les longueurs de liaison saisies
    (``domain.regles_calcul.COUPURE_LONGUEURS_SAISIES``). Lecture pure, pour le DIRE à l'écran."""
    from datetime import date

    from .domain.regles_calcul import COUPURE_LONGUEURS_SAISIES

    return date(*COUPURE_LONGUEURS_SAISIES)


def verdicts_pour_le_calepinage(company, conception, pose):
    """Relecture E6 M4 + m3 — ``(verdicts | None, note, a_recalculer)`` que « Prêt à
    envoyer ? » montre pour la POSE ``pose`` (``{nb_panneaux, kwc, ratio, onduleur_produit,
    onduleur_provenance, onduleur_designation, chaines}``, lue par le calepinage) face à la
    conception servie ``conception`` (forme du contrat) :

    * même nombre de panneaux : le verdict RANGÉ, tel quel ;
    * nombre différent (au niveau 14 la pose n'est pas une entrée du moteur) : LA MÊME
      règle, par la porte du moteur (``porte_calepinage.verdicts_electriques``, celle qui a
      produit le verdict rangé — aucune seconde règle, aucun seuil copié), pour le compte
      et le matériel de la pose ; ``note`` dit pour quoi il est jugé ;
    * version rangée sans ``verdicts`` (d'avant leur calcul) : ``a_recalculer`` et UNE
      relance part en file (le filet ADEV140) — jamais « Compléter la fiche technique »."""
    from .conception.porte_calepinage import verdicts_electriques
    from .conception.receivers import mettre_en_file

    valeurs = (conception.get('valeurs') or {}).get(conception.get('option_retenue')) or {}
    if 'verdicts' not in valeurs:
        if conception.get('lead'):
            mettre_en_file(company.pk, lead_id=conception['lead'], origine='filet', champs=[])
        return None, '', True
    verdicts = (valeurs.get('verdicts') or {}).get('valeur') or {}
    nombre, posees = (valeurs.get('nb_panneaux') or {}).get('valeur'), (pose or {}).get('nb_panneaux')
    kwc_conception = (valeurs.get('puissance_kwc') or {}).get('valeur')
    # T4-X3-009 — même compte mais autre puissance de module (8 × 710 W contre 8 × 550 W) : autre pose.
    meme_pose = posees == nombre and not _autre_puissance(kwc_conception, (pose or {}).get('kwc'))
    # ACAL2016 — option retenue sans conception électrique (``non_calcule`` : bâtie pour l'autre option) :
    # la pose est jugée par la même porte, même à compte égal.
    sans_verdict = bool(verdicts.get('non_calcule'))
    onduleurs = (valeurs.get('onduleurs') or {}).get('valeur') or []
    produit = (pose or {}).get('onduleur_produit')
    # Lot 59 (rejeu 25) — l'onduleur désigné à la main n'est pas celui que le moteur a gardé (décision E6 B2) :
    # le verdict rangé est celui de l'onduleur du moteur, la pose est jugée sur LE SIEN.
    moteur = _onduleur_du_moteur(onduleurs, produit)
    if not posees or nombre is None or (meme_pose and not sans_verdict and not moteur) or pose.get('ratio') is None:
        return verdicts, '', False
    lignes = ([o for o in onduleurs if o.get('produit') == produit]
              or ([{'produit': produit, 'designation': None, 'quantite': 1}] if produit else onduleurs))
    design = {'ratio_dc_ac': pose['ratio'], 'chaines': pose.get('chaines') or [],
              'materiel': {'onduleur': {'designation': lignes[0].get('designation') if lignes else None}}}
    jugees = verdicts_electriques(company, design, lignes, pose.get('kwc'))
    if jugees is None:
        return verdicts, '', False
    notes = [] if meme_pose else ['jugé pour la pose : %d panneaux — la conception du lead en compte %s'
                                  % (posees, _compte_de_la_conception(nombre, kwc_conception))]
    if moteur:
        notes.append(_note_de_l_onduleur_juge(pose, moteur))
    return dict(jugees, non_calcule=None), ' ; '.join(notes), False


#: Lot 69 (onduleur-sol, relecture) — d'où vient l'onduleur jugé, lu par ``calepinage`` AVANT l'aplatissement
#: ``devis`` → ``moteur`` (``pose['onduleur_origine']``) : chaque provenance dit sa vérité.
ORIGINES_DE_L_ONDULEUR = {
    'designe': 'désigné',
    'repris': 'repris de l’original',
    'devis': 'celui du devis lié',
    'moteur': 'proposé par le calcul',
}


def _note_de_l_onduleur_juge(pose, conception):
    """P102-04 — l'onduleur RETENU par le calepinage est le seul jugé, et la phrase le nomme comme la carte
    Onduleur, avec son origine (``onduleur_origine`` ; sans elle, la provenance ``explicite`` dit « désigné »).
    ``conception`` : le nom de l'onduleur de la conception du lead ; s'il est autre, l'écart est dit avec le geste
    qui l'accorde, jamais « le calcul aurait retenu » (deux calculs semblaient se contredire)."""
    origine = pose.get('onduleur_origine')
    if origine not in ORIGINES_DE_L_ONDULEUR:
        origine = 'designe' if pose.get('onduleur_provenance') == 'explicite' else 'moteur'
    nom = pose.get('onduleur_designation')
    qui = 'jugé pour l’onduleur retenu ici%s, %s' % (' : « %s »' % nom if nom else '', ORIGINES_DE_L_ONDULEUR[origine])
    if conception == nom:
        return qui
    return ('%s ; onduleur de la conception du lead : « %s » ; pour en changer : carte Onduleur de l’étape Électrique'
            % (qui, conception))


def _onduleur_du_moteur(onduleurs, produit):
    """Lot 59 — le nom de l'onduleur de la conception quand la pose en porte un AUTRE (désigné à la main,
    écarté par le moteur), ``''`` sinon : sans onduleur résolu ou sans ligne servie, rien n'est comparé."""
    if not produit or not onduleurs or any(o.get('produit') == produit for o in onduleurs):
        return ''
    return onduleurs[0].get('designation') or 'un autre onduleur'


def _autre_puissance(kwc_conception, kwc_pose):
    """T4-X3-009 — vrai quand les deux puissances sont connues et diffèrent (au centième de kWc)."""
    return kwc_conception is not None and kwc_pose is not None and abs(float(kwc_conception) - float(kwc_pose)) >= 0.01


def _compte_de_la_conception(nombre, kwc):
    """T4-X3-009 — « 8 de 550 W » : le compte de la conception NOMME son panneau (jamais un « 8 » nu
    à côté de panneaux d'une autre puissance) ; sans puissance servie, le compte seul, comme avant."""
    if not kwc or not nombre:
        return '%d' % nombre
    return '%d de %s W' % (nombre, '{:g}'.format(round(float(kwc) * 1000 / nombre)))


def _devis_envoye_du_lead(version):
    """Le devis ENVOYÉ (ou accepté), actif, le plus récent du lead."""
    from .models import Devis
    return (Devis.objects.filter(company_id=version.company_id, lead_id=version.lead_id, is_active=True,
                                 statut__in=(Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE))
            .defer(*BLOCS_LOURDS).order_by('-pk').first())


def manques_du_moteur(lead):
    """``[{champ, label}]`` : le lieu (refus ``localisation_inconnue``), puis
    les groupes requis du devis automatique (``crm.selectors.
    champs_devis_auto_manquants``, la garde que le moteur applique). Liste vide
    = le moteur peut calculer ; rien n'est calculé ici."""
    from apps.crm.selectors import champs_devis_auto_manquants

    from .conception.moteur import refus_localisation
    from .conception.service import libelle_champ

    if lead is None:
        return []
    manques = []
    refus = refus_localisation(lead)
    if refus is not None:
        manques.append({'champ': refus['champ'], 'label': libelle_champ(lead, refus['champ'])})
    vus = {m['champ'] for m in manques}
    return manques + [{'champ': m['champ'], 'label': m['label']} for m in champs_devis_auto_manquants(lead)
                      if m['champ'] not in vus]


def ecart_devis(devis, *, retenue=None):
    """``[{valeur, devis, conception, devis_ref, reviser_possible,
    mise_a_jour_proposee, courante_refusee}]`` — chaque valeur de
    :data:`VALEURS_COMPAREES` qui diffère entre ``devis`` (lu tel qu'il est
    FIGÉ : ``selectors_calepinage.conception_retenue_du_devis``, rien n'est
    recalculé ni écrit) et la DERNIÈRE version COMPLÈTE de son lead, pour
    l'option que le devis a retenue. ADEV146 (relecture m5) : une version
    courante en REFUS ne fait pas disparaître l'écart — il reste comparé à la
    dernière version complète et ``courante_refusee`` le dit. ``reviser_possible`` : la révision existe
    pour ce devis (actif, pas un brouillon — ``domain/revision.py``) ;
    ``mise_a_jour_proposee`` (ADEV148) : un brouillon actif RETOUCHÉ, né d'une
    version plus ancienne, propose « Mettre à jour » (rien n'est écrit ici).
    Vide sans devis, sans lead, sans conception. ``retenue`` : la conception retenue du
    devis déjà lue par l'appelant (relecture E5, coût des requêtes : jamais relue)."""
    from django.db.models import Q

    from .models import ConceptionLead, Devis
    from .selectors_calepinage import conception_retenue_du_devis

    if devis is None or not devis.lead_id:
        return []
    # UNE lecture : la dernière version complète et la courante (relecture E5, coût des requêtes).
    lues = list(ConceptionLead.objects.filter(company_id=devis.company_id, lead_id=devis.lead_id)
                .filter(Q(etat=ConceptionLead.Etat.COMPLET) | Q(courante=True))
                .only('pk', 'etat', 'courante', 'version', 'valeurs', 'option_retenue').order_by('-version'))
    version = next((v for v in lues if v.etat == ConceptionLead.Etat.COMPLET), None)
    courante_refusee = any(v.courante and v.etat == ConceptionLead.Etat.REFUS for v in lues)
    if version is not None and retenue is None:
        retenue = conception_retenue_du_devis(devis)
    elif version is None:
        retenue = None
    if not retenue:
        return []
    module = retenue.get('module') or {}
    du_devis = {'nb_panneaux': module.get('quantite'), 'module': module.get('designation'),
                'nombre_onduleurs': sum(o.get('quantite') or 0 for o in retenue.get('onduleurs') or []) or None,
                'production_annuelle': retenue.get('production_annuelle_kwh')}
    valeurs = version.valeurs.get(retenue.get('option')) or version.valeurs.get(version.option_retenue) or {}
    revisable = bool(devis.is_active) and devis.statut != Devis.Statut.BROUILLON
    proposee = _mise_a_jour_proposee(devis, version)
    ecarts = []
    for cle in VALEURS_COMPAREES:
        a, b = du_devis.get(cle), (valeurs.get(cle) or {}).get('valeur')
        if a is None or b is None or _egales(a, b):
            continue
        ecarts.append({'valeur': cle, 'devis': _lisible(a), 'conception': _lisible(b), 'devis_ref': devis.reference,
                       'reviser_possible': revisable, 'mise_a_jour_proposee': proposee,
                       'courante_refusee': courante_refusee})
    return ecarts


def _mise_a_jour_proposee(devis, version):
    from .conception.brouillons import motif_de_garde
    from .models import Devis
    nee_de = (devis.conception_source or {}).get('version')
    return bool(devis.statut == Devis.Statut.BROUILLON and devis.is_active and nee_de is not None
                and nee_de < version.version and motif_de_garde(devis))


def _nombre(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def _egales(a, b):
    """Deux nombres au kWh / à l'unité près ; sinon égalité stricte."""
    x, y = _nombre(a), _nombre(b)
    if x is not None and y is not None:
        return round(x) == round(y)
    return a == b


def _lisible(valeur):
    nombre = _nombre(valeur)
    if nombre is None:
        return valeur
    return int(round(nombre)) if not isinstance(valeur, bool) else valeur


def champs_entrees(marche):
    """Les colonnes du lead entrées du moteur pour ``marche`` (``KeyError``
    pour un marché inconnu) : ce que l'émetteur ``lead_entrees_modifiees``
    surveille (ALEA68)."""
    from .conception.champs import champs_pour
    return champs_pour(marche)


def garde_ce_qui_est_signe(devis):
    """Relais de l'UNIQUE porte « un devis signé ne change jamais » (``horaire.etude_du_rendu``) pour le calepinage :
    accepté, avec ou sans signature électronique
    (``selectors_calepinage.devis_est_signe`` n'est que la signature en ligne)."""
    from apps.ventes.horaire.etude_du_rendu import garde_ce_qui_est_signe as lire
    return lire(devis)
