// Pure UI state transitions. Chat activation must work even when a guest
// character has no Base44 account id. Message delivery remains server-owned.
export function nextChatEnterState({typing=false, tab='world',
  suppressed=false, editable=false, composing=false, repeat=false, inCombat=false} = {}) {
  // Owner 2026-11-29, asked whether Enter should still open the chat in the middle of combat: "Not during combat".
  // Only opening it is refused: a chat that is already open is typed into and sent by its own field, not from here.
  if (suppressed || typing || editable || composing || repeat || inCombat) return null;
  // One Enter both reveals the full chat and focuses its composer.
  // The faint idle panel is already mounted; no extra launcher is needed.
  return {
    expanded:true,
    typing:true,
    tab:tab==='combat'?'world':tab,
  };
}

export function isIncomingChatMessage(message, localUserId) {
  if (!message || typeof message !== 'object' || message.is_deleted) return false;
  return !localUserId || message.sender_id !== localUserId;
}
