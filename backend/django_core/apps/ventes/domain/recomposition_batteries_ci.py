"""D-HYB-4 — RECOMPOSER LES BATTERIES d'un devis C&I brouillon (fondateur,
17/11/2026, après-midi).

« I expect the number of panels to be reduced if we use only one battery…
this number should be choosable… with the maximum calculated by the quote
calculator. » Le vendeur choisit N batteries, 1 ≤ N ≤ R (R = la banque que le
calculateur trouve) : l'étude est recalculée avec ``options.nb_batteries = N``
(panneaux redimensionnés pour N, onduleur hybride GARDÉ pour R — « Inverter
for the maximum »), puis les lignes de l'option « avec » SEULE sont
RECOMPOSÉES (ADNV1, :func:`_composition`) et fusionnées aux lignes « sans » DU
DEVIS, gardées telles quelles comme les lignes ajoutées à la main ; un article
déjà dans l'option « avec » garde son prix négocié. Écriture par le même
écrivain que la révision après visite (``revision_visite_ci`` : pipeline
``MODE_ECRIRE``, échéancier re-basé, une transaction).

* brouillon SEULEMENT (un devis envoyé se révise : « Réviser ») ;
* devis commercial / industriel portant une option « avec » (scénario « Les
  deux » ou « Avec batterie ») ;
* ``etude_params.options.nb_batteries = N`` et ``banque_recommandee`` = R
  (posée quand le devis la précède) ;
* aucun statut écrit (règle #4).

Contrat : ``contract_samples/devis_recomposer_batteries.json``.
"""
import logging

logger = logging.getLogger(__name__)

MESSAGE_NON_BROUILLON = ('Devis « %s » : ses batteries ne peuvent plus être recomposées. '
                         'Utilisez « Réviser » pour en créer une nouvelle version.')
MESSAGE_PAS_CI = 'Seul un devis commercial ou industriel recompose ses batteries.'
MESSAGE_SANS_OPTION = ("Ce devis n'a pas d'option « avec batterie » : rien à recomposer.")
MESSAGE_NON_COMPOSEE = 'Option « avec batterie » non composée : %s'
MESSAGE_NB = ('Nombre de batteries attendu : un nombre entier, au moins 1 (au plus la '
              'banque calculée pour ce client).')
MESSAGE_MAXI = ('Au plus %d batterie(s) : c’est la banque calculée pour ce client '
                '(panneaux et onduleur dimensionnés pour elle).')
MESSAGE_LIGNE_A_LA_MAIN = (
    'La ligne « %s » (quantité %s) a été posée à la main dans l’option avec batterie : le calcul '
    'ajouterait la sienne et le client paierait les deux. Rien n’est changé. Pour recalculer, '
    'supprimez cette ligne ou remettez l’article calculé, puis recommencez ; pour garder votre '
    'article, changez les quantités directement sur les lignes du devis.')
#: Les équipements dont l'option « avec » ne porte qu'UN jeu : une ligne de plus serait comptée deux fois.
EQUIPEMENTS = ('panneau', 'onduleur', 'batterie')


class RecompositionBatteriesError(Exception):
    """Refus nommé : ``message`` (français, au vendeur), ``champ`` et
    ``statut_http`` (400 : saisie ; 409 : état du devis)."""

    def __init__(self, message, champ, statut_http=409):
        super().__init__(message)
        self.message = message
        self.champ = champ
        self.statut_http = statut_http


