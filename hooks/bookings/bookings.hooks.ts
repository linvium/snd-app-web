'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { bookingKeys, bookingsService } from '@/lib/bookings'
import { conversationKeys } from '@/lib/messages'
import type {
  CreateBookingRequestInput,
  RespondToBookingInput,
  SubmitBookingReviewInput,
} from '@/types/booking'

export function useCreateBookingRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateBookingRequestInput) => bookingsService.createRequest(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: conversationKeys.all })
      queryClient.invalidateQueries({ queryKey: bookingKeys.all })
    },
  })
}

export function useRespondToBookingRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RespondToBookingInput) => bookingsService.respond(input),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: conversationKeys.all })
      queryClient.invalidateQueries({ queryKey: bookingKeys.all })
      queryClient.invalidateQueries({ queryKey: conversationKeys.thread(result.conversationId) })
    },
  })
}

export function useSubmitBookingReview() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SubmitBookingReviewInput) => bookingsService.review(input),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: conversationKeys.all })
      queryClient.invalidateQueries({ queryKey: bookingKeys.all })
      if (result.conversationId) {
        queryClient.invalidateQueries({ queryKey: conversationKeys.thread(result.conversationId) })
      }
    },
  })
}

/** "Moji najmovi" - every booking where the signed-in user is the renter. */
export function useMyRentals(enabled = true) {
  return useQuery({
    queryKey: bookingKeys.rentals(),
    queryFn: ({ signal }) => bookingsService.listMyRentals(signal),
    enabled,
    staleTime: 30 * 1000,
  })
}
