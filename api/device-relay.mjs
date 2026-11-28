/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.PUBLIC.RELAY
TAG: LEEWAY.MANAGED_NODE.DEVICE.RELAY.WEBSOCKET.V2
WHO: 4citeB4U/LEEWAY-DEVICE-BRIDGE
WHAT: Transport-only WebSocket relay for the existing phone/client protocol
WHY: Restore the canonical Device Bridge route after the retired Agent Lee X transport was removed
HOW: Pair the already enrolled phone and client by device ID plus owner pairing token; route bounded messages only
AUTHORITY: Transport only. The phone remains the execution and Formula boundary.
*/
import { createServer } from 'node:http';
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_PENDING_COMMANDS = 64;
const HELLO_TIMEOUT_MS = 10_000;
const MAX_ID_LENGTH = 128;
const MAX_CAPABILITY_LENGTH = 128;
const MAX_DEVICE_ID_LENGTH = 128;
const MAX_TOKEN_LENGTH = 512;
const DELIVERY_MODE = 'MANAGED_NODE_WEBSOCKET_V1';
const OWNER_ENROLLED_PC_IDS = new Set(['pc-primary', 'pc-hp-secondary']);

function json(res, status, value) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(value));
}

function text(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max ? value : null;
}

function tokenDigest(token) {
  return createHash('sha256').update(token, 'utf8').digest();
}

function digestsMatch(left, right) {
  return Buffer.isBuffer(left) && Buffer.isBuffer(right)
    && left.length === right.length && timingSafeEqual(left, right);
}

function validArguments(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function protocolError(ws, error) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'error', error }));
  ws.close(1008, error);
}

function helloAck(ws, role, room) {
  ws.send(JSON.stringify({
    type: 'hello-ack',
    role,
    deliveryMode: DELIVERY_MODE,
    volatileRoomState: true,
    authority: 'TRANSPORT_ONLY',
    deviceId: room.deviceId,
  }));
}

function makeRoom(deviceId, token) {
  return {
    deviceId,
    tokenHash: tokenDigest(token),
    phone: null,
    client: null,
    pending: new Map(),
    completed: new Set(),
  };
}

function roomHasSocket(room) {
  return room.phone?.ws?.readyState === WebSocket.OPEN
    || room.client?.ws?.readyState === WebSocket.OPEN;
}

function closeReplaced(connection) {
  if (connection?.ws?.readyState === WebSocket.OPEN) {
    connection.ws.close(4001, 'REPLACED_BY_RECONNECT');
  }
}

