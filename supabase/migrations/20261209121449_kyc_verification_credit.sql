-- Verifikacija profila košta 1 kredit (odluka 9.12.2026).
--
-- Kredit se skida tek kada Didit potvrdi identitet: okidač na
-- kyc_verifications, pri prelasku u 'verified'. Pokretanje traži kredit na
-- stanju (kyc-start, 402 KYC_CREDIT_REQUIRED); odbijen ili prekinut pokušaj
-- ne košta ništa. Ako je korisnik u međuvremenu potrošio kredit, verifikacija
-- ipak prolazi bez naplate i to se upisuje u log - nikad negativno stanje.

-- 1. Novi razlog u knjizi kredita.
alter table public.listing_credit_transactions
  drop constraint listing_credit_transactions_reason_check;

alter table public.listing_credit_transactions
  add constraint listing_credit_transactions_reason_check
  check (reason in ('purchase', 'listing_unlock', 'kyc_verification', 'grant', 'adjustment'));

-- 2. Naplata pri potvrdi identiteta.
create or replace function public.snd_charge_kyc_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from 'verified' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'verified' then
    return new;
  end if;

  -- Isti ključ kao objava oglasa: objava i verifikacija ne mogu obe da
  -- potroše poslednji kredit.
  perform pg_advisory_xact_lock(hashtextextended('snd_listing_entitlement:' || new.user_id::text, 0));

  if public.snd_listing_credit_balance(new.user_id) >= 1 then
    insert into public.listing_credit_transactions (user_id, delta, reason, note)
    values (new.user_id, -1, 'kyc_verification', new.provider_session_id);
  else
    raise warning 'snd_charge_kyc_verification: user % verified without credit (session %)',
      new.user_id, new.provider_session_id;
  end if;

  return new;
end;
$$;

revoke all on function public.snd_charge_kyc_verification() from public, anon, authenticated;

drop trigger if exists snd_charge_kyc_verification on public.kyc_verifications;
create trigger snd_charge_kyc_verification
  after insert or update of status on public.kyc_verifications
  for each row execute function public.snd_charge_kyc_verification();

-- 3. Tekstovi stranica podrške.
do $$
declare
  v_before text;
begin
  -- plans-and-credits
  update public.pages
     set summary = 'Iznajmljivanje je besplatno - krediti se troše na objavu oglasa i na verifikaciju profila.',
         content = replace(
           replace(content,
             'Plaća se samo objavljivanje oglasa, kreditima.',
             'Krediti se troše na objavu oglasa i na verifikaciju profila.'),
           '  <li>Krediti ne ističu.</li>',
           '  <li>Verifikacija profila košta 1 kredit. Kredit se troši tek kada je identitet potvrđen - ako verifikacija ne uspe, kredit ostaje.</li>' || chr(10) ||
           '  <li>Krediti ne ističu.</li>'),
         updated_at = now()
   where category = 'support' and slug = 'plans-and-credits';

  -- faq
  update public.pages
     set content = replace(replace(replace(content,
           'Vlasnik plaća samo objavljivanje oglasa, kreditima - više na strani',
           'Krediti se troše na objavu oglasa (jedan kredit, jedan oglas) i na verifikaciju profila (jedan kredit) - više na strani'),
           'Šta se vraća od unapred plaćenog zavisi od politike sa oglasa i od toga koliko je ostalo do početka.',
           'Šta se vraća od unapred plaćenog dogovarate međusobno.'),
           '<p>Javi nam se preko strane <a href="/support/contact">Kontakt</a>. Nalog sa rezervacijom u toku brišemo tek kada se ona završi.</p>',
           '<p>U Podešavanjima izaberi „Obriši nalog". Nalog sa rezervacijom u toku može da se obriše tek kada se ona završi.</p>'),
         updated_at = now()
   where category = 'support' and slug = 'faq';

  -- how-it-works
  update public.pages
     set content = replace(replace(replace(content,
           '<strong>Potvrdi identitet</strong>',
           '<strong>Verifikuj profil (preporuka)</strong>'),
           'Pre prve rezervacije proveravamo identitet, da bi obe strane znale s kim se dogovaraju.',
           'Verifikovan profil dobija oznaku „Verifikovan", pa vlasnik zna s kim se dogovara. Verifikacija košta 1 kredit i naplaćuje se tek kada je identitet potvrđen.'),
           '<li>Vlasnik plaća objavljivanje oglasa, kreditima.</li>',
           '<li>Krediti se troše na objavu oglasa i na verifikaciju profila.</li>'),
         updated_at = now()
   where category = 'support' and slug = 'how-it-works';

  -- Provera: sve zamene su se dogodile.
  select string_agg(slug, ', ') into v_before
    from public.pages
   where category = 'support'
     and (
       (slug = 'plans-and-credits' and (content not like '%verifikaciju profila%' or content not like '%Verifikacija profila košta 1 kredit%'))
       or (slug = 'faq' and (content not like '%verifikaciju profila (jedan kredit)%' or content not like '%Obriši nalog%' or content like '%politike sa oglasa%'))
       or (slug = 'how-it-works' and (content not like '%Verifikuj profil%' or content like '%Pre prve rezervacije proveravamo%' or content like '%Vlasnik plaća objavljivanje oglasa%'))
     );

  if v_before is not null then
    raise exception 'pages copy not updated: %', v_before;
  end if;
end;
$$;
