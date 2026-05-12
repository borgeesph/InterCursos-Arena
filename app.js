import { createTournamentDraw } from "./src/features/sorteio/tournamentRules.js";
import { calculateStandings } from "./src/features/classificacao/standings.js";
import {
  advanceKnockoutBracket,
  generateKnockoutBracket,
  getBracketRounds,
  getKnockoutChampion,
  getKnockoutWinner,
  isGroupStageComplete,
  normalizeKnockoutBracket,
  updateKnockoutMatchScore
} from "./src/features/chaveamento/knockout.js";
import {
  ATHLETE_STATUSES,
  athleteStatusLabel,
  athleteStatusTagClass,
  createDigitalCardCode,
  createAthleteProfile,
  getAthleteDisplayName,
  getAthleteInitials,
  maskCpf,
  migrateAthleteProfile,
  normalizeRegistrationNumber
} from "./src/features/atletas/athleteModel.js";
import {
  findDuplicateModalityRegistration,
  isAthleteApproved,
  validateAthleteProfile
} from "./src/features/atletas/athleteRules.js";
import {
  createAthleteDocument,
  documentStatusLabel,
  documentTypeLabel,
  DOCUMENT_TYPES
} from "./src/features/atletas/athleteDocuments.js";
import {
  evaluateAthleteEligibility,
  REQUIRED_ELIGIBILITY_DOCUMENTS
} from "./src/features/atletas/athleteEligibility.js";
import {
  canRoleAccessTeam,
  canRoleEditTeam,
  TEAM_APPROVAL_STATUSES,
  TEAM_ROSTER_LIMITS,
  teamApprovalLabel,
  validateTeamApproval
} from "./src/features/times/teamRules.js";
import {
  addMatchEvent,
  applyAutomaticPenalties,
  calculateAthleteStats,
  calculateTeamStats,
  EVENT_TYPES,
  finishMatch,
  getEventTypesForSport,
  homologateMatch,
  MATCH_STATUSES,
  recalculateScoreFromEvents,
  SCORE_SOURCES,
  startMatch,
  submitLineup,
  validateLineup
} from "./src/features/partidas/matchCenter.js";
import {
  getDefaultViewForRole,
  getRoleDescription,
  getRoleLabel,
  normalizeRole,
  roleHasAccess,
  USER_ROLES
} from "./src/lib/permissions.js";

const defaultSports = ["Futsal", "Vôlei", "Basquete", "Handebol", "Tênis de Mesa", "Xadrez"];
const storageKey = "intercursos-arena-state";

const initialState = {
  users: [],
  athletes: [],
  athletics: [],
  teams: [],
  teamMembers: [],
  championships: [],
  athleteDocuments: [],
  athleteStats: [],
  athleteHistory: [],
  matchEvents: [],
  matchLineups: [],
  matchPenalties: [],
  auditLogs: [],
  draws: {}
};

const state = loadState();
let selectedAthleteRegistration = "";
let currentRole = "guest";
let currentUser = null;
let selectedAuthRole = "athlete";
let authMode = "login";
let invitedRegistrations = [];
let editingTeamId = null;
let editingChampionshipId = null;
let editingAthleticId = null;
let activeTeamRegistrationChampionshipId = null;

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

const ids = {
  athlete: () => `atl-${crypto.randomUUID()}`,
  athletic: () => `athletic-${crypto.randomUUID()}`,
  team: () => `tim-${crypto.randomUUID()}`,
  championship: () => `camp-${crypto.randomUUID()}`,
  document: () => `doc-${crypto.randomUUID()}`,
  history: () => `hist-${crypto.randomUUID()}`,
  stat: () => `stat-${crypto.randomUUID()}`,
  lineup: () => `lineup-${crypto.randomUUID()}`,
  lineupPlayer: () => `lineup-player-${crypto.randomUUID()}`,
  matchEvent: () => `evt-${crypto.randomUUID()}`,
  audit: () => `audit-${crypto.randomUUID()}`
};

function loadState() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return structuredClone(initialState);

  try {
    return { ...structuredClone(initialState), ...JSON.parse(saved) };
  } catch {
    return structuredClone(initialState);
  }
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function migrateLoadedState() {
  state.athletics ||= [];
  state.teamMembers ||= [];
  state.athleteDocuments ||= [];
  state.athleteStats ||= [];
  state.athleteHistory ||= [];
  state.matchEvents ||= [];
  state.matchLineups ||= [];
  state.matchPenalties ||= [];
  state.auditLogs ||= [];
  state.users = (state.users || []).map((user) => ({
    ...user,
    role: normalizeRole(user.role)
  }));
  state.athletes = (state.athletes || []).map(migrateAthleteProfile);
  state.teams = (state.teams || []).map((team) => ({
    ...team,
    coach: team.coach || { name: "", phone: "", document: "", notes: "" },
    approvalStatus: team.approvalStatus || TEAM_APPROVAL_STATUSES.pending
  }));
  ensureAthleticDirectors();
  ensurePlayableTeamRosters();
}

function emptyState() {
  return $("#emptyStateTemplate").content.firstElementChild.cloneNode(true);
}

function setOptions(select, options, selectedValue = "") {
  if (!select) return;
  select.innerHTML = "";
  options.forEach((option) => {
    const element = document.createElement("option");
    element.value = option.value;
    element.textContent = option.label;
    if (option.value === selectedValue) element.selected = true;
    select.append(element);
  });
}

function normalizeRegistration(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatCpf(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

function formatPhone(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function normalizeTeamSportFilter(value) {
  return ["", "Todas", "Todas as modalidades"].includes(String(value || "").trim())
    ? "Todas"
    : String(value || "").trim();
}

function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/(^\.|\.$)/g, "");
}

function defaultDirectorData(course, index = 0) {
  const names = [
    "Marcos Almeida",
    "Rachel Monteiro",
    "Camila Torres",
    "Lucas Ferreira",
    "Beatriz Lima",
    "Henrique Duarte",
    "Patricia Gomes",
    "Renato Silva",
    "Amanda Costa",
    "Felipe Andrade",
    "Juliana Rocha",
    "Gustavo Nunes"
  ];
  const slug = slugify(course) || `atletica.${index + 1}`;
  return {
    name: `${names[index % names.length]} - ${course}`,
    email: `diretor.${slug}@faculdade.edu`,
    password: "123456",
    contact: `(85) 98888-${String(1000 + index)}`
  };
}

function parseList(value) {
  return [...new Set(String(value || "")
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean))];
}

function parseScoreValue(value) {
  const score = String(value || "").trim();
  if (!/^\d+$/.test(score)) return null;
  return Number(score);
}

function getAllSports() {
  return [...new Set([
    ...defaultSports,
    ...state.championships.flatMap((championship) => championship.sports || [])
  ])];
}

function migrateTeam(team) {
  if (Array.isArray(team.confirmations)) return team;

  const fromAthletes = (team.athleteIds || []).map((athleteId) => {
    const athlete = state.athletes.find((item) => item.id === athleteId);
    return {
      registration: athlete?.registration || athleteId,
      athleteId,
      status: "accepted",
      confirmedAt: new Date().toISOString()
    };
  });

  const fromRegistrations = (team.athleteRegistrations || []).map((registration) => ({
    registration,
    athleteId: state.athletes.find((athlete) => athlete.registration === registration)?.id || null,
    status: "pending",
    confirmedAt: null
  }));

  team.confirmations = fromAthletes.length ? fromAthletes : fromRegistrations;
  team.athleteRegistrations = team.confirmations.map((item) => item.registration);
  return team;
}

function getTeamConfirmations(team) {
  return migrateTeam(team).confirmations || [];
}

function isTeamValidated(team) {
  const confirmations = getTeamConfirmations(team);
  return team.approvalStatus === TEAM_APPROVAL_STATUSES.approved && confirmations.length > 0 && confirmations.every((item) => {
    const athlete = athleteByRegistration(item.registration);
    return item.status === "accepted" && athlete && isAthleteApproved(athlete);
  });
}

function fileToAttachment(file) {
  if (!file) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      resolve({
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        dataUrl: reader.result
      });
    });
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}

function formatDate(value) {
  if (!value) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(value));
}

function todayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isRegistrationClosed(championship) {
  return Boolean(championship?.registrationDeadline) && championship.registrationDeadline < todayDateString();
}

function registrationStatusLabel(championship) {
  if (!championship?.registrationDeadline) return "Inscrições sem prazo";
  return isRegistrationClosed(championship) ? "Inscrições encerradas" : "Inscrições abertas";
}

function drawKey(championshipId, sport) {
  return `${championshipId}::${sport}`;
}

function parseDrawKey(key) {
  const [championshipId, sport] = String(key || "").split("::");
  return { championshipId, sport };
}

function normalizeMatchStatus(status) {
  if (status === "finished") return MATCH_STATUSES.closed;
  if (Object.values(MATCH_STATUSES).includes(status)) return status;
  return MATCH_STATUSES.scheduled;
}

function teamByName(name) {
  return state.teams.find((team) => team.name === name) || null;
}

function ensureMatchIdentity(match, key, index) {
  if (!match.id) {
    match.id = `match-${hashString(`${key}-${match.group}-${match.round}-${match.home}-${match.away}`)}`;
  }
  const { championshipId, sport } = parseDrawKey(key);
  match.championship_id = match.championship_id || championshipId;
  match.sport = match.sport || sport;
  match.stage = match.stage || "Fase de grupos";
  match.match_status = normalizeMatchStatus(match.match_status || match.status);
  if (Object.values(MATCH_STATUSES).includes(match.status)) {
    match.status = [MATCH_STATUSES.closed, MATCH_STATUSES.homologated].includes(match.status) ? "finished" : "scheduled";
  } else {
    match.status = match.status || "scheduled";
  }
  match.score_source = match.score_source || SCORE_SOURCES.manual;
  match.score_team_a = match.score_team_a ?? match.homeScore ?? 0;
  match.score_team_b = match.score_team_b ?? match.awayScore ?? 0;
  match.sequence = match.sequence || index + 1;
  return match;
}

function findMatchContext(matchId) {
  for (const [key, draw] of Object.entries(state.draws || {})) {
    const matchIndex = (draw.matches || []).findIndex((item, index) => ensureMatchIdentity(item, key, index).id === matchId);
    if (matchIndex !== -1) {
      const { championshipId, sport } = parseDrawKey(key);
      return {
        key,
        draw,
        match: draw.matches[matchIndex],
        matchIndex,
        championshipId,
        sport
      };
    }
    const { championshipId, sport } = parseDrawKey(key);
    const bracketIndex = (draw.bracket || []).findIndex((item) => ensureBracketMatchIdentity(item, key).id === matchId);
    if (bracketIndex !== -1) {
      return {
        key,
        draw,
        match: draw.bracket[bracketIndex],
        matchIndex: bracketIndex,
        championshipId,
        sport
      };
    }
  }
  return null;
}

function ensureBracketMatchIdentity(match, key) {
  const prefix = `ko-${hashString(key)}-`;
  if (!String(match.id || "").startsWith(prefix)) {
    match.id = `${prefix}${match.id || hashString(`${match.round}-${match.position}-${match.home}-${match.away}`)}`;
  }
  const { championshipId, sport } = parseDrawKey(key);
  match.championship_id = match.championship_id || championshipId;
  match.sport = match.sport || sport;
  match.stage = match.stage || match.roundName || "Mata-mata";
  match.match_status = normalizeMatchStatus(match.match_status || match.status);
  return match;
}

function matchEvents(matchId) {
  return (state.matchEvents || []).filter((event) => event.match_id === matchId);
}

function matchTeams(match) {
  const homeTeam = teamByName(match.home);
  const awayTeam = teamByName(match.away);
  return {
    homeTeam,
    awayTeam,
    teamAId: homeTeam?.id || match.home,
    teamBId: awayTeam?.id || match.away
  };
}

function syncMatchScoreFromEvents(match) {
  const teams = matchTeams(match);
  const updated = recalculateScoreFromEvents(match, matchEvents(match.id), teams);
  Object.assign(match, updated, {
    homeScore: updated.score_team_a,
    awayScore: updated.score_team_b,
    score_source: SCORE_SOURCES.events
  });
}

function maybeAdvanceKnockoutMatch(context) {
  if (!context?.match?.round || !Array.isArray(context.draw?.bracket)) return;
  const homeScore = context.match.homeScore ?? context.match.score_team_a;
  const awayScore = context.match.awayScore ?? context.match.score_team_b;
  if (!Number.isFinite(Number(homeScore)) || !Number.isFinite(Number(awayScore)) || Number(homeScore) === Number(awayScore)) return;
  try {
    const updatedBracket = updateKnockoutMatchScore(context.draw.bracket, context.match.id, homeScore, awayScore);
    context.draw.bracket = advanceKnockoutBracket(updatedBracket).bracket;
  } catch (error) {
    console.warn(error.message);
  }
}

function matchLineups(matchId) {
  return (state.matchLineups || []).filter((lineup) => lineup.match_id === matchId);
}

function matchPenalties(matchId) {
  return (state.matchPenalties || []).filter((penalty) => penalty.match_id === matchId);
}

function acceptedTeamAthletes(team) {
  if (!team) return [];
  return getTeamConfirmations(team)
    .filter((confirmation) => confirmation.status === "accepted")
    .map((confirmation) => {
      const athlete = athleteByRegistration(confirmation.registration);
      if (!athlete) return null;
      const membership = state.teamMembers.find((member) => member.teamId === team.id && member.athleteId === athlete.id);
      return { athlete, confirmation, membership };
    })
    .filter(Boolean);
}

function starterLimitForSport(sport) {
  if (sport === "Basquete") return 5;
  if (sport === "Vôlei") return 6;
  return 5;
}

function createLineupForTeam(match, team, teamSide) {
  const players = acceptedTeamAthletes(team).map(({ athlete, membership }, index) => {
    const eligibility = athleteEligibility(athlete);
    return {
      id: ids.lineupPlayer(),
      athlete_id: athlete.id,
      team_id: team.id,
      shirt_number: membership?.shirtNumber || String(index + 1),
      position: membership?.position || (match.sport === "Vôlei" ? "Universal" : match.sport === "Basquete" ? "Ala" : "Linha"),
      is_starter: index < starterLimitForSport(match.sport),
      is_captain: Boolean(membership?.isCaptain || index === 0),
      confirmed_presence: true,
      status: eligibility.eligible ? "regular" : "irregular",
      status_reason: eligibility.reasons?.join(", ") || ""
    };
  });

  const lineup = {
    id: ids.lineup(),
    match_id: match.id,
    team_id: team?.id || teamSide,
    team_side: teamSide,
    submitted_by: currentUser?.id || "",
    status: "RASCUNHO",
    submitted_at: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    players
  };

  const validation = validateLineup({
    lineup,
    allowedAthleteIds: acceptedTeamAthletes(team).map(({ athlete }) => athlete.id),
    athleteEligibilityById: (athleteId) => {
      const athlete = state.athletes.find((item) => item.id === athleteId);
      return athlete ? athleteEligibility(athlete) : { eligible: false, reasons: ["Atleta não encontrado"] };
    },
    suspendedAthleteIds: matchPenalties(match.id)
      .filter((penalty) => Number(penalty.suspension_matches || 0) > 0)
      .map((penalty) => penalty.athlete_id)
  });

  return submitLineup({
    lineup: {
      ...lineup,
      validation
    },
    role: currentRole === USER_ROLES.sportsDirector ? "sportsDirector" : "organizer"
  });
}

function ensureMatchLineups(match) {
  const teams = matchTeams(match);
  const existing = matchLineups(match.id);
  const missingHome = teams.homeTeam && !existing.some((lineup) => lineup.team_id === teams.homeTeam.id);
  const missingAway = teams.awayTeam && !existing.some((lineup) => lineup.team_id === teams.awayTeam.id);

  if (missingHome) state.matchLineups.push(createLineupForTeam(match, teams.homeTeam, "A"));
  if (missingAway) state.matchLineups.push(createLineupForTeam(match, teams.awayTeam, "B"));

  return matchLineups(match.id);
}

function lineupPlayersForMatch(matchId) {
  return matchLineups(matchId).flatMap((lineup) => (lineup.players || []).map((player) => ({
    ...player,
    lineup_id: lineup.id,
    team_id: player.team_id || lineup.team_id
  })));
}

function refreshMatchPenalties(match) {
  const existingForOtherMatches = state.matchPenalties.filter((penalty) => penalty.match_id !== match.id);
  const nextForMatch = applyAutomaticPenalties(matchEvents(match.id), {
    match,
    existingPenalties: matchPenalties(match.id),
    appliedBy: currentUser?.id || ""
  });
  state.matchPenalties = [...existingForOtherMatches, ...nextForMatch];
  return nextForMatch;
}

function addAuditLog(action, entityType, entityId, metadata = {}) {
  state.auditLogs.push({
    id: ids.audit(),
    user_id: currentUser?.id || null,
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata_json: metadata,
    created_at: new Date().toISOString()
  });
}

function getActiveChampionship() {
  return state.championships[0] || null;
}

function championshipName(id) {
  return state.championships.find((championship) => championship.id === id)?.name || "Campeonato removido";
}

function athleticName(id) {
  return state.athletics.find((athletic) => athletic.id === id)?.name || "Atlética não vinculada";
}

function athleteByRegistration(registration) {
  const normalizedRegistration = normalizeRegistrationNumber(registration);
  return state.athletes.find((athlete) =>
    normalizeRegistrationNumber(athlete.registrationNumber || athlete.registration) === normalizedRegistration
  );
}

function userByEmail(email) {
  return state.users.find((user) => user.email === normalizeEmail(email));
}

function directorForAthletic(athletic) {
  if (!athletic) return null;
  return state.users.find((user) => user.id === athletic.directorUserId)
    || state.users.find((user) =>
      normalizeRole(user.role) === USER_ROLES.sportsDirector
      && user.course === athletic.course
    )
    || null;
}

function athleticForDirector(user = currentUser) {
  if (!user || normalizeRole(user.role) !== USER_ROLES.sportsDirector) return null;
  return state.athletics.find((athletic) => athletic.directorUserId === user.id)
    || state.athletics.find((athletic) => athletic.course === user.course)
    || null;
}

function athleticForTeam(team) {
  return state.athletics.find((athletic) => athletic.id === team.athleticId)
    || state.athletics.find((athletic) => athletic.course === team.course)
    || null;
}

function directorForTeam(team) {
  return directorForAthletic(athleticForTeam(team));
}

function teamResponsibleName(team) {
  return directorForTeam(team)?.name || team.manager || "Não informado";
}

function teamResponsibleContact(team) {
  return directorForTeam(team)?.contact || team.coach?.phone || "Não informado";
}

function ensureAthleticDirectors() {
  state.athletics = (state.athletics || []).map((athletic, index) => {
    const existingDirector = directorForAthletic(athletic);
    if (existingDirector) {
      const updatedDirector = {
        ...existingDirector,
        role: USER_ROLES.sportsDirector,
        course: athletic.course
      };
      state.users = state.users.map((user) => (user.id === existingDirector.id ? updatedDirector : user));
      return { ...athletic, directorUserId: existingDirector.id };
    }

    const director = defaultDirectorData(athletic.course, index);
    const emailInUse = userByEmail(director.email);
    const user = {
      id: `usr-${crypto.randomUUID()}`,
      role: USER_ROLES.sportsDirector,
      name: director.name,
      email: emailInUse ? `diretor.${slugify(athletic.course)}.${index + 1}@faculdade.edu` : director.email,
      password: director.password,
      passwordHash: `local-demo:${btoa(director.password)}`,
      course: athletic.course,
      registration: "",
      contact: director.contact,
      sport: ""
    };
    state.users.push(user);
    return { ...athletic, directorUserId: user.id };
  });
}

function hashString(value) {
  return [...String(value || "")].reduce((hash, char) => (
    ((hash << 5) - hash + char.charCodeAt(0)) >>> 0
  ), 0);
}

