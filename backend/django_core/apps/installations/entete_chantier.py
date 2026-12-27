"""Clés additives du DÉTAIL d'un chantier (contrat
``contract_samples/chantier_pret_a_poser.json``) : ``entete``, ``frise``,
``etape_rang``, ``etape_total``, ``equipe_pose`` et ``client_site``.

Lecture seule, toutes les valeurs viennent d'une source réelle ; sans source,
``None`` (le front écrit « à renseigner »). Sources :

- ``entete`` : nom du client, ``site_ville``, libellé de ``type_installation``
  et ``resume_materiel`` dérivé de la nomenclature GELÉE à l'acceptation du
  devis (``Installation.bom``) et de ``puissance_installee_kwc``. Un article
  est classé par le RÔLE du produit (``_genre`` : rôle déclaré, puis famille
  de catégorie, puis mots-clés — ``core.product_roles.role_effectif``, la
  règle du devis ; rôle muet ⇒ ``stock.selectors.est_onduleur``), jamais par
  la seule catégorie (rejeu C5 : « Batterie 5 kWh » rangée dans « Onduleurs »).
  ``onduleur_kw`` (ACHT1510) = puissance AC totale des onduleurs, lue sur leur
  fiche technique (``ac_kw``) ; ``None`` dès qu'un onduleur n'en a pas.
- ``frise`` : les sept statuts de ``STATUT_ORDER`` ; date réelle d'un passage
  = champ jalon du modèle (``date_signature``, ``date_materiel_commande``,
  ``date_pose_reelle``, ``date_reception``, ``date_cloture``), à défaut pour
  « Signé » l'acceptation du devis lié, à défaut la date du changement de
  statut au journal (``InstallationActivity``) ; « En cours » : le début RÉEL
  de la pose (``jours_reels``, jamais le journal) ; sans source, ``None`` (ACHT1520 : la
  création du chantier ne date jamais « Signé ») ; date
  PRÉVUE des étapes à venir = la date de pose du chantier (``date_de_pose``,
  règle unique) / ``date_pose_fin_prevue``.
- ``equipe_pose`` : la date PRÉVUE de ``date_de_pose`` (pose commencée : son
  début réel et le jour courant, ``carte_chantier.pose_commencee`` ;
  ``commencee`` faux sans fait réel) et l'équipe de
  ``equipes_des_chantiers`` (la même que « Date et équipe ») ; pose finie :
  premier et dernier jour réels, ``periode`` (``periode_pose``).
- ``client_site`` : client, adresse et accès du site ; ``telephone`` seulement
  avec ``client_pii_voir``, et ``None`` pour TOUS si le client s'est opposé au
  contact (ACHT1923) ; ``civilite`` (ACHT1501) = celle du lead lié,
  portée aussi devant ``nom`` ; ``suivi_par`` = le commercial du lead lié
  (``crm.selectors.suivi_du_lead``, ``Lead.owner``), ``None`` sans lead ou
  sans commercial, et ``suivi_par_telephone`` (ACHT1502) le numéro de son
  compte ; ``peut_appeler`` et ``motif`` (P46-01), même sens que
  ``journee_terrain.contact_site``. Aucun montant, aucun GPS.
- ``tickets_sav`` (P47-05) : ``sav.selectors_chantier.tickets_du_chantier``,
  le nombre des tickets du chantier pour tous les profils ; un refus de droit
  est dit (``code``, ``motif``), jamais servi comme une liste vide.
- ``series_chantier`` : numéros de série relevés et attendus, article par
  article ; ``None`` pour un compte qui ne lit pas les séries.
- Page publique : ``salutation_client`` (ACHT1501) et
  ``conseiller_du_chantier`` (ACHT1502) sont appelées par ``suivi_client.py``
  (lot srv-terrain), qui ne lit pas le CRM lui-même.
"""
from django.utils import timezone

from .date_de_pose import date_de_pose, equipe_de_pose, fin_de_pose, intervention_de_pose
from .periode_pose import periode_de_pose
from .models import Installation
from .nom_client import nom_personne

_MOIS = ('janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
         'sept.', 'oct.', 'nov.', 'déc.')
#: Statut canonique → champ jalon posé par ``services._stamp_statut_dates``
#: (``date_pose_prevue`` n'y figure pas : c'est une date prévue, pas un passage).
_DATE_PASSAGE = {
    Installation.Statut.SIGNE: 'date_signature',
    Installation.Statut.MATERIEL_COMMANDE: 'date_materiel_commande',
    Installation.Statut.INSTALLE: 'date_pose_reelle',
    Installation.Statut.RECEPTIONNE: 'date_reception',
    Installation.Statut.CLOTURE: 'date_cloture',
}


