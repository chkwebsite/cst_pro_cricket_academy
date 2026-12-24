"use client";

import { ArrowBigLeft, ArrowLeft, ArrowRight, Ban, Edit, MapPin, Search, SearchSlash, Swords, Trophy, UserCheck, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import GroundDetailsModal from "../components/GroundDetailsModal";
import Pagination from "../components/Pagination";
import { useUser } from "../components/UserContext";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import OrganizationScopeFilters from "../components/OrganizationScopeFilters";
import {
    formatTime12h,
    getExternalBookingBadgeClass,
} from "../external-grounds/statusBadge";

const MATCH_TYPES = ["Practice", "Friendly", "League", "Tournament", "Knockout"];
const MATCH_STATUSES = ["Scheduled", "Live", "Completed", "Cancelled", "Postponed"];

const STATUS_BADGE = {
    Scheduled: "bg-primary",
    Live: "bg-danger",
    Completed: "bg-success",
    Cancelled: "bg-secondary",
    Postponed: "bg-warning text-dark",
};

const formatDate = (value) => {
    if (!value) return "—";
    const [y, m, d] = String(value).slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
};

// "18:30:00" -> "18:30"
const formatTime = (value) => (value ? String(value).slice(0, 5) : "");

const isTodayMatch = (dateStr) => {
    if (!dateStr) return false;
    const d = String(dateStr).slice(0, 10);
    let todayIST = "";
    try {
        todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    } catch {
        todayIST = "";
    }
    const todayLocal = new Date().toLocaleDateString("en-CA");
    return d === todayIST || d === todayLocal;
};

const isPastMatch = (dateStr) => {
    if (!dateStr) return false;
    const d = String(dateStr).slice(0, 10);
    let todayIST = "";
    try {
        todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    } catch {
        todayIST = "";
    }
    const todayLocal = new Date().toLocaleDateString("en-CA");
    const cmpDate = todayIST || todayLocal;
    return Boolean(d && cmpDate && d < cmpDate);
};

const getEffectiveStatus = (item) => {
    const raw = String(item?.status || "").trim();
    const lower = raw.toLowerCase();
    if (lower === "cancelled") {
        return "Cancelled";
    }
    if (lower === "completed") {
        return "Completed";
    }
    if (isTodayMatch(item?.match_date)) {
        return "Live";
    }
    if (isPastMatch(item?.match_date)) {
        return "Completed";
    }
    return raw || "Scheduled";
};

export default function MatchesPage({
    initialTeamFilter = null,
    onInitialTeamFilterApplied,
    onOpenMatchPlayersForTeam,
    embeddedInMatchManagement = false,
} = {}) {
    const { user } = useUser();
    const me = useCurrentUser();
    const { academies, branches, error: orgError } = useOrgOptions(me);
    const isUmpire = Boolean(
        user?.isUmpire ||
        String(user?.user_type || user?.role || user?.role_name || "").toLowerCase().includes("umpire")
    );
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);
    const [matches, setMatches] = useState([]);
    const [teamOptions, setTeamOptions] = useState([]);
    const [teamOptionsError, setTeamOptionsError] = useState(null);
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 10;
    const [groundDetailsId, setGroundDetailsId] = useState(null);
    const [openPlayersMatch, setOpenPlayersMatch] = useState(null);

    useEffect(() => {
        if (!openPlayersMatch) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape") setOpenPlayersMatch(null);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [openPlayersMatch]);

    // Filters (all supported server-side by GET /api/matches)
    const [search, setSearch] = useState("");
    const [matchType, setMatchType] = useState("");
    const [status, setStatus] = useState("");
    const [academyId, setAcademyId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [teamId, setTeamId] = useState(initialTeamFilter?.id ? String(initialTeamFilter.id) : "");
    const [initialTeamName] = useState(initialTeamFilter?.name || "");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");

    // Bumped after a cancel so the list is re-fetched from the server
    const [reload, setReload] = useState(0);
    const effectiveAcademyId = me.role === ROLES.SUPER ? academyId : (me.academyId ?? "");
    const effectiveBranchId = me.role === ROLES.BRANCH ? (me.branchId ?? "") : branchId;

    useEffect(() => {
        if (initialTeamFilter) onInitialTeamFilterApplied?.();
    }, [initialTeamFilter, onInitialTeamFilterApplied]);

    useEffect(() => {
        if (!me.ready) return;

        const controller = new AbortController();
        (async () => {
            try {
                const params = new URLSearchParams();
                if (effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                const query = params.toString();
                const res = await fetch(`/api/teams${query ? `?${query}` : ""}`, {
                    signal: controller.signal,
                });
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load teams for the filter.");
                }
                setTeamOptions(json.data || []);
                setTeamOptionsError(null);
            } catch (err) {
                if (err.name !== "AbortError") setTeamOptionsError(err.message);
            }
        })();

        return () => controller.abort();
    }, [me.ready, effectiveAcademyId, effectiveBranchId]);

    // Debounced fetch so we don't hit the API on every keystroke
    useEffect(() => {
        const controller = new AbortController();

        const timer = setTimeout(async () => {
            setLoading(true);
            setError(null);
            setPage(1);
            try {
                const params = new URLSearchParams();
                if (search.trim()) params.set("search", search.trim());
                if (matchType) params.set("match_type", matchType);
                if (status) params.set("status", status);
                if (me.role === ROLES.SUPER && effectiveAcademyId) params.set("academy_id", effectiveAcademyId);
                if (effectiveBranchId) params.set("branch_id", effectiveBranchId);
                if (teamId) params.set("team_id", teamId);
                if (dateFrom) params.set("date_from", dateFrom);
                if (dateTo) params.set("date_to", dateTo);

                const query = params.toString();
                const res = await fetch(`/api/matches${query ? `?${query}` : ""}`, {
                    signal: controller.signal,
                });
                const json = await res.json();

                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load Matches.");
                }
                setMatches(json.data || []);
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
    }, [search, matchType, status, me.role, effectiveAcademyId, effectiveBranchId, teamId, dateFrom, dateTo, reload]);

    const handleClear = (e) => {
        e.preventDefault();
        setSearch("");
        setMatchType("");
        setStatus("");
        setAcademyId("");
        setBranchId("");
        setTeamId("");
        setDateFrom("");
        setDateTo("");
    };

    // The API does not delete matches: DELETE sets status = 'Cancelled'
    const handleCancel = async (item) => {
        const label = item.match_no || `#${item.id}`;
        if (!confirm(`Cancel match "${label}" (${item.team_a_name} vs ${item.team_b_name})? The match is kept with status Cancelled.`)) return;
        setError(null);
        setNotice(null);
        try {
            const res = await fetch(`/api/matches/${item.id}`, { method: "DELETE" });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Unable to cancel match");
            }
            setNotice(`Match "${label}" cancelled.`);
            setReload((n) => n + 1);
        } catch (err) {
            setError(err.message);
        }
    };

    const totalPages = Math.ceil(matches.length / PAGE_SIZE) || 1;
    const pagedMatches = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return (
        <div className="container-fluid">
            <div className="row g-3">
                {/* Header */}
                <div className="col-sm-12">
                    <div className="bg-white rounded-4 shadow-sm p-4">
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                            <div>
                                {!embeddedInMatchManagement && (
                                    !isUmpire ? (
                                        <Link href="match-management" className="btn btn-sm btn-outline-secondary mb-3" data-back-to-button="">
                                            <ArrowLeft size={16} className="me-2"/> Back to match management
                                        </Link>
                                    ) : (
                                        <Link href="/next_panel/dashboard" className="btn btn-sm btn-outline-secondary mb-3" data-back-to-button="">
                                            <ArrowLeft size={16} className="me-2"/> Back to Dashboard
                                        </Link>
                                    )
                                    )}
                                <h3 className="mb-0"><Swords /> {isUmpire ? "My Assigned Matches" : "Matches"}</h3>
                                <p className="text-muted mb-0">
                                    {isUmpire
                                        ? "View matches assigned to you, your fee remuneration status, and access live match scorecards."
                                        : "Schedule matches, set venues, and record toss details."}
                                </p>
                            </div>
                            {!isUmpire && (
                                <Link href="/next_panel/matches/new" className="btn btn-primary px-4">
                                    <Swords size={18} /> Add Match
                                </Link>
                            )}
                        </div>
                    </div>
                </div>

                {/* Filters */}
                <div className="col-sm-12">
                    <div className="d-flex flex-wrap align-items-end gap-2 p-3 bg-white border rounded-4 shadow-sm">
                        <div className="flex-grow-1" style={{ minWidth: "220px", maxWidth: "300px" }}>
                            <label className="form-label small fw-semibold text-muted mb-1">Search Match</label>
                            <div className="input-group">
                                <span className="input-group-text bg-white"><Search size={16} /></span>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Match no, team, tournament, ground"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>

                        <div style={{ minWidth: "145px", maxWidth: "175px" }}>
                            <label className="form-label small fw-semibold text-muted mb-1">Type</label>
                            <select
                                className="form-select"
                                value={matchType}
                                onChange={(e) => setMatchType(e.target.value)}
                            >
                                <option value="">Choose Type</option>
                                {MATCH_TYPES.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </select>
                        </div>

                        <div style={{ minWidth: "150px", maxWidth: "185px" }}>
                            <label className="form-label small fw-semibold text-muted mb-1">Status</label>
                            <select
                                className="form-select"
                                value={status}
                                onChange={(e) => setStatus(e.target.value)}
                            >
                                <option value="">Choose Status</option>
                                {MATCH_STATUSES.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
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
                                setTeamId("");
                            }}
                            onBranchChange={(value) => {
                                setBranchId(value);
                                setTeamId("");
                            }}
                        />

                        <div style={{ minWidth: "170px", maxWidth: "220px" }}>
                            <label className="form-label small fw-semibold text-muted mb-1">Team</label>
                            <select
                                className="form-select"
                                value={teamId}
                                onChange={(e) => setTeamId(e.target.value)}
                                aria-label="Filter by team"
                            >
                                <option value="">All Teams</option>
                                {teamId && !teamOptions.some((team) => String(team.id) === teamId) && (
                                    <option value={teamId}>{initialTeamName || `Team #${teamId}`}</option>
                                )}
                                {teamOptions.map((team) => (
                                    <option key={team.id} value={team.id}>{team.team_name}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="form-label small fw-semibold text-muted mb-1">Date Range</label>
                            <div className="d-flex align-items-center gap-2">
                                <input
                                    type="date"
                                    className="form-control"
                                    aria-label="Date from"
                                    style={{ maxWidth: "160px" }}
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                />
                                <span className="text-muted small">to</span>
                                <input
                                    type="date"
                                    className="form-control"
                                    aria-label="Date to"
                                    style={{ maxWidth: "160px" }}
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                />
                            </div>
                        </div>

                        <button
                            type="button"
                            className="btn btn-outline-danger flex-shrink-0"
                            onClick={handleClear}
                            aria-label="Clear filters"
                            title="Clear filters"
                        >
                            <SearchSlash size={18} />
                        </button>
                    </div>
                </div>

                {/* Table */}
                <div className="col-sm-12">
                    {error && <div className="alert alert-danger">{error}</div>}
                    {(orgError || teamOptionsError) && <div className="alert alert-danger">{orgError || teamOptionsError}</div>}
                    {notice && <div className="alert alert-success">{notice}</div>}

                    {loading ? (
                        <div className="text-center py-5 text-muted">Loading matches...</div>
                    ) : matches.length === 0 ? (
                        <div className="text-center py-5 text-muted">No matches found.</div>
                    ) : (
                        <>
                        <div className="table-responsive">
                            <table className="table align-middle mb-0">
                                <thead className="table-success">
                                    <tr>
                                        <th>#</th>
                                        <th>Actions</th>
                                        <th>Match</th>
                                        <th>Teams</th>
                                        <th>Date &amp; Time</th>
                                        <th>Venue</th>
                                         <th>Umpire</th>
                                         <th>Umpire Fee</th>
                                         {!isUmpire && <th>Toss</th>}
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedMatches.map((item, idx) => {
                                        const effStatus = getEffectiveStatus(item);
                                        const closed = effStatus === "Completed" || effStatus === "Cancelled";
                                        const isPast = isPastMatch(item.match_date);
                                        const hasScoreboard = item.has_scoreboard !== undefined
                                            ? Boolean(item.has_scoreboard)
                                            : (Number(item.innings_count) > 0 || Number(item.scorecard_count) > 0 || Boolean(item.team_a_score || item.team_b_score));
                                        const showWaitNotice = (effStatus === "Completed" || isPast) && !hasScoreboard;
                                        const isLastMatchRow = idx === pagedMatches.length - 1;
                                        const matchTeams = [
                                            { id: item.team_a_id, name: item.team_a_name, label: "Team A" },
                                            { id: item.team_b_id, name: item.team_b_name, label: "Team B" },
                                        ].filter((team) => team.id);
                                        return (
                                            <tr key={item.id}>
                                                <th>{(page - 1) * PAGE_SIZE + idx + 1}</th>
                                                <td>
                                                    <div className="d-flex justify-content-start gap-2">
                                                        {!isUmpire && onOpenMatchPlayersForTeam && (
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-success"
                                                                onClick={() => setOpenPlayersMatch(item)}
                                                                aria-label={`Choose a team to manage players for ${item.match_no || `Match #${item.id}`}`}
                                                                aria-haspopup="dialog"
                                                                aria-expanded={String(openPlayersMatch?.id || "") === String(item.id)}
                                                                title="Manage match players"
                                                            >
                                                                <UsersRound size={16} />
                                                            </button>
                                                        )}
                                                        <Link
                                                            href={`/next_panel/matches/${item.id}/scorecard`}
                                                            className={`btn ${showWaitNotice ? "btn-warning text-dark" : "btn-outline-primary"}`}
                                                            title={showWaitNotice ? "Scorecard pending - Awaiting Scorecard Records" : "Match Scorecard Center"}
                                                            aria-label="Scorecard"
                                                        >
                                                            <Trophy size={16} />
                                                        </Link>
                                                        {!isUmpire && (
                                                            <>
                                                                {effStatus === "Cancelled" ? (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-outline-secondary"
                                                                        disabled
                                                                        title="Cancelled matches cannot be edited"
                                                                        aria-label="Edit match disabled"
                                                                    >
                                                                        <Edit size={16} />
                                                                    </button>
                                                                ) : (
                                                                    <Link
                                                                        href={`/next_panel/matches/${item.id}/edit`}
                                                                        className="btn btn-outline-secondary"
                                                                        aria-label="Edit match"
                                                                    >
                                                                        <Edit size={16} />
                                                                    </Link>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-outline-danger"
                                                                    onClick={() => handleCancel(item)}
                                                                    disabled={closed}
                                                                    title={closed ? `A ${effStatus.toLowerCase()} match cannot be cancelled` : "Cancel match"}
                                                                    aria-label="Cancel match"
                                                                >
                                                                    <Ban size={16} />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div>{item.match_no || `Match #${item.id}`}</div>
                                                    <span className="badge text-bg-light border">{item.match_type}</span>
                                                    {item.overs && (
                                                        <span className="badge bg-secondary ms-1">{item.overs} Ov</span>
                                                    )}
                                                    {item.tournament_name && (
                                                        <small className="text-muted d-block mt-1">
                                                            <Trophy size={12} className="me-1" />{item.tournament_name}
                                                        </small>
                                                    )}
                                                </td>
                                                <td>
                                                    <div>
                                                        {item.team_a_name}
                                                        <span className="text-muted mx-2">vs</span>
                                                        {item.team_b_name}
                                                    </div>
                                                    <small className="text-muted">
                                                        {item.team_a_code} · {item.team_b_code}
                                                    </small>
                                                    {(item.team_a_score || item.team_b_score) ? (
                                                        <div className="small text-primary mt-1">
                                                            {item.team_a_score && <span>{item.team_a_code}: {item.team_a_score}</span>}
                                                            {item.team_a_score && item.team_b_score && <span className="mx-1">|</span>}
                                                            {item.team_b_score && <span>{item.team_b_code}: {item.team_b_score}</span>}
                                                        </div>
                                                    ) : showWaitNotice ? (
                                                        <div className="mt-1">
                                                            <span className="badge bg-warning text-dark border border-warning-subtle">
                                                                Awaiting Scorecard
                                                            </span>
                                                        </div>
                                                    ) : null}
                                                </td>
                                                <td>
                                                    <div>{formatDate(item.match_date)}</div>
                                                    {item.match_time && (
                                                        <small className="text-muted">{formatTime(item.match_time)}</small>
                                                    )}
                                                </td>
                                                <td style={{ maxWidth: "240px" }}>
                                                    {item.ground_source === "external" && item.external_ground_id ? (
                                                        <div>
                                                            <div className="fw-semibold text-dark d-flex align-items-center gap-1">
                                                                <MapPin size={14} className="text-primary flex-shrink-0" />
                                                                <span>{item.external_ground_name || item.ground_name}</span>
                                                            </div>
                                                            <span className="badge text-bg-light border me-1">External</span>
                                                            {item.external_booking_status && (
                                                                <span className={`badge ${getExternalBookingBadgeClass(item.external_booking_status)}`}>
                                                                    {item.external_booking_status}
                                                                </span>
                                                            )}
                                                            {item.external_owner_name && (
                                                                <small className="text-muted d-block mt-1">
                                                                    Owner: {item.external_owner_name} ({item.external_owner_mobile || "—"})
                                                                </small>
                                                            )}
                                                            {item.external_booking_start_time && (
                                                                <small className="text-muted d-block">
                                                                    Slot: {formatTime12h(item.external_booking_start_time)} – {formatTime12h(item.external_booking_end_time)}
                                                                </small>
                                                            )}
                                                            {item.external_booking_status === "Rejected" && item.external_rejection_reason && (
                                                                <small className="text-danger d-block mt-1">
                                                                    Reason: {item.external_rejection_reason}
                                                                </small>
                                                            )}
                                                        </div>
                                                    ) : item.ground_name && item.ground_id ? (
                                                        <button
                                                            type="button"
                                                            className="btn btn-link p-0 text-start text-decoration-none"
                                                            onClick={() => setGroundDetailsId(item.ground_id)}
                                                            aria-label={`View details for ${item.ground_name}`}
                                                        >
                                                            <MapPin size={14} className="me-1 text-muted" />{item.ground_name}
                                                        </button>
                                                    ) : (
                                                        "—"
                                                    )}
                                                    {item.booking_no && (
                                                        <small className="text-muted d-block">Booking {item.booking_no}</small>
                                                    )}
                                                </td>
                                                <td>
                                                    {item.umpire_name ? (
                                                        <div className="d-flex align-items-center gap-1">
                                                            <UserCheck size={14} className="text-primary" />
                                                            <span className="fw-semibold">{item.umpire_name}</span>
                                                        </div>
                                                    ) : "—"}
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark">
                                                        ₹{Number(item.umpire_fee_amount || item.umpire_match_fee || item.umpire_booking_fee || 0).toLocaleString("en-IN")}
                                                    </div>
                                                    {isUmpire && (
                                                        <div className="d-flex flex-wrap align-items-center gap-1 mt-1">
                                                            {(() => {
                                                                const pStatus = item.umpire_payment_status || "Pending";
                                                                const isPaid = pStatus.toLowerCase() === "paid";
                                                                const isPartial = pStatus.toLowerCase() === "partial";
                                                                const badgeCls = isPaid
                                                                    ? "bg-success-subtle text-success border border-success-subtle"
                                                                    : isPartial
                                                                    ? "bg-info-subtle text-info border border-info-subtle"
                                                                    : "bg-warning-subtle text-warning border border-warning-subtle";
                                                                return <span className={`badge ${badgeCls}`}>{pStatus}</span>;
                                                            })()}
                                                        </div>
                                                    )}
                                                </td>
                                                {!isUmpire ? (
                                                    <td>
                                                        <div className="fw-semibold text-dark">
                                                        {item.toss_winner_team_name ? (
                                                            <>
                                                                <div>{item.toss_winner_team_name}</div>
                                                                {item.toss_decision && (
                                                                    <small className="text-muted">elected to {item.toss_decision}</small>
                                                                )}
                                                            </>
                                                        ) : (
                                                            "—"
                                                         )}
                                                         </div>
                                                     </td>
                                                 ) : null}
                                                <td>
                                                    <span className={`badge ${STATUS_BADGE[effStatus] || "bg-secondary"} ${effStatus === 'Live' ? 'd-inline-flex align-items-center gap-1' : ''}`}>
                                                        {effStatus === 'Live' && <span className="spinner-grow spinner-grow-sm" style={{ width: "6px", height: "6px" }} />}
                                                        {effStatus}
                                                    </span>
                                                    {showWaitNotice && (
                                                        <div className="mt-1">
                                                            <span className="badge bg-warning text-dark border border-warning-subtle">
                                                                Awaiting Scorecard
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            total={matches.length}
                            onPageChange={setPage}
                            pageSize={PAGE_SIZE}
                        />
                        </>
                    )}
                </div>
            </div>
            {groundDetailsId && <GroundDetailsModal groundId={groundDetailsId} onClose={() => setGroundDetailsId(null)} />}
            {openPlayersMatch && typeof document !== "undefined" && createPortal(
                <>
                    <div
                        className="modal fade show d-block"
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="manageMatchPlayersModalTitle"
                        onClick={() => setOpenPlayersMatch(null)}
                    >
                        <div
                            className="modal-dialog modal-dialog-centered external-team-player-dialog"
                            style={{ maxWidth: "460px" }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="modal-content rounded-4 border-0 shadow-lg overflow-hidden" style={{ maxHeight: "calc(100dvh - 24px)" }}>
                                <div className="modal-header border-bottom bg-light py-3 px-4">
                                    <div>
                                        <h6 className="modal-title fw-bold mb-0 text-dark d-flex align-items-center gap-2" id="manageMatchPlayersModalTitle">
                                            <UsersRound size={18} className="text-success" />
                                            <span>Manage Match Players</span>
                                        </h6>
                                        <small className="text-muted">
                                            {openPlayersMatch.match_no ? `${openPlayersMatch.match_no} · ` : ""}
                                            {openPlayersMatch.team_a_name || "Team A"} vs {openPlayersMatch.team_b_name || "Team B"}
                                        </small>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn-close"
                                        aria-label="Close"
                                        onClick={() => setOpenPlayersMatch(null)}
                                    />
                                </div>
                                <div className="modal-body p-3 p-sm-4">
                                    <div className="small text-muted fw-semibold mb-3">
                                        Choose a team to view or manage match squad players:
                                    </div>
                                    <div className="d-grid gap-2">
                                        {[
                                            {
                                                id: openPlayersMatch.team_a_id,
                                                name: openPlayersMatch.team_a_name,
                                                type: openPlayersMatch.team_a_type,
                                                label: "Team A",
                                            },
                                            {
                                                id: openPlayersMatch.team_b_id,
                                                name: openPlayersMatch.team_b_name,
                                                type: openPlayersMatch.team_b_type,
                                                label: "Team B",
                                            },
                                        ]
                                            .filter((t) => t.id)
                                            .map((team) => (
                                                <button
                                                    key={team.id}
                                                    type="button"
                                                    className="btn btn-outline-success text-start d-flex align-items-center justify-content-between gap-2 p-3 rounded-3"
                                                    onClick={() => {
                                                        const selectedMatchId = openPlayersMatch.id;
                                                        setOpenPlayersMatch(null);
                                                        onOpenMatchPlayersForTeam({
                                                            matchId: selectedMatchId,
                                                            teamId: team.id,
                                                        });
                                                    }}
                                                >
                                                    <div className="d-flex flex-column">
                                                        <div className="d-flex align-items-center gap-2">
                                                            <span className="badge bg-success-subtle text-success border border-success-subtle">
                                                                {team.label}
                                                            </span>
                                                            {team.type && (
                                                                <span className="badge bg-light text-secondary border">
                                                                    {team.type}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="fw-bold text-dark mt-1">
                                                            {team.name || team.label}
                                                        </span>
                                                    </div>
                                                    <ArrowRight size={18} className="flex-shrink-0" />
                                                </button>
                                            ))}
                                    </div>
                                </div>
                                <div className="modal-footer border-top bg-light py-2 px-4">
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-secondary d-inline-flex align-items-center gap-1"
                                        onClick={() => setOpenPlayersMatch(null)}
                                    >
                                        <X size={14} /> Close
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="modal-backdrop fade show" />
                </>,
                document.body
            )}
        </div>
    );
}
