"""Taille — combien de panneaux, et pourquoi on refuse d'en dire un.

La décision de DIMENSION prise depuis le lead : la phase client retenue
pour le dimensionnement, le compte de panneaux issu de l'étude horaire, la
recommandation rendue, le compte résidentiel, et les quatre MOTIFS de refus
avec leurs libellés — un devis automatique qui ne peut pas être dimensionné
le DIT, il n'invente pas une taille.

QJR75 (M3) — DÉPLACEMENT PUR depuis ``apps/ventes/services.py``. Les corps
sont recopiés à l'identique ; la SEULE retouche est mécanique et obligatoire :
un corps descendu d'un cran (`apps/ventes/` → `apps/ventes/domain/`) voit son
point de départ relatif descendre avec lui, donc `from .x import y` devient
`from ..x import y` — MÊME cible (`apps.ventes.x`), au caractère près.

ORDRE DE CHARGEMENT (voir ``domain/bordereau.py``) : ``services.py`` importe
``domain/`` à la toute fin ; un module de ``domain/`` importe en BAS de fichier
les noms qu'il lit ailleurs. Quel que soit le module chargé le premier, chaque
attribut lu à l'import existe déjà.

NOM DU LOGGER FIGÉ sur ``apps.ventes.services`` : des tests capturent ce nom
précis (``assertLogs('apps.ventes.services')``). Un déplacement pur ne change
pas le nom sous lequel une ligne de journal est émise.
"""
from decimal import Decimal
import logging

logger = logging.getLogger("apps.ventes.services")


# ── Copilote — devis AUTOMATIQUE (résidentiel) ───────────────────────────────
# Le Copilote ne doit JAMAIS créer un devis vide : il passe toujours par ce
# dimensionnement automatique (``decider_taille`` du pipeline), puis
# ``creation.build_devis_auto`` crée le devis par ``pipeline.appliquer`` —
# le même pipeline que le calepinage (catalogue, numérotation, brouillon).
#
# ORDRE FONDATEUR (29/08/2026) — « ALL sizing should go through the new sizing
# tool, and i said ALL sizing ». La règle historique « 8 panneaux par tranche de
# 900 MAD de facture d'hiver » (port de ``estimerPanneaux`` de solar.js) NE
# DIMENSIONNE PLUS AUCUN DEVIS : elle a été SUPPRIMÉE de ce module. Deux leads
# portant la MÊME facture repartaient sinon avec deux tailles issues de deux
# règles différentes selon qu'un profil d'appel avait été rempli ou non
# (incident test18/test19 : 15/14 panneaux par le moteur contre 16/16 par la
# tranche). Désormais : le moteur horaire dimensionne DÈS QU'UNE DONNÉE DE
# CONSOMMATION EXISTE (la facture d'hiver suffit), et seule une puissance
# demandée — ``target_kwc`` pour ce devis, ou ``taille_souhaitee_kwc`` sur la
# fiche — reste souveraine (le commercial sait ce qu'il vend).

_AUTO_PANEL_WATT = 710        # Wc — panneau catalogue par défaut (cf. solar.js)


class AutoDevisError(Exception):
    """Le devis automatique ne peut pas être dimensionné (donnée manquante ou
    marché non géré). L'endpoint la traduit en 422 et l'agent demande la donnée
    (ou oriente vers le générateur) plutôt que de produire un devis vide."""

    def __init__(self, message, *, field=None, motif=None, code=None):
        super().__init__(message)
        self.message = message
        self.field = field
        self.motif = motif  # ACAL1145 — le motif d'abstention (``_REFUS_DIMENSIONNEMENT``), sinon None
        self.code = code  # Lot 69 (parcours-suite) — le code servi du refus (ex. ``prix_a_renseigner``), sinon None


