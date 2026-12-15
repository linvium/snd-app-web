export const bookingKeys = {
  all: ['bookings'] as const,
  rentals: () => [...bookingKeys.all, 'rentals'] as const,
}
