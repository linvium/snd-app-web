-- Decision 8.12.2026: no subscription plans, listing is paid with credits only.
--
-- * Plans are switched off (rows stay for history; old orders reference them).
-- * A new order for a plan is refused outright, not just "not found".
-- * Every published page that offered or explained a subscription is rewritten.
-- Listing entitlement needs no change: without a current plan the trigger
-- already spends one credit per publish.

update public.billing_plans set is_active = false, updated_at = now() where is_active;

do $$
declare
  d text := pg_get_functiondef('public.snd_create_billing_order(text,text)'::regprocedure);
  marker text := E'if p_kind = ''subscription'' then\n';
begin
  if position(marker in d) = 0 then
    raise exception 'snd_create_billing_order: subscription branch not found';
  end if;
  execute replace(
    d,
    marker,
    marker || E'    -- Plans were dropped before launch (8.12.2026): credits only.\n    raise exception ''VALIDATION_FAILED'';\n'
  );
end $$;

-- Cenovnik
update public.pages set updated_at = now(), content = $html$
<p>SND ne naplaćuje iznajmljivanje. Plaća se samo objavljivanje oglasa, kreditima. Aktuelne cene paketa su na strani <a href="/pricing">Krediti za oglase</a>.</p>

<h2>Krediti</h2>
<ul>
  <li>Jedan kredit je jedan oglas. Kredit se troši kada oglas objaviš, a oglas zatim ostaje otključan - možeš ga arhivirati i ponovo objaviti bez novog kredita.</li>
  <li>Krediti ne ističu.</li>
  <li>Što veći paket kupiš, kredit je jeftiniji.</li>
</ul>

<h2>Plaćanje i potvrde</h2>
<p>Plaća se karticom preko sigurne stranice provajdera - podaci o kartici ne prolaze kroz SND. Potvrdu šaljemo na mejl odmah posle uplate. Ako ti treba dokument sa podacima firme, javi nam se preko strane <a href="/support/contact">Kontakt</a>.</p>
$html$
where slug = 'plans-and-credits';

update public.pages set updated_at = now(), content = replace(replace(content,
  '<h2>Pretplata i krediti</h2>', '<h2>Krediti</h2>'),
  'Za pitanja o uplati, pretplati ili kreditima', 'Za pitanja o uplati ili kreditima')
where slug = 'contact';

update public.pages set updated_at = now(), content = replace(content,
  'Vlasnik plaća samo objavljivanje oglasa, pretplatom ili kreditima - više na strani',
  'Vlasnik plaća samo objavljivanje oglasa, kreditima - više na strani')
where slug = 'faq';

update public.pages set updated_at = now(), content = replace(replace(replace(content,
  '<strong>Izaberi pretplatu ili kupi kredite</strong>', '<strong>Kupi kredite</strong>'),
  'Oglas se objavljuje uz mesečnu pretplatu, koja pokriva određen broj objavljenih oglasa, ili uz kredit - jedan kredit je jedan oglas.',
  'Oglas se objavljuje uz kredit - jedan kredit je jedan oglas.'),
  'Vlasnik plaća objavljivanje oglasa, pretplatom ili kreditima.',
  'Vlasnik plaća objavljivanje oglasa, kreditima.')
where slug = 'how-it-works';

update public.pages set updated_at = now(), content = replace(content,
  'Plaćanje kredita ili pretplate ne znači odobrenje oglasa',
  'Plaćanje kredita ne znači odobrenje oglasa')
where slug = 'advertising-rules';

-- Opšti uslovi: definicija, rangiranje i tačka 12 (12.2 Pretplate i
-- 12.6 Obnova i otkaz pretplate izbačene, ostale tačke prenumerisane).
update public.pages set updated_at = now(), content =
  replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(content,
    'Plaćene usluge – krediti i pretplate koje SND naplaćuje',
    'Plaćene usluge – krediti koje SND naplaćuje'),
    'plaćanje kredita ili pretplate ne daje bolju poziciju',
    'plaćanje kredita ne daje bolju poziciju'),
    'mogućnost objavljivanja oglasa putem kredita i pretplata, prema paketima',
    'mogućnost objavljivanja oglasa putem kredita, prema paketima'),
    substring(content from position('<h3>12.2 Pretplate</h3>' in content)
                      for position('<h3>12.3 Porezi i konačna cena</h3>' in content)
                          - position('<h3>12.2 Pretplate</h3>' in content)),
    ''),
    substring(content from position('<h3>12.6 Obnova i otkaz pretplate</h3>' in content)
                      for position('<h3>12.7 Potrošači i pravo na odustanak</h3>' in content)
                          - position('<h3>12.6 Obnova i otkaz pretplate</h3>' in content)),
    ''),
    '<h3>12.3 Porezi i konačna cena</h3>', '<h3>12.2 Porezi i konačna cena</h3>'),
    '<h3>12.4 Plaćanje</h3>', '<h3>12.3 Plaćanje</h3>'),
    '<h3>12.5 Aktivacija i korišćenje</h3>', '<h3>12.4 Aktivacija i korišćenje</h3>'),
    'Kredit ili pretplata aktiviraju se nakon potvrde', 'Kredit se aktivira nakon potvrde'),
    '<h3>12.7 Potrošači i pravo na odustanak</h3>', '<h3>12.5 Potrošači i pravo na odustanak</h3>'),
    'osim u slučaju iz tačke 12.8 ili', 'osim u slučaju iz tačke 12.6 ili'),
    '<h3>12.8 Reklamacije i povraćaj</h3>', '<h3>12.6 Reklamacije i povraćaj</h3>'),
    '<h3>12.9 Promene cena i paketa</h3>', '<h3>12.7 Promene cena i paketa</h3>')
where slug = 'terms'
  and position('<h3>12.2 Pretplate</h3>' in content) > 0
  and position('<h3>12.6 Obnova i otkaz pretplate</h3>' in content) > 0;

update public.pages set updated_at = now(), content = replace(replace(replace(content,
    'na već kupljene kredite ili već plaćeni period pretplate,', 'na već kupljene kredite,'),
    'Posebna pravila o kreditima i pretplatama primenjuju se', 'Posebna pravila o kreditima primenjuju se'),
    '<h3>12.10 Računi</h3>', '<h3>12.8 Računi</h3>')
where slug = 'terms';

do $$
declare
  leftover text;
begin
  select string_agg(slug, ', ') into leftover
  from public.pages
  where is_published and lower(content) like '%pretplat%';
  if leftover is not null then
    raise exception 'subscription copy still on: %', leftover;
  end if;
end $$;
