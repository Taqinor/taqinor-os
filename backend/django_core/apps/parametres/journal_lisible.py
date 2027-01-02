"""Le journal des réglages en mots de l'équipe (présentation, lecture seule).

Le journal garde ses lignes brutes ; ce module les traduit à la lecture :
section et famille en français, réglage, avant puis après. Un secret ne montre
jamais de valeur. ``onglet`` désigne l'écran des Paramètres où corriger ; il
vaut ``''`` quand il n'est pas sûr (jamais un mauvais écran)."""
import ast
import json
import re

from django.db.models import Q

from .models_email import EmailTemplate
from .models_messages import MessageTemplate
from .statuses_defaults import nom_du_statut

#: Familles : les mêmes que le menu des Paramètres.
FAMILLES = {
    'societe': 'Société', 'devis': 'Devis et prix',
    'clients': 'Clients et relances', 'chantiers': 'Chantiers et stock',
    'messages': 'Messages aux clients', 'equipe': 'Équipe et droits',
    'connexions': 'Applications et connexions',
}
#: Famille d'une section que ce module ne connaît pas encore.
FAMILLE_REPLI = 'connexions'

#: section écrite au journal → (nom français, famille, onglet).
SECTIONS = {
    'profil': ('Profil de la société', 'societe', 'societe'),
    'mise_en_route': ('Première mise en route', 'societe', ''),
    'localisation': ('Pays et jours fériés', 'societe', ''),
    'fetes_mobiles': ('Fêtes mobiles', 'societe', ''),
    'messages': ('Modèles de message', 'messages', 'messages'),
    'tarification': ('Tarification et rentabilité', 'devis', 'tarification'),
    'documents': ('Modèles de documents', 'devis', 'documents'),
    'relances': ('Niveaux de relance', 'messages', ''),
    'credit_hold': ('Blocage pour impayé', 'clients', ''),
    'referentiels': ('Listes de référence', 'devis', 'referentiels'),
    'realisations': ('Réalisations', 'devis', 'realisations'),
    'monitoring': ('Supervision', 'chantiers', 'monitoring'),
    'calepinage': ('Calepinage des panneaux', 'chantiers', ''),
    'sav': ('Délais du service après-vente', 'chantiers', ''),
    'roles': ('Rôles et droits', 'equipe', 'equipe'),
    'utilisateurs': ('Utilisateurs', 'equipe', 'equipe'),
    'statuts': ('Statuts', 'chantiers', 'statuts'),
    'automatisations': ('Automatisations', 'connexions',
                        'automatisations'),
    'notifications': ('Notifications', 'equipe', 'notifications'),
    'emails': ("Modèles d'e-mail", 'messages', 'email'),
    'traductions': ('Traductions', 'societe', 'traductions'),
    'champs': ('Champs personnalisés', 'chantiers', ''),
    'plateforme': ('Objets personnalisés', 'connexions', ''),
    'config_import': ('Import de la configuration', 'connexions', ''),
    'licence': ('Licence', 'connexions', ''),
    'audit': ('Journal des changements', 'connexions', ''),
    'parametres': ('Autres réglages', 'connexions', ''),
}

#: Champs du profil réglés sur un autre écran que « Société ».
CHAMPS_ONGLET = {
    'societe': (
        'nom adresse email telephone banque rib rc identifiant_fiscal ice '
        'patente cnss capital_social forme_juridique siret tva_intra '
        'couleur_principale instructions_paiement conditions_generales '
        'logo_key signature_key'),
    'devis': (
        'quote_validity_days payment_terms tva_standard tva_panneaux '
        'doc_numbering doc_prefixes delai_installation delai_visite_technique '
        'dgi_export_actif commission_mode commission_valeur variante_pct '
        'agricole_pump_hours agricole_part_debit_forage_pct '
        'agricole_marge_cable_descente_m agricole_salissure_supp_pct '
        'recette_pompage_ecart_max_pct reperes_energie_agricole '
        'bande_prix_kwc_ci forfaits_ci'),
    'leads': (
        'responsable_defaut_leads round_robin_leads_actif lead_sla_hours '
        'round_robin_plafond_leads_ouverts premier_contact_objectif_min '
        'referral_enabled referral_reward appel_heure_debut appel_heure_fin '
        'message_heure_debut default_installer responsable_leads_pro '
        'vendredi_pause_debut vendredi_pause_fin ramadan_debut ramadan_fin '
        'ramadan_appel_debut ramadan_appel_fin'),
    'envois': 'rappel_pre_echeance_jours envois_client_coupes',
    'stock': 'stock_colisage_actif stock_lots_series_actif stock_scan_actif',
    'securite': (
        'ocr_serie_provider transcription_provider photo_qa_provider '
        'overage_seuil_pct'),
    'avance': (
        'onee_tarif_kwh productible_kwh_kwc prix_cible_kwc_defaut '
        'remise_max_pct discount_approval_threshold heure_depart_depot '
        'garantie_production_autorisee password_min_length '
        'password_require_complexity lockout_max_attempts '
        'lockout_duration_minutes password_expiry_days '
        'audit_retention_days'),
}
_ONGLET_DU_CHAMP = {champ: onglet for onglet, champs in CHAMPS_ONGLET.items()
                    for champ in champs.split()}

