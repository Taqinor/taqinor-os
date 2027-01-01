"""
Automatic lead activity logging (chatter) — server-side only.

Tracks changes to a curated set of Lead fields: on every API update the old
instance is compared to the validated new values and one LeadActivity row is
written per changed field, with human-readable labels and display values.
The acting user and the company are taken from the request, never the body.
"""
from core.user_display import nom_affiche

from .models import Client, Lead, LeadActivity

# Champ suivi → libellé français affiché dans l'Historique.
TRACKED_FIELDS = {
    'stage': 'Étape',
    'owner': 'Responsable',
    'nom': 'Nom',
    'prenom': 'Prénom',
    'societe': 'Société',
    'email': 'Email',
    'telephone': 'Téléphone',
    'whatsapp': 'WhatsApp',
    'adresse': 'Adresse',
    'ville': 'Ville',
    'ville_reference': 'Ville de rattachement',
    'canal': 'Canal',
    'priorite': 'Priorité',
    'tags': 'Tags',
    'perdu': 'Perdu',
    'motif_perte': 'Motif de perte',
    # CADV21 — parcage (écrit par ``parquer_lead`` : une ligne de chatter).
    'parc_etat': 'État de parcage',
    'parc_raison': 'Raison de parcage',
    'parc_jusqu_au': 'Parqué jusqu’au',
    # MRY5 — un « ne plus contacter » posé par erreur coupe toutes les
    # relances futures : il doit laisser une trace datée et nommée.
    'ne_plus_contacter': 'Ne plus contacter',
    'relance_date': 'Relance',
    'type_installation': "Type d'installation",
    'facture_hiver': 'Facture mensuelle (MAD/mois)',
    'facture_ete': 'Facture Été (MAD/mois)',
    'ete_differente': 'Été différent',
    'conso_mensuelle_kwh': 'Conso mensuelle (kWh)',
    'tranche_onee': 'Tarif / tranche ONEE',
    # AGR401 — ex-« Pompe (CV) » : c'est la pompe ACTUELLE.
    'pompe_actuelle_cv': 'Pompe actuelle (CV)',
    'pompe_hmt_m': 'HMT (m)',
    'pompe_debit_m3h': 'Débit souhaité (m³/h)',
    'raccordement': 'Raccordement',
    'regularisation_8221': 'Régularisation 82-21',
    'type_toiture': 'Type de toiture',
    'surface_toiture_m2': 'Surface toiture (m²)',
    'orientation': 'Orientation',
    'inclinaison_deg': 'Inclinaison (°)',
    'ombrage': 'Ombrage',
    'ombrage_notes': 'Notes ombrage',
    'nb_etages': 'Étages / hauteur',
    'structure_pref': 'Structure',
    'taille_souhaitee_kwc': 'Taille souhaitée (kWc)',
    'batterie_souhaitee': 'Batterie souhaitée',
    'gps_lat': 'GPS latitude',
    'gps_lng': 'GPS longitude',
    'visite_prevue_le': 'Visite prévue le',
    'visite_effectuee': 'Visite effectuée',
    'visite_notes': 'Notes de visite',
    # NTI18N49 — langue préférée du contact (FR/Darija), déjà stockée sur
    # Lead mais jusque-là absente du chatter : une bascule silencieuse ne
    # laissait aucune trace de POURQUOI un message est parti dans une langue
    # donnée.
    'langue_preferee': 'Langue préférée',
    # CAD65 — la civilité décide de la salutation de TOUS les messages
    # client : même raison que la langue, un changement laisse sa trace.
    'civilite': 'Civilité',
    # LW27 — champs de pilotage réel absents jusque-là de l'allowlist (~36
    # champs) : forecast pondéré (montant_estime/date_cloture_prevue),
    # qualification site QK1 (distributeur/roof_age/ownership/
    # project_timeline/financing_intent), champs site pro QW2 (facility_type/
    # site_count/visit_window_part/visit_window_week). JAMAIS utm/meta_ad/
    # custom_data — bruit système, volontairement exclus.
    'montant_estime': 'Montant estimé (MAD)',
    'date_cloture_prevue': 'Date de clôture prévue',
    'distributeur': "Distributeur d'électricité",
    'project_timeline': 'Horizon du projet',
    'financing_intent': 'Financement envisagé',
    'facility_type': 'Type de site (pro)',
    'site_count': 'Nombre de sites (pro)',
    'visit_window_part': 'Créneau de visite préféré',
    'visit_window_week': 'Semaine de visite préférée',
    'roof_age': 'Âge de la toiture (ans)',
    'ownership': "Statut d'occupation",
    # CAD150 (21/09/2026) — le dernier champ capté par le site
    # devient éditable par la commerciale : leur écrasement laisse la
    # trace (ancienne → nouvelle valeur), sans quoi la PROVENANCE « saisie sur
    # le site » (`selectors.provenance_site`) se perdrait au premier geste.
    'bill_kwh': 'Consommation déclarée sur le site (kWh)',
    # L4 (21/08/2026) — questionnaire d'appel (présence en journée +
    # équipements électriques), voir apps/ventes/courbes_journalieres.py
    # pour leur usage dans la courbe de consommation servie.
    'occupation_jour': 'Présence en journée',
    'equip_piscine': 'Piscine',
    'equip_piscine_pompe_kw': 'Puissance pompe piscine (kW)',
    'equip_voiture_electrique': 'Véhicule électrique',
    'equip_ve_km_semaine': 'VE — km parcourus/semaine',
    'equip_clim': 'Climatisation',
    'equip_clim_pieces': 'Clim — nombre de pièces/unités',
    'equip_chauffe_eau_electrique': 'Chauffe-eau électrique',
    # L-BACK (24/08/2026) — grandeurs complémentaires (voir models.py).
    'equip_chauffe_eau_kw': 'Puissance chauffe-eau (kW)',
    'equip_chauffe_eau_creneau': 'Créneau de chauffe du chauffe-eau',
    'equip_ve_chargeur_kw': 'Puissance chargeur VE (kW)',
    'equip_ve_creneau': 'Créneau de recharge du VE',
    'equip_clim_kw': 'Puissance clim déclarée (kW)',
    'equip_piscine_heures_jour': 'Piscine — heures de filtration/jour',
    # L-BACK2 (24/08/2026) — créneaux clim/piscine.
    'equip_clim_creneau': 'Créneau de fonctionnement de la clim',
    'equip_piscine_creneau': 'Créneau de filtration de la piscine',
    # ── CAD-L ── CAD149 — vague 1 du script d'appel guidé (21/09/2026) : ces
    # huit réponses décident de l'étiquette « Décision à plusieurs », de la
    # couche véhicule électrique et de l'économie de carburant. Une valeur
    # changée sans trace, c'est un chiffre client qui bouge sans explication.
    'type_bien': 'Type de bien',
    'objectif_projet': 'Objectif du projet',
    'decideur': 'Qui décide',
    'devis_concurrents': 'Autres devis en cours',
    'equip_ve_statut': 'Véhicule électrique — déjà là ou prévu ?',
    'pompage_heures_jour': 'Pompage — heures par jour',
    'pompe_alim_actuelle': 'Pompe actuelle — alimentation',
    'carburant_litres_mois': 'Carburant consommé (litres/mois)',
    # ── CAD-L ── CAD154 — vague 2 : budget annoncé, frein et déclencheur
    # décident de la suite commerciale ; un changement sans trace, c'est une
    # relance calée sur une objection qui n'existe plus.
    'nb_personnes_foyer': 'Nombre de personnes au foyer',
    'budget_client_mad': 'Budget annoncé par le client (MAD)',
    'frein_principal': 'Frein principal',
    'declencheur': 'Ce qui a accroché',
    'compteur_puissance_kva': 'Puissance souscrite du compteur (kVA)',
    # Décision fondateur 24/11/2026 — elles chiffrent l'estimation de
    # consommation d'un lead pro sans facture : un changement se trace.
    'puissance_max_appelee_kva': 'Puissance maximale appelée (kVA)',
    'charge_moyenne_pct': "Charge moyenne pendant les heures d'ouverture (%)",
    'chauffage_electrique_hiver': 'Chauffage électrique en hiver',
    # AGR400 — colonnes de pompage (contrat AGR1) : une réponse changée sans
    # trace, c'est un dimensionnement qui bouge sans explication. Libellés =
    # ``verbose_name`` du modèle.
    'source_eau': "Source d'eau",
    'niveau_statique_m': "Niveau de l'eau, pompe arrêtée (m)",
    'niveau_statique_source': 'Provenance du niveau statique',
    'profondeur_forage_m': 'Profondeur du forage (m)',
    'debit_forage_m3h': 'Débit du forage (m³/h)',
    'debit_forage_source': 'Provenance du débit du forage',
    'besoin_eau_m3j': 'Besoin en eau (m³/jour)',
    'besoin_eau_source': 'Provenance du besoin en eau',
    'culture': 'Culture',
    'surface_irriguee_ha': 'Surface irriguée (ha)',
    'irrigation_methode': "Méthode d'irrigation",
    'region_agricole': 'Région agricole',
    'pompe_actuelle_type': 'Pompe actuelle — type',
    'pompe_actuelle_debit_m3h': 'Pompe actuelle — débit (m³/h)',
    # AGQ39 (D-AGQ-10) — mode de pompe + plaque de la pompe actuelle.
    'mode_pompe': 'Mode de pompe',
    'pompe_actuelle_kw': 'Pompe actuelle — puissance plaque (kW)',
    'pompe_actuelle_tension_v': 'Pompe actuelle — tension plaque (V)',
    'pompe_actuelle_phases': 'Pompe actuelle — phases plaque',
    'butane_bouteilles_jour': 'Butane — bouteilles par jour',
    'carburant_prix_unitaire_mad': 'Prix payé (bouteille ou litre, MAD)',
    'carburant_prix_declare_le': 'Prix du carburant déclaré le',
    'depense_carburant_mad_mois': 'Dépense carburant (MAD/mois)',
    'depense_electricite_pompe_mad_mois':
        'Facture électricité du pompage (MAD/mois)',
    'depense_electricite_pompe_part_fixe_mad_mois':
        'Part fixe de la facture électricité du pompage (MAD/mois)',
    'mois_irrigation': "Mois d'irrigation",
    # AGQ10 (D-AGQ-6) — jours d'irrigation par semaine (bloc économie).
    'jours_irrigation_semaine': "Jours d'irrigation par semaine",
    'distance_forage_champ_m': 'Distance forage — panneaux (m)',
    'electricite_sur_place': 'Électricité au forage',
    'autorisation_prelevement': 'Autorisation de prélèvement (ABH)',
    'autorisation_numero': "Numéro de l'autorisation",
    'autorisation_debit_l_s': 'Débit autorisé (L/s)',
    'autorisation_volume_m3_an': 'Volume autorisé (m³/an)',
    'compteur_eau': "Compteur d'eau",
    'projet_pompage': 'Projet de pompage',
    'deja_beneficiaire_fda': 'Déjà bénéficiaire FDA',
    'pompe_hmt_source': 'Provenance de la HMT',
    # AGR522 — dossier de subvention FDA (interne).
    'dossier_subvention': 'Dossier de subvention (FDA)',
    'dossier_subvention_le': 'Date de l’état du dossier de subvention',
    # CIQ401 — colonnes du lead pro (contrat CIQ1) : une réponse changée sans
    # trace, c'est une étude C&I qui bouge sans explication. Libellés =
    # ``verbose_name`` du modèle.
    'tension_raccordement': 'Tension de raccordement',
    'tension_source': 'Provenance de la tension',
    # CIQ666 — contrat d'électricité déclaré (lu par le devis automatique C&I).
    'contrat_electricite': "Contrat d'électricité",
    'option_tarifaire_bt': 'Option tarifaire BT',
    'puissance_souscrite_source': 'Provenance de la puissance souscrite',
    'categorie_commerciale': 'Activité (catégorie commerciale)',
    'reponses_categorie': "Réponses propres à l'activité",
    'secteur_industriel': 'Secteur industriel',
    'export_ue_declare': "Exporte vers l'Union européenne",
    'regime_equipes': 'Régime des équipes',
    'jours_ouverture': "Jours d'ouverture",
    'heure_debut': 'Heure de début de journée',
    'heure_fin': 'Heure de fin de journée',
    'fermeture_mois': 'Mois de fermeture',
    'equipements_hors_horaires': 'Équipements hors horaires',
    'type_surface': 'Type de surface',
    'surface_source': 'Provenance de la surface',
    'groupe_electrogene': 'Groupe électrogène',
    'groupe_kva': 'Groupe électrogène — puissance (kVA)',
    'groupe_litres_mois': 'Groupe électrogène — gasoil (L/mois)',
    'groupe_depense_mad_mois': 'Groupe électrogène — dépense (MAD/mois)',
    'pv_existant_kwc': 'Photovoltaïque existant (kWc)',
    'cos_phi': 'Cos φ',
    'cos_phi_source': 'Provenance du cos φ',
    'releve_conso': 'Relevé mensuel de consommation',
    'tva_recuperable': 'TVA récupérable',
    'ice': 'ICE',
    'rc': 'Registre de commerce (RC)',
    'if_fiscal': 'Identifiant fiscal (IF)',
    'adresse_siege': 'Adresse du siège',
    'fonction_contact': 'Fonction du contact',
    'contact_secondaire_fonction': 'Contact secondaire (fonction)',
    'contact_secondaire_email': 'Contact secondaire (e-mail)',
    'facture_tranche_declaree': 'Tranche de facture déclarée',
    # ALEA19 — champs que la FICHE écrit et qui échappaient au chatter : une
    # note réécrite, un second contact changé ou une entité réaffectée ne
    # laissaient aucune trace (sonde V3 LFICHE-3 : 0 entrée).
    'note': 'Note',
    'contact_secondaire_nom': 'Contact secondaire (nom)',
    'contact_secondaire_telephone': 'Contact secondaire (téléphone)',
    'contact_preference': 'Préférence de contact',
    'structure_produit': 'Structure (produit)',
    'lien_maps': 'Lien Google Maps',
    'entite': 'Entité',
}

