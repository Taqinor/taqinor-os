"""Règles de calcul d'un rendu de devis — « nouveaux rendus seulement ».

Décision fondateur (08/10/2026) : les corrections du moteur qui changent des
chiffres imprimés (AMOT8…AMOT60, ADEV28) ne s'appliquent qu'aux NOUVEAUX
rendus. Un devis déjà envoyé à la date de la migration 0138 porte
``regles_calcul = 1`` et continue d'être rendu (PDF, ``/proposal``, page
publique, cartes de tailles) avec les règles d'origine : le client relit
exactement ce qu'il a reçu. Tout autre devis (brouillons, devis créés ensuite,
révisions V2) porte 2.

Niveau 3 (corrections résidentielles du 27/10/2026, D-RES-2710-1 ombrage du
calepinage dans le moteur horaire, D-RES-2710-2 voiture électrique déjà
possédée) : la migration 0142 laisse à 2 tout devis non brouillon (envoyé
après le 08/10) et passe les brouillons et tout devis neuf à 3. Ces
corrections se branchent sur ``regles_au_moins(devis, REGLES_CORRIGEES_2710)``
— jamais sur ``calcul_corrige``, qui reste vrai dès le niveau 2 (les gardes
existantes ne bougent pas).

Pourquoi un drapeau et pas un PDF figé : rien n'est figé aujourd'hui —
``/proposal`` re-rend à chaque appel (``persist=False``) et
``cle_pdf_a_jour`` re-rend dès que l'empreinte du dict de rendu change, ce que
fait mécaniquement toute correction de code. Le drapeau est lu au seul endroit
où le calcul diverge ; c'est le même moteur, jamais un second.
"""
from datetime import datetime
from zoneinfo import ZoneInfo