#: Familles des écrans qui portent des champs du profil.
_FAMILLE_ONGLET = {
    'societe': 'societe', 'devis': 'devis', 'leads': 'clients',
    'envois': 'messages', 'stock': 'chantiers',
    'securite': 'chantiers', 'avance': 'chantiers'}

#: Noms français des champs écrits sous la forme ``champ=valeur``.
_NOMS = {
    'libelle': 'Libellé', 'nom': 'Nom', 'ordre': 'Ordre', 'code': 'Code',
    'delai_jours': 'Délai (jours)', 'delai_minutes': 'Délai (minutes)',
    'taux': 'Taux', 'actif': 'Actif', 'canal': 'Canal', 'cle': 'Référence',
    'corps': 'Texte', 'corps_fr': 'Texte français',
    'corps_darija': 'Texte darija', 'corps_en': 'Texte anglais',
    'corps_ar': 'Texte arabe', 'sujet': 'Objet', 'titre': 'Titre',
    'ville': 'Ville', 'couleur': 'Couleur', 'domaine': 'Domaine',
    'is_default': 'Par défaut', 'defaut': 'Par défaut',
    'heure_cible': 'Heure visée', 'url_page': 'Adresse de la page',
    # Notifications et jours ouvrés.
    'event_type': 'Événement', 'target_role': 'Rôle prévenu',
    'target_user': 'Personne prévenue', 'enabled': 'En service',
    'working_days': 'Jours ouvrés', 'hours_per_day': 'Heures par jour',
    'date': 'Date', 'recurrent_annuel': 'Chaque année', 'pays': 'Pays',
    'name': 'Nom', 'body_fr': 'Texte français', 'language': 'Langue',
    'active': 'En service', 'categorie': 'Catégorie', 'groupe': 'Groupe',
    'statut_approbation': 'Accord de Meta', 'motif_rejet': 'Motif du refus',
    # Automatisations : déclencheur et action.
    'body': 'Texte', 'subject': 'Objet', 'message': 'Texte',
    'template': 'Modèle', 'user_id': 'Personne n°', 'field': 'Champ',
    'champ': 'Champ', 'value': 'Valeur', 'stage': 'Étape', 'model': 'Fiche',
    'object_code': 'Fiche', 'type': 'Type', 'priorite': 'Priorité',
    'offset_jours': 'Décalage (jours)', 'sous_actions': 'Étapes suivantes',
    # Référentiels, réalisations, supervision, e-mails.
    'fin_de_mois': 'Fin de mois', 'escompte_pct': 'Escompte (%)',
    'cadence': 'Cadence', 'template_cle': 'Message',
    'dimanche_ok': 'Permis le dimanche', 'samedi_ok': 'Permis le samedi',
    'puissance_kwc': 'Puissance (kWc)', 'mise_en_service': 'Mise en service',
    'lien_suivi': 'Lien de suivi', 'lien_video': 'Lien de la vidéo',
    'segment': 'Type de client', 'sujet_en': 'Objet anglais',
    'sujet_ar': 'Objet arabe',
    'underperf_threshold_pct': 'Seuil de sous-production (%)',
    'auto_create_ticket': "Ouverture automatique d'un ticket",
    # Service après-vente.
    'sla_response_days': 'Délai de réponse (jours)',
    'sla_resolution_days': 'Délai de résolution (jours)',
    'sla_par_priorite': 'Délais par priorité',
    'sla_breach_enabled': 'Alerte de délai dépassé',
    'notifications_client_sav': 'Messages au client',
    'sla_jours_ouvres': 'Délais en jours ouvrés',
    'horaires_ouvres': 'Heures ouvrées',
    'sla_heures_ouvrees_actif': 'Délais en heures ouvrées',
    'sla_warning_days': 'Alerte avant la fin du délai (jours)',
    'escalade_activee': 'Alerte au responsable',
    'affectation_auto_sav': 'Affectation automatique',
    'auto_cloture_jours': 'Clôture automatique (jours)',
    'recidive_fenetre_jours': 'Panne répétée, période (jours)',
    'generation_auto_visites': 'Visites créées automatiquement',
    'visites_avance_jours': 'Visites créées en avance (jours)',
    'worksheets_maintenance_actifs': "Fiches d'entretien",
    'csat_detaille_actif': 'Enquête de satisfaction détaillée',
    # Valeurs rangées ensemble (échéancier, numérotation, textes).
    'residentiel': 'Résidentiel', 'agricole': 'Agricole',
    'industriel': 'Industriel / Commercial', 'commercial': 'Commercial',
    'materiel': 'Matériel', 'bon_commande': 'Bon de commande', 'bullets': 'Puces',
    'padding': 'Chiffres', 'reset': 'Remise à zéro',
    'response_days': 'Réponse (jours)', 'resolution_days': 'Résolution (jours)',
    'releve_le': 'Relevé le', 'monthly': 'chaque mois',
    'yearly': 'chaque année', 'none': 'jamais',
}
_JOURS = ('lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.')

