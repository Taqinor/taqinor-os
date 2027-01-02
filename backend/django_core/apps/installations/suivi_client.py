"""ACHT1370 — ce que voit le client de son chantier (contrat
``contract_samples/chantier_suivi_client.json``). UN constructeur, deux portes
aux réponses identiques : ``GET chantiers/{id}/suivi-client/`` (personnel) et
la clé ``suivi_client`` du lien public « technicien en route » (sans compte).

LISTE BLANCHE : seules les clés de ``CLES`` sortent ; aucun prix, aucune marge,
aucun montant, aucun produit, aucun identifiant de connexion. Lecture seule :
aucun jeton n'est créé ici. D-CHL5-47 (25/12/2026) : ``documents`` = les
comptes rendus seulement ; un document à montants (devis, reçu) ne se donne
jamais sur un lien sans compte. ACHT1520 : ``garanties`` (durées saisies sur le
chantier, sinon rien) et ``nouvelles`` (passages d'étape datés, en mots du
client) ; ``salutation_client`` et ``conseiller`` lisent les sélecteurs de
l'en-tête de la fiche (ACHT1501 / ACHT1502), la règle n'est pas recopiée ici.

Rejeu C1 — ``pose.date_debut`` et l'équipe viennent de ``date_de_pose`` (règle
unique : intervention de pose non annulée la plus proche, sinon
``date_pose_prevue``) ; dès l'étape « Pose », ``date_debut`` est le début RÉEL
quand il est connu, puis ``date_fin`` le dernier jour réellement fait : la
composition de la fiche du bureau (``periode_pose.periode_de_pose``),
et « commencée » comme la date de l'étape ne viennent que de
lui, jamais d'une date seulement prévue. Étape : celle du STATUT du chantier
(``STATUT_ORDER``), rien d'autre — la fiche et le client disent la même étape,
sauf « clôturé » sans PV de réception signé, où le client lit la réception
comme étape restante.

Rejeu N3 — une arrivée enregistrée (``arrivee_site_le``) ne fait plus sauter
l'étape : elle sert seulement ``pose.equipe_sur_place`` (arrivée AUJOURD'HUI
sur une intervention de pose non annulée, pas encore rentrée au dépôt)."""

import re
import unicodedata

from core.dates import aujourd_hui_local

from .nom_client import nom_affiche_client
from .date_de_pose import intervention_de_pose
from .models import Installation, Intervention

#: Les sept étapes dites avec les MOTS DU CLIENT (exception voulue de la
#: maquette TelClient) ; ordre et clés = ``Installation.STATUT_ORDER``.
MOTS_DU_CLIENT = {
    'signe': 'Devis signé',
    'materiel_commande': 'Matériel commandé',
    'planifie': 'Pose planifiée',
    'en_cours': 'Pose',
    'installe': 'Mise en service',
    'receptionne': 'Réception avec vous',
    'cloture': 'Dossier complet et garanties',
}

LIBELLE_MATERIEL_RECU = 'Matériel reçu'

#: Un devis accepté au bureau n'a pas été signé par le client : l'étape dit
#: « accepté ». Le PDF remis garde son cadre « Bon pour accord » vide (moteur de devis) : il
#: ne s'appelle pas « signé » tant qu'il ne montre pas la signature.
LIBELLE_DEVIS = 'Devis accepté'

CLES = ('societe', 'client_nom', 'lieu', 'salutation_client', 'etape_courante', 'etapes',
        'pose', 'prochain_passage', 'equipe', 'nouvelles', 'garanties', 'documents',
        'conseiller', 'dossier_reseau', 'prochaine_nouvelle',
        'pannes', 'panne_signalable')

#: ACHT1520 — un passage d'étape dit au client (« Dernières nouvelles »).
NOUVELLE_D_ETAPE = {
    'signe': 'Votre devis est signé.',
    'materiel_commande': 'Votre matériel est commandé.',
    'en_cours': 'La pose a commencé.',
    'installe': 'Votre installation est mise en service.',
    'receptionne': 'La réception est faite avec vous.',
    'cloture': 'Votre dossier est complet.',
}
#: Les deux étapes dont les mots dépendent du fait constaté.
NOUVELLE_DU_LIBELLE = {
    LIBELLE_DEVIS: 'Votre devis est accepté.',
    LIBELLE_MATERIEL_RECU: 'Votre matériel est reçu.',
}
MAX_NOUVELLES = 8

