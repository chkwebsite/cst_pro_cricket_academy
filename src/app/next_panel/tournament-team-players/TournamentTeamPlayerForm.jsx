"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FormError, RequiredLabel } from "@/app/components/form";
import ExternalTeamPlayerForm from "../external-team-players/ExternalTeamPlayerForm";
import OutsidePlayerForm from "../outside-players/OutsidePlayerForm";
import useCurrentUser from "../teams/useCurrentUser";
import useTournamentOptions from "../tournament-teams/useTournamentOptions";
import { isExternalPlayerAllowedTeamType } from "@/app/components/lib/team-types";

const PLAYER_ROLES = ["Player", "Captain", "Vice Captain", "Wicket Keeper", "All Rounder", "Bowler", "Batter"];
const PAYMENT_STATUSES = ["Pending", "Partial", "Paid"];
const PAYMENT_MODES = ["Cash", "UPI", "Card", "Bank Transfer", "Cheque"];

const EMPTY_FORM = {
    tournament_id: "",
    tournament_team_id: "",
    team_id: "",
    player_source: "user",
    user_id: "",
    outside_player_id: "",
    external_team_player_id: "",
    jersey_no: "",
    player_role: "Player",
    player_fee: 0,
    paid_amount: 0,
    payment_mode: "Cash",
    transaction_no: "",
    payment_status: "Pending",
    status: 1,
};

