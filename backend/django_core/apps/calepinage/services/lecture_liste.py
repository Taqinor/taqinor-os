"""Ce que la LISTE des calepinages lit SANS rien recalculer : kWc posé, production
annuelle déjà enregistrée, effectifs par statut.

* ``kwc`` — le MÊME calcul que la présentation et les exports
  (``mesures.mesures_du_document`` : la fiche du module de chaque pan du document,
  puis — quand elle décrit CE document, même nombre de modules — le bloc ``pose`` du
  résultat enregistré, lu EN SQL comme le P50). Sans cette seconde lecture, un document
  dont les pans ne portent pas de puissance de module (documents anciens) n'avait aucun
  kWc sur sa carte alors que la simulation le connaît. ``None`` quand rien ne le dit.
* ``production_kwh_an`` — le P50 déjà ENREGISTRÉ par la dernière simulation
  (``resultat.production.total.p50_kwh``). La liste ne charge jamais ``resultat``
  (série horaire, ACAL122) : la valeur est extraite EN SQL (:func:`annoter`),
  aucune requête de plus par ligne. La péremption exacte (empreinte complète)
  coûterait la conception entière de chaque ligne : la liste juge d'abord par les
  signes bon marché qu'elle voit — un nombre de modules poses par la simulation qui n'est
  plus celui du document ⇒ ``None``. ACAL2070 — et la pose simulée NOMMÉE par le résultat
  (``comparaison.CLE_EMPREINTE_POSE``, lue EN SQL) qui n'est plus le ``layout_hash`` du
  document ⇒ ``None`` (la carte n'affiche alors aucune production,
  ``CalepinageList.helpers.js::morceauxMesures``) : jamais le P50 d'une pose modifiée
  depuis. Lot 69 — puis, pour une simulation dont l'en-tête porte son empreinte
  (``resultat.simulation.hash_entree``, lue EN SQL), la MÊME règle que l'étape Résultats :
  l'empreinte de simulation d'AUJOURD'HUI (``electrique.empreinte_simulation_du_jour`` :
  document, matériel, réglages société, site…, sans bâtir la conception ni lancer de calcul)
  comparée à celle rangée. Un matériel ou un réglage changé depuis le calcul ⇒ ``None`` :
  jamais le P50 d'une autre configuration. Coût : une résolution du matériel par ligne qui
  sert encore un P50 (jamais pour une ligne sans simulation, déjà périmée par la pose ou
  sans empreinte rangée). ``production_nature`` dit ce que la valeur est (:func:`production_servie`).
* ``compteurs_statut`` — les calepinages visibles, comptés par statut DÉRIVÉ en UNE
  requête groupée (même annotation que le filtre ``?statut=``).
* ``points_a_regler`` (ACAL1333) — le DERNIER verdict « Prêt à envoyer ? » rangé par
  la lecture complète (:func:`ranger_verdict`), lu sur la colonne déjà chargée
  (:func:`verdict_range`) : la liste ne lance aucun contrôle.
"""
from __future__ import annotations

from django.db.models import Count
from django.db.models.fields.json import KeyTextTransform, KeyTransform

from .approbation import annoter_statut_derive
from .comparaison import CLE_EMPREINTE_POSE, pose_simulee_perimee
from .valeurs import nombre

#: Le nom que la liste des calepinages donne à chaque filtre (CalepinageList.jsx) :
#: la phrase de refus le reprend ; la CLÉ du corps de refus reste le paramètre.
LIBELLES_FILTRES = {'lead': 'Lead', 'client': 'Client',
                    'responsable': 'Responsable'}


#: Les statuts dérivés servis (``approbation.STATUT_*``), dans l'ordre des puces.
STATUTS_COMPTES = ('brouillon', 'valide', 'perime', 'refuse')

_ATTR_P50 = '_liste_p50_texte'
_ATTR_MODULES_SIMULES = '_liste_modules_simules_texte'
_ATTR_KWC_SIMULE = '_liste_kwc_simule_texte'
_ATTR_KWC_PRODUCTION = '_liste_kwc_production_texte'
_ATTR_EMPREINTE_POSE = '_liste_empreinte_pose_simulee'
_ATTR_HASH_SIMULATION = '_liste_hash_simulation'
_ATTR_PRODUCTION = '_liste_production_servie'
_ATTR_RESULTAT_JUGE = '_liste_resultat_du_jugement'
_ATTR_VERSION_SIMULATION = '_liste_version_simulation'

