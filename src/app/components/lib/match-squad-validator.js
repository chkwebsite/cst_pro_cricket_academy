/**
 * Match Squad & Score Validation Helper
 *
 * Enforces the cricket scoring prerequisite that BOTH Team A and Team B must
 * have at least MIN_MATCH_PLAYERS_PER_TEAM (11) active players before any
 * innings, batting scorecard, bowling scorecard, Match Scorecard Center update,
 * or tournament Quick Score / score result can be added or updated.
 */

export const MIN_MATCH_PLAYERS_PER_TEAM = 11;
export const MAX_PLAYING_11_PER_TEAM = 11;

/**
 * Counts active match players (status = 1) in `cst_match_players` for Team A and Team B.
 */
export async function getMatchTeamPlayerCounts(connection, matchId) {
    const numericMatchId = Number(matchId);
    if (!connection || !Number.isInteger(numericMatchId) || numericMatchId <= 0) {
        return { found: false, matchId: numericMatchId, teamACount: 0, teamBCount: 0 };
    }

    const [matchRows] = await connection.execute(
        `SELECT
            m.id,
            m.tournament_id,
            m.team_a_id,
            m.team_b_id,
            COALESCE(ta.team_name, 'Team A') AS team_a_name,
            COALESCE(tb.team_name, 'Team B') AS team_b_name
         FROM cst_matches m
         LEFT JOIN cst_teams ta ON ta.id = m.team_a_id
         LEFT JOIN cst_teams tb ON tb.id = m.team_b_id
         WHERE m.id = ?
         LIMIT 1`,
        [numericMatchId]
    );

    if (!matchRows.length) {
        return { found: false, matchId: numericMatchId, teamACount: 0, teamBCount: 0 };
    }

    const match = matchRows[0];
    const teamAId = Number(match.team_a_id);
    const teamBId = Number(match.team_b_id);

    const [countRows] = await connection.execute(
        `SELECT team_id, COUNT(*) AS player_count
         FROM cst_match_players
         WHERE match_id = ?
           AND status = 1
           AND team_id IN (?, ?)
         GROUP BY team_id`,
        [numericMatchId, teamAId, teamBId]
    );

    let teamACount = 0;
    let teamBCount = 0;
    for (const row of countRows) {
        const tid = Number(row.team_id);
        const cnt = Number(row.player_count) || 0;
        if (tid === teamAId) teamACount = cnt;
        else if (tid === teamBId) teamBCount = cnt;
    }

    return {
        found: true,
        source: "match_players",
        matchId: numericMatchId,
        tournamentId: match.tournament_id ? Number(match.tournament_id) : null,
        teamAId,
        teamBId,
        teamAName: match.team_a_name,
        teamBName: match.team_b_name,
        teamACount,
        teamBCount,
    };
}

/**
 * Validates that both teams in a match have at least `minPerTeam` active players in `cst_match_players`.
 */
export async function validateMatchSquadMinPlayers(
    connection,
    matchId,
    actionName = "Match scores and innings",
    minPerTeam = MIN_MATCH_PLAYERS_PER_TEAM
) {
    const counts = await getMatchTeamPlayerCounts(connection, matchId);
    if (!counts.found) {
        return {
            allowed: false,
            status: 404,
            minRequired: minPerTeam,
            teamACount: 0,
            teamBCount: 0,
            message: "Match not found",
        };
    }

    const missingTeams = [];
    if (counts.teamACount < minPerTeam) {
        missingTeams.push(`${counts.teamAName} (${counts.teamACount}/${minPerTeam})`);
    }
    if (counts.teamBCount < minPerTeam) {
        missingTeams.push(`${counts.teamBName} (${counts.teamBCount}/${minPerTeam})`);
    }

    if (missingTeams.length > 0) {
        return {
            allowed: false,
            status: 400,
            minRequired: minPerTeam,
            ...counts,
            message: `${actionName} cannot be added or updated until both teams have at least ${minPerTeam} players in the match squad. Pending: ${missingTeams.join(", ")}.`,
        };
    }

    return {
        allowed: true,
        minRequired: minPerTeam,
        ...counts,
    };
}

