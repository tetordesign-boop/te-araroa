-- The trail's tickets, as I want them: the price is free (0 € is a ticket asked for free, which waits for my yes; from
-- 1 € it's paid on Stripe and given at once), a picture can come with any ticket, and the word a sponsor leaves shows
-- on the map when someone taps their logo.

-- 1. The sponsor's word, public, beside their name and logo: copied from the request when the ticket is given (bought:
--    by the "checkout" function; free: by me in the Carnet, where I can change it or take it off).
--    (The table's grants already cover a new column: read by everyone, written by me only, under its policies.)
alter table public.sponsor_spots add column if not exists message text
  check (message is null or char_length(message) <= 400);

-- 2. The picture sent with a ticket asked for free waits in the private "pending" bucket (put there by the "checkout"
--    function, beside the request: logo_tmp). The Carnet shows it to me, and on my yes moves it to the media bucket.
grant select (logo_tmp) on public.sponsor_requests to authenticated;
grant update (logo_tmp) on public.sponsor_requests to authenticated;
drop policy if exists "Ewan sees the waiting pictures" on storage.objects;
create policy "Ewan sees the waiting pictures" on storage.objects
  for select to authenticated using (bucket_id = 'pending' and (select public.is_admin()));
drop policy if exists "Ewan clears the waiting pictures" on storage.objects;
create policy "Ewan clears the waiting pictures" on storage.objects
  for delete to authenticated using (bucket_id = 'pending' and (select public.is_admin()));
