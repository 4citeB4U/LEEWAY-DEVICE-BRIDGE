import test from "node:test";
import assert from "node:assert/strict";

import {
  createEnrollmentRelayBindingAuthority
} from "../operator/identity/enrollment-relay-binding-authority.mjs";

import {
  receiptPayloadSha256
} from "../operator/identity/receipt-authority-client.mjs";

// These are synthetic transaction fixtures.
// They do not represent production providers.

function fixture(){

  const calls=[];

  const ownerSubject="fixture-owner-12345";

  const pending={
    enrollmentId:"fixture-enrollment-01",
    ownerSubject,
    platform:"windows",
    deviceKeyThumbprint:"a".repeat(32),
    expiresAt:new Date(
      Date.now()+120000
    ).toISOString()
  };

  const prepared={
    deviceId:"fixture-windows-01",
    ownerSubject,
    platform:"windows",
    deviceKeyThumbprint:pending.deviceKeyThumbprint,
    capabilityGrantVersion:1,
    status:"PENDING_ACTIVATION"
  };

  const binding={
    schema:"leeway.device-bridge.relay-binding.v1",
    deviceId:prepared.deviceId,
    ownerSubject,
    issuer:"https://issuer.example.test/",
    endpoint:"wss://relay.example.test/api/device-relay",
    expiresAt:new Date(
      Date.now()+60000
    ).toISOString()
  };

  let consumed=false;

  const providers={

    pendingEnrollments:{
      async begin(){return pending;},
      async read(){
        return consumed?null:pending;
      },
      async consume(){
        if(consumed)return null;
        consumed=true;
        calls.push("consume");
        return pending;
      }
    },

    deviceProofVerifier:{
      async verify(){return true;}
    },

    ownerApprovalVerifier:{
      async verify(){return true;}
    },

    trustedDeviceRegistry:{

      async prepare(){
        calls.push("prepare");
        return prepared;
      },

      async activateAndReadBack(input){
        calls.push("activate");

        return {
          deviceRecord:{
            ...prepared,status:"ACTIVE"
          },
          enrollmentReceiptSha256:
            input.enrollmentReceiptSha256,
          relayBindingSha256:
            input.relayBindingSha256
        };
      }
    },

    relayBindingPolicy:{
      async resolve(){return binding;}
    },

    relayBindingSigner:{
      async sign(){
        calls.push("sign");

        return [
          "a".repeat(16),
          "b".repeat(16),
          "c".repeat(16)
        ].join(".");
      }
    },

    relayBindingVerifier:{
      async verifyRelayBinding(){
        calls.push("verify");

        return {
          verified:true,
          signatureVerified:true,
          binding
        };
      }
    },

    receiptAuthority:{
      async appendAndReadBack(evidence){

        calls.push("receipt");

        assert.equal(
          evidence.event,
          "DEVICE_ENROLLMENT_PREPARED"
        );

        return {
          payloadSha256:
            receiptPayloadSha256(evidence)
        };
      }
    }
  };

  const input={
    ownerSubject,
    enrollmentId:pending.enrollmentId,
    deviceProof:"fixture-proof",
    ownerProof:"fixture-approval"
  };

  return {providers,input,calls,prepared,binding};
}

const run=f=>createEnrollmentRelayBindingAuthority(
  f.providers
).completeEnrollment(f.input);

test("activation follows relay verification and receipt",async()=>{

  const f=fixture();
  const result=await run(f);

  assert.equal(result.deviceRecord.status,"ACTIVE");

  assert.deepEqual(f.calls,[
    "consume","prepare","sign",
    "verify","receipt","activate"
  ]);
});

test("missing activation provider fails closed",()=>{

  const f=fixture();

  delete f.providers.trustedDeviceRegistry
    .activateAndReadBack;

  assert.throws(
    ()=>createEnrollmentRelayBindingAuthority(f.providers),
    /ENROLLMENT_REGISTRY_ACTIVATION_REQUIRED/
  );
});

test("invalid device proof cannot consume challenge",async()=>{

  const f=fixture();

  f.providers.deviceProofVerifier.verify=
    async()=>false;

  await assert.rejects(
    run(f),/ENROLLMENT_DEVICE_PROOF_REJECTED/
  );

  assert.deepEqual(f.calls,[]);
});

test("denied owner cannot prepare a record",async()=>{

  const f=fixture();

  f.providers.ownerApprovalVerifier.verify=
    async()=>false;

  await assert.rejects(
    run(f),/ENROLLMENT_OWNER_APPROVAL_REJECTED/
  );

  assert.deepEqual(f.calls,[]);
});

test("premature active preparation is rejected",async()=>{

  const f=fixture();

  f.providers.trustedDeviceRegistry.prepare=
    async()=>({...f.prepared,status:"ACTIVE"});

  await assert.rejects(
    run(f),/ENROLLMENT_DEVICE_RECORD_INVALID/
  );

  assert(!f.calls.includes("activate"));
});

test("signer failure prevents activation",async()=>{

  const f=fixture();

  f.providers.relayBindingSigner.sign=
    async()=>{throw Error("SIGNER_UNAVAILABLE");};

  await assert.rejects(run(f),/SIGNER_UNAVAILABLE/);

  assert(!f.calls.includes("activate"));
});

test("unverified signature prevents activation",async()=>{

  const f=fixture();

  f.providers.relayBindingVerifier.verifyRelayBinding=
    async()=>({verified:false});

  await assert.rejects(
    run(f),/ENROLLMENT_RELAY_SIGNATURE_UNVERIFIED/
  );

  assert(!f.calls.includes("activate"));
});

test("changed relay binding prevents activation",async()=>{

  const f=fixture();

  f.providers.relayBindingVerifier.verifyRelayBinding=
    async()=>({
      verified:true,
      signatureVerified:true,
      binding:{
        ...f.binding,
        endpoint:"wss://other.example.test/api/device-relay"
      }
    });

  await assert.rejects(
    run(f),/ENROLLMENT_RELAY_BINDING_MISMATCH/
  );

  assert(!f.calls.includes("activate"));
});

test("failed receipt prevents activation",async()=>{

  const f=fixture();

  f.providers.receiptAuthority.appendAndReadBack=
    async()=>({payloadSha256:"0".repeat(64)});

  await assert.rejects(
    run(f),/ENROLLMENT_RECEIPT_READBACK_INVALID/
  );

  assert(!f.calls.includes("activate"));
});

test("consumed enrollment cannot activate twice",async()=>{

  const f=fixture();

  await run(f);

  await assert.rejects(
    run(f),/ENROLLMENT_PENDING_NOT_ACTIVE/
  );

  assert.equal(
    f.calls.filter(x=>x==="activate").length,1
  );
});

test("ambiguous commit requires reconciliation",async()=>{

  const f=fixture();

  f.providers.trustedDeviceRegistry.activateAndReadBack=
    async()=>{throw Error("READBACK_INTERRUPTED");};

  await assert.rejects(
    run(f),
    /ENROLLMENT_ACTIVATION_OUTCOME_UNCONFIRMED/
  );
});

test("wrong activation receipt is rejected",async()=>{

  const f=fixture();

  f.providers.trustedDeviceRegistry.activateAndReadBack=
    async()=>({
      enrollmentReceiptSha256:"0".repeat(64)
    });

  await assert.rejects(
    run(f),
    /ENROLLMENT_ACTIVATION_READBACK_MISMATCH/
  );
});