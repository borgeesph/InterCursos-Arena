export const ATHLETE_STATUSES = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
  blocked: "blocked"
};

export const ATHLETE_STATUS_LABELS = {
  pending: "Pendente",
  approved: "Aprovado",
  rejected: "Rejeitado",
  blocked: "Bloqueado"
};

export function normalizeRegistrationNumber(value) {
  return String(value || "").trim();
}

export function normalizeAthleteEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function normalizeCpf(value) {
  return String(value || "").replace(/\D/g, "").slice(0, 11);
}

export function maskCpf(value) {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11) return "Não informado";
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

export function athleteStatusLabel(status) {
  return ATHLETE_STATUS_LABELS[status] || ATHLETE_STATUS_LABELS.pending;
}

export function athleteStatusTagClass(status) {
  const classes = {
    pending: "pending",
    approved: "accepted",
    rejected: "rejected",
    blocked: "rejected"
  };
  return classes[status] || "pending";
}

export function getAthleteDisplayName(athlete) {
  return athlete?.fullName || athlete?.name || "Atleta sem nome";
}

export function getAthleteInitials(athlete) {
  return getAthleteDisplayName(athlete)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";
}

export function createDigitalCardCode(athlete, championshipId = "") {
  const registration = normalizeRegistrationNumber(athlete?.registrationNumber || athlete?.registration);
  const baseId = String(athlete?.id || "").replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  const season = String(championshipId || "GERAL").replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase();
  return `IC-${registration || "SEM-MATRICULA"}-${season || "GERAL"}-${baseId || "000000"}`;
}

export function migrateAthleteProfile(athlete = {}) {
  const fullName = athlete.fullName || athlete.full_name || athlete.name || "";
  const registrationNumber = normalizeRegistrationNumber(
    athlete.registrationNumber || athlete.registration_number || athlete.registration
  );
  const phone = athlete.phone || athlete.contact || "";
  const primarySport = athlete.primarySport || athlete.sport || athlete.modalities?.[0]?.modality || "";
  const modalities = Array.isArray(athlete.modalities) && athlete.modalities.length
    ? athlete.modalities
    : primarySport
      ? [{ modality: primarySport, position: athlete.position || "", shirtNumber: athlete.shirtNumber || "" }]
      : [];

  return {
    ...athlete,
    userId: athlete.userId || athlete.user_id || null,
    athleticId: athlete.athleticId || athlete.athletic_id || "",
    fullName,
    socialName: athlete.socialName || athlete.social_name || "",
    email: normalizeAthleteEmail(athlete.email || athlete.contact || ""),
    cpf: normalizeCpf(athlete.cpf),
    birthDate: athlete.birthDate || athlete.birth_date || "",
    gender: athlete.gender || "",
    phone,
    course: athlete.course || "",
    semester: athlete.semester || "",
    registrationNumber,
    profileImage: athlete.profileImage || athlete.profile_image || null,
    status: athlete.status || ATHLETE_STATUSES.approved,
    acceptedTerms: Boolean(athlete.acceptedTerms || athlete.accepted_terms),
    acceptedTermsAt: athlete.acceptedTermsAt || athlete.accepted_terms_at || null,
    modalities,
    primarySport,
    createdAt: athlete.createdAt || athlete.created_at || null,
    updatedAt: athlete.updatedAt || athlete.updated_at || null,
    name: fullName,
    registration: registrationNumber,
    contact: phone,
    sport: primarySport
  };
}

export function createAthleteProfile(input, options = {}) {
  const now = options.now || new Date().toISOString();
  const selectedModalities = Array.isArray(input.modalities)
    ? input.modalities.filter(Boolean)
    : [];
  const primarySport = input.primarySport || input.sport || selectedModalities[0] || "";
  const acceptedTerms = Boolean(input.acceptedTerms);

  return migrateAthleteProfile({
    id: input.id || options.id,
    userId: input.userId || options.userId || null,
    athleticId: input.athleticId || "",
    fullName: String(input.fullName || input.name || "").trim(),
    socialName: String(input.socialName || "").trim(),
    email: normalizeAthleteEmail(input.email),
    cpf: normalizeCpf(input.cpf),
    birthDate: input.birthDate || "",
    gender: input.gender || "",
    phone: String(input.phone || input.contact || "").trim(),
    course: String(input.course || "").trim(),
    semester: String(input.semester || "").trim(),
    registrationNumber: normalizeRegistrationNumber(input.registrationNumber || input.registration),
    profileImage: input.profileImage || null,
    status: input.status || options.defaultStatus || ATHLETE_STATUSES.pending,
    acceptedTerms,
    acceptedTermsAt: acceptedTerms ? input.acceptedTermsAt || now : null,
    modalities: selectedModalities.length
      ? selectedModalities.map((modality) => ({
          modality,
          position: "",
          shirtNumber: "",
          isCaptain: false,
          isViceCaptain: false
        }))
      : primarySport ? [{
          modality: primarySport,
          position: input.position || "",
          shirtNumber: input.shirtNumber || "",
          isCaptain: Boolean(input.isCaptain),
          isViceCaptain: Boolean(input.isViceCaptain)
        }] : [],
    primarySport,
    createdAt: input.createdAt || now,
    updatedAt: now
  });
}