#: ``production_nature`` : ce que ``production_kwh_an`` est.
NATURE_SIMULATION = 'simulation'
NATURE_SIMULATION_PERIMEE = 'simulation_perimee'


def annoter(queryset):
    """Extrait en SQL le P50 et le kWc enregistrés (``production.total``), le nombre de
    modules et le kWc simulés (bloc ``pose`` = ``chaines.bloc_pose``) et (ACAL2070)
    l'empreinte de la pose simulée, sans charger ``resultat`` : zéro requête par ligne."""
    production = KeyTextTransform('production', 'resultat')
    total = KeyTextTransform('total', production)
    pose = KeyTextTransform('pose', 'resultat')
    en_tete = KeyTextTransform('simulation', 'resultat')
    return queryset.annotate(
        **{_ATTR_P50: KeyTextTransform('p50_kwh', total),
           _ATTR_KWC_PRODUCTION: KeyTextTransform('kwc', total),
           _ATTR_MODULES_SIMULES: KeyTextTransform('total_modules', pose),
           _ATTR_KWC_SIMULE: KeyTextTransform('kwc', pose),
           _ATTR_EMPREINTE_POSE: KeyTextTransform(CLE_EMPREINTE_POSE, 'resultat'),
           _ATTR_HASH_SIMULATION: KeyTextTransform('hash_entree', en_tete),
           _ATTR_VERSION_SIMULATION: KeyTextTransform('version_simulation', en_tete)})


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
    """Vrai quand la simulation rangée décrit ENCORE le dossier d'aujourd'hui : l'empreinte
    de simulation du jour égale celle de l'en-tête (la règle de ``electrique._simulation_servie``).
    Pas d'empreinte rangée (résultat d'avant l'en-tête, ligne de test) : un doute ne rougit pas.
    Entrées illisibles (températures refusées) : le dossier n'est pas lisible, la ligne ne
    sert aucun chiffre — comme ``resultat_servi``, qui dit alors « non simulé ».

    Liste sans composition — l'onduleur du devis est celui que la simulation a RANGÉ
    (``devis_apercu.CLE_ONDULEUR_RETENU``) quand pose, entrée, colonnes du lead lues pour le
    matériel et marques épinglées n'ont pas bougé, sans brouillon réutilisable, et qu'il est
    encore actif au catalogue. Résultat d'avant la clé : la composition, une au plus par ligne.
    Trous restants (seule la fiche, composition à chaque lecture, les dit périmés) :
    * le catalogue qui ferait retenir un AUTRE onduleur, entrées inchangées ;
    * la phase saisie d'un AUTRE calepinage du lead au raccordement vide (``taille.phase_du_calepinage``) ;
    * le câblage de la pose relu en base (``pose_pour_moteur.cablage_de_la_pose``) ;
    * les réglages société hors marques (tarif, profil) ;
    * le drapeau ``USE_MOTEUR_CALEPINAGE``."""
    rangee = getattr(calepinage, _ATTR_HASH_SIMULATION, None)
    if not isinstance(rangee, str) or not rangee:
        return True
    from .devis_retenu import jugement_de_liste
    from .electrique import TemperaturesInvalides, empreinte_simulation_du_jour

    try:  # lot 69 : la conception lue sans relance en file ni payback (une lecture reste une lecture)
        with jugement_de_liste():
            return empreinte_simulation_du_jour(_porteur_du_jugement(calepinage)) == rangee
    except TemperaturesInvalides:
        return False


def _cles_lues_par_le_jugement():
    """Lot 73 (E2) — les SEULES clés de ``resultat`` que :func:`_simulation_a_jour` lit
    (``electrique.empreinte_simulation_du_jour`` et ses appelés, sur l'instance) :

    * ``entree_electrique`` (``electrique.entree_stockee`` : l'entrée, la désignation, les
      options ; ``variantes.onduleur_designe_a_la_main``, ``devis._batterie_designee``) ;
    * ``onduleur_repris`` (``variantes.onduleur_repris_valide``, par
      ``equipements.designation_retenue`` et ``devis._onduleur_designe``) ;
    * ``raccordement_saisie`` (``raccordement.saisie_du_calepinage``, partie « raccordement »).

    Le reste (série horaire, production, pertes…) n'entre pas dans l'empreinte du jour ; la pose
    câblée (``pose_pour_moteur.cablage_de_la_pose``) relit sa propre ligne en base."""
    from .electrique import CLE_ENTREE
    from .raccordement import CLE_SAISIE
    from .variantes import CLE_ONDULEUR_REPRIS

    return (CLE_ENTREE, CLE_ONDULEUR_REPRIS, CLE_SAISIE)