#: ACHT1520 — garanties saisies sur le chantier (champ en mois, libellé client).
GARANTIES = (
    ('installation', 'Garantie de pose', 'garantie_installation_mois'),
    ('etancheite', "Garantie d'étanchéité", 'garantie_etancheite_mois'),
)


def _iso(valeur):
    return valeur.isoformat() if valeur else None


def _jour_en_lettres(jour):
    """« 28 décembre »."""
    from .synthese_chantiers import _MOIS
    return f"{'1er' if jour.day == 1 else jour.day} {_MOIS[jour.month - 1]}"


def _prenom(user):
    """Prénom seul, par la règle unique ``nom_public`` : jamais l'identifiant
    de connexion ni un courriel, même saisis dans le champ prénom."""
    return nom_public(user)


def est_un_prenom(texte):
    """Un prénom montré au client : ni « @ », ni point, ni chiffre (un
    identifiant de connexion ou un courriel saisi dans le champ prénom n'en
    est pas un)."""
    texte = (texte or '').strip()
    return bool(texte) and not any(c in '@.' or c.isdigit() for c in texte)


def nom_public(user):
    """ACHT1519 — une personne nommée au CLIENT : son PRÉNOM seul (rejeu C1 :
    jamais le nom de famille, l'écran dit « L'équipe de Hamza »), sinon
    ``None``. Jamais l'identifiant de connexion, un courriel (ni sa partie
    avant « @ ») ni un repli sur la raison sociale : le bloc est alors omis."""
    if user is None:
        return None
    nom = (getattr(user, 'first_name', '') or '').strip()
    interdits = {(getattr(user, 'username', '') or '').strip().lower(),
                 (getattr(user, 'email', '') or '').strip().lower(),
                 (getattr(user, 'email', '') or '').split('@')[0].strip().lower()}
    if not est_un_prenom(nom) or nom.islower() or nom.lower() in interdits - {''} \
            or tire_de_l_identifiant(nom, user):
        return None
    return nom


def tire_de_l_identifiant(prenom, compte):
    """PC5-03 — LA règle de toutes les sorties vers le client (page, compte
    rendu, équipe, conseiller) : le « prénom » d'un compte SANS nom de famille
    qui n'est que le début de son identifiant ou de son courriel (« Rev » de
    ``rev.chef``, « Hkarim » de ``hkarim``) est une saisie machinale, pas un
    prénom renseigné — aucun nom n'est alors servi (« votre équipe », « votre
    conseiller »). Avec un nom de famille, « Karim » de ``karim.benali`` est
    bien un prénom."""
    if compte is None or (getattr(compte, 'last_name', '') or '').strip():
        return False
    debut = (prenom or '').strip().lower()
    return bool(debut) and any(
        (identifiant or '').strip().lower().startswith(debut)
        for identifiant in (getattr(compte, 'username', ''), getattr(compte, 'email', '')))


def arrivee_a_venir(intervention, jour=None):
    """ACHT1519 — vrai si l'arrivée de ``intervention`` est encore à venir :
    datée d'aujourd'hui ou plus tard ET sans arrivée sur site enregistrée.
    Jamais une « arrivée prévue » dans le passé."""
    if intervention is None or intervention.date_prevue is None:
        return False
    return (intervention.date_prevue >= (jour or aujourd_hui_local())
            and intervention.arrivee_site_le is None)


#: Une visite annoncée au client : ni commencée, ni finie.
STATUTS_A_VENIR = (Intervention.Statut.A_PREPARER, Intervention.Statut.PRETE,
                   Intervention.Statut.EN_ROUTE)


def passage_a_annoncer(visites, periode, jour):
    """La première visite de ``visites`` que la page n'annonce pas déjà par sa
    période de pose, ou ``None``. Un jour de pose est déjà dit ; il ne revient
    ici que si l'équipe est en route, ou si la pose a commencé et que son heure
    est promise. Fonction pure."""
    debut = periode['debut']
    fin = max(periode['fin'] or debut, debut) if debut else None
    commencee = bool(periode['en_cours'].get('debut_pose'))

    def deja_dit(v):
        if v.statut == Intervention.Statut.EN_ROUTE or periode['faite'] or debut is None:
            return False
        if v.type_intervention == Intervention.Type.POSE and debut <= v.date_prevue <= fin:
            return not (commencee and v.fenetre_debut)
        return v.date_prevue == debut and not v.fenetre_debut

    return next((v for v in sorted(visites, key=lambda v: (v.date_prevue, v.pk))
                 if v.statut in STATUTS_A_VENIR and v.date_realisee is None
                 and arrivee_a_venir(v, jour) and not deja_dit(v)), None)


