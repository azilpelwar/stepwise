import type { IconType } from 'react-icons';
import {
  LiaBookmark,
  LiaBoxSolid,
  LiaBugSolid,
  LiaBuildingSolid,
  LiaCalendarSolid,
  LiaChairSolid,
  LiaChartLineSolid,
  LiaClipboardListSolid,
  LiaClockSolid,
  LiaCodeSolid,
  LiaCoinsSolid,
  LiaCompassSolid,
  LiaDnaSolid,
  LiaEyeSolid,
  LiaFireSolid,
  LiaGiftSolid,
  LiaGraduationCapSolid,
  LiaHashtagSolid,
  LiaHistorySolid,
  LiaHotelSolid,
  LiaKeyboardSolid,
  LiaLevelUpAltSolid,
  LiaLightbulbSolid,
  LiaListSolid,
  LiaLockSolid,
  LiaMapSolid,
  LiaMicrochipSolid,
  LiaMusicSolid,
  LiaPizzaSliceSolid,
  LiaRouteSolid,
  LiaShipSolid,
  LiaShoePrintsSolid,
  LiaSitemapSolid,
  LiaTasksSolid,
  LiaTerminalSolid,
  LiaTicketAltSolid,
  LiaTrophySolid,
  LiaUniversitySolid,
  LiaUsersSolid,
  LiaVoteYeaSolid,
  LiaWalletSolid,
  LiaWaterSolid,
  LiaCheckSolid,
  LiaChevronRightSolid,
  LiaExclamationCircleSolid,
  LiaHomeSolid,
  LiaInboxSolid,
  LiaInfoCircleSolid,
  LiaMoonSolid,
  LiaPlusSolid,
  LiaSearchSolid,
  LiaSignOutAltSolid,
  LiaSpinnerSolid,
  LiaSunSolid,
  LiaTimesSolid,
  LiaPlaySolid,
  LiaPauseSolid,
  LiaRedoAltSolid,
  LiaAngleLeftSolid,
  LiaAngleRightSolid,
  LiaAngleDoubleLeftSolid,
  LiaAngleDoubleRightSolid,
  LiaStepBackwardSolid,
  LiaStepForwardSolid,
  LiaLinkSolid,
  LiaExternalLinkAltSolid,
  LiaCopySolid,
  LiaChevronDownSolid,
  LiaMinusSolid,
} from 'react-icons/lia';

/**
 * The one icon set: Line Awesome via react-icons/lia. Add new icons to this map by semantic name and use
 * <Icon name="..." /> everywhere. Never import another icon library or hand-draw SVG icons.
 */
const icons = {
  add: LiaPlusSolid,
  // Line Awesome has no filled bookmark: the pressed state is shown by the button, not the glyph.
  bookmark: LiaBookmark,
  check: LiaCheckSolid,
  chevron: LiaChevronRightSolid,
  close: LiaTimesSolid,
  empty: LiaInboxSolid,
  error: LiaExclamationCircleSolid,
  home: LiaHomeSolid,
  info: LiaInfoCircleSolid,
  logout: LiaSignOutAltSolid,
  moon: LiaMoonSolid,
  search: LiaSearchSolid,
  spinner: LiaSpinnerSolid,
  sun: LiaSunSolid,
  lightbulb: LiaLightbulbSolid,
  // Problem screen: player, header actions, collapsibles
  play: LiaPlaySolid,
  pause: LiaPauseSolid,
  replay: LiaRedoAltSolid,
  'step-back': LiaAngleLeftSolid,
  'step-forward': LiaAngleRightSolid,
  'prev-key': LiaAngleDoubleLeftSolid,
  'next-key': LiaAngleDoubleRightSolid,
  'jump-start': LiaStepBackwardSolid,
  'jump-end': LiaStepForwardSolid,
  link: LiaLinkSolid,
  external: LiaExternalLinkAltSolid,
  copy: LiaCopySolid,
  'chevron-down': LiaChevronDownSolid,
  minus: LiaMinusSolid,
  // Scenario icons (SPEC §8.3, D-014): every name in content/icons.json, mapped to a Line Awesome glyph.
  gift: LiaGiftSolid,
  wallet: LiaWalletSolid,
  bank: LiaUniversitySolid,
  clock: LiaClockSolid,
  calendar: LiaCalendarSolid,
  users: LiaUsersSolid,
  code: LiaCodeSolid,
  box: LiaBoxSolid,
  terminal: LiaTerminalSolid,
  music: LiaMusicSolid,
  eye: LiaEyeSolid,
  list: LiaListSolid,
  map: LiaMapSolid,
  ticket: LiaTicketAltSolid,
  shoe: LiaShoePrintsSolid,
  chip: LiaMicrochipSolid,
  chart: LiaChartLineSolid,
  log: LiaClipboardListSolid,
  seat: LiaChairSolid,
  lock: LiaLockSolid,
  history: LiaHistorySolid,
  route: LiaRouteSolid,
  inbox: LiaInboxSolid,
  sitemap: LiaSitemapSolid,
  trophy: LiaTrophySolid,
  compass: LiaCompassSolid,
  fire: LiaFireSolid,
  water: LiaWaterSolid,
  graduation: LiaGraduationCapSolid,
  build: LiaBuildingSolid,
  tasks: LiaTasksSolid,
  stairs: LiaLevelUpAltSolid,
  coins: LiaCoinsSolid,
  keyboard: LiaKeyboardSolid,
  dna: LiaDnaSolid,
  hash: LiaHashtagSolid,
  hotel: LiaHotelSolid,
  pizza: LiaPizzaSliceSolid,
  bug: LiaBugSolid,
  vote: LiaVoteYeaSolid,
  ocean: LiaShipSolid,
} satisfies Record<string, IconType>;

export type IconName = keyof typeof icons;

/** True when `name` is registered (scenario icons arrive as strings from content). */
// eslint-disable-next-line react-refresh/only-export-components
export function isIconName(name: string): name is IconName {
  return Object.prototype.hasOwnProperty.call(icons, name);
}

interface IconProps {
  name: IconName;
  /** 16–20 in UI chrome, 18 inside wells. */
  size?: number;
  className?: string;
  /** Only set when the icon is the only content of a control; otherwise it is decorative. */
  label?: string;
}

export function Icon({ name, size = 18, className = '', label }: IconProps) {
  const Glyph = icons[name];
  return label ? (
    <Glyph size={size} className={className} role="img" aria-label={label} />
  ) : (
    <Glyph size={size} className={className} aria-hidden="true" focusable="false" />
  );
}