def phase_et_isolement_du_lead(lead):
    """ACAL32 (C-ACAL-105) — LE raccordement du lead, lu UNE fois :
    ``(phase, hors_reseau)``.

    * ``phase`` — ``'monophase'``/``'triphase'``/``None`` (PVCOMPAT,
      ``compatibilites.normaliser_phase``) ;
    * ``hors_reseau`` — le site est ISOLÉ (``raccordement='aucun'``,
      ``compatibilites.est_site_isole``).

    Sans lead : ``(None, False)`` — aucun filtre, comportement inchangé. Seul
    point de déduction : création depuis un layout (module ET from-layout),
    pré-vol, devis automatique et contexte de sonde le lisent ici."""
    from apps.ventes.compatibilites import est_site_isole
    return (_phase_declaree_du_lead(lead) or phase_supposee_du_lead(lead),
            bool(est_site_isole(getattr(lead, 'raccordement', None))))


def _phase_declaree_du_lead(lead):
    """La phase que la fiche DÉCLARE (« Raccordement », sinon la plaque du pompage), jamais supposée."""
    from apps.ventes.compatibilites import normaliser_phase
    phase = normaliser_phase(getattr(lead, 'raccordement', None))
    if phase is None and (getattr(lead, 'type_installation', None) or '') == 'agricole':
        phase = _phase_pompage_declaree(lead)
    return phase


def phase_supposee_du_lead(lead):
    """D-ACAL-93 (fondateur 23/11/2026, « supposer_tri ») — lead commercial ou industriel sans phase
    déclarée : triphasé supposé, LA règle de l'étude C&I (``suppositions_ci.champs_supposes`` et
    ``PHASE_SUPPOSEE``), jamais recopiée ; ``None`` ailleurs (résidentiel, pompage, site isolé)."""
    from apps.ventes.compatibilites import est_site_isole, normaliser_phase
    from apps.ventes.domain.suppositions_ci import PHASE_SUPPOSEE, champs_supposes
    # Le raccordement supposé ne dépend que du marché : la tension n'est pas lue (un lead résidentiel
    # ne lit aucune colonne hors de ses entrées — ADEV133).
    if est_site_isole(getattr(lead, 'raccordement', None)) or 'raccordement' not in champs_supposes(
            getattr(lead, 'type_installation', None), None):
        return None
    return normaliser_phase(PHASE_SUPPOSEE)


#: « Pas encore lue » : :func:`phase_du_calepinage` lit alors le calepinage ouvert du lead.
PHASE_NON_LUE = object()


def phase_du_calepinage(lead, company=None, lue=PHASE_NON_LUE):
    """La phase des « Saisies électriques » du calepinage du lead, lue SEULEMENT quand la fiche ne
    dit rien (raccordement vide ou « inconnu », aucune phase déclarée ailleurs) : ``None`` sinon —
    le lead renseigné reste prioritaire. Sélecteur du calepinage, jamais ses modèles ; ``company``
    et ``lue`` (la phase d'un calepinage déjà chargé par l'appelant) : aucune requête de plus."""
    raccordement = (getattr(lead, 'raccordement', None) or '').strip().lower()
    if (raccordement not in ('', 'inconnu') or not isinstance(getattr(lead, 'pk', None), int)
            or _phase_declaree_du_lead(lead)):
        return None
    if lue is not PHASE_NON_LUE:
        return lue
    from apps.ventes.selectors_calepinage import phase_saisie_du_lead
    return phase_saisie_du_lead(company or getattr(lead, 'company', None), lead.pk)


def phrase_phase_supposee(lead):
    """D-ACAL-93 — la phrase au vendeur quand la phase composée est le triphasé SUPPOSÉ (ni fiche, ni
    calepinage ne la déclarent), sinon ``None``."""
    if not phase_supposee_du_lead(lead) or _phase_declaree_du_lead(lead) or phase_du_calepinage(lead):
        return None
    from apps.ventes.domain.suppositions_ci import MESSAGE_PHASE_SUPPOSEE
    return MESSAGE_PHASE_SUPPOSEE


