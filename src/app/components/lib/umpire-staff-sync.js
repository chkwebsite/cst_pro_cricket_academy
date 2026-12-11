import bcrypt from "bcryptjs";

/**
 * Finds or creates the global 'Umpire' role in cst_roles.
 */
export async function resolveUmpireRoleId(connection) {
    const [umpRole] = await connection.query(
        "SELECT id FROM cst_roles WHERE LOWER(role_name) = 'umpire' LIMIT 1"
    );
    if (umpRole.length > 0) {
        return umpRole[0].id;
    }

    const [insRole] = await connection.query(
        `INSERT INTO cst_roles (role_name, role_desc, academy_id, branch_id, status)
         VALUES ('Umpire', 'Official Match and Ground Umpire', NULL, NULL, 1)`
    );
    return insRole.insertId;
}

/**
 * Generates an appointment number unique across both cst_staff and cst_users.
 */
export async function generateUniqueUmpireAppointmentNo(connection) {
    const year = new Date().getFullYear();
    const prefix = `UMP-${year}-`;

    const [rows] = await connection.query(
        `SELECT appointment_no FROM cst_staff
         WHERE appointment_no LIKE ?
         ORDER BY id DESC
         LIMIT 1
         FOR UPDATE`,
        [`${prefix}%`]
    );

    let nextSeq = 1;
    if (rows.length > 0) {
        const lastSeq = Number(String(rows[0].appointment_no).split("-").pop());
        if (Number.isInteger(lastSeq) && lastSeq >= 1) {
            nextSeq = lastSeq + 1;
        }
    }

    for (let i = 0; i < 50; i++) {
        const candidate = `${prefix}${String(nextSeq + i).padStart(4, "0")}`;
        const [staffRows] = await connection.query(
            "SELECT id FROM cst_staff WHERE appointment_no = ? LIMIT 1",
            [candidate]
        );
        if (staffRows.length > 0) continue;

        const [userRows] = await connection.query(
            "SELECT id FROM cst_users WHERE appointment_no = ? LIMIT 1",
            [candidate]
        );
        if (userRows.length === 0) {
            return candidate;
        }
    }

    return `${prefix}${Date.now().toString().slice(-6)}`;
}

/**
 * Splits full umpire name into first_name (non-empty) and nullable last_name.
 */
