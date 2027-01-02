"""Lectures cross-app du domaine « Paramètres / Société ».

Point d'entrée UNIQUE pour les autres apps (ventes, crm, …) qui ont besoin de
l'identité société ou des repères tarifaires : elles passent par ces fonctions
plutôt que d'importer ``CompanyProfile`` directement, ce qui garde une seule
source de vérité et respecte la frontière cross-app.

Tout est en lecture seule. Aucun de ces accès n'écrit ni ne fabrique de valeur :
on lit le profil de la société (ou le profil pk=1 par défaut) et on renvoie ses
champs tels quels, avec un repli explicite quand le profil est absent.
"""
from __future__ import annotations

import datetime
from decimal import Decimal
import logging

logger = logging.getLogger(__name__)

#: Rayon maximal (km) d'une preuve « ville voisine ». Au-delà, « une
#: installation comparable à la vôtre » ne serait plus vrai : mieux vaut
#: n'envoyer aucune preuve (la phrase est alors OMISE, MRY13) qu'en montrer
#: une à l'autre bout du pays.
RAYON_PREUVE_KM = 60


def _profile(company):
    """Profil société (ou pk=1 par défaut). Repli None si la table n'existe pas."""
    def _load():
        try:
            from apps.parametres.models import CompanyProfile
            # ACON30 — LECTURE sans création (``lire``, jamais ``get``).
            return CompanyProfile.lire(company)
        except Exception:  # noqa: BLE001 — un PDF/simulateur ne casse jamais ici (D-ENF22-BLE001)
            logger.warning("_load : erreur absorbée, repli dégradé", exc_info=True)
            return None

    # SCA43 / NTPLT16 — mémo PAR REQUÊTE (contextvar), MÊME clé que
    # ``ventes.utils.company_settings._profile`` : les deux accesseurs lisent le
    # MÊME ``CompanyProfile`` de la société, donc ils partagent un seul objet
    # mémorisé le temps d'une requête. Hors requête → cache inactif (inchangé).
    from core import request_cache
    return request_cache.memoize(
        ("parametres.company_profile", getattr(company, "id", None)), _load)


def company_identity(company) -> dict:
    """Identité légale + coordonnées d'une société pour les documents (devis/PDF).

    Renvoie un dict sérialisable JSON. Toutes les valeurs sont des chaînes
    (vides quand non renseignées) sauf ``couleur_principale`` qui porte le
    hex de la charte. Aucune valeur codée en dur d'un tenant particulier :
    quand aucun profil n'existe, tous les champs texte sont vides et le moteur
    PDF applique ses littéraux historiques par défaut.
    """
    p = _profile(company)
    if p is None:
        return {
            "nom": "", "adresse": "", "email": "", "telephone": "",
            "ice": "", "identifiant_fiscal": "", "rc": "", "patente": "",
            "cnss": "", "rib": "", "banque": "", "couleur_principale": "",
            "site_web": "", "capital_social": "", "forme_juridique": "",
        }
    return {
        "nom": p.nom or "",
        "adresse": p.adresse or "",
        "email": p.email or "",
        "telephone": p.telephone or "",
        "ice": p.ice or "",
        "identifiant_fiscal": p.identifiant_fiscal or "",
        "rc": p.rc or "",
        "patente": p.patente or "",
        "cnss": p.cnss or "",
        "rib": p.rib or "",
        "banque": p.banque or "",
        "couleur_principale": p.couleur_principale or "",
        # SCA27 — site web (pilote la ligne site + la base des liens fiches du
        # PDF résidentiel). Vide → littéraux historiques (taqinor.ma).
        "site_web": getattr(p, "site_web", "") or "",
        # APDF21 (D-APDF-1) — identité légale de la bande légale du devis.
        "capital_social": getattr(p, "capital_social", "") or "",
        "forme_juridique": getattr(p, "forme_juridique", "") or "",
    }


def coordonnees_client(company) -> dict:
    """PT-40 — qui envoie cette page, pour une page ouverte par lien : ``nom`` (à défaut
    celui du compte), ``telephone`` et ``adresse`` sur une ligne ; ``None`` si vide."""
    lu = company_identity(company) if company is not None else {}
    dit = {cle: " ".join((lu.get(cle) or "").split()) or None for cle in ("nom", "telephone", "adresse")}
    dit["nom"] = dit["nom"] or getattr(company, "nom", None) or None
    return dit


def nom_intervenant(user, company) -> str:
    """APDF24 — nom affichable d'un intervenant sur un document client.

    Nom complet si renseigné ; sinon la raison sociale du profil société ;
    sinon chaîne vide. Jamais l'identifiant de connexion ni une adresse e-mail
    (un nom contenant « @ » est écarté). ``user`` None → chaîne vide.
    """
    if user is None:
        return ""
    try:
        nom = (user.get_full_name() or "").strip()
    except Exception:  # noqa: BLE001 — un document ne casse jamais ici (D-ENF22-BLE001)
        logger.warning("nom_intervenant : erreur absorbée, repli dégradé", exc_info=True)
        nom = ""
    if nom and "@" not in nom and nom != (getattr(user, "username", "") or ""):
        return nom
    raison = (company_identity(company).get("nom") or "").strip()
    return "" if "@" in raison else raison


