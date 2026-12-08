-- QA čišćenje test podataka od 07.12.2026. (Claude).
-- POKRENUTO 07.12.2026. u 17:2x, nakon suvog pokretanja (begin ... rollback) i provere:
-- ocene vraćene na stanje pre testa (Mitch 5,0/1, Office M. 5,0/1), 7 rezervacija
-- uklonjeno, blokirani datumi očišćeni okidačem, IMT razgovor vraćen na stvarnu
-- rezervaciju, test krediti vraćeni na 0. Čuva se kao zapis; ponovno pokretanje ne radi ništa.
-- Ostalo ručno: fajlovi u Storage bucketu listing-images/66e5a524-3155-4b37-8158-d0daa059f79a/.

begin;
create temp table qa_bookings on commit drop as select id from public.bookings where id in (
  '890a4e71-98ab-449a-8597-107f64edf3be', '230bf4dc-304b-49d8-b94a-a7d7ec2fc903',
  'de693a63-4474-42b5-88fd-47d6f41f5783', '0a036077-d72d-49d4-aa20-5ed9b32b4cdb',
  '83737663-6629-4295-9653-e79510c09563', 'dee26b6f-1ca1-4a63-be2b-ceebb1b3de21',
  '8fd1546c-4e53-435e-a850-374a56575166');
delete from public.review_reports where review_id in (select id from reviews where booking_id in (select id from qa_bookings));
delete from public.reviews where booking_id in (select id from qa_bookings);
-- Test mejlovi bi otišli čim Resend proradi.
delete from public.email_messages where booking_id in (select id from qa_bookings);
delete from public.messages where conversation_id::text like '8ff9b270%' and (body ilike '%TEST%' or body = 'pokušaj');
delete from public.messages where conversation_id in ('a1180b24-a5a1-45a3-8194-0d84161ffa1a', 'ac58633c-e18f-4049-bb00-1a7564227094');
delete from public.conversations where id in ('a1180b24-a5a1-45a3-8194-0d84161ffa1a', 'ac58633c-e18f-4049-bb00-1a7564227094');
delete from public.bookings where id in (select id from qa_bookings);
update public.conversations c
   set booking_id = (select b.id from bookings b where b.listing_id = c.listing_id and b.renter_id = c.renter_id order by b.requested_at desc limit 1)
 where c.id::text like '8ff9b270%';
delete from public.listing_unlocks where listing_id in ('66e5a524-3155-4b37-8158-d0daa059f79a', '6b27f238-06dd-4df8-93db-d8df1e6b4e7e');
delete from public.listing_credit_transactions where id in ('dc83f4c9-cb1a-4d38-91ba-0d57689656a8', 'e236ba70-03b6-4f61-ba69-ff668500eda9');
delete from public.listings where id in ('66e5a524-3155-4b37-8158-d0daa059f79a', '6b27f238-06dd-4df8-93db-d8df1e6b4e7e');
commit;

-- NIJE POKRENUTO (čeka potvrdu): sistemske poruke obrisane test rezervacije
-- SNDF54D42D0E ostale su u IMT razgovoru ("Predlažem druge datume: 15.12. - 17.12."
-- i "Zahtev je prihvaćen") jer ne sadrže reč TEST. Ovo ih briše i vraća pregled
-- razgovora na poslednju stvarnu poruku.
begin;
delete from public.messages
 where conversation_id = '8ff9b270-1735-435a-9eb9-e8c9999994df'
   and metadata->>'booking_id' = '890a4e71-98ab-449a-8597-107f64edf3be';
update public.conversations c
   set last_message_at = m.created_at,
       last_message_preview = left(coalesce(m.body, ''), 160)
  from (select created_at, body from public.messages
         where conversation_id = '8ff9b270-1735-435a-9eb9-e8c9999994df'
         order by created_at desc limit 1) m
 where c.id = '8ff9b270-1735-435a-9eb9-e8c9999994df';
commit;

-- 2026-12-07 22:55 — the block above WAS RUN (with the user's go-ahead):
-- 3 messages deleted, conversation preview reset to "Obe ocene su objavljene.".
-- Storage folder listing-images/66e5a524-3155-4b37-8158-d0daa059f79a/ (18 files,
-- 3 images x 6 sizes) could not be removed from SQL (storage.protect_delete):
-- delete it in the Supabase Dashboard -> Storage -> listing-images.
