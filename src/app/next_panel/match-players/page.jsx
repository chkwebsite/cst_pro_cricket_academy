"use client";

import { ArrowLeft, Edit, Search, SearchSlash, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Pagination from "../components/Pagination";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import OrganizationScopeFilters from "../components/OrganizationScopeFilters";

const formatDate = (value) => {
    if (!value) return "—";
    const [y, m, d] = String(value).slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
};

const playerName = (p) => {
    if (p.first_name || p.last_name) return `${p.first_name || ""} ${p.last_name || ""}`.trim();
    if (p.external_team_player_name) return p.external_team_player_name;
    if (p.outside_player_id) return `Outside player #${p.outside_player_id}`;
    if (p.tournament_team_player_id) return `Tournament player #${p.tournament_team_player_id}`;
    return "—";
};

const playerSource = (p) =>
    p.user_id ? "Registered" : p.external_team_player_id ? "External team" : p.outside_player_id ? "Outside" : p.tournament_team_player_id ? "Tournament" : "—";

export default function MatchPlayersPage({
    initialFilters = null,
    onInitialFiltersApplied,
    embeddedInMatchManagement = false,
} = {}) {
    const me = useCurrentUser();
    const { academies, branches, error: orgError } = useOrgOptions(me);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [players, setPlayers] = useState([]);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const [matches, setMatches] = useState([]);

    // Filters (all supported server-side by GET /api/match-players)
    const [search, setSearch] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [matchId, setMatchId] = useState(initialFilters?.matchId ? String(initialFilters.matchId) : "");
    const [teamId, setTeamId] = useState(initialFilters?.teamId ? String(initialFilters.teamId) : "");
    const [selection, setSelection] = useState(""); // playing_11 | substitute | captain | vice_captain | wicket_keeper
    const [status, setStatus] = useState("");
    const [reload, setReload] = useState(0);
    const [roleSavingId, setRoleSavingId] = useState(null);
    const effectiveAcademyId = me.role === ROLES.SUPER ? academyId : (me.academyId ?? "");
    const effectiveBranchId = me.role === ROLES.BRANCH ? (me.branchId ?? "") : branchId;

    useEffect(() => {
        if (initialFilters) onInitialFiltersApplied?.();
    }, [initialFilters, onInitialFiltersApplied]);

    // Matches for the filter dropdown
    useEffect(() => {
        const controller = new AbortController();
        (async () => {
            try {
                const params = new URLSearchParams();
                if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                const query = params.toString();
                const res = await fetch(`/api/matches${query ? `?${query}` : ""}`, { signal: controller.signal });
                const json = await res.json();
                if (res.ok && json.success) setMatches(json.data || []);
            } catch {
                /* filter dropdown is optional */
            }
        })();
        return () => controller.abort();
    }, [effectiveAcademyId, effectiveBranchId]);

    const selectedMatch = matches.find((m) => String(m.id) === matchId);

    useEffect(() => {
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setLoading(true);
            setError(null);
            try {
                const params = new URLSearchParams();
                if (me.role === ROLES.SUPER && effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                if (matchId) params.set("match_id", matchId);
                if (teamId) params.set("team_id", teamId);
                if (selection) params.set(selection, "1");
                if (status) params.set("status", status);

                const query = params.toString();
                const res = await fetch(`/api/match-players${query ? `?${query}` : ""}`, { signal: controller.signal });
                const json = await res.json();
                if (!res.ok || !json.success) throw new Error(json.message || "Unable to load match players.");
                setPlayers(json.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }, 300);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [me.role, effectiveAcademyId, effectiveBranchId, matchId, teamId, selection, status, reload]);

    // The API has no text search, so name/team/match search is applied client-side
    const needle = search.trim().toLowerCase();
    const visible = needle
        ? players.filter((p) =>
              [playerName(p), p.team_name, p.team_code, p.match_no, p.jersey_no]
                  .filter(Boolean)
                  .some((v) => String(v).toLowerCase().includes(needle))
          )
        : players;

    useEffect(() => {
        setPage(1);
    }, [search, effectiveAcademyId, effectiveBranchId, matchId, teamId, selection, status]);

    const totalPages = Math.ceil(visible.length / PAGE_SIZE) || 1;
    const pagedItems = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleClear = (e) => {
        e.preventDefault();
        setSearch("");
        setAcademyId("");
        setBranchId("");
        setMatchId("");
        setTeamId("");
        setSelection("");
        setStatus("");
    };

    const handleDelete = async (item) => {
        if (!confirm(`Remove ${playerName(item)} from ${item.team_name} for this match?`)) return;
        setError(null);
        setNotice(null);
        try {
            const res = await fetch(`/api/match-players/${item.id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Unable to remove player");
            setNotice(`${playerName(item)} removed.`);
            setReload((n) => n + 1);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleRoleToggle = async (item, role) => {
        const next = {
            captain: Boolean(item.captain),
            vice_captain: Boolean(item.vice_captain),
            wicket_keeper: Boolean(item.wicket_keeper),
        };
        next[role] = !next[role];
        if (role === "captain" && next.captain) next.vice_captain = false;
        if (role === "vice_captain" && next.vice_captain) next.captain = false;

        setRoleSavingId(item.id);
        setError(null);
        setNotice(null);
        try {
            const res = await fetch(`/api/match-players/${item.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(next),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.message || "Unable to update player roles.");

            setPlayers((current) => current.map((player) =>
                Number(player.id) === Number(item.id) ? { ...player, ...next } : player
            ));
            setNotice(`${playerName(item)} roles updated.`);
        } catch (err) {
            setError(err.message);
        } finally {
            setRoleSavingId(null);
        }
    };

    const roles = (p) => {
        const list = [];
        if (p.captain) list.push(["C", "bg-warning text-dark", "Captain"]);
        if (p.vice_captain) list.push(["VC", "bg-info text-dark", "Vice-captain"]);
        if (p.wicket_keeper) list.push(["WK", "bg-dark", "Wicket-keeper"]);
        return list;
    };

    return (
        <div className="container-fluid">
            <div className="row g-3">
                <div className="col-sm-12">
                    <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                            <div>
                                {!embeddedInMatchManagement && (
                                    <Link href="match-management" className="btn btn-sm btn-outline-secondary mb-3" data-back-to-button="">
                                        <ArrowLeft size={16} className="me-2"/> Back to match management
                                    </Link>
                                )}
                                <h3 className="mb-0"><Users /> Match Players</h3>
                                <p className="text-muted mb-0">Pick the playing eleven, substitutes and roles for each match.</p>
                            </div>
                            <Link
                                href={`/next_panel/match-players/new${matchId ? `?match_id=${matchId}` : ""}`}
                                className="btn btn-primary px-4"
                            >
                                <UserPlus size={18} /> Add Match Player
                            </Link>
                        </div>
                    </div>
                </div>

                <div className="col-sm-12">
                    <div className="d-flex flex-wrap align-items-end gap-2 p-3 bg-white border rounded-4 shadow-sm">
                        <div className="input-group" style={{ maxWidth: "280px" }}>
                            <span className="input-group-text bg-white"><Search size={18} /></span>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="Player, team, jersey"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>

                        <OrganizationScopeFilters
                            me={me}
                            academies={academies}
                            branches={branches}
                            academyId={academyId}
                            branchId={branchId}
                            onAcademyChange={(value) => {
                                setAcademyId(value);
                                setBranchId("");
                                setMatchId("");
                                setTeamId("");
                            }}
                            onBranchChange={(value) => {
                                setBranchId(value);
                                setMatchId("");
                                setTeamId("");
                            }}
                        />

                        <select
                            className="form-select"
                            value={matchId}
                            onChange={(e) => { setMatchId(e.target.value); setTeamId(""); }}
                            style={{ maxWidth: "260px" }}
                        >
                            <option value="">Choose Match</option>
                            {matches.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.match_no || `Match #${m.id}`} — {m.team_a_name} vs {m.team_b_name}
                                </option>
                            ))}
                        </select>

                        <select
                            className="form-select"
                            value={teamId}
                            onChange={(e) => setTeamId(e.target.value)}
                            disabled={!selectedMatch}
                            style={{ maxWidth: "200px" }}
                        >
                            <option value="">Choose Team</option>
                            {selectedMatch && (
                                <>
                                    <option value={selectedMatch.team_a_id}>{selectedMatch.team_a_name}</option>
                                    <option value={selectedMatch.team_b_id}>{selectedMatch.team_b_name}</option>
                                </>
                            )}
                        </select>

                        <select className="form-select" value={selection} onChange={(e) => setSelection(e.target.value)} style={{ maxWidth: "180px" }}>
                            <option value="">Choose Role</option>
                            <option value="playing_11">Playing 11</option>
                            <option value="substitute">Substitute</option>
                            <option value="captain">Captain</option>
                            <option value="vice_captain">Vice-captain</option>
                            <option value="wicket_keeper">Wicket-keeper</option>
                        </select>

                        <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: "160px" }}>
                            <option value="">Choose Status</option>
                            <option value="1">Active</option>
                            <option value="0">Inactive</option>
                        </select>

                        <button type="button" className="btn btn-outline-danger" onClick={handleClear} aria-label="Clear filters">
                            <SearchSlash />
                        </button>
                    </div>
                </div>

                <div className="col-sm-12">
                    {error && <div className="alert alert-danger">{error}</div>}
                    {orgError && <div className="alert alert-danger">{orgError}</div>}
                    {notice && <div className="alert alert-success">{notice}</div>}

                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading match players...</div>
                    ) : visible.length === 0 ? (
                        <div className="text-center py-5 text-muted">No match players found.</div>
                    ) : (
                        <>
                        <div className="table-responsive">
                            <table className="table align-middle mb-0">
                                <thead className="table-success">
                                    <tr>
                                        <th>#</th>
                                        <th>Actions</th>
                                        <th>Player</th>
                                        <th>Team</th>
                                        <th>Match</th>
                                        <th>Selection</th>
                                        <th>Roles</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedItems.map((item, idx) => (
                                        <tr key={item.id}>
                                            <th>{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                            <td>
                                                <div className="d-flex justify-content-start gap-2">
                                                    <Link href={`/next_panel/match-players/${item.id}/edit`} className="btn btn-outline-secondary" aria-label="Edit match player">
                                                        <Edit size={16} />
                                                    </Link>
                                                    <button type="button" className="btn btn-outline-danger" onClick={() => handleDelete(item)} aria-label="Remove match player">
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                            <td>
                                                <div>
                                                    {playerName(item)}
                                                    {item.jersey_no && <span className="badge text-bg-light border ms-2">#{item.jersey_no}</span>}
                                                </div>
                                                <small className="text-muted">{playerSource(item)}</small>
                                            </td>
                                            <td>
                                                <div>{item.team_name}</div>
                                                {item.team_code && <small className="text-muted">{item.team_code}</small>}
                                            </td>
                                            <td>
                                                <div>{item.match_no || `Match #${item.match_id}`}</div>
                                                <small className="text-muted">{formatDate(item.match_date)}</small>
                                            </td>
                                            <td>
                                                {item.playing_11 ? (
                                                    <span className="badge bg-success">Playing 11</span>
                                                ) : item.substitute ? (
                                                    <span className="badge bg-secondary">Substitute</span>
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                            <td>
                                                <div className="d-flex gap-1">
                                                    {roles(item).map(([label, cls, title]) => (
                                                        <span key={label} className={`badge ${cls}`} title={title}>{label}</span>
                                                    ))}
                                                    {roles(item).length === 0 && "—"}
                                                </div>
                                                <div className="btn-group btn-group-sm mt-2" role="group" aria-label={`Update roles for ${playerName(item)}`}>
                                                    {[
                                                        ["captain", "C", "Captain"],
                                                        ["vice_captain", "VC", "Vice-captain"],
                                                        ["wicket_keeper", "WK", "Wicket-keeper"],
                                                    ].map(([role, label, title]) => (
                                                        <button
                                                            key={role}
                                                            type="button"
                                                            className={`btn ${item[role] ? "btn-primary" : "btn-outline-secondary"}`}
                                                            aria-label={`${item[role] ? "Remove" : "Set"} ${title}`}
                                                            aria-pressed={Boolean(item[role])}
                                                            title={title}
                                                            disabled={roleSavingId === item.id || !item.playing_11}
                                                            onClick={() => handleRoleToggle(item, role)}
                                                        >
                                                            {roleSavingId === item.id ? "..." : label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </td>
                                            <td>
                                                <span className={`badge ${item.status ? "bg-success" : "bg-secondary"}`}>
                                                    {item.status ? "Active" : "Inactive"}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={visible.length}
                            onPageChange={setPage}
                            pageSize={PAGE_SIZE}
                        />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
