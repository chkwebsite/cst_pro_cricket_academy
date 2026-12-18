export interface DemoLeadInput {
  name: string;
  academy_name: string;
  owner_name: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  sport_type: string;
  player_count: string;
  message?: string;
  cst_hp_check?: string;
}

export interface DemoLeadValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  sanitized: DemoLeadInput;
}

export function normalizeIndianMobile(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function validateDemoLeadPayload(
  raw: Record<string, unknown>
): DemoLeadValidationResult {
  const cleanStr = (v: unknown, maxLen = 180) =>
    String(v ?? "")
      .replace(/[<>]/g, "")
      .trim()
      .slice(0, maxLen);

  const sanitized: DemoLeadInput = {
    name: cleanStr(raw.name || raw.contact_name, 140),
    academy_name: cleanStr(raw.academy_name, 180),
    owner_name: cleanStr(raw.owner_name, 140),
    mobile: normalizeIndianMobile(raw.mobile),
    email: cleanStr(raw.email, 160).toLowerCase(),
    city: cleanStr(raw.city, 100),
    state: cleanStr(raw.state, 100),
    sport_type: cleanStr(raw.sport_type, 80),
    player_count: cleanStr(raw.player_count, 60),
    message: cleanStr(raw.message, 1500),
    cst_hp_check: cleanStr(raw.cst_hp_check, 120),
  };

  const errors: Record<string, string> = {};

  if (!sanitized.name || sanitized.name.length < 2) {
    errors.name = "Please enter your name.";
  }
  if (!sanitized.academy_name || sanitized.academy_name.length < 2) {
    errors.academy_name = "Please enter your sports academy name.";
  }
  if (!sanitized.owner_name || sanitized.owner_name.length < 2) {
    errors.owner_name = "Please enter the owner or administrator name.";
  }
  if (!/^[6-9]\d{9}$/.test(sanitized.mobile)) {
    errors.mobile =
      "Please enter a valid 10-digit Indian mobile number starting with 6–9.";
  }
  if (
    !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(sanitized.email)
  ) {
    errors.email = "Please enter a valid email address.";
  }
  if (!sanitized.city || sanitized.city.length < 2) {
    errors.city = "Please enter your city.";
  }
  if (!sanitized.state || sanitized.state.length < 2) {
    errors.state = "Please select or enter your state.";
  }
  if (!sanitized.sport_type) {
    errors.sport_type = "Please choose the primary sport type.";
  }
  if (!sanitized.player_count) {
    errors.player_count = "Please select approximate player count.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}
