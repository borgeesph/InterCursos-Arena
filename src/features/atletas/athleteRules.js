import {
  ATHLETE_STATUSES,
  migrateAthleteProfile,
  normalizeAthleteEmail,
  normalizeCpf,
  normalizeRegistrationNumber
} from "./athleteModel.js";

export function isValidCpf(value) {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;

  const calculateDigit = (base) => {
    const sum = base.split("").reduce((total, digit, index) => (
      total + Number(digit) * (base.length + 1 - index)
    ), 0);
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  const firstDigit = calculateDigit(cpf.slice(0, 9));
  const secondDigit = calculateDigit(cpf.slice(0, 10));
  return firstDigit === Number(cpf[9]) && secondDigit === Number(cpf[10]);
}

export function validateAthleteProfile(input, existingAthletes = [], options = {}) {
  const errors = [];
  const athlete = migrateAthleteProfile(input);
  const ignoreAthleteId = options.ignoreAthleteId || athlete.id;
  const comparableAthletes = existingAthletes
    .map(migrateAthleteProfile)
    .filter((item) => item.id !== ignoreAthleteId);

  if (!athlete.fullName) errors.push("Informe o nome completo do atleta.");
  if (!athlete.email || !athlete.email.includes("@")) errors.push("Informe um e-mail válido.");
  if (!athlete.phone) errors.push("Informe o telefone ou WhatsApp do atleta.");
  if (!athlete.course) errors.push("Informe o curso do atleta.");
  if (!athlete.semester) errors.push("Informe o período ou semestre do atleta.");
  if (!athlete.registrationNumber) errors.push("Informe a matrícula acadêmica.");
  if (!athlete.birthDate) errors.push("Informe a data de nascimento.");
  if (!athlete.gender) errors.push("Informe o gênero/sexo.");
  if (!athlete.primarySport) errors.push("Informe ao menos uma modalidade principal.");
  if (!athlete.acceptedTerms) errors.push("O atleta precisa aceitar o regulamento e o termo de responsabilidade.");

  if (!athlete.cpf) {
    errors.push("Informe o CPF do atleta.");
  } else if (!isValidCpf(athlete.cpf)) {
    errors.push("Informe um CPF válido.");
  }

  if (comparableAthletes.some((item) => item.email === normalizeAthleteEmail(athlete.email))) {
    errors.push("Já existe atleta cadastrado com este e-mail.");
  }

  if (comparableAthletes.some((item) => normalizeCpf(item.cpf) === normalizeCpf(athlete.cpf))) {
    errors.push("Já existe atleta cadastrado com este CPF.");
  }

  if (comparableAthletes.some((item) =>
    normalizeRegistrationNumber(item.registrationNumber) === normalizeRegistrationNumber(athlete.registrationNumber)
  )) {
    errors.push("Já existe atleta cadastrado com esta matrícula.");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function isAthleteApproved(athlete) {
  return migrateAthleteProfile(athlete).status === ATHLETE_STATUSES.approved;
}

export function teamHasRegistration(team, registrationNumber) {
  const normalizedRegistration = normalizeRegistrationNumber(registrationNumber);
  const confirmations = Array.isArray(team.confirmations) ? team.confirmations : [];
  const registrations = Array.isArray(team.athleteRegistrations) ? team.athleteRegistrations : [];

  return [...confirmations.map((item) => item.registration), ...registrations]
    .map(normalizeRegistrationNumber)
    .includes(normalizedRegistration);
}

export function findDuplicateModalityRegistration({ registrations, teams, championshipId, sport, currentTeamId }) {
  const normalizedRegistrations = registrations.map(normalizeRegistrationNumber);

  return normalizedRegistrations.find((registration) =>
    teams.some((team) =>
      team.id !== currentTeamId
      && team.championshipId === championshipId
      && team.sport === sport
      && teamHasRegistration(team, registration)
    )
  ) || null;
}

export function validateAthleteEligibilityForTeam({ athlete, registration, team, teams, currentTeamId }) {
  const errors = [];
  const normalizedAthlete = athlete ? migrateAthleteProfile(athlete) : null;
  const registrationNumber = normalizeRegistrationNumber(registration || normalizedAthlete?.registrationNumber);

  if (!normalizedAthlete) {
    errors.push("Atleta ainda não possui cadastro completo.");
  } else if (!isAthleteApproved(normalizedAthlete)) {
    errors.push("Atleta precisa ser aprovado pela organização antes de jogar.");
  }

  const duplicate = findDuplicateModalityRegistration({
    registrations: [registrationNumber],
    teams,
    championshipId: team.championshipId,
    sport: team.sport,
    currentTeamId
  });

  if (duplicate) {
    errors.push("Atleta já está inscrito em outro time desta modalidade no mesmo campeonato.");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