def _porteur_du_jugement(calepinage):
    """La ligne que le jugement lit : préchargée (:func:`precharger_la_page`), une COPIE dont le
    ``resultat`` ne porte que :func:`_cles_lues_par_le_jugement` (la ligne rangée dans la mémoire de
    la page garde son ``resultat`` différé : aucun autre lecteur ne voit ce résultat partiel) ;
    sinon la ligne elle-même (lecture d'avant, ``resultat`` entier chargé à la demande)."""
    from .resultat import copie_portant_resultat

    leger = getattr(calepinage, _ATTR_RESULTAT_JUGE, None)
    differes = getattr(calepinage, 'get_deferred_fields', None)
    if not isinstance(leger, dict) or differes is None or 'resultat' not in differes():
        return calepinage
    return copie_portant_resultat(calepinage, leger)


def _a_juger_a_jour(calepinage):
    """La ligne que :func:`production_servie` passera par :func:`_simulation_a_jour` (au plus)."""
    rangee = getattr(calepinage, _ATTR_HASH_SIMULATION, None)
    return (isinstance(rangee, str) and bool(rangee) and _positif(getattr(calepinage, _ATTR_P50, None)) is not None
            and not _perimee_sans_jugement(calepinage))


def _autre_version(calepinage):
    """P93-02 — simulation rangée sous une AUTRE version du calcul : l'empreinte du jour porte la
    version, elle ne peut plus être égale. Périmée sans rien recomposer. Version absente : on juge."""
    from .simulation import VERSION_SIMULATION

    rangee = getattr(calepinage, _ATTR_HASH_SIMULATION, None)
    version = getattr(calepinage, _ATTR_VERSION_SIMULATION, None)
    return (bool(rangee) and isinstance(version, str) and bool(version)
            and version != VERSION_SIMULATION)


def _perimee_sans_jugement(calepinage):
    """Lot 73 (E2) — la ligne est déjà périmée par sa POSE (autre toit, pose modifiée, autre kWc) :
    :func:`production_servie` ne la juge pas, son ``resultat`` n'est donc jamais chargé."""
    if _autre_version(calepinage) or _autre_toit(calepinage) or pose_simulee_perimee(
            getattr(calepinage, _ATTR_EMPREINTE_POSE, None), getattr(calepinage, 'layout_hash', None)):
        return True
    simule, carte = _kwc_simule(calepinage), kwc_pose(calepinage)
    return simule is not None and carte is not None and round(simule, 2) != carte


