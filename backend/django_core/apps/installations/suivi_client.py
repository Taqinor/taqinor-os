"""ACHT1370 — ce que voit le client de son chantier (contrat
``contract_samples/chantier_suivi_client.json``). UN constructeur, deux portes
aux réponses identiques : ``GET chantiers/{id}/suivi-client/`` (personnel) et
la clé ``suivi_client`` du lien public « technicien en route » (sans compte).

LISTE BLANCHE : seules les clés de ``CLES`` sortent ; aucun prix, aucune marge,
aucun montant, aucun produit, aucun identifiant de connexion. Lecture seule :
aucun jeton n'est créé ici. ACHT1520 : ``garanties`` (durées saisies sur le
chantier, sinon rien) et ``nouvelles`` (passages d'étape datés, en mots du
client) ; ``salutation_client`` et ``conseiller`` lisent les sélecteurs de
l'en-tête de la fiche (ACHT1501 / ACHT1502), la règle n'est pas recopiée ici.

Rejeu C1 — ``pose.date_debut`` et l'équipe viennent de ``date_de_pose`` (règle
unique : intervention de pose non annulée la plus proche, sinon
``date_pose_prevue``) ; dès l'étape « Pose », ``date_debut`` est le début RÉEL
quand il est connu (``debut_reel_de_pose``), et « commencée » comme la date de
l'étape ne viennent que de lui, jamais d'une date seulement prévue. Étape : celle du STATUT du chantier
(``STATUT_ORDER``), rien d'autre — la fiche et le client disent la même étape.

Rejeu N3 — une arrivée enregistrée (``arrivee_site_le``) ne fait plus sauter
l'étape : elle sert seulement ``pose.equipe_sur_place`` (arrivée AUJOURD'HUI
sur une intervention de pose non annulée, pas encore rentrée au dépôt)."""
from django.utils import timezone

from core.dates import aujourd_hui_local

from .date_de_pose import date_de_pose, fin_de_pose, intervention_de_pose
from .models import Installation, Intervention

#: Les sept étapes dites avec les MOTS DU CLIENT (exception voulue de la
#: maquette TelClient) ; ordre et clés = ``Installation.STATUT_ORDER``.
MOTS_DU_CLIENT = {
    'signe': ('Devis signé', 'date_signature'),
    'materiel_commande': ('Matériel commandé', 'date_materiel_commande'),
    'planifie': ('Pose planifiée', None),
    'en_cours': ('Pose', 'date_pose_reelle'),
    'installe': ('Mise en service', 'date_mise_en_service'),
    'receptionne': ('Réception avec vous', 'date_reception'),
    'cloture': ('Dossier complet et garanties', 'date_cloture'),
}

LIBELLE_MATERIEL_RECU = 'Matériel reçu'

CLES = ('societe', 'client_nom', 'salutation_client', 'etape_courante', 'etapes',
        'pose', 'equipe', 'nouvelles', 'garanties', 'documents', 'conseiller')

#: ACHT1520 — un passage d'étape dit au client (« Dernières nouvelles »).
NOUVELLE_D_ETAPE = {
    'signe': 'Votre devis est signé.',
    'materiel_commande': 'Votre matériel est commandé.',
    'en_cours': 'La pose a commencé.',
    'installe': 'Votre installation est mise en service.',
    'receptionne': 'La réception est faite avec vous.',
    'cloture': 'Votre dossier est complet.',
}
MAX_NOUVELLES = 8

#: Statuts d'une intervention de pose qui attestent que la journée a commencé
#: (« Prête » et « En route » ne sont pas encore la pose).
STATUTS_DE_POSE_COMMENCEE = (Intervention.Statut.SUR_SITE, Intervention.Statut.TERMINEE,
                             Intervention.Statut.VALIDEE)

#: ACHT1520 — garanties saisies sur le chantier (champ en mois, libellé client).
GARANTIES = (
    ('installation', 'Garantie de pose', 'garantie_installation_mois'),
    ('etancheite', "Garantie d'étanchéité", 'garantie_etancheite_mois'),
)


def _iso(valeur):
    return valeur.isoformat() if valeur else None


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


def _equipe_sur_place(installation):
    """Vrai si une intervention de pose non annulée du chantier a son arrivée
    sur site enregistrée AUJOURD'HUI (jour local) et pas de retour au dépôt
    depuis : l'équipe est chez le client en ce moment."""
    jour = timezone.localdate()
    for arrivee, retour in (Intervention.objects
                            .filter(installation=installation, company_id=installation.company_id,
                                    type_intervention=Intervention.Type.POSE, annulee=False,
                                    arrivee_site_le__isnull=False)
                            .values_list('arrivee_site_le', 'retour_depot_le')):
        if timezone.localtime(arrivee).date() == jour and (retour is None or retour < arrivee):
            return True
    return False


