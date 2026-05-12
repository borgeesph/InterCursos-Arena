import assert from "node:assert/strict";
import {
  canRoleAccessTeam,
  canRoleEditTeam,
  TEAM_APPROVAL_STATUSES,
  TEAM_ROSTER_LIMITS,
  teamApprovalLabel,
  validateTeamApproval
} from "./teamRules.js";

const team = {
  id: "team-1",
  name: "Engenharia FC",
  course: "Engenharia",
  sport: "Futsal",
  ownerUserId: "usr-1",
  approvalStatus: TEAM_APPROVAL_STATUSES.pending
};

assert.equal(teamApprovalLabel("approved"), "Aprovado");
assert.equal(canRoleAccessTeam({ role: "organizer", user: null, team }), true);
assert.equal(canRoleEditTeam({ role: "organizer", user: null, team }), false);
assert.equal(canRoleAccessTeam({ role: "sportsDirector", user: { id: "usr-2", course: "Direito" }, team }), false);
assert.equal(canRoleAccessTeam({ role: "sportsDirector", user: { id: "usr-1", course: "Direito" }, team }), true);
assert.equal(canRoleEditTeam({ role: "sportsDirector", user: { id: "usr-1", course: "Direito" }, team: { ...team, approvalStatus: "approved" } }), false);

assert.equal(validateTeamApproval({
  team,
  confirmations: Array.from({ length: TEAM_ROSTER_LIMITS.min }, (_, index) => ({
    registration: `2026001${index}`,
    status: "accepted"
  })),
  athleteEligibilityByRegistration: () => ({ eligible: true })
}).valid, true);

const invalid = validateTeamApproval({
  team,
  confirmations: Array.from({ length: TEAM_ROSTER_LIMITS.min }, (_, index) => ({
    registration: `2026001${index}`,
    status: "accepted"
  })),
  athleteEligibilityByRegistration: () => ({ eligible: false })
});
assert.equal(invalid.valid, false);
assert.match(invalid.errors.join(" "), /pendências/);

const tooSmall = validateTeamApproval({
  team,
  confirmations: [{ registration: "20260011", status: "accepted" }],
  athleteEligibilityByRegistration: () => ({ eligible: true })
});
assert.equal(tooSmall.valid, false);
assert.match(tooSmall.errors.join(" "), /pelo menos 2/);

const tooLarge = validateTeamApproval({
  team,
  confirmations: Array.from({ length: TEAM_ROSTER_LIMITS.max + 1 }, (_, index) => ({
    registration: `202601${index}`,
    status: "accepted"
  })),
  athleteEligibilityByRegistration: () => ({ eligible: true })
});
assert.equal(tooLarge.valid, false);
assert.match(tooLarge.errors.join(" "), /máximo 15/);

console.log("teamRules tests passed");