def phase_et_isolement_pour_composer(lead):
    """:func:`phase_et_isolement_du_lead` pour une NOUVELLE composition (conception depuis la pose,
    « Générer le devis », « Resynchroniser le devis ») : sans phase sur la fiche, celle du
    calepinage (:func:`phase_du_calepinage`). Jamais lue au rendu d'un devis existant."""
    hors_reseau = phase_et_isolement_du_lead(lead)[1]
    # D-ACAL-93 — la phase saisie au calepinage passe AVANT le triphasé supposé d'un lead C&I.
    return (_phase_declaree_du_lead(lead) or phase_du_calepinage(lead) or phase_supposee_du_lead(lead),
            hors_reseau)


#: Liste des calepinages — les colonnes du LEAD que la composition à blanc depuis la pose
#: (``creation_calepinage.composer_a_blanc_depuis_layout``) lit pour CHOISIR le matériel : marché
#: (``_marche_du_lead``), phase et isolement (:func:`phase_et_isolement_pour_composer`, pompage
#: compris), option batterie (``conception.autre_option.option_de_la_pose``), structure demandée
#: (``creation._structure_demandee``), ville et site (``transport.ville_du_lead``,
#: ``compatibilites.froid_du_lead``). Un test (calepinage ``test_calx390``, a17) échoue si la
#: composition se met à en lire une autre.
CHAMPS_DU_LEAD_POUR_LE_MATERIEL = (
    'type_installation', 'raccordement', 'electricite_sur_place', 'mode_pompe', 'pompe_actuelle_phases',
    'batterie_souhaitee', 'structure_produit_id', 'structure_pref', 'ville', 'ville_reference', 'gps_lat',
    'gps_lng',
)


def empreinte_du_lead_pour_le_materiel(lead):
    """L'empreinte courte (16 hex) de :data:`CHAMPS_DU_LEAD_POUR_LE_MATERIEL` lus sur ``lead`` (``None``
    sans lead) : ce que la composition lit du lead pour le matériel. Lecture pure, aucune requête."""
    import hashlib
    import json

    if lead is None:
        return None
    valeurs = [getattr(lead, champ, None) for champ in CHAMPS_DU_LEAD_POUR_LE_MATERIEL]
    return hashlib.sha256(json.dumps(valeurs, default=str).encode('utf-8')).hexdigest()[:16]


def _phase_pompage_declaree(lead):
    """T4-U3-023 — lead de POMPAGE sans « Raccordement » lisible : la phase que
    la fiche DÉCLARE ailleurs, lue seulement quand elle est sans ambiguïté —
    plaque de la pompe actuelle conservée (``pompe_actuelle_phases``) et
    « Électricité au forage » (``electricite_sur_place`` monophasé /
    triphasé). Une seule valeur déclarée, ou deux qui concordent : elle ;
    deux qui se contredisent, ou aucune : ``None`` (le devis demande alors le
    seul champ « Raccordement »). Jamais une phase supposée."""
    from apps.ventes.compatibilites import normaliser_phase
    declarees = {normaliser_phase(getattr(lead, 'electricite_sur_place', None))}
    if (getattr(lead, 'mode_pompe', None) or '') == 'existante':
        declarees.add(normaliser_phase(getattr(lead, 'pompe_actuelle_phases', None)))
    declarees.discard(None)
    return declarees.pop() if len(declarees) == 1 else None


def phase_client_pour_dimensionnement(lead):
    """Raccordement normalisé du lead (mono/tri/None) — PVCOMPAT, une seule
    lecture. Isolé pour être appelable AVANT le dimensionnement, alors que
    ``build_devis_auto`` ne résout la phase qu'au moment de composer.
    ACAL32 — délègue à :func:`phase_et_isolement_du_lead`."""
    return phase_et_isolement_du_lead(lead)[0]


#: Motifs d'ABSTENTION du moteur horaire — la donnée exacte qui manque, pour
#: que ``build_devis_auto`` puisse la NOMMER au commercial au lieu de retomber
#: en silence sur une autre règle (ordre fondateur du 29/08/2026 : il n'y a
#: plus d'autre règle).
MOTIF_FACTURE_ABSENTE = 'facture_absente'
MOTIF_LOCALISATION = 'localisation_inconnue'
MOTIF_CATALOGUE = 'catalogue_incomplet'
MOTIF_MOTEUR_INDISPONIBLE = 'moteur_indisponible'

