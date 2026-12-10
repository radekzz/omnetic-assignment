CREATE TABLE todos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    todo_key text NOT NULL,
    number bigint NOT NULL,
    title varchar(200) NOT NULL,
    description text NOT NULL,
    completed boolean NOT NULL DEFAULT false,
    UNIQUE (user_id, todo_key),
    UNIQUE (user_id, number)
);
