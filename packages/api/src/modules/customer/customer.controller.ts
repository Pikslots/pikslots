import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Inject,
  Logger,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { SecurityContext } from '../../shared/security/context/security.context';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { mapCustomerError } from './errors/customer.errors.map';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { CUSTOMER_ENDPOINTS } from '@pikslots/shared';
import { RegisterCustomerDto } from './dto/register.customer.dto';
import { EditCustomerDto } from './dto/edit.customer.dto';
import { UpdateCustomerProfileImageDto } from './dto/update.customer.profile.image.dto';
import {
  RegisterCustomerDocs,
  EditCustomerDocs,
  DeleteCustomerDocs,
  FindAllCustomersByBusinessDocs,
  FindCustomerByIdDocs,
  UpdateCustomerProfileImageDocs,
  DebounceCustomerSearchDocs,
  ExportCustomersByBusinessDocs,
  FindLatestBookingAnswersDocs,
  CreateCustomerImportDocs,
  StartCustomerImportDocs,
  FindCustomerImportDocs,
} from './docs/customer.controller.docs';
import { CustomerUseCasesFactory } from './factory/customer.usecases.factory';
import type {
  RegisterCustomerResponse,
  FindAllCustomersByBusinessResponse,
  EditCustomerResponse,
  DeleteCustomerResponse,
  FindCustomerByIdResponse,
  UpdateCustomerProfileImageResponse,
  DebounceCustomerSearchByBusinessResponse,
  FindLatestBookingAnswersResponse,
  CreateCustomerImportResponse,
  CustomerImportResponse,
  StartCustomerImportResponse,
} from '@pikslots/shared';
import { CustomerResponseMapper } from './mappers/customer.reponse.mapper';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../shared/s3/s3.service';
import { DebounceCustomerSearchDto } from './dto/debounce.customer.search.dto';
import {
  CUSTOMER_CSV_HEADER_LINE,
  toCustomerCsvLine,
} from './mappers/customer.csv.mapper';
import { CSV_BOM } from '../../shared/csv/csv.util';
import { CreateCustomerImportDto } from './dto/create.customer.import.dto';
import { toCustomerImportResponse } from './mappers/customer.import.response.mapper';
import { writeWithBackpressure } from '../../shared/http/write.with.backpressure';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

/** Export lines are batched into writes of about this many characters. */
const EXPORT_WRITE_BATCH = 64 * 1024;