def debut_reel_de_pose(installation):
    """Le premier jour où la pose a RÉELLEMENT commencé, ``None`` sans fait :
    parmi les interventions de pose non annulées, l'arrivée sur site (jour
    local) ou la date réalisée, à défaut la date prévue d'une journée dont le
    statut atteste qu'elle a commencé ; à défaut de toute journée faite, le
    passage du chantier à « En cours » noté au journal. Une date seulement
    prévue, même passée, n'est pas un début ; jamais un jour futur."""
    from .entete_chantier import _passages_au_journal
    jour = aujourd_hui_local()
    faits = []
    for statut, prevue, realisee, arrivee in (
            Intervention.objects
            .filter(installation=installation, company_id=installation.company_id,
                    type_intervention=Intervention.Type.POSE, annulee=False)
            .values_list('statut', 'date_prevue', 'date_realisee', 'arrivee_site_le')):
        connus = [d for d in (timezone.localtime(arrivee).date() if arrivee else None, realisee) if d]
        if not connus and prevue and statut in STATUTS_DE_POSE_COMMENCEE:
            connus = [prevue]
        faits += [d for d in connus if d <= jour]
    if faits:
        return min(faits)
    return _passages_au_journal(installation).get(Installation.Statut.EN_COURS)


def _etapes(installation, debut_reel=None):
    # Rejeu C1 — même date d'étape que la frise de la fiche (jalon saisi,
    # sinon acceptation du devis pour « signé », sinon passage noté au
    # journal) ; sans source, aucune date et aucune nouvelle (ACHT1520).
    from .entete_chantier import _date_atteinte, _passages_au_journal
    journal = _passages_au_journal(installation)
    canon = Installation.canonical_statut(installation.statut)
    ordre = [str(s) for s in Installation.STATUT_ORDER]
    rang = ordre.index(canon) if canon in ordre else 0
    tout_fait = canon == Installation.Statut.CLOTURE
    etapes, derniere = [], None
    for i, cle in enumerate(ordre):
        libelle, champ_date = MOTS_DU_CLIENT[cle]
        etat = 'fait' if i < rang or tout_fait else ('en_cours' if i == rang else 'a_venir')
        date = _date_atteinte(installation, cle, journal) if champ_date else None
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
        # ACHT1519 — chronologie croissante dans l'ordre des étapes : une date
        # antérieure à une étape précédente, ou portée par une étape pas
        # encore atteinte, est OMISE (jamais corrigée).
        if date is not None and (etat == 'a_venir' or (derniere is not None and date < derniere)):
            date = None
        derniere = date or derniere
        etapes.append({'cle': cle, 'libelle': libelle, 'etat': etat, 'date': _iso(date)})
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


def nouvelle_de_visite(installation):
    """ACHT1520 — la visite technique FAITE avant le chantier, si elle existe
    (lead lié, visite réalisée) : une ligne datée ; sinon rien."""
    from apps.visites.selectors_delais import date_visite_faite_du_lead
    jour = date_visite_faite_du_lead(installation.company, installation.lead_id)
    if jour is None:
        return []
    return [{'type': 'visite', 'date': jour.isoformat(),
             'texte': 'La visite technique est faite.', 'photo_url': None}]


def _duree_jours(installation, debut, fin):
    """Durée de la pose : celle saisie, sinon comptée du début à la fin servis
    (les deux jours compris) ; ``None`` sans l'un ni l'autre."""
    if installation.duree_pose_jours:
        return installation.duree_pose_jours
    if debut is not None and fin is not None and fin >= debut:
        return (fin - debut).days + 1
    return None


def nouvelles(etapes, photos=()):
    """ACHT1520 — « Dernières nouvelles » : les passages d'étape ATTEINTS et
    DATÉS (dates déjà filtrées par ``_etapes``), plus les ``photos`` relues
    (lignes prêtes, ACHT1903) ; de la plus récente à la plus ancienne, au plus
    ``MAX_NOUVELLES``. Une étape sans date ne produit aucune ligne."""
    lignes = [{'type': 'etape', 'date': e['date'],
               'texte': ('Votre matériel est reçu.' if e['libelle'] == LIBELLE_MATERIEL_RECU
                         else NOUVELLE_D_ETAPE[e['cle']]),
               'photo_url': None}
              for e in etapes
              if e['date'] and e['etat'] != 'a_venir' and e['cle'] in NOUVELLE_D_ETAPE]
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


def _salutation(installation):
    """Salutation de l'en-tête (ACHT1501), rendue NEUTRE quand ni civilité ni
    prénom ne sont connus : ``appel`` ``None`` (« Bonjour, »), jamais
    « Bonjour Coopérative » ni un nom de famille seul."""
    lue = _de_l_entete('salutation_client', installation)
    if lue and not (lue.get('civilite') or lue.get('prenom')):
        lue = {**lue, 'appel': None}
    return lue


