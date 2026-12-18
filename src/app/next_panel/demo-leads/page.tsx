"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Mail,
  Phone,
  MapPin,
  Search,
  RefreshCw,
  Building2,
  Users,
  Calendar,
} from "lucide-react";
import { useUser } from "../components/UserContext";

interface DemoLeadRow {
  id: number;
  contact_name: string;
  academy_name: string;
  owner_name: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  sport_type: string;
  player_count: string;
  message: string | null;
  lead_status: string;
  created_at: string;
}

const STATUS_OPTIONS = [
  "New",
  "Contacted",
  "Demo Scheduled",
  "Converted",
  "Closed",
];

function getStatusBadgeClass(status: string) {
  switch (status) {
    case "New":
      return "bg-primary-subtle text-primary border border-primary-subtle";
    case "Contacted":
      return "bg-info-subtle text-info-emphasis border border-info-subtle";
    case "Demo Scheduled":
      return "bg-warning-subtle text-warning-emphasis border border-warning-subtle";
    case "Converted":
      return "bg-success-subtle text-success border border-success-subtle";
    default:
      return "bg-secondary-subtle text-secondary border border-secondary-subtle";
  }
}

export default function DemoLeadsPage() {
  const { user } = useUser() as {
    user: { user_type?: string; role_name?: string } | null;
  };
  const [leads, setLeads] = useState<DemoLeadRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [totalAll, setTotalAll] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/demo-leads?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to load demo enquiries.");
      }
      setLeads(Array.isArray(json.data) ? json.data : []);
      setCounts(json.counts || {});
      setTotalAll(Number(json.totalAll || 0));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load demo enquiries."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  const handleStatusChange = async (id: number, nextStatus: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch("/api/demo-leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, lead_status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Status update failed.");
      }
      await loadLeads();
    } catch (err) {
      alert(
        err instanceof Error ? err.message : "Failed to update lead status."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  if (
    user &&
    !String(user.user_type || "")
      .toLowerCase()
      .includes("super")
  ) {
    return (
      <div className="container-fluid py-4">
        <div className="alert alert-danger">
          Only Super Admin can view B2B SaaS Demo Enquiries.
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid py-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1 text-dark">
            Website Demo Enquiries (SaaS Leads)
          </h4>
          <p className="text-muted small mb-0">
            View and follow up on demo requests submitted on cstsports.in (`cst_demo_leads`).
          </p>
        </div>
        <button
          type="button"
          className="btn btn-dark btn-sm d-inline-flex align-items-center gap-2 px-3"
          onClick={loadLeads}
          disabled={loading}
        >
          <RefreshCw size={15} />
          <span>Refresh Leads</span>
        </button>
      </div>

      {/* Pipeline Summary Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl-2">
          <div className="card border-0 shadow-sm p-3 h-100">
            <div className="small text-muted fw-semibold">Total Leads</div>
            <div className="fs-4 fw-bold text-dark">{totalAll}</div>
          </div>
        </div>
        {STATUS_OPTIONS.map((st) => (
          <div key={st} className="col-6 col-md-4 col-xl-2">
            <div className="card border-0 shadow-sm p-3 h-100">
              <div className="small text-muted fw-semibold">{st}</div>
              <div className="fs-4 fw-bold text-dark">{counts[st] || 0}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-md-5">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white">
                <Search size={15} />
              </span>
              <input
                type="search"
                className="form-control"
                placeholder="Search contact name, academy, owner, mobile, email, city, sport..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="col-md-3">
            <select
              className="form-select form-select-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-4 text-md-end small text-muted">
            Showing {leads.length} lead(s)
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Leads Table */}
      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0" style={{ fontSize: "13.5px" }}>
            <thead className="table-light">
              <tr>
                <th>#ID</th>
                <th>Contact Name</th>
                <th>Academy &amp; Owner</th>
                <th>Contact Details</th>
                <th>Location</th>
                <th>Sport &amp; Size</th>
                <th>Message</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-4 text-muted">
                    Loading demo enquiries...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-5 text-muted">
                    No demo enquiries found yet. When a user submits the form on `/` or `/contact`, it will appear here automatically.
                  </td>
                </tr>
              ) : (
                leads.map((row) => (
                  <tr key={row.id}>
                    <td className="fw-bold">#{row.id}</td>
                    <td className="fw-semibold text-dark">
                      {row.contact_name?.trim() || "—"}
                    </td>
                    <td>
                      <div className="fw-bold text-dark d-flex align-items-center gap-1">
                        <Building2 size={14} className="text-primary" />
                        <span>{row.academy_name}</span>
                      </div>
                      <div className="small text-muted">Owner: {row.owner_name}</div>
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <Phone size={13} className="text-success" />
                        <a href={`tel:${row.mobile}`} className="text-decoration-none fw-semibold text-dark">
                          {row.mobile}
                        </a>
                      </div>
                      <div className="d-flex align-items-center gap-1 small">
                        <Mail size={13} className="text-muted" />
                        <a href={`mailto:${row.email}`} className="text-decoration-none text-muted">
                          {row.email}
                        </a>
                      </div>
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-1">
                        <MapPin size={13} className="text-danger" />
                        <span>
                          {row.city}, {row.state}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="fw-semibold text-dark">{row.sport_type}</div>
                      <div className="small text-muted d-flex align-items-center gap-1">
                        <Users size={12} />
                        <span>{row.player_count}</span>
                      </div>
                    </td>
                    <td style={{ maxWidth: "240px" }}>
                      <div className="small text-muted text-wrap">
                        {row.message || "—"}
                      </div>
                    </td>
                    <td>
                      <select
                        className={`form-select form-select-sm fw-semibold ${getStatusBadgeClass(
                          row.lead_status
                        )}`}
                        style={{ minWidth: "145px" }}
                        value={row.lead_status}
                        disabled={updatingId === row.id}
                        onChange={(e) =>
                          handleStatusChange(row.id, e.target.value)
                        }
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="small text-muted">
                      <div className="d-flex align-items-center gap-1">
                        <Calendar size={12} />
                        <span>{String(row.created_at).slice(0, 16)}</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
