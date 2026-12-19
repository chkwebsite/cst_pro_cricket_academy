/**
 * Centralized JWT secret configuration.
 * Never falls back to hardcoded secrets; requires environment configuration.
 */
export function getJwtSecret() {
    const secret = process.env.JWT_SECRET?.trim();
    if (!secret) {
        throw new Error(
            "Server configuration error: JWT_SECRET environment variable is not set."
        );
    }
    return secret;
}

/**
 * Secret used for public customer auth tokens (public_auth_token).
 * Prefers PUBLIC_JWT_SECRET when explicitly set, otherwise uses JWT_SECRET.
 */
export function getPublicJwtSecret() {
    const secret = (process.env.PUBLIC_JWT_SECRET || process.env.JWT_SECRET)?.trim();
    if (!secret) {
        throw new Error(
            "Server configuration error: JWT_SECRET environment variable is not set."
        );
    }
    return secret;
}
