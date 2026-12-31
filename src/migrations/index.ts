import * as migration_20261219_222642_initial from './20261219_222642_initial';
import * as migration_20261219_230451_ticketing from './20261219_230451_ticketing';
import * as migration_20261220_041111_djs from './20261220_041111_djs';
import * as migration_20261220_051002_media_dj_tags from './20261220_051002_media_dj_tags';
import * as migration_20261220_052638_galleries from './20261220_052638_galleries';
import * as migration_20261220_071000_galleries_after_event from './20261220_071000_galleries_after_event';
import * as migration_20261221_032621_venues from './20261221_032621_venues';
import * as migration_20261221_211111_team_members from './20261221_211111_team_members';
import * as migration_20261221_214539_ticket_limit from './20261221_214539_ticket_limit';
import * as migration_20261221_231947_media_private from './20261221_231947_media_private';
import * as migration_20261221_233000_brand_name from './20261221_233000_brand_name';
import * as migration_20261221_235359_feature_flags from './20261221_235359_feature_flags';
import * as migration_20261222_000514_contacts from './20261222_000514_contacts';
import * as migration_20261222_001500_site_settings_defaults from './20261222_001500_site_settings_defaults';
import * as migration_20261222_031721_guests from './20261222_031721_guests';
import * as migration_20261222_034326_media_sizes from './20261222_034326_media_sizes';
import * as migration_20261222_040427_merch_shop from './20261222_040427_merch_shop';
import * as migration_20261223_003607_problem_alerts from './20261223_003607_problem_alerts';
import * as migration_20261223_005146_legal_pages from './20261223_005146_legal_pages';
import * as migration_20261223_012636_newsletter_unsubscribe from './20261223_012636_newsletter_unsubscribe';
import * as migration_20261229_050728_homepage_design from './20261229_050728_homepage_design';
import * as migration_20261230_184717_planning from './20261230_184717_planning';
import * as migration_20261230_233450_getting_home from './20261230_233450_getting_home';
import * as migration_20261231_001325_crews from './20261231_001325_crews';
import * as migration_20261231_001330_guest_shots from './20261231_001330_guest_shots';
import * as migration_20261231_004945_day_before_email from './20261231_004945_day_before_email';
import * as migration_20261231_010844_stamp_card from './20261231_010844_stamp_card';
import * as migration_20261231_012716_waitlist from './20261231_012716_waitlist';
import * as migration_20261231_035851_stamp_card_code from './20261231_035851_stamp_card_code';

export const migrations = [
  {
    up: migration_20261219_222642_initial.up,
    down: migration_20261219_222642_initial.down,
    name: '20261219_222642_initial',
  },
  {
    up: migration_20261219_230451_ticketing.up,
    down: migration_20261219_230451_ticketing.down,
    name: '20261219_230451_ticketing',
  },
  {
    up: migration_20261220_041111_djs.up,
    down: migration_20261220_041111_djs.down,
    name: '20261220_041111_djs',
  },
  {
    up: migration_20261220_051002_media_dj_tags.up,
    down: migration_20261220_051002_media_dj_tags.down,
    name: '20261220_051002_media_dj_tags',
  },
  {
    up: migration_20261220_052638_galleries.up,
    down: migration_20261220_052638_galleries.down,
    name: '20261220_052638_galleries',
  },
  {
    up: migration_20261220_071000_galleries_after_event.up,
    down: migration_20261220_071000_galleries_after_event.down,
    name: '20261220_071000_galleries_after_event',
  },
  {
    up: migration_20261221_032621_venues.up,
    down: migration_20261221_032621_venues.down,
    name: '20261221_032621_venues',
  },
  {
    up: migration_20261221_211111_team_members.up,
    down: migration_20261221_211111_team_members.down,
    name: '20261221_211111_team_members',
  },
  {
    up: migration_20261221_214539_ticket_limit.up,
    down: migration_20261221_214539_ticket_limit.down,
    name: '20261221_214539_ticket_limit',
  },
  {
    up: migration_20261221_231947_media_private.up,
    down: migration_20261221_231947_media_private.down,
    name: '20261221_231947_media_private',
  },
  {
    up: migration_20261221_233000_brand_name.up,
    down: migration_20261221_233000_brand_name.down,
    name: '20261221_233000_brand_name',
  },
  {
    up: migration_20261221_235359_feature_flags.up,
    down: migration_20261221_235359_feature_flags.down,
    name: '20261221_235359_feature_flags',
  },
  {
    up: migration_20261222_000514_contacts.up,
    down: migration_20261222_000514_contacts.down,
    name: '20261222_000514_contacts',
  },
  {
    up: migration_20261222_001500_site_settings_defaults.up,
    down: migration_20261222_001500_site_settings_defaults.down,
    name: '20261222_001500_site_settings_defaults',
  },
  {
    up: migration_20261222_031721_guests.up,
    down: migration_20261222_031721_guests.down,
    name: '20261222_031721_guests',
  },
  {
    up: migration_20261222_034326_media_sizes.up,
    down: migration_20261222_034326_media_sizes.down,
    name: '20261222_034326_media_sizes',
  },
  {
    up: migration_20261222_040427_merch_shop.up,
    down: migration_20261222_040427_merch_shop.down,
    name: '20261222_040427_merch_shop',
  },
  {
    up: migration_20261223_003607_problem_alerts.up,
    down: migration_20261223_003607_problem_alerts.down,
    name: '20261223_003607_problem_alerts',
  },
  {
    up: migration_20261223_005146_legal_pages.up,
    down: migration_20261223_005146_legal_pages.down,
    name: '20261223_005146_legal_pages',
  },
  {
    up: migration_20261223_012636_newsletter_unsubscribe.up,
    down: migration_20261223_012636_newsletter_unsubscribe.down,
    name: '20261223_012636_newsletter_unsubscribe',
  },
  {
    up: migration_20261229_050728_homepage_design.up,
    down: migration_20261229_050728_homepage_design.down,
    name: '20261229_050728_homepage_design',
  },
  {
    up: migration_20261230_184717_planning.up,
    down: migration_20261230_184717_planning.down,
    name: '20261230_184717_planning',
  },
  {
    up: migration_20261230_233450_getting_home.up,
    down: migration_20261230_233450_getting_home.down,
    name: '20261230_233450_getting_home',
  },
  {
    up: migration_20261231_001325_crews.up,
    down: migration_20261231_001325_crews.down,
    name: '20261231_001325_crews',
  },
  {
    up: migration_20261231_001330_guest_shots.up,
    down: migration_20261231_001330_guest_shots.down,
    name: '20261231_001330_guest_shots',
  },
  {
    up: migration_20261231_004945_day_before_email.up,
    down: migration_20261231_004945_day_before_email.down,
    name: '20261231_004945_day_before_email',
  },
  {
    up: migration_20261231_010844_stamp_card.up,
    down: migration_20261231_010844_stamp_card.down,
    name: '20261231_010844_stamp_card',
  },
  {
    up: migration_20261231_012716_waitlist.up,
    down: migration_20261231_012716_waitlist.down,
    name: '20261231_012716_waitlist',
  },
  {
    up: migration_20261231_035851_stamp_card_code.up,
    down: migration_20261231_035851_stamp_card_code.down,
    name: '20261231_035851_stamp_card_code'
  },
];
