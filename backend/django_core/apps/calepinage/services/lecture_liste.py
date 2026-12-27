"""Ce que la LISTE des calepinages lit SANS rien recalculer : kWc posé, production
annuelle déjà enregistrée, effectifs par statut.

* ``kwc`` — le MÊME calcul que la présentation et les exports
  (``mesures.mesures_du_document`` : la fiche du module de chaque pan du document,
  puis — quand elle décrit CE document, même nombre de modules — le bloc ``pose`` du
  résultat enregistré, lu EN SQL comme le P50). Sans cette seconde lecture, un document
  dont les pans ne portent pas de puissance de module (documents anciens) n'avait aucun
  kWc sur sa carte alors que la simulation le connaît. ``None`` quand rien ne le dit.
* ``production_kwh_an`` — le P50 déjà ENREGISTRÉ par la dernière simulation
  (``resultat.production.total.p50_kwh``), extrait EN SQL : la liste ne charge jamais ``resultat``
  (série horaire, ACAL122). Il n'est plus servi dès qu'un signe RANGÉ le contredit : un autre nombre
  de modules ou un autre kWc que le document, (ACAL2070) une pose simulée
  (``comparaison.CLE_EMPREINTE_POSE``) qui n'est plus le ``layout_hash``, une autre version du
  calcul, ou (:func:`_simulation_a_jour`) une saisie électrique, des pertes ou un réglage de la société
  changés depuis le calcul — empreintes par partie comparées, JAMAIS une conception recomposée.
  ``production_nature`` dit ce que la valeur est (:func:`production_servie`).
* CE QUE LA LISTE NE JUGE PAS, parce qu'il faudrait recomposer la conception de chaque ligne : un
  matériel qui serait retenu AUTREMENT aujourd'hui (catalogue, fiche technique, lead, brouillon ou
  onduleur du devis lié), le site et sa météo, la facture du lead. Un P50 que rien de rangé ne
  contredit n'est donc JAMAIS dit « à jour » : il est ``simulation_non_verifiee`` et servi avec la
  date de son calcul (``production_calculee_le``). L'ouverture du dossier (``GET resultat/``, empreinte
  complète) juge ; son verdict est rangé (:func:`ranger_jugement`) et la liste le répète.
* ``compteurs_statut`` / ``compteurs_etape`` — les calepinages visibles, comptés par statut
  DÉRIVÉ et par étape commerciale en UNE requête groupée (mêmes annotations que les filtres
  ``?statut=`` et ``?etape_commerciale=``).
* ``points_a_regler`` (ACAL1333) — le DERNIER verdict « Prêt à envoyer ? » rangé par
  la lecture complète (:func:`ranger_verdict`), lu sur la colonne déjà chargée
  (:func:`verdict_range`) : la liste ne lance aucun contrôle.
"""
from __future__ import annotations

import hashlib
import json
from types import SimpleNamespace

from django.db.models import Count
from django.utils.dateparse import parse_datetime

from core import cache as cache_societe

from ..selectors import ETAPES_COMMERCIALES, annoter_etape_commerciale
from .approbation import annoter_statut_derive
from .comparaison import CLE_EMPREINTE_POSE, pose_simulee_perimee
from .fraicheur import NATURE_SIMULATION_NON_VERIFIEE, NATURE_SIMULATION_PERIMEE, nature_de_la_simulation
from .valeurs import nombre

#: Le nom que la liste des calepinages donne à chaque filtre (CalepinageList.jsx) :
#: la phrase de refus le reprend ; la CLÉ du corps de refus reste le paramètre.
LIBELLES_FILTRES = {'lead': 'Lead', 'client': 'Client',
                    'responsable': 'Responsable'}


#: Les statuts dérivés servis (``approbation.STATUT_*``), dans l'ordre des puces.
STATUTS_COMPTES = ('brouillon', 'valide', 'perime', 'refuse')

