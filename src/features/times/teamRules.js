export const TEAM_APPROVAL_STATUSES = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected"
};

export const TEAM_APPROVAL_LABELS = {
  pending: "Aguardando aprovação",
  approved: "Aprovado",
  rejected: "Rejeitado"
};

export const TEAM_ROSTER_LIMITS = {
  min: 2,
  max: 15
};

export function teamApprovalLabel(status) {
  return TEAM_APPROVAL_LABELS[status] || TEAM_APPROVAL_LABELS.pending;
}

export function canRoleAccessTeam({ role, user, team }) {
  if (role === "organizer") return true;
  if (role !== "sportsDirector") return false;
  return team.ownerUserId === user?.id || (user?.course && team.course === user.course);
}

export function canRoleEditTeam({ role, user, team }) {
  if (role === "organizer") return false;
  if (!canRoleAccessTeam({ role, user, team })) return false;
  return (team.approvalStatus || TEAM_APPROVAL_STATUSES.pending) !== TEAM_APPROVAL_STATUSES.approved;
}

export function validateTeamApproval({ team, confirmations = [], athleteEligibilityByRegistration = () => ({ eligible: false }) }) {
  const errors = [];
  const accepted = confirmations.filter((confirmation) => confirmation.status === "accepted");

  if (accepted.length < TEAM_ROSTER_LIMITS.min) {
    errors.push(`O time precisa ter pelo menos ${TEAM_ROSTER_LIMITS.min} atletas confirmados.`);
  }

  if (accepted.length > TEAM_ROSTER_LIMITS.max) {
    errors.push(`O time pode ter no máximo ${TEAM_ROSTER_LIMITS.max} atletas confirmados.`);
  }

  accepted.forEach((confirmation) => {
    const result = athleteEligibilityByRegistration(confirmation.registration);
    if (!result?.eligible) {
      errors.push(`Atleta ${confirmation.registration} possui pendências.`);
    }
  });

  if (!team?.name) errors.push("Informe o nome do time.");
  if (!team?.sport) errors.push("Informe a modalidade do time.");
  if (!team?.course) errors.push("Informe a atlética/curso do time.");

  return {
    valid: errors.length === 0,
    errors
  };
}
