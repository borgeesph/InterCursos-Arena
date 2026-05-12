export const MATCH_STATUSES = {
  scheduled: "AGENDADA",
  inProgress: "EM_ANDAMENTO",
  closed: "ENCERRADA",
  review: "EM_REVISAO",
  homologated: "HOMOLOGADA",
  canceled: "CANCELADA",
  walkover: "W.O."
};

export const SCORE_SOURCES = {
  events: "EVENTS",
  manual: "MANUAL"
};

export const EVENT_TYPES = {
  GOAL: "GOAL",
  ASSIST: "ASSIST",
  OWN_GOAL: "OWN_GOAL",
  YELLOW_CARD: "YELLOW_CARD",
  RED_CARD: "RED_CARD",
  FOUL: "FOUL",
  PENALTY_GOAL: "PENALTY_GOAL",
  PENALTY_MISS: "PENALTY_MISS",
  SAVE: "SAVE",
  SUBSTITUTION: "SUBSTITUTION",
  INJURY: "INJURY",
  TIMEOUT: "TIMEOUT",
  MVP: "MVP",
  OBSERVATION: "OBSERVATION",
  FREE_THROW_MADE: "FREE_THROW_MADE",
  FREE_THROW_MISSED: "FREE_THROW_MISSED",
  TWO_POINTS_MADE: "TWO_POINTS_MADE",
  TWO_POINTS_MISSED: "TWO_POINTS_MISSED",
  THREE_POINTS_MADE: "THREE_POINTS_MADE",
  THREE_POINTS_MISSED: "THREE_POINTS_MISSED",
  REBOUND: "REBOUND",
  STEAL: "STEAL",
  BLOCK: "BLOCK",
  TURNOVER: "TURNOVER",
  PERSONAL_FOUL: "PERSONAL_FOUL",
  TECHNICAL_FOUL: "TECHNICAL_FOUL",
  UNSPORTSMANLIKE_FOUL: "UNSPORTSMANLIKE_FOUL",
  FOULED_OUT: "FOULED_OUT",
  POINT: "POINT",
  ACE: "ACE",
  ATTACK_POINT: "ATTACK_POINT",
  SERVICE_ERROR: "SERVICE_ERROR",
  ATTACK_ERROR: "ATTACK_ERROR",
  RECEPTION_ERROR: "RECEPTION_ERROR",
  SET_WIN: "SET_WIN",
  WARNING: "WARNING",
  PENALTY: "PENALTY"
};

export const SPORT_EVENT_TYPES = {
  Futsal: [
    EVENT_TYPES.GOAL,
    EVENT_TYPES.ASSIST,
    EVENT_TYPES.OWN_GOAL,
    EVENT_TYPES.YELLOW_CARD,
    EVENT_TYPES.RED_CARD,
    EVENT_TYPES.FOUL,
    EVENT_TYPES.PENALTY_GOAL,
    EVENT_TYPES.PENALTY_MISS,
    EVENT_TYPES.SAVE,
    EVENT_TYPES.SUBSTITUTION,
    EVENT_TYPES.INJURY,
    EVENT_TYPES.TIMEOUT,
    EVENT_TYPES.MVP,
    EVENT_TYPES.OBSERVATION
  ],
  Basquete: [
    EVENT_TYPES.FREE_THROW_MADE,
    EVENT_TYPES.FREE_THROW_MISSED,
    EVENT_TYPES.TWO_POINTS_MADE,
    EVENT_TYPES.TWO_POINTS_MISSED,
    EVENT_TYPES.THREE_POINTS_MADE,
    EVENT_TYPES.THREE_POINTS_MISSED,
    EVENT_TYPES.REBOUND,
    EVENT_TYPES.ASSIST,
    EVENT_TYPES.STEAL,
    EVENT_TYPES.BLOCK,
    EVENT_TYPES.TURNOVER,
    EVENT_TYPES.PERSONAL_FOUL,
    EVENT_TYPES.TECHNICAL_FOUL,
    EVENT_TYPES.UNSPORTSMANLIKE_FOUL,
    EVENT_TYPES.FOULED_OUT,
    EVENT_TYPES.TIMEOUT,
    EVENT_TYPES.MVP,
    EVENT_TYPES.OBSERVATION
  ],
  "Vôlei": [
    EVENT_TYPES.POINT,
    EVENT_TYPES.ACE,
    EVENT_TYPES.BLOCK,
    EVENT_TYPES.ATTACK_POINT,
    EVENT_TYPES.SERVICE_ERROR,
    EVENT_TYPES.ATTACK_ERROR,
    EVENT_TYPES.RECEPTION_ERROR,
    EVENT_TYPES.SET_WIN,
    EVENT_TYPES.TIMEOUT,
    EVENT_TYPES.SUBSTITUTION,
    EVENT_TYPES.WARNING,
    EVENT_TYPES.PENALTY,
    EVENT_TYPES.RED_CARD,
    EVENT_TYPES.MVP,
    EVENT_TYPES.OBSERVATION
  ]
};

