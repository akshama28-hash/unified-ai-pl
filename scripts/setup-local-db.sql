CREATE DATABASE platform;

\connect platform

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'platform') THEN
        CREATE ROLE platform LOGIN PASSWORD 'platform';
    END IF;
END
$$;

GRANT ALL PRIVILEGES ON DATABASE platform TO platform;
GRANT ALL ON SCHEMA public TO platform;