_ATTR_P50 = '_liste_p50_texte'
_ATTR_PERIODE = '_liste_periode_texte'
_ATTR_MODULES_SIMULES = '_liste_modules_simules_texte'
_ATTR_KWC_SIMULE = '_liste_kwc_simule_texte'
_ATTR_KWC_PRODUCTION = '_liste_kwc_production_texte'
_ATTR_EMPREINTE_POSE = '_liste_empreinte_pose_simulee'
_ATTR_HASH_SIMULATION = '_liste_hash_simulation'
_ATTR_PRODUCTION = '_liste_production_servie'
_ATTR_VERSION_SIMULATION = '_liste_version_simulation'
_ATTR_CALCULE_LE = '_liste_simulation_calculee_le'
_ATTR_PARTIES = '_liste_parties_simulees'
_ATTR_ENTREE = '_liste_entree_electrique'
_ATTR_RACCORDEMENT = '_liste_raccordement_saisi'
_ATTR_DOCUMENT = '_liste_empreinte_document'
_ATTR_DOCUMENT_DEVIS = '_liste_empreinte_document_devis'
_ATTR_APERCU = '_liste_apercu_toit'
_ATTR_CLE_RESUME = '_liste_cle_du_resume'

#: Les colonnes lourdes que la requête de liste ne charge pas : aucune n'est affichée telle quelle.
COLONNES_LOURDES = (
    'resultat', 'roof_layout', 'brouillons_atelier', 'dernier_balayage', 'custom_data', 'meteo_retirees',
    'devis__roof_layout', 'devis__electrical_design', 'devis__conception_source', 'devis__pdf_render_meta')

#: Durée du résumé d'une ligne (:func:`_cle_du_resume`). Ce n'est PAS elle qui le tient à jour : sa
#: clé porte tout ce dont il dépend. Elle borne seulement la place prise et un changement de code.
DUREE_RESUME_S = 24 * 3600

#: Durée du verdict rendu à l'ouverture du dossier (:func:`ranger_jugement`). Passé ce délai, la ligne
#: redevient « non vérifiée » avec sa date : on perd une information, jamais on n'en affirme une fausse.
DUREE_JUGEMENT_S = 90 * 24 * 3600


def annoter(queryset):
    """La requête de liste sans ses colonnes lourdes (:data:`COLONNES_LOURDES`). Les valeurs
    rangées dans ``resultat`` sont extraites par :func:`precharger_la_page`, pour les SEULES lignes de
    la page : posées ici, elles seraient calculées avant le tri pour toutes les lignes filtrées."""
    return queryset.defer(*COLONNES_LOURDES)


def _chemins():
    """Où chaque valeur rangée se lit dans ``resultat`` : ``{attribut: (chemin, lue en JSON ?)}``."""
    from .electrique import CLE_ENTREE, CLE_SIMULATION
    from .raccordement import CLE_SAISIE

    return {_ATTR_P50: (('production', 'total', 'p50_kwh'), False),
            _ATTR_PERIODE: (('production', 'total', 'periode_kwh'), False),
            _ATTR_KWC_PRODUCTION: (('production', 'total', 'kwc'), False),
            _ATTR_MODULES_SIMULES: (('pose', 'total_modules'), False),
            _ATTR_KWC_SIMULE: (('pose', 'kwc'), False),
            _ATTR_EMPREINTE_POSE: ((CLE_EMPREINTE_POSE,), False),
            _ATTR_HASH_SIMULATION: ((CLE_SIMULATION, 'hash_entree'), False),
            _ATTR_VERSION_SIMULATION: ((CLE_SIMULATION, 'version_simulation'), False),
            _ATTR_CALCULE_LE: ((CLE_SIMULATION, 'calcule_le'), False),
            _ATTR_PARTIES: ((CLE_SIMULATION, 'parties'), True),
            _ATTR_ENTREE: ((CLE_ENTREE,), True),
            _ATTR_RACCORDEMENT: ((CLE_SAISIE,), True)}


