"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FormError, RequiredLabel } from "@/app/components/form";
import OutsidePlayerForm from "../outside-players/OutsidePlayerForm";
import ExternalTeamPlayerForm from "../external-team-players/ExternalTeamPlayerForm";
import useCurrentUser from "../teams/useCurrentUser";
import { isExternalPlayerAllowedTeamType } from "@/app/components/lib/team-types";

const PLAYER_SOURCES = [
    { value: "user_id", label: "Registered user" },
    { value: "outside_player_id", label: "Outside player" },
    { value: "external_team_player_id", label: "External Team Player" },
];
const PAYMENT_MODES = ["Cash", "UPI", "Card", "Bank Transfer", "Cheque"];

const EMPTY_FORM = {
    match_id: "",
    team_id: "",
    player_source: "user_id",
    player_ref: "",
    jersey_no: "",
    player_fee: 0,
    paid_amount: 0,
    payment_status: "Not Generated",
    payment_mode: "Cash",
    transaction_no: "",
    selection: "playing_11", // playing_11 | substitute
    captain: false,
    vice_captain: false,
    wicket_keeper: false,
    status: "1",
};

const resolveDefaultPlayerFee = (match, teamId) => {
    if (!match || !teamId) return 0;
    const isA = Number(teamId) === Number(match.team_a_id);
    const isB = Number(teamId) === Number(match.team_b_id);
    const sideFee = isA ? Number(match.team_a_fee) : isB ? Number(match.team_b_fee) : 0;
    const matchFee = Number(match.match_fee);
    const tournFee = Number(match.tournament_player_fee);
    if (Number.isFinite(sideFee) && sideFee > 0) return sideFee;
    if (Number.isFinite(matchFee) && matchFee > 0) return matchFee;
    if (Number.isFinite(tournFee) && tournFee > 0) return tournFee;
    return 0;
};

