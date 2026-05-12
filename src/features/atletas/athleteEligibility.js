import { ATHLETE_STATUSES, migrateAthleteProfile, normalizeRegistrationNumber } from "./athleteModel.js";

export const REQUIRED_ELIGIBILITY_DOCUMENTS = ["rg", "enrollmentProof"];

export function hasApprovedDocument(documents = [], type) {
  return documents.some((document) => document.type === type && document.status === "approved");
}

export function findDuplicateAcceptedModalities({ athlete, teams = [], championshipId = "" }) {
  const registration = normalizeRegistrationNumber(athlete?.registrationNumber || athlete?.registration);
  const modalityCounts = new Map();

  teams.forEach((team) => {
    if (championshipId && team.championshipId !== championshipId) return;
    const hasAthlete = (team.confirmations || []).some((confirmation) =>
      normalizeRegistrationNumber(confirmation.registration) === registration
      && confirmation.status !== "rejected"
    );
    if (!hasAthlete) return;
    const key = `${team.championshipId}::${team.sport}`;
    modalityCounts.set(key, (modalityCounts.get(key) || 0) + 1);
  });

  return [...modalityCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([key]) => key.split("::")[1]);
}

export function evaluateAthleteEligibility({ athlete, documents = [], teams = [], championshipId = "" }) {
  const profile = migrateAthleteProfile(athlete);
  const issues = [];

  if (profile.status !== ATHLETE_STATUSES.approved) {
    issues.push("Atleta ainda não aprovado pela organização.");
  }

  if (!profile.acceptedTerms) {
    issues.push("Regulamento e termo de responsabilidade ainda não aceitos.");
  }

  REQUIRED_ELIGIBILITY_DOCUMENTS.forEach((type) => {
    if (!hasApprovedDocument(documents, type)) {
      issues.push(`Documento obrigatório pendente: ${type}.`);
    }
  });

  const duplicateModalities = findDuplicateAcceptedModalities({ athlete: profile, teams, championshipId });
  duplicateModalities.forEach((modality) => {
    issues.push(`Inscrição duplicada na modalidade ${modality}.`);
  });

  return {
    eligible: issues.length === 0,
    issues
  };
}
