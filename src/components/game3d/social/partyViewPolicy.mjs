// A cached roster or room name does not prove membership. Presentation guard
// only: the backend must independently authorize voice and party actions.
export function hasCurrentPartyMembership(party, members, userId) {
  return typeof userId === 'string' && userId.length > 0 &&
    typeof party?.id === 'string' && party.id.length > 0 &&
    Array.isArray(members) && members.some(m => m?.user_id === userId);
}
export function partyVoiceTarget(snapshot, userId, requestedScope) {
  if(requestedScope !== 'party' || !hasCurrentPartyMembership(snapshot?.party,snapshot?.members,userId))return null;
  const room=snapshot.party.voiceRoomId;
  return typeof room === 'string' && room.length>0 ? room : null;
}