const LOCKED_STATUSES = new Set([
  MATCH_STATUSES.closed,
  MATCH_STATUSES.homologated,
  MATCH_STATUSES.canceled,
  MATCH_STATUSES.walkover
]);

const ATHLETE_OPTIONAL_EVENTS = new Set([
  EVENT_TYPES.OBSERVATION,
  EVENT_TYPES.TIMEOUT
]);

const BLOCKING_EVENTS = new Set([
  EVENT_TYPES.RED_CARD,
  EVENT_TYPES.FOULED_OUT
]);

function normalizeSport(sport = "Futsal") {
  if (sport === "Volei") return "Vôlei";
  return sport || "Futsal";
}

function currentMatchStatus(match = {}) {
  return match.match_status || match.status || MATCH_STATUSES.scheduled;
}

function uniqueErrors(errors) {
  return [...new Set(errors.filter(Boolean))];
}

export function canEditMatch({ role, match }) {
  return role === "organizer" && !LOCKED_STATUSES.has(currentMatchStatus(match));
}

export function getEventTypesForSport(sport) {
  return SPORT_EVENT_TYPES[normalizeSport(sport)] || SPORT_EVENT_TYPES.Futsal;
}

export const eventTypesForSport = getEventTypesForSport;

export function eventRequiresAthlete(type) {
  return !ATHLETE_OPTIONAL_EVENTS.has(type);
}

export function startMatch(match, now = new Date().toISOString()) {
  if (LOCKED_STATUSES.has(currentMatchStatus(match))) {
    throw new Error("Partida encerrada ou homologada não pode ser iniciada.");
  }
  return {
    ...match,
    status: MATCH_STATUSES.inProgress,
    match_status: MATCH_STATUSES.inProgress,
    startedAt: match.startedAt || now,
    updatedAt: now
  };
}

export function openMatch(match) {
  return {
    ...match,
    status: currentMatchStatus(match),
    match_status: currentMatchStatus(match)
  };
}

export function finishMatch(match, now = new Date().toISOString()) {
  return {
    ...match,
    status: MATCH_STATUSES.closed,
    match_status: MATCH_STATUSES.closed,
    finishedAt: match.finishedAt || now,
    updatedAt: now
  };
}

export function homologateMatch(match, now = new Date().toISOString()) {
  if (currentMatchStatus(match) !== MATCH_STATUSES.closed) {
    throw new Error("Somente partidas encerradas podem ser homologadas.");
  }
  return {
    ...match,
    status: MATCH_STATUSES.homologated,
    match_status: MATCH_STATUSES.homologated,
    homologatedAt: match.homologatedAt || now,
    updatedAt: now
  };
}

