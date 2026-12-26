import type { BookingTableSelect } from 'src/shared/database/schema/booking.table';
import { BOOKING_TEST_DATA } from '../repository/booking.test.data';
import { BookingPersistenceMapper } from './booking.database.mapper';

describe('BookingPersistenceMapper', () => {
  const mapper = new BookingPersistenceMapper();

  it('writes and reads the booking date as the same plain date', () => {
    const booking = BOOKING_TEST_DATA[0];

    const row = mapper.domainToPersistence(booking);
    expect(row.booking_date).toBe('2024-08-10');

    const readBack = mapper.persistenceToDomain({
      ...row,
      custom_field_answers: booking.customFieldAnswers,
    } as BookingTableSelect);
    expect(readBack.bookingDate).toBe('2024-08-10');
  });
});