function createRelayServer({
  rooms = new Map(),
  httpServer = null,
  verifyEnrollment = null,
  authorizeCommand = null,
  replayGuard = null
} = {}) {
  // LEEWAY: Managed transport cannot establish its own
  // device enrollment authority.
  if (httpServer !== null &&
      typeof verifyEnrollment !== 'function') {
    throw new Error('TRUSTED_RELAY_ADMISSION_REQUIRED');
  }
  const server = httpServer ?? createServer((req, res) => {
    if (req.method === 'GET' && (req.url === '/api/device-relay' || req.url === '/api/device-relay/')) {
      return json(res, 200, {
        ok: true,
        service: 'leeway-device-bridge-relay',
        protocol: 'LEEWAY_DEVICE_RELAY_TOKEN_ROOM_WEBSOCKET_V1',
        deliveryMode: DELIVERY_MODE,
        authority: 'TRANSPORT_ONLY',
        volatileRoomState: true,
        supportsWebSocket: true,
        activeRooms: rooms.size,
        truthBoundary: 'RUNTIME_OBSERVED_ONLY',
      });
    }
    return json(res, 404, { ok: false, error: 'NOT_FOUND' });
  });

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD_BYTES
  });

  // LEEWAY: Accept upgrades only on the canonical relay route.
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/api/device-relay') {
      socket.write(
        'HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'
      );
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, ws => {
      wss.emit('connection', ws, req);
    });
  });

  function removeConnection(connection) {
    const room = rooms.get(connection.deviceId);
    if (!room) return;
    if (room.phone === connection) room.phone = null;
    if (room.client === connection) room.client = null;
    for (const [id, pending] of room.pending) {
      if (pending.connection === connection ||
          pending.targetConnection === connection) {
        room.pending.delete(id);

        // Preserve volatile duplicate detection when an
        // in-flight operation loses its originating session.
        room.completed.add(id);

        if (room.completed.size > 256) {
          room.completed.delete(
            room.completed.values().next().value
          );
        }
      }
    }
    if (!roomHasSocket(room)) rooms.delete(connection.deviceId);
  }

  function sessionAdmitted(connection) {
    if (httpServer === null) return true;

    try {
      return verifyEnrollment(
        connection.admissionCandidate
      ) === true;
    } catch {
      return false;
    }
  }

  function routeCommand(connection, message, room) {
    let commandAdmission = null;
    if (connection.role !== 'client' && connection.role !== 'workstation') {
      return protocolError(connection.ws, 'ROLE_CANNOT_COMMAND');
    }
    const id = text(message.id, MAX_ID_LENGTH);
    const capability = text(message.capability, MAX_CAPABILITY_LENGTH);
    if (!id || !capability || !validArguments(message.arguments)) {
      return protocolError(connection.ws, 'COMMAND_INVALID');
    }
    if (room.completed.has(id) || room.pending.has(id)) {
      return protocolError(connection.ws, 'DUPLICATE_COMMAND_ID');
    }
    if (!room.phone || room.phone.ws.readyState !== WebSocket.OPEN) {
      return protocolError(connection.ws, 'PHONE_NOT_CONNECTED');
    }
    if (room.pending.size >= MAX_PENDING_COMMANDS) {
      return protocolError(
        connection.ws, 'PENDING_COMMAND_LIMIT'
      );
    }

    if (!sessionAdmitted(room.phone)) {
      protocolError(
        room.phone.ws, 'SESSION_ADMISSION_REVOKED'
      );

      return protocolError(
        connection.ws, 'TARGET_ADMISSION_REVOKED'
      );
    }

    if (httpServer !== null) {
      let authorized = false;

      try {
        commandAdmission =
          typeof authorizeCommand === 'function' &&
          authorizeCommand({
            deviceId: connection.deviceId,
            role: connection.role,
            sessionId: connection.id,
            commandId: id,
            capability,
            arguments: structuredClone(message.arguments)
          });

        authorized =
          commandAdmission !== null &&
          typeof commandAdmission === 'object' &&
          commandAdmission.authorized === true;

      } catch {
        authorized = false;
      }

      if (!authorized) {
        return protocolError(
          connection.ws,
          'TRUSTED_COMMAND_ADMISSION_REQUIRED'
        );
      }
    }

    if (httpServer !== null) {
      if (!replayGuard ||
          typeof replayGuard.consume !== 'function') {
        return protocolError(
          connection.ws,
          'TRUSTED_REPLAY_GUARD_REQUIRED'
        );
      }

      const expiresAt = commandAdmission.expiresAt;
      const now = Date.now();

      if (!Number.isSafeInteger(expiresAt) ||
          expiresAt <= now ||
          expiresAt > now + 60_000) {
        return protocolError(
          connection.ws,
          'COMMAND_ADMISSION_EXPIRY_INVALID'
        );
      }

      const replayKey =
        'leeway-relay-command-v1:' +
        createHash('sha256')
          .update(JSON.stringify([
            connection.deviceId,
            id
          ]))
          .digest('hex');

      let consumed = false;

      try {
        consumed = replayGuard.consume(
          replayKey,
          expiresAt
        ) === true;
      } catch {
        consumed = false;
      }

      if (!consumed) {
        return protocolError(
          connection.ws,
          'COMMAND_REPLAY_OR_GUARD_DENIAL'
        );
      }
    }

    room.pending.set(id, {
      connection,
      capability,
      targetConnection: room.phone
    });
    room.phone.ws.send(JSON.stringify({
      type: 'command',
      id,
      capability,
      arguments: message.arguments,
    }));
  }

  function routeResult(connection, message, room) {
    if (connection.role !== 'phone') return protocolError(connection.ws, 'ROLE_CANNOT_RESULT');
    const id = text(message.id, MAX_ID_LENGTH);
    const capability = text(message.capability, MAX_CAPABILITY_LENGTH);
    if (!id || !capability || !Object.hasOwn(message, 'ok')) {
      return protocolError(connection.ws, 'RESULT_INVALID');
    }
    const pending = room.pending.get(id);
    if (!pending ||
        pending.capability !== capability ||
        pending.targetConnection !== connection) {
      return protocolError(connection.ws, 'UNKNOWN_COMMAND_ID');
    }
    room.pending.delete(id);
    room.completed.add(id);
    if (room.completed.size > 256) room.completed.delete(room.completed.values().next().value);
    if (pending.connection.ws.readyState !== WebSocket.OPEN) return;

    if (room.client !== pending.connection ||
        !sessionAdmitted(pending.connection)) {
      return protocolError(
        pending.connection.ws,
        'SESSION_ADMISSION_REVOKED'
      );
    }
    pending.connection.ws.send(JSON.stringify({
      type: 'result',
      id,
      capability,
      ok: message.ok === true,
      ...(message.ok === true && Object.hasOwn(message, 'result') ? { result: message.result } : {}),
      ...(message.ok !== true ? { error: text(message.error, 256) || 'REMOTE_COMMAND_FAILED' } : {}),
    }));
  }

  wss.on('connection', (ws) => {
    const connection = { ws, id: randomUUID(), role: null, deviceId: null, authenticated: false };
    const helloTimer = setTimeout(() => protocolError(ws, 'HELLO_TIMEOUT'), HELLO_TIMEOUT_MS);

    ws.on('message', (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString('utf8'));
      } catch {
        return protocolError(ws, 'JSON_INVALID');
      }
      if (!message || typeof message !== 'object' || Array.isArray(message)) {
        return protocolError(ws, 'MESSAGE_INVALID');
      }

      if (!connection.authenticated) {
        if (message.type !== 'hello') return protocolError(ws, 'HELLO_REQUIRED');
        const role = text(message.role, 32);
        const deviceId = text(message.deviceId, MAX_DEVICE_ID_LENGTH);
        const token = text(message.token, MAX_TOKEN_LENGTH);
        if (!['phone', 'client', 'workstation'].includes(role) || !deviceId || !token) {
          return protocolError(ws, 'HELLO_INVALID');
        }

        if (httpServer !== null) {
          let admitted = false;

          try {
            admitted = verifyEnrollment(
              Object.freeze({ role, deviceId, token })
            ) === true;
          } catch {
            admitted = false;
          }

          if (!admitted) {
            return protocolError(
              ws, 'TRUSTED_ENROLLMENT_REQUIRED'
            );
          }
        }

        let room = rooms.get(deviceId);
        if (role === 'phone') {
          if (room && !digestsMatch(tokenDigest(token), room.tokenHash)) {
            return protocolError(ws, 'PAIRING_TOKEN_REJECTED');
          }
          if (!room) {
            room = makeRoom(deviceId, token);
            rooms.set(deviceId, room);
          }
          closeReplaced(room.phone);
          connection.role = role;
          connection.deviceId = deviceId;
          connection.authenticated = true;
          room.phone = connection;
        } else {
          // Runtime Fabric authenticates the owner before opening this mesh
          // client connection. For the two explicitly enrolled PC rooms, a
          // matching mesh token can establish the client side before the
          // target reconnects on this volatile relay instance.
          if (!room && OWNER_ENROLLED_PC_IDS.has(deviceId)) {
            room = makeRoom(deviceId, token);
            rooms.set(deviceId, room);
          }
          if (!room || !digestsMatch(tokenDigest(token), room.tokenHash)) {
            return protocolError(ws, 'PAIRING_REQUIRED');
          }
          closeReplaced(room.client);
          connection.role = role;
          connection.deviceId = deviceId;
          connection.authenticated = true;
          room.client = connection;
        }
        clearTimeout(helloTimer);
        connection.admissionCandidate =
          httpServer !== null
            ? Object.freeze({ role, deviceId, token })
            : null;

        helloAck(ws, role, room);
        return;
      }

      const room = rooms.get(connection.deviceId);
      if (!room) return protocolError(ws, 'ROOM_NOT_FOUND');

      const currentConnection =
        connection.role === 'phone'
          ? room.phone
          : room.client;

      if (currentConnection !== connection) {
        return protocolError(ws, 'SESSION_REPLACED');
      }

      if (!sessionAdmitted(connection)) {
        return protocolError(
          ws, 'SESSION_ADMISSION_REVOKED'
        );
      }
      if (message.type === 'command') return routeCommand(connection, message, room);
      if (message.type === 'result') return routeResult(connection, message, room);
      if (message.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }
      protocolError(ws, 'MESSAGE_TYPE_UNSUPPORTED');
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      removeConnection(connection);
    });
    ws.on('error', () => {
      clearTimeout(helloTimer);
      removeConnection(connection);
    });
  });

  return { server, wss, rooms };
}

const defaultRelay = createRelayServer();
export const relayRooms = defaultRelay.rooms;
export const createDeviceRelayServer = createRelayServer;
export default defaultRelay.server;