export function eventPoints(event, teams = {}) {
  const type = event.event_type || event.eventType;
  const teamId = event.team_id || event.teamId;
  const opponentId = teamId === teams.teamAId ? teams.teamBId : teams.teamAId;
  const sport = normalizeSport(event.sport_type || event.sport || "");

  if ([EVENT_TYPES.GOAL, EVENT_TYPES.PENALTY_GOAL].includes(type)) {
    return { teamId, value: 1 };
  }

  if (type === EVENT_TYPES.OWN_GOAL) {
    return { teamId: opponentId, value: 1 };
  }

  if (type === EVENT_TYPES.FREE_THROW_MADE) return { teamId, value: 1 };
  if (type === EVENT_TYPES.TWO_POINTS_MADE) return { teamId, value: 2 };
  if (type === EVENT_TYPES.THREE_POINTS_MADE) return { teamId, value: 3 };

  if ([EVENT_TYPES.POINT, EVENT_TYPES.ACE, EVENT_TYPES.ATTACK_POINT].includes(type) || (type === EVENT_TYPES.BLOCK && sport !== "Basquete")) {
    return { teamId, value: Number(event.value) || 1 };
  }

  if ([EVENT_TYPES.SERVICE_ERROR, EVENT_TYPES.ATTACK_ERROR, EVENT_TYPES.RECEPTION_ERROR, EVENT_TYPES.PENALTY, EVENT_TYPES.RED_CARD].includes(type)) {
    return { teamId: opponentId, value: Number(event.value) || 1 };
  }

  return null;
}

function scoreWinner(score, teams) {
  if (score.score_team_a > score.score_team_b) return teams.teamAId || null;
  if (score.score_team_b > score.score_team_a) return teams.teamBId || null;
  return null;
}

export function calculateFutsalScore(events = [], teams = {}) {
  const score = {
    score_team_a: 0,
    score_team_b: 0,
    winner_team_id: null,
    score_source: SCORE_SOURCES.events
  };

  events.filter((event) => [EVENT_TYPES.GOAL, EVENT_TYPES.OWN_GOAL, EVENT_TYPES.PENALTY_GOAL].includes(event.event_type || event.eventType)).forEach((event) => {
    const points = eventPoints(event, teams);
    if (!points?.teamId) return;
    if (points.teamId === teams.teamAId) score.score_team_a += points.value;
    if (points.teamId === teams.teamBId) score.score_team_b += points.value;
  });

  score.winner_team_id = scoreWinner(score, teams);
  return score;
}

export function calculateBasketballScore(events = [], teams = {}) {
  const score = {
    score_team_a: 0,
    score_team_b: 0,
    winner_team_id: null,
    score_source: SCORE_SOURCES.events
  };

  events.forEach((event) => {
    const points = eventPoints(event, teams);
    if (!points?.teamId) return;
    if (points.teamId === teams.teamAId) score.score_team_a += points.value;
    if (points.teamId === teams.teamBId) score.score_team_b += points.value;
  });

  score.winner_team_id = scoreWinner(score, teams);
  return score;
}

export function calculateVolleyballScore(events = [], teams = {}) {
  const sets = new Map();

  events.forEach((event) => {
    const type = event.event_type || event.eventType;
    if (type === EVENT_TYPES.SET_WIN) {
      const setNumber = Number(event.set_number || event.setNumber || 1);
      const current = sets.get(setNumber) || {
        set_number: setNumber,
        team_a_points: 0,
        team_b_points: 0,
        winner_team_id: null,
        status: "EM_ANDAMENTO"
      };
      current.winner_team_id = event.team_id;
      current.status = "ENCERRADO";
      sets.set(setNumber, current);
      return;
    }

    const points = eventPoints(event, teams);
    if (!points?.teamId) return;
    const setNumber = Number(event.set_number || event.setNumber || 1);
    const current = sets.get(setNumber) || {
      set_number: setNumber,
      team_a_points: 0,
      team_b_points: 0,
      winner_team_id: null,
      status: "EM_ANDAMENTO"
    };
    if (points.teamId === teams.teamAId) current.team_a_points += points.value;
    if (points.teamId === teams.teamBId) current.team_b_points += points.value;

    const target = setNumber >= 5 ? 15 : 25;
    const diff = Math.abs(current.team_a_points - current.team_b_points);
    if ((current.team_a_points >= target || current.team_b_points >= target) && diff >= 2) {
      current.winner_team_id = current.team_a_points > current.team_b_points ? teams.teamAId : teams.teamBId;
      current.status = "ENCERRADO";
    }
    sets.set(setNumber, current);
  });

  const matchSets = [...sets.values()].sort((a, b) => a.set_number - b.set_number);
  const score = matchSets.reduce((acc, set) => {
    if (set.winner_team_id === teams.teamAId) acc.score_team_a += 1;
    if (set.winner_team_id === teams.teamBId) acc.score_team_b += 1;
    return acc;
  }, {
    score_team_a: 0,
    score_team_b: 0,
    winner_team_id: null,
    score_source: SCORE_SOURCES.events,
    sets: matchSets
  });

  if (score.score_team_a >= 2 || score.score_team_b >= 2) {
    score.winner_team_id = score.score_team_a > score.score_team_b ? teams.teamAId : teams.teamBId;
  }

  return score;
}