#: ALEA19/ALEA23 — champs INSCRIPTIBLES de ``LeadSerializer`` volontairement
#: HORS du chatter, chacun avec sa RAISON (obligatoire). La garde
#: ``tests_alea_garde_chatter_complet.py`` échoue si un champ inscriptible
#: n'est ni dans ``TRACKED_FIELDS`` ni ici : un nouveau champ doit choisir.
_RAISON_ACQUISITION = ('Attribution / acquisition captée par le site ou les '
                       'webhooks publicitaires : bruit système (LW27), jamais '
                       'saisi dans la fiche.')
_RAISON_SITE = ('Capté par le questionnaire du site, affiché en lecture seule '
                'sur la fiche (WEB_QUESTIONNAIRE_STRUCTURED_FIELDS).')
CHAMPS_NON_SUIVIS = {
    'custom_data': ('Champs personnalisés (T11) : dictionnaire système validé '
                    'contre ses définitions, bruit système (LW27).'),
    'utm_source': _RAISON_ACQUISITION,
    'utm_medium': _RAISON_ACQUISITION,
    'utm_campaign': _RAISON_ACQUISITION,
    'utm_content': _RAISON_ACQUISITION,
    'utm_term': _RAISON_ACQUISITION,
    'meta_ad_id': _RAISON_ACQUISITION,
    'meta_adset_id': _RAISON_ACQUISITION,
    'meta_campaign_id': _RAISON_ACQUISITION,
    'meta_form_id': _RAISON_ACQUISITION,
    'fbclid': _RAISON_ACQUISITION,
    'gclid': _RAISON_ACQUISITION,
    'source': _RAISON_ACQUISITION,
    'page': _RAISON_ACQUISITION,
    'appareil_id': ("Identifiant d'appareil du traçage T-TRACE : technique, "
                    'jamais saisi dans la fiche.'),
    'web_questionnaire': ('Instantané verbatim du questionnaire du site : '
                          'promesse vue par le prospect, jamais réécrite.'),
    'web_estimate': ("Instantané verbatim de l'estimation affichée par le "
                     'site : promesse vue par le prospect, jamais réécrite.'),
    'bill_range_bucket': _RAISON_SITE,
    'roi_band': _RAISON_SITE,
    'futures_charges': _RAISON_SITE,
    'client_ref': _RAISON_SITE,
    'client_ref_provisoire': _RAISON_SITE,
    'phone_is_foreign': _RAISON_SITE,
    'whatsapp_opt_in': _RAISON_SITE,
    'consent_timestamp': _RAISON_SITE,
    'roof_type': ('LEGACY (QJR657) : plus écrit, `type_toiture` (suivi) est '
                  'la seule source.'),
    'phone_normalise': ('Forme normalisée DÉRIVÉE du téléphone (suivi) : '
                        'calculée serveur, la tracer doublerait la ligne.'),
    'email_normalise': ("Forme normalisée DÉRIVÉE de l'e-mail (suivi) : "
                        'calculée serveur, la tracer doublerait la ligne.'),
    'whatsapp_normalise': ('Forme normalisée DÉRIVÉE du WhatsApp (suivi, '
                           'ACRM32) : calculée serveur, la tracer doublerait '
                           'la ligne.'),
    'contact_preference_set_at': ('Horodatage technique de la pose de '
                                  '`contact_preference` (suivie).'),
    'mql_assigned_at': ("Marqueur d'idempotence de l'assignation MQL : "
                        'posé par le serveur, jamais saisi.'),
    'date_creation_origine': ("Date d'origine importée (CAD119) : posée à "
                              "l'import, jamais saisie dans la fiche."),
    'score_ajustement': ('Delta de score CRX22 : aucun écran ne l’écrit, '
                         'réglage technique du calcul de score.'),
}