function createValidCpfFromSeed(seed) {
  const baseNumber = String(100000000 + (hashString(seed) % 899999999)).padStart(9, "0");
  const calculateDigit = (base) => {
    const sum = base.split("").reduce((total, digit, index) => (
      total + Number(digit) * (base.length + 1 - index)
    ), 0);
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  const firstDigit = calculateDigit(baseNumber);
  const secondDigit = calculateDigit(`${baseNumber}${firstDigit}`);
  return `${baseNumber}${firstDigit}${secondDigit}`;
}

function uniqueEmailForRoster(team, slotIndex) {
  const base = `atleta.${slugify(team.course)}.${slugify(team.sport)}.${slotIndex + 1}`;
  let candidate = `${base}@faculdade.edu`;
  let suffix = 2;
  while (userByEmail(candidate) || state.athletes.some((athlete) => normalizeEmail(athlete.email) === candidate)) {
    candidate = `${base}.${suffix}@faculdade.edu`;
    suffix += 1;
  }
  return candidate;
}

function uniqueRegistrationForRoster(team, slotIndex) {
  const prefix = 27000000 + (hashString(`${team.id}-${team.name}-${team.sport}`) % 2000000);
  let candidate = String(prefix + slotIndex);
  while (athleteByRegistration(candidate)) {
    candidate = String(Number(candidate) + 37);
  }
  return candidate;
}

function avatarAttachmentForAthlete(athlete, index = 0) {
  const initials = getAthleteInitials(athlete);
  const palette = ["#117c5b", "#245f73", "#7a5a17", "#4f6f52", "#7c3f3f"];
  const fill = palette[index % palette.length];
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
      <rect width="160" height="160" rx="24" fill="${fill}"/>
      <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" fill="white" font-family="Arial, sans-serif" font-size="54" font-weight="700">${initials}</text>
    </svg>
  `;
  return {
    name: `foto-${slugify(athlete.fullName || athlete.name) || "atleta"}.svg`,
    type: "image/svg+xml",
    size: svg.length,
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`
  };
}

function completeAthleteForTesting(athlete, index = 0) {
  const profile = migrateAthleteProfile(athlete);
  const athletic = state.athletics.find((item) => item.id === profile.athleticId)
    || state.athletics.find((item) => item.course === profile.course);
  const now = new Date().toISOString();
  const fullName = profile.fullName || `Atleta ${index + 1}`;
  const phone = profile.phone || `(85) 9${String(90000000 + index).slice(1)}`;
  const sport = profile.primarySport || profile.modalities?.[0]?.modality || "Futsal";

  return {
    ...profile,
    fullName,
    email: profile.email || `atleta.${index + 1}@faculdade.edu`,
    cpf: profile.cpf || createValidCpfFromSeed(`${fullName}-${index}`),
    birthDate: profile.birthDate || `200${index % 5}-0${(index % 9) + 1}-15`,
    gender: profile.gender || (index % 2 === 0 ? "Feminino" : "Masculino"),
    phone,
    course: profile.course || athletic?.course || "Curso não informado",
    semester: profile.semester || `${(index % 8) + 1}º semestre`,
    registrationNumber: profile.registrationNumber,
    athleticId: profile.athleticId || athletic?.id || "",
    profileImage: profile.profileImage || avatarAttachmentForAthlete({ ...profile, fullName }, index),
    status: ATHLETE_STATUSES.approved,
    acceptedTerms: true,
    acceptedTermsAt: profile.acceptedTermsAt || now,
    modalities: profile.modalities?.length ? profile.modalities : [{
      modality: sport,
      position: sport === "Vôlei" ? "Universal" : sport === "Basquete" ? "Ala" : "Linha",
      shirtNumber: String((index % 18) + 1),
      isCaptain: false,
      isViceCaptain: false
    }],
    primarySport: sport,
    bloodType: profile.bloodType || ["O+", "A+", "B+", "AB+"][index % 4],
    height: profile.height || `${(1.62 + (index % 12) * 0.03).toFixed(2).replace(".", ",")} m`,
    weight: profile.weight || `${58 + index} kg`,
    emergencyContact: profile.emergencyContact || `Contato ${index + 1} · ${phone}`,
    allergies: profile.allergies || "Sem alergias informadas",
    updatedAt: now
  };
}

function createRosterAthlete(team, slotIndex, preferredRegistration = "") {
  const athletic = athleticForTeam(team);
  const firstNames = ["Alice", "Bernardo", "Clara", "Daniel", "Evelyn", "Fernando", "Giovana", "Hugo", "Isadora", "João"];
  const lastName = team.course.split(" ")[0] || "InterCursos";
  const fullName = `${firstNames[(slotIndex + hashString(team.name)) % firstNames.length]} ${lastName} ${slotIndex + 1}`;
  const registrationNumber = normalizeRegistrationNumber(preferredRegistration) || uniqueRegistrationForRoster(team, slotIndex);
  const phone = `(85) 9${String(91000000 + (hashString(registrationNumber) % 899999)).slice(1)}`;
  const profile = createAthleteProfile({
    id: ids.athlete(),
    userId: null,
    fullName,
    email: uniqueEmailForRoster(team, slotIndex),
    cpf: createValidCpfFromSeed(`${team.id}-${slotIndex}-${fullName}`),
    birthDate: `200${slotIndex % 5}-0${(slotIndex % 9) + 1}-20`,
    gender: slotIndex % 2 === 0 ? "Feminino" : "Masculino",
    phone,
    course: team.course,
    semester: `${(slotIndex % 8) + 1}º semestre`,
    registrationNumber,
    sport: team.sport,
    position: team.sport === "Vôlei" ? "Universal" : team.sport === "Basquete" ? "Ala" : "Linha",
    shirtNumber: String((slotIndex % 18) + 1),
    athleticId: athletic?.id || "",
    status: ATHLETE_STATUSES.approved,
    acceptedTerms: true
  }, {
    defaultStatus: ATHLETE_STATUSES.approved,
    now: new Date().toISOString()
  });

  return completeAthleteForTesting(profile, state.athletes.length + slotIndex);
}

function ensureApprovedDocuments(athlete) {
  REQUIRED_ELIGIBILITY_DOCUMENTS.forEach((type) => {
    const existing = state.athleteDocuments.find((document) => document.athleteId === athlete.id && document.type === type);
    if (existing) {
      state.athleteDocuments = state.athleteDocuments.map((document) => (
        document.id === existing.id
          ? {
              ...document,
              status: "approved",
              reviewedAt: document.reviewedAt || new Date().toISOString(),
              reviewedBy: document.reviewedBy || "seed"
            }
          : document
      ));
      return;
    }

    state.athleteDocuments.push(createAthleteDocument({
      id: ids.document(),
      athleteId: athlete.id,
      type,
      status: "approved",
      reviewedAt: new Date().toISOString(),
      reviewedBy: "seed",
      attachment: {
        name: `${type}-${slugify(athlete.fullName)}.pdf`,
        type: "application/pdf",
        size: 184000,
        dataUrl: "data:application/pdf;base64,"
      }
    }, { now: new Date().toISOString() }));
  });
}

function ensurePlayableTeamRosters() {
  const now = new Date().toISOString();
  state.athletes = (state.athletes || []).map((athlete, index) => completeAthleteForTesting(athlete, index));

  state.teams = (state.teams || []).map((team) => {
    const athletic = athleticForTeam(team);
    const director = directorForAthletic(athletic);
    let confirmations = getTeamConfirmations(team)
      .slice(0, TEAM_ROSTER_LIMITS.max)
      .map((confirmation, index) => {
        let athlete = athleteByRegistration(confirmation.registration);
        if (!athlete) {
          athlete = createRosterAthlete(team, index, confirmation.registration);
          state.athletes.push(athlete);
        }
        return {
          ...confirmation,
          athleteId: athlete?.id || confirmation.athleteId || null,
          status: "accepted",
          confirmedAt: confirmation.confirmedAt || now
        };
      })
      .filter((confirmation, index, list) =>
        list.findIndex((item) => item.registration === confirmation.registration) === index
      );

    while (confirmations.length < TEAM_ROSTER_LIMITS.min) {
      const athlete = createRosterAthlete(team, confirmations.length);
      state.athletes.push(athlete);
      confirmations.push({
        registration: athlete.registrationNumber,
        athleteId: athlete.id,
        status: "accepted",
        confirmedAt: now
      });
    }

    return {
      ...team,
      athleticId: athletic?.id || team.athleticId || null,
      manager: director?.name || team.manager,
      coach: {
        name: director?.name || team.coach?.name || "",
        phone: director?.contact || team.coach?.phone || "",
        document: team.coach?.document || "",
        notes: team.coach?.notes || "Técnico vinculado ao Diretor de Esportes da atlética."
      },
      confirmations,
      athleteRegistrations: confirmations.map((confirmation) => confirmation.registration)
    };
  });

  state.athletes = state.athletes.map((athlete, index) => completeAthleteForTesting(athlete, index));
  state.athletes.forEach(ensureApprovedDocuments);

  const activePairs = new Set();
  state.teams.forEach((team) => {
    getTeamConfirmations(team).forEach((confirmation, index) => {
      if (!confirmation.athleteId) return;
      activePairs.add(`${team.id}:${confirmation.athleteId}`);
      const exists = state.teamMembers.some((member) =>
        member.teamId === team.id && member.athleteId === confirmation.athleteId
      );
      if (!exists) {
        state.teamMembers.push({
          id: `member-${crypto.randomUUID()}`,
          athleteId: confirmation.athleteId,
          teamId: team.id,
          shirtNumber: String((index % 18) + 1),
          position: team.sport === "Vôlei" ? "Universal" : team.sport === "Basquete" ? "Ala" : "Linha",
          isCaptain: index === 0,
          isViceCaptain: index === 1,
          createdAt: now
        });
      }
    });
  });
  state.teamMembers = state.teamMembers.filter((member) => activePairs.has(`${member.teamId}:${member.athleteId}`));
}

function athleteLabelByRegistration(registration) {
  const athlete = athleteByRegistration(registration);
  return athlete ? `${getAthleteDisplayName(athlete)} (${registration})` : `Matrícula ${registration}`;
}

function statusLabel(status) {
  const labels = {
    pending: "Pendente",
    accepted: "Confirmado",
    rejected: "Recusado"
  };
  return labels[status] || "Pendente";
}

function currentAthleteProfile() {
  if (!currentUser) return null;
  return state.athletes.find((athlete) =>
    athlete.userId === currentUser.id ||
    normalizeRegistrationNumber(athlete.registrationNumber) === normalizeRegistrationNumber(currentUser.registration)
  ) || null;
}

function getAthleteDocuments(athleteId) {
  return state.athleteDocuments.filter((document) => document.athleteId === athleteId);
}

function getAthleteHistory(athleteId) {
  return state.athleteHistory.filter((item) => item.athleteId === athleteId);
}

function getAthleteStats(athleteId) {
  return state.athleteStats.filter((item) => item.athleteId === athleteId);
}

function getAthleteTeamEntries(athlete) {
  const registration = normalizeRegistrationNumber(athlete?.registrationNumber || athlete?.registration);
  return state.teams.flatMap((team) => getTeamConfirmations(team)
    .filter((confirmation) => normalizeRegistrationNumber(confirmation.registration) === registration)
    .map((confirmation) => ({
      team,
      confirmation,
      membership: state.teamMembers.find((member) => member.teamId === team.id && member.athleteId === athlete.id)
    })));
}

function athleteEligibility(athlete) {
  return evaluateAthleteEligibility({
    athlete,
    documents: getAthleteDocuments(athlete.id),
    teams: state.teams,
    championshipId: getActiveChampionship()?.id || ""
  });
}

function teamCanBeAccessed(team) {
  return canRoleAccessTeam({ role: currentRole, user: currentUser, team });
}

function teamCanBeEdited(team) {
  return canRoleEditTeam({ role: currentRole, user: currentUser, team });
}

function athleteCanBeAccessed(athlete) {
  const profile = migrateAthleteProfile(athlete);
  if (currentRole === USER_ROLES.organizer) return true;
  if (currentRole === USER_ROLES.sportsDirector) {
    const athletic = athleticForDirector();
    const teamRegistrations = state.teams
      .filter(teamCanBeAccessed)
      .flatMap((team) => getTeamConfirmations(team).map((confirmation) =>
        normalizeRegistrationNumber(confirmation.registration)
      ));
    const registration = normalizeRegistrationNumber(profile.registrationNumber);
    return Boolean(
      (athletic?.id && profile.athleticId === athletic.id)
      || (athletic?.course && profile.course === athletic.course)
      || (currentUser?.course && profile.course === currentUser.course)
      || teamRegistrations.includes(registration)
    );
  }
  if (currentRole === USER_ROLES.athlete) {
    return profile.userId === currentUser?.id
      || normalizeRegistrationNumber(profile.registrationNumber) === normalizeRegistrationNumber(currentUser?.registration);
  }
  return false;
}

function athleteEligibilityByRegistration(registration) {
  const athlete = athleteByRegistration(registration);
  return athlete ? athleteEligibility(athlete) : { eligible: false, issues: ["Atleta não cadastrado."] };
}

function renderMiniQr(code) {
  const hash = [...String(code)].reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return Array.from({ length: 49 }, (_, index) => {
    const active = index < 3 || index % 8 === 0 || ((index * 17 + hash) % 5 < 2);
    return `<span class="${active ? "active" : ""}"></span>`;
  }).join("");
}

function athleteAvatarMarkup(athlete, sizeClass = "") {
  const profile = athlete ? migrateAthleteProfile(athlete) : null;
  const classes = ["athlete-avatar", sizeClass].filter(Boolean).join(" ");
  if (profile?.profileImage?.dataUrl) {
    return `<span class="${classes}"><img src="${profile.profileImage.dataUrl}" alt="" /></span>`;
  }
  return `<span class="${classes}">${profile ? getAthleteInitials(profile) : "?"}</span>`;
}

function userAvatarMarkup(user) {
  const initials = String(user?.name || user?.email || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";
  if (user?.profileImage?.dataUrl) {
    return `<img src="${user.profileImage.dataUrl}" alt="" />`;
  }
  return initials;
}

function renderUserStatus() {
  const userLabel = $("#currentUserLabel");
  const avatar = $("#currentUserAvatar");
  if (!userLabel || !avatar) return;

  userLabel.textContent = currentUser?.name || "Visitante";
  avatar.innerHTML = userAvatarMarkup(currentUser);
}

function renderRegisterPhotoPreview(file = null) {
  const preview = $("#registerProfilePreview");
  if (!preview) return;
  const image = file ? `<img src="${URL.createObjectURL(file)}" alt="" />` : "?";
  preview.innerHTML = `
    <div class="profile-photo-frame">${image}</div>
    <strong>Foto de perfil</strong>
    <span>${file ? "Pré-visualização da foto" : "Clique para adicionar foto"}</span>
  `;
}

function digitalCardMarkup(athlete, options = {}) {
  const profile = migrateAthleteProfile(athlete);
  const code = createDigitalCardCode(profile, getActiveChampionship()?.id);
  const eligibility = athleteEligibility(profile);
  const className = options.compact ? "digital-card compact" : "digital-card";
  const athleticLabel = `${athleticName(profile.athleticId)} - ${profile.course || "Curso não informado"}`;

  return `
    <article class="${className}">
      <div class="digital-card-top">
        <div>
          <span>InterCursos Arena</span>
          <strong>${athleticLabel}</strong>
        </div>
        <span class="tag ${eligibility.eligible ? "accepted" : "pending"}">${eligibility.eligible ? "Elegível" : "Com pendências"}</span>
      </div>
      <div class="digital-card-main">
        ${athleteAvatarMarkup(profile, "large")}
        <div class="digital-card-person">
          <strong>${getAthleteDisplayName(profile)}</strong>
          <span>Matrícula: <strong>${profile.registrationNumber || "Não informada"}</strong></span>
          <span>Curso: ${profile.course || "Não informado"}</span>
        </div>
      </div>
      <div class="digital-card-bottom">
        <div>
          <span>Código de validação</span>
          <strong>${code}</strong>
        </div>
        <div class="qr-grid ${options.compact ? "small" : ""}" aria-label="QR Code visual">${renderMiniQr(code)}</div>
      </div>
    </article>
  `;
}

function openDetailModal(tag, title, content) {
  $("#detailModalTag").textContent = tag;
  $("#detailModalTitle").textContent = title;
  $("#detailModalBody").innerHTML = content;
  $("#detailModal").hidden = false;
}

function closeDetailModal() {
  $("#detailModal").hidden = true;
  $("#detailModalBody").innerHTML = "";
}

function toggleSidebar() {
  const shell = $(".app-shell");
  shell.classList.toggle("sidebar-collapsed");
  const collapsed = shell.classList.contains("sidebar-collapsed");
  const button = $("#toggleSidebar");
  button.title = collapsed ? "Expandir menu" : "Recolher menu";
  button.setAttribute("aria-label", button.title);
}

function canSelfRegister(role) {
  return normalizeRole(role) === USER_ROLES.athlete;
}

function hasRoleAccess(element) {
  const roles = element.dataset.roles;
  if (!roles) return true;
  return roleHasAccess(currentRole, roles);
}

function defaultViewForRole(role) {
  return getDefaultViewForRole(role);
}

function enrolledTeams(championshipId, sport) {
  return state.teams.filter((team) => team.championshipId === championshipId && team.sport === sport);
}

function eligibleTeams(championshipId, sport) {
  return enrolledTeams(championshipId, sport).filter(isTeamValidated);
}

function switchView(viewId) {
  const target = $(`#${viewId}`);
  if (target && !hasRoleAccess(target)) {
    switchView("home");
    return;
  }

  $$(".nav-tab").forEach((button) => button.classList.toggle("active", button.dataset.view === viewId));
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));

  const titles = {
    home: "InterCursos Arena",
    auth: "Acesso à plataforma",
    perfil: currentRole === USER_ROLES.organizer
      ? "Perfil do Organizador"
      : currentRole === USER_ROLES.sportsDirector
        ? "Perfil do Diretor de Esportes"
        : "Perfil do atleta",
    painel: currentRole === USER_ROLES.sportsDirector ? "Painel da atlética" : "Painel do campeonato",
    atleticas: "Atléticas participantes",
    atletas: "Cadastro de atletas",
    times: "Inscrição de times",
    campeonatos: currentRole === USER_ROLES.organizer ? "Criação de campeonatos" : "Campeonato",
    sorteio: "Sorteio e chaveamento"
  };

  $("#pageTitle").textContent = viewId === "atletas" && currentRole === USER_ROLES.athlete
    ? "Convites do atleta"
    : titles[viewId] || "InterCursos Arena";

  if (viewId === "perfil") {
    renderDirectorProfile();
    renderAthleteSelfService();
  }

  if (viewId === "atletas") {
    renderAthletes();
  }
}

function setAuthenticatedUser(user) {
  user.role = normalizeRole(user.role);
  currentUser = user;
  setRole(user.role, defaultViewForRole(user.role));

  if (user.role === "athlete" && user.registration) {
    selectedAthleteRegistration = user.registration;
    const accountInput = $('#athleteAccountForm input[name="registration"]');
    if (accountInput) accountInput.value = user.registration;
  }
}

function setRole(role, targetView = "home") {
  currentRole = normalizeRole(role);
  document.body.dataset.role = currentRole;
  $("#roleLabel").textContent = getRoleLabel(currentRole);
  renderUserStatus();
  renderAccess();
  switchView(targetView);
}

function logout() {
  currentUser = null;
  selectedAthleteRegistration = "";
  setRole("guest", "home");
}

function openAuth(role) {
  selectedAuthRole = normalizeRole(role);
  authMode = "login";
  renderAuth();
  switchView("auth");
}

function setAuthMode(mode) {
  if (mode === "register" && !canSelfRegister(selectedAuthRole)) {
    authMode = "login";
    renderAuth();
    return;
  }
  authMode = mode;
  renderAuth();
}

function renderAuth() {
  if (authMode === "register" && !canSelfRegister(selectedAuthRole)) {
    authMode = "login";
  }
  const label = getRoleLabel(selectedAuthRole);
  $("#auth-title").textContent = `${authMode === "login" ? "Entrar" : "Cadastrar"} como ${label}`;
  $("#authSubtitle").textContent = getRoleDescription(selectedAuthRole);
  $("#authRoleTag").textContent = label;
  $("#authRoleTitle").textContent = `Acesso de ${label}`;
  $("#authRoleDescription").textContent = getRoleDescription(selectedAuthRole);

  const authControl = $(".segmented-control");
  authControl.hidden = !canSelfRegister(selectedAuthRole);
  authControl.classList.toggle("single-option", !canSelfRegister(selectedAuthRole));

  $$("[data-auth-mode]").forEach((button) => {
    if (button.dataset.authMode === "register") {
      button.hidden = !canSelfRegister(selectedAuthRole);
    }
    button.classList.toggle("active", button.dataset.authMode === authMode);
  });

  $("#loginForm").classList.toggle("active", authMode === "login");
  $("#registerForm").classList.toggle("active", authMode === "register");
  if (authMode === "register") renderRegisterPhotoPreview();

  $$(".athlete-auth-field").forEach((element) => {
    element.hidden = selectedAuthRole !== USER_ROLES.athlete;
  });

  $$(".register-course-field").forEach((element) => {
    element.hidden = selectedAuthRole === USER_ROLES.organizer;
  });

  $$(".register-course-row").forEach((row) => {
    row.classList.toggle("single-field", selectedAuthRole === USER_ROLES.sportsDirector);
    row.hidden = selectedAuthRole === USER_ROLES.organizer;
  });

  const registration = $('#registerForm input[name="registration"]');
  const sport = $('#registerForm select[name="sports"]');
  const course = $('#registerForm input[name="course"]');
  if (registration) registration.required = selectedAuthRole === USER_ROLES.athlete;
  if (sport) sport.required = selectedAuthRole === USER_ROLES.athlete;
  if (course) course.required = selectedAuthRole !== USER_ROLES.organizer;

  ["cpf", "birthDate", "gender", "phone", "semester", "acceptedTerms"].forEach((name) => {
    const field = $(`#registerForm [name="${name}"]`);
    if (field) field.required = selectedAuthRole === USER_ROLES.athlete;
  });
}

