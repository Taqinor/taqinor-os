import { describe, it, expect } from 'vitest'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import { PARCOURS, reponsesDeLEtape } from '../../features/crm/relances/parcours'
import {
  LIBELLES_ISSUE, MOTS_NIVEAU, comparaisonPrecedent, decimal, duree, dureeAttente, heureCasa,
  jjmm, jourCourt, jourLong, joursOuvres, libelleJour, libelleReponse, lignesLecture, momentTraitement,
  nomType, partOuCompte,
  noteJoursOuvres, numeroJour, phraseAnnulees, phraseExceptions, phrasePeriode, phrasePremierContact,
  phraseReportee, phraseResultats, pl, seuil, dontRappelsManuels, repereDuType,
} from './controleSuiviTexte'

/* COCKPIT-CONTRÔLE — les phrases du bloc « Contrôle du suivi », en fonctions
   pures. Les entrées sont l'exemple COMMITTÉ du contrat (PACT10) ; les cas
   limites (singulier, pluriel, null) modifient ce SEUL champ. */
const CONTROLE = exempleContrat('crm', 'controle_suivi')
const VIDE = exempleContrat('crm', 'controle_suivi', 'exemple_vide')

describe('accords et formats', () => {
  it('pl : 0 et 1 au singulier, 2 et plus au pluriel', () => {
    expect([0, 1, 2, 10].map((n) => pl(n, 'jour', 'jours')))
      .toEqual(['jour', 'jour', 'jours', 'jours'])
  })

  it('decimal : virgule française, une décimale au plus, « — » pour null', () => {
    expect(decimal(27.5)).toBe('27,5')
    expect(decimal(24)).toBe('24')
    expect(decimal(2.04)).toBe('2')
    expect(decimal(null)).toBe('—')
    expect(decimal(undefined)).toBe('—')
  })

  it('duree : minutes puis heures, « — » pour null', () => {
    expect(duree(42)).toBe('42 min')
    expect(duree(60)).toBe('1 h')
    expect(duree(135)).toBe('2 h 15')
    expect(duree(65)).toBe('1 h 05')
    expect(duree(null)).toBe('—')
  })

  it('jjmm : jour/mois lu sur la chaîne, sans fuseau', () => {
    expect(jjmm('2026-09-27')).toBe('27/09')
    expect(jjmm('2026-01-05')).toBe('05/01')
    expect(jjmm(null)).toBe('—')
    expect(jjmm('pas une date')).toBe('—')
  })

  it('jours de la frise : long, court (sans point), numéro', () => {
    expect(jourLong('2026-09-29')).toBe('mardi 29 septembre')
    expect(jourCourt('2026-09-29')).toBe('mar')
    expect(jourCourt('2026-09-30')).toBe('mer')
    expect(numeroJour('2026-09-05')).toBe(5)
    expect(jourLong(undefined)).toBe('—')
  })

  it('heureCasa : heure de Casablanca (UTC+1 en septembre), jamais celle du navigateur', () => {
    expect(heureCasa('2026-09-07T07:32:10Z')).toBe('08:32')
    expect(heureCasa(null)).toBe(null)
    expect(heureCasa('nimporte quoi')).toBe(null)
  })

  it("momentTraitement : l'heure seule le jour même, le jour ET l'heure un autre jour", () => {
    // Traitée le jour lu : l'heure suffit.
    expect(momentTraitement('2026-09-07T07:32:10Z', '2026-09-07')).toBe(`traitée à ${heureCasa('2026-09-07T07:32:10Z')}`)
    // Due le 3, traitée le 7 : sans le jour, la ligne laisserait croire à un traitement le 3.
    expect(momentTraitement('2026-09-07T07:32:10Z', '2026-09-03')).toBe(`traitée le 07/09 à ${heureCasa('2026-09-07T07:32:10Z')}`)
    expect(momentTraitement(null, '2026-09-07')).toBe(null)
    expect(momentTraitement('nimporte quoi', '2026-09-07')).toBe(null)
  })
})