def _iso(d):
    return d.isoformat() if d else None


def _jour(d):
    return f'{d.day} {_MOIS[d.month - 1]}'


def _texte(v):
    return (v or '').strip() or None


def _nom_client(inst):
    c = inst.client
    if c is not None:
        nom = f"{c.prenom or ''} {c.nom or ''}".strip()
        if nom:
            return nom
    return _texte(inst.contact_site_nom)


def _suivi(inst):
    """Civilité du client et commercial du lead lié : UNE lecture du CRM."""
    from apps.crm.selectors import suivi_du_lead
    return suivi_du_lead(inst.company, inst.lead_id)


def _avec_civilite(inst, civilite):
    """« M. Youssef Bennani » : la civilité du lead devant le nom du CLIENT ;
    jamais devant un simple contact du site (ce n'est pas la même personne)."""
    nom = _nom_client(inst)
    c = inst.client
    du_client = c is not None and bool(f"{c.prenom or ''}{c.nom or ''}".strip())
    return f'{civilite} {nom}' if civilite and nom and du_client else nom


def salutation_client(inst):
    """ACHT1501 — comment saluer le client sur la page publique :
    ``{civilite, prenom, nom, appel}``. ``appel`` = « M. Bennani » quand la
    civilité est saisie sur le lead, à défaut le prénom, à défaut le nom ;
    ``None`` si rien n'est connu (la page écrit « Bonjour » seul). Aucune
    donnée de contact, aucun montant."""
    c = inst.client
    prenom, nom = _texte(getattr(c, 'prenom', None)), _texte(getattr(c, 'nom', None))
    civilite = _suivi(inst)['civilite'] if (prenom or nom) else None
    appel = f'{civilite} {nom}' if civilite and nom else (prenom or nom)
    return {'civilite': civilite, 'prenom': prenom, 'nom': nom, 'appel': appel}


def _conseiller(commercial):
    """``{prenom, nom, telephone}`` du compte du commercial, ``None`` sans
    compte. ``nom`` suit D-CHL5-25 (``nom_personne`` : jamais l'identifiant) ;
    ``telephone`` = le numéro du compte, ``None`` s'il n'est pas saisi."""
    if commercial is None:
        return None
    return {'prenom': _texte(commercial.first_name), 'nom': nom_personne(commercial),
            'telephone': _texte(commercial.phone_number)}


def conseiller_du_chantier(inst):
    """ACHT1502 — le conseiller du client (le commercial du lead lié) pour le
    pied de la page publique : ``{prenom, nom, telephone}`` ou ``None`` sans
    lead ou sans commercial. Appelée par ``suivi_client.py`` (lot
    srv-terrain) ; la fiche lit la même source (``client_site``)."""
    return _conseiller(_suivi(inst)['commercial'])


def _nombre_fr(valeur):
    texte = f'{float(valeur):.2f}'.rstrip('0').rstrip('.')
    return texte.replace('.', ',')


def _pluriel(n, singulier, pluriel):
    return f'{_nombre_fr(n)} {pluriel if n > 1 else singulier}'


def _genre(produit):
    """``'panneau'`` / ``'onduleur'`` / ``None`` d'un produit du catalogue,
    par son rôle (même règle que le devis), jamais par sa seule catégorie."""
    from apps.stock.selectors import est_onduleur
    from apps.ventes.selectors import classer_produit_nom
    from core.product_roles import est_onduleur_devis, role_effectif
    role, _source = role_effectif(
        role_devis=produit.role_devis,
        type_equipement=getattr(produit.categorie, 'type_equipement', None),
        nom=produit.nom, classer_nom=classer_produit_nom)
    if role == 'panneau':
        return 'panneau'
    if est_onduleur_devis(role) or (role is None and est_onduleur(produit)):
        return 'onduleur'
    return None


def _kw_ac(produit):
    """Puissance AC (kW) de la fiche technique, ``None`` si elle manque."""
    from apps.stock.selectors_fiche_technique import specs_for_produit
    try:
        kw = float((specs_for_produit(produit) or {}).get('ac_kw') or 0)
    except (TypeError, ValueError):
        return None
    return kw if kw > 0 else None