function renderAccess() {
  $$(".nav-tab").forEach((button) => {
    button.hidden = !hasRoleAccess(button);
  });

  $$(".view[data-roles]").forEach((view) => {
    view.hidden = !hasRoleAccess(view);
  });

  $$(".athlete-only").forEach((element) => {
    element.hidden = currentRole !== USER_ROLES.athlete;
  });

  $$(".director-only").forEach((element) => {
    element.hidden = currentRole !== USER_ROLES.sportsDirector;
  });

  $$(".account-profile").forEach((element) => {
    element.hidden = ![USER_ROLES.sportsDirector, USER_ROLES.organizer].includes(currentRole);
  });

  $$(".committee-only").forEach((element) => {
    element.hidden = currentRole !== USER_ROLES.organizer;
  });

  $$(".staff-only").forEach((element) => {
    element.hidden = ![USER_ROLES.sportsDirector, USER_ROLES.organizer].includes(currentRole);
  });

  $("#logoutRole").hidden = currentRole === USER_ROLES.guest;

  const teamForm = $("#teamForm");
  if (teamForm) {
    const courseInput = teamForm.elements.course;
    const managerInput = teamForm.elements.manager;
    if (currentRole === USER_ROLES.sportsDirector) {
      const athletic = athleticForDirector();
      courseInput.value = athletic?.course || currentUser?.course || courseInput.value;
      managerInput.value = currentUser?.name || directorForAthletic(athletic)?.name || "";
      managerInput.readOnly = true;
      courseInput.readOnly = true;
    } else {
      courseInput.readOnly = false;
      managerInput.readOnly = false;
    }
  }
}

function renderSelects() {
  const allSports = getAllSports();
  const athleteSport = $('#athleteForm select[name="sport"]');
  setOptions(athleteSport, allSports.map((sport) => ({ value: sport, label: sport })), athleteSport?.value);

  const registerSport = $('#registerForm select[name="sports"]');
  setOptions(registerSport, allSports.map((sport) => ({ value: sport, label: sport })), registerSport?.value);

  const documentType = $('#athleteDocumentForm select[name="type"]');
  setOptions(documentType, Object.entries(DOCUMENT_TYPES).map(([value, label]) => ({ value, label })), documentType?.value || "rg");

  const teamChampionship = $('select[name="championshipId"]');
  const selectedChampionshipId = teamChampionship?.value;
  setOptions(
    teamChampionship,
    state.championships.map((championship) => ({ value: championship.id, label: championship.name })),
    selectedChampionshipId || state.championships[0]?.id
  );

  const championship = state.championships.find((item) => item.id === teamChampionship?.value);
  const teamSports = championship?.sports?.length ? championship.sports : allSports;
  const teamSport = $('#teamForm select[name="sport"]');
  setOptions(teamSport, teamSports.map((sport) => ({ value: sport, label: sport })), teamSport?.value);

  const teamFilter = $("#teamSportFilter");
  const previousFilter = normalizeTeamSportFilter(teamFilter.value);
  setOptions(teamFilter, [
    { value: "Todas", label: "Todas as modalidades" },
    ...allSports.map((sport) => ({ value: sport, label: sport }))
  ], previousFilter);
  if (![...teamFilter.options].some((option) => option.selected)) {
    teamFilter.value = "Todas";
  }

  const teamCourseFilter = $("#teamCourseFilter");
  const previousCourseFilter = teamCourseFilter.value || "Todos";
  const allCourses = [...new Set(state.teams.filter(teamCanBeAccessed).map((team) => team.course).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
  const directorCourse = athleticForDirector()?.course || currentUser?.course || allCourses[0] || "";
  if (currentRole === USER_ROLES.sportsDirector) {
    setOptions(teamCourseFilter, directorCourse ? [{ value: directorCourse, label: directorCourse }] : [], directorCourse);
    teamCourseFilter.hidden = true;
  } else {
    teamCourseFilter.hidden = false;
    setOptions(teamCourseFilter, [
      { value: "Todos", label: "Todos os cursos" },
      ...allCourses.map((course) => ({ value: course, label: course }))
    ], previousCourseFilter);
  }

  const sportsField = $('textarea[name="sports"]');
  if (sportsField && !sportsField.value) {
    sportsField.value = defaultSports.slice(0, 4).join(", ");
  }

  const drawChampionship = $("#drawChampionship");
  const selectedDrawChampionship = drawChampionship.value;
  setOptions(drawChampionship, state.championships.map((item) => ({
    value: item.id,
    label: item.name
  })), selectedDrawChampionship || state.championships[0]?.id);

  renderDrawSports();
}

function renderDrawSports() {
  const current = $("#drawSport").value;
  const championship = state.championships.find((item) => item.id === $("#drawChampionship").value);
  const availableSports = championship?.sports?.length ? championship.sports : getAllSports();
  setOptions($("#drawSport"), availableSports.map((sport) => ({ value: sport, label: sport })), current);
}

function renderDashboard() {
  const isDirector = currentRole === USER_ROLES.sportsDirector;
  const athletic = athleticForDirector();
  const visibleTeams = isDirector ? state.teams.filter(teamCanBeAccessed) : state.teams;
  const visibleAthletes = isDirector
    ? state.athletes.map(migrateAthleteProfile).filter(athleteCanBeAccessed)
    : state.athletes;
  const visibleSports = new Set(visibleTeams.map((team) => team.sport));

  $("#metricAthletesLabel").textContent = isDirector ? "Atletas da atlética" : "Atletas";
  $("#metricTeamsLabel").textContent = isDirector ? "Times da atlética" : "Times";
  $("#metricChampionshipsLabel").textContent = isDirector ? "Campeonatos ativos" : "Campeonatos";
  $("#metricSportsLabel").textContent = isDirector ? "Modalidades inscritas" : "Modalidades";
  $("#metricAthletes").textContent = visibleAthletes.length;
  $("#metricTeams").textContent = visibleTeams.length;
  $("#metricChampionships").textContent = isDirector
    ? new Set(visibleTeams.map((team) => team.championshipId)).size
    : state.championships.length;
  $("#metricSports").textContent = visibleSports.size;
  $("#painel-title").textContent = isDirector ? `Resumo da ${athletic?.name || "atlética"}` : "Resumo de inscrições";
  $("#sportBarsDescription").textContent = isDirector ? "Times da sua atlética por modalidade" : "Times inscritos por modalidade";
  $("#pendingDrawsTitle").textContent = isDirector ? "Minha atlética" : "Próximos sorteios";
  $("#pendingDrawsDescription").textContent = isDirector ? "Diretor, vínculos e pendências" : "Campeonatos aguardando grupos";
  renderUserStatus();

  const bars = $("#sportBars");
  const allSports = isDirector ? [...visibleSports] : getAllSports();
  bars.innerHTML = "";
  if (!allSports.length) {
    bars.append(emptyState());
  }
  const max = Math.max(1, ...allSports.map((sport) => visibleTeams.filter((team) => team.sport === sport).length));

  allSports.forEach((sport) => {
    const count = visibleTeams.filter((team) => team.sport === sport).length;
    const row = document.createElement("div");
    row.className = "sport-bar-row";
    row.innerHTML = `
      <strong>${sport}</strong>
      <div class="sport-track"><div class="sport-fill" style="width: ${(count / max) * 100}%"></div></div>
      <span>${count}</span>
    `;
    bars.append(row);
  });

  const pending = $("#pendingDraws");
  pending.innerHTML = "";
  if (isDirector) {
    const pendingTeams = visibleTeams.filter((team) => team.approvalStatus !== TEAM_APPROVAL_STATUSES.approved).length;
    const documentIssues = visibleAthletes.filter((athlete) => athleteEligibility(athlete).missingDocuments.length).length;
    [
      ["Atlética", athletic?.name || currentUser?.course || "Não vinculada"],
      ["Curso", athletic?.course || currentUser?.course || "Não informado"],
      ["Diretor", currentUser?.name || "Não informado"],
      ["Times aguardando aprovação", pendingTeams],
      ["Atletas com pendência documental", documentIssues]
    ].forEach(([label, value]) => {
      const row = document.createElement("div");
      row.className = "stack-item";
      row.innerHTML = `<strong>${label}</strong><span>${value}</span>`;
      pending.append(row);
    });
    return;
  }

  const items = state.championships.flatMap((championship) =>
    championship.sports.map((sport) => {
      const hasDraw = Boolean(state.draws[drawKey(championship.id, sport)]);
      return { championship, sport, hasDraw, count: enrolledTeams(championship.id, sport).length };
    })
  ).filter((item) => !item.hasDraw && item.count > 1);

  if (!items.length) {
    pending.append(emptyState());
    return;
  }

  items.slice(0, 6).forEach((item) => {
    const row = document.createElement("div");
    row.className = "stack-item";
    row.innerHTML = `
      <div>
        <strong>${item.sport}</strong>
        <div>${item.championship.name}</div>
      </div>
      <span class="tag alt">${item.count} times</span>
    `;
    pending.append(row);
  });
}

function renderAthletics() {
  const list = $("#athleticList");
  if (!list) return;
  list.innerHTML = "";

  if (!state.athletics.length) {
    list.append(emptyState());
    return;
  }

  state.athletics
    .slice()
    .sort((a, b) => a.course.localeCompare(b.course, "pt-BR"))
    .forEach((athletic) => {
      const athleteCount = state.athletes.filter((athlete) => migrateAthleteProfile(athlete).course === athletic.course).length;
      const teamCount = state.teams.filter((team) => team.course === athletic.course).length;
      const director = directorForAthletic(athletic);
      const row = document.createElement("div");
      row.className = "stack-item";
      row.innerHTML = `
        <div>
          <strong>${athletic.name}</strong>
          <small>${athletic.course} · ${athleteCount} atletas · ${teamCount} times</small>
          <div class="athletic-director-line">Diretor: ${director ? `${director.name} · ${director.email} · senha ${director.password || "não exibida"}` : "Não vinculado"}</div>
        </div>
        <div class="card-actions">
          <button class="icon-button edit-button" type="button" title="Editar atlética" data-edit-athletic="${athletic.id}">
            <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
              <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"></path>
              <path d="M14 7l3 3"></path>
            </svg>
          </button>
          <button class="icon-button" type="button" title="Remover atlética" data-remove-athletic="${athletic.id}">×</button>
        </div>
      `;
      list.append(row);
    });
}

function renderPendingApprovals() {
  const list = $("#pendingApprovals");
  if (!list) return;
  list.innerHTML = "";

  const pendingTeams = state.teams.filter((team) =>
    (team.approvalStatus || TEAM_APPROVAL_STATUSES.pending) === TEAM_APPROVAL_STATUSES.pending
  );

  const hasPendingItems = pendingTeams.length;
  if (!hasPendingItems) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Nada pendente agora";
    empty.querySelector("span").textContent = "Times enviados pelos Diretores de Esportes aparecerão aqui para aprovação.";
    list.append(empty);
    return;
  }

  pendingTeams.slice(0, 5).forEach((team) => {
    const validation = validateTeamApproval({
      team,
      confirmations: getTeamConfirmations(team),
      athleteEligibilityByRegistration
    });
    const row = document.createElement("div");
    row.className = "stack-item";
    row.innerHTML = `
      <div class="approval-copy">
        <strong>${team.name}</strong>
        <span>${team.course} · ${team.sport} · ${championshipName(team.championshipId)}</span>
        <small>${validation.valid ? "Elenco pronto para aprovação" : validation.errors[0]}</small>
      </div>
      <div class="approval-actions">
        <span class="tag ${validation.valid ? "accepted" : "pending"}">${validation.valid ? "Pronto" : "Com pendência"}</span>
        <button class="secondary-button" type="button" data-view-team="${team.id}">Ver time</button>
        <button class="secondary-button" type="button" data-team-status="approved" data-team-id="${team.id}">Aprovar</button>
        <button class="secondary-button" type="button" data-team-status="rejected" data-team-id="${team.id}">Rejeitar</button>
      </div>
    `;
    list.append(row);
  });

}

function renderAthleteAdminSummary(athletes) {
  const container = $("#athleteAdminSummary");
  if (!container) return;

  const visibleAthleteIds = new Set(athletes.map((athlete) => athlete.id));
  const pendingDocuments = state.athleteDocuments.filter((document) =>
    document.status === "pending" && visibleAthleteIds.has(document.athleteId)
  );
  const eligibleAthletes = athletes.filter((athlete) => athleteEligibility(athlete).eligible).length;
  const irregularAthletes = Math.max(0, athletes.length - eligibleAthletes);
  container.innerHTML = `
    <article>
      <span>Atletas na visão atual</span>
      <strong>${athletes.length}</strong>
    </article>
    <article>
      <span>Elegíveis para jogo</span>
      <strong>${eligibleAthletes}</strong>
    </article>
    <article>
      <span>Com pendências</span>
      <strong>${irregularAthletes}</strong>
    </article>
    <article>
      <span>Documentos pendentes</span>
      <strong>${pendingDocuments.length}</strong>
    </article>
  `;

  if (currentRole === USER_ROLES.organizer && pendingDocuments.length) {
    const review = document.createElement("div");
    review.className = "document-review-strip";
    review.innerHTML = pendingDocuments.slice(0, 4).map((document) => {
      const athlete = state.athletes.find((item) => item.id === document.athleteId);
      return `
        <div>
          <strong>${documentTypeLabel(document.type)}</strong>
          <span>${athlete ? getAthleteDisplayName(athlete) : "Atleta removido"}</span>
          ${athlete ? `<button class="secondary-button" type="button" data-view-athlete="${athlete.id}">Abrir ficha</button>` : ""}
          <button class="secondary-button" type="button" data-document-status="approved" data-document-id="${document.id}">Aprovar</button>
          <button class="secondary-button" type="button" data-document-status="rejected" data-document-id="${document.id}">Rejeitar</button>
        </div>
      `;
    }).join("");
    container.append(review);
  }

  if (currentRole === USER_ROLES.organizer) {
    const issues = document.createElement("div");
    issues.className = "eligibility-strip";
    issues.innerHTML = athletes
      .map(migrateAthleteProfile)
      .filter((athlete) => !athleteEligibility(athlete).eligible)
      .slice(0, 5)
      .map((athlete) => {
        const result = athleteEligibility(athlete);
        return `
          <div>
            <strong>${getAthleteDisplayName(athlete)}</strong>
            <span>${result.issues[0] || "Pendência não informada"}</span>
          </div>
        `;
      }).join("");
    if (issues.innerHTML) container.append(issues);
  }
}

function renderAthletes() {
  const search = $("#athleteSearch");
  const query = search ? search.value.trim().toLowerCase() : "";
  const accessibleAthletes = state.athletes.map(migrateAthleteProfile).filter(athleteCanBeAccessed);
  const athletes = accessibleAthletes.filter((athlete) =>
    [athlete.fullName, athlete.course, athlete.registrationNumber, athlete.primarySport, athlete.email, athlete.cpf].some((field) =>
      String(field || "").toLowerCase().includes(query)
    )
  );

  $("#athleteCountLabel").textContent = `${athletes.length} de ${accessibleAthletes.length} registros`;
  const grid = $("#athleteCards");
  if (grid) grid.innerHTML = "";
  renderAthleteAdminSummary(athletes);

  athletes.forEach((athlete) => {
    const card = document.createElement("article");
    card.className = "athlete-card";
    card.innerHTML = `
      <header>
        <div>
          <strong>${getAthleteDisplayName(athlete)}</strong>
          <div>${athlete.phone || athlete.email || "Sem contato"}</div>
        </div>
        ${athleteAvatarMarkup(athlete)}
      </header>
      <div class="tag-row">
        <span class="tag blue">${athlete.registrationNumber}</span>
        <span class="tag ${athleteStatusTagClass(athlete.status)}">${athleteStatusLabel(athlete.status)}</span>
      </div>
      <div class="athlete-meta">
        <span>Curso <strong>${athlete.course}</strong></span>
        <span>Matrícula <strong>${athlete.registrationNumber}</strong></span>
        <span>Semestre <strong>${athlete.semester || "Não informado"}</strong></span>
        <span>CPF <strong>${maskCpf(athlete.cpf)}</strong></span>
      </div>
      <div class="card-actions">
        <button class="secondary-button" type="button" data-view-athlete="${athlete.id}">Abrir ficha</button>
        ${currentRole === USER_ROLES.organizer ? `<button class="icon-button approve-button" type="button" title="Aprovar atleta" aria-label="Aprovar ${getAthleteDisplayName(athlete)}" data-athlete-status="approved" data-athlete-id="${athlete.id}" ${athlete.status === ATHLETE_STATUSES.approved ? "disabled" : ""}>✓</button>` : ""}
        ${currentRole === USER_ROLES.organizer ? `<button class="icon-button danger-button" type="button" title="Reprovar atleta" aria-label="Reprovar ${getAthleteDisplayName(athlete)}" data-athlete-status="rejected" data-athlete-id="${athlete.id}" ${athlete.status === ATHLETE_STATUSES.rejected ? "disabled" : ""}>×</button>` : ""}
      </div>
    `;
    grid?.append(card);
  });

  if (!athletes.length) {
    grid?.append(emptyState());
  }

  renderConfirmations();
  renderAthleteSelfService();
}

function renderConfirmations() {
  const list = $("#confirmationList");
  list.innerHTML = "";

  if (!selectedAthleteRegistration) {
    list.append(emptyState());
    return;
  }

  const athlete = athleteByRegistration(selectedAthleteRegistration);
  const invitations = state.teams.flatMap((team) => getTeamConfirmations(team)
    .filter((confirmation) => confirmation.registration === selectedAthleteRegistration)
    .map((confirmation) => ({ team, confirmation })));

  if (!athlete) {
    const missing = emptyState();
    missing.querySelector("strong").textContent = "Matrícula não cadastrada";
    missing.querySelector("span").textContent = "Cadastre o atleta antes de confirmar uma inscrição.";
    list.append(missing);
    return;
  }

  if (!invitations.length) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Nenhuma indicação encontrada";
    empty.querySelector("span").textContent = "Quando um responsável indicar esta matrícula, a confirmação aparece aqui.";
    list.append(empty);
    return;
  }

  invitations.forEach(({ team, confirmation }) => {
    const card = document.createElement("article");
    card.className = "confirmation-card";
    const statusLabels = {
      pending: "Pendente",
      accepted: "Confirmada",
      rejected: "Recusada"
    };
    const canAnswer = confirmation.status === "pending";
    card.innerHTML = `
      <header>
        <div>
          <strong>${team.name}</strong>
          <div>${championshipName(team.championshipId)} · ${team.sport}</div>
        </div>
        <span class="tag ${confirmation.status}">${statusLabels[confirmation.status] || "Pendente"}</span>
      </header>
      <div><strong>Responsável:</strong> ${teamResponsibleName(team)}</div>
      ${canAnswer ? `
        <div class="confirmation-actions">
          <button class="primary-button" type="button" data-confirm-registration="${confirmation.registration}" data-team-id="${team.id}">Confirmar inscrição</button>
          <button class="secondary-button" type="button" data-reject-registration="${confirmation.registration}" data-team-id="${team.id}">Recusar</button>
        </div>
      ` : `<p class="confirmation-lock">Resposta registrada. Esta inscrição não pode mais ser alterada pelo atleta.</p>`}
    `;
    list.append(card);
  });
}