export default function TournamentTeamPlayerForm({ id = null, returnTo = "/next_panel/tournament-team-players" }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const isEdit = Boolean(id);
    const me = useCurrentUser();
    const { tournaments, error: tournamentError } = useTournamentOptions(me);
    const initialTournamentTeamId = searchParams.get("tournament_team_id") || "";

    const [formData, setFormData] = useState({
        ...EMPTY_FORM,
        tournament_id: searchParams.get("tournament_id") || "",
        tournament_team_id: initialTournamentTeamId,
    });
    const [tournamentTeams, setTournamentTeams] = useState([]);
    const [enrolledTournamentPlayers, setEnrolledTournamentPlayers] = useState([]);
    const [enrolledPlayersLoading, setEnrolledPlayersLoading] = useState(false);
    const [registeredPlayers, setRegisteredPlayers] = useState([]);
    const [outsidePlayers, setOutsidePlayers] = useState([]);
    const [externalTeamPlayers, setExternalTeamPlayers] = useState([]);
    const [playerOptionsLoading, setPlayerOptionsLoading] = useState(false);
    const [selectedPlayerIds, setSelectedPlayerIds] = useState([]);
    const [showPlayerModal, setShowPlayerModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(false);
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
            case "tournament_id":
                return !value ? "Please choose a tournament." : "";
            case "tournament_team_id":
                return !value ? "Please choose a tournament team." : "";
            case "player_id":
                return !value ? "Please choose a player." : "";
            case "player_fee": {
                const num = Number(value);
                if (isNaN(num) || num < 0) {
                    return "Player tournament fee must be zero or greater.";
                }
                return "";
            }
            case "paid_amount": {
                const num = Number(value);
                const fee = Number(formData.player_fee) || 0;
                if (isNaN(num) || num < 0 || num > fee) {
                    return "Paid amount must be between zero and player tournament fee.";
                }
                return "";
            }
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
        const tourErr = validateField("tournament_id", formData.tournament_id);
        if (tourErr) errs.tournament_id = tourErr;

        const teamErr = validateField("tournament_team_id", formData.tournament_team_id);
        if (teamErr) errs.tournament_team_id = teamErr;

        if (isEdit) {
            const playerField = formData.player_source === "user"
                ? "user_id"
                : formData.player_source === "outside"
                ? "outside_player_id"
                : "external_team_player_id";
            const selPlayerId = formData[playerField];
            const playerErr = validateField("player_id", selPlayerId);
            if (playerErr) errs.player_id = playerErr;
        } else if (selectedPlayerIds.length === 0) {
            errs.player_id = "Select at least one player.";
        }

        const selectedReg = tournamentTeams.find((item) => Number(item.id) === Number(formData.tournament_team_id));
        const isExternalTeam = selectedReg?.team_type === "External" || formData.team_type === "External";
        const allowsExternalTeamPlayers = isExternalPlayerAllowedTeamType(selectedReg?.team_type || formData.team_type);
        if (formData.player_source === "external" && !allowsExternalTeamPlayers) {
            errs.player_id = "External team players can only be added to non-Academy tournament teams.";
        }

        if (!isExternalTeam) {
            const feeErr = validateField("player_fee", formData.player_fee);
            if (feeErr) errs.player_fee = feeErr;
            const paidErr = validateField("paid_amount", formData.paid_amount);
            if (paidErr) errs.paid_amount = paidErr;
        }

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

    // GET SINGLE TOURNAMENT TEAM PLAYER (edit mode)
    useEffect(() => {
        if (!id) return;

        const getPlayer = async () => {
            try {
                setFetching(true);
                setError("");
                const res = await fetch(`/api/tournament-team-players/${id}`);
                const result = await res.json();

                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Failed to fetch Tournament Team Player");
                }

                const d = result.data;
                setFormData({
                    tournament_id: d.tournament_id ?? "",
                    tournament_team_id: d.tournament_team_id ?? "",
                    team_id: d.team_id ?? "",
                    team_type: d.team_type || "",
                    player_source: d.user_id
                        ? "user"
                        : d.external_team_player_id
                        ? "external"
                        : "outside",
                    user_id: d.user_id ?? "",
                    outside_player_id: d.outside_player_id ?? "",
                    external_team_player_id: d.external_team_player_id ?? "",
                    jersey_no: d.jersey_no ?? "",
                    player_role: d.player_role || "Player",
                    player_fee: d.player_fee ?? 0,
                    paid_amount: d.paid_amount ?? 0,
                    payment_mode: "Cash",
                    transaction_no: "",
                    payment_status: d.payment_status || "Pending",
                    status: d.status ?? 1,
                });
            } catch (err) {
                setError(err.message);
            } finally {
                setFetching(false);
            }
        };
        getPlayer();
    }, [id]);

    useEffect(() => {
        if (!formData.tournament_id) {
            return;
        }

        const controller = new AbortController();
        const loadTournamentData = async () => {
            try {
                setEnrolledPlayersLoading(true);
                const [teamsRes, playersRes] = await Promise.all([
                    fetch(`/api/tournament-teams?tournament_id=${formData.tournament_id}`, {
                        signal: controller.signal,
                    }),
                    fetch(`/api/tournament-team-players?tournament_id=${formData.tournament_id}`, {
                        signal: controller.signal,
                    }),
                ]);

                const teamsJson = await teamsRes.json();
                if (!teamsRes.ok || !teamsJson.success) {
                    throw new Error(teamsJson.message || "Unable to load tournament teams");
                }
                const availableTeams = (teamsJson.data || []).filter(
                    (item) => !["Withdrawn", "Disqualified"].includes(item.status)
                );
                setTournamentTeams(availableTeams);
                const selectedTeam = availableTeams.find(
                    (item) => Number(item.id) === Number(initialTournamentTeamId)
                );
                if (selectedTeam) {
                    setFormData((prev) => ({
                        ...prev,
                        team_id: String(selectedTeam.team_id),
                        team_type: selectedTeam.team_type || "",
                        player_fee: selectedTeam.team_type === "External" ? 0 : prev.player_fee,
                        paid_amount: selectedTeam.team_type === "External" ? 0 : prev.paid_amount,
                    }));
                }

                const playersJson = await playersRes.json();
                if (!playersRes.ok || !playersJson.success) {
                    throw new Error(playersJson.message || "Unable to load enrolled tournament players");
                }
                setEnrolledTournamentPlayers(playersJson.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setEnrolledPlayersLoading(false);
            }
        };

        loadTournamentData();
        return () => controller.abort();
    }, [formData.tournament_id, initialTournamentTeamId]);

    useEffect(() => {
        if (!me.ready) return;
        const controller = new AbortController();

        const loadPlayers = async () => {
            try {
                setPlayerOptionsLoading(true);
                setError("");
                if (formData.player_source === "user") setRegisteredPlayers([]);
                if (formData.player_source === "outside") setOutsidePlayers([]);
                if (formData.player_source === "external") setExternalTeamPlayers([]);
                const scoped = me.role !== "super_admin";
                const endpoint = formData.player_source === "user"
                    ? formData.team_id
                        ? `/api/team-players?team_id=${formData.team_id}`
                        : ""
                    : formData.player_source === "outside"
                    ? `/api/outside-players${scoped && me.academyId ? `?academy_id=${me.academyId}` : ""}`
                    : formData.team_id && isExternalPlayerAllowedTeamType(formData.team_type)
                    ? `/api/external-team-players?${new URLSearchParams({
                        team_id: formData.team_id,
                        status: "1",
                        limit: "200",
                    }).toString()}`
                    : "";
                if (!endpoint) {
                    return;
                }
                const res = await fetch(endpoint, { signal: controller.signal });
                const result = await res.json();

                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Unable to load players");
                }

                let rows = result.data || [];
                if (formData.player_source === "user") {
                    rows = rows.filter((player) => player.user_id);
                }
                if (formData.player_source === "external") {
                    rows = rows.filter((player) =>
                        !player.tournament_id || Number(player.tournament_id) === Number(formData.tournament_id)
                    );
                }
                if (scoped && me.academyId) {
                    rows = rows.filter((p) => !p.academy_id || Number(p.academy_id) === Number(me.academyId));
                }

                if (formData.player_source === "user") {
                    setRegisteredPlayers(rows);
                } else if (formData.player_source === "outside") {
                    setOutsidePlayers(rows);
                } else {
                    setExternalTeamPlayers(rows);
                }
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setPlayerOptionsLoading(false);
            }
        };

        loadPlayers();
        return () => controller.abort();
    }, [formData.player_source, formData.team_id, formData.team_type, formData.tournament_id, me.ready, me.role, me.academyId]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        clearError(name);
        if (name === "user_id" || name === "outside_player_id" || name === "external_team_player_id") {
            clearError("player_id");
        }
        if (["tournament_id", "tournament_team_id", "player_source"].includes(name)) {
            setSelectedPlayerIds([]);
            clearError("player_id");
        }

        if (name === "player_source") {
            setFormData((prev) => ({
                ...prev,
                player_source: value,
                user_id: "",
                outside_player_id: "",
                external_team_player_id: "",
            }));
            clearError("player_id");
            return;
        }

        if (name === "tournament_id") {
            setTournamentTeams([]);
            setEnrolledTournamentPlayers([]);
            setEnrolledPlayersLoading(false);
            setFormData((prev) => ({
                ...prev,
                tournament_id: value,
                tournament_team_id: "",
                team_id: "",
                user_id: "",
                outside_player_id: "",
                external_team_player_id: "",
                team_type: "",
            }));
            clearError("tournament_team_id");
            clearError("player_id");
            return;
        }

        if ((name === "user_id" || name === "outside_player_id" || name === "external_team_player_id") && value) {
            const selectedId = Number(value);
            const playerSourceField = name;
            const enrolled = enrolledTournamentPlayers.find((ttp) => {
                if (isEdit && Number(ttp.id) === Number(id)) return false;
                return Number(ttp[playerSourceField]) === selectedId;
            });

            if (enrolled) {
                const teamName = enrolled.team_name || "another team";
                const msg = `Player is already enrolled in this tournament under team "${teamName}". A player cannot be enrolled twice in the same tournament.`;
                alert(msg);
                setError(msg);
                setFieldErrors((prev) => ({ ...prev, player_id: msg }));
                setFormData((prev) => ({
                    ...prev,
                    [name]: "",
                }));
                return;
            }
        }

        if (name === "tournament_team_id") {
            const registration = tournamentTeams.find((item) => Number(item.id) === Number(value));
            const isExt = registration?.team_type === "External";
            const allowsExtPlayers = isExternalPlayerAllowedTeamType(registration?.team_type);
            setFormData((prev) => ({
                ...prev,
                tournament_team_id: value,
                team_id: registration ? String(registration.team_id) : "",
                team_type: registration?.team_type || "",
                user_id: "",
                outside_player_id: "",
                external_team_player_id: "",
                player_source: allowsExtPlayers ? prev.player_source : prev.player_source === "external" ? "user" : prev.player_source,
                player_fee: isExt ? 0 : prev.player_fee,
                paid_amount: isExt ? 0 : prev.paid_amount,
            }));
            return;
        }

        setFormData((prev) => ({
            ...prev,
            [name]: name === "status" ? Number(value) : value,
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateAll()) {
            return;
        }

        const tournamentTeamId = Number(formData.tournament_team_id);
        const teamId = Number(formData.team_id);
        const tournamentId = Number(formData.tournament_id);

        const playerSourceField = formData.player_source === "user"
            ? "user_id"
            : formData.player_source === "outside"
            ? "outside_player_id"
            : "external_team_player_id";
        const refs = isEdit
            ? [String(formData[playerSourceField])]
            : [...new Set(selectedPlayerIds)];
        const duplicate = refs.find((ref) => enrolledTournamentPlayers.some((ttp) =>
            !(isEdit && Number(ttp.id) === Number(id)) &&
            Number(ttp[playerSourceField]) === Number(ref)
        ));
        if (duplicate) {
            const enrolled = enrolledTournamentPlayers.find((ttp) =>
                !(isEdit && Number(ttp.id) === Number(id)) &&
                Number(ttp[playerSourceField]) === Number(duplicate)
            );
            const teamName = enrolled?.team_name || "another team";
            const msg = `Player is already enrolled in this tournament under team "${teamName}".`;
            setError(msg);
            setFieldErrors((prev) => ({ ...prev, player_id: msg }));
            return;
        }

        const selectedReg = tournamentTeams.find((item) => Number(item.id) === tournamentTeamId);
        const isExternalTeam = selectedReg?.team_type === "External" || formData.team_type === "External";
        const fee = isExternalTeam ? 0 : Number(formData.player_fee);
        const paidAmount = isExternalTeam ? 0 : Number(formData.paid_amount);

        try {
            setLoading(true);
            setError("");
            const added = [];
            const failed = [];

            for (const ref of refs) {
                const playerRecord = playerOptions.find((player) =>
                    Number(formData.player_source === "user" ? player.user_id : player.id) === Number(ref)
                );
                const body = {
                    tournament_team_id: tournamentTeamId,
                    tournament_id: tournamentId,
                    team_id: teamId,
                    user_id: formData.player_source === "user" ? Number(ref) : null,
                    outside_player_id: formData.player_source === "outside" ? Number(ref) : null,
                    external_team_player_id: formData.player_source === "external" ? Number(ref) : null,
                    jersey_no: refs.length === 1
                        ? String(formData.jersey_no).trim() || playerRecord?.jersey_no || playerRecord?.jersey_number || null
                        : playerRecord?.jersey_no || playerRecord?.jersey_number || null,
                    player_role: formData.player_role,
                    player_fee: fee,
                    paid_amount: paidAmount,
                    payment_mode: formData.payment_mode,
                    transaction_no: String(formData.transaction_no).trim() || null,
                    created_by: me.id || null,
                    payment_status: isExternalTeam ? "Pending" : formData.payment_status,
                    status: formData.status,
                };

                try {
                    const res = await fetch(
                        isEdit ? `/api/tournament-team-players/${id}` : "/api/tournament-team-players",
                        {
                            method: isEdit ? "PUT" : "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(body),
                        }
                    );
                    const result = await res.json();
                    if (!res.ok || !result.success) {
                        if (result.errors && isEdit) setFieldErrors(result.errors);
                        failed.push({ ref, message: result.message || "Unable to save player." });
                    } else {
                        added.push({ ref });
                    }
                } catch (requestError) {
                    failed.push({ ref, message: requestError.message || "Unable to save player." });
                }
            }

            if (added.length && !isEdit) {
                setEnrolledTournamentPlayers((current) => [
                    ...current,
                    ...added.map(({ ref }) => ({
                        id: `new-${ref}`,
                        team_name: selectedReg?.team_name,
                        [playerSourceField]: Number(ref),
                    })),
                ]);
            }

            if (failed.length) {
                const addedIds = new Set(added.map(({ ref }) => String(ref)));
                setSelectedPlayerIds((current) => current.filter((ref) => !addedIds.has(String(ref))));
                setError(
                    `${added.length} player${added.length === 1 ? "" : "s"} added; ${failed.length} failed. ${failed[0].message}`
                );
                return;
            }

            alert(isEdit ? "Player updated successfully" : `${added.length} player${added.length === 1 ? "" : "s"} added successfully`);

            router.push(returnTo);
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (fetching) {
        return <div className="text-center py-5">Loading...</div>;
    }

    const isUser = formData.player_source === "user";
    const isOutsidePlayer = formData.player_source === "outside";
    const playerSourceField = isUser
        ? "user_id"
        : isOutsidePlayer
        ? "outside_player_id"
        : "external_team_player_id";
    const playerSourceLabel = isUser
        ? "Registered Player"
        : isOutsidePlayer
        ? "Outside Player"
        : "External Team Player";
    const playerOptions = isUser
        ? registeredPlayers
        : isOutsidePlayer
        ? outsidePlayers
        : externalTeamPlayers;
    const teamChoices = tournamentTeams.filter(
        (registration) => Number(registration.tournament_id) === Number(formData.tournament_id)
    );
    const selectedRegistration = tournamentTeams.find(
        (registration) => Number(registration.id) === Number(formData.tournament_team_id)
    );
    const selectedTournament = tournaments.find(
        (tournament) => Number(tournament.id) === Number(formData.tournament_id)
    );
    const isExternalTeam = selectedRegistration?.team_type === "External" || formData.team_type === "External";
    const allowsExternalTeamPlayers = isExternalPlayerAllowedTeamType(selectedRegistration?.team_type || formData.team_type);

    return (
        <>
        <div className="card shadow-sm">
            <div className="card-header">
                <h5 className="mb-0">{isEdit ? "Edit Tournament Player" : "Add Tournament Player"}</h5>
            </div>

            <div className="card-body">
                {error && <div className="alert alert-danger">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="row">
                        <div className="col-md-4 mb-3">
                            <label className="form-label">Tournament <RequiredLabel /></label>
                            <select
                                name="tournament_id"
                                id="tournament_id"
                                className={`form-select ${fieldErrors.tournament_id ? "is-invalid border-danger" : ""}`}
                                value={formData.tournament_id}
                                onChange={handleChange}
                                onBlur={(e) => handleBlur("tournament_id", e.target.value)}
                            >
                                <option value="">Choose Tournament</option>
                                {tournaments.map((tournament) => (
                                    <option key={tournament.id} value={tournament.id}>{tournament.tournament_name}</option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.tournament_id} />
                            {tournamentError && <div className="form-text text-danger">{tournamentError}</div>}
                        </div>

                        <div className="col-md-4 mb-3">
                            <label className="form-label">Tournament Team <RequiredLabel /></label>
                            <select
                                name="tournament_team_id"
                                id="tournament_team_id"
                                className={`form-select ${fieldErrors.tournament_team_id ? "is-invalid border-danger" : ""}`}
                                value={formData.tournament_team_id}
                                onChange={handleChange}
                                onBlur={(e) => handleBlur("tournament_team_id", e.target.value)}
                                disabled={!formData.tournament_id}
                            >
                                <option value="">Choose Team</option>
                                {teamChoices.map((registration) => (
                                    <option key={registration.id} value={registration.id}>
                                        {registration.team_name}{registration.team_code ? ` (${registration.team_code})` : ""}
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.tournament_team_id} />
                        </div>

                        <div className="col-md-4 mb-3">
                            <label className="form-label">Team ID</label>
                            <input type="text" className="form-control" value={formData.team_id} readOnly />
                            <div className="form-text">Filled from the selected tournament team.</div>
                        </div>
                    </div>

                    <div className="row">
                        <div className="col-md-4 mb-3">
                            <label className="form-label">Player Type</label>
                            <select
                                name="player_source"
                                className="form-select"
                                value={formData.player_source}
                                onChange={handleChange}
                            >
                                <option value="user">Registered user</option>
                                <option value="outside">Outside player</option>
                                <option value="external" disabled={!allowsExternalTeamPlayers}>External Team Player</option>
                            </select>
                        </div>

                        <div className="col-md-8 mb-3">
                            <label className="form-label">{playerSourceLabel} <RequiredLabel /></label>
                            {!isEdit ? (
                                <div
                                    className={`border rounded-3 p-3 ${fieldErrors.player_id ? "border-danger" : ""}`}
                                    id="player_id"
                                    tabIndex="-1"
                                    aria-label={`${playerSourceLabel} list`}
                                >
                                    {!formData.tournament_team_id ? (
                                        <div className="text-muted small">Choose a tournament team to load players.</div>
                                    ) : playerOptionsLoading ? (
                                        <div className="text-muted small">Loading players...</div>
                                    ) : playerOptions.length === 0 ? (
                                        <div className="text-muted small">
                                            No {isUser
                                                ? "registered players in this team's roster"
                                                : isOutsidePlayer
                                                ? "outside players"
                                                : "external team players"} found.
                                        </div>
                                    ) : (
                                        <div className="d-flex flex-column gap-2" style={{ maxHeight: 250, overflowY: "auto" }}>
                                            {playerOptions.map((player) => {
                                                const playerId = isUser ? player.user_id : player.id;
                                                const enrolled = enrolledTournamentPlayers.find((ttp) =>
                                                    (!isEdit || Number(ttp.id) !== Number(id)) &&
                                                    Number(ttp[playerSourceField]) === Number(playerId)
                                                );
                                                const checked = selectedPlayerIds.includes(String(playerId));
                                                const playerName = isUser
                                                    ? player.player_name || `User #${playerId}`
                                                    : player.player_name || `${playerSourceLabel} #${playerId}`;
                                                const secondary = isUser
                                                    ? player.player_email || player.player_phone || player.jersey_no
                                                    : isOutsidePlayer
                                                    ? player.phone || player.email
                                                    : player.mobile || player.jersey_number;

                                                return (
                                                    <label
                                                        key={`${formData.player_source}-${playerId}`}
                                                        className={`d-flex align-items-center gap-2 border rounded-2 px-2 py-2 ${enrolled ? "bg-light text-muted" : ""}`}
                                                    >
                                                        <input
                                                            className="form-check-input m-0"
                                                            type="checkbox"
                                                            checked={checked}
                                                            disabled={Boolean(enrolled) || loading || enrolledPlayersLoading}
                                                            onChange={() => {
                                                                clearError("player_id");
                                                                setSelectedPlayerIds((current) => checked
                                                                    ? current.filter((value) => value !== String(playerId))
                                                                    : [...current, String(playerId)]
                                                                );
                                                            }}
                                                        />
                                                        <span className="flex-grow-1">
                                                            <span className="d-block">{playerName}</span>
                                                            {secondary && <small className="text-muted">{secondary}</small>}
                                                            {enrolled && (
                                                                <small className="d-block text-danger">
                                                                    Already enrolled in {enrolled.team_name || "this tournament"}
                                                                </small>
                                                            )}
                                                        </span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    )}
                                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                                        <small className="text-muted">{selectedPlayerIds.length} selected</small>
                                        {playerOptions.length > 0 && (
                                            <button
                                                type="button"
                                                className="btn btn-link btn-sm p-0"
                                                disabled={loading || playerOptionsLoading || enrolledPlayersLoading}
                                                onClick={() => {
                                                    const eligible = playerOptions
                                                        .filter((player) => {
                                                            const playerId = isUser ? player.user_id : player.id;
                                                            return !enrolledTournamentPlayers.some((ttp) =>
                                                                Number(ttp[playerSourceField]) === Number(playerId)
                                                            );
                                                        })
                                                        .map((player) => String(isUser ? player.user_id : player.id));
                                                    setSelectedPlayerIds(eligible);
                                                    clearError("player_id");
                                                }}
                                            >
                                                Select all available
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <select
                                    name={playerSourceField}
                                    id="player_id"
                                    className={`form-select ${fieldErrors.player_id ? "is-invalid border-danger" : ""}`}
                                    value={formData[playerSourceField]}
                                    onChange={handleChange}
                                    onBlur={(e) => handleBlur("player_id", e.target.value)}
                                    disabled={playerOptionsLoading}
                                >
                                    <option value="">
                                        {playerOptionsLoading ? "Loading players..." : `Choose ${playerSourceLabel.toLowerCase()}`}
                                    </option>
                                    {playerOptions.map((player) => {
                                        const playerId = isUser ? player.user_id : player.id;
                                        const enrolled = enrolledTournamentPlayers.find(
                                            (ttp) => Number(ttp.id) !== Number(id) &&
                                                Number(ttp[playerSourceField]) === Number(playerId)
                                        );
                                        return (
                                            <option key={playerId} value={playerId} disabled={Boolean(enrolled)}>
                                                {isUser
                                                    ? player.player_name || `User #${playerId}`
                                                    : player.player_name || `${playerSourceLabel} #${playerId}`}
                                                {player.phone || player.player_phone || player.mobile
                                                    ? ` - ${player.phone || player.player_phone || player.mobile}`
                                                    : ""}
                                                {enrolled ? ` — [Already enrolled in ${enrolled.team_name || "another team"}]` : ""}
                                            </option>
                                        );
                                    })}
                                </select>
                            )}
                            <FormError error={fieldErrors.player_id} />
                            {!isEdit && !isUser && (
                                <button
                                    type="button"
                                    className="btn btn-outline-primary btn-sm mt-2"
                                    onClick={() => setShowPlayerModal(true)}
                                    disabled={!formData.tournament_team_id || (formData.player_source === "external" && !allowsExternalTeamPlayers)}
                                >
                                    {isOutsidePlayer ? "Add Outside Player" : "Add External Team Player"}
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="row">
                        <div className="col-md-4 mb-3">
                            <label className="form-label">Jersey No. {selectedPlayerIds.length > 1 ? "(single player only)" : ""}</label>
                            <input
                                type="text"
                                name="jersey_no"
                                className="form-control"
                                value={formData.jersey_no}
                                onChange={handleChange}
                                placeholder="e.g. 7"
                            />
                            <div className="form-text">Must be unique within the team. Roster jersey numbers are used for bulk additions.</div>
                        </div>

                        <div className="col-md-4 mb-3">
                            <label className="form-label">Player Role</label>
                            <select
                                name="player_role"
                                className="form-select"
                                value={formData.player_role}
                                onChange={handleChange}
                            >
                                {PLAYER_ROLES.map((r) => (
                                    <option key={r} value={r}>{r}</option>
                                ))}
                            </select>
                        </div>

                        {isExternalTeam ? (
                            <div className="col-md-6 mb-3">
                                <label className="form-label text-muted">Player Tournament Fee</label>
                                <div className="alert alert-info py-2 mb-0 small">
                                    <strong>External Team ({selectedRegistration?.team_name || "External"}):</strong> Individual player tournament fees are not applicable for external teams. Fees are managed at the team level.
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="col-md-3 mb-3">
                                    <label className="form-label">Player Tournament Fee (₹)</label>
                                    <input
                                        type="number"
                                        min=""
                                        step="0.01"
                                        name="player_fee"
                                        id="player_fee"
                                        className={`form-control ${fieldErrors.player_fee ? "is-invalid border-danger" : ""}`}
                                        value={formData.player_fee}
                                        onChange={handleChange}
                                        onBlur={(e) => handleBlur("player_fee", e.target.value)}
                                        placeholder="e.g. 1500"
                                    />
                                    <FormError error={fieldErrors.player_fee} />
                                    {!isEdit && selectedPlayerIds.length > 1 && (
                                        <div className="form-text">The fee and paid amount apply to each selected player.</div>
                                    )}
                                    {isEdit && (
                                        <div className="form-text">Cannot be less than the amount already paid.</div>
                                    )}
                                </div>

                                <div className="col-md-3 mb-3">
                                    <label className="form-label">Paid Amount (₹)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        max={formData.player_fee}
                                        step="0.01"
                                        name="paid_amount"
                                        id="paid_amount"
                                        className={`form-control ${fieldErrors.paid_amount ? "is-invalid border-danger" : ""}`}
                                        value={formData.paid_amount}
                                        onChange={handleChange}
                                        onBlur={(e) => handleBlur("paid_amount", e.target.value)}
                                    />
                                    <FormError error={fieldErrors.paid_amount} />
                                </div>
                                {Number(formData.paid_amount) > 0 && !isEdit && (
                                    <>
                                        <div className="col-md-3 mb-3">
                                            <label className="form-label">Payment Mode</label>
                                            <select name="payment_mode" className="form-select" value={formData.payment_mode} onChange={handleChange} required>
                                                {PAYMENT_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                                            </select>
                                        </div>
                                        <div className="col-md-3 mb-3">
                                            <label className="form-label">Transaction No.</label>
                                            <input type="text" name="transaction_no" className="form-control" value={formData.transaction_no} onChange={handleChange} />
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </div>

                    <div className="row">
                        {!isExternalTeam && (
                            <div className="col-md-6 mb-3">
                                <label className="form-label">Payment Status</label>
                                <select
                                    name="payment_status"
                                    className="form-select"
                                    value={formData.payment_status}
                                    onChange={handleChange}
                                >
                                    {PAYMENT_STATUSES.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className={isExternalTeam ? "col-md-12 mb-3" : "col-md-6 mb-3"}>
                            <label className="form-label">Status</label>
                            <select
                                name="status"
                                className="form-select"
                                value={formData.status}
                                onChange={handleChange}
                            >
                                <option value={1}>Active</option>
                                <option value={0}>Inactive</option>
                            </select>
                            {isEdit && (
                                <div className="form-text">Setting a player inactive cancels their fee record.</div>
                            )}
                        </div>
                    </div>

                    <div className="d-flex gap-2">
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? "Saving..." : isEdit ? "Update Player" : "Add Player"}
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => router.push(returnTo)}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
        {showPlayerModal && (
            <>
                <div className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="tournament-player-modal-title">
                    <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl${isOutsidePlayer ? "" : " external-team-player-dialog"}`}>
                        <div className={`modal-content${isOutsidePlayer ? "" : " external-team-player-modal"}`}>
                            <div className="modal-header">
                                <h5 className="modal-title" id="tournament-player-modal-title">
                                    {isOutsidePlayer ? "Add Outside Player" : "Add External Team Player"}
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Close"
                                    onClick={() => setShowPlayerModal(false)}
                                />
                            </div>
                            <div className={isOutsidePlayer ? "modal-body" : "modal-body external-team-player-modal-body"}>
                                {isOutsidePlayer ? (
                                    <OutsidePlayerForm
                                        embedded
                                        onCreated={(player) => {
                                            if (!player?.id) {
                                                setError("Outside player was created, but the response did not include its ID.");
                                                return;
                                            }
                                            setOutsidePlayers((current) => [
                                                player,
                                                ...current.filter((item) => Number(item.id) !== Number(player.id)),
                                            ]);
                                            const alreadyEnrolled = enrolledTournamentPlayers.some(
                                                (item) => Number(item.outside_player_id) === Number(player.id)
                                            );
                                            setSelectedPlayerIds((current) => alreadyEnrolled
                                                ? current
                                                : [...new Set([...current, String(player.id)])]
                                            );
                                            setShowPlayerModal(false);
                                        }}
                                        onCancel={() => setShowPlayerModal(false)}
                                    />
                                ) : (
                                    <ExternalTeamPlayerForm
                                        embedded
                                        fixedTeamId={formData.team_id}
                                        fixedTeamName={selectedRegistration?.team_name || ""}
                                        initialValues={{
                                            academy_id: selectedTournament?.academy_id || me.academyId || "",
                                            branch_id: selectedTournament?.branch_id || me.branchId || "",
                                            tournament_id: formData.tournament_id,
                                            team_id: formData.team_id,
                                        }}
                                        onCancel={() => setShowPlayerModal(false)}
                                        onCreated={(player) => {
                                            if (!player?.id) {
                                                setError("External team player was created, but the response did not include its ID.");
                                                return;
                                            }
                                            setExternalTeamPlayers((current) => [
                                                player,
                                                ...current.filter((item) => Number(item.id) !== Number(player.id)),
                                            ]);
                                            const alreadyEnrolled = enrolledTournamentPlayers.some(
                                                (item) => Number(item.external_team_player_id) === Number(player.id)
                                            );
                                            setSelectedPlayerIds((current) => alreadyEnrolled
                                                ? current
                                                : [...new Set([...current, String(player.id)])]
                                            );
                                            setShowPlayerModal(false);
                                        }}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop show" onClick={() => setShowPlayerModal(false)} />
            </>
        )}
        </>
    );
}
