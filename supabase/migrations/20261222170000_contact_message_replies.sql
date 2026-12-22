-- Store admin email replies directly on contact_messages so reply history syncs across devices
ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS reply_message text,
  ADD COLUMN IF NOT EXISTS replied_at timestamptz,
  ADD COLUMN IF NOT EXISTS replied_by text;
