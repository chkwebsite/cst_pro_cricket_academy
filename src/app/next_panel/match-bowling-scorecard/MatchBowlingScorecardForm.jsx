"use client";

import { ArrowLeft, Calendar, Check, Lock, RefreshCw, Save } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useUser } from "../components/UserContext";
import {
    MIN_MATCH_PLAYERS_PER_TEAM,
    calculateEconomy,
    evaluateMatchSquadReadiness,
    formatDate,
    getPlayerDisplayName,
    isMatchDateInFuture,
    isValidCricketOvers,
    oversToBalls,
} from "../components/cricketHelpers";
import { FormError, RequiredLabel } from "@/app/components/form";

const EMPTY_FORM = {
    match_id: "",
    innings_id: "",
    match_player_id: "",
    overs: 0,
    balls_bowled: 0,
    maidens: 0,
    runs_conceded: 0,
    wickets: 0,
    wides: 0,
    no_balls: 0,
};

export default function MatchBowlingScorecardForm({ id = null, returnTo = "/next_panel/match-bowling-scorecard" }) {
    const { user } = useUser();
    const userRole = String(user?.role || user?.user_type || user?.role_name || "").toLowerCase();
    const isSuperAdmin = Boolean(user?.isSuperAdmin || userRole === "super_admin" || userRole === "super admin");
    const isAcademyAdmin = Boolean(user?.isAcademyAdmin || userRole === "academy_admin" || userRole === "academy admin");
    const canEditCompletedInnings = isSuperAdmin || isAcademyAdmin;

    const router = useRouter();
    const searchParams = useSearchParams();
    const isEdit = Boolean(id);

    const [formData, setFormData] = useState({
        ...EMPTY_FORM,
        match_id: searchParams.get("match_id") || "",
        innings_id: searchParams.get("innings_id") || "",
    });

    const [matches, setMatches] = useState([]);
    const [inningsList, setInningsList] = useState([]);
    const [bowlingPlayers, setBowlingPlayers] = useState([]);
    const [allMatchPlayers, setAllMatchPlayers] = useState([]);
    const [matchPlayersLoaded, setMatchPlayersLoaded] = useState(false);
    const [existingBowling, setExistingBowling] = useState([]);

    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(isEdit);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [successMsg, setSuccessMsg] = useState("");

    const clearError = (fieldName) => {
        setFieldErrors((prev) => {
            if (!prev[fieldName]) return prev;
            const updated = { ...prev };
            delete updated[fieldName];
            return updated;
        });
    };

    // Fetch matches
    useEffect(() => {
        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch("/api/matches", { signal: controller.signal });
                const json = await res.json();
                if (res.ok && json.success) setMatches(json.data || []);
            } catch {
                /* ignore */
            }
        })();
        return () => controller.abort();
    }, []);

    // If Edit mode, fetch current record
    useEffect(() => {
        if (!isEdit) return;
        const controller = new AbortController();
        (async () => {
            setFetching(true);
            setError("");
            try {
                const res = await fetch(`/api/match-bowling-scorecard/${id}`, { signal: controller.signal });
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Failed to load bowling scorecard record");
                }
                const d = json.data;
                setFormData({
                    match_id: String(d.match_id || ""),
                    innings_id: String(d.innings_id || ""),
                    match_player_id: String(d.match_player_id || ""),
                    overs: Number(d.overs) || 0,
                    balls_bowled: Number(d.balls_bowled) || 0,
                    maidens: Number(d.maidens) || 0,
                    runs_conceded: Number(d.runs_conceded) || 0,
                    wickets: Number(d.wickets) || 0,
                    wides: Number(d.wides) || 0,
                    no_balls: Number(d.no_balls) || 0,
                });
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setFetching(false);
            }
        })();
        return () => controller.abort();
    }, [id, isEdit]);

    // Fetch innings for selected match
    useEffect(() => {
        if (!formData.match_id) {
            setInningsList([]);
            return;
        }

        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch(`/api/match-innings?match_id=${formData.match_id}`, {
                    signal: controller.signal,
                });
                const json = await res.json();
                if (res.ok && json.success) {
                    const list = json.data || [];
                    setInningsList(list);
                    if (!isEdit && list.length > 0 && !formData.innings_id) {
                        setFormData((prev) => ({ ...prev, innings_id: String(list[0].id) }));
                    }
                }
            } catch {
                /* ignore */
            }
        })();
        return () => controller.abort();
    }, [formData.match_id, isEdit]);

    // Fetch match players (full squad for min-9 validation + filtered bowling team players)
    useEffect(() => {
        if (!formData.match_id) {
            setBowlingPlayers([]);
            setAllMatchPlayers([]);
            setMatchPlayersLoaded(false);
            return;
        }

        const currentInnings = inningsList.find((i) => String(i.id) === String(formData.innings_id));
        setMatchPlayersLoaded(false);

        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch(`/api/match-players?match_id=${formData.match_id}`, {
                    signal: controller.signal,
                });
                const json = await res.json();
                if (res.ok && json.success) {
                    const all = json.data || [];
                    setAllMatchPlayers(all);
                    setMatchPlayersLoaded(true);
                    if (currentInnings?.bowling_team_id) {
                        const filtered = all.filter(
                            (p) => Number(p.team_id) === Number(currentInnings.bowling_team_id)
                        );
                        setBowlingPlayers(filtered.length > 0 ? filtered : all);
                    } else {
                        setBowlingPlayers(all);
                    }
                }
            } catch {
                /* ignore */
            }
        })();
        return () => controller.abort();
    }, [formData.match_id, formData.innings_id, inningsList]);

    // Fetch existing bowling entries for the selected innings to calculate overs mismatch
    useEffect(() => {
        if (!formData.innings_id) {
            setExistingBowling([]);
            return;
        }
        const controller = new AbortController();
        (async () => {
            try {
                const res = await fetch(`/api/match-bowling-scorecard?innings_id=${formData.innings_id}`, {
                    signal: controller.signal,
                });
                const json = await res.json();
                if (res.ok && json.success) {
                    setExistingBowling(json.data || []);
                }
            } catch {
                /* ignore */
            }
        })();
        return () => controller.abort();
    }, [formData.innings_id]);

    const handleMatchChange = (mId) => {
        setFormData((prev) => ({
            ...prev,
            match_id: mId,
            innings_id: "",
            match_player_id: "",
        }));
        clearError("match_id");
        clearError("innings_id");
        clearError("match_player_id");
    };

    const handleInningsChange = (iId) => {
        setFormData((prev) => ({
            ...prev,
            innings_id: iId,
            match_player_id: "",
        }));
        clearError("innings_id");
        clearError("match_player_id");
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        clearError(name);
        setFormData((prev) => {
            const updated = { ...prev, [name]: value };

            // When overs changes, automatically sync balls_bowled
            if (name === "overs") {
                if (isValidCricketOvers(value)) {
                    updated.balls_bowled = oversToBalls(value);
                }
            }

            return updated;
        });
    };

    const selectedMatch = matches.find((m) => String(m.id) === String(formData.match_id));
    const isFutureMatch = Boolean(selectedMatch?.match_date && isMatchDateInFuture(selectedMatch.match_date));
    const squadStatus = evaluateMatchSquadReadiness(
        selectedMatch,
        matchPlayersLoaded ? allMatchPlayers : null,
        MIN_MATCH_PLAYERS_PER_TEAM
    );
    const isSquadIncomplete = Boolean(selectedMatch && matchPlayersLoaded && !squadStatus.ready);
    const matchOvers = selectedMatch?.overs ? Number(selectedMatch.overs) : 20;
    const maxMatchBalls = matchOvers * 6;

    const currentInnings = inningsList.find((i) => String(i.id) === String(formData.innings_id));
    const isLockedForCurrentUser = currentInnings?.innings_status === "Completed" && !canEditCompletedInnings;
    const rawInningsOvers = Number(currentInnings?.total_overs) || 0;
    const inningsTotalBalls = currentInnings?.total_balls ? Number(currentInnings.total_balls) : oversToBalls(rawInningsOvers);

    const otherBowlersBalls = existingBowling
        .filter((b) => !isEdit || String(b.id) !== String(id))
        .reduce((sum, b) => sum + (Number(b.balls_bowled) || 0), 0);

    const enteredBalls = isValidCricketOvers(formData.overs) ? oversToBalls(formData.overs) : 0;
    const maxAllowedBalls = inningsTotalBalls > 0 ? Math.max(0, inningsTotalBalls - otherBowlersBalls) : maxMatchBalls;
    const maxAllowedOversFormatted = `${Math.floor(maxAllowedBalls / 6)}.${maxAllowedBalls % 6}`;

    const exceedsMatchLimit = enteredBalls > maxMatchBalls;
    const exceedsInningsLimit = inningsTotalBalls > 0 && (otherBowlersBalls + enteredBalls > inningsTotalBalls);
    const oversExceeded = exceedsMatchLimit || exceedsInningsLimit;

    // Extras & Wickets validations
    const inningsWides = Number(currentInnings?.wides) || 0;
    const inningsNoBalls = Number(currentInnings?.no_balls) || 0;
    const inningsWickets = Number(currentInnings?.total_wickets) || 0;
    const inningsExtras = Number(currentInnings?.extras) || 0;

    const otherWides = existingBowling
        .filter((b) => !isEdit || String(b.id) !== String(id))
        .reduce((sum, b) => sum + (Number(b.wides) || 0), 0);

    const otherNoBalls = existingBowling
        .filter((b) => !isEdit || String(b.id) !== String(id))
        .reduce((sum, b) => sum + (Number(b.no_balls) || 0), 0);

    const otherWickets = existingBowling
        .filter((b) => !isEdit || String(b.id) !== String(id))
        .reduce((sum, b) => sum + (Number(b.wickets) || 0), 0);

    const enteredWides = Number(formData.wides) || 0;
    const enteredNoBalls = Number(formData.no_balls) || 0;
    const enteredWickets = Number(formData.wickets) || 0;

    const maxAllowedWides = Math.max(0, inningsWides - otherWides);
    const maxAllowedNoBalls = Math.max(0, inningsNoBalls - otherNoBalls);
    const maxAllowedWickets = Math.max(0, inningsWickets - otherWickets);

    const widesExceeded = currentInnings && (otherWides + enteredWides > inningsWides);
    const noBallsExceeded = currentInnings && (otherNoBalls + enteredNoBalls > inningsNoBalls);
    const wicketsExceeded = currentInnings && (otherWickets + enteredWickets > inningsWickets);
    const extrasExceeded = inningsExtras > 0 && ((otherWides + enteredWides + otherNoBalls + enteredNoBalls) > inningsExtras);

    const hasValidationErrors = oversExceeded || widesExceeded || noBallsExceeded || wicketsExceeded || extrasExceeded;

    const economyPreview = calculateEconomy(formData.runs_conceded, formData.balls_bowled);

    const validateField = (name, value) => {
        let err = "";
        if (name === "match_id") {
            if (!value) err = "Please select a match.";
        } else if (name === "innings_id") {
            if (!value) err = "Please select an innings.";
        } else if (name === "match_player_id") {
            if (!value) err = "Please select a bowler.";
        } else if (name === "overs") {
            if (value === "" || value === null) {
                err = "Overs is required.";
            } else if (!isValidCricketOvers(value)) {
                err = "Invalid cricket overs format. Decimal part must be between .0 and .5 (e.g. 4.0, 3.4).";
            } else if (exceedsMatchLimit) {
                err = `Bowler's overs (${value}) cannot exceed the match limit of ${matchOvers} overs.`;
            } else if (exceedsInningsLimit) {
                err = `Overs exceeds remaining innings balls (~${maxAllowedOversFormatted} ov).`;
            }
        } else if (name === "wides") {
            if (widesExceeded) err = `Wides exceeds available limit (${maxAllowedWides}).`;
        } else if (name === "no_balls") {
            if (noBallsExceeded) err = `No-balls exceeds available limit (${maxAllowedNoBalls}).`;
        } else if (name === "wickets") {
            if (wicketsExceeded) err = `Wickets exceeds available limit (${maxAllowedWickets}).`;
        }
        return err;
    };

    const handleBlur = (e) => {
        const { name, value } = e.target;
        const err = validateField(name, value);
        if (err) {
            setFieldErrors((prev) => ({ ...prev, [name]: err }));
        }
    };

    const validateAll = () => {
        const errors = {};
        if (!formData.match_id) errors.match_id = "Please select a match.";
        if (!formData.innings_id) errors.innings_id = "Please select an innings.";
        if (!formData.match_player_id) errors.match_player_id = "Please select a bowler.";

        const oversErr = validateField("overs", formData.overs);
        if (oversErr) errors.overs = oversErr;

        if (widesExceeded) errors.wides = `Wides exceeds available limit (${maxAllowedWides}).`;
        if (noBallsExceeded) errors.no_balls = `No-balls exceeds available limit (${maxAllowedNoBalls}).`;
        if (wicketsExceeded) errors.wickets = `Wickets exceeds available limit (${maxAllowedWickets}).`;

        return errors;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setSuccessMsg("");

        if (isLockedForCurrentUser) {
            setError("This innings is completed. Only Super Admin and Academy Admin can add or edit player scores.");
            return;
        }

        if (isFutureMatch) {
            setError(`Bowling scores cannot be added or updated before the scheduled match date (${formatDate(selectedMatch?.match_date)}).`);
            return;
        }

        if (isSquadIncomplete) {
            setError(squadStatus.message);
            return;
        }

        const clientErrors = validateAll();
        if (Object.keys(clientErrors).length > 0) {
            setFieldErrors(clientErrors);
            const firstKey = Object.keys(clientErrors)[0];
            const el = document.querySelector(`[name="${firstKey}"], #${firstKey}`);
            if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                el.focus();
            }
            return;
        }

        const balls = oversToBalls(formData.overs);

        const payload = {
            match_id: Number(formData.match_id),
            innings_id: Number(formData.innings_id),
            match_player_id: Number(formData.match_player_id),
            overs: Number(formData.overs),
            balls_bowled: balls,
            maidens: Number(formData.maidens) || 0,
            runs_conceded: Number(formData.runs_conceded) || 0,
            wickets: Number(formData.wickets) || 0,
            wides: Number(formData.wides) || 0,
            no_balls: Number(formData.no_balls) || 0,
        };

        setLoading(true);
        try {
            const url = isEdit ? `/api/match-bowling-scorecard/${id}` : "/api/match-bowling-scorecard";
            const method = isEdit ? "PUT" : "POST";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const json = await res.json();

            if (!res.ok || !json.success) {
                if (json.errors) {
                    setFieldErrors(json.errors);
                    const firstKey = Object.keys(json.errors)[0];
                    const el = document.querySelector(`[name="${firstKey}"], #${firstKey}`);
                    if (el) {
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        el.focus();
                    }
                }
                throw new Error(json.message || "Failed to save bowling scorecard");
            }

            setSuccessMsg(isEdit ? "Bowling record updated successfully!" : "Bowling record created successfully!");
            setTimeout(() => {
                router.push(returnTo);
            }, 700);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (fetching) {
        return (
            <div className="text-center py-5">
                <RefreshCw className="spinner-border spinner-border-sm me-2" />
                Loading bowling record...
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} noValidate>
            {error && <div className="alert alert-danger">{error}</div>}
            {successMsg && <div className="alert alert-success">{successMsg}</div>}

            <div className="row g-3">
                {/* Upcoming Match Locked Alert */}
                {isFutureMatch && (
                    <div className="col-12">
                        <div className="alert alert-warning border border-warning-subtle d-flex align-items-center gap-2 mb-0 shadow-sm">
                            <Calendar size={18} className="text-warning flex-shrink-0" />
                            <span>
                                <strong>Upcoming Match ({formatDate(selectedMatch?.match_date)}):</strong> Bowling scores cannot be added or updated before the scheduled match date.
                            </span>
                        </div>
                    </div>
                )}

                {/* Minimum Squad Size Per Team Gate */}
                {isSquadIncomplete && (
                    <div className="col-12">
                        <div className="alert alert-danger border border-danger-subtle d-flex flex-wrap align-items-center justify-content-between gap-2 mb-0 shadow-sm">
                            <div className="d-flex align-items-start gap-2">
                                <Lock size={18} className="text-danger flex-shrink-0 mt-1" />
                                <span>
                                    <strong>Squad Minimum Not Met ({squadStatus.teamAName}: {squadStatus.teamACount}/{MIN_MATCH_PLAYERS_PER_TEAM}, {squadStatus.teamBName}: {squadStatus.teamBCount}/{MIN_MATCH_PLAYERS_PER_TEAM}):</strong> {squadStatus.message}
                                </span>
                            </div>
                            {formData.match_id && (
                                <Link href={`/next_panel/match-players/new?match_id=${formData.match_id}`} className="btn btn-sm btn-danger">
                                    Add Match Players
                                </Link>
                            )}
                        </div>
                    </div>
                )}

                {/* Innings Completed Locked Alert */}
                {isLockedForCurrentUser && (
                    <div className="col-12">
                        <div className="alert alert-warning border border-warning-subtle d-flex align-items-center gap-2 mb-0">
                            <Lock size={18} className="text-warning flex-shrink-0" />
                            <span>This innings is completed and locked. Only Super Admin and Academy Admin have permission to add or edit player scores.</span>
                        </div>
                    </div>
                )}

                {/* Match Selection */}
                <div className="col-md-6">
                    <label className="form-label fw-semibold">
                        Match <RequiredLabel />
                    </label>
                    <select
                        name="match_id"
                        id="match_id"
                        className={`form-select ${fieldErrors.match_id ? "is-invalid border-danger" : ""}`}
                        value={formData.match_id}
                        onChange={(e) => handleMatchChange(e.target.value)}
                        onBlur={handleBlur}
                        disabled={isEdit}
                    >
                        <option value="">Select a match...</option>
                        {matches.map((m) => (
                            <option key={m.id} value={m.id}>
                                {m.match_no ? `Match ${m.match_no}` : `Match #${m.id}`}: {m.team_a_name} vs {m.team_b_name}
                            </option>
                        ))}
                    </select>
                    <FormError error={fieldErrors.match_id} />
                </div>

                {/* Innings Selection */}
                <div className="col-md-6">
                    <label className="form-label fw-semibold">
                        Innings <RequiredLabel />
                    </label>
                    <select
                        name="innings_id"
                        id="innings_id"
                        className={`form-select ${fieldErrors.innings_id ? "is-invalid border-danger" : ""}`}
                        value={formData.innings_id}
                        onChange={(e) => handleInningsChange(e.target.value)}
                        onBlur={handleBlur}
                        disabled={isEdit || !formData.match_id}
                    >
                        <option value="">Select an innings...</option>
                        {inningsList.map((i) => (
                            <option key={i.id} value={i.id}>
                                Innings {i.innings_no}: {i.bowling_team_name} (Bowling)
                            </option>
                        ))}
                    </select>
                    <FormError error={fieldErrors.innings_id} />
                </div>

                {/* Bowler Selection */}
                <div className="col-md-12">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                        <label className="form-label fw-semibold mb-0">
                            Bowler (Bowling Team) <RequiredLabel />
                        </label>
                        {formData.innings_id && (
                            <Link
                                href={`/next_panel/match-players/new?match_id=${formData.match_id}&team_id=${currentInnings?.bowling_team_id}&returnTo=${encodeURIComponent(`/next_panel/match-bowling-scorecard/new?match_id=${formData.match_id}&innings_id=${formData.innings_id}`)}`}
                                className="small text-primary text-decoration-none fw-semibold"
                            >
                                + Add Player to Squad
                            </Link>
                        )}
                    </div>
                    <select
                        name="match_player_id"
                        id="match_player_id"
                        className={`form-select ${fieldErrors.match_player_id ? "is-invalid border-danger" : ""}`}
                        value={formData.match_player_id}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        disabled={isEdit || !formData.innings_id}
                    >
                        <option value="">
                            {bowlingPlayers.length === 0 && formData.innings_id
                                ? `No squad players found for ${currentInnings?.bowling_team_name || "bowling team"}`
                                : "Select a bowler..."}
                        </option>
                        {bowlingPlayers.map((p) => (
                            <option key={p.id} value={p.id}>
                                {getPlayerDisplayName(p)} {p.jersey_no ? `(#${p.jersey_no})` : ""} - {p.team_name}
                            </option>
                        ))}
                    </select>
                    <FormError error={fieldErrors.match_player_id} />
                    {formData.innings_id && bowlingPlayers.length === 0 && (
                        <div className="alert alert-warning py-2 px-3 mt-2 small d-flex flex-wrap align-items-center justify-content-between gap-2 rounded-3">
                            <span>
                                No players found in match squad for <strong>{currentInnings?.bowling_team_name}</strong>.
                            </span>
                            <Link
                                href={`/next_panel/match-players/new?match_id=${formData.match_id}&team_id=${currentInnings?.bowling_team_id}&returnTo=${encodeURIComponent(`/next_panel/match-bowling-scorecard/new?match_id=${formData.match_id}&innings_id=${formData.innings_id}`)}`}
                                className="btn btn-sm btn-primary text-white py-1 px-2"
                            >
                                + Add Player to Squad
                            </Link>
                        </div>
                    )}
                </div>

                {/* Innings Overs, Extras & Wickets Tracker */}
                {(inningsTotalBalls > 0 || selectedMatch) && (
                    <div className="col-12">
                        <div className={`p-3 rounded-3 border ${hasValidationErrors ? "bg-danger-subtle border-danger" : "bg-light border"}`}>
                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                                <div>
                                    <span className="fw-semibold text-dark me-2">Match Limit:</span>
                                    <span className="badge bg-primary fs-6 me-3">{matchOvers} ov ({maxMatchBalls} balls)</span>
                                    {inningsTotalBalls > 0 && (
                                        <>
                                            <span className="fw-semibold text-dark me-2">Innings Total:</span>
                                            <span className="badge bg-info fs-6">{currentInnings?.total_overs} ov ({inningsTotalBalls} balls)</span>
                                        </>
                                    )}
                                </div>
                                <div className="d-flex flex-wrap gap-3 text-muted small">
                                    <span>Other Bowlers: <strong className="text-dark">{otherBowlersBalls} balls</strong></span>
                                    <span>Max Overs: <strong className={oversExceeded ? "text-danger fw-bold" : "text-success fw-bold"}>~{maxAllowedOversFormatted} ov</strong></span>
                                    <span>Wides Left: <strong className={widesExceeded ? "text-danger fw-bold" : "text-dark"}>{maxAllowedWides} / {inningsWides}</strong></span>
                                    <span>NB Left: <strong className={noBallsExceeded ? "text-danger fw-bold" : "text-dark"}>{maxAllowedNoBalls} / {inningsNoBalls}</strong></span>
                                    <span>Wickets Left: <strong className={wicketsExceeded ? "text-danger fw-bold" : "text-dark"}>{maxAllowedWickets} / {inningsWickets}</strong></span>
                                </div>
                            </div>
                            {oversExceeded && (
                                <div className="text-danger small mt-1 fw-semibold">
                                    ⚠️ Overs Mismatch! {exceedsMatchLimit ? `Entered overs exceeds match limit of ${matchOvers} overs.` : `Entered overs exceeds remaining balls (${maxAllowedBalls}) in this innings.`}
                                </div>
                            )}
                            {widesExceeded && (
                                <div className="text-danger small mt-1 fw-semibold">
                                    ⚠️ Wides Mismatch! Innings total wides is {inningsWides}. Other bowlers bowled {otherWides} wides. Max allowed for this bowler is {maxAllowedWides}.
                                </div>
                            )}
                            {noBallsExceeded && (
                                <div className="text-danger small mt-1 fw-semibold">
                                    ⚠️ No-balls Mismatch! Innings total no-balls is {inningsNoBalls}. Other bowlers bowled {otherNoBalls} no-balls. Max allowed for this bowler is {maxAllowedNoBalls}.
                                </div>
                            )}
                            {wicketsExceeded && (
                                <div className="text-danger small mt-1 fw-semibold">
                                    ⚠️ Wickets Mismatch! Innings total wickets is {inningsWickets}. Other bowlers took {otherWickets} wickets. Max allowed for this bowler is {maxAllowedWickets}.
                                </div>
                            )}
                            {extrasExceeded && !widesExceeded && !noBallsExceeded && (
                                <div className="text-danger small mt-1 fw-semibold">
                                    ⚠️ Extras Mismatch! Bowler extras ({otherWides + enteredWides + otherNoBalls + enteredNoBalls}) cannot exceed innings total extras ({inningsExtras}).
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Bowling Figures Card */}
                <div className="col-12">
                    <div className="card border-0 bg-light-subtle shadow-sm rounded-4 p-3">
                        <div className="d-flex justify-content-between align-items-center mb-3">
                            <h6 className="mb-0 fw-semibold">Bowling Figures</h6>
                            <span className="badge bg-primary-subtle text-primary border fs-6">
                                Economy: {economyPreview}
                            </span>
                        </div>
                        <div className="row g-3">
                            <div className="col-md-3 col-6">
                                <label className="form-label small text-muted">
                                    Overs <RequiredLabel /> (e.g. 4.0, 3.2)
                                </label>
                                <input
                                    type="number"
                                    step="0.1"
                                    name="overs"
                                    id="overs"
                                    className={`form-control ${fieldErrors.overs || oversExceeded ? "is-invalid border-danger" : ""}`}
                                    min="0"
                                    value={formData.overs}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                />
                                <FormError error={fieldErrors.overs} />
                                <small className="text-muted d-block mt-1">
                                    Balls bowled: {formData.balls_bowled}
                                </small>
                                {oversExceeded && !fieldErrors.overs && (
                                    <div className="invalid-feedback d-block">
                                        Max allowed: ~{maxAllowedOversFormatted} ov ({maxAllowedBalls} balls)
                                    </div>
                                )}
                            </div>

                            <div className="col-md-3 col-6">
                                <label className="form-label small text-muted">Maidens (M)</label>
                                <input
                                    type="number"
                                    name="maidens"
                                    id="maidens"
                                    className="form-control"
                                    min="0"
                                    value={formData.maidens}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="col-md-3 col-6">
                                <label className="form-label small text-muted">Runs Conceded (R)</label>
                                <input
                                    type="number"
                                    name="runs_conceded"
                                    id="runs_conceded"
                                    className="form-control"
                                    min="0"
                                    value={formData.runs_conceded}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className="col-md-3 col-6">
                                <label className="form-label small text-muted d-flex justify-content-between">
                                    <span>Wickets (W)</span>
                                    {currentInnings && (
                                        <span className="text-muted">Max: {maxAllowedWickets}</span>
                                    )}
                                </label>
                                <input
                                    type="number"
                                    name="wickets"
                                    id="wickets"
                                    className={`form-control fw-bold text-danger ${fieldErrors.wickets || wicketsExceeded ? "is-invalid border-danger" : ""}`}
                                    min="0"
                                    value={formData.wickets}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                />
                                <FormError error={fieldErrors.wickets} />
                                {wicketsExceeded && !fieldErrors.wickets && (
                                    <div className="invalid-feedback d-block">
                                        Max {maxAllowedWickets} (Innings: {inningsWickets})
                                    </div>
                                )}
                            </div>

                            <div className="col-md-6 col-6">
                                <label className="form-label small text-muted d-flex justify-content-between">
                                    <span>Wides (WD)</span>
                                    {currentInnings && (
                                        <span className="text-muted">Max: {maxAllowedWides}</span>
                                    )}
                                </label>
                                <input
                                    type="number"
                                    name="wides"
                                    id="wides"
                                    className={`form-control ${fieldErrors.wides || widesExceeded ? "is-invalid border-danger" : ""}`}
                                    min="0"
                                    value={formData.wides}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                />
                                <FormError error={fieldErrors.wides} />
                                {widesExceeded && !fieldErrors.wides && (
                                    <div className="invalid-feedback d-block">
                                        Max {maxAllowedWides} (Innings: {inningsWides})
                                    </div>
                                )}
                            </div>

                            <div className="col-md-6 col-6">
                                <label className="form-label small text-muted d-flex justify-content-between">
                                    <span>No Balls (NB)</span>
                                    {currentInnings && (
                                        <span className="text-muted">Max: {maxAllowedNoBalls}</span>
                                    )}
                                </label>
                                <input
                                    type="number"
                                    name="no_balls"
                                    id="no_balls"
                                    className={`form-control ${fieldErrors.no_balls || noBallsExceeded ? "is-invalid border-danger" : ""}`}
                                    min="0"
                                    value={formData.no_balls}
                                    onChange={handleChange}
                                    onBlur={handleBlur}
                                />
                                <FormError error={fieldErrors.no_balls} />
                                {noBallsExceeded && !fieldErrors.no_balls && (
                                    <div className="invalid-feedback d-block">
                                        Max {maxAllowedNoBalls} (Innings: {inningsNoBalls})
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Form Buttons */}
                <div className="col-12 d-flex justify-content-end gap-2 mt-4">
                    <Link href={returnTo} className="btn btn-outline-secondary px-4">
                        Cancel
                    </Link>
                    <button type="submit" className="btn btn-primary px-4" disabled={loading || hasValidationErrors || isLockedForCurrentUser || isFutureMatch || isSquadIncomplete}>
                        {loading ? (
                            <>
                                <RefreshCw className="spinner-border spinner-border-sm me-2" />
                                Saving...
                            </>
                        ) : (
                            <>
                                <Save size={16} className="me-2" />
                                {isEdit ? "Update Bowling Record" : "Save Bowling Record"}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </form>
    );
}
