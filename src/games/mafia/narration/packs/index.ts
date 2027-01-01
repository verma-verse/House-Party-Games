import type { NarrationPackId } from '../../../../../shared/mafia.ts';
import type { NarrationPack } from '../types.ts';
import { classicPack } from './classic.ts';
import { darkKnightPack } from './darkKnight.ts';
import { desiPack } from './desi.ts';
import { diabolicalPack } from './diabolical.ts';
import { godPack } from './god.ts';
import { mercPack } from './merc.ts';
import { noirPack } from './noir.ts';
import { savagePack } from './savage.ts';

export const NARRATION_PACKS: Record<NarrationPackId, NarrationPack> = {
  classic: classicPack,
  savage: savagePack,
  god: godPack,
  dark_knight: darkKnightPack,
  noir: noirPack,
  desi: desiPack,
  merc: mercPack,
  diabolical: diabolicalPack,
};

export const NARRATION_PACK_LIST: NarrationPack[] = [
  classicPack,
  savagePack,
  godPack,
  darkKnightPack,
  noirPack,
  desiPack,
  mercPack,
  diabolicalPack,
];