/**
 * Counts players for a tournament fixture:
 * - Uses `cst_match_players` if `matchId` is linked and exists in `cst_matches`
 * - Otherwise counts active registered tournament squad players in `cst_tournament_team_players`
 */
export async function getTournamentFixtureTeamPlayerCounts(
    connection,
    { matchId = null, tournamentId = null, teamAId = null, teamBId = null }
) {
    const linkedMatchId = matchId ? Number(matchId) : null;
    if (linkedMatchId && Number.isInteger(linkedMatchId) && linkedMatchId > 0) {
        const matchCounts = await getMatchTeamPlayerCounts(connection, linkedMatchId);
        if (matchCounts.found) {
            return matchCounts;
        }
    }

    const tId = Number(tournamentId);
    const aId = teamAId ? Number(teamAId) : null;
    const bId = teamBId ? Number(teamBId) : null;

    if (!aId || !bId) {
        return {
            found: false,
            source: "tournament_team_players",
            matchId: null,
            tournamentId: tId || null,
            teamAId: aId,
            teamBId: bId,
            teamAName: "Team A",
            teamBName: "Team B",
            teamACount: 0,
            teamBCount: 0,
        };
    }

    const [teamRows] = await connection.execute(
        `SELECT id, team_name FROM cst_teams WHERE id IN (?, ?)`,
        [aId, bId]
    );
    const teamNameMap = new Map(teamRows.map((r) => [Number(r.id), r.team_name]));
    const teamAName = teamNameMap.get(aId) || "Team A";
    const teamBName = teamNameMap.get(bId) || "Team B";

    const [ttpRows] = await connection.execute(
        `SELECT ttp.team_id, COUNT(*) AS player_count
         FROM cst_tournament_team_players ttp
         WHERE ttp.team_id IN (?, ?)
           AND (
               ttp.tournament_id = ?
               OR ttp.tournament_team_id IN (
                   SELECT id FROM cst_tournament_teams WHERE tournament_id = ?
               )
           )
           AND ttp.is_deleted = 0
         GROUP BY ttp.team_id`,
        [aId, bId, tId, tId]
    );

    let teamACount = 0;
    let teamBCount = 0;
    for (const row of ttpRows) {
        const tid = Number(row.team_id);
        const cnt = Number(row.player_count) || 0;
        if (tid === aId) teamACount = cnt;
        else if (tid === bId) teamBCount = cnt;
    }

    return {
        found: true,
        source: "tournament_team_players",
        matchId: null,
        tournamentId: tId,
        teamAId: aId,
        teamBId: bId,
        teamAName,
        teamBName,
        teamACount,
        teamBCount,
    };
}

/**
 * Validates minimum squad count per team before Quick Score / tournament fixture scoring.
 */
export async function validateTournamentMatchSquadMinPlayers(
    connection,
    fixtureInfo,
    actionName = "Tournament match score and result",
    minPerTeam = MIN_MATCH_PLAYERS_PER_TEAM
) {
    const aId = fixtureInfo?.teamAId ?? fixtureInfo?.team_a_id;
    const bId = fixtureInfo?.teamBId ?? fixtureInfo?.team_b_id;
    if (!aId || !bId) {
        return {
            allowed: false,
            status: 400,
            minRequired: minPerTeam,
            teamACount: 0,
            teamBCount: 0,
            message: `${actionName} requires both Team A and Team B to be assigned first.`,
        };
    }

    const counts = await getTournamentFixtureTeamPlayerCounts(connection, {
        matchId: fixtureInfo?.matchId ?? fixtureInfo?.match_id,
        tournamentId: fixtureInfo?.tournamentId ?? fixtureInfo?.tournament_id,
        teamAId: aId,
        teamBId: bId,
    });

    if (!counts.found) {
        return {
            allowed: false,
            status: 400,
            minRequired: minPerTeam,
            teamACount: 0,
            teamBCount: 0,
            message: `${actionName} requires both teams to be selected before recording scores.`,
        };
    }

    const missingTeams = [];
    if (counts.teamACount < minPerTeam) {
        missingTeams.push(`${counts.teamAName} (${counts.teamACount}/${minPerTeam})`);
    }
    if (counts.teamBCount < minPerTeam) {
        missingTeams.push(`${counts.teamBName} (${counts.teamBCount}/${minPerTeam})`);
    }

    if (missingTeams.length > 0) {
        const rosterHint =
            counts.source === "match_players"
                ? "match squad"
                : "registered tournament match squad";
        return {
            allowed: false,
            status: 400,
            minRequired: minPerTeam,
            ...counts,
            message: `${actionName} cannot be added or updated until both teams have at least ${minPerTeam} players in the ${rosterHint}. Pending: ${missingTeams.join(", ")}.`,
        };
    }

    return {
        allowed: true,
        minRequired: minPerTeam,
        ...counts,
    };
}