describe('jours ouvrés (contrat notes.retard) : le retard et l\'attente le disent, avec les nombres servis', () => {
  it('joursOuvres : accord au singulier pour 0 et 1, pluriel dès 2', () => {
    expect([0, 1, 2, 4, 12].map(joursOuvres)).toEqual([
      '0 jour ouvré', '1 jour ouvré', '2 jours ouvrés', '4 jours ouvrés', '12 jours ouvrés',
    ])
  })

  it('phraseReportee : « reportée N fois » (fois est invariable)', () => {
    expect(phraseReportee(1)).toBe('reportée 1 fois')
    expect(phraseReportee(2)).toBe('reportée 2 fois')
    expect(phraseReportee(7)).toBe('reportée 7 fois')
  })

  it('noteJoursOuvres : le seuil d\'alerte servi, puis la règle dès qu\'une liste de retard ou d\'attente est là', () => {
    expect(noteJoursOuvres({ alerteJours: 2, listesRetard: true })).toBe(
      'Alerte dès 2 jours ouvrés de retard. Week-ends, jours fériés et absences déclarées ne comptent pas.')
    expect(noteJoursOuvres({ alerteJours: 1, listesRetard: true })).toBe(
      'Alerte dès 1 jour ouvré de retard. Week-ends, jours fériés et absences déclarées ne comptent pas.')
    // Aucune liste de retard ou d'attente : le seuil seul, sans la règle.
    expect(noteJoursOuvres({ alerteJours: 2, listesRetard: false })).toBe('Alerte dès 2 jours ouvrés de retard.')
    // Seuil non servi : la règle seule — jamais un nombre inventé.
    expect(noteJoursOuvres({ alerteJours: null, listesRetard: true })).toBe(
      'Week-ends, jours fériés et absences déclarées ne comptent pas.')
    expect(noteJoursOuvres({ listesRetard: true })).not.toMatch(/\d/)
    // Rien à dire.
    expect(noteJoursOuvres({ alerteJours: null, listesRetard: false })).toBe(null)
  })

  it('la phrase du bandeau dit l\'ancienneté des tâches en jours ouvrés (l\'exemple : 4)', () => {
    expect(CONTROLE.exceptions.taches_en_attente.lignes[0].ouverte_depuis_jours).toBe(4)
    expect(phraseExceptions(CONTROLE.exceptions, 'attention')).toContain('1 tâche en attente depuis 4 jours ouvrés')
    expect(phraseExceptions({
      ...VIDE.exceptions,
      taches_en_attente: { total: 1, lignes: [{ ouverte_depuis_jours: 1 }] },
    }, 'attention')).toBe('1 tâche en attente depuis 1 jour ouvré.')
  })
})