function renderAthleteSelfService() {
  const documentList = $("#athleteDocumentList");
  const digitalCard = $("#digitalCard");
  const historyList = $("#athleteHistoryList");
  const teamList = $("#athleteTeamList");
  if (!documentList || !digitalCard || !historyList || !teamList) return;

  documentList.innerHTML = "";
  digitalCard.innerHTML = "";
  historyList.innerHTML = "";
  teamList.innerHTML = "";

  const athlete = currentAthleteProfile()
    ? migrateAthleteProfile(currentAthleteProfile())
    : selectedAthleteRegistration
      ? migrateAthleteProfile(athleteByRegistration(selectedAthleteRegistration) || {})
      : null;

  if (!athlete?.id) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Acesse sua conta de atleta";
    empty.querySelector("span").textContent = "Entre como atleta ou consulte sua matrícula para ver documentos e carteirinha.";
    renderAthleteProfileForm(null);
    teamList.append(empty.cloneNode(true));
    documentList.append(empty.cloneNode(true));
    digitalCard.append(empty.cloneNode(true));
    historyList.append(empty);
    return;
  }

  renderAthleteProfileForm(athlete);
  renderAthleteTeamsOverview(athlete, teamList);

  const documents = getAthleteDocuments(athlete.id);
  if (!documents.length) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Nenhum documento enviado";
    empty.querySelector("span").textContent = `Obrigatórios para elegibilidade: ${REQUIRED_ELIGIBILITY_DOCUMENTS.map(documentTypeLabel).join(" e ")}.`;
    documentList.append(empty);
  } else {
    documents.forEach((athleteDocument) => {
      const card = document.createElement("article");
      card.className = "document-card";
      card.innerHTML = `
        <div>
          <strong>${documentTypeLabel(athleteDocument.type)}</strong>
          <span>${athleteDocument.attachment?.name || "Arquivo sem nome"} · enviado em ${formatDate(athleteDocument.uploadedAt)}</span>
        </div>
        <span class="tag ${athleteDocument.status}">${documentStatusLabel(athleteDocument.status)}</span>
      `;
      documentList.append(card);
    });
  }

  digitalCard.innerHTML = digitalCardMarkup(athlete);

  const history = getAthleteHistory(athlete.id);
  const stats = getAthleteStats(athlete.id);
  if (!history.length && !stats.length) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Histórico em formação";
    empty.querySelector("span").textContent = "Participações, títulos e estatísticas aparecem aqui após os jogos.";
    historyList.append(empty);
    return;
  }

  history.forEach((item) => {
    const row = document.createElement("article");
    row.className = "history-card";
    row.innerHTML = `
      <div>
        <strong>${item.title}</strong>
        <span>${item.championshipName || championshipName(item.championshipId)} · ${item.sport || "Geral"}</span>
      </div>
      <span class="tag blue">${item.season || new Date(item.createdAt).getFullYear()}</span>
    `;
    historyList.append(row);
  });

  stats.forEach((item) => {
    const row = document.createElement("article");
    row.className = "history-card stat-card";
    row.innerHTML = `
      <div>
        <strong>${item.sport}</strong>
        <span>${item.matches} jogos · ${item.points} pontos/gols · ${item.cards} cartões</span>
      </div>
      <span class="tag">${item.teamName}</span>
    `;
    historyList.append(row);
  });
}

function renderAthleteProfileForm(athlete) {
  const form = $("#athleteProfileForm");
  const preview = $("#athleteProfilePreview");
  if (!form) return;

  const profile = athlete ? migrateAthleteProfile(athlete) : null;
  const fields = ["phone", "email", "semester", "bloodType", "height", "weight", "allergies", "emergencyContact"];
  fields.forEach((name) => {
    if (form.elements[name]) form.elements[name].value = profile?.[name] || "";
  });
  form.elements.password.value = "";
  form.elements.passwordConfirmation.value = "";
  form.elements.profileImage.value = "";
  if (preview) {
    preview.innerHTML = `
      <div class="profile-photo-frame">${profile?.profileImage?.dataUrl ? `<img src="${profile.profileImage.dataUrl}" alt="" />` : (profile ? getAthleteInitials(profile) : "?")}</div>
      <strong>${profile ? getAthleteDisplayName(profile) : "Foto de perfil"}</strong>
      <span>${profile ? "Clique para alterar a foto" : "Entre como atleta para adicionar foto"}</span>
    `;
  }
  $$("input, select, button", form).forEach((field) => {
    field.disabled = !athlete?.id;
  });
  if (preview) preview.disabled = !athlete?.id;
}

function renderDirectorProfile() {
  const form = $("#directorProfileForm");
  const summary = $("#directorProfileSummary");
  const preview = $("#directorProfilePreview");
  if (!form || !summary) return;

  summary.innerHTML = "";
  if (preview) preview.innerHTML = "";
  if (![USER_ROLES.sportsDirector, USER_ROLES.organizer].includes(currentRole) || !currentUser) {
    $$("input, button", form).forEach((field) => {
      field.disabled = true;
    });
    return;
  }

  const athletic = athleticForDirector();
  const teams = currentRole === USER_ROLES.organizer
    ? state.teams
    : state.teams.filter((team) => teamCanBeAccessed(team));
  const athletes = currentRole === USER_ROLES.organizer
    ? state.athletes.map(migrateAthleteProfile)
    : state.athletes.map(migrateAthleteProfile).filter(athleteCanBeAccessed);
  form.elements.name.value = currentUser.name || "";
  form.elements.email.value = currentUser.email || "";
  form.elements.contact.value = currentUser.contact || "";
  form.elements.course.value = currentRole === USER_ROLES.organizer
    ? currentUser.course || "Comissão Organizadora"
    : athletic?.course || currentUser.course || "";
  form.elements.password.value = "";
  form.elements.passwordConfirmation.value = "";
  form.elements.profileImage.value = "";
  if (preview) {
    preview.innerHTML = `
      <div class="profile-photo-frame">${userAvatarMarkup(currentUser)}</div>
      <strong>${currentUser.name || "Usuário"}</strong>
      <span>${getRoleLabel(currentRole)}</span>
    `;
  }
  $$("input, button", form).forEach((field) => {
    field.disabled = false;
  });
  form.elements.course.readOnly = true;

  const items = currentRole === USER_ROLES.organizer
    ? [
        ["Perfil", "Organizador"],
        ["Permissão", "Acesso total ao campeonato"],
        ["Atletas visíveis", athletes.length],
        ["Times inscritos", teams.length]
      ]
    : [
        ["Atlética", athletic?.name || "Não vinculada"],
        ["Curso", athletic?.course || currentUser.course || "Não informado"],
        ["Atletas visíveis", athletes.length],
        ["Times inscritos", teams.length]
      ];

  items.forEach(([label, value]) => {
    const item = document.createElement("span");
    item.innerHTML = `<small>${label}</small><strong>${value}</strong>`;
    summary.append(item);
  });
}

function renderAthleteTeamsOverview(athlete, container) {
  const entries = getAthleteTeamEntries(athlete);
  if (!entries.length) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Nenhum time vinculado";
    empty.querySelector("span").textContent = "Os times aparecem aqui quando um diretor indicar sua matrícula.";
    container.append(empty);
    return;
  }

  entries.forEach(({ team, confirmation, membership }) => {
    const card = document.createElement("article");
    card.className = "athlete-team-card";
    card.innerHTML = `
      <div>
        <strong>${team.name}</strong>
        <span>${championshipName(team.championshipId)} · ${team.sport} · ${team.course}</span>
      </div>
      <div class="tag-row">
        <span class="tag ${confirmation.status}">${statusLabel(confirmation.status)}</span>
        ${membership?.isCaptain ? '<span class="tag alt">Capitão</span>' : ""}
        ${membership?.isViceCaptain ? '<span class="tag alt">Vice-capitão</span>' : ""}
        ${membership?.shirtNumber ? `<span class="tag blue">Camisa ${membership.shirtNumber}</span>` : ""}
        ${membership?.position ? `<span class="tag">${membership.position}</span>` : ""}
      </div>
    `;
    container.append(card);
  });
}

function renderInvitedRegistrations() {
  const field = $('textarea[name="registrations"]');
  if (!field) return;
  field.value = invitedRegistrations.join("\n");
}

function renderAthleteLookup() {
  const input = $("#athleteLookupRegistration");
  const result = $("#athleteLookupResult");
  if (!input || !result) return;

  const query = normalizeRegistration(input.value);
  const normalizedQuery = normalizeSearchText(query);
  result.innerHTML = "";

  if (!query) return;

  const athlete = athleteByRegistration(query);

  if (athlete) {
    const card = document.createElement("div");
    card.className = "lookup-card";
    const profile = migrateAthleteProfile(athlete);
    if (athleteCanBeAccessed(athlete)) {
      card.innerHTML = `
        <strong>${getAthleteDisplayName(profile)}</strong>
        <span>${profile.course} · ${profile.registrationNumber} · ${athleteStatusLabel(profile.status)}</span>
      `;
    } else {
      card.innerHTML = `
        <strong>Matrícula vinculada a outra atlética</strong>
        <span>O Diretor de Esportes só pode convidar atletas da própria atlética. Solicite revisão ao Organizador.</span>
      `;
    }
    result.append(card);
    return;
  }

  const matches = state.athletes
    .map(migrateAthleteProfile)
    .filter((profile) => athleteCanBeAccessed(profile))
    .filter((profile) => normalizeSearchText(getAthleteDisplayName(profile)).includes(normalizedQuery))
    .slice(0, 6);

  if (!matches.length) {
    const card = document.createElement("div");
    card.className = "lookup-card";
    card.innerHTML = `
      <strong>Nenhum atleta encontrado por nome</strong>
      <span>Se preferir, digite uma matrícula para salvar o convite mesmo antes do cadastro do atleta.</span>
    `;
    result.append(card);
    return;
  }

  result.innerHTML = matches.map((profile) => `
    <button class="lookup-option" type="button" data-select-invite="${profile.registrationNumber}">
      <strong>${getAthleteDisplayName(profile)}</strong>
      <span>${profile.course} · ${profile.registrationNumber} · ${athleteStatusLabel(profile.status)}</span>
    </button>
  `).join("");
}

function addInvitationByRegistration(registration) {
  const input = $("#athleteLookupRegistration");
  const cleanRegistration = normalizeRegistration(registration);

  if (!cleanRegistration) {
    alert("Digite a matrícula ou selecione um atleta pelo nome para convidar.");
    return;
  }

  if (invitedRegistrations.includes(cleanRegistration)) {
    alert("Esta matrícula já foi adicionada ao convite.");
    return;
  }

  if (invitedRegistrations.length >= TEAM_ROSTER_LIMITS.max) {
    alert(`Cada time pode ter no máximo ${TEAM_ROSTER_LIMITS.max} atletas.`);
    return;
  }

  const athlete = athleteByRegistration(cleanRegistration);
  if (athlete && !athleteCanBeAccessed(athlete)) {
    alert("Esta matrícula pertence a outra atlética e não pode ser convidada por este perfil.");
    return;
  }

  invitedRegistrations.push(cleanRegistration);
  input.value = "";
  $("#athleteLookupResult").innerHTML = "";
  renderInvitedRegistrations();
}

function addInvitationFromLookup() {
  const input = $("#athleteLookupRegistration");
  const query = normalizeRegistration(input.value);
  const athlete = athleteByRegistration(query);

  if (athlete) {
    addInvitationByRegistration(migrateAthleteProfile(athlete).registrationNumber);
    return;
  }

  const matches = state.athletes
    .map(migrateAthleteProfile)
    .filter((profile) => athleteCanBeAccessed(profile))
    .filter((profile) => normalizeSearchText(getAthleteDisplayName(profile)).includes(normalizeSearchText(query)));

  if (matches.length === 1) {
    addInvitationByRegistration(matches[0].registrationNumber);
    return;
  }

  if (!/^\d+$/.test(query)) {
    alert("Selecione um atleta da lista ou digite a matrícula completa para convidar.");
    return;
  }

  addInvitationByRegistration(query);
}

function fillChampionshipForm(championship) {
  const form = $("#championshipForm");
  form.elements.name.value = championship.name;
  form.elements.startDate.value = championship.startDate;
  form.elements.registrationDeadline.value = championship.registrationDeadline || "";
  form.elements.groupSize.value = championship.groupSize;
  form.elements.sports.value = championship.sports.join(", ");
  form.querySelector("button[type='submit']").textContent = "Salvar campeonato";
  switchView("campeonatos");
}

function resetChampionshipForm() {
  const form = $("#championshipForm");
  editingChampionshipId = null;
  form.reset();
  form.elements.sports.value = defaultSports.slice(0, 4).join(", ");
  form.querySelector("button[type='submit']").textContent = "Criar campeonato";
}

function fillTeamForm(team) {
  if (!teamCanBeEdited(team)) {
    alert("Este time não pode ser editado com seu perfil ou após aprovação.");
    return;
  }
  const form = $("#teamForm");
  form.elements.name.value = team.name;
  form.elements.course.value = team.course;
  form.elements.manager.value = teamResponsibleName(team);
  form.elements.championshipId.value = team.championshipId;
  renderSelects();
  form.elements.sport.value = team.sport;
  invitedRegistrations = getTeamConfirmations(team).map((confirmation) => confirmation.registration);
  renderInvitedRegistrations();
  form.querySelector("button[type='submit']").textContent = "Salvar time";
  activeTeamRegistrationChampionshipId = team.championshipId;
  switchView(currentRole === USER_ROLES.sportsDirector ? "campeonatos" : "times");
  if (currentRole === USER_ROLES.sportsDirector) {
    renderChampionships();
  }
}

function parkTeamRegistrationForm() {
  const form = $("#teamForm");
  const parking = $("#teamFormParking");
  if (!form || !parking || parking.contains(form)) return;
  form.hidden = true;
  parking.append(form);
}

function mountTeamRegistrationForm(championshipId) {
  if (currentRole !== USER_ROLES.sportsDirector) return;
  const championship = state.championships.find((item) => item.id === championshipId);
  const slot = $(`[data-team-registration-slot="${championshipId}"]`);
  const form = $("#teamForm");
  if (!championship || !slot || !form) return;

  activeTeamRegistrationChampionshipId = championshipId;
  slot.hidden = false;
  slot.innerHTML = "";
  slot.append(form);
  form.hidden = false;
  form.classList.add("embedded-team-form");

  const athletic = athleticForDirector();
  form.elements.course.value = athletic?.course || currentUser?.course || form.elements.course.value;
  form.elements.manager.value = currentUser?.name || directorForAthletic(athletic)?.name || form.elements.manager.value;
  form.elements.course.readOnly = true;
  form.elements.manager.readOnly = true;
  setOptions(form.elements.championshipId, [{ value: championship.id, label: championship.name }], championship.id);
  setOptions(
    form.elements.sport,
    (championship.sports?.length ? championship.sports : getAllSports()).map((sport) => ({ value: sport, label: sport })),
    form.elements.sport.value
  );
}

function resetTeamForm() {
  const form = $("#teamForm");
  editingTeamId = null;
  activeTeamRegistrationChampionshipId = null;
  invitedRegistrations = [];
  form.reset();
  if (currentRole === USER_ROLES.sportsDirector && currentUser?.course) {
    form.elements.course.value = currentUser.course;
    form.elements.manager.value = currentUser.name || "";
  }
  renderInvitedRegistrations();
  form.querySelector("button[type='submit']").textContent = "Inscrever time";
  parkTeamRegistrationForm();
}

function fillAthleticForm(athletic) {
  const form = $("#athleticForm");
  if (!form || !athletic) return;
  const director = directorForAthletic(athletic);
  editingAthleticId = athletic.id;
  form.elements.name.value = athletic.name || "";
  form.elements.course.value = athletic.course || "";
  form.elements.directorName.value = director?.name || "";
  form.elements.directorEmail.value = director?.email || "";
  form.elements.directorPassword.value = "";
  form.elements.directorContact.value = director?.contact || "";
  form.querySelector("button[type='submit']").textContent = "Salvar atlética";
  $("#resetAthleticForm").hidden = false;
  switchView("atleticas");
}

function resetAthleticForm() {
  const form = $("#athleticForm");
  if (!form) return;
  editingAthleticId = null;
  form.reset();
  form.querySelector("button[type='submit']").textContent = "Cadastrar atlética";
  $("#resetAthleticForm").hidden = true;
}

function showAthleteDetail(athleteId) {
  const rawAthlete = state.athletes.find((item) => item.id === athleteId);
  if (!rawAthlete) return;
  const athlete = migrateAthleteProfile(rawAthlete);
  if (!athleteCanBeAccessed(athlete)) {
    alert("Você não tem permissão para acessar a ficha deste atleta.");
    return;
  }

  const invitations = state.teams.flatMap((team) => getTeamConfirmations(team)
    .filter((confirmation) => confirmation.registration === athlete.registrationNumber)
    .map((confirmation) => ({ team, confirmation })));
  const documents = getAthleteDocuments(athlete.id);
  const history = getAthleteHistory(athlete.id);
  const stats = getAthleteStats(athlete.id);
  const cardCode = createDigitalCardCode(athlete, getActiveChampionship()?.id);

  openDetailModal("Ficha do atleta", getAthleteDisplayName(athlete), `
    <div class="detail-hero">
      ${athleteAvatarMarkup(athlete, "large")}
      <div>
        <strong>${getAthleteDisplayName(athlete)}</strong>
        <span>${athlete.email || athlete.phone || "Sem contato informado"}</span>
      </div>
    </div>
    <div class="detail-grid">
      <span>Status <strong>${athleteStatusLabel(athlete.status)}</strong></span>
      <span>Curso <strong>${athlete.course}</strong></span>
      <span>Semestre <strong>${athlete.semester || "Não informado"}</strong></span>
      <span>Matrícula <strong>${athlete.registrationNumber}</strong></span>
      <span>CPF <strong>${maskCpf(athlete.cpf)}</strong></span>
      <span>Nascimento <strong>${formatDate(athlete.birthDate)}</strong></span>
      <span>Gênero <strong>${athlete.gender || "Não informado"}</strong></span>
      <span>Atlética <strong>${athleticName(athlete.athleticId)}</strong></span>
      <span>Nome social <strong>${athlete.socialName || "Não informado"}</strong></span>
      <span>Tipo sanguíneo <strong>${athlete.bloodType || "Não informado"}</strong></span>
      <span>Altura/Peso <strong>${[athlete.height, athlete.weight].filter(Boolean).join(" · ") || "Não informado"}</strong></span>
      <span>Emergência <strong>${athlete.emergencyContact || "Não informado"}</strong></span>
      <span>Modalidades <strong>${athlete.modalities.map((item) => item.modality).join(", ") || "Nenhuma"}</strong></span>
      <span>Convites <strong>${invitations.length}</strong></span>
      <span>Carteirinha <strong>${cardCode}</strong></span>
      <span>Documentos <strong>${documents.length}</strong></span>
    </div>
    ${digitalCardMarkup(athlete, { compact: true })}
    <div class="detail-section">
      <h3>Documentos</h3>
      ${documents.length ? documents.map((item) => `
        <div class="detail-row">
          <div>
            <strong>${documentTypeLabel(item.type)}</strong>
            <span>${item.attachment?.name || "Arquivo sem nome"} · ${formatDate(item.uploadedAt)}</span>
          </div>
          <div class="document-row-actions">
            <button class="secondary-button compact-button" type="button" data-view-document="${item.id}">Ver documento</button>
            <span class="tag ${item.status}">${documentStatusLabel(item.status)}</span>
          </div>
        </div>
      `).join("") : "<p>Nenhum documento enviado.</p>"}
    </div>
    <div class="detail-section">
      <h3>Histórico de convites</h3>
      ${invitations.length ? invitations.map(({ team, confirmation }) => `
        <div class="detail-row">
          <div>
            <strong>${team.name}</strong>
            <span>${championshipName(team.championshipId)} · ${team.sport}</span>
          </div>
          <span class="tag ${confirmation.status}">${statusLabel(confirmation.status)}</span>
        </div>
      `).join("") : "<p>Nenhum convite registrado para este atleta.</p>"}
    </div>
    <div class="detail-section">
      <h3>Histórico esportivo</h3>
      ${history.length ? history.map((item) => `
        <div class="detail-row">
          <div>
            <strong>${item.title}</strong>
            <span>${item.championshipName || championshipName(item.championshipId)} · ${item.sport || "Geral"}</span>
          </div>
          <span class="tag blue">${item.season || "Atual"}</span>
        </div>
      `).join("") : "<p>Nenhum histórico esportivo registrado.</p>"}
      ${stats.length ? stats.map((item) => `
        <div class="detail-row">
          <div>
            <strong>${item.sport}</strong>
            <span>${item.matches} jogos · ${item.points} pontos/gols · ${item.cards} cartões</span>
          </div>
          <span class="tag">${item.teamName}</span>
        </div>
      `).join("") : ""}
    </div>
  `);
}