def heure_depart_depot(company) -> str | None:
    """ACHT1951 — heure « HH:MM » à laquelle les équipes quittent le dépôt,
    réglée par la société ; ``None`` tant qu'elle ne l'est pas. Lecture directe
    du profil de CETTE société (jamais celui d'une autre, jamais de création)."""
    from .models import CompanyProfile
    heure = (CompanyProfile.objects.filter(company=company)
             .values_list('heure_depart_depot', flat=True).first())
    return heure.strftime('%H:%M') if heure else None


def adresse_affichage(company) -> str:
    """NTI18N22 — adresse « effective » d'une société pour un document (PDF).

    Priorité : si AU MOINS UN des champs structurés (`adresse_rue`,
    `adresse_code_postal`, `adresse_ville`, `adresse_pays`) est renseigné, on
    reconstruit une ligne d'adresse à partir d'eux ; sinon on retombe sur le
    TextField libre historique `adresse`, tel quel — NON-RÉGRESSION totale
    pour une société qui n'a jamais rempli les champs structurés (NTI18N22).
    Aucune exception : une société sans profil renvoie une chaîne vide.
    """
    p = _profile(company)
    if p is None:
        return ""
    parties_structurees = [
        (getattr(p, "adresse_rue", "") or "").strip(),
        (getattr(p, "adresse_code_postal", "") or "").strip(),
        (getattr(p, "adresse_ville", "") or "").strip(),
        (getattr(p, "adresse_pays", "") or "").strip(),
    ]
    if any(parties_structurees):
        rue, code_postal, ville, pays = parties_structurees
        ligne_ville = " ".join(x for x in (code_postal, ville) if x)
        return ", ".join(x for x in (rue, ligne_ville, pays) if x)
    return (p.adresse or "").strip()


def statut_libelle(company, domaine: str, cle: str, langue: str = 'fr') -> str:
    """NTI18N25 — libellé d'affichage d'un statut métier, langue-consciente.

    Ordre de priorité :
      1. surcharge société `StatutConfig` (N58) — TOUJOURS en français (un
         override manuel est un texte FR saisi par le tenant) : ne s'applique
         que si `langue == 'fr'`, jamais utilisée comme traduction EN/AR ;
      2. `i18n_labels.STATUT_LABELS` (NTI18N25) ;
      3. la clé canonique brute (jamais d'exception).

    Ne renomme ni ne réordonne jamais la clé canonique elle-même — ceci ne
    calcule qu'un LIBELLÉ, jamais une transition d'état.

    NTI18N51 — quand la langue demandée oblige à replier sur le français, le
    repli est COMPTÉ (``traductions_manquantes.enregistrer_repli``) pour que la
    lacune remonte d'elle-même à l'équipe une fois par semaine, au lieu
    d'attendre qu'un client la signale. Aucune écriture quand la traduction
    existe, et l'échec du compteur n'empêche jamais le libellé de sortir.
    """
    from .i18n_labels import statut_label, variante_absente
    from .models_statuses import StatutConfig

    if langue == 'fr' and company is not None:
        override = StatutConfig.objects.filter(
            company=company, domaine=domaine, cle=cle).first()
        if override is not None and override.libelle:
            return override.libelle
    if company is not None and variante_absente(domaine, cle, langue):
        from .traductions_manquantes import cle_statut, enregistrer_repli
        enregistrer_repli(company, langue, cle_statut(domaine, cle))
    return statut_label(domaine, cle, langue)


def langue_interface_verrouillee(company) -> bool:
    """NTI18N35 — société avec la langue d'interface verrouillée ?

    Point d'entrée cross-app PRÊT pour ``authentication.views.
    LangueInterfaceView`` (PATCH /auth/me/langue/, hors périmètre de cette
    lane) : cet endpoint devra appeler cette fonction et renvoyer 403 quand
    elle est vraie. Jamais d'exception — une société sans profil (ou hors
    requête) n'est jamais verrouillée."""
    p = _profile(company)
    return bool(p is not None and p.langue_interface_verrouillee)


def langue_par_defaut_effective(company) -> str | None:
    """NTI18N35 — langue à imposer si l'interface est verrouillée.

    Renvoie ``CompanyProfile.langue_repli`` quand
    ``langue_interface_verrouillee`` est vrai, sinon ``None`` (« pas
    d'imposition » — l'utilisateur garde sa préférence individuelle,
    comportement historique)."""
    p = _profile(company)
    if p is None or not p.langue_interface_verrouillee:
        return None
    return p.langue_repli