REGLES_ORIGINE = 1
REGLES_CORRIGEES = 2
REGLES_CORRIGEES_2710 = 3
#: Niveau 4 (D-CI-SENSIB-ENVOYES, fondateur 30/10/2026) : sensibilités C&I du
#: scénario production par le moteur du central (ERR-CI-SENSIBILITE-P90-INVERSEE).
#: La migration 0143 laisse à 3 tout devis non brouillon : il garde son tableau.
REGLES_SENSIBILITES_3010 = 4
#: Niveau 5 (D-CI-SENSIB-ENVOYES, « nouveaux rendus seulement », 30/10/2026) :
#: retour de l'option « avec batterie » d'un devis C&I non accepté
#: (ERR-CEC6-RETOUR-AVEC-BATTERIE-PERDU) et curseur de stockage ancré sur le TTC
#: du devis (ERR-AMOT59-CURSEUR-STOCKAGE-PRIX). Le niveau 4 est en production
#: depuis le matin : un devis envoyé au niveau 4 garde ses chiffres. La
#: migration 0144 laisse à 4 tout devis non brouillon. Porte aussi
#: D-CI-BATTERIE-NON-RENTABLE (fondateur 30/10/2026) : une option C&I « avec
#: batterie » hors de la règle marginale des 10 ans est MONTRÉE (meilleur
#: groupe de modules, ``batterie_rentable: false``, l'offre réseau reste
#: recommandée) au lieu d'être cachée — un devis de niveau ≤ 4 la cache encore.
REGLES_RETOURS_3010B = 5
#: Niveau 6 (D-ENF-ARRONDI-PDF, fondateur 30/10/2026, « nouveaux rendus
#: seulement ») : l'argent AFFICHÉ par le moteur de devis (cartes d'option,
#: totaux multi-villa, prix au kWc, économies, cumul 25 ans des tailles…) est
#: arrondi MOITIÉ VERS LE HAUT (``core.money.quantize_mad``) au lieu de
#: l'arrondi bancaire de ``round()`` — un écart d'une unité, sur les seules
#: valeurs exactement à moitié. La migration 0145 laisse à 5 tout devis non
#: brouillon : il garde l'arrondi qu'il a reçu (``montants.arrondi_affichage``).
REGLES_ARRONDI_3010 = 6
#: Niveau 7 (écarts de la contre-visite AMOT du 31/10/2026, C-AMOT-VER-003/006,
#: « nouveaux rendus seulement ») : le payback du curseur de stockage
#: (AMOT103), de l'échelle batterie (AMOT102) et de la carte « avec » de repli
#: (AMOT107) suit la définition de ``roi_a`` (part stockée 0, rendement du
#: devis, provision d'onduleur réelle). La migration 0146 laisse à 6 tout devis
#: non brouillon : il garde les paybacks qu'il a reçus.
REGLES_ECARTS_3110 = 7
#: Niveau 8 (contre-visite AGNR du 01/11/2026, C-AGNR-VER-007, AGNR54,
#: « nouveaux rendus seulement ») : la consommation de TOUS les lecteurs
#: publics (estimation mois par mois, journée type, couverture batterie,
#: simulateur, repli de ``monthly_consumption``) est résolue par
#: ``etude_horaire.profil_conso_du_devis`` (factures écran, kWh déclaré
#: CAD166, barème société) — la même série que l'étude. La migration 0147
#: laisse à 7 tout devis non brouillon : il garde la page qu'il a reçue.
#: Porte aussi AGNR52 : les % d'échéancier imprimés (puce CGV, marqueur C&I,
#: cases agricoles) sont dérivés des montants servis, branches MAD dès 2 tranches.
REGLES_CONSO_PUBLIQUE_0111 = 8
#: Niveau 9 (contre-visite AMOT du 01/11/2026, C-AMOT-VER-040/030, AMOT116 et
#: AMOT115, « nouveaux rendus seulement ») : un devis C&I dont la consommation
#: est connue ne demande plus « vos 12 dernières factures » mais nomme le
#: manque réel (contrat d'électricité, horaires d'activité) ; en base « deux »,
#: chaque carte d'option imprime l'économie TTC à côté de la HT. La migration
#: 0148 laisse à 8 tout devis non brouillon (drapeau de rendu
#: ``regles_ecarts_0111_historique``) : il garde la phrase et les cartes reçues.
REGLES_ECARTS_0111 = 9
#: Niveau 10 (ADVS5/ADVS6, D-ADVS-3, 02/11/2026, « nouveaux rendus seulement ») :
#: UNE règle range chaque ligne dans ses options (``utils.options.panier_de_ligne`` :
#: variante, rôle stocké, tout accessoire de batterie dans « avec » seulement,
#: mots-clés en repli), pour le PDF, la page et l'argent du noyau. La migration
#: 0149 laisse à 9 tout devis non brouillon : il garde ses deux répartitions
#: d'hier (moteur : rôle seul ; noyau : variante puis mots-clés), écart compris.
REGLES_PANIER_UNIQUE_0211 = 10
#: Niveau 11 (ADVS3, D-ADVS-4, 03/11/2026, « nouveaux rendus seulement ») : un TTC à
#: moins d'1 MAD sous une centaine y remonte au lieu de perdre 100 MAD. La migration
#: 0151 laisse tout devis non brouillon à son niveau : il garde le total reçu.
#: Porte aussi AGNR42-D6 : facture annuelle de la source « étude horaire » = somme exacte
#: arrondie une fois (factures hiver/été décimales : 17 010 et non 17 016).
#: Porte aussi ERR-CADV83-COUVERTURES : la réserve « prix révisable au-delà » sur les
#: couvertures (dessous : ``regles_validite_historique``, la pastille reçue).
REGLES_CENTAINE_0311 = 11
#: AMOT118 (C-AMOT-VER4-010, 04/11/2026) — niveau 12, contrat UNIQUE des correctifs
#: de chiffres de la contre-visite AMOT du 04/11 (AMOT120 provision d'onduleur
#: hors réseau, AMOT121 port batterie off-grid, AMOT122 branche d'échéancier,
#: AMOT123 économie TTC C&I, AMOT126 une-page C&I en ``fmt_dirhams``). La migration
#: 0153 ne passe que les brouillons jamais envoyés de 11 à 12 : un envoyé garde son rendu.
REGLES_ECARTS_0411 = 12
#: Niveau 13 (décision fondateur du 19/11/2026, « cycles publiés, usage réel »,
#: « nouveaux rendus seulement ») : sur le flux 25 ans de l'option C&I « avec
#: batterie », la batterie est remplacée l'année ⌊cycles publiés de la fiche ÷
#: cycles par an de l'étude⌋ + 1 — jamais au-delà de l'horizon, la garantie n'est
#: plus un plafond (``economie_ci_options.annee_remplacement_batterie``). La même
#: année sert le flux, la montée de la banque et le verdict « non rentable ». La
#: migration 0158 ne passe que les brouillons jamais envoyés de 12 à 13 : un devis
#: envoyé garde l'année de remplacement que le client a reçue.
REGLES_CYCLES_BATTERIE_1911 = 13
#: Niveau 14 (D-SENS-1, fondateur 19/11/2026 « Yes, fix it », « nouveaux rendus
#: seulement ») : le tableau des sensibilités C&I imprime le retour de CHAQUE
#: scénario au dixième (``retour_dixieme_ans``, même interpolation que la ligne
#: centrale) et l'option « avec batterie » sert ses propres sensibilités
#: (``domain/sensibilites_option_avec.py`` : dispatch batterie re-simulé pour la
#: production, remplacement au niveau 13 du bilan du scénario). Drapeau de rendu
#: ``regles_sensibilites_historique``. La migration 0159 ne passe que les
#: brouillons jamais envoyés de 13 à 14 : un devis envoyé garde son tableau.
REGLES_SENSIBILITES_1911 = 14
#: Niveau 15 (D-ACAL-36 + D-ACAL-39, fondateur 21/11/2026, DÉCLARÉ, PAS
#: courant) : la production imprimée vient de la pose réelle du calepinage
#: enregistré (plus du standard de la ville) et un toit en pente à panneaux
#: affleurants ne vend que le kit de fixation. Un seul niveau pour toute la
#: vague ACAL ; rendu courant, avec sa migration des seuls brouillons jamais
#: envoyés, par ACAL1001 après le dry-run des écarts (ACAL1000).
#: Porte aussi T4-U1-019 : une économie résidentielle, un arrondi — la facture
#: « avec solaire » (page 1 et exemple de la page 4) = « avant » − l'économie
#: imprimée (``renderer._apres_annuel``, ``etude_restitution._facture_avec_affichee``).
#: Et T4-U2-019 : un profil C&I dont l'heure ou les jours ont été supposés est
#: dit « profil type — estimation », jamais « horaires déclarés »
#: (``quote_engine/ci/synthese._methode_profil``) ; passée aux nouveaux rendus
#: par D-ACAL-102 (voir :data:`COUPURE_PHRASES_PROFIL`).
#: Porte aussi ADEV155 (D-ACAL-108, fondateur 25/11/2026 « Yes, with level 15 ») :
#: la production d'un lead SANS toit tracé vient de la simulation du plan par
#: défaut (même cascade que la pose, ``conception/moteur.plan_par_defaut_ouvert``),
#: allumée le même jour que le reste du niveau 15, jamais avant.
REGLES_POSE_REELLE_2111 = 15
#: Niveau 16 (HT24, fondateur 24/11/2026 « With battery now also picks from HV
#: inverters », DÉCLARÉ, PAS courant — il suit le 15) : l'option C&I « avec
#: batterie » se compose aussi sur un hybride HAUTE tension quand la basse
#: tension n'en compose aucune. Un devis qui le porte l'ouvre ; en attendant
#: qu'il devienne courant (il ne peut pas l'être sans rendre le 15 courant),
#: :func:`hybrides_ht_ouverts` fait ce que la migration d'un niveau courant
#: ferait : ouverte aux brouillons jamais envoyés et aux devis envoyés à partir
#: de :data:`COUPURE_HYBRIDES_HT`, fermée aux devis envoyés avant.
REGLES_HYBRIDES_HT_2411 = 16
#: Jour (inclus) à partir duquel un devis ENVOYÉ a pu recevoir la haute tension
#: (le lendemain de la décision ; rien n'était en ligne avant).
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, peut composer la haute tension ; la date ne reconnaît plus qu'un
#: devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_HYBRIDES_HT = (2026, 11, 25)
#: D-ACAL-102 (fondateur 25/11/2026 « Live now », « nouveaux rendus
#: seulement ») : les deux phrases corrigées du PDF C&I du niveau 15 —
#: T4-U2-019 (horaires SUPPOSÉS dits « profil type — estimation », jamais
#: « horaires déclarés ») et T4-U2-020 (« bases du calcul ci-dessous » dit
#: seulement quand le bloc est rendu) — passent aux nouveaux rendus SANS rendre
#: le niveau 15 courant : :func:`phrases_profil_ouvertes`, ouverte aux
#: brouillons jamais envoyés et aux devis envoyés à partir de ce jour (le
#: lendemain de la décision ; rien n'était en ligne avant), fermée aux devis
#: envoyés avant — ils gardent la phrase reçue. Rien d'autre du niveau 15.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, imprime les deux phrases corrigées ; la date ne reconnaît plus
#: qu'un devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_PHRASES_PROFIL = (2026, 11, 26)
#: D-ACAL-111 à 114 (fondateur 25/11/2026, « nouveaux rendus seulement ») :
#: la ligne sous la facture actuelle recalculée (résidentiel), le titre sans
#: numéro d'un devis à UNE option (résidentiel), le devis FINAL de pompage
#: sans « à vérifier à la visite » — UNE coupure, UN prédicat
#: (:func:`phrases_pdf_2511_ouvertes`), même mécanique que
#: :data:`COUPURE_PHRASES_PROFIL` ; le niveau 15 n'est pas rendu courant.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, prend ces corrections (et l'échéancier d'une seule option d'un devis
#: accepté) ; la date ne reconnaît plus qu'un devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_PDF_2511 = (2026, 11, 26)
#: SCHEL-B4 (lot 6, fondateur 26/11/2026 — le schéma électrique du calepinage
#: remplace le schéma unifilaire du devis) : l'annexe technique PV46 du PDF
#: dessine le schéma électrique pour les NOUVEAUX RENDUS seulement — même
#: mécanique que :data:`COUPURE_PDF_2511`, le niveau 15 n'est pas rendu
#: courant. Le lendemain de la décision (comme D-ACAL-102), À CONFIRMER avec
#: Reda : un devis envoyé avant garde l'annexe qu'il a reçue.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — l'annexe de tout devis,
#: envoyé compris, dessine le schéma électrique ; la date ne reconnaît plus
#: qu'un devis SIGNÉ électroniquement avant l'instant RÉEL du retrait
#: (:func:`instant_retrait_coupures_schema`, fondateur 06/12/2026) et envoyé avant elle.
COUPURE_SCHEMA_ELECTRIQUE = (2026, 11, 27)
#: D-ACAL-139 (orchestrateur 26/11/2026, À CONFIRMER avec Reda) : l'étude
#: électrique du devis (``electrical_service`` → ``core.electrique.concevoir``)
#: câble des chaînes INÉGALES d'une entrée MPPT à l'autre quand la partition
#: égale ne tient pas (35 × 715 Wc sur un hybride 2 entrées à 54 A : 12 + 12 |
#: 11, plus 5 × 7 hors spécification). Calculs NEUFS seulement : même mécanique
#: que :data:`COUPURE_SCHEMA_ELECTRIQUE`, le niveau 15 n'est pas rendu courant ;
#: un devis envoyé avant garde son étude, son annexe et son bordereau.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — toute étude recalculée,
#: devis envoyé compris, peut câbler des chaînes inégales ; la date ne reconnaît
#: plus qu'un devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_CHAINES_INEGALES = (2026, 11, 27)
#: T4-V2-010 (lot 8, 26/11/2026, « rien d'imprimé que la fiche ne prouve ») :
#: la description d'un variateur de pompage n'imprime plus « protection marche
#: à sec » quand sa fiche technique ne publie pas cette protection
#: (``var_protection_marche_a_sec`` différent de vrai) — l'écran du devis dit
#: déjà « la fiche ne dit pas s'il protège la pompe ». Nouveaux rendus
#: seulement, même mécanique que :data:`COUPURE_SCHEMA_ELECTRIQUE` (le niveau
#: 15 n'est pas rendu courant) ; date posée par l'orchestrateur à la PR du lot 8 :
#: le 28/11/2026, comme toutes les coupures du lot 8 — le lot doit être déployé
#: AVANT cette date (à déplacer avant de déployer s'il glisse).
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, prend la description prouvée ; la date ne reconnaît plus qu'un devis
#: SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle (:func:`_ouvert_hors_signature_anterieure`).
COUPURE_PROTECTION_FICHE = (2026, 11, 28)
#: Fondateur 02/12/2026 (« pour tous les futurs devis ») : le schéma électrique
#: du devis (page client /proposition, annexe PV46 du PDF, fiche devis de l'ERP)
#: dessine l'inverseur de source automatique (ATS) dans le coffret côté réseau
#: d'une option AVEC batterie — TAQINOR câble ses onduleurs hybrides par un ATS
#: externe — et nomme le compteur du réseau « Compteur SRM », plus « Compteur
#: ONEE ». Changement de DESSIN seulement (aucune protection, aucun bordereau,
#: aucune empreinte d'étude). Nouveaux rendus seulement, même mécanique que
#: :data:`COUPURE_SCHEMA_ELECTRIQUE` (le niveau 15 n'est pas rendu courant).
#: La coupure est le JOUR de la décision, VOLONTAIREMENT (pas le lendemain) :
#: les deux devis envoyés ce jour-là au client qui l'a soulevée en profitent.
#: Un devis envoyé avant garde le schéma qu'il a reçu. La même porte
#: (:func:`schema_ats_srm_ouvert`) choisit le DESSIN de l'annexe PV46 : schéma en
#: blocs du calepinage pour un devis ouvert, ancien dessin octet pour octet sinon.
#: À DÉPLOYER LE 02/12/2026 : si le déploiement glisse, reporter cette date au
#: jour du déploiement — un devis envoyé entre la coupure et le déploiement
#: changerait de dessin après coup (nouvel ATS, nouveau compteur, schéma en blocs).
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, dessine l'ATS, nomme « Compteur SRM » et reçoit le schéma en blocs ;
#: la date ne reconnaît plus qu'un devis SIGNÉ électroniquement avant l'instant
#: RÉEL du retrait (:func:`instant_retrait_coupures_schema`, fondateur 06/12/2026)
#: et envoyé avant elle.
COUPURE_SCHEMA_ATS_SRM = (2026, 12, 2)
#: Fondateur 03/12/2026 (« change the acompte before visit in the erp
#: quotes ») : le bloc « Prochaines étapes » du devis annonce la VISITE
#: TECHNIQUE, gratuite et sans engagement, AVANT la signature (+ acompte) —
#: le vrai parcours de la société, celui que dit le site. Nouveaux rendus
#: seulement, même mécanique que :data:`COUPURE_SCHEMA_ATS_SRM` (le niveau 15
#: n'est pas rendu courant). La coupure est VOLONTAIREMENT le 02/12/2026, le
#: même jour que :data:`COUPURE_SCHEMA_ATS_SRM` : les devis envoyés ce jour-là
#: au client qui l'a soulevée impriment aussi la visite d'abord. Un devis
#: envoyé avant garde ses étapes. À reporter au jour du déploiement si le
#: déploiement glisse.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, annonce la visite d'abord ; la date ne reconnaît plus qu'un devis
#: SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_VISITE_AVANT_SIGNATURE = (2026, 12, 2)
#: Les marchés dont rien de client ne change avec
#: :data:`COUPURE_VISITE_AVANT_SIGNATURE` (leur charge utile ne reçoit pas le
#: drapeau) : l'agricole, dont le PDF et la page en ligne servent déjà leurs
#: propres étapes, visite du point d'eau en tête (AGQ30). Le commercial et
#: l'industriel le reçoivent : leur PDF annonce déjà la visite d'abord
#: (AMOT92), mais leur page en ligne (``nextSteps``) commençait par la signature.
MARCHES_HORS_VISITE_AVANT_SIGNATURE = ('agricole',)
#: Niveau posé sur un devis neuf (défaut du modèle ``Devis.regles_calcul``).
#: Bascule 15 (fondateur, lot 12) : la pose réelle pour les seuls devis neufs.
REGLES_COURANTES = REGLES_POSE_REELLE_2111