function attachmentPreviewMarkup(attachment = {}, emptyMessage = "Este arquivo de exemplo não possui conteúdo anexado.") {
  const dataUrl = String(attachment.dataUrl || "");
  const hasPreview = Boolean(dataUrl && !dataUrl.endsWith("base64,"));
  if (!hasPreview) {
    return `
      <div class="document-preview-empty">
        <strong>Pré-visualização indisponível</strong>
        <span>${emptyMessage}</span>
      </div>
    `;
  }

  const isImage = String(attachment.type || "").startsWith("image/");
  const isText = String(attachment.type || "").startsWith("text/");
  if (isImage) {
    return `<img class="document-preview-image" src="${dataUrl}" alt="${attachment.name || "Documento anexado"}" />`;
  }

  if (isText) {
    return `<iframe class="document-preview-frame" title="${attachment.name || "Documento anexado"}" src="${dataUrl}"></iframe>`;
  }

  return `
    <div class="document-preview-actions">
      <strong>${attachment.name || "Documento anexado"}</strong>
      <span>Use o botão abaixo para abrir o arquivo no visualizador do navegador.</span>
      <a class="secondary-button" href="${dataUrl}" target="_blank" rel="noopener">Abrir documento</a>
    </div>
    <object class="document-preview-frame" data="${dataUrl}" type="${attachment.type || "application/pdf"}">
      <div class="document-preview-empty">
        <strong>O navegador não exibiu a prévia aqui.</strong>
        <span>Clique em Abrir documento para visualizar em uma nova aba.</span>
      </div>
    </object>
  `;
}

function showAttachmentPreview({ title, subtitle, attachment, statusMarkup = "", uploadedAt = "" }) {
  openDetailModal(title, subtitle, `
    <div class="detail-section">
      <div class="detail-row">
        <div>
          <strong>${attachment.name || "Arquivo sem nome"}</strong>
          <span>${uploadedAt ? `${formatDate(uploadedAt)} · ` : ""}${attachment.type || "Tipo não informado"}</span>
        </div>
        ${statusMarkup}
      </div>
      ${attachmentPreviewMarkup(attachment)}
    </div>
  `);
}

function showDocumentPreview(documentId) {
  const athleteDocument = state.athleteDocuments.find((item) => item.id === documentId);
  if (!athleteDocument) return;
  const athlete = state.athletes.find((item) => item.id === athleteDocument.athleteId);
  if (athlete && !athleteCanBeAccessed(athlete)) {
    alert("Você não tem permissão para visualizar este documento.");
    return;
  }

  showAttachmentPreview({
    title: "Documento anexado",
    subtitle: documentTypeLabel(athleteDocument.type),
    attachment: athleteDocument.attachment || {},
    uploadedAt: athleteDocument.uploadedAt,
    statusMarkup: `<span class="tag ${athleteDocument.status}">${documentStatusLabel(athleteDocument.status)}</span>`
  });
}

function showNoticePreview(championshipId) {
  const championship = state.championships.find((item) => item.id === championshipId);
  if (!championship?.notice) return;
  showAttachmentPreview({
    title: "Edital do campeonato",
    subtitle: championship.name,
    attachment: championship.notice
  });
}

function showTeamDetail(teamId) {
  const team = state.teams.find((item) => item.id === teamId);
  if (!team) return;

  const confirmations = getTeamConfirmations(team);
  const accepted = confirmations.filter((item) => item.status === "accepted");
  const pending = confirmations.filter((item) => item.status === "pending");
  const rejected = confirmations.filter((item) => item.status === "rejected");
  openDetailModal("Time completo", team.name, `
    <div class="detail-hero team">
      <div>
        <strong>${team.name}</strong>
        <span>${team.course} · ${team.sport} · ${championshipName(team.championshipId)}</span>
      </div>
      <span class="tag ${team.approvalStatus === TEAM_APPROVAL_STATUSES.approved ? "accepted" : "pending"}">${teamApprovalLabel(team.approvalStatus || TEAM_APPROVAL_STATUSES.pending)}</span>
    </div>
    <div class="team-detail-summary">
      <span>Técnico <strong>${teamResponsibleName(team)}</strong></span>
      <span>Telefone do técnico <strong>${teamResponsibleContact(team)}</strong></span>
      <span>Confirmados <strong>${accepted.length}</strong></span>
      <span>Pendentes <strong>${pending.length}</strong></span>
      <span>Recusados <strong>${rejected.length}</strong></span>
    </div>
    <div class="roster-list">
      ${confirmations.map((confirmation) => {
        const athlete = athleteByRegistration(confirmation.registration);
        const profile = athlete ? migrateAthleteProfile(athlete) : null;
        return `
          <article class="roster-card ${profile ? "clickable" : ""}" ${profile ? `data-view-athlete="${profile.id}" role="button" tabindex="0"` : ""}>
            ${athleteAvatarMarkup(profile)}
            <div>
              <strong>${profile ? getAthleteDisplayName(profile) : "Atleta não cadastrado"}</strong>
              <span>${confirmation.registration}${profile ? ` · ${profile.course}` : ""}</span>
            </div>
            <span class="tag ${confirmation.status}">${statusLabel(confirmation.status)}</span>
          </article>
        `;
      }).join("") || "<p>Nenhum atleta convidado para este time.</p>"}
    </div>
  `);
}

function lineupCards(lineup) {
  if (!lineup) return "<p>Escalação não encontrada.</p>";
  const players = lineup.players || [];
  return players.map((player) => {
    const athlete = state.athletes.find((item) => item.id === player.athlete_id);
    const eligible = player.status !== "irregular";
    return `
      <article class="lineup-card">
        ${athleteAvatarMarkup(athlete)}
        <div>
          <strong>${athlete ? getAthleteDisplayName(athlete) : "Atleta não encontrado"}</strong>
          <span>Camisa ${player.shirt_number || "-"} · ${player.position || "Sem posição"}</span>
          <small>${player.is_starter ? "Titular" : "Reserva"}${player.is_captain ? " · Capitão" : ""}${player.confirmed_presence ? " · Presença confirmada" : ""}</small>
        </div>
        <span class="tag ${eligible ? "accepted" : "pending"}">${eligible ? "Elegível" : "Irregular"}</span>
      </article>
    `;
  }).join("") || "<p>Nenhum atleta escalado.</p>";
}

function eventLabel(type) {
  const labels = {
    GOAL: "Gol",
    ASSIST: "Assistência",
    OWN_GOAL: "Gol contra",
    YELLOW_CARD: "Cartão amarelo",
    RED_CARD: "Cartão vermelho",
    FOUL: "Falta",
    PENALTY_GOAL: "Gol de pênalti",
    PENALTY_MISS: "Pênalti perdido",
    SAVE: "Defesa",
    SUBSTITUTION: "Substituição",
    INJURY: "Lesão",
    TIMEOUT: "Tempo técnico",
    FREE_THROW_MADE: "Lance livre convertido",
    FREE_THROW_MISSED: "Lance livre errado",
    TWO_POINTS_MADE: "Cesta de 2",
    TWO_POINTS_MISSED: "Cesta de 2 errada",
    THREE_POINTS_MADE: "Cesta de 3",
    THREE_POINTS_MISSED: "Cesta de 3 errada",
    REBOUND: "Rebote",
    STEAL: "Roubo",
    TURNOVER: "Perda de bola",
    PERSONAL_FOUL: "Falta pessoal",
    TECHNICAL_FOUL: "Falta técnica",
    UNSPORTSMANLIKE_FOUL: "Falta antidesportiva",
    FOULED_OUT: "Excluído por faltas",
    POINT: "Ponto",
    ACE: "Ace",
    BLOCK: "Bloqueio",
    ATTACK_POINT: "Ataque",
    SERVICE_ERROR: "Erro de saque",
    ATTACK_ERROR: "Erro de ataque",
    RECEPTION_ERROR: "Erro de recepção",
    SET_WIN: "Set vencido",
    WARNING: "Advertência",
    PENALTY: "Penalidade",
    MVP: "MVP",
    OBSERVATION: "Observação"
  };
  return labels[type] || type;
}

function matchTabLabel(tab) {
  const labels = {
    resumo: "Resumo",
    escalacao: "Escalação",
    eventos: "Eventos",
    estatisticas: "Estatísticas",
    penalidades: "Penalidades"
  };
  return labels[tab] || tab;
}

function eventOptionsForSport(sport) {
  return getEventTypesForSport(sport);
}

function eventAthleteTeamId({ eventType, selectedTeamId, teams }) {
  if (eventType === EVENT_TYPES.OWN_GOAL) {
    return selectedTeamId === teams.teamAId ? teams.teamBId : teams.teamAId;
  }
  return selectedTeamId;
}

function lineupPlayerOptions(lineups, selectedTeamId = "", eventType = "", teams = {}) {
  const athleteTeamId = eventAthleteTeamId({ eventType, selectedTeamId, teams });
  const players = lineups.flatMap((lineup) => (lineup.players || []).map((player) => ({
    ...player,
    team_id: lineup.team_id,
    teamName: state.teams.find((team) => team.id === lineup.team_id)?.name || "Time"
  }))).filter((player) => !athleteTeamId || player.team_id === athleteTeamId);
  const placeholder = eventType === EVENT_TYPES.OWN_GOAL
    ? "Selecione o atleta do outro time"
    : "Selecione o atleta";
  return [
    `<option value="">${placeholder}</option>`,
    ...players.map((player) => {
      const athlete = state.athletes.find((item) => item.id === player.athlete_id);
      return `<option value="${player.athlete_id}" data-team="${player.team_id}">${athlete ? getAthleteDisplayName(athlete) : player.athlete_id} · ${player.teamName}</option>`;
    })
  ].join("");
}

function penaltiesMarkup(penalties) {
  if (!penalties.length) return "<p>Nenhuma penalidade automática ou manual registrada.</p>";
  return penalties.map((penalty) => {
    const athlete = state.athletes.find((item) => item.id === penalty.athlete_id);
    const team = state.teams.find((item) => item.id === penalty.team_id);
    return `
      <article class="event-timeline-item">
        <span class="tag pending">${penalty.penalty_type}</span>
        <div>
          <strong>${athlete ? getAthleteDisplayName(athlete) : "Atleta"}</strong>
          <span>${team?.name || "Time"} · ${penalty.reason}</span>
          <small>Suspensão: ${penalty.suspension_matches || 0} jogo(s)</small>
        </div>
      </article>
    `;
  }).join("");
}

function teamStatsMarkup(teamStats, teams) {
  const teamEntries = [
    [teams.teamAId, teams.homeTeam?.name],
    [teams.teamBId, teams.awayTeam?.name]
  ].filter(([teamId]) => teamId);
  return teamEntries.map(([teamId, name]) => {
    const stats = teamStats[teamId] || {};
    return `
      <span>
        <small>${name || teamId}</small>
        <strong>${stats.goals || 0} gols · ${stats.points || 0} pts · ${stats.fouls || 0} faltas · ${stats.red_cards || 0} vermelhos</strong>
      </span>
    `;
  }).join("");
}

function eventTimelineMarkup(events) {
  if (!events.length) return "<p>Nenhum evento registrado.</p>";
  return events.map((event) => {
    const team = state.teams.find((item) => item.id === event.team_id);
    const athlete = state.athletes.find((item) => item.id === event.athlete_id);
    const time = event.minute ? `${event.minute}'` : event.set_number ? `Set ${event.set_number}` : event.quarter_number ? `${event.quarter_number}º quarto` : "Jogo";
    return `
      <article class="event-timeline-item">
        <span class="tag blue">${time}</span>
        <div>
          <strong>${eventLabel(event.event_type)}</strong>
          <span>${athlete ? getAthleteDisplayName(athlete) : "Sem atleta"} · ${team?.name || "Sem time"}</span>
          ${event.description ? `<small>${event.description}</small>` : ""}
        </div>
      </article>
    `;
  }).join("");
}

function showMatchCenter(matchId, activeTab = "resumo") {
  const context = findMatchContext(matchId);
  if (!context) return;
  const { match, championshipId, sport } = context;
  ensureMatchIdentity(match, context.key, context.matchIndex);
  if ((match.score_source || SCORE_SOURCES.manual) === SCORE_SOURCES.events) syncMatchScoreFromEvents(match);

  const teams = matchTeams(match);
  const lineups = ensureMatchLineups(match);
  const events = matchEvents(match.id);
  const latestScore = recalculateScoreFromEvents({ ...match, sport }, events, teams);
  const penalties = refreshMatchPenalties({ ...match, sport });
  const stats = calculateAthleteStats(events);
  const teamStats = calculateTeamStats(events, teams, latestScore);
  const scoreA = match.score_team_a ?? latestScore.score_team_a ?? match.homeScore ?? 0;
  const scoreB = match.score_team_b ?? latestScore.score_team_b ?? match.awayScore ?? 0;
  const matchStatus = match.match_status || normalizeMatchStatus(match.status);
  const canEdit = currentRole === USER_ROLES.organizer && ![MATCH_STATUSES.closed, MATCH_STATUSES.homologated].includes(matchStatus);
  const tabs = ["resumo", "escalacao", "eventos", "estatisticas", "penalidades"];
  const homeLineup = lineups.find((lineup) => lineup.team_id === teams.teamAId);
  const awayLineup = lineups.find((lineup) => lineup.team_id === teams.teamBId);

  openDetailModal("Central da Partida", `${match.home} x ${match.away}`, `
    <div class="match-center" data-match-center="${match.id}">
      <div class="match-center-hero">
        <div>
          <span>${championshipName(championshipId)} · ${sport} · Grupo ${match.group || "-"}</span>
          <strong>${match.home} <b>${scoreA}</b> x <b>${scoreB}</b> ${match.away}</strong>
        </div>
        <span class="tag ${matchStatus === MATCH_STATUSES.homologated ? "accepted" : "blue"}">${matchStatus}</span>
      </div>
      <div class="match-actions">
        <button class="secondary-button" type="button" data-start-match="${match.id}" ${currentRole !== USER_ROLES.organizer || matchStatus !== MATCH_STATUSES.scheduled ? "disabled" : ""}>Iniciar partida</button>
        <button class="secondary-button" type="button" data-finish-match="${match.id}" ${!canEdit ? "disabled" : ""}>Encerrar partida</button>
        <button class="secondary-button" type="button" data-homologate-match="${match.id}" ${currentRole !== USER_ROLES.organizer || matchStatus !== MATCH_STATUSES.closed ? "disabled" : ""}>Homologar</button>
      </div>
      <div class="match-tabs" role="tablist">
        ${tabs.map((tab) => `<button class="${tab === activeTab ? "active" : ""}" type="button" data-match-tab="${tab}">${matchTabLabel(tab)}</button>`).join("")}
      </div>
      <section class="match-tab-panel ${activeTab === "resumo" ? "active" : ""}" data-match-panel="resumo">
        <div class="detail-grid">
          <span>Placar <strong>${scoreA} x ${scoreB}</strong></span>
          <span>Total de eventos <strong>${events.length}</strong></span>
          <span>Penalidades <strong>${penalties.length}</strong></span>
          <span>MVP <strong>${events.find((event) => event.event_type === EVENT_TYPES.MVP)?.description || "Não definido"}</strong></span>
        </div>
        ${currentRole === USER_ROLES.organizer ? `
          <form class="manual-score-form" data-manual-score="${match.id}">
            <input name="score_team_a" inputmode="numeric" pattern="[0-9]*" value="${scoreA}" aria-label="Placar ${match.home}" />
            <input name="score_team_b" inputmode="numeric" pattern="[0-9]*" value="${scoreB}" aria-label="Placar ${match.away}" />
            <input name="manual_score_reason" value="${match.manual_score_reason || ""}" placeholder="Justificativa para placar manual" />
            <button class="secondary-button" type="submit">Salvar placar manual</button>
          </form>
        ` : ""}
        <label class="full-field">Observações da arbitragem
          <textarea data-match-observation="${match.id}" rows="3" ${currentRole !== USER_ROLES.organizer ? "readonly" : ""}>${match.referee_notes || ""}</textarea>
        </label>
      </section>
      <section class="match-tab-panel ${activeTab === "escalacao" ? "active" : ""}" data-match-panel="escalacao">
        <div class="lineup-grid">
          <div><h3>${match.home}</h3>${lineupCards(homeLineup)}</div>
          <div><h3>${match.away}</h3>${lineupCards(awayLineup)}</div>
        </div>
      </section>
      <section class="match-tab-panel ${activeTab === "eventos" ? "active" : ""}" data-match-panel="eventos">
        ${currentRole === USER_ROLES.organizer ? `
          <form class="match-event-form" data-match-event-form="${match.id}">
            <select name="event_type">${eventOptionsForSport(sport).map((type) => `<option value="${type}">${eventLabel(type)}</option>`).join("")}</select>
            <select name="team_id">
              <option value="${teams.teamAId}">${match.home}</option>
              <option value="${teams.teamBId}">${match.away}</option>
            </select>
            <select name="athlete_id">${lineupPlayerOptions(lineups, teams.teamAId, eventOptionsForSport(sport)[0], teams)}</select>
            <input name="minute" placeholder="Minuto" />
            <input name="set_number" placeholder="Set" />
            <input name="quarter_number" placeholder="Quarto" />
            <input name="description" placeholder="Observação" />
            <button class="primary-button" type="submit">Adicionar evento</button>
          </form>
        ` : ""}
        <div class="event-timeline">${eventTimelineMarkup(events)}</div>
      </section>
      <section class="match-tab-panel ${activeTab === "estatisticas" ? "active" : ""}" data-match-panel="estatisticas">
        <div class="stats-grid">
          ${teamStatsMarkup(teamStats, teams)}
          ${Object.entries(stats).map(([athleteId, item]) => {
            const athlete = state.athletes.find((profile) => profile.id === athleteId);
            return `<span><small>${athlete ? getAthleteDisplayName(athlete) : athleteId}</small><strong>${item.goals} gols · ${item.points} pts · ${item.fouls} faltas · ${item.assists} ast</strong></span>`;
          }).join("") || `<p class="stats-empty">As estatísticas dos atletas aparecem aqui após o registro dos eventos.</p>`}
        </div>
      </section>
      <section class="match-tab-panel ${activeTab === "penalidades" ? "active" : ""}" data-match-panel="penalidades">
        <div class="event-timeline">${penaltiesMarkup(penalties)}</div>
      </section>
    </div>
  `);
}

async function registerUser(form) {
  if (!canSelfRegister(selectedAuthRole)) {
    alert("Cadastro direto disponível apenas para atletas. Diretores e organizadores devem usar o acesso criado pela comissão.");
    setAuthMode("login");
    return;
  }

  const formData = new FormData(form);
  const data = Object.fromEntries(formData);
  const selectedSports = formData.getAll("sports").filter(Boolean);
  const email = normalizeEmail(data.email);

  if (!email.includes("@")) {
    alert("Informe um e-mail válido.");
    return;
  }

  if (userByEmail(email)) {
    alert("Já existe uma conta cadastrada com este e-mail.");
    return;
  }

  if (String(data.password || "").length < 6) {
    alert("A senha precisa ter pelo menos 6 caracteres.");
    return;
  }

  const user = {
    id: `usr-${crypto.randomUUID()}`,
    role: selectedAuthRole,
    name: data.name.trim(),
    email,
    password: data.password,
    passwordHash: `local-demo:${btoa(data.password)}`,
    course: data.course?.trim() || "",
    registration: normalizeRegistration(data.registration),
    contact: formatPhone(data.phone || data.contact || "").trim(),
    sport: selectedSports[0] || ""
  };

  if (selectedAuthRole === USER_ROLES.athlete) {
    if (!user.registration) {
      alert("Informe a matrícula para cadastrar uma conta de atleta.");
      return;
    }

    const existingAthlete = athleteByRegistration(user.registration);
    const profileImage = await fileToAttachment(form.elements.profileImage?.files[0]);
    const athleteProfile = createAthleteProfile({
      ...data,
      id: existingAthlete?.id || ids.athlete(),
      userId: user.id,
      fullName: user.name,
      email,
      phone: user.contact,
      registrationNumber: user.registration,
      modalities: selectedSports,
      primarySport: selectedSports[0] || "",
      profileImage: profileImage || existingAthlete?.profileImage || null,
      status: existingAthlete?.status || ATHLETE_STATUSES.pending,
      acceptedTerms: Boolean(data.acceptedTerms)
    });
    const validation = validateAthleteProfile(athleteProfile, state.athletes, {
      ignoreAthleteId: existingAthlete?.id
    });

    if (!validation.valid) {
      alert(validation.errors.join("\n"));
      return;
    }

    if (existingAthlete) {
      state.athletes = state.athletes.map((item) => (
        item.id === existingAthlete.id ? { ...existingAthlete, ...athleteProfile } : item
      ));
    } else {
      state.athletes.push(athleteProfile);
    }

    user.athleteId = athleteProfile.id;
    user.cpf = athleteProfile.cpf;
    user.semester = athleteProfile.semester;
  }

  state.users.push(user);
  saveState();
  form.reset();
  setAuthenticatedUser(user);
  renderAll();
}

