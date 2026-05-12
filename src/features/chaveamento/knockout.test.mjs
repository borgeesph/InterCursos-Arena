import assert from "node:assert/strict";
import {
  advanceKnockoutBracket,
  buildSeedOrder,
  generateKnockoutBracket,
  getBracketRounds,
  getKnockoutChampion,
  getQualifiedTeams,
  isGroupStageComplete,
  updateKnockoutMatchScore
} from "./knockout.js";

const matches = [
  { status: "finished", homeScore: 1, awayScore: 0 },
  { status: "finished", homeScore: 2, awayScore: 2 }
];

assert.equal(isGroupStageComplete(matches), true);
assert.equal(isGroupStageComplete([...matches, { status: "scheduled", homeScore: null, awayScore: null }]), false);
assert.deepEqual(buildSeedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);

const standingsByGroup = [
  {
    group: "A",
    standings: [
      { team: "A1" },
      { team: "A2" },
      { team: "A3" }
    ]
  },
  {
    group: "B",
    standings: [
      { team: "B1" },
      { team: "B2" },
      { team: "B3" }
    ]
  }
];

const qualified = getQualifiedTeams(standingsByGroup, { qualifiersPerGroup: 2 });
assert.deepEqual(qualified.map((item) => item.team), ["A1", "A2", "B1", "B2"]);

const bracket = generateKnockoutBracket(standingsByGroup, { qualifiersPerGroup: 2 });
assert.equal(bracket.length, 2);
assert.equal(bracket[0].home, "A1");
assert.equal(bracket[0].away, "B2");
assert.equal(bracket[1].home, "A2");
assert.equal(bracket[1].away, "B1");

let scoredBracket = updateKnockoutMatchScore(bracket, "r1-m1", 2, 0);
scoredBracket = updateKnockoutMatchScore(scoredBracket, "r1-m2", 1, 3);
scoredBracket = advanceKnockoutBracket(scoredBracket).bracket;

const rounds = getBracketRounds(scoredBracket);
assert.equal(rounds.length, 2);
assert.equal(rounds[1].name, "Final");
assert.equal(rounds[1].matches[0].home, "A1");
assert.equal(rounds[1].matches[0].away, "B1");

scoredBracket = updateKnockoutMatchScore(scoredBracket, "r2-m1", 0, 1);
assert.equal(getKnockoutChampion(scoredBracket), "B1");
assert.throws(() => updateKnockoutMatchScore(scoredBracket, "r2-m1", 1, 1), /vencedor/);

const byeBracket = generateKnockoutBracket([{
  group: "A",
  standings: [
    { team: "Seed 1" },
    { team: "Seed 2" },
    { team: "Seed 3" },
    { team: "Seed 4" },
    { team: "Seed 5" },
    { team: "Seed 6" }
  ]
}], { qualifiersPerGroup: 6 });
assert.equal(byeBracket.length, 4);
assert.equal(byeBracket.filter((item) => item.status === "bye").length, 2);

console.log("knockout tests passed");