describe('phraseExceptions', () => {
  it('reprend les cinq listes de l\'exemple, retards d\'abord', () => {
    expect(phraseExceptions(CONTROLE.exceptions, 'attention')).toBe(
      '2 étapes en retard, 1 tâche en attente depuis 4 jours ouvrés, '
      + '1 étape reportée plusieurs fois, 1 premier contact hors délai, 1 fiche passée au Froid.')
  })

  it('accorde le singulier (« 1 étape en retard ») et le pluriel des tâches', () => {
    const exceptions = {
      ...VIDE.exceptions,
      en_retard: { total: 1, lignes: [] },
      taches_en_attente: {
        total: 3, lignes: [{ ouverte_depuis_jours: 6 }, { ouverte_depuis_jours: 2 }],
      },
      sans_prochaine_etape: { total: 2, lignes: [] },
      premier_contact_hors_delai: { total: 4, lignes: [] },
    }
    expect(phraseExceptions(exceptions, 'alerte')).toBe(
      '1 étape en retard, 3 tâches en attente (la plus ancienne depuis 6 jours ouvrés), '
      + '2 fiches sans prochaine étape, 4 premiers contacts hors délai.')
  })

  it('étapes reportées : deux comptes — « plusieurs fois » (servi) et « une fois » (total − plusieurs fois)', () => {
    const avec = (reports) => phraseExceptions({ ...VIDE.exceptions, reports }, 'ok')
    // Reportées une seule fois : dites, sans « plusieurs fois ».
    expect(avec({ total: 2, plusieurs_fois: 0, lignes: [] })).toBe('2 étapes reportées une fois.')
    expect(avec({ total: 1, plusieurs_fois: 0, lignes: [] })).toBe('1 étape reportée une fois.')
    // Les deux à la fois : plusieurs fois d'abord.
    expect(avec({ total: 5, plusieurs_fois: 2, lignes: [] }))
      .toBe('2 étapes reportées plusieurs fois, 3 étapes reportées une fois.')
    expect(avec({ total: 3, plusieurs_fois: 3, lignes: [] })).toBe('3 étapes reportées plusieurs fois.')
    // Ancien serveur (pas de `plusieurs_fois`) : sa liste ne portait que des « plusieurs fois ».
    expect(avec({ total: 2, lignes: [] })).toBe('2 étapes reportées plusieurs fois.')
  })

  it('aucune exception : une phrase selon le niveau, jamais une liste vide inventée', () => {
    expect(phraseExceptions(VIDE.exceptions, 'ok')).toBe('Rien n\'est en retard ni en attente.')
    expect(phraseExceptions(VIDE.exceptions, 'vide')).toBe('Aucune étape n\'était due sur cette période.')
    expect(phraseExceptions(VIDE.exceptions, 'attention')).toBe('')
  })

  it('réponse manquante : « Contrôle indisponible », jamais « rien en retard »', () => {
    expect(phraseExceptions(undefined, 'ok')).toBe('Contrôle indisponible.')
    expect(phraseExceptions(null, 'vide')).toBe('Contrôle indisponible.')
  })

  it('la somme de la phrase égale celle des sections, standby en retard compris', () => {
    const { exceptions } = exempleContrat('crm', 'controle_suivi', 'exemple_alerte')
    // D-SUIVI-29 — « rangées avant la règle » se lit à part : jamais comptée dans la phrase.
    exceptions.froid_avant_regle = { total: 258, lignes: [] }
    const totaux = Object.entries(exceptions).filter(([cle]) => cle !== 'froid_avant_regle').map(([, section]) => section.total)
    totaux.forEach((total) => expect(total).toBeGreaterThan(0))
    const dits = phraseExceptions(exceptions, 'alerte').split(', ')
      .map((morceau) => Number(morceau.match(/^\d+/)[0]))
    const somme = (liste) => liste.reduce((a, b) => a + b, 0)
    expect(somme(dits)).toBe(somme(totaux))
    expect(phraseExceptions(exceptions, 'alerte')).toContain('1 standby en retard')
  })

  it('dit les fiches passées au Froid, au singulier et au pluriel (L5S-056)', () => {
    const froid = (total) => phraseExceptions(
      { ...VIDE.exceptions, mises_au_froid: { total, lignes: [] } }, 'attention')
    expect(froid(1)).toBe('1 fiche passée au Froid.')
    expect(froid(2)).toBe('2 fiches passées au Froid.')
    expect(froid(0)).toBe('')
  })

  it('accorde les standby en retard au pluriel', () => {
    expect(phraseExceptions({ ...VIDE.exceptions, standby_echus: { total: 2, lignes: [] } }, 'attention'))
      .toBe('2 standby en retard.')
  })
})

