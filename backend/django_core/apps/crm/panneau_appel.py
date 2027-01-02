"""CAD148 — le PANNEAU D'APPEL GUIDÉ : ce que le serveur donne à l'écran d'appel.

Contrat servi : ``apps/crm/contract_samples/panneau_appel.json`` (CAD147).

CE QUE CE MODULE ASSEMBLE, ET POURQUOI IL N'INVENTE RIEN.

* Le SCRIPT vient de ``services.message_pour_etape`` — le rendu de gabarit est
  déjà CANAL-AGNOSTIQUE (il ne teste jamais le canal de la touche), donc un
  panneau d'appel n'a aucune raison d'écrire un second moteur de rendu. On
  retire seulement ``wa_url`` : un appel n'ouvre pas WhatsApp.
* Les QUESTIONS viennent de ``questionnaire.champs_encore_a_obtenir`` : une
  donnée que la fiche porte DÉJÀ n'est jamais reposée à l'oral. Elle n'est pas
  perdue pour autant — elle revient dans ``prefill``, pour que la commerciale
  voie ce qu'on sait sans le redemander.
* Le TEXTE de chaque question est le ``help_text`` du champ, lu à la source
  (« chaque champ EST le script d'appel ») : ce module ne formule aucune
  question, il les transporte.
* Les DRAPEAUX d'équipement viennent de
  ``apps.ventes.courbes_journalieres.composer_equipements`` — LA fonction qui
  décide vraiment ce qui compose une couche. Un équipement déclaré dont la
  grandeur manque est donc « pas compté », et le champ qui manque est NOMMÉ :
  c'est la question suivante à poser, pas une hypothèse à prendre.

ZÉRO CHIFFRE INVENTÉ : ``prefill`` ne contient que des valeurs réellement
portées par la fiche ; aucun défaut forfaitaire n'est jamais servi.
"""
import datetime
import decimal
import logging

from django.db import models

from . import cadence_temps, horaires, questionnaire
from .cadence_reperes import ordre_prochaine_touche
from .models import Lead, RelanceEtape
from .segment_suggere import segment_suggere

logger = logging.getLogger(__name__)

#: CAD148 — `tranche_onee` ne se DEMANDE pas : c'est un texte libre qu'aucun
#: calcul ne lit (la grille tarifaire canonique vit dans `apps/ventes/pricing/`)
#: et qui se DÉRIVE de la facture et de la consommation. La poser à l'oral
#: ferait perdre une des cinq questions que l'appel 1 peut tenir.
# L5 questionnaire (08/12/2026) — ``batterie_souhaitee`` est posée au client par
# écrit ; le panneau d'appel reste tel qu'il était (le champ n'a pas de texte
# de question orale).
CHAMPS_JAMAIS_DEMANDES = ('tranche_onee', 'batterie_souhaitee')

#: CAD149 + décision fondateur du 21/09/2026 (Q21) — les questions qui ne se
#: posent QU'À L'ORAL : elles restent hors du questionnaire envoyé au client
#: (donc hors de ``CHAMPS_PAR_SECTION``), mais ce sont justement des questions
#: de CET appel. Sans cette liste, le panneau ne les proposerait jamais.
#: CAD154 ajoute le frein et le déclencheur : même vocabulaire que la
#: qualification de visite, et mêmes questions de découverte. `budget_client_mad`
#: reste HORS de cette liste — il ne se pose qu'APRÈS l'envoi du devis
#: (décision fondateur du 21/09/2026), une condition que ce panneau ne sait pas
#: encore lire sans interroger les devis du lead.
CHAMPS_ORAUX = ('decideur', 'devis_concurrents', 'frein_principal',
                'declencheur')

#: CAD148 — les colonnes NOT NULL à défaut non nul : leur valeur de départ ne
#: veut PAS dire « le client a répondu ». ``ete_differente`` vaut ``False`` dès
#: la création du lead (le module questionnaire le dit déjà : « sa colonne est
#: NOT NULL default False, donc elle vaut toujours Oui/Non ») — publier ce
#: ``False`` dans ``prefill`` reviendrait à servir un DÉFAUT pour une réponse,
#: exactement ce que ce panneau s'interdit. Tant qu'elle vaut ``False``, la
#: question reste posable et le pré-remplissage se tait ; à ``True``, c'est une
#: réponse, et elle cesse d'être une question.
CHAMPS_A_DEFAUT_NON_NUL = ('ete_differente',)

#: Mêmes questions, réservées au segment agricole : aucune section du
#: questionnaire client ne les porte, et elles n'ont de sens que pour un lead
#: de pompage. CAD175 — la seconde livraison du panneau y ajoute la pompe
#: elle-même (puissance, HMT, débit voulu : les trois entrées du générateur
#: en mode agricole, colonnes `pompe_*` déjà existantes), en tête. AGR401 —
#: la puissance posée est celle de la pompe ACTUELLE (`pompe_actuelle_cv`,
#: information) : la puissance retenue est une sortie du dimensionnement.
#: AGR407 — les CINQ étapes de l'appel agricole, dans l'ordre, chacune avec
#: les colonnes qui DIMENSIONNENT (contrat AGR1 ``lead_pompage.json``) :
#: (1) énergie actuelle, (2) eau, (3) besoin, (4) heures actuelles +
#: distance, (5) irrigation + électricité. ``pompe_actuelle_cv`` sort de
#: l'appel : elle se relève sur la PLAQUE, en visite. Aucune clé d'économie.
#: CSV17 — ce que le devis automatique EXIGE est posé au téléphone : la HMT
#: (étape « eau », D-AGQ-5) et l'alimentation de la pompe, 220 V / 380 V
#: (étape « irrigation / électricité », colonne ``raccordement``).
ETAPES_AGRICOLES = (
    ('energie_actuelle', ('pompe_alim_actuelle', 'butane_bouteilles_jour',
                          'carburant_litres_mois',
                          'carburant_prix_unitaire_mad',
                          'depense_carburant_mad_mois',
                          'depense_electricite_pompe_mad_mois',
                          'jours_irrigation_semaine')),
    ('eau', ('source_eau', 'niveau_statique_m', 'debit_forage_m3h',
             'pompe_hmt_m')),
    ('besoin', ('besoin_eau_m3j', 'surface_irriguee_ha', 'culture')),
    ('heures_distance', ('pompe_actuelle_debit_m3h', 'pompage_heures_jour',
                         'distance_forage_champ_m')),
    ('irrigation_electricite', ('irrigation_methode', 'mois_irrigation',
                                'electricite_sur_place', 'raccordement')),
)
CHAMPS_ORAUX_AGRICOLE = tuple(
    champ for _etape, champs in ETAPES_AGRICOLES for champ in champs)

