import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  Customer,
  CustomerAlreadyExistsError,
  CustomerNotFoundError,
  EditCustomerCommand,
  EditCustomerUseCase,
  type CustomerRepository,
  ICustomerRepository,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import type { ValidationError } from '@pikslots/domain';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { acceptImageKey } from '../../../shared/s3/image.key.guard';
import { checkCustomerContactFree } from './customer.contact.taken';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not edit customer : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class EditCustomerUseCaseImpl implements EditCustomerUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    private readonly securityContext: SecurityContext,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
  ) {}

  async execute(
    command: EditCustomerCommand,
  ): Promise<
    Result<
      void,
      | CustomerNotFoundError
      | CustomerAlreadyExistsError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    const found = await this.customerRepository.findById(command.id);

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err({
        kind: 'customer_not_found',
        message: `Customer not found by id: ${command.id}`,
        timestamp: new Date(),
        by: 'id',
        value: command.id,
      } satisfies CustomerNotFoundError);
    }

    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness = callerBusinessId === found.value.businessId;

    if (!Customer.canEditCustomer(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const profileImageKey = acceptImageKey(
      command.profileImageUrl ?? '',
      found.value.profileImageUrl,
      {
        businessId: found.value.businessId,
        purpose: 'profile_image',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!profileImageKey.ok) return err(profileImageKey.error);

    const updated = found.value.update({
      name: command.name,
      profileImageUrl:
        command.profileImageUrl === null ? null : profileImageKey.value,
      email: command.email,
      additionalEmail: command.additionalEmail,
      primaryPhone: command.primaryPhone,
      additionalPhone: command.additionalPhone,
      company: command.company,
      country: command.country,
      address: command.address,
      city: command.city,
      state: command.state,
      zipCode: command.zipCode,
      notes: command.notes,
      customerSocialLinks: command.customerSocialLinks,
      updatedBy: command.updatedBy,
    });

    // Only a value that changes is checked, so a customer who already shares
    // an email or phone with another can still be edited.
    const free = await checkCustomerContactFree(
      this.customerRepository,
      updated.businessId,
      {
        email: updated.email === found.value.email ? null : updated.email,
        primaryPhone:
          updated.primaryPhone === found.value.primaryPhone
            ? null
            : updated.primaryPhone,
      },
      updated.id,
    );
    if (!free.ok) return err(free.error);

    const saved = await this.customerRepository.update(updated);

    if (!saved.ok) return err(saved.error);

    return ok(undefined);
  }
}
