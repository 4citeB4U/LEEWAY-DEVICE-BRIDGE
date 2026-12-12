import test from "node:test";
import assert from "node:assert/strict";

import {
  createReceiptAuthoritySink,
  receiptPayloadSha256
} from "../operator/identity/receipt-authority-client.mjs";

const evidence = {
  id: "fixture-enrollment",
  event: "DEVICE_ENROLLMENT_PREPARED"
};

const digest = receiptPayloadSha256(evidence);

function fixture(options = {}) {

  const calls = [];

  const sink = createReceiptAuthoritySink({

    endpoint: "http://127.0.0.1:4104",
    tenant: "fixture-tenant",
    producer: "fixture-producer",
    workId: "fixture-work",

    async admissionEnvelopeProvider(request) {

      calls.push(request.action);

      return {fixture:true};
    },

    async fetchImpl(url) {

      calls.push(new URL(url).pathname);

      if (url.endsWith("/v1/receipts/read")) {

        return Response.json({
          receipt_id: options.readbackId ?? 1,
          payload_sha256:
            options.readbackDigest ?? digest,
          durable_readback:
            options.readbackDurable ?? true
        });
      }

      return Response.json({
        receipt_id: 1,
        payload_sha256:
          options.admissionDigest ?? digest,
        durable_readback: true
      });
    }
  });

  return {sink,calls};
}

test("verified receipt readback is returned to enrollment",async()=>{

  const f=fixture();

  const result=await f.sink(evidence);

  assert.deepEqual(result,{
    receiptId:1,
    payloadSha256:digest,
    durableReadback:true
  });

  assert.deepEqual(f.calls,[
    "ADMIT_RECEIPT",
    "/v1/receipts",
    "READ_RECEIPT",
    "/v1/receipts/read"
  ]);
});

test("incorrect admission digest fails closed",async()=>{

  const f=fixture({
    admissionDigest:"0".repeat(64)
  });

  await assert.rejects(
    f.sink(evidence),
    /RECEIPT_AUTHORITY_ADMISSION_INVALID/
  );

  assert(!f.calls.includes("READ_RECEIPT"));
});

test("incorrect readback digest fails closed",async()=>{

  const f=fixture({
    readbackDigest:"0".repeat(64)
  });

  await assert.rejects(
    f.sink(evidence),
    /RECEIPT_AUTHORITY_READBACK_INVALID/
  );
});

test("different receipt identity fails closed",async()=>{

  const f=fixture({readbackId:2});

  await assert.rejects(
    f.sink(evidence),
    /RECEIPT_AUTHORITY_READBACK_INVALID/
  );
});

test("non-durable readback fails closed",async()=>{

  const f=fixture({
    readbackDurable:false
  });

  await assert.rejects(
    f.sink(evidence),
    /RECEIPT_AUTHORITY_READBACK_INVALID/
  );
});