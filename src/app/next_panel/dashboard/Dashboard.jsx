"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    Activity,
    ArrowRight,
    Award,
    Calendar,
    CheckCircle2,
    Clock,
    CreditCard,
    DollarSign,
    Layers,
    Receipt,
    TrendingUp,
    UserCheck,
    Users,
    Shield,
    Sparkles,
} from "lucide-react";
import { useUser } from "../components/UserContext";
import UmpireDashboard from "./UmpireDashboard";

export default function Dashboard() {
    const { user } = useUser();
    const [stats, setStats] = useState({
        playersCount: 0,
        batchesCount: 0,
        trainingsCount: 0,
        matrixStats: null,
    });
    const [loading, setLoading] = useState(true);

    // Auto-redirect players to their dedicated Player Dashboard
    useEffect(() => {
        if (user) {
            const userTypeStr = String(user.user_type || user.role || "").trim().toLowerCase();
            if (userTypeStr.includes("player") || userTypeStr === "7") {
                window.location.replace("/next_panel/player-dashboard");
            }
        }
    }, [user]);

    const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Admin";
    const currentYear = new Date().getFullYear();

    const userTypeStr = String(user?.user_type || "").trim().toLowerCase();
    const isCoach = userTypeStr.includes("coach");
    const isAccountant = userTypeStr.includes("account");
    const isBranchAdmin = userTypeStr.includes("branch");
    const isAcademyAdmin = userTypeStr.includes("academy");
    const isUmpire = Boolean(
        user?.isUmpire ||
        userTypeStr.includes("umpire") ||
        String(user?.role || user?.role_name || "").toLowerCase().includes("umpire")
    );

    useEffect(() => {
        if (isUmpire) {
            setLoading(false);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const [playersRes, batchesRes, trainingRes, matrixRes] = await Promise.all([
                    fetch("/api/admission-players?status=1&limit=1").catch(() => null),
                    fetch("/api/batches?status=1&limit=1").catch(() => null),
                    fetch("/api/individual-training?status=Active&limit=1").catch(() => null),
                    fetch(`/api/player-program-fees/matrix?year=${currentYear}`).catch(() => null),
                ]);

                const [pJson, bJson, tJson, mJson] = await Promise.all([
                    playersRes ? playersRes.json().catch(() => ({})) : {},
                    batchesRes ? batchesRes.json().catch(() => ({})) : {},
                    trainingRes ? trainingRes.json().catch(() => ({})) : {},
                    matrixRes ? matrixRes.json().catch(() => ({})) : {},
                ]);

                if (!cancelled) {
                    setStats({
                        playersCount: pJson?.pagination?.total || pJson?.data?.length || 0,
                        batchesCount: bJson?.count || bJson?.data?.length || 0,
                        trainingsCount: tJson?.pagination?.total || tJson?.data?.length || 0,
                        matrixStats: mJson?.stats || null,
                    });
                }
            } catch (err) {
                console.error("Dashboard stats error:", err);
            } finally {
                setLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [currentYear]);

    if (isUmpire) {
        return <UmpireDashboard user={user} />;
    }

    return (
        <div className="container-fluid">
            {/* Hero Welcome Banner (CST Unified Brand Theme) */}
            <div
                className="card border-0 text-white mb-3 shadow-sm overflow-hidden"
                style={{
                    background: "linear-gradient(135deg, #071E26 0%, #063D43 58%, #00A88F 100%)",
                    borderRadius: "16px",
                }}
            >
                <div className="card-body p-4 position-relative">
                    <div className="row align-items-center justify-content-between g-3">
                        <div className="col-lg-8">
                            <div className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill mb-3" style={{ background: "rgba(255, 255, 255, 0.14)", border: "1px solid rgba(255, 255, 255, 0.16)", backdropFilter: "blur(4px)" }}>
                                <Sparkles size={14} className="text-warning" />
                                <span className="small fw-semibold text-white">
                                    {user?.academy_name && !user?.isSuperAdmin ? `${user.academy_name} • ` : ""}
                                    {isCoach ? "Coach Workspace Portal" : isAccountant ? "Accounts & Finance Portal" : isBranchAdmin ? "Branch Admin Portal" : isAcademyAdmin ? "Academy Admin Portal" : "CST Pro Cricket Academy Workspace"}
                                </span>
                            </div>
                            <h2 className="display-6 fw-bold mb-2 text-white" style={{ letterSpacing: "-0.02em" }}>
                                Welcome back, {displayName}!
                            </h2>
                            <p className="mb-4" style={{ maxWidth: "620px", fontSize: "0.95rem", color: "rgba(255, 255, 255, 0.8)" }}>
                                {user?.academy_name && !user?.isSuperAdmin
                                    ? `Welcome to ${user.academy_name}${user?.branch_name ? ` (${user.branch_name})` : ""}. Monitor player admissions, coaching batch assignments, 1:1 training schedules, and track operations in real-time.`
                                    : (isCoach
                                        ? "Manage your assigned batches, view enrolled players, record attendance, and monitor players with pending or partial fee dues."
                                        : isAccountant
                                        ? "Track player program fee invoices, monthly collection matrices, ground payments, and fee receipts in real-time."
                                        : isBranchAdmin
                                        ? "Manage your branch batches, players, ground bookings, and fee statuses seamlessly."
                                        : "Monitor player admissions, coaching batch assignments, 1:1 training schedules, and track monthly fee collections in real-time.")}
                            </p>
                            <div className="d-flex flex-wrap gap-2">
                                {isCoach ? (
                                    <>
                                        <Link
                                            href="/next_panel/batches"
                                            className="btn btn-light fw-bold text-dark px-3 py-2 shadow-sm d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Layers size={16} /> My Batches
                                        </Link>
                                        <Link
                                            href="/next_panel/batch-players"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Users size={16} /> My Players
                                        </Link>
                                        <Link
                                            href="/next_panel/player-attendance"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <UserCheck size={16} /> Attendance
                                        </Link>
                                        <Link
                                            href="/next_panel/player-program-fees"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <CreditCard size={16} /> Fee Dues
                                        </Link>
                                    </>
                                ) : isAccountant ? (
                                    <>
                                        <Link
                                            href="/next_panel/player-fees-matrix"
                                            className="btn btn-light fw-bold text-dark px-3 py-2 shadow-sm d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Calendar size={16} /> Fees Matrix ({currentYear})
                                        </Link>
                                        <Link
                                            href="/next_panel/player-program-fees"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Receipt size={16} /> Program Fees
                                        </Link>
                                        <Link
                                            href="/next_panel/player-payments"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <CheckCircle2 size={16} /> Receipts
                                        </Link>
                                    </>
                                ) : (
                                    <>
                                        <Link
                                            href="/next_panel/player-fees-matrix"
                                            className="btn btn-light fw-bold text-dark px-3 py-2 shadow-sm d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Calendar size={16} /> Fees Matrix ({currentYear})
                                        </Link>
                                        <Link
                                            href="/next_panel/individual-training"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Activity size={16} /> 1:1 Training
                                        </Link>
                                        <Link
                                            href="/next_panel/admission-players"
                                            className="btn btn-outline-light px-3 py-2 d-inline-flex align-items-center gap-2"
                                            style={{ borderRadius: "8px" }}
                                        >
                                            <Users size={16} /> Players
                                        </Link>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="col-lg-4 d-none d-lg-flex justify-content-end">
                            <div
                                className="p-3 bg-white rounded-4 shadow d-inline-flex flex-column align-items-center text-center"
                                style={{ maxWidth: "210px", border: "1px solid rgba(255, 255, 255, 0.9)" }}
                            >
                                <img
                                    src="/images/website/CSTCricketAcademyLogo.png"
                                    alt={user?.academy_name || "CST Sports"}
                                    className="img-fluid"
                                    style={{ maxHeight: "76px" }}
                                />
                                {user?.academy_name && !user?.isSuperAdmin && (
                                    <div className="text-dark small fw-bold mt-2 text-truncate w-100" style={{ fontSize: "var(--fs-sm)" }}>
                                        {user.academy_name}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Quick Metrics KPI Cards */}
            <div className="row g-2 g-md-3 mb-3">
                <div className="col-6 col-xl-3">
                    <div className="card h-100 border-0 shadow-sm" style={{ borderLeft: "4px solid #071E26" }}>
                        <div className="card-body p-3 p-md-4 d-flex flex-column justify-content-between">
                            <div className="d-flex justify-content-between align-items-start gap-2 gap-md-3">
                                <div className="min-w-0">
                                    <span className="fw-semibold text-uppercase d-block" style={{ fontSize: "0.7rem", letterSpacing: "0.05em", color: "#5b6b70" }}>Admitted Players</span>
                                    <h3 className="fw-bold mt-2 mb-0" style={{ color: "#071E26", fontVariantNumeric: "tabular-nums" }}>
                                        {loading ? <span className="spinner-border spinner-border-sm text-muted" role="status" /> : stats.playersCount}
                                    </h3>
                                </div>
                                <div className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0" style={{ width: "36px", height: "36px", background: "rgba(7, 30, 38, 0.08)", color: "#071E26" }}>
                                    <Users size={18} />
                                </div>
                            </div>
                            <div className="mt-2 mt-md-3 small">
                                <Link href="/next_panel/admission-players" className="text-decoration-none fw-semibold d-inline-flex align-items-center gap-1" style={{ color: "#071E26" }}>
                                    Manage players <ArrowRight size={13} />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="col-6 col-xl-3">
                    <div className="card h-100 border-0 shadow-sm" style={{ borderLeft: "4px solid #063D43" }}>
                        <div className="card-body p-3 p-md-4 d-flex flex-column justify-content-between">
                            <div className="d-flex justify-content-between align-items-start gap-2 gap-md-3">
                                <div className="min-w-0">
                                    <span className="fw-semibold text-uppercase d-block" style={{ fontSize: "0.7rem", letterSpacing: "0.05em", color: "#5b6b70" }}>Training Batches</span>
                                    <h3 className="fw-bold mt-2 mb-0" style={{ color: "#063D43", fontVariantNumeric: "tabular-nums" }}>
                                        {loading ? <span className="spinner-border spinner-border-sm text-muted" role="status" /> : stats.batchesCount}
                                    </h3>
                                </div>
                                <div className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0" style={{ width: "36px", height: "36px", background: "rgba(6, 61, 67, 0.1)", color: "#063D43" }}>
                                    <Layers size={18} />
                                </div>
                            </div>
                            <div className="mt-2 mt-md-3 small">
                                <Link href="/next_panel/batches" className="text-decoration-none fw-semibold d-inline-flex align-items-center gap-1" style={{ color: "#063D43" }}>
                                    View batches <ArrowRight size={13} />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="col-6 col-xl-3">
                    <div className="card h-100 border-0 shadow-sm" style={{ borderLeft: "4px solid #00A88F" }}>
                        <div className="card-body p-3 p-md-4 d-flex flex-column justify-content-between">
                            <div className="d-flex justify-content-between align-items-start gap-2 gap-md-3">
                                <div className="min-w-0">
                                    <span className="fw-semibold text-uppercase d-block" style={{ fontSize: "0.7rem", letterSpacing: "0.05em", color: "#5b6b70" }}>{currentYear} Fees Collected</span>
                                    <h3 className="fw-bold mt-2 mb-0" style={{ color: "#00A88F", fontVariantNumeric: "tabular-nums" }}>
                                        {loading ? <span className="spinner-border spinner-border-sm text-muted" role="status" /> : `₹${Number(stats.matrixStats?.totalYearPaid || 0).toLocaleString("en-IN")}`}
                                    </h3>
                                </div>
                                <div className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0" style={{ width: "36px", height: "36px", background: "rgba(0, 168, 143, 0.12)", color: "#00A88F" }}>
                                    <CheckCircle2 size={18} />
                                </div>
                            </div>
                            <div className="mt-2 mt-md-3 small">
                                <Link href="/next_panel/player-payments" className="text-decoration-none fw-semibold d-inline-flex align-items-center gap-1" style={{ color: "#00A88F" }}>
                                    View receipts <ArrowRight size={13} />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="col-6 col-xl-3">
                    <div className="card h-100 border-0 shadow-sm" style={{ borderLeft: "4px solid #E51E3A" }}>
                        <div className="card-body p-3 p-md-4 d-flex flex-column justify-content-between">
                            <div className="d-flex justify-content-between align-items-start gap-2 gap-md-3">
                                <div className="min-w-0">
                                    <span className="fw-semibold text-uppercase d-block" style={{ fontSize: "0.7rem", letterSpacing: "0.05em", color: "#5b6b70" }}>{currentYear} Outstanding Due</span>
                                    <h3 className="fw-bold mt-2 mb-0" style={{ color: "#E51E3A", fontVariantNumeric: "tabular-nums" }}>
                                        {loading ? <span className="spinner-border spinner-border-sm text-muted" role="status" /> : `₹${Number(stats.matrixStats?.totalYearDue || 0).toLocaleString("en-IN")}`}
                                    </h3>
                                </div>
                                <div className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0" style={{ width: "36px", height: "36px", background: "rgba(229, 30, 58, 0.1)", color: "#E51E3A" }}>
                                    <Clock size={18} />
                                </div>
                            </div>
                            <div className="mt-2 mt-md-3 small">
                                <Link href="/next_panel/player-fees-matrix" className="text-decoration-none fw-semibold d-inline-flex align-items-center gap-1" style={{ color: "#E51E3A" }}>
                                    Open fees matrix <ArrowRight size={13} />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Quick Actions & Navigation Grid */}
            <div className="card border-0 shadow-sm mb-0">
                <div className="card-header bg-white py-3">
                    <h5 className="mb-0 fw-bold" style={{ color: "#071E26" }}>Quick Management Hub</h5>
                    <small className="text-muted">Frequently used academy operations and direct portals</small>
                </div>
                <div className="card-body p-3 p-md-4">
                    <div className="row g-3">
                        <div className="col-6 col-md-4 col-lg-3">
                            <Link href="/next_panel/player-fees-matrix" className="text-decoration-none text-dark d-block p-3 rounded-3 border h-100 hover-card" style={{ backgroundColor: "#F7F6F2" }}>
                                <div className="p-2 rounded-2 text-white d-inline-flex align-items-center justify-content-center mb-2" style={{ backgroundColor: "#071E26" }}>
                                    <Calendar size={18} />
                                </div>
                                <div className="fw-bold mb-1" style={{ color: "#071E26" }}>Fees Matrix</div>
                                <div className="text-muted small">Yearly monthly fees sheet (Jan–Dec)</div>
                            </Link>
                        </div>

                        <div className="col-6 col-md-4 col-lg-3">
                            <Link href="/next_panel/individual-training" className="text-decoration-none text-dark d-block p-3 rounded-3 border h-100 hover-card" style={{ backgroundColor: "#F7F6F2" }}>
                                <div className="p-2 rounded-2 text-white d-inline-flex align-items-center justify-content-center mb-2" style={{ backgroundColor: "#00A88F" }}>
                                    <Activity size={18} />
                                </div>
                                <div className="fw-bold mb-1" style={{ color: "#071E26" }}>1:1 Training</div>
                                <div className="text-muted small">Dedicated personal coach allotment</div>
                            </Link>
                        </div>

                        <div className="col-6 col-md-4 col-lg-3">
                            <Link href="/next_panel/batch-coaches" className="text-decoration-none text-dark d-block p-3 rounded-3 border h-100 hover-card" style={{ backgroundColor: "#F7F6F2" }}>
                                <div className="p-2 rounded-2 text-white d-inline-flex align-items-center justify-content-center mb-2" style={{ backgroundColor: "#063D43" }}>
                                    <UserCheck size={18} />
                                </div>
                                <div className="fw-bold mb-1" style={{ color: "#071E26" }}>Batch Coaches</div>
                                <div className="text-muted small">Assign Head & Specialist coaches</div>
                            </Link>
                        </div>

                        <div className="col-6 col-md-4 col-lg-3">
                            <Link href="/next_panel/admission-players" className="text-decoration-none text-dark d-block p-3 rounded-3 border h-100 hover-card" style={{ backgroundColor: "#F7F6F2" }}>
                                <div className="p-2 rounded-2 text-white d-inline-flex align-items-center justify-content-center mb-2" style={{ backgroundColor: "#00A88F" }}>
                                    <Users size={18} />
                                </div>
                                <div className="fw-bold mb-1" style={{ color: "#071E26" }}>Admissions</div>
                                <div className="text-muted small">Register players & track programs</div>
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            <style jsx>{`
                .hover-card {
                    transition: all 0.2s ease;
                    border-color: rgba(7, 30, 38, 0.08) !important;
                }
                .hover-card:hover {
                    transform: translateY(-2px);
                    background-color: #ffffff !important;
                    box-shadow: 0 8px 20px rgba(7, 30, 38, 0.08);
                    border-color: #00A88F !important;
                }
            `}</style>
        </div>
    );
}