def _lire_les_extraits(company, pks):
    """``{pk: {attribut: valeur}}`` des calepinages ``pks`` de ``company``, en UNE requête.

    ACAL2173 (lot 90) — ``resultat`` porte la série horaire (plusieurs Mo) : chaque ``resultat -> clé`` écrit
    dans une requête le décompresse ENTIER, douze fois par ligne simulée. ``jsonb_to_record`` l'ouvre une fois
    et n'en rend que les clés demandées ; les valeurs se lisent dans ces petits blocs."""
    from django.db import connection

    from ..models import Calepinage

    chemins = _chemins()
    racines = sorted({chemin[0] for chemin, _json in chemins.values()})
    nom = connection.ops.quote_name
    colonnes, params = [], []
    for chemin, en_json in chemins.values():
        colonnes.append('r.%s %s %%s::text[]' % (nom(chemin[0]), '#>' if en_json else '#>>'))
        params.append(list(chemin[1:]))
    devis = Calepinage._meta.get_field('devis').remote_field.model._meta.db_table
    requete = (
        'SELECT c.id, {colonnes}, md5(c.roof_layout::text), md5(d.roof_layout::text) FROM {table} c '
        'LEFT JOIN {devis} d ON d.id = c.devis_id '
        "LEFT JOIN LATERAL jsonb_to_record(CASE WHEN jsonb_typeof(c.resultat) = 'object' THEN c.resultat END) "
        'AS r({racines}) ON true WHERE c.company_id = %s AND c.id = ANY(%s)').format(
            colonnes=', '.join(colonnes), table=nom(Calepinage._meta.db_table), devis=nom(devis),
            racines=', '.join('%s jsonb' % nom(racine) for racine in racines))
    with connection.cursor() as curseur:
        curseur.execute(requete, [*params, company.pk, list(pks)])
        lues = curseur.fetchall()
    noms = [*chemins, _ATTR_DOCUMENT, _ATTR_DOCUMENT_DEVIS]
    en_json = {attribut for attribut, (_chemin, json_) in chemins.items() if json_}
    return {pk: {attribut: json.loads(valeur) if attribut in en_json and isinstance(valeur, str) else valeur
                 for attribut, valeur in zip(noms, valeurs)}
            for pk, *valeurs in lues}


def _poser_les_extraits(lignes, company):
    """Pose sur chaque ligne de ``lignes`` (``{pk: calepinage}``) ce que :func:`_lire_les_extraits` rend."""
    for pk, extraits in _lire_les_extraits(company, lignes).items():
        for nom, valeur in extraits.items():
            setattr(lignes[pk], nom, valeur)


def _positif(texte):
    """La lecture du module (``valeurs.nombre``), réservée aux valeurs > 0 : ni NaN ni 0 inventé."""
    valeur = nombre(texte)
    return valeur if valeur is not None and valeur > 0 else None


def _mesures(calepinage):
    """``mesures_du_document`` du document stocké, lu UNE fois par ligne."""
    memo = getattr(calepinage, '_liste_mesures', None)
    if memo is None:
        from .mesures import mesures_du_document

        document = getattr(calepinage, 'roof_layout', None)
        pose = {'total_modules': _positif(getattr(calepinage, _ATTR_MODULES_SIMULES, None)),
                'kwc': _positif(getattr(calepinage, _ATTR_KWC_SIMULE, None))}
        resultat = {'pose': pose} if all(v is not None for v in pose.values()) else None
        memo = (mesures_du_document(document, resultat)
                if isinstance(document, dict) and document else {})
        try:
            calepinage._liste_mesures = memo
        except AttributeError:  # objet figé : pas de mémo, rien de faux
            pass
    return memo


def _kwc_simule(calepinage):
    """ACAL1309 — le kWc de la simulation rangée : ``pose.kwc``, à défaut ``production.total.kwc``."""
    return (_positif(getattr(calepinage, _ATTR_KWC_SIMULE, None))
            or _positif(getattr(calepinage, _ATTR_KWC_PRODUCTION, None)))


def _autre_toit(calepinage):
    """La simulation rangée a posé un autre nombre de modules que le document."""
    simules = _positif(getattr(calepinage, _ATTR_MODULES_SIMULES, None))
    poses = _mesures(calepinage).get('modules')
    return simules is not None and poses is not None and int(simules) != int(poses)


def kwc_pose(calepinage):
    """kWc du document de pose, arrondi au centième ; ACAL1309 — document sans fiche : le
    kWc de la simulation rangée (sauf autre toit) ; ``None`` s'il est inconnu."""
    mesures = _mesures(calepinage)
    kwc = mesures.get('kwc')
    if not (isinstance(kwc, (int, float)) and kwc > 0) and mesures.get('modules') and not _autre_toit(calepinage):
        kwc = _kwc_simule(calepinage)
    return round(float(kwc), 2) if isinstance(kwc, (int, float)) and kwc > 0 else None