#: Noms de champ d'un import, dans l'aperçu comme dans le journal, et dans le
#: refus d'un texte d'e-mail.
NOMS_CHAMPS = {
    'corps_fr': 'texte français', 'corps_darija': 'texte darija',
    'corps_en': 'texte anglais', 'corps_ar': 'texte arabe',
    'sujet': 'objet', 'corps': 'texte', 'sujet_en': 'objet anglais',
    'sujet_ar': 'objet arabe', 'libelle': 'libellé', 'actif': 'en service',
    'enabled': 'en service', 'trigger_type': 'déclencheur',
    'trigger_config': 'réglage du déclencheur', 'action_type': 'action',
    'action_config': "réglage de l'action",
    'requires_approval': 'accord demandé',
    'approval_threshold': "seuil d'accord", 'permissions': 'droits',
}

#: Droits : ``crm_export`` se lit « CRM : exporter ».
_MODULES_DROITS = {
    'ao': "Appels d'offres", 'btp': 'BTP', 'crm': 'CRM', 'ged': 'Documents',
    'installation': 'Chantiers', 'intervention': 'Interventions',
    'kb': 'Base de connaissances', 'parametres': 'Paramètres',
    'qhse': 'QHSE', 'reporting': 'Rapports', 'rh': 'RH', 'roles': 'Rôles',
    'sav': 'SAV', 'equipement': 'Équipements', 'taches': 'Tâches',
}
_GESTES_DROITS = {
    'creer': 'créer', 'export': 'exporter', 'gerer': 'gérer',
    'releve': 'relevé', 'mouvement': 'mouvements', 'cloturer': 'clôturer',
}
_SECTIONS_CHAMP_VALEUR = frozenset({
    'parametres', 'emails', 'realisations', 'referentiels', 'statuts',
    'monitoring', 'notifications', 'sav'})
_SECRET = re.compile(
    r'(^|_)(password|mot_de_passe|secret|token|jeton|api_key|cle_api)($|_key$)',
    re.I)
_PAIRE = re.compile(r'([a-z_][a-z0-9_]*)=(.*)', re.S)
_SEPARATEUR = re.compile(r'; (?=[a-z_][a-z0-9_]*=)')
_DECIMAL = re.compile(r'-?\d+\.\d+')
_GESTE = re.compile(r' (créé|modifié|supprimé)$')
_NOM_DU_GESTE = {'créé': 'ajout', 'modifié': 'modification',
                 'supprimé': 'suppression'}
_LARGEUR = 150
NOTE_MOT_DE_PASSE = "Le mot de passe n'est jamais affiché."
NOTE_SECRET = "La valeur secrète n'est jamais affichée."


