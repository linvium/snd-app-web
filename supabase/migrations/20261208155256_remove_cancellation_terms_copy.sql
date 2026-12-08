-- Cancellation terms are an old model: SND does not offer them (decision 8.12.2026).
-- The listings.cancellation_policy column stays (unused) so old rows and
-- migrations keep working; only the copy users read is changed here.

update public.pages set is_published = false, updated_at = now()
where slug = 'cancellation-policy';

update public.pages
set content = replace(content,
      '<li>najmanje jedno mesto predaje i izbor politike otkazivanja;</li>',
      '<li>najmanje jedno mesto predaje;</li>'),
    updated_at = now()
where slug = 'advertising-rules';

update public.pages
set content = replace(content,
      'Termin je rezervisan tek kada vlasnik prihvati zahtev, i od tada važe <a href="/support/cancellation-policy">pravila otkazivanja</a>.',
      'Termin je rezervisan tek kada vlasnik prihvati zahtev. Ako se nešto promeni, dogovorite se kroz poruke.'),
    updated_at = now()
where slug = 'faq';

update public.pages
set content = replace(content,
      'Kada prihvati, termin je rezervisan i važe uslovi otkazivanja sa oglasa.',
      'Kada prihvati, termin je rezervisan.'),
    updated_at = now()
where slug = 'how-it-works';

update public.pages
set content = replace(content,
      '<h2>9. Politike otkazivanja</h2>
<p>Oglašivač bira jednu od politika otkazivanja dostupnih na Platformi (npr. fleksibilna, srednja ili stroga). Takva politika predstavlja uslov koji Oglašivač saopštava drugom korisniku, a ne obećanje SND-a o povraćaju novca. Pošto SND ne naplaćuje zakupninu, eventualni povraćaj novca izvršavaju korisnici međusobno.</p>
<p>Tačni procenti, rokovi i način primene politika moraju biti prikazani korisniku pre slanja zahteva. Ako se tehnički model promeni, merodavna je verzija prikazana u trenutku slanja zahteva.</p>',
      '<h2>9. Otkazivanje termina</h2>
<p>Platforma ne nudi uslove otkazivanja niti povraćaj novca. Ako neka strana ne može da ispoštuje dogovoreni termin, korisnici se o tome dogovaraju međusobno. Pošto SND ne naplaćuje zakupninu, eventualni povraćaj novca izvršavaju korisnici međusobno.</p>'),
    updated_at = now()
where slug = 'terms';