def precharger_la_page(lignes, company):
    """Lot 73 (E1) — sous ``selectors.page_de_liste`` (ouvert par la liste), ce que le jugement
    « simulation à jour » de chaque ligne relirait sinon UNE fois PAR LIGNE : la société (même
    instance), des seules lignes à juger les clés du ``resultat`` que le jugement lit (lot 73 :
    :func:`_cles_lues_par_le_jugement`, extraites EN SQL — jamais la série horaire) en UNE requête
    bornée société, et les lignes rangées dans la mémoire de la page pour que leurs
    leads et leurs pièces météo soient lus en une requête groupée chacun. Les valeurs servies
    sont celles d'avant : seule la source des lectures change."""
    from .. import selectors
    from ..models import Calepinage

    if company is None or getattr(company, 'pk', None) is None:
        return
    lignes = [ligne for ligne in lignes
              if getattr(ligne, 'pk', None) is not None and str(ligne.company_id) == str(company.pk)]
    for ligne in lignes:
        ligne.company = company
    a_juger = {ligne.pk: ligne for ligne in lignes
               if _a_juger_a_jour(ligne) and 'resultat' in ligne.get_deferred_fields()}
    if a_juger:  # Lot 73 (E2) — les seules clés lues par le jugement, extraites EN SQL
        from .devis_apercu import CLE_ONDULEUR_RETENU
        from .electrique import CLE_SIMULATION

        cles = _cles_lues_par_le_jugement()
        noms = {'_liste_cle_%d' % rang: cle for rang, cle in enumerate(cles)}
        # Liste sans composition — l'onduleur rangé par la simulation (``devis_apercu._onduleur_range_pour_la_liste``),
        # seul de l'en-tête : le porteur léger le relit comme la ligne entière, jamais le reste de l'en-tête.
        onduleur = KeyTransform(CLE_ONDULEUR_RETENU, KeyTransform(CLE_SIMULATION, 'resultat'))
        for rangee in (Calepinage.objects.filter(company=company, pk__in=list(a_juger))
                       .annotate(_liste_onduleur_range=onduleur,
                                 **{nom: KeyTransform(cle, 'resultat') for nom, cle in noms.items()})
                       .values('pk', '_liste_onduleur_range', *noms)):
            leger = {cle: rangee[nom] for nom, cle in noms.items() if rangee[nom] is not None}
            if rangee['_liste_onduleur_range'] is not None:
                leger[CLE_SIMULATION] = {CLE_ONDULEUR_RETENU: rangee['_liste_onduleur_range']}
            setattr(a_juger[rangee['pk']], _ATTR_RESULTAT_JUGE, leger)
    memoire = selectors._memoire()
    if memoire is not None:
        for ligne in lignes:
            selectors._ranger_ligne(memoire, company, ligne)


def production_servie(calepinage):
    """``(p50, nature)`` de la carte, jugés UNE fois par ligne.

    * ``(p50, 'simulation')`` — le P50 enregistré d'une simulation qui décrit encore le dossier ;
    * ``(None, 'simulation_perimee')`` — un P50 est rangé mais ne décrit plus le dossier (autre
      nombre de modules, autre kWc, pose modifiée, matériel ou réglage changé) : jamais servi,
      la carte le dit au lieu de l'afficher comme actuel ;
    * ``(None, None)`` — aucune simulation lisible (ou ligne non annotée)."""
    memo = getattr(calepinage, _ATTR_PRODUCTION, None)
    if memo is not None:
        return memo
    if not hasattr(calepinage, _ATTR_P50):
        return (None, None)  # ligne non annotée (détail, écriture) : la liste est seule à le servir
    p50 = _positif(getattr(calepinage, _ATTR_P50))
    if p50 is None:
        resultat = (None, None)
    elif _perimee_sans_jugement(calepinage) or not _simulation_a_jour(calepinage):
        resultat = (None, NATURE_SIMULATION_PERIMEE)
    else:
        resultat = (int(round(p50)), NATURE_SIMULATION)
    try:
        setattr(calepinage, _ATTR_PRODUCTION, resultat)
    except AttributeError:  # objet figé : pas de mémo, rien de faux
        pass
    return resultat


def production_annuelle(calepinage):
    """P50 enregistré (kWh/an, entier) ; ``None`` sans simulation lisible, quand le
    nombre de modules simulés n'est plus celui du document, (ACAL1309) quand elle a
    été faite à un autre kWc que celui de la carte, (ACAL2070) quand la pose simulée
    n'est plus celle du document, ou (lot 69) quand le matériel ou un réglage a changé
    depuis le calcul : jamais le P50 d'une autre configuration (:func:`production_servie`)."""
    return production_servie(calepinage)[0]


def production_nature(calepinage):
    """``'simulation'``, ``'simulation_perimee'`` ou ``None`` : ce que ``production_annuelle`` est."""
    return production_servie(calepinage)[1]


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
    """L'aperçu du toit de la ligne, lu sur le document DÉJÀ chargé (aucune requête)."""
    return _apercu_du_toit(getattr(calepinage, 'roof_layout', None))


def compteurs_statut(lignes):
    """``{tous, brouillon, valide, perime, refuse}`` de ``lignes`` — un queryset DÉJÀ
    borné société, vue du responsable, recherche et filtres, SAUF le statut : UNE
    requête groupée."""
    groupes = (annoter_statut_derive(lignes).order_by()
               .values('statut_derive').annotate(n=Count('id')))
    comptes = {statut: 0 for statut in STATUTS_COMPTES}
    for groupe in groupes:
        comptes[groupe['statut_derive']] = groupe['n']
    return {'tous': sum(comptes.values()), **comptes}
