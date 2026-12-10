CREATE TABLE users (
    id uuid PRIMARY KEY,
    username varchar(40) NOT NULL UNIQUE,
    password_hash text NOT NULL,
    last_todo_number bigint NOT NULL DEFAULT 0 CHECK (last_todo_number >= 0)
);