def _ouvert_aux_nouveaux_rendus(devis, niveau, coupure) -> bool:
    """« Nouveaux rendus seulement » sans niveau courant : vrai pour ``None``
    (aperçu), une doublure sans champ, un devis au ``niveau``, un BROUILLON
    jamais envoyé et tout devis envoyé à partir de ``coupure`` ; faux pour un
    devis sorti du brouillon avant (repère : ``date_envoi``, à défaut
    ``date_creation``)."""
    from datetime import date
    if devis is None or regles_au_moins(devis, niveau):
        return True
    envoi = getattr(devis, 'date_envoi', None)
    if envoi is None and getattr(devis, 'statut', None) in (None, '', 'brouillon'):
        return True
    repere = envoi or getattr(devis, 'date_creation', None)
    if repere is None:
        return True
    jour = repere.date() if hasattr(repere, 'date') else repere
    return jour >= date(*coupure)


def instant_ville_ancree():
    """Lot 69 (ville-inconnue) — l'instant RÉEL de mise en service de
    :func:`ville_ancree_ouverte` (``apps.ventes.selectors_deploiement``, clé propre) ;
    ``None`` : pas encore en service. Import local : ce module est importé par les modèles."""
    from apps.ventes.selectors_deploiement import instant_ville_ancree as lire
    return lire()


def instant_option_non_activee():
    """B73-D3 — l'instant RÉEL de mise en service de :func:`option_non_activee_ignoree` (même porte) ;
    ``None`` : pas encore en service."""
    from apps.ventes.selectors_deploiement import instant_option_non_activee as lire
    return lire()


def _ouvert_depuis_la_mise_en_service(devis, lire_instant) -> bool:
    """« Nouveaux rendus seulement », sur l'instant RÉEL que rend ``lire_instant`` : vrai pour ``None``
    (aperçu), une doublure sans champ, un BROUILLON jamais envoyé et un devis envoyé depuis cet instant ;
    faux pour un devis sorti du brouillon avant (repère : ``date_envoi``, à défaut ``date_creation``), ou tant
    que l'instant n'est pas posé."""
    envoi = getattr(devis, 'date_envoi', None)
    if envoi is None and getattr(devis, 'statut', None) in (None, '', 'brouillon'):
        return True
    repere = envoi or getattr(devis, 'date_creation', None)
    if repere is None:
        return True
    instant = lire_instant()
    if instant is None:
        return False
    if getattr(repere, 'tzinfo', None) is None:
        repere = repere.replace(tzinfo=FUSEAU_SIGNATURE)
    return repere >= instant


def option_non_activee_ignoree(devis) -> bool:
    """B73-D3 — « nouveaux rendus seulement » : l'étude ne compte plus la batterie proposée en option NON
    ACTIVÉE (le client ne l'achète pas). Un devis envoyé ou accepté avant la mise en service garde les
    chiffres qu'il a reçus."""
    return _ouvert_depuis_la_mise_en_service(devis, lambda: instant_option_non_activee())


def instant_cartes_sur_les_lignes():
    """PRIX-CARTE — l'instant RÉEL de mise en service de :func:`cartes_sur_les_lignes` (même porte) ;
    ``None`` : pas encore en service."""
    from apps.ventes.selectors_deploiement import instant_cartes_sur_les_lignes as lire
    return lire()


def cartes_sur_les_lignes(devis, config=None) -> bool:
    """PRIX-CARTE (24/12/2026) — « nouveaux rendus seulement » : le prix d'une carte d'offre est celui du
    devis qui la recevrait (:mod:`apps.ventes.domain.plan_taille`). Un devis envoyé, accepté ou signé avant
    la mise en service garde les prix de cartes que le client a reçus — sauf la taille dont le vendeur a
    enregistré la ``config`` depuis : c'est une nouvelle carte."""
    if _ouvert_depuis_la_mise_en_service(devis, lambda: instant_cartes_sur_les_lignes()):
        return True
    from django.utils.dateparse import parse_datetime
    instant = instant_cartes_sur_les_lignes() if config else None
    if instant is None:
        return False
    stockees = getattr(devis, 'offres_tailles_config', None)
    for entree in (stockees.values() if isinstance(stockees, dict) else ()):
        if isinstance(entree, dict) and entree.get('config') == config:
            modifie = parse_datetime(str(entree.get('modifie_le') or ''))
            if modifie is not None and modifie >= instant:
                return True
    return False


