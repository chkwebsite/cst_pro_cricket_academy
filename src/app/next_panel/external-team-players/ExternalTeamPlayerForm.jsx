"use client";

import { Building2, GitBranch, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FormError } from "@/app/components/form";
import { normalizeUploadUrl } from "@/app/components/lib/upload-path";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions, { inAcademy } from "../teams/useOrgOptions";
import useTeamOptions from "../tournament-teams/useTeamOptions";
import useTournamentOptions from "../tournament-teams/useTournamentOptions";

const EMPTY_FORM = {
    academy_id: "",
    branch_id: "",
    tournament_id: "",
    match_id: "",
    team_id: "",
    player_name: "",
    father_name: "",
    dob: "",
    gender: "Male",
    mobile: "",
    email: "",
    address: "",
    player_role: "",
    batting_style: "",
    bowling_style: "",
    jersey_number: "",
    status: 1,
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;
const BATTING_STYLES = ["Right-hand batter", "Left-hand batter"];

function getMatchLabel(match) {
    const matchNumber = match.match_no || `Match #${match.id}`;
    const teams = `${match.team_a_name || "Team A"} vs ${match.team_b_name || "Team B"}`;
    const date = match.match_date ? ` · ${String(match.match_date).slice(0, 10)}` : "";
    return `${matchNumber} · ${teams}${date}`;
}

export default function ExternalTeamPlayerForm({
    id = null,
    embedded = false,
    initialValues = {},
    fixedTeamId = "",
    fixedTeamName = "",
    onCreated,
    onCancel,
}) {
    const router = useRouter();
    const me = useCurrentUser();
    const isEdit = Boolean(id);
    const isSuperAdmin = me.role === ROLES.SUPER;
    const { academies, branches, error: orgError } = useOrgOptions(me);
    const { tournaments, error: tournamentError } = useTournamentOptions(me);
    const { teams, error: teamError } = useTeamOptions(me);

    const [formData, setFormData] = useState(() => ({
        ...EMPTY_FORM,
        ...initialValues,
        academy_id: initialValues.academy_id ? String(initialValues.academy_id) : "",
        branch_id: initialValues.branch_id ? String(initialValues.branch_id) : "",
        tournament_id: initialValues.tournament_id ? String(initialValues.tournament_id) : "",
        match_id: initialValues.match_id ? String(initialValues.match_id) : "",
        team_id: fixedTeamId ? String(fixedTeamId) : initialValues.team_id ? String(initialValues.team_id) : "",
    }));
    const [matches, setMatches] = useState([]);
    const [photoFile, setPhotoFile] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [error, setError] = useState("");
    const [matchOptionsError, setMatchOptionsError] = useState("");
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(isEdit);
    const [matchesLoading, setMatchesLoading] = useState(false);

    const academyId = isEdit || isSuperAdmin
        ? formData.academy_id
        : String(me.academyId || "");
    const branchId = isEdit
        ? formData.branch_id
        : me.role === ROLES.BRANCH
        ? String(me.branchId || "")
        : formData.branch_id;
    const branchOptions = useMemo(
        () => branches.filter((branch) => !academyId || inAcademy(branch, academyId)),
        [branches, academyId]
    );
    const tournamentOptions = useMemo(
        () => tournaments.filter((tournament) =>
            (!academyId || Number(tournament.academy_id) === Number(academyId)) &&
            (!branchId || !tournament.branch_id || Number(tournament.branch_id) === Number(branchId))
        ),
        [tournaments, academyId, branchId]
    );
    const teamOptions = useMemo(
        () => teams.filter((team) =>
            (!academyId || !team.academy_id || Number(team.academy_id) === Number(academyId)) &&
            (!branchId || !team.branch_id || Number(team.branch_id) === Number(branchId))
        ),
        [teams, academyId, branchId]
    );

    useEffect(() => {
        if (!id || !me.ready) return;
        const controller = new AbortController();

        const loadPlayer = async () => {
            setFetching(true);
            setError("");
            try {
                const res = await fetch(`/api/external-team-players/${encodeURIComponent(id)}`, {
                    signal: controller.signal,
                    cache: "no-store",
                });
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load external team player.");
                }

                const player = json.data;
                setFormData({
                    academy_id: String(player.academy_id || ""),
                    branch_id: String(player.branch_id || ""),
                    tournament_id: String(player.tournament_id || ""),
                    match_id: String(player.match_id || ""),
                    team_id: String(player.team_id || ""),
                    player_name: player.player_name || "",
                    father_name: player.father_name || "",
                    dob: player.dob ? String(player.dob).slice(0, 10) : "",
                    gender: player.gender || "Male",
                    mobile: player.mobile || "",
                    email: player.email || "",
                    address: player.address || "",
                    player_role: player.player_role || "",
                    batting_style: player.batting_style || "",
                    bowling_style: player.bowling_style || "",
                    jersey_number: player.jersey_number || "",
                    status: Number(player.status ?? 1),
                });
                setPhotoPreview(player.photo || "");
            } catch (loadError) {
                if (loadError.name !== "AbortError") setError(loadError.message);
            } finally {
                if (!controller.signal.aborted) setFetching(false);
            }
        };

        loadPlayer();
        return () => controller.abort();
    }, [id, me.ready]);

    useEffect(() => {
        if (!photoPreview.startsWith("blob:")) return undefined;
        return () => URL.revokeObjectURL(photoPreview);
    }, [photoPreview]);

    useEffect(() => {
        if (!me.ready || !formData.team_id) return undefined;
        const controller = new AbortController();
        const params = new URLSearchParams({ team_id: formData.team_id });
        if (academyId) params.set("academy_id", academyId);
        if (branchId) params.set("branch_id", branchId);
        if (formData.tournament_id) params.set("tournament_id", formData.tournament_id);

        const loadMatches = async () => {
            setMatchesLoading(true);
            setMatchOptionsError("");
            try {
                const res = await fetch(`/api/matches?${params.toString()}`, { signal: controller.signal });
                const json = await res.json();
                if (!res.ok || !json.success) {
                    throw new Error(json.message || "Unable to load matches.");
                }
                setMatches(json.data || []);
            } catch (loadError) {
                if (loadError.name !== "AbortError") setMatchOptionsError(loadError.message);
            } finally {
                if (!controller.signal.aborted) setMatchesLoading(false);
            }
        };

        loadMatches();
        return () => controller.abort();
    }, [me.ready, formData.team_id, formData.tournament_id, academyId, branchId]);

    const handleChange = (event) => {
        const { name, value } = event.target;
        setFormData((current) => ({ ...current, [name]: name === "status" ? Number(value) : value }));
        setFieldErrors((current) => {
            if (!current[name]) return current;
            const next = { ...current };
            delete next[name];
            return next;
        });
    };

    const handleAcademyChange = (value) => {
        setFormData((current) => ({
            ...current,
            academy_id: value,
            branch_id: "",
            tournament_id: "",
            match_id: "",
            team_id: "",
        }));
        setMatches([]);
    };

    const handleBranchChange = (value) => {
        setFormData((current) => ({
            ...current,
            branch_id: value,
            tournament_id: "",
            match_id: "",
            team_id: "",
        }));
        setMatches([]);
    };

    const handlePhotoChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!IMAGE_TYPES.includes(file.type)) {
            event.target.value = "";
            setFieldErrors((current) => ({ ...current, photo: "Choose a JPG, PNG, or WEBP image." }));
            return;
        }
        if (file.size > MAX_IMAGE_SIZE) {
            event.target.value = "";
            setFieldErrors((current) => ({ ...current, photo: "Photo must be 2 MB or smaller." }));
            return;
        }
        setFieldErrors((current) => {
            const next = { ...current };
            delete next.photo;
            return next;
        });
        setPhotoFile(file);
        setPhotoPreview(URL.createObjectURL(file));
    };

    const validate = () => {
        const errors = {};
        if (!academyId) errors.academy_id = "Select an academy.";
        if (!branchId) errors.branch_id = "Select a branch.";
        if (!formData.team_id) errors.team_id = "Select a team.";
        if (!formData.player_name.trim()) errors.player_name = "Player name is required.";
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!validate()) return;

        setLoading(true);
        setError("");
        try {
            const body = new FormData();
            Object.entries(formData).forEach(([key, value]) => {
                body.append(key, value == null ? "" : String(value).trim());
            });
            body.set("academy_id", academyId);
            body.set("branch_id", branchId);
            if (isEdit) body.set("id", String(id));
            else if (me.id) body.set("created_by", String(me.id));
            if (photoFile) body.set("photo", photoFile);

            const res = await fetch(
                isEdit ? `/api/external-team-players/${id}` : "/api/external-team-players",
                { method: isEdit ? "PUT" : "POST", body }
            );
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || `Unable to ${isEdit ? "update" : "add"} external team player.`);
            }

            if (embedded) {
                onCreated?.({
                    id: Number(json.player_id),
                    player_name: formData.player_name.trim(),
                    team_id: Number(formData.team_id),
                    jersey_number: formData.jersey_number,
                    mobile: formData.mobile,
                    status: Number(formData.status),
                });
                return;
            }

            router.push("/next_panel/external-team-players");
            router.refresh();
        } catch (submitError) {
            setError(submitError.message);
        } finally {
            setLoading(false);
        }
    };

    if (!me.ready || fetching) {
        return <div className="text-center py-5 text-muted">Loading external team player...</div>;
    }

    if (!me.role) {
        return <div className="alert alert-danger">Your account role could not be determined.</div>;
    }

    const academyName = me.academyName ||
        academies.find((academy) => Number(academy.id) === Number(academyId))?.academy_name ||
        "Assigned academy";
    const branchName = me.branchName ||
        branches.find((branch) => Number(branch.id) === Number(branchId))?.branch_name ||
        "Assigned branch";
    const displayedPhoto = photoPreview.startsWith("blob:")
        ? photoPreview
        : normalizeUploadUrl(photoPreview, "external-players");

    return (
        <form
            onSubmit={handleSubmit}
            className={embedded ? "external-team-player-form" : undefined}
        >
            <div className={embedded ? "external-team-player-form-body" : undefined}>
                {(error || orgError || tournamentError || teamError) && (
                    <div className="alert alert-danger" role="alert">
                        {error || orgError || tournamentError || teamError}
                    </div>
                )}

                <div className="row g-3">
                <div className="col-12">
                    <div className="row g-3 p-3 bg-light rounded-3 border">
                        {isSuperAdmin ? (
                            <div className="col-md-6">
                                <label className="form-label fw-semibold" htmlFor="academy_id">
                                    <Building2 size={16} className="me-1 text-primary" /> Academy <span className="text-danger">*</span>
                                </label>
                                <select
                                    id="academy_id"
                                    className={`form-select ${fieldErrors.academy_id ? "is-invalid" : ""}`}
                                    value={formData.academy_id}
                                    onChange={(event) => handleAcademyChange(event.target.value)}
                                    required
                                >
                                    <option value="">Select Academy</option>
                                    {academies.map((academy) => (
                                        <option key={academy.id} value={academy.id}>{academy.academy_name}</option>
                                    ))}
                                </select>
                                <FormError error={fieldErrors.academy_id} />
                            </div>
                        ) : (
                            <div className="col-md-6">
                                <label className="form-label fw-semibold">Academy (Assigned)</label>
                                <input className="form-control bg-white" value={academyName} readOnly disabled />
                            </div>
                        )}

                        {me.role === ROLES.SUPER || me.role === ROLES.ACADEMY ? (
                            <div className="col-md-6">
                                <label className="form-label fw-semibold" htmlFor="branch_id">
                                    <GitBranch size={16} className="me-1 text-primary" /> Branch <span className="text-danger">*</span>
                                </label>
                                <select
                                    id="branch_id"
                                    className={`form-select ${fieldErrors.branch_id ? "is-invalid" : ""}`}
                                    value={formData.branch_id}
                                    onChange={(event) => handleBranchChange(event.target.value)}
                                    disabled={!academyId}
                                    required
                                >
                                    <option value="">Select Branch</option>
                                    {branchOptions.map((branch) => (
                                        <option key={branch.id} value={branch.id}>{branch.branch_name}</option>
                                    ))}
                                </select>
                                <FormError error={fieldErrors.branch_id} />
                            </div>
                        ) : (
                            <div className="col-md-6">
                                <label className="form-label fw-semibold">Branch (Assigned)</label>
                                <input className="form-control bg-white" value={branchName} readOnly disabled />
                            </div>
                        )}
                    </div>
                </div>

                <div className="col-md-4">
                    <label className="form-label" htmlFor="tournament_id">Tournament</label>
                    <select
                        id="tournament_id"
                        name="tournament_id"
                        className="form-select"
                        value={formData.tournament_id}
                        onChange={(event) => {
                            setFormData((current) => ({ ...current, tournament_id: event.target.value, match_id: "" }));
                            setMatches([]);
                        }}
                    >
                        <option value="">No Tournament</option>
                        {tournamentOptions.map((tournament) => (
                            <option key={tournament.id} value={tournament.id}>{tournament.tournament_name}</option>
                        ))}
                    </select>
                </div>

                <div className="col-md-4">
                    <label className="form-label" htmlFor="team_id">Team <span className="text-danger">*</span></label>
                    <select
                        id="team_id"
                        name="team_id"
                        className={`form-select ${fieldErrors.team_id ? "is-invalid" : ""}`}
                        value={formData.team_id}
                        onChange={(event) => {
                            setFormData((current) => ({ ...current, team_id: event.target.value, match_id: "" }));
                            setMatches([]);
                        }}
                        disabled={Boolean(fixedTeamId)}
                        required
                    >
                        <option value="">Select Team</option>
                        {fixedTeamId && !teamOptions.some((team) => Number(team.id) === Number(fixedTeamId)) && (
                            <option value={fixedTeamId}>{fixedTeamName || `Team #${fixedTeamId}`}</option>
                        )}
                        {teamOptions.map((team) => (
                            <option key={team.id} value={team.id}>{team.team_name}</option>
                        ))}
                    </select>
                    <FormError error={fieldErrors.team_id} />
                </div>

                <div className="col-md-4">
                    <label className="form-label" htmlFor="match_id">Match (Optional)</label>
                    <select
                        id="match_id"
                        name="match_id"
                        className="form-select"
                        value={formData.match_id}
                        onChange={handleChange}
                        disabled={!formData.team_id || matchesLoading}
                    >
                        <option value="">{matchesLoading ? "Loading matches..." : "No Match"}</option>
                        {matches.map((match) => (
                            <option key={match.id} value={match.id}>{getMatchLabel(match)}</option>
                        ))}
                    </select>
                    {matchOptionsError && <div className="form-text text-danger">{matchOptionsError}</div>}
                </div>

                <div className="col-md-6">
                    <label className="form-label" htmlFor="player_name">Player Name <span className="text-danger">*</span></label>
                    <input
                        id="player_name"
                        name="player_name"
                        className={`form-control ${fieldErrors.player_name ? "is-invalid" : ""}`}
                        value={formData.player_name}
                        onChange={handleChange}
                        required
                    />
                    <FormError error={fieldErrors.player_name} />
                </div>
                <div className="col-md-6">
                    <label className="form-label" htmlFor="father_name">Father Name</label>
                    <input id="father_name" name="father_name" className="form-control" value={formData.father_name} onChange={handleChange} />
                </div>

                <div className="col-md-4">
                    <label className="form-label" htmlFor="dob">Date of Birth</label>
                    <input id="dob" name="dob" type="date" className="form-control" value={formData.dob} onChange={handleChange} />
                </div>
                <div className="col-md-4">
                    <label className="form-label" htmlFor="gender">Gender</label>
                    <select id="gender" name="gender" className="form-select" value={formData.gender} onChange={handleChange}>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                    </select>
                </div>
                <div className="col-md-4">
                    <label className="form-label" htmlFor="player_role">Player Role</label>
                    <select id="player_role" name="player_role" className="form-select" value={formData.player_role} onChange={handleChange}>
                        <option value="">Select Role</option>
                        {["Player", "Captain", "Vice Captain", "Wicket Keeper", "All Rounder", "Bowler", "Batter"].map((role) => (
                            <option key={role} value={role}>{role}</option>
                        ))}
                    </select>
                </div>

                <div className="col-md-4">
                    <label className="form-label" htmlFor="mobile">Mobile</label>
                    <input id="mobile" name="mobile" type="tel" className="form-control" value={formData.mobile} onChange={handleChange} />
                </div>
                <div className="col-md-4">
                    <label className="form-label" htmlFor="email">Email</label>
                    <input id="email" name="email" type="email" className="form-control" value={formData.email} onChange={handleChange} />
                </div>
                <div className="col-md-4">
                    <label className="form-label" htmlFor="jersey_number">Jersey Number</label>
                    <input id="jersey_number" name="jersey_number" className="form-control" value={formData.jersey_number} onChange={handleChange} />
                </div>

                <div className="col-md-6">
                    <label className="form-label" htmlFor="batting_style">Batting Style</label>
                    <select id="batting_style" name="batting_style" className="form-select" value={formData.batting_style} onChange={handleChange}>
                        <option value="">Select Batting Style</option>
                        {BATTING_STYLES.map((style) => <option key={style} value={style}>{style}</option>)}
                    </select>
                </div>
                <div className="col-md-6">
                    <label className="form-label" htmlFor="bowling_style">Bowling Style</label>
                    <input
                        id="bowling_style"
                        name="bowling_style"
                        className="form-control"
                        list="external-player-bowling-styles"
                        value={formData.bowling_style}
                        onChange={handleChange}
                        placeholder="e.g. Right-arm off break"
                    />
                    <datalist id="external-player-bowling-styles">
                        {["Right-arm fast", "Right-arm medium", "Right-arm off break", "Right-arm leg break", "Left-arm fast", "Left-arm medium", "Left-arm orthodox", "Left-arm chinaman"].map((style) => (
                            <option key={style} value={style} />
                        ))}
                    </datalist>
                </div>

                <div className="col-12">
                    <label className="form-label" htmlFor="address">Address</label>
                    <textarea id="address" name="address" rows={2} className="form-control" value={formData.address} onChange={handleChange} />
                </div>

                <div className="col-md-8">
                    <label className="form-label" htmlFor="photo">Player Photo</label>
                    <div className="d-flex flex-wrap align-items-center gap-3">
                        {displayedPhoto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={displayedPhoto} alt="External player preview" className="rounded-circle border" style={{ width: 64, height: 64, objectFit: "cover" }} />
                        ) : (
                            <div className="rounded-circle border bg-light d-flex align-items-center justify-content-center text-muted" style={{ width: 64, height: 64 }}>
                                <ImagePlus size={22} />
                            </div>
                        )}
                        <input id="photo" type="file" className="form-control" style={{ maxWidth: 360 }} accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} />
                    </div>
                    <div className="form-text">JPG, PNG, or WEBP; up to 2 MB.</div>
                    <FormError error={fieldErrors.photo} />
                </div>

                <div className="col-md-4">
                    <label className="form-label" htmlFor="status">Status</label>
                    <select id="status" name="status" className="form-select" value={formData.status} onChange={handleChange}>
                        <option value={1}>Active</option>
                        <option value={0}>Inactive</option>
                    </select>
                </div>

                </div>
            </div>

            <div className={embedded ? "external-team-player-form-footer" : "row g-3"}>
                <div className={embedded ? "d-flex gap-2" : "col-12 d-flex flex-wrap gap-2 pt-2"}>
                    <button type="submit" className="btn btn-primary px-4" disabled={loading}>
                        {loading ? "Saving..." : isEdit ? "Update Player" : "Add Player"}
                    </button>
                    <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => embedded ? onCancel?.() : router.push("/next_panel/external-team-players")}
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </form>
    );
}
