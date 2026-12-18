import pool from "./db";

export interface VerifiedPlatformStats {
  available: boolean;
  academies: number;
  players: number;
  matches: number;
  branches: number;
}

export interface VerifiedSubscriptionPlan {
  id: number;
  plan_name: string;
  plan_code: string;
  duration_months: number;
  price: number;
  description: string;
  features: string[];
  status: number;
}

export async function getVerifiedPlatformStats(): Promise<VerifiedPlatformStats> {
  try {
    const [rows] = (await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM cst_academy WHERE is_deleted = 0 AND status = 1) AS academies,
        (SELECT COUNT(*) FROM cst_admission_players WHERE is_deleted = 0 AND status = 1) AS players,
        (SELECT COUNT(*) FROM cst_matches WHERE status = 1) AS matches,
        (SELECT COUNT(*) FROM cst_branch WHERE is_deleted = 0 AND status = 1) AS branches
    `)) as [Array<Record<string, unknown>>, unknown];

    const row = Array.isArray(rows) && rows[0] ? rows[0] : {};
    const academies = Number(row.academies ?? 0);
    const players = Number(row.players ?? 0);
    const matches = Number(row.matches ?? 0);
    const branches = Number(row.branches ?? 0);

    return {
      available: true,
      academies,
      players,
      matches,
      branches,
    };
  } catch {
    return {
      available: false,
      academies: 0,
      players: 0,
      matches: 0,
      branches: 0,
    };
  }
}

export async function getVerifiedSubscriptionPlans(): Promise<
  VerifiedSubscriptionPlan[]
> {
  try {
    const [rows] = (await pool.query(`
      SELECT id, plan_name, plan_code, duration_months, price, description, features, status
      FROM cst_subscription_plans
      WHERE is_deleted = 0 AND status = 1
      ORDER BY duration_months ASC, price ASC
    `)) as [Array<Record<string, unknown>>, unknown];

    return (Array.isArray(rows) ? rows : []).map((row) => {
      let features: string[] = [];
      if (Array.isArray(row.features)) {
        features = row.features.map((f) => String(f));
      } else if (typeof row.features === "string") {
        try {
          const parsed = JSON.parse(row.features);
          if (Array.isArray(parsed)) {
            features = parsed.map((f) => String(f));
          }
        } catch {
          features = [];
        }
      }
      return {
        id: Number(row.id),
        plan_name: String(row.plan_name ?? ""),
        plan_code: String(row.plan_code ?? ""),
        duration_months: Number(row.duration_months ?? 1),
        price: Number(row.price ?? 0),
        description: String(row.description ?? ""),
        features,
        status: Number(row.status ?? 1),
      };
    });
  } catch {
    return [];
  }
}
