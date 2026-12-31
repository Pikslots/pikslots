import { Module } from '@nestjs/common';
import { IReviewRepository, IReviewRequestRepository } from '@pikslots/domain';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { BookingModule } from '../booking/booking.module';
import { BusinessModule } from '../business/business.module';
import { CustomerModule } from '../customer/customer.module';
import { ReviewRequestProcessor } from './events/review.request.processor';
import { ReviewUseCasesFactory } from './factory/review.usecases.factory';
import { PublicReviewController } from './public.review.controller';
import { ReviewRepositoryImpl } from './repository/review.repository.impl';
import { ReviewRequestRepositoryImpl } from './repository/review.request.repository.impl';
import { ReviewController } from './review.controller';
import { ReviewRequestScheduler } from './schedulers/review.request.scheduler';
import { ReviewTokenService } from './token/review.token.service';
import { REVIEW_USECASES } from './usecases';
import { ReviewLinkLoader } from './usecases/review.link.loader';

@Module({
  imports: [BookingModule, BusinessModule, CustomerModule],
  controllers: [ReviewController, PublicReviewController],
  providers: [
    { useClass: ReviewRepositoryImpl, provide: IReviewRepository },
    {
      useClass: ReviewRequestRepositoryImpl,
      provide: IReviewRequestRepository,
    },
    ReviewTokenService,
    ReviewLinkLoader,
    ...REVIEW_USECASES,
    ReviewUseCasesFactory,
    ReviewRequestScheduler,
    ReviewRequestProcessor,
    AuditLogInterceptor,
  ],
})
export class ReviewModule {}