describe('phrasePeriode et comparaisonPrecedent', () => {
  it('la phrase de période de l\'exemple : traitées en retard, toujours en retard, dont N reportées', () => {
    expect(phrasePeriode(CONTROLE.verdict, CONTROLE.periode_jours)).toBe(
      'Sur 14 jours : 36 étapes sur 42 traitées à temps (86 %), '
      + '3 traitées en retard, 1 sautée, 2 toujours en retard — dont 6 reportées au moins une fois.')
  })

  it('singulier partout (sans reportée), et « — » quand le pourcentage est null', () => {
    const v = {
      du: 1, a_temps: 1, en_retard: 1, sautees: 1, ouvert: 1, reportees: 0, a_temps_pct: null,
    }
    expect(phrasePeriode(v, 7)).toBe(
      'Sur 7 jours : 1 étape sur 1 traitée à temps (—), 1 traitée en retard, 1 sautée, 1 toujours en retard.')
  })

  it('« — dont … » seulement s\'il y a des reportées, et il s\'accorde (1 reportée, 6 reportées)', () => {
    const base = {
      du: 8, a_temps: 5, en_retard: 1, sautees: 0, ouvert: 2, a_temps_pct: 62.5,
    }
    // 0 ou non servi → aucune fin « — dont … » (jamais « 0 reportée » inventé).
    expect(phrasePeriode({ ...base, reportees: 0 }, 14)).not.toContain('reportée')
    expect(phrasePeriode(base, 14)).not.toContain('reportée')
    expect(phrasePeriode({ ...base, reportees: 1 }, 14)).toBe(
      'Sur 14 jours : 5 étapes sur 8 traitées à temps, 1 traitée en retard, 0 sautée, '
      + '2 toujours en retard — dont 1 reportée au moins une fois.')
    expect(phrasePeriode({ ...base, reportees: 6 }, 14)).toMatch(/ — dont 6 reportées au moins une fois\.$/)
  })

  it('l\'ancien vocabulaire (« rattrapées », « encore ouvertes ») ne revient pas', () => {
    const phrase = phrasePeriode(CONTROLE.verdict, CONTROLE.periode_jours)
    expect(phrase).not.toMatch(/rattrap|encore ouvert/)
  })

  it('rien de dû : aucune étape, aucun pourcentage', () => {
    expect(phrasePeriode(VIDE.verdict, 14)).toBe('Sur 14 jours : aucune étape n\'était due.')
  })

  it('la comparaison se lit sur les pourcentages tels qu\'affichés (arrondis)', () => {
    expect(comparaisonPrecedent(CONTROLE.verdict)).toEqual({
      sens: 'hausse', fleche: '↑',
      texte: '↑ 8 points par rapport à la période précédente (78 %)',
    })
    expect(comparaisonPrecedent({ du: 20, a_temps_pct: 85.4, precedent_a_temps_pct: 78.6 }).texte)
      .toBe('↑ 6 points par rapport à la période précédente (79 %)')
    expect(comparaisonPrecedent({ du: 20, a_temps_pct: 80, precedent_a_temps_pct: 81 }).texte)
      .toBe('↓ 1 point par rapport à la période précédente (81 %)')
    expect(comparaisonPrecedent({ du: 20, a_temps_pct: 80, precedent_a_temps_pct: 80 }))
      .toEqual({ sens: 'stable', fleche: '→', texte: '→ Stable par rapport à la période précédente (80 %)' })
  })

  it('L5S-164 19 cas : le compte, sans pourcentage ni comparaison ; 20 cas : le pourcentage et son repère', () => {
    const v = (du) => ({ ...CONTROLE.verdict, du, a_temps: 12, a_temps_pct: 63.2, precedent_a_temps_pct: 50 })
    expect(phrasePeriode(v(19), 14)).toContain('12 étapes sur 19 traitées à temps, 3 traitées')
    expect(phrasePeriode(v(20), 14)).toContain('12 étapes sur 20 traitées à temps (63 %), 3 traitées')
    expect(comparaisonPrecedent(v(19))).toBe(null)
    expect(comparaisonPrecedent(v(20)).texte).toContain('(50 %)')
    expect(partOuCompte(12, 19, 63.2)).toBe('12 sur 19')
    expect(partOuCompte(12, 20, 60)).toMatch(/^60,0\s%$/)
    expect([partOuCompte(null, 0, null), partOuCompte(0, 0, 0)]).toEqual(['—', '—'])
  })

  it('rien à comparer si l\'un des deux pourcentages est null', () => {
    expect(comparaisonPrecedent({ du: 20, a_temps_pct: null, precedent_a_temps_pct: 80 })).toBe(null)
    expect(comparaisonPrecedent({ du: 20, a_temps_pct: 80, precedent_a_temps_pct: null })).toBe(null)
    expect(comparaisonPrecedent(VIDE.verdict)).toBe(null)
  })
})

describe('libelleJour (nom accessible d\'une case)', () => {
  const jour = (surcharge) => ({
    date: '2026-09-29', ouvre: true, aujourdhui: false, du: 0, a_temps: 0, en_retard: 0, sautees: 0, ouvert: 0,
    etat: 'vide', ...surcharge,
  })

  it('les compteurs non nuls seulement, dans l\'ordre dues / à temps / traitées en retard / sautées / ouvertes', () => {
    expect(libelleJour(jour({
      du: 9, a_temps: 4, en_retard: 2, sautees: 1, ouvert: 2,
    }))).toBe('mardi 29 septembre : 9 dues, 4 à temps, 2 traitées en retard, 1 sautée, 2 encore ouvertes')
    expect(libelleJour(jour({ du: 1, ouvert: 1 }))).toBe('mardi 29 septembre : 1 due, 1 encore ouverte')
  })

  it('rien de dû, jour non ouvré, aujourd\'hui', () => {
    expect(libelleJour(jour({}))).toBe('mardi 29 septembre : rien de dû')
    expect(libelleJour(jour({ ouvre: false })))
      .toBe('mardi 29 septembre (jour non ouvré) : rien de dû')
    expect(libelleJour(jour({ aujourdhui: true, du: 2, ouvert: 2 })))
      .toBe('mardi 29 septembre (aujourd\'hui) : 2 dues, 2 encore ouvertes')
  })
})