def tariff_for(company) -> dict:
    """Repères ROI/tarifaires CANONIQUES d'une société (source unique — DC5).

    CompanyProfile est la source de vérité déjà consommée ; tout lecteur (moteur
    de devis, simulateur) passe par ici plutôt que de dupliquer les constantes.
    Repli sur les défauts historiques du simulateur (1.75 MAD/kWh, rendement
    0.8, TVA 20/10) quand aucun profil n'existe. AMOT64 (D-AMOT-3 = a) —
    ``productible_kwh_kwc`` vaut ``None`` quand la société ne l'a pas renseigné
    (ou sans profil) : le moteur lit alors le productible PVGIS de la ville ;
    une valeur saisie (1 600 compris) est rendue telle quelle.
    """
    p = _profile(company)
    if p is None:
        return {
            "onee_tarif_kwh": 1.75,
            "productible_kwh_kwc": None,
            "rendement_global": 0.8,
            "tva_standard": 20.0,
            "tva_panneaux": 10.0,
        }

    def _f(val, default):
        try:
            return float(val)
        except (TypeError, ValueError):
            return float(default)

    return {
        "onee_tarif_kwh": _f(p.onee_tarif_kwh, Decimal("1.75")),
        "productible_kwh_kwc": (None if p.productible_kwh_kwc is None
                                else float(p.productible_kwh_kwc)),
        "rendement_global": _f(p.rendement_global, Decimal("0.8")),
        "tva_standard": _f(p.tva_standard, Decimal("20")),
        "tva_panneaux": _f(p.tva_panneaux, Decimal("10")),
    }


def facteur_co2_reseau(company) -> dict | None:
    """AMON90 — facteur CO₂ du réseau RÉGLÉ par la société (Paramètres) :
    ``{g_kwh, kg_kwh, source, date}`` en ``Decimal`` quand la valeur ET sa
    source sont saisies, sinon ``None`` — jamais un facteur par défaut (même
    règle que le moteur devis). Lecteurs : monitoring (AMON41), chantiers
    (AMON91)."""
    if company is None:
        return None
    p = _profile(company)
    if p is None:
        return None
    valeur = p.facteur_co2_reseau_g_kwh
    source = str(p.facteur_co2_reseau_source or "").strip()
    if not valeur or not source:
        return None
    g_kwh = Decimal(str(valeur))
    return {
        "g_kwh": g_kwh,
        "kg_kwh": g_kwh / Decimal("1000"),
        "source": source,
        "date": p.facteur_co2_reseau_date,
    }


def facteur_co2_reseau_saisi(company) -> dict:
    """D-ACAL-374 — ce que la société a SAISI, tel quel, même incomplet (pour
    l'écran de réglage) : ``{g_kwh, source, date}``. Lecture pure ; les
    documents, eux, lisent ``facteur_co2_reseau``."""
    from apps.parametres.models import CompanyProfile
    p = CompanyProfile.lire(company) if company is not None else None
    return {
        "g_kwh": getattr(p, "facteur_co2_reseau_g_kwh", None),
        "source": str(getattr(p, "facteur_co2_reseau_source", "") or ""),
        "date": getattr(p, "facteur_co2_reseau_date", None),
    }


def residential_tranches_for(company) -> dict | None:
    """Barème résidentiel ONEE (paliers TTC) RÉGLÉ par une société — ordre
    fondateur 19/08/2026 (« correct all prices and keep them changable in the
    settings »). Renvoie ``None`` si aucune société n'est fournie ou si rien
    n'a été édité dans Paramètres → Tarification & ROI : l'appelant retombe
    alors sur les défauts 2026 codés en dur dans le moteur de devis (une seule
    source de vérité par défaut — jamais dupliquée ici).

    Lu par ``apps.ventes.quote_engine.builder`` (import paresseux/local, la
    frontière cross-app CLAUDE.md est respectée dans CE sens : ``ventes`` lit
    ``parametres`` via ce sélecteur ; ``parametres`` — app FONDATION — ne
    connaît JAMAIS ``ventes`` en retour). Renvoie donc un dict PUR (aucune
    classe de ``ventes.quote_engine.pricing`` importée ici) :
        {"pairs": [(plafond_kWh_nominal | None, prix_MAD_kWh_TTC), ...],
         "selective_threshold": int, "boundary_tolerance": int}
    prêt à reconstruire l'équivalent de ``pricing.TrancheTable`` côté appelant.

    ``TariffSettings.residential_tiers`` stocke des bornes déjà EFFECTIVES
    (210/310/510 = 200/300/500 + tolérance, cf. models_tariff.py) ; on les
    reconvertit ici en bornes NOMINALES (− tolérance, uniquement AU-DELÀ du
    seuil sélectif — la zone progressive n'est jamais décalée) pour rester
    compatible avec le format nominal+tolérance qu'attend ``TrancheTable``.
    """
    if company is None:
        return None
    try:
        from apps.parametres.models_tariff import TariffSettings
        settings = TariffSettings.get(company=company)
    except Exception:  # noqa: BLE001 — un PDF/une liste ne casse jamais ici (D-ENF22-BLE001)
        logger.warning("residential_tranches_for : erreur absorbée, repli dégradé", exc_info=True)
        return None
    if not settings.residential_tiers:
        return None
    seuil = int(settings.selective_threshold_kwh or 150)
    tol = int(settings.tolerance_kwh or 0)
    pairs = []
    for t in settings.effective_tiers():
        mk = t["max_kwh"]
        if mk is not None and mk > seuil:
            mk = mk - tol
        pairs.append((mk, float(t["prix_kwh_ttc"])))
    return {"pairs": pairs, "selective_threshold": seuil, "boundary_tolerance": tol}