def _gardes(devis):
    """Les refus d'état du devis (409), avant tout calcul."""
    from .revision_visite_ci import MESSAGE_INACTIF, MODES_CI
    from .scenario import SCENARIO_AVEC_BATTERIE, SCENARIO_LES_DEUX
    if (getattr(devis, 'mode_installation', '') or '').lower() not in MODES_CI:
        raise RecompositionBatteriesError(MESSAGE_PAS_CI, 'mode_installation')
    if not getattr(devis, 'is_active', True):
        raise RecompositionBatteriesError(MESSAGE_INACTIF, 'devis')
    if devis.statut != 'brouillon':
        raise RecompositionBatteriesError(
            MESSAGE_NON_BROUILLON % devis.get_statut_display(), 'statut')
    scenario = (getattr(devis, 'etude_params', None) or {}).get('scenario')
    if scenario not in (SCENARIO_LES_DEUX, SCENARIO_AVEC_BATTERIE):
        raise RecompositionBatteriesError(MESSAGE_SANS_OPTION, 'scenario')
    if getattr(devis, 'lead', None) is None:
        from .revision_visite_ci import MESSAGE_SANS_LEAD
        raise RecompositionBatteriesError(MESSAGE_SANS_LEAD, 'lead')
    return scenario


def lire_nb_batteries(valeur):
    """N du corps : un nombre entier ≥ 1 (jamais un booléen, un texte ni
    « 1,5 »), sinon 400 nommant ``nb_batteries``."""
    from .etude_ci_batterie import nb_batteries_choisi
    nombre = nb_batteries_choisi(valeur) if isinstance(valeur, (int, float)) else None
    if nombre is None:
        raise RecompositionBatteriesError(MESSAGE_NB, 'nb_batteries', 400)
    return nombre


def _taille_sans(devis, scenario):
    """La taille de l'offre réseau, GARDÉE : kWc « sans » des lignes (deux
    options), sinon le verdict de création (« avec » seule) ; ``None`` ⇒
    l'étude la recalcule comme à la création."""
    from .etude_ci import CLE_TAILLE_CREATION
    from .etudes import puissances_etude_horaire
    from .scenario import SCENARIO_LES_DEUX
    kwc_avec, kwc_sans = puissances_etude_horaire(devis)
    if scenario == SCENARIO_LES_DEUX and (kwc_sans or kwc_avec):
        return kwc_sans or kwc_avec      # panneaux communs : une seule puissance
    verdict = (devis.etude_params or {}).get(CLE_TAILLE_CREATION) or {}
    return verdict.get('retenue_kwc') or None


def _etude(devis, scenario, nombre):
    """L'étude recalculée avec N (mêmes entrées que la création : le lead et
    les entrées stockées du devis), sa banque calculée R et ses lignes."""
    from .etude_ci import CLE_TAILLE_CREATION, etudier_ci, provenance_lignes_du_devis, refus_devis_auto_ci
    from .etude_ci_batterie import CLE, lignes_du_scenario
    corps = {'mode': devis.mode_installation.lower(), 'options': {'nb_batteries': nombre}}
    taille = _taille_sans(devis, scenario)
    if taille:
        corps['taille_explicite_kwc'] = taille
    # ACAL1226 — la taille issue du verdict de création est dite « calculée à la création ».
    from .inclinaison_etudes import plan_de_l_etude_ci
    with plan_de_l_etude_ci(devis):  # 03/12/2026 : l'angle de la production rangée (sans angle : 30°)
        etude = etudier_ci(devis.company, corps, devis=devis, lead=devis.lead,
                           provenance_corps=provenance_lignes_du_devis(),
                           verdict_creation=(devis.etude_params or {}).get(CLE_TAILLE_CREATION))
    refus = refus_devis_auto_ci(etude)
    if refus:
        raise RecompositionBatteriesError(*refus)
    avec = etude.get(CLE)
    if not avec:
        motif = next((a.get('message') for a in etude.get('alertes') or []
                      if a.get('champ') == 'option_avec'), 'aucune banque calculée.')
        raise RecompositionBatteriesError(MESSAGE_NON_COMPOSEE % motif, 'option_avec')
    maxi = avec['batterie'].get('quantite_recommandee') or avec['batterie'].get('quantite')
    if nombre > int(maxi):
        raise RecompositionBatteriesError(MESSAGE_MAXI % int(maxi), 'nb_batteries', 400)
    return etude, avec, int(maxi), lignes_du_scenario(etude, scenario)