#: Ce que l'agent doit demander pour chaque motif : ``{motif: (message, champ)}``.
#: Un refus NOMME la donnée manquante — c'est ce qui remplace l'ancien repli
#: silencieux sur la règle des 900 DH/mois.
_REFUS_DIMENSIONNEMENT = {
    MOTIF_FACTURE_ABSENTE: (
        "Données insuffisantes pour dimensionner le devis : renseignez la "
        "facture d'électricité d'hiver (ou la taille souhaitée en kWc) du lead.",
        'facture_hiver'),
    MOTIF_LOCALISATION: (
        "Le chantier n'est pas localisé : la ville du lead est vide ou n'est "
        "pas reconnue (villes du Maroc et leurs orthographes courantes), et "
        "aucune coordonnée GPS n'est posée — sans localisation, le "
        "productible solaire du site est inconnu et aucune taille ne peut "
        "être calculée. Corrigez la ville ou posez le point GPS sur la fiche.",
        'ville'),
    MOTIF_CATALOGUE: (
        "Le catalogue de la société ne permet de composer aucune installation "
        "résidentielle pour ce lead : complétez-le (panneau, onduleur) puis "
        "relancez le devis automatique.",
        'catalogue'),
    MOTIF_MOTEUR_INDISPONIBLE: (
        "Le moteur de dimensionnement est momentanément indisponible : le "
        "devis n'a pas été créé plutôt que d'être dimensionné par une autre "
        "règle. Réessayez, ou précisez la taille souhaitée (kWc) du lead.",
        'dimensionnement'),
}


def _refus_dimensionnement(motif):
    """L'``AutoDevisError`` (→ 422) correspondant à un motif d'abstention.

    Motif inconnu ⇒ on refuse quand même, en le citant : on ne crée JAMAIS un
    devis dont la taille viendrait d'ailleurs que du moteur.
    """
    message, champ = _REFUS_DIMENSIONNEMENT.get(
        motif,
        ("Le devis n'a pas pu être dimensionné (motif « %s »)." % motif,
         'dimensionnement'))
    return AutoDevisError(message, field=champ, motif=motif)


class ResultatTaille(tuple):
    """RSIZ10 — le 4-uplet ``(nb_panneaux, panel_watt, source, avec)`` de
    :func:`_panneaux_dimensionnement_horaire`, plus ``hors_residentiel``.

    Reste un ``tuple`` de 4 éléments (tous les appelants le déballent, tests
    compris, et ``== (0, None, motif, None)`` tient) : le signal « au-delà du
    dimensionnement résidentiel » du balayage (``balayage_adaptatif``), perdu
    jusqu'ici, se lit en ``.hors_residentiel`` sans changer aucune signature.
    """

    hors_residentiel = False

    def __new__(cls, elements, hors_residentiel=False):
        self = super().__new__(cls, elements)
        self.hors_residentiel = bool(hors_residentiel)
        return self


def _arguments_du_balayage_du_lead(entrees, phase, panneau=None):
    """Les arguments de ``recommander_taille`` lus des ``EntreesMoteur`` d'un lead : UNE traduction pour la
    taille libre (:func:`_panneaux_dimensionnement_horaire`) et pour la batterie d'une taille donnée
    (:func:`optimum_avec_a_taille`)."""
    return dict(
        company=entrees.company, conso_kwh_mensuelles=entrees.conso_kwh_mensuelles,
        ville=entrees.ville, lat=entrees.lat, lon=entrees.lon,
        occupation=entrees.occupation, equipements=entrees.equipements,
        phase=phase, source_conso=entrees.source_conso,
        jour_reference=entrees.jour_reference,
        angle_deg=getattr(entrees, 'angle_deg', None),  # fondateur 03/12/2026 : l'inclinaison de la fiche
        # QJR606 — la gamme portée par les entrées (``None`` sur un lead).
        gamme_nom_devis=entrees.gamme_nom_devis,
        # QJR46 — le barème de la SOCIÉTÉ, celui que le devis appliquera.
        tranches=entrees.tranches,
        charges_fixes_mad=entrees.charges_fixes_mad,
        # ERR-QJR605 — site isolé : le tableau compose off-grid.
        hors_reseau=entrees.hors_reseau,
        **({'panneau': panneau} if panneau is not None else {}))  # D-ACAL-169