def _materiel(inst):
    """``({'panneau': n, 'onduleur': n}, puissance AC totale | None)`` de la
    nomenclature gelée, en une lecture du catalogue ; ``None`` si elle est vide."""
    bom = [ligne for ligne in (inst.bom or []) if isinstance(ligne, dict)]
    if not bom:
        return None
    ids = {ligne.get('produit_id') for ligne in bom if ligne.get('produit_id')}
    produits = {}
    if ids:
        from apps.stock.selectors_fiche_technique import produits_de_nomenclature
        produits = {p.pk: (_genre(p), p)
                    for p in produits_de_nomenclature(inst.company_id, ids)}
    totaux, puissances = {'panneau': 0, 'onduleur': 0}, []
    for ligne in bom:
        genre, produit = produits.get(ligne.get('produit_id'), (None, None))
        if genre not in totaux:
            continue
        try:
            quantite = float(ligne.get('quantite') or 0)
        except (TypeError, ValueError):
            continue
        totaux[genre] += quantite
        if genre == 'onduleur' and quantite > 0:
            kw = _kw_ac(produit)
            puissances.append(None if kw is None else kw * quantite)
    # Un seul onduleur sans puissance connue : aucun total (jamais partiel).
    connue = bool(puissances) and None not in puissances
    return totaux, (round(sum(puissances), 2) if connue else None)


def resume_materiel(inst, materiel=None):
    """« 12 panneaux · 6,96 kWc · 1 onduleur 6 kW » ou ``None`` si la
    nomenclature est vide (jamais « 0 panneau ») ; chaque morceau sans source
    est omis. ``materiel`` : ``_materiel(inst)`` déjà lu."""
    materiel = materiel or _materiel(inst)
    if materiel is None:
        return None
    totaux, kw = materiel
    morceaux = []
    if totaux['panneau'] > 0:
        morceaux.append(_pluriel(totaux['panneau'], 'panneau', 'panneaux'))
    if inst.puissance_installee_kwc:
        morceaux.append(f'{_nombre_fr(inst.puissance_installee_kwc)} kWc')
    if totaux['onduleur'] > 0:
        onduleurs = _pluriel(totaux['onduleur'], 'onduleur', 'onduleurs')
        if kw is not None:
            onduleurs += f' {_nombre_fr(kw)} kW' + (' au total' if totaux['onduleur'] > 1 else '')
        morceaux.append(onduleurs)
    return ' · '.join(morceaux) or None


def entete(inst):
    materiel = _materiel(inst)
    return {'client': _nom_client(inst), 'ville': _texte(inst.site_ville),
            'type_libelle': inst.get_type_installation_display() or None,
            'resume_materiel': resume_materiel(inst, materiel) if materiel else None,
            'onduleur_kw': materiel[1] if materiel else None}


def _passages_au_journal(inst):
    """``{statut canonique: date}`` du DERNIER passage noté au journal (une
    requête). Le journal stocke le libellé du statut (``activity._display``)."""
    from .models import InstallationActivity
    par_libelle = {str(lib): code for code, lib in Installation.Statut.choices}
    passages = {}
    for valeur, quand in InstallationActivity.objects.filter(
            installation=inst, company_id=inst.company_id, field='statut',
    ).order_by('created_at').values_list('new_value', 'created_at'):
        code = par_libelle.get(valeur)
        if code and quand:
            passages[Installation.canonical_statut(code)] = timezone.localtime(quand).date()
    return passages


#: ACHT1510 — ce qui fera franchir les deux dernières étapes : elles n'ont pas
#: de date prévue, la maquette dit la condition.
_MENTION_A_VENIR = {
    Installation.Statut.RECEPTIONNE: 'avec le client',
    Installation.Statut.CLOTURE: 'tout est payé',
}


def _date_atteinte(inst, statut, journal):
    """La date ENREGISTRÉE du passage, ``None`` sans source. ACHT1520 : la
    création du chantier n'est pas une date de signature, jamais un repli."""
    champ = _DATE_PASSAGE.get(statut)
    date = getattr(inst, champ) if champ else None
    if date is None and statut == Installation.Statut.SIGNE:
        # Chantier créé avant ou sans la date : l'acceptation du devis signé.
        date = getattr(inst.devis, 'date_acceptation', None)
    if statut == Installation.Statut.EN_COURS:
        # M3 — le début RÉEL de la pose, comme ``equipe_pose`` et la page du
        # client ; jamais le jour du passage noté au journal.
        from .carte_chantier import premier_jour_de_pose
        return premier_jour_de_pose(inst)
    return date or journal.get(statut)