def instant_etude_sans_saisie():
    """R104-15 — l'instant RÉEL de mise en service de :func:`drapeau_etude_sans_saisie` (même porte) ;
    ``None`` : pas encore en service."""
    from apps.ventes.selectors_deploiement import instant_etude_sans_saisie as lire
    return lire()


def drapeau_etude_sans_saisie(devis, data) -> dict:
    """R104-15 (23/12/2026) — ``{'etude_saisie_requise': True}`` quand la page « Étude » demandée d'un devis
    résidentiel ne doit sortir que si elle porte une donnée d'étude (production et prix par kWc sont déjà en
    page 1). « Nouveaux rendus seulement » : un devis envoyé ou accepté avant la mise en service garde la
    page qu'il a reçue. Page non demandée ou autre marché : ``{}``."""
    marche = (getattr(devis, 'mode_installation', None) or 'residentiel').strip().lower()
    if marche != 'residentiel' or not data.get('include_etude') or not data.get('etude'):
        return {}
    if not _ouvert_depuis_la_mise_en_service(devis, lambda: instant_etude_sans_saisie()):
        return {}
    return {'etude_saisie_requise': True}


def drapeau_page_accord_d_avant(devis) -> dict:
    """R104-14 — ``{'page_accord_d_avant': True}`` pour un devis ACCEPTÉ ou SIGNÉ avant la mise en service du
    lot (même instant que R104-15, livrés ensemble) : sa page « Bon pour accord » reste celle qu'il avait, ni mise
    à l'échelle ni marge changée. Accepté depuis : le client a lu la page neuve, il la garde (rien ne revient)."""
    if accepte_ou_signe_avant_retrait(devis, lambda: instant_etude_sans_saisie()):
        return {'page_accord_d_avant': True}
    return {}


def ville_ancree_ouverte(devis) -> bool:
    """Lot 69 (ville-inconnue) — « nouveaux rendus seulement » (même portée que
    :func:`_ouvert_aux_nouveaux_rendus`, sur l'instant RÉEL de mise en service, jamais une date
    écrite d'avance) : le productible d'une ville hors table se lit sur son ancre pour ``None``
    (aperçu), une doublure sans champ, un BROUILLON jamais envoyé et un devis envoyé depuis cet
    instant. Un devis sorti du brouillon avant (repère : ``date_envoi``, à défaut
    ``date_creation``), ou tant que l'instant n'est pas posé, garde le chiffre qu'il a imprimé."""
    return _ouvert_depuis_la_mise_en_service(devis, lambda: instant_ville_ancree())


#: Mise en service du retrait des coupures du lot 20 (D-ACAL-194) ; ne concerne QUE les signatures
#: électroniques. Lot 20 fusionné sur main le 05/12/2026 à 23:02 UTC (23:02 à Casablanca aussi, en UTC+0
#: avec la tzdata épinglée : la date ci-dessous tombe 58 min APRÈS la fusion) : date
#: déjà PASSÉE, gardée telle quelle (la remplacer par l'instant du lot 22, plus tardif, rendrait
#: l'ancien rendu aux devis signés entre les deux) ; à recaler seulement sur l'instant enregistré
#: par le serveur pour ce déploiement, s'il diffère.
RETRAIT_COUPURES_LE = datetime(2026, 12, 6, 0, 0, tzinfo=ZoneInfo('Africa/Casablanca'))
#: Le fuseau d'un ``signed_at`` naïf : l'heure de Casablanca.
FUSEAU_SIGNATURE = RETRAIT_COUPURES_LE.tzinfo


def instant_retrait_coupures_schema():
    """Fondateur 06/12/2026 (lot 22, réponse n° 2) — l'instant RÉEL de mise en
    service du retrait des coupures n° 4 (:data:`COUPURE_SCHEMA_ELECTRIQUE`) et
    n° 7 (:data:`COUPURE_SCHEMA_ATS_SRM`), enregistré par l'ERP quand le code du
    retrait commence à servir (``apps.ventes.selectors_deploiement``), jamais
    une date écrite d'avance. ``None`` : pas encore retiré. Import local : ce
    module est importé par les modèles."""
    from apps.ventes.selectors_deploiement import instant_retrait_coupures
    return instant_retrait_coupures()


def _signe_electroniquement_avant_retrait(devis, retrait=RETRAIT_COUPURES_LE) -> bool:
    """Le devis porte-t-il une ``DevisSignature`` (signature électronique, loi
    53-05, ``related_name='signature'``) posée AVANT :data:`RETRAIT_COUPURES_LE` ?
    Faux pour ``None``, une doublure sans champ ou un devis accepté à la main
    (l'accès inverse absent lève une ``RelatedObjectDoesNotExist``, qui est une
    ``AttributeError``) et pour une signature posée à partir du retrait : le
    client a signé le rendu neuf. Une signature sans ``signed_at`` compte comme
    antérieure (prudence : rendu inchangé). Aucune requête de plus : ``signed_at``
    est un champ de la signature déjà chargée. ``retrait`` : l'instant de mise en
    service du retrait de CETTE coupure — un ``datetime`` aware (lot 20 :
    :data:`RETRAIT_COUPURES_LE`) ou une fonction qui le lit
    (:func:`instant_retrait_coupures_schema`), appelée seulement pour une
    signature datée ; elle rend ``None`` tant que le retrait n'est pas en
    service : toute signature compte alors comme antérieure (rendu inchangé)."""
    signature = getattr(devis, 'signature', None)
    if signature is None:
        return False
    signe_le = getattr(signature, 'signed_at', None)
    if signe_le is None:
        return True
    if callable(retrait):
        retrait = retrait()
        if retrait is None:
            return True
    if getattr(signe_le, 'tzinfo', None) is None:
        signe_le = signe_le.replace(tzinfo=FUSEAU_SIGNATURE)
    return signe_le < retrait


#: ACAL1217 — la marque de RENDU posée par la migration ventes 0164 dans ``etude_params``
#: de tout devis sorti du brouillon à étude non vide (texte d'avant le lot 10).
MARQUE_PDF_LOT10 = 'regles_pdf_historique_lot10'


def marque_pdf_lot10(etude, signe):
    """ACAL2059 (D-ACAL-221, D-ACAL-299) — LA règle de la marque du lot 10, seule à la lire.
    ``None`` : étude sans marque ; ``True`` : marque lue, le devis garde le texte d'avant le lot 10,
    à l'octet (devis SIGNÉ électroniquement : sa signature a vu ce texte) ; ``False`` : marque
    ignorée, mise en page actuelle (devis sans signature électronique). ``signe`` : un booléen ou
    une fonction (:func:`signe_avant_pdf_lot10`), appelée pour un devis marqué seulement."""
    if not (isinstance(etude, dict) and etude.get(MARQUE_PDF_LOT10)):
        return None
    return bool(signe() if callable(signe) else signe)


def instant_pdf_lot10():
    """ACAL2059 — l'instant RÉEL de mise en service de :func:`marque_pdf_lot10`
    (``apps.ventes.selectors_deploiement``, clé propre) ; ``None`` : pas encore en
    service. Import local : ce module est importé par les modèles."""
    from apps.ventes.selectors_deploiement import instant_pdf_lot10 as lire
    return lire()


def signe_avant_pdf_lot10(devis) -> bool:
    """Le devis porte-t-il une signature électronique posée AVANT :func:`instant_pdf_lot10` ?
    Il a alors signé l'ancien texte. Signé après : il a lu la mise en page actuelle, sa copie
    signée (``cycle_vie._store_signed_pdf``) la garde. Instant non posé ou signature sans date :
    antérieure (rendu inchangé). Faux sans signature."""
    return _signe_electroniquement_avant_retrait(devis, instant_pdf_lot10)