#: AGR401 — CLÉ D'HISTORIQUE DOCUMENTÉE : des lignes de chatter écrites avant
#: le renommage portent encore ``field='pompe_cv'`` (libellé stocké « Pompe
#: (CV) »). La colonne n'existe plus ; ce libellé reste pour RELIRE ces lignes,
#: jamais pour journaliser (``log_changes`` ne lit que ``TRACKED_FIELDS``).
LIBELLES_HISTORIQUES = {
    'pompe_cv': 'Pompe (CV)',
}

_CHOICE_FIELDS = {
    'stage', 'canal', 'priorite', 'type_installation', 'raccordement',
    'type_toiture', 'orientation', 'ombrage', 'structure_pref',
    'batterie_souhaitee',
    # LW27 — champs choices parmi les 11 nouveaux (montant_estime,
    # date_cloture_prevue et roof_age sont des valeurs libres, pas des choices).
    'distributeur', 'project_timeline', 'financing_intent', 'facility_type',
    'site_count', 'visit_window_part', 'visit_window_week', 'ownership',
    # L4 — occupation_jour est un choices (present/absent/partiel).
    'occupation_jour',
    # L-BACK — les deux créneaux sont aussi des choices.
    'equip_chauffe_eau_creneau', 'equip_ve_creneau',
    # L-BACK2 — créneaux clim/piscine.
    'equip_clim_creneau', 'equip_piscine_creneau',
    # NTI18N49 — langue préférée (FR/Darija).
    'langue_preferee',
    # CAD65 — civilité (M./Mme).
    'civilite',
    # CAD149 — six des huit champs de la vague 1 sont des choices
    # (pompage_heures_jour et carburant_litres_mois sont des grandeurs).
    'type_bien', 'objectif_projet', 'decideur', 'devis_concurrents',
    'equip_ve_statut', 'pompe_alim_actuelle',
    # CAD154 — deux des six champs de la vague 2 sont des choices (les
    # quatre autres sont un nombre, un montant, une puissance, un booléen).
    'frein_principal', 'declencheur',
    # AGR400 — vocabulaires fermés des colonnes de pompage.
    'source_eau', 'niveau_statique_source', 'debit_forage_source',
    'besoin_eau_source', 'irrigation_methode', 'region_agricole',
    'pompe_actuelle_type', 'electricite_sur_place',
    'autorisation_prelevement', 'projet_pompage', 'pompe_hmt_source',
    'dossier_subvention',
    # AGQ39 — mode de pompe et phases de la plaque.
    'mode_pompe', 'pompe_actuelle_phases',
    # CIQ401 — vocabulaires fermés du lead pro.
    'tension_raccordement', 'tension_source', 'puissance_souscrite_source',
    'contrat_electricite', 'option_tarifaire_bt',
    'categorie_commerciale', 'export_ue_declare', 'regime_equipes',
    'equipements_hors_horaires',
    'type_surface', 'surface_source', 'groupe_electrogene', 'cos_phi_source',
    'tva_recuperable',
    # ALEA19 — préférence de contact (vocabulaire fermé).
    'contact_preference',
    # CADV21 — vocabulaires fermés du parcage.
    'parc_etat', 'parc_raison',
}