#: CSV18 — le débit et les heures décrivent la pompe ACTUELLE : sans pompe
#: (``aucune``) on ne les demande pas ; les jours d'irrigation par semaine ne
#: servent qu'à la dépense butane (AGQ10).
CHAMPS_POMPE_ACTUELLE = ('pompe_actuelle_debit_m3h', 'pompage_heures_jour')
CHAMPS_BUTANE = ('jours_irrigation_semaine',)


def _champs_agricoles_du_lead(lead):
    alim = getattr(lead, 'pompe_alim_actuelle', None)
    return tuple(
        c for c in CHAMPS_ORAUX_AGRICOLE
        if not (c in CHAMPS_POMPE_ACTUELLE and alim == 'aucune')
        and not (c in CHAMPS_BUTANE and alim != 'butane'))


#: CIQ410 (D-CIQ-7) — les CINQ étapes du premier appel pro, dans l'ordre :
#: (1) la facture, (2) le raccordement, (3) l'activité et le rythme, (4) la
#: surface, (5) qui décide. Toutes les colonnes POSSIBLES ; celles qui
#: s'appliquent à CE lead (commercial/industriel, BT/MT) sont choisies par
#: :func:`_champs_pro_du_lead`. La puissance souscrite reste une question
#: PREMIÈRE (CAD175). Aucune clé d'économie.
ETAPES_PRO = (
    ('facture', ('conso_mensuelle_kwh', 'facture_hiver')),
    ('raccordement', ('tension_raccordement', 'contrat_electricite',
                      'option_tarifaire_bt', 'compteur_puissance_kva',
                      'raccordement')),
    ('activite_rythme', ('categorie_commerciale', 'secteur_industriel',
                         'regime_equipes', 'jours_ouverture', 'heure_debut',
                         'heure_fin', 'equipements_hors_horaires',
                         'fermeture_mois', 'reponses_categorie')),
    ('surface', ('type_surface', 'type_toiture', 'surface_toiture_m2')),
    ('decideur', ('decideur',)),
)

#: CIQ410 — la question PRO de chaque colonne, reprise MOT POUR MOT du
#: contrat CIQ1 (``lead_pro.json`` : ``questions_pro`` pour les variantes
#: par segment, ``colonnes_pro[].question`` sinon) — jamais une surcharge du
#: ``help_text`` résidentiel (« la photo du compteur », « votre maison »).
QUESTIONS_PRO = {
    'conso_mensuelle_kwh': {
        'commercial': "« Combien payez-vous d'électricité par mois, à peu "
                      "près ? Ou combien de kWh, si vous l'avez sous les "
                      "yeux ? »",
        'industriel': '« Combien de kWh consommez-vous par mois ? Ils sont '
                      'sur votre facture, avec les heures de pointe, pleines '
                      'et creuses. »'},
    'tension_raccordement': {
        'commercial': '« Votre site est-il raccordé en basse tension, avec '
                      'un compteur ordinaire, ou en moyenne tension, avec un '
                      'poste de transformation ? »',
        'industriel': '« Votre site a-t-il son propre poste de '
                      'transformation, en moyenne tension ? »'},
    'compteur_puissance_kva': '« Quelle est votre puissance souscrite, en '
                              'kVA ? Elle est écrite sur votre facture ou '
                              'votre contrat. »',
    'decideur': {
        'commercial': '« Qui prendra la décision pour ce projet ? »',
        'industriel': "« Qui décide d'un tel investissement chez vous : la "
                      'direction, un comité, le groupe ? »'},
    # CSV3 — mot pour mot le contrat CIQ1 (``lead_pro.json``, CIQ666) : le
    # contrat se lit sur la facture ; le bi-horaire n'existe qu'en force
    # motrice.
    'contrat_electricite': "« Quel est votre contrat d'électricité : basse "
                           'tension patenté, force motrice, domestique, ou '
                           'moyenne tension ? Il est écrit sur votre '
                           'facture. »',
    'option_tarifaire_bt': '« Êtes-vous en option normale ou en option '
                           'bi-horaire ? »',
    'raccordement': '« Votre compteur est-il monophasé ou triphasé ? »',
    'categorie_commerciale': '« Quelle est votre activité : hôtel, '
                             'restaurant ou café, commerce, bureaux, santé, '
                             'école, hammam, boulangerie, froid, ou autre '
                             'chose ? »',
    'reponses_categorie': '« Quelques questions propres à votre activité. »',
    'secteur_industriel': '« Que fabriquez-vous ou que transformez-vous sur '
                          'ce site ? »',
    'regime_equipes': '« Travaillez-vous en une équipe de jour, en deux '
                      'équipes, en trois équipes, ou en continu ? »',
    'jours_ouverture': '« Quels jours de la semaine êtes-vous ouverts ou en '
                       'production ? »',
    'heure_debut': '« À quelle heure commence votre journée de travail ? »',
    'heure_fin': '« Et à quelle heure se termine-t-elle ? »',
    # CSV12 — le talon : ce qui tourne quand le site est fermé. Réponse client
    # aucun / un peu / beaucoup (talon déclaré du moteur C&I, 5 / 20 / 50 %).
    'equipements_hors_horaires': '« La nuit ou quand vous êtes fermé, des '
                                 'appareils continuent-ils de tourner — '
                                 'frigos, chambre froide, serveurs : aucun, '
                                 'un peu ou beaucoup ? »',
    'fermeture_mois': "« Fermez-vous certains mois de l'année, pour des "
                      'congés ou une saison creuse ? Lesquels ? »',
    'type_surface': '« Où pourrait-on poser les panneaux : sur la toiture, '
                    'sur une ombrière de parking, ou sur un terrain ? »',
    'type_toiture': '« Comment est faite votre toiture : terrasse béton, '
                    'tôle, tuiles, bac acier, fibrociment ? »',
    'surface_toiture_m2': '« Quelle surface est disponible pour les '
                          'panneaux, à peu près, en mètres carrés ? »',
}
# Même question pour la facture en dirhams : « en dirhams ou en kWh ».
QUESTIONS_PRO['facture_hiver'] = QUESTIONS_PRO['conso_mensuelle_kwh']

#: CIQ427 — les questions de l'étape 5 « qui décide » quand la fiche n'a qu'un
#: FIXE (même étape, même question : aucune sixième étape) et celle du mode de
#: financement, posée au RAPPEL seulement. Textes ✎ dans le référentiel des
#: messages de ``docs/crm/`` (à valider par le fondateur). La question
#: de financement ne dit jamais « crédit-bail » (D-CIQ-15) et ne promet aucun
#: accord (Q22).
QUESTION_MOBILE_DIRECT = ('« Sur quel mobile ou WhatsApp puis-je vous '
                          'joindre directement ? »')