describe('rappels posés à la main et repère par type (clés servies)', () => {
  it('« dont N rappels posés à la main », accordé ; rien si le nombre est nul, absent ou non entier', () => {
    expect(dontRappelsManuels(1)).toBe('dont 1 rappel posé à la main')
    expect(dontRappelsManuels(116)).toBe('dont 116 rappels posés à la main')
    for (const n of [0, null, undefined, '3', 2.5, -1]) expect(dontRappelsManuels(n)).toBe('')
  })

  it('L5S-164 sous le seuil du serveur : un compte, jamais un pourcentage', () => {
    const ligne = { du: 14, a_temps: 12, a_temps_pct: 85.7, repere: { cas: 14, precedent: 80.0, assez_de_cas: false } }
    expect(repereDuType(ligne)).toBe('12 sur 14 à temps')
    expect(repereDuType(ligne)).not.toMatch(/%/)
  })

  it('L5S-164 assez de cas : le pourcentage, puis la période d’avant quand elle est servie', () => {
    const ligne = { du: 40, a_temps: 30, a_temps_pct: 75, repere: { cas: 40, precedent: 80, assez_de_cas: true } }
    expect(repereDuType(ligne)).toBe('75 % à temps, période d’avant : 80 %')
    expect(repereDuType({ ...ligne, repere: { ...ligne.repere, precedent: null } })).toBe('75 % à temps')
    // Pourcentage non servi : le compte, jamais un pourcentage calculé ici.
    expect(repereDuType({ ...ligne, a_temps_pct: null })).toBe('30 sur 40 à temps')
  })

  it('L5S-164 sans repère servi : rien', () => {
    expect(repereDuType({ du: 40, a_temps: 30, a_temps_pct: 75 })).toBeNull()
    expect(repereDuType(undefined)).toBeNull()
  })
})

describe('seuil et MOTS_NIVEAU', () => {
  it('seuil : le nombre SERVI, sinon null (jamais un défaut écrit ici)', () => {
    expect(seuil(CONTROLE.seuils, 'reports_min')).toBe(2)
    expect(seuil({ reports_min: 0 }, 'reports_min')).toBe(0)
    expect(seuil({}, 'reports_min')).toBe(null)
    expect(seuil(undefined, 'reports_min')).toBe(null)
    expect(seuil({ reports_min: 'deux' }, 'reports_min')).toBe(null)
  })

  it('MOTS_NIVEAU : les quatre mots du verdict', () => {
    expect(MOTS_NIVEAU).toEqual({
      ok: 'Tout est à jour',
      attention: 'À surveiller',
      alerte: 'Action requise',
      vide: 'Pas encore de données',
    })
  })
})

describe('lignesLecture (« Comment lire ce bloc »)', () => {
  it('sept lignes, dans l\'ordre : cinq mots définis puis deux phrases', () => {
    const lignes = lignesLecture(CONTROLE.seuils)
    expect(lignes.map((l) => l.cle)).toEqual([
      'a_temps', 'en_retard', 'sautee', 'ouvert', 'reportee', 'jours_non_comptes', 'niveaux',
    ])
    expect(lignes.map((l) => l.terme)).toEqual([
      'À temps', 'Traitée en retard', 'Sautée', 'Toujours en retard', 'Reportée', null, null,
    ])
  })

  it('la dernière ligne cite les seuils SERVIS, avec l\'accord de « jour ouvré »', () => {
    const niveaux = (seuils) => lignesLecture(seuils).find((l) => l.cle === 'niveaux').texte
    expect(niveaux(CONTROLE.seuils)).toBe(
      '« Action requise » : un retard de 2 jours ouvrés ou plus, une fiche sans prochaine étape '
      + 'ou un premier contact hors délai. « À surveiller » : un retard, une tâche en attente '
      + 'depuis 2 jours ouvrés, ou une étape reportée 2 fois.')
    expect(niveaux({ retard_alerte_jours: 1, tache_attente_jours: 5, reports_min: 3 })).toBe(
      '« Action requise » : un retard de 1 jour ouvré ou plus, une fiche sans prochaine étape '
      + 'ou un premier contact hors délai. « À surveiller » : un retard, une tâche en attente '
      + 'depuis 5 jours ouvrés, ou une étape reportée 3 fois.')
  })

  it('un seuil qui manque (ou un bloc `seuils` absent) : la dernière ligne n\'est pas affichée', () => {
    expect(lignesLecture(CONTROLE.seuils)).toHaveLength(7)
    expect(lignesLecture({ ...CONTROLE.seuils, reports_min: null })).toHaveLength(6)
    expect(lignesLecture({ retard_alerte_jours: 2, tache_attente_jours: 2 })).toHaveLength(6)
    expect(lignesLecture(undefined)).toHaveLength(6)
    expect(lignesLecture(null).some((l) => l.cle === 'niveaux')).toBe(false)
  })

  it('les six premières lignes n\'écrivent aucun nombre', () => {
    lignesLecture(undefined).forEach((l) => expect(l.texte, l.cle).not.toMatch(/\d/))
  })
})