_BOOL_LABELS = {True: 'Oui', False: 'Non'}


def _display(lead: Lead, field: str, value):
    """Human-readable value for the timeline."""
    if value is None or value == '':
        return '—'
    if field in _CHOICE_FIELDS:
        choices = dict(Lead._meta.get_field(field).choices or [])
        return str(choices.get(value, value))
    if isinstance(value, bool):
        return _BOOL_LABELS[value]
    if field == 'owner':
        return nom_affiche(value) or str(value)
    return str(value)


def creer_activite(**champs) -> LeadActivity:
    """CRXB5 — LA porte d'écriture du chatter lead (``LeadActivity``).

    Aucun ``LeadActivity.objects.create`` brut hors de ce module (garde
    ``tests_alea_garde_chatter_complet.py``). ``user`` est OBLIGATOIRE et explicite :
    l'auteur d'une ligne est toujours dit, jamais deviné. Un chemin SYSTÈME
    (webhook, récepteur, tâche, commande, synchro) passe par
    ``journal_systeme`` — jamais par ici avec un utilisateur inventé."""
    if 'user' not in champs:
        raise TypeError("creer_activite : 'user' doit être explicite "
                        "(journal_systeme pour un chemin système)")
    return LeadActivity.objects.create(**champs)


def journal_systeme(**champs) -> LeadActivity:
    """CRXB5 — ligne de chatter écrite par un chemin SYSTÈME : ``user`` est
    TOUJOURS ``None`` (invariant machine-vérifié : passer un utilisateur ici
    lève, et les modules système n'appellent que cette porte — garde
    ``tests_alea_garde_chatter_complet.py``)."""
    if 'user' in champs:
        raise TypeError("journal_systeme : un chemin système n'a pas "
                        "d'utilisateur (user est toujours None)")
    return creer_activite(user=None, **champs)


