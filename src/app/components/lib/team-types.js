export const TEAM_TYPES = [
    "Academy",
    "External",
    "Club",
    "School",
    "Corporate",
    "Other",
];

export const NON_ACADEMY_TEAM_TYPES = [
    "External",
    "Club",
    "School",
    "Corporate",
    "Other",
];

/**
 * Returns true when a team's category supports external team players
 * (External, Club, School, Corporate, Other), and false for Academy teams.
 */
export function isExternalPlayerAllowedTeamType(teamType) {
    return NON_ACADEMY_TEAM_TYPES.includes(String(teamType || "").trim());
}
