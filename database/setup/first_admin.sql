-- TORRENT VAULT: first administrator bootstrap
-- Run this in Supabase SQL Editor AFTER creating your account through the website.
-- Replace the email below with the exact email used for Supabase Auth.
-- This changes only that user's role; it does not modify other accounts.

DO $$
DECLARE
  target_user_id UUID;
  target_email TEXT := 'REPLACE_WITH_YOUR_SUPABASE_LOGIN_EMAIL';
BEGIN
  SELECT id
    INTO target_user_id
    FROM auth.users
   WHERE lower(email) = lower(target_email)
   LIMIT 1;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'No Supabase Auth user found for %. Create the account first, then rerun this script.', target_email;
  END IF;

  INSERT INTO public.admin_roles (user_id, role)
  VALUES (target_user_id, 'admin')
  ON CONFLICT (user_id)
  DO UPDATE SET role = 'admin';

  RAISE NOTICE 'Administrator role assigned successfully to %.', target_email;
END
$$;

-- Verify the role assignment (replace email with the same account email).
SELECT u.email, ar.role
FROM auth.users AS u
JOIN public.admin_roles AS ar ON ar.user_id = u.id
WHERE lower(u.email) = lower('REPLACE_WITH_YOUR_SUPABASE_LOGIN_EMAIL');