def _date_prevue(inst, statut, pose):
    if statut == Installation.Statut.EN_COURS:
        return pose
    if statut == Installation.Statut.INSTALLE:
        return fin_de_pose(inst, pose) or pose  # R6 : jamais avant la pose
    return None


def frise(inst, periode=None):
    """``(frise, rang)`` : sept étapes ``{cle, libelle, etat, date, mention}``,
    exactement une ``ici`` ; ``rang`` 1-indexé de l'étape ``ici``. Pose finie
    sur plusieurs jours : l'étape porte le premier et dit « jusqu'au 12 déc. »."""
    periode = periode or periode_de_pose(inst)
    ordre = list(Installation.STATUT_ORDER)
    courant = Installation.canonical_statut(inst.statut)
    ici = ordre.index(courant) if courant in ordre else 0
    journal = _passages_au_journal(inst)
    pose = date_de_pose(inst)
    etapes = []
    for i, statut in enumerate(ordre):
        if i <= ici:
            date = _date_atteinte(inst, statut, journal)
            etat = 'ici' if i == ici else 'fait'
            mention = 'Vous êtes ici' if i == ici else None
            if (statut == Installation.Statut.EN_COURS and periode['faite']
                    and periode['fin'] not in (None, periode['debut'])):
                mention = f"jusqu'au {_jour(periode['fin'])}"
            elif (statut == Installation.Statut.EN_COURS and etat == 'fait'
                    and date is None):  # aucun fait réel : prévu, ou à renseigner
                mention = f'prévu {_jour(pose)}' if pose else 'à renseigner'
        else:
            date = _date_prevue(inst, statut, pose)
            etat = 'a_venir'
            mention = f'prévu {_jour(date)}' if date else _MENTION_A_VENIR.get(statut)
        etapes.append({'cle': str(statut), 'libelle': str(statut.label),
                       'etat': etat, 'date': _iso(date), 'mention': mention})
    return etapes, ici + 1


def _plus_recente(interventions):
    return max(interventions, key=lambda i: (i.date_prevue is not None,
                                             i.date_prevue or 0, i.pk))


def _avec_equipe(chantiers):
    """``{pk: [interventions non annulées portant une équipe]}`` : le
    préchargement ``interventions`` s'il existe, sinon UNE requête."""
    par, a_lire = {}, []
    for c in chantiers:
        if 'interventions' in (getattr(c, '_prefetched_objects_cache', None) or {}):
            par[c.pk] = [i for i in c.interventions.all() if i.equipe_ref_id and not i.annulee]
        else:
            par[c.pk] = []
            a_lire.append(c)
    if a_lire:
        from .models import Intervention
        for i in (Intervention.objects.filter(
                installation_id__in=[c.pk for c in a_lire],
                company_id__in={c.company_id for c in a_lire},
                equipe_ref__isnull=False, annulee=False).select_related('equipe_ref')):
            par[i.installation_id].append(i)
    return par


def equipes_des_chantiers(chantiers, poses):
    """ACHT1423 / G3 — LA lecture de « qui pose », ``{pk: nom | None}``, lue
    par la carte, l'en-tête de la fiche, « Date et équipe » et la Réception :
    l'équipe de la pose retenue (``poses`` = ``{pk: intervention | None}``), à
    défaut son technicien par son nom ; à défaut l'équipe de la dernière pose
    qui en porte une ; à défaut, une fois la pose FAITE seulement, celle de la
    dernière intervention. Avant la pose, l'équipe d'une visite n'est pas une
    équipe choisie pour poser : « équipe à choisir » reste dit partout."""
    noms = {c.pk: _texte(equipe_de_pose(poses.get(c.pk))) for c in chantiers}
    sans = [c for c in chantiers if noms[c.pk] is None]
    ordre = Installation.STATUT_ORDER
    pose_faite = ordre.index(Installation.Statut.INSTALLE)
    avec = _avec_equipe(sans) if sans else {}
    for c in sans:
        retenues = [i for i in avec[c.pk] if i.type_intervention == 'pose']
        statut = Installation.canonical_statut(c.statut)
        if not retenues and statut in ordre and ordre.index(statut) >= pose_faite:
            retenues = avec[c.pk]
        if retenues:
            noms[c.pk] = _texte(_plus_recente(retenues).equipe_ref.nom)
    return noms


def equipe_du_chantier(inst):
    """Le nom de l'équipe d'UN chantier (``equipes_des_chantiers``)."""
    return equipes_des_chantiers([inst], {inst.pk: intervention_de_pose(inst)})[inst.pk]