def bareme_effectif(company) -> dict:
    """AGNR11 — barème résidentiel EFFECTIF d'une société, forme du contrat
    ``contract_samples/bareme_effectif.json`` : tranches réglées
    (``residential_tranches_for``) + redevance compteur, ``source`` ``societe``
    si l'une des deux est saisie, sinon ``national`` (tout à ``None`` : l'écran
    garde ses constantes ONEE).
    """
    if company is None:
        return {"source": "national", "tranches": None,
                "redevance_compteur_mad_mois": None}
    existant = _reglages_tarif_existants(company)
    redevance = getattr(existant, "redevance_compteur_mad_mois", None)
    tranches = residential_tranches_for(company)
    if tranches is not None:
        tranches = {**tranches,
                    "pairs": [list(p) for p in tranches["pairs"]]}
    if tranches is None and redevance is None:
        return {"source": "national", "tranches": None,
                "redevance_compteur_mad_mois": None}
    return {
        "source": "societe",
        "tranches": tranches,
        "redevance_compteur_mad_mois":
            float(redevance) if redevance is not None else None,
    }


def _reglages_tarif_existants(company):
    """``TariffSettings`` DÉJÀ enregistré pour ``company``, ou ``None``.

    Lecture pure (jamais de ``get_or_create`` : un sélecteur n'écrit pas) —
    une société qui n'a jamais ouvert l'écran Tarification n'a rien saisi.
    """
    if company is None:
        return None
    from apps.parametres.models_tariff import TariffSettings
    return TariffSettings.objects.filter(company=company).first()


def tou_pour(company) -> dict | None:
    """CALX274 — grille horaire (time-of-use) SAISIE par la société, ou ``None``.

    ``None`` tant que les tranches horaires, leurs tarifs, la SOURCE et sa
    DATE ne sont pas tous saisis dans Paramètres → Tarification & ROI :
    l'appelant publie alors l'économie horaire ``None`` avec
    ``apps.parametres.tariff.MOTIF_TOU_NON_SAISI`` — jamais un tarif supposé.
    Forme rendue : voir ``apps.parametres.tariff.tou_depuis_reglages``.

    CALX275 — ``heures`` est soit une liste de 24 libellés (toute l'année),
    soit ``{saison: [24 libellés]}`` (saisons ``tariff.SAISONS_TOU``) : le
    lecteur résout l'heure d'un mois donné par
    ``apps.ventes.solar_design.tranches_du_mois`` (saison saisie, sinon
    ``annuel``, sinon ``tranche: None`` + motif — jamais « pleine » supposée).
    """
    from apps.parametres.tariff import tou_depuis_reglages
    return tou_depuis_reglages(_reglages_tarif_existants(company))


def indexation_pour(company) -> dict | None:
    """CALX279 — indexation annuelle du tarif SAISIE et sourcée, ou ``None``.

    ``None`` tant qu'aucun taux n'est saisi AVEC sa source : l'appelant
    projette alors à tarif CONSTANT (0 %) et publie la mention
    ``apps.parametres.tariff.MENTION_INDEXATION_NON_SAISIE`` — jamais 6 %/an.
    Sinon ``{'taux_pct', 'taux' (fraction), 'source'}``.
    """
    from apps.parametres.tariff import indexation_depuis_reglages
    return indexation_depuis_reglages(_reglages_tarif_existants(company))


# ── Pompage agricole — réglages société (Groupe AGR, 02/10/2026) ──────────


def charges_pompage_pour(company) -> list:
    """AGR207 — barème des charges solaires de pompage SAISI, ``[]`` sinon.

    ``[{libelle, montant_mad_an, source}]`` ; jamais une charge par défaut.
    """
    from apps.parametres.tariff import charges_pompage_depuis_reglages
    return charges_pompage_depuis_reglages(_reglages_tarif_existants(company))


def regle_fda_pompage_pour(company) -> dict:
    """AGR207 — règle FDA datée SAISIE et sourcée, ``{}`` sinon.

    USAGE INTERNE seulement (aide indicative de la vue interne) : aucun
    montant d'aide n'est jamais imprimé pour un client (D-AGR-6).
    """
    from apps.parametres.tariff import regle_fda_depuis_reglages
    return regle_fda_depuis_reglages(_reglages_tarif_existants(company))


#: AGR208 — clés des repères énergie agricole (contrat ``economie_pompage``).
REPERES_ENERGIE_AGRICOLE_CLES = (
    'butane_12kg_detail', 'butane_12kg_non_subventionne', 'gasoil_litre')
#: Repère réservé à la vue INTERNE (AGR205) : jamais servi côté client.
REPERE_INTERNE_SEULEMENT = 'butane_12kg_non_subventionne'


