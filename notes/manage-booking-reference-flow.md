# Manage booking: reference flow (checked 2026-12-24)

How customers reschedule and cancel in the reference product we studied for #150, found by making a real test booking.

1. The business turns on "Allow online rescheduling" and "Allow online cancellations" under booking setup.
2. The customer books as a guest (name, phone, email); the form shows the cut-off ("cancel or reschedule up to 1 hour before").
3. The confirmation page shows the date, time, booking ID and service, and says a confirmation was emailed.
4. The customer and the business each get an "Appointment booked" email with an `.ics` attachment.
5. The customer email has one "Manage booking" button linking to `/manage/email/<link-id>`.
6. The link opens the manage page straight away, with no login and no verification code.
7. The manage page shows the customer's name and email, the booking details, and Reschedule, Cancel and Book again buttons.
8. Reschedule opens the normal date and time picker for the same service and team member.
9. After a time is picked, the details form comes pre-filled and the customer clicks Confirm, with no code.
10. A "Booking rescheduled" page appears; the booking ID stays the same.
11. The customer and the business each get an "Appointment rescheduled" email showing the old and new date side by side.
12. The rescheduled email has a new "Manage booking" link with a new link ID.
13. The old link now shows "the link to reschedule/cancel the appointment has expired" with a link back to the booking page.
14. Cancel opens an in-page box saying cancelling can't be reversed, with "No, keep it" and "Yes, cancel".
15. Confirming shows "Your appointment has been cancelled", and the page keeps the booking marked "This appointment was cancelled".
16. The customer and the business each get an "Appointment canceled" email.
17. No verification code email was sent at any step; our plan adds an email code before each reschedule or cancel.
