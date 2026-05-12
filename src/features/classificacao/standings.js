export const DEFAULT_POINTS = {
  win: 3,
  draw: 1,
  loss: 0
};

export function createEmptyStanding(teamName, groupName = "") {
  return {
    team: teamName,
    group: groupName,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    pointBalance: 0,
    points: 0
  };
}

export function isPlayedMatch(match) {
  return match.status === "finished"
    && Number.isFinite(Number(match.homeScore))
    && Number.isFinite(Number(match.awayScore));
}

function applyMatchResult(homeStanding, awayStanding, match, pointsConfig) {
  const homeScore = Number(match.homeScore);
  const awayScore = Number(match.awayScore);

  homeStanding.played += 1;
  awayStanding.played += 1;
  homeStanding.pointsFor += homeScore;
  homeStanding.pointsAgainst += awayScore;
  awayStanding.pointsFor += awayScore;
  awayStanding.pointsAgainst += homeScore;
  homeStanding.pointBalance = homeStanding.pointsFor - homeStanding.pointsAgainst;
  awayStanding.pointBalance = awayStanding.pointsFor - awayStanding.pointsAgainst;

  if (homeScore > awayScore) {
    homeStanding.wins += 1;
    homeStanding.points += pointsConfig.win;
    awayStanding.losses += 1;
    awayStanding.points += pointsConfig.loss;
    return;
  }

  if (awayScore > homeScore) {
    awayStanding.wins += 1;
    awayStanding.points += pointsConfig.win;
    homeStanding.losses += 1;
    homeStanding.points += pointsConfig.loss;
    return;
  }

  homeStanding.draws += 1;
  awayStanding.draws += 1;
  homeStanding.points += pointsConfig.draw;
  awayStanding.points += pointsConfig.draw;
}

export function compareStandings(a, b) {
  return b.points - a.points
    || b.wins - a.wins
    || b.pointBalance - a.pointBalance
    || b.pointsFor - a.pointsFor
    || a.team.localeCompare(b.team, "pt-BR");
}

export function calculateStandings(groups, matches, pointsConfig = DEFAULT_POINTS) {
  const standingsByGroup = new Map();

  groups.forEach((group) => {
    const groupStandings = new Map();
    group.teams.forEach((team) => {
      groupStandings.set(team.name, createEmptyStanding(team.name, group.name));
    });
    standingsByGroup.set(group.name, groupStandings);
  });

  matches.filter(isPlayedMatch).forEach((match) => {
    const groupStandings = standingsByGroup.get(match.group);
    if (!groupStandings) return;

    const homeStanding = groupStandings.get(match.home);
    const awayStanding = groupStandings.get(match.away);
    if (!homeStanding || !awayStanding) return;

    applyMatchResult(homeStanding, awayStanding, match, pointsConfig);
  });

  return Array.from(standingsByGroup.entries()).map(([group, table]) => ({
    group,
    standings: Array.from(table.values()).sort(compareStandings)
  }));
}