def _composition_du_calcul(lignes):
    """Les lignes de l'étude seules, au prix du catalogue (celles de la création)."""
    return [
        {'produit': ligne['produit_id'], 'designation': ligne['designation'],
         'quantite': str(ligne['quantite']), 'prix_unitaire': str(ligne['prix_unitaire']),
         'ordre': ordre, **({'variante': ligne['variante']} if ligne.get('variante') else {})}
        for ordre, ligne in enumerate(lignes)]


def _prix_de_la_taille(produit):
    """Le prix de cet article dépend-il de la TAILLE composée (paliers, barème
    au panneau, prestation forfaitaire C&I) ? Le garder d'une banque à l'autre
    facturerait le forfait de l'ancienne taille."""
    from apps.ventes.moteur_ci.composition import PRESTATIONS_CI
    return bool(produit.paliers_prix_vente or produit.prix_fixe_ht is not None
                or produit.prix_par_panneau_ht is not None
                or produit.role_ci in dict(PRESTATIONS_CI))


def _famille(role):
    """La famille d'un rôle : ``onduleur_hybride`` et ``onduleur_string_tri`` sont le même besoin."""
    return next((f for f in (*EQUIPEMENTS, 'structure') if (role or '').startswith(f)), role or None)


def _famille_de_la_ligne(ligne):
    """Le besoin que couvre une ligne du devis : rôle C&I du produit, sinon ce que la maison lit d'elle."""
    from apps.stock.selectors import role_ci_pour

    from .revision_lignes import classe_de_la_ligne
    return _famille(role_ci_pour(ligne.produit)[0] or classe_de_la_ligne(ligne))


def _tiennent_lieu(a_la_main, composees, avec):
    """Critique ADNV1 — jamais un équipement compté deux fois. Parmi les lignes de l'option « avec »
    posées à la main, celles (ids) qui TIENNENT LIEU de la ligne de l'étude : même article, sans ligne
    du calcul à côté (un prix tapé au générateur la dit « à la main »). Un AUTRE article pour un besoin
    que l'étude chiffre, ou un équipement de plus, ne se recalcule pas sans décider à la place du
    vendeur : refus nommé. Le reste (« Transport », afficheur…) s'ajoute au calcul."""
    familles_etude = {li['produit']: _famille(li.get('role'))
                      for li in (avec.get('composition') or {}).get('lignes') or [] if li.get('produit')}
    pris = {li.produit_id for li in composees}
    familles_posees = {_famille_de_la_ligne(li) for li in composees}
    tiennent = set()
    for ligne in a_la_main:
        if ligne.produit_id in familles_etude and ligne.produit_id not in pris:
            pris.add(ligne.produit_id)
            familles_posees.add(familles_etude[ligne.produit_id])
            tiennent.add(ligne.pk)
    for ligne in a_la_main:
        famille = _famille_de_la_ligne(ligne)
        if ligne.pk not in tiennent and famille in set(familles_etude.values()) and (
                famille in EQUIPEMENTS or famille not in familles_posees):
            raise RecompositionBatteriesError(MESSAGE_LIGNE_A_LA_MAIN % (
                ligne.designation, format(ligne.quantite.normalize(), 'f')), 'lignes')
    return tiennent