#: Types dont le libellé est féminin : « Pose prévue », « Raccordement prévu ».
TYPES_AU_FEMININ = frozenset((
    Intervention.Type.POSE, Intervention.Type.MISE_EN_SERVICE,
    Intervention.Type.REVERIFICATION_62446))


def _prochain_passage(installation, periode):
    """La prochaine visite du CHANTIER telle que le client la lit : la même sur
    chacun de ses liens et dans l'aperçu du bureau. ``None`` sans visite à dire."""
    jour = aujourd_hui_local()
    visite = passage_a_annoncer(Intervention.objects.filter(
        installation=installation, company_id=installation.company_id,
        annulee=False, date_prevue__gte=jour), periode, jour)
    if visite is None:
        return None
    libelle = str(visite.get_type_intervention_display())
    accord = 'prévue' if visite.type_intervention in TYPES_AU_FEMININ else 'prévu'
    return {'libelle': libelle, 'annonce': f'{libelle} {accord}',
            'date_prevue': _iso(visite.date_prevue),
            'fenetre_debut': _iso(visite.fenetre_debut),
            'fenetre_fin': _iso(visite.fenetre_fin),
            'en_route': visite.statut == Intervention.Statut.EN_ROUTE}


def _equipe_sur_place(installation):
    """Vrai si une intervention de pose non annulée du chantier a son arrivée
    sur site enregistrée AUJOURD'HUI (jour local) et que sa journée n'est pas
    finie (``fin_de_l_arret``, l'état servi au technicien et au bureau) :
    l'équipe est chez le client en ce moment."""
    from .gps_tracking_service import fin_de_l_arret
    jour = aujourd_hui_local()
    return any(aujourd_hui_local(i.arrivee_site_le) == jour and fin_de_l_arret(i) is None
               for i in Intervention.objects
               .filter(installation=installation, company_id=installation.company_id,
                       type_intervention=Intervention.Type.POSE, annulee=False,
                       arrivee_site_le__isnull=False)
               .only('arrivee_site_le', 'retour_depot_le', 'date_prevue'))


def debut_reel_de_pose(installation):
    """Le premier jour où la pose a RÉELLEMENT commencé, ``None`` sans fait :
    la règle de ``selectors_lot.debuts_reels_de_pose`` (écrite une seule fois,
    la même pour la carte et la fiche du bureau), lue pour UN chantier."""
    from .selectors_lot import debuts_reels_de_pose
    return debuts_reels_de_pose(installation.company_id, [installation.pk]).get(installation.pk)


def signe_en_ligne(installation):
    """Le client a-t-il lui-même signé le devis du chantier ?"""
    from apps.ventes.selectors_calepinage import devis_est_signe
    return devis_est_signe(installation.devis)