def _simulation_a_jour(calepinage):
    """Vrai quand rien de ce qui est RANGÉ ne contredit la simulation : les empreintes par partie de
    son en-tête (``resultat.simulation.parties``) comparées à celles des saisies d'aujourd'hui,
    pour les parties qui se lisent sans composer : saisie électrique et raccordement, pertes,
    réglages de la société (:func:`_parties_du_jour`). Sans empreinte ni parties rangées (résultat
    ancien) : un doute ne rougit pas. Les autres parties : voir l'en-tête du module."""
    rangees = getattr(calepinage, _ATTR_PARTIES, None)
    if not getattr(calepinage, _ATTR_HASH_SIMULATION, None) or not isinstance(rangees, dict):
        return True
    return all(rangees.get(nom, valeur) == valeur for nom, valeur in _parties_du_jour(calepinage).items())


def _parties_du_jour(calepinage):
    """``{electrique, pertes, reglages}`` : les MÊMES empreintes que ``simulation.empreinte_et_parties``
    (même fonction, mêmes clés de charge), sur les saisies extraites EN SQL. Les réglages de la
    société sont lus une fois par page."""
    from ..selectors import lu_pour_la_page
    from .batterie import heures_tarif_societe
    from .electrique import CLE_ENTREE, _options_entree, entree_stockee, parametres_societe
    from .limites_livraison import saisie_pour_simulation
    from .profil_depart import sections_pour_l_empreinte
    from .raccordement import CLE_SAISIE, saisie_du_calepinage
    from .simulation import ENTREES_ELECTRIQUES_SIMULEES, SECTIONS_REGLAGES_SIMULEES, _parties_de_la_charge

    saisi = SimpleNamespace(resultat={CLE_ENTREE: getattr(calepinage, _ATTR_ENTREE, None),
                                      CLE_SAISIE: getattr(calepinage, _ATTR_RACCORDEMENT, None)})
    donnees = entree_stockee(saisi)
    reglages = lu_pour_la_page(('liste_reglages', str(calepinage.company_id)),
                               lambda: parametres_societe(calepinage))
    parties = _parties_de_la_charge({
        'postes': calepinage.pertes or [],
        'reglages': sections_pour_l_empreinte(reglages, SECTIONS_REGLAGES_SIMULEES),
        'tou_heures': heures_tarif_societe(calepinage.company),
        'entree': {cle: donnees[cle] for cle in ENTREES_ELECTRIQUES_SIMULEES
                   if donnees.get(cle) is not None and donnees[cle] != []},
        'options': _options_entree(donnees),
        'raccordement': saisie_pour_simulation(saisie_du_calepinage(saisi))})
    return {nom: parties[nom] for nom in ('electrique', 'pertes', 'reglages')}


def _autre_version(calepinage):
    """P93-02 — simulation rangée sous une AUTRE version du calcul : l'empreinte du jour porte la
    version, elle ne peut plus être égale. Périmée sans rien recomposer. Version absente : on juge."""
    from .simulation import VERSION_SIMULATION

    rangee = getattr(calepinage, _ATTR_HASH_SIMULATION, None)
    version = getattr(calepinage, _ATTR_VERSION_SIMULATION, None)
    return (bool(rangee) and isinstance(version, str) and bool(version)
            and version != VERSION_SIMULATION)


def _perimee_sans_jugement(calepinage):
    """Lot 73 (E2) — la ligne est déjà périmée par sa POSE (autre toit, pose modifiée, autre kWc)
    ou par la version du calcul : ses parties ne sont pas comparées."""
    if _autre_version(calepinage) or _autre_toit(calepinage) or pose_simulee_perimee(
            getattr(calepinage, _ATTR_EMPREINTE_POSE, None), getattr(calepinage, 'layout_hash', None)):
        return True
    simule, carte = _kwc_simule(calepinage), kwc_pose(calepinage)
    return simule is not None and carte is not None and round(simule, 2) != carte


