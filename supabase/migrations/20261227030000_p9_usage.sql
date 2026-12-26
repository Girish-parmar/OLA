-- P9, CR-6: figures for the video usage page. Prices are the host's published US prices and can be changed here.

insert into public.settings (key, value) values
  ('video.delivery_usd_cents_per_gb', '3'),    -- Bunny, Asia and Oceania
  ('video.storage_usd_cents_per_gb', '1'),     -- Bunny, default region, per month
  ('video.monthly_warning_usd_cents', '6600'); -- the Release 1 video estimate in DECISIONS section 11

create function public.video_totals() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'videos', count(*),
    'seconds', coalesce(sum(a.duration_s), 0),
    'bytes', coalesce(sum(a.size_bytes), 0),
    'deliveryCentsPerGb', (select (value #>> '{}')::integer from public.settings where key = 'video.delivery_usd_cents_per_gb'),
    'storageCentsPerGb', (select (value #>> '{}')::integer from public.settings where key = 'video.storage_usd_cents_per_gb'),
    'warningCents', (select (value #>> '{}')::integer from public.settings where key = 'video.monthly_warning_usd_cents'))
  from public.video_assets a where a.status = 'ready'
$$;
grant execute on function public.video_totals() to service_role;