/**
 * Validates cricket overs value (non-negative, fractional balls strictly .0 to .5).
 */
export function isValidCricketOversValue(value) {
    if (value === undefined || value === null || String(value).trim() === "") return true;
    const str = String(value).trim();
    if (!/^\d+(\.\d+)?$/.test(str)) return false;
    const num = Number(str);
    if (!Number.isFinite(num) || num < 0) return false;
    if (str.includes(".")) {
        const frac = str.split(".")[1] || "";
        if (frac.length > 1) return false;
        const balls = Number(frac);
        if (!Number.isInteger(balls) || balls < 0 || balls > 5) return false;
    }
    return true;
}

export function cricketOversToBalls(value) {
    const num = Number(value) || 0;
    const whole = Math.floor(num);
    const rem = Math.round((num - whole) * 10);
    return whole * 6 + rem;
}

/**
 * Validates Quick Score & Completed tournament fixture score consistency.
 */
export function validateQuickScoreConsistency({
    matchOvers = 20,
    teamARuns = null,
    teamAWickets = null,
    teamAOvers = null,
    teamBRuns = null,
    teamBWickets = null,
    teamBOvers = null,
    winnerTeamId = null,
    teamAId = null,
    teamBId = null,
}) {
    const maxOvers = Number(matchOvers) > 0 ? Number(matchOvers) : 20;
    const maxBalls = maxOvers * 6;

    for (const [label, val] of [
        ["Team A runs", teamARuns],
        ["Team B runs", teamBRuns],
    ]) {
        if (val !== null && val !== undefined && val !== "") {
            const num = Number(val);
            if (!Number.isInteger(num) || num < 0) {
                return { valid: false, message: `${label} must be a non-negative integer.` };
            }
        }
    }

    for (const [label, val] of [
        ["Team A wickets", teamAWickets],
        ["Team B wickets", teamBWickets],
    ]) {
        if (val !== null && val !== undefined && val !== "") {
            const num = Number(val);
            if (!Number.isInteger(num) || num < 0 || num > 10) {
                return { valid: false, message: `${label} must be an integer between 0 and 10.` };
            }
        }
    }

    for (const [label, val] of [
        ["Team A overs", teamAOvers],
        ["Team B overs", teamBOvers],
    ]) {
        if (val !== null && val !== undefined && String(val).trim() !== "") {
            if (!isValidCricketOversValue(val)) {
                return {
                    valid: false,
                    message: `${label} has invalid cricket overs format (use .0 to .5, e.g. 19.4).`,
                };
            }
            if (cricketOversToBalls(val) > maxBalls) {
                return {
                    valid: false,
                    message: `${label} (${val}) cannot exceed the match limit of ${maxOvers} overs.`,
                };
            }
        }
    }

    if (winnerTeamId !== null && winnerTeamId !== undefined && winnerTeamId !== "") {
        const w = Number(winnerTeamId);
        if (w !== Number(teamAId) && w !== Number(teamBId)) {
            return { valid: false, message: "Winner team must be Team A or Team B." };
        }
    }

    return { valid: true };
}
