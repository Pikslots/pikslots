import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  FindBookingPageDetailsByBusinessSlugUseCase,
  InfrastructureError,
  IPublicBookingPageRepository,
  ok,
  PublicBookingPage,
  PublicBookingPageDetailsNotFound,
  Result,
} from '@pikslots/domain';
import type {
  BusinessDetails,
  ClassesDetails,
  PublicBookingPageRepository,
  PublicClass,
  Services,
} from '@pikslots/domain';
import { bookingWindowRange } from '@pikslots/datetime';

const NO_CLASSES: ClassesDetails = { groups: [], classes: [] };

@Injectable()
export class FindBookingPageDetailsByBusinessSlugUseCaseImpl implements FindBookingPageDetailsByBusinessSlugUseCase {
  constructor(
    @Inject(IPublicBookingPageRepository)
    private readonly publicBookingPageRepository: PublicBookingPageRepository,
  ) {}

  async execute(
    businessSlug: string,
  ): Promise<
    Result<
      PublicBookingPage,
      PublicBookingPageDetailsNotFound | InfrastructureError
    >
  > {
    // first find business details
    const businessResult =
      await this.publicBookingPageRepository.findBusinessDetailsByBusinessSlug(
        businessSlug,
      );

    if (!businessResult.ok) return err(businessResult.error);

    const business = businessResult.value;

    if (!business) {
      return err<PublicBookingPageDetailsNotFound>({
        kind: 'booking_page_not_found',
        by: 'businessSlug',
        message: 'Business not found for the given slug',
        timestamp: new Date(),
        value: businessSlug,
      });
    }

    // The page only shows contact details while online booking is off, so the
    // catalogue and team are not loaded or exposed.
    if (!business.onlineBookingEnabled) {
      return ok({
        business,
        services: { groups: [], services: [] },
        classes: NO_CLASSES,
        teamMembers: [],
      });
    }

    const businessId = business.id;
    // promise.all servicess , servicesGroup ,  User (team Members)
    const [
      serviceGroupResult,
      servicesResult,
      teamMembersResult,
      serviceUserAssignment,
    ] = await Promise.all([
      this.publicBookingPageRepository.findAllServiceGroupDetailsByBusinessId(
        businessId,
      ),
      this.publicBookingPageRepository.findAllServiceDetailsByBusinessId(
        businessId,
      ),
      this.publicBookingPageRepository.findAllTeamMembersByBusinessId(
        businessId,
      ),
      this.publicBookingPageRepository.findAllServiceUserAssignmentByBusinessId(
        businessId,
      ),
    ]);

    if (!serviceGroupResult.ok) return err(serviceGroupResult.error);
    if (!servicesResult.ok) return err(servicesResult.error);
    if (!teamMembersResult.ok) return err(teamMembersResult.error);
    if (!serviceUserAssignment.ok) return err(serviceUserAssignment.error);

    const classesResult = await this.findClasses(business);
    if (!classesResult.ok) return err(classesResult.error);
    const classes = classesResult.value;

    const visibleServices = servicesResult.value.filter(
      (s) => !s.isHiddenFromBookingPage,
    );

    const visibleServiceIds = new Set(visibleServices.map((s) => s.id));
    const serviceIdsByUserId = new Map<string, Set<string>>();
    for (const assignment of serviceUserAssignment.value) {
      if (!visibleServiceIds.has(assignment.serviceId)) continue; // a hidden or deleted service can't be booked here
      if (!serviceIdsByUserId.has(assignment.userId)) {
        serviceIdsByUserId.set(assignment.userId, new Set());
      }
      serviceIdsByUserId.get(assignment.userId)!.add(assignment.serviceId);
    }

    // Only members a customer can book: those offering at least one service shown on the page
    const teamMembers = teamMembersResult.value
      .map((member) => ({
        ...member,
        serviceIds: [...(serviceIdsByUserId.get(member.id) ?? [])],
      }))
      .filter((member) => member.serviceIds.length > 0);

    // if  serviceGroup is not exist just return servicesGroups
    if (serviceGroupResult.value.length === 0) {
      return ok({
        business,
        services: { groups: [], services: visibleServices },
        classes,
        teamMembers: teamMembers,
      });
    }

    // if exists get serviceGroupAssignments
    const serviceAssignmentsResult =
      await this.publicBookingPageRepository.findAllServiceGroupAssingmentByBusinessId(
        businessId,
      );
    if (!serviceAssignmentsResult.ok)
      return err(serviceAssignmentsResult.error);

    // using map serviceGroupId --> multipleServicesId one Group have many Services Id
    const assignmentGroupToServiceIds = new Map<string, Set<string>>();
    const assignedServiceIds = new Set<string>();

    for (const assignment of serviceAssignmentsResult.value) {
      if (!assignmentGroupToServiceIds.has(assignment.serviceGroupId)) {
        assignmentGroupToServiceIds.set(assignment.serviceGroupId, new Set());
      }
      assignmentGroupToServiceIds
        .get(assignment.serviceGroupId)!
        .add(assignment.serviceId);
      assignedServiceIds.add(assignment.serviceId);
    }

    // object serivceId ---> Service object
    const serviceById: Record<string, Services> = {};
    for (const service of visibleServices) {
      serviceById[service.id] = service;
    }

    // ungrouped services the services which is not in a group
    const ungroupedServices = visibleServices.filter(
      (s) => !assignedServiceIds.has(s.id),
    );

    const publicServiceGroups = serviceGroupResult.value
      .map((group) => {
        const groupServices = assignmentGroupToServiceIds.get(group.id);
        if (!groupServices) return null;
        const services = [...groupServices]
          .map((id) => serviceById[id])
          .filter((s) => s !== undefined || null);
        return {
          id: group.id,
          name: group.name,
          services,
        };
      })
      .filter(
        (g): g is NonNullable<typeof g> => g !== null && g.services.length > 0,
      );

    return ok({
      business,
      services: { groups: publicServiceGroups, services: ungroupedServices },
      classes,
      teamMembers: teamMembers,
    });
  }

