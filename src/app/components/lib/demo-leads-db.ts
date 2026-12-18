import pool from "./db";

let demoLeadsTableReady = false;

export async function ensureDemoLeadsTable(): Promise<void> {
  if (demoLeadsTableReady) return;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cst_demo_leads (
      id INT AUTO_INCREMENT PRIMARY KEY,
      contact_name VARCHAR(140) NOT NULL DEFAULT '',
      academy_name VARCHAR(180) NOT NULL,
      owner_name VARCHAR(140) NOT NULL,
      mobile VARCHAR(20) NOT NULL,
      email VARCHAR(160) NOT NULL,
      city VARCHAR(100) NOT NULL,
      state VARCHAR(100) NOT NULL,
      sport_type VARCHAR(80) NOT NULL,
      player_count VARCHAR(60) NOT NULL,
      message TEXT NULL,
      lead_status VARCHAR(40) NOT NULL DEFAULT 'New',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_demo_leads_mobile_email (mobile, email),
      INDEX idx_demo_leads_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [cols] = (await pool.query(`DESCRIBE cst_demo_leads`)) as [
    Array<{ Field: string }>,
    unknown
  ];
  const existing = new Set((Array.isArray(cols) ? cols : []).map((c) => c.Field));

  if (!existing.has("contact_name")) {
    await pool.query(
      `ALTER TABLE cst_demo_leads ADD COLUMN contact_name VARCHAR(140) NOT NULL DEFAULT '' AFTER id`
    );
  }
  for (const dropCol of ["academy_id", "branch_id", "branch_name"]) {
    if (existing.has(dropCol)) {
      await pool.query(`ALTER TABLE cst_demo_leads DROP COLUMN \`${dropCol}\``);
    }
  }

  demoLeadsTableReady = true;
}