export function recalculateScoreFromEvents(match, events = [], teams = {}) {
  const sport = normalizeSport(match?.sport || match?.sport_type);
  const score = sport === "Vôlei"
    ? calculateVolleyballScore(events, teams)
    : sport === "Basquete"
      ? calculateBasketballScore(events, teams)
      : calculateFutsalScore(events, teams);

  return {
    ...match,
    ...score,
    score_source: SCORE_SOURCES.events
  };
}

export function validateLineup({
  lineup,
  allowedAthleteIds = [],
  athleteEligibilityById = () => ({ eligible: true }),
  suspendedAthleteIds = []
}) {
  const errors = [];
  const players = lineup?.players || [];
  const shirtNumbers = new Map();

  players.forEach((player) => {
    if (!allowedAthleteIds.includes(player.athlete_id)) {
      errors.push("Atleta de outro time não pode ser escalado.");
    }
    if (suspendedAthleteIds.includes(player.athlete_id)) {
      errors.push("Atleta suspenso não pode ser escalado.");
    }
    const eligibility = athleteEligibilityById(player.athlete_id);
    if (!eligibility?.eligible) {
      errors.push("Atleta irregular não pode ser escalado.");
    }
    const shirtNumber = String(player.shirt_number || "").trim();
    if (shirtNumber) {
      if (shirtNumbers.has(shirtNumber)) {
        errors.push("Número de camisa não pode repetir dentro do mesmo time.");
      }
      shirtNumbers.set(shirtNumber, player.athlete_id);
    }
  });

  return {
    valid: errors.length === 0,
    errors: uniqueErrors(errors)
  };
}

export function submitLineup({ lineup, role, now = new Date().toISOString() }) {
  if (!["organizer", "sportsDirector"].includes(role)) {
    throw new Error("Este perfil não pode enviar escalação.");
  }
  return {
    ...lineup,
    status: role === "organizer" ? "CONFIRMADA" : "SUGERIDA",
    submitted_at: now,
    updated_at: now
  };
}

function athleteBlockedInMatch(events = [], athleteId) {
  return events.some((event) => event.athlete_id === athleteId && BLOCKING_EVENTS.has(event.event_type));
}