function loginUser(form) {
  const data = Object.fromEntries(new FormData(form));
  if (!normalizeEmail(data.email).includes("@")) {
    alert("Informe um e-mail válido.");
    return;
  }

  const user = userByEmail(data.email);

  if (!user || user.password !== data.password || normalizeRole(user.role) !== selectedAuthRole) {
    alert("Conta não encontrada para este perfil ou senha inválida.");
    return;
  }

  form.reset();
  setAuthenticatedUser(user);
  renderAll();
}

function renderTeams() {
  const sportFilterValue = $("#teamSportFilter").value || "Todas";
  const courseFilterValue = $("#teamCourseFilter").value || "Todos";
  const selectedSport = ["Todas", "Todas as modalidades"].includes(sportFilterValue) ? "Todas" : sportFilterValue;
  const selectedCourse = ["Todos", "Todos os cursos"].includes(courseFilterValue) ? "Todos" : courseFilterValue;
  const accessibleTeams = state.teams.filter(teamCanBeAccessed);
  const teams = accessibleTeams.filter((team) =>
    (selectedSport === "Todas" || team.sport === selectedSport)
    && (selectedCourse === "Todos" || team.course === selectedCourse)
  );
  const grid = $("#teamGrid");
  grid.innerHTML = "";
  $("#teamCountLabel").textContent = `${teams.length} de ${accessibleTeams.length} inscrições`;

  if (!teams.length) {
    grid.append(emptyState());
    return;
  }

  teams.forEach((team) => {
    const card = document.createElement("article");
    card.className = "team-card";
    const confirmations = getTeamConfirmations(team);
    const accepted = confirmations.filter((item) => item.status === "accepted");
    const pending = confirmations.filter((item) => item.status === "pending");
    const rejected = confirmations.filter((item) => item.status === "rejected");
    const athletes = accepted.map((item) => athleteLabelByRegistration(item.registration)).join(", ") || "Nenhum atleta confirmado";
    const pendingLabels = pending.map((item) => item.registration).join(", ") || "Nenhuma pendência";
    const rejectedLabels = rejected.map((item) => item.registration).join(", ") || "Nenhuma recusa";
    const approvalStatus = team.approvalStatus || TEAM_APPROVAL_STATUSES.pending;
    const actions = currentRole === USER_ROLES.organizer
      ? `
        <button class="secondary-button" type="button" data-view-team="${team.id}">Time completo</button>
        <button class="icon-button approve-button" type="button" title="Aprovar time" aria-label="Aprovar ${team.name}" data-team-status="approved" data-team-id="${team.id}" ${approvalStatus === TEAM_APPROVAL_STATUSES.approved ? "disabled" : ""}>✓</button>
        <button class="icon-button danger-button" type="button" title="Rejeitar time" aria-label="Rejeitar ${team.name}" data-team-status="rejected" data-team-id="${team.id}" ${approvalStatus === TEAM_APPROVAL_STATUSES.rejected ? "disabled" : ""}>×</button>
      `
      : `
        <button class="secondary-button" type="button" data-view-team="${team.id}">Time Completo</button>
        ${teamCanBeEdited(team) ? `<button class="icon-button edit-button" type="button" title="Editar time" aria-label="Editar ${team.name}" data-edit-team="${team.id}">✎</button>` : ""}
        ${teamCanBeEdited(team) ? `<button class="icon-button danger-button" type="button" title="Remover time" data-remove-team="${team.id}">×</button>` : ""}
      `;
    card.innerHTML = `
      <header class="team-card-header">
        <div class="team-title">
          <strong>${team.name}</strong>
          <div>${team.course}</div>
        </div>
      </header>
      <div class="tag-row">
        <span class="tag">${team.sport}</span>
        <span class="tag blue">${championshipName(team.championshipId)}</span>
        <span class="tag ${approvalStatus === "approved" ? "accepted" : approvalStatus === "rejected" ? "rejected" : "pending"}">${teamApprovalLabel(approvalStatus)}</span>
      </div>
      <div class="team-stats">
        <span>Técnico <strong>${teamResponsibleName(team)}</strong></span>
        <span>Confirmados <strong>${accepted.length}</strong></span>
        <span>Pendentes <strong>${pending.length}</strong></span>
        <span>Recusados <strong>${rejected.length}</strong></span>
      </div>
      <div class="team-roster-summary">
        <span><strong>Confirmados:</strong> ${athletes}</span>
        <span><strong>Pendências:</strong> ${pendingLabels}</span>
        <span><strong>Recusas:</strong> ${rejectedLabels}</span>
      </div>
      <footer class="team-card-actions">
        ${actions}
      </footer>
    `;
    grid.append(card);
  });
}

function renderChampionships() {
  const list = $("#championshipList");
  list.innerHTML = "";
  $("#championshipCountLabel").textContent = `${state.championships.length} eventos`;

  if (!state.championships.length) {
    list.append(emptyState());
    return;
  }

  state.championships.forEach((championship) => {
    const card = document.createElement("article");
    card.className = "championship-card";
    const teamCount = state.teams.filter((team) => team.championshipId === championship.id).length;
    const notice = championship.notice
      ? `<button class="notice-link" type="button" data-view-notice="${championship.id}">Edital: ${championship.notice.name}</button>`
      : "<span>Sem edital anexado</span>";
    const registrationStatus = registrationStatusLabel(championship);
    const registrationTagClass = isRegistrationClosed(championship) ? "rejected" : "accepted";
    const actions = currentRole === USER_ROLES.organizer
      ? `
        <div class="card-actions">
          <button class="secondary-button" type="button" data-edit-championship="${championship.id}">Editar</button>
          <button class="icon-button" type="button" title="Remover campeonato" data-remove-championship="${championship.id}">×</button>
        </div>
      `
      : "";
    card.innerHTML = `
      <header>
        <div class="championship-title">
          <span class="tag blue">${new Date(championship.startDate).getUTCFullYear() || "Temporada"}</span>
          <strong>${championship.name}</strong>
          <div>Campeonato universitário intercursos</div>
        </div>
        ${actions}
      </header>
      <div class="championship-info-grid">
        <span>Início <strong>${formatDate(championship.startDate)}</strong></span>
        <span>Inscrições até <strong>${formatDate(championship.registrationDeadline)}</strong></span>
        <span>Times inscritos <strong>${teamCount}</strong></span>
        <span>Grupos <strong>${championship.groupSize} por grupo</strong></span>
      </div>
      <div class="tag-row">
        ${championship.sports.map((sport) => `<span class="tag">${sport}</span>`).join("")}
        <span class="tag ${registrationTagClass}">${registrationStatus}</span>
      </div>
      <p>${notice}</p>
    `;
    list.append(card);
  });
}

function renderDraw() {
  const championshipId = $("#drawChampionship").value;
  const sport = $("#drawSport").value;
  const draw = state.draws[drawKey(championshipId, sport)];
  const groupsGrid = $("#groupsGrid");
  const matchList = $("#matchList");
  const bracket = $("#bracket");
  const standingsGrid = $("#standingsGrid");
  const generateBracketButton = $("#generateBracket");
  const bracketStatus = $("#bracketStatus");
  groupsGrid.innerHTML = "";
  matchList.innerHTML = "";
  bracket.innerHTML = "";
  standingsGrid.innerHTML = "";
  generateBracketButton.disabled = true;
  generateBracketButton.textContent = "Gerar mata-mata";
  bracketStatus.textContent = "Disponível após a fase de grupos";

  if (!championshipId || !sport || !draw) {
    $("#drawStatus").textContent = "Nenhum sorteio realizado";
    groupsGrid.append(emptyState());
    matchList.append(emptyState());
    bracket.append(emptyState());
    standingsGrid.append(emptyState());
    return;
  }

  $("#drawStatus").textContent = `${draw.groups.length} grupos sorteados`;
  draw.groups.forEach((group) => {
    const card = document.createElement("article");
    card.className = "group-card";
    card.innerHTML = `
      <header><strong>Grupo ${group.name}</strong><span class="tag">${group.teams.length} times</span></header>
      <ol>${group.teams.map((team) => `<li>${team.name}</li>`).join("")}</ol>
    `;
    groupsGrid.append(card);
  });

  const key = drawKey(championshipId, sport);
  draw.matches.forEach((match) => {
    const row = document.createElement("div");
    row.className = "match-row";
    const index = draw.matches.indexOf(match);
    ensureMatchIdentity(match, key, index);
    if ((match.score_source || SCORE_SOURCES.manual) === SCORE_SOURCES.events) syncMatchScoreFromEvents(match);
    row.innerHTML = `
      <span class="tag blue match-order">Jogo ${match.sequence || index + 1}</span>
      <div class="match-teams">
        <strong>${match.home}</strong>
        <span class="match-versus">×</span>
        <strong>${match.away}</strong>
      </div>
      <form class="score-form" data-score-match="${index}">
        <input name="homeScore" inputmode="numeric" pattern="[0-9]*" value="${match.homeScore ?? ""}" aria-label="Placar ${match.home}" />
        <span>:</span>
        <input name="awayScore" inputmode="numeric" pattern="[0-9]*" value="${match.awayScore ?? ""}" aria-label="Placar ${match.away}" />
        <button class="secondary-button" type="submit">Salvar</button>
        <button class="secondary-button" type="button" data-open-match="${match.id}">Abrir partida</button>
      </form>
    `;
    matchList.append(row);
  });

  draw.bracket = normalizeKnockoutBracket(draw.bracket || []);
  const standings = draw.standings || calculateStandings(draw.groups, draw.matches || []);
  const groupStageComplete = isGroupStageComplete(draw.matches || []);
  const champion = getKnockoutChampion(draw.bracket);
  generateBracketButton.disabled = !groupStageComplete || Boolean(draw.bracket.length);
  generateBracketButton.textContent = draw.bracket.length ? "Mata-mata gerado" : "Gerar mata-mata";
  bracketStatus.textContent = champion
    ? `Campeão: ${champion}`
    : groupStageComplete
      ? "Fase de grupos finalizada"
      : "Lance todos os placares para liberar o mata-mata";

  if (!groupStageComplete) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Mata-mata bloqueado";
    empty.querySelector("span").textContent = "A chave será gerada quando todos os jogos da fase de grupos tiverem placar.";
    bracket.append(empty);
  } else if (!draw.bracket?.length) {
    const empty = emptyState();
    empty.querySelector("strong").textContent = "Mata-mata pronto para gerar";
    empty.querySelector("span").textContent = "Clique em Gerar mata-mata para usar a classificação atual.";
    bracket.append(empty);
  } else {
    getBracketRounds(draw.bracket).forEach((round) => {
      const roundSection = document.createElement("section");
      roundSection.className = "bracket-round";
      roundSection.innerHTML = `
        <h3>${round.name}</h3>
        <div class="bracket-round-grid"></div>
      `;

      const roundGrid = $(".bracket-round-grid", roundSection);
      round.matches.forEach((match) => {
        const card = document.createElement("article");
        ensureBracketMatchIdentity(match, key);
        const winner = getKnockoutWinner(match);
        const statusClass = match.status === "bye" || winner ? "accepted" : "pending";
        const statusText = match.status === "bye" ? "Avanço direto" : winner ? "Finalizado" : "Pendente";

        card.className = "bracket-card";
        card.innerHTML = `
          <header>
            <span class="tag blue">Jogo ${match.position}</span>
            <span class="tag ${statusClass}">${statusText}</span>
          </header>
          <div class="bracket-team-line ${winner === match.home ? "winner" : ""}">
            <strong>${match.home}</strong>
            <span>${match.homeScore ?? ""}</span>
          </div>
          <div class="bracket-team-line ${winner === match.away ? "winner" : ""}">
            <strong>${match.away}</strong>
            <span>${match.awayScore ?? ""}</span>
          </div>
          <small>${match.homeSeed || ""}${match.awaySeed ? ` × ${match.awaySeed}` : ""}</small>
          ${match.status === "bye" ? `
            <p class="bracket-note">Avançou automaticamente: <strong>${winner}</strong></p>
          ` : `
            <form class="score-form knockout-score-form" data-bracket-match="${match.id}">
              <input name="homeScore" inputmode="numeric" pattern="[0-9]*" value="${match.homeScore ?? ""}" aria-label="Placar ${match.home}" />
              <span>:</span>
              <input name="awayScore" inputmode="numeric" pattern="[0-9]*" value="${match.awayScore ?? ""}" aria-label="Placar ${match.away}" />
              <button class="secondary-button" type="submit">Salvar</button>
              <button class="secondary-button" type="button" data-open-match="${match.id}">Abrir partida</button>
            </form>
          `}
        `;
        roundGrid.append(card);
      });

      bracket.append(roundSection);
    });
  }

  standings.forEach((groupTable) => {
    const card = document.createElement("article");
    card.className = "standing-card";
    card.innerHTML = `
      <header><strong>Grupo ${groupTable.group}</strong></header>
      <div class="standing-table">
        <span>Time</span><span>Pts</span><span>V</span><span>SG</span><span>PF</span>
        ${groupTable.standings.map((row) => `
          <strong>${row.team}</strong>
          <span>${row.points}</span>
          <span>${row.wins}</span>
          <span>${row.pointBalance}</span>
          <span>${row.pointsFor}</span>
        `).join("")}
      </div>
    `;
    standingsGrid.append(card);
  });
}

function renderAll() {
  renderSelects();
  renderAccess();
  renderAuth();
  renderDashboard();
  renderAthletics();
  renderPendingApprovals();
  renderAthletes();
  renderDirectorProfile();
  renderInvitedRegistrations();
  renderAthleteLookup();
  renderTeams();
  renderChampionships();
  renderDraw();
}

function runDraw() {
  const championshipId = $("#drawChampionship").value;
  const sport = $("#drawSport").value;
  const championship = state.championships.find((item) => item.id === championshipId);
  const teams = eligibleTeams(championshipId, sport);

  if (championship && !isRegistrationClosed(championship)) {
    alert("O sorteio só pode ser realizado após o encerramento das inscrições.");
    return;
  }

  if (!championship || teams.length < 2) {
    alert("É preciso ter pelo menos dois times com todos os atletas confirmados nesta modalidade para sortear.");
    return;
  }

  const draw = createTournamentDraw(teams, {
    qualifiersForSingleGroup: Number(championship.qualifiersForSingleGroup) || 2,
    directSemifinalForFour: Boolean(championship.directSemifinalForFour)
  });

  state.draws[drawKey(championshipId, sport)] = {
    createdAt: new Date().toISOString(),
    format: draw.format,
    groups: draw.groups,
    matches: draw.matches,
    standings: calculateStandings(draw.groups, draw.matches),
    bracket: []
  };

  saveState();
  renderAll();
}