def optimum_avec_a_taille(*, lead, company, phase, nb_panneaux, panel_watt, panneau_id=None):
    """Lot 69 — la batterie que LE moteur retient quand le nombre de panneaux est déjà arrêté (imposé, posé au
    calepinage ou demandé en kWc), sous la forme de :func:`_recommandation_avec_rendue` ; ``None`` quand rien ne
    se calcule (sans facture, sans lieu) ou qu'aucune capacité ne se remplit chaque jour : la composition garde
    alors sa règle kWc/5, comme pour une taille libre.

    Même balayage, même choix que la taille libre : si son optimum « avec » tombe sur ``nb_panneaux``, c'est LUI ;
    sinon la même doctrine (``choisir_recommandation_avec``) sur la seule ligne de cette taille. Sans cela une
    taille imposée retombait sur kWc/5, et la batterie changeait à taille égale. Ne lève jamais."""
    try:
        from apps.ventes.dimensionnement import choisir_recommandation_avec, recommander_taille
        from apps.ventes.domain.entrees import entrees_depuis_lead
        from apps.ventes.domain.panneau_defaut import DU_DEVIS, PanneauAuto

        entrees = entrees_depuis_lead(lead, company)
        if not (entrees and entrees.conso_kwh_mensuelles):
            return None
        panneau = PanneauAuto(produit_id=panneau_id, watt=panel_watt, source=DU_DEVIS) if panneau_id else None
        arguments = _arguments_du_balayage_du_lead(entrees, phase, panneau)
        libre = recommander_taille(**arguments)
        retenue = libre.get('recommandation_avec')
        if int((retenue or {}).get('panneaux') or 0) != nb_panneaux:
            lignes = [li for li in libre.get('tableau') or () if li.get('panneaux') == nb_panneaux] or [
                li for li in recommander_taille(
                    **arguments, min_panneaux=nb_panneaux, max_panneaux=nb_panneaux).get('tableau') or ()
                if li.get('panneaux') == nb_panneaux]
            retenue = choisir_recommandation_avec(lignes)[0]
        return _recommandation_avec_rendue(retenue)
    except Exception:  # noqa: BLE001 — la règle kWc/5 de la composition reste (D-ENF22-BLE001)
        logger.warning('batterie de la taille arrêtée indisponible', exc_info=True)
        return None


