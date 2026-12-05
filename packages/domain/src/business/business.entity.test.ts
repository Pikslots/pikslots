import { describe, it, expect } from 'vitest';
import { Business } from './business.entity';

function buildBusiness() {
  return Business.create({
    id: 'biz_1',
    ownerId: 'owner_1',
    slug: 'joes-barbershop',
    name: "Joe's Barbershop",
    industry: 'salon_and_beauty',
    defaultTimeZone: 'UTC',
    createdBy: 'owner_1',
  });
}

describe('Business.shouldNotifyTeam', () => {
  it('is on for every booking event by default', () => {
    const business = buildBusiness();
    expect(business.shouldNotifyTeam('booking_created')).toBe(true);
    expect(business.shouldNotifyTeam('booking_updated')).toBe(true);
    expect(business.shouldNotifyTeam('booking_cancelled')).toBe(true);
  });

  it('maps each event to its own team notification toggle', () => {
    const business = buildBusiness().updateTeamNotifications({
      ...buildBusiness().teamNotifications,
      notifyBookingConfirmation: false,
      notifyBookingChanges: true,
      notifyBookingCancellations: false,
      updatedBy: 'owner_1',
    });
    expect(business.shouldNotifyTeam('booking_created')).toBe(false);
    expect(business.shouldNotifyTeam('booking_updated')).toBe(true);
    expect(business.shouldNotifyTeam('booking_cancelled')).toBe(false);
  });
});