export default function MatchPlayerForm({ id = null, returnTo = "/next_panel/match-players" }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const isEdit = Boolean(id);
    const me = useCurrentUser();

    const initialMatchId = searchParams.get("match_id") || "";
    const initialTeamId = searchParams.get("team_id") || "";

    const [formData, setFormData] = useState({
        ...EMPTY_FORM,
        match_id: initialMatchId,
        team_id: initialTeamId,
    });
    const [feeManuallyEdited, setFeeManuallyEdited] = useState(false);
    const [matches, setMatches] = useState([]);
    const [matchExistingPlayers, setMatchExistingPlayers] = useState([]);
    const [matchExistingPlayersLoading, setMatchExistingPlayersLoading] = useState(false);
    const [registeredPlayers, setRegisteredPlayers] = useState([]);
    const [registeredPlayersTeamId, setRegisteredPlayersTeamId] = useState("");
    const [registeredPlayersLoading, setRegisteredPlayersLoading] = useState(false);
    const [outsidePlayers, setOutsidePlayers] = useState([]);
    const [outsidePlayersLoading, setOutsidePlayersLoading] = useState(false);
    const [externalTeamPlayers, setExternalTeamPlayers] = useState([]);
    const [externalTeamPlayersLoading, setExternalTeamPlayersLoading] = useState(false);
    const [selectedPlayerIds, setSelectedPlayerIds] = useState([]);
    const [showOutsidePlayerModal, setShowOutsidePlayerModal] = useState(false);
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
            case "match_id":
                return !value ? "Please choose a match." : "";
            case "team_id":
                return !value ? "Please choose a team." : "";
            case "player_ref":
                return !value ? "Please choose a player." : "";
            case "player_fee": {
                const num = Number(value);
                if (isNaN(num) || num < 0) {
                    return "Player fee must be zero or greater.";
                }
                return "";
            }
            case "paid_amount": {
                const num = Number(value);
                const fee = Number(formData.player_fee) || 0;
                if (isNaN(num) || num < 0 || num > fee) {
                    return "Paid amount must be between zero and player fee.";
                }
                return "";
            }
            default:
                return "";
        }
    };

    const handleBlur = (e) => {
        const { name, value } = e.target;
        const err = validateField(name, value);
        if (err) {
            setFieldErrors((prev) => ({ ...prev, [name]: err }));
        }
    };

    const validateAll = () => {
        const errs = {};
        const mErr = validateField("match_id", formData.match_id);
        if (mErr) errs.match_id = mErr;

        const tErr = validateField("team_id", formData.team_id);
        if (tErr) errs.team_id = tErr;

        if (isEdit) {
            const pErr = validateField("player_ref", formData.player_ref);
            if (pErr) errs.player_ref = pErr;
        } else if (selectedPlayerIds.length === 0) {
            errs.player_ref = "Select at least one player.";
        }

        if (!isExternalTeam) {
            const fErr = validateField("player_fee", formData.player_fee);
            if (fErr) errs.player_fee = fErr;
            const pdErr = validateField("paid_amount", formData.paid_amount);
            if (pdErr) errs.paid_amount = pdErr;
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

    const selectedMatch = matches.find((m) => Number(m.id) === Number(formData.match_id));
    const isSelectedTeamA = selectedMatch && Number(formData.team_id) === Number(selectedMatch.team_a_id);
    const isSelectedTeamB = selectedMatch && Number(formData.team_id) === Number(selectedMatch.team_b_id);
    const selectedTeamType = isSelectedTeamA
        ? selectedMatch.team_a_type
        : isSelectedTeamB
        ? selectedMatch.team_b_type
        : "";
    const isExternalTeam = selectedTeamType === "External";
    const allowsExternalTeamPlayers = isExternalPlayerAllowedTeamType(selectedTeamType);

    const source = PLAYER_SOURCES.find((s) => s.value === formData.player_source) || {
        label: "Tournament team player (existing record)",
    };
    const isPlaying = formData.selection === "playing_11";
    const registeredPlayerOptions = registeredPlayersTeamId === String(formData.team_id)
        ? registeredPlayers.filter((player) => player.user_id)
        : [];
    const availablePlayers = formData.player_source === "user_id"
        ? registeredPlayerOptions
        : formData.player_source === "outside_player_id"
        ? outsidePlayers
        : formData.player_source === "external_team_player_id"
        ? externalTeamPlayers.filter((player) =>
            !player.match_id || Number(player.match_id) === Number(formData.match_id)
        )
        : [];

    useEffect(() => {
        if (!me.ready) return;
        const controller = new AbortController();
        (async () => {
            try {
                const scoped = me.role !== "super_admin";
                const url = scoped && me.academyId ? `/api/matches?academy_id=${me.academyId}` : "/api/matches";
                const res = await fetch(url, { signal: controller.signal });
                const result = await res.json();
                if (!res.ok || !result.success) throw new Error(result.message || "Unable to load matches");
                let rows = result.data || [];
                if (scoped && me.academyId) {
                    rows = rows.filter((m) => !m.academy_id || Number(m.academy_id) === Number(me.academyId));
                }
                setMatches(rows);
                if (!isEdit && initialMatchId && initialTeamId) {
                    const matched = rows.find((m) => Number(m.id) === Number(initialMatchId));
                    if (matched) {
                        const tType = Number(initialTeamId) === Number(matched.team_a_id)
                            ? matched.team_a_type
                            : Number(initialTeamId) === Number(matched.team_b_id)
                            ? matched.team_b_type
                            : "";
                        const autoFee = tType === "External" ? 0 : resolveDefaultPlayerFee(matched, initialTeamId);
                        if (autoFee > 0) {
                            setFormData((prev) => (Number(prev.player_fee) > 0 ? prev : { ...prev, player_fee: autoFee }));
                        }
                    }
                }
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            }
        })();
        return () => controller.abort();
    }, [me.ready, me.role, me.academyId, isEdit, initialMatchId, initialTeamId]);

    useEffect(() => {
        if (!formData.match_id) return;

        const controller = new AbortController();
        const loadExistingMatchPlayers = async () => {
            try {
                setMatchExistingPlayersLoading(true);
                const res = await fetch(`/api/match-players?match_id=${formData.match_id}`, {
                    signal: controller.signal,
                });
                const result = await res.json();
                if (res.ok && result.success) {
                    setMatchExistingPlayers(result.data || []);
                }
            } catch (err) {
                if (err.name !== "AbortError") {
                    console.error("Failed to load match players:", err);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setMatchExistingPlayersLoading(false);
                }
            }
        };

        loadExistingMatchPlayers();
        return () => controller.abort();
    }, [formData.match_id]);

    useEffect(() => {
        if (!formData.team_id || formData.player_source !== "user_id") return;

        const controller = new AbortController();
        const loadTeamPlayers = async () => {
            try {
                setRegisteredPlayersLoading(true);
                const params = new URLSearchParams({ team_id: formData.team_id });
                const res = await fetch(`/api/team-players?${params.toString()}`, { signal: controller.signal });
                const result = await res.json();
                if (!res.ok || !result.success) throw new Error(result.message || "Unable to load this team's registered players");

                const teamRows = Array.isArray(result.data) ? result.data.filter((p) => p.user_id) : [];
                let combinedRows = teamRows;

                // For External/non-Academy teams (or teams without roster rows), also show all academy registered players
                // so users not in this match are selectable and already-selected match users appear disabled in red.
                if (isExternalTeam || allowsExternalTeamPlayers || teamRows.length === 0) {
                    try {
                        const targetAcademyId = selectedMatch?.academy_id || (me.role !== "super_admin" ? me.academyId : "");
                        const admParams = new URLSearchParams({ status: "1" });
                        if (targetAcademyId) admParams.set("academy_id", String(targetAcademyId));
                        const admRes = await fetch(`/api/admission-players?${admParams.toString()}`, { signal: controller.signal });
                        const admJson = await admRes.json();
                        if (admRes.ok && admJson.success && Array.isArray(admJson.data)) {
                            const seenUserIds = new Set(teamRows.map((r) => Number(r.user_id)));
                            const academyUsers = admJson.data
                                .filter((p) => p.user_id && (!p.role_name || p.role_name.toLowerCase().includes("player")))
                                .filter((p) => !seenUserIds.has(Number(p.user_id)))
                                .map((p) => ({
                                    id: `adm-${p.user_id}`,
                                    user_id: p.user_id,
                                    player_name: p.name || [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email || `User #${p.user_id}`,
                                    player_email: p.email || "",
                                    player_phone: p.phone || p.mobile || "",
                                    jersey_no: p.jersey_no || "",
                                }));
                            combinedRows = [...teamRows, ...academyUsers];
                        }
                    } catch (admErr) {
                        if (admErr?.name === "AbortError") throw admErr;
                    }
                }

                setRegisteredPlayers(combinedRows);
                setRegisteredPlayersTeamId(String(formData.team_id));
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setRegisteredPlayersLoading(false);
            }
        };

        loadTeamPlayers();
        return () => controller.abort();
    }, [formData.team_id, formData.player_source, isExternalTeam, allowsExternalTeamPlayers, selectedMatch?.academy_id, me.role, me.academyId]);

    useEffect(() => {
        if (formData.player_source !== "outside_player_id") return;

        const controller = new AbortController();
        const loadOutsidePlayers = async () => {
            try {
                setOutsidePlayersLoading(true);
                const res = await fetch("/api/outside-players", { signal: controller.signal });
                const result = await res.json();
                if (!res.ok || !result.success) throw new Error(result.message || "Unable to load outside players");
                setOutsidePlayers(result.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setOutsidePlayersLoading(false);
            }
        };

        loadOutsidePlayers();
        return () => controller.abort();
    }, [formData.player_source]);

    useEffect(() => {
        if (!formData.team_id || formData.player_source !== "external_team_player_id") {
            return;
        }

        const controller = new AbortController();
        const loadExternalTeamPlayers = async () => {
            try {
                setExternalTeamPlayersLoading(true);
                const params = new URLSearchParams({
                    team_id: formData.team_id,
                    status: "1",
                    limit: "200",
                });
                const res = await fetch(`/api/external-team-players?${params.toString()}`, {
                    signal: controller.signal,
                });
                const result = await res.json();
                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Unable to load external team players.");
                }
                setExternalTeamPlayers(result.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setExternalTeamPlayersLoading(false);
            }
        };

        loadExternalTeamPlayers();
        return () => controller.abort();
    }, [formData.team_id, formData.player_source]);

    // Edit mode
    useEffect(() => {
        if (!id) return;
        (async () => {
            try {
                setFetching(true);
                setError("");
                const res = await fetch(`/api/match-players/${id}`);
                const result = await res.json();
                if (!res.ok || !result.success) throw new Error(result.message || "Failed to fetch match player");

                const d = result.data;
                const playerSource = d.user_id
                    ? "user_id"
                    : d.external_team_player_id
                    ? "external_team_player_id"
                    : d.outside_player_id
                    ? "outside_player_id"
                    : "tournament_team_player_id";

                setFormData({
                    match_id: d.match_id ?? "",
                    team_id: d.team_id ?? "",
                    player_source: playerSource,
                    player_ref: d[playerSource] ?? "",
                    jersey_no: d.jersey_no || "",
                    player_fee: d.player_fee ?? 0,
                    paid_amount: d.paid_amount ?? 0,
                    payment_status: d.payment_status || "Not Generated",
                    selection: d.substitute ? "substitute" : "playing_11",
                    captain: Boolean(d.captain),
                    vice_captain: Boolean(d.vice_captain),
                    wicket_keeper: Boolean(d.wicket_keeper),
                    status: String(d.status ?? 1),
                });
            } catch (err) {
                setError(err.message);
            } finally {
                setFetching(false);
            }
        })();
    }, [id]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        clearError(name);
        if (["match_id", "team_id", "player_source"].includes(name)) {
            setSelectedPlayerIds([]);
        }
        const registeredPlayer = name === "player_ref" && formData.player_source === "user_id"
            ? registeredPlayerOptions.find((player) => Number(player.user_id) === Number(value))
            : null;

        if (name === "player_fee") {
            setFeeManuallyEdited(true);
        }
        if (name === "match_id" || name === "team_id") {
            setFeeManuallyEdited(false);
        }
        if (name === "match_id") {
            setMatchExistingPlayers([]);
            setMatchExistingPlayersLoading(Boolean(value));
        }

        if (name === "player_ref" && value) {
            const selectedRef = Number(value);
            const isUserSource = formData.player_source === "user_id";
            const isOutsideSource = formData.player_source === "outside_player_id";
            const isExternalTeamSource = formData.player_source === "external_team_player_id";
            const isTournamentSource = formData.player_source === "tournament_team_player_id";

            const alreadyPlaying = matchExistingPlayers.find((mp) => {
                if (isEdit && Number(mp.id) === Number(id)) return false;
                if (isUserSource && Number(mp.user_id) === selectedRef) return true;
                if (isOutsideSource && Number(mp.outside_player_id) === selectedRef) return true;
                if (isExternalTeamSource && Number(mp.external_team_player_id) === selectedRef) return true;
                if (isTournamentSource && Number(mp.tournament_team_player_id) === selectedRef) return true;
                return false;
            });

            if (alreadyPlaying) {
                const teamName = alreadyPlaying.team_name || "another team";
                alert(`Player is already participating in this match under team "${teamName}".`);
                setError(`Player is already participating in this match under team "${teamName}".`);
                setFormData((prev) => ({
                    ...prev,
                    player_ref: "",
                    jersey_no: "",
                }));
                return;
            }
        }

        setFormData((prev) => {
            const next = { ...prev, [name]: type === "checkbox" ? checked : value };
            if (name === "player_fee") {
            setFeeManuallyEdited(true);
        }
        if (name === "match_id" || name === "team_id") {
            setFeeManuallyEdited(false);
        }
        if (name === "match_id") {
                next.team_id = "";
                next.player_ref = "";
                next.jersey_no = "";
                next.player_fee = 0;
                next.paid_amount = 0;
                if (formData.player_source === "external_team_player_id") {
                    next.player_source = "user_id";
                }
            }
            if (name === "team_id") {
                next.player_ref = "";
                next.jersey_no = "";

                const currentMatch = matches.find((m) => Number(m.id) === Number(formData.match_id));
                const isTeamA = currentMatch && Number(value) === Number(currentMatch.team_a_id);
                const isTeamB = currentMatch && Number(value) === Number(currentMatch.team_b_id);
                const teamType = isTeamA ? currentMatch.team_a_type : isTeamB ? currentMatch.team_b_type : "";

                if (teamType === "External") {
                    next.player_fee = 0;
                    next.paid_amount = 0;
                } else {
                    if (!isExternalPlayerAllowedTeamType(teamType) && formData.player_source === "external_team_player_id") {
                        next.player_source = "user_id";
                    }
                    if (value && currentMatch) {
                        const autoFee = resolveDefaultPlayerFee(currentMatch, value);
                        next.player_fee = autoFee > 0 ? autoFee : 0;
                    }
                }
            }
            if (name === "player_source") {
                next.player_ref = "";
                next.jersey_no = "";
            }
            if (name === "player_ref" && formData.player_source === "user_id") {
                next.jersey_no = registeredPlayer?.jersey_no || "";
            }
            // Captain / vice-captain / keeper are only valid for the playing eleven
            if (name === "selection" && value !== "playing_11") {
                next.captain = false;
                next.vice_captain = false;
                next.wicket_keeper = false;
            }
            // A player cannot be both captain and vice-captain
            if (name === "captain" && checked) next.vice_captain = false;
            if (name === "vice_captain" && checked) next.captain = false;
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateAll()) {
            return;
        }

        const matchId = Number(formData.match_id);
        const teamId = Number(formData.team_id);
        const refs = isEdit ? [String(formData.player_ref)] : [...new Set(selectedPlayerIds)];

        const playerFee = isExternalTeam ? 0 : Number(formData.player_fee);
        const paidAmount = isExternalTeam || isEdit ? 0 : Number(formData.paid_amount);

        const duplicate = refs.find((ref) => matchExistingPlayers.some((mp) =>
            !(isEdit && Number(mp.id) === Number(id)) &&
            Number(mp[formData.player_source]) === Number(ref)
        ));
        if (duplicate) {
            const alreadyPlaying = matchExistingPlayers.find((mp) =>
                !(isEdit && Number(mp.id) === Number(id)) &&
                Number(mp[formData.player_source]) === Number(duplicate)
            );
            const teamName = alreadyPlaying?.team_name || "another team";
            return setError(`Player is already participating in this match under team "${teamName}".`);
        }

        try {
            setLoading(true);
            setError("");
            const added = [];
            const failed = [];
            const selectedTeamName = Number(teamId) === Number(selectedMatch?.team_a_id)
                ? selectedMatch?.team_a_name
                : selectedMatch?.team_b_name;

            for (const ref of refs) {
                const playerRecord = availablePlayers.find((player) =>
                    Number(formData.player_source === "user_id" ? player.user_id : player.id) === Number(ref)
                );
                const singleSelection = refs.length === 1;
                const body = {
                    match_id: matchId,
                    team_id: teamId,
                    [formData.player_source]: Number(ref),
                    jersey_no: formData.jersey_no.trim() || playerRecord?.jersey_no || playerRecord?.jersey_number || null,
                    player_fee: playerFee,
                    ...(!isEdit && !isExternalTeam && feeManuallyEdited && playerFee === 0
                        ? { allow_zero_fee: true }
                        : {}),
                    ...(!isEdit ? {
                        paid_amount: paidAmount,
                        payment_mode: formData.payment_mode,
                        transaction_no: formData.transaction_no.trim() || null,
                        created_by: me.id,
                        academy_id: me.academyId,
                    } : {}),
                    playing_11: isPlaying,
                    substitute: !isPlaying,
                    captain: singleSelection && formData.captain,
                    vice_captain: singleSelection && formData.vice_captain,
                    wicket_keeper: singleSelection && formData.wicket_keeper,
                    status: Number(formData.status),
                };

                try {
                    const res = await fetch(isEdit ? `/api/match-players/${id}` : "/api/match-players", {
                        method: isEdit ? "PUT" : "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(body),
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) {
                        if (data.errors && isEdit) setFieldErrors(data.errors);
                        failed.push({ ref, message: data.message || "Unable to add player." });
                    } else {
                        added.push({ ref, playerRecord });
                    }
                } catch (requestError) {
                    failed.push({ ref, message: requestError.message || "Unable to add player." });
                }
            }

            if (added.length && !isEdit) {
                setMatchExistingPlayers((current) => [
                    ...current,
                    ...added.map(({ ref }) => ({
                        id: `new-${ref}`,
                        team_name: selectedTeamName,
                        [formData.player_source]: Number(ref),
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

            alert(isEdit ? "Match player updated successfully" : `${added.length} match player${added.length === 1 ? "" : "s"} added successfully`);
            router.push(returnTo);
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (fetching) return <div className="text-center py-5">Loading...</div>;

    return (
        <>
        <div className="card shadow-sm">
            <div className="card-header">
                <h5 className="mb-0">{isEdit ? "Edit Match Player" : "Add Match Player"}</h5>
            </div>

            <div className="card-body">
                {error && <div className="alert alert-danger">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="row">
                        <div className="col-md-6 mb-3">
                            <label className="form-label">Match <RequiredLabel /></label>
                            <select
                                name="match_id"
                                id="match_id"
                                className={`form-select ${fieldErrors.match_id ? "is-invalid border-danger" : ""}`}
                                value={formData.match_id}
                                onChange={handleChange}
                                onBlur={handleBlur}
                            >
                                <option value="">Choose Match</option>
                                {matches.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.match_no || `Match #${m.id}`} — {m.team_a_name} vs {m.team_b_name}
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.match_id} />
                        </div>

                        <div className="col-md-6 mb-3">
                            <label className="form-label">Team <RequiredLabel /></label>
                            <select
                                name="team_id"
                                id="team_id"
                                className={`form-select ${fieldErrors.team_id ? "is-invalid border-danger" : ""}`}
                                value={formData.team_id}
                                onChange={handleChange}
                                onBlur={handleBlur}
                                disabled={!selectedMatch}
                            >
                                <option value="">Choose Team</option>
                                {selectedMatch && (
                                    <>
                                        <option value={selectedMatch.team_a_id}>{selectedMatch.team_a_name}</option>
                                        <option value={selectedMatch.team_b_id}>{selectedMatch.team_b_name}</option>
                                    </>
                                )}
                            </select>
                            <FormError error={fieldErrors.team_id} />
                            <div className="form-text">Only the two teams playing this match.</div>
                        </div>
                    </div>

                    <div className="row">
                        {isExternalTeam ? (
                            <div className="col-12 mb-3">
                                <label className="form-label text-muted">Player Match Fee</label>
                                <div className="alert alert-info py-2 mb-0 small">
                                    <strong>External Team:</strong> Individual player match fees are not applicable for external teams. Fees are managed at the team level.
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="col-md-4 mb-3">
                                    <label className="form-label">Player Match Fee (₹)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        name="player_fee"
                                        className="form-control"
                                        value={formData.player_fee}
                                        onChange={handleChange}
                                        placeholder="e.g. 500"
                                    />
                                </div>
                                {isEdit && (
                                    <>
                                        <div className="col-md-4 mb-3">
                                            <label className="form-label">Paid Amount (₹)</label>
                                            <input type="text" className="form-control bg-light" value={formData.paid_amount} readOnly />
                                        </div>
                                        <div className="col-md-4 mb-3">
                                            <label className="form-label">Payment Status</label>
                                            <input type="text" className="form-control bg-light" value={formData.payment_status} readOnly />
                                        </div>
                                    </>
                                )}
                                {!isEdit && (
                                    <div className="col-md-4 mb-3">
                                        <label className="form-label">Paid Amount (₹)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            max={formData.player_fee}
                                            step="0.01"
                                            name="paid_amount"
                                            className="form-control"
                                            value={formData.paid_amount}
                                            onChange={handleChange}
                                        />
                                    </div>
                                )}
                                {!isEdit && Number(formData.paid_amount) > 0 && (
                                    <>
                                        <div className="col-md-4 mb-3">
                                            <label className="form-label">Payment Mode</label>
                                            <select name="payment_mode" className="form-select" value={formData.payment_mode} onChange={handleChange} required>
                                                {PAYMENT_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                                            </select>
                                        </div>
                                        <div className="col-md-4 mb-3">
                                            <label className="form-label">Transaction No.</label>
                                            <input type="text" name="transaction_no" className="form-control" value={formData.transaction_no} onChange={handleChange} />
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </div>

                    <div className="row">
                        <div className="col-md-4 mb-3">
                            <label className="form-label">Player Type</label>
                            {formData.player_source === "tournament_team_player_id" ? (
                                <input className="form-control" value={source.label} readOnly />
                            ) : (
                                <select name="player_source" className="form-select" value={formData.player_source} onChange={handleChange}>
                                    {PLAYER_SOURCES.map((s) => (
                                        <option
                                            key={s.value}
                                            value={s.value}
                                            disabled={s.value === "external_team_player_id" && !allowsExternalTeamPlayers}
                                        >
                                            {s.label}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                        <div className={`${isEdit || formData.player_source === "tournament_team_player_id" ? "col-md-4" : "col-md-8"} mb-3`}>
                            <label className="form-label">{source.label} <RequiredLabel /></label>
                            {!isEdit && formData.player_source !== "tournament_team_player_id" ? (
                                <div
                                    className={`border rounded-3 p-3 ${fieldErrors.player_ref ? "border-danger" : ""}`}
                                    aria-label={`${source.label} list`}
                                >
                                    {(!formData.team_id || (formData.player_source === "user_id" && registeredPlayersLoading) ||
                                        (formData.player_source === "outside_player_id" && outsidePlayersLoading) ||
                                        (formData.player_source === "external_team_player_id" && externalTeamPlayersLoading)) ? (
                                        <div className="text-muted small">
                                            {!formData.team_id
                                                ? "Choose a team to load players."
                                                : formData.player_source === "user_id"
                                                ? "Loading team players..."
                                                : formData.player_source === "outside_player_id"
                                                ? "Loading outside players..."
                                                : "Loading external team players..."}
                                        </div>
                                    ) : availablePlayers.length === 0 ? (
                                        <div className="text-muted small">
                                            No {source.label.toLowerCase()} found for the selected team.
                                        </div>
                                    ) : (
                                        <div className="d-flex flex-column gap-2" style={{ maxHeight: 250, overflowY: "auto" }}>
                                            {availablePlayers.map((player) => {
                                                const playerId = formData.player_source === "user_id"
                                                    ? player.user_id
                                                    : player.id;
                                                const alreadyPlaying = matchExistingPlayers.find((mp) =>
                                                    Number(mp.status ?? 1) === 1 &&
                                                    Number(mp[formData.player_source]) === Number(playerId)
                                                );
                                                const checked = selectedPlayerIds.includes(String(playerId));
                                                const playerLabel = player.player_name ||
                                                    [player.first_name, player.last_name].filter(Boolean).join(" ") ||
                                                    `Player #${playerId}`;
                                                const secondary = player.player_email || player.phone || player.mobile ||
                                                    player.jersey_no || player.jersey_number;
                                                return (
                                                    <label
                                                        key={player.id}
                                                        className={`d-flex align-items-center gap-2 border rounded-2 px-2 py-2 ${alreadyPlaying ? "bg-danger-subtle bg-opacity-25 border-danger-subtle text-muted" : ""}`}
                                                    >
                                                        <input
                                                            className="form-check-input m-0"
                                                            type="checkbox"
                                                            checked={checked}
                                                            disabled={Boolean(alreadyPlaying) || loading || matchExistingPlayersLoading}
                                                            onChange={() => {
                                                                clearError("player_ref");
                                                                setSelectedPlayerIds((current) => checked
                                                                    ? current.filter((value) => value !== String(playerId))
                                                                    : [...current, String(playerId)]
                                                                );
                                                            }}
                                                        />
                                                        <span className="flex-grow-1">
                                                            <span className="d-block">{playerLabel}</span>
                                                            {secondary && <small className="text-muted">{secondary}</small>}
                                                            {alreadyPlaying && (
                                                                <small className="d-block text-danger fw-semibold">
                                                                    Already selected in this match ({alreadyPlaying.team_name || "another team"})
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
                                        {availablePlayers.length > 0 && (
                                            <button
                                                type="button"
                                                className="btn btn-link btn-sm p-0"
                                                disabled={matchExistingPlayersLoading || loading}
                                                onClick={() => {
                                                    const eligible = availablePlayers
                                                        .filter((player) => !matchExistingPlayers.some((mp) =>
                                                            Number(mp[formData.player_source]) === Number(
                                                                formData.player_source === "user_id" ? player.user_id : player.id
                                                            )
                                                        ))
                                                        .map((player) => String(formData.player_source === "user_id" ? player.user_id : player.id));
                                                    setSelectedPlayerIds(eligible);
                                                    clearError("player_ref");
                                                }}
                                            >
                                                Select all available
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ) : formData.player_source === "tournament_team_player_id" ? (
                                <input
                                    type="number"
                                    min="1"
                                    name="player_ref"
                                    id="player_ref"
                                    className={`form-control ${fieldErrors.player_ref ? "is-invalid border-danger" : ""}`}
                                    value={formData.player_ref}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                />
                            ) : (
                                <select
                                    name="player_ref"
                                    id="player_ref"
                                    className={`form-select ${fieldErrors.player_ref ? "is-invalid border-danger" : ""}`}
                                    value={formData.player_ref}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                    disabled={!formData.team_id ||
                                        (formData.player_source === "user_id" && registeredPlayersLoading) ||
                                        (formData.player_source === "outside_player_id" && outsidePlayersLoading) ||
                                        (formData.player_source === "external_team_player_id" && externalTeamPlayersLoading)}
                                >
                                    <option value="">
                                        {!formData.team_id
                                            ? "Choose team first"
                                            : formData.player_source === "user_id"
                                                ? registeredPlayersLoading ? "Loading team players..." : "Choose registered user"
                                                : formData.player_source === "outside_player_id"
                                                ? outsidePlayersLoading ? "Loading outside players..." : "Choose outside player"
                                                : externalTeamPlayersLoading ? "Loading external team players..." : "Choose external team player"}
                                    </option>
                                    {formData.player_source === "user_id" ? (
                                        <>
                                            {isEdit && formData.player_ref && !registeredPlayerOptions.some((player) => Number(player.user_id) === Number(formData.player_ref)) && (
                                                <option value={formData.player_ref}>User #{formData.player_ref}</option>
                                            )}
                                            {registeredPlayerOptions.map((player) => {
                                                const alreadyPlaying = matchExistingPlayers.find((mp) => {
                                                    if (isEdit && Number(mp.id) === Number(id)) return false;
                                                    return Number(mp.user_id) === Number(player.user_id);
                                                });
                                                return (
                                                    <option
                                                        key={player.id}
                                                        value={player.user_id}
                                                        disabled={Boolean(alreadyPlaying)}
                                                    >
                                                        {player.player_name || `User #${player.user_id}`}{player.player_email ? ` (${player.player_email})` : ""}
                                                        {alreadyPlaying ? ` — [Already playing in this match (${alreadyPlaying.team_name || "Match Team"})]` : ""}
                                                    </option>
                                                );
                                            })}
                                        </>
                                    ) : formData.player_source === "external_team_player_id" ? (
                                        <>
                                            {isEdit && formData.player_ref && !externalTeamPlayers.some((player) => Number(player.id) === Number(formData.player_ref)) && (
                                                <option value={formData.player_ref}>External team player #{formData.player_ref}</option>
                                            )}
                                            {externalTeamPlayers.map((player) => {
                                                const alreadyPlaying = matchExistingPlayers.find((mp) => {
                                                    if (isEdit && Number(mp.id) === Number(id)) return false;
                                                    return Number(mp.external_team_player_id) === Number(player.id);
                                                });
                                                return (
                                                    <option key={player.id} value={player.id} disabled={Boolean(alreadyPlaying)}>
                                                        {player.player_name}{player.jersey_number ? ` (#${player.jersey_number})` : ""}
                                                        {alreadyPlaying ? ` — [Already playing in this match (${alreadyPlaying.team_name || "Match Team"})]` : ""}
                                                    </option>
                                                );
                                            })}
                                        </>
                                    ) : (
                                        <>
                                            {isEdit && formData.player_ref && !outsidePlayers.some((player) => Number(player.id) === Number(formData.player_ref)) && (
                                                <option value={formData.player_ref}>Outside player #{formData.player_ref}</option>
                                            )}
                                            {outsidePlayers.map((player) => {
                                                const alreadyPlaying = matchExistingPlayers.find((mp) => {
                                                    if (isEdit && Number(mp.id) === Number(id)) return false;
                                                    return Number(mp.outside_player_id) === Number(player.id);
                                                });
                                                return (
                                                    <option
                                                        key={player.id}
                                                        value={player.id}
                                                        disabled={Boolean(alreadyPlaying)}
                                                    >
                                                        {player.player_name}{player.phone ? ` (${player.phone})` : ""}
                                                        {alreadyPlaying ? ` — [Already playing in this match (${alreadyPlaying.team_name || "Match Team"})]` : ""}
                                                    </option>
                                                );
                                            })}
                                        </>
                                    )}
                                </select>
                            )}
                            <FormError error={fieldErrors.player_ref} />
                            {formData.player_source === "tournament_team_player_id" && (
                                <div className="form-text">Tournament team player ID.</div>
                            )}
                            {(formData.player_source === "outside_player_id" || formData.player_source === "external_team_player_id") && (
                                <button
                                    type="button"
                                    className="btn btn-outline-primary btn-sm mt-2"
                                    onClick={() => setShowOutsidePlayerModal(true)}
                                    disabled={!formData.team_id}
                                >
                                    {formData.player_source === "external_team_player_id"
                                        ? "Add External Team Player"
                                        : "Add Outside Player"}
                                </button>
                            )}
                        </div>
                        {(isEdit || selectedPlayerIds.length <= 1) && <div className="col-md-4 mb-3">
                            <label className="form-label">Jersey No.</label>
                            <input type="text" name="jersey_no" className="form-control" value={formData.jersey_no} onChange={handleChange} />
                        </div>}
                    </div>

                    <div className="row">
                        <div className="col-md-4 mb-3">
                            <label className="form-label">Selection</label>
                            <select name="selection" className="form-select" value={formData.selection} onChange={handleChange}>
                                <option value="playing_11">Playing 11</option>
                                <option value="substitute">Substitute</option>
                            </select>
                            <div className="form-text">A team can have at most 11 active players in the playing eleven.</div>
                        </div>
                        <div className="col-md-4 mb-3">
                            <label className="form-label">Status</label>
                            <select name="status" className="form-select" value={formData.status} onChange={handleChange}>
                                <option value="1">Active</option>
                                <option value="0">Inactive</option>
                            </select>
                        </div>
                    </div>

                    {(isEdit || selectedPlayerIds.length <= 1) ? <div className="mb-3">
                        <label className="form-label d-block">Roles</label>
                        {[
                            ["captain", "Captain"],
                            ["vice_captain", "Vice-captain"],
                            ["wicket_keeper", "Wicket-keeper"],
                        ].map(([name, label]) => (
                            <div className="form-check form-check-inline" key={name}>
                                <input
                                    className="form-check-input"
                                    type="checkbox"
                                    id={`role-${name}`}
                                    name={name}
                                    checked={formData[name]}
                                    onChange={handleChange}
                                    disabled={!isPlaying}
                                />
                                <label className="form-check-label" htmlFor={`role-${name}`}>{label}</label>
                            </div>
                        ))}
                        {!isPlaying && <div className="form-text">Roles are only available for the playing eleven.</div>}
                    </div> : (
                        <div className="form-text mb-3">
                            Assign Captain, Vice-captain, or Wicket-keeper per player from the Match Players grid after adding them.
                        </div>
                    )}

                    <div className="d-flex gap-2">
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading
                                ? "Saving..."
                                : isEdit
                                ? "Update Match Player"
                                : selectedPlayerIds.length
                                ? `Add ${selectedPlayerIds.length} Match Player${selectedPlayerIds.length === 1 ? "" : "s"}`
                                : "Add Match Players"}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => router.push(returnTo)}>
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
        {showOutsidePlayerModal && createPortal(
            <>
                <div className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="match-player-outside-title">
                    <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl${formData.player_source === "external_team_player_id" ? " external-team-player-dialog" : ""}`}>
                        <div className={`modal-content${formData.player_source === "external_team_player_id" ? " external-team-player-modal" : ""}`}>
                            <div className="modal-header">
                                <h5 className="modal-title" id="match-player-outside-title">
                                    {formData.player_source === "external_team_player_id" ? "Add External Team Player" : "Add Outside Player"}
                                </h5>
                                <button type="button" className="btn-close" aria-label="Close" onClick={() => setShowOutsidePlayerModal(false)} />
                            </div>
                            <div className={formData.player_source === "external_team_player_id" ? "modal-body external-team-player-modal-body" : "modal-body"}>
                                {formData.player_source === "external_team_player_id" ? (
                                    <ExternalTeamPlayerForm
                                        embedded
                                        fixedTeamId={formData.team_id}
                                        fixedTeamName={Number(formData.team_id) === Number(selectedMatch?.team_a_id)
                                            ? selectedMatch?.team_a_name
                                            : selectedMatch?.team_b_name}
                                        initialValues={{
                                            academy_id: selectedMatch?.academy_id || me.academyId || "",
                                            branch_id: selectedMatch?.branch_id || me.branchId || "",
                                            tournament_id: selectedMatch?.tournament_id || "",
                                            match_id: formData.match_id,
                                            team_id: formData.team_id,
                                        }}
                                        onCancel={() => setShowOutsidePlayerModal(false)}
                                        onCreated={(player) => {
                                            setExternalTeamPlayers((current) => [
                                                player,
                                                ...current.filter((item) => Number(item.id) !== Number(player.id)),
                                            ]);
                                            setSelectedPlayerIds((current) => [...new Set([...current, String(player.id)])]);
                                            setShowOutsidePlayerModal(false);
                                        }}
                                    />
                                ) : (
                                    <OutsidePlayerForm
                                        embedded
                                        onCancel={() => setShowOutsidePlayerModal(false)}
                                        onCreated={(player) => {
                                            setOutsidePlayers((current) => [
                                                { ...player, player_name: player.player_name, status: 1 },
                                                ...current.filter((item) => Number(item.id) !== Number(player.id)),
                                            ]);
                                            setFormData((prev) => ({ ...prev, player_ref: String(player.id) }));
                                            setSelectedPlayerIds((current) => [...new Set([...current, String(player.id)])]);
                                            setShowOutsidePlayerModal(false);
                                        }}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="modal-backdrop show" onClick={() => setShowOutsidePlayerModal(false)} />
            </>,
            document.body
        )}
        </>
    );
}