def precharger_la_page(lignes, company):
    """Sous ``selectors.page_de_liste`` (ouvert par la liste), ce que les lignes de la page servent, en
    une requête bornée société (:func:`_lire_les_extraits`) ; puis le résumé de chaque ligne (panneaux, kWc,
    aperçu, badge du devis) relu du cache. Les SEULES lignes sans résumé — premier affichage, ou
    conception, devis ou simulation changés — chargent leur document, en une seconde requête ;
    :func:`ranger_les_resumes` le range une fois la page composée."""
    from ..models import Calepinage

    if company is None or getattr(company, 'pk', None) is None:
        return
    lignes = {ligne.pk: ligne for ligne in lignes
              if getattr(ligne, 'pk', None) is not None and str(ligne.company_id) == str(company.pk)}
    if not lignes:
        return
    de_la_page = Calepinage.objects.filter(company=company, pk__in=list(lignes)).order_by()
    _poser_les_extraits(lignes, company)
    sans_resume = []
    for ligne in lignes.values():
        ligne.company = company
        cle = _cle_du_resume(ligne)
        resume = cache_societe.get(company.pk, cle)
        if isinstance(resume, dict):
            ligne._liste_mesures, ligne._calx390_peremption = resume['mesures'], resume['peremption']
            setattr(ligne, _ATTR_APERCU, resume['apercu'])
        else:
            setattr(ligne, _ATTR_CLE_RESUME, cle)
            sans_resume.append(ligne.pk)
    if not sans_resume:
        return
    for pk, document, du_devis in (de_la_page.filter(pk__in=sans_resume)
                                   .values_list('pk', 'roof_layout', 'devis__roof_layout')):
        lignes[pk].roof_layout = document
        if _devis_de_la_ligne(lignes[pk]) is not None:
            lignes[pk].devis.roof_layout = du_devis


def _devis_de_la_ligne(ligne):
    """Le devis lié DÉJÀ chargé par la liste, ou ``None`` (aucun, ou d'une autre société)."""
    devis = ligne.devis if ligne.devis_id else None
    return devis if devis is not None and devis.company_id == ligne.company_id else None


def _cle_du_resume(ligne):
    """La clé du résumé : l'empreinte de TOUT ce dont il dépend — le document du calepinage et la copie
    du devis (empreintes calculées EN SQL sur la colonne), la pose simulée, le devis, ses lignes et
    leurs produits. Une écriture, par quelque porte que ce soit, change la clé : rien à invalider."""
    def valeurs(objet):
        differes = objet.get_deferred_fields()
        return [str(getattr(objet, champ.attname)) for champ in objet._meta.concrete_fields
                if champ.attname not in differes]

    porte = [ligne.pk, ligne.layout_hash,
             *(getattr(ligne, nom, None) for nom in (_ATTR_DOCUMENT, _ATTR_MODULES_SIMULES, _ATTR_KWC_SIMULE))]
    devis = _devis_de_la_ligne(ligne)
    if devis is not None:
        porte += [getattr(ligne, _ATTR_DOCUMENT_DEVIS, None), valeurs(devis)]
        for vendue in devis.lignes.all():
            porte += [valeurs(vendue), valeurs(vendue.produit) if vendue.produit_id else None]
    return 'calepinage.liste.resume:' + hashlib.sha256(repr(porte).encode('utf-8')).hexdigest()


def ranger_les_resumes(lignes):
    """Range le résumé des lignes que la page vient de composer (:func:`precharger_la_page`)."""
    for ligne in lignes:
        cle = getattr(ligne, _ATTR_CLE_RESUME, None)
        peremption = getattr(ligne, '_calx390_peremption', None)
        if cle and peremption is not None:
            mesures = _mesures(ligne)
            cache_societe.set(ligne.company_id, cle, {
                'mesures': {nom: mesures.get(nom) for nom in ('modules', 'kwc')},
                'peremption': peremption, 'apercu': apercu_toit(ligne)}, DUREE_RESUME_S)


def _cle_du_jugement(pk, empreinte, calcule_le):
    """La clé du verdict : la simulation jugée (son empreinte ET son instant). Une nouvelle simulation,
    même aux mêmes entrées, n'hérite d'aucun verdict : rien à invalider."""
    return 'calepinage.liste.jugement:%s:%s' % (
        pk, hashlib.sha256(repr((str(empreinte), str(calcule_le or ''))).encode('utf-8')).hexdigest())