describe('phraseAnnulees (étapes retirées du plan par le moteur)', () => {
  it('accordée : 1 étape annulée, 3 étapes annulées — toujours « hors compte »', () => {
    expect(phraseAnnulees(1)).toBe('1 étape annulée par le moteur — hors compte')
    expect(phraseAnnulees(2)).toBe('2 étapes annulées par le moteur — hors compte')
    expect(phraseAnnulees(12)).toBe('12 étapes annulées par le moteur — hors compte')
  })
})

describe('lecture de la table du parcours', () => {
  it('nomType lit la table, jamais une liste écrite ici', () => {
    const devis = PARCOURS.etapes.find((t) => t.id === 'devis')
    expect(nomType('devis')).toBe(devis.nom)
  })

  it('un type absent de la table : l\'identifiant tel quel, jamais un blanc ; vide → vide', () => {
    expect(nomType('type_inconnu')).toBe('type_inconnu')
    expect(nomType('')).toBe('')
    expect(nomType(undefined)).toBe('')
  })

})

/* Les réponses que la table propose sur une étape d'APPEL (`reponses` +
   `reponses_appel`, même normalisation que l'écran) et qui portent une clé. */
const typeParcours = (id) => PARCOURS.etapes.find((t) => t.id === id)
const porteuses = (typeId, cle) => reponsesDeLEtape(typeParcours(typeId), { canal: 'appel' })
  .filter((r) => r.outcome === cle || r.reponse === cle)

describe('libelleReponse — une réponse qui porte SEULE la clé dit son libellé de la table', () => {
  it('outcome, `reponse` (et non outcome), libellé propre au type', () => {
    // outcome
    expect(porteuses('contact_appel', 'joint')).toHaveLength(1)
    expect(libelleReponse('contact_appel', 'joint')).toBe('Client joint')
    // `reponse` (et non outcome)
    expect(porteuses('contact_appel', 'plus_tard')).toHaveLength(1)
    expect(libelleReponse('contact_appel', 'plus_tard')).toBe('Plus tard — pas maintenant')
    // libellé PROPRE au type, différent du générique (« À rappeler »)
    expect(porteuses('devis', 'rappel')).toHaveLength(1)
    expect(libelleReponse('devis', 'rappel')).toBe('Pas encore — à rappeler le…')
    expect(libelleReponse('contact_appel', 'rappel')).toBe('À rappeler le…')
  })

  it('sans_issue → « Fait », même sur un type que la table ne connaît pas', () => {
    expect(libelleReponse('devis', 'sans_issue')).toBe('Fait')
    expect(libelleReponse('type_inconnu', 'sans_issue')).toBe('Fait')
  })
})

