-- "Vozila i prikolice" only had trailers, roof boxes and car accessories, so
-- vehicles themselves had nowhere to go (a tractor ended up in "Ostalo", a
-- skid-steer loader in "Ručni alat"). Adds the missing leaves.
-- Re-runnable: matched on (parent, slug), same as the original seed.
do $$
declare
  v_parent record;
  v_child jsonb;
  additions jsonb := '[
    {"parent":"vozila-i-prikolice","children":[
      {"slug":"automobili","name":"Automobili","sort":1},
      {"slug":"kombi-i-dostavna-vozila","name":"Kombi i dostavna vozila","sort":2},
      {"slug":"motocikli-i-skuteri","name":"Motocikli i skuteri","sort":3},
      {"slug":"kamperi","name":"Kamperi i kamp prikolice","sort":4},
      {"slug":"elektricni-trotineti","name":"Električni trotineti","sort":40},
      {"slug":"traktori-i-poljoprivredne-masine","name":"Traktori i poljoprivredne mašine","sort":50}]},
    {"parent":"gradjevina","children":[
      {"slug":"gradevinske-masine","name":"Građevinske mašine (bageri, utovarivači)","sort":5}]}
  ]';
  v_group jsonb;
begin
  for v_group in select * from jsonb_array_elements(additions) loop
    select id, name into v_parent
    from public.categories
    where slug = v_group ->> 'parent' and parent_id is null;

    if v_parent.id is null then
      raise notice 'parent % not found, skipped', v_group ->> 'parent';
      continue;
    end if;

    for v_child in select * from jsonb_array_elements(v_group -> 'children') loop
      if exists (
        select 1 from public.categories
        where parent_id = v_parent.id and slug = v_child ->> 'slug'
      ) then
        continue;
      end if;

      insert into public.categories (parent_id, name, slug, full_path, level, icon_name, sort_order)
      select v_parent.id,
             v_child ->> 'name',
             v_child ->> 'slug',
             v_parent.name || ' › ' || (v_child ->> 'name'),
             1,
             p.icon_name,
             (v_child ->> 'sort')::int
      from public.categories p
      where p.id = v_parent.id;
    end loop;
  end loop;
end;
$$;
