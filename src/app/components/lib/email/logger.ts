import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import pool from "../db";
import type { EmailLogRecord, EmailLogStatus } from "./types";

export interface EmailLogDbAdapter {
  query<T = unknown>(sql: string, params?: unknown[]): Promise<[T, unknown]>;
}

const globalForEmailLog = globalThis as typeof globalThis & {
  _cstEmailLogsTablePromise?: Promise<void>;
  _cstEmailLogsTestDb?: EmailLogDbAdapter | null;
};

function getDb(): EmailLogDbAdapter {
  return globalForEmailLog._cstEmailLogsTestDb || (pool as unknown as Pool);
}

export function setEmailLogDbForTesting(adapter: EmailLogDbAdapter | null): void {
  globalForEmailLog._cstEmailLogsTestDb = adapter;
}

const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS \`cst_email_logs\` (
  \`id\` BIGINT NOT NULL AUTO_INCREMENT,
  \`academy_id\` INT DEFAULT NULL,
  \`user_id\` INT DEFAULT NULL,
  \`recipient\` VARCHAR(500) NOT NULL,
  \`cc_recipients\` VARCHAR(500) DEFAULT NULL,
  \`bcc_recipients\` VARCHAR(500) DEFAULT NULL,
  \`subject\` VARCHAR(255) NOT NULL,
  \`email_type\` VARCHAR(80) NOT NULL DEFAULT 'custom',
  \`status\` ENUM('pending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
  \`message_id\` VARCHAR(255) DEFAULT NULL,
  \`provider\` VARCHAR(50) NOT NULL DEFAULT 'gmail_smtp',
  \`error_details\` TEXT DEFAULT NULL,
  \`meta_json\` JSON DEFAULT NULL,
  \`sent_at\` TIMESTAMP NULL DEFAULT NULL,
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_email_logs_academy\` (\`academy_id\`),
  KEY \`idx_email_logs_user\` (\`user_id\`),
  KEY \`idx_email_logs_type_status\` (\`email_type\`, \`status\`),
  KEY \`idx_email_logs_created_at\` (\`created_at\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export async function ensureEmailLogsTable(): Promise<void> {
  if (globalForEmailLog._cstEmailLogsTestDb) return;
  if (!globalForEmailLog._cstEmailLogsTablePromise) {
    globalForEmailLog._cstEmailLogsTablePromise = getDb()
      .query(CREATE_TABLE_SQL)
      .then(() => undefined)
      .catch((err) => {
        globalForEmailLog._cstEmailLogsTablePromise = undefined;
        throw err;
      });
  }
  await globalForEmailLog._cstEmailLogsTablePromise;
}

function sanitizeMetaForStorage(meta?: Record<string, unknown>): string | null {
  if (!meta || typeof meta !== "object") return null;
  const blocked = new Set(["password", "pass", "smtp_password", "secret", "token", "auth"]);
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (blocked.has(key.toLowerCase())) continue;
    safe[key] = value;
  }
  try {
    const serialized = JSON.stringify(safe);
    return serialized.length > 4000 ? serialized.slice(0, 4000) : serialized;
  } catch {
    return null;
  }
}

export interface CreateEmailLogInput {
  academyId?: number | null;
  userId?: number | null;
  recipient: string;
  ccRecipients?: string | null;
  bccRecipients?: string | null;
  subject: string;
  emailType: string;
  provider?: string;
  meta?: Record<string, unknown>;
}

export async function createEmailLog(input: CreateEmailLogInput): Promise<number | null> {
  try {
    await ensureEmailLogsTable();
    const [result] = await getDb().query<ResultSetHeader>(
      `INSERT INTO cst_email_logs (
        academy_id,
        user_id,
        recipient,
        cc_recipients,
        bcc_recipients,
        subject,
        email_type,
        status,
        provider,
        meta_json,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, NOW(), NOW())`,
      [
        input.academyId ?? null,
        input.userId ?? null,
        input.recipient.slice(0, 500),
        input.ccRecipients ? input.ccRecipients.slice(0, 500) : null,
        input.bccRecipients ? input.bccRecipients.slice(0, 500) : null,
        input.subject.slice(0, 255),
        input.emailType.slice(0, 80),
        (input.provider || "gmail_smtp").slice(0, 50),
        sanitizeMetaForStorage(input.meta),
      ]
    );
    return result?.insertId ? Number(result.insertId) : null;
  } catch (err) {
    console.error("[EmailLogger] Failed to create cst_email_logs row:", err);
    return null;
  }
}

export async function markEmailLogSent(
  logId: number | null,
  messageId: string | null
): Promise<void> {
  if (!logId) return;
  try {
    await getDb().query(
      `UPDATE cst_email_logs
       SET status = 'sent',
           message_id = ?,
           error_details = NULL,
           sent_at = NOW(),
           updated_at = NOW()
       WHERE id = ?`,
      [messageId ? messageId.slice(0, 255) : null, logId]
    );
  } catch (err) {
    console.error("[EmailLogger] Failed to mark email log sent:", err);
  }
}

export async function markEmailLogFailed(
  logId: number | null,
  errorDetails: string
): Promise<void> {
  if (!logId) return;
  try {
    await getDb().query(
      `UPDATE cst_email_logs
       SET status = 'failed',
           error_details = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [errorDetails.slice(0, 4000), logId]
    );
  } catch (err) {
    console.error("[EmailLogger] Failed to mark email log failed:", err);
  }
}

export interface QueryEmailLogsOptions {
  academyId?: number | null;
  status?: EmailLogStatus | string | null;
  emailType?: string | null;
  search?: string | null;
  page?: number;
  limit?: number;
}

export interface QueryEmailLogsResult {
  logs: EmailLogRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function queryEmailLogs(
  options: QueryEmailLogsOptions = {}
): Promise<QueryEmailLogsResult> {
  await ensureEmailLogsTable();
  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(options.limit) || 20));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: unknown[] = [];

  if (options.academyId) {
    where.push("l.academy_id = ?");
    params.push(Number(options.academyId));
  }
  if (options.status && ["pending", "sent", "failed"].includes(options.status)) {
    where.push("l.status = ?");
    params.push(options.status);
  }
  if (options.emailType) {
    where.push("l.email_type = ?");
    params.push(options.emailType);
  }
  if (options.search && options.search.trim()) {
    const like = `%${options.search.trim()}%`;
    where.push(
      "(l.recipient LIKE ? OR l.subject LIKE ? OR l.message_id LIKE ? OR l.email_type LIKE ?)"
    );
    params.push(like, like, like, like);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [countRows] = await getDb().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM cst_email_logs l ${whereClause}`,
    params
  );
  const total = Number(countRows?.[0]?.total || 0);

  const [rows] = await getDb().query<RowDataPacket[]>(
    `SELECT
        l.*,
        a.academy_name,
        CONCAT_WS(' ', u.first_name, u.last_name) AS sender_name
     FROM cst_email_logs l
     LEFT JOIN cst_academy a ON a.id = l.academy_id
     LEFT JOIN cst_users u ON u.id = l.user_id
     ${whereClause}
     ORDER BY l.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    logs: (rows || []) as unknown as EmailLogRecord[],
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
