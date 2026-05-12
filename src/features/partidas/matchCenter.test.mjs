import assert from "node:assert/strict";
import {
  addMatchEvent,
  calculateVolleyballScore,
  EVENT_TYPES,
  finishMatch,
  MATCH_STATUSES,
  openMatch,
  recalculateScoreFromEvents,
  removeMatchEvent,
  startMatch,
  validateLineup
} from "./matchCenter.js";

const teams = { teamAId: "team-a", teamBId: "team-b" };
const lineupPlayers = [
  { athlete_id: "athlete-a", team_id: "team-a", shirt_number: "10" },
  { athlete_id: "athlete-b", team_id: "team-b", shirt_number: "7" }
];

const match = {
  id: "match-1",
  sport: "Futsal",
  status: MATCH_STATUSES.scheduled,
  score_team_a: 0,
  score_team_b: 0
};

const started = startMatch(match, "2026-05-10T10:00:00.000Z");
assert.equal(started.status, MATCH_STATUSES.inProgress);
assert.equal(openMatch(started).match_status, MATCH_STATUSES.inProgress);

const goalResult = addMatchEvent({
  match: started,
  events: [],
  teams,
  role: "organizer",
  lineupPlayers,
  event: {
    id: "event-1",
    team_id: "team-a",
    athlete_id: "athlete-a",
    event_type: EVENT_TYPES.GOAL
  }
});
assert.equal(goalResult.match.score_team_a, 1);
assert.equal(goalResult.match.score_team_b, 0);

const withoutGoal = removeMatchEvent({
  match: started,
  events: goalResult.events,
  eventId: "event-1",
  teams,
  role: "organizer"
});
assert.equal(withoutGoal.match.score_team_a, 0);

assert.throws(() => addMatchEvent({
  match: started,
  events: [],
  teams,
  role: "organizer",
  lineupPlayers,
  event: {
    id: "bad-event",
    team_id: "team-a",
    athlete_id: "athlete-outside",
    event_type: EVENT_TYPES.GOAL
  }
}), /escalação/);

const basketball = recalculateScoreFromEvents({ ...match, sport: "Basquete" }, [{
  sport_type: "Basquete",
  team_id: "team-b",
  athlete_id: "athlete-b",
  event_type: EVENT_TYPES.THREE_POINTS_MADE
}, {
  sport_type: "Basquete",
  team_id: "team-b",
  athlete_id: "athlete-b",
  event_type: EVENT_TYPES.BLOCK
}], teams);
assert.equal(basketball.score_team_b, 3);

let foulEvents = [];
for (let index = 0; index < 5; index += 1) {
  const result = addMatchEvent({
    match: { ...started, sport: "Basquete" },
    events: foulEvents,
    teams,
    role: "organizer",
    lineupPlayers,
    event: {
      id: `foul-${index}`,
      team_id: "team-a",
      athlete_id: "athlete-a",
      event_type: EVENT_TYPES.PERSONAL_FOUL,
      quarter_number: 1
    }
  });
  foulEvents = result.events;
}
assert.equal(foulEvents.some((event) => event.event_type === EVENT_TYPES.FOULED_OUT), true);

const yellowOne = addMatchEvent({
  match: started,
  events: [],
  teams,
  role: "organizer",
  lineupPlayers,
  event: {
    id: "yellow-1",
    team_id: "team-a",
    athlete_id: "athlete-a",
    event_type: EVENT_TYPES.YELLOW_CARD
  }
});
const yellowTwo = addMatchEvent({
  match: started,
  events: yellowOne.events,
  teams,
  role: "organizer",
  lineupPlayers,
  event: {
    id: "yellow-2",
    team_id: "team-a",
    athlete_id: "athlete-a",
    event_type: EVENT_TYPES.YELLOW_CARD
  }
});
assert.equal(yellowTwo.events.some((event) => event.event_type === EVENT_TYPES.RED_CARD && event.metadata_json?.automatic), true);

const volleyEvents = Array.from({ length: 25 }, (_, index) => ({
  id: `volley-a-${index}`,
  match_id: "match-volley",
  sport_type: "Vôlei",
  team_id: "team-a",
  athlete_id: "athlete-a",
  event_type: EVENT_TYPES.POINT,
  set_number: 1
})).concat(Array.from({ length: 23 }, (_, index) => ({
  id: `volley-b-${index}`,
  match_id: "match-volley",
  sport_type: "Vôlei",
  team_id: "team-b",
  athlete_id: "athlete-b",
  event_type: EVENT_TYPES.POINT,
  set_number: 1
})));
const volleyScore = calculateVolleyballScore(volleyEvents, teams);
assert.equal(volleyScore.sets[0].winner_team_id, "team-a");
assert.equal(volleyScore.score_team_a, 1);

const lineupValidation = validateLineup({
  lineup: {
    players: [
      { athlete_id: "athlete-a", shirt_number: "9" },
      { athlete_id: "athlete-b", shirt_number: "9" }
    ]
  },
  allowedAthleteIds: ["athlete-a", "athlete-b"]
});
assert.equal(lineupValidation.valid, false);
assert.match(lineupValidation.errors.join(" "), /camisa/);

const closed = finishMatch(started);
assert.throws(() => addMatchEvent({
  match: closed,
  events: [],
  teams,
  role: "organizer",
  lineupPlayers,
  event: {
    id: "event-2",
    team_id: "team-a",
    athlete_id: "athlete-a",
    event_type: EVENT_TYPES.GOAL
  }
}), /não aceita/);

console.log("matchCenter tests passed");
