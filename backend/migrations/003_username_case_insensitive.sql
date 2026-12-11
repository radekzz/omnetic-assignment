-- Usernames are unique regardless of case; sign-in looks them up by lower(username).
-- Earlier versions allowed names differing only in case. Fail with a readable message
-- instead of a bare unique violation so an operator can merge or rename those accounts.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM users GROUP BY lower(username) HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'Migration 003: usernames differing only in case exist. Rename them before upgrading: SELECT lower(username), array_agg(username) FROM users GROUP BY 1 HAVING count(*) > 1;';
    END IF;
END
$$;

CREATE UNIQUE INDEX users_username_lower_key ON users (lower(username));
