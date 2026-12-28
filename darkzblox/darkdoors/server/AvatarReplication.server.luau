-- DARKDOORS lobby animation relay.
-- Loaded by the existing DARKZ Game Runtime when DARKDOORS is published.
local lastMessageAt = {}
local ALLOWED = {
  idle = true,
  walk = true,
  run = true,
  jump = true,
  fall = true,
}

DARKZ.OnClientMessage(function(userId, channel, payload)
  if channel ~= "avatar.animation" or type(payload) ~= "table" then
    return
  end

  local now = DARKZ.GetServerTime()
  local previous = lastMessageAt[userId] or 0
  if now - previous < 55 then
    return
  end
  lastMessageAt[userId] = now

  local state = tostring(payload.state or "idle")
  if not ALLOWED[state] then
    return
  end

  local yaw = tonumber(payload.yaw) or 0
  local speed = tonumber(payload.speed) or 0
  local verticalSpeed = tonumber(payload.verticalSpeed) or 0
  if yaw < -math.pi * 4 or yaw > math.pi * 4 then return end
  if speed < 0 or speed > 10 then return end
  if verticalSpeed < -30 or verticalSpeed > 12 then return end

  DARKZ.Broadcast("avatar.animation", {
    userId = tostring(userId),
    yaw = yaw,
    speed = speed,
    verticalSpeed = verticalSpeed,
    grounded = payload.grounded == true,
    state = state,
    serverTime = now,
  })
end)