QUESTION_CONTACT_SECONDAIRE = '« Qui décide avec vous, et à quel numéro ? »'
QUESTION_FINANCEMENT = ('« Vous pensez régler comment : comptant, par un '
                        "crédit, ou ce n'est pas encore décidé ? »")
QUESTIONS_PRO['whatsapp'] = QUESTION_MOBILE_DIRECT
QUESTIONS_PRO['contact_secondaire_nom'] = QUESTION_CONTACT_SECONDAIRE
QUESTIONS_PRO['contact_secondaire_telephone'] = QUESTION_CONTACT_SECONDAIRE
QUESTIONS_PRO['financing_intent'] = QUESTION_FINANCEMENT

#: CIQ427 — choix de financement SERVIS : la valeur interne ``credit_bail``
#: (D-CIQ-15, jamais imprimée avant l'avis juridique) n'est jamais proposée.
FINANCEMENT_CHOIX_SERVIS = ('cash', 'credit', 'indecis')

#: CIQ427 — qui décide → colonnes de complément (même étape).
DECIDEUR_MOBILE_DIRECT = ('', 'seul')
DECIDEUR_CONTACT_SECONDAIRE = ('associe_direction', 'proprietaire_tiers')

#: CIQ410 — préfixe commun des questions orales (même forme que les
#: ``help_text`` du modèle).
PREFIXE_QUESTION = "Question à l'appel : "

#: CSV4 — la phase se pose à tout site pro (industriel et MT compris) avec DEUX
#: choix seulement : « je ne sais pas » (``inconnu``) et « aucun » (site isolé)
#: ne sont pas des réponses pour le moteur, ils ne ferment jamais la question.
#: CSV17 — même vocabulaire pour l'alimentation de la pompe agricole.
PHASES_SERVIES = ('monophase', 'triphase')

#: CSV18 — la question du débit de la pompe actuelle (m³/h), dite à l'oreille.
QUESTION_DEBIT_POMPE_ACTUELLE = ('« Combien de m³ par heure sort votre pompe '
                                 'actuelle, à peu près ? »')

#: CSV17 — agricole : la phase est celle de la POMPE (220 V ou 380 V), pas du
#: compteur de la maison.
QUESTION_ALIMENTATION_POMPE = ('« Votre pompe est-elle en 220 V (monophasé) '
                               'ou en 380 V (triphasé) ? »')

#: CSV4 — un site déclaré en moyenne tension est alimenté en triphasé : la
#: question se réduit à un clic (un seul choix), sans demander ce que le client
#: ne sait pas dire.
QUESTION_PHASE_MT = ('« Site en moyenne tension : alimentation triphasée, je '
                     'le note. »')

#: CSV16 — l'été, dit à voix haute (la fiche affiche « L'été est différent de
#: l'hiver ? », qui ne se lit pas au client). Résidentiel seulement : les
#: segments pro et agricole ne posent pas cette question.
QUESTIONS_ETE = {
    'ete_differente': "« L'été, votre facture d'électricité change-t-elle "
                      "beaucoup par rapport à l'hiver ? »",
    'facture_ete': '« Combien payez-vous en été, à peu près ? »',
}

#: CSV5 — la ville du site : posée seulement quand la fiche n'a NI ville NI
#: coordonnées GPS (le devis refuse sans l'une des deux), jamais en tête
#: d'appel — elle accompagne l'étape « type de bien / toit » (résidentiel),
#: « surface » (pro) ou « eau » (agricole). Un lead résidentiel parle de sa
#: maison, les autres du site.
QUESTION_VILLE_MAISON = '« Dans quelle ville se trouve votre maison ? »'
QUESTION_VILLE_SITE = '« Dans quelle ville se trouve le site ? »'

#: CIQ410 — choix PRO de « qui décide » : vocabulaire inchangé, seule la
#: présentation est filtrée (« avec le conjoint / la famille » n'a pas de
#: sens pour une entreprise).
DECIDEUR_PRO = ('seul', 'associe_direction', 'proprietaire_tiers')

#: CSV3 — contrat d'électricité : « moyenne tension » n'est pas un choix pour
#: un site déclaré en basse tension (même présentation filtrée que
#: ``DECIDEUR_PRO`` ; le vocabulaire du modèle est inchangé).
CONTRAT_MT = 'mt_general'

#: CIQ410 — au plus TROIS questions propres à l'activité, prises dans
#: l'ordre de ``Lead.REPONSES_CATEGORIE_CLES``. Libellés : questions ajoutées
#: du contrat CIQ1 (``questions_ajoutees``), sinon les libellés du
#: générateur (``COMMERCIAL_CATEGORY_QUESTIONS``, frontend ventes/solar.js).
MAX_REPONSES_CATEGORIE = 3
LIBELLES_REPONSES_CATEGORIE = {
    'chambres': 'Nombre de chambres',
    'occupation_pct': "« Quel est votre taux d'occupation moyen sur "
                      "l'année, à peu près ? »",
    'piscine': 'Piscine chauffée',
    'heures_piscine': "« La piscine fonctionne combien d'heures par jour ? »",
    'blanchisserie': '« Lavez-vous le linge sur place ? »',
    'reception_24h': '« La réception est-elle ouverte 24 heures sur 24 ? »',
    'chambres_froides': 'Chambres froides',
    'horaires': 'Horaires',
    # CSV13 — les heures et dates que le moteur C&I lit pour la courbe.
    'heures': '« De quelle heure à quelle heure êtes-vous ouverts, à peu '
              "près ? »",
    'heures_cuisson': '« De quelle heure à quelle heure le four électrique '
                      'tourne-t-il la nuit ? »',
    'heures_garde': '« De quelle heure à quelle heure dure la garde de '
                    'nuit ? »',
    'fermeture_du': "« À quelle date commence la fermeture d'été ? »",
    'fermeture_au': '« Et à quelle date se termine-t-elle ? »',
    'cuisson': 'Cuisson',
    'ouvert_journee_ramadan': '« Pendant le Ramadan, êtes-vous ouverts en '
                              'journée ? »',
    'surface_vente_m2': 'Surface de vente (m²)',
    'effectif': 'Effectif',
    'clim': 'Climatisation centralisée',
    'lits': 'Nombre de lits',
    'garde_nuit': 'Garde de nuit',
    'internat': 'Internat',
    'fermeture_estivale': 'Fermeture estivale',
    'surface_m2': 'Surface (m²)',
    'chauffe': 'Chauffe eau',
    'four': 'Four',
    'cuisson_nocturne': 'Cuisson nocturne',
    'temperature_consigne': 'Température de consigne (°C)',
    'volume_m3': 'Volume froid (m³)',
    'saisonnalite_recolte': 'Pic saisonnier (récolte)',
}