def famille_de(section, champ):
    """Une ligne du profil suit l'écran de son champ, pas « Société »."""
    if section == 'profil' and champ in _ONGLET_DU_CHAMP:
        return _FAMILLE_ONGLET[_ONGLET_DU_CHAMP[champ]]
    return SECTIONS.get(section, ('', FAMILLE_REPLI, ''))[1]


def filtre_famille(famille):
    """Les lignes d'une famille (même règle que :func:`famille_de`)."""
    du_profil = [c for c, o in _ONGLET_DU_CHAMP.items()
                 if _FAMILLE_ONGLET[o] == famille]
    sections = [code for code, (_n, f, _o) in SECTIONS.items()
                if f == famille and code != 'profil']
    lignes = (Q(section__in=sections)
              | Q(section='profil', field__in=du_profil))
    if famille == SECTIONS['profil'][1]:
        lignes |= Q(section='profil') & ~Q(field__in=list(_ONGLET_DU_CHAMP))
    if famille == FAMILLE_REPLI:
        lignes |= ~Q(section__in=list(SECTIONS))
    return lignes


def nom_section(code):
    return SECTIONS.get(code, (code.replace('_', ' ').capitalize(),))[0]


def onglet_de(section, champ):
    """L'écran des Paramètres d'une ligne de journal, ``''`` s'il est
    incertain."""
    if section == 'profil':
        return _ONGLET_DU_CHAMP.get(champ, '')
    return SECTIONS.get(section, ('', '', ''))[2]


def filtre_onglet(onglet):
    """Les lignes de journal d'un écran (même règle que :func:`onglet_de`)."""
    sections = [code for code, (_n, _f, o) in SECTIONS.items()
                if o == onglet and code != 'profil']
    champs = [c for c, o in _ONGLET_DU_CHAMP.items() if o == onglet]
    return (Q(section__in=sections)
            | Q(section='profil', field__in=champs))


def _nom(cle):
    return _NOMS.get(cle, str(cle).replace('_', ' ').capitalize())


def _structure(valeur):
    """Une liste ou un objet, dit en mots."""
    if isinstance(valeur, dict):
        if 'jalon' in valeur:
            nom = valeur.get('libelle') or _nom(valeur['jalon'])
            return f"{nom} {valeur.get('pct')} %"
        if 'prix_kwh_ttc' in valeur:
            borne = valeur.get('max_kwh')
            tranche = (f"jusqu'à {_valeur(borne)} kWh" if borne
                       else 'au-delà')
            return f"{tranche} {_valeur(valeur['prix_kwh_ttc'])} MAD/kWh"
        return ', '.join(
            f'{_nom(c)} : ({_structure(v)})' if isinstance(v, dict) and v
            else f'{_nom(c)} : {_structure(v)}' for c, v in valeur.items())
    if isinstance(valeur, (list, tuple)):
        return ' ; '.join(_structure(v) for v in valeur) or 'vide'
    return _valeur(_NOMS.get(valeur, valeur) if valeur in (
        'monthly', 'yearly', 'none') else valeur)


def _choix(texte, champ):
    """Le nom d'une valeur rangée sous un code, sinon ``None``."""
    if champ == 'working_days' and texte.isdigit():
        jours = [j for i, j in enumerate(_JOURS) if int(texte) & (1 << i)]
        return ', '.join(jours) or 'aucun'
    if champ in ('event_type', 'target_role'):
        from apps.notifications.models import NotificationRoutingRule
        choix = NotificationRoutingRule._meta.get_field(champ).flatchoices
        return dict(choix).get(texte)
    if champ in ('statut_approbation', 'categorie'):
        from apps.notifications.models import WhatsAppTemplate
        return dict(WhatsAppTemplate._meta.get_field(champ).flatchoices).get(texte)
    return None


def _valeur(brut, champ=''):
    texte = '' if brut is None else str(brut)
    nom = _choix(texte, champ)
    if nom:
        return nom
    if len(texte) > 2 and texte[0] + texte[-1] in ('{}', '[]'):
        try:
            return _structure(ast.literal_eval(texte))
        except (ValueError, SyntaxError):
            pass  # un texte qui commence par une accolade reste tel quel
    if texte in ('True', 'False'):
        oui = texte == 'True'
        if champ.endswith(('_actif', '_enabled')):
            return 'En marche' if oui else 'Arrêté'
        return 'oui' if oui else 'non'
    if texte in ('', 'None', '[]', '{}'):
        return 'vide'
    if _DECIMAL.fullmatch(texte):
        return texte.rstrip('0').rstrip('.').replace('.', ',')
    return 'Bloqué' if texte == 'bloque' else texte


