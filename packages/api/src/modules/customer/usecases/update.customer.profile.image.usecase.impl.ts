import { Inject } from '@nestjs/common';
import {
  Customer,
  CustomerNotFoundError,
  err,
  ICustomerRepository,
  InfrastructureError,
  ok,
  type CustomerRepository,
  type Result,
  type UnauthorizedError,
  type UpdateCustomerProfileImageCommand,
  type UpdateCustomerProfileImageUseCase,
} from '@pikslots/domain';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { acceptImageKey } from '../../../shared/s3/image.key.guard';
import type { ValidationError } from '@pikslots/domain';

export class UpdateCustomerProfileImageUseCaseImpl implements UpdateCustomerProfileImageUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    @Inject(IPikslotS3Service)
    private readonly s3Service: PikslotS3Service,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateCustomerProfileImageCommand,
  ): Promise<
    Result<
      Customer,
      | CustomerNotFoundError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    const customerFound = await this.customerRepository.findById(
      command.customerId,
    );
    if (!customerFound.ok)
      return err(customerFound.error as InfrastructureError);

    const target = customerFound.value;

    if (!target) {
      return err<CustomerNotFoundError>({
        kind: 'customer_not_found',
        message: `Customer not found with id =${command.customerId}`,
        by: 'id',
        timestamp: new Date(),
        value: command.customerId,
      });
    }

    const callerRole = this.securityContext.role;
    const isPartOfSameBusiness =
      target.businessId === this.securityContext.businessId;

    if (!Customer.canUpdateProfileImage(callerRole, isPartOfSameBusiness)) {
      return err<UnauthorizedError>({
        kind: 'unauthorized',
        message: `Can not perform the operation Role ${this.securityContext.role}`,
        timestamp: new Date(),
      });
    }

    const imageKey = acceptImageKey(
      command.profileImageKey,
      target.profileImageUrl,
      {
        businessId: target.businessId,
        purpose: 'profile_image',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!imageKey.ok) return err(imageKey.error);

    const updated = target.updateProfileImageUrl(imageKey.value);

    const updateResult = await this.customerRepository.update(updated);
    if (!updateResult.ok)
      return err(
        updateResult.error as CustomerNotFoundError | InfrastructureError, // only the image changes, so no email or phone can collide
      );

    if (
      target.profileImageUrl &&
      target.profileImageUrl !== updated.profileImageUrl
    ) {
      await this.s3Service.deleteFile(target.profileImageUrl);
    }

    return ok(updated);
  }
}
