import assert from "node:assert/strict";
import {
  balanceMatchOrder,
  createTournamentDraw,
  generateRoundRobinMatches,
  getTournamentFormat
} from "./tournamentRules.js";

function teams(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `team-${index + 1}`,
    name: `Time ${index + 1}`
  }));
}

function teamPair(match) {
  return [match.home, match.away].sort().join(" x ");
}

function maxConsecutiveGames(matches, teamName) {
  let current = 0;
  let max = 0;

  matches.forEach((match) => {
    if ([match.home, match.away].includes(teamName)) {
      current += 1;
      max = Math.max(max, current);
      return;
    }

    current = 0;
  });

  return max;
}

assert.deepEqual(getTournamentFormat(3), {
  groupCount: 1,
  qualifiersPerGroup: 2,
  mode: "single-group-final"
});

assert.equal(getTournamentFormat(4).groupCount, 1);
assert.equal(getTournamentFormat(4, { directSemifinalForFour: true }).groupCount, 2);
assert.equal(getTournamentFormat(5).groupCount, 1);
assert.equal(getTournamentFormat(8).groupCount, 2);
assert.equal(getTournamentFormat(12).groupCount, 4);
assert.equal(getTournamentFormat(16).groupCount, 4);

const fourTeamMatches = generateRoundRobinMatches([{ name: "A", teams: teams(4) }]);
assert.equal(fourTeamMatches.length, 6);
assert.equal(new Set(fourTeamMatches.map(teamPair)).size, 6);
teams(4).forEach((team) => {
  assert.ok(maxConsecutiveGames(fourTeamMatches, team.name) <= 2);
});

const unbalancedMatches = [
  { home: "A", away: "B" },
  { home: "A", away: "C" },
  { home: "A", away: "D" },
  { home: "B", away: "C" },
  { home: "B", away: "D" },
  { home: "C", away: "D" }
];
const balancedMatches = balanceMatchOrder(unbalancedMatches);
assert.ok(maxConsecutiveGames(balancedMatches, "A") <= 2);

const draw8 = createTournamentDraw(teams(8), { random: () => 0.5 });
assert.equal(draw8.groups.length, 2);
assert.deepEqual(draw8.groups.map((group) => group.teams.length), [4, 4]);
assert.equal(draw8.matches.length, 12);
assert.equal(draw8.bracket.length, 2);

const draw3 = createTournamentDraw(teams(3), { random: () => 0.5 });
assert.equal(draw3.groups.length, 1);
assert.equal(draw3.matches.length, 3);
assert.equal(draw3.bracket.length, 1);

console.log("tournamentRules tests passed");
