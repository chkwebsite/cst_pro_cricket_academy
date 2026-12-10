export * from "./types";
export {
  getSafeSmtpStatus,
  getMissingSmtpEnvKeys,
  maskEmailAddress,
} from "./config";
export {
  escapeHtml,
  stripHeaderBreaks,
  isValidEmailAddress,
  parseRecipientList,
  validateRecipientsBundle,
  sanitizeEmailHtml,
  interpolateDynamicContent,
  htmlToPlainText,
  textToSafeHtmlParagraphs,
} from "./sanitize";
export {
  EMAIL_TEMPLATE_DEFINITIONS,
  isValidEmailTemplateId,
  renderEmailTemplate,
  wrapWithBrandedLayout,
  renderKeyValueRows,
  renderCtaButton,
  formatInr,
} from "./templates";
export * from "./notifications";
export {
  ensureEmailLogsTable,
  createEmailLog,
  markEmailLogSent,
  markEmailLogFailed,
  queryEmailLogs,
  setEmailLogDbForTesting,
} from "./logger";
export { checkEmailRateLimit, resetEmailRateLimits } from "./rate-limit";
export {
  sendEmail,
  sendTemplatedEmail,
  verifySmtpConnection,
  setEmailTransporterForTesting,
} from "./mailer";
