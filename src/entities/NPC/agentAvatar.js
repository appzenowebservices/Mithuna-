// src/entities/NPC/agentAvatar.js
//
// Paperclip stores an uploaded agent profile image in `agent.icon` (a content
// path such as /api/assets/<id>/content). Named icons ("bot", "code", ...) are
// SVGs in the control panel, so the console keeps its Hari face for those.

export function isImageIcon(icon) {
  if (typeof icon !== "string") return false;
  return (
    icon.startsWith("/api/assets/") ||
    icon.startsWith("data:image/") ||
    icon.startsWith("http://") ||
    icon.startsWith("https://")
  );
}

export function agentAvatarUrl(agent) {
  if (!agent) return null;
  if (isImageIcon(agent.icon)) return agent.icon;
  return (
    agent.adapterConfig?.avatarUrl ??
    agent.adapterConfig?.metadata?.avatarUrl ??
    agent.metadata?.avatarUrl ??
    null
  );
}