describe('libelleReponse — une clé PARTAGÉE par plusieurs réponses dit le libellé générique de l\'issue', () => {
  it('generique : `non_joint` est portée par cinq réponses d\'appel, le générique l\'emporte', () => {
    // La prémisse, lue dans la table : `reponses_appel` de `generique` (objets
    // `{ modele, effet, suite… }`) porte `non_joint` cinq fois — « Pas de réponse »
    // en tête depuis le 17/11/2026 (la réponse « message seulement » est retirée sur un appel).
    const partagees = porteuses('generique', 'non_joint')
    expect(partagees.map((r) => r.label)).toEqual(
      ['Pas de réponse', 'Répondeur', 'Occupé', 'Numéro invalide', 'A bloqué / signalé'])
    // … le libellé lisible est le générique de l'issue.
    expect(libelleReponse('generique', 'non_joint')).toBe('Pas de réponse')
  })

  it('les types d\'appel dont `non_joint` est partagée disent « Pas de réponse » (comme leur première réponse : un seul libellé depuis le 17/11/2026)', () => {
    ;['contact_appel', 'appel_apres_reponse', 'dernier_appel', 'rappel_convenu',
      'suivi_appel', 'debrief', 'reveil_appel'].forEach((typeId) => {
      expect(porteuses(typeId, 'non_joint').length).toBeGreaterThan(1)
      expect(libelleReponse(typeId, 'non_joint')).toBe('Pas de réponse')
    })
  })

  it('un type où une seule réponse porte la clé garde SON libellé (« Pas encore — à rappeler le… » pour le devis)', () => {
    expect(porteuses('devis', 'rappel')).toHaveLength(1)
    expect(libelleReponse('devis', 'rappel')).toBe('Pas encore — à rappeler le…')
    expect(libelleReponse('devis', 'rappel')).not.toBe(LIBELLES_ISSUE.rappel)
    // « Planifier la visite » : « Pas de réponse » est seule de son issue — son libellé.
    expect(porteuses('planifier', 'non_joint')).toHaveLength(1)
    expect(libelleReponse('planifier', 'non_joint')).toBe('Pas de réponse')
  })

  it('accepte dans `reponses_appel` des identifiants de modèle (chaînes) comme des objets', () => {
    const type = typeParcours('suivi_message')
    expect(type.reponses_appel).toBeUndefined()
    expect(libelleReponse('suivi_message', 'non_joint')).toBe('Pas de réponse')
    type.reponses_appel = ['repondeur', 'occupe'] // identifiants de modèle, sans objet
    try {
      // Quatre réponses partagent maintenant `non_joint` (Pas de réponse, Numéro
      // invalide / pas sur WhatsApp, Répondeur, Occupé) : le générique l'emporte.
      expect(porteuses('suivi_message', 'non_joint')).toHaveLength(4)
      expect(libelleReponse('suivi_message', 'non_joint')).toBe('Pas de réponse')
    } finally {
      delete type.reponses_appel
    }
    expect(libelleReponse('suivi_message', 'non_joint')).toBe('Pas de réponse')
  })

  it('propriété sur TOUTE la table : clé partagée → générique (ou 1er libellé sans générique), clé seule → son libellé', () => {
    PARCOURS.etapes.forEach((type) => {
      const reponses = reponsesDeLEtape(type, { canal: 'appel' })
      const cles = new Set(reponses.flatMap((r) => [r.outcome, r.reponse]).filter(Boolean))
      cles.forEach((cle) => {
        const portees = reponses.filter((r) => r.outcome === cle || r.reponse === cle)
        const attendu = portees.length === 1
          ? portees[0].label
          : (LIBELLES_ISSUE[cle] ?? portees[0].label)
        expect(libelleReponse(type.id, cle), `${type.id} / ${cle}`).toBe(attendu)
      })
    })
  })
})

describe('libelleReponse — clé absente du type : repli générique, sinon la clé', () => {
  it('une issue connue mais que le type ne porte pas, ou un type inconnu, dit le générique', () => {
    expect(porteuses('devis', 'non_joint')).toHaveLength(0)
    expect(libelleReponse('devis', 'non_joint')).toBe('Pas de réponse')
    expect(libelleReponse('type_inconnu', 'joint')).toBe('Client joint')
    expect(libelleReponse(undefined, 'refuse')).toBe('Client refuse')
  })

  it('une clé que personne ne connaît s\'affiche telle quelle', () => {
    expect(libelleReponse('contact_appel', 'rien_de_connu')).toBe('rien_de_connu')
    expect(libelleReponse('type_inconnu', 'rien_de_connu')).toBe('rien_de_connu')
  })
})

describe('LIBELLES_ISSUE — le repli unique', () => {
  // ENF19 — les libellés viennent de la table (test suivant) : ici, les six clés
  // et les deux replis ABRÉGÉS, que la table ne donne qu'en préfixe.
  it('les six issues ; les replis abrégés gardent leur seul verbe', () => {
    expect(Object.keys(LIBELLES_ISSUE).sort()).toEqual(
      ['joint', 'non_joint', 'rappel', 'refuse', 'sans_issue', 'visite_acceptee'])
    expect(LIBELLES_ISSUE.rappel).toBe('À rappeler')
    expect(LIBELLES_ISSUE.sans_issue).toBe('Fait')
  })

  it('reste rattaché à la table du parcours : un libellé qui y change fait rougir ce test', () => {
    const m = PARCOURS.modeles
    expect(LIBELLES_ISSUE.non_joint).toBe(m.pas_de_reponse.label)
    expect(LIBELLES_ISSUE.joint).toBe(m.joint.label)
    expect(LIBELLES_ISSUE.refuse).toBe(m.refus.label)
    expect(LIBELLES_ISSUE.visite_acceptee).toBe(m.visite.label)
    // « À rappeler le… » dans la table (le champ date suit) ; le repli n'en garde que le verbe.
    expect(m.rappel.label.startsWith(LIBELLES_ISSUE.rappel)).toBe(true)
    // « Fait — passer à la suite » dans la table.
    expect(m.fait.label.startsWith(LIBELLES_ISSUE.sans_issue)).toBe(true)
  })

  it('chaque issue de la table a son repli (aucune ne tombe sur la clé brute)', () => {
    const issues = new Set(Object.values(PARCOURS.modeles).map((m) => m.outcome).filter(Boolean))
    issues.forEach((issue) => expect(LIBELLES_ISSUE[issue], issue).toBeTruthy())
  })
})

