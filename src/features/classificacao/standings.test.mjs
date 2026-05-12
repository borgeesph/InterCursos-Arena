import assert from "node:assert/strict";
import { calculateStandings, compareStandings, isPlayedMatch } from "./standings.js";

const groups = [{
  name: "A",
  teams: [
    { id: "a", name: "Atlética A" },
    { id: "b", name: "Atlética B" },
    { id: "c", name: "Atlética C" }
  ]
}];

const matches = [
  { group: "A", home: "Atlética A", away: "Atlética B", homeScore: 2, awayScore: 1, status: "finished" },
  { group: "A", home: "Atlética A", away: "Atlética C", homeScore: 0, awayScore: 0, status: "finished" },
  { group: "A", home: "Atlética B", away: "Atlética C", homeScore: null, awayScore: null, status: "scheduled" }
];

assert.equal(isPlayedMatch(matches[0]), true);
assert.equal(isPlayedMatch(matches[2]), false);

const [{ standings }] = calculateStandings(groups, matches);
assert.equal(standings[0].team, "Atlética A");
assert.equal(standings[0].points, 4);
assert.equal(standings[0].wins, 1);
assert.equal(standings[0].pointBalance, 1);
assert.equal(standings[1].team, "Atlética C");
assert.equal(standings[1].points, 1);
assert.equal(standings[2].team, "Atlética B");

assert.equal(compareStandings(
  { team: "A", points: 3, wins: 1, pointBalance: 2, pointsFor: 4 },
  { team: "B", points: 3, wins: 1, pointBalance: 1, pointsFor: 5 }
), -1);

console.log("standings tests passed");
