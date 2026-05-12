import assert from "node:assert/strict";
import { ATHLETE_STATUSES, createAthleteProfile } from "./athleteModel.js";
import {
  evaluateAthleteEligibility,
  findDuplicateAcceptedModalities,
  hasApprovedDocument
} from "./athleteEligibility.js";

const athlete = createAthleteProfile({
  id: "atl-1",
  fullName: "Maria Silva",
  email: "maria@faculdade.edu",
  cpf: "52998224725",
  birthDate: "2001-04-12",
  gender: "Feminino",
  phone: "85999990000",
  course: "Engenharia",
  semester: "4",
  registrationNumber: "20261234",
  sport: "Futsal feminino",
  status: ATHLETE_STATUSES.approved,
  acceptedTerms: true
});

const documents = [
  { athleteId: "atl-1", type: "rg", status: "approved" },
  { athleteId: "atl-1", type: "enrollmentProof", status: "approved" }
];

assert.equal(hasApprovedDocument(documents, "rg"), true);

assert.equal(evaluateAthleteEligibility({
  athlete,
  documents,
  teams: [],
  championshipId: "camp-1"
}).eligible, true);

const missingDocument = evaluateAthleteEligibility({
  athlete,
  documents: documents.slice(0, 1),
  teams: [],
  championshipId: "camp-1"
});
assert.equal(missingDocument.eligible, false);
assert.match(missingDocument.issues.join(" "), /Documento obrigatório/);

const duplicateTeams = [
  { championshipId: "camp-1", sport: "Futsal feminino", confirmations: [{ registration: "20261234", status: "accepted" }] },
  { championshipId: "camp-1", sport: "Futsal feminino", confirmations: [{ registration: "20261234", status: "pending" }] }
];

assert.deepEqual(findDuplicateAcceptedModalities({
  athlete,
  teams: duplicateTeams,
  championshipId: "camp-1"
}), ["Futsal feminino"]);

console.log("athleteEligibility tests passed");
