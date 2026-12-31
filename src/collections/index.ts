import type { CollectionConfig } from 'payload'

import { Alerts } from './Alerts'
import { Contacts } from './Contacts'
import { DJs } from './DJs'
import { Events } from './Events'
import { Galleries } from './Galleries'
import { Media } from './Media'
import { Merch } from './Merch'
import { MerchOrders } from './merch/MerchOrders'
import { MoneyPlans } from './planning/MoneyPlans'
import { RunSheets } from './planning/RunSheets'
import { Pages } from './Pages'
import { Subscribers } from './Subscribers'
import { TeamMembers } from './TeamMembers'
import { Users } from './Users'
import { Venues } from './Venues'
import { Crews } from './ticketing/Crews'
import { Guests } from './ticketing/Guests'
import { LedgerEntries } from './ticketing/LedgerEntries'
import { Orders } from './ticketing/Orders'
import { PromoCodes } from './ticketing/PromoCodes'
import { TicketOffers } from './ticketing/TicketOffers'
import { TicketTiers } from './ticketing/TicketTiers'
import { Shots } from './ticketing/Shots'
import { Tickets } from './ticketing/Tickets'
import { Waitlist } from './ticketing/Waitlist'

/** Lists turn into cards on phones; this gives each value on a card its column name. */
const withPhoneLabels = (c: CollectionConfig): CollectionConfig => ({
  ...c,
  admin: {
    ...c.admin,
    components: {
      ...c.admin?.components,
      beforeListTable: [
        ...(c.admin?.components?.beforeListTable ?? []),
        '/components/admin/PhoneListLabels#PhoneListLabels',
      ],
    },
  },
})

/** Order sets the admin menu: Events & DJs, Tickets & sales, Money, Website, People. */
export const collections: CollectionConfig[] = [
  Events,
  DJs,
  Venues,
  Galleries,
  Shots,
  TicketTiers,
  PromoCodes,
  Orders,
  Tickets,
  MerchOrders,
  Guests,
  Waitlist,
  TicketOffers,
  Crews,
  LedgerEntries,
  RunSheets,
  MoneyPlans,
  Pages,
  TeamMembers,
  Merch,
  Media,
  Alerts,
  Contacts,
  Subscribers,
  Users,
].map(withPhoneLabels)
