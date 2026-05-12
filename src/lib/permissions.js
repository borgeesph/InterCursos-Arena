export const USER_ROLES = {
  guest: "guest",
  athlete: "athlete",
  sportsDirector: "sportsDirector",
  organizer: "organizer"
};

const legacyRoleAliases = {
  guest: USER_ROLES.guest,
  athlete: USER_ROLES.athlete,
  director: USER_ROLES.sportsDirector,
  sportsDirector: USER_ROLES.sportsDirector,
  committee: USER_ROLES.organizer,
  organizer: USER_ROLES.organizer,
  admin: USER_ROLES.organizer,
  adminGeral: USER_ROLES.organizer
};

export const ROLE_LABELS = {
  [USER_ROLES.guest]: "Visitante",
  [USER_ROLES.athlete]: "Atleta",
  [USER_ROLES.sportsDirector]: "Diretor de Esportes",
  [USER_ROLES.organizer]: "Organizador"
};

export const ROLE_DESCRIPTIONS = {
  [USER_ROLES.athlete]: "Cadastre-se como aluno atleta e confirme os convites recebidos por matrícula.",
  [USER_ROLES.sportsDirector]: "Entre como responsável esportivo para cadastrar times e convidar atletas da sua atlética.",
  [USER_ROLES.organizer]: "Acesse como organizador para criar campeonatos, aprovar times, anexar edital e sortear grupos."
};

export const DEFAULT_VIEW_BY_ROLE = {
  [USER_ROLES.athlete]: "perfil",
  [USER_ROLES.sportsDirector]: "times",
  [USER_ROLES.organizer]: "painel"
};

export const ROLE_PERMISSIONS = {
  [USER_ROLES.guest]: ["home:view", "auth:access"],
  [USER_ROLES.athlete]: [
    "home:view",
    "athlete:profile:update",
    "athlete:invitations:answer",
    "athlete:documents:upload",
    "athlete:history:view"
  ],
  [USER_ROLES.sportsDirector]: [
    "home:view",
    "athletes:view:own-athletic",
    "teams:create:own-athletic",
    "teams:update:own-athletic",
    "teams:invite-athletes",
    "teams:submit-for-approval",
    "competition:public-data:view"
  ],
  [USER_ROLES.organizer]: [
    "home:view",
    "athletes:view:all",
    "athletes:approve",
    "athletes:block",
    "teams:view:all",
    "teams:approve",
    "teams:reject",
    "championships:manage",
    "modalities:manage",
    "athletics:manage",
    "draws:manage",
    "scores:manage",
    "competition:finish"
  ]
};

export function normalizeRole(role) {
  return legacyRoleAliases[role] || USER_ROLES.guest;
}

export function getRoleLabel(role) {
  return ROLE_LABELS[normalizeRole(role)] || ROLE_LABELS[USER_ROLES.guest];
}

export function getRoleDescription(role) {
  return ROLE_DESCRIPTIONS[normalizeRole(role)] || "Cada perfil possui permissões próprias.";
}

export function getDefaultViewForRole(role) {
  return DEFAULT_VIEW_BY_ROLE[normalizeRole(role)] || "home";
}

export function parseAllowedRoles(value) {
  return String(value || "")
    .split(",")
    .map((role) => normalizeRole(role.trim()))
    .filter(Boolean);
}

export function roleHasAccess(role, allowedRoles) {
  const parsedRoles = Array.isArray(allowedRoles)
    ? allowedRoles.map(normalizeRole)
    : parseAllowedRoles(allowedRoles);
  return parsedRoles.includes(normalizeRole(role));
}

export function roleCan(role, permission) {
  return (ROLE_PERMISSIONS[normalizeRole(role)] || []).includes(permission);
}