def _etapes(installation, debut_reel=None):
    # Une date dite au client n'est jamais le jour d'un clic : la date réelle,
    # sinon la date prévue dite « prévue », sinon aucune (``jours_reels``) ;
    # sans date réelle, aucune nouvelle (ACHT1520). La frise du bureau, elle,
    # garde le passage noté au journal.
    from .jours_reels import dates_dites_au_client, reception_dite
    from .selectors_recette import pv_reception_signe
    dates, aujourd_hui = dates_dites_au_client(installation), aujourd_hui_local()
    canon = Installation.canonical_statut(installation.statut)
    # Sans PV signé, un chantier « clôturé » n'a pas tout fait : l'étape
    # restante est la réception avec le client.
    if canon == Installation.Statut.CLOTURE and not pv_reception_signe(installation):
        canon = Installation.Statut.RECEPTIONNE
    ordre = [str(s) for s in Installation.STATUT_ORDER]
    rang = ordre.index(canon) if canon in ordre else 0
    tout_fait = canon == Installation.Statut.CLOTURE
    etapes, derniere = [], None
    for i, cle in enumerate(ordre):
        libelle = MOTS_DU_CLIENT[cle]
        if cle == 'signe' and not signe_en_ligne(installation):
            libelle = LIBELLE_DEVIS
        etat = 'fait' if i < rang or tout_fait else ('en_cours' if i == rang else 'a_venir')
        date, prevue = dates.get(cle, (None, None))
        if cle == 'en_cours':
            # PC3-02 — même premier jour que le bloc « pose » : le début RÉEL,
            # sans lui aucune date (ni « La pose a commencé. »).
            date = debut_reel if etat != 'a_venir' else None
        if cle == 'materiel_commande' and etat != 'a_venir':
            # Rejeu tour 2 — matériel entièrement reçu : la page le dit, avec
            # la date de réception (« reçu le 15 déc. »), plus la commande.
            from apps.achats.selectors import date_materiel_recu_du_chantier
            recu = date_materiel_recu_du_chantier(installation)
            if recu is not None:
                libelle, date = LIBELLE_MATERIEL_RECU, recu
        # D-PP-57 — un jour prévu qui est passé ne se redit sur aucune étape : l'étape en
        # cours dit seulement que sa nouvelle date est à fixer (phrase de la page).
        depassee = bool(etat == 'en_cours' and date is None and prevue and prevue < aujourd_hui)
        if cle == 'receptionne' and (date or prevue):
            date, prevue = reception_dite(installation, date, prevue)  # ZB-2
        if prevue is not None and prevue >= aujourd_hui and (etat == 'a_venir' or date is None):
            libelle = f'{libelle}, prévue le {_jour_en_lettres(prevue)}'
        # ACHT1519 — chronologie croissante dans l'ordre des étapes : une date
        # antérieure à une étape précédente, ou portée par une étape pas
        # encore atteinte, est OMISE (jamais corrigée).
        if date is not None and (etat == 'a_venir' or (derniere is not None and date < derniere)):
            date = None
        derniere = date or derniere
        etapes.append({'cle': cle, 'libelle': libelle, 'etat': etat, 'date': _iso(date),
                       'date_depassee': depassee})
    return rang + 1, etapes


def garanties(installation):
    """ACHT1520 — les garanties RÉELLEMENT saisies sur le chantier ; une durée
    vide ou nulle n'a pas de ligne (rien d'inventé, aucun nom de produit)."""
    lignes = []
    for cle, libelle, champ in GARANTIES:
        mois = getattr(installation, champ, None)
        if mois and mois > 0:
            lignes.append({'cle': cle, 'libelle': libelle, 'duree_mois': int(mois)})
    return lignes


def garanties_du_chantier(company, client_id, chantier_id):
    """PT-30 — les mêmes lignes, pour UN chantier de ce client (sinon vide)."""
    from .selectors import chantier_du_client_portail_obj
    chantier = chantier_du_client_portail_obj(company, client_id, chantier_id)
    return garanties(chantier) if chantier is not None else []


def nouvelle_de_visite(installation):
    """ACHT1520 — la visite technique FAITE avant le chantier, si elle existe
    (lead lié, visite réalisée) : une ligne datée ; sinon rien."""
    from apps.visites.selectors_delais import date_visite_faite_du_lead
    jour = date_visite_faite_du_lead(installation.company, installation.lead_id)
    if jour is None:
        return []
    return [{'type': 'visite', 'date': jour.isoformat(),
             'texte': 'La visite technique est faite.', 'photo_url': None}]


def _duree_jours(installation, debut, fin, faite=False):
    """Durée de la pose : les jours PLANIFIÉS, ceux du Planning et de la fiche
    (``jours_de_pose_par_chantier``) : jamais un jour que personne n'a posé au
    planning. Sans aucune pose datée : la durée saisie, sinon comptée du début
    à la fin servis (les deux compris), sinon ``None``. Pose ``faite`` aux deux
    bouts connus : ses jours réels."""
    if not (faite and fin):
        from .selectors_lot import jours_de_pose_par_chantier
        planifies, _ = jours_de_pose_par_chantier(
            installation.company, [installation.pk]).get(installation.pk, ((), None))
        if planifies:
            return len(planifies)
    if installation.duree_pose_jours and not (faite and fin):
        return installation.duree_pose_jours
    if debut is not None and fin is not None and fin >= debut:
        return (fin - debut).days + 1
    return None