#: (clé de couche, libellé, booléen déclaratif du lead, grandeurs qui rendent
#: la couche composable). La clé de couche est celle que
#: ``composer_equipements`` renvoie : c'est elle qui tranche « compté ou non »,
#: pas cette table.
EQUIPEMENTS = (
    ('piscine', 'Piscine', 'equip_piscine',
     ('equip_piscine_pompe_kw',)),
    ('clim', 'Climatisation', 'equip_clim',
     ('equip_clim_kw', 'equip_clim_pieces')),
    ('ve', 'Véhicule électrique', 'equip_voiture_electrique',
     ('equip_ve_km_semaine',)),
    ('chauffe_eau', 'Chauffe-eau électrique', 'equip_chauffe_eau_electrique',
     ('equip_chauffe_eau_kw', 'equip_chauffe_eau_creneau')),
)


def _json(valeur):
    """Valeur du lead rendue JSON-safe, SANS jamais rien inventer."""
    if isinstance(valeur, decimal.Decimal):
        return float(valeur)
    if isinstance(valeur, (datetime.date, datetime.datetime)):
        return valeur.isoformat()
    if isinstance(valeur, str) and not valeur.strip():
        return None
    return valeur


def _vide(valeur) -> bool:
    """``None`` ou chaîne blanche. ``False`` et ``0`` sont des RÉPONSES."""
    if valeur is None:
        return True
    return isinstance(valeur, str) and not valeur.strip()


def _reponse_connue(lead, champ) -> bool:
    """La fiche porte-t-elle une VRAIE réponse pour ce champ ?

    ``False`` et ``0`` sont des réponses — sauf sur les colonnes de
    ``CHAMPS_A_DEFAUT_NON_NUL``, où le ``False`` de départ n'est que le défaut
    de la colonne (voir son commentaire)."""
    valeur = getattr(lead, champ, None)
    if _vide(valeur):
        return False
    if champ in CHAMPS_A_DEFAUT_NON_NUL and valeur is False:
        return False
    return True


#: CAD152 — un booléen EST un vocabulaire fermé (Oui/Non) : il est servi
#: comme tel, pour que l'écran d'appel rende deux boutons au lieu d'un champ
#: libre où « oui » serait refusé par le serveur. L'ordre (Oui d'abord) est
#: celui dans lequel la question se pose.
CHOIX_BOOLEEN = (
    {'valeur': True, 'libelle': 'Oui'},
    {'valeur': False, 'libelle': 'Non'},
)


#: AGR407 — les 12 mois, vocabulaire FERMÉ d'une liste d'entiers 1-12.
CHOIX_MOIS = tuple(
    {'valeur': numero, 'libelle': libelle} for numero, libelle in enumerate(
        ('Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet',
         'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'), start=1))

#: AGR407 / CIQ410 — colonnes JSON « liste d'entiers » servies en
#: ``choix_multiple`` (l'écran rend des boutons à cocher, jamais un champ
#: libre) : la clé est la colonne, la valeur son vocabulaire fermé.
#: CIQ410 — les 7 jours, 1 = lundi … 7 = dimanche (contrat CIQ1).
CHOIX_JOURS = tuple(
    {'valeur': numero, 'libelle': libelle} for numero, libelle in enumerate(
        ('Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi',
         'Dimanche'), start=1))

CHOIX_MULTIPLES = {
    'mois_irrigation': CHOIX_MOIS,
    'jours_ouverture': CHOIX_JOURS,
    'fermeture_mois': CHOIX_MOIS,
}


def _choix(champ):
    """``[{valeur, libelle}]`` d'un champ à vocabulaire fermé, sinon ``None``.

    Un booléen est un vocabulaire fermé (Oui/Non, :data:`CHOIX_BOOLEEN`) ;
    une liste d'entiers de :data:`CHOIX_MULTIPLES` aussi."""
    if champ in CHOIX_MULTIPLES:
        return [dict(choix) for choix in CHOIX_MULTIPLES[champ]]
    meta = Lead._meta.get_field(champ)
    if isinstance(meta, models.BooleanField):
        return [dict(choix) for choix in CHOIX_BOOLEEN]
    brut = meta.choices
    if not brut:
        return None
    return [{'valeur': valeur, 'libelle': str(libelle)}
            for valeur, libelle in brut]


def _nature(champ):
    """CAD152 — la NATURE de la saisie : ``choix`` (vocabulaire fermé, dont
    Oui/Non), ``nombre`` (l'écran normalise la virgule décimale avant
    d'écrire) ou ``texte``. Lue sur le champ lui-même, jamais devinée.
    AGR407 — ``choix_multiple`` pour une liste d'entiers à vocabulaire
    fermé (:data:`CHOIX_MULTIPLES`)."""
    if champ in CHOIX_MULTIPLES:
        return 'choix_multiple'
    meta = Lead._meta.get_field(champ)
    if isinstance(meta, models.BooleanField) or meta.choices:
        return 'choix'
    if isinstance(meta, (models.DecimalField, models.IntegerField,
                         models.FloatField)):
        return 'nombre'
    return 'texte'


def _segment_pro(lead):
    """``'commercial'`` / ``'industriel'`` pour un lead pro, sinon ``None``."""
    segment = getattr(lead, 'type_installation', None) or ''
    if segment in (Lead.TypeInstallation.INDUSTRIEL,
                   Lead.TypeInstallation.COMMERCIAL):
        return str(segment)
    return None


#: CSV13 — les clés d'heures et de dates que le moteur C&I lit pour la courbe
#: (``moteur_ci/categories.py``). Elles ne se posent que SI la réponse qui les
#: rend utiles est donnée, passent AVANT les autres questions de l'activité
#: (celles qui changent la courbe d'abord) et ne comptent pas dans la fenêtre
#: de base des trois premières clés.
CLES_COURBE = ('heures', 'heures_cuisson', 'heures_garde', 'fermeture_du',
               'fermeture_au')


def _cle_courbe_utile(cle, reponses):
    """CSV13 — la réponse qui rend cette clé de courbe utile est-elle donnée ?

    Mêmes conditions que ``elements_horaire`` : un restaurant dont les
    horaires sont déclarés, une cuisson de nuit au four ÉLECTRIQUE (au gaz, le
    moteur n'ajoute aucune plage), une garde de nuit, une fermeture d'été."""
    if cle == 'heures':
        return bool(reponses.get('horaires'))
    if cle == 'heures_cuisson':
        return (_oui(reponses.get('cuisson_nocturne'))
                and reponses.get('four') == 'electrique')
    if cle == 'heures_garde':
        return _oui(reponses.get('garde_nuit'))
    return _oui(reponses.get('fermeture_estivale'))