def log_creation(lead: Lead, user, *, origine: str = ''):
    """Ligne « création » du chatter.

    MRY0 — quand la création vient d'un SYSTÈME (``user is None``), le corps
    nomme l'origine (« Lead créé via Meta Lead Ads (webhook) ») au lieu de
    « Lead créé par ? », qui ne disait rien à Meryem et masquait précisément
    l'information dont l'incident AZIZ du 03/09/2026 avait besoin : par quel
    chemin ce lead est-il entré ? Sans ``origine`` explicite, le comportement
    historique est strictement inchangé."""
    if user is None and origine:
        corps = f'Lead créé via {origine}'
    else:
        corps = f"Lead créé par {nom_affiche(user) or '?'}"
    LeadActivity.objects.create(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.CREATION,
        body=corps,
    )


def libelle_du_champ(field, lead=None):
    """Le nom d'un champ tel que la fiche l'affiche, ou ``None`` s'il n'est pas
    suivi. L5F-198 (fondateur, 27/12/2026) : ``facture_hiver`` suit la case
    « L'été est différent de l'hiver ? » (``lead.ete_differente``,
    ``SectionEnergie.jsx``) ; sans ``lead``, la case est lue non cochée."""
    if field == 'facture_hiver' and getattr(lead, 'ete_differente', False):
        return 'Facture Hiver (MAD/mois)'
    return TRACKED_FIELDS.get(field)


