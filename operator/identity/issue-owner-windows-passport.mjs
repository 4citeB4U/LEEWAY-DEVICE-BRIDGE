/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.WINDOWS.IDENTITY
TAG: LEEWAY.WINDOWS.PASSPORT.ISSUANCE.CANDIDATE.V1
WHAT: Issue native Windows passport through an existing owner signer.
WHY: Match the original Windows adapter's signed identity contract.
WHO: Owner-authorized Runtime and Root of Trust.
WHERE: Original Device Bridge repository.
WHEN: 2026-12-11.
HOW: Injected owner authorization and signer, native verification.
AUTHORITY: Candidate composition interface only.
No trust enrollment, private key generation or registry writes.
*/

import { createHash } from "node:crypto";

import {
  canonicalWindowsPassportPayload,
  verifyWindowsPcPrimaryPassport
} from "../windows-pc-primary.mjs";

const digest = bytes => createHash("sha256")
  .update(bytes).digest("hex");

export async function issueOwnerWindowsPassport({
  ownerSubject,
  deviceId,
  observedIdentity,
  authorizationReference,
  keyId,
  trustRegistry,
  ownerAuthorization,
  passportSigner,
  ttlMs,
  clock = Date.now
} = {}) {

  if (
    typeof ownerAuthorization?.verify !== "function" ||
    typeof passportSigner?.sign !== "function"
  ) {
    throw Error("ORIGINAL_ISSUER_PROVIDERS_REQUIRED");
  }

  if (
    typeof ownerSubject !== "string" ||
    !ownerSubject.trim() ||
    !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(deviceId || "") ||
    typeof keyId !== "string" ||
    !keyId.trim() ||
    typeof authorizationReference !== "string" ||
    !authorizationReference.trim()
  ) {
    throw Error("OWNER_DEVICE_BINDING_REQUIRED");
  }

  if (
    !observedIdentity ||
    observedIdentity.platform !== "windows" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
      .test(observedIdentity.computerUuid || "") ||
    ["biosSerialNumber","manufacturer","model"]
      .some(field =>
        typeof observedIdentity[field] !== "string" ||
        !observedIdentity[field].trim()
      )
  ) {
    throw Error("NATIVE_WINDOWS_IDENTITY_REQUIRED");
  }

  const trust = trustRegistry instanceof Map
    ? trustRegistry.get(keyId)
    : trustRegistry?.[keyId] ??
      trustRegistry?.issuers?.[keyId];

  const now = clock();

  if (
    !Number.isFinite(now) ||
    !trust ||
    trust.status !== "ACTIVE" ||
    trust.ownerSubject !== ownerSubject ||
    typeof trust.publicKeySpki !== "string" ||
    !Number.isFinite(Date.parse(trust.validUntil)) ||
    Date.parse(trust.validUntil) <= now
  ) {
    throw Error("OWNER_PASSPORT_TRUST_UNBOUND");
  }

  if (
    !Number.isSafeInteger(ttlMs) ||
    ttlMs <= 0 ||
    now + ttlMs > Date.parse(trust.validUntil)
  ) {
    throw Error("PASSPORT_LIFETIME_INVALID");
  }

  const passport = Object.freeze({
    schemaVersion: "1.0.0",
    authority: "OWNER_SIGNED_WINDOWS_PASSPORT",
    platform: "windows",
    deviceId,
    ownerSubject,
    keyId,
    computerUuid: observedIdentity.computerUuid,
    biosSerialNumber: observedIdentity.biosSerialNumber,
    manufacturer: observedIdentity.manufacturer,
    model: observedIdentity.model,
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString()
  });

  const payload = Buffer.from(
    canonicalWindowsPassportPayload(passport),
    "utf8"
  );

  const payloadSHA256 = digest(payload);

  // Must be supplied by trusted host composition.
  // Request data cannot establish this authority.

  const consent = await ownerAuthorization.verify({
    ownerSubject,
    deviceId,
    keyId,
    authorizationReference,
    payloadSHA256,
    capability: "device.enrollment"
  });

  if (
    consent?.verified !== true ||
    consent.ownerSubject !== ownerSubject ||
    consent.deviceId !== deviceId ||
    consent.keyId !== keyId ||
    consent.payloadSHA256 !== payloadSHA256 ||
    consent.authorizationReference !== authorizationReference
  ) {
    throw Error("ORIGINAL_OWNER_CONSENT_DENIED");
  }

  // Existing signer retains private-key custody.

  const signature = await passportSigner.sign({
    keyId,
    payload: Buffer.from(payload),
    authorizationReference
  });

  if (
    !Buffer.isBuffer(signature) ||
    signature.length !== 64
  ) {
    throw Error("ED25519_SIGNATURE_REQUIRED");
  }

  const signedPassport = Object.freeze({
    ...passport,
    signature: signature.toString("base64url")
  });

  // Verify the returned signature using the original adapter.

  const verification = verifyWindowsPcPrimaryPassport({
    passport: signedPassport,
    observedIdentity,
    ownerSubject,
    trustRegistry,
    clock
  });

  if (verification.identityVerified !== true) {
    throw Error("ORIGINAL_PASSPORT_VERIFICATION_FAILED");
  }

  return Object.freeze({
    passport: signedPassport,
    passportSHA256: verification.passportSha256,
    payloadSHA256,
    registryWritten: false,
    runtimeAdmissionEstablished: false
  });
}