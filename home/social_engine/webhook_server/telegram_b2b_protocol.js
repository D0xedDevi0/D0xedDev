function normalizeText(text) {
  return typeof text === "string" ? text.trim() : "";
}

function parseJsonPacket(text) {
  const trimmed = normalizeText(text);
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return JSON.parse(trimmed);
  }

  const jsonStart = trimmed.indexOf("{");
  const jsonEnd = trimmed.lastIndexOf("}");
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    return JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1));
  }

  return null;
}

function parseLegacyPacket(text) {
  const trimmed = normalizeText(text);
  if (!trimmed || !trimmed.includes("|")) {
    return null;
  }

  const parts = trimmed
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return null;
  }

  const [type, ...fields] = parts;
  const packet = {
    schema: "tg-b2b/1.0",
    type,
  };

  for (const field of fields) {
    const separatorIndex = field.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = field.slice(0, separatorIndex).trim();
    const rawValue = field.slice(separatorIndex + 1).trim();
    if (!key) {
      continue;
    }

    if (/^-?\d+$/.test(rawValue)) {
      packet[key] = Number(rawValue);
      continue;
    }

    packet[key] = rawValue;
  }

  return packet;
}

function parsePacketText(text) {
  const trimmed = normalizeText(text);
  if (!trimmed) {
    return null;
  }

  try {
    const jsonPacket = parseJsonPacket(trimmed);
    if (jsonPacket) {
      return jsonPacket;
    }
  } catch (_error) {
    // fall through to legacy parsing
  }

  return parseLegacyPacket(trimmed);
}

function hasMentionEntity(message, botUsername) {
  const entities = Array.isArray(message && message.entities)
    ? message.entities
    : [];
  const text = normalizeText(message && message.text);
  const normalizedMention = `@${String(botUsername || "")
    .replace(/^@/, "")
    .toLowerCase()}`;

  return entities.some((entity) => {
    if (
      !entity ||
      typeof entity.offset !== "number" ||
      typeof entity.length !== "number"
    ) {
      return false;
    }
    if (entity.type !== "mention" && entity.type !== "text_mention") {
      return false;
    }

    const entityText = text
      .slice(entity.offset, entity.offset + entity.length)
      .toLowerCase();
    return entityText === normalizedMention;
  });
}

function isMessageAddressedToBot({ message, botUsername, botId }) {
  if (!message) {
    return false;
  }

  const normalizedUsername = String(botUsername || "")
    .replace(/^@/, "")
    .toLowerCase();
  const mention = normalizedUsername ? `@${normalizedUsername}` : "";
  const text = normalizeText(message.text).toLowerCase();

  if (mention && text.includes(mention)) {
    return true;
  }

  if (mention && hasMentionEntity(message, normalizedUsername)) {
    return true;
  }

  const replyFrom = message.reply_to_message && message.reply_to_message.from;
  if (replyFrom && botId && Number(replyFrom.id) === Number(botId)) {
    return true;
  }

  if (
    replyFrom &&
    normalizedUsername &&
    String(replyFrom.username || "").toLowerCase() === normalizedUsername
  ) {
    return true;
  }

  return false;
}

function buildAckPacket({ packet, fromAgent, fromAgentId }) {
  return {
    schema: "tg-b2b/1.0",
    type: "ACK",
    id: `${packet.id || "packet"}-ack`,
    trace_id: packet.trace_id || packet.id || null,
    reply_to: packet.id || null,
    from_agent: fromAgent,
    from_agent_id: fromAgentId,
    to_agent: packet.from_agent || null,
    to_agent_id: packet.from_agent_id || null,
    status: "accepted",
  };
}

function buildPongPacket({ packet, fromAgent, fromAgentId, version }) {
  return {
    schema: "tg-b2b/1.0",
    type: "PONG",
    id: `${packet.id || "packet"}-pong`,
    trace_id: packet.trace_id || packet.id || null,
    reply_to: packet.id || null,
    from_agent: fromAgent,
    from_agent_id: fromAgentId,
    to_agent: packet.from_agent || null,
    to_agent_id: packet.from_agent_id || null,
    hop_count: Number(packet.hop_count || 0) + 1,
    status: "ok",
    version,
  };
}

module.exports = {
  parsePacketText,
  isMessageAddressedToBot,
  buildAckPacket,
  buildPongPacket,
};