export function splitUmpireName(umpireName) {
    const parts = String(umpireName || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    const firstName = (parts[0] || "Umpire").slice(0, 100);
    const lastName = parts.slice(1).join(" ").slice(0, 100) || null;
    return { firstName, lastName };
}

/**
 * Inserts a cst_staff record first, then inserts the linked cst_users record,
 * assigns the Umpire role, and optionally links cst_user_branches.
 */
export async function createStaffAndUserForUmpire(
    connection,
    {
        academyId,
        branchId = null,
        umpireName,
        email = null,
        mobile,
        qualification = null,
        experienceYears = 0,
        gender = null,
        dob = null,
        password = null,
        status = 1,
    }
) {
    const roleId = await resolveUmpireRoleId(connection);
    const appointmentNo = await generateUniqueUmpireAppointmentNo(connection);
    const { firstName, lastName } = splitUmpireName(umpireName);

    const todayStr = new Date().toISOString().slice(0, 10);
    const genderRaw = String(gender || "").trim().toLowerCase();
    const staffGender = ["male", "female", "other"].includes(genderRaw) ? genderRaw : "other";
    const staffDob = /^\d{4}-\d{2}-\d{2}$/.test(String(dob || "").trim())
        ? String(dob).trim()
        : "1990-01-01";
    const cleanQual = qualification && String(qualification).trim()
        ? String(qualification).trim().slice(0, 255)
        : null;
    const staffSpeciality = cleanQual || "Cricket Umpire";
    const staffExperience = Math.min(Math.max(Number(experienceYears) || 0, 0), 999.9);
    const recordStatus = status === 0 ? 0 : 1;

    // 1. Insert into cst_staff first
    const cleanEmail = email && String(email).trim() ? String(email).trim().toLowerCase() : null;
    const [staffInsert] = await connection.query(
        `INSERT INTO cst_staff (
            user_id, appointment_no, role_id, academy_id, branch_id,
            first_name, last_name, email, gender, speciality, experience,
            qualification, last_salary, current_salary,
            dob, date_of_joining, date_of_appointment, status, is_deleted
        ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, ?, ?, ?, 0)`,
        [
            appointmentNo,
            roleId,
            academyId,
            branchId || null,
            firstName,
            lastName,
            cleanEmail,
            staffGender,
            staffSpeciality,
            staffExperience,
            cleanQual,
            staffDob,
            todayStr,
            todayStr,
            recordStatus,
        ]
    );
    const staffId = staffInsert.insertId;

    // 2. Insert into cst_users
    const rawPassword = password && String(password).trim() ? String(password).trim() : "123456";
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const [userInsert] = await connection.query(
        `INSERT INTO cst_users (
            appointment_no, academy_id, branch_id, first_name, last_name,
            email, phone, password, user_type, status, is_deleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Umpire', ?, 0)`,
        [
            appointmentNo,
            academyId,
            branchId || null,
            firstName,
            lastName,
            cleanEmail,
            mobile,
            passwordHash,
            recordStatus,
        ]
    );
    const userId = userInsert.insertId;

    // 3. Link cst_staff.user_id and role/branch mappings
    await connection.query(
        "UPDATE cst_staff SET user_id = ? WHERE id = ?",
        [userId, staffId]
    );

    await connection.query(
        "INSERT IGNORE INTO cst_user_roles (user_id, role_id) VALUES (?, ?)",
        [userId, roleId]
    );

    if (branchId) {
        await connection.query(
            "INSERT IGNORE INTO cst_user_branches (user_id, branch_id, appointment_no, status) VALUES (?, ?, ?, ?)",
            [userId, Number(branchId), appointmentNo, recordStatus]
        );
    }

    return { userId, staffId, roleId, appointmentNo };
}

/**
 * Ensures a cst_staff record exists and stays synced for an existing umpire user.
 */
export async function syncStaffForExistingUmpireUser(
    connection,
    {
        userId,
        academyId,
        branchId = null,
        umpireName,
        email = null,
        qualification = null,
        experienceYears = 0,
        status = 1,
    }
) {
    const { firstName, lastName } = splitUmpireName(umpireName);
    const cleanEmail = email && String(email).trim() ? String(email).trim().toLowerCase() : null;
    const cleanQual = qualification && String(qualification).trim()
        ? String(qualification).trim().slice(0, 255)
        : null;
    const staffSpeciality = cleanQual || "Cricket Umpire";
    const staffExperience = Math.min(Math.max(Number(experienceYears) || 0, 0), 999.9);
    const recordStatus = status === 0 ? 0 : 1;

    const [staffRows] = await connection.query(
        "SELECT id FROM cst_staff WHERE user_id = ? AND is_deleted = 0 LIMIT 1",
        [userId]
    );

    if (staffRows.length > 0) {
        await connection.query(
            `UPDATE cst_staff
             SET academy_id = ?, branch_id = ?, first_name = ?, last_name = ?,
                 email = COALESCE(?, email),
                 speciality = ?, experience = ?, qualification = ?, status = ?
             WHERE id = ?`,
            [
                academyId,
                branchId || null,
                firstName,
                lastName,
                cleanEmail,
                staffSpeciality,
                staffExperience,
                cleanQual,
                recordStatus,
                staffRows[0].id,
            ]
        );
        return staffRows[0].id;
    }

    const roleId = await resolveUmpireRoleId(connection);
    const [userRows] = await connection.query(
        "SELECT appointment_no, email FROM cst_users WHERE id = ? LIMIT 1",
        [userId]
    );
    const effectiveEmail = cleanEmail || (userRows[0]?.email ? String(userRows[0].email).trim().toLowerCase() : null);
    let appointmentNo = userRows[0]?.appointment_no || null;
    if (appointmentNo) {
        const [taken] = await connection.query(
            "SELECT id FROM cst_staff WHERE appointment_no = ? LIMIT 1",
            [appointmentNo]
        );
        if (taken.length > 0) appointmentNo = null;
    }
    if (!appointmentNo) {
        appointmentNo = await generateUniqueUmpireAppointmentNo(connection);
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const [insStaff] = await connection.query(
        `INSERT INTO cst_staff (
            user_id, appointment_no, role_id, academy_id, branch_id,
            first_name, last_name, email, gender, speciality, experience,
            qualification, last_salary, current_salary,
            dob, date_of_joining, date_of_appointment, status, is_deleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'other', ?, ?, ?, 0.00, 0.00, '1990-01-01', ?, ?, ?, 0)`,
        [
            userId,
            appointmentNo,
            roleId,
            academyId,
            branchId || null,
            firstName,
            lastName,
            effectiveEmail,
            staffSpeciality,
            staffExperience,
            cleanQual,
            todayStr,
            todayStr,
            recordStatus,
        ]
    );
    return insStaff.insertId;
}