def log_changes(old: Lead, new: Lead, user):
    """Compare tracked fields between the pre-save and post-save instances.

    AVIS34 — un champ que l'écriture a DÉJÀ journalisé par sa propre porte
    (``new._champs_deja_journalises``, posé par
    ``visites_rdv.rediriger_date_visite``) n'a pas de seconde ligne."""
    deja = new.__dict__.pop('_champs_deja_journalises', None) or ()
    for field in TRACKED_FIELDS:
        if field in deja:
            continue
        old_val = getattr(old, field)
        new_val = getattr(new, field)
        if old_val == new_val:
            continue
        LeadActivity.objects.create(
            company=new.company, lead=new, user=user,
            kind=LeadActivity.Kind.MODIFICATION,
            field=field, field_label=libelle_du_champ(field, new),
            old_value=_display(old, field, old_val),
            new_value=_display(new, field, new_val),
        )


def log_note(lead: Lead, user, body: str) -> LeadActivity:
    return LeadActivity.objects.create(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.NOTE, body=body,
    )


def log_discussion_ouverte(lead: Lead, user, modele, *, champ) -> LeadActivity:
    """L5F-069 — un message préparé vient d'OUVRIR WhatsApp : la ligne nomme le
    modèle et dit « ouverte », jamais « envoyé » (ouvrir ne prouve pas l'envoi). ``champ`` est
    ``cadence_reperes.CHAMP_WHATSAPP_OUVERT``, passé par l'appelant : ce module
    reste sous les modèles et n'importe pas le suivi."""
    return creer_activite(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.WHATSAPP, field=champ,
        body=(f'Discussion ouverte — message préparé « {modele.nom} » '
              f'({modele.get_langue_display()}).'))