def signe_avant_retrait_reel(devis) -> bool:
    """Lot 22 (fondateur 06/12/2026, réponses 1 et 2) — ce devis ACCEPTÉ
    porte-t-il une signature électronique posée avant l'instant RÉEL du retrait
    (:func:`instant_retrait_coupures_schema`) ? Il garde alors ce qu'il a signé
    (D-ACAL-194) : lu par le moteur PDF pour ses drapeaux de rendu du lot 22.
    Seul un devis accepté est lu (la signature électronique accepte le devis,
    ``cycle_vie.accept_devis``) : aucun autre devis ne paie de requête."""
    if getattr(devis, 'statut', None) != 'accepte':
        return False
    return _signe_electroniquement_avant_retrait(devis, instant_retrait_coupures_schema)


def instant_une_page_sans_economie():
    """ACAL1220 (reprise B1) — l'instant RÉEL où la règle « une page
    résidentielle sans consommation : économie estimée omise » a commencé à
    servir (``apps.ventes.selectors_deploiement``, même mécanisme que
    :func:`instant_retrait_coupures_schema`, clé propre). ``None`` : pas encore
    en service. Import local : ce module est importé par les modèles."""
    from apps.ventes.selectors_deploiement import instant_une_page_sans_economie as lire
    return lire()


def accepte_ou_signe_avant_retrait(devis, retrait) -> bool:
    """D-ACAL-194 étendu à l'acceptation (ACAL1220, reprise B1) — ce devis
    était-il ACCEPTÉ ou SIGNÉ électroniquement avant ``retrait`` (un ``datetime``
    aware ou une fonction qui le lit, comme pour
    :func:`_signe_electroniquement_avant_retrait`) ? Il garde alors le rendu
    qu'il avait. Accepté ou signé à partir du retrait : le client n'a vu que le
    rendu neuf, il le garde aussi (rien ne revient).

    L'acceptation est un JOUR (``date_acceptation``) : seul un jour antérieur au
    jour du retrait (heure de Casablanca) compte comme antérieur ; le jour même
    est lu comme postérieur (prudence : un chiffre retiré ne réapparaît jamais).
    Une acceptation sans date compte comme antérieure (donnée ancienne, rendu
    inchangé), comme une signature sans ``signed_at``. ``retrait`` ``None`` (pas
    encore en service) : tout devis accepté ou signé compte comme antérieur. La
    signature n'est lue que si l'acceptation ne suffit pas."""
    if devis is None:
        return False
    if getattr(devis, 'statut', None) == 'accepte':
        accepte_le = getattr(devis, 'date_acceptation', None)
        if accepte_le is None:
            return True
        instant = retrait() if callable(retrait) else retrait
        if instant is None:
            return True
        if isinstance(accepte_le, datetime):
            accepte_le = accepte_le.date()
        if accepte_le < instant.astimezone(FUSEAU_SIGNATURE).date():
            return True
    return _signe_electroniquement_avant_retrait(devis, retrait)


def instant_schema_textes_entiers():
    """P102-12 — l'instant RÉEL de mise en service de
    :func:`schema_textes_entiers_ouvert` (``apps.ventes.selectors_deploiement``,
    clé propre) ; ``None`` : pas encore en service. Import local : ce module est
    importé par les modèles."""
    from apps.ventes.selectors_deploiement import instant_schema_textes_entiers as lire
    return lire()


def schema_textes_entiers_ouvert(devis) -> bool:
    """P102-12 — le schéma unifilaire de ce devis (page du client et annexe du
    PDF, ``electrical_service.rendre_schema_du_devis``) prend-il le dessin aux
    textes ENTIERS ? Le dessin est refait à chaque lecture : un devis accepté ou
    signé avant :func:`instant_schema_textes_entiers` garde, à l'octet, celui
    qu'il a signé (D-ACAL-194). Tout autre devis, envoyé compris, prend le
    dessin du jour (D-ACAL-181) ; signé depuis, il garde ce qu'il a lu.

    ICI SEULEMENT, un devis accepté à la main (un jour, sans heure) le JOUR même
    de la mise en service compte comme « avant » : dans le doute, le dessin
    accepté ne change pas. Une signature électronique du même jour a une heure :
    elle décide, comme dans :func:`accepte_ou_signe_avant_retrait`."""
    if accepte_ou_signe_avant_retrait(devis, instant_schema_textes_entiers):
        return False
    if getattr(devis, 'statut', None) != 'accepte' or getattr(devis, 'signature', None) is not None:
        return True
    # Ni date ni instant absents ici : la fonction partagée les compte comme « avant ».
    accepte_le = devis.date_acceptation
    if isinstance(accepte_le, datetime):
        accepte_le = accepte_le.date()
    return accepte_le > instant_schema_textes_entiers().astimezone(FUSEAU_SIGNATURE).date()


def _ouvert_hors_signature_anterieure(devis, niveau, coupure, retrait=RETRAIT_COUPURES_LE) -> bool:
    """D-ACAL-194 (fondateur 05/12/2026) — coupure RETIRÉE : tout devis prend le
    rendu d'aujourd'hui, envoyé compris ; seul un devis que l'ancienne règle
    fermait (sorti du brouillon avant ``coupure``) ET SIGNÉ électroniquement
    avant :data:`RETRAIT_COUPURES_LE` garde ce qu'il a signé (l'ancien rendu).
    Signé à partir du retrait, il garde le rendu neuf qu'il a signé. La
    signature n'est lue que pour un devis que l'ancienne règle fermait.
    ``retrait`` : l'instant de mise en service du retrait de cette coupure."""
    if _ouvert_aux_nouveaux_rendus(devis, niveau, coupure):
        return True
    return not _signe_electroniquement_avant_retrait(devis, retrait)


def phrases_profil_ouvertes(devis) -> bool:
    """D-ACAL-102 — les deux phrases corrigées du PDF C&I (T4-U2-019,
    T4-U2-020) pour ce devis ? Voir :data:`COUPURE_PHRASES_PROFIL`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111, COUPURE_PHRASES_PROFIL)


def drapeaux_phrases_profil(devis) -> dict:
    """D-ACAL-102 — le drapeau de RENDU des deux phrases, posé pour le cas
    OUVERT : ``{'phrases_profil_ouvertes': True}`` pour un devis commercial /
    industriel dont le rendu change (nouveaux rendus), ``{}`` sinon. Ainsi
    l'empreinte des données (``builder.empreinte_donnees_pdf``) bouge pour les
    devis dont le PDF change — le fichier stocké d'un brouillon est re-rendu —
    et la charge utile d'un devis qui garde ce que son client a reçu (envoyé
    avant la coupure, autre marché) ne bouge pas d'un octet."""
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    if marche in ('commercial', 'industriel') and phrases_profil_ouvertes(devis):
        return {'phrases_profil_ouvertes': True}
    return {}


def phrases_pdf_2511_ouvertes(devis) -> bool:
    """D-ACAL-111 à 114 — les corrections du PDF du 25/11/2026 pour ce devis ?
    Voir :data:`COUPURE_PDF_2511`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111, COUPURE_PDF_2511)


def drapeaux_pdf_2511(devis) -> dict:
    """D-ACAL-111 à 114 — drapeau de RENDU du cas OUVERT : ``{'phrases_pdf_2511':
    True}`` pour un devis résidentiel ou agricole dont le rendu change, ``{}``
    sinon (envoyé avant la coupure et signé électroniquement avant le retrait,
    commercial / industriel) :
    l'empreinte des données bouge exactement pour les devis dont le PDF change."""
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    if marche not in ('commercial', 'industriel') and phrases_pdf_2511_ouvertes(devis):
        return {'phrases_pdf_2511': True}
    return {}


def schema_electrique_ouvert(devis) -> bool:
    """SCHEL-B4 — l'annexe PV46 de ce devis dessine-t-elle le schéma
    électrique ? Voir :data:`COUPURE_SCHEMA_ELECTRIQUE`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant l'instant réel du retrait
    (:func:`instant_retrait_coupures_schema`)."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111,
                                             COUPURE_SCHEMA_ELECTRIQUE, instant_retrait_coupures_schema)


def schema_ats_srm_ouvert(devis) -> bool:
    """Fondateur 02/12/2026 — le schéma électrique de ce devis dessine-t-il
    l'ATS (options avec batterie) et le « Compteur SRM » ? Voir
    :data:`COUPURE_SCHEMA_ATS_SRM`. Choisit AUSSI le dessin de l'annexe PV46
    (fondateur 02/12/2026) : ouvert, le schéma en blocs du calepinage
    (``core/electrique/schema_blocs_svg``) ; envoyé avant et signé
    électroniquement avant l'instant réel du retrait
    (:func:`instant_retrait_coupures_schema`, D-ACAL-194), l'ancien
    dessin, octet pour octet (``electrical_service._rendre_schema_de_l_annexe``).
    Pas de drapeau de rendu : le dessin changé (``sld_svg``) entre lui-même dans
    l'empreinte des données du PDF des seuls devis ouverts."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111,
                                             COUPURE_SCHEMA_ATS_SRM, instant_retrait_coupures_schema)