def nouvelles(etapes, photos=(), pv_signe=False):
    """ACHT1520 — « Dernières nouvelles » : les passages d'étape ATTEINTS et
    DATÉS (dates déjà filtrées par ``_etapes``), plus les ``photos`` relues
    (lignes prêtes, ACHT1903) ; de la plus récente à la plus ancienne, au plus
    ``MAX_NOUVELLES``. Une étape sans date ne produit aucune ligne.

    ``pv_signe`` — « La réception est faite avec vous » dit un PV SIGNÉ, jamais
    une date saisie seule (la mise en service prononce le statut)."""
    lignes = [{'type': 'etape', 'date': e['date'],
               'texte': NOUVELLE_DU_LIBELLE.get(e['libelle']) or NOUVELLE_D_ETAPE[e['cle']],
               'photo_url': None}
              for e in etapes
              if e['date'] and e['etat'] != 'a_venir' and e['cle'] in NOUVELLE_D_ETAPE
              and (pv_signe or e['cle'] != 'receptionne')]
    lignes += list(photos)
    # Tri stable : à date égale, l'étape la plus avancée d'abord.
    lignes.reverse()
    lignes.sort(key=lambda ligne: ligne['date'], reverse=True)
    return lignes[:MAX_NOUVELLES]


def _de_l_entete(nom, installation):
    """Appelle un sélecteur de ``entete_chantier`` (source unique de la fiche
    ET de la page publique : ``salutation_client``, ``conseiller_du_chantier``).
    ``None`` tant que le sélecteur n'est pas livré dans cette base de code."""
    from . import entete_chantier
    selecteur = getattr(entete_chantier, nom, None)
    return selecteur(installation) if selecteur is not None else None


#: Premier mot d'une raison sociale saisie à la place d'un prénom sur un client
#: resté « particulier ». Un vrai prénom (« Riad ») n'a pas sa place ici.
MOTS_DE_SOCIETE = frozenset(
    'hotel usine ferme cooperative societe ste sarl sa entreprise ets etablissement '
    'etablissements groupe domaine ecole clinique pharmacie boulangerie restaurant cafe '
    'villa residence syndic association atelier station garage centre complexe maison '
    'immeuble appartement bureau bureaux magasin dar palais mosquee hammam lotissement '
    'chantier depot hangar'.split())


def _mots(texte):
    """Les mots de ``texte``, en minuscules et sans accent."""
    plat = unicodedata.normalize('NFD', texte or '').encode('ascii', 'ignore').decode()
    return re.findall(r'[a-z0-9]+', plat.lower())


def _salutation(installation):
    """Salutation de l'en-tête (ACHT1501) ; ``appel`` ``None`` = « Bonjour » seul.

    Entreprise (``type_client``) : la personne « à l'attention de », sinon le
    nom enregistré de la société (« Bonjour Atlas SARL ») ; la civilité du lead
    n'est jamais mise devant une raison sociale.
    Particulier : ni un nom de famille seul, ni « Bonjour Coopérative »."""
    lue = _de_l_entete('salutation_client', installation)
    if not lue:
        return lue
    client = getattr(installation, 'client', None)
    if getattr(client, 'type_client', None) == 'entreprise':
        nom = (client.contact_nom or '').strip() or nom_affiche_client(client.prenom, client.nom)
        return {**lue, 'civilite': None, 'prenom': None, 'appel': nom or None}
    prenom = lue.get('prenom')
    if not lue.get('civilite') and (not prenom or MOTS_DE_SOCIETE.intersection(_mots(prenom)[:1])):
        lue = {**lue, 'appel': None}
    return lue


def _role_du_poste(poste):
    """« votre conseillère » / « votre conseiller » tel que le POSTE du compte
    le dit, ``None`` sinon ou s'il porte les deux formes : le genre d'une
    personne ne se devine jamais de son prénom."""
    mots = _mots(poste)
    if 'conseillere' in mots:
        return None if 'conseiller' in mots else 'votre conseillère'
    # « Conseiller(ère) », « Conseiller·e », « Conseiller/ère » : forme double.
    double = {'ere', 'e', 're'}.intersection(mots)
    return 'votre conseiller' if 'conseiller' in mots and not double else None


