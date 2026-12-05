/**
 * Shared email and phone normalization & uniqueness checks across cst_users and cst_umpires.
 */

export function normalizePhoneDigits(phone) {
    if (phone === null || phone === undefined) return "";
    return String(phone).replace(/\D/g, "");
}

function buildPhoneCandidates(rawPhone) {
    const trimmed = String(rawPhone || "").trim();
    const digits = normalizePhoneDigits(trimmed);
    const candidates = new Set();
    if (trimmed) candidates.add(trimmed);
    if (digits) {
        candidates.add(digits);
        if (digits.length === 12 && digits.startsWith("91")) {
            candidates.add(digits.slice(2));
        } else if (digits.length === 10) {
            candidates.add(`91${digits}`);
        }
    }
    return Array.from(candidates);
}

const STRIP_PHONE_SQL = (col) =>
    `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(${col}), ' ', ''), '-', ''), '+', ''), '(', ''), ')', '')`;

/**
 * Checks whether email or phone already exists in cst_users.
 * Returns { field, message, detail, errors } on conflict, or null when unique.
 */
export async function findDuplicateUserContact(
    connection,
    { email = null, phone = null, excludeUserId = null, forUpdate = false } = {}
) {
    const cleanEmail = email ? String(email).trim() : "";
    const cleanPhone = phone ? String(phone).trim() : "";
    const lockClause = forUpdate ? " FOR UPDATE" : "";

    if (cleanEmail) {
        let emailSql = `SELECT id, is_deleted FROM cst_users WHERE LOWER(TRIM(email)) = LOWER(?)`;
        const emailParams = [cleanEmail];
        if (excludeUserId) {
            emailSql += ` AND id != ?`;
            emailParams.push(Number(excludeUserId));
        }
        emailSql += ` LIMIT 1${lockClause}`;

        const [emailRows] = await connection.query(emailSql, emailParams);
        if (emailRows.length > 0) {
            const detail = "A user with this email address already exists.";
            return {
                field: "email",
                message: "Email already exists",
                detail,
                errors: { email: detail },
            };
        }
    }

    if (cleanPhone) {
        const candidates = buildPhoneCandidates(cleanPhone);
        if (candidates.length > 0) {
            const placeholders = candidates.map(() => "?").join(", ");
            let phoneSql = `
                SELECT id FROM cst_users
                WHERE is_deleted = 0
                  AND phone IS NOT NULL
                  AND TRIM(phone) != ''
                  AND (TRIM(phone) IN (${placeholders}) OR ${STRIP_PHONE_SQL("phone")} IN (${placeholders}))
            `;
            const phoneParams = [...candidates, ...candidates];
            if (excludeUserId) {
                phoneSql += ` AND id != ?`;
                phoneParams.push(Number(excludeUserId));
            }
            phoneSql += ` LIMIT 1${lockClause}`;

            const [phoneRows] = await connection.query(phoneSql, phoneParams);
            if (phoneRows.length > 0) {
                const detail = "A user with this phone number already exists.";
                return {
                    field: "phone",
                    message: "Phone number already exists",
                    detail,
                    errors: { phone: detail },
                };
            }
        }
    }

    return null;
}

/**
 * Checks whether email or mobile already exists in cst_users or cst_umpires.
 * Returns { field, message, detail, errors } on conflict, or null when unique.
 */
export async function findDuplicateUmpireContact(
    connection,
    { email = null, mobile = null, excludeUmpireId = null, excludeUserId = null, forUpdate = false } = {}
) {
    const userConflict = await findDuplicateUserContact(connection, {
        email,
        phone: mobile,
        excludeUserId,
        forUpdate,
    });
    if (userConflict) {
        if (userConflict.field === "phone") {
            return {
                field: "mobile",
                message: userConflict.message,
                detail: userConflict.detail,
                errors: { mobile: userConflict.detail, phone: userConflict.detail },
            };
        }
        return userConflict;
    }

    const cleanEmail = email ? String(email).trim() : "";
    const cleanMobile = mobile ? String(mobile).trim() : "";
    const lockClause = forUpdate ? " FOR UPDATE" : "";

    if (cleanEmail) {
        let umpEmailSql = `
            SELECT id FROM cst_umpires
            WHERE is_deleted = 0
              AND email IS NOT NULL
              AND TRIM(email) != ''
              AND LOWER(TRIM(email)) = LOWER(?)
        `;
        const umpEmailParams = [cleanEmail];
        if (excludeUmpireId) {
            umpEmailSql += ` AND id != ?`;
            umpEmailParams.push(Number(excludeUmpireId));
        }
        umpEmailSql += ` LIMIT 1${lockClause}`;

        const [umpEmailRows] = await connection.query(umpEmailSql, umpEmailParams);
        if (umpEmailRows.length > 0) {
            const detail = "An umpire with this email address already exists.";
            return {
                field: "email",
                message: "Email already exists",
                detail,
                errors: { email: detail },
            };
        }
    }

    if (cleanMobile) {
        const candidates = buildPhoneCandidates(cleanMobile);
        if (candidates.length > 0) {
            const placeholders = candidates.map(() => "?").join(", ");
            let umpMobileSql = `
                SELECT id FROM cst_umpires
                WHERE is_deleted = 0
                  AND mobile IS NOT NULL
                  AND TRIM(mobile) != ''
                  AND (TRIM(mobile) IN (${placeholders}) OR ${STRIP_PHONE_SQL("mobile")} IN (${placeholders}))
            `;
            const umpMobileParams = [...candidates, ...candidates];
            if (excludeUmpireId) {
                umpMobileSql += ` AND id != ?`;
                umpMobileParams.push(Number(excludeUmpireId));
            }
            umpMobileSql += ` LIMIT 1${lockClause}`;

            const [umpMobileRows] = await connection.query(umpMobileSql, umpMobileParams);
            if (umpMobileRows.length > 0) {
                const detail = "An umpire with this mobile number already exists.";
                return {
                    field: "mobile",
                    message: "Phone number already exists",
                    detail,
                    errors: { mobile: detail, phone: detail },
                };
            }
        }
    }

    return null;
}