def ranger_jugement(calepinage, servi):
    """Range le verdict de l'empreinte ENTIÈRE que ``GET resultat/`` sert : la ``production_nature`` de
    ``servi`` (``fraicheur.avec_nature``), telle quelle, jamais jugée une seconde fois. Sans simulation
    empreintée, rien n'a été jugé : rien n'est rangé. Best-effort (cache par société), aucune requête SQL."""
    from .electrique import CLE_SIMULATION

    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    en_tete = resultat.get(CLE_SIMULATION)
    if not isinstance(en_tete, dict) or not en_tete.get('hash_entree'):
        return
    cache_societe.set(
        calepinage.company_id, _cle_du_jugement(calepinage.pk, en_tete['hash_entree'], en_tete.get('calcule_le')),
        {'nature': servi['production_nature']}, DUREE_JUGEMENT_S)


def _jugee_perimee(calepinage):
    """Vrai quand la dernière ouverture du dossier a dit CETTE simulation périmée. Un verdict « à jour »
    ne vaut que pour l'instant où il a été rendu (le catalogue ou le lead ont pu changer depuis) : il lève un
    ancien « périmée », il ne rend jamais la ligne « à jour »."""
    empreinte = getattr(calepinage, _ATTR_HASH_SIMULATION, None)
    societe, pk = getattr(calepinage, 'company_id', None), getattr(calepinage, 'pk', None)
    if not empreinte or societe is None or pk is None:
        return False
    juge = cache_societe.get(
        societe, _cle_du_jugement(pk, empreinte, getattr(calepinage, _ATTR_CALCULE_LE, None)))
    # ``perimee`` : la forme d'avant R104-3, encore en cache jusqu'à :data:`DUREE_JUGEMENT_S`.
    return isinstance(juge, dict) and (juge.get('nature') == NATURE_SIMULATION_PERIMEE
                                       or juge.get('perimee') is True)


def production_servie(calepinage):
    """``(p50, nature)`` de la carte, jugés UNE fois par ligne ; la nature est dite par la fonction de
    ``GET resultat/`` (:func:`fraicheur.nature_de_la_simulation`).

    * ``(p50, 'simulation_non_verifiee')`` — le P50 enregistré, que rien de rangé ne contredit ;
      l'empreinte entière n'est pas jugée ici : la carte l'écrit avec sa date
      (:func:`production_calculee_le`) ;
    * ``(None, 'simulation_perimee')`` — un P50 est rangé mais ne décrit plus le dossier (autre
      nombre de modules, autre kWc, pose modifiée, saisie ou réglage changé, ou verdict rendu à
      l'ouverture du dossier) : jamais servi, la carte le dit au lieu de l'afficher comme actuel ;
    * ``(None, 'simulation_non_verifiee')`` — simulée sans P50 annuel (période partielle) ;
    * ``(None, None)`` — aucune simulation lisible (ou ligne non annotée)."""
    memo = getattr(calepinage, _ATTR_PRODUCTION, None)
    if memo is not None:
        return memo
    if not hasattr(calepinage, _ATTR_P50):
        return (None, None)  # ligne non annotée (détail, écriture) : la liste est seule à le servir
    p50 = _positif(getattr(calepinage, _ATTR_P50))
    energie = p50 is not None or any(
        nombre(getattr(calepinage, nom, None)) is not None for nom in (_ATTR_P50, _ATTR_PERIODE))
    nature = nature_de_la_simulation(energie=energie, contredite=(
        (energie or bool(getattr(calepinage, _ATTR_HASH_SIMULATION, None)))
        and (_perimee_sans_jugement(calepinage) or not _simulation_a_jour(calepinage)
             or _jugee_perimee(calepinage))))
    resultat = (int(round(p50)) if p50 is not None and nature == NATURE_SIMULATION_NON_VERIFIEE else None, nature)
    try:
        setattr(calepinage, _ATTR_PRODUCTION, resultat)
    except AttributeError:  # objet figé : pas de mémo, rien de faux
        pass
    return resultat


