-- Opšti uslovi: kredit se troši i na verifikaciju profila (odluka 9.12.2026).
do $$
begin
  update public.pages
     set content = replace(replace(replace(replace(content,
           '<li>Plaćene usluge – krediti koje SND naplaćuje za mogućnost objavljivanja oglasa; zakupnina i depozit nisu Plaćene usluge SND-a.</li>',
           '<li>Plaćene usluge – krediti koje SND naplaćuje za mogućnost objavljivanja oglasa i za verifikaciju profila; zakupnina i depozit nisu Plaćene usluge SND-a.</li>'),
           '<p>SND naplaćuje isključivo mogućnost objavljivanja oglasa putem kredita, prema paketima i cenama utvrđenim u ovoj tački.',
           '<p>SND naplaćuje isključivo mogućnost objavljivanja oglasa i verifikaciju profila, putem kredita, prema paketima i cenama utvrđenim u ovoj tački.'),
           'dok sam kredit ne ističe pre upotrebe, osim ako buduća izmena usluge bude zakonito uvedena uz odgovarajuće obaveštenje i zaštitu stečenih prava.</p>',
           'dok sam kredit ne ističe pre upotrebe, osim ako buduća izmena usluge bude zakonito uvedena uz odgovarajuće obaveštenje i zaštitu stečenih prava.</p>' || chr(10) ||
           '<p>Verifikacija profila košta jedan kredit. Za pokretanje verifikacije korisnik mora imati najmanje jedan kredit na nalogu, a kredit se troši tek kada KYC pružalac potvrdi identitet. Neuspešna ili prekinuta verifikacija ne troši kredit.</p>'),
           'Ako korisnik ne izvrši uplatu kredita za objavu oglasa, smatraće se',
           'Ako korisnik ne izvrši uplatu kredita za objavu oglasa ili verifikaciju profila, smatraće se'),
         updated_at = now()
   where slug = 'terms';

  if not exists (
    select 1 from public.pages
     where slug = 'terms'
       and content like '%za mogućnost objavljivanja oglasa i za verifikaciju profila;%'
       and content like '%objavljivanja oglasa i verifikaciju profila, putem kredita%'
       and content like '%Verifikacija profila košta jedan kredit.%'
       and content like '%za objavu oglasa ili verifikaciju profila, smatraće se%'
  ) then
    raise exception 'terms copy not updated';
  end if;
end;
$$;
