"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Pencil, Plus, Search, Shield, Swords, Trash2, Users } from "lucide-react";
import { useUser } from "../components/UserContext";
import { BASE, STATUSES, STATUS_BADGE, formatDate, formatFee } from "./shared";
import Pagination from "../components/Pagination";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import OrganizationScopeFilters from "../components/OrganizationScopeFilters";

const EMPTY_FILTERS = { tournament_name: "", tournament_code: "", tournament_type: "", status: "" };

export default function TournamentsPage({
    embeddedInTournamentManagement = false,
    onOpenTournamentTeams,
    onOpenTeamPlayers,
    onOpenTournamentMatches,
    onOpenTournamentStandings,
} = {}) {
    const { user } = useUser();
    const me = useCurrentUser();
    const { academies, branches } = useOrgOptions(me);
    const hasSessionUser = Boolean(user);
    const isSuperAdmin = me.isSuper;
    const isBranchAdmin = me.role === ROLES.BRANCH;
    const isAcademyAdmin = me.role === ROLES.ACADEMY;
    const userAcademyId = user?.academy_id && Number(user.academy_id) !== 0
        ? String(user.academy_id)
        : "";
    const userBranchId = user?.branch_id && Number(user.branch_id) !== 0
        ? String(user.branch_id)
        : "";
    const [academyId, setAcademyId] = useState("");
    const [branchId, setBranchId] = useState("");
    const effectiveAcademyId = isSuperAdmin ? academyId : userAcademyId;
    const effectiveBranchId = isBranchAdmin ? userBranchId : branchId;
    const [rows, setRows] = useState([]);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const [matchTypes, setMatchTypes] = useState([]);
    const [matchTypesLoading, setMatchTypesLoading] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [teamMenu, setTeamMenu] = useState(null);
    const teamMenuController = useRef(null);

    useEffect(() => () => teamMenuController.current?.abort(), []);

    const toggleTournamentTeamMenu = useCallback(async (tournament) => {
        const tournamentId = String(tournament.id);
        if (teamMenu?.tournamentId === tournamentId) {
            teamMenuController.current?.abort();
            teamMenuController.current = null;
            setTeamMenu(null);
            return;
        }

        teamMenuController.current?.abort();
        const controller = new AbortController();
        teamMenuController.current = controller;
        setTeamMenu({ tournamentId, teams: [], loading: true, error: null });

        try {
            const res = await fetch(`/api/tournament-teams?tournament_id=${encodeURIComponent(tournamentId)}`, {
                signal: controller.signal,
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to load registered tournament teams.");
            }

            const excludedStatuses = ["withdrawn", "disqualified"];
            const teams = (json.data || []).filter(
                (registration) => !excludedStatuses.includes(String(registration.status || "").toLowerCase())
            );
            setTeamMenu((current) => current?.tournamentId === tournamentId
                ? { ...current, teams, loading: false }
                : current);
        } catch (err) {
            if (err.name !== "AbortError") {
                setTeamMenu((current) => current?.tournamentId === tournamentId
                    ? { ...current, loading: false, error: err.message || "Failed to load registered tournament teams." }
                    : current);
            }
        }
    }, [teamMenu?.tournamentId]);

    const [filters, setFilters] = useState(EMPTY_FILTERS);
    // Filters are sent to the API after a short pause in typing.
    const [applied, setApplied] = useState(EMPTY_FILTERS);

    useEffect(() => {
        const t = setTimeout(() => {
            setApplied(filters);
            setPage(1);
        }, 350);
        return () => clearTimeout(t);
    }, [filters]);

    useEffect(() => {
        const controller = new AbortController();

        const loadMatchTypes = async () => {
            try {
                const res = await fetch("/api/match-types?status=1", {
                    cache: "no-store",
                    signal: controller.signal,
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Failed to load match types");
                }
                if (!controller.signal.aborted) setMatchTypes(json.data || []);
            } catch (err) {
                if (err.name !== "AbortError") console.error("LOAD TOURNAMENT FORMATS ERROR:", err);
            } finally {
                if (!controller.signal.aborted) setMatchTypesLoading(false);
            }
        };

        loadMatchTypes();
        return () => controller.abort();
    }, []);

    const load = useCallback(async (signal) => {
        if (!hasSessionUser) return;
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (!isSuperAdmin) {
                if (isBranchAdmin) {
                    if (!userBranchId) throw new Error("Your account is not assigned to a branch.");
                    params.set("branch_id", userBranchId);
                } else if (isAcademyAdmin) {
                    if (!userAcademyId) throw new Error("Your account is not assigned to an academy.");
                    params.set("academy_id", userAcademyId);
                    if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                } else {
                    if (userAcademyId) params.set("academy_id", userAcademyId);
                    if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                    if (!userAcademyId && !userBranchId) {
                        throw new Error("Your account does not have an academy or branch assignment.");
                    }
                }
            } else {
                if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
            }
            Object.entries(applied).forEach(([key, value]) => {
                if (value.trim()) params.set(key, value.trim());
            });

            const res = await fetch(`/api/tournaments?${params.toString()}`, { signal });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to fetch tournaments");
            setRows(json.data || []);
        } catch (err) {
            if (err.name !== "AbortError") setError(err.message);
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [applied, hasSessionUser, isSuperAdmin, isBranchAdmin, isAcademyAdmin, userAcademyId, userBranchId, effectiveAcademyId, effectiveBranchId]);

    useEffect(() => {
        const controller = new AbortController();
        void Promise.resolve().then(() => load(controller.signal));
        return () => controller.abort();
    }, [load]);

    const remove = async (row) => {
        if (!window.confirm(`Delete tournament "${row.tournament_name}"?`)) return;
        setBusyId(row.id);
        setError(null);
        try {
            const res = await fetch(`/api/tournaments/${row.id}`, { method: "DELETE" });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.success) throw new Error(json.message || "Failed to delete tournament");
            setRows((list) => list.filter((r) => r.id !== row.id));
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyId(null);
        }
    };

    const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
    const hasFilters = Object.values(filters).some(Boolean);
    const totalPages = Math.ceil(rows.length / PAGE_SIZE) || 1;
    const pagedRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid">
            <div className="row g-3">
                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
                        <div>
                                {!embeddedInTournamentManagement && (
                                    <Link href="tournament-management" className="btn btn-sm btn-outline-secondary mb-3" data-back-to-button="">
                                        <ArrowLeft size={16} className="me-2"/> Back to match management
                                    </Link>
                                )}
                            <h1 className="h4 mb-1">Tournaments</h1>
                            <p className="text-muted mb-0">Create tournaments and manage their dates, teams and fees.</p>
                        </div>
                        <Link href={`${BASE}/new`} className="btn btn-primary">
                            <Plus size={16} className="me-2" /> Add tournament
                        </Link>
                    </div>
                </div>

                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-3">
                        <div className="row g-2 align-items-end">
                            <div className="col-12 col-sm-6 col-lg-3 col-xl-2">
                                <label htmlFor="f-name" className="form-label small text-muted mb-1">Name</label>
                                <div className="input-group">
                                    <span className="input-group-text"><Search size={14} /></span>
                                    <input
                                        id="f-name"
                                        className="form-control"
                                        value={filters.tournament_name}
                                        onChange={(e) => setFilter("tournament_name", e.target.value)}
                                        placeholder="Search by name"
                                    />
                                </div>
                            </div>
                            <div className="col-6 col-sm-6 col-lg-2 col-xl-1">
                                <label htmlFor="f-code" className="form-label small text-muted mb-1">Code</label>
                                <input
                                    id="f-code"
                                    className="form-control"
                                    value={filters.tournament_code}
                                    onChange={(e) => setFilter("tournament_code", e.target.value)}
                                    placeholder="Code"
                                />
                            </div>
                            <div className="col-6 col-sm-6 col-lg-2 col-xl-2">
                                <label htmlFor="f-type" className="form-label small text-muted mb-1">Format</label>
                                <select
                                    id="f-type"
                                    className="form-select"
                                    value={filters.tournament_type}
                                    onChange={(e) => setFilter("tournament_type", e.target.value)}
                                >
                                    <option value="">{matchTypesLoading ? "Loading formats..." : "All"}</option>
                                    {matchTypes.map((matchType) => (
                                        <option key={matchType.id} value={matchType.name}>{matchType.name}</option>
                                    ))}
                                </select>
                            </div>
                            <OrganizationScopeFilters
                                me={me}
                                academies={academies}
                                branches={branches}
                                academyId={academyId}
                                branchId={branchId}
                                colClass="col-6 col-sm-6 col-lg-2 col-xl-2"
                                idPrefix="tournaments"
                                onAcademyChange={(val) => {
                                    setAcademyId(val);
                                    setBranchId("");
                                    setPage(1);
                                }}
                                onBranchChange={(val) => {
                                    setBranchId(val);
                                    setPage(1);
                                }}
                            />
                            <div className="col-6 col-sm-6 col-lg-2 col-xl-2">
                                <label htmlFor="f-status" className="form-label small text-muted mb-1">Status</label>
                                <select
                                    id="f-status"
                                    className="form-select"
                                    value={filters.status}
                                    onChange={(e) => setFilter("status", e.target.value)}
                                >
                                    <option value="">All</option>
                                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                            </div>
                            <div className="col-6 col-sm-auto col-xl-1 ms-xl-auto">
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary w-100"
                                    disabled={!hasFilters}
                                    onClick={() => setFilters(EMPTY_FILTERS)}
                                >
                                    Clear
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="col-12">
                        <div className="alert alert-danger mb-0" role="alert">{error}</div>
                    </div>
                )}

                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-3">
                        <div className="table-responsive">
                            <table className="table align-middle mb-0">
                                <thead>
                                    <tr>
                                        <th style={{ width: "44px" }}>#</th>
                                        <th style={{ width: embeddedInTournamentManagement ? "1%" : "96px" }} className="text-nowrap">Actions</th>
                                        <th>Tournament</th>
                                        <th>Branch</th>
                                        <th>Format</th>
                                        <th>Dates</th>
                                        <th>Teams</th>
                                        <th>Fee</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr><td colSpan={9} className="text-center text-muted py-5">Loading tournaments...</td></tr>
                                    ) : rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} className="text-center text-muted py-5">
                                                {hasFilters
                                                    ? "No tournaments match these filters."
                                                    : "No tournaments yet. Add one to get started."}
                                            </td>
                                        </tr>
                                    ) : (
                                        pagedRows.map((row, idx) => (
                                            <tr key={row.id}>
                                                <th>{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                                <td>
                                                    <div className="d-inline-flex flex-nowrap align-items-center gap-1">
                                                        <Link
                                                            href={`${BASE}/${row.id}/edit`}
                                                            className="btn btn-sm btn-outline-primary p-1"
                                                            aria-label={`Edit ${row.tournament_name}`}
                                                        >
                                                            <Pencil size={14} />
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-danger p-1"
                                                            disabled={busyId === row.id}
                                                            onClick={() => remove(row)}
                                                            aria-label={`Delete ${row.tournament_name}`}
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                        {embeddedInTournamentManagement && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-secondary p-1"
                                                                    onClick={() => onOpenTournamentTeams?.(row)}
                                                                    aria-label={`View teams for ${row.tournament_name}`}
                                                                    title="Tournament Teams"
                                                                >
                                                                    <Shield size={14} />
                                                                </button>
                                                                <div className="position-relative">
                                                                    <button
                                                                        type="button"
                                                                        className={`btn btn-sm ${teamMenu?.tournamentId === String(row.id) ? "btn-primary" : "btn-outline-secondary"} p-1`}
                                                                        onClick={() => toggleTournamentTeamMenu(row)}
                                                                        aria-label={`Choose a team for ${row.tournament_name} players`}
                                                                        aria-expanded={teamMenu?.tournamentId === String(row.id)}
                                                                        title="Team Players"
                                                                    >
                                                                        <Users size={14} />
                                                                    </button>
                                                                    {teamMenu?.tournamentId === String(row.id) && (
                                                                        <div
                                                                            className="dropdown-menu show p-2"
                                                                            role="group"
                                                                            aria-label={`Registered teams in ${row.tournament_name}`}
                                                                            style={{
                                                                                position: "absolute",
                                                                                zIndex: 1090,
                                                                                left: 0,
                                                                                width: "min(240px, calc(100vw - 24px))",
                                                                                maxHeight: "240px",
                                                                                overflowY: "auto",
                                                                                ...(idx >= pagedRows.length - 2
                                                                                    ? { bottom: "100%" }
                                                                                    : { top: "100%" }),
                                                                            }}
                                                                        >
                                                                            {teamMenu.loading ? (
                                                                                <span className="dropdown-item-text small text-muted">Loading teams...</span>
                                                                            ) : teamMenu.error ? (
                                                                                <span className="dropdown-item-text small text-danger" role="alert">{teamMenu.error}</span>
                                                                            ) : teamMenu.teams.length === 0 ? (
                                                                                <span className="dropdown-item-text small text-muted">No registered teams found.</span>
                                                                            ) : (
                                                                                teamMenu.teams.map((registration) => (
                                                                                    <button
                                                                                        key={registration.id}
                                                                                        type="button"
                                                                                        className="dropdown-item rounded d-flex align-items-center gap-2"
                                                                                        onClick={() => onOpenTeamPlayers?.(row.id, registration.team_id)}
                                                                                    >
                                                                                        <Users size={14} aria-hidden="true" />
                                                                                        <span className="text-truncate">
                                                                                            {registration.team_name || `Team #${registration.team_id}`}
                                                                                        </span>
                                                                                    </button>
                                                                                ))
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-secondary p-1"
                                                                    onClick={() => onOpenTournamentMatches?.(row)}
                                                                    aria-label={`View fixtures for ${row.tournament_name}`}
                                                                    title="Fixtures & Matches"
                                                                >
                                                                    <Swords size={14} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-secondary p-1"
                                                                    onClick={() => onOpenTournamentStandings?.(row)}
                                                                    aria-label={`View standings for ${row.tournament_name}`}
                                                                    title="Points & Standings"
                                                                >
                                                                    <BarChart3 size={14} />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="fw-semibold">{row.tournament_name}</div>
                                                    <div className="small text-muted">
                                                        {row.tournament_code}
                                                        {row.age_group ? ` - ${row.age_group}` : ""}
                                                        {row.category ? ` - ${row.category}` : ""}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div>{row.branch_name || "-"}</div>
                                                    {row.academy_name && <div className="small text-muted">{row.academy_name}</div>}
                                                </td>
                                                <td>
                                                    <div>{row.tournament_type}</div>
                                                    {row.overs && <small className="badge bg-light text-dark border">{row.overs} Overs</small>}
                                                </td>
                                                <td className="small">
                                                    <div>{formatDate(row.start_date)}</div>
                                                    <div className="text-muted">to {formatDate(row.end_date)}</div>
                                                </td>
                                                <td>{row.max_teams ?? "No limit"}</td>
                                                <td>{formatFee(row.team_fee)}</td>
                                                <td>
                                                    <span className={`badge ${STATUS_BADGE[row.status] || "bg-secondary"}`}>{row.status}</span>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={rows.length}
                            onPageChange={setPage}
                            pageSize={PAGE_SIZE}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