def nature_rangee(porteur):
    """R104-3-P50 — la nature que la LISTE dit d'une énergie rangée SANS ``hash_entree`` (``resultat/`` n'a
    alors aucune empreinte à juger et ne servait rien) ; ``None`` dans tous les autres cas. Une variante n'est
    pas dans la liste : rien ne la vérifie."""
    from .electrique import CLE_SIMULATION

    resultat = porteur.resultat if isinstance(porteur.resultat, dict) else {}
    en_tete, production = resultat.get(CLE_SIMULATION), resultat.get('production')
    total = production.get('total') if isinstance(production, dict) else None
    if (isinstance(en_tete, dict) and en_tete.get('hash_entree')) or not isinstance(total, dict) or all(
            nombre(total.get(cle)) is None for cle in ('p50_kwh', 'periode_kwh')):
        return None
    if hasattr(porteur, 'calepinage_id'):
        return NATURE_SIMULATION_NON_VERIFIEE
    ligne = type(porteur).objects.filter(company_id=porteur.company_id, pk=porteur.pk).first()
    if ligne is None:
        return None
    _poser_les_extraits({ligne.pk: ligne}, ligne.company)
    return production_servie(ligne)[1]


def production_annuelle(calepinage):
    """P50 enregistré (kWh/an, entier) ; ``None`` sans simulation lisible, quand le
    nombre de modules simulés n'est plus celui du document, (ACAL1309) quand elle a
    été faite à un autre kWc que celui de la carte, (ACAL2070) quand la pose simulée
    n'est plus celle du document, ou (lot 69) quand une saisie ou un réglage a changé
    depuis le calcul, ou que l'ouverture du dossier l'a dit périmé (:func:`production_servie`)."""
    return production_servie(calepinage)[0]


def production_nature(calepinage):
    """``'simulation_non_verifiee'``, ``'simulation_perimee'`` ou ``None`` : ce que ``production_annuelle`` est."""
    return production_servie(calepinage)[1]


def production_calculee_le(calepinage):
    """L'instant (ISO) du calcul dont ``production_annuelle`` sert le P50 ; ``None`` sans P50 servi, ou
    quand l'en-tête rangé n'en porte aucun de lisible (résultat ancien) : jamais une date inventée."""
    if production_annuelle(calepinage) is None:
        return None
    texte = getattr(calepinage, _ATTR_CALCULE_LE, None)
    try:
        return texte if isinstance(texte, str) and parse_datetime(texte) else None
    except ValueError:  # bien formé, mais impossible (mois 13)
        return None


def ranger_verdict(calepinage, reponse):
    """ACAL1333 — range le verdict de la lecture COMPLÈTE de « Prêt à envoyer ? »
    (``pret_a_envoyer.agreger``, sans ``?etape=``) : ``{lu_le, a_regler, bloquants,
    empreinte}``. Écrit par ``update()`` (ni ``updated_at`` ni version ni journal),
    et seulement quand le verdict ou l'empreinte change : relire ne réécrit rien."""
    from django.utils import timezone

    neuf = {'a_regler': int(reponse['nombre_a_regler']),
            'bloquants': int(reponse['nombre_bloquants']),
            'empreinte': calepinage.layout_hash or ''}
    ancien = calepinage.dernier_verdict or {}
    if all(ancien.get(cle) == valeur for cle, valeur in neuf.items()):
        return
    neuf['lu_le'] = timezone.now().isoformat()
    type(calepinage).objects.filter(pk=calepinage.pk).update(dernier_verdict=neuf)
    calepinage.dernier_verdict = neuf


def verdict_range(calepinage):
    """``{points_a_regler, lu_le, perime}`` du verdict rangé, sans aucun contrôle.

    Jamais lu ⇒ trois ``None`` (jamais un 0). Document changé depuis la lecture
    (empreinte différente) ⇒ ``points_a_regler`` ``None`` et ``perime`` vrai."""
    verdict = getattr(calepinage, 'dernier_verdict', None)
    if not isinstance(verdict, dict) or 'a_regler' not in verdict:
        return {'points_a_regler': None, 'lu_le': None, 'perime': None}
    perime = (verdict.get('empreinte') or '') != (calepinage.layout_hash or '')
    points = int(verdict.get('a_regler') or 0) + int(verdict.get('bloquants') or 0)
    return {'points_a_regler': None if perime else points,
            'lu_le': verdict.get('lu_le'), 'perime': perime}