def _oui(valeur):
    """Même lecture d'un « oui » que le moteur (``moteur_ci.categories._vrai``) :
    un lead du tunnel peut porter ``'oui'`` ou ``1`` au lieu de ``True``."""
    return valeur is True or valeur in ('oui', 'true', 'True', 1)


def _cles_categorie_a_poser(lead):
    """CIQ410 — les (au plus 3) clés propres à l'activité encore sans
    réponse ; ``()`` tant que la catégorie n'est pas connue. CSV13 — les clés
    de courbe utiles passent en tête (:data:`CLES_COURBE`)."""
    categorie = getattr(lead, 'categorie_commerciale', None) or ''
    cles = Lead.REPONSES_CATEGORIE_CLES.get(categorie, ())
    reponses = getattr(lead, 'reponses_categorie', None)
    reponses = reponses if isinstance(reponses, dict) else {}
    courbe = [c for c in cles if c in CLES_COURBE
              and reponses.get(c) is None and _cle_courbe_utile(c, reponses)]
    base = [c for c in cles if c not in CLES_COURBE]
    base = [c for c in base[:MAX_REPONSES_CATEGORIE]
            if reponses.get(c) is None]
    return tuple((courbe + base)[:MAX_REPONSES_CATEGORIE])


#: A4-04 — colonnes dont le ``help_text``, après la question, est une note de
#: développeur : le panneau ne sert que la question (le modèle ne change pas,
#: donc aucune migration).
SANS_NOTE_TECHNIQUE = frozenset({
    'occupation_jour', 'type_bien', 'equip_ve_km_semaine', 'equip_clim_pieces',
    'equip_chauffe_eau_electrique', 'equip_chauffe_eau_creneau',
    'equip_ve_creneau', 'equip_clim_creneau', 'equip_piscine_creneau',
    'nb_personnes_foyer', 'chauffage_electrique_hiver',
})


def _question_pro(lead, champ, segment):
    """CIQ410 — la question PRO d'une colonne (``QUESTIONS_PRO``)."""
    texte = QUESTIONS_PRO[champ]
    if isinstance(texte, dict):
        texte = texte[segment]
    return PREFIXE_QUESTION + texte


def _question(lead, champ, section):
    meta = Lead._meta.get_field(champ)
    choix = _choix(champ)
    nature = _nature(champ)
    # « Chaque champ EST le script d'appel » : le texte vient d'ici et de
    # nulle part ailleurs. Une formulation à améliorer se corrige dans le
    # `help_text` du modèle, jamais dans ce module. CIQ410 — un lead PRO lit
    # la question pro du contrat CIQ1, jamais la consigne résidentielle.
    from .activity import libelle_du_champ
    question = str(meta.help_text or '')
    if champ in SANS_NOTE_TECHNIQUE:
        question = question[:question.find('»') + 1]
    segment = _segment_pro(lead)
    if champ in QUESTIONS_ETE and not segment:
        question = PREFIXE_QUESTION + QUESTIONS_ETE[champ]
    if champ == 'ville':
        site = segment or questionnaire.est_agricole(lead)
        question = PREFIXE_QUESTION + (
            QUESTION_VILLE_SITE if site else QUESTION_VILLE_MAISON)
    if champ == 'pompe_actuelle_debit_m3h':
        question = PREFIXE_QUESTION + QUESTION_DEBIT_POMPE_ACTUELLE
    if champ == 'raccordement' and questionnaire.est_agricole(lead):
        # CSV17 — l'alimentation de la pompe : deux choix, jamais « je ne sais
        # pas » (qui ne répond pas) ni « aucun ».
        question = PREFIXE_QUESTION + QUESTION_ALIMENTATION_POMPE
        choix = [c for c in choix if c['valeur'] in PHASES_SERVIES]
    if segment and champ in QUESTIONS_PRO:
        question = _question_pro(lead, champ, segment)
        if champ == 'decideur' and choix:
            choix = [c for c in choix if c['valeur'] in DECIDEUR_PRO]
        if champ == 'raccordement' and choix:
            from . import devis_auto
            choix = [c for c in choix if c['valeur'] in PHASES_SERVIES]
            if devis_auto._tension_declaree(lead) == 'mt':
                question = PREFIXE_QUESTION + QUESTION_PHASE_MT
                choix = [c for c in choix if c['valeur'] == 'triphase']
        if champ == 'contrat_electricite' and choix:
            # Tension DÉCLARÉE (jamais la case pré-cochée du site) : un client
            # venu du site avec « BT » par défaut peut être en MT.
            from . import devis_auto
            if devis_auto._tension_declaree(lead) == 'bt':
                choix = [c for c in choix if c['valeur'] != CONTRAT_MT]
        if champ == 'financing_intent' and choix:
            choix = [c for c in choix
                     if c['valeur'] in FINANCEMENT_CHOIX_SERVIS]
        if champ == 'reponses_categorie':
            nature = 'objet'
    servie = {
        'champ': champ,
        'section': section,
        # L5F-198 — les factures portent le nom affiché par la fiche.
        'libelle': (libelle_du_champ(champ, lead)
                    if champ in ('facture_hiver', 'facture_ete')
                    else str(meta.verbose_name)),
        'question': question,
        'choix': choix,
        'nature': nature,
    }
    if nature == 'objet':
        # CSV1 — un objet JSON ne se tape pas dans un champ : l'écran rend UNE
        # entrée par clé encore sans réponse et réécrit l'objet fusionné.
        # Seules les clés fermées de la catégorie (``REPONSES_CATEGORIE_CLES``,
        # les seules que le sérialiseur accepte) sont servies.
        servie['sous_questions'] = [
            {'cle': cle, 'libelle': LIBELLES_REPONSES_CATEGORIE.get(cle, cle)}
            for cle in _cles_categorie_a_poser(lead)]
    return servie


def _colonnes_facture(lead, segment):
    """CSV2 — les DEUX colonnes de l'étape facture, la principale d'abord.

    La principale est celle que le client connaît : les kWh pour un
    industriel, un site MT ou un contrat qui n'est pas BT (une facture en
    dirhams n'y compte pas), les dirhams sinon. L'autre est servie à côté, pour
    que « 6 000 kWh » ne soit jamais tapé dans le champ des dirhams."""
    contrat = getattr(lead, 'contrat_electricite', None) or ''
    tension = getattr(lead, 'tension_raccordement', None) or ''
    kwh_d_abord = (segment == 'industriel' or tension == 'mt'
                   or (bool(contrat) and not contrat.startswith('bt_')))
    return (('conso_mensuelle_kwh', 'facture_hiver') if kwh_d_abord
            else ('facture_hiver', 'conso_mensuelle_kwh'))