def _composition(devis, avec, lignes):
    """ADNV1 (D-ADNV-1) — ``(composition, lignes sans article)`` : l'option
    « avec » de l'étude fusionnée aux lignes « sans » DU DEVIS.

    Gardées telles quelles : lignes sans article (sections, notes, texte
    libre ; l'écrivain les refuse, :func:`_ecrire` les recrée), optionnelles,
    ajoutées à la main (``ligne_composee`` faux), sauf celles qui tiennent lieu
    d'une ligne de l'étude (:func:`_tiennent_lieu`, qui refuse le double
    compte). Un article déjà dans l'option
    « avec » garde le prix de sa première ligne (remise et TVA comprises), sauf
    un prix de taille non tapé (:func:`_prix_de_la_taille`). Une ligne commune
    absente de toute l'étude reste commune."""
    from apps.ventes.utils.options import panier_de_ligne, texte_classement

    from .etude_ci import lignes_du_devis_ci
    from .etude_ci_batterie import _fusion_variantee
    from .lignes import CHAMPS_CLONES
    from .scenario import SCENARIO_LES_DEUX

    def champs(ligne, **remplaces):
        return dict({champ: getattr(ligne, champ) for champ in CHAMPS_CLONES}, **remplaces)

    gardees, sans, prix = [], [], {}
    deux = (devis.etude_params or {}).get('scenario') == SCENARIO_LES_DEUX
    lues = []
    for ligne in devis.lignes.select_related(
            'lot', 'produit__fiche_technique', 'produit__categorie').order_by('ordre', 'id'):
        if not ligne.produit_id or ligne.optionnelle:
            lues.append((ligne, False, False))
            continue
        dans_sans, dans_avec = panier_de_ligne(ligne.variante, ligne.role_devis, texte_classement(
            ligne.designation, ligne.produit.nom))
        lues.append((ligne, deux and dans_sans, dans_avec or not deux))
    tiennent = _tiennent_lieu(
        [li for li, _sans, dans_avec in lues if dans_avec and li.ligne_composee is False],
        [li for li, _sans, dans_avec in lues if dans_avec and li.ligne_composee is not False], avec)
    for ligne, dans_sans, dans_avec in lues:
        if not ligne.produit_id or ligne.optionnelle or (
                ligne.ligne_composee is False and ligne.pk not in tiennent):
            gardees.append(ligne)
            continue
        if dans_sans:
            sans.append(ligne)
        if dans_avec:
            prix.setdefault(ligne.produit_id, ligne)

    def reprise(ligne):
        """Ce que la ligne « avec » reprend de celle du devis (rien : article nouveau)."""
        ancienne = prix.get(ligne['produit_id'])
        if ancienne is None:
            return {}
        repris = {champ: getattr(ancienne, champ) for champ in ('remise', 'taux_tva', 'tva_base_legale')}
        if ancienne.prix_manuel or not _prix_de_la_taille(ancienne.produit):
            repris.update(prix_unitaire=ancienne.prix_unitaire, prix_manuel=ancienne.prix_manuel)
        return repris

    nouvelles = [dict(ligne, **reprise(ligne)) for ligne in lignes_du_devis_ci(avec.get('composition'))]
    etude = {ligne['produit_id'] for ligne in lignes}
    fusion = _fusion_variantee([{'produit_id': li.produit_id, 'designation': li.designation,
                                 'quantite': li.quantite, 'prix_unitaire': li.prix_unitaire}
                                for li in sans], nouvelles)
    reste_sans, reste_avec = iter(sans), iter(nouvelles)
    rang, rangees = (sans[0].ordre if sans else 0), [(li.ordre, champs(li)) for li in gardees]
    for sortie in fusion:
        ligne = next(reste_sans) if sortie['variante'] != 'avec' else None
        neuve = next(reste_avec) if sortie['variante'] != 'sans' else None
        memes = bool(ligne and neuve) and all(
            neuve.get(champ, getattr(ligne, champ)) == getattr(ligne, champ)
            for champ in ('remise', 'taux_tva', 'tva_base_legale'))
        if ligne:
            rang = ligne.ordre
            commune = memes or (not neuve and not ligne.variante and not ligne.ligne_composee
                                and ligne.produit_id not in etude)
            rangees.append((rang, champs(ligne, variante='' if commune else 'sans')))
        if neuve and not memes:
            rangees.append((rang, {
                **{cle: valeur for cle, valeur in neuve.items() if cle != 'produit_id'},
                'produit': neuve['produit_id'], 'variante': 'avec' if deux else '', 'ligne_composee': True}))
    composition, sans_article = [], []
    for ordre, (_rang, ligne) in enumerate(sorted(rangees, key=lambda rangee: rangee[0])):
        ligne['ordre'] = ordre
        if ligne['produit'] is None:
            sans_article.append(ligne)
            continue
        composition.append(dict(ligne, produit=getattr(ligne['produit'], 'pk', ligne['produit']),
                                lot=getattr(ligne.get('lot'), 'pk', None)))
    return composition, sans_article