export function validateMatchEvent({ match, event, lineupPlayers = [], events = [], role }) {
  const errors = [];
  const type = event.event_type || event.eventType;
  const sport = normalizeSport(match?.sport || match?.sport_type);

  if (!canEditMatch({ role, match })) {
    errors.push("Esta partida não aceita novos eventos com este perfil ou status.");
  }
  if (!getEventTypesForSport(sport).includes(type)) {
    errors.push("Evento incompatível com a modalidade da partida.");
  }
  if (eventRequiresAthlete(type)) {
    if (!event.athlete_id) {
      errors.push("Informe o atleta do evento.");
    } else if (!lineupPlayers.some((player) => player.athlete_id === event.athlete_id && player.team_id === event.team_id)) {
      errors.push("Atleta precisa estar na escalação do time para receber evento.");
    } else if (athleteBlockedInMatch(events, event.athlete_id)) {
      errors.push("Atleta expulso ou excluído não pode receber novos eventos.");
    }
  }
  if (sport === "Vôlei" && eventPoints(event, {}) && !event.set_number) {
    errors.push("Ponto de vôlei deve estar vinculado a um set.");
  }
  if (sport === "Basquete" && [EVENT_TYPES.FREE_THROW_MADE, EVENT_TYPES.TWO_POINTS_MADE, EVENT_TYPES.THREE_POINTS_MADE].includes(type)) {
    const expected = {
      [EVENT_TYPES.FREE_THROW_MADE]: 1,
      [EVENT_TYPES.TWO_POINTS_MADE]: 2,
      [EVENT_TYPES.THREE_POINTS_MADE]: 3
    }[type];
    if (Number(event.value || expected) !== expected) {
      errors.push("Ponto de basquete deve ter valor 1, 2 ou 3 conforme o evento.");
    }
  }
  if (sport === "Futsal" && [EVENT_TYPES.GOAL, EVENT_TYPES.OWN_GOAL, EVENT_TYPES.PENALTY_GOAL].includes(type) && Number(event.value || 1) !== 1) {
    errors.push("Gol de futsal deve valer 1.");
  }

  return {
    valid: errors.length === 0,
    errors: uniqueErrors(errors)
  };
}

export function applyAutomaticEvents(events = [], { match, now = new Date().toISOString() } = {}) {
  const nextEvents = [...events];
  const last = nextEvents[nextEvents.length - 1];
  if (!last?.athlete_id) return nextEvents;

  const sport = normalizeSport(match?.sport || match?.sport_type);
  const athleteEvents = nextEvents.filter((event) => event.athlete_id === last.athlete_id && event.match_id === last.match_id);

  const redAlreadyExists = athleteEvents.some((event) => event.event_type === EVENT_TYPES.RED_CARD);
  const yellowCount = athleteEvents.filter((event) => event.event_type === EVENT_TYPES.YELLOW_CARD).length;
  if (sport === "Futsal" && yellowCount >= 2 && !redAlreadyExists) {
    nextEvents.push({
      id: `${last.id}-auto-red`,
      match_id: last.match_id,
      sport_type: "Futsal",
      team_id: last.team_id,
      athlete_id: last.athlete_id,
      event_type: EVENT_TYPES.RED_CARD,
      minute: last.minute,
      value: "",
      description: "Vermelho automático por segundo cartão amarelo.",
      metadata_json: { automatic: true, sourceEventId: last.id },
      created_by: last.created_by,
      created_at: now,
      updated_at: now
    });
  }

  const fouledOutAlreadyExists = athleteEvents.some((event) => event.event_type === EVENT_TYPES.FOULED_OUT);
  const personalFouls = athleteEvents.filter((event) => event.event_type === EVENT_TYPES.PERSONAL_FOUL).length;
  if (sport === "Basquete" && personalFouls >= 5 && !fouledOutAlreadyExists) {
    nextEvents.push({
      id: `${last.id}-auto-fouled-out`,
      match_id: last.match_id,
      sport_type: "Basquete",
      team_id: last.team_id,
      athlete_id: last.athlete_id,
      event_type: EVENT_TYPES.FOULED_OUT,
      quarter_number: last.quarter_number,
      value: "",
      description: "Atleta excluído por atingir 5 faltas pessoais.",
      metadata_json: { automatic: true, sourceEventId: last.id },
      created_by: last.created_by,
      created_at: now,
      updated_at: now
    });
  }

  return nextEvents;
}