def _conseiller(installation):
    """ACHT1502 — ``{prenom, role, telephone}`` du conseiller : le commercial du lead
    et lui seul (sélecteur de l'en-tête, la MÊME règle que la fiche). L'auteur
    du devis n'est PAS un conseiller : sans commercial sur le lead, ``None``,
    et la page dit le contact de la société (clé ``societe``), jamais un nom
    de personne. ``telephone`` ``None`` sans numéro saisi. Jamais un
    identifiant ni un courriel."""
    lu = _de_l_entete('conseiller_du_chantier', installation) or {}
    prenom = (lu.get('prenom') or '').strip()
    # Tout en minuscules (« hkarim ») ou tiré de l'identifiant (« Hkarim ») :
    # pas un prénom — l'écran dit alors « votre conseiller ».
    if not est_un_prenom(prenom) or prenom.islower():
        return None
    from apps.crm.selectors import suivi_du_lead
    commercial = suivi_du_lead(
        getattr(installation, 'company', None), getattr(installation, 'lead_id', None))['commercial']
    if tire_de_l_identifiant(prenom, commercial):
        return None
    return {'prenom': prenom, 'role': _role_du_poste(getattr(commercial, 'poste', '')),
            'telephone': (lu.get('telephone') or '').strip() or None}


def _chemin_compte_rendu(jeton):
    return '/intervention-rapport/' + jeton


def _jeton_servi(installation):
    """Le jeton d'un lien de suivi du chantier DÉJÀ créé et encore servi, ou
    ``None`` ; aucun n'est créé ici."""
    if installation.annule:
        return None
    interventions = Intervention.objects.select_related('installation').filter(
        installation=installation, company_id=installation.company_id,
        annulee=False, lien_client_token__isnull=False).order_by('-id')
    return next((i.lien_client_token for i in interventions if not i.lien_client_expire), None)


def page_de_suivi_du_devis(company, devis_id):
    """Question O (fondateur, 02/01/2027) — LA page de suivi du chantier né de ce devis,
    pour que le devis signé l'ouvre aussi. Chemin relatif, ou ``None`` : chantier pas
    encore ouvert ou annulé, ou aucun lien en service ; rien n'est créé ici, et un lien
    coupé par le bureau ne revient pas."""
    from .public_views import chantier_ferme_au_public
    for chantier in Installation.objects.select_related('company', 'client').filter(
            company=company, devis_id=devis_id, annule=False).order_by('-id') if devis_id else ():
        jeton = None if chantier_ferme_au_public(chantier) else _jeton_servi(chantier)
        if jeton:
            return f'/intervention/{jeton}'
    return None


def _comptes_rendus(installation):
    """Seulement les comptes rendus dont le lien public EXISTE déjà et est
    servi aujourd'hui (même règle que la page publique du compte rendu)."""
    from .jours_reels import jour_du_compte_rendu
    from .public_views import _rapport_publiable
    docs = []
    interventions = (Intervention.objects
                     .filter(installation=installation, company_id=installation.company_id,
                             lien_rapport_token__isnull=False)
                     .order_by('date_realisee', 'id'))
    for interv in interventions:
        if _rapport_publiable(interv):
            docs.append({
                'libelle': "Compte rendu d'intervention",
                'date': jour_du_compte_rendu(interv),
                # PC3-03 — chemin RELATIF : la page du client l'ouvre sur sa
                # propre origine (l'écran), jamais sur l'hôte du serveur.
                'url': _chemin_compte_rendu(interv.lien_rapport_token),
            })
    return docs


def _societe(company):
    from apps.parametres.selectors import coordonnees_client
    return coordonnees_client(company)


def _equipe_montree(installation, pose, debut):
    """``{chef_prenom, effectif}`` de qui pose, ``None`` sans personne : la
    lecture du planning et de la fiche (``planning_semaine``), avec une pose ou
    une date seule. Prénom du technicien, à défaut du chef d'équipe."""
    from .planning_semaine import _qui_pose, equipes_heritees
    from .selectors import membres_intervention
    equipe = technicien = None
    membres = set()
    if pose is not None:
        equipe, technicien = _qui_pose(
            pose, equipes_heritees(installation.company, [pose], {}))
        membres = set(membres_intervention(pose))
    elif debut is not None:
        equipe, technicien = equipes_heritees(
            installation.company, [], {debut: [installation]}
        ).get(installation.pk, (None, None))
    if equipe is None and technicien is None and not membres:
        return None
    if not membres:
        if equipe is not None:
            membres = set(equipe.membres.values_list('pk', flat=True))
        if technicien is not None:
            membres.add(technicien.pk)
    chef = technicien or (equipe.chef if equipe is not None else None)
    return {'chef_prenom': _prenom(chef), 'effectif': len(membres)}


