"use client";

import { Building2, Edit, GitBranch, Plus, Search, SearchSlash, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import Pagination from "../components/Pagination";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions, { inAcademy } from "../teams/useOrgOptions";
import useTeamOptions from "../tournament-teams/useTeamOptions";
import useTournamentOptions from "../tournament-teams/useTournamentOptions";

const PAGE_SIZE = 10;
const EMPTY_FILTERS = {
    academy_id: "",
    branch_id: "",
    tournament_id: "",
    match_id: "",
    team_id: "",
    status: "",
    search: "",
};

function getMatchLabel(match) {
    const matchNumber = match.match_no || `Match #${match.id}`;
    return `${matchNumber} · ${match.team_a_name || "Team A"} vs ${match.team_b_name || "Team B"}`;
}

export default function ExternalTeamPlayersPage() {
    const me = useCurrentUser();
    const { academies, branches, error: orgError } = useOrgOptions(me);
    const { tournaments, error: tournamentError } = useTournamentOptions(me);
    const { teams, error: teamError } = useTeamOptions(me);

    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [matches, setMatches] = useState([]);
    const [players, setPlayers] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [matchesLoading, setMatchesLoading] = useState(false);
    const [error, setError] = useState("");
    const [matchesError, setMatchesError] = useState("");
    const [deletingId, setDeletingId] = useState(null);

    const effectiveAcademyId = me.role === ROLES.SUPER ? filters.academy_id : String(me.academyId || "");
    const effectiveBranchId = me.role === ROLES.BRANCH ? String(me.branchId || "") : filters.branch_id;
    const branchOptions = useMemo(
        () => branches.filter((branch) => !effectiveAcademyId || inAcademy(branch, effectiveAcademyId)),
        [branches, effectiveAcademyId]
    );
    const tournamentOptions = useMemo(
        () => tournaments.filter((tournament) =>
            (!effectiveAcademyId || Number(tournament.academy_id) === Number(effectiveAcademyId)) &&
            (!effectiveBranchId || !tournament.branch_id || Number(tournament.branch_id) === Number(effectiveBranchId))
        ),
        [tournaments, effectiveAcademyId, effectiveBranchId]
    );
    const teamOptions = useMemo(
        () => teams.filter((team) =>
            (!effectiveAcademyId || !team.academy_id || Number(team.academy_id) === Number(effectiveAcademyId)) &&
            (!effectiveBranchId || !team.branch_id || Number(team.branch_id) === Number(effectiveBranchId))
        ),
        [teams, effectiveAcademyId, effectiveBranchId]
    );
    const isScopeReady = me.role === ROLES.SUPER ||
        (Boolean(me.academyId) && (me.role !== ROLES.BRANCH || Boolean(me.branchId)));

    const updateFilter = (key, value) => {
        setFilters((current) => ({ ...current, [key]: value }));
        if (key === "tournament_id" || key === "team_id") {
            setMatches([]);
            setMatchesError("");
        }
        setPage(1);
    };

    const handleAcademyChange = (value) => {
        setFilters((current) => ({
            ...current,
            academy_id: value,
            branch_id: "",
            tournament_id: "",
            match_id: "",
            team_id: "",
        }));
        setMatches([]);
        setMatchesError("");
        setPage(1);
    };

    const handleBranchChange = (value) => {
        setFilters((current) => ({
            ...current,
            branch_id: value,
            tournament_id: "",
            match_id: "",
            team_id: "",
        }));
        setMatches([]);
        setMatchesError("");
        setPage(1);
    };

    const clearFilters = () => {
        setFilters({
            ...EMPTY_FILTERS,
            branch_id: me.role === ROLES.BRANCH ? String(me.branchId || "") : "",
        });
        setMatches([]);
        setMatchesError("");
        setPage(1);
    };

    useEffect(() => {
        if (!me.ready || !me.role || !isScopeReady) return undefined;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setLoading(true);
            setError("");
            try {
                const params = new URLSearchParams({
                    page: String(page),
                    limit: String(PAGE_SIZE),
                });
                if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                ["tournament_id", "match_id", "team_id", "status"].forEach((key) => {
                    if (filters[key] !== "") params.set(key, filters[key]);
                });
                if (filters.search.trim()) params.set("search", filters.search.trim());

                const res = await fetch(`/api/external-team-players?${params.toString()}`, { signal: controller.signal });
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load external team players.");
                }
                setPlayers(json.data || []);
                setTotal(Number(json.total) || 0);
                setTotalPages(Math.max(1, Number(json.totalPages) || 1));
            } catch (loadError) {
                if (loadError.name !== "AbortError") setError(loadError.message);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }, 250);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [me.ready, me.role, isScopeReady, page, effectiveAcademyId, effectiveBranchId, filters]);

    useEffect(() => {
        if (!me.ready || !me.role || (!filters.tournament_id && !filters.team_id)) return undefined;
        const controller = new AbortController();
        const params = new URLSearchParams();
        if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
        if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
        if (filters.tournament_id) params.set("tournament_id", filters.tournament_id);
        if (filters.team_id) params.set("team_id", filters.team_id);

        const loadMatches = async () => {
            setMatchesLoading(true);
            setMatchesError("");
            try {
                const res = await fetch(`/api/matches?${params.toString()}`, { signal: controller.signal });
                const json = await res.json();
                if (!res.ok || !json.success) throw new Error(json.message || "Unable to load matches.");
                setMatches(json.data || []);
            } catch (loadError) {
                if (loadError.name !== "AbortError") setMatchesError(loadError.message);
            } finally {
                if (!controller.signal.aborted) setMatchesLoading(false);
            }
        };

        loadMatches();
        return () => controller.abort();
    }, [me.ready, me.role, effectiveAcademyId, effectiveBranchId, filters.tournament_id, filters.team_id]);

    const deletePlayer = async (player) => {
        if (!window.confirm(`Delete external team player "${player.player_name}"?`)) return;
        setDeletingId(player.id);
        setError("");
        try {
            const res = await fetch(
                `/api/external-team-players/${player.id}?id=${encodeURIComponent(player.id)}`,
                { method: "DELETE" }
            );
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to delete external team player.");
            }
            setPlayers((current) => current.filter((item) => Number(item.id) !== Number(player.id)));
            setTotal((current) => Math.max(0, current - 1));
            if (players.length === 1 && page > 1) setPage((current) => current - 1);
        } catch (deleteError) {
            setError(deleteError.message);
        } finally {
            setDeletingId(null);
        }
    };

    if (!me.ready) return <div className="container-fluid py-5 text-center text-muted">Loading external team players...</div>;
    if (!me.role) return <div className="container-fluid"><div className="alert alert-danger">Your account role could not be determined.</div></div>;
    if (!isScopeReady) return <div className="container-fluid"><div className="alert alert-danger">Your account is missing its academy or branch assignment.</div></div>;

    const optionError = orgError || tournamentError || teamError;

    return (
        <div className="container-fluid">
            <div className="row g-3">
                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
                        <div>
                            <h1 className="h4 mb-1 d-flex align-items-center gap-2"><Users className="text-primary" /> External Team Players</h1>
                            <p className="text-muted mb-0">Manage external players assigned to teams, tournaments, and matches.</p>
                        </div>
                        <Link href="/next_panel/external-team-players/new" className="btn btn-primary">
                            <Plus size={16} className="me-2" /> Add Player
                        </Link>
                    </div>
                </div>

                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-3">
                        <div className="row g-2 align-items-end">
                            {me.role === ROLES.SUPER && (
                                <div className="col-12 col-sm-6 col-xl-2">
                                    <label className="form-label small text-muted mb-1" htmlFor="filter-academy">
                                        <Building2 size={14} className="me-1" /> Academy
                                    </label>
                                    <select id="filter-academy" className="form-select" value={filters.academy_id} onChange={(event) => handleAcademyChange(event.target.value)}>
                                        <option value="">All Academies</option>
                                        {academies.map((academy) => <option key={academy.id} value={academy.id}>{academy.academy_name}</option>)}
                                    </select>
                                </div>
                            )}
                            {(me.role === ROLES.SUPER || me.role === ROLES.ACADEMY) && (
                                <div className="col-12 col-sm-6 col-xl-2">
                                    <label className="form-label small text-muted mb-1" htmlFor="filter-branch">
                                        <GitBranch size={14} className="me-1" /> Branch
                                    </label>
                                    <select id="filter-branch" className="form-select" value={effectiveBranchId} onChange={(event) => handleBranchChange(event.target.value)} disabled={me.role === ROLES.SUPER && !filters.academy_id}>
                                        <option value="">All Branches</option>
                                        {branchOptions.map((branch) => <option key={branch.id} value={branch.id}>{branch.branch_name}</option>)}
                                    </select>
                                </div>
                            )}
                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small text-muted mb-1" htmlFor="filter-tournament">Tournament</label>
                                <select id="filter-tournament" className="form-select" value={filters.tournament_id} onChange={(event) => {
                                    updateFilter("tournament_id", event.target.value);
                                    updateFilter("match_id", "");
                                }}>
                                    <option value="">All Tournaments</option>
                                    {tournamentOptions.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.tournament_name}</option>)}
                                </select>
                            </div>
                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small text-muted mb-1" htmlFor="filter-team">Team</label>
                                <select id="filter-team" className="form-select" value={filters.team_id} onChange={(event) => {
                                    updateFilter("team_id", event.target.value);
                                    updateFilter("match_id", "");
                                }}>
                                    <option value="">All Teams</option>
                                    {teamOptions.map((team) => <option key={team.id} value={team.id}>{team.team_name}</option>)}
                                </select>
                            </div>
                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small text-muted mb-1" htmlFor="filter-match">Match</label>
                                <select id="filter-match" className="form-select" value={filters.match_id} onChange={(event) => updateFilter("match_id", event.target.value)} disabled={!filters.tournament_id && !filters.team_id || matchesLoading}>
                                    <option value="">{matchesLoading ? "Loading matches..." : "All Matches"}</option>
                                    {matches.map((match) => <option key={match.id} value={match.id}>{getMatchLabel(match)}</option>)}
                                </select>
                            </div>
                            <div className="col-12 col-sm-6 col-xl-2">
                                <label className="form-label small text-muted mb-1" htmlFor="filter-status">Status</label>
                                <select id="filter-status" className="form-select" value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
                                    <option value="">All Statuses</option>
                                    <option value="1">Active</option>
                                    <option value="0">Inactive</option>
                                </select>
                            </div>
                            <div className="col-12 col-sm-8 col-xl-4">
                                <label className="form-label small text-muted mb-1" htmlFor="filter-search">Search</label>
                                <div className="input-group">
                                    <span className="input-group-text"><Search size={15} /></span>
                                    <input id="filter-search" className="form-control" value={filters.search} onChange={(event) => updateFilter("search", event.target.value)} placeholder="Name, mobile, or email" />
                                </div>
                            </div>
                            <div className="col-12 col-sm-4 col-xl-auto">
                                <button type="button" className="btn btn-outline-secondary w-100" onClick={clearFilters} aria-label="Clear filters" title="Clear filters">
                                    <SearchSlash size={16} className="me-1" /> Clear
                                </button>
                            </div>
                        </div>
                        {matchesError && <div className="form-text text-danger mt-2">{matchesError}</div>}
                    </div>
                </div>

                {(error || optionError) && (
                    <div className="col-12">
                        <div className="alert alert-danger mb-0" role="alert">{error || optionError}</div>
                    </div>
                )}

                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-3">
                        {loading ? (
                            <div className="text-center py-5 text-muted">Loading external team players...</div>
                        ) : players.length === 0 ? (
                            <div className="text-center py-5 text-muted">No external team players found.</div>
                        ) : (
                            <div className="table-responsive">
                                <table className="table align-middle mb-0">
                                    <thead className="table-light">
                                        <tr>
                                            <th>#</th>
                                            <th>Actions</th>
                                            <th>Player</th>
                                            <th>Academy / Branch</th>
                                            <th>Team</th>
                                            <th>Tournament / Match</th>
                                            <th>Contact</th>
                                            <th>Role / Jersey</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {players.map((player, index) => (
                                            <tr key={player.id}>
                                                <th>{(page - 1) * PAGE_SIZE + index + 1}</th>
                                                <td>
                                                    <div className="d-flex gap-1">
                                                        <Link href={`/next_panel/external-team-players/${player.id}/edit`} className="btn btn-sm btn-outline-primary p-1" aria-label={`Edit ${player.player_name}`}>
                                                            <Edit size={14} />
                                                        </Link>
                                                        <button type="button" className="btn btn-sm btn-outline-danger p-1" onClick={() => deletePlayer(player)} disabled={deletingId === player.id} aria-label={`Delete ${player.player_name}`}>
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="d-flex align-items-center gap-2">
                                                        {player.photo ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img src={normalizeUploadUrl(player.photo, "external-players")} alt={player.player_name} className="rounded-circle border" style={{ width: 38, height: 38, objectFit: "cover" }} />
                                                        ) : (
                                                            <span className="rounded-circle bg-light border d-inline-flex align-items-center justify-content-center text-muted" style={{ width: 38, height: 38 }}>
                                                                <Users size={16} />
                                                            </span>
                                                        )}
                                                        <div>
                                                            <div className="fw-semibold">{player.player_name}</div>
                                                            {player.father_name && <small className="text-muted">{player.father_name}</small>}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>{player.academy_name || "—"}<small className="d-block text-muted">{player.branch_name || "—"}</small></td>
                                                <td>{player.team_name || "—"}</td>
                                                <td>{player.tournament_name || "—"}<small className="d-block text-muted">{player.match_name || "—"}</small></td>
                                                <td>{player.mobile || "—"}<small className="d-block text-muted">{player.email || "—"}</small></td>
                                                <td>{player.player_role || "—"}<small className="d-block text-muted">{player.jersey_number ? `#${player.jersey_number}` : "—"}</small></td>
                                                <td><span className={`badge ${Number(player.status) === 1 ? "bg-success" : "bg-secondary"}`}>{Number(player.status) === 1 ? "Active" : "Inactive"}</span></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        {!loading && total > 0 && (
                            <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} pageSize={PAGE_SIZE} />
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