export function addMatchEvent({ match, events = [], event, teams, role, lineupPlayers = [], now = new Date().toISOString() }) {
  const validation = validateMatchEvent({ match, event, lineupPlayers, events, role });
  if (!validation.valid) {
    throw new Error(validation.errors.join(" "));
  }

  const points = eventPoints(event, teams);
  const normalized = {
    id: event.id,
    match_id: match.id,
    modality_id: event.modality_id || match.modality_id || "",
    sport_type: normalizeSport(match.sport || event.sport_type),
    team_id: event.team_id,
    athlete_id: event.athlete_id || "",
    related_athlete_id: event.related_athlete_id || "",
    event_type: event.event_type,
    period: event.period || "",
    minute: event.minute || "",
    set_number: event.set_number || "",
    quarter_number: event.quarter_number || "",
    value: event.value || points?.value || "",
    description: event.description || "",
    metadata_json: event.metadata_json || {},
    created_by: event.created_by || "",
    created_at: now,
    updated_at: now
  };

  const nextEvents = applyAutomaticEvents([...events, normalized], { match, teams, now });
  return {
    events: nextEvents,
    match: recalculateScoreFromEvents(match, nextEvents, teams),
    event: normalized,
    automaticEvents: nextEvents.slice(events.length + 1)
  };
}

export function removeMatchEvent({ match, events = [], eventId, teams, role }) {
  if (!canEditMatch({ role, match })) {
    throw new Error("Esta partida não aceita remoção de eventos com este perfil ou status.");
  }
  const nextEvents = events.filter((event) => event.id !== eventId && event.metadata_json?.sourceEventId !== eventId);
  return {
    events: nextEvents,
    match: recalculateScoreFromEvents(match, nextEvents, teams)
  };
}

export function applyAutomaticPenalties(events = [], { match, existingPenalties = [], appliedBy = "", now = new Date().toISOString() } = {}) {
  const penalties = [...existingPenalties];
  events.forEach((event) => {
    if (![EVENT_TYPES.RED_CARD, EVENT_TYPES.FOULED_OUT].includes(event.event_type)) return;
    const exists = penalties.some((penalty) => penalty.match_id === event.match_id && penalty.athlete_id === event.athlete_id && penalty.source_event_id === event.id);
    if (exists) return;
    penalties.push({
      id: `pen-${event.id}`,
      match_id: event.match_id,
      athlete_id: event.athlete_id,
      team_id: event.team_id,
      penalty_type: event.event_type === EVENT_TYPES.RED_CARD ? "EXPULSAO" : "EXCLUSAO_PARTIDA",
      reason: event.description || (event.event_type === EVENT_TYPES.RED_CARD ? "Cartão vermelho" : "Limite de faltas"),
      suspension_matches: event.event_type === EVENT_TYPES.RED_CARD && normalizeSport(match?.sport || match?.sport_type) === "Futsal" ? 1 : 0,
      source_event_id: event.id,
      applied_by: appliedBy,
      created_at: now
    });
  });
  return penalties;
}

export function calculateAthleteStats(events = []) {
  return events.reduce((stats, event) => {
    const athleteId = event.athlete_id || event.athleteId;
    if (!athleteId) return stats;
    const current = stats[athleteId] || {
      goals: 0,
      assists: 0,
      points: 0,
      rebounds: 0,
      blocks: 0,
      steals: 0,
      fouls: 0,
      yellow_cards: 0,
      red_cards: 0,
      aces: 0,
      attack_points: 0,
      service_errors: 0,
      attack_errors: 0,
      sets_won: 0
    };
    const type = event.event_type || event.eventType;
    if ([EVENT_TYPES.GOAL, EVENT_TYPES.PENALTY_GOAL].includes(type)) current.goals += 1;
    if (type === EVENT_TYPES.ASSIST) current.assists += 1;
    if ([EVENT_TYPES.POINT, EVENT_TYPES.ACE, EVENT_TYPES.ATTACK_POINT].includes(type) || (type === EVENT_TYPES.BLOCK && normalizeSport(event.sport_type || event.sport) !== "Basquete")) current.points += 1;
    if ([EVENT_TYPES.FREE_THROW_MADE, EVENT_TYPES.TWO_POINTS_MADE, EVENT_TYPES.THREE_POINTS_MADE].includes(type)) current.points += eventPoints(event, {})?.value || 0;
    if ([EVENT_TYPES.FOUL, EVENT_TYPES.PERSONAL_FOUL, EVENT_TYPES.TECHNICAL_FOUL, EVENT_TYPES.UNSPORTSMANLIKE_FOUL].includes(type)) current.fouls += 1;
    if (type === EVENT_TYPES.REBOUND) current.rebounds += 1;
    if (type === EVENT_TYPES.BLOCK) current.blocks += 1;
    if (type === EVENT_TYPES.STEAL) current.steals += 1;
    if (type === EVENT_TYPES.YELLOW_CARD) current.yellow_cards += 1;
    if (type === EVENT_TYPES.RED_CARD) current.red_cards += 1;
    if (type === EVENT_TYPES.ACE) current.aces += 1;
    if (type === EVENT_TYPES.ATTACK_POINT) current.attack_points += 1;
    if (type === EVENT_TYPES.SERVICE_ERROR) current.service_errors += 1;
    if (type === EVENT_TYPES.ATTACK_ERROR) current.attack_errors += 1;
    if (type === EVENT_TYPES.SET_WIN) current.sets_won += 1;
    stats[athleteId] = current;
    return stats;
  }, {});
}