def panne_signalable(installation):
    """PT-35 — une panne se signale une fois l'installation mise en service."""
    return Installation.canonical_statut(installation.statut) in (
        Installation.Statut.INSTALLE, Installation.Statut.RECEPTIONNE,
        Installation.Statut.CLOTURE)


def suivi_client(installation):
    """Le suivi du chantier tel que le client le voit (liste blanche ``CLES``)."""
    from apps.sav.signalement_client import pannes_du_client

    from .alerte_pose_depassee import raison_au_client
    from .confirmation_pose import confirmation_client
    from .dossier_reseau import dossier_du_client
    from .lieu_du_chantier import lieux_du_client
    from .photos_client import nouvelles_du_chantier
    from .prochaine_nouvelle import date_au_client
    from .selectors_recette import pv_reception_signe

    # PC3-02 — UNE période de pose pour toute la page, celle de l'en-tête de la
    # fiche : jours réels dès qu'ils sont connus, sinon la date prévue.
    # ACHT1519 — ``a_venir`` et les fenêtres : jamais dans le passé.
    from .periode_pose import periode_de_pose
    periode = periode_de_pose(installation)
    en_cours, debut, fin = periode['en_cours'], periode['debut'], periode['fin']
    etape_courante, etapes = _etapes(installation, debut_reel_de_pose(installation))
    pose_interv = intervention_de_pose(installation)
    a_venir = None if debut is None else debut >= aujourd_hui_local()
    fenetre = pose_interv if (a_venir and arrivee_a_venir(pose_interv)) else None
    client = installation.client if installation.client_id else None
    data = {
        'societe': _societe(installation.company),
        'client_nom': (getattr(client, 'nom', '') or '').strip() or None,
        # VC-11 — ``None`` pour un client à un seul chantier.
        'lieu': lieux_du_client(installation.company_id, installation.client_id).get(installation.pk),
        'salutation_client': _salutation(installation),
        'etape_courante': etape_courante,
        'etapes': etapes,
        'pose': {
            'date_debut': _iso(debut),
            'date_fin': _iso(fin),
            'periode': periode['periode'],  # « pose du 10 au 12 déc. », pose finie
            'duree_jours': _duree_jours(installation, debut, fin, periode['faite']),
            'fenetre_debut': _iso(getattr(fenetre, 'fenetre_debut', None)),
            'fenetre_fin': _iso(getattr(fenetre, 'fenetre_fin', None)),
            'a_venir': a_venir,
            # PT-13 — date dépassée sans pose : une phrase simple, sinon ``None``.
            'raison_depassee': (raison_au_client(installation, periode, aujourd_hui_local())
                                if etape_courante < 4 else None),
            'commencee': bool(en_cours.get('debut_pose')),
            'jour': en_cours.get('pose_du_jour'),  # {n, total} ou None
            # PC5-02 — le prochain jour de présence est celui du CHANTIER (le
            # prochain jour de pose planifié), le même quel que soit le lien.
            'prochain_jour': _iso(en_cours.get('prochaine_pose')),
            # ACHT1902 — source unique ``confirmation_pose`` (forme réduite).
            'confirmation_client': confirmation_client(installation),
            'equipe_sur_place': _equipe_sur_place(installation),
        },
        'prochain_passage': _prochain_passage(installation, periode),
        'equipe': _equipe_montree(installation, pose_interv, debut),
        'nouvelles': nouvelles(etapes, [*nouvelle_de_visite(installation),
                                        *nouvelles_du_chantier(installation)],
                               pv_signe=pv_reception_signe(installation)),
        'garanties': garanties(installation),
        'documents': _comptes_rendus(installation),
        'conseiller': _conseiller(installation),
        'dossier_reseau': dossier_du_client(installation),  # PT-14
        'prochaine_nouvelle': _iso(date_au_client(installation)),  # PT-12
        'pannes': pannes_du_client(installation),  # PT-35
        'panne_signalable': panne_signalable(installation),
    }
    return {cle: data[cle] for cle in CLES}
