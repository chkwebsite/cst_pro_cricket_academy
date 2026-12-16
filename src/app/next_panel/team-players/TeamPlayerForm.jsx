"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { FormError, RequiredLabel } from "@/app/components/form";
import OutsidePlayerForm from "../outside-players/OutsidePlayerForm";
import ExternalTeamPlayerForm from "../external-team-players/ExternalTeamPlayerForm";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import { isExternalPlayerAllowedTeamType } from "@/app/components/lib/team-types";
import useTeamOptions from "./useTeamOptions";
import usePlayerOptions from "./usePlayerOptions";

// Same list the API validates against
export const PLAYER_ROLES = ["Player", "Captain", "Vice Captain", "Wicket Keeper", "All Rounder", "Bowler", "Batter"];

const toDateInput = (v) => (v ? String(v).slice(0, 10) : "");

const EMPTY_FORM = {
    team_id: "",
    source: "user",
    user_id: "",
    outside_player_id: "",
    external_team_player_id: "",
    jersey_no: "",
    player_role: "Player",
    joined_date: "",
    left_date: "",
    status: 1,
};

export default function TeamPlayerForm({ id = null, returnTo = "/next_panel/team-players" }) {
    const router = useRouter();
    const isEdit = Boolean(id);

    const me = useCurrentUser();
    const { teams, error: teamError } = useTeamOptions(me);
    const { users, outsidePlayers, error: playerError } = usePlayerOptions(me);

    const isSuper = me.role === ROLES.SUPER;
    const isBranchAdmin = me.role === ROLES.BRANCH;
    const blocked = me.ready && (!me.role || (!isSuper && !me.academyId) || (isBranchAdmin && !me.branchId));

    const [formData, setFormData] = useState(EMPTY_FORM);
    const [current, setCurrent] = useState(null); // the saved record (edit) - fallback labels
    const [playerSearch, setPlayerSearch] = useState("");
    const [extraOutsidePlayers, setExtraOutsidePlayers] = useState([]);
    const [showOutsidePlayerModal, setShowOutsidePlayerModal] = useState(false);
    const [externalTeamPlayers, setExternalTeamPlayers] = useState([]);
    const [existingTeamPlayers, setExistingTeamPlayers] = useState([]);
    const [externalPlayersLoading, setExternalPlayersLoading] = useState(false);
    const [selectedExternalPlayerIds, setSelectedExternalPlayerIds] = useState([]);
    const [showExternalPlayerModal, setShowExternalPlayerModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(false);
    const [forbidden, setForbidden] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const clearError = (name) => {
        if (fieldErrors[name]) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[name];
                return next;
            });
        }
    };

    const validateField = (name, value) => {
        switch (name) {
            case "team_id":
                return !value ? "Please choose a team." : "";
            case "player_id":
                return !value ? "Please choose a player." : "";
            case "left_date":
                if (value && formData.joined_date && value < formData.joined_date) {
                    return "Left date cannot be before joined date.";
                }
                return "";
            default:
                return "";
        }
    };

    const handleBlur = (name, value) => {
        const err = validateField(name, value);
        if (err) {
            setFieldErrors((prev) => ({ ...prev, [name]: err }));
        }
    };

    const validateAll = () => {
        const errs = {};
        const teamErr = validateField("team_id", formData.team_id);
        if (teamErr) errs.team_id = teamErr;

        const hasSelectedPlayer = isExternalSource
            ? (isEdit ? formData.external_team_player_id : selectedExternalPlayerIds.length > 0)
            : Boolean(isUserSource ? formData.user_id : formData.outside_player_id);
        const playerErr = validateField("player_id", hasSelectedPlayer);
        if (playerErr) errs.player_id = playerErr;

        const leftErr = validateField("left_date", formData.left_date);
        if (leftErr) errs.left_date = leftErr;

        setFieldErrors(errs);

        if (Object.keys(errs).length > 0) {
            const firstKey = Object.keys(errs)[0];
            const el = document.querySelector(`[name="${firstKey}"], #${firstKey}`);
            if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                el.focus();
            }
            return false;
        }
        return true;
    };

    // GET SINGLE TEAM PLAYER (edit mode)
    useEffect(() => {
        if (!id || !me.ready || blocked) return;

        (async () => {
            try {
                setFetching(true);
                setError("");
                const res = await fetch(`/api/team-players/${id}`);
                const result = await res.json();

                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Failed to fetch Team Player");
                }

                const d = result.data;

                // UX guard: scoped roles can only open records they are allowed to manage
                const isUnscopedTeam = d.academy_id == null && d.branch_id == null;
                if (!isSuper && !isUnscopedTeam && Number(d.academy_id) !== Number(me.academyId)) {
                    return setForbidden(true);
                }

                setCurrent(d);
                setFormData({
                    team_id: d.team_id ?? "",
                    source: d.external_team_player_id ? "external" : d.user_id ? "user" : "outside",
                    user_id: d.user_id ?? "",
                    outside_player_id: d.outside_player_id ?? "",
                    external_team_player_id: d.external_team_player_id ?? "",
                    jersey_no: d.jersey_no || "",
                    player_role: d.player_role || "Player",
                    joined_date: toDateInput(d.joined_date),
                    left_date: toDateInput(d.left_date),
                    status: d.status ?? 1,
                });
            } catch (err) {
                setError(err.message);
            } finally {
                setFetching(false);
            }
        })();
    }, [id, me.ready, blocked, isSuper, isBranchAdmin, me.academyId, me.branchId]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (name === "team_id") {
            const selectedTeam = teams.find((team) => Number(team.id) === Number(value));
            setSelectedExternalPlayerIds([]);
            setExternalTeamPlayers([]);
            setExistingTeamPlayers([]);
            setPlayerSearch("");
            setFormData((prev) => ({
                ...prev,
                team_id: value,
                source: selectedTeam?.team_type === "External"
                    ? "external"
                    : !isExternalPlayerAllowedTeamType(selectedTeam?.team_type) && prev.source === "external"
                    ? "user"
                    : prev.source,
                user_id: "",
                outside_player_id: "",
                external_team_player_id: "",
            }));
            clearError("player_id");
            clearError(name);
            return;
        }
        setFormData((prev) => ({ ...prev, [name]: name === "status" ? Number(value) : value }));
        clearError(name);
        if (name === "user_id" || name === "outside_player_id" || name === "external_team_player_id") {
            clearError("player_id");
        }
    };

    const setSource = (source) => {
        setPlayerSearch("");
        setSelectedExternalPlayerIds([]);
        setFormData((prev) => ({
            ...prev,
            source,
            user_id: "",
            outside_player_id: "",
            external_team_player_id: "",
        }));
        clearError("player_id");
    };

    // ---------- dropdown options ----------
    const teamId = Number(formData.team_id);
    let teamChoices = teams.filter(
        (t) =>
            (Number(t.status) === 1 || Number(t.id) === teamId)
    );
    if (current && !teamChoices.some((t) => Number(t.id) === Number(current.team_id))) {
        teamChoices = [{
            id: current.team_id,
            team_name: current.team_name,
            team_code: current.team_code,
            team_type: current.team_type,
            academy_id: current.academy_id,
            branch_id: current.branch_id,
        }, ...teamChoices];
    }

    const isUserSource = formData.source === "user";
    const isExternalSource = formData.source === "external";
    const selectedTeam = teamChoices.find((team) => Number(team.id) === teamId);
    const isExternalTeam = isExternalPlayerAllowedTeamType(selectedTeam?.team_type);
    const selectedPlayerId = Number(isUserSource ? formData.user_id : formData.outside_player_id);
    const search = playerSearch.trim().toLowerCase();

    const allOutsidePlayers = [
        ...extraOutsidePlayers,
        ...outsidePlayers.filter((p) => !extraOutsidePlayers.some((e) => Number(e.id) === Number(p.id))),
    ];

    let playerChoices = (isUserSource ? users : allOutsidePlayers).filter(
        (p) =>
            !search ||
            Number(p.id) === selectedPlayerId ||
            `${p.label} ${p.email || ""}`.toLowerCase().includes(search)
    );
    // keep the saved player selectable even if the list API doesn't return them
    const savedId = isUserSource ? current?.user_id : current?.outside_player_id;
    if (savedId && !playerChoices.some((p) => Number(p.id) === Number(savedId))) {
        const label = isUserSource ? current.player_name : current.outside_player_name;
        playerChoices = [{ id: savedId, label: label || `#${savedId}` }, ...playerChoices];
    }

    const externalTeamPlayerChoices = [...externalTeamPlayers];
    if (
        isExternalSource &&
        current?.external_team_player_id &&
        !externalTeamPlayerChoices.some((player) => Number(player.id) === Number(current.external_team_player_id))
    ) {
        externalTeamPlayerChoices.unshift({
            id: current.external_team_player_id,
            player_name: current.external_team_player_name,
            mobile: current.external_team_player_mobile,
            jersey_number: current.external_team_player_jersey_number,
        });
    }

    const externalPlayerSearch = playerSearch.trim().toLowerCase();
    const filteredExternalTeamPlayers = externalTeamPlayerChoices.filter((player) =>
        !externalPlayerSearch ||
        `${player.player_name || ""} ${player.mobile || ""} ${player.email || ""} ${player.jersey_number || ""}`
            .toLowerCase()
            .includes(externalPlayerSearch)
    );

    useEffect(() => {
        if (!formData.team_id || !isExternalSource) {
            return;
        }

        const controller = new AbortController();
        const loadExternalPlayers = async () => {
            try {
                setExternalPlayersLoading(true);
                const params = new URLSearchParams({
                    team_id: String(formData.team_id),
                    status: "1",
                    limit: "200",
                });
                const [externalResponse, rosterResponse] = await Promise.all([
                    fetch(`/api/external-team-players?${params.toString()}`, { signal: controller.signal }),
                    fetch(`/api/team-players?team_id=${formData.team_id}`, { signal: controller.signal }),
                ]);
                const [externalResult, rosterResult] = await Promise.all([
                    externalResponse.json(),
                    rosterResponse.json(),
                ]);
                if (!externalResponse.ok || !externalResult.success) {
                    throw new Error(externalResult.message || "Unable to load external team players.");
                }
                if (!rosterResponse.ok || !rosterResult.success) {
                    throw new Error(rosterResult.message || "Unable to check this team's player roster.");
                }
                setExternalTeamPlayers(externalResult.data || []);
                setExistingTeamPlayers(rosterResult.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setExternalPlayersLoading(false);
            }
        };

        loadExternalPlayers();
        return () => controller.abort();
    }, [formData.team_id, isExternalSource]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateAll()) {
            return;
        }

        try {
            setLoading(true);
            setError("");
            const refs = isExternalSource
                ? (isEdit ? [String(formData.external_team_player_id)] : selectedExternalPlayerIds)
                : [String(isUserSource ? formData.user_id : formData.outside_player_id)];
            const added = [];
            const failed = [];

            for (const ref of refs) {
                const externalPlayer = isExternalSource
                    ? externalTeamPlayerChoices.find((player) => Number(player.id) === Number(ref))
                    : null;
                const payload = {
                    team_id: Number(formData.team_id),
                    user_id: isUserSource ? Number(ref) : null,
                    outside_player_id: !isUserSource && !isExternalSource ? Number(ref) : null,
                    external_team_player_id: isExternalSource ? Number(ref) : null,
                    jersey_no: isExternalSource
                        ? externalPlayer?.jersey_number || null
                        : formData.jersey_no.trim() || null,
                    player_role: formData.player_role,
                    joined_date: formData.joined_date || null,
                    left_date: formData.left_date || null,
                    status: formData.status,
                };

                try {
                    const res = await fetch(isEdit ? `/api/team-players/${id}` : "/api/team-players", {
                        method: isEdit ? "PUT" : "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) {
                        if (data.errors && isEdit) setFieldErrors(data.errors);
                        failed.push({ ref, message: data.message || "Unable to add player." });
                    } else {
                        added.push(ref);
                    }
                } catch (requestError) {
                    failed.push({ ref, message: requestError.message || "Unable to add player." });
                }
            }

            if (failed.length) {
                if (!isEdit && isExternalSource) {
                    const addedIds = new Set(added.map(String));
                    setExistingTeamPlayers((currentPlayers) => [
                        ...currentPlayers,
                        ...added.map((playerId) => ({
                            id: `added-${playerId}`,
                            external_team_player_id: Number(playerId),
                            status: 1,
                        })),
                    ]);
                    setSelectedExternalPlayerIds((currentIds) =>
                        currentIds.filter((playerId) => !addedIds.has(String(playerId)))
                    );
                }
                setError(isEdit
                    ? failed[0].message
                    : `${added.length} player${added.length === 1 ? "" : "s"} added; ${failed.length} failed. ${failed[0].message}`
                );
                return;
            }

            alert(isEdit
                ? "Team player updated successfully"
                : `${added.length} player${added.length === 1 ? "" : "s"} added to the team successfully`
            );

            router.push(returnTo);
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (!me.ready || fetching) {
        return <div className="text-center py-5">Loading...</div>;
    }

    if (blocked) {
        return <div className="alert alert-warning">Unable to determine your role / academy / branch. Please log in again.</div>;
    }

    if (forbidden) {
        return <div className="alert alert-danger">You do not have access to this team player.</div>;
    }

    const loadError = teamError || playerError;

    return (
        <>
        <div className="card shadow-sm">
            <div className="card-header">
                <h5 className="mb-0">{isEdit ? "Edit Team Player" : "Add Team Player"}</h5>
            </div>

            <div className="card-body">
                {(error || loadError) && <div className="alert alert-danger">{error || loadError}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="mb-3">
                        <label className="form-label">Team <RequiredLabel /></label>
                        <select
                            name="team_id"
                            id="team_id"
                            className={`form-select ${fieldErrors.team_id ? "is-invalid border-danger" : ""}`}
                            value={formData.team_id}
                            onChange={handleChange}
                            onBlur={(e) => handleBlur("team_id", e.target.value)}
                        >
                            <option value="">Choose Team</option>
                            {teamChoices.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.team_name}
                                    {t.team_code ? ` (${t.team_code})` : ""}
                                    {isSuper && t.academy_name ? ` — ${t.academy_name}` : ""}
                                    {t.branch_name ? ` / ${t.branch_name}` : ""}
                                </option>
                            ))}
                        </select>
                        <FormError error={fieldErrors.team_id} />
                        {isBranchAdmin && <div className="form-text">All teams in your academy, including external teams, are listed.</div>}
                    </div>

                    {/* Player source */}
                    <div className="mb-2">
                        <label className="form-label d-block">Player Type</label>
                        <div className="form-check form-check-inline">
                            <input
                                className="form-check-input"
                                type="radio"
                                id="src-user"
                                checked={isUserSource}
                                onChange={() => setSource("user")}
                            />
                            <label className="form-check-label" htmlFor="src-user">Academy player</label>
                        </div>
                        <div className="form-check form-check-inline">
                            <input
                                className="form-check-input"
                                type="radio"
                                id="src-outside"
                                checked={formData.source === "outside"}
                                onChange={() => setSource("outside")}
                            />
                            <label className="form-check-label" htmlFor="src-outside">Outside player</label>
                        </div>
                        {isExternalTeam && (
                            <div className="form-check form-check-inline">
                                <input
                                    className="form-check-input"
                                    type="radio"
                                    id="src-external"
                                    checked={isExternalSource}
                                    onChange={() => setSource("external")}
                                />
                                <label className="form-check-label" htmlFor="src-external">External Team Player</label>
                            </div>
                        )}
                    </div>

                    <div className="mb-3">
                        <label className="form-label">
                            {isExternalSource ? "External Team Player" : "Player"} <RequiredLabel />
                        </label>
                        <div className="row">
                            {!isExternalSource && (
                                <div className="col-md-4 mb-2 mb-md-0">
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Search player..."
                                    value={playerSearch}
                                    onChange={(e) => setPlayerSearch(e.target.value)}
                                />
                                </div>
                            )}
                            <div className={isExternalSource ? "col-12" : "col-md-8"}>
                                {isExternalSource ? (
                                    <div
                                        className={`border rounded-3 p-3 ${fieldErrors.player_id ? "border-danger" : ""}`}
                                        aria-label="External Team Player list"
                                    >
                                        {externalPlayersLoading ? (
                                            <div className="text-muted small">Loading external team players...</div>
                                        ) : filteredExternalTeamPlayers.length === 0 ? (
                                            <div className="text-muted small">
                                                No active external team players found for this team.
                                            </div>
                                        ) : isEdit ? (
                                            <select
                                                name="external_team_player_id"
                                                id="player_id"
                                                className={`form-select ${fieldErrors.player_id ? "is-invalid border-danger" : ""}`}
                                                value={formData.external_team_player_id}
                                                onChange={handleChange}
                                                onBlur={(e) => handleBlur("player_id", e.target.value)}
                                            >
                                                <option value="">Choose External Team Player</option>
                                                {filteredExternalTeamPlayers.map((player) => {
                                                    const alreadyAssigned = existingTeamPlayers.some((rosterPlayer) =>
                                                        Number(rosterPlayer.external_team_player_id) === Number(player.id) &&
                                                        Number(rosterPlayer.id) !== Number(id)
                                                    );
                                                    return (
                                                        <option key={player.id} value={player.id} disabled={alreadyAssigned}>
                                                            {player.player_name || `External Player #${player.id}`}
                                                            {player.jersey_number ? ` (#${player.jersey_number})` : ""}
                                                            {alreadyAssigned ? " — Already in this team" : ""}
                                                        </option>
                                                    );
                                                })}
                                            </select>
                                        ) : (
                                            <>
                                                <div className="d-flex flex-column gap-2" style={{ maxHeight: 250, overflowY: "auto" }}>
                                                    {filteredExternalTeamPlayers.map((player) => {
                                                        const alreadyAssigned = existingTeamPlayers.some((rosterPlayer) =>
                                                            Number(rosterPlayer.external_team_player_id) === Number(player.id) &&
                                                            Number(rosterPlayer.status) === 1
                                                        );
                                                        const playerId = String(player.id);
                                                        const checked = selectedExternalPlayerIds.includes(playerId);
                                                        return (
                                                            <label
                                                                key={player.id}
                                                                className={`d-flex align-items-center gap-2 border rounded-2 px-2 py-2 ${alreadyAssigned ? "bg-light text-muted" : ""}`}
                                                            >
                                                                <input
                                                                    className="form-check-input m-0"
                                                                    type="checkbox"
                                                                    checked={checked}
                                                                    disabled={alreadyAssigned || loading}
                                                                    onChange={() => {
                                                                        clearError("player_id");
                                                                        setSelectedExternalPlayerIds((currentIds) => checked
                                                                            ? currentIds.filter((value) => value !== playerId)
                                                                            : [...currentIds, playerId]
                                                                        );
                                                                    }}
                                                                />
                                                                <span className="flex-grow-1">
                                                                    <span className="d-block">{player.player_name || `External Player #${player.id}`}</span>
                                                                    <small className="text-muted">
                                                                        {player.jersey_number ? `Jersey #${player.jersey_number}` : ""}
                                                                        {player.mobile ? ` · ${player.mobile}` : ""}
                                                                    </small>
                                                                    {alreadyAssigned && (
                                                                        <small className="d-block text-danger">Already in this team</small>
                                                                    )}
                                                                </span>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                                                    <small className="text-muted">{selectedExternalPlayerIds.length} selected</small>
                                                    <button
                                                        type="button"
                                                        className="btn btn-link btn-sm p-0"
                                                        disabled={loading || externalPlayersLoading}
                                                        onClick={() => {
                                                            const eligibleIds = filteredExternalTeamPlayers
                                                                .filter((player) => !existingTeamPlayers.some((rosterPlayer) =>
                                                                    Number(rosterPlayer.external_team_player_id) === Number(player.id) &&
                                                                    Number(rosterPlayer.status) === 1
                                                                ))
                                                                .map((player) => String(player.id));
                                                            setSelectedExternalPlayerIds(eligibleIds);
                                                            clearError("player_id");
                                                        }}
                                                    >
                                                        Select all available
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                ) : (
                                <div className="d-flex flex-column flex-sm-row gap-2">
                                    <select
                                        name={isUserSource ? "user_id" : "outside_player_id"}
                                        id="player_id"
                                        className={`form-select flex-grow-1 ${fieldErrors.player_id ? "is-invalid border-danger" : ""}`}
                                        value={isUserSource ? formData.user_id : formData.outside_player_id}
                                        onChange={handleChange}
                                        onBlur={(e) => handleBlur("player_id", e.target.value)}
                                    >
                                        <option value="">{isUserSource ? "Choose Academy Player" : "Choose Outside Player"}</option>
                                        {playerChoices.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.label}
                                                {p.email ? ` — ${p.email}` : ""}
                                            </option>
                                        ))}
                                    </select>
                                    {formData.source === "outside" && (
                                        <button
                                            type="button"
                                            className="btn btn-outline-primary text-nowrap d-inline-flex align-items-center justify-content-center"
                                            onClick={() => setShowOutsidePlayerModal(true)}
                                        >
                                            <Plus size={16} className="me-1" /> Add New Outside Player
                                        </button>
                                    )}
                                </div>
                                )}
                                {isExternalSource && (
                                    <button
                                        type="button"
                                        className="btn btn-outline-primary btn-sm mt-2"
                                        onClick={() => setShowExternalPlayerModal(true)}
                                        disabled={!formData.team_id}
                                    >
                                        <Plus size={16} className="me-1" /> Add External Team Player
                                    </button>
                                )}
                                <FormError error={fieldErrors.player_id} />
                            </div>
                        </div>
                    </div>

                    <div className="row">
                        {!isExternalSource && <div className="col-md-4 mb-3">
                            <label className="form-label">Jersey No</label>
                            <input
                                type="text"
                                name="jersey_no"
                                className="form-control"
                                value={formData.jersey_no}
                                onChange={handleChange}
                                placeholder="e.g. 18"
                            />
                            <div className="form-text">Must be unique within the team.</div>
                        </div>}
                        {isExternalSource && (
                            <div className="col-md-4 mb-3">
                                <label className="form-label">Jersey No</label>
                                <div className="form-control-plaintext">
                                    Uses each external player&apos;s jersey number.
                                </div>
                            </div>
                        )}

                        <div className="col-md-4 mb-3">
                            <label className="form-label">Player Role</label>
                            <select name="player_role" className="form-select" value={formData.player_role} onChange={handleChange}>
                                {PLAYER_ROLES.map((r) => (
                                    <option key={r} value={r}>{r}</option>
                                ))}
                            </select>
                        </div>

                        <div className="col-md-4 mb-3">
                            <label className="form-label">Status</label>
                            <select name="status" className="form-select" value={formData.status} onChange={handleChange}>
                                <option value={1}>Active</option>
                                <option value={0}>Inactive</option>
                            </select>
                        </div>
                    </div>

                    <div className="row">
                        <div className="col-md-6 mb-3">
                            <label className="form-label">Joined Date</label>
                            <input
                                type="date"
                                name="joined_date"
                                className="form-control"
                                value={formData.joined_date}
                                onChange={handleChange}
                            />
                        </div>
                        <div className="col-md-6 mb-3">
                            <label className="form-label">Left Date</label>
                            <input
                                type="date"
                                name="left_date"
                                id="left_date"
                                className={`form-control ${fieldErrors.left_date ? "is-invalid border-danger" : ""}`}
                                value={formData.left_date}
                                min={formData.joined_date || undefined}
                                onChange={handleChange}
                                onBlur={(e) => handleBlur("left_date", e.target.value)}
                            />
                            <FormError error={fieldErrors.left_date} />
                        </div>
                    </div>

                    <div className="d-flex gap-2">
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? "Saving..." : isEdit ? "Update Player" : "Add Player"}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => router.push(returnTo)}>
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>

        {showOutsidePlayerModal && (
            <>
                <div
                    className="modal d-block"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="team-player-outside-title"
                    tabIndex="-1"
                    style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setShowOutsidePlayerModal(false);
                    }}
                >
                    <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl external-team-player-dialog">
                        <div className="modal-content shadow external-team-player-modal">
                            <div className="modal-header">
                                <h5 className="modal-title" id="team-player-outside-title">
                                    Add New Outside Player
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Close"
                                    onClick={() => setShowOutsidePlayerModal(false)}
                                />
                            </div>
                            <div className="modal-body external-team-player-modal-body">
                                <OutsidePlayerForm
                                    embedded
                                    onCancel={() => setShowOutsidePlayerModal(false)}
                                    onCreated={(player) => {
                                        const newOption = {
                                            id: player.id,
                                            label: player.player_name || `Outside Player #${player.id}`,
                                            email: player.email || "",
                                        };
                                        setExtraOutsidePlayers((prev) => [
                                            newOption,
                                            ...prev.filter((p) => Number(p.id) !== Number(player.id)),
                                        ]);
                                        setPlayerSearch("");
                                        setFormData((prev) => ({
                                            ...prev,
                                            source: "outside",
                                            outside_player_id: String(player.id),
                                            user_id: "",
                                            external_team_player_id: "",
                                        }));
                                        clearError("player_id");
                                        setShowOutsidePlayerModal(false);
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop show" onClick={() => setShowOutsidePlayerModal(false)} />
            </>
        )}
        {showExternalPlayerModal && (
            <>
                <div
                    className="modal d-block"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="team-player-external-title"
                    tabIndex="-1"
                    style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setShowExternalPlayerModal(false);
                    }}
                >
                    <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl">
                        <div className="modal-content shadow">
                            <div className="modal-header">
                                <h5 className="modal-title" id="team-player-external-title">
                                    Add External Team Player
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Close"
                                    onClick={() => setShowExternalPlayerModal(false)}
                                />
                            </div>
                            <div className="modal-body p-4">
                                <ExternalTeamPlayerForm
                                    embedded
                                    fixedTeamId={formData.team_id}
                                    fixedTeamName={selectedTeam?.team_name || ""}
                                    initialValues={{
                                        team_id: formData.team_id,
                                        academy_id: selectedTeam?.academy_id || "",
                                        branch_id: selectedTeam?.branch_id || "",
                                    }}
                                    onCancel={() => setShowExternalPlayerModal(false)}
                                    onCreated={(player) => {
                                        setExternalTeamPlayers((currentPlayers) => [
                                            player,
                                            ...currentPlayers.filter((currentPlayer) =>
                                                Number(currentPlayer.id) !== Number(player.id)
                                            ),
                                        ]);
                                        setFormData((current) => ({
                                            ...current,
                                            source: "external",
                                            user_id: "",
                                            outside_player_id: "",
                                            external_team_player_id: isEdit ? String(player.id) : "",
                                        }));
                                        clearError("player_id");
                                        if (!isEdit) {
                                            setSelectedExternalPlayerIds((currentIds) =>
                                                [...new Set([...currentIds, String(player.id)])]
                                            );
                                        }
                                        setPlayerSearch("");
                                        setShowExternalPlayerModal(false);
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop show" onClick={() => setShowExternalPlayerModal(false)} />
            </>
        )}
        </>
    );
}
