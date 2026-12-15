import { MyRentals } from '@/components/bookings/MyRentals'

export const metadata = {
  title: 'Moji najmovi',
}

export default function ProfileRentalsPage() {
  return (
    <div>
      <h1 className="mt-0 mb-6 hidden text-[22px] font-normal text-foreground lg:block">
        Moji najmovi
      </h1>
      <MyRentals />
    </div>
  )
}