def visite_avant_signature_ouverte(devis) -> bool:
    """Fondateur 03/12/2026 — les « Prochaines étapes » de ce devis
    annoncent-elles la visite technique (gratuite, sans engagement) avant la
    signature ? Voir :data:`COUPURE_VISITE_AVANT_SIGNATURE`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111,
                                             COUPURE_VISITE_AVANT_SIGNATURE)


def drapeaux_visite_avant_signature(devis) -> dict:
    """Fondateur 03/12/2026 — drapeau de RENDU du cas OUVERT :
    ``{'visite_avant_signature': True}`` pour un devis dont les étapes changent
    (marché hors :data:`MARCHES_HORS_VISITE_AVANT_SIGNATURE`), ``{}`` sinon :
    la charge utile d'un devis envoyé avant la coupure ne bouge pas d'un octet,
    et le PDF comme la page en ligne gardent alors l'ordre d'hier."""
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    if marche not in MARCHES_HORS_VISITE_AVANT_SIGNATURE and visite_avant_signature_ouverte(devis):
        return {'visite_avant_signature': True}
    return {}


def chaines_inegales_ouvertes(devis) -> bool:
    """D-ACAL-139 — l'étude électrique de ce devis peut-elle câbler des chaînes
    inégales entre entrées MPPT ? Voir :data:`COUPURE_CHAINES_INEGALES`. Hors
    de toute empreinte : une étude rangée n'est jamais recalculée pour ça.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111,
                                             COUPURE_CHAINES_INEGALES)


def protection_fiche_ouverte(devis) -> bool:
    """T4-V2-010 — la description d'un variateur ne dit « protection marche à
    sec » que si sa fiche la publie, pour ce devis ? Voir
    :data:`COUPURE_PROTECTION_FICHE`. Pas de drapeau de rendu : la description
    retirée change elle-même l'empreinte des données des seuls devis ouverts.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111,
                                             COUPURE_PROTECTION_FICHE)


def drapeaux_schema_electrique(devis) -> dict:
    """SCHEL-B4 — drapeau de RENDU du cas OUVERT : ``{'schema_electrique_annexe':
    True}`` quand l'annexe dessine le schéma électrique, ``{}`` sinon. Posé
    SEULEMENT quand l'annexe est demandée (``quote_engine/artefacts_rendu``) :
    l'empreinte des données ne bouge que pour les PDF dont l'annexe change."""
    return {'schema_electrique_annexe': True} if schema_electrique_ouvert(devis) else {}


def instant_retrait_note_ratio_champ():
    """L'instant RÉEL de mise en service du retrait de la note « champ hors de
    la bande usuelle » (``apps.ventes.selectors_deploiement``, clé propre) ;
    ``None`` : pas encore en service."""
    from apps.ventes.selectors_deploiement import instant_retrait_note_ratio_champ as lire
    return lire()


def drapeau_note_ratio_conservee(devis, etude) -> dict:
    """Constat D7 (22/12/2026) — « Champ 0,57× la pompe : hors de la bande
    usuelle » est une alerte de dimensionnement INTERNE : plus aucun nouveau
    rendu client ne la porte. Seul un devis agricole sorti du brouillon avant
    :func:`instant_retrait_note_ratio_champ` garde la page qu'il a reçue :
    ``{'note_ratio_champ_conservee': True}``. Brouillon, aperçu, devis envoyé
    depuis, étude sans cette alerte : ``{}`` (charge du moteur identique).
    Repère : ``date_envoi``, à défaut ``date_creation``."""
    if devis is None or (getattr(devis, 'mode_installation', None) or '').strip().lower() != 'agricole':
        return {}
    alertes = etude.get('alertes_pompage') if isinstance(etude, dict) else None
    if not any(isinstance(a, dict) and a.get('code') == 'ratio_champ_pompe' for a in alertes or []):
        return {}
    if not _sorti_du_brouillon_avant(devis, instant_retrait_note_ratio_champ):
        return {}
    return {'note_ratio_champ_conservee': True}


def _sorti_du_brouillon_avant(devis, lire_instant) -> bool:
    """Le devis était-il déjà envoyé (ou accepté) quand la règle dont
    ``lire_instant`` rend la mise en service a commencé à servir ? Repère :
    ``date_envoi``, à défaut ``date_creation``. Un brouillon jamais envoyé :
    non, sans lire l'instant. Sorti du brouillon sans repère (doublure sans
    dates) : oui, sans lire l'instant. Instant ``None`` (pas en service) : oui."""
    envoi = getattr(devis, 'date_envoi', None)
    if envoi is None and getattr(devis, 'statut', None) in (None, '', 'brouillon'):
        return False
    repere = envoi or getattr(devis, 'date_creation', None)
    instant = lire_instant() if repere is not None else None
    if instant is None:
        return True
    if getattr(repere, 'tzinfo', None) is None:
        repere = repere.replace(tzinfo=FUSEAU_SIGNATURE)
    return repere < instant


def instant_sans_prix_du_devis():
    """R92-11 — l'instant RÉEL où « sans prix » a commencé à se lire sur les
    lignes du devis (``apps.ventes.selectors_deploiement``, clé propre) ;
    ``None`` : pas encore en service."""
    from apps.ventes.selectors_deploiement import instant_sans_prix_du_devis as lire
    return lire()


def garde_sans_prix_de_l_etude(devis) -> bool:
    """R92-11 (23/12/2026) — ce devis garde-t-il le motif « non encore chiffré
    (N articles sans prix) » compté sur la composition de l'étude ? Seulement
    un devis sorti du brouillon avant :func:`instant_sans_prix_du_devis` : son
    client a reçu ce document. Lot 69 — quelle que soit son étude : sans article
    à renseigner, une ligne du devis à 0 MAD lui retirait un retour, un TRI et
    un flux déjà reçus."""
    return _sorti_du_brouillon_avant(devis, instant_sans_prix_du_devis)


def instant_mise_en_avant_meme_base():
    """R92-16 — l'instant RÉEL de la mise en avant en une seule base ;
    ``None`` : pas encore en service."""
    from apps.ventes.selectors_deploiement import instant_mise_en_avant_meme_base as lire
    return lire()


def drapeaux_mise_en_avant(devis) -> dict:
    """R92-16 — ``{'mise_en_avant_meme_base': True}`` pour un devis commerce ou
    industrie (avec son étude) pas encore sorti du brouillon avant
    :func:`instant_mise_en_avant_meme_base`, ``{}`` sinon."""
    params = getattr(devis, 'etude_params', None)
    if not (isinstance(params, dict) and isinstance(params.get('etude_ci'), dict)):
        return {}
    if _sorti_du_brouillon_avant(devis, instant_mise_en_avant_meme_base):
        return {}
    return {'mise_en_avant_meme_base': True}


def drapeaux_nouveaux_rendus(devis, *, annexe=False) -> dict:
    """Les drapeaux de rendu « nouveaux rendus seulement » posés par le builder
    (D-ACAL-102, D-ACAL-111 à 114, lot 8 : :func:`drapeaux_pdf_2611`,
    fondateur 03/12/2026 : :func:`drapeaux_visite_avant_signature`) : cas
    OUVERT seulement. ``annexe`` (SCHEL-B4) ajoute celui de l'annexe
    technique ; le builder ne le passe pas (l'annexe pose le sien elle-même),
    sa charge reste donc identique."""
    return {**drapeaux_phrases_profil(devis), **drapeaux_pdf_2511(devis), **drapeaux_pdf_2611(devis),
            **drapeaux_visite_avant_signature(devis), **drapeaux_mise_en_avant(devis),
            **(drapeaux_schema_electrique(devis) if annexe else {})}