def _panneaux_dimensionnement_horaire(*, lead, company, phase, panneau=None):
    """``(nb_panneaux, panel_watt, source, avec)`` recommandés par le moteur.

    ``panneau`` (D-ACAL-169) — le panneau de la sonde (``panneau_defaut.
    PanneauAuto``) quand la taille concerne un devis EXISTANT (sa ligne panneau,
    ou rien pour un devis envoyé) ; ``None`` (LE DÉFAUT) ⇒ un devis à naître,
    sondé au panneau par défaut de la société.

    C'EST LE SEUL DIMENSIONNEMENT du devis automatique quand aucune puissance
    n'est demandée (ordre fondateur du 29/08/2026). Il n'exige PAS un profil
    d'appel rempli : la seule donnée de consommation nécessaire est la facture
    d'hiver du lead.

    D'OÙ VIENNENT LES kWh QUAND LE LEAD N'A QU'UNE FACTURE. De
    ``etude_horaire.profil_depuis_factures`` → ``serie_mad_mensuelle`` (la
    facture d'hiver répétée sur les douze mois, remplacée par la facture d'été
    sur mai→octobre quand ``ete_differente`` en déclare une distincte) →
    ``serie_kwh_depuis_mad``, qui inverse le VRAI barème ONEE
    (``quote_engine.bareme.kwh_depuis_facture_mad`` : tranches progressives/
    sélectives, location + entretien, TPPAN) — JAMAIS une division par un prix
    moyen, jamais un tarif écrit ici.

    DÉFAUT DE FORME, DOCUMENTÉ (QJR10 / décision fondateur D4 du 29/08/2026).
    Sans réponse d'occupation sur la fiche, la silhouette 24 h est celle du
    DÉFAUT RÉSIDENTIEL FONDATEUR (``courbes_journalieres.DEFAUT_RESIDENTIEL``
    = présence en journée), exactement comme sur l'aperçu écran : le même lead
    ne peut plus être dimensionné sur deux journées différentes selon le chemin
    emprunté. Un équipement déclaré sans sa grandeur n'ajoute aucune couche.
    C'est le SEUL défaut : rien d'autre n'est supposé.

    Traduit la fiche du lead en entrées du dimensionnement, puis lit la
    recommandation. ``panel_watt`` est le wattage du panneau RÉEL sur lequel le
    balayage a décidé : l'appelant doit composer avec le MÊME, sinon la
    puissance livrée ne serait pas celle qui a été évaluée.

    L-2OPT — ``avec`` est le QUATRIÈME élément, et c'est la nouveauté : la
    recommandation de l'axe AVEC BATTERIE (``recommandation_avec``, le balayage
    CONJOINT champ × stockage de DIM2), rendue sous la forme
    ``{'nb_panneaux', 'kwc', 'panel_watt', 'batterie_kwh'}``. Ce gagnant
    existait depuis DIM2 mais n'alimentait AUCUN chemin de génération de
    lignes — il ne servait qu'à l'affichage. ``None`` quand le moteur n'a
    trouvé aucune configuration avec batterie livrable : l'appelant compose
    alors l'option « avec » sur le MÊME champ que l'option « sans »
    (comportement historique — jamais un chiffre inventé pour combler le trou).

    IMPOSSIBILITÉ ⇒ ``(0, None, <motif>, None)`` où ``<motif>`` est l'un des
    ``MOTIF_*`` ci-dessus — la donnée qui manque, NOMMÉE. Il n'y a plus de
    repli : l'appelant refuse le devis en citant ce motif (ordre fondateur —
    « the 900dh path must no longer decide ANY devis »). Ne lève jamais.
    """
    try:
        from apps.ventes.dimensionnement import recommander_taille
        from apps.ventes.domain.entrees import entrees_depuis_lead

        # QJR42 — LECTURE UNIQUE de la fiche : le MÊME adaptateur que le chemin
        # devis (``EntreesMoteur``), donc la même facture, la même
        # localisation, la même occupation (QJR10 / D4 — défaut PRÉSENCE) et
        # les 15 champs d'équipement du sélecteur CRM (QJR9). Il n'y a plus de
        # seconde traduction lead → entrées dans ce module.
        entrees = entrees_depuis_lead(lead, company)
        conso = entrees.conso_kwh_mensuelles if entrees else None
        if not conso:
            return ResultatTaille((0, None, MOTIF_FACTURE_ABSENTE, None))

        resultat = recommander_taille(**_arguments_du_balayage_du_lead(entrees, phase, panneau))
        recommandation = resultat.get('recommandation')
        if not recommandation:
            # Le tableau est vide pour DEUX raisons distinctes, et le
            # commercial n'a pas le même geste à faire : un ancrage de
            # productible introuvable se corrige sur la FICHE (ville ou tracé
            # GPS), un catalogue incomplet se corrige dans le CATALOGUE. On
            # relit donc la localisation — lecture en table/cache, pas un
            # second dimensionnement — pour nommer la bonne.
            from apps.parametres.pvgis_profils import productible_mensuel
            situe = productible_mensuel(
                ville=entrees.ville, lat=entrees.lat, lon=entrees.lon)
            return ResultatTaille((0, None, MOTIF_CATALOGUE if situe
                                   else MOTIF_LOCALISATION, None))
        avec_brute = resultat.get('recommandation_avec')
        return ResultatTaille(
            (int(recommandation['panneaux']), recommandation.get('panel_watt'),
             'moteur_horaire', _recommandation_avec_rendue(avec_brute)),
            hors_residentiel=any(
                (ligne or {}).get('hors_residentiel')
                for ligne in (recommandation, avec_brute)))
    except Exception:  # noqa: BLE001 — l'appelant REFUSE le devis (il n'y a (D-ENF22-BLE001)
        # plus de règle de repli) : on ne masque pas la panne, on la nomme.
        logger.warning('dimensionnement horaire indisponible', exc_info=True)
        return ResultatTaille((0, None, MOTIF_MOTEUR_INDISPONIBLE, None))


