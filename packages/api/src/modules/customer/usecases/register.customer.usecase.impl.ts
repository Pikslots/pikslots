import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  Customer,
  CustomerAlreadyExistsError,
  RegisterCustomerCommand,
  RegisterCustomerUseCase,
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
import { v7 as uuidv7 } from 'uuid';
import { checkCustomerContactFree } from './customer.contact.taken';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not register customer : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class RegisterCustomerUseCaseImpl implements RegisterCustomerUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    private readonly securityContext: SecurityContext,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
  ) {}

  async execute(
    command: RegisterCustomerCommand,
  ): Promise<
    Result<
      Customer,
      | CustomerAlreadyExistsError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness = callerBusinessId === command.businessId;

    if (!Customer.canRegisterCustomer(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const profileImageKey = acceptImageKey(
      command.profileImageUrl ?? '',
      null,
      {
        businessId: command.businessId,
        purpose: 'profile_image',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!profileImageKey.ok) return err(profileImageKey.error);

    const customer = Customer.create({
      id: uuidv7(),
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
      additionalFields: command.additionalFields,
      businessId: command.businessId,
      createdBy: command.createdBy,
    });

    const free = await checkCustomerContactFree(
      this.customerRepository,
      customer.businessId,
      customer,
    );
    if (!free.ok) return err(free.error);

    const saved = await this.customerRepository.save(customer);

    if (!saved.ok) return err(saved.error);

    return ok(customer);
  }
}
