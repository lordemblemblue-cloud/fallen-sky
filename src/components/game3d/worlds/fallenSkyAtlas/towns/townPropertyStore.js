// The game's own town-property store: each character's homes and land (towns/townProperty.mjs), saved with that
// character, paid for from that character's Silver (shop/shopStore).
import { characterScopedStorage, subscribeCharacterChange } from '../../../characterStorage';
import { getShopState, spendGold } from '../../../shop/shopStore';
import { createTownPropertyStore } from './townProperty.mjs';

export const townPropertyStore = createTownPropertyStore({
  storage: characterScopedStorage('fallen_sky_town_property_v1'),
  wallet: { balance: () => getShopState().gold, spend: (n) => spendGold(n) },
});

// another character or account: its own homes and land
subscribeCharacterChange(() => townPropertyStore.reload());