def _reperes_sources(company, cles):
    p = _profile(company)
    reperes = getattr(p, 'reperes_energie_agricole', None) or {}
    if not isinstance(reperes, dict):
        return []
    rendus = []
    for cle in cles:
        repere = reperes.get(cle)
        if not isinstance(repere, dict):
            continue
        source = str(repere.get('source') or '').strip()
        if not source or repere.get('valeur') in (None, ''):
            continue  # un repère SANS source (ou sans valeur) n'est jamais servi
        rendus.append({'cle': cle, 'valeur': repere.get('valeur'),
                       'source': source,
                       'releve_le': repere.get('releve_le') or None})
    return rendus


def reperes_energie_agricole_affiches(company) -> list:
    """AGR208 — repères énergie montrés À CÔTÉ du champ du générateur.

    ``[{cle, valeur, source, releve_le}]`` — seulement les repères qui ont une
    source (et une valeur), JAMAIS le repère « non subventionné ». Une simple
    indication datée : le prix retenu est celui DÉCLARÉ par le client (Q17,
    D-AGR-5), aucun repère ne pré-remplit un champ.
    """
    return _reperes_sources(company, tuple(
        c for c in REPERES_ENERGIE_AGRICOLE_CLES
        if c != REPERE_INTERNE_SEULEMENT))


def repere_butane_non_subventionne_interne(company) -> dict | None:
    """AGR208 — repère « butane au coût réel » pour la vue INTERNE (AGR205).

    ``{cle, valeur, source, releve_le}`` s'il est sourcé, sinon ``None``.
    Jamais servi côté client (D-AGR-5).
    """
    rendus = _reperes_sources(company, (REPERE_INTERNE_SEULEMENT,))
    return rendus[0] if rendus else None


# ── Catalogue « Réalisations » — la preuve de la touche J4 ─────────────────
# Ordre fondateur du 08/09/2026 : le message d'après-devis « Voici une
# installation comparable à la vôtre » ne se remplit plus à la main. Ces
# lectures choisissent l'installation RÉELLE à montrer. Tout est PUR : aucune
# écriture, et rien n'est fabriqué — sans candidate crédible on rend ``None``,
# et le rendu OMET la phrase (MRY13) au lieu d'inventer une preuve.


def _ville_canonique(texte):
    """Nom canonique du gazetier pour ``texte``, sinon le texte nettoyé.

    Même règle que ``villes_resolution.corriger_ville`` (VREF 07/09/2026) :
    seule une résolution CONFIANTE (``exacte``/``corrigee``) remplace le
    texte ; ``ambigue``/``inconnue`` le laissent intact — on ne devine pas
    une ville."""
    from .villes_resolution import corriger_ville
    return corriger_ville((texte or "").strip())


def _cle_recence(realisation):
    """Clé de tri « la plus récente d'abord » (mise en service, puis id).

    Une mise en service inconnue n'est jamais promue devant une date réelle :
    elle prend la date minimale."""
    return (realisation.mise_en_service or datetime.date.min,
            realisation.id or 0)


def _puissance_du_dernier_devis(lead):
    """kWc du dernier devis calepiné du lead, ou ``None``.

    Lecture cross-app par le SÉLECTEUR de ``ventes``
    (``conception_pour_lead``), jamais par ses modèles — frontière M3. Ce
    sélecteur ne regarde que les devis PORTANT UN CALEPINAGE (``roof_layout``)
    et retombe sur ``etude_params['puissance_kwc']`` : un lead sans conception
    3D rend donc ``None``, ce qui fait simplement tomber le départage par
    puissance sur « la plus récente ». Aucun chiffre n'est fabriqué ici."""
    try:
        from apps.ventes.selectors import conception_pour_lead
        kwc = (conception_pour_lead(lead, lead.company) or {}).get("kwc")
        return float(kwc) if kwc not in (None, "") else None
    except Exception:  # noqa: BLE001 — un message ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("_puissance_du_dernier_devis : erreur absorbée, repli dégradé", exc_info=True)
        return None


def _repli(lignes, cible):
    """Repli fondateur (08/09/2026) : sans réalisation dans la ville ni dans le
    rayon, on montre quand même la DERNIÈRE installation de la société — celle
    dont la puissance est la plus proche de ``cible`` (kWc du devis du lead) si
    elle est connue, sinon la plus récente. ``lignes`` est trié « la plus
    récente d'abord »."""
    if not lignes:
        return None
    chiffrees = [r for r in lignes if r.puissance_kwc is not None]
    if cible is not None and chiffrees:
        return min(chiffrees,
                   key=lambda r: abs(float(r.puissance_kwc) - cible))
    return lignes[0]


def _lignes_du_segment(lignes, lead):
    """AGR513 — les réalisations éligibles au segment du lead (D-AGR-10)."""
    from .models_realisations import Realisation
    agricole = Realisation.SEGMENT_AGRICOLE
    segment_lead = (getattr(lead, "type_installation", None) or "").strip()
    if segment_lead == agricole:
        return [r for r in lignes if r.segment == agricole]
    return [r for r in lignes if r.segment != agricole]