def _ecrire(devis, avec, nombre, maxi, lignes, user, *, garder=True):
    """Les entrées (``options.nb_batteries``, ``banque_recommandee``) puis les
    lignes par le pipeline, l'échéancier re-basé — dans UNE transaction.

    ``garder=False`` : la simulation de la phrase « une seule batterie », qui
    compare le devis au système DU CALCULATEUR (refus ``lignes_modifiees``)."""
    from django.db import transaction

    from apps.ventes.utils.echeancier import EcheancierIncoherent

    from .etude_ci_batterie import CLE_BANQUE_RECOMMANDEE
    from .etude_schema import ECRAN, MOTEUR_CI, ecrire
    from .lignes import creer_ligne, noter_ligne_ajoutee
    from .modifiabilite import rebaser_echeancier, ttc_du_devis
    from .pipeline import MODE_ECRIRE, ORIGINE_AUTO, IntentionDevis, appliquer
    composition, sans_article = (_composition(devis, avec, lignes) if garder
                                 else (_composition_du_calcul(lignes), []))
    options = dict((devis.etude_params or {}).get('options') or {}, nb_batteries=nombre)
    banque = {'produit': avec['batterie'].get('produit'),
              'nom': avec['batterie'].get('nom') or '', 'quantite': maxi}
    with transaction.atomic():
        ttc_avant = ttc_du_devis(devis)
        ecrire(devis, proprietaire=ECRAN, options=options)
        ecrire(devis, proprietaire=MOTEUR_CI, **{CLE_BANQUE_RECOMMANDEE: banque})
        appliquer(devis, IntentionDevis(
            origine=ORIGINE_AUTO, mode=MODE_ECRIRE, company=devis.company, user=user,
            lead=devis.lead, mode_installation=devis.mode_installation.lower(),
            composition=composition))
        for champs in sans_article:
            noter_ligne_ajoutee(creer_ligne(devis, **champs))
        try:
            rebaser_echeancier(devis, ttc_avant=ttc_avant)
        except EcheancierIncoherent as exc:
            raise RecompositionBatteriesError(str(exc), 'echeancier')


def recomposer_batteries(devis, nb_batteries, *, user=None):
    """D-HYB-4 — recompose l'option « avec » du brouillon pour N batteries.

    Rend ``{devis_id, nb_batteries, quantite_recommandee, nb_panneaux_avec,
    kwc_avec, lignes_changees, onduleur_extension, alertes}`` ; lève
    :class:`RecompositionBatteriesError` (refus nommé, rien d'écrit)."""
    from .pipeline import MODE_RAFRAICHIR, ORIGINE_AUTO, IntentionDevis, appliquer
    from .revision_visite_ci import _photo_lignes
    scenario = _gardes(devis)
    nombre = lire_nb_batteries(nb_batteries)
    etude, avec, maxi, lignes = _etude(devis, scenario, nombre)
    if not any(ligne['produit_id'] for ligne in lignes):
        raise RecompositionBatteriesError('Aucun article C&I chiffré à composer.', 'composition')
    avant = _photo_lignes(devis)
    _ecrire(devis, avec, nombre, maxi, lignes, user)
    appliquer(devis, IntentionDevis(
        origine=ORIGINE_AUTO, mode=MODE_RAFRAICHIR, company=devis.company, user=user,
        lead=devis.lead, mode_installation=devis.mode_installation.lower(), force_etudes=True))
    devis.refresh_from_db()
    logger.info('Devis C&I %s : batteries recomposées (%d sur %d)', devis.reference, nombre, maxi)
    return {'devis_id': devis.id, 'nb_batteries': nombre, 'quantite_recommandee': maxi,
            'nb_panneaux_avec': avec.get('nb_panneaux'), 'kwc_avec': avec.get('kwc'),
            'lignes_changees': avant != _photo_lignes(devis),
            'onduleur_extension': avec.get('onduleur_extension'),
            'alertes': [dict(a) for a in etude.get('alertes') or []
                        if a.get('niveau') in ('alerte', 'bloquant')]}
