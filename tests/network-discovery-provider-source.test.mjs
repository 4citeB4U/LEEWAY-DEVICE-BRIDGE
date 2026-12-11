import fs from "node:fs";
import assert from "node:assert/strict";

const src=fs.readFileSync(
  "apps/android/app/src/main/java/industries/leeway/devicebridge/NetworkDiscoveryProvider.kt",
  "utf8"
);
const manifest=fs.readFileSync("apps/android/app/src/main/AndroidManifest.xml","utf8");
const main=fs.readFileSync(
  "apps/android/app/src/main/java/industries/leeway/devicebridge/MainActivity.kt",
  "utf8"
);

assert.match(src,/device\.network\.discover/);
assert.match(src,/239\.255\.255\.250/);
assert.match(src,/M-SEARCH/);
assert.match(src,/_home-assistant\._tcp\./);
assert.match(src,/_googlecast\._tcp\./);
assert.match(src,/PHONE_LOCAL_ANDROID_NETWORK_DISCOVERY/);
assert.match(src,/actuationAvailable", false/);
assert.match(src,/trustState", "UNTRUSTED_OBSERVATIONS_ONLY"/);
assert.match(src,/fun latest\(context: Context\)/);
assert.match(src,/LATEST_KEY, result\.toString\(\)/);
assert.match(manifest,/CHANGE_WIFI_MULTICAST_STATE/);
assert.match(manifest,/ACCESS_WIFI_STATE/);
assert.match(main,/DISCOVER LAN PROVIDERS/);
const service=fs.readFileSync("apps/android/app/src/main/java/industries/leeway/devicebridge/RemoteRelayService.kt","utf8");
assert.match(service,/NETWORK_DISCOVERY_INTERVAL_MS = 5 \* 60_000L/);
assert.match(service,/NetworkDiscoveryProvider\.discover\(this@RemoteRelayService, automatic = true\)/);
assert.match(service,/handler\.post\(networkDiscoveryTick\)/);
assert.match(service,/NetworkDiscoveryProvider\.CAPABILITY/);
const localBridge=fs.readFileSync(
  "apps/android/app/src/main/java/industries/leeway/devicebridge/LocalBridgeServer.kt",
  "utf8"
);
const boot=fs.readFileSync(
  "apps/android/app/src/main/java/industries/leeway/devicebridge/BootReceiver.kt",
  "utf8"
);
assert.match(localBridge,/"\/providers\/network"\s*->\s*NetworkDiscoveryProvider\.latest\(context\)/);
assert.match(boot,/RemoteRelayState\.enabled\(context\)/);
assert.match(boot,/RemoteRelayService\.start\(context\)/);

console.log("PASS network discovery provider source contract");