#: CIQ515 — segments PROFESSIONNELS : une preuve J4 d'un lead pro est une
#: réalisation commerciale/industrielle, jamais une villa.
SEGMENTS_PRO = ('commercial', 'industriel')


def _kwc_dernier_devis_pro(lead):
    """CIQ515 — kWc du dernier devis du lead (taille C&I retenue, sinon
    calepinage), lu par le sélecteur ``ventes`` (frontière M3)."""
    try:
        from apps.ventes.selectors import kwc_dernier_devis
        return kwc_dernier_devis(lead, lead.company)
    except Exception:  # noqa: BLE001 — un message ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("_kwc_dernier_devis_pro : erreur absorbée, repli dégradé", exc_info=True)
        return None


def _realisation_pro(lead, lignes):
    """CIQ515 — preuve d'un lead ``commercial``/``industriel`` : seules les
    réalisations ACTIVES d'un segment pro sont éligibles (même segment
    d'abord), classées par écart de puissance au kWc du dernier devis du
    lead, puis par distance, puis la plus récente. Rien d'éligible ⇒ None
    (la J4 est retirée par AGR514). Jamais une villa, jamais une réalisation
    sans segment."""
    from apps.crm.selectors import ville_effective
    from .villes_maroc import coordonnees_ville
    from .villes_resolution import _haversine_km

    eligibles = [r for r in lignes if r.segment in SEGMENTS_PRO]
    if not eligibles:
        return None
    segment_lead = (getattr(lead, "type_installation", None) or "").strip()
    cible = _kwc_dernier_devis_pro(lead)
    ville_lead = _ville_canonique(ville_effective(lead))
    origine = coordonnees_ville(ville_lead) if ville_lead else None
    infini = float("inf")

    def cle(rang_realisation):
        rang, r = rang_realisation
        ecart = (abs(float(r.puissance_kwc) - cible)
                 if cible is not None and r.puissance_kwc is not None
                 else infini)
        distance = infini
        if origine is not None:
            coords = coordonnees_ville(r.ville)
            if coords is not None:
                distance = _haversine_km(origine, coords)
        return (r.segment != segment_lead, ecart, distance, rang)

    # ``eligibles`` est trié « la plus récente d'abord » : le rang départage.
    return min(enumerate(eligibles), key=cle)[1]


def realisation_pour_lead(lead):
    """La réalisation à MONTRER à ce lead, ou ``None``.

    Ordre de choix, strictement :

    a. **même ville** (nom canonique du gazetier des deux côtés) — s'il y en a
       plusieurs, celle dont la puissance est la plus proche de celle du
       dernier devis du lead quand elle est connue, sinon la plus récente ;
    b. sinon la **plus proche** à vol d'oiseau (haversine sur les coordonnées
       du gazetier), dans la limite de ``RAYON_PREUVE_KM`` ;
    c. sinon (repli fondateur 08/09/2026, lead de Sidi Hashass à 400 km de
       tout chantier : « show our last installation… similar size ») la
       DERNIÈRE installation de la société — puissance la plus proche du
       devis du lead si elle est connue, sinon la plus récente. La ville
       affichée reste la SIENNE, vraie : « comparable » parle de la taille,
       jamais du lieu.

    La ville du lead est ``ville_reference`` (ville ERP de rattachement choisie
    sur l'écran « Vérifier la ville ») quand elle existe, sinon ``ville`` — le
    texte tapé par le client. Un lead SANS ville reçoit le repli (c).

    Lecture PURE (aucune écriture), scopée à ``lead.company``."""
    company = getattr(lead, "company", None) if lead is not None else None
    if company is None:
        return None

    from .models_realisations import Realisation
    from .villes_maroc import coordonnees_ville
    from .villes_resolution import _haversine_km  # même formule, une seule fois

    lignes = sorted(
        Realisation.objects.filter(company=company, actif=True),
        key=_cle_recence, reverse=True)
    # CIQ515 — lead PRO : règle stricte (segment pro, taille, distance).
    segment_du_lead = (getattr(lead, "type_installation", None) or "").strip()
    if segment_du_lead in SEGMENTS_PRO:
        return _realisation_pro(lead, lignes)
    # AGR513 (D-AGR-10) — filtre de SEGMENT, AVANT les trois règles : un lead
    # agricole ne voit qu'une réalisation `agricole` (jamais un toit à sa
    # place) ; un lead non agricole (ou sans type) voit tout SAUF l'agricole,
    # réalisations sans segment comprises — le résidentiel reste identique.
    lignes = _lignes_du_segment(lignes, lead)
    if not lignes:
        return None

    # QJR586 — la ville de CALCUL du lead, en un seul point (crm).
    from apps.crm.selectors import ville_effective
    ville_lead = _ville_canonique(ville_effective(lead))
    if not ville_lead:
        return _repli(lignes, _puissance_du_dernier_devis(lead))

    # (a) Même ville. ``lignes`` est déjà trié du plus récent au plus ancien :
    # ``min`` renvoyant le PREMIER minimum, un ex æquo de puissance revient
    # naturellement à la réalisation la plus récente.
    memes = [r for r in lignes
             if _ville_canonique(r.ville).casefold() == ville_lead.casefold()]
    if memes:
        if len(memes) == 1:
            return memes[0]
        cible = _puissance_du_dernier_devis(lead)
        chiffrees = [r for r in memes if r.puissance_kwc is not None]
        if cible is not None and chiffrees:
            return min(chiffrees,
                       key=lambda r: abs(float(r.puissance_kwc) - cible))
        return memes[0]

    # (b) La plus proche, dans le rayon. Une ville absente du gazetier (des
    # deux côtés) n'a pas de coordonnées : elle ne participe pas au calcul
    # plutôt que d'être placée arbitrairement.
    origine = coordonnees_ville(ville_lead)
    if origine is None:
        return _repli(lignes, _puissance_du_dernier_devis(lead))
    meilleure, distance_min = None, None
    for realisation in lignes:
        coords = coordonnees_ville(realisation.ville)
        if coords is None:
            continue
        distance = _haversine_km(origine, coords)
        if distance > RAYON_PREUVE_KM:
            continue
        if distance_min is None or distance < distance_min:
            meilleure, distance_min = realisation, distance
    if meilleure is not None:
        return meilleure
    return _repli(lignes, _puissance_du_dernier_devis(lead))