def log_bulk_change(lead: Lead, user, field: str, old_val, new_val) -> LeadActivity:
    """Une entrée de modification issue d'une action EN MASSE (édition groupée).

    Identique à une modification normale (champ, ancienne → nouvelle valeur),
    mais marquée `bulk=True` pour que l'Historique affiche le badge « en masse ».
    Valeurs déjà affichables — ou brutes, alors mises en forme comme ailleurs.
    """
    label = libelle_du_champ(field, lead) or field
    return LeadActivity.objects.create(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.MODIFICATION,
        field=field, field_label=label,
        old_value=_display(lead, field, old_val),
        new_value=_display(lead, field, new_val),
        bulk=True,
    )


def log_bulk_note(lead: Lead, user, body: str) -> LeadActivity:
    """Note libre issue d'une action en masse (archivage groupé, etc.)."""
    return LeadActivity.objects.create(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.NOTE, body=body, bulk=True,
    )


def log_archive(lead: Lead, user) -> LeadActivity:
    """Trace l'archivage dans le chatter (geste réversible)."""
    return LeadActivity.objects.create(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.NOTE,
        body=f"Lead archivé par {nom_affiche(user) or '?'}",
    )


def log_restore(lead: Lead, user) -> LeadActivity:
    """Trace la restauration dans le chatter."""
    return LeadActivity.objects.create(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.NOTE,
        body=f"Lead restauré par {nom_affiche(user) or '?'}",
    )


def log_client_langue_document_change(
        client: Client, user, *, old_value, new_value) -> list:
    """NTI18N49 — trace un changement de ``Client.langue_document`` dans le
    chatter, pour que l'équipe commerciale comprenne pourquoi un document est
    parti dans une langue donnée.

    ``LeadActivity`` exige un ``lead`` (FK non nullable) : on journalise donc
    UNE entrée par lead RATTACHÉ à ce client (``Lead.client``, related_name
    ``leads`` — un client peut avoir plusieurs leads historiques). Un client
    sans lead rattaché n'a simplement pas de chatter — appel non bloquant,
    silencieux (pas d'exception, pas de LeadActivity orpheline créée).
    """
    if old_value == new_value:
        return []
    labels = dict(Client.LangueDocument.choices)
    old_display = str(labels.get(old_value, old_value or '—'))
    new_display = str(labels.get(new_value, new_value or '—'))
    entries = []
    for lead in client.leads.all():
        entries.append(LeadActivity.objects.create(
            company=lead.company, lead=lead, user=user,
            kind=LeadActivity.Kind.MODIFICATION,
            field='client_langue_document',
            field_label='Langue des documents (client)',
            old_value=old_display,
            new_value=new_display,
        ))
    return entries