def _lignes_changees(avant, apres):
    """Deux barèmes de même longueur : seules les tranches qui diffèrent."""
    try:
        listes = [ast.literal_eval(str(t)) for t in (avant, apres)]
    except (ValueError, SyntaxError):
        return avant, apres
    if not all(isinstance(x, list) and x and all(
            isinstance(v, dict) for v in x) for x in listes) \
            or len(listes[0]) != len(listes[1]):
        return avant, apres
    gardees = [(a, b) for a, b in zip(*listes) if a != b]
    return tuple(str([p[i] for p in gardees]) for i in (0, 1))


def _paires(texte):
    """``{champ: valeur}`` d'un texte ``a=1; b=2``, sinon ``None``."""
    trouvees = [_PAIRE.fullmatch(p) for p in _SEPARATEUR.split(texte)]
    if not texte or not all(trouvees):
        return None
    return {m.group(1): m.group(2) for m in trouvees}


def _en_mots(paires):
    return ', '.join(
        f'{_nom(c)} : {_valeur(v, c)}'
        for c, v in paires.items())


def _extraits(avant, apres):
    """Deux textes longs sont coupés au même endroit, juste avant leur
    première différence : elle reste toujours visible."""
    if max(len(avant), len(apres)) <= _LARGEUR:
        return avant, apres
    ecart = next((i for i, (a, b) in enumerate(zip(avant, apres)) if a != b),
                 min(len(avant), len(apres)))
    debut = max(0, ecart - 40)

    def couper(texte):
        morceau = texte[debut:debut + _LARGEUR]
        return (('…' if debut else '') + morceau
                + ('…' if len(texte) > debut + _LARGEUR else ''))
    return couper(avant), couper(apres)


def _lu(brut):
    """La liste ou l'objet qu'écrit un texte du journal, sinon le texte."""
    texte = str(brut or '')
    if len(texte) > 2 and texte[0] + texte[-1] in ('{}', '[]'):
        try:
            return ast.literal_eval(texte)
        except (ValueError, SyntaxError):
            pass  # un texte qui commence par une accolade reste tel quel
    return texte


def _etiquettes(elements):
    """Le nom de chaque élément d'une liste : deux étapes du même nom ne se
    confondent jamais (« Mise en service », « Mise en service (2) »)."""
    noms, vus = [], {}
    for rang, element in enumerate(elements, 1):
        nom = str(rang)
        if isinstance(element, dict) and 'jalon' in element:
            nom = element.get('libelle') or _nom(element['jalon'])
        elif isinstance(element, dict) and 'prix_kwh_ttc' in element:
            borne = element.get('max_kwh')
            nom = f"jusqu'à {_valeur(borne)} kWh" if borne else 'au-delà'
        vus[nom] = vus.get(nom, 0) + 1
        noms.append(nom if vus[nom] == 1 else f'{nom} ({vus[nom]})')
    return noms


def _feuille(valeur, champ):
    if isinstance(valeur, (dict, list, tuple)):
        return _structure(valeur) or 'vide'
    if champ == 'pct' and valeur not in (None, ''):
        return f'{_valeur(valeur)} %'
    if champ in ('jalon', 'reset') and valeur:
        return _nom(valeur)
    return _valeur(valeur, champ)