def _conseiller(installation):
    """ACHT1502 — ``{prenom, telephone}`` du conseiller : le commercial du lead
    et lui seul (sélecteur de l'en-tête, la MÊME règle que la fiche). L'auteur
    du devis n'est PAS un conseiller : sans commercial sur le lead, ``None``,
    et la page dit le contact de la société (clé ``societe``), jamais un nom
    de personne. ``telephone`` ``None`` sans numéro saisi. Jamais un
    identifiant ni un courriel."""
    lu = _de_l_entete('conseiller_du_chantier', installation) or {}
    prenom = (lu.get('prenom') or '').strip()
    # Tout en minuscules (« hkarim ») ou tiré de l'identifiant (« Hkarim ») :
    # pas un prénom — l'écran dit alors « votre conseiller ».
    if est_un_prenom(prenom) and not prenom.islower() \
            and not _tire_de_l_identifiant(prenom, installation):
        return {'prenom': prenom, 'telephone': (lu.get('telephone') or '').strip() or None}
    return None


def _tire_de_l_identifiant(prenom, installation):
    """Le prénom du conseiller (commercial du lead) n'est que son identifiant
    (``tire_de_l_identifiant``, la règle de toutes les sorties client)."""
    from apps.crm.selectors import suivi_du_lead
    return tire_de_l_identifiant(prenom, suivi_du_lead(
        getattr(installation, 'company', None), getattr(installation, 'lead_id', None))['commercial'])


def _chemin_compte_rendu(jeton):
    return '/intervention-rapport/' + jeton


def _documents(installation, request):
    """Seulement les comptes rendus dont le lien public EXISTE déjà et est
    servi aujourd'hui (même règle que la page publique du compte rendu)."""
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
                'date': _iso(interv.date_realisee),
                # PC3-03 — chemin RELATIF : la page du client l'ouvre sur sa
                # propre origine (l'écran), jamais sur l'hôte du serveur.
                'url': _chemin_compte_rendu(interv.lien_rapport_token),
            })
    return docs


def _societe(company):
    from apps.parametres.selectors import company_identity
    ident = company_identity(company) if company is not None else {}
    return {'nom': ident.get('nom') or getattr(company, 'nom', None) or None,
            'telephone': ident.get('telephone') or None}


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


def suivi_client(installation, request=None):
    """Le suivi du chantier tel que le client le voit (liste blanche ``CLES``)."""
    from .confirmation_pose import confirmation_client
    from .photos_client import nouvelles_du_chantier

    # PC3-02 — UNE date de pose pour toute la page : dès l'étape « Pose », le
    # début réel quand il est connu ; sinon la date de pose du chantier (règle
    # du module), qui n'est que prévue.
    from .carte_chantier import pose_commencee
    en_cours = pose_commencee(installation)  # {} hors « En cours » ou annulé
    reel = debut_reel_de_pose(installation)
    etape_courante, etapes = _etapes(installation, reel)
    pose_atteinte = any(e['cle'] == 'en_cours' and e['etat'] != 'a_venir' for e in etapes)
    pose_interv = intervention_de_pose(installation)
    debut = (reel if pose_atteinte else None) or date_de_pose(installation)
    # ACHT1519 — la fin suit la règle unique (``fin_de_pose``), celle de la
    # fiche ; ``a_venir`` et les fenêtres : jamais dans le passé.
    fin = fin_de_pose(installation, debut) if debut is not None else None
    a_venir = None if debut is None else debut >= aujourd_hui_local()
    fenetre = pose_interv if (a_venir and arrivee_a_venir(pose_interv)) else None
    client = installation.client if installation.client_id else None
    data = {
        'societe': _societe(installation.company),
        'client_nom': (getattr(client, 'nom', '') or '').strip() or None,
        'salutation_client': _salutation(installation),
        'etape_courante': etape_courante,
        'etapes': etapes,
        'pose': {
            'date_debut': _iso(debut),
            'date_fin': _iso(fin),
            'duree_jours': _duree_jours(installation, debut, fin),
            'fenetre_debut': _iso(getattr(fenetre, 'fenetre_debut', None)),
            'fenetre_fin': _iso(getattr(fenetre, 'fenetre_fin', None)),
            'a_venir': a_venir,
            'commencee': bool(en_cours) and reel is not None,
            'jour': en_cours.get('pose_du_jour'),  # {n, total} ou None
            # PC5-02 — le prochain jour de présence est celui du CHANTIER (le
            # prochain jour de pose planifié), le même quel que soit le lien.
            'prochain_jour': _iso(en_cours.get('prochaine_pose')),
            # ACHT1902 — source unique ``confirmation_pose`` (forme réduite).
            'confirmation_client': confirmation_client(installation),
            'equipe_sur_place': _equipe_sur_place(installation),
        },
        'equipe': _equipe_montree(installation, pose_interv, debut),
        'nouvelles': nouvelles(etapes, [*nouvelle_de_visite(installation),
                                        *nouvelles_du_chantier(installation)]),
        'garanties': garanties(installation),
        'documents': _documents(installation, request),
        'conseiller': _conseiller(installation),
    }
    return {cle: data[cle] for cle in CLES}
