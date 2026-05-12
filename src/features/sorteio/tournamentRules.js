export function shuffleTeams(teams, random = Math.random) {
  return [...teams]
    .map((team) => ({ team, sort: random() }))
    .sort((a, b) => a.sort - b.sort)
    .map((item) => item.team);
}

export function getTournamentFormat(teamCount, options = {}) {
  const directSemifinalForFour = Boolean(options.directSemifinalForFour);
  const qualifiersForSingleGroup = Number(options.qualifiersForSingleGroup) || 2;

  if (teamCount < 2) {
    return { groupCount: 0, qualifiersPerGroup: 0, mode: "insufficient" };
  }

  if (teamCount === 3) {
    return { groupCount: 1, qualifiersPerGroup: 2, mode: "single-group-final" };
  }

  if (teamCount === 4) {
    return directSemifinalForFour
      ? { groupCount: 2, qualifiersPerGroup: 2, mode: "direct-semifinal" }
      : { groupCount: 1, qualifiersPerGroup: 4, mode: "single-group-semifinal" };
  }

  if (teamCount <= 6) {
    return {
      groupCount: 1,
      qualifiersPerGroup: Math.min(4, Math.max(2, qualifiersForSingleGroup)),
      mode: "single-group"
    };
  }

  if (teamCount <= 8) {
    return { groupCount: 2, qualifiersPerGroup: 2, mode: "two-groups-semifinal" };
  }

  if (teamCount <= 9) {
    return { groupCount: 3, qualifiersPerGroup: 2, mode: "three-groups" };
  }

  if (teamCount <= 12) {
    return { groupCount: 4, qualifiersPerGroup: 2, mode: "four-groups-quarterfinal" };
  }

  const groupCount = Math.ceil(teamCount / 4);
  return { groupCount, qualifiersPerGroup: 2, mode: "balanced-groups" };
}

export function buildBalancedGroups(teams, format) {
  if (!format.groupCount) return [];

  const groups = Array.from({ length: format.groupCount }, (_, index) => ({
    name: String.fromCharCode(65 + index),
    teams: []
  }));

  teams.forEach((team, index) => {
    groups[index % groups.length].teams.push({ id: team.id, name: team.name });
  });

  return groups;
}

function createMatch(groupName, home, away, round) {
  return {
    group: groupName,
    round,
    home: home.name,
    away: away.name,
    status: "scheduled",
    homeScore: null,
    awayScore: null
  };
}

export function generateGroupRounds(group) {
  if (group.teams.length < 2) return [];

  let participants = group.teams.map((team) => ({ id: team.id, name: team.name }));
  if (participants.length % 2 !== 0) participants = [...participants, null];

  const rounds = [];
  const roundCount = participants.length - 1;
  const matchesPerRound = participants.length / 2;

  for (let round = 0; round < roundCount; round += 1) {
    const matches = [];

    for (let pair = 0; pair < matchesPerRound; pair += 1) {
      const first = participants[pair];
      const second = participants[participants.length - 1 - pair];
      if (!first || !second) continue;

      const [home, away] = (round + pair) % 2 === 0 ? [first, second] : [second, first];
      matches.push(createMatch(group.name, home, away, round + 1));
    }

    rounds.push(matches);
    const [fixed, ...rotating] = participants;
    participants = [fixed, rotating[rotating.length - 1], ...rotating.slice(0, -1)];
  }

  return rounds;
}

function teamsInMatch(match) {
  return [match.home, match.away];
}

function overlapCount(match, candidate) {
  if (!match) return 0;
  const previousTeams = new Set(teamsInMatch(match));
  return teamsInMatch(candidate).filter((team) => previousTeams.has(team)).length;
}

function wouldCreateThreeGameRun(candidate, previous, beforePrevious) {
  if (!previous || !beforePrevious) return false;
  const previousTeams = new Set(teamsInMatch(previous));
  const beforePreviousTeams = new Set(teamsInMatch(beforePrevious));
  return teamsInMatch(candidate).some((team) => previousTeams.has(team) && beforePreviousTeams.has(team));
}

function matchScheduleCost(candidate, scheduled, usage) {
  const previous = scheduled[scheduled.length - 1];
  const beforePrevious = scheduled[scheduled.length - 2];
  const usagePenalty = teamsInMatch(candidate).reduce((sum, team) => sum + (usage.get(team) || 0), 0);

  return (wouldCreateThreeGameRun(candidate, previous, beforePrevious) ? 10000 : 0)
    + overlapCount(previous, candidate) * 100
    + overlapCount(beforePrevious, candidate) * 10
    + usagePenalty;
}

export function balanceMatchOrder(matches) {
  const remaining = matches.map((match, index) => ({ ...match, originalOrder: index }));
  const scheduled = [];
  const usage = new Map();

  while (remaining.length) {
    remaining.sort((a, b) =>
      matchScheduleCost(a, scheduled, usage) - matchScheduleCost(b, scheduled, usage)
      || a.originalOrder - b.originalOrder
    );

    const { originalOrder, ...nextMatch } = remaining.shift();
    scheduled.push(nextMatch);
    teamsInMatch(nextMatch).forEach((team) => {
      usage.set(team, (usage.get(team) || 0) + 1);
    });
  }

  return scheduled.map((match, index) => ({ ...match, sequence: index + 1 }));
}

export function generateRoundRobinMatches(groups) {
  const roundsByGroup = groups.map(generateGroupRounds);
  const maxRoundCount = Math.max(0, ...roundsByGroup.map((rounds) => rounds.length));
  const stagedMatches = [];

  for (let roundIndex = 0; roundIndex < maxRoundCount; roundIndex += 1) {
    roundsByGroup.forEach((groupRounds) => {
      stagedMatches.push(...(groupRounds[roundIndex] || []));
    });
  }

  return balanceMatchOrder(stagedMatches);
}

export function generateBracket(groups, format) {
  const seeds = groups.flatMap((group) =>
    Array.from({ length: Math.min(format.qualifiersPerGroup, group.teams.length) }, (_, index) =>
      `${index + 1}º Grupo ${group.name}`
    )
  );

  if (seeds.length < 2) return [];

  const matches = [];
  for (let i = 0; i < seeds.length / 2; i += 1) {
    matches.push({
      home: seeds[i],
      away: seeds[seeds.length - 1 - i]
    });
  }

  return matches;
}

export function createTournamentDraw(teams, options = {}) {
  const shuffledTeams = shuffleTeams(teams, options.random);
  const format = getTournamentFormat(shuffledTeams.length, options);
  const groups = buildBalancedGroups(shuffledTeams, format);

  return {
    format,
    groups,
    matches: generateRoundRobinMatches(groups),
    bracket: generateBracket(groups, format)
  };
}
