export const EMAIL_TEMPLATE_IDS = [
  "user_registration",
  "staff_registration",
  "player_admission",
  "payment_confirmation",
  "password_reset",
  "academy_registration",
  "subscription_expiry",
  "subscription_renewal",
  "contact_notification",
] as const;

export type EmailTemplateId = (typeof EMAIL_TEMPLATE_IDS)[number];

export type EmailType = EmailTemplateId | "custom" | (string & {});

export type EmailLogStatus = "pending" | "sent" | "failed";

export type RecipientInput = string | string[] | null | undefined;

export type DynamicEmailValues = Record<string, string | number | boolean | null | undefined>;

export interface UserRegistrationTemplateData {
  name?: string;
  email?: string;
  phone?: string;
  appointmentNo?: string;
  roleName?: string;
  academyName?: string;
  branchName?: string;
  statusLabel?: string;
  loginUrl?: string;
  isUpdate?: boolean;
  updatedFields?: string[] | string;
  updatedAt?: string;
}

export interface StaffRegistrationTemplateData {
  name?: string;
  email?: string;
  phone?: string;
  staffRole?: string;
  appointmentNo?: string;
  employeeCode?: string;
  academyName?: string;
  branchName?: string;
  speciality?: string;
  qualification?: string;
  experience?: string | number;
  joiningDate?: string;
  statusLabel?: string;
  loginUrl?: string;
  defaultPassword?: string;
  isUpdate?: boolean;
  updatedFields?: string[] | string;
  updatedAt?: string;
}

export interface PlayerAdmissionTemplateData {
  playerName?: string;
  guardianName?: string;
  email?: string;
  phone?: string;
  admissionNo?: string;
  programName?: string;
  batchName?: string;
  academyName?: string;
  branchName?: string;
  gender?: string;
  ageGroup?: string;
  city?: string;
  state?: string;
  feePaid?: string | number;
  statusLabel?: string;
  portalUrl?: string;
  defaultPassword?: string;
  isUpdate?: boolean;
  updatedFields?: string[] | string;
  updatedAt?: string;
}

export interface PaymentConfirmationTemplateData {
  recipientName?: string;
  playerName?: string;
  payerName?: string;
  receiptNo?: string;
  paymentCategory?: string;
  paymentType?: string;
  paymentStatus?: string;
  amountPaid?: string | number;
  balanceDue?: string | number;
  paymentMode?: string;
  paymentDate?: string;
  academyName?: string;
  branchName?: string;
  programName?: string;
  batchName?: string;
  matchName?: string;
  tournamentName?: string;
  groundName?: string;
  billingPeriod?: string;
  referenceNo?: string;
}

export interface PasswordResetTemplateData {
  name?: string;
  otpCode?: string;
  resetUrl?: string;
  expiresInMinutes?: number | string;
  identifier?: string;
  academyName?: string;
}

export interface AcademyRegistrationTemplateData {
  academyName?: string;
  academyCode?: string;
  adminName?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  website?: string;
  appointmentNo?: string;
  planName?: string;
  trialEndDate?: string;
  statusLabel?: string;
  loginUrl?: string;
  isUpdate?: boolean;
  updatedFields?: string[] | string;
  updatedAt?: string;
}

export interface SubscriptionExpiryTemplateData {
  academyName?: string;
  adminName?: string;
  planName?: string;
  expiryDate?: string;
  graceEndDate?: string;
  graceDaysRemaining?: number | string;
  isExpired?: boolean;
  renewUrl?: string;
}

export interface SubscriptionRenewalTemplateData {
  academyName?: string;
  adminName?: string;
  planName?: string;
  billingCycle?: string;
  amountPaid?: string | number;
  paymentMode?: string;
  paymentStatus?: string;
  paymentDate?: string;
  invoiceNo?: string;
  transactionId?: string;
  validUntil?: string;
  portalUrl?: string;
}

export interface ContactNotificationTemplateData {
  senderName?: string;
  senderEmail?: string;
  senderPhone?: string;
  inquirySubject?: string;
  message?: string;
  academyName?: string;
  branchName?: string;
  submittedAt?: string;
}

export interface TemplateOverrides {
  subject?: string;
  bodyHtml?: string;
  bodyText?: string;
  headline?: string;
  introText?: string;
  footerNote?: string;
}

export interface RenderedEmail {
  templateId: EmailTemplateId;
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailOptions {
  to: RecipientInput;
  cc?: RecipientInput;
  bcc?: RecipientInput;
  replyTo?: string;
  subject: string;
  html?: string;
  text?: string;
  dynamicData?: DynamicEmailValues;
  emailType?: EmailType;
  academyId?: number | null;
  userId?: number | null;
  meta?: Record<string, unknown>;
  skipLog?: boolean;
}

export interface SendTemplatedEmailOptions<T extends DynamicEmailValues = DynamicEmailValues> {
  templateId: EmailTemplateId;
  to: RecipientInput;
  cc?: RecipientInput;
  bcc?: RecipientInput;
  replyTo?: string;
  data?: T;
  overrides?: TemplateOverrides;
  dynamicData?: DynamicEmailValues;
  academyId?: number | null;
  userId?: number | null;
  meta?: Record<string, unknown>;
  skipLog?: boolean;
}

export interface SendEmailResult {
  success: boolean;
  logId: number | null;
  messageId: string | null;
  accepted: string[];
  rejected: string[];
  error?: string;
}

export interface SafeSmtpStatus {
  configured: boolean;
  provider: "gmail_smtp";
  host: string;
  port: number;
  secure: boolean;
  fromName: string;
  fromAddressMasked: string | null;
  missingEnvKeys: string[];
}

export interface EmailLogRecord {
  id: number;
  academy_id: number | null;
  user_id: number | null;
  recipient: string;
  cc_recipients: string | null;
  bcc_recipients: string | null;
  subject: string;
  email_type: string;
  status: EmailLogStatus;
  message_id: string | null;
  provider: string;
  error_details: string | null;
  meta_json: unknown;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  academy_name?: string | null;
  sender_name?: string | null;
}

export interface EmailTemplateDefinition {
  id: EmailTemplateId;
  label: string;
  description: string;
  category: "Authentication" | "Onboarding" | "Billing" | "Communication";
  fields: string[];
  sampleData: DynamicEmailValues;
}