def _differences(avant, apres, nom='', champ=''):
    """Seulement ce qui diffère, en mots : ``[{nom, avant, apres}]``."""
    if avant == apres:
        return []
    if _SECRET.search(champ):
        return [{'nom': nom, 'avant': 'masqué', 'apres': 'masqué'}]

    def sous(partie):
        return ', '.join(p for p in (nom, partie) if p)
    if isinstance(avant, dict) and isinstance(apres, dict):
        # Le nom d'une étape ou d'une tranche est déjà dit par sa liste.
        muets = {'libelle', 'max_kwh'} if (
            'jalon' in apres or 'prix_kwh_ttc' in apres) else set()
        sortie = []
        for cle in [*avant, *(c for c in apres if c not in avant)]:
            if cle not in muets:
                dit = '' if cle in ('pct', 'prix_kwh_ttc') else _nom(cle)
                sortie += _differences(
                    avant.get(cle), apres.get(cle), sous(dit), cle)
        return sortie
    if isinstance(avant, list) and isinstance(apres, list):
        noms = _etiquettes(avant), _etiquettes(apres)
        valeurs = [dict(zip(n, v)) for n, v in zip(noms, (avant, apres))]
        communs = [[n for n in cote if n in valeurs[1 - i]]
                   for i, cote in enumerate(noms)]
        sortie = []
        for n in [*noms[0], *(n for n in noms[1] if n not in valeurs[0])]:
            if all(n in v for v in valeurs):
                sortie += _differences(valeurs[0][n], valeurs[1][n], sous(n), champ)
            else:
                a, b = (_contenu(v[n]) if n in v else 'vide' for v in valeurs)
                sortie.append({'nom': sous(n), 'avant': a, 'apres': b})
        if communs[0] != communs[1]:
            sortie.append({'nom': sous('Ordre'), 'avant': ' ; '.join(noms[0]),
                           'apres': ' ; '.join(noms[1])})
        return sortie
    return [{'nom': nom, 'avant': _feuille(avant, champ),
             'apres': _feuille(apres, champ)}]


def _contenu(element):
    """Une étape ou une tranche ajoutée ou retirée, sans répéter son nom."""
    if isinstance(element, dict) and 'jalon' in element:
        return _feuille(element.get('pct'), 'pct')
    if isinstance(element, dict) and 'prix_kwh_ttc' in element:
        return f"{_valeur(element['prix_kwh_ttc'])} MAD/kWh"
    return _feuille(element, '')


def _ecarts(ancien, nouveau, paires):
    """Ce qui diffère entre deux objets, deux listes ou deux suites de champs,
    sinon ``[]``."""
    if all(paires):
        avant, apres = ({c: _lu(v) for c, v in p.items()} for p in paires)
    else:
        avant, apres = _lu(ancien), _lu(nouveau)
    if type(avant) is not type(apres) or not isinstance(avant, (dict, list)):
        return []
    return _differences(avant, apres)


def _nom_du_message(cle):
    noms = {**dict(EmailTemplate.Cle.choices),
            **dict(MessageTemplate.Cle.choices)}
    return noms.get(cle, cle.replace('_', ' ')).replace(' — ', ', ')


def libelle_import(libelle):
    """« Statut … — libelle » → « Statut … : libellé »."""
    libelle = libelle.removesuffix(' — créé').removesuffix(' — créée')
    tete, sep, champ = libelle.partition(' — ')
    # Anciennes lignes, écrites avec la clé.
    tete = re.sub(r'« ([a-z_]+)/(\w+) »', lambda m: _ancien_statut(*m.groups()),
                  tete)
    tete = re.sub(r"(Modèle (?:de message|d'e-mail)) « (\w+) »",
                  lambda m: f'{m[1]} « {_nom_du_message(m[2])} »', tete)
    champ = {'corps FR': 'corps_fr', 'corps Darija': 'corps_darija'}.get(
        champ, champ)
    return (f"{tete} : {NOMS_CHAMPS.get(champ, champ.replace('_', ' '))}"
            if sep else tete)


def _ancien_statut(domaine, cle):
    return nom_du_statut(domaine, cle).removeprefix('Statut ')


def _nomme(champ, libelle):
    """La personne ou le rôle dont parle la ligne, quand le libellé l'omet."""
    genre, _sep, reste = champ.partition(':')
    nom = reste.partition(':')[0] if genre == 'user' else reste
    if genre not in ('user', 'role') or not nom or nom in libelle:
        return libelle
    return f'{libelle} : {nom}'