def _facture_repondue(lead):
    """CSV2 — l'étape facture est fermée quand la consommation COMPTE pour le
    moteur : la règle de ``devis_auto`` elle-même (``GROUPE_CONSO_PRO`` : kWh,
    relevé ou kWh du diagnostic présents, ou une facture en dirhams que la
    tension ET le contrat BT déclaré laissent compter), jamais une copie."""
    from . import devis_auto
    return any(devis_auto._rempli(lead, colonne)
               for colonne in devis_auto.GROUPE_CONSO_PRO)


def _champs_pro_du_lead(lead, segment):
    """CIQ410 — les colonnes des cinq étapes qui s'appliquent à CE lead.

    (1) la facture, en kWh ET en dirhams, la colonne principale d'abord (voir
    :func:`_colonnes_facture`) ; (2) tension, contrat (hors MT), option
    bi-horaire (force motrice), puissance souscrite, phase (tout pro) ;
    (3) catégorie + ses questions (commercial) ou secteur + équipes
    (industriel), puis le rythme ; (4) la surface ; (5) qui décide."""
    champs = list(_colonnes_facture(lead, segment))
    champs.append('tension_raccordement')
    # CSV3 — le contrat se lit sur la facture : posé à tout site qui n'est pas
    # déclaré en MT (règle de ``devis_auto.champs_requis``), l'option
    # bi-horaire seulement en force motrice. « Ne sait pas » clôt la question.
    from . import devis_auto
    if devis_auto._tension_declaree(lead) != 'mt':
        champs.append('contrat_electricite')
        if getattr(lead, 'contrat_electricite', None) == 'bt_force_motrice':
            champs.append('option_tarifaire_bt')
    # CSV4 — la phase se pose à TOUT site pro (le moteur l'exige, ADEV89).
    champs += ['compteur_puissance_kva', 'raccordement']
    if segment == 'commercial':
        champs.append('categorie_commerciale')
    else:
        champs += ['secteur_industriel', 'regime_equipes']
    champs += ['jours_ouverture', 'heure_debut', 'heure_fin',
               'equipements_hors_horaires', 'fermeture_mois']
    # CSV1 — les réponses propres à l'activité ferment l'étape : une clé restée
    # vide ne bloque ni les jours ni les heures, qui deviennent la question
    # principale.
    if segment == 'commercial' and _cles_categorie_a_poser(lead):
        champs.append('reponses_categorie')
    champs += ['type_surface', 'type_toiture', 'surface_toiture_m2',
               'decideur']
    # CIQ427 — en COMPLÉMENT de « qui décide » (même étape), puis le mode de
    # financement (servi toujours, l'écran ne le pose qu'au rappel).
    champs += _complements_decideur_pro(lead)
    champs.append('financing_intent')
    return tuple(champs)


def _fixe_seulement(lead):
    """CIQ427 — la cadence ne joint la fiche que par un FIXE : le motif de
    ``cadence_temps.whatsapp_improbable`` est celui du fixe (jamais « aucun
    numéro », jamais un ``whatsapp`` déclaré — CIQ505)."""
    improbable, motif = cadence_temps.whatsapp_improbable(lead)
    return bool(improbable) and motif == cadence_temps.MOTIF_FIXE


def _complements_decideur_pro(lead):
    """CIQ427 — les colonnes servies avec « qui décide » sur une fiche pro
    qui n'a qu'un fixe : ``whatsapp`` si le décideur est vide ou ``seul``,
    ``contact_secondaire_*`` s'il décide avec la direction ou un tiers. Ce
    second contact n'est JAMAIS lu par la cadence (CAD144)."""
    if not _fixe_seulement(lead):
        return ()
    decideur = getattr(lead, 'decideur', None) or ''
    if decideur in DECIDEUR_MOBILE_DIRECT:
        return ('whatsapp',)
    if decideur in DECIDEUR_CONTACT_SECONDAIRE:
        return ('contact_secondaire_nom', 'contact_secondaire_telephone')
    return ()


#: CIQ410 — les colonnes de facture qui se RELISENT dans ``prefill`` (kWh,
#: dirhams, kWh du diagnostic). CSV2 — l'étape n'est fermée que si la
#: consommation compte pour le moteur (:func:`_facture_repondue`).
CHAMPS_FACTURE_PRO = ('conso_mensuelle_kwh', 'facture_hiver', 'bill_kwh')


def _reponse_connue_panneau(lead, champ):
    """``_reponse_connue`` + les deux règles de groupe du pro (CIQ410)."""
    if _segment_pro(lead) and champ in ('conso_mensuelle_kwh',
                                        'facture_hiver'):
        # Une colonne déjà remplie n'est jamais reposée ; l'autre l'est tant
        # que la consommation ne compte pas.
        return _reponse_connue(lead, champ) or _facture_repondue(lead)
    if champ == 'ete_differente':
        # CSV16 — « Non » (False, le défaut de la colonne) n'est pas lisible
        # seul : la question est close par un « Oui », ou par la facture d'été
        # que « Non » écrit (égale à l'hiver : le client a dit « pareil »).
        return (getattr(lead, 'ete_differente', None) is True
                or _reponse_connue(lead, 'facture_ete'))
    if champ == 'reponses_categorie' and _segment_pro(lead):
        return not _cles_categorie_a_poser(lead)
    if champ == 'raccordement' and (_segment_pro(lead)
                                    or questionnaire.est_agricole(lead)):
        # CSV4 — « inconnu » et « aucun » ne répondent pas : reposée (comme
        # une colonne à défaut non nul, ``CHAMPS_A_DEFAUT_NON_NUL``).
        return getattr(lead, 'raccordement', None) in PHASES_SERVIES
    if champ == 'whatsapp' and _segment_pro(lead):
        # CIQ427 — un WhatsApp simple COPIE du téléphone n'est pas une
        # réponse : seule une déclaration distincte (CIQ505) l'est.
        return cadence_temps.whatsapp_declare(lead)
    return _reponse_connue(lead, champ)


