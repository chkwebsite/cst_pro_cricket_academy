"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Eye,
  History,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";

interface SafeSmtpStatus {
  configured: boolean;
  provider: string;
  host: string;
  port: number;
  secure: boolean;
  fromName: string;
  fromAddressMasked: string | null;
  missingEnvKeys: string[];
}

interface EmailTemplateDefinition {
  id: string;
  label: string;
  description: string;
  category: string;
  fields: string[];
  sampleData: Record<string, string | number | boolean>;
}

interface EmailLogItem {
  id: number;
  academy_id: number | null;
  academy_name?: string | null;
  sender_name?: string | null;
  recipient: string;
  cc_recipients: string | null;
  bcc_recipients: string | null;
  subject: string;
  email_type: string;
  status: "pending" | "sent" | "failed";
  message_id: string | null;
  error_details: string | null;
  sent_at: string | null;
  created_at: string;
}

export default function EmailCenterPage() {
  const [activeTab, setActiveTab] = useState<"preview" | "logs" | "usage">("preview");
  const [templates, setTemplates] = useState<EmailTemplateDefinition[]>([]);
  const [smtpStatus, setSmtpStatus] = useState<SafeSmtpStatus | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("user_registration");
  const [dynamicJson, setDynamicJson] = useState<string>("{}");
  const [customSubject, setCustomSubject] = useState<string>("");
  const [customBodyHtml, setCustomBodyHtml] = useState<string>("");
  const [toInput, setToInput] = useState<string>("");
  const [ccInput, setCcInput] = useState<string>("");
  const [bccInput, setBccInput] = useState<string>("");

  const [previewMode, setPreviewMode] = useState<"html" | "text">("html");
  const [previewData, setPreviewData] = useState<{
    subject: string;
    html: string;
    text: string;
  }>({ subject: "", html: "", text: "" });

  const [loadingInit, setLoadingInit] = useState(true);
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "danger";
    message: string;
  } | null>(null);

  // Logs state
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logStatus, setLogStatus] = useState<string>("");
  const [logType, setLogType] = useState<string>("");
  const [logSearch, setLogSearch] = useState<string>("");
  const [logPage, setLogPage] = useState<number>(1);
  const [logTotalPages, setLogTotalPages] = useState<number>(1);
  const [logTotal, setLogTotal] = useState<number>(0);

  const renderPreview = useCallback(
    async (
      templateId: string,
      jsonText: string,
      subjectOverride: string,
      htmlOverride: string
    ) => {
      setRenderingPreview(true);
      try {
        let parsedData: Record<string, unknown> = {};
        try {
          parsedData = JSON.parse(jsonText || "{}");
        } catch {
          setFeedback({
            type: "danger",
            message: "Template data must be valid JSON to render a preview.",
          });
          setRenderingPreview(false);
          return;
        }

        const res = await fetch("/api/email/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            templateId,
            data: parsedData,
            dynamicData: parsedData,
            subject: subjectOverride,
            html: htmlOverride,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Unable to render email preview.");
        }
        setPreviewData({
          subject: json.data?.subject || "",
          html: json.data?.html || "",
          text: json.data?.text || "",
        });
      } catch (err) {
        setFeedback({
          type: "danger",
          message: err instanceof Error ? err.message : "Failed to render preview.",
        });
      } finally {
        setRenderingPreview(false);
      }
    },
    []
  );

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(logPage),
        limit: "12",
      });
      if (logStatus) params.set("status", logStatus);
      if (logType) params.set("email_type", logType);
      if (logSearch.trim()) params.set("search", logSearch.trim());

      const res = await fetch(`/api/email/logs?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to fetch email logs.");
      }
      setLogs(json.data || []);
      setLogTotalPages(json.pagination?.totalPages || 1);
      setLogTotal(json.pagination?.total || 0);
    } catch (err) {
      setFeedback({
        type: "danger",
        message: err instanceof Error ? err.message : "Unable to load email history.",
      });
    } finally {
      setLogsLoading(false);
    }
  }, [logPage, logStatus, logType, logSearch]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/email/preview");
        const json = await res.json();
        if (!active) return;
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Failed to load email center.");
        }
        const tplList = (json.data?.templates || []) as EmailTemplateDefinition[];
        setTemplates(tplList);
        setSmtpStatus(json.data?.smtpStatus || null);

        if (tplList.length > 0) {
          const first = tplList[0];
          const jsonText = JSON.stringify(first.sampleData || {}, null, 2);
          setSelectedTemplateId(first.id);
          setDynamicJson(jsonText);
          await renderPreview(first.id, jsonText, "", "");
        }
      } catch (err) {
        if (!active) return;
        setFeedback({
          type: "danger",
          message: err instanceof Error ? err.message : "Failed to load email configuration.",
        });
      } finally {
        if (active) setLoadingInit(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [renderPreview]);

  useEffect(() => {
    if (activeTab !== "logs") return;
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams({
          page: String(logPage),
          limit: "12",
        });
        if (logStatus) params.set("status", logStatus);
        if (logType) params.set("email_type", logType);
        if (logSearch.trim()) params.set("search", logSearch.trim());

        const res = await fetch(`/api/email/logs?${params.toString()}`);
        const json = await res.json();
        if (!active) return;
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Failed to fetch email logs.");
        }
        setLogs(json.data || []);
        setLogTotalPages(json.pagination?.totalPages || 1);
        setLogTotal(json.pagination?.total || 0);
      } catch (err) {
        if (!active) return;
        setFeedback({
          type: "danger",
          message: err instanceof Error ? err.message : "Unable to load email history.",
        });
      } finally {
        if (active) setLogsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeTab, logPage, logStatus, logType, logSearch]);

  const handleSelectTemplate = (nextId: string) => {
    setSelectedTemplateId(nextId);
    setFeedback(null);
    if (nextId === "custom") {
      const sample = JSON.stringify({ name: "Partner Academy", customNote: "Welcome!" }, null, 2);
      setDynamicJson(sample);
      const sub = "CST Sports Notification for {{name}}";
      const body = "<p>Hello <strong>{{name}}</strong>,</p><p>{{customNote}}</p>";
      setCustomSubject(sub);
      setCustomBodyHtml(body);
      void renderPreview("custom", sample, sub, body);
      return;
    }

    const found = templates.find((t) => t.id === nextId);
    const jsonText = JSON.stringify(found?.sampleData || {}, null, 2);
    setDynamicJson(jsonText);
    setCustomSubject("");
    setCustomBodyHtml("");
    void renderPreview(nextId, jsonText, "", "");
  };

  const handleVerifySmtp = async () => {
    setVerifyingSmtp(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/email/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify" }),
      });
      const json = await res.json();
      if (json.data?.smtpStatus) setSmtpStatus(json.data.smtpStatus);
      setFeedback({
        type: res.ok && json.success ? "success" : "danger",
        message: json.message || (res.ok ? "SMTP verified." : "SMTP verification failed."),
      });
    } catch (err) {
      setFeedback({
        type: "danger",
        message: err instanceof Error ? err.message : "Failed to verify SMTP.",
      });
    } finally {
      setVerifyingSmtp(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    let parsedData: Record<string, unknown> = {};
    try {
      parsedData = JSON.parse(dynamicJson || "{}");
    } catch {
      setFeedback({
        type: "danger",
        message: "Dynamic data JSON is invalid. Fix syntax before sending.",
      });
      return;
    }

    setSendingEmail(true);
    try {
      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: toInput,
          cc: ccInput || undefined,
          bcc: bccInput || undefined,
          templateId: selectedTemplateId,
          data: parsedData,
          dynamicData: parsedData,
          subject: customSubject || undefined,
          html: customBodyHtml || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to send test email.");
      }
      setFeedback({
        type: "success",
        message: `Test email sent! Log ID #${json.data?.logId ?? "—"} (Message ID: ${
          json.data?.messageId || "pending"
        })`,
      });
      if (activeTab === "logs") void loadLogs();
    } catch (err) {
      setFeedback({
        type: "danger",
        message: err instanceof Error ? err.message : "Test send failed.",
      });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="container-fluid">
      <div className="row g-3">
        {/* Header */}
        <div className="col-12">
          <div className="bg-white rounded-4 shadow-sm p-4">
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3">
              <div>
                <Link
                  href="/next_panel/dashboard"
                  className="btn btn-sm btn-outline-secondary mb-2"
                 data-back-to-button="">
                  <ArrowLeft size={15} /> Back to Dashboard
                </Link>
                <h1 className="h4 mb-1 d-flex align-items-center gap-2">
                  <Mail size={22} /> Centralized Email System & Preview
                </h1>
                <p className="text-muted mb-0">
                  Test Gmail SMTP connectivity, preview all 9 branded email templates, send live test messages, and inspect MySQL email logs.
                </p>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2">
                {smtpStatus && (
                  <span
                    className={`badge ${
                      smtpStatus.configured ? "bg-success" : "bg-danger"
                    } px-3 py-2`}
                  >
                    {smtpStatus.configured
                      ? `Gmail SMTP Ready (${smtpStatus.fromAddressMasked || smtpStatus.host}:${smtpStatus.port})`
                      : `Missing Env: ${smtpStatus.missingEnvKeys.join(", ")}`}
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  onClick={handleVerifySmtp}
                  disabled={verifyingSmtp}
                >
                  <ShieldCheck size={15} />
                  {verifyingSmtp ? "Verifying..." : "Verify SMTP"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="col-12">
          <ul className="nav nav-tabs px-1">
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link ${activeTab === "preview" ? "active" : ""}`}
                onClick={() => setActiveTab("preview")}
              >
                <Eye size={15} className="me-1" /> Preview & Test Sender
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link ${activeTab === "logs" ? "active" : ""}`}
                onClick={() => {
                  setLogsLoading(true);
                  setActiveTab("logs");
                }}
              >
                <History size={15} className="me-1" /> Email Logs ({logTotal})
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link ${activeTab === "usage" ? "active" : ""}`}
                onClick={() => setActiveTab("usage")}
              >
                <Code2 size={15} className="me-1" /> Module Import Guide
              </button>
            </li>
          </ul>
        </div>

        {feedback && (
          <div className="col-12">
            <div className={`alert alert-${feedback.type} d-flex align-items-center gap-2 mb-0`}>
              {feedback.type === "success" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
              <span>{feedback.message}</span>
            </div>
          </div>
        )}

        {activeTab === "preview" && (
          <>
            {/* Left Builder & Test Send Form */}
            <div className="col-12 col-xl-5">
              <form onSubmit={handleSendTest} className="card border-0 shadow-sm h-100">
                <div className="card-header d-flex justify-content-between align-items-center">
                  <span className="fw-bold">Template & Test Delivery</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() =>
                      void renderPreview(
                        selectedTemplateId,
                        dynamicJson,
                        customSubject,
                        customBodyHtml
                      )
                    }
                    disabled={renderingPreview || loadingInit}
                  >
                    <RefreshCw size={14} /> {renderingPreview ? "Rendering..." : "Refresh Preview"}
                  </button>
                </div>
                <div className="card-body">
                  <div className="mb-3">
                    <label className="form-label">Email Template</label>
                    <select
                      className="form-select"
                      value={selectedTemplateId}
                      onChange={(e) => handleSelectTemplate(e.target.value)}
                      disabled={loadingInit}
                    >
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.label} ({tpl.category})
                        </option>
                      ))}
                      <option value="custom">Custom HTML / Dynamic Email</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label">To Recipient(s) *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="user1@example.com, user2@example.com"
                      value={toInput}
                      onChange={(e) => setToInput(e.target.value)}
                      required
                    />
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-12 col-sm-6">
                      <label className="form-label">CC (optional)</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="cc@example.com"
                        value={ccInput}
                        onChange={(e) => setCcInput(e.target.value)}
                      />
                    </div>
                    <div className="col-12 col-sm-6">
                      <label className="form-label">BCC (optional)</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="bcc@example.com"
                        value={bccInput}
                        onChange={(e) => setBccInput(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label">Custom Subject Override (optional)</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Leave empty to use template subject"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label">Custom HTML Body Override (optional)</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="Optional custom HTML (supports {{variable}} tokens)"
                      value={customBodyHtml}
                      onChange={(e) => setCustomBodyHtml(e.target.value)}
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label">Dynamic Template Data (JSON)</label>
                    <textarea
                      className="form-control font-monospace"
                      style={{ fontSize: "0.8rem" }}
                      rows={7}
                      value={dynamicJson}
                      onChange={(e) => setDynamicJson(e.target.value)}
                    />
                  </div>

                  <div className="d-grid">
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={sendingEmail || loadingInit}
                    >
                      <Send size={16} />
                      {sendingEmail ? "Sending Test Email..." : "Send Test Email"}
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Right Live Preview Pane */}
            <div className="col-12 col-xl-7">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header d-flex justify-content-between align-items-center gap-2">
                  <div className="min-w-0">
                    <div className="small text-muted fw-semibold">Rendered Subject</div>
                    <div className="fw-bold text-truncate">
                      {previewData.subject || "Loading preview..."}
                    </div>
                  </div>
                  <div className="btn-group btn-group-sm flex-shrink-0">
                    <button
                      type="button"
                      className={`btn ${previewMode === "html" ? "btn-primary" : "btn-outline-secondary"}`}
                      onClick={() => setPreviewMode("html")}
                    >
                      HTML View
                    </button>
                    <button
                      type="button"
                      className={`btn ${previewMode === "text" ? "btn-primary" : "btn-outline-secondary"}`}
                      onClick={() => setPreviewMode("text")}
                    >
                      Plain Text
                    </button>
                  </div>
                </div>
                <div className="card-body p-0" style={{ minHeight: "540px" }}>
                  {previewMode === "html" ? (
                    <iframe
                      title="Sanitized Email Preview"
                      srcDoc={previewData.html}
                      sandbox=""
                      style={{
                        width: "100%",
                        minHeight: "540px",
                        height: "100%",
                        border: 0,
                        backgroundColor: "#F7F6F2",
                      }}
                    />
                  ) : (
                    <pre
                      className="p-4 mb-0 small"
                      style={{ whiteSpace: "pre-wrap", color: "#071E26" }}
                    >
                      {previewData.text || "No plain text content rendered."}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === "logs" && (
          <div className="col-12">
            <div className="bg-white rounded-4 shadow-sm p-3 mb-3">
              <div className="row g-2 align-items-end">
                <div className="col-12 col-md-4">
                  <label className="form-label small text-muted mb-1">Search</label>
                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <Search size={16} />
                    </span>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Recipient, subject, message ID..."
                      value={logSearch}
                      onChange={(e) => {
                        setLogSearch(e.target.value);
                        setLogPage(1);
                      }}
                    />
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small text-muted mb-1">Email Type</label>
                  <select
                    className="form-select"
                    value={logType}
                    onChange={(e) => {
                      setLogType(e.target.value);
                      setLogPage(1);
                    }}
                  >
                    <option value="">All Types</option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label}
                      </option>
                    ))}
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small text-muted mb-1">Status</label>
                  <select
                    className="form-select"
                    value={logStatus}
                    onChange={(e) => {
                      setLogStatus(e.target.value);
                      setLogPage(1);
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="sent">Sent</option>
                    <option value="failed">Failed</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
                <div className="col-12 col-md-2 d-grid">
                  <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={() => void loadLogs()}
                    disabled={logsLoading}
                  >
                    <RefreshCw size={15} /> Refresh
                  </button>
                </div>
              </div>
            </div>

            <div className="card border-0 shadow-sm overflow-hidden">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead>
                    <tr>
                      <th style={{ width: "54px" }}>#</th>
                      <th>Recipient</th>
                      <th>Subject</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Message ID / Error</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsLoading ? (
                      <tr>
                        <td colSpan={7} className="text-center py-5 text-muted">
                          Loading email logs...
                        </td>
                      </tr>
                    ) : logs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-5 text-muted">
                          No email logs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      logs.map((row) => (
                        <tr key={row.id}>
                          <th>{row.id}</th>
                          <td>
                            <div className="fw-semibold">{row.recipient}</div>
                            {row.cc_recipients && (
                              <small className="text-muted d-block">CC: {row.cc_recipients}</small>
                            )}
                          </td>
                          <td>
                            <div className="fw-semibold">{row.subject}</div>
                            {row.academy_name && (
                              <small className="text-muted">{row.academy_name}</small>
                            )}
                          </td>
                          <td>
                            <span className="badge bg-primary">{row.email_type}</span>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                row.status === "sent"
                                  ? "bg-success"
                                  : row.status === "failed"
                                  ? "bg-danger"
                                  : "bg-warning"
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td style={{ maxWidth: "280px" }}>
                            {row.status === "failed" ? (
                              <small className="text-danger">{row.error_details || "Send failed"}</small>
                            ) : (
                              <small className="text-muted font-monospace">
                                {row.message_id || "—"}
                              </small>
                            )}
                          </td>
                          <td>
                            <small className="text-muted">
                              {row.sent_at || row.created_at}
                            </small>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {logTotalPages > 1 && (
                <div className="card-footer d-flex justify-content-between align-items-center">
                  <span className="small text-muted">
                    Page {logPage} of {logTotalPages} ({logTotal} records)
                  </span>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={logPage <= 1}
                      onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={logPage >= logTotalPages}
                      onClick={() => setLogPage((p) => Math.min(logTotalPages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "usage" && (
          <div className="col-12">
            <div className="card border-0 shadow-sm">
              <div className="card-header fw-bold">
                Centralized Service Import Examples (Server / API Routes)
              </div>
              <div className="card-body">
                <pre className="p-3 rounded-3 bg-light small mb-0" style={{ whiteSpace: "pre-wrap" }}>
{`import { sendEmail, sendTemplatedEmail } from "@/app/components/lib/email";

// 1) Send using a centralized CST template with optional per-module subject override
await sendTemplatedEmail({
  templateId: "player_admission",
  to: ["player@example.com", "parent@example.com"],
  cc: "coach@cstsports.in",
  academyId: 12,
  userId: 45,
  data: {
    playerName: "Rohan Verma",
    admissionNo: "ADM-2026-9910",
    programName: "High Performance U-16",
    batchName: "Morning Net Squad A",
    feePaid: 4500,
  },
  overrides: {
    subject: "Welcome to {{academyName}} — Admission Confirmed",
  },
});

// 2) Send a custom email with dynamic variables, multiple recipients, CC/BCC, HTML & text
await sendEmail({
  to: "admin@academy.in",
  bcc: ["audit@cstsports.in"],
  subject: "Match Schedule Updated: {{matchNo}}",
  html: "<p>Hello {{name}}, match {{matchNo}} starts at {{time}}.</p>",
  text: "Hello {{name}}, match {{matchNo}} starts at {{time}}.",
  dynamicData: {
    name: "Coach Vikram",
    matchNo: "M-104",
    time: "07:30 AM",
  },
  emailType: "match_schedule_update",
  academyId: 12,
});`}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