def hybrides_ht_ouverts(devis) -> bool:
    """HT24 — l'option « avec batterie » peut-elle se composer en HAUTE
    tension pour ce devis ? « Nouveaux rendus seulement » : seul un devis que
    le client a DÉJÀ reçu sans elle la garde fermée.

    Ouverte pour ``None`` (aperçu), une doublure sans champ, le niveau 16, un
    BROUILLON jamais envoyé (rien n'a été montré au client) et tout devis
    envoyé à partir de :data:`COUPURE_HYBRIDES_HT`. Fermée pour un devis sorti
    du brouillon avant cette date (envoyé, accepté, refusé, expiré — repère :
    ``date_envoi``, à défaut ``date_creation``) : il garde ce qu'il a reçu.

    D-ACAL-194 (05/12/2026) : cette fermeture ne vaut plus que pour un devis
    SIGNÉ électroniquement avant :data:`RETRAIT_COUPURES_LE` ; tout autre devis est ouvert.
    """
    return _ouvert_hors_signature_anterieure(devis, REGLES_HYBRIDES_HT_2411, COUPURE_HYBRIDES_HT)


def regles_au_moins(devis, niveau: int) -> bool:
    """Vrai si ce devis est rendu avec les règles de ``niveau`` ou plus récentes.

    ``None`` (pas de devis) ou un objet sans le champ (doublure de test,
    ``SimpleNamespace``) suit les règles courantes : seules les lignes
    explicitement marquées à un niveau inférieur en base gardent l'ancien
    calcul.
    """
    valeur = getattr(devis, 'regles_calcul', REGLES_COURANTES)
    try:
        return int(valeur) >= niveau
    except (TypeError, ValueError):
        return True


def calcul_corrige(devis) -> bool:
    """Vrai si ce devis est rendu avec les règles corrigées.

    ``None`` (pas de devis) ou un objet sans le champ (doublure de test,
    ``SimpleNamespace``) suit les règles corrigées : seules les lignes
    explicitement marquées 1 en base gardent l'ancien calcul.
    """
    return regles_au_moins(devis, REGLES_CORRIGEES)


#: D-ACAL-149 (fondateur 26/11/2026, « nouveaux rendus seulement ») : sur un
#: toit PLAT, ``zones[].pitchDeg`` n'est que la valeur mémorisée du curseur
#: (22° par défaut) ; la pente lue est 0 (``core.calepinage.geo.
#: pente_effective_du_pan``). Même mécanique que
#: :data:`COUPURE_CHAINES_INEGALES` (prédicat seul, aucun drapeau de rendu) ;
#: le niveau 15 n'est pas rendu courant. Date À POSER par l'orchestrateur (le
#: lendemain du déploiement) : un devis envoyé avant garde ce qu'il a reçu.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, lit la pente d'un toit plat 0 ; la date ne reconnaît plus qu'un
#: devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_TOIT_PLAT = (2026, 11, 28)


def toit_plat_ouvert(devis) -> bool:
    """D-ACAL-149 — ce devis lit-il la pente d'un toit plat comme 0 (et non la
    valeur du curseur) ? Voir :data:`COUPURE_TOIT_PLAT`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`.
    D-ACAL-62 (fondateur 15/12/2026) : un devis ACCEPTÉ avant cette date, même
    sans signature électronique, garde aussi son calcul. Accepté depuis, il garde
    le rendu neuf que le client a vu : l'acceptation ne change jamais le rendu."""
    if _ouvert_aux_nouveaux_rendus(devis, REGLES_POSE_REELLE_2111, COUPURE_TOIT_PLAT):
        return True
    return not accepte_ou_signe_avant_retrait(devis, RETRAIT_COUPURES_LE)


#: Lecteurs en aval (fondateur 24/11/2026, « un produit se reconnaît à son rôle
#: et à sa fiche avant son nom ») : le moteur PDF, le noyau des paniers, l'étude
#: électrique et les lectures de lignes classent une ligne par le rôle déclaré
#: de son produit, puis sa fiche, puis les mots-clés (``domain.classe_ligne``).
#: « Nouveaux rendus seulement » : même mécanique que :data:`COUPURE_TOIT_PLAT`
#: (le niveau 15 n'est pas rendu courant) ; un devis envoyé avant garde le
#: classement par les mots-clés qu'il a reçu. Date = lendemain du déploiement du
#: LOT 10 (posée d'abord au 28/11 avec le toit plat ; REPOUSSÉE le 04/12 : le lot
#: 10 n'était ni fusionné ni déployé, et un devis envoyé entre le 28/11 et son
#: déploiement aurait été relu par rôle après coup — à repousser encore si le
#: lot 10 n'est pas déployé le 04/12 au plus tard).
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, classe ses lignes par le rôle ; la date ne reconnaît plus qu'un
#: devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_CLASSE_PAR_ROLE = (2026, 12, 5)


def classe_par_role_ouverte(devis) -> bool:
    """Lecteurs en aval — ce devis classe-t-il ses lignes par le rôle et la
    fiche du produit avant les mots-clés ? Voir :data:`COUPURE_CLASSE_PAR_ROLE`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111,
                                             COUPURE_CLASSE_PAR_ROLE)


#: D-ACAL-168 (fondateur, 26/11/2026) — un toit PLAT sur lequel aucune table n'est encore posée
#: (pas de ``geometry.tiltDeg``) prend 20° d'inclinaison des panneaux pour la production du devis,
#: annoncée au VENDEUR comme supposée (jamais imprimée pour le client) ; ni l'« Inclinaison par
#: défaut » de la société (30°), ni 10°. Lu par la lecture corrigée
#: (``geometrie.extract_roof_config(toit_plat_corrige=True)``), création et resynchro d'un devis ouvert.
INCLINAISON_TOIT_PLAT_SUPPOSEE_DEG = 20


#: Fondateur 03/12/2026 (« change all my ERP default tilt to 20 degrees instead
#: of 30 now », « nouveaux rendus seulement ») : partout où l'ERP SUPPOSE une
#: inclinaison (aucune déclarée ni mesurée), il suppose 20° plein sud
#: (``pvgis_profils.PVGIS_ANGLE_DEG``, tables relevées à 20°) au lieu de 30°.
#: Même mécanique que :data:`COUPURE_SCHEMA_ATS_SRM` (le niveau 15 n'est pas
#: rendu courant) : un brouillon jamais envoyé et tout devis envoyé à partir de
#: ce jour suivent 20° ; un devis envoyé avant garde 30°. Revues du 03/12/2026 :
#: la date ne décide QUE pour un devis sorti du brouillon qui n'a AUCUNE
#: production rangée (5 des 122 devis envoyés en 60 jours) ; sinon l'angle RANGÉ
#: avec elle décide (un bloc sans angle rangé : 30°) — ``inclinaison_residentielle``
#: (étude horaire) et ``inclinaison_etudes`` (C&I, pompage). LE LENDEMAIN du
#: déploiement attendu le 03/12/2026 : un devis sans bloc envoyé le 03/12 AVANT le
#: déploiement (manuel) garde 30° sur la page de son client. À DÉPLACER au
#: lendemain du jour réel si le déploiement glisse.
#: ACAL2061 (D-ACAL-298, fondateur 19/12/2026) : coupure RETIRÉE sur le modèle
#: D-ACAL-194 — tout devis non signé électroniquement suppose 20° ; seul un
#: devis que la date fermait ET signé électroniquement avant l'instant RÉEL du
#: retrait (:func:`instant_retrait_inclinaison_20`) garde 30°.
COUPURE_INCLINAISON_20 = (2026, 12, 4)


def instant_retrait_inclinaison_20():
    """ACAL2061 — l'instant RÉEL où le retrait de la coupure n° 11 a commencé à
    servir (``apps.ventes.selectors_deploiement``, clé propre) ; ``None`` : pas
    encore en service (toute signature compte comme antérieure). Import local :
    ce module est importé par les modèles."""
    from apps.ventes.selectors_deploiement import instant_retrait_inclinaison_20 as lire
    return lire()


def inclinaison_20_ouverte_avant_retrait(devis) -> bool:
    """L'ancienne règle datée (avant ACAL2061) : la liste à blanc en tire ses candidats."""
    return _ouvert_aux_nouveaux_rendus(devis, REGLES_POSE_REELLE_2111, COUPURE_INCLINAISON_20)


