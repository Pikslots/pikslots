// Seed users sign in with their email. The username is only their booking link.
// -- Role           | Email                       | Username
//  ---------------|-----------------------------|---------------
// -- Business Owner | businessOwner@pikslots.com  | businessowner
// -- Admin           | admin@pikslots.com          | admin
// -- Standard        | standard@pikslots.com       | standard
// -- Enhanced        | enhanced@pikslots.com       | enhanced
// -- =============================================================================

export const USER = {
	PLATFORM_OWNER: {
		email: 'owner@pikslots.com',
		password: 'admin12345'
	},
	BUSINESS_OWNER: {
		email: 'businessOwner@pikslots.com',
		password: 'admin12345'
	},
	ADMIN: {
		email: 'admin@pikslots.com',
		password: 'admin12345'
	},
	STANDARD: {
		email: 'standard@pikslots.com',
		password: 'admin12345'
	},
	ENHANCED: {
		email: 'enhanced@pikslots.com',
		password: 'admin12345'
	},
	NO_ACCESS: {
		email: 'noaccess@pikslots.com',
		password: 'noaccess'
	}
};