function seedData() {
  const athleteUserId = `usr-${crypto.randomUUID()}`;

  const athleteSeeds = [
    ["Ana Ribeiro", "Engenharia", "20260011", "Futsal"],
    ["Bruno Lima", "Direito", "20260027", "Futsal"],
    ["Gabriel Torres", "Medicina", "20260031", "Futsal"],
    ["Helena Castro", "Arquitetura", "20260032", "Futsal"],
    ["Igor Rocha", "Administração", "20260033", "Futsal"],
    ["Julia Campos", "Psicologia", "20260034", "Futsal"],
    ["Kaique Ramos", "Computação", "20260035", "Futsal"],
    ["Larissa Freitas", "Enfermagem", "20260036", "Futsal"],
    ["Carla Souza", "Medicina", "20260039", "Vôlei"],
    ["Elisa Costa", "Arquitetura", "20260058", "Vôlei"],
    ["Marina Alves", "Nutrição", "20260071", "Vôlei"],
    ["Nicolas Moreira", "Engenharia", "20260072", "Vôlei"],
    ["Olivia Duarte", "Direito", "20260073", "Vôlei"],
    ["Pedro Martins", "Computação", "20260074", "Vôlei"],
    ["Diego Martins", "Administração", "20260044", "Basquete"],
    ["Rafaela Moura", "Direito", "20260081", "Basquete"],
    ["Samuel Pinto", "Engenharia", "20260082", "Basquete"],
    ["Tais Barbosa", "Medicina", "20260083", "Basquete"],
    ["Victor Hugo", "Computação", "20260084", "Basquete"],
    ["Felipe Nunes", "Psicologia", "20260063", "Handebol"],
    ["Wesley Dias", "Educação Física", "20260091", "Handebol"],
    ["Yasmin Lopes", "Fisioterapia", "20260092", "Handebol"],
    ["Zoe Fernandes", "Biomedicina", "20260093", "Handebol"]
  ];

  const seedCpfs = [
    "10000000019", "10000000108", "10000000280", "10000000361", "10000000442",
    "10000000523", "10000000604", "10000000795", "10000000876", "10000000957",
    "10000001090", "10000001171", "10000001252", "10000001333", "10000001414",
    "10000001503", "10000001686", "10000001767", "10000001848", "10000001929",
    "10000002062", "10000002143", "10000002224"
  ];
  const courses = [...new Set(athleteSeeds.map(([, course]) => course))];
  const directorUsers = courses.map((course, index) => {
    const director = defaultDirectorData(course, index);
    return {
      id: `usr-${crypto.randomUUID()}`,
      role: USER_ROLES.sportsDirector,
      name: director.name,
      email: director.email,
      password: director.password,
      passwordHash: `local-demo:${btoa(director.password)}`,
      course,
      registration: "",
      contact: director.contact,
      sport: ""
    };
  });
  state.users = [
    { id: athleteUserId, role: USER_ROLES.athlete, name: "Elisa Costa", email: "atleta@faculdade.edu", password: "123456", passwordHash: "local-demo:MTIzNDU2", course: "Arquitetura", registration: "20260058", contact: "(85) 99000-0058", sport: "Vôlei" },
    ...directorUsers,
    { id: `usr-${crypto.randomUUID()}`, role: USER_ROLES.organizer, name: "Organizador", email: "organizador@faculdade.edu", password: "123456", course: "Coordenação", registration: "", contact: "", sport: "" }
  ];
  state.athletics = courses.map((course) => ({
    id: ids.athletic(),
    name: `Atlética ${course}`,
    course,
    directorUserId: directorUsers.find((user) => user.course === course)?.id || null
  }));

  state.athletes = athleteSeeds.map(([name, course, registration, sport], index) => {
    const email = `${name.toLowerCase().split(" ")[0]}@faculdade.edu`;
    const athletic = state.athletics.find((item) => item.course === course);
    const phone = `(85) 9${String(90000000 + index).slice(1)}`;

    const profile = createAthleteProfile({
      id: ids.athlete(),
      userId: registration === "20260058" ? athleteUserId : null,
      fullName: name,
      email,
      cpf: seedCpfs[index],
      birthDate: `200${index % 5}-0${(index % 9) + 1}-15`,
      gender: index % 2 === 0 ? "Feminino" : "Masculino",
      phone,
      course,
      semester: `${(index % 8) + 1}º semestre`,
      registrationNumber: registration,
      sport,
      position: sport === "Vôlei" ? "Universal" : sport === "Basquete" ? "Ala" : "Linha",
      shirtNumber: String((index % 18) + 1),
      athleticId: athletic?.id || "",
      status: ATHLETE_STATUSES.approved,
      acceptedTerms: true
    }, {
      defaultStatus: ATHLETE_STATUSES.approved,
      now: new Date().toISOString()
    });

    return {
      ...profile,
      bloodType: ["O+", "A+", "B+", "AB+"][index % 4],
      height: `${(1.62 + (index % 12) * 0.03).toFixed(2).replace(".", ",")} m`,
      weight: `${58 + index} kg`,
      emergencyContact: `Contato ${index + 1} · ${phone}`,
      allergies: index % 5 === 0 ? "Alergia informada na ficha" : ""
    };
  });

  const championshipId = ids.championship();
  state.championships = [{
    id: championshipId,
    name: "InterCursos 2026.1",
    startDate: "2026-06-15",
    registrationDeadline: "2026-05-01",
    groupSize: 4,
    sports: ["Futsal", "Vôlei", "Basquete", "Handebol"],
    notice: {
      name: "edital-intercursos-2026.txt",
      type: "text/plain",
      size: 132,
      dataUrl: "data:text/plain;charset=utf-8,Edital%20InterCursos%202026.1%0ANormas%20e%20regras%20do%20campeonato."
    }
  }];

  const teamSeeds = [
    ["Engenharia FC", "Engenharia", "Ana Ribeiro", "Futsal", "20260011"],
    ["Direito United", "Direito", "Bruno Lima", "Futsal", "20260027"],
    ["Medicina Goleia", "Medicina", "Gabriel Torres", "Futsal", "20260031"],
    ["Arquitetura Bola", "Arquitetura", "Helena Castro", "Futsal", "20260032"],
    ["ADM Futsal", "Administração", "Igor Rocha", "Futsal", "20260033"],
    ["Psico Futsal", "Psicologia", "Julia Campos", "Futsal", "20260034"],
    ["Computação FC", "Computação", "Kaique Ramos", "Futsal", "20260035"],
    ["Enfermagem FC", "Enfermagem", "Larissa Freitas", "Futsal", "20260036"],
    ["Med Vôlei", "Medicina", "Carla Souza", "Vôlei", "20260039"],
    ["Arquitetura Net", "Arquitetura", "Elisa Costa", "Vôlei", "20260058"],
    ["Nutri Vôlei", "Nutrição", "Marina Alves", "Vôlei", "20260071"],
    ["Engenharia Saque", "Engenharia", "Nicolas Moreira", "Vôlei", "20260072"],
    ["Direito Block", "Direito", "Olivia Duarte", "Vôlei", "20260073"],
    ["Comp Vôlei", "Computação", "Pedro Martins", "Vôlei", "20260074"],
    ["ADM Cestas", "Administração", "Diego Martins", "Basquete", "20260044"],
    ["Direito Hoops", "Direito", "Rafaela Moura", "Basquete", "20260081"],
    ["Engenharia Dunk", "Engenharia", "Samuel Pinto", "Basquete", "20260082"],
    ["Med Basquete", "Medicina", "Tais Barbosa", "Basquete", "20260083"],
    ["Comp Basket", "Computação", "Victor Hugo", "Basquete", "20260084"],
    ["Psico Hand", "Psicologia", "Felipe Nunes", "Handebol", "20260063"],
    ["Educação Física Hand", "Educação Física", "Wesley Dias", "Handebol", "20260091"],
    ["Fisio Hand", "Fisioterapia", "Yasmin Lopes", "Handebol", "20260092"],
    ["Biomed Hand", "Biomedicina", "Zoe Fernandes", "Handebol", "20260093"]
  ];

  state.teams = teamSeeds.map(([name, course, manager, sport, registration], index) => {
    const athlete = athleteByRegistration(registration);
    return {
      id: ids.team(),
      name,
      course,
      manager,
      sport,
      championshipId,
      coach: {
        name: `Técnico ${course}`,
        phone: `(85) 98888-${String(1000 + index)}`,
        document: "",
        notes: "Informação vinculada ao time, sem login próprio."
      },
      approvalStatus: TEAM_APPROVAL_STATUSES.approved,
      submittedAt: new Date().toISOString(),
      approvedAt: new Date().toISOString(),
      confirmations: [{
        registration,
        athleteId: athlete?.id || null,
        status: "accepted",
        confirmedAt: new Date().toISOString()
      }],
      athleteRegistrations: [registration]
    };
  });
  state.teamMembers = state.teams.map((team) => {
    const confirmation = getTeamConfirmations(team)[0];
    return {
      id: `member-${crypto.randomUUID()}`,
      athleteId: confirmation.athleteId,
      teamId: team.id,
      shirtNumber: String((state.teams.indexOf(team) % 18) + 1),
      position: team.sport === "Vôlei" ? "Universal" : team.sport === "Basquete" ? "Ala" : "Linha",
      isCaptain: true,
      isViceCaptain: false,
      createdAt: new Date().toISOString()
    };
  });
  const elisa = athleteByRegistration("20260058");
  const ana = athleteByRegistration("20260011");
  const bruno = athleteByRegistration("20260027");
  const seededDocuments = [
    [elisa, "rg", "approved", "rg-elisa.pdf"],
    [elisa, "enrollmentProof", "approved", "comprovante-matricula-elisa.pdf"],
    [ana, "rg", "approved", "rg-ana.pdf"],
    [ana, "enrollmentProof", "approved", "comprovante-matricula-ana.pdf"],
    [bruno, "rg", "pending", "rg-bruno.pdf"]
  ];
  state.athleteDocuments = seededDocuments
    .filter(([athlete]) => athlete)
    .map(([athlete, type, status, name]) => createAthleteDocument({
      id: ids.document(),
      athleteId: athlete.id,
      type,
      status,
      attachment: {
        name,
        type: "application/pdf",
        size: 184000,
        dataUrl: "data:application/pdf;base64,"
      }
    }, { now: new Date().toISOString() }));
  state.athleteHistory = state.athletes.slice(0, 8).map((athlete, index) => ({
    id: ids.history(),
    athleteId: athlete.id,
    championshipId,
    championshipName: "InterCursos 2025.2",
    sport: athlete.primarySport,
    title: index % 4 === 0 ? "Campeão da modalidade" : "Participação registrada",
    season: "2025.2",
    createdAt: new Date().toISOString()
  }));
  state.athleteStats = state.athletes.slice(0, 8).map((athlete, index) => ({
    id: ids.stat(),
    athleteId: athlete.id,
    teamName: state.teams.find((team) => getTeamConfirmations(team).some((item) => item.athleteId === athlete.id))?.name || "Time",
    sport: athlete.primarySport,
    matches: 3 + (index % 4),
    points: 1 + (index % 6),
    cards: index % 3,
    createdAt: new Date().toISOString()
  }));
  if (elisa) {
    state.athleteHistory.push({
      id: ids.history(),
      athleteId: elisa.id,
      championshipId,
      championshipName: "InterCursos 2025.2",
      sport: "Vôlei",
      title: "Vice-campeã do vôlei misto",
      season: "2025.2",
      createdAt: new Date().toISOString()
    });
    state.athleteStats.push({
      id: ids.stat(),
      athleteId: elisa.id,
      teamName: "Arquitetura Net",
      sport: "Vôlei",
      matches: 5,
      points: 12,
      cards: 0,
      createdAt: new Date().toISOString()
    });
  }
  ensurePlayableTeamRosters();
  state.draws = {};
  state.matchEvents = [];
  state.matchLineups = [];
  state.matchPenalties = [];
  state.auditLogs = [];
  invitedRegistrations = [];
  editingTeamId = null;
  editingChampionshipId = null;
  editingAthleticId = null;
  currentUser = null;
  saveState();
  renderAll();
  setRole("guest", "home");
}