export function calculateTeamStats(events = [], teams = {}, matchScore = {}) {
  const initial = [teams.teamAId, teams.teamBId].filter(Boolean).reduce((acc, teamId) => ({
    ...acc,
    [teamId]: {
      points: 0,
      goals: 0,
      fouls: 0,
      yellow_cards: 0,
      red_cards: 0,
      sets_won: 0
    }
  }), {});

  const stats = events.reduce((acc, event) => {
    const teamId = event.team_id;
    if (!teamId) return acc;
    const current = acc[teamId] || {
      points: 0,
      goals: 0,
      fouls: 0,
      yellow_cards: 0,
      red_cards: 0,
      sets_won: 0
    };
    const type = event.event_type;
    const points = eventPoints(event, teams);
    if (points?.teamId) {
      const pointOwner = acc[points.teamId] || current;
      pointOwner.points += points.value;
      acc[points.teamId] = pointOwner;
    }
    if ([EVENT_TYPES.GOAL, EVENT_TYPES.PENALTY_GOAL].includes(type)) current.goals += 1;
    if ([EVENT_TYPES.FOUL, EVENT_TYPES.PERSONAL_FOUL, EVENT_TYPES.TECHNICAL_FOUL, EVENT_TYPES.UNSPORTSMANLIKE_FOUL].includes(type)) current.fouls += 1;
    if (type === EVENT_TYPES.YELLOW_CARD) current.yellow_cards += 1;
    if (type === EVENT_TYPES.RED_CARD) current.red_cards += 1;
    acc[teamId] = current;
    return acc;
  }, initial);

  (matchScore.sets || []).forEach((set) => {
    if (set.winner_team_id && stats[set.winner_team_id]) stats[set.winner_team_id].sets_won += 1;
  });

  return stats;
}

export function generateDigitalScoresheet({
  championshipName,
  match,
  events = [],
  lineups = [],
  penalties = [],
  auditLogs = []
}) {
  return {
    championshipName,
    matchId: match.id,
    modalityId: match.modality_id || "",
    sport: normalizeSport(match.sport || match.sport_type),
    stage: match.stage || "Fase de grupos",
    group: match.group || "",
    scheduledAt: match.scheduled_at || "",
    location: match.location || "",
    refereeName: match.referee_name || "",
    status: currentMatchStatus(match),
    teams: [match.home, match.away],
    score: `${match.score_team_a ?? match.homeScore ?? 0} x ${match.score_team_b ?? match.awayScore ?? 0}`,
    scoreSource: match.score_source || SCORE_SOURCES.manual,
    manualScoreReason: match.manual_score_reason || "",
    winnerTeamId: match.winner_team_id || null,
    lineups,
    events,
    penalties,
    auditLogs,
    generatedAt: new Date().toISOString()
  };
}
