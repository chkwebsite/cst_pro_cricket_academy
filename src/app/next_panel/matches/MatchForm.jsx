"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import useCurrentUser, { ROLES } from "../teams/useCurrentUser";
import useOrgOptions from "../teams/useOrgOptions";
import useTeamOptions from "../team-players/useTeamOptions";
import useTournamentOptions from "../tournament-teams/useTournamentOptions";
import GroundBookingForm from "../ground-bookings/GroundBookingForm";
import { FormError } from "@/app/components/form";
import {
    formatDateShort,
    formatTime12h,
    getExternalBookingBadgeClass,
} from "../external-grounds/statusBadge";

const MATCH_TYPES = ["Practice", "Friendly", "League", "Tournament", "Knockout"];
const MATCH_STATUSES = ["Scheduled", "Live", "Completed", "Cancelled", "Postponed"];

const isTodayMatch = (dateVal) => {
    if (!dateVal) return false;
    const d = String(dateVal).slice(0, 10);
    let todayIST = "";
    try {
        todayIST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    } catch {
        todayIST = "";
    }
    const todayLocal = new Date().toLocaleDateString("en-CA");
    return d === todayIST || d === todayLocal;
};

const EMPTY_FORM = {
    match_no: "",
    match_type: "Friendly",
    overs: "20",
    match_fee: "",
    status: "Scheduled",
    match_date: "",
    match_time: "",
    team_a_id: "",
    team_b_id: "",
    team_a_fee: "",
    team_b_fee: "",
    academy_id: "",
    branch_id: "",
    tournament_id: "",
    ground_source: "own",
    ground_id: "",
    booking_id: "",
    external_ground_id: "",
    match_end_time: "",
    toss_winner: "", // "" | "A" | "B"  (converted to a team id on submit)
    toss_decision: "",
    remarks: "",
};

// optional ID field -> positive integer or null
const optionalId = (value) => (String(value).trim() === "" ? null : Number(value));