def _reglage(section, champ, libelle):
    if section in ('roles', 'utilisateurs'):
        return _nomme(champ, libelle)
    if section == 'config_import':
        return libelle_import(libelle)
    if section == 'profil':
        from .views_profile import _PROFILE_AUDIT_FIELDS
        return _PROFILE_AUDIT_FIELDS.get(champ, libelle)
    if section == 'statuts':
        domaine, _sep, cle = champ.partition('.')
        if cle:
            return nom_du_statut(domaine, cle)
    if section == 'messages' and libelle.startswith('Message '):
        langue = libelle.rpartition('(')[2].rstrip(')')
        langue = {'FR': 'français', 'Darija': 'darija'}.get(langue, langue)
        return f'Message « {_nom_du_message(champ)} » ({langue.lower()})'
    if section in _SECTIONS_CHAMP_VALEUR:
        libelle = _GESTE.sub(
            lambda m: f' : {_NOM_DU_GESTE[m.group(1)]}', libelle)
    trouve = re.search(r"Modèle d'e-mail « (\w+) »(?: : (\w+))?", libelle)
    if trouve:
        cle, texte = trouve.groups()
        suite = f' : {_NOMS.get(texte, texte)}' if texte else ''
        return f"Modèle d'e-mail « {_nom_du_message(cle)} »{suite}"
    # Un nom entre guillemets est celui qu'une personne a tapé : intact.
    return (libelle if '«' in libelle else libelle.replace('_', ' ')) or champ


def nom_du_droit(code):
    module, _sep, geste = code.partition('_')
    nom = _MODULES_DROITS.get(module, module.capitalize())
    mots = ' '.join(_GESTES_DROITS.get(m, m) for m in geste.split('_'))
    return f'{nom} : {mots}' if geste else nom


def _droits(texte):
    """Écart de droits d'un rôle (JSON ``ajoutees``/``retirees``) en clair."""
    try:
        ecart = json.loads(texte)
        parties = [
            f"{titre} : {', '.join(f'« {nom_du_droit(c)} »' for c in ecart[cle])}"
            for cle, titre in (('ajoutees', 'Droits ajoutés'),
                               ('retirees', 'Droits retirés'))
            if ecart.get(cle)]
    except (ValueError, TypeError, AttributeError, KeyError):
        return None
    return ' ; '.join(parties) or 'Aucun droit changé'


def nom_de(auteur):
    """Le nom d'une personne tel que l'équipe le dit, ``None`` sans auteur."""
    return (auteur.get_full_name() or auteur.get_username()) if auteur else None


def presenter(section, champ, libelle, ancien, nouveau):
    """Les champs lisibles d'une ligne de journal."""
    nom, famille = nom_section(section), famille_de(section, champ)
    onglet = onglet_de(section, champ)
    ligne = {
        'section_label': nom, 'famille': famille,
        'famille_label': FAMILLES[famille], 'onglet': onglet, 'note': '',
        'reglage': _reglage(section, champ, libelle), 'secret': False,
        'ecarts': [],
    }
    morceaux = champ.split(':')
    paires_avant, paires_apres = None, None
    if section in _SECTIONS_CHAMP_VALEUR and champ.startswith(f'{section}:'):
        paires_avant, paires_apres = _paires(ancien), _paires(nouveau)
    champs = [champ, *(paires_avant or {}), *(paires_apres or {})]
    if morceaux[-1] == 'mot_de_passe' and len(morceaux) == 3:
        ligne.update(reglage=f'Mot de passe de {morceaux[1]} réinitialisé',
                     note=NOTE_MOT_DE_PASSE, avant='', apres='')
        return ligne
    if any(_SECRET.search(c) for c in champs):
        ligne.update(note=NOTE_SECRET, avant='', apres='', secret=True)
        return ligne
    ecarts = _ecarts(ancien, nouveau, (paires_avant, paires_apres))
    if nouveau in ('(image téléversée)', '(supprimé)'):
        avant = 'Image' if ancien else 'Aucune image'
        apres = ('Nouvelle image' if nouveau == '(image téléversée)'
                 else 'Image retirée')
    elif paires_avant or paires_apres:
        avant = _en_mots(paires_avant) if paires_avant else 'vide'
        apres = _en_mots(paires_apres) if paires_apres else 'vide'
    elif section == 'roles' and _droits(nouveau):
        avant, apres = '', _droits(nouveau)
    else:
        ancien, nouveau = _lignes_changees(ancien, nouveau)
        avant, apres = _valeur(ancien, champ), _valeur(nouveau, champ)
    ligne['avant'], ligne['apres'] = _extraits(avant, apres)
    # Un texte coupé garde sa valeur entière pour le détail.
    if not ecarts and (avant, apres) != (ligne['avant'], ligne['apres']):
        ecarts = [{'nom': '', 'avant': avant or 'vide', 'apres': apres or 'vide'}]
    ligne['ecarts'] = ecarts
    return ligne