def inclinaison_20_ouverte(devis) -> bool:
    """Ce devis suppose-t-il 20° (et non 30°) ? Voir :data:`COUPURE_INCLINAISON_20`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111, COUPURE_INCLINAISON_20,
                                             instant_retrait_inclinaison_20)


def angle_suppose_du_devis(devis):
    """L'inclinaison SUPPOSÉE (°) des calculs de ce devis : 20, sauf 30 pour un
    devis envoyé avant :data:`COUPURE_INCLINAISON_20` et signé électroniquement
    avant le retrait (``None`` : un aperçu, 20)."""
    from apps.parametres.pvgis_profils import PVGIS_ANGLE_DEG, PVGIS_ANGLE_HISTORIQUE_DEG
    return PVGIS_ANGLE_DEG if inclinaison_20_ouverte(devis) else PVGIS_ANGLE_HISTORIQUE_DEG


#: Lot 8 (fondateur 26/11/2026, « nouveaux rendus seulement ») — les
#: corrections du PDF décidées ce jour-là : D-AMOT-9 (UNE économie « avec
#: batterie » par PDF résidentiel : la facture « avec solaire » de la page 1
#: et de l'exemple de la page 4 = « avant » − l'économie des cartes, la
#: correction T4-U1-019 sortie du niveau 15), D-AMOT-10 (la puce CGV par
#: défaut dit « barème national de référence », plus « ONEE/SRM ») et
#: D-ACAL-167 (le document industriel imprime une ligne courte « Bases du
#: calcul » quand le tableau des hypothèses a cédé). UNE coupure, UN prédicat
#: (:func:`phrases_pdf_2611_ouvertes`), même mécanique que
#: :data:`COUPURE_PDF_2511` ; le niveau 15 n'est pas rendu courant. Même date
#: que :data:`COUPURE_TOIT_PLAT`, À POSER par l'orchestrateur (le lendemain du
#: déploiement) : un devis envoyé avant garde ce qu'il a reçu.
#: D-ACAL-194 (fondateur 05/12/2026) : coupure RETIRÉE — tout devis, envoyé
#: compris, prend ces corrections (et le RIB sous l'échéancier du devis final) ;
#: la date ne reconnaît plus qu'un devis SIGNÉ électroniquement avant
#: :data:`RETRAIT_COUPURES_LE` et envoyé avant elle.
COUPURE_PDF_2611 = (2026, 11, 28)
#: Les marchés dont le PDF ne change pas avec :data:`COUPURE_PDF_2611` (leur
#: charge utile ne reçoit pas le drapeau) : le commercial (aucune des trois
#: corrections ne le touche) et l'agricole (ni économie résidentielle ni
#: puce « Tarifs de référence »).
MARCHES_HORS_PDF_2611 = ('commercial', 'agricole')


def phrases_pdf_2611_ouvertes(devis) -> bool:
    """Lot 8 — les corrections du PDF du 26/11/2026 pour ce devis ? Voir
    :data:`COUPURE_PDF_2611`.
    D-ACAL-194 : ouvert à tout devis sauf un envoyé avant et signé
    électroniquement avant :data:`RETRAIT_COUPURES_LE`."""
    return _ouvert_hors_signature_anterieure(devis, REGLES_POSE_REELLE_2111, COUPURE_PDF_2611)


def drapeaux_pdf_2611(devis) -> dict:
    """Lot 8 — drapeau de RENDU du cas OUVERT : ``{'phrases_pdf_2611': True}``
    pour un devis dont le rendu change (marché hors
    :data:`MARCHES_HORS_PDF_2611`), ``{}`` sinon : l'empreinte des données
    bouge exactement pour les devis dont le PDF change."""
    marche = (getattr(devis, 'mode_installation', None) or '').strip().lower()
    if marche not in MARCHES_HORS_PDF_2611 and phrases_pdf_2611_ouvertes(devis):
        return {'phrases_pdf_2611': True}
    return {}


#: Liaison DC tracée (suite ACAL1317, lot 8, 26/11/2026 — règle fondateur du
#: 23/11 « un seul moteur, un seul chiffre par valeur, le plus réaliste ») :
#: quand le plan du calepinage porte un tracé DC MESURÉ du pan jusqu'à
#: l'onduleur et qu'aucune longueur n'est saisie, la liaison DC de la
#: SIMULATION (perte ohmique DC) et de la vérification de chute du calepinage
#: est ce tracé (``apps/calepinage/services/cables.py::longueur_dc``). Calculs
#: faits à partir de ce jour seulement : une simulation rangée n'est jamais
#: réécrite, elle ne change qu'à sa prochaine simulation. L'étude électrique
#: du devis n'en dépend pas (elle ne lit que la longueur SAISIE ``dc_m``) ; un
#: devis au niveau :data:`REGLES_POSE_REELLE_2111` (DORMANT) lit la production
#: de la simulation du calepinage, donc cette perte — seulement une fois ce
#: niveau rendu courant, jamais un devis déjà envoyé. Date = lendemain du
#: déploiement du LOT 9 (posée le 26/11 au soir au 29/11 ; REPOUSSÉE le 02/12
#: puis le 03/12 au soir : le lot 9 n'était ni fusionné ni déployé — à
#: repousser encore si le lot 9 n'est pas déployé le 04/12 au plus tard). Le
#: tracé n'y remplace que la partie HORIZONTALE de la liaison.
COUPURE_LIAISON_DC_TRACEE = (2026, 12, 5)


def liaison_dc_tracee_ouverte(jour) -> bool:
    """Liaison DC tracée — un calcul du calepinage fait le ``jour``
    (``datetime.date``) prend-il le tracé DC du plan ? Voir
    :data:`COUPURE_LIAISON_DC_TRACEE`."""
    from datetime import date
    return jour >= date(*COUPURE_LIAISON_DC_TRACEE)


#: Lot 73 (D4, M3) — les longueurs de liaison SAISIES (``dc_m`` / ``ac_m``)
#: comptent dans la SIMULATION et la vérification de chute du calepinage quand
#: ni tracé ni cheminement ne donnent la longueur, et ``dc_m`` n'éteint plus le
#: tracé (``services/cables.py::longueur_ou_saisie``). Calculs faits à partir de
#: ce jour seulement : une simulation rangée d'avant n'est jamais réécrite et se
#: LIT avec l'ancienne règle (ses câbles restent d'accord avec sa perte). Un
#: devis non brouillon lit la base de production RANGÉE à l'envoi : rien n'y
#: change. Date = lendemain du déploiement du lot 73, posée le 23/12 : à
#: repousser si le lot 73 n'est pas déployé le 23/12 au plus tard.
COUPURE_LONGUEURS_SAISIES = (2026, 12, 26)


def longueurs_saisies_ouvertes(jour) -> bool:
    """Lot 73 (D4) — un calcul du calepinage fait le ``jour`` (``datetime.date``)
    compte-t-il les longueurs ``dc_m`` / ``ac_m`` saisies ? Voir
    :data:`COUPURE_LONGUEURS_SAISIES`."""
    from datetime import date
    return jour >= date(*COUPURE_LONGUEURS_SAISIES)


#: Liaison AC tracée — le tracé AC du plan (onduleur → coffret AC → TGBT) donne
#: la longueur du câble ``W2`` dans la SIMULATION et la vérification de chute du
#: calepinage, avant les longueurs saisies
#: (``services/liaison_dc_tracee.py::liaison_ac_tracee``). Même règle de date que
#: :data:`COUPURE_LONGUEURS_SAISIES` : calculs faits à partir de ce jour
#: seulement, une simulation rangée d'avant se LIT avec l'ancienne règle. À
#: repousser avec elle si le lot 73 n'est pas déployé le 23/12 au plus tard.
COUPURE_LIAISON_AC_TRACEE = (2026, 12, 26)


def liaison_ac_tracee_ouverte(jour) -> bool:
    """Un calcul du calepinage fait le ``jour`` (``datetime.date``) prend-il le
    tracé AC du plan ? Voir :data:`COUPURE_LIAISON_AC_TRACEE`."""
    from datetime import date
    return jour >= date(*COUPURE_LIAISON_AC_TRACEE)