@ApiTags('Customers')
@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class CustomerController {
  private readonly logger = new Logger(CustomerController.name);

  constructor(
    private readonly customerUseCasesFactory: CustomerUseCasesFactory,
    private readonly securityContext: SecurityContext,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
  ) {}

  @RegisterCustomerDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog<RegisterCustomerDto, RegisterCustomerResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CUSTOMER_CREATED,
    description: ({ body }) =>
      `Customer '${body.firstName} ${body.lastName}' was created`,
    entityType: 'customer',
    entityId: ({ data }) => data.id,
    businessId: ({ body }) => body.businessId,
  })
  @Post(CUSTOMER_ENDPOINTS.REGISTER)
  async registerCustomer(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RegisterCustomerDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<RegisterCustomerResponse>
  > {
    const result =
      await this.customerUseCasesFactory.registerCustomerUseCase.execute({
        name: { firstName: dto.firstName, lastName: dto.lastName },
        profileImageUrl: dto.profileImageUrl,
        email: dto.email,
        additionalEmail: dto.additionalEmail,
        primaryPhone: dto.primaryPhone,
        additionalPhone: dto.additionalPhone,
        company: dto.company,
        country: dto.country,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        zipCode: dto.zipCode,
        notes: dto.notes,
        customerSocialLinks: dto.customerSocialLinks,
        additionalFields: dto.additionalFields ?? null,
        businessId: dto.businessId,
        createdBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<RegisterCustomerResponse>(
      { message: 'success', id: result.value.id },
      HttpStatus.CREATED,
    );
  }

  // Import routes are declared before the `/customers/:customerId…` routes.
  @CreateCustomerImportDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner')
  @Post(CUSTOMER_ENDPOINTS.CREATE_IMPORT)
  async createCustomerImport(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
    @Body() dto: CreateCustomerImportDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<CreateCustomerImportResponse>
  > {
    const result =
      await this.customerUseCasesFactory.createCustomerImportUseCase.execute({
        businessId,
        fileName: dto.fileName,
        size: dto.size,
      });

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<CreateCustomerImportResponse>(
      {
        importId: result.value.customerImport.id,
        uploadUrl: result.value.uploadUrl,
      },
      HttpStatus.CREATED,
    );
  }

  @StartCustomerImportDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner')
  @AuditLog<unknown, StartCustomerImportResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CUSTOMER_IMPORT_STARTED,
    description: 'A customer import was started',
    entityType: 'customer_import',
    entityId: ({ params }) => params.importId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Post(CUSTOMER_ENDPOINTS.START_IMPORT)
  async startCustomerImport(
    @Res({ passthrough: true }) res: Response,
    @Param('importId', UuidParamPipe) importId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<StartCustomerImportResponse>
  > {
    const result =
      await this.customerUseCasesFactory.startCustomerImportUseCase.execute(
        importId,
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<StartCustomerImportResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @FindCustomerImportDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner')
  @Get(CUSTOMER_ENDPOINTS.FIND_IMPORT)
  async findCustomerImport(
    @Res({ passthrough: true }) res: Response,
    @Param('importId', UuidParamPipe) importId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<CustomerImportResponse>
  > {
    const result =
      await this.customerUseCasesFactory.findCustomerImportUseCase.execute(
        importId,
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<CustomerImportResponse>(
      toCustomerImportResponse(result.value),
      HttpStatus.OK,
    );
  }

  @EditCustomerDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog<EditCustomerDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CUSTOMER_UPDATED,
    description: ({ body }) =>
      `Customer '${body.firstName} ${body.lastName}' was updated`,
    entityType: 'customer',
    entityId: ({ params }) => params.customerId,
    businessId: ({ body }) => body.businessId,
  })
  @Patch(CUSTOMER_ENDPOINTS.EDIT)
  async editCustomer(
    @Res({ passthrough: true }) res: Response,
    @Param('customerId', UuidParamPipe) customerId: string,
    @Body() dto: EditCustomerDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<EditCustomerResponse>
  > {
    const result =
      await this.customerUseCasesFactory.editCustomerUseCase.execute({
        id: customerId,
        name: { firstName: dto.firstName, lastName: dto.lastName },
        profileImageUrl: dto.profileImageUrl,
        email: dto.email,
        additionalEmail: dto.additionalEmail,
        primaryPhone: dto.primaryPhone,
        additionalPhone: dto.additionalPhone,
        company: dto.company,
        country: dto.country,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        zipCode: dto.zipCode,
        notes: dto.notes,
        customerSocialLinks: dto.customerSocialLinks,
        businessId: dto.businessId,
        updatedBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<EditCustomerResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @DeleteCustomerDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CUSTOMER_DELETED,
    description: 'Customer was deleted',
    entityType: 'customer',
    entityId: ({ params }) => params.customerId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Delete(CUSTOMER_ENDPOINTS.DELETE)
  async deleteCustomer(
    @Res({ passthrough: true }) res: Response,
    @Param('customerId', UuidParamPipe) customerId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<DeleteCustomerResponse>
  > {
    const result =
      await this.customerUseCasesFactory.deleteCustomerUseCase.execute({
        id: customerId,
        deletedBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<DeleteCustomerResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @FindCustomerByIdDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(CUSTOMER_ENDPOINTS.FIND_BY_ID)
  async findCustomerById(
    @Res({ passthrough: true }) res: Response,
    @Param('customerId', UuidParamPipe) customerId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<FindCustomerByIdResponse>
  > {
    const result =
      await this.customerUseCasesFactory.findCustomerByIdUseCase.execute({
        customerId,
      });

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const customer: FindCustomerByIdResponse =
      await CustomerResponseMapper.toCustomerResponse(
        result.value,
        this.s3Service,
      );

    const c = customer;
    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindCustomerByIdResponse>(
      {
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        profileImageUrl: c.profileImageUrl,
        email: c.email,
        additionalEmail: c.additionalEmail,
        primaryPhone: c.primaryPhone,
        additionalPhone: c.additionalPhone,
        company: c.company,
        country: c.country,
        address: c.address,
        city: c.city,
        state: c.state,
        zipCode: c.zipCode,
        notes: c.notes,
        customerSocialLinks: c.customerSocialLinks,
        additionalFields: c.additionalFields,
        businessId: c.businessId,
      },
      HttpStatus.OK,
    );
  }

  @FindLatestBookingAnswersDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(CUSTOMER_ENDPOINTS.FIND_LATEST_BOOKING_ANSWERS)
  async findLatestBookingAnswers(
    @Res({ passthrough: true }) res: Response,
    @Param('customerId', UuidParamPipe) customerId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindLatestBookingAnswersResponse>
  > {
    const result =
      await this.customerUseCasesFactory.findLatestBookingAnswersUseCase.execute(
        { customerId },
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindLatestBookingAnswersResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @FindAllCustomersByBusinessDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(CUSTOMER_ENDPOINTS.FIND_ALL_BY_BUSINESS)
  async findAllByBusiness(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindAllCustomersByBusinessResponse>
  > {
    const result =
      await this.customerUseCasesFactory.findAllCustomersByBusinessUseCase.execute(
        businessId,
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const customer: FindAllCustomersByBusinessResponse = await Promise.all(
      result.value.map((customer) =>
        CustomerResponseMapper.toPartialCustomerResponse(
          {
            id: customer.id,
            firstName: customer.fullName.firstName,
            lastName: customer.fullName.lastName,
            email: customer.email,
            profileImageUrl: customer.profileImageUrl,
          },
          this.s3Service,
        ),
      ),
    );

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindAllCustomersByBusinessResponse>(
      customer.map((c) => ({
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        profileImageUrl: c.profileImageUrl,
      })),
      HttpStatus.OK,
    );
  }

  @ExportCustomersByBusinessDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner')
  @Get(CUSTOMER_ENDPOINTS.EXPORT_BY_BUSINESS)
  async exportCustomersByBusiness(
    @Res() res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
  ): Promise<void> {
    const result =
      await this.customerUseCasesFactory.exportCustomersByBusinessUseCase.execute(
        businessId,
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode).json(errorResponse);
      return;
    }

    const fileName = `customers-${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(HttpStatus.OK);

    // Streamed page by page, so memory stays flat however many customers
    // the business has. Once the first byte is sent the status can no longer
    // change, so a failure part way only ends the response early.
    try {
      let batch = CSV_BOM + CUSTOMER_CSV_HEADER_LINE;
      for await (const customer of result.value) {
        batch += '\r\n' + toCustomerCsvLine(customer);
        if (batch.length >= EXPORT_WRITE_BATCH) {
          if (!(await writeWithBackpressure(res, batch))) return;
          batch = '';
        }
      }
      if (batch && !(await writeWithBackpressure(res, batch))) return;
      res.end();
    } catch (error) {
      this.logger.error(
        `Customer export for business ${businessId} failed part way`,
        error instanceof Error ? error.stack : undefined,
      );
      res.destroy(error instanceof Error ? error : undefined);
    }
  }

  @UpdateCustomerProfileImageDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Patch(CUSTOMER_ENDPOINTS.UPDATE_PROFILE_IMAGE)
  async updateProfileImage(
    @Res({ passthrough: true }) res: Response,
    @Param('customerId', UuidParamPipe) customerId: string,
    @Body() dto: UpdateCustomerProfileImageDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<UpdateCustomerProfileImageResponse>
  > {
    const result =
      await this.customerUseCasesFactory.updateCustomerProfileImageUseCase.execute(
        {
          customerId,
          profileImageKey: dto.profileImageKey,
        },
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateCustomerProfileImageResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @DebounceCustomerSearchDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Post(CUSTOMER_ENDPOINTS.DEBOUNCE_CUSTOMER_SEARCH_BY_BUSINESS)
  async debounceCustomerSearch(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
    @Body() dto: DebounceCustomerSearchDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<DebounceCustomerSearchByBusinessResponse>
  > {
    const result =
      await this.customerUseCasesFactory.debounceCustomerSearchByBusinessIdUseCase.execute(
        businessId,
        dto.searchString,
      );

    if (!result.ok) {
      const errorResponse = mapCustomerError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const customers = result.value;

    if (customers.length === 0) {
      res.status(HttpStatus.OK);
      return new PikslotsBaseResponse<DebounceCustomerSearchByBusinessResponse>(
        [],
        HttpStatus.OK,
      );
    }

    const customerResponses: DebounceCustomerSearchByBusinessResponse =
      await Promise.all(
        customers.map((customer) =>
          CustomerResponseMapper.toPartialCustomerResponse(
            {
              id: customer.id,
              firstName: customer.fullName.firstName,
              lastName: customer.fullName.lastName,
              email: customer.email,
              profileImageUrl: customer.profileImageUrl,
            },
            this.s3Service,
          ),
        ),
      );

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<DebounceCustomerSearchByBusinessResponse>(
      customerResponses.map((c) => ({
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        profileImageUrl: c.profileImageUrl,
      })),
      HttpStatus.OK,
    );
  }
}