def realisations_proches(lead, limite=5):
    """AGR516 — les réalisations RÉELLES proches d'un lead, pour la fiche.

    Forme du contrat ``crm/contract_samples/lead_references_proches.json`` :
    ``[{id, titre, ville, distance_km, mise_en_service, url_page,
    lien_video}]``. ACTIVES seulement, filtrées par le segment du lead
    (AGR513, mêmes règles que ``realisation_pour_lead``), triées par distance
    haversine croissante (mêmes villes du gazetier), les distances inconnues
    (``None``) en dernier — puis la plus récente d'abord. ``distance_km`` est
    un ENTIER, ``None`` quand la ville d'un des deux côtés n'a pas de
    coordonnées (jamais une distance devinée). La ville seulement : aucun nom
    de client, aucune adresse. Lecture PURE, scopée à ``lead.company``."""
    company = getattr(lead, "company", None) if lead is not None else None
    if company is None:
        return []

    from .models_realisations import Realisation
    from .villes_maroc import coordonnees_ville
    from .villes_resolution import _haversine_km

    lignes = sorted(
        Realisation.objects.filter(company=company, actif=True),
        key=_cle_recence, reverse=True)
    lignes = _lignes_du_segment(lignes, lead)
    if not lignes:
        return []

    from apps.crm.selectors import ville_effective
    ville_lead = _ville_canonique(ville_effective(lead))
    origine = coordonnees_ville(ville_lead) if ville_lead else None

    mesurees = []
    for rang, realisation in enumerate(lignes):  # `lignes` : récentes d'abord
        distance = None
        if origine is not None:
            coords = coordonnees_ville(realisation.ville)
            if coords is not None:
                distance = int(round(_haversine_km(origine, coords)))
        mesurees.append((distance, rang, realisation))
    mesurees.sort(key=lambda t: (t[0] is None,
                                 t[0] if t[0] is not None else 0, t[1]))

    resultat = []
    for distance, _rang, r in mesurees[:max(0, int(limite))]:
        mise = r.mise_en_service
        resultat.append({
            "id": r.pk,
            "titre": r.titre,
            "ville": (r.ville or "").strip(),
            "distance_km": distance,
            "mise_en_service": mise.strftime("%Y-%m") if mise else None,
            "url_page": (r.url_page or "").strip(),
            "lien_video": (r.lien_video or "").strip(),
        })
    return resultat


def cgv_bullets_societe(company):
    """ERR-QJR668 — les puces CGV que la société a RENSEIGNÉES
    (``DocumentTemplates.cgv_bullets``), TELLES QUELLES (marqueurs
    ``{acompte}`` / ``{materiel}`` / ``{solde}`` / ``{tva_note}`` conservés :
    le moteur les substitue au rendu), ou ``None`` quand elle n'en a saisi
    aucune. Lecture seule : aucun enregistrement n'est créé
    (``DocumentTemplates.get`` en crée un)."""
    if company is None:
        return None
    from apps.parametres.models_documents import DocumentTemplates
    modele = DocumentTemplates.objects.filter(company=company).first()
    puces = getattr(modele, 'cgv_bullets', None)
    if not isinstance(puces, list):
        return None
    puces = [str(p) for p in puces if str(p or '').strip()]
    return puces or None


#: CIQ218 — modes qui portent leurs propres conditions générales C&I.
MODES_CGV_CI = ('commercial', 'industriel')