def equipe_pose(inst, periode=None):
    """``{equipe_nom, date_debut, date_fin, commencee, jour, periode,
    par_intervention}`` de la pose,
    ``None`` tant que ni intervention de pose ni date de pose n'existe. Pose
    commencée (« En cours » avec un fait réel) : ``date_debut`` = son début
    réel, jamais la prochaine journée ; sans fait réel, ``date_debut`` reste la
    date prévue et ``commencee`` est faux. ``jour`` = ``{n, total}`` de la
    carte (jours prévus), ``None`` sans pose aujourd'hui. Pose finie : premier
    et dernier jour réels, dits par ``periode`` (``periode_pose``)."""
    lue = periode or periode_de_pose(inst)
    en_cours, debut = lue['en_cours'], lue['debut']
    pose = intervention_de_pose(inst)
    nom = equipes_des_chantiers([inst], {inst.pk: pose})[inst.pk]
    if debut is None and nom is None:
        return None
    return {'equipe_nom': nom, 'date_debut': _iso(debut),
            'date_fin': _iso(lue['fin']), 'commencee': bool(en_cours.get('debut_pose')),
            'jour': en_cours.get('pose_du_jour'), 'periode': lue['periode'],
            # Faux : la date ne tient qu'au chantier, la fiche la laisse saisir.
            'par_intervention': pose is not None or bool(en_cours.get('debut_pose'))}


def _adresse(inst):
    from core.affichage_chantier import adresse_et_ville
    return adresse_et_ville(_texte(inst.site_adresse), _texte(inst.site_ville)) or None


def client_site(inst, user):
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter
    adresse = _adresse(inst)
    acces = ' · '.join(filter(None, [_texte(inst.acces_instructions),
                                     _texte(inst.horaires_acces)])) or None
    pii = bool(user is not None and getattr(user, 'can_view_client_pii', False))
    from .whatsapp_client import numero_du_chantier
    suivi = _suivi(inst)
    civilite = suivi['civilite']
    conseiller = _conseiller(suivi['commercial'])
    # P46-01 — l'opposition au contact, lue par le selector du CRM et servie
    # à TOUS les profils : elle ne dépend d'aucun droit. ACHT1923 — opposé :
    # aucun numéro, bureau compris ; ``motif`` dit pourquoi.
    joignable = peut_contacter(inst)
    tel = numero_du_chantier(inst) if pii and joignable else None
    return {'civilite': civilite, 'nom': _avec_civilite(inst, civilite),
            'suivi_par': conseiller and conseiller['nom'],
            'suivi_par_telephone': conseiller and conseiller['telephone'],
            'adresse': adresse,
            'acces': acces, 'telephone': tel,
            'peut_appeler': joignable and tel is not None,
            'motif': None if joignable else MOTIF_CONTACT_REFUSE,
            'itineraire_possible': bool(adresse or (
                inst.gps_lat is not None and inst.gps_lng is not None))}


def series_chantier(inst, user):
    """Le compte des séries (``selectors_lot.series_du_chantier``) servi à la
    fiche : une ligne par article qui porte un numéro, plafonnée à son attendu
    pour que la somme des lignes SOIT le total. ``None`` : ce compte ne lit
    pas les séries (``recherche_serie.lit_les_series``)."""
    from .recherche_serie import lit_les_series
    from .selectors_lot import series_du_chantier
    if not lit_les_series(user):
        return None
    compte = series_du_chantier(inst.company, inst)
    return {'nb_attendus': compte['nb_attendus'],
            'nb_releves': compte['nb_releves'],
            'lignes': [{'produit_id': p['produit_id'],
                        'designation': p['designation'],
                        'attendu': p['attendu'],
                        'releve': min(p['releve'], p['attendu'])}
                       for p in compte['produits']]}


def complements_detail(inst, user):
    from apps.documents.selectors import attestations_a_reemettre
    from apps.sav.selectors_chantier import equipements_du_parc, tickets_du_chantier  # P47-05
    periode = periode_de_pose(inst)
    etapes, rang = frise(inst, periode)
    return {'entete': entete(inst), 'frise': etapes, 'etape_rang': rang,
            'etape_total': len(etapes), 'equipe_pose': equipe_pose(inst, periode),
            'client_site': client_site(inst, user),
            'tickets_sav': tickets_du_chantier(inst, user),
            'equipements_parc': equipements_du_parc(inst, user),
            'series_chantier': series_chantier(inst, user),
            'attestations_a_reemettre': attestations_a_reemettre(inst)}