def _recommandation_avec_rendue(recommandation_avec):
    """L-2OPT — la ligne ``recommandation_avec`` du moteur, réduite à ce que la
    composition sait consommer : ``{nb_panneaux, kwc, panel_watt,
    batterie_kwh}``.

    ``None`` dès que la recommandation est absente ou ne porte pas de nombre de
    panneaux exploitable — REPLI EXPLICITE : l'appelant compose alors l'option
    « avec » sur le champ de l'option « sans », comme aujourd'hui. Aucun
    chiffre n'est ni inventé ni arrondi ici : tout vient du moteur.
    """
    if not isinstance(recommandation_avec, dict):
        return None
    try:
        panneaux = int(recommandation_avec.get('panneaux') or 0)
    except (TypeError, ValueError):
        return None
    if panneaux <= 0:
        return None
    batterie = recommandation_avec.get('batterie_kwh')
    try:
        batterie = float(batterie) if batterie not in (None, '') else None
    except (TypeError, ValueError):
        batterie = None
    return {
        'nb_panneaux': panneaux,
        'kwc': recommandation_avec.get('kwc'),
        'panel_watt': recommandation_avec.get('panel_watt'),
        'batterie_kwh': batterie if batterie and batterie > 0 else None,
    }


def _residential_panel_count(*, taille_kwc=None, panel_watt=_AUTO_PANEL_WATT):
    """CONVERSION SEULE : une puissance demandée (kWc) → un nombre de panneaux.

    Ce n'est plus un dimensionnement — c'est de l'arithmétique. La branche
    « facture d'hiver ÷ 900 MAD × 8 panneaux » a été RETIRÉE le 29/08/2026
    (ordre fondateur « ALL sizing should go through the new sizing tool ») :
    une facture se dimensionne désormais par ``_panneaux_dimensionnement_horaire``
    et par rien d'autre. Ne subsiste ici que le chemin SOUVERAIN — la puissance
    que le commercial demande (``target_kwc``) ou que la fiche du lead porte
    (``taille_souhaitee_kwc``).

    U1 — le compte est un PLAFOND (``plafond_panneaux``), comme
    ``panneauxPourKwc`` / ``composition_residentielle`` : on ne descend jamais
    sous la puissance vendue. Renvoie 0 sans taille exploitable (le caller lève
    alors ``AutoDevisError``)."""
    if taille_kwc not in (None, '') and Decimal(str(taille_kwc)) > 0:
        return max(1, plafond_panneaux(float(taille_kwc) * 1000 / panel_watt))
    return 0


def panneaux_pour_la_meme_puissance(kwc, watt):
    """Lane E9 (constats T4-X2-001 / T4-X9-005) — LA conversion d'une taille en panneaux d'une
    AUTRE puissance unitaire : la même puissance crête, au panneau près (jamais moins d'un).
    Règle du moteur (``conception/moteur.py::_compte_designe``), décision 28 du rapport encore
    ouverte : elle vit ICI seule, l'atelier la lit par la façade de ventes. ``None`` sans
    taille ou sans puissance exploitable."""
    if kwc in (None, '') or not watt or float(watt) <= 0:
        return None
    return max(1, int(round(float(kwc) * 1000 / float(watt))))


# ── PONT M3 : nom hébergé ailleurs ───────────────────────────────────────────
# Import EN BAS DE FICHIER, visant le module qui PORTE le corps.
from apps.ventes.domain.catalogue import plafond_panneaux  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