def cgv_variante_ci(company, mode):
    """CIQ218 — la variante C&I SAISIE pour ``mode`` (``{titre, bullets,
    mode}``), sinon l'AUTRE variante C&I, sinon ``None``. Jamais les puces
    société ici : voir :func:`cgv_mode_societe`. Lecture seule."""
    if company is None or mode not in MODES_CGV_CI:
        return None
    from apps.parametres.models_documents import DocumentTemplates
    modele = DocumentTemplates.objects.filter(company=company).first()
    variantes = getattr(modele, 'cgv_par_mode', None)
    if not isinstance(variantes, dict):
        return None
    autre = [m for m in MODES_CGV_CI if m != mode]
    for cle in [mode] + autre:
        variante = variantes.get(cle)
        if not isinstance(variante, dict):
            continue
        puces = [str(p) for p in (variante.get('bullets') or [])
                 if str(p or '').strip()]
        if puces:
            return {'titre': str(variante.get('titre') or ''),
                    'bullets': puces, 'mode': cle}
    return None


def cgv_mode_societe(company, mode):
    """CIQ218 — les conditions générales à geler pour un devis de ``mode`` :
    la variante C&I du mode, sinon l'autre variante C&I, sinon les puces
    société d'hier (``{'bullets': [...]}`` sans ``mode``), sinon ``None``.
    Marqueurs conservés (le moteur les substitue au rendu)."""
    variante = cgv_variante_ci(company, mode)
    if variante is not None:
        return variante
    puces = cgv_bullets_societe(company)
    return {'bullets': puces} if puces else None


def derniere_modification_par_onglet(company):
    """TP-46 — ``{onglet: {'qui', 'timestamp'}}`` : la dernière modification
    de chaque écran des Paramètres, en UNE requête. Un écran sans trace est
    absent."""
    from .journal_lisible import nom_de, onglet_de
    from .models_audit import SettingsAuditLog

    lignes = (SettingsAuditLog.objects.filter(company=company)
              .select_related('user')
              .order_by('section', 'field', '-timestamp', '-id')
              .distinct('section', 'field'))
    dernieres = {}
    for ligne in lignes:
        onglet = onglet_de(ligne.section, ligne.field)
        connue = dernieres.get(onglet)
        if onglet and (connue is None or ligne.timestamp > connue.timestamp):
            dernieres[onglet] = ligne
    return {onglet: {'qui': nom_de(ligne.user), 'timestamp': ligne.timestamp}
            for onglet, ligne in dernieres.items()}


# ── TP-28 — « Il reste à régler » ───────────────────────────────────────────
#: (clé, champ du profil, libellé, raison, identifiant du champ à l'écran).
#: Les quatre premières lignes de raison reprennent les mentions que
#: ``Facture.mentions_manquantes`` exige ; les autres disent ce que la facture
#: imprime quand le réglage est rempli.
_MENTION = "Mention obligatoire sur vos factures."
_REGLAGES_DES_DOCUMENTS = (
    ("nom", "nom", "Nom de la société", _MENTION, "pe-nom"),
    ("ice", "ice", "ICE", _MENTION, "pe-ice"),
    ("identifiant_fiscal", "identifiant_fiscal", "Identifiant fiscal (IF)",
     _MENTION, "pe-if"),
    ("rc", "rc", "Registre de commerce (RC)", _MENTION, "pe-rc"),
    ("adresse", "adresse", "Adresse",
     "Sans elle, vos factures partent sans votre adresse.", "pe-adresse"),
    ("telephone", "telephone", "Téléphone",
     "Sans lui, vos devis et factures partent sans votre numéro.", "pe-telephone"),
    ("rib", "rib", "RIB",
     "Sans lui, vos factures partent sans RIB pour le virement.", "pe-rib"),
    ("logo", "logo_key", "Logo",
     "Sans lui, vos devis et factures partent sans votre logo.", "pe-logo"),
)


def envoi_client_coupe(company, cle) -> bool:
    """TP-48 — la société a-t-elle coupé l'envoi automatique ``cle`` (une clé
    de ``envois_clients.ENVOIS``) ? Lu par CHAQUE code qui fait partir un
    message, juste avant l'envoi."""
    from .models import CompanyProfile
    if company is None:
        return False
    return cle in (CompanyProfile.lire(company=company).envois_client_coupes
                   or [])


def manques_du_devis(company) -> list:
    """Ce qui manque sur un devis prêt à partir : ICE, téléphone, logo. Pour
    PRÉVENIR à l'envoi, jamais pour bloquer (fondateur, 02/01/2027)."""
    return [m for m in reste_a_regler(company)
            if m["cle"] in ("ice", "telephone", "logo")]


def reste_a_regler(company) -> list:
    """Les réglages des documents encore vides pour CETTE société.

    Lecture directe (une panne de lecture remonte : jamais un « tout est réglé »
    de repli). Aucune valeur de réglage n'est renvoyée.
    """
    from .models import CompanyProfile
    profil = CompanyProfile.lire(company)
    return [
        {"cle": cle, "libelle": libelle, "raison": raison,
         "onglet": "societe", "champ": ecran}
        for cle, champ, libelle, raison, ecran in _REGLAGES_DES_DOCUMENTS
        if not (getattr(profil, champ, "") or "").strip()
    ]
