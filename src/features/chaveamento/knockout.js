import { isPlayedMatch } from "../classificacao/standings.js";

export function isGroupStageComplete(matches) {
  return Array.isArray(matches) && matches.length > 0 && matches.every(isPlayedMatch);
}

export function getQualifiedTeams(standingsByGroup, format) {
  const qualifiersPerGroup = Number(format?.qualifiersPerGroup) || 2;

  return standingsByGroup.flatMap((groupTable) =>
    groupTable.standings.slice(0, qualifiersPerGroup).map((standing, index) => ({
      team: standing.team,
      group: groupTable.group,
      seed: index + 1,
      label: `${index + 1}º Grupo ${groupTable.group}`
    }))
  );
}

function nextPowerOfTwo(value) {
  return 2 ** Math.ceil(Math.log2(Math.max(2, value)));
}

export function buildSeedOrder(size) {
  let order = [1, 2];

  while (order.length < size) {
    const nextSize = order.length * 2;
    order = order.flatMap((seed) => [seed, nextSize + 1 - seed]);
  }

  return order;
}

function roundName(participantCount) {
  const labels = {
    2: "Final",
    4: "Semifinal",
    8: "Quartas de final",
    16: "Oitavas de final",
    32: "Fase de 32"
  };

  return labels[participantCount] || `Fase com ${participantCount} classificados`;
}

function matchId(round, position) {
  return `r${round}-m${position}`;
}

function participantName(participant) {
  if (!participant) return null;
  return typeof participant === "string" ? participant : participant.team;
}

function participantSeed(participant, fallback) {
  if (!participant) return "";
  return typeof participant === "string" ? fallback : participant.label;
}

function normalizeScore(score) {
  if (typeof score === "string" && !/^\d+$/.test(score.trim())) return Number.NaN;
  const value = Number(score);
  return Number.isInteger(value) && value >= 0 ? value : Number.NaN;
}

function createKnockoutMatch({ round, position, participantCount, home, away, homeSeed, awaySeed }) {
  const homeName = participantName(home);
  const awayName = participantName(away);
  const winner = homeName && !awayName ? homeName : !homeName && awayName ? awayName : null;

  return {
    id: matchId(round, position),
    round,
    roundName: roundName(participantCount),
    position,
    home: homeName || "A definir",
    away: awayName || "A definir",
    homeSeed: homeSeed || participantSeed(home, ""),
    awaySeed: awaySeed || participantSeed(away, ""),
    status: winner ? "bye" : "scheduled",
    homeScore: null,
    awayScore: null,
    winner
  };
}

export function generateKnockoutBracket(standingsByGroup, format) {
  const qualifiedTeams = getQualifiedTeams(standingsByGroup, format);
  if (qualifiedTeams.length < 2) return [];

  const bracketSize = nextPowerOfTwo(qualifiedTeams.length);
  const slots = buildSeedOrder(bracketSize).map((seed) => qualifiedTeams[seed - 1] || null);
  const matches = [];

  for (let index = 0; index < slots.length; index += 2) {
    const home = slots[index];
    const away = slots[index + 1];
    if (!home && !away) continue;

    matches.push(createKnockoutMatch({
      round: 1,
      position: matches.length + 1,
      participantCount: bracketSize,
      home,
      away
    }));
  }

  return matches;
}

export function normalizeKnockoutBracket(bracket) {
  if (!Array.isArray(bracket)) return [];

  const normalized = bracket.map((match, index) => {
    const round = Number(match.round) || 1;
    const position = Number(match.position) || index + 1;

    return {
      id: match.id || matchId(round, position),
      round,
      position,
      roundName: match.roundName || "",
      home: match.home,
      away: match.away,
      homeSeed: match.homeSeed || "",
      awaySeed: match.awaySeed || "",
      status: match.status || "scheduled",
      homeScore: match.homeScore ?? null,
      awayScore: match.awayScore ?? null,
      winner: match.winner || null
    };
  });

  const roundSizes = normalized.reduce((sizes, match) => {
    sizes.set(match.round, (sizes.get(match.round) || 0) + 1);
    return sizes;
  }, new Map());

  return normalized.map((match) => ({
    ...match,
    roundName: match.roundName || roundName((roundSizes.get(match.round) || 1) * 2)
  }));
}