describe('dureeAttente (attente d\'un lead jamais contacté, sur l\'horloge du délai)', () => {
  it('sous 48 h : en heures, décimale française', () => {
    expect(dureeAttente(27.5)).toBe('27,5 h')
    expect(dureeAttente(24)).toBe('24 h')
    expect(dureeAttente(0)).toBe('0 h')
    expect(dureeAttente(47.9)).toBe('47,9 h')
  })

  it('à partir de 48 h : en jours ouvrés ENTIERS, arrondis vers le bas', () => {
    expect(dureeAttente(48)).toBe('2 jours ouvrés')
    expect(dureeAttente(71.9)).toBe('2 jours ouvrés')
    expect(dureeAttente(72)).toBe('3 jours ouvrés')
    expect(dureeAttente(99.1)).toBe('4 jours ouvrés')
    expect(dureeAttente(120)).toBe('5 jours ouvrés')
  })

  it('absente → « — » (jamais un 0 inventé), y compris une chaîne non numérique', () => {
    expect(dureeAttente(null)).toBe('—')
    expect(dureeAttente(undefined)).toBe('—')
    expect(dureeAttente('n/a')).toBe('—')
  })
})

describe('phrasePremierContact et phraseResultats', () => {
  it('reprend l\'exemple : contactés dans le délai, délai médian (heures ouvrées), plus longue attente', () => {
    expect(phrasePremierContact(CONTROLE.premier_contact)).toBe(
      '8 sur 9 contactés dans le délai (24 h) · délai médian 42 min (heures ouvrées) · plus longue attente : 27,5 h')
  })

  it('une attente de 48 h et plus se dit en jours ouvrés entiers : « 19 sur 23 … 1 h 11 … 4 jours ouvrés »', () => {
    expect(phrasePremierContact({
      nouveaux: 23, dans_le_delai: 19, delai_heures: 24, mediane_minutes: 71, plus_longue_attente_heures: 99.1,
    })).toBe(
      '19 sur 23 contactés dans le délai (24 h) · délai médian 1 h 11 (heures ouvrées) · plus longue attente : 4 jours ouvrés')
  })

  it('accord : « 1 sur 1 contacté » au singulier', () => {
    expect(phrasePremierContact({
      nouveaux: 1, dans_le_delai: 1, delai_heures: 24, mediane_minutes: 5, plus_longue_attente_heures: null,
    })).toBe('1 sur 1 contacté dans le délai (24 h) · délai médian 5 min (heures ouvrées) · aucun lead en attente')
  })

  it('aucun nouveau lead / aucun lead en attente / médiane inconnue', () => {
    expect(phrasePremierContact(VIDE.premier_contact)).toBe('Aucun nouveau lead sur la période.')
    expect(phrasePremierContact({
      ...CONTROLE.premier_contact, mediane_minutes: null, plus_longue_attente_heures: null,
    })).toBe('8 sur 9 contactés dans le délai (24 h) · délai médian — · aucun lead en attente')
  })

  it('résultats : accord au pluriel / singulier', () => {
    expect(phraseResultats(CONTROLE.resultats))
      .toBe('3 visites planifiées · 4 devis envoyés · 1 devis accepté')
    expect(phraseResultats(VIDE.resultats))
      .toBe('0 visite planifiée · 0 devis envoyé · 0 devis accepté')
    expect(phraseResultats({ visites_planifiees: 2, devis_envoyes: 2, devis_acceptes: 2 }))
      .toBe('2 visites planifiées · 2 devis envoyés · 2 devis acceptés')
  })
})
