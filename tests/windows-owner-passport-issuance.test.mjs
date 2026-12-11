import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";

import {
  issueOwnerWindowsPassport
} from "../operator/identity/issue-owner-windows-passport.mjs";

// Synthetic fixtures only. Never enroll these keys.

function fixture() {
  const {privateKey,publicKey} =
    generateKeyPairSync("ed25519");

  const ownerSubject = "fixture-owner";
  const keyId = "fixture-key";

  return {
    ownerSubject,
    deviceId:"fixture-windows",
    keyId,
    authorizationReference:"fixture-consent",
    ttlMs:60000,

    observedIdentity:{
      platform:"windows",
      computerUuid:"12345678-1234-1234-1234-123456789abc",
      biosSerialNumber:"FIXTURE-SERIAL",
      manufacturer:"Fixture",
      model:"Fixture-PC"
    },

    trustRegistry:{
      [keyId]:{
        ownerSubject,
        status:"ACTIVE",
        validUntil:new Date(
          Date.now()+120000
        ).toISOString(),
        publicKeySpki:publicKey.export({
          type:"spki",format:"pem"
        })
      }
    },

    ownerAuthorization:{
      async verify(request) {
        return {...request,verified:true};
      }
    },

    passportSigner:{
      async sign({payload}) {
        return sign(null,payload,privateKey);
      }
    }
  };
}

test("native passport matches original verifier",async()=>{
  const result=await issueOwnerWindowsPassport(fixture());

  assert.equal(
    result.passport.authority,
    "OWNER_SIGNED_WINDOWS_PASSPORT"
  );

  assert.equal(result.registryWritten,false);
  assert.equal(result.runtimeAdmissionEstablished,false);
});

test("missing signer fails closed",async()=>{
  const f=fixture();
  delete f.passportSigner;

  await assert.rejects(
    issueOwnerWindowsPassport(f),
    /ORIGINAL_ISSUER_PROVIDERS_REQUIRED/
  );
});

test("denied owner consent prevents signing",async()=>{
  const f=fixture();
  let called=false;

  f.ownerAuthorization.verify=async()=>({
    verified:false
  });

  f.passportSigner.sign=async()=>{
    called=true;
    throw Error("UNEXPECTED_SIGNING");
  };

  await assert.rejects(
    issueOwnerWindowsPassport(f),
    /ORIGINAL_OWNER_CONSENT_DENIED/
  );

  assert.equal(called,false);
});

test("wrong owner trust record is rejected",async()=>{
  const f=fixture();

  f.trustRegistry[f.keyId].ownerSubject="different-owner";

  await assert.rejects(
    issueOwnerWindowsPassport(f),
    /OWNER_PASSPORT_TRUST_UNBOUND/
  );
});

test("invalid signature cannot issue a passport",async()=>{
  const f=fixture();

  f.passportSigner.sign=async()=>Buffer.alloc(64);

  await assert.rejects(
    issueOwnerWindowsPassport(f),
    /WINDOWS_PASSPORT_SIGNATURE_INVALID/
  );
});

test("passport cannot outlive the enrolled issuer",async()=>{
  const f=fixture();
  f.ttlMs=3600000;

  await assert.rejects(
    issueOwnerWindowsPassport(f),
    /PASSPORT_LIFETIME_INVALID/
  );
});