function wireEvents() {
  $("#toggleSidebar").addEventListener("click", toggleSidebar);

  $$(".nav-tab").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  $$("[data-auth-role]").forEach((button) => {
    button.addEventListener("click", () => openAuth(button.dataset.authRole));
  });

  $$("[data-auth-mode]").forEach((button) => {
    button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
  });

  $("#loginForm").addEventListener("submit", (event) => {
    event.preventDefault();
    loginUser(event.currentTarget);
  });

  $("#registerForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    await registerUser(event.currentTarget);
  });

  $("#logoutRole").addEventListener("click", logout);
  $("#resetAthleticForm").addEventListener("click", resetAthleticForm);

  $("#athleteForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.registration = normalizeRegistration(data.registration);
    if (state.athletes.some((athlete) => athlete.registration === data.registration)) {
      alert("Já existe um atleta cadastrado com esta matrícula.");
      return;
    }
    state.athletes.push({ id: ids.athlete(), ...data });
    event.currentTarget.reset();
    saveState();
    renderAll();
  });

  $("#athleticForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (currentRole !== USER_ROLES.organizer) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const name = String(data.name || "").trim();
    const course = String(data.course || "").trim();
    const directorName = String(data.directorName || "").trim();
    const directorEmail = normalizeEmail(data.directorEmail);
    const directorPassword = String(data.directorPassword || "").trim();
    const directorContact = String(data.directorContact || "").trim();
    const previousAthletic = state.athletics.find((athletic) => athletic.id === editingAthleticId);
    const currentDirector = directorForAthletic(previousAthletic);

    if (!name || !course || !directorName || !directorEmail) {
      alert("Informe a atlética, o curso e os dados de login do Diretor de Esportes.");
      return;
    }

    if (!directorEmail.includes("@")) {
      alert("Informe um e-mail válido para o Diretor de Esportes.");
      return;
    }

    if (!editingAthleticId && directorPassword.length < 6) {
      alert("Informe uma senha inicial com pelo menos 6 caracteres para o Diretor de Esportes.");
      return;
    }

    if (directorPassword && directorPassword.length < 6) {
      alert("A nova senha do Diretor de Esportes precisa ter pelo menos 6 caracteres.");
      return;
    }

    const duplicate = state.athletics.some((athletic) =>
      athletic.id !== editingAthleticId && (
      athletic.course.toLowerCase() === course.toLowerCase()
      || athletic.name.toLowerCase() === name.toLowerCase()
      )
    );

    if (duplicate) {
      alert("Já existe uma atlética cadastrada com este nome ou curso.");
      return;
    }

    const duplicatedUser = state.users.find((user) =>
      normalizeEmail(user.email) === directorEmail && user.id !== currentDirector?.id
    );

    if (duplicatedUser) {
      alert("Já existe uma conta cadastrada com este e-mail.");
      return;
    }

    const directorUser = {
      id: currentDirector?.id || `usr-${crypto.randomUUID()}`,
      role: USER_ROLES.sportsDirector,
      name: directorName,
      email: directorEmail,
      password: directorPassword || currentDirector?.password || "",
      passwordHash: directorPassword ? `local-demo:${btoa(directorPassword)}` : currentDirector?.passwordHash || "",
      course,
      registration: "",
      contact: directorContact,
      sport: ""
    };

    if (currentDirector) {
      state.users = state.users.map((user) => (user.id === currentDirector.id ? directorUser : user));
    } else {
      state.users.push(directorUser);
    }

    const athletic = {
      id: editingAthleticId || ids.athletic(),
      name,
      course,
      directorUserId: directorUser.id,
      createdAt: previousAthletic?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (editingAthleticId) {
      state.athletics = state.athletics.map((item) => (item.id === editingAthleticId ? athletic : item));
    } else {
      state.athletics.push(athletic);
    }

    resetAthleticForm();
    saveState();
    renderAll();
  });

  $("#teamForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const athleteRegistrations = parseList(data.registrations).map(normalizeRegistration);
    if (currentRole === USER_ROLES.sportsDirector) {
      const athletic = athleticForDirector();
      data.course = athletic?.course || currentUser?.course || data.course;
    }

    if (!state.championships.length) {
      alert("Crie um campeonato antes de inscrever times.");
      return;
    }

    const championship = state.championships.find((item) => item.id === data.championshipId);
    if (!editingTeamId && isRegistrationClosed(championship)) {
      alert("O prazo de inscrições deste campeonato já foi encerrado. Não é possível inscrever novos times.");
      return;
    }

    if (!athleteRegistrations.length) {
      alert("Informe pelo menos uma matrícula para indicar atletas ao time.");
      return;
    }

    if (athleteRegistrations.length < TEAM_ROSTER_LIMITS.min || athleteRegistrations.length > TEAM_ROSTER_LIMITS.max) {
      alert(`Cada time precisa ter entre ${TEAM_ROSTER_LIMITS.min} e ${TEAM_ROSTER_LIMITS.max} atletas convidados.`);
      return;
    }

    const duplicateRegistration = findDuplicateModalityRegistration({
      registrations: athleteRegistrations,
      teams: state.teams,
      championshipId: data.championshipId,
      sport: data.sport,
      currentTeamId: editingTeamId
    });

    if (duplicateRegistration) {
      alert(`A matrícula ${duplicateRegistration} já está inscrita em outro time desta modalidade neste campeonato.`);
      return;
    }

    const previousTeam = state.teams.find((team) => team.id === editingTeamId);
    if (previousTeam && !teamCanBeEdited(previousTeam)) {
      alert("Este time não pode ser editado com seu perfil ou após aprovação.");
      return;
    }
    const previousConfirmations = previousTeam ? getTeamConfirmations(previousTeam) : [];
    const confirmations = athleteRegistrations.map((registration) => {
      const previous = previousConfirmations.find((confirmation) => confirmation.registration === registration);
      return {
        registration,
        athleteId: athleteByRegistration(registration)?.id || previous?.athleteId || null,
        status: previous?.status || "pending",
        confirmedAt: previous?.confirmedAt || null
      };
    });

    delete data.registrations;
    const teamAthletic = state.athletics.find((athletic) => athletic.course === data.course);
    const teamDirector = directorForAthletic(teamAthletic);
    data.manager = teamDirector?.name || data.manager;
    const coach = {
      name: teamDirector?.name || String(data.manager || "").trim(),
      phone: teamDirector?.contact || "",
      document: "",
      notes: "Técnico vinculado ao Diretor de Esportes da atlética."
    };
    const team = {
      id: editingTeamId || ids.team(),
      ...data,
      athleticId: teamAthletic?.id || previousTeam?.athleticId || null,
      coach,
      athleteRegistrations,
      confirmations,
      ownerUserId: previousTeam?.ownerUserId || currentUser?.id || null,
      approvalStatus: previousTeam?.approvalStatus || TEAM_APPROVAL_STATUSES.pending,
      submittedAt: previousTeam?.submittedAt || new Date().toISOString()
    };

    if (editingTeamId) {
      state.teams = state.teams.map((item) => (item.id === editingTeamId ? team : item));
    } else {
      state.teams.push(team);
    }

    resetTeamForm();
    saveState();
    renderAll();
  });

  $("#championshipForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const selectedSports = parseList(data.sports);
    const notice = await fileToAttachment(form.elements.notice.files[0]);

    if (!selectedSports.length) {
      alert("Digite pelo menos uma modalidade.");
      return;
    }

    const previous = state.championships.find((championship) => championship.id === editingChampionshipId);
    if (data.registrationDeadline > data.startDate) {
      alert("A data limite das inscrições não pode ser posterior à data de início do campeonato.");
      return;
    }

    const championship = {
      id: editingChampionshipId || ids.championship(),
      name: data.name,
      startDate: data.startDate,
      registrationDeadline: data.registrationDeadline,
      groupSize: Number(data.groupSize),
      sports: selectedSports,
      notice: notice || previous?.notice || null
    };

    if (editingChampionshipId) {
      state.championships = state.championships.map((item) => (
        item.id === editingChampionshipId ? championship : item
      ));
    } else {
      state.championships.unshift(championship);
    }

    resetChampionshipForm();
    saveState();
    renderAll();
  });

  $("#athleteAccountForm").addEventListener("submit", (event) => {
    event.preventDefault();
    selectedAthleteRegistration = normalizeRegistration(new FormData(event.currentTarget).get("registration"));
    renderConfirmations();
    renderAthleteSelfService();
  });

  $("#athleteProfileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const athlete = currentAthleteProfile()
      || (selectedAthleteRegistration ? athleteByRegistration(selectedAthleteRegistration) : null);
    if (!athlete) {
      alert("Entre como atleta ou consulte sua matrícula antes de editar o perfil.");
      return;
    }

    const data = Object.fromEntries(new FormData(event.currentTarget));
    const profileImage = await fileToAttachment(event.currentTarget.elements.profileImage.files[0]);
    const currentProfile = migrateAthleteProfile(athlete);
    const email = normalizeEmail(data.email);
    const phone = String(data.phone || "").trim();

    if (!email.includes("@")) {
      alert("Informe um e-mail válido.");
      return;
    }

    const emailAlreadyUsed = state.users.some((user) =>
      user.id !== currentProfile.userId && normalizeEmail(user.email) === email
    ) || state.athletes.some((item) =>
      item.id !== currentProfile.id && normalizeEmail(item.email) === email
    );

    if (emailAlreadyUsed) {
      alert("Já existe uma conta ou atleta com este e-mail.");
      return;
    }

    if (data.password || data.passwordConfirmation) {
      if (String(data.password).length < 6) {
        alert("A nova senha deve ter pelo menos 6 caracteres.");
        return;
      }
      if (data.password !== data.passwordConfirmation) {
        alert("A confirmação da senha não confere.");
        return;
      }
    }

    const mainModality = currentProfile.modalities[0] || { modality: currentProfile.primarySport || "" };
    const updatedProfile = {
      ...currentProfile,
      email,
      phone,
      contact: phone,
      semester: String(data.semester || "").trim(),
      bloodType: data.bloodType || "",
      height: String(data.height || "").trim(),
      weight: String(data.weight || "").trim(),
      allergies: String(data.allergies || "").trim(),
      emergencyContact: String(data.emergencyContact || "").trim(),
      profileImage: profileImage || currentProfile.profileImage || null,
      modalities: [
        {
          ...mainModality,
          position: mainModality.position || "",
          shirtNumber: mainModality.shirtNumber || ""
        },
        ...currentProfile.modalities.slice(1)
      ],
      updatedAt: new Date().toISOString()
    };

    state.athletes = state.athletes.map((item) => (item.id === athlete.id ? updatedProfile : item));
    state.users = state.users.map((user) => (
      user.id === currentProfile.userId
        ? {
            ...user,
            email,
            contact: phone,
            semester: updatedProfile.semester,
            ...(data.password ? {
              password: data.password,
              passwordHash: `local-demo:${btoa(String(data.password))}`
            } : {})
          }
        : user
    ));
    if (currentUser?.id === currentProfile.userId) {
      currentUser.email = email;
      currentUser.contact = updatedProfile.phone;
      currentUser.semester = updatedProfile.semester;
      currentUser.profileImage = updatedProfile.profileImage || currentUser.profileImage || null;
      if (data.password) {
        currentUser.password = data.password;
        currentUser.passwordHash = `local-demo:${btoa(String(data.password))}`;
      }
    }
    saveState();
    renderAll();
  });

  $("#directorProfileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (![USER_ROLES.sportsDirector, USER_ROLES.organizer].includes(currentRole) || !currentUser) {
      alert("Entre com um perfil autorizado para editar estes dados.");
      return;
    }

    const data = Object.fromEntries(new FormData(event.currentTarget));
    const profileImage = await fileToAttachment(event.currentTarget.elements.profileImage?.files[0]);
    const name = String(data.name || "").trim();
    const email = normalizeEmail(data.email);
    const contact = String(data.contact || "").trim();

    if (!name || !email.includes("@")) {
      alert("Informe nome e e-mail válidos.");
      return;
    }

    const emailAlreadyUsed = state.users.some((user) =>
      user.id !== currentUser.id && normalizeEmail(user.email) === email
    );
    if (emailAlreadyUsed) {
      alert("Já existe uma conta cadastrada com este e-mail.");
      return;
    }

    if (data.password || data.passwordConfirmation) {
      if (String(data.password).length < 6) {
        alert("A nova senha deve ter pelo menos 6 caracteres.");
        return;
      }
      if (data.password !== data.passwordConfirmation) {
        alert("A confirmação da senha não confere.");
        return;
      }
    }

    state.users = state.users.map((user) => (
      user.id === currentUser.id
        ? {
            ...user,
            name,
            email,
            contact,
            profileImage: profileImage || user.profileImage || null,
            ...(data.password ? {
              password: data.password,
              passwordHash: `local-demo:${btoa(String(data.password))}`
            } : {})
          }
        : user
    ));

    currentUser = state.users.find((user) => user.id === currentUser.id) || currentUser;
    event.currentTarget.elements.profileImage.value = "";
    saveState();
    renderAll();
  });

  $("#directorProfileForm")?.elements.profileImage?.addEventListener("change", (event) => {
    const preview = $("#directorProfilePreview");
    const file = event.currentTarget.files?.[0];
    if (!preview || !file) return;
    const previewUrl = URL.createObjectURL(file);
    preview.innerHTML = `
      <div class="profile-photo-frame"><img src="${previewUrl}" alt="" /></div>
      <strong>${currentUser?.name || "Usuário"}</strong>
      <span>Pré-visualização da nova foto</span>
    `;
  });

  $("#directorProfilePreview")?.addEventListener("click", () => {
    $("#directorProfileForm")?.elements.profileImage?.click();
  });

  $("#registerForm")?.elements.profileImage?.addEventListener("change", (event) => {
    const file = event.currentTarget.files?.[0];
    renderRegisterPhotoPreview(file || null);
  });

  $("#registerProfilePreview")?.addEventListener("click", () => {
    $("#registerForm")?.elements.profileImage?.click();
  });

  $("#registerForm")?.elements.cpf?.addEventListener("input", (event) => {
    event.currentTarget.value = formatCpf(event.currentTarget.value);
  });

  $("#registerForm")?.elements.phone?.addEventListener("input", (event) => {
    event.currentTarget.value = formatPhone(event.currentTarget.value);
  });

  $("#athleteProfileForm")?.elements.phone?.addEventListener("input", (event) => {
    event.currentTarget.value = formatPhone(event.currentTarget.value);
  });

  $("#athleteProfileForm")?.elements.profileImage?.addEventListener("change", (event) => {
    const preview = $("#athleteProfilePreview");
    const file = event.currentTarget.files?.[0];
    if (!preview || !file) return;
    const previewUrl = URL.createObjectURL(file);
    preview.innerHTML = `
      <div class="profile-photo-frame"><img src="${previewUrl}" alt="" /></div>
      <strong>Foto de perfil</strong>
      <span>Pré-visualização da nova foto</span>
    `;
  });

  $("#athleteProfilePreview")?.addEventListener("click", () => {
    $("#athleteProfileForm")?.elements.profileImage?.click();
  });

  $("#athleteDocumentForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const athlete = currentAthleteProfile()
      || (selectedAthleteRegistration ? athleteByRegistration(selectedAthleteRegistration) : null);
    if (!athlete) {
      alert("Entre como atleta ou consulte sua matrícula antes de enviar documentos.");
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);
    const attachment = await fileToAttachment(data.get("document"));

    try {
      state.athleteDocuments.push(createAthleteDocument({
        id: ids.document(),
        athleteId: athlete.id,
        type: data.get("type"),
        attachment
      }));
      form.reset();
      saveState();
      renderAll();
    } catch (error) {
      alert(error.message);
    }
  });

  $("#athleteSearch").addEventListener("input", renderAthletes);
  $("#teamSportFilter").addEventListener("change", renderTeams);
  $("#teamCourseFilter").addEventListener("change", renderTeams);
  $('select[name="championshipId"]').addEventListener("change", renderSelects);
  $("#athleteLookupRegistration").addEventListener("input", renderAthleteLookup);
  $("#athleteLookupRegistration").addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addInvitationFromLookup();
  });
  $("#addInvite").addEventListener("click", addInvitationFromLookup);
  $("#matchList").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target.closest("[data-score-match]");
    if (!form) return;

    const championshipId = $("#drawChampionship").value;
    const sport = $("#drawSport").value;
    const key = drawKey(championshipId, sport);
    const draw = state.draws[key];
    const match = draw?.matches?.[Number(form.dataset.scoreMatch)];
    if (!draw || !match) {
      alert("Partida não encontrada.");
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    const homeScore = parseScoreValue(data.homeScore);
    const awayScore = parseScoreValue(data.awayScore);
    if (homeScore === null || awayScore === null) {
      alert("Informe placares válidos antes de salvar.");
      return;
    }

    match.homeScore = homeScore;
    match.awayScore = awayScore;
    match.score_team_a = homeScore;
    match.score_team_b = awayScore;
    match.score_source = SCORE_SOURCES.manual;
    match.manual_score_reason = match.manual_score_reason || "Placar informado pelo Organizador na listagem de jogos.";
    match.status = "finished";
    match.match_status = MATCH_STATUSES.closed;
    draw.standings = calculateStandings(draw.groups, draw.matches);
    draw.bracket = [];
    saveState();
    renderDraw();
  });
  $("#bracket").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target.closest("[data-bracket-match]");
    if (!form) return;

    const championshipId = $("#drawChampionship").value;
    const sport = $("#drawSport").value;
    const key = drawKey(championshipId, sport);
    const draw = state.draws[key];
    if (!draw) {
      alert("Chave eliminatória não encontrada.");
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    try {
      const updatedBracket = updateKnockoutMatchScore(
        draw.bracket,
        form.dataset.bracketMatch,
        data.homeScore,
        data.awayScore
      );
      draw.bracket = advanceKnockoutBracket(updatedBracket).bracket;
      saveState();
      renderDraw();
    } catch (error) {
      alert(error.message);
    }
  });
  $("#closeDetailModal").addEventListener("click", closeDetailModal);
  $("#detailModal").addEventListener("click", (event) => {
    if (event.target.id === "detailModal") closeDetailModal();
  });
  $("#detailModal").addEventListener("submit", (event) => {
    const manualScoreForm = event.target.closest("[data-manual-score]");
    if (manualScoreForm) {
      event.preventDefault();
      if (currentRole !== USER_ROLES.organizer) return;
      const context = findMatchContext(manualScoreForm.dataset.manualScore);
      if (!context) return;
      const data = Object.fromEntries(new FormData(manualScoreForm));
      const scoreA = Number(data.score_team_a);
      const scoreB = Number(data.score_team_b);
      if (!Number.isFinite(scoreA) || !Number.isFinite(scoreB)) {
        alert("Informe placares válidos.");
        return;
      }
      if (!String(data.manual_score_reason || "").trim()) {
        alert("Informe a justificativa para salvar o placar manual.");
        return;
      }
      Object.assign(context.match, {
        score_team_a: scoreA,
        score_team_b: scoreB,
        homeScore: scoreA,
        awayScore: scoreB,
        score_source: SCORE_SOURCES.manual,
        manual_score_reason: String(data.manual_score_reason || "").trim()
      });
      addAuditLog("MATCH_SCORE_UPDATED_MANUAL", "match", context.match.id, {
          matchId: context.match.id,
          score: `${scoreA}x${scoreB}`
        });
      maybeAdvanceKnockoutMatch(context);
      saveState();
      renderDraw();
      showMatchCenter(context.match.id, "resumo");
      return;
    }

    const form = event.target.closest("[data-match-event-form]");
    if (!form) return;
    event.preventDefault();
    if (currentRole !== USER_ROLES.organizer) return;
    const context = findMatchContext(form.dataset.matchEventForm);
    if (!context) return;

    const data = Object.fromEntries(new FormData(form));
    const lineups = ensureMatchLineups(context.match);
    const lineupPlayers = lineupPlayersForMatch(context.match.id);
    const selectedPlayer = lineupPlayers.find((player) => player.athlete_id === data.athlete_id);
    try {
      const result = addMatchEvent({
        match: {
          ...context.match,
          sport: context.sport,
          status: context.match.match_status || MATCH_STATUSES.scheduled
        },
        events: matchEvents(context.match.id),
        teams: matchTeams(context.match),
        role: currentRole,
        lineupPlayers,
        event: {
          id: ids.matchEvent(),
          team_id: selectedPlayer?.team_id || data.team_id,
          athlete_id: data.athlete_id || "",
          event_type: data.event_type,
          minute: data.minute,
          set_number: data.set_number,
          quarter_number: data.quarter_number,
          description: data.description,
          created_by: currentUser?.id || ""
        }
      });
      state.matchEvents = [
        ...state.matchEvents.filter((item) => item.match_id !== context.match.id),
        ...result.events
      ];
      const { status: eventMatchStatus, ...scoreFields } = result.match;
      Object.assign(context.match, scoreFields, {
        match_status: eventMatchStatus,
        status: context.match.status,
        homeScore: result.match.score_team_a,
        awayScore: result.match.score_team_b
      });
      maybeAdvanceKnockoutMatch(context);
      const nextPenalties = applyAutomaticPenalties(result.events, {
        match: { ...context.match, sport: context.sport },
        existingPenalties: matchPenalties(context.match.id),
        appliedBy: currentUser?.id || ""
      });
      state.matchPenalties = [
        ...state.matchPenalties.filter((item) => item.match_id !== context.match.id),
        ...nextPenalties
      ];
      addAuditLog("MATCH_EVENT_CREATED", "match_event", result.event.id, {
        matchId: context.match.id,
        eventType: result.event.event_type
      });
      result.automaticEvents.forEach((automaticEvent) => {
        addAuditLog("MATCH_EVENT_CREATED_AUTOMATIC", "match_event", automaticEvent.id, {
          matchId: context.match.id,
          eventType: automaticEvent.event_type
        });
      });
      saveState();
      renderDraw();
      showMatchCenter(context.match.id, "eventos");
    } catch (error) {
      alert(error.message);
    }
  });
  $("#detailModal").addEventListener("change", (event) => {
    const eventSelect = event.target.closest('[data-match-event-form] select[name="event_type"], [data-match-event-form] select[name="team_id"]');
    if (eventSelect) {
      const form = eventSelect.closest("[data-match-event-form]");
      const context = findMatchContext(form.dataset.matchEventForm);
      if (context) {
        const teams = matchTeams(context.match);
        const lineups = ensureMatchLineups(context.match);
        const athleteSelect = form.elements.athlete_id;
        athleteSelect.innerHTML = lineupPlayerOptions(lineups, form.elements.team_id.value, form.elements.event_type.value, teams);
      }
    }

    const observation = event.target.closest("[data-match-observation]");
    if (!observation || currentRole !== USER_ROLES.organizer) return;
    const context = findMatchContext(observation.dataset.matchObservation);
    if (!context) return;
    context.match.referee_notes = observation.value;
    addAuditLog("MATCH_NOTES_UPDATED", "match", context.match.id);
    saveState();
  });
  $("#drawChampionship").addEventListener("change", () => {
    renderDrawSports();
    renderDraw();
  });
  $("#drawSport").addEventListener("change", renderDraw);
  $("#runDraw").addEventListener("click", runDraw);
  $("#generateBracket").addEventListener("click", () => {
    const championshipId = $("#drawChampionship").value;
    const sport = $("#drawSport").value;
    const draw = state.draws[drawKey(championshipId, sport)];

    if (!draw) {
      alert("Faça o sorteio dos grupos antes de gerar o mata-mata.");
      return;
    }

    if (!isGroupStageComplete(draw.matches || [])) {
      alert("Finalize todos os jogos da fase de grupos antes de gerar o mata-mata.");
      return;
    }

    draw.standings = calculateStandings(draw.groups, draw.matches);
    draw.bracket = advanceKnockoutBracket(generateKnockoutBracket(draw.standings, draw.format)).bracket;
    saveState();
    renderDraw();
  });
  $("#seedData").addEventListener("click", seedData);
  $("#clearData").addEventListener("click", () => {
    if (!confirm("Limpar todos os dados cadastrados?")) return;
    Object.assign(state, structuredClone(initialState));
    invitedRegistrations = [];
    editingTeamId = null;
    editingChampionshipId = null;
    editingAthleticId = null;
    logout();
    saveState();
    renderAll();
  });

  document.addEventListener("click", (event) => {
    const removeAthlete = event.target.closest("[data-remove-athlete]");
    const removeAthletic = event.target.closest("[data-remove-athletic]");
    const editAthletic = event.target.closest("[data-edit-athletic]");
    const viewAthlete = event.target.closest("[data-view-athlete]");
    const viewTeam = event.target.closest("[data-view-team]");
    const removeTeam = event.target.closest("[data-remove-team]");
    const editTeam = event.target.closest("[data-edit-team]");
    const removeChampionship = event.target.closest("[data-remove-championship]");
    const editChampionship = event.target.closest("[data-edit-championship]");
    const confirmRegistration = event.target.closest("[data-confirm-registration]");
    const rejectRegistration = event.target.closest("[data-reject-registration]");
    const athleteStatus = event.target.closest("[data-athlete-status]");
    const documentStatus = event.target.closest("[data-document-status]");
    const viewDocument = event.target.closest("[data-view-document]");
    const viewNotice = event.target.closest("[data-view-notice]");
    const selectInvite = event.target.closest("[data-select-invite]");
    const teamStatus = event.target.closest("[data-team-status]");
    const openMatch = event.target.closest("[data-open-match]");
    const matchTab = event.target.closest("[data-match-tab]");
    const startMatchButton = event.target.closest("[data-start-match]");
    const finishMatchButton = event.target.closest("[data-finish-match]");
    const homologateMatchButton = event.target.closest("[data-homologate-match]");

    if (openMatch) {
      showMatchCenter(openMatch.dataset.openMatch);
      return;
    }

    if (matchTab) {
      const center = event.target.closest("[data-match-center]");
      const tabName = matchTab.dataset.matchTab;
      if (!center) return;
      $$("[data-match-tab]", center).forEach((button) => button.classList.toggle("active", button === matchTab));
      $$("[data-match-panel]", center).forEach((panel) => panel.classList.toggle("active", panel.dataset.matchPanel === tabName));
      return;
    }

    const statusAction = startMatchButton || finishMatchButton || homologateMatchButton;
    if (statusAction) {
      if (currentRole !== USER_ROLES.organizer) return;
      const matchId = statusAction.dataset.startMatch || statusAction.dataset.finishMatch || statusAction.dataset.homologateMatch;
      const context = findMatchContext(matchId);
      if (!context) return;
      if (startMatchButton) {
        const next = startMatch({ ...context.match, status: context.match.match_status || MATCH_STATUSES.scheduled });
        context.match.match_status = next.status;
        context.match.status = context.match.status === "finished" ? "finished" : "scheduled";
        context.match.startedAt = next.startedAt;
        addAuditLog("MATCH_STARTED", "match", context.match.id);
      }
      if (finishMatchButton) {
        const next = finishMatch({ ...context.match, status: context.match.match_status || MATCH_STATUSES.inProgress });
        context.match.match_status = next.status;
        context.match.status = "finished";
        context.match.finishedAt = next.finishedAt;
        addAuditLog("MATCH_FINISHED", "match", context.match.id);
      }
      if (homologateMatchButton) {
        const next = homologateMatch({ ...context.match, status: context.match.match_status || MATCH_STATUSES.closed });
        context.match.match_status = next.status;
        context.match.status = "finished";
        context.match.homologatedAt = next.homologatedAt;
        addAuditLog("MATCH_HOMOLOGATED", "match", context.match.id);
      }
      saveState();
      renderDraw();
      showMatchCenter(context.match.id);
      return;
    }

    if (viewAthlete) {
      showAthleteDetail(viewAthlete.dataset.viewAthlete);
      return;
    }

    if (viewDocument) {
      showDocumentPreview(viewDocument.dataset.viewDocument);
      return;
    }

    if (viewNotice) {
      showNoticePreview(viewNotice.dataset.viewNotice);
      return;
    }

    if (selectInvite) {
      addInvitationByRegistration(selectInvite.dataset.selectInvite);
      return;
    }

    if (editAthletic) {
      if (currentRole !== USER_ROLES.organizer) return;
      const athletic = state.athletics.find((item) => item.id === editAthletic.dataset.editAthletic);
      fillAthleticForm(athletic);
      return;
    }

    if (removeAthletic) {
      if (currentRole !== USER_ROLES.organizer) return;
      const athletic = state.athletics.find((item) => item.id === removeAthletic.dataset.removeAthletic);
      if (!athletic) return;
      const hasRelations = state.athletes.some((athlete) => migrateAthleteProfile(athlete).course === athletic.course)
        || state.teams.some((team) => team.course === athletic.course);
      if (hasRelations) {
        alert("Esta atlética possui atletas ou times vinculados. Remova ou ajuste os vínculos antes de excluir.");
        return;
      }
      state.athletics = state.athletics.filter((item) => item.id !== athletic.id);
      saveState();
      renderAll();
      return;
    }

    if (viewTeam) {
      showTeamDetail(viewTeam.dataset.viewTeam);
      return;
    }

    if (athleteStatus) {
      if (currentRole !== USER_ROLES.organizer) return;
      const id = athleteStatus.dataset.athleteId;
      const status = athleteStatus.dataset.athleteStatus;
      state.athletes = state.athletes.map((athlete) => (
        athlete.id === id
          ? {
              ...migrateAthleteProfile(athlete),
              status,
              updatedAt: new Date().toISOString(),
              approvedAt: status === ATHLETE_STATUSES.approved ? new Date().toISOString() : athlete.approvedAt || null
            }
          : athlete
      ));
      saveState();
      renderAll();
      return;
    }

    if (documentStatus) {
      if (currentRole !== USER_ROLES.organizer) return;
      state.athleteDocuments = state.athleteDocuments.map((document) => (
        document.id === documentStatus.dataset.documentId
          ? {
              ...document,
              status: documentStatus.dataset.documentStatus,
              reviewedAt: new Date().toISOString(),
              reviewedBy: currentUser?.id || null
            }
          : document
      ));
      saveState();
      renderAll();
      return;
    }

    if (teamStatus) {
      const team = state.teams.find((item) => item.id === teamStatus.dataset.teamId);
      if (!team || currentRole !== USER_ROLES.organizer) return;
      const status = teamStatus.dataset.teamStatus;
      if (status === TEAM_APPROVAL_STATUSES.approved) {
        const validation = validateTeamApproval({
          team,
          confirmations: getTeamConfirmations(team),
          athleteEligibilityByRegistration
        });
        if (!validation.valid) {
          alert(validation.errors.join("\n"));
          return;
        }
      }

      state.teams = state.teams.map((item) => (
        item.id === team.id
          ? {
              ...item,
              approvalStatus: status,
              approvedAt: status === TEAM_APPROVAL_STATUSES.approved ? new Date().toISOString() : item.approvedAt || null,
              reviewedBy: currentUser?.id || null
            }
          : item
      ));
      saveState();
      renderAll();
      return;
    }

    if (editTeam) {
      const team = state.teams.find((item) => item.id === editTeam.dataset.editTeam);
      if (team) {
        editingTeamId = team.id;
        fillTeamForm(team);
      }
      return;
    }

    if (editChampionship) {
      const championship = state.championships.find((item) => item.id === editChampionship.dataset.editChampionship);
      if (championship) {
        editingChampionshipId = championship.id;
        fillChampionshipForm(championship);
      }
      return;
    }

    if (removeAthlete) {
      if (currentRole !== USER_ROLES.organizer) return;
      const id = removeAthlete.dataset.removeAthlete;
      const athlete = state.athletes.find((item) => item.id === id);
      state.athletes = state.athletes.filter((athlete) => athlete.id !== id);
      state.teamMembers = state.teamMembers.filter((member) => member.athleteId !== id);
      state.athleteDocuments = state.athleteDocuments.filter((document) => document.athleteId !== id);
      state.athleteHistory = state.athleteHistory.filter((item) => item.athleteId !== id);
      state.athleteStats = state.athleteStats.filter((item) => item.athleteId !== id);
      state.teams = state.teams.map((team) => ({
        ...team,
        confirmations: getTeamConfirmations(team).map((confirmation) => (
          confirmation.athleteId === id || confirmation.registration === athlete?.registration
            ? { ...confirmation, athleteId: null, status: "pending", confirmedAt: null }
            : confirmation
        ))
      }));
    }

    if (confirmRegistration || rejectRegistration) {
      const button = confirmRegistration || rejectRegistration;
      const registration = button.dataset.confirmRegistration || button.dataset.rejectRegistration;
      const teamId = button.dataset.teamId;
      const athlete = athleteByRegistration(registration);
      state.teams = state.teams.map((team) => {
        if (team.id !== teamId) return team;

        return {
          ...team,
          confirmations: getTeamConfirmations(team).map((confirmation) => (
            confirmation.registration === registration
              ? {
                  ...confirmation,
                  athleteId: athlete?.id || null,
                  status: confirmRegistration ? "accepted" : "rejected",
                  confirmedAt: confirmRegistration ? new Date().toISOString() : null
                }
              : confirmation
          ))
        };
      });
      if (confirmRegistration && athlete && !state.teamMembers.some((member) =>
        member.athleteId === athlete.id && member.teamId === teamId
      )) {
        state.teamMembers.push({
          id: `member-${crypto.randomUUID()}`,
          athleteId: athlete.id,
          teamId,
          shirtNumber: "",
          position: "",
          isCaptain: false,
          isViceCaptain: false,
          createdAt: new Date().toISOString()
        });
      }
    }

    if (removeTeam) {
      const id = removeTeam.dataset.removeTeam;
      const team = state.teams.find((item) => item.id === id);
      if (team && !teamCanBeEdited(team)) {
        alert("Este time não pode ser removido com seu perfil ou após aprovação.");
        return;
      }
      state.teams = state.teams.filter((team) => team.id !== id);
      if (editingTeamId === id) resetTeamForm();
    }

    if (removeChampionship) {
      const id = removeChampionship.dataset.removeChampionship;
      state.championships = state.championships.filter((championship) => championship.id !== id);
      state.teams = state.teams.filter((team) => team.championshipId !== id);
      if (editingChampionshipId === id) resetChampionshipForm();
      Object.keys(state.draws).forEach((key) => {
        if (key.startsWith(`${id}::`)) delete state.draws[key];
      });
    }

    if (removeAthlete || removeTeam || removeChampionship || confirmRegistration || rejectRegistration) {
      saveState();
      renderAll();
    }
  });
}

migrateLoadedState();
saveState();
wireEvents();
renderAll();
switchView("home");
