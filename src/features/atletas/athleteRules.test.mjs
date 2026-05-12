import assert from "node:assert/strict";
import {
  ATHLETE_STATUSES,
  createDigitalCardCode,
  createAthleteProfile,
  migrateAthleteProfile,
  normalizeCpf
} from "./athleteModel.js";
import {
  findDuplicateModalityRegistration,
  isAthleteApproved,
  isValidCpf,
  validateAthleteEligibilityForTeam,
  validateAthleteProfile
} from "./athleteRules.js";

const validInput = {
  fullName: "Maria Silva",
  email: "maria@faculdade.edu",
  cpf: "529.982.247-25",
  birthDate: "2001-04-12",
  gender: "Feminino",
  phone: "(85) 99999-0000",
  course: "Engenharia",
  semester: "4",
  registrationNumber: "20261234",
  sport: "Futsal feminino",
  acceptedTerms: true
};

assert.equal(normalizeCpf(validInput.cpf), "52998224725");
assert.equal(isValidCpf(validInput.cpf), true);
assert.equal(isValidCpf("111.111.111-11"), false);

const athlete = createAthleteProfile(validInput, {
  id: "atl-1",
  userId: "usr-1",
  now: "2026-05-09T12:00:00.000Z"
});

assert.equal(athlete.fullName, "Maria Silva");
assert.equal(athlete.registration, "20261234");
assert.equal(athlete.status, ATHLETE_STATUSES.pending);
assert.equal(athlete.modalities[0].modality, "Futsal feminino");
assert.equal(createDigitalCardCode(athlete, "camp-2026"), "IC-20261234-2026-ATL1");

assert.equal(validateAthleteProfile(athlete, []).valid, true);
assert.equal(validateAthleteProfile({ ...athlete, cpf: "123" }, []).valid, false);
assert.equal(validateAthleteProfile(
  { ...athlete, id: "atl-2", registrationNumber: "20269999", cpf: "39053344705" },
  [athlete]
).valid, false);

const approvedAthlete = migrateAthleteProfile({ ...athlete, status: ATHLETE_STATUSES.approved });
assert.equal(isAthleteApproved(approvedAthlete), true);

const teams = [{
  id: "team-1",
  championshipId: "camp-1",
  sport: "Futsal feminino",
  confirmations: [{ registration: "20261234", status: "accepted" }]
}];

assert.equal(findDuplicateModalityRegistration({
  registrations: ["20261234"],
  teams,
  championshipId: "camp-1",
  sport: "Futsal feminino",
  currentTeamId: "team-2"
}), "20261234");

assert.equal(validateAthleteEligibilityForTeam({
  athlete: approvedAthlete,
  registration: "20261234",
  team: { id: "team-2", championshipId: "camp-1", sport: "Futsal feminino" },
  teams,
  currentTeamId: "team-2"
}).valid, false);

console.log("athlete rules tests passed");