export default function MatchForm({ id = null, returnTo = "/next_panel/matches", initialMatchNo = "" }) {
    const router = useRouter();
    const isEdit = Boolean(id);
    const me = useCurrentUser();
    const { academies, branches, error: academyError } = useOrgOptions(me);
    const { teams, error: teamError } = useTeamOptions(me);
    const { tournaments, error: tournamentError } = useTournamentOptions(me);
    const isSuper = me.role === ROLES.SUPER;

    const [suggestedMatchNo, setSuggestedMatchNo] = useState(initialMatchNo || "M-001");
    const [manualMatchNo, setManualMatchNo] = useState(false);
    const [formData, setFormData] = useState(() => ({
        ...EMPTY_FORM,
        match_no: !id && initialMatchNo ? initialMatchNo : "",
    }));
    const [bookings, setBookings] = useState([]);
    const [grounds, setGrounds] = useState([]);
    const [externalGrounds, setExternalGrounds] = useState([]);
    const [externalAvailability, setExternalAvailability] = useState(null);
    const [extAvailLoading, setExtAvailLoading] = useState(false);
    const [extAvailError, setExtAvailError] = useState("");
    const [existingExternalMeta, setExistingExternalMeta] = useState(null);
    const [bookingsLoading, setBookingsLoading] = useState(false);
    const [bookingsReload, setBookingsReload] = useState(0);
    const [showBookingModal, setShowBookingModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    const teamOptions = teams.filter(
        (team) => !formData.academy_id || team.academy_id == null || Number(team.academy_id) === Number(formData.academy_id)
    );
    const teamBOptions = teamOptions.filter((team) => Number(team.id) !== Number(formData.team_a_id));
    const selectedTeamA =
        teamOptions.find((team) => Number(team.id) === Number(formData.team_a_id)) ||
        teams.find((team) => Number(team.id) === Number(formData.team_a_id));
    const selectedTeamB =
        teamOptions.find((team) => Number(team.id) === Number(formData.team_b_id)) ||
        teams.find((team) => Number(team.id) === Number(formData.team_b_id));
    const teamAName = selectedTeamA?.team_name;
    const teamBName = selectedTeamB?.team_name;

    const isAcademyOrBranchTeam = (team) => {
        if (!team) return false;
        const type = String(team.team_type || "").trim().toLowerCase();
        if (type === "academy") return true;
        const nonAcademyTypes = ["external", "club", "school", "corporate", "other"];
        if (!nonAcademyTypes.includes(type) && (team.branch_id != null || team.academy_id != null)) {
            return true;
        }
        if (team.branch_id != null && type !== "external") {
            return true;
        }
        return false;
    };

    const isAcademyTeamInvolved = Boolean(
        isAcademyOrBranchTeam(selectedTeamA) || isAcademyOrBranchTeam(selectedTeamB)
    );
    const activeBookings = bookings.filter((booking) =>
        ["booked", "confirmed"].includes(String(booking.booking_status).toLowerCase())
    );
    const dateBookings = formData.match_date
        ? activeBookings.filter((booking) => String(booking.booking_date).slice(0, 10) === formData.match_date)
        : [];
    const bookingOptions = dateBookings.filter(
        (booking) => !formData.ground_id || Number(booking.ground_id) === Number(formData.ground_id)
    );
    const groundOptions = grounds;
    const selectedBooking = bookings.find((booking) => Number(booking.id) === Number(formData.booking_id));
    const selectedExternalGround = externalGrounds.find(
        (eg) => Number(eg.id) === Number(formData.external_ground_id)
    );
    const isExternalSource = formData.ground_source === "external";
    const groundUnavailable = !isExternalSource && Boolean(
        formData.match_date && formData.ground_id && dateBookings.some(
            (booking) => Number(booking.ground_id) === Number(formData.ground_id) &&
                Number(booking.id) !== Number(formData.booking_id)
        )
    );
    const extSlotUnavailable = isExternalSource && Boolean(
        externalAvailability && externalAvailability.available === false
    );
    const academyValue = formData.academy_id || (!isSuper && me.academyId ? String(me.academyId) : "");
    const branchValue = formData.branch_id || (!isSuper && me.branchId ? String(me.branchId) : "");
    const branchOptions = (branches || []).filter(
        (b) => !academyValue || Number(b.academy_id) === Number(academyValue)
    );
    const tournamentOptions = tournaments.filter(
        (tournament) => !academyValue || tournament.academy_id == null || Number(tournament.academy_id) === Number(academyValue)
    );

    useEffect(() => {
        if (!me.ready) return;
        if (!formData.match_date) return;

        const controller = new AbortController();
        const loadBookings = async () => {
            try {
                setBookingsLoading(true);
                const params = new URLSearchParams({ limit: "100" });
                const academyId = isSuper ? formData.academy_id : me.academyId;
                const branchId = me.role === ROLES.BRANCH ? me.branchId : formData.branch_id;
                if (academyId) params.set("academy_id", academyId);
                if (branchId) params.set("branch_id", branchId);
                if (formData.match_date) params.set("booking_date", formData.match_date);

                const fetchPage = async (page) => {
                    const pageParams = new URLSearchParams(params);
                    pageParams.set("page", String(page));
                    const res = await fetch(`/api/ground-bookings?${pageParams.toString()}`, {
                        signal: controller.signal,
                    });
                    const result = await res.json();
                    if (!res.ok || !result.success) {
                        throw new Error(result.message || "Unable to load ground bookings");
                    }
                    return result;
                };

                const firstPage = await fetchPage(1);
                const totalPages = Number(firstPage.pagination?.totalPages) || 1;
                const remainingPages = await Promise.all(
                    Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2))
                );
                const allBookings = [
                    ...(firstPage.data || []),
                    ...remainingPages.flatMap((result) => result.data || []),
                ];
                setBookings([...new Map(allBookings.map((booking) => [Number(booking.id), booking])).values()]);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                if (!controller.signal.aborted) setBookingsLoading(false);
            }
        };

        loadBookings();
        return () => controller.abort();
    }, [me.ready, me.role, me.academyId, me.branchId, isSuper, formData.academy_id, formData.branch_id, formData.match_date, bookingsReload]);

    useEffect(() => {
        if (!me.ready) return;

        const controller = new AbortController();
        const loadGrounds = async () => {
            try {
                const params = new URLSearchParams({ status: "1" });
                const academyId = isSuper ? formData.academy_id : me.academyId;
                const branchId = me.role === ROLES.BRANCH ? me.branchId : formData.branch_id;
                if (academyId) params.set("academy_id", academyId);
                if (branchId) params.set("branch_id", branchId);

                const res = await fetch(`/api/ground?${params.toString()}`, {
                    signal: controller.signal,
                });
                const result = await res.json();
                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Unable to load grounds");
                }
                setGrounds(result.data || []);
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            }
        };

        loadGrounds();
        return () => controller.abort();
    }, [me.ready, me.role, me.academyId, me.branchId, isSuper, formData.academy_id, formData.branch_id]);

    useEffect(() => {
        if (!me.ready) return;
        const controller = new AbortController();
        fetch("/api/external-grounds", { signal: controller.signal, cache: "no-store" })
            .then((r) => r.json())
            .then((d) => {
                if (Array.isArray(d?.grounds)) setExternalGrounds(d.grounds);
            })
            .catch(() => {});
        return () => controller.abort();
    }, [me.ready]);

    const runExternalAvailabilityCheck = async () => {
        setExtAvailError("");
        if (!formData.external_ground_id) {
            setExtAvailError("Please choose an external ground.");
            return null;
        }
        if (!formData.match_date) {
            setExtAvailError("Please select match date first.");
            return null;
        }
        if (!formData.match_time || !formData.match_end_time) {
            setExtAvailError("Please select both start time and end time.");
            return null;
        }
        if (formData.match_time >= formData.match_end_time) {
            setExtAvailError("End time must be after start time.");
            return null;
        }
        try {
            setExtAvailLoading(true);
            const res = await fetch("/api/external-grounds/check-availability", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    external_ground_id: Number(formData.external_ground_id),
                    booking_date: formData.match_date,
                    start_time: formData.match_time,
                    end_time: formData.match_end_time,
                    academy_id: academyValue ? Number(academyValue) : undefined,
                    branch_id: branchValue ? Number(branchValue) : undefined,
                    match_id: id ? Number(id) : undefined,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || "Failed to check availability");
            setExternalAvailability(data);
            return data;
        } catch (err) {
            setExtAvailError(err.message);
            setExternalAvailability(null);
            return null;
        } finally {
            setExtAvailLoading(false);
        }
    };

    useEffect(() => {
        if (!isExternalSource) {
            setExternalAvailability(null);
            setExtAvailError("");
            return;
        }
        if (
            formData.external_ground_id &&
            formData.match_date &&
            formData.match_time &&
            formData.match_end_time &&
            formData.match_time < formData.match_end_time
        ) {
            const timer = setTimeout(() => {
                runExternalAvailabilityCheck();
            }, 250);
            return () => clearTimeout(timer);
        } else {
            setExternalAvailability(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isExternalSource, formData.external_ground_id, formData.match_date, formData.match_time, formData.match_end_time]);

    useEffect(() => {
        if (!formData.booking_id || !selectedBooking) return;

        const controller = new AbortController();
        const loadBookingTime = async () => {
            try {
                const params = new URLSearchParams();
                if (selectedBooking.academy_id) params.set("academy_id", selectedBooking.academy_id);
                if (selectedBooking.branch_id) params.set("branch_id", selectedBooking.branch_id);

                const query = params.toString();
                const res = await fetch(`/api/ground-slots${query ? `?${query}` : ""}`, {
                    signal: controller.signal,
                });
                const result = await res.json();
                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Unable to load the booking's ground slot");
                }

                const slot = (result.data || []).find(
                    (item) => Number(item.id) === Number(selectedBooking.slot_id) &&
                        Number(item.ground_id) === Number(selectedBooking.ground_id)
                );

                if (!slot) throw new Error("Ground slot for this booking was not found");

                setFormData((prev) => prev.booking_id === String(selectedBooking.id) || Number(prev.booking_id) === Number(selectedBooking.id)
                    ? {
                          ...prev,
                          ground_id: String(selectedBooking.ground_id),
                          match_time: String(slot.start_time).slice(0, 5),
                      }
                    : prev
                );
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            }
        };

        loadBookingTime();
        return () => controller.abort();
    }, [formData.booking_id, selectedBooking]);

    // GET SINGLE MATCH (edit mode)
    useEffect(() => {
        if (!id) return;

        const getMatch = async () => {
            try {
                setFetching(true);
                setError("");
                const res = await fetch(`/api/matches/${id}`);
                const result = await res.json();

                if (!res.ok || !result.success) {
                    throw new Error(result.message || "Failed to fetch Match");
                }

                const d = result.data;
                let tossWinner = "";
                if (d.toss_winner_team_id) {
                    tossWinner = Number(d.toss_winner_team_id) === Number(d.team_a_id) ? "A" : "B";
                }

                let initialStatus = d.status || "Scheduled";
                const dateStr = d.match_date ? String(d.match_date).slice(0, 10) : "";
                if (isTodayMatch(dateStr) && initialStatus === "Scheduled") {
                    initialStatus = "Live";
                }

                setFormData({
                    match_no: d.match_no || "",
                    match_type: d.match_type || "Friendly",
                    overs: d.overs != null ? String(d.overs) : "20",
                    match_fee: d.match_fee !== null && d.match_fee !== undefined ? String(d.match_fee) : "",
                    status: initialStatus,
                    match_date: dateStr,
                    match_time: d.match_time ? String(d.match_time).slice(0, 5) : "",
                    match_end_time: d.match_end_time ? String(d.match_end_time).slice(0, 5) : "",
                    team_a_id: d.team_a_id ?? "",
                    team_b_id: d.team_b_id ?? "",
                    academy_id: d.academy_id ?? "",
                    branch_id: d.branch_id ?? "",
                    tournament_id: d.tournament_id ?? "",
                    ground_source: d.ground_source === "external" || d.external_ground_id ? "external" : "own",
                    ground_id: d.ground_id ?? "",
                    booking_id: d.booking_id ?? "",
                    external_ground_id: d.external_ground_id ? String(d.external_ground_id) : "",
                    toss_winner: tossWinner,
                    toss_decision: d.toss_decision || "",
                    remarks: d.remarks || "",
                });
                if (d.ground_source === "external" || d.external_ground_id) {
                    setExistingExternalMeta({
                        booking_reference: d.external_booking_reference,
                        booking_status: d.external_booking_status,
                        rejection_reason: d.external_rejection_reason,
                        management_remarks: d.external_management_remarks,
                    });
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setFetching(false);
            }
        };
        getMatch();
    }, [id]);

    // Keep initial match number synced for new match if supplied via prop
    useEffect(() => {
        if (initialMatchNo && !isEdit) {
            setSuggestedMatchNo(initialMatchNo);
            setFormData((prev) => {
                if (!manualMatchNo || !prev.match_no) {
                    return { ...prev, match_no: initialMatchNo };
                }
                return prev;
            });
        }
    }, [initialMatchNo, isEdit, manualMatchNo]);

    // Fetch latest next match number on client (handles academy change and client-side navigation)
    useEffect(() => {
        if (isEdit) return;

        const controller = new AbortController();
        const fetchNextNo = async () => {
            try {
                const params = new URLSearchParams();
                if (academyValue) params.set("academy_id", academyValue);
                const query = params.toString();
                const res = await fetch(`/api/matches/next-no${query ? `?${query}` : ""}`, {
                    signal: controller.signal,
                });
                const result = await res.json();
                if (result.success && result.next_match_no) {
                    setSuggestedMatchNo(result.next_match_no);
                    setFormData((prev) => {
                        // Auto-fill if user hasn't manually entered a custom number or input is empty
                        if (!manualMatchNo || !prev.match_no) {
                            return { ...prev, match_no: result.next_match_no };
                        }
                        return prev;
                    });
                }
            } catch (err) {
                if (err.name !== "AbortError") {
                    console.error("Failed to fetch next match number:", err);
                }
            }
        };

        fetchNextNo();
        return () => controller.abort();
    }, [isEdit, academyValue, manualMatchNo]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (fieldErrors[name]) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[name];
                return next;
            });
        }
        if (name === "match_no") {
            setManualMatchNo(true);
        }
        if (name === "academy_id") {
            setManualMatchNo(false);
        }
        setFormData((prev) => {
            const next = { ...prev, [name]: value };
            if (name === "match_fee") {
                next.team_a_fee = value;
                next.team_b_fee = value;
            }
            if (name === "match_type" && value !== "Tournament") {
                next.tournament_id = "";
            }
            if (name === "tournament_id" && value) {
                const tourney = tournaments.find((t) => Number(t.id) === Number(value));
                if (tourney && tourney.team_fee != null && Number(tourney.team_fee) > 0) {
                    const feeStr = String(Number(tourney.team_fee));
                    if (!prev.team_a_fee) next.team_a_fee = feeStr;
                    if (!prev.team_b_fee) next.team_b_fee = feeStr;
                }
                if (tourney && tourney.overs) {
                    next.overs = String(tourney.overs);
                }
            }
            if (name === "team_a_id" && value && Number(value) === Number(prev.team_b_id)) {
                next.team_b_id = "";
                if (prev.toss_winner === "B") {
                    next.toss_winner = "";
                    next.toss_decision = "";
                }
            }
            if (name === "ground_id" && value !== prev.ground_id) {
                next.booking_id = "";
                next.match_time = "";
            }
            if (name === "match_date" && value !== prev.match_date) {
                next.ground_id = "";
                next.booking_id = "";
                next.match_time = "";
                if (isTodayMatch(value) && (!prev.status || prev.status === "Scheduled")) {
                    next.status = "Live";
                }
            }
            if (name === "booking_id") {
                const booking = bookings.find((item) => Number(item.id) === Number(value));
                next.booking_id = value || "";
                if (!value) next.match_time = "";
                if (booking) next.ground_id = String(booking.ground_id);
            }
            if (name === "academy_id") {
                next.branch_id = "";
                next.team_a_id = "";
                next.team_b_id = "";
                next.ground_id = "";
                next.booking_id = "";
                next.toss_winner = "";
                next.toss_decision = "";
            }
            // A toss decision makes no sense without a toss winner
            if (name === "toss_winner" && value === "") next.toss_decision = "";
            return next;
        });
    };

    const handleBlur = (field) => () => {
        let err = null;
        if (field === "match_no" && !formData.match_no?.trim()) err = "Match number is required.";
        if (field === "overs" && (!formData.overs || Number(formData.overs) < 1 || Number(formData.overs) > 100)) {
            err = "Overs must be between 1 and 100.";
        }
        if (field === "team_a_id" && (!formData.team_a_id || Number(formData.team_a_id) <= 0)) {
            err = "Please choose Team A.";
        }
        if (field === "team_b_id") {
            if (!formData.team_b_id || Number(formData.team_b_id) <= 0) err = "Please choose Team B.";
            else if (Number(formData.team_b_id) === Number(formData.team_a_id)) err = "Team A and Team B must be different.";
        }
        if (field === "match_date" && !formData.match_date) err = "Match date is required.";
        if (field === "match_fee") {
            if (isAcademyTeamInvolved && (formData.match_fee === "" || formData.match_fee === null || formData.match_fee === undefined)) {
                err = "Match fee is required when an academy or branch team is selected.";
            } else if (formData.match_fee !== "" && (isNaN(Number(formData.match_fee)) || Number(formData.match_fee) < 0)) {
                err = "Match fee must be a valid amount (0 or greater).";
            }
        }
        if (err) setFieldErrors((prev) => ({ ...prev, [field]: err }));
    };

    const validateAll = () => {
        const errors = {};
        if (!formData.match_no?.trim()) errors.match_no = "Match number is required.";
        if (!formData.overs || Number(formData.overs) < 1 || Number(formData.overs) > 100) {
            errors.overs = "Overs must be between 1 and 100.";
        }
        const teamA = Number(formData.team_a_id);
        const teamB = Number(formData.team_b_id);
        if (!Number.isInteger(teamA) || teamA <= 0) errors.team_a_id = "Please choose Team A.";
        if (!Number.isInteger(teamB) || teamB <= 0) errors.team_b_id = "Please choose Team B.";
        if (teamA > 0 && teamB > 0 && teamA === teamB) errors.team_b_id = "Team A and Team B must be different.";
        if (!formData.match_date) errors.match_date = "Match date is required.";

        if (isAcademyTeamInvolved) {
            if (formData.match_fee === "" || formData.match_fee === null || formData.match_fee === undefined) {
                errors.match_fee = "Match fee is required when an academy or branch team is selected.";
            } else {
                const feeNum = Number(formData.match_fee);
                if (isNaN(feeNum) || feeNum < 0) {
                    errors.match_fee = "Match fee must be a valid amount (0 or greater).";
                }
            }
        } else if (formData.match_fee !== "" && formData.match_fee !== null && formData.match_fee !== undefined) {
            const feeNum = Number(formData.match_fee);
            if (isNaN(feeNum) || feeNum < 0) {
                errors.match_fee = "Match fee must be a valid amount (0 or greater).";
            }
        }

        if (formData.toss_decision && !formData.toss_winner) {
            errors.toss_winner = "Select toss winner before choosing toss decision.";
        }

        if (isExternalSource) {
            if (!formData.external_ground_id) {
                errors.external_ground_id = "Please select an external ground.";
            }
            if (!formData.match_time) {
                errors.match_time = "Start time is required for external ground matches.";
            }
            if (!formData.match_end_time) {
                errors.match_end_time = "End time is required for external ground matches.";
            } else if (formData.match_time && formData.match_time >= formData.match_end_time) {
                errors.match_end_time = "End time must be after start time.";
            }
            if (extSlotUnavailable) {
                errors.external_ground_id = "Selected external ground is already booked for this time slot.";
            }
        }

        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
            const firstKey = Object.keys(errors)[0];
            const el = document.querySelector(`[name="${firstKey}"], #${firstKey}`);
            if (el) {
                el.focus();
                el.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            return false;
        }
        return true;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateAll()) return;

        const teamA = Number(formData.team_a_id);
        const teamB = Number(formData.team_b_id);

        for (const [label, value] of [
            ["Academy ID", formData.academy_id],
            ["Branch ID", formData.branch_id],
            ["Tournament ID", formData.tournament_id],
            ["Ground ID", formData.ground_id],
            ["Booking ID", formData.booking_id],
        ]) {
            const n = optionalId(value);
            if (n !== null && (!Number.isInteger(n) || n <= 0)) return setError(`Invalid ${label}`);
        }

        const tossWinnerTeamId =
            formData.toss_winner === "A" ? teamA : formData.toss_winner === "B" ? teamB : null;

        let submitStatus = formData.status;
        if (isTodayMatch(formData.match_date) && submitStatus === "Scheduled") {
            submitStatus = "Live";
        }

        try {
            setLoading(true);
            setError("");

            const res = await fetch(isEdit ? `/api/matches/${id}` : `/api/matches`, {
                method: isEdit ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    match_no: formData.match_no.trim() || null,
                    match_type: formData.match_type,
                    overs: formData.overs ? Number(formData.overs) : 20,
                    match_fee: formData.match_fee !== "" ? Number(formData.match_fee) : 0,
                    status: submitStatus,
                    match_date: formData.match_date,
                    match_time: formData.match_time || null,
                    match_end_time: isExternalSource ? (formData.match_end_time || null) : null,
                    team_a_id: teamA,
                    team_b_id: teamB,
                    team_a_fee: formData.team_a_fee !== "" ? Number(formData.team_a_fee) : (formData.match_fee !== "" ? Number(formData.match_fee) : 0),
                    team_b_fee: formData.team_b_fee !== "" ? Number(formData.team_b_fee) : (formData.match_fee !== "" ? Number(formData.match_fee) : 0),
                    academy_id: optionalId(academyValue),
                    branch_id: optionalId(branchValue),
                    tournament_id: optionalId(formData.tournament_id),
                    ground_source: isExternalSource ? "external" : "own",
                    ground_id: isExternalSource ? null : optionalId(formData.ground_id),
                    booking_id: isExternalSource ? null : optionalId(formData.booking_id),
                    external_ground_id: isExternalSource ? optionalId(formData.external_ground_id) : null,
                    toss_winner_team_id: tossWinnerTeamId,
                    toss_decision: formData.toss_decision || null,
                    remarks: formData.remarks.trim() || null,
                }),
            });

            const data = await res.json();

            if (!res.ok || !data.success) {
                if (data.errors) {
                    setFieldErrors(data.errors);
                }
                throw new Error(data.message || "Something went wrong");
            }

            alert(isEdit ? "Match updated successfully" : "Match created successfully");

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

    const teamsEntered = formData.team_a_id !== "" && formData.team_b_id !== "";

    return (
        <div className="card shadow-sm">
            <div className="card-header">
                <h5 className="mb-0">{isEdit ? "Edit Match" : "Add Match"}</h5>
            </div>

            <div className="card-body">
                {(error || academyError || teamError || tournamentError) && (
                    <div className="alert alert-danger">
                        {error || academyError || teamError || tournamentError}
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="row">
                        <div className="col-md-3 mb-3">
                            <label className="form-label" htmlFor="match_no">Match No. <span className="text-danger ms-1">*</span></label>
                            <div className="input-group">
                                <input
                                    id="match_no"
                                    type="text"
                                    name="match_no"
                                    className={`form-control ${fieldErrors.match_no ? "is-invalid border-danger" : ""}`}
                                    value={formData.match_no}
                                    onChange={handleChange}
                                    onBlur={handleBlur("match_no")}
                                    placeholder="e.g. M-001"
                                />
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => {
                                        setManualMatchNo(false);
                                        setFormData((prev) => ({ ...prev, match_no: suggestedMatchNo || "M-001" }));
                                    }}
                                    title={`Auto-fill ${suggestedMatchNo || "M-001"}`}
                                >
                                    {suggestedMatchNo || "M-001"}
                                </button>
                            </div>
                            <FormError error={fieldErrors.match_no} />
                        </div>

                        <div className="col-md-3 mb-3">
                            <label className="form-label" htmlFor="match_type">Match Type <span className="text-danger ms-1">*</span></label>
                            <select
                                id="match_type"
                                name="match_type"
                                className="form-select"
                                value={formData.match_type}
                                onChange={handleChange}
                            >
                                {MATCH_TYPES.map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                ))}
                            </select>
                        </div>

                        <div className="col-md-3 mb-3">
                            <label className="form-label" htmlFor="overs">
                                Overs <span className="text-danger ms-1">*</span>
                            </label>
                            <input
                                id="overs"
                                type="number"
                                min="1"
                                max="100"
                                name="overs"
                                className={`form-control ${fieldErrors.overs ? "is-invalid border-danger" : ""}`}
                                value={formData.overs}
                                onChange={handleChange}
                                onBlur={handleBlur("overs")}
                                placeholder="e.g. 20 (T20), 50 (ODI)"
                            />
                            <FormError error={fieldErrors.overs} />
                            <div className="form-text">Allotted match overs.</div>
                        </div>

                        <div className="col-md-3 mb-3">
                            <label className="form-label">Status</label>
                            <select
                                name="status"
                                className="form-select"
                                value={formData.status}
                                onChange={handleChange}
                            >
                                {MATCH_STATUSES.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="row">
                        <div className={formData.match_type === "Tournament" ? "col-md-4 mb-3" : "col-md-6 mb-3"}>
                            <label className="form-label">Academy</label>
                            <select
                                name="academy_id"
                                className="form-select"
                                value={academyValue}
                                onChange={handleChange}
                                disabled={!isSuper}
                            >
                                <option value="">Choose Academy</option>
                                {academies.map((academy) => (
                                    <option key={academy.id} value={academy.id}>{academy.academy_name}</option>
                                ))}
                            </select>
                        </div>

                        <div className={formData.match_type === "Tournament" ? "col-md-4 mb-3" : "col-md-6 mb-3"}>
                            <label className="form-label">Branch</label>
                            <select
                                name="branch_id"
                                className="form-select"
                                value={branchValue}
                                onChange={handleChange}
                                disabled={me.role === ROLES.BRANCH}
                            >
                                <option value="">Choose Branch</option>
                                {branchOptions.map((branch) => (
                                    <option key={branch.id} value={branch.id}>
                                        {branch.branch_name}
                                    </option>
                                ))}
                            </select>
                            <div className="form-text">Must belong to the selected academy.</div>
                        </div>

                        {formData.match_type === "Tournament" && (
                            <div className="col-md-4 mb-3">
                                <label className="form-label">Tournament</label>
                                <select
                                    name="tournament_id"
                                    className="form-select"
                                    value={formData.tournament_id}
                                    onChange={handleChange}
                                >
                                    <option value="">Choose Tournament</option>
                                    {tournamentOptions.map((tournament) => (
                                        <option key={tournament.id} value={tournament.id}>
                                            {tournament.tournament_name}{tournament.tournament_code ? ` (${tournament.tournament_code})` : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div className="row">
                        <div className="col-md-6 mb-3">
                            <label className="form-label" htmlFor="team_a_id">Team A <span className="text-danger ms-1">*</span></label>
                            <select
                                id="team_a_id"
                                name="team_a_id"
                                className={`form-select ${fieldErrors.team_a_id ? "is-invalid border-danger" : ""}`}
                                value={formData.team_a_id}
                                onChange={handleChange}
                                onBlur={handleBlur("team_a_id")}
                            >
                                <option value="">Choose Team A</option>
                                {teamOptions.map((team) => (
                                    <option key={team.id} value={team.id}>
                                        {team.team_name}{team.team_code ? ` (${team.team_code})` : ""}
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.team_a_id} />
                        </div>

                        <div className="col-md-6 mb-3">
                            <label className="form-label" htmlFor="team_b_id">Team B <span className="text-danger ms-1">*</span></label>
                            <select
                                id="team_b_id"
                                name="team_b_id"
                                className={`form-select ${fieldErrors.team_b_id ? "is-invalid border-danger" : ""}`}
                                value={formData.team_b_id}
                                onChange={handleChange}
                                onBlur={handleBlur("team_b_id")}
                            >
                                <option value="">Choose Team B</option>
                                {teamBOptions.map((team) => (
                                    <option key={team.id} value={team.id}>
                                        {team.team_name}{team.team_code ? ` (${team.team_code})` : ""}
                                    </option>
                                ))}
                            </select>
                            <FormError error={fieldErrors.team_b_id} />
                        </div>
                    </div>

                    <div className="row">
                        <div className="col-md-6 mb-3">
                            <label className="form-label" htmlFor="match_fee">
                                Match Fee (₹) {isAcademyTeamInvolved && <span className="text-danger ms-1">*</span>}
                            </label>
                            <input
                                id="match_fee"
                                type="number"
                                min="0"
                                step="0.01"
                                name="match_fee"
                                className={`form-control ${fieldErrors.match_fee ? "is-invalid border-danger" : ""}`}
                                value={formData.match_fee}
                                onChange={handleChange}
                                onBlur={handleBlur("match_fee")}
                                placeholder="e.g. 500"
                            />
                            <FormError error={fieldErrors.match_fee} />
                            <div className="form-text">
                                {isAcademyTeamInvolved
                                    ? `Per-player match fee for this ${formData.match_type} match (required because an academy/branch team is participating).`
                                    : `Per-player match fee for this ${formData.match_type} match (auto-populates when adding academy players).`}
                            </div>
                        </div>
                    </div>

                    <div className="row">
                        <div className={(formData.booking_id || isExternalSource) ? "col-md-4 mb-3" : "col-md-12 mb-3"}>
                            <label className="form-label" htmlFor="match_date">Match Date <span className="text-danger ms-1">*</span></label>
                            <input
                                id="match_date"
                                type="date"
                                name="match_date"
                                className={`form-control ${fieldErrors.match_date ? "is-invalid border-danger" : ""}`}
                                value={formData.match_date}
                                onChange={handleChange}
                                onBlur={handleBlur("match_date")}
                            />
                            <FormError error={fieldErrors.match_date} />
                        </div>

                        {(formData.booking_id || isExternalSource) && (
                            <div className="col-md-4 mb-3">
                                <label className="form-label" htmlFor="match_time">
                                    Start Time {isExternalSource && <span className="text-danger ms-1">*</span>}
                                </label>
                                <input
                                    id="match_time"
                                    type="time"
                                    name="match_time"
                                    className={`form-control ${fieldErrors.match_time ? "is-invalid border-danger" : ""}`}
                                    value={formData.match_time}
                                    onChange={handleChange}
                                />
                                <FormError error={fieldErrors.match_time} />
                            </div>
                        )}

                        {isExternalSource && (
                            <div className="col-md-4 mb-3">
                                <label className="form-label" htmlFor="match_end_time">
                                    End Time <span className="text-danger ms-1">*</span>
                                </label>
                                <input
                                    id="match_end_time"
                                    type="time"
                                    name="match_end_time"
                                    className={`form-control ${fieldErrors.match_end_time ? "is-invalid border-danger" : ""}`}
                                    value={formData.match_end_time}
                                    onChange={handleChange}
                                />
                                <FormError error={fieldErrors.match_end_time} />
                            </div>
                        )}
                    </div>

                    <div className="mb-3 p-3 rounded border bg-light">
                        <label className="form-label fw-semibold d-block mb-2">Ground Selection Mode</label>
                        <div className="d-flex flex-wrap gap-3 align-items-center">
                            <div className="form-check">
                                <input
                                    className="form-check-input"
                                    type="radio"
                                    name="ground_source"
                                    id="ground_source_own"
                                    value="own"
                                    checked={!isExternalSource}
                                    onChange={() =>
                                        setFormData((prev) => ({
                                            ...prev,
                                            ground_source: "own",
                                            external_ground_id: "",
                                        }))
                                    }
                                />
                                <label className="form-check-label fw-medium" htmlFor="ground_source_own">
                                    Own Academy Ground
                                </label>
                            </div>
                            <div className="form-check">
                                <input
                                    className="form-check-input"
                                    type="radio"
                                    name="ground_source"
                                    id="ground_source_external"
                                    value="external"
                                    checked={isExternalSource}
                                    onChange={() =>
                                        setFormData((prev) => ({
                                            ...prev,
                                            ground_source: "external",
                                            ground_id: "",
                                            booking_id: "",
                                            match_time: prev.match_time || "09:00",
                                            match_end_time: prev.match_end_time || "13:00",
                                        }))
                                    }
                                />
                                <label className="form-check-label fw-medium" htmlFor="ground_source_external">
                                    External Ground (Centralized CST Sports Directory)
                                </label>
                            </div>
                            {isEdit && existingExternalMeta?.booking_status && (
                                <span className={`badge ms-auto ${getExternalBookingBadgeClass(existingExternalMeta.booking_status)}`}>
                                    Ground Booking Status: {existingExternalMeta.booking_status}
                                    {existingExternalMeta.booking_reference ? ` (${existingExternalMeta.booking_reference})` : ""}
                                </span>
                            )}
                        </div>
                    </div>

                    {isExternalSource ? (
                        <div className="mb-3 p-3 border rounded">
                            <div className="row g-3 align-items-end">
                                <div className="col-md-8">
                                    <label className="form-label fw-semibold" htmlFor="external_ground_id">
                                        External Ground <span className="text-danger ms-1">*</span>
                                    </label>
                                    <select
                                        id="external_ground_id"
                                        name="external_ground_id"
                                        className={`form-select ${fieldErrors.external_ground_id ? "is-invalid border-danger" : ""}`}
                                        value={formData.external_ground_id}
                                        onChange={handleChange}
                                    >
                                        <option value="">
                                            {externalGrounds.length > 0 ? "Choose External Ground" : "No active external grounds available"}
                                        </option>
                                        {externalGrounds.map((eg) => (
                                            <option key={eg.id} value={eg.id}>
                                                {eg.ground_name} ({eg.ground_type}) — {eg.city || eg.address} · ₹{Number(eg.match_charges || eg.ground_charges || 0).toLocaleString("en-IN")}
                                            </option>
                                        ))}
                                    </select>
                                    <FormError error={fieldErrors.external_ground_id} />
                                </div>
                                <div className="col-md-4">
                                    <button
                                        type="button"
                                        className="btn btn-outline-primary w-100"
                                        onClick={runExternalAvailabilityCheck}
                                        disabled={extAvailLoading}
                                    >
                                        {extAvailLoading ? "Checking Availability..." : "Check Availability"}
                                    </button>
                                </div>
                            </div>

                            {selectedExternalGround && (
                                <div className="mt-3 p-2 bg-light rounded border small">
                                    <div className="fw-bold">{selectedExternalGround.ground_name} ({selectedExternalGround.ground_code})</div>
                                    <div className="text-muted">Address: {selectedExternalGround.address}{selectedExternalGround.city ? `, ${selectedExternalGround.city}` : ""}</div>
                                    <div className="mt-1 d-flex flex-wrap gap-3">
                                        <span><strong>Type:</strong> {selectedExternalGround.ground_type}{selectedExternalGround.pitch_type ? ` / ${selectedExternalGround.pitch_type}` : ""}</span>
                                        <span><strong>Facilities:</strong> {selectedExternalGround.facilities || "Standard"}</span>
                                        <span><strong>Charges:</strong> Match ₹{Number(selectedExternalGround.match_charges || selectedExternalGround.ground_charges || 0).toLocaleString("en-IN")} · Hourly ₹{Number(selectedExternalGround.hourly_charges || 0).toLocaleString("en-IN")}</span>
                                    </div>
                                </div>
                            )}

                            {extAvailError && (
                                <div className="alert alert-warning mt-3 mb-0 py-2 small">{extAvailError}</div>
                            )}

                            {externalAvailability && (
                                externalAvailability.available ? (
                                    <div className="alert alert-success mt-3 mb-0">
                                        <div className="fw-bold">Ground Available — {externalAvailability.message}</div>
                                        <div className="small mt-1">
                                            <div><strong>Selected Date:</strong> {formatDateShort(externalAvailability.selected_slot?.booking_date)}</div>
                                            <div><strong>Available Time Slot:</strong> {formatTime12h(externalAvailability.selected_slot?.start_time)} – {formatTime12h(externalAvailability.selected_slot?.end_time)}</div>
                                            <div><strong>Ground Charges:</strong> Match ₹{Number(externalAvailability.charges?.match_charges || externalAvailability.charges?.ground_charges || 0).toLocaleString("en-IN")} · Hourly ₹{Number(externalAvailability.charges?.hourly_charges || 0).toLocaleString("en-IN")}</div>
                                            <div className="text-muted mt-1">Submitting this match will create an External Ground Booking Request with initial status <strong>Pending</strong> for Super Admin approval.</div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="alert alert-danger mt-3 mb-0">
                                        <div className="fw-bold">{externalAvailability.message}</div>
                                        {externalAvailability.conflict && (
                                            <div className="small mt-2">
                                                <div><strong>Ground:</strong> {externalAvailability.conflict.ground_name}</div>
                                                <div><strong>Date:</strong> {formatDateShort(externalAvailability.conflict.booking_date)}</div>
                                                <div><strong>Time:</strong> {formatTime12h(externalAvailability.conflict.start_time)} – {formatTime12h(externalAvailability.conflict.end_time)}</div>
                                                <div><strong>Status:</strong> {externalAvailability.conflict.booking_status}</div>
                                                <div>
                                                    <strong>Booked By:</strong> {externalAvailability.conflict.academy_name || "Another Academy"}
                                                    {externalAvailability.conflict.branch_name ? ` – ${externalAvailability.conflict.branch_name}` : ""}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )
                            )}
                        </div>
                    ) : (
                    <div className="row">
                        <div className="col-md-6 mb-3">
                            <label className="form-label">Ground</label>
                            <select
                                name="ground_id"
                                className="form-select"
                                value={formData.ground_id}
                                onChange={handleChange}
                                disabled={!formData.match_date || groundOptions.length === 0}
                            >
                                <option value="">
                                    {!formData.match_date ? "Choose match date first" : groundOptions.length ? "Choose Ground" : "No grounds available"}
                                </option>
                                {groundOptions.map((ground) => (
                                    <option key={ground.id} value={ground.id}>{ground.ground_name}</option>
                                ))}
                            </select>
                            {groundUnavailable && (
                                <div className="text-danger small mt-1" role="alert">
                                    Not available ground for selected date. This ground already has a booking.
                                </div>
                            )}
                        </div>

                        <div className="col-md-6 mb-3">
                            <label className="form-label">Ground Booking</label>
                            <select
                                name="booking_id"
                                className="form-select"
                                value={formData.booking_id}
                                onChange={handleChange}
                                disabled={!formData.match_date || bookingsLoading || bookingOptions.length === 0}
                            >
                                <option value="">
                                    {!formData.match_date
                                        ? "Choose match date first"
                                        : bookingsLoading
                                            ? "Loading bookings..."
                                            : bookingOptions.length
                                                ? "Choose booking"
                                                : "No bookings for this date"}
                                </option>
                                {isEdit && formData.booking_id && !bookingOptions.some((booking) => Number(booking.id) === Number(formData.booking_id)) && (
                                    <option value={formData.booking_id}>Current booking #{formData.booking_id}</option>
                                )}
                                {bookingOptions.map((booking) => (
                                    <option key={booking.id} value={booking.id}>
                                        {booking.booking_no || `Booking #${booking.id}`} - {booking.ground_name} - {String(booking.booking_date).slice(0, 10)}
                                    </option>
                                ))}
                            </select>
                            <div className="form-text">Choose a booking to use its ground, or leave empty.</div>
                            {formData.match_date && formData.ground_id && !formData.booking_id && !bookingsLoading && !groundUnavailable && (
                                <button
                                    type="button"
                                    className="btn btn-outline-primary btn-sm mt-2"
                                    onClick={() => setShowBookingModal(true)}
                                >
                                    Create Ground Booking
                                </button>
                            )}
                        </div>
                    </div>
                    )}

                    <div className="row">
                        <div className="col-md-6 mb-3">
                            <label className="form-label">Toss Winner</label>
                            <select
                                name="toss_winner"
                                className="form-select"
                                value={formData.toss_winner}
                                onChange={handleChange}
                                disabled={!teamsEntered && !formData.toss_winner}
                            >
                                <option value="">Not decided</option>
                                <option value="A">{teamAName ? `Team A (${teamAName})` : "Team A"}</option>
                                <option value="B">{teamBName ? `Team B (${teamBName})` : "Team B"}</option>
                            </select>
                            {!teamsEntered && !formData.toss_winner && (
                                <div className="form-text">Enter both team IDs first.</div>
                            )}
                        </div>

                        <div className="col-md-6 mb-3">
                            <label className="form-label">Toss Decision</label>
                            <select
                                name="toss_decision"
                                className="form-select"
                                value={formData.toss_decision}
                                onChange={handleChange}
                                disabled={!formData.toss_winner}
                            >
                                <option value="">Not decided</option>
                                <option value="Bat">Bat</option>
                                <option value="Bowl">Bowl</option>
                            </select>
                        </div>
                    </div>

                    <div className="mb-3">
                        <label className="form-label">Remarks</label>
                        <textarea
                            name="remarks"
                            className="form-control"
                            rows={3}
                            value={formData.remarks}
                            onChange={handleChange}
                            placeholder="Enter remarks"
                        />
                    </div>

                    <div className="d-flex gap-2">
                        <button type="submit" className="btn btn-primary" disabled={loading || groundUnavailable || extSlotUnavailable}>
                            {loading ? "Saving..." : isEdit ? "Update Match" : "Add Match"}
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

            {showBookingModal && typeof document !== "undefined" && createPortal(
                <>
                    <div className="modal-backdrop show" onClick={() => setShowBookingModal(false)} />
                    <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="match-booking-title">
                        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl ground-booking-modal-dialog">
                            <div className="modal-content ground-booking-modal">
                                <div className="modal-header">
                                    <h5 className="modal-title" id="match-booking-title">Create Ground Booking</h5>
                                    <button
                                        type="button"
                                        className="btn-close"
                                        aria-label="Close"
                                        onClick={() => setShowBookingModal(false)}
                                    />
                                </div>
                                <div className="modal-body ground-booking-modal-body">
                                    <Suspense fallback={<div className="text-center py-4">Loading booking form...</div>}>
                                        <GroundBookingForm
                                            embedded
                                            tournaments={tournamentOptions}
                                            initialValues={{
                                                ground_id: formData.ground_id,
                                                booking_date: formData.match_date,
                                                match_id: id || "",
                                                tournament_id: formData.tournament_id,
                                            }}
                                            onCancel={() => setShowBookingModal(false)}
                                            onCreated={(booking) => {
                                                setFormData((prev) => ({ ...prev, booking_id: String(booking.id) }));
                                                setBookingsReload((count) => count + 1);
                                                setShowBookingModal(false);
                                            }}
                                        />
                                    </Suspense>
                                </div>
                            </div>
                        </div>
                    </div>
                </>,
                document.body
            )}
        </div>
    );
}