def champs_oraux_du_segment(lead):
    """Les questions orales qui s'appliquent à CE lead, dans l'ordre.

    AGR407 — agricole : les cinq étapes d'abord (l'ordre du script), puis
    les questions orales communes. CIQ410 — pro : de même, les cinq étapes
    de D-CIQ-7 d'abord."""
    segment = getattr(lead, 'type_installation', None)
    if segment == Lead.TypeInstallation.AGRICOLE:
        etapes = _champs_agricoles_du_lead(lead)
    elif _segment_pro(lead):
        etapes = _champs_pro_du_lead(lead, _segment_pro(lead))
    else:
        return tuple(CHAMPS_ORAUX)
    return etapes + tuple(c for c in CHAMPS_ORAUX if c not in etapes)


def _sections_du_panneau(lead):
    """Les sections du questionnaire que le panneau lit pour CE lead.

    AGR407 — un lead agricole ne reçoit AUCUNE section résidentielle
    (facture, toit, occupation, équipements : refusées par AGR411) : ses
    questions sont les cinq étapes orales. CIQ410 — un lead pro non plus
    (occupation, foyer, équipements, type_bien n'ont aucun sens pour une
    entreprise). Les autres gardent le périmètre historique, inchangé."""
    if questionnaire.est_agricole(lead) or _segment_pro(lead):
        return ()
    return questionnaire.SECTIONS_HORS_POMPAGE


def questions_a_poser(lead):
    """Les questions encore à poser sur CE lead — jamais une déjà répondue.

    Deux sources, une seule règle : les colonnes des sections du questionnaire
    dont la réponse est encore à obtenir, puis les questions ORALES (celles que
    le questionnaire client ne porte pas). ``tranche_onee`` est retirée : elle
    se dérive, on ne la demande pas.
    """
    sections = _sections_du_panneau(lead)
    carte = questionnaire.champs_encore_a_obtenir(lead, sections)
    questions, vus = [], set()
    for section in sections:
        a_obtenir = set(carte.get(section, ()))
        for champ in questionnaire.CHAMPS_PAR_SECTION.get(section, ()):
            if (champ in CHAMPS_JAMAIS_DEMANDES or champ in vus
                    or champ == 'ville'):
                continue
            # Une colonne à défaut non nul n'apparaît jamais dans
            # `a_obtenir` (sa valeur n'est jamais « vide ») : elle reste une
            # question tant que ce défaut n'a pas été remplacé par un oui.
            a_poser = champ in a_obtenir or (
                champ in CHAMPS_A_DEFAUT_NON_NUL
                and not _reponse_connue_panneau(lead, champ))
            if not a_poser:
                continue
            vus.add(champ)
            questions.append(_question(lead, champ, section))
    for champ in champs_oraux_du_segment(lead):
        if champ in vus or _reponse_connue_panneau(lead, champ):
            continue
        vus.add(champ)
        questions.append(_question(lead, champ, None))
    # CSV5 — la ville, pour tout segment, seulement sans ville NI GPS.
    if (not _reponse_connue(lead, 'ville')
            and not questionnaire._gps_connu(lead)):
        questions.append(_question(
            lead, 'ville', 'contact' if 'contact' in sections else None))
    return questions


def prefill_du_panneau(lead):
    """``{champ: valeur}`` de ce que la fiche porte DÉJÀ, parmi les questions
    du panneau. C'est l'exact complément de :func:`questions_a_poser` : ce qui
    est là ne se redemande pas, mais se RELIT — et rien n'y est inventé.
    """
    candidats = []
    for section in _sections_du_panneau(lead):
        candidats.extend(questionnaire.CHAMPS_PAR_SECTION.get(section, ()))
    candidats.extend(champs_oraux_du_segment(lead))
    candidats.append('ville')
    if _segment_pro(lead):
        # CIQ410 — la facture se relit quelle que soit sa colonne.
        candidats.extend(CHAMPS_FACTURE_PRO)
    out = {}
    for champ in candidats:
        if champ in CHAMPS_JAMAIS_DEMANDES or champ in out:
            continue
        if not _reponse_connue(lead, champ):
            continue
        if (champ in ('whatsapp', 'raccordement')
                and not _reponse_connue_panneau(lead, champ)):
            continue
        out[champ] = _json(getattr(lead, champ, None))
    return out


