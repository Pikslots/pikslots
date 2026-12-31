import { Class } from '@pikslots/domain';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import {
  ClassTableInsert,
  ClassTableSelect,
} from '../../../shared/database/schema/class.table';

export class ClassPersistenceMapper {
  public persistenceToDomain(row: ClassTableSelect): Class {
    return Class.reconstitute({
      id: row.id,
      title: row.title,
      description: row.description,
      images: Array.isArray(row.images) ? row.images : [], // rows written before the list was sent as JSON hold `{}`
      durationInMins: row.duration_in_mins,
      seats: row.seats,
      cost: row.cost,
      isHiddenFromBookingPage: row.is_hidden_from_booking_page,
      colorCode: row.color_code,
      businessId: row.business_id,
      ...persistenceAuditToDomain(row),
    });
  }

  public domainToPersistence(cls: Class): ClassTableInsert {
    return {
      id: cls.id,
      title: cls.title,
      description: cls.description,
      images: JSON.stringify(cls.images), // a bare array would be sent as a Postgres array, which is not valid JSON
      duration_in_mins: cls.durationInMins,
      seats: cls.seats,
      cost: cls.cost,
      is_hidden_from_booking_page: cls.isHiddenFromBookingPage,
      color_code: cls.colorCode,
      business_id: cls.businessId,
      ...domainAuditToPersistence(cls),
    };
  }
}
