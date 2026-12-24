import type { RowDataPacket } from "mysql2";
import pool from "../db";
import { maskEmailAddress } from "./config";
import { sendEmail, sendTemplatedEmail } from "./mailer";
import { escapeHtml, isValidEmailAddress } from "./sanitize";
import {
  formatInr,
  renderCtaButton,
  renderKeyValueRows,
  wrapWithBrandedLayout,
} from "./templates";

export interface NotificationOutcome {
  attempted: boolean;
  sent: boolean;
  recipients: string[];
  logId: number | null;
  skippedReason?: string;
  error?: string;
}

async function queryRows(
  sql: string,
  params: unknown[] = []
): Promise<[RowDataPacket[], unknown]> {
  return (await pool.query(sql, params)) as [RowDataPacket[], unknown];
}

function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in").replace(/\/+$/, "");
}

function normalizeValidEmail(value: unknown): string | null {
  const clean = String(value || "").trim().toLowerCase();
  if (!clean || !isValidEmailAddress(clean)) return null;
  return clean;
}

function uniqueValidEmails(values: Array<unknown>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const valid = normalizeValidEmail(val);
    if (valid && !seen.has(valid)) {
      seen.add(valid);
      out.push(valid);
    }
  }
  return out;
}

function formatReadableDate(value: unknown): string {
  if (!value) return new Date().toLocaleDateString("en-IN", { dateStyle: "medium" });
  const raw = String(value).trim();
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  return parsed.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function formatDateTimeStamp(value: unknown = new Date()): string {
  const parsed = value ? new Date(String(value)) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }
  return parsed.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Computes human-readable labels for modified profile fields while strictly excluding passwords.
 */
export function computeUpdatedFieldLabels(
  previous: Record<string, unknown> | null | undefined,
  next: Record<string, unknown> | null | undefined,
  fieldLabels: Record<string, string>,
  passwordChanged = false
): string[] {
  const changed: string[] = [];
  const prev = previous || {};
  const curr = next || {};
  for (const [key, label] of Object.entries(fieldLabels)) {
    if (key.toLowerCase().includes("password")) continue;
    const oldVal = prev[key] === null || prev[key] === undefined ? "" : String(prev[key]).trim();
    const newVal = curr[key] === null || curr[key] === undefined ? "" : String(curr[key]).trim();
    if (oldVal !== newVal) {
      changed.push(label);
    }
  }
  if (passwordChanged) {
    changed.push("Password (changed cleanly without disclosure)");
  }
  return changed.length > 0 ? changed : ["Profile Details"];
}

function skippedOutcome(reason: string, context: string): NotificationOutcome {
  console.warn(`[EmailNotify] Skipped (${context}): ${reason}`);
  return {
    attempted: false,
    sent: false,
    recipients: [],
    logId: null,
    skippedReason: reason,
  };
}

function logResult(
  context: string,
  recipients: string[],
  res: { success: boolean; logId: number | null; error?: string }
): NotificationOutcome {
  const masked = recipients.map((r) => maskEmailAddress(r) || r);
  if (res.success) {
    console.info(`[EmailNotify] Sent (${context}) to [${masked.join(", ")}] (logId=${res.logId})`);
    return {
      attempted: true,
      sent: true,
      recipients: masked,
      logId: res.logId,
    };
  }
  console.error(`[EmailNotify] Failed (${context}) for [${masked.join(", ")}]: ${res.error || "Unknown error"}`);
  return {
    attempted: true,
    sent: false,
    recipients: masked,
    logId: res.logId,
    error: res.error || "Email delivery failed",
  };
}

async function resolveAcademyAndBranchNames(academyId?: number | null, branchId?: number | null) {
  let resolvedAcademyId = academyId ?? null;
  let academyName = "CST Sports Academy";
  let branchName = "";
  let academyEmail: string | null = null;
  let branchEmail: string | null = null;

  if (branchId) {
    const [bRows] = await queryRows(
      `SELECT branch_name, academy_id, email FROM cst_branch WHERE id = ? LIMIT 1`,
      [branchId]
    );
    if (bRows.length > 0) {
      branchName = bRows[0].branch_name || "";
      branchEmail = normalizeValidEmail(bRows[0].email);
      if (!resolvedAcademyId && bRows[0].academy_id) {
        resolvedAcademyId = Number(bRows[0].academy_id);
      }
    }
  }

  if (resolvedAcademyId) {
    const [aRows] = await queryRows(
      `SELECT academy_name, email FROM cst_academy WHERE id = ? LIMIT 1`,
      [resolvedAcademyId]
    );
    if (aRows.length > 0) {
      academyName = aRows[0].academy_name || academyName;
      academyEmail = normalizeValidEmail(aRows[0].email);
    }
  }

  return { resolvedAcademyId, academyName, branchName, academyEmail, branchEmail };
}

async function resolveAcademyAdminContacts(
  academyId: number
): Promise<{ emails: string[]; academyName: string; adminName: string }> {
  const [acadRows] = await queryRows(
    `SELECT academy_name, contact_person, email FROM cst_academy WHERE id = ? LIMIT 1`,
    [academyId]
  );
  const academyName = acadRows[0]?.academy_name || "CST Sports Academy";
  const adminName = acadRows[0]?.contact_person || "Academy Administrator";

  const [adminUsers] = await queryRows(
    `SELECT u.email, u.first_name, u.last_name
     FROM cst_users u
     WHERE u.academy_id = ?
       AND u.is_deleted = 0
       AND u.status = 1
       AND u.email IS NOT NULL
       AND TRIM(u.email) != ''
       AND (LOWER(COALESCE(u.user_type, '')) LIKE '%academy admin%' OR LOWER(COALESCE(u.user_type, '')) LIKE '%admin%')
     ORDER BY (LOWER(COALESCE(u.user_type, '')) = 'academy admin') DESC, u.id ASC
     LIMIT 3`,
    [academyId]
  );

  const firstAdminName =
    [adminUsers[0]?.first_name, adminUsers[0]?.last_name].filter(Boolean).join(" ").trim() || adminName;

  const emails = uniqueValidEmails([
    ...adminUsers.map((u: RowDataPacket) => u.email),
    acadRows[0]?.email,
  ]);

  return { emails, academyName, adminName: firstAdminName };
}

/**
 * 1. Monthly / Program Fee Payment Receipt (cst_player_payments)
 */
export async function notifyMonthlyFeePayment(params: {
  paymentId?: number | null;
  playerProgramFeeId: number;
  receiptNo?: string | null;
  paidAmount: number;
  paymentMode?: string | null;
  transactionNo?: string | null;
  paymentDate?: string | Date | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const [rows] = await queryRows(
      `SELECT
        f.id AS fee_id,
        f.academy_id,
        f.branch_id,
        f.total_amount,
        f.paid_amount,
        f.due_amount,
        f.payment_status AS invoice_status,
        DATE_FORMAT(f.fee_month, '%M %Y') AS fee_month_name,
        ap.id AS admission_player_id,
        ap.user_id AS player_user_id,
        ap.admission_no,
        CONCAT_WS(' ', ap.first_name, ap.last_name) AS player_name,
        ap.father_name,
        ap.email AS admission_email,
        u.email AS user_email,
        p.program_name,
        bt.batch_name,
        a.academy_name,
        b.branch_name
      FROM cst_player_program_fees f
      INNER JOIN cst_admission_players ap ON ap.id = f.admission_players_id
      LEFT JOIN cst_users u ON u.id = ap.user_id
      LEFT JOIN cst_programs p ON p.id = f.program_id
      LEFT JOIN cst_batch_players bp ON bp.user_program_id = f.user_program_id AND bp.status = 1
      LEFT JOIN cst_batches bt ON bt.id = bp.batch_id
      LEFT JOIN cst_academy a ON a.id = f.academy_id
      LEFT JOIN cst_branch b ON b.id = f.branch_id
      WHERE f.id = ?
      LIMIT 1`,
      [params.playerProgramFeeId]
    );

    if (rows.length === 0) {
      return skippedOutcome(`Invoice ${params.playerProgramFeeId} not found`, "monthly_fee_payment");
    }

    const row = rows[0];
    const recipients = uniqueValidEmails([row.admission_email, row.user_email]);
    if (recipients.length === 0) {
      return skippedOutcome(
        `No valid registered email for player ${row.player_name || row.admission_no || params.playerProgramFeeId}`,
        "monthly_fee_payment"
      );
    }

    const primary = recipients[0];
    const cc = recipients.slice(1);
    const academyName = row.academy_name || "CST Sports Academy";
    const dueAmount = Number(row.due_amount ?? 0);
    const paymentStatus = row.invoice_status || (dueAmount <= 0 ? "Paid" : "Partial");
    const paymentType = `Monthly Program Fee (${row.fee_month_name || "Current Month"}${
      row.program_name ? ` — ${row.program_name}` : ""
    })`;

    const res = await sendTemplatedEmail({
      templateId: "payment_confirmation",
      to: primary,
      cc: cc.length > 0 ? cc : undefined,
      academyId: row.academy_id ?? null,
      userId: params.actorUserId ?? row.player_user_id ?? null,
      data: {
        recipientName: row.father_name || row.player_name || "Player",
        payerName: row.father_name || row.player_name || "Player",
        playerName: row.player_name || "Player",
        receiptNo: params.receiptNo || (params.paymentId ? `PAY-${params.paymentId}` : undefined),
        paymentCategory: "Monthly Fee",
        paymentType,
        paymentStatus,
        amountPaid: Number(params.paidAmount),
        balanceDue: dueAmount,
        paymentMode: params.paymentMode || "Cash",
        paymentDate: formatDateTimeStamp(params.paymentDate),
        referenceNo: params.transactionNo || row.admission_no || undefined,
        academyName,
        branchName: row.branch_name || undefined,
        programName: row.program_name || undefined,
        batchName: row.batch_name || undefined,
        billingPeriod: row.fee_month_name || undefined,
      },
      meta: {
        source: "player_payments",
        paymentId: params.paymentId ?? null,
        playerProgramFeeId: params.playerProgramFeeId,
        admissionPlayerId: row.admission_player_id,
      },
    });

    return logResult("monthly_fee_payment", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyMonthlyFeePayment:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 2. Match / Tournament / Event / Fee Status Payment Receipt (cst_fee_payments -> cst_fee_status)
 */
export async function notifyFeeStatusPayment(params: {
  feePaymentId?: number | null;
  feeStatusId: number;
  amount: number;
  paymentMode?: string | null;
  transactionNo?: string | null;
  paymentDate?: string | Date | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const [rows] = await queryRows(
      `SELECT
        fs.id AS fee_status_id,
        fs.academy_id,
        fs.branch_id,
        fs.fee_type,
        fs.fee_amount,
        fs.paid_amount,
        fs.status AS fee_status_label,
        GREATEST(0, fs.fee_amount - fs.paid_amount) AS balance_due,
        COALESCE(fs.user_id, mp.user_id, ttp.user_id) AS resolved_user_id,
        u.email AS user_email,
        ap.email AS admission_email,
        op.email AS outside_email,
        COALESCE(
          NULLIF(CONCAT_WS(' ', u.first_name, u.last_name), ''),
          NULLIF(CONCAT_WS(' ', ap.first_name, ap.last_name), ''),
          op.player_name,
          tm.team_name,
          'Member'
        ) AS player_name,
        m.match_no,
        m.match_date,
        t.tournament_name,
        tm.team_name,
        g.ground_name,
        a.academy_name,
        a.email AS academy_email,
        b.branch_name
      FROM cst_fee_status fs
      LEFT JOIN cst_match_players mp ON mp.id = fs.match_player_id
      LEFT JOIN cst_tournament_team_players ttp ON ttp.id = fs.tournament_team_player_id
      LEFT JOIN cst_tournament_teams tt ON tt.id = COALESCE(fs.tournament_team_id, ttp.tournament_team_id)
      LEFT JOIN cst_teams tm ON tm.id = tt.team_id
      LEFT JOIN cst_users u ON u.id = COALESCE(fs.user_id, mp.user_id, ttp.user_id)
      LEFT JOIN cst_admission_players ap ON ap.user_id = u.id AND ap.is_deleted = 0
      LEFT JOIN cst_outside_players op ON op.id = COALESCE(fs.outside_player_id, mp.outside_player_id, ttp.outside_player_id)
      LEFT JOIN cst_matches m ON m.id = fs.match_id
      LEFT JOIN cst_ground g ON g.id = m.ground_id
      LEFT JOIN cst_tournaments t ON t.id = fs.tournament_id
      LEFT JOIN cst_academy a ON a.id = fs.academy_id
      LEFT JOIN cst_branch b ON b.id = fs.branch_id
      WHERE fs.id = ?
      LIMIT 1`,
      [params.feeStatusId]
    );

    if (rows.length === 0) {
      return skippedOutcome(`Fee status ${params.feeStatusId} not found`, "fee_status_payment");
    }

    const row = rows[0];
    let recipients = uniqueValidEmails([row.user_email, row.admission_email, row.outside_email]);
    if (recipients.length === 0 && row.fee_type === "Tournament Team") {
      recipients = uniqueValidEmails([row.academy_email]);
    }
    if (recipients.length === 0) {
      return skippedOutcome(
        `No valid registered email for ${row.player_name || "player"} (feeStatusId=${params.feeStatusId})`,
        "fee_status_payment"
      );
    }

    const rawFeeType = String(row.fee_type || "Academy Fee");
    let paymentCategory = rawFeeType;
    if (rawFeeType.toLowerCase().includes("tournament")) {
      paymentCategory = "Tournament Fee";
    } else if (rawFeeType.toLowerCase().includes("match")) {
      paymentCategory = "Match Fee";
    }

    const balanceDue = Number(row.balance_due ?? 0);
    const paymentStatus = row.fee_status_label || (balanceDue <= 0 ? "Paid" : "Partial");
    const contextLabel = [row.fee_type, row.team_name, row.match_no, row.tournament_name].filter(Boolean).join(" • ");

    const res = await sendTemplatedEmail({
      templateId: "payment_confirmation",
      to: recipients[0],
      cc: recipients.length > 1 ? recipients.slice(1) : undefined,
      academyId: row.academy_id ?? null,
      userId: params.actorUserId ?? row.resolved_user_id ?? null,
      data: {
        recipientName: row.player_name || "Member",
        payerName: row.player_name || "Member",
        playerName: row.player_name || "Member",
        receiptNo: params.feePaymentId ? `FEE-${params.feePaymentId}` : `FS-${params.feeStatusId}`,
        paymentCategory,
        paymentType: contextLabel || rawFeeType,
        paymentStatus,
        amountPaid: Number(params.amount),
        balanceDue,
        paymentMode: params.paymentMode || "Cash",
        paymentDate: formatDateTimeStamp(params.paymentDate),
        referenceNo: params.transactionNo || row.match_no || row.tournament_name || undefined,
        academyName: row.academy_name || "CST Sports Academy",
        branchName: row.branch_name || undefined,
        matchName: row.match_no ? `${row.match_no}${row.match_date ? ` (${formatReadableDate(row.match_date)})` : ""}` : undefined,
        tournamentName: row.tournament_name || undefined,
        groundName: row.ground_name || undefined,
      },
      meta: {
        source: "fee_payments",
        feePaymentId: params.feePaymentId ?? null,
        feeStatusId: params.feeStatusId,
        feeType: rawFeeType,
      },
    });

    return logResult("fee_status_payment", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyFeeStatusPayment:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 3. Player Admission Confirmation & Profile Update (strictly excludes passwords)
 */
export async function notifyPlayerAdmission(params: {
  email?: string | null;
  previousEmail?: string | null;
  playerName: string;
  guardianName?: string | null;
  admissionNo: string;
  academyId?: number | null;
  branchId?: number | null;
  programId?: number | null;
  batchId?: number | null;
  ageGroupId?: number | null;
  gender?: string | null;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  feePaid?: number;
  paymentMode?: string | null;
  transactionNo?: string | null;
  status?: number | string | null;
  userId?: number | null;
  defaultPassword?: string | null;
  isUpdate?: boolean;
  updatedFields?: string[];
}): Promise<NotificationOutcome> {
  try {
    const recipients = uniqueValidEmails([params.email, params.previousEmail]);
    if (recipients.length === 0) {
      return skippedOutcome(`No valid player/guardian email for admission ${params.admissionNo}`, "player_admission");
    }

    const { resolvedAcademyId, academyName, branchName } = await resolveAcademyAndBranchNames(
      params.academyId,
      params.branchId
    );
    let programName = "";
    let batchName = "";
    let ageGroup = "";

    if (params.programId) {
      const [pRows] = await queryRows(`SELECT program_name FROM cst_programs WHERE id = ? LIMIT 1`, [params.programId]);
      programName = pRows[0]?.program_name || "";
    }
    if (params.batchId) {
      const [bRows] = await queryRows(`SELECT batch_name FROM cst_batches WHERE id = ? LIMIT 1`, [params.batchId]);
      batchName = bRows[0]?.batch_name || "";
    }
    if (params.ageGroupId) {
      const [agRows] = await queryRows(`SELECT age_group FROM cst_age_groups WHERE id = ? LIMIT 1`, [params.ageGroupId]);
      ageGroup = agRows[0]?.age_group || "";
    }

    const statusLabel =
      params.status !== undefined && params.status !== null
        ? Number(params.status) === 1
          ? "Active"
          : "Inactive"
        : undefined;

    const initialDefaultPassword =
      !params.isUpdate && params.defaultPassword && String(params.defaultPassword).trim()
        ? String(params.defaultPassword).trim()
        : undefined;

    const res = await sendTemplatedEmail({
      templateId: "player_admission",
      to: recipients[0],
      cc: recipients.length > 1 ? recipients.slice(1) : undefined,
      academyId: resolvedAcademyId,
      userId: params.userId ?? null,
      data: {
        playerName: params.playerName,
        guardianName: params.guardianName || undefined,
        admissionNo: params.admissionNo,
        programName: programName || undefined,
        batchName: batchName || undefined,
        academyName,
        branchName: branchName || undefined,
        email: recipients[0],
        phone: params.phone || undefined,
        gender: params.gender || undefined,
        ageGroup: ageGroup || undefined,
        city: params.city || undefined,
        state: params.state || undefined,
        feePaid: !params.isUpdate ? Number(params.feePaid || 0) : undefined,
        statusLabel,
        portalUrl: `${getSiteUrl()}/login`,
        defaultPassword: initialDefaultPassword,
        isUpdate: Boolean(params.isUpdate),
        updatedFields: params.updatedFields?.join(", "),
        updatedAt: params.isUpdate ? formatDateTimeStamp(new Date()) : undefined,
      },
      meta: {
        source: params.isUpdate ? "admission_players_update" : "admission_players",
        admissionNo: params.admissionNo,
        isUpdate: Boolean(params.isUpdate),
      },
    });

    if (Number(params.feePaid || 0) > 0) {
      const payRes = await sendTemplatedEmail({
        templateId: "payment_confirmation",
        to: recipients[0],
        academyId: resolvedAcademyId,
        userId: params.userId ?? null,
        data: {
          recipientName: params.guardianName || params.playerName,
          payerName: params.guardianName || params.playerName,
          playerName: params.playerName,
          receiptNo: `ADM-INIT-${params.admissionNo}`,
          paymentCategory: "Program / Admission Fee",
          paymentType: `Admission & Program Enrollment Fee${programName ? ` (${programName})` : ""}`,
          paymentStatus: "Paid",
          amountPaid: Number(params.feePaid),
          paymentMode: params.paymentMode || "Cash",
          paymentDate: formatDateTimeStamp(new Date()),
          referenceNo: params.transactionNo || params.admissionNo,
          academyName,
          branchName: branchName || undefined,
          programName: programName || undefined,
          batchName: batchName || undefined,
        },
        meta: {
          source: "admission_payment",
          admissionNo: params.admissionNo,
        },
      });
      logResult("admission_payment", [recipients[0]], payRes);
    }

    return logResult(params.isUpdate ? "player_profile_update" : "player_admission", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyPlayerAdmission:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 4. User Registration & Profile Update (strictly excludes passwords)
 */
export async function notifyUserRegistration(params: {
  email?: string | null;
  previousEmail?: string | null;
  name: string;
  phone?: string | null;
  appointmentNo?: string | null;
  roleName?: string | null;
  academyId?: number | null;
  branchId?: number | null;
  status?: number | string | null;
  userId?: number | null;
  loginPath?: string;
  isUpdate?: boolean;
  updatedFields?: string[];
}): Promise<NotificationOutcome> {
  try {
    const recipients = uniqueValidEmails([params.email, params.previousEmail]);
    if (recipients.length === 0) {
      return skippedOutcome(`No valid email for user ${params.name}`, "user_registration");
    }

    const { resolvedAcademyId, academyName, branchName } = await resolveAcademyAndBranchNames(
      params.academyId,
      params.branchId
    );
    const statusLabel =
      params.status !== undefined && params.status !== null
        ? Number(params.status) === 1
          ? "Active"
          : "Inactive"
        : undefined;

    const res = await sendTemplatedEmail({
      templateId: "user_registration",
      to: recipients[0],
      cc: recipients.length > 1 ? recipients.slice(1) : undefined,
      academyId: resolvedAcademyId,
      userId: params.userId ?? null,
      data: {
        name: params.name,
        email: recipients[0],
        phone: params.phone || undefined,
        appointmentNo: params.appointmentNo || undefined,
        roleName: params.roleName || "Portal User",
        academyName,
        branchName: branchName || undefined,
        statusLabel,
        loginUrl: `${getSiteUrl()}${params.loginPath || "/login"}`,
        isUpdate: Boolean(params.isUpdate),
        updatedFields: params.updatedFields?.join(", "),
        updatedAt: params.isUpdate ? formatDateTimeStamp(new Date()) : undefined,
      },
      meta: {
        source: params.isUpdate ? "user_profile_update" : "user_registration",
        isUpdate: Boolean(params.isUpdate),
      },
    });

    return logResult(params.isUpdate ? "user_profile_update" : "user_registration", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyUserRegistration:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 5. Staff Registration & Profile Update (default password ONLY on initial registration)
 */
export async function notifyStaffRegistration(params: {
  userId?: number | null;
  appointmentNo?: string | null;
  fallbackEmail?: string | null;
  previousEmail?: string | null;
  name: string;
  roleId?: number | null;
  academyId?: number | null;
  branchId?: number | null;
  speciality?: string | null;
  qualification?: string | null;
  experience?: number | string | null;
  joiningDate?: string | null;
  status?: number | string | null;
  defaultPassword?: string | null;
  isUpdate?: boolean;
  updatedFields?: string[];
}): Promise<NotificationOutcome> {
  try {
    let targetEmail = normalizeValidEmail(params.fallbackEmail);
    let phone: string | undefined;

    if (params.userId || params.appointmentNo) {
      const [sRows] = await queryRows(
        `SELECT s.email AS staff_email, u.email AS user_email, u.phone
         FROM cst_staff s
         LEFT JOIN cst_users u ON (u.id = s.user_id OR u.appointment_no = s.appointment_no) AND u.is_deleted = 0
         WHERE (s.user_id = ? OR s.appointment_no = ?) AND s.is_deleted = 0
         LIMIT 1`,
        [params.userId || -1, params.appointmentNo || ""]
      );
      if (!targetEmail) {
        targetEmail = normalizeValidEmail(sRows[0]?.staff_email) || normalizeValidEmail(sRows[0]?.user_email);
      }
      phone = sRows[0]?.phone || undefined;

      if (!targetEmail) {
        const [uRows] = await queryRows(
          `SELECT email, phone FROM cst_users WHERE (id = ? OR appointment_no = ?) AND is_deleted = 0 LIMIT 1`,
          [params.userId || -1, params.appointmentNo || ""]
        );
        targetEmail = normalizeValidEmail(uRows[0]?.email);
        if (!phone) phone = uRows[0]?.phone || undefined;
      }
    }

    const recipients = uniqueValidEmails([targetEmail, params.isUpdate ? params.previousEmail : null]);
    if (recipients.length === 0) {
      return skippedOutcome(
        `No email linked to staff ${params.name} (${params.appointmentNo || "N/A"})`,
        "staff_registration"
      );
    }

    const { resolvedAcademyId, academyName, branchName } = await resolveAcademyAndBranchNames(
      params.academyId,
      params.branchId
    );
    let staffRole = "Academy Staff";
    if (params.roleId) {
      const [rRows] = await queryRows(`SELECT role_name FROM cst_roles WHERE id = ? LIMIT 1`, [params.roleId]);
      staffRole = rRows[0]?.role_name || staffRole;
    }

    const statusLabel =
      params.status !== undefined && params.status !== null
        ? Number(params.status) === 1
          ? "Active"
          : "Inactive"
        : undefined;

    const initialDefaultPassword =
      !params.isUpdate && params.defaultPassword && String(params.defaultPassword).trim()
        ? String(params.defaultPassword).trim()
        : undefined;

    const res = await sendTemplatedEmail({
      templateId: "staff_registration",
      to: recipients[0],
      cc: recipients.length > 1 ? recipients.slice(1) : undefined,
      academyId: resolvedAcademyId,
      userId: params.userId ?? null,
      data: {
        name: params.name,
        email: recipients[0],
        phone,
        staffRole,
        appointmentNo: params.appointmentNo || undefined,
        academyName,
        branchName: branchName || undefined,
        speciality: params.speciality || undefined,
        qualification: params.qualification || undefined,
        experience: params.experience !== undefined && params.experience !== null ? params.experience : undefined,
        joiningDate: params.joiningDate ? formatReadableDate(params.joiningDate) : undefined,
        statusLabel,
        loginUrl: `${getSiteUrl()}/login`,
        defaultPassword: initialDefaultPassword,
        isUpdate: Boolean(params.isUpdate),
        updatedFields: params.updatedFields?.join(", "),
        updatedAt: params.isUpdate ? formatDateTimeStamp(new Date()) : undefined,
      },
      meta: {
        source: params.isUpdate ? "staff_profile_update" : "staff_registration",
        appointmentNo: params.appointmentNo || null,
        isUpdate: Boolean(params.isUpdate),
      },
    });

    return logResult(params.isUpdate ? "staff_profile_update" : "staff_registration", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyStaffRegistration:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 6. Academy Registration & Profile Update (strictly excludes passwords)
 */
export async function notifyAcademyRegistration(params: {
  email?: string | null;
  previousEmail?: string | null;
  academyId: number;
  academyName: string;
  academyCode: string;
  adminName?: string;
  contactPerson?: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  website?: string | null;
  appointmentNo?: string;
  planName?: string;
  trialEndDate?: string;
  status?: number | string | null;
  adminUserId?: number | null;
  isUpdate?: boolean;
  updatedFields?: string[];
}): Promise<NotificationOutcome> {
  try {
    const recipients = uniqueValidEmails([params.email, params.previousEmail]);
    if (recipients.length === 0) {
      return skippedOutcome(`No valid email for academy ${params.academyName}`, "academy_registration");
    }

    const statusLabel =
      params.status !== undefined && params.status !== null
        ? Number(params.status) === 1
          ? "Active"
          : "Inactive"
        : undefined;

    const res = await sendTemplatedEmail({
      templateId: "academy_registration",
      to: recipients[0],
      cc: recipients.length > 1 ? recipients.slice(1) : undefined,
      academyId: params.academyId,
      userId: params.adminUserId ?? null,
      data: {
        academyName: params.academyName,
        academyCode: params.academyCode,
        adminName: params.adminName || params.contactPerson || "Academy Administrator",
        contactPerson: params.contactPerson || params.adminName || undefined,
        email: recipients[0],
        phone: params.phone || undefined,
        city: params.city || undefined,
        state: params.state || undefined,
        website: params.website || undefined,
        appointmentNo: params.appointmentNo,
        planName: params.planName,
        trialEndDate: params.trialEndDate ? formatReadableDate(params.trialEndDate) : undefined,
        statusLabel,
        loginUrl: `${getSiteUrl()}/login`,
        isUpdate: Boolean(params.isUpdate),
        updatedFields: params.updatedFields?.join(", "),
        updatedAt: params.isUpdate ? formatDateTimeStamp(new Date()) : undefined,
      },
      meta: {
        source: params.isUpdate ? "academy_profile_update" : "academy_registration",
        academyCode: params.academyCode,
        isUpdate: Boolean(params.isUpdate),
      },
    });

    return logResult(params.isUpdate ? "academy_profile_update" : "academy_registration", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyAcademyRegistration:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 7. Password Changed Security Confirmation (strictly excludes passwords)
 */
export async function notifyPasswordResetCompleted(params: {
  userId: number;
}): Promise<NotificationOutcome> {
  try {
    const [rows] = await queryRows(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.appointment_no, u.academy_id, a.academy_name
       FROM cst_users u
       LEFT JOIN cst_academy a ON a.id = u.academy_id
       WHERE u.id = ? LIMIT 1`,
      [params.userId]
    );
    if (rows.length === 0) return skippedOutcome(`User ${params.userId} not found`, "password_reset_completed");
    const u = rows[0];
    const recipient = normalizeValidEmail(u.email);
    if (!recipient) return skippedOutcome(`No valid email for user ${params.userId}`, "password_reset_completed");

    const name = [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || u.appointment_no || "User";
    const html = wrapWithBrandedLayout({
      badgeText: "Security Confirmation",
      badgeTone: "green",
      heading: "Your Password Has Been Reset",
      subtitle: u.academy_name || "CST Sports Portal",
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          Hello <strong>${escapeHtml(name)}</strong>, your CST Sports account password was successfully updated. If you did not authorize this change, please contact your Academy Administrator immediately.
        </p>
        ${renderKeyValueRows([
          ["Account Name", name],
          ["Appointment / ID", u.appointment_no],
          ["Registered Email", recipient],
          ["Changed At", formatDateTimeStamp(new Date())],
        ])}
        ${renderCtaButton("Sign In to Portal", `${getSiteUrl()}/login`, "navy")}`,
    });

    const res = await sendEmail({
      to: recipient,
      subject: `Password Updated Successfully — CST Sports`,
      html,
      emailType: "password_reset",
      academyId: u.academy_id ?? null,
      userId: u.id,
      meta: { source: "password_reset_completed" },
    });

    return logResult("password_reset_completed", [recipient], res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyPasswordResetCompleted:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 8. Subscription Renewal, Manual Subscription Payment & Expiry / Grace Period
 */
export async function notifySubscriptionRenewal(params: {
  academyId: number;
  planName: string;
  billingCycle?: string;
  amountPaid: number;
  paymentMode?: string;
  paymentStatus?: string;
  paymentDate?: string | Date | null;
  invoiceNo?: string | null;
  transactionId?: string | null;
  validUntil?: string | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const { emails, academyName, adminName } = await resolveAcademyAdminContacts(params.academyId);
    if (emails.length === 0) {
      return skippedOutcome(`No academy/admin email for academyId=${params.academyId}`, "subscription_renewal");
    }

    const res = await sendTemplatedEmail({
      templateId: "subscription_renewal",
      to: emails[0],
      cc: emails.length > 1 ? emails.slice(1) : undefined,
      academyId: params.academyId,
      userId: params.actorUserId ?? null,
      data: {
        academyName,
        adminName,
        planName: params.planName,
        billingCycle: params.billingCycle,
        amountPaid: Number(params.amountPaid || 0),
        paymentMode: params.paymentMode || "Manual",
        paymentStatus: params.paymentStatus || "Success",
        paymentDate: formatDateTimeStamp(params.paymentDate || new Date()),
        invoiceNo: params.invoiceNo || undefined,
        transactionId: params.transactionId || undefined,
        validUntil: params.validUntil ? formatReadableDate(params.validUntil) : undefined,
      },
      meta: { source: "subscription_renewal", invoiceNo: params.invoiceNo || null },
    });

    return logResult("subscription_renewal", emails, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifySubscriptionRenewal:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

export async function notifySubscriptionPayment(params: {
  academyId: number;
  subscriptionId?: number | null;
  amount: number;
  paymentMode?: string | null;
  paymentStatus?: string | null;
  invoiceNo?: string | null;
  transactionId?: string | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const { emails, academyName, adminName } = await resolveAcademyAdminContacts(params.academyId);
    if (emails.length === 0) {
      return skippedOutcome(`No academy/admin email for academyId=${params.academyId}`, "subscription_payment");
    }

    let planName = "Academy Subscription Plan";
    let billingPeriod = "";
    if (params.subscriptionId) {
      const [sRows] = await queryRows(
        `SELECT sp.plan_name, s.subscription_start_date, s.subscription_end_date
         FROM cst_academy_subscriptions s
         LEFT JOIN cst_subscription_plans sp ON sp.id = s.plan_id
         WHERE s.id = ? LIMIT 1`,
        [params.subscriptionId]
      );
      if (sRows[0]) {
        planName = sRows[0].plan_name || planName;
        if (sRows[0].subscription_start_date && sRows[0].subscription_end_date) {
          billingPeriod = `${formatReadableDate(sRows[0].subscription_start_date)} to ${formatReadableDate(
            sRows[0].subscription_end_date
          )}`;
        }
      }
    }

    const res = await sendTemplatedEmail({
      templateId: "payment_confirmation",
      to: emails[0],
      cc: emails.length > 1 ? emails.slice(1) : undefined,
      academyId: params.academyId,
      userId: params.actorUserId ?? null,
      data: {
        recipientName: adminName,
        payerName: `${academyName} (${adminName})`,
        playerName: academyName,
        receiptNo: params.invoiceNo || undefined,
        paymentCategory: "Subscription Payment",
        paymentType: `${planName} Payment`,
        paymentStatus: params.paymentStatus || "Success",
        amountPaid: Number(params.amount),
        balanceDue: 0,
        paymentMode: params.paymentMode || "Manual",
        paymentDate: formatDateTimeStamp(new Date()),
        referenceNo: params.transactionId || params.invoiceNo || undefined,
        academyName,
        billingPeriod: billingPeriod || undefined,
      },
      meta: { source: "subscription_payments", subscriptionId: params.subscriptionId ?? null },
    });

    return logResult("subscription_payment", emails, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifySubscriptionPayment:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

export async function notifySubscriptionExpiry(params: {
  academyId: number;
  planName?: string | null;
  expiryDate?: string | null;
  graceEndDate?: string | null;
  graceDaysRemaining?: number;
  isExpired: boolean;
  dedupeDaily?: boolean;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    if (params.dedupeDaily) {
      const [recent] = await queryRows(
        `SELECT id FROM cst_email_logs
         WHERE academy_id = ?
           AND email_type = 'subscription_expiry'
           AND status = 'sent'
           AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
         LIMIT 1`,
        [params.academyId]
      );
      if (recent.length > 0) {
        return skippedOutcome("Daily expiry/grace email already sent within 24h", "subscription_expiry");
      }
    }

    const { emails, academyName, adminName } = await resolveAcademyAdminContacts(params.academyId);
    if (emails.length === 0) {
      return skippedOutcome(`No academy/admin email for academyId=${params.academyId}`, "subscription_expiry");
    }

    const res = await sendTemplatedEmail({
      templateId: "subscription_expiry",
      to: emails[0],
      cc: emails.length > 1 ? emails.slice(1) : undefined,
      academyId: params.academyId,
      userId: params.actorUserId ?? null,
      data: {
        academyName,
        adminName,
        planName: params.planName || "Academy Plan",
        expiryDate: params.expiryDate ? formatReadableDate(params.expiryDate) : undefined,
        graceEndDate: params.graceEndDate ? formatReadableDate(params.graceEndDate) : undefined,
        graceDaysRemaining: params.graceDaysRemaining,
        isExpired: params.isExpired,
      },
      meta: { source: "subscription_expiry", isExpired: params.isExpired },
    });

    return logResult("subscription_expiry", emails, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifySubscriptionExpiry:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 9. Student Enquiries / Free Trial / Contact Notifications
 */
export async function notifyStudentEnquiry(params: {
  academyId: number;
  branchId?: number | null;
  studentName: string;
  phone: string;
  email?: string | null;
  programId?: number | null;
  message?: string | null;
  enquirySource?: string | null;
}): Promise<NotificationOutcome> {
  try {
    const { academyName, branchName, academyEmail, branchEmail } = await resolveAcademyAndBranchNames(
      params.academyId,
      params.branchId
    );
    const { emails: adminEmails } = await resolveAcademyAdminContacts(params.academyId);
    let programName = "";
    if (params.programId) {
      const [pRows] = await queryRows(`SELECT program_name FROM cst_programs WHERE id = ? LIMIT 1`, [params.programId]);
      programName = pRows[0]?.program_name || "";
    }

    const staffRecipients = uniqueValidEmails([branchEmail, academyEmail, ...adminEmails]);
    let adminOutcome: NotificationOutcome = skippedOutcome("No academy contact email", "student_enquiry_admin");

    if (staffRecipients.length > 0) {
      const res = await sendTemplatedEmail({
        templateId: "contact_notification",
        to: staffRecipients[0],
        cc: staffRecipients.length > 1 ? staffRecipients.slice(1) : undefined,
        replyTo: normalizeValidEmail(params.email) || undefined,
        academyId: params.academyId,
        data: {
          senderName: params.studentName,
          senderEmail: params.email || undefined,
          senderPhone: params.phone,
          inquirySubject: `${params.enquirySource || "Website"} Enquiry${programName ? ` — ${programName}` : ""}`,
          message: params.message || `Trial / Admission enquiry submitted by ${params.studentName} (${params.phone}).`,
          academyName,
          branchName: branchName || undefined,
          submittedAt: formatDateTimeStamp(new Date()),
        },
        meta: { source: "student_enquiries", target: "admin" },
      });
      adminOutcome = logResult("student_enquiry_admin", staffRecipients, res);
    }

    const senderEmail = normalizeValidEmail(params.email);
    if (senderEmail) {
      const html = wrapWithBrandedLayout({
        badgeText: "Enquiry Received",
        badgeTone: "green",
        heading: `Thank You for Contacting ${academyName}`,
        subtitle: branchName ? `Branch: ${branchName}` : undefined,
        bodyHtml: `
          <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
            Hello <strong>${escapeHtml(params.studentName)}</strong>, we have received your enquiry and our academy coordinator will reach out shortly.
          </p>
          ${renderKeyValueRows([
            ["Academy", academyName],
            ["Branch", branchName || undefined],
            ["Program Interest", programName || undefined],
            ["Phone", params.phone],
            ["Submitted At", formatDateTimeStamp(new Date())],
          ])}
          ${renderCtaButton("Explore Programs", `${getSiteUrl()}/programs`, "navy")}`,
      });
      const senderRes = await sendEmail({
        to: senderEmail,
        subject: `Enquiry Received — ${academyName}`,
        html,
        emailType: "contact_notification",
        academyId: params.academyId,
        meta: { source: "student_enquiries", target: "enquirer" },
      });
      const senderOutcome = logResult("student_enquiry_confirmation", [senderEmail], senderRes);
      if (!adminOutcome.attempted) return senderOutcome;
    }

    return adminOutcome;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyStudentEnquiry:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 10. Ground Bookings, Requests & Ground Payments
 */
export async function notifyGroundBooking(params: {
  bookingId?: number | null;
  bookingNo?: string | null;
  customerEmail?: string | null;
  customerName: string;
  groundId: number;
  slotId?: number | null;
  bookingDate: string;
  bookingStatus: string;
  totalAmount?: number;
  paidAmount?: number;
  balanceAmount?: number;
  isUpdate?: boolean;
  academyId?: number | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const recipient = normalizeValidEmail(params.customerEmail);
    if (!recipient) {
      return skippedOutcome(`No valid customer_email for booking ${params.bookingNo || params.bookingId}`, "ground_booking");
    }

    const [gRows] = await queryRows(
      `SELECT g.ground_name, g.academy_id, a.academy_name
       FROM cst_ground g
       LEFT JOIN cst_academy a ON a.id = g.academy_id
       WHERE g.id = ? LIMIT 1`,
      [params.groundId]
    );
    const groundName = gRows[0]?.ground_name || "Cricket Ground";
    const academyName = gRows[0]?.academy_name || "CST Sports";
    const academyId = params.academyId ?? gRows[0]?.academy_id ?? null;

    let slotLabel = "";
    if (params.slotId) {
      const [sRows] = await queryRows(
        `SELECT slot_name, start_time, end_time FROM cst_ground_slots WHERE id = ? LIMIT 1`,
        [params.slotId]
      );
      if (sRows[0]) {
        slotLabel = sRows[0].slot_name || `${sRows[0].start_time} - ${sRows[0].end_time}`;
      }
    }

    const actionWord = params.isUpdate ? "Updated" : "Confirmed";
    const badgeTone = params.bookingStatus === "Cancelled" ? "red" : "green";
    const html = wrapWithBrandedLayout({
      badgeText: `Ground Booking ${actionWord}`,
      badgeTone,
      heading: `Ground Booking ${params.bookingStatus}`,
      subtitle: `${groundName} • ${academyName}`,
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          Hello <strong>${escapeHtml(params.customerName)}</strong>, your ground booking details are summarized below.
        </p>
        ${renderKeyValueRows([
          ["Booking Reference", params.bookingNo || (params.bookingId ? `GB-${params.bookingId}` : undefined)],
          ["Ground", groundName],
          ["Booking Date", formatReadableDate(params.bookingDate)],
          ["Slot", slotLabel || undefined],
          ["Booking Status", params.bookingStatus],
          ["Total Fee", params.totalAmount !== undefined ? formatInr(params.totalAmount) : undefined],
          ["Paid Amount", params.paidAmount !== undefined ? formatInr(params.paidAmount) : undefined],
          ["Balance Due", params.balanceAmount !== undefined ? formatInr(params.balanceAmount) : undefined],
        ])}
        ${renderCtaButton("View My Bookings", `${getSiteUrl()}/my-bookings`, "navy")}`,
    });

    const res = await sendEmail({
      to: recipient,
      subject: `Ground Booking ${params.bookingStatus}${params.bookingNo ? ` (${params.bookingNo})` : ""} — ${groundName}`,
      html,
      emailType: "ground_booking",
      academyId,
      userId: params.actorUserId ?? null,
      meta: { source: "ground_bookings", bookingId: params.bookingId ?? null, status: params.bookingStatus },
    });

    return logResult("ground_booking", [recipient], res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyGroundBooking:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

export async function notifyGroundBookingRequest(params: {
  requestNumber: string;
  customerName: string;
  customerEmail?: string | null;
  mobile: string;
  groundId: number;
  bookingDate: string;
  startTime: string;
  endTime: string;
  requestStatus: string;
  adminRemarks?: string | null;
}): Promise<NotificationOutcome> {
  try {
    const [gRows] = await queryRows(
      `SELECT g.ground_name, g.email AS ground_email, g.academy_id, g.branch_id,
              a.academy_name, a.email AS academy_email
       FROM cst_ground g
       LEFT JOIN cst_academy a ON a.id = g.academy_id
       WHERE g.id = ? LIMIT 1`,
      [params.groundId]
    );
    const groundName = gRows[0]?.ground_name || "Cricket Ground";
    const academyName = gRows[0]?.academy_name || "CST Sports";
    const academyId = gRows[0]?.academy_id ?? null;

    const customerRecipient = normalizeValidEmail(params.customerEmail);
    let primaryOutcome: NotificationOutcome = skippedOutcome("No customer email on booking request", "ground_booking_request");

    if (customerRecipient) {
      const badgeTone =
        params.requestStatus === "Approved"
          ? "green"
          : params.requestStatus === "Rejected" || params.requestStatus === "Cancelled"
          ? "red"
          : "navy";
      const html = wrapWithBrandedLayout({
        badgeText: `Booking Request ${params.requestStatus}`,
        badgeTone,
        heading: `Ground Booking Request: ${params.requestStatus}`,
        subtitle: `${groundName} • ${academyName}`,
        bodyHtml: `
          <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
            Hello <strong>${escapeHtml(params.customerName)}</strong>, here is an update on your ground booking request.
          </p>
          ${renderKeyValueRows([
            ["Request No", params.requestNumber],
            ["Ground", groundName],
            ["Date", formatReadableDate(params.bookingDate)],
            ["Time Window", `${params.startTime} - ${params.endTime}`],
            ["Status", params.requestStatus],
            ["Admin Remarks", params.adminRemarks || undefined],
          ])}`,
      });
      const res = await sendEmail({
        to: customerRecipient,
        subject: `Ground Booking Request ${params.requestStatus} (${params.requestNumber}) — ${groundName}`,
        html,
        emailType: "ground_booking",
        academyId,
        meta: { source: "ground_booking_requests", requestNumber: params.requestNumber },
      });
      primaryOutcome = logResult("ground_booking_request_customer", [customerRecipient], res);
    }

    // Notify both academy and branch administrators whenever the request is
    // submitted or its status changes. Pending requests are locked on the
    // public calendar; Approved requests become Booked after this update.
    const [adminRows] = await queryRows(
      `SELECT email
       FROM cst_users
       WHERE is_deleted = 0
         AND status = 1
         AND email IS NOT NULL
         AND (
           (academy_id = ? AND LOWER(user_type) LIKE '%academy%admin%')
           OR (academy_id = ? AND branch_id = ? AND LOWER(user_type) LIKE '%branch%admin%')
         )`,
      [academyId, academyId, gRows[0]?.branch_id ?? null]
    );
    const staffEmails = uniqueValidEmails([
      gRows[0]?.ground_email,
      gRows[0]?.academy_email,
      ...adminRows.map((row) => (row as unknown as { email?: string | null }).email),
    ]);
    if (staffEmails.length > 0) {
      await sendTemplatedEmail({
        templateId: "contact_notification",
        to: staffEmails[0],
        cc: staffEmails.length > 1 ? staffEmails.slice(1) : undefined,
        academyId,
        data: {
          senderName: params.customerName,
          senderEmail: params.customerEmail || undefined,
          senderPhone: params.mobile,
          inquirySubject: `Ground Booking ${params.requestStatus} (${params.requestNumber}) — ${groundName}`,
          message: `${params.requestStatus === "Pending" ? "Requested" : "Status changed to"} ${params.requestStatus}: ${formatReadableDate(params.bookingDate)} (${params.startTime} - ${params.endTime}).`,
          academyName,
        },
        meta: { source: "ground_booking_requests_admin", requestNumber: params.requestNumber, requestStatus: params.requestStatus },
      });
    }

    return primaryOutcome;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyGroundBookingRequest:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

export async function notifyGroundPayment(params: {
  bookingId: number;
  groundPaymentId?: number | null;
  amount: number;
  paymentMode?: string | null;
  transactionNo?: string | null;
  paymentDate?: string | Date | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const [rows] = await queryRows(
      `SELECT gb.booking_no, gb.customer_name, gb.customer_email, gb.booking_date,
              gb.balance_amount, gb.payment_status, gb.ground_id,
              gs.slot_name, gs.start_time, gs.end_time,
              g.ground_name, g.academy_id, a.academy_name, b.branch_name
       FROM cst_ground_bookings gb
       INNER JOIN cst_ground g ON g.id = gb.ground_id
       LEFT JOIN cst_ground_slots gs ON gs.id = gb.slot_id
       LEFT JOIN cst_academy a ON a.id = g.academy_id
       LEFT JOIN cst_branch b ON b.id = g.branch_id
       WHERE gb.id = ? LIMIT 1`,
      [params.bookingId]
    );
    if (rows.length === 0) return skippedOutcome(`Ground booking ${params.bookingId} not found`, "ground_payment");

    const row = rows[0];
    const recipient = normalizeValidEmail(row.customer_email);
    if (!recipient) return skippedOutcome(`No valid customer_email on booking ${row.booking_no}`, "ground_payment");

    const slotLabel = row.slot_name || (row.start_time ? `${row.start_time} - ${row.end_time}` : "");
    const balanceDue = Number(row.balance_amount ?? 0);
    const paymentStatus = row.payment_status || (balanceDue <= 0 ? "Paid" : "Partial");

    const res = await sendTemplatedEmail({
      templateId: "payment_confirmation",
      to: recipient,
      academyId: row.academy_id ?? null,
      userId: params.actorUserId ?? null,
      data: {
        recipientName: row.customer_name || "Customer",
        payerName: row.customer_name || "Customer",
        playerName: row.customer_name || "Customer",
        receiptNo: params.groundPaymentId ? `GP-${params.groundPaymentId}` : row.booking_no,
        paymentCategory: "Ground Booking Fee",
        paymentType: `Ground Booking Payment (${row.ground_name})`,
        paymentStatus,
        amountPaid: Number(params.amount),
        balanceDue,
        paymentMode: params.paymentMode || "Cash",
        paymentDate: formatDateTimeStamp(params.paymentDate),
        referenceNo: params.transactionNo || row.booking_no,
        academyName: row.academy_name || "CST Sports",
        branchName: row.branch_name || undefined,
        groundName: `${row.ground_name}${slotLabel ? ` (${slotLabel})` : ""}`,
        billingPeriod: row.booking_date ? formatReadableDate(row.booking_date) : undefined,
      },
      meta: { source: "ground_payments", bookingId: params.bookingId },
    });

    return logResult("ground_payment", [recipient], res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyGroundPayment:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 11. Individual 1:1 Training Notification
 */
export async function notifyIndividualTraining(params: {
  trainingId: number;
  academyId: number;
  branchId: number;
  userProgramId: number;
  coachUserId: number;
  trainingDays: string;
  startTime: string;
  endTime: string;
  startDate: string;
  status: string;
  isUpdate?: boolean;
}): Promise<NotificationOutcome> {
  try {
    const [playerRows] = await queryRows(
      `SELECT ap.email AS ap_email, u.email AS u_email, CONCAT_WS(' ', ap.first_name, ap.last_name) AS player_name,
              p.program_name, a.academy_name
       FROM cst_user_programs up
       INNER JOIN cst_admission_players ap ON ap.id = up.admission_players_id
       LEFT JOIN cst_users u ON u.id = ap.user_id
       LEFT JOIN cst_programs p ON p.id = up.program_id
       LEFT JOIN cst_academy a ON a.id = ?
       WHERE up.id = ? LIMIT 1`,
      [params.academyId, params.userProgramId]
    );
    const [coachRows] = await queryRows(
      `SELECT email, CONCAT_WS(' ', first_name, last_name) AS coach_name FROM cst_users WHERE id = ? LIMIT 1`,
      [params.coachUserId]
    );

    const recipients = uniqueValidEmails([playerRows[0]?.ap_email, playerRows[0]?.u_email]);
    if (recipients.length === 0) {
      return skippedOutcome(`No valid player email for user_program_id=${params.userProgramId}`, "individual_training");
    }

    const coachName = coachRows[0]?.coach_name || "Assigned Coach";
    const academyName = playerRows[0]?.academy_name || "CST Sports Academy";
    const playerName = playerRows[0]?.player_name || "Player";
    const cc = uniqueValidEmails([coachRows[0]?.email]).filter((e) => !recipients.includes(e));

    const html = wrapWithBrandedLayout({
      badgeText: params.isUpdate ? "1:1 Training Updated" : "1:1 Training Scheduled",
      badgeTone: params.status === "Cancelled" ? "red" : "green",
      heading: `Personal 1:1 Training Schedule`,
      subtitle: `${academyName}${playerRows[0]?.program_name ? ` • ${playerRows[0].program_name}` : ""}`,
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          Hello <strong>${escapeHtml(playerName)}</strong>, your 1:1 personal training session details are listed below:
        </p>
        ${renderKeyValueRows([
          ["Player", playerName],
          ["Personal Coach", coachName],
          ["Training Days", params.trainingDays],
          ["Time Slot", `${params.startTime} - ${params.endTime}`],
          ["Start Date", formatReadableDate(params.startDate)],
          ["Status", params.status],
        ])}`,
    });

    const res = await sendEmail({
      to: recipients[0],
      cc: [...recipients.slice(1), ...cc],
      subject: `1:1 Training ${params.isUpdate ? "Update" : "Confirmation"} — ${playerName} (${params.status})`,
      html,
      emailType: "individual_training",
      academyId: params.academyId,
      meta: { source: "individual_training", trainingId: params.trainingId },
    });

    return logResult("individual_training", [...recipients, ...cc], res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyIndividualTraining:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 12. Tournament Notifications (Creation, Update, Team Registration, Player Selection)
 */
export async function notifyTournamentNotification(params: {
  tournamentId: number;
  academyId?: number | null;
  branchId?: number | null;
  event: "created" | "updated" | "team_registered" | "player_added";
  teamName?: string | null;
  registrationNo?: string | null;
  userId?: number | null;
  outsidePlayerId?: number | null;
  recipientEmail?: string | null;
  playerFee?: number;
}): Promise<NotificationOutcome> {
  try {
    const [tRows] = await queryRows(
      `SELECT t.tournament_name, t.tournament_code, t.tournament_type, t.start_date, t.end_date,
              t.category, t.age_group, t.team_fee, t.status, t.academy_id, t.branch_id,
              a.academy_name, b.branch_name
       FROM cst_tournaments t
       LEFT JOIN cst_academy a ON a.id = t.academy_id
       LEFT JOIN cst_branch b ON b.id = t.branch_id
       WHERE t.id = ? LIMIT 1`,
      [params.tournamentId]
    );
    if (tRows.length === 0) return skippedOutcome(`Tournament ${params.tournamentId} not found`, "tournament_notification");

    const t = tRows[0];
    const academyId = params.academyId ?? t.academy_id ?? null;
    const academyName = t.academy_name || "CST Sports";

    let playerName = "Participant";
    const resolvedEmails: Array<unknown> = [params.recipientEmail];

    if (params.userId) {
      const [uRows] = await queryRows(
        `SELECT email, CONCAT_WS(' ', first_name, last_name) AS name FROM cst_users WHERE id = ? LIMIT 1`,
        [params.userId]
      );
      if (uRows[0]) {
        resolvedEmails.push(uRows[0].email);
        playerName = uRows[0].name || playerName;
      }
    } else if (params.outsidePlayerId) {
      const [opRows] = await queryRows(
        `SELECT email, player_name FROM cst_outside_players WHERE id = ? LIMIT 1`,
        [params.outsidePlayerId]
      );
      if (opRows[0]) {
        resolvedEmails.push(opRows[0].email);
        playerName = opRows[0].player_name || playerName;
      }
    }

    if (params.event === "created" || params.event === "updated" || params.event === "team_registered") {
      if (academyId) {
        const { emails: adminEmails } = await resolveAcademyAdminContacts(Number(academyId));
        resolvedEmails.push(...adminEmails);
      }
    }

    const recipients = uniqueValidEmails(resolvedEmails);
    if (recipients.length === 0) {
      return skippedOutcome(`No valid email for tournament ${t.tournament_name}`, "tournament_notification");
    }

    const headingMap = {
      created: `Tournament Created: ${t.tournament_name}`,
      updated: `Tournament Updated: ${t.tournament_name}`,
      team_registered: `Team Registered: ${params.teamName || "Squad"} in ${t.tournament_name}`,
      player_added: `Selected for Tournament: ${t.tournament_name}`,
    };

    const html = wrapWithBrandedLayout({
      badgeText: "Tournament Notification",
      badgeTone: params.event === "updated" ? "navy" : "green",
      heading: headingMap[params.event],
      subtitle: `${academyName}${t.branch_name ? ` • ${t.branch_name}` : ""}`,
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          ${
            params.event === "player_added"
              ? `Congratulations <strong>${escapeHtml(playerName)}</strong>! You have been enrolled in <strong>${escapeHtml(
                  t.tournament_name
                )}</strong>.`
              : `Here is the latest official update for <strong>${escapeHtml(t.tournament_name)}</strong>:`
          }
        </p>
        ${renderKeyValueRows([
          ["Tournament Name", t.tournament_name],
          ["Tournament Code", t.tournament_code],
          ["Format / Type", t.tournament_type],
          ["Category / Age", [t.category, t.age_group].filter(Boolean).join(" • ") || undefined],
          ["Schedule", t.start_date ? `${formatReadableDate(t.start_date)}${t.end_date ? ` - ${formatReadableDate(t.end_date)}` : ""}` : undefined],
          ["Team", params.teamName || undefined],
          ["Registration No", params.registrationNo || undefined],
          ["Player / Entry Fee", params.playerFee ? formatInr(params.playerFee) : t.team_fee ? formatInr(t.team_fee) : undefined],
          ["Status", t.status],
        ])}`,
    });

    const res = await sendEmail({
      to: recipients[0],
      cc: recipients.length > 1 ? recipients.slice(1) : undefined,
      subject: `${headingMap[params.event]} (${t.tournament_code || "Tournament"})`,
      html,
      emailType: "tournament_notification",
      academyId,
      userId: params.userId ?? null,
      meta: { source: "tournaments", tournamentId: params.tournamentId, event: params.event },
    });

    return logResult(`tournament_${params.event}`, recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyTournamentNotification:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 13. Match Squad Selection Notification
 */
export async function notifyMatchPlayerSelection(params: {
  matchId: number;
  teamId: number;
  userId?: number | null;
  outsidePlayerId?: number | null;
  playerFee?: number;
  paidAmount?: number;
}): Promise<NotificationOutcome> {
  try {
    const [mRows] = await queryRows(
      `SELECT m.match_no, m.match_date, m.match_time, m.academy_id, a.academy_name, t.team_name, g.ground_name
       FROM cst_matches m
       LEFT JOIN cst_academy a ON a.id = m.academy_id
       LEFT JOIN cst_teams t ON t.id = ?
       LEFT JOIN cst_ground g ON g.id = m.ground_id
       WHERE m.id = ? LIMIT 1`,
      [params.teamId, params.matchId]
    );
    if (mRows.length === 0) return skippedOutcome(`Match ${params.matchId} not found`, "match_selection");
    const match = mRows[0];

    let recipient: string | null = null;
    let playerName = "Player";

    if (params.userId) {
      const [uRows] = await queryRows(
        `SELECT email, CONCAT_WS(' ', first_name, last_name) AS name FROM cst_users WHERE id = ? LIMIT 1`,
        [params.userId]
      );
      recipient = normalizeValidEmail(uRows[0]?.email);
      playerName = uRows[0]?.name || playerName;
    } else if (params.outsidePlayerId) {
      const [opRows] = await queryRows(
        `SELECT email, player_name FROM cst_outside_players WHERE id = ? LIMIT 1`,
        [params.outsidePlayerId]
      );
      recipient = normalizeValidEmail(opRows[0]?.email);
      playerName = opRows[0]?.player_name || playerName;
    }

    if (!recipient) return skippedOutcome("No email on selected squad player", "match_selection");

    const html = wrapWithBrandedLayout({
      badgeText: "Match Squad Selection",
      badgeTone: "navy",
      heading: `Selected for Match ${match.match_no || ""}`.trim(),
      subtitle: match.academy_name || "CST Sports",
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          Congratulations <strong>${escapeHtml(playerName)}</strong>! You have been selected for an upcoming match squad.
        </p>
        ${renderKeyValueRows([
          ["Match No", match.match_no],
          ["Team", match.team_name || undefined],
          ["Ground", match.ground_name || undefined],
          ["Match Date", match.match_date ? formatReadableDate(match.match_date) : undefined],
          ["Match Time", match.match_time || undefined],
          ["Match Fee", params.playerFee ? formatInr(params.playerFee) : undefined],
        ])}`,
    });

    const res = await sendEmail({
      to: recipient,
      subject: `Match Squad Call-Up: ${match.match_no || "Upcoming Match"} (${match.team_name || "Squad"})`,
      html,
      emailType: "match_notification",
      academyId: match.academy_id ?? null,
      userId: params.userId ?? null,
      meta: { source: "match_players", matchId: params.matchId, teamId: params.teamId },
    });

    return logResult("match_selection", [recipient], res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyMatchPlayerSelection:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 14. Order Payment Receipt
 */
export async function notifyOrderPayment(params: {
  orderId: number;
  orderPaymentId?: number | null;
  amount: number;
  paymentMethod?: string | null;
  transactionNo?: string | null;
  paymentDate?: string | Date | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const [rows] = await queryRows(
      `SELECT o.order_no, o.academy_id, o.customer_name, o.customer_email, o.grand_total, o.payment_status,
              u.email AS user_email, pu.email AS public_email, a.academy_name
       FROM cst_orders o
       LEFT JOIN cst_users u ON u.id = o.customer_user_id
       LEFT JOIN cst_public_users pu ON pu.id = o.public_user_id
       LEFT JOIN cst_academy a ON a.id = o.academy_id
       WHERE o.id = ? LIMIT 1`,
      [params.orderId]
    );
    if (rows.length === 0) return skippedOutcome(`Order ${params.orderId} not found`, "order_payment");

    const row = rows[0];
    const recipients = uniqueValidEmails([row.customer_email, row.user_email, row.public_email]);
    if (recipients.length === 0) {
      return skippedOutcome(`No customer email on order ${row.order_no}`, "order_payment");
    }

    const res = await sendTemplatedEmail({
      templateId: "payment_confirmation",
      to: recipients[0],
      academyId: row.academy_id ?? null,
      userId: params.actorUserId ?? null,
      data: {
        recipientName: row.customer_name || "Customer",
        payerName: row.customer_name || "Customer",
        playerName: row.customer_name || "Customer",
        receiptNo: params.orderPaymentId ? `ORDP-${params.orderPaymentId}` : row.order_no,
        paymentCategory: "Store Order Payment",
        paymentType: `Store Order Payment (${row.order_no})`,
        paymentStatus: row.payment_status || "Paid",
        amountPaid: Number(params.amount),
        paymentMode: params.paymentMethod || "Online",
        paymentDate: formatDateTimeStamp(params.paymentDate),
        referenceNo: params.transactionNo || row.order_no,
        academyName: row.academy_name || "CST Sports Store",
      },
      meta: { source: "order_payments", orderId: params.orderId },
    });

    return logResult("order_payment", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyOrderPayment:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

async function resolveSuperAdminRecipients(): Promise<string[]> {
  const [rows] = await queryRows(
    `SELECT DISTINCT u.email
     FROM cst_users u
     LEFT JOIN cst_roles r ON LOWER(TRIM(r.role_name)) = LOWER(TRIM(u.user_type))
     LEFT JOIN cst_role_permissions rp ON rp.role_id = r.id
     LEFT JOIN cst_permissions p ON p.id = rp.permission_id
     WHERE u.is_deleted = 0
       AND u.status = 1
       AND u.email IS NOT NULL
       AND TRIM(u.email) != ''
       AND (
         LOWER(REPLACE(TRIM(COALESCE(u.user_type, '')), '_', ' ')) IN ('super admin', 'superadmin')
         OR p.permission_name = 'super_pawer_all'
       )`
  );

  const envExtra = String(process.env.SUPER_ADMIN_NOTIFICATION_EMAILS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return uniqueValidEmails([...rows.map((r: RowDataPacket) => r.email), ...envExtra]);
}

function formatTimeDisplay(timeStr: unknown): string {
  const raw = String(timeStr || "").trim();
  if (!raw) return "TBD";
  const parts = raw.split(":");
  if (parts.length < 2) return raw;
  const h = Number(parts[0]);
  const m = parts[1].padStart(2, "0");
  if (!Number.isFinite(h)) return raw;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${m} ${suffix}`;
}

async function loadExternalGroundBookingEmailRow(bookingId: number) {
  const [rows] = await queryRows(
    `SELECT
       eb.id,
       eb.booking_reference,
       eb.academy_id,
       eb.branch_id,
       eb.external_ground_id,
       eb.match_id,
       eb.tournament_id,
       DATE_FORMAT(eb.booking_date, '%Y-%m-%d') AS booking_date,
       TIME_FORMAT(eb.start_time, '%H:%i:%s') AS start_time,
       TIME_FORMAT(eb.end_time, '%H:%i:%s') AS end_time,
       eb.booking_status,
       eb.management_remarks,
       eb.rejection_reason,
       a.academy_name,
       a.email AS academy_email,
       b.branch_name,
       b.email AS branch_email,
       eg.ground_name,
       eg.ground_code,
       eg.owner_name,
       eg.owner_mobile,
       eg.address AS ground_address,
       eg.city AS ground_city,
       m.match_no,
       t.tournament_name,
       CONCAT_WS(' ', reqU.first_name, reqU.last_name) AS requested_by_name,
       reqU.email AS requested_by_email
     FROM cst_external_ground_bookings eb
     LEFT JOIN cst_academy a ON a.id = eb.academy_id
     LEFT JOIN cst_branch b ON b.id = eb.branch_id
     LEFT JOIN cst_external_grounds eg ON eg.id = eb.external_ground_id
     LEFT JOIN cst_matches m ON m.id = eb.match_id
     LEFT JOIN cst_tournaments t ON t.id = COALESCE(eb.tournament_id, m.tournament_id)
     LEFT JOIN cst_users reqU ON reqU.id = eb.requested_by
     WHERE eb.id = ?
     LIMIT 1`,
    [bookingId]
  );
  return rows[0] || null;
}

/**
 * 15. External Ground Booking Request Created -> Email Super Admins
 */
export async function notifySuperAdminsExternalGroundBooking(params: {
  bookingId: number;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const row = await loadExternalGroundBookingEmailRow(params.bookingId);
    if (!row) {
      return skippedOutcome(`External ground booking ${params.bookingId} not found`, "external_ground_request");
    }

    const recipients = await resolveSuperAdminRecipients();
    if (recipients.length === 0) {
      return skippedOutcome("No active Super Admin email addresses configured", "external_ground_request");
    }

    const matchName = row.tournament_name
      ? `${row.match_no || `Match #${row.match_id}`} (${row.tournament_name})`
      : row.match_no || (row.match_id ? `Match #${row.match_id}` : "Scheduled Match");

    const ctaUrl = `${getSiteUrl()}/next_panel/external-ground-bookings?bookingId=${row.id}`;
    const html = wrapWithBrandedLayout({
      badgeText: "New Booking Request",
      badgeTone: "navy",
      heading: "New External Ground Booking Request",
      subtitle: `${row.booking_reference} • Pending Review`,
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          A new external ground booking request has been submitted and requires Super Admin review.
        </p>
        ${renderKeyValueRows([
          ["Booking Reference", row.booking_reference],
          ["Academy Name", row.academy_name || "CST Sports Academy"],
          ["Branch Name", row.branch_name || "Head Office / All Branches"],
          ["Match Name", matchName],
          ["Ground Name", row.ground_name ? `${row.ground_name}${row.ground_city ? ` (${row.ground_city})` : ""}` : undefined],
          ["Booking Date", formatReadableDate(row.booking_date)],
          ["Start Time", formatTimeDisplay(row.start_time)],
          ["End Time", formatTimeDisplay(row.end_time)],
          ["Requested By", row.requested_by_name || row.requested_by_email || "Academy Admin"],
          ["Current Status", row.booking_status || "Pending"],
        ])}
        ${renderCtaButton("Review Booking Request", ctaUrl)}
      `,
    });

    const res = await sendEmail({
      to: recipients,
      subject: `New External Ground Booking Request - ${row.booking_reference} (${row.ground_name || "External Ground"})`,
      html,
      emailType: "external_ground_booking_request",
      academyId: row.academy_id ?? null,
      userId: params.actorUserId ?? null,
      meta: {
        source: "external_ground_bookings",
        bookingId: row.id,
        bookingReference: row.booking_reference,
      },
    });

    return logResult("external_ground_request", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifySuperAdminsExternalGroundBooking:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}

/**
 * 16. External Ground Booking Status Updated -> Email Requesting Academy / User
 */
export async function notifyAcademyExternalGroundBookingStatus(params: {
  bookingId: number;
  oldStatus?: string | null;
  newStatus: string;
  remarks?: string | null;
  rejectionReason?: string | null;
  actorUserId?: number | null;
}): Promise<NotificationOutcome> {
  try {
    const row = await loadExternalGroundBookingEmailRow(params.bookingId);
    if (!row) {
      return skippedOutcome(`External ground booking ${params.bookingId} not found`, "external_ground_status");
    }

    const academyContacts = row.academy_id
      ? await resolveAcademyAdminContacts(Number(row.academy_id))
      : { emails: [], academyName: "CST Sports Academy", adminName: "Administrator" };

    const recipients = uniqueValidEmails([
      row.requested_by_email,
      row.branch_email,
      ...academyContacts.emails,
    ]);

    if (recipients.length === 0) {
      return skippedOutcome(`No academy/requester email on booking ${row.booking_reference}`, "external_ground_status");
    }

    const tone: "green" | "red" | "navy" =
      params.newStatus === "Confirmed"
        ? "green"
        : params.newStatus === "Rejected"
        ? "red"
        : "navy";

    const matchUrl = `${getSiteUrl()}/next_panel/matches`;
    const html = wrapWithBrandedLayout({
      badgeText: params.newStatus,
      badgeTone: tone,
      heading: `External Ground Booking ${params.newStatus}`,
      subtitle: `${row.booking_reference} • ${row.ground_name || "External Ground"}`,
      bodyHtml: `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#071E26;">
          The Super Admin team has updated the status of your external ground booking request.
        </p>
        ${renderKeyValueRows([
          ["Booking Reference", row.booking_reference],
          ["Ground Name", row.ground_name || undefined],
          ["Match", row.match_no || (row.match_id ? `Match #${row.match_id}` : undefined)],
          ["Booking Date", formatReadableDate(row.booking_date)],
          ["Time Slot", `${formatTimeDisplay(row.start_time)} - ${formatTimeDisplay(row.end_time)}`],
          ["Previous Status", params.oldStatus || undefined],
          ["Updated Status", params.newStatus],
          ["Management Remarks", params.remarks || row.management_remarks || undefined],
          ["Rejection Reason", params.rejectionReason || row.rejection_reason || undefined],
        ])}
        ${renderCtaButton("View Matches", matchUrl)}
      `,
    });

    const res = await sendEmail({
      to: recipients,
      subject: `External Ground Booking ${params.newStatus}: ${row.booking_reference} (${row.ground_name || "Ground"})`,
      html,
      emailType: "external_ground_booking_status",
      academyId: row.academy_id ?? null,
      userId: params.actorUserId ?? null,
      meta: {
        source: "external_ground_bookings",
        bookingId: row.id,
        bookingReference: row.booking_reference,
        newStatus: params.newStatus,
      },
    });

    return logResult("external_ground_status", recipients, res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[EmailNotify] Unexpected error in notifyAcademyExternalGroundBookingStatus:", msg);
    return { attempted: true, sent: false, recipients: [], logId: null, error: msg };
  }
}