def _couches_composables(lead):
    """Clés de couches que l'étude sait VRAIMENT composer pour ce lead.

    Lecture cross-app par la façade publique de ``apps.ventes`` — jamais ses
    modèles. Best-effort : une étude illisible ne doit pas priver la
    commerciale de son panneau d'appel."""
    try:
        from apps.ventes.courbes_journalieres import composer_equipements

        from .selectors import equipements_pour_lead
        return set(composer_equipements(equipements_pour_lead(lead)) or {})
    except Exception:  # noqa: BLE001 — le panneau reste servi (D-ENF22-BLE001)
        logger.warning('CAD148: couches d\'équipement illisibles (lead #%s)',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return set()


def drapeaux_equipements(lead):
    """Par équipement : déclaré ? compté dans l'étude ? sinon, quoi manque.

    « Compté » n'est PAS « déclaré » : la clim déclarée sans sa puissance ni
    son nombre de pièces ne compose aucune couche — le chiffre montré au client
    ne la contient pas. Le dire à l'écran, avec le champ manquant NOMMÉ, c'est
    ce qui transforme un silence en question suivante."""
    composables = _couches_composables(lead)
    out = []
    for cle, libelle, booleen, grandeurs in EQUIPEMENTS:
        declare = getattr(lead, booleen, None) is True
        compte = cle in composables
        manquants = []
        if declare and not compte:
            manquants = [champ for champ in grandeurs
                         if _vide(getattr(lead, champ, None))]
        out.append({
            'cle': cle,
            'libelle': libelle,
            'declare': declare,
            'compte_dans_etude': compte,
            'champs_manquants': manquants,
        })
    return out


def _touche_en_cours(lead):
    """La prochaine touche À FAIRE du lead, ou ``None``.

    Même tri que ``services._prochaine_touche_a_faire`` (l'heure d'abord, les
    lignes sans heure en dernier) : le panneau d'appel et la file « Relances du
    jour » ne doivent jamais désigner deux touches différentes."""
    return (lead.relance_etapes
            .filter(statut=RelanceEtape.Statut.A_FAIRE)
            .order_by(*ordre_prochaine_touche())
            .first())


def _touche_servie(etape):
    if etape is None:
        return None
    return {
        'id': etape.pk,
        'rang': etape.ordre,
        'template_cle': etape.template_cle or '',
        'canal': etape.canal,
        'statut': etape.statut,
        'prevue_le': etape.due_date.isoformat() if etape.due_date else None,
        'heure_cible': (etape.due_at.astimezone(horaires.CASABLANCA).strftime('%H:%M')
                        if etape.due_at else None),
    }


def _script_servi(etape, *, request=None, user=None):
    """Le script de la touche, forme `relance_etape_message` SANS `wa_url`."""
    if etape is None:
        return None
    from . import cadence_messages
    rendu = cadence_messages.message_pour_etape(etape, request=request, user=user)
    return {
        'message': rendu.get('message') or '',
        'langue': rendu.get('langue') or 'fr',
        'placeholders_manquants': list(
            rendu.get('placeholders_manquants') or []),
    }


def _hhmm(heure):
    return heure.strftime('%H:%M') if heure is not None else None


def fenetre_du_jour_servie(lead, *, maintenant=None):
    """CAD155 — la fenêtre d'APPEL du jour, telle que le MOTEUR l'appliquera.

    Lue par ``apps.crm.horaires.fenetre_du_jour`` — l'unique autorité des
    touches de cadence (Ramadan SAISI par la société, pause de la prière du
    vendredi, jours ouvrés et fériés) — et jamais recopiée : sinon l'écran
    divergerait du moteur au premier réglage. Pendant le Ramadan, la fenêtre
    est commune à tous les canaux et AUCUN créneau du soir n'existe (décision
    fondateur du 21/09/2026, CAD39) : l'écran n'a donc rien d'autre à
    proposer que ce qui est servi ici.

    ``None`` quand la fenêtre est illisible (best-effort : le panneau reste
    servi, il ne dit simplement rien de l'horaire — jamais un horaire
    supposé). Le jour est celui de Casablanca, pas celui du serveur.
    """
    from django.utils import timezone

    from . import horaires

    try:
        instant = maintenant or timezone.now()
        jour = instant.astimezone(horaires.CASABLANCA).date()
        company = getattr(lead, 'company', None)
        fenetre = horaires.fenetre_du_jour(jour, company, canal='appel')
        ramadan = bool(horaires.est_en_ramadan(jour, company))
    except Exception:  # noqa: BLE001 — l'horaire n'empêche jamais l'appel (D-ENF22-BLE001)
        logger.warning('CAD155: fenêtre d\'appel illisible (lead #%s)',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return None
    if fenetre is None:
        return {'date': jour.isoformat(), 'appelable': False, 'debut': None,
                'fin': None, 'pause': None, 'ramadan': ramadan}
    debut, fin, pause = fenetre
    return {
        'date': jour.isoformat(),
        'appelable': True,
        'debut': _hhmm(debut),
        'fin': _hhmm(fin),
        'pause': ({'debut': _hhmm(pause[0]), 'fin': _hhmm(pause[1])}
                  if pause else None),
        'ramadan': ramadan,
    }


def profil_suppose_servi(lead):
    """CAD172 — le profil de journée de l'étude est-il SUPPOSÉ pour ce lead ?

    LE MÊME drapeau que la proposition (``apps.ventes.courbes_journalieres``
    ``profil_suppose_du_lead`` — même traducteur que le chemin sans devis) :
    vrai tant que ``occupation_jour`` n'a pas de réponse. C'est lui qui fait
    remonter la question EN TÊTE du panneau (décision Q5). Lecture de la
    façade publique d'``apps.ventes``, jamais ses modèles ; best-effort (un
    drapeau illisible vaut ``False`` : on ne crie jamais au loup)."""
    try:
        from apps.ventes.courbes_journalieres import profil_suppose_du_lead
        return bool(profil_suppose_du_lead(lead))
    except Exception:  # noqa: BLE001 — le panneau reste servi (D-ENF22-BLE001)
        logger.warning('CAD172: drapeau de profil illisible (lead #%s)',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return False


LIGNE_PROPOSER_VISITE = 'Proposer la visite technique gratuite'
_DEBUT_DEMANDE_VISITE = 'Le client a demandé une visite'


def visite_client_servie(lead):
    """CADV141 — ``{etat, ligne}`` : l'état de visite du lead (lu par
    ``etat_visite_client``) et la ligne à afficher EN TÊTE du panneau.

    ``demandee`` : « Le client a demandé une visite : créneaux… » (la note de
    l'étape « Planifier la visite »). ``a_demander`` avec un devis ENVOYÉ pas
    encore final : « Proposer la visite technique gratuite ». Sinon ``ligne``
    vaut ``None`` (rien n'est affiché). Illisible ⇒ ``None``, jamais bloquant."""
    try:
        from apps.ventes.selectors import dernier_devis_relancable_du_lead

        from . import cadence_filet
        from .cadence_config import CLE_PLANIFIER
        from .cadence_selectors import etat_visite_client

        etat = etat_visite_client(lead)['etat']
        ligne = None
        if etat == 'demandee':
            etape = cadence_filet._etape_visite_ouverte(lead, CLE_PLANIFIER)
            note = ((etape.note if etape else '') or '').strip().rstrip('.')
            ligne = (note if note.startswith(_DEBUT_DEMANDE_VISITE)
                     else 'Une visite est à planifier avec le client')
        elif etat == 'a_demander':
            devis = dernier_devis_relancable_du_lead(lead)
            final = getattr(devis, 'etude_params', None)
            if devis is not None and not (
                    isinstance(final, dict) and final.get('devis_final') is True):
                ligne = LIGNE_PROPOSER_VISITE
        return {'etat': etat, 'ligne': ligne}
    except Exception:  # noqa: BLE001 — le panneau reste servi (D-ENF22-BLE001)
        logger.warning('CADV141: état de visite illisible (lead #%s)',
                       getattr(lead, 'pk', '?'), exc_info=True)
        return None


def panneau_appel(lead, *, request=None, user=None) -> dict:
    """Le panneau d'appel guidé d'UN lead — lecture seule, aucun effet de bord."""
    etape = _touche_en_cours(lead)
    segment = lead.type_installation or None
    return {
        'lead_id': lead.pk,
        'segment': segment,
        'segment_libelle': (lead.get_type_installation_display()
                            if segment else None),
        # AGR406 — segment SUGGÉRÉ (lecture seule, jamais écrit) : le bandeau
        # « Segment probable : … — à confirmer » de l'écran d'appel.
        'segment_suggere': segment_suggere(lead),
        'touche': _touche_servie(etape),
        'script': _script_servi(etape, request=request, user=user),
        'champs_a_poser': questions_a_poser(lead),
        'prefill': prefill_du_panneau(lead),
        'equipements': ([] if _segment_pro(lead) else drapeaux_equipements(lead)),
        'fenetre_du_jour': fenetre_du_jour_servie(lead),
        'profil_suppose': profil_suppose_servi(lead),
        'visite_client': visite_client_servie(lead),
    }