export function getBracketRounds(bracket) {
  const byRound = normalizeKnockoutBracket(bracket).reduce((rounds, match) => {
    if (!rounds.has(match.round)) rounds.set(match.round, []);
    rounds.get(match.round).push(match);
    return rounds;
  }, new Map());

  return Array.from(byRound.entries())
    .sort(([roundA], [roundB]) => roundA - roundB)
    .map(([round, matches]) => ({
      round,
      name: matches[0]?.roundName || roundName(matches.length * 2),
      matches: matches.sort((a, b) => a.position - b.position)
    }));
}

export function getKnockoutWinner(match) {
  if (!match) return null;
  if (match.winner) return match.winner;
  if (!isPlayedMatch(match)) return null;

  if (Number(match.homeScore) > Number(match.awayScore)) return match.home;
  if (Number(match.awayScore) > Number(match.homeScore)) return match.away;
  return null;
}

export function isKnockoutMatchComplete(match) {
  return match?.status === "bye" || Boolean(getKnockoutWinner(match));
}

export function updateKnockoutMatchScore(bracket, matchIdToUpdate, homeScore, awayScore) {
  const normalized = normalizeKnockoutBracket(bracket);
  const match = normalized.find((item) => item.id === matchIdToUpdate);

  if (!match) {
    throw new Error("Partida do mata-mata não encontrada.");
  }

  if (match.status === "bye") {
    throw new Error("Esta partida é um avanço direto e não recebe placar.");
  }

  const home = normalizeScore(homeScore);
  const away = normalizeScore(awayScore);

  if (!Number.isFinite(home) || !Number.isFinite(away)) {
    throw new Error("Informe placares válidos antes de salvar.");
  }

  if (home === away) {
    throw new Error("No mata-mata o placar precisa indicar um vencedor.");
  }

  return normalized
    .filter((item) => item.round <= match.round)
    .map((item) => (
      item.id === matchIdToUpdate
        ? {
            ...item,
            homeScore: home,
            awayScore: away,
            status: "finished",
            winner: home > away ? item.home : item.away
          }
        : item
    ));
}

export function advanceKnockoutBracket(bracket) {
  const normalized = normalizeKnockoutBracket(bracket);
  const rounds = getBracketRounds(normalized);
  const currentRound = rounds[rounds.length - 1];

  if (!currentRound) {
    return { bracket: normalized, advanced: false, completed: false, champion: null };
  }

  const winners = currentRound.matches.map(getKnockoutWinner);
  if (winners.some((winner) => !winner)) {
    return { bracket: normalized, advanced: false, completed: false, champion: null };
  }

  if (currentRound.matches.length === 1) {
    return { bracket: normalized, advanced: false, completed: true, champion: winners[0] };
  }

  const nextRound = currentRound.round + 1;
  if (normalized.some((match) => match.round === nextRound)) {
    return { bracket: normalized, advanced: false, completed: false, champion: null };
  }

  const nextParticipantCount = winners.length;
  const nextMatches = [];

  for (let index = 0; index < winners.length; index += 2) {
    const home = winners[index];
    const away = winners[index + 1];

    nextMatches.push(createKnockoutMatch({
      round: nextRound,
      position: nextMatches.length + 1,
      participantCount: nextParticipantCount,
      home,
      away,
      homeSeed: `Vencedor ${currentRound.name} ${index + 1}`,
      awaySeed: away ? `Vencedor ${currentRound.name} ${index + 2}` : ""
    }));
  }

  return {
    bracket: [...normalized, ...nextMatches],
    advanced: true,
    completed: false,
    champion: null
  };
}

export function getKnockoutChampion(bracket) {
  const result = advanceKnockoutBracket(bracket);
  return result.completed ? result.champion : null;
}