  /**
   * Classes customers can book now: not hidden, with at least one session
   * inside the lead time and scheduling window. Grouped like services; a class
   * in no group is listed on its own.
   */
  private async findClasses(
    business: BusinessDetails,
  ): Promise<Result<ClassesDetails, InfrastructureError>> {
    if (!business.bookingSetup.classesSectionVisible) return ok(NO_CLASSES);

    const window = bookingWindowRange(
      business.locationDetails.timeZone,
      business.bookingPolicies.leadTime,
      business.bookingPolicies.scheduleWindow,
    );
    if (window.start >= window.end) return ok(NO_CLASSES);

    const classesResult =
      await this.publicBookingPageRepository.findBookableClassesByBusinessId(
        business.id,
        window.start,
        window.end,
      );
    if (!classesResult.ok) return err(classesResult.error);
    const bookable = classesResult.value;
    if (bookable.length === 0) return ok(NO_CLASSES);

    const [groupsResult, assignmentsResult] = await Promise.all([
      this.publicBookingPageRepository.findAllClassGroupDetailsByBusinessId(
        business.id,
      ),
      this.publicBookingPageRepository.findAllClassGroupAssignmentByBusinessId(
        business.id,
      ),
    ]);
    if (!groupsResult.ok) return err(groupsResult.error);
    if (!assignmentsResult.ok) return err(assignmentsResult.error);

    const classById = new Map<string, PublicClass>(
      bookable.map((cls) => [cls.id, cls]),
    );
    const classIdsByGroup = new Map<string, string[]>();
    for (const assignment of assignmentsResult.value) {
      if (!classById.has(assignment.classId)) continue;
      const ids = classIdsByGroup.get(assignment.classGroupId) ?? [];
      ids.push(assignment.classId);
      classIdsByGroup.set(assignment.classGroupId, ids);
    }

    const groups = groupsResult.value
      .map((group) => ({
        id: group.id,
        name: group.name,
        classes: (classIdsByGroup.get(group.id) ?? []).map(
          (id) => classById.get(id)!,
        ),
      }))
      .filter((group) => group.classes.length > 0);

    // Assignments to deleted groups don't count, so those classes stay listed.
    const grouped = new Set(
      groups.flatMap((group) => group.classes.map((cls) => cls.id)),
    );

    return ok({
      groups,
      classes: bookable.filter((cls) => !grouped.has(cls.id)),
    });
  }
}