def _contours_geo(document):
    """Les contours ``[(lat, lng)]`` des pans (``zones[].vertices`` en ``[lng, lat]``),
    à défaut le contour du toit (``outline`` en ``[lat, lng]``) ; les points illisibles
    retirés, un contour de moins de trois points ignoré."""
    def lire(brut, ordre):
        points = []
        for point in brut if isinstance(brut, (list, tuple)) else ():
            if isinstance(point, (list, tuple)) and len(point) >= 2:
                a, b = nombre(point[0]), nombre(point[1])
                if a is not None and b is not None:
                    points.append((a, b) if ordre == 'latlng' else (b, a))
        return points if len(points) >= 3 else None

    zones = document.get('zones') if isinstance(document.get('zones'), list) else []
    contours = [c for c in (lire(z.get('vertices'), 'lnglat') for z in zones if isinstance(z, dict)) if c]
    return contours or [c for c in [lire(document.get('outline'), 'latlng')] if c]


def _apercu_du_toit(document):
    """ACAL1334/1335 — ``{viewBox: "0 0 100 100", contours}`` : chaque contour de pan
    projeté à plat (mètres locaux) puis ramené de 0 à 100 dans le cadre COMMUN de tous les
    pans, proportions gardées, y vers le bas ; ``None`` sans contour. Aucun chiffre ajouté."""
    import math

    contours = _contours_geo(document) if isinstance(document, dict) else []
    if not contours:
        return None
    tous = [p for c in contours for p in c]
    lat0 = sum(p[0] for p in tous) / len(tous)
    cosinus = math.cos(math.radians(lat0))
    plats = [[(lng * cosinus, -lat) for lat, lng in c] for c in contours]
    xs, ys = [x for c in plats for x, _ in c], [y for c in plats for _, y in c]
    etendue = max(max(xs) - min(xs), max(ys) - min(ys))
    if not etendue > 0:
        return None
    echelle, marge = 92.0 / etendue, 4.0
    dx = marge + (92.0 - (max(xs) - min(xs)) * echelle) / 2
    dy = marge + (92.0 - (max(ys) - min(ys)) * echelle) / 2
    return {'viewBox': '0 0 100 100',
            'contours': [[[round((x - min(xs)) * echelle + dx, 1), round((y - min(ys)) * echelle + dy, 1)]
                          for x, y in c] for c in plats]}


def apercu_toit(calepinage):
    """L'aperçu du toit de la ligne : celui du résumé, sinon tracé sur le document chargé, UNE fois."""
    if not hasattr(calepinage, _ATTR_APERCU):
        trace = _apercu_du_toit(getattr(calepinage, 'roof_layout', None))
        try:
            setattr(calepinage, _ATTR_APERCU, trace)
        except AttributeError:  # objet figé : pas de mémo, rien de faux
            return trace
    return getattr(calepinage, _ATTR_APERCU)


def effectifs_de_la_liste(lignes):
    """``{(statut dérivé, étape commerciale): n}`` de ``lignes`` — un queryset DÉJÀ borné
    société, vue du responsable, recherche et filtres, SAUF le statut et l'étape : UNE requête
    groupée."""
    groupes = (annoter_etape_commerciale(annoter_statut_derive(lignes)).order_by()
               .values('statut_derive', 'etape_commerciale').annotate(n=Count('id')))
    return {(groupe['statut_derive'], groupe['etape_commerciale']): groupe['n'] for groupe in groupes}


def joindre_les_lignes(lignes):
    """Les lignes de chaque devis de la page chargées d'avance, leur produit joint."""
    from ..selectors_devis import prefetch_lignes_avec_produit  # la porte de ventes (cliquet des imports croisés)

    return lignes.prefetch_related(*prefetch_lignes_avec_produit())


def effectif_filtre(effectifs, statut=None, etape_commerciale=None):
    """Nombre de lignes de :func:`effectifs_de_la_liste` que les deux filtres retiennent
    (vide ou ``None`` : pas de filtre)."""
    return sum(n for (statut_lu, etape_lue), n in effectifs.items()
               if statut in (None, '', statut_lu) and etape_commerciale in (None, '', etape_lue))


def compteurs_des_puces(effectifs):
    """``(compteurs_statut, compteurs_etape)`` servis, sommés sur :func:`effectifs_de_la_liste`."""
    servis = []
    for rang, valeurs in enumerate((STATUTS_COMPTES, ETAPES_COMMERCIALES)):
        comptes = {valeur: 0 for valeur in valeurs}
        for paire, n in effectifs.items():
            comptes[paire[rang]] = comptes.get(paire[rang], 0) + n
        servis.append({'tous': sum(comptes.values()), **comptes})
    return tuple(servis)